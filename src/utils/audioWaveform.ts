/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { readSourceUrlToArrayBuffer } from './audioExport';

export interface AudioWaveformProfile {
  peaks: number[];
  durationSec: number;
  silenceStartsSec: number[];
}

const waveformCache = new Map<string, AudioWaveformProfile>();

function buildCacheKey(source: Blob | string, targetBars: number): string {
  if (typeof source === 'string') {
    return `url:${targetBars}:${source}`;
  }
  const maybeFile = source as File;
  return `blob:${targetBars}:${source.size}:${source.type}:${maybeFile.name || ''}:${maybeFile.lastModified || 0}`;
}

export async function extractAudioWaveformProfile(
  source: Blob | string | null | undefined,
  targetBars = 150
): Promise<AudioWaveformProfile | null> {
  if (!source) return null;
  const cacheKey = buildCacheKey(source, targetBars);
  const cached = waveformCache.get(cacheKey);
  if (cached) return cached;

  let arrayBuffer: ArrayBuffer;
  try {
    if (typeof source === 'string') {
      const res = await readSourceUrlToArrayBuffer(source);
      arrayBuffer = res.buffer;
    } else {
      arrayBuffer = await source.arrayBuffer();
    }
  } catch {
    return null;
  }

  if (!arrayBuffer || arrayBuffer.byteLength < 32) return null;

  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const durationSec = decoded.duration || 0;
    const channelData = decoded.getChannelData(0);
    if (!channelData || channelData.length === 0 || durationSec <= 0) {
      return null;
    }

    const bars = Math.max(32, Math.min(240, targetBars));
    const samplesPerBar = Math.max(1, Math.floor(channelData.length / bars));
    const rawPeaks: number[] = [];
    let maxPeak = 0;

    for (let b = 0; b < bars; b++) {
      const start = b * samplesPerBar;
      const end = Math.min(channelData.length, start + samplesPerBar);
      const stride = Math.max(1, Math.floor((end - start) / 64));
      let sumSq = 0;
      let count = 0;
      for (let s = start; s < end; s += stride) {
        const v = channelData[s];
        sumSq += v * v;
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      rawPeaks.push(rms);
      if (rms > maxPeak) maxPeak = rms;
    }

    const norm = maxPeak > 1e-5 ? maxPeak : 1;
    const peaks = rawPeaks.map((p) => {
      const n = Math.pow(Math.min(1, p / norm), 0.72);
      return Math.round(Math.max(0.06, n) * 1000) / 1000;
    });

    // Detect clean transitions from silence -> speech (ideal snap cues)
    const silenceStartsSec: number[] = [];
    const silenceThreshold = 0.14;
    let inSilence = true;
    for (let b = 0; b < peaks.length; b++) {
      const isQuiet = peaks[b] <= silenceThreshold;
      if (inSilence && !isQuiet && b > 0) {
        const sec = Math.round(((b / peaks.length) * durationSec) * 10) / 10;
        if (
          silenceStartsSec.length === 0 ||
          sec - silenceStartsSec[silenceStartsSec.length - 1] >= 0.6
        ) {
          silenceStartsSec.push(sec);
        }
      }
      inSilence = isQuiet;
    }

    const profile: AudioWaveformProfile = {
      peaks,
      durationSec,
      silenceStartsSec,
    };
    if (waveformCache.size > 24) {
      const firstKey = waveformCache.keys().next().value;
      if (firstKey) waveformCache.delete(firstKey);
    }
    waveformCache.set(cacheKey, profile);
    return profile;
  } catch {
    return null;
  } finally {
    if (ctx) {
      ctx.close().catch(() => {});
    }
  }
}
