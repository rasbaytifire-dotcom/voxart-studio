/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TRADITIONAL_RHYTHM_PRESETS, renderCompositionToWav } from './africanAudioEngine';
import { audioBufferToWavBlob } from './audioExport';

export type SongStylePresetId =
  | 'conte_intime'
  | 'griotique'
  | 'berceuse'
  | 'choeur'
  | 'ballade_kora'
  | 'naturel';

export interface DuckingConfig {
  enabled: boolean;
  depth: number; // 0..0.92 (e.g. 0.74 => -11.7 dB under voice)
  thresholdDb?: number; // default -34 dB
  attackMs?: number; // default 120 ms
  releaseMs?: number; // default 520 ms
}

export interface SongVocalEffects {
  reverb: number; // 0..1
  choir: number; // 0..1 (stereo double voice + subtle harmony shimmer)
  echo: number; // 0..1 (warm rhythmic Sahelian delay)
  warmth: number; // 0..1 (vocal EQ warmth & soft harmonic presence)
  voiceVolume: number; // 0.3..1.6
  musicVolume: number; // 0..1.2
  harmonyShift: boolean; // subtle upper-fifth/octave choir whisper
  introOutroPad: boolean; // gentle music intro + outro around vocal
  storytellingMode?: boolean; // intimate front-and-center voiceover chain
  ducking?: DuckingConfig;
  introSec?: number;
  outroSec?: number;
  bedLowpassHz?: number;
}

export interface SongStylePreset {
  id: SongStylePresetId;
  label: string;
  description: string;
  defaultRhythmId: string;
  effects: Omit<SongVocalEffects, 'voiceVolume' | 'musicVolume' | 'introOutroPad'>;
}

export const SONG_STYLE_PRESETS: SongStylePreset[] = [
  {
    id: 'conte_intime',
    label: 'Conte & Narration Posée',
    description: 'Voix off intime et très présente au premier plan, sans chœur ni écho, fond feutré.',
    defaultRhythmId: 'mystique_flute_peulh',
    effects: {
      reverb: 0.14,
      choir: 0,
      echo: 0,
      warmth: 0.74,
      harmonyShift: false,
      storytellingMode: true,
    },
  },
  {
    id: 'griotique',
    label: 'Refrain Griotique',
    description: 'Présence chaleureuse, réverbération cour sahélienne et léger chœur.',
    defaultRhythmId: 'aube_kora_sahel',
    effects: {
      reverb: 0.38,
      choir: 0.32,
      echo: 0.24,
      warmth: 0.65,
      harmonyShift: false,
    },
  },
  {
    id: 'berceuse',
    label: 'Berceuse de Conte',
    description: 'Douceur feutrée et réverbération longue pour les passages contés.',
    defaultRhythmId: 'mystique_flute_peulh',
    effects: {
      reverb: 0.56,
      choir: 0.22,
      echo: 0.14,
      warmth: 0.8,
      harmonyShift: false,
    },
  },
  {
    id: 'choeur',
    label: 'Chœur Call & Response',
    description: 'Double voix ample, réponse en écho et légère harmonie céleste.',
    defaultRhythmId: 'rituel_appel_ancetres',
    effects: {
      reverb: 0.48,
      choir: 0.68,
      echo: 0.44,
      warmth: 0.6,
      harmonyShift: true,
    },
  },
  {
    id: 'ballade_kora',
    label: 'Ballade Kora',
    description: 'Clarté aérienne et écho rythmé pour marier voix et cordes.',
    defaultRhythmId: 'balafon_casamance_fleuve',
    effects: {
      reverb: 0.42,
      choir: 0.28,
      echo: 0.36,
      warmth: 0.55,
      harmonyShift: false,
    },
  },
  {
    id: 'naturel',
    label: 'Chant Doux Naturel',
    description: 'Respect total du timbre wolof avec une touche acoustique discrète.',
    defaultRhythmId: 'aube_kora_sahel',
    effects: {
      reverb: 0.18,
      choir: 0.1,
      echo: 0.08,
      warmth: 0.45,
      harmonyShift: false,
    },
  },
];

function getAudioContextCtor(): typeof AudioContext {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    throw new Error('Votre navigateur ne prend pas en charge le moteur audio Web Audio.');
  }
  return Ctor;
}

export async function decodeBlobToAudioBuffer(blob: Blob): Promise<AudioBuffer> {
  const AudioCtx = getAudioContextCtor();
  const ctx = new AudioCtx();
  try {
    const ab = await blob.arrayBuffer();
    return await ctx.decodeAudioData(ab.slice(0));
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Generates a synthetic warm stereo impulse response for natural courtyard/studio reverb.
 */
function createWarmImpulseResponse(
  ctx: BaseAudioContext,
  durationSec = 2.4,
  decay = 2.6
): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const impulse = ctx.createBuffer(2, length, rate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * Math.min(1, i / (rate * 0.015));
      const white = Math.random() * 2 - 1;
      // Soft low-pass darkening so the tail sounds warm and wooden, never metallic
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env;
    }
  }
  return impulse;
}

/**
 * Soft peak normalization to avoid digital clipping while keeping musical dynamics.
 */
function normalizeBufferInPlace(buffer: AudioBuffer, targetPeak = 0.92): void {
  let maxAbs = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const abs = Math.abs(data[i]);
      if (abs > maxAbs) maxAbs = abs;
    }
  }
  if (maxAbs <= 0.001) return;
  if (maxAbs > targetPeak || maxAbs < 0.45) {
    const gain = Math.min(2.2, targetPeak / maxAbs);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.max(-0.99, Math.min(0.99, data[i] * gain));
      }
    }
  }
}

/**
 * Renders a vocal take through warm EQ, gentle compression, stereo choir/double voice,
 * optional harmonic whisper, Sahelian echo delay, and warm courtyard reverb.
 */
function scheduleProcessedVocal(
  ctx: OfflineAudioContext,
  vocalBuffer: AudioBuffer,
  startOffsetSec: number,
  effects: SongVocalEffects,
  destination: AudioNode
): void {
  const dryBus = ctx.createGain();
  dryBus.gain.value = effects.voiceVolume;

  // Warm vocal EQ chain (close-mic narration clarity when storytellingMode is active)
  const isStory = Boolean(effects.storytellingMode);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = isStory ? 75 : 85;
  hp.Q.value = 0.7;

  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = isStory ? 210 : 260;
  body.gain.value = (isStory ? 1.2 : 0.5) + effects.warmth * (isStory ? 2.1 : 2.5);
  body.Q.value = isStory ? 0.95 : 1.1;

  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = isStory ? 2950 : 2800;
  presence.gain.value = (isStory ? 1.8 : 1.0) + effects.warmth * (isStory ? 2.0 : 1.8);
  presence.Q.value = isStory ? 0.9 : 1.0;

  const air = ctx.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = isStory ? 7600 : 7200;
  air.gain.value = (isStory ? 1.1 : 0.8) + effects.warmth * 1.4;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = isStory ? -23 : -20;
  comp.knee.value = isStory ? 14 : 18;
  comp.ratio.value = isStory ? 3.8 : 3.2;
  comp.attack.value = isStory ? 0.01 : 0.015;
  comp.release.value = isStory ? 0.18 : 0.22;

  const postPresenceGain = ctx.createGain();
  postPresenceGain.gain.value = isStory ? 1.15 : 1.0;

  hp.connect(body);
  body.connect(presence);
  presence.connect(air);
  air.connect(comp);
  comp.connect(postPresenceGain);
  postPresenceGain.connect(dryBus);
  dryBus.connect(destination);

  // Main vocal lead
  const lead = ctx.createBufferSource();
  lead.buffer = vocalBuffer;
  lead.connect(hp);
  lead.start(startOffsetSec);

  // Stereo double-voice / choir thickening (subtle detuned micro-delayed copies)
  if (effects.choir > 0.03) {
    const choirGainLevel = Math.min(0.45, effects.choir * 0.42) * effects.voiceVolume;
    const voices = [
      { pan: -0.58, delay: 0.022, detune: -9 },
      { pan: 0.58, delay: 0.031, detune: 9 },
    ];
    for (const v of voices) {
      const src = ctx.createBufferSource();
      src.buffer = vocalBuffer;
      src.detune.value = v.detune * (0.6 + effects.choir * 0.8);

      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1150;
      band.Q.value = 0.65;

      const g = ctx.createGain();
      g.gain.value = choirGainLevel;

      const panner = ctx.createStereoPanner();
      panner.pan.value = v.pan;

      src.connect(band);
      band.connect(g);
      g.connect(panner);
      panner.connect(destination);
      src.start(startOffsetSec + v.delay);
    }

    // Subtle harmonic shimmer (soft octave/warm upper air) for call & response feel
    if (effects.harmonyShift) {
      const shimmer = ctx.createBufferSource();
      shimmer.buffer = vocalBuffer;
      // Soft slightly-lower octave whisper to stay in key without chipmunk distortion
      shimmer.detune.value = -1200;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      const sg = ctx.createGain();
      sg.gain.value = Math.min(0.18, effects.choir * 0.16) * effects.voiceVolume;
      shimmer.connect(lp);
      lp.connect(sg);
      sg.connect(destination);
      shimmer.start(startOffsetSec + 0.035);
    }
  }

  // Sahelian rhythmic echo delay (warm filtered feedback)
  if (effects.echo > 0.03) {
    const delayNode = ctx.createDelay(1.0);
    delayNode.delayTime.value = 0.34;

    const fbGain = ctx.createGain();
    fbGain.gain.value = Math.min(0.46, effects.echo * 0.44);

    const delayLp = ctx.createBiquadFilter();
    delayLp.type = 'lowpass';
    delayLp.frequency.value = 2100;

    const wetDelay = ctx.createGain();
    wetDelay.gain.value = effects.echo * 0.34 * effects.voiceVolume;

    comp.connect(delayNode);
    delayNode.connect(delayLp);
    delayLp.connect(fbGain);
    fbGain.connect(delayNode);
    delayLp.connect(wetDelay);
    wetDelay.connect(destination);
  }

  // Warm courtyard/studio reverb
  if (effects.reverb > 0.02) {
    const convolver = ctx.createConvolver();
    convolver.buffer = createWarmImpulseResponse(
      ctx,
      1.6 + effects.reverb * 1.9,
      2.4 + (1 - effects.reverb) * 1.2
    );

    const revWet = ctx.createGain();
    revWet.gain.value = effects.reverb * 0.48 * effects.voiceVolume;

    comp.connect(convolver);
    convolver.connect(revWet);
    revWet.connect(destination);
  }
}

export interface RenderSongOptions {
  vocalBlob: Blob;
  rhythmPresetId: string | 'none';
  customMusicBlob?: Blob | null;
  effects: SongVocalEffects;
}

export interface RenderSongResult {
  blob: Blob;
  durationSec: number;
  appliedDuckingDb: number;
  introSec: number;
  outroSec: number;
}

/**
 * Computes a smooth per-frame music gain envelope (0.08..1.0) driven by the RMS energy of the vocal track,
 * so backing music gently ducks during speech and blooms back during storytelling pauses/breaths.
 */
function computeDynamicDuckingPoints(
  vocalBuffer: AudioBuffer,
  ducking: DuckingConfig
): Array<{ timeOffsetSec: number; multiplier: number }> {
  const stepSec = 0.03; // 30ms envelope resolution
  const sr = vocalBuffer.sampleRate;
  const totalFrames = vocalBuffer.length;
  const ch0 = vocalBuffer.getChannelData(0);
  const ch1 = vocalBuffer.numberOfChannels > 1 ? vocalBuffer.getChannelData(1) : null;

  const thresholdDb = ducking.thresholdDb ?? -34;
  const thresholdLin = Math.pow(10, thresholdDb / 20);
  const depth = Math.max(0, Math.min(0.92, ducking.depth));
  const minMultiplier = 1 - depth;

  const attackSec = Math.max(0.03, (ducking.attackMs ?? 120) / 1000);
  const releaseSec = Math.max(0.12, (ducking.releaseMs ?? 520) / 1000);
  const attackCoeff = 1 - Math.exp(-stepSec / attackSec);
  const releaseCoeff = 1 - Math.exp(-stepSec / releaseSec);

  // Lookahead (~90ms) so the bed subtly yields just before a word begins
  const lookaheadFrames = Math.floor(0.09 * sr);
  const windowFrames = Math.max(1, Math.floor(stepSec * sr));

  const points: Array<{ timeOffsetSec: number; multiplier: number }> = [];
  let env = 1.0;

  for (let frame = 0; frame < totalFrames; frame += windowFrames) {
    const start = Math.min(totalFrames - 1, frame + lookaheadFrames);
    const end = Math.min(totalFrames, start + windowFrames);
    let sumSq = 0;
    const count = Math.max(1, end - start);
    for (let i = start; i < end; i++) {
      const s = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / count);
    // Smooth speech activity ramp above threshold
    const over = Math.max(0, Math.min(1, (rms - thresholdLin) / (thresholdLin * 1.8)));
    const targetMult = 1 - over * (1 - minMultiplier);

    const coeff = targetMult < env ? attackCoeff : releaseCoeff;
    env = env + (targetMult - env) * coeff;

    points.push({
      timeOffsetSec: frame / sr,
      multiplier: Number(Math.max(minMultiplier, Math.min(1, env)).toFixed(4)),
    });
  }

  return points;
}

/**
 * Renders a complete local sung sequence / storytelling song (processed vocal + optional traditional accompaniment or Flow Music track).
 * 100% client-side, 100% free, zero paid API keys.
 */
export async function renderSongSequence(options: RenderSongOptions): Promise<RenderSongResult> {
  const { vocalBlob, rhythmPresetId, customMusicBlob, effects } = options;
  const sampleRate = 44100;
  const vocalBuffer = await decodeBlobToAudioBuffer(vocalBlob);

  const hasMusic = Boolean(customMusicBlob) || rhythmPresetId !== 'none';
  const defaultIntro = hasMusic && effects.introOutroPad ? (effects.storytellingMode ? 3.0 : 1.8) : 0.15;
  const defaultOutro = hasMusic && effects.introOutroPad ? (effects.storytellingMode ? 3.4 : 2.4) : Math.max(0.8, effects.reverb * 1.8);
  const introSec = hasMusic && typeof effects.introSec === 'number' ? Math.max(0, effects.introSec) : defaultIntro;
  const outroSec = hasMusic && typeof effects.outroSec === 'number' ? Math.max(0.3, effects.outroSec) : defaultOutro;
  const totalDurationSec = Math.max(1.5, introSec + vocalBuffer.duration + outroSec);
  const totalFrames = Math.ceil(totalDurationSec * sampleRate);

  let musicBuffer: AudioBuffer | null = null;
  if (customMusicBlob) {
    musicBuffer = await decodeBlobToAudioBuffer(customMusicBlob);
  } else if (rhythmPresetId !== 'none') {
    const preset = TRADITIONAL_RHYTHM_PRESETS.find((p) => p.id === rhythmPresetId);
    if (preset) {
      // Render enough loops to comfortably cover the full song length
      const secondsPerBeat = 60 / preset.bpm;
      const stepsPerBeat = preset.signature === '12/8' || preset.signature === '6/8' ? 3 : 4;
      const oneLoopDur = Math.max(1.5, preset.stepCount * (secondsPerBeat / stepsPerBeat));
      const loopCount = Math.max(2, Math.min(12, Math.ceil(totalDurationSec / oneLoopDur) + 1));
      const musicWavBlob = await renderCompositionToWav(preset, loopCount);
      musicBuffer = await decodeBlobToAudioBuffer(musicWavBlob);
    }
  }

  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const masterGain = offlineCtx.createGain();
  masterGain.gain.value = 1.0;
  masterGain.connect(offlineCtx.destination);

  let appliedDuckingDb = 0;

  // Schedule accompaniment bed (looped smoothly with fade-in, dynamic voice-triggered ducking, & fade-out)
  if (musicBuffer && effects.musicVolume > 0.01) {
    const musicGain = offlineCtx.createGain();
    const targetMusicVol = Math.max(
      0,
      Math.min(1.2, effects.musicVolume * (effects.storytellingMode ? 0.54 : 0.65))
    );
    const fadeInEnd = Math.min(effects.storytellingMode ? 1.8 : 1.2, Math.max(0.25, introSec * 0.65));
    const fadeOutStart = Math.max(fadeInEnd + 0.25, totalDurationSec - Math.min(2.6, outroSec * 0.85));

    musicGain.gain.setValueAtTime(0.001, 0);
    musicGain.gain.linearRampToValueAtTime(targetMusicVol, fadeInEnd);

    const duckCfg: DuckingConfig = effects.ducking ?? {
      enabled: true,
      depth: effects.storytellingMode ? 0.72 : 0.35,
      thresholdDb: -34,
      attackMs: 120,
      releaseMs: 500,
    };

    if (duckCfg.enabled && duckCfg.depth > 0.02) {
      appliedDuckingDb = Math.round(20 * Math.log10(Math.max(0.08, 1 - duckCfg.depth)) * 10) / 10;
      const curve = computeDynamicDuckingPoints(vocalBuffer, duckCfg);
      musicGain.gain.setValueAtTime(targetMusicVol, Math.max(fadeInEnd, introSec - 0.12));
      for (const pt of curve) {
        const t = introSec + pt.timeOffsetSec;
        if (t > fadeInEnd && t < fadeOutStart) {
          musicGain.gain.linearRampToValueAtTime(
            Math.max(0.005, targetMusicVol * pt.multiplier),
            t
          );
        }
      }
      // Smooth bloom into outro once narration ends
      const outroBloomTime = Math.min(fadeOutStart - 0.05, introSec + vocalBuffer.duration + 0.75);
      if (outroBloomTime > introSec + vocalBuffer.duration) {
        musicGain.gain.linearRampToValueAtTime(targetMusicVol * 0.92, outroBloomTime);
      }
    } else if (introSec > 0.4) {
      const sungLevel = targetMusicVol * 0.78;
      musicGain.gain.setValueAtTime(targetMusicVol, Math.max(0, introSec - 0.15));
      musicGain.gain.linearRampToValueAtTime(sungLevel, introSec + 0.25);
      musicGain.gain.setValueAtTime(sungLevel, introSec + vocalBuffer.duration);
      musicGain.gain.linearRampToValueAtTime(
        targetMusicVol * 0.95,
        Math.min(fadeOutStart, introSec + vocalBuffer.duration + 0.6)
      );
    }

    musicGain.gain.setValueAtTime(targetMusicVol * 0.92, fadeOutStart);
    musicGain.gain.linearRampToValueAtTime(0.001, totalDurationSec);

    // Warm backing-bed shaping: gentle high-shelf/lowpass softening + deep vocal midrange pocket
    const bedLp = offlineCtx.createBiquadFilter();
    bedLp.type = 'lowpass';
    bedLp.frequency.value = effects.bedLowpassHz ?? (effects.storytellingMode ? 4200 : 12000);
    bedLp.Q.value = 0.6;

    const pocket = offlineCtx.createBiquadFilter();
    pocket.type = 'peaking';
    pocket.frequency.value = effects.storytellingMode ? 2100 : 2200;
    pocket.gain.value = effects.storytellingMode ? -4.5 : -2.8;
    pocket.Q.value = 0.85;

    musicGain.connect(bedLp);
    bedLp.connect(pocket);
    pocket.connect(masterGain);

    const src = offlineCtx.createBufferSource();
    src.buffer = musicBuffer;
    src.loop = true;
    src.connect(musicGain);
    src.start(0);
    src.stop(totalDurationSec);
  }

  // Schedule processed vocal / storytelling narration sequence
  scheduleProcessedVocal(offlineCtx, vocalBuffer, introSec, effects, masterGain);

  const rendered = await offlineCtx.startRendering();
  normalizeBufferInPlace(rendered, 0.92);
  const blob = audioBufferToWavBlob(rendered);
  return {
    blob,
    durationSec: rendered.duration,
    appliedDuckingDb,
    introSec,
    outroSec,
  };
}

/**
 * Concatenates two audio blobs (e.g., narration + sung Wolof sequence) with a natural breath gap.
 */
export async function concatAudioBlobs(
  firstBlob: Blob,
  secondBlob: Blob,
  gapSec = 0.45
): Promise<{ blob: Blob; durationSec: number }> {
  const sampleRate = 44100;
  const [bufA, bufB] = await Promise.all([
    decodeBlobToAudioBuffer(firstBlob),
    decodeBlobToAudioBuffer(secondBlob),
  ]);

  const totalSec = bufA.duration + Math.max(0, gapSec) + bufB.duration;
  const totalFrames = Math.ceil(totalSec * sampleRate);
  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);

  const srcA = offlineCtx.createBufferSource();
  srcA.buffer = bufA;
  srcA.connect(offlineCtx.destination);
  srcA.start(0);

  const srcB = offlineCtx.createBufferSource();
  srcB.buffer = bufB;
  srcB.connect(offlineCtx.destination);
  srcB.start(bufA.duration + Math.max(0, gapSec));

  const merged = await offlineCtx.startRendering();
  normalizeBufferInPlace(merged, 0.94);
  return {
    blob: audioBufferToWavBlob(merged),
    durationSec: merged.duration,
  };
}
