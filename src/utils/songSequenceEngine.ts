/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TRADITIONAL_RHYTHM_PRESETS, renderCompositionToWav } from './africanAudioEngine';
import { audioBufferToWavBlob } from './audioExport';

export type SongStylePresetId =
  | 'griotique'
  | 'berceuse'
  | 'choeur'
  | 'ballade_kora'
  | 'naturel';

export interface SongVocalEffects {
  reverb: number; // 0..1
  choir: number; // 0..1 (stereo double voice + subtle harmony shimmer)
  echo: number; // 0..1 (warm rhythmic Sahelian delay)
  warmth: number; // 0..1 (vocal EQ warmth & soft harmonic presence)
  voiceVolume: number; // 0.3..1.6
  musicVolume: number; // 0..1.2
  harmonyShift: boolean; // subtle upper-fifth/octave choir whisper
  introOutroPad: boolean; // gentle 1.8s music intro + 2.2s outro around vocal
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

  // Warm vocal EQ chain
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 85;
  hp.Q.value = 0.7;

  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 260;
  body.gain.value = 0.5 + effects.warmth * 2.5;
  body.Q.value = 1.1;

  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2800;
  presence.gain.value = 1.0 + effects.warmth * 1.8;
  presence.Q.value = 1.0;

  const air = ctx.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 7200;
  air.gain.value = 0.8 + effects.warmth * 1.5;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 18;
  comp.ratio.value = 3.2;
  comp.attack.value = 0.015;
  comp.release.value = 0.22;

  hp.connect(body);
  body.connect(presence);
  presence.connect(air);
  air.connect(comp);
  comp.connect(dryBus);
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
  effects: SongVocalEffects;
}

export interface RenderSongResult {
  blob: Blob;
  durationSec: number;
}

/**
 * Renders a complete local sung sequence / song (processed vocal + optional traditional African accompaniment).
 * 100% client-side, 100% free, zero paid API keys.
 */
export async function renderSongSequence(options: RenderSongOptions): Promise<RenderSongResult> {
  const { vocalBlob, rhythmPresetId, effects } = options;
  const sampleRate = 44100;
  const vocalBuffer = await decodeBlobToAudioBuffer(vocalBlob);

  const hasMusic = rhythmPresetId !== 'none';
  const introSec = hasMusic && effects.introOutroPad ? 1.8 : 0.15;
  const outroSec = hasMusic && effects.introOutroPad ? 2.4 : Math.max(0.8, effects.reverb * 1.8);
  const totalDurationSec = Math.max(1.5, introSec + vocalBuffer.duration + outroSec);
  const totalFrames = Math.ceil(totalDurationSec * sampleRate);

  let musicBuffer: AudioBuffer | null = null;
  if (hasMusic) {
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

  // Schedule accompaniment bed (looped smoothly with fade-in & fade-out)
  if (musicBuffer && effects.musicVolume > 0.01) {
    const musicGain = offlineCtx.createGain();
    const targetMusicVol = Math.max(0, Math.min(1.2, effects.musicVolume * 0.65));
    const fadeInEnd = Math.min(1.2, totalDurationSec * 0.15);
    const fadeOutStart = Math.max(fadeInEnd + 0.2, totalDurationSec - 2.0);

    musicGain.gain.setValueAtTime(0.001, 0);
    musicGain.gain.linearRampToValueAtTime(targetMusicVol, fadeInEnd);
    musicGain.gain.setValueAtTime(targetMusicVol, fadeOutStart);
    musicGain.gain.linearRampToValueAtTime(0.001, totalDurationSec);

    // Subtle vocal-pocket attenuation so Wolof lyrics stay crystal clear
    const pocket = offlineCtx.createBiquadFilter();
    pocket.type = 'peaking';
    pocket.frequency.value = 2200;
    pocket.gain.value = -2.8;
    pocket.Q.value = 0.9;

    musicGain.connect(pocket);
    pocket.connect(masterGain);

    // Slight ducking while singing if music is present
    if (introSec > 0.4) {
      const sungLevel = targetMusicVol * 0.78;
      musicGain.gain.setValueAtTime(targetMusicVol, Math.max(0, introSec - 0.15));
      musicGain.gain.linearRampToValueAtTime(sungLevel, introSec + 0.25);
      musicGain.gain.setValueAtTime(sungLevel, introSec + vocalBuffer.duration);
      musicGain.gain.linearRampToValueAtTime(
        targetMusicVol * 0.95,
        Math.min(fadeOutStart, introSec + vocalBuffer.duration + 0.6)
      );
    }

    const src = offlineCtx.createBufferSource();
    src.buffer = musicBuffer;
    src.loop = true;
    src.connect(musicGain);
    src.start(0);
    src.stop(totalDurationSec);
  }

  // Schedule processed vocal / singing sequence
  scheduleProcessedVocal(offlineCtx, vocalBuffer, introSec, effects, masterGain);

  const rendered = await offlineCtx.startRendering();
  normalizeBufferInPlace(rendered, 0.92);
  const blob = audioBufferToWavBlob(rendered);
  return { blob, durationSec: rendered.duration };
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
