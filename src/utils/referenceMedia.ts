/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Mp3Encoder } from '@breezystack/lamejs';

export const MAX_REFERENCE_AUDIO_DATA_URL_LEN = 180_000;
export const MAX_REFERENCE_VIDEO_URL_LEN = 500;

const REFERENCE_AUDIO_URI_REGEX =
  /^(data:audio\/(mpeg|mp3|ogg|wav|mp4|webm|aac);base64,[A-Za-z0-9+/=]+|https:\/\/.+)$/;
const REFERENCE_VIDEO_URI_REGEX = /^(https:\/\/.+|\/assets\/.+)$/;

export function isValidReferenceAudioUri(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 10 &&
    value.length <= MAX_REFERENCE_AUDIO_DATA_URL_LEN &&
    REFERENCE_AUDIO_URI_REGEX.test(value.trim())
  );
}

export function isValidReferenceVideoUri(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 8 &&
    value.length <= MAX_REFERENCE_VIDEO_URL_LEN &&
    REFERENCE_VIDEO_URI_REGEX.test(value.trim())
  );
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Decodes an uploaded audio file and encodes a compact mono MP3 excerpt (16kHz, <= 20s)
 * strictly under the Firestore document cap (<= 175 KB chars data URL).
 */
export async function compressReferenceAudioFile(file: File): Promise<{
  dataUrl: string;
  durationSec: number;
  clipped: boolean;
}> {
  if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|webm)$/i.test(file.name)) {
    throw new Error('Veuillez sélectionner un fichier audio valide (MP3, WAV, M4A, OGG).');
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API indisponible sur cet appareil.');
  }

  const rawBuf = await file.arrayBuffer();
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(rawBuf.slice(0));
  } finally {
    await ctx.close().catch(() => undefined);
  }

  const sampleRate = 16000;
  const maxClipSec = 18;
  const clipDurationSec = Math.min(decoded.duration, maxClipSec);
  const clipped = decoded.duration > maxClipSec;
  const targetSamples = Math.max(1600, Math.floor(clipDurationSec * sampleRate));

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;

  let monoSamples: Float32Array;
  if (OfflineCtx) {
    const offline = new OfflineCtx(1, targetSamples, sampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0, 0, clipDurationSec);
    const rendered = await offline.startRendering();
    monoSamples = rendered.getChannelData(0);
  } else {
    const ch0 = decoded.getChannelData(0);
    const step = Math.max(1, Math.floor(decoded.sampleRate / sampleRate));
    const len = Math.min(targetSamples, Math.floor(ch0.length / step));
    monoSamples = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      monoSamples[i] = ch0[i * step] || 0;
    }
  }

  const pcm16 = new Int16Array(monoSamples.length);
  for (let i = 0; i < monoSamples.length; i++) {
    const s = Math.max(-1, Math.min(1, monoSamples[i]));
    pcm16[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }

  for (const kbps of [48, 32, 24]) {
    const encoder = new Mp3Encoder(1, sampleRate, kbps);
    const mp3Chunks: Uint8Array[] = [];
    const blockSize = 1152;
    for (let i = 0; i < pcm16.length; i += blockSize) {
      const slice = pcm16.subarray(i, i + blockSize);
      const encoded = encoder.encodeBuffer(slice);
      if (encoded.length > 0) mp3Chunks.push(new Uint8Array(encoded));
    }
    const end = encoder.flush();
    if (end.length > 0) mp3Chunks.push(new Uint8Array(end));

    const totalLen = mp3Chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of mp3Chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const dataUrl = `data:audio/mpeg;base64,${uint8ToBase64(merged)}`;
    if (dataUrl.length <= 170_000) {
      return {
        dataUrl,
        durationSec: Math.round(clipDurationSec * 10) / 10,
        clipped,
      };
    }
  }

  throw new Error('Extrait audio trop volumineux pour Firestore. Utilisez un extrait de 10 à 15 secondes ou une URL HTTPS.');
}
