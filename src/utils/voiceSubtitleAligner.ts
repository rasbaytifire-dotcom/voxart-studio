/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface VoiceSpeechProfile {
  durationSec: number;
  speechStartSec: number;
  speechEndSec: number;
  hopSec: number;
  firstFrame: number;
  lastFrame: number;
  /** Cumulative speech-activity fractions in [0, 1] aligned to frame indices [firstFrame..lastFrame] */
  cdf: Float64Array;
}

export interface AlignedChunkInput {
  speechWeight: number;
  pauseWeight: number;
}

const blobProfileCache = new WeakMap<Blob, Promise<VoiceSpeechProfile | null>>();

/**
 * Computes a speech-activity CDF from a decoded AudioBuffer using 20ms RMS frames.
 * Detects the true onset/offset of spoken voice and treats silent pauses as flat plateaus
 * so subtitles lock cleanly to spoken phrases instead of stretching linearly over silences.
 */
export function analyzeAudioBufferSpeechEnvelope(audioBuffer: AudioBuffer): VoiceSpeechProfile | null {
  const sampleRate = audioBuffer.sampleRate;
  const totalSamples = audioBuffer.length;
  const durationSec = audioBuffer.duration;
  if (!Number.isFinite(durationSec) || durationSec <= 0.1 || totalSamples <= 0) {
    return null;
  }

  const hopSec = 0.02; // 20ms analysis frames
  const hopSamples = Math.max(64, Math.round(sampleRate * hopSec));
  const frameCount = Math.max(1, Math.ceil(totalSamples / hopSamples));
  const numChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = numChannels > 1 ? audioBuffer.getChannelData(1) : null;

  const rms = new Float32Array(frameCount);
  let maxRms = 0;
  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    const end = Math.min(totalSamples, start + hopSamples);
    const len = end - start;
    if (len <= 0) continue;
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const s = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
      sumSq += s * s;
    }
    const val = Math.sqrt(sumSq / len);
    rms[f] = val;
    if (val > maxRms) maxRms = val;
  }

  if (maxRms < 0.002) {
    // Almost completely silent clip
    return {
      durationSec,
      speechStartSec: 0,
      speechEndSec: durationSec,
      hopSec,
      firstFrame: 0,
      lastFrame: Math.max(0, frameCount - 1),
      cdf: new Float64Array(
        Array.from({ length: frameCount }, (_, i) => (frameCount > 1 ? i / (frameCount - 1) : 1))
      ),
    };
  }

  const sorted = Float32Array.from(rms).sort();
  const p20 = sorted[Math.floor(sorted.length * 0.2)] || 0;
  const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
  const p90 = sorted[Math.floor(sorted.length * 0.9)] || maxRms;

  const speechLevel = Math.max(p90, p50 * 1.45, 0.014);
  const threshold = Math.max(0.008, p20 + (speechLevel - p20) * 0.16, speechLevel * 0.12);

  const rawVoiced = new Uint8Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    if (rms[f] >= threshold) rawVoiced[f] = 1;
  }

  // Bridge short consonantal dips <= 140ms (7 frames) inside continuous speech
  const bridged = Uint8Array.from(rawVoiced);
  let lastOne = -1;
  for (let f = 0; f < frameCount; f++) {
    if (rawVoiced[f] === 1) {
      if (lastOne >= 0 && f - lastOne <= 8) {
        for (let k = lastOne + 1; k < f; k++) bridged[k] = 1;
      }
      lastOne = f;
    }
  }

  // Expand onset by 40ms (2 frames) and offset by 80ms (4 frames) for natural attacks/tails
  const voiced = Uint8Array.from(bridged);
  for (let f = 0; f < frameCount; f++) {
    if (bridged[f] === 1) {
      for (let k = Math.max(0, f - 2); k <= Math.min(frameCount - 1, f + 4); k++) {
        voiced[k] = 1;
      }
    }
  }

  let firstFrame = -1;
  let lastFrame = -1;
  let voicedCount = 0;
  let voicedRmsSum = 0;
  for (let f = 0; f < frameCount; f++) {
    if (voiced[f] === 1) {
      if (firstFrame === -1) firstFrame = f;
      lastFrame = f;
      voicedCount++;
      voicedRmsSum += rms[f];
    }
  }

  if (firstFrame === -1 || lastFrame <= firstFrame || voicedCount < 3) {
    firstFrame = 0;
    lastFrame = Math.max(0, frameCount - 1);
  }

  const meanVoicedRms = voicedCount > 0 ? Math.max(0.005, voicedRmsSum / voicedCount) : Math.max(0.01, maxRms * 0.5);
  const spanFrames = lastFrame - firstFrame + 1;
  const weights = new Float64Array(spanFrames);
  let totalActivity = 0;
  for (let i = 0; i < spanFrames; i++) {
    const f = firstFrame + i;
    const isAct = voiced[f] === 1;
    // Steady speaking baseline + moderate vocal energy tracking; tiny slope inside pauses
    const w = isAct
      ? 0.65 + 0.35 * Math.min(2.0, Math.max(0.25, rms[f] / meanVoicedRms))
      : 0.018;
    weights[i] = w;
    totalActivity += w;
  }

  const cdf = new Float64Array(spanFrames + 1);
  cdf[0] = 0;
  let acc = 0;
  for (let i = 0; i < spanFrames; i++) {
    acc += weights[i];
    cdf[i + 1] = totalActivity > 0 ? acc / totalActivity : (i + 1) / spanFrames;
  }
  cdf[spanFrames] = 1;

  const speechStartSec = Math.max(0, firstFrame * hopSec);
  const speechEndSec = Math.min(durationSec, (lastFrame + 1) * hopSec);

  return {
    durationSec,
    speechStartSec,
    speechEndSec: Math.max(speechStartSec + 0.3, speechEndSec),
    hopSec,
    firstFrame,
    lastFrame,
    cdf,
  };
}

/**
 * Decodes and analyzes a voice Audio Blob (memoized per Blob instance via WeakMap).
 */
export async function analyzeVoiceSpeechEnvelope(audioBlob: Blob): Promise<VoiceSpeechProfile | null> {
  if (!audioBlob || audioBlob.size === 0) return null;
  const cached = blobProfileCache.get(audioBlob);
  if (cached) return cached;

  const task = (async (): Promise<VoiceSpeechProfile | null> => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      try {
        const ab = await audioBlob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        return analyzeAudioBufferSpeechEnvelope(decoded);
      } finally {
        ctx.close().catch(() => {});
      }
    } catch {
      return null;
    }
  })();

  blobProfileCache.set(audioBlob, task);
  return task;
}

function timeAtSpeechFraction(profile: VoiceSpeechProfile, fraction: number): number {
  const f = Math.max(0, Math.min(1, fraction));
  const cdf = profile.cdf;
  const lastIdx = cdf.length - 1;
  if (f <= 0) return profile.speechStartSec;
  if (f >= 1) return profile.speechEndSec;

  // Binary search in monotonic cdf
  let lo = 0;
  let hi = lastIdx;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cdf[mid] <= f) lo = mid;
    else hi = mid;
  }

  const c0 = cdf[lo];
  const c1 = cdf[hi];
  const span = c1 - c0;
  const localT = span > 1e-9 ? (f - c0) / span : 0;
  const framePos = lo + localT;
  const t = profile.speechStartSec + framePos * profile.hopSec;
  return Math.max(profile.speechStartSec, Math.min(profile.speechEndSec, t));
}

/**
 * Aligns subtitle chunks (split into spoken weight + post-chunk pause weight) onto the
 * measured acoustic speech-activity curve of the actual voiceover track.
 */
export function alignChunksToVoiceProfile(
  chunks: AlignedChunkInput[],
  profile: VoiceSpeechProfile,
  baseDelaySec: number = 0
): Array<{ start: number; end: number }> {
  if (chunks.length === 0) return [];

  // Exclude trailing pause weight of final chunk so it maps cleanly up to speechEndSec
  const totalWeight = chunks.reduce(
    (sum, c, idx) => sum + Math.max(1, c.speechWeight) + (idx < chunks.length - 1 ? Math.max(0, c.pauseWeight) : 0),
    0
  );

  if (totalWeight <= 0) return [];

  const rawBounds: Array<{ start: number; end: number }> = [];
  let cursorW = 0;
  for (let i = 0; i < chunks.length; i++) {
    const sw = Math.max(1, chunks[i].speechWeight);
    const pw = i < chunks.length - 1 ? Math.max(0, chunks[i].pauseWeight) : 0;
    const fStart = cursorW / totalWeight;
    const fSpeechEnd = (cursorW + sw) / totalWeight;
    cursorW += sw + pw;

    const rawStart = timeAtSpeechFraction(profile, fStart);
    const rawEnd = timeAtSpeechFraction(profile, fSpeechEnd);
    rawBounds.push({ start: rawStart, end: rawEnd });
  }

  const safeDelay = Number.isFinite(baseDelaySec) ? baseDelaySec : 0;
  const result: Array<{ start: number; end: number }> = [];

  for (let i = 0; i < rawBounds.length; i++) {
    const cur = rawBounds[i];
    const next = i < rawBounds.length - 1 ? rawBounds[i + 1] : null;
    const prevEnd = i > 0 ? result[i - 1].end : -0.04;

    // Anticipate voice onset by 40ms for visual reading comfort while respecting previous cue
    let start = Math.max(0, cur.start - 0.04 + safeDelay);
    if (i > 0 && start < prevEnd + 0.03) {
      start = prevEnd + 0.03;
    }

    // Hold slightly (140ms) past voiced end unless next spoken cue starts earlier
    let end = Math.max(start + 0.42, cur.end + 0.14 + safeDelay);
    if (next) {
      const nextAnticipatedStart = Math.max(0, next.start - 0.04 + safeDelay);
      const silenceGap = nextAnticipatedStart - end;
      if (silenceGap > 0 && silenceGap < 0.35) {
        // Avoid rapid flicker on brief inter-clause pauses
        end = Math.max(start + 0.42, nextAnticipatedStart - 0.04);
      } else if (end > nextAnticipatedStart - 0.04) {
        end = Math.max(start + 0.38, nextAnticipatedStart - 0.04);
      }
    } else {
      // Final cue extends cleanly through end of voice speech tail
      end = Math.max(start + 0.5, profile.speechEndSec + safeDelay + 0.15);
    }

    result.push({
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
    });
  }

  return result;
}
