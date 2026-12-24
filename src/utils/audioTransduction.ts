/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  resolvePlasticRulesFromAudio,
  type AudioPlasticDecision,
} from '../data/ridialartOntology';
import type { KemanInstrumentTag } from '../types/knowledge';
import { readSourceUrlToArrayBuffer } from './audioExport';

export interface AudioSilenceSpan {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface AudioSignalAnalysisResult {
  durationSec: number;
  estimatedBpm: number;
  avgRmsDb: number;
  peakRmsDb: number;
  transientDensity: number;
  transientTimestamps: number[];
  silences: AudioSilenceSpan[];
  energyCurve: number[];
  plasticDecision: AudioPlasticDecision;
}

export function computeSuggestedSlideStartTimesFromAnalysis(
  analysis: AudioSignalAnalysisResult,
  slideCount: number
): Record<number, number> {
  const result: Record<number, number> = {};
  if (slideCount <= 0 || analysis.durationSec <= 0) return result;

  result[0] = 0;
  if (slideCount === 1) return result;

  const totalDur = Math.max(1.2, analysis.durationSec);
  const candidates = Array.from(
    new Set([
      ...analysis.transientTimestamps,
      ...analysis.silences.map((s) => Math.round(s.endSec * 10) / 10),
    ])
  )
    .filter((t) => t > 0.5 && t < totalDur - 0.5)
    .sort((a, b) => a - b);

  let prevTime = 0;
  for (let i = 1; i < slideCount; i++) {
    const idealTime = (i / slideCount) * totalDur;
    const minStep = Math.max(0.6, (totalDur / slideCount) * 0.45);
    const maxAllowed = totalDur - (slideCount - i) * 0.5;

    let bestTime = idealTime;
    let bestDist = Infinity;
    for (const c of candidates) {
      if (c <= prevTime + minStep || c >= maxAllowed) continue;
      const dist = Math.abs(c - idealTime);
      if (dist <= (totalDur / slideCount) * 0.42 && dist < bestDist) {
        bestDist = dist;
        bestTime = c;
      }
    }

    const clamped = Math.round(Math.max(prevTime + 0.5, Math.min(maxAllowed, bestTime)) * 10) / 10;
    result[i] = clamped;
    prevTime = clamped;
  }

  return result;
}

export function analyzeAudioBufferSignal(
  buffer: AudioBuffer,
  instrumentHint?: KemanInstrumentTag
): AudioSignalAnalysisResult {
  const sr = buffer.sampleRate || 44100;
  const durationSec = Math.max(0.2, buffer.duration || buffer.length / sr);
  const channelCount = buffer.numberOfChannels || 1;
  const ch0 = buffer.getChannelData(0);
  const ch1 = channelCount > 1 ? buffer.getChannelData(1) : null;

  // Frame-level RMS envelope every 40ms
  const hopSec = 0.04;
  const hopSamples = Math.max(128, Math.floor(sr * hopSec));
  const frameRms: number[] = [];

  let sumSqTotal = 0;
  let totalCount = 0;
  let peakLinear = 0;

  for (let start = 0; start < ch0.length; start += hopSamples) {
    const end = Math.min(ch0.length, start + hopSamples);
    let sq = 0;
    const len = end - start;
    for (let j = start; j < end; j++) {
      const s = ch1 ? (ch0[j] + ch1[j]) * 0.5 : ch0[j];
      const abs = Math.abs(s);
      if (abs > peakLinear) peakLinear = abs;
      sq += s * s;
    }
    const rms = Math.sqrt(sq / Math.max(1, len));
    frameRms.push(rms);
    sumSqTotal += sq;
    totalCount += len;
  }

  const avgLinear = Math.sqrt(sumSqTotal / Math.max(1, totalCount));
  const avgRmsDb = Math.max(-60, Math.round(20 * Math.log10(Math.max(1e-4, avgLinear)) * 10) / 10);
  const peakRmsDb = Math.max(-60, Math.round(20 * Math.log10(Math.max(1e-4, peakLinear)) * 10) / 10);

  // Silence spans (< 18% of average RMS for >= 280ms)
  const silenceThreshold = Math.max(0.008, avgLinear * 0.22);
  const silences: AudioSilenceSpan[] = [];
  let silStartIdx: number | null = null;
  for (let i = 0; i < frameRms.length; i++) {
    if (frameRms[i] <= silenceThreshold) {
      if (silStartIdx === null) silStartIdx = i;
    } else if (silStartIdx !== null) {
      const dur = (i - silStartIdx) * hopSec;
      if (dur >= 0.28) {
        silences.push({
          startSec: Math.round(silStartIdx * hopSec * 10) / 10,
          endSec: Math.round(i * hopSec * 10) / 10,
          durationSec: Math.round(dur * 10) / 10,
        });
      }
      silStartIdx = null;
    }
  }
  if (silStartIdx !== null) {
    const dur = (frameRms.length - silStartIdx) * hopSec;
    if (dur >= 0.28) {
      silences.push({
        startSec: Math.round(silStartIdx * hopSec * 10) / 10,
        endSec: Math.round(durationSec * 10) / 10,
        durationSec: Math.round(dur * 10) / 10,
      });
    }
  }

  // Onset / transient detection using spectral-like positive RMS flux + adaptive moving mean
  const flux: number[] = frameRms.map((val, idx) =>
    idx === 0 ? 0 : Math.max(0, val - frameRms[idx - 1])
  );
  const meanFlux = flux.reduce((acc, v) => acc + v, 0) / Math.max(1, flux.length);
  const fluxThreshold = Math.max(0.012, meanFlux * 2.15);

  const transientTimestamps: number[] = [];
  let lastOnsetSec = -1;
  for (let i = 1; i < flux.length - 1; i++) {
    const tSec = i * hopSec;
    if (
      flux[i] >= fluxThreshold &&
      flux[i] >= flux[i - 1] &&
      flux[i] >= flux[i + 1] &&
      tSec - lastOnsetSec >= 0.22
    ) {
      transientTimestamps.push(Math.round(tSec * 100) / 100);
      lastOnsetSec = tSec;
    }
  }

  const transientDensity = Math.round((transientTimestamps.length / durationSec) * 100) / 100;

  // Estimate BPM from onset inter-onset intervals (IOI histogram)
  let estimatedBpm = 96;
  if (transientTimestamps.length >= 4) {
    const bpmBins = new Map<number, number>();
    for (let i = 0; i < transientTimestamps.length - 1; i++) {
      for (let j = i + 1; j < Math.min(transientTimestamps.length, i + 4); j++) {
        const dt = transientTimestamps[j] - transientTimestamps[i];
        if (dt < 0.28 || dt > 1.35) continue;
        let bpm = 60 / dt;
        while (bpm < 68) bpm *= 2;
        while (bpm > 152) bpm /= 2;
        const bin = Math.round(bpm / 3) * 3;
        bpmBins.set(bin, (bpmBins.get(bin) || 0) + 1);
      }
    }
    let bestBin = 96;
    let bestWeight = -1;
    bpmBins.forEach((weight, bin) => {
      if (weight > bestWeight) {
        bestWeight = weight;
        bestBin = bin;
      }
    });
    if (bestWeight > 0) estimatedBpm = bestBin;
  } else if (transientDensity > 0) {
    estimatedBpm = Math.max(70, Math.min(140, Math.round(transientDensity * 60)));
  }

  // Downsample curve to 48 normalized points
  const curveLen = Math.min(48, Math.max(12, frameRms.length));
  const maxRms = Math.max(1e-4, ...frameRms);
  const energyCurve: number[] = [];
  for (let i = 0; i < curveLen; i++) {
    const idx = Math.min(frameRms.length - 1, Math.floor((i / curveLen) * frameRms.length));
    energyCurve.push(Math.round((frameRms[idx] / maxRms) * 100) / 100);
  }

  const plasticDecision = resolvePlasticRulesFromAudio({
    instrumentHint,
    estimatedBpm,
    transientDensity,
    avgRmsDb,
  });

  return {
    durationSec: Math.round(durationSec * 10) / 10,
    estimatedBpm,
    avgRmsDb,
    peakRmsDb,
    transientDensity,
    transientTimestamps: transientTimestamps.slice(0, 120),
    silences: silences.slice(0, 40),
    energyCurve,
    plasticDecision,
  };
}

export async function analyzeAudioSourceForTransduction(
  source: string | Blob,
  instrumentHint?: KemanInstrumentTag
): Promise<AudioSignalAnalysisResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Analyse Web Audio indisponible sur cet appareil.');
  }

  let arrayBuffer: ArrayBuffer;
  try {
    if (typeof source === 'string') {
      const loaded = await readSourceUrlToArrayBuffer(source);
      arrayBuffer = loaded.buffer;
    } else {
      arrayBuffer = await source.arrayBuffer();
    }
  } catch (readErr: any) {
    if (readErr?.name === 'NotReadableError' || /permission|could not be read/i.test(readErr?.message || '')) {
      throw new Error(
        "L'accès Android à ce fichier a expiré. Veuillez le réimporter depuis votre téléphone pour l'analyser."
      );
    }
    throw readErr;
  }

  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    return analyzeAudioBufferSignal(decoded, instrumentHint);
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
