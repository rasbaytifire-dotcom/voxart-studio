/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Mp3Encoder } from '@breezystack/lamejs';
import {
  AudioMetadataOptions,
  embedAudioMetadataInBlob,
  embedId3v2TagsInMp3Bytes,
  resolveAudioMetadata,
} from './audioMetadata';
import { getMediaBlobByUri, isIdbMediaUri } from './indexedDBStorage';
import { authFetch } from '../services/apiAuth';
export type { AudioMetadataOptions } from './audioMetadata';

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM WAV Blob.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numOfChan = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2; // 16-bit
  const blockAlign = numOfChan * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const bufferLength = 44 + dataSize;

  const arrayBuffer = new ArrayBuffer(bufferLength);
  const view = new DataView(arrayBuffer);
  let pos = 0;

  function writeString(str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos++, str.charCodeAt(i));
    }
  }

  function setUint16(data: number) {
    view.setUint16(pos, data, true);
    pos += 2;
  }

  function setUint32(data: number) {
    view.setUint32(pos, data, true);
    pos += 4;
  }

  // RIFF header
  writeString('RIFF');
  setUint32(bufferLength - 8);
  writeString('WAVE');

  // fmt chunk
  writeString('fmt ');
  setUint32(16); // Subchunk1Size (16 for PCM)
  setUint16(1);  // AudioFormat (1 for PCM)
  setUint16(numOfChan);
  setUint32(sampleRate);
  setUint32(byteRate);
  setUint16(blockAlign);
  setUint16(16); // BitsPerSample

  // data chunk
  writeString('data');
  setUint32(dataSize);

  // Interleave and write 16-bit PCM samples
  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < numOfChan; ch++) {
    channelData.push(buffer.getChannelData(ch));
  }

  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numOfChan; ch++) {
      let sample = channelData[ch][i];
      // Hard clamp to [-1, 1]
      sample = Math.max(-1, Math.min(1, sample));
      // Scale to 16-bit signed integer
      const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      view.setInt16(pos, intSample, true);
      pos += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export type LibraryExportAudioFormat = 'mp3' | 'm4a' | 'wav';

export const LIBRARY_AUTO_M4A_STORAGE_KEY = 'voxart_library_auto_m4a';
export const LIBRARY_EXPORT_FORMAT_STORAGE_KEY = 'voxart_library_export_format';

export function getLibraryExportFormatPreference(): LibraryExportAudioFormat {
  if (typeof window === 'undefined') return 'mp3';
  try {
    const rawFormat = localStorage.getItem(LIBRARY_EXPORT_FORMAT_STORAGE_KEY);
    if (rawFormat === 'mp3' || rawFormat === 'm4a' || rawFormat === 'wav') {
      return rawFormat;
    }
    const legacyM4a = localStorage.getItem(LIBRARY_AUTO_M4A_STORAGE_KEY);
    if (legacyM4a === 'false') return 'wav';
    return 'mp3';
  } catch {
    return 'mp3';
  }
}

export function setLibraryExportFormatPreference(format: LibraryExportAudioFormat): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LIBRARY_EXPORT_FORMAT_STORAGE_KEY, format);
    localStorage.setItem(LIBRARY_AUTO_M4A_STORAGE_KEY, format === 'm4a' ? 'true' : 'false');
  } catch {
    // ignore storage limits
  }
}

export function getLibraryAutoM4aPreference(): boolean {
  return getLibraryExportFormatPreference() === 'm4a';
}

export function setLibraryAutoM4aPreference(enabled: boolean): void {
  setLibraryExportFormatPreference(enabled ? 'm4a' : 'wav');
}

export function getCleanAudioFilename(rawName: string, ext: 'wav' | 'mp3' | 'm4a' = 'wav'): string {
  const trimmed = (rawName || '').trim();
  const isUuidOrBin = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.bin)?$/i.test(trimmed) || trimmed.endsWith('.bin');
  const base = isUuidOrBin || !trimmed ? `VoxArt_Audio_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}` : trimmed;
  const stripped = base.replace(/\.(wav|mp3|ogg|webm|m4a|aac|bin)$/i, '');
  const safe = stripped.replace(/[\\/:*?"<>|]+/g, '_').trim();
  return `${safe || 'VoxArt_Audio'}.${ext}`;
}

function buildCleanAudioFilename(rawName: string, ext: 'wav' | 'mp3' | 'm4a' = 'wav'): string {
  return getCleanAudioFilename(rawName, ext);
}

function buildCleanWavFilename(rawName: string): string {
  return buildCleanAudioFilename(rawName, 'wav');
}

function hasRiffWaveHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return (
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  );
}

function hasMp3HeaderOrSync(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // ID3v2 tag header ("ID3")
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return true;
  }
  // MPEG Audio frame sync (0xFF followed by 0xE0 mask & valid layer)
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) !== 0) {
    return true;
  }
  return false;
}

export function inferMimeFromFilename(filename: string, fallbackType?: string): string {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.srt')) return 'application/x-subrip; charset=utf-8';
  if (lower.endsWith('.vtt')) return 'text/vtt; charset=utf-8';
  if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return fallbackType && fallbackType !== 'application/octet-stream'
    ? fallbackType
    : 'application/octet-stream';
}

export function sanitizeNativeMimeType(filename: string, mimeType?: string): string {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.srt') || lower.endsWith('.vtt') || lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  const base = (mimeType || '').split(';')[0].trim().toLowerCase();
  return base || 'application/octet-stream';
}

export type AndroidSaveTarget = 'downloads' | 'gallery' | 'music' | 'movies';

export interface AndroidBlobDownloaderBridge {
  saveBase64?: (base64Data: string, fileName: string, mimeType: string) => void;
  saveBase64ToTarget?: (
    base64Data: string,
    fileName: string,
    mimeType: string,
    saveTarget: string,
    projectFolder: string
  ) => void;
  setPendingDownloadInfo?: (fileName: string, mimeType: string) => void;
  beginChunkedSave?: (transferId: string, fileName: string, mimeType: string) => boolean;
  beginChunkedSaveToTarget?: (
    transferId: string,
    fileName: string,
    mimeType: string,
    saveTarget: string,
    projectFolder: string
  ) => boolean;
  appendChunkedSave?: (transferId: string, base64Chunk: string) => boolean;
  finishChunkedSave?: (transferId: string) => boolean;
  getNativeCapabilitiesVersion?: () => string;
  openLastSavedFile?: () => boolean;
  haptic?: (type: string) => boolean;
  setKeepScreenOn?: (enabled: boolean) => boolean;
  updateMediaPlayback?: (title: string, subtitle: string, isPlaying: boolean) => void;
  stopMediaPlayback?: () => void;
  canUseAppLock?: () => boolean;
  isAppLockEnabled?: () => boolean;
  setAppLockEnabled?: (enabled: boolean) => boolean;
  authenticateNow?: () => void;
  hasAllFilesAccess?: () => boolean;
  requestAllFilesAccess?: () => void;
  searchDeviceFiles?: (query: string) => string;
  readDeviceTextFile?: (filePathOrUri: string) => string;
  openDeviceFile?: (filePathOrUri: string, mimeType: string) => boolean;
  saveTextToCustomFolder?: (textContent: string, fileName: string, folderRelativePath: string) => string;
  saveBase64ToCustomFolder?: (base64Data: string, fileName: string, mimeType: string, folderRelativePath: string) => string;
}

export function getAndroidBlobDownloader(): AndroidBlobDownloaderBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AndroidBlobDownloader?: AndroidBlobDownloaderBridge };
  if (w.AndroidBlobDownloader && typeof w.AndroidBlobDownloader.saveBase64 === 'function') {
    return w.AndroidBlobDownloader;
  }
  return null;
}

export function isAndroidApkEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  if (getAndroidBlobDownloader()) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return (
    /; wv\b|\bWebView\b/i.test(ua) ||
    document.referrer?.startsWith('android-app://')
  );
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export function blobToBase64DataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Conversion Base64 vide.'));
      }
    };
    reader.onerror = () => reject(new Error('Impossible de lire les données du fichier.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Saves a Blob directly into Android's Downloads/VoxArt folder via the native WebView
 * JavascriptInterface, completely bypassing Android DownloadListener's `.bin` URLUtil fallback.
 */
export async function saveBlobViaAndroidBridge(
  blob: Blob,
  filename: string,
  mimeType?: string,
  options?: { saveTarget?: AndroidSaveTarget; projectFolder?: string }
): Promise<boolean> {
  const bridge = getAndroidBlobDownloader();
  if (!bridge) return false;

  const safeName =
    (filename || 'VoxArt_Export.mp3').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() ||
    'VoxArt_Export.mp3';
  const cleanMime = sanitizeNativeMimeType(safeName, mimeType || blob.type);
  const saveTarget: AndroidSaveTarget =
    options?.saveTarget ||
    (cleanMime.startsWith('image/')
      ? 'gallery'
      : cleanMime.startsWith('audio/')
        ? 'music'
        : cleanMime.startsWith('video/')
          ? 'movies'
          : 'downloads');
  const projectFolder = (options?.projectFolder || '').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim();

  try {
    bridge.setPendingDownloadInfo?.(safeName, cleanMime);
  } catch {
    // older APK versions do not expose setPendingDownloadInfo
  }

  // Prefer chunked transfer when available (handles large MP4 videos & HD photos without JNI string bloat)
  const hasChunkBegin =
    typeof bridge.beginChunkedSaveToTarget === 'function' ||
    typeof bridge.beginChunkedSave === 'function';

  if (
    hasChunkBegin &&
    typeof bridge.appendChunkedSave === 'function' &&
    typeof bridge.finishChunkedSave === 'function'
  ) {
    try {
      const ab = await blob.arrayBuffer();
      const bytes = new Uint8Array(ab);
      const transferId = `vx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const started =
        typeof bridge.beginChunkedSaveToTarget === 'function'
          ? bridge.beginChunkedSaveToTarget(transferId, safeName, cleanMime, saveTarget, projectFolder)
          : bridge.beginChunkedSave!(transferId, safeName, cleanMime);
      if (started) {
        // Multiple of 3 bytes (768 KB) so each chunk encodes cleanly without padding mid-stream
        const chunkBytesSize = 786432;
        let ok = true;
        for (let offset = 0; offset < bytes.length; offset += chunkBytesSize) {
          const slice = bytes.subarray(offset, offset + chunkBytesSize);
          const b64Chunk = uint8ArrayToBase64(slice);
          if (!bridge.appendChunkedSave(transferId, b64Chunk)) {
            ok = false;
            break;
          }
        }
        if (ok && bridge.finishChunkedSave(transferId)) {
          return true;
        }
      }
    } catch (chunkErr) {
      console.warn('Chunked APK save fallback to direct saveBase64:', chunkErr);
    }
  }

  if (typeof bridge.saveBase64ToTarget === 'function') {
    const dataUrl = await blobToBase64DataUrl(blob);
    bridge.saveBase64ToTarget(dataUrl, safeName, cleanMime, saveTarget, projectFolder);
    return true;
  }

  if (typeof bridge.saveBase64 === 'function') {
    const dataUrl = await blobToBase64DataUrl(blob);
    bridge.saveBase64(dataUrl, safeName, cleanMime);
    return true;
  }

  return false;
}

/**
 * Saves a generated or imported photo/artwork directly to the phone Gallery (Android APK
 * via MediaStore.Images -> Pictures/VoxArt) or presents the mobile Share/Save drawer on Web/PWA.
 */
export async function saveImageToPhoneGallery(
  source: Blob | string,
  rawName: string,
  projectName?: string
): Promise<'apk_gallery' | 'modal' | 'download'> {
  let blob: Blob;
  if (source instanceof Blob) {
    blob = source;
  } else {
    const { buffer, mimeType } = await readSourceUrlToArrayBuffer(source);
    blob = new Blob([buffer], { type: mimeType || 'image/png' });
  }

  const ext = blob.type.includes('jpeg') || blob.type.includes('jpg')
    ? 'jpg'
    : blob.type.includes('webp')
      ? 'webp'
      : 'png';
  const stripped = (rawName || 'VoxArt_Photo')
    .replace(/\.(png|jpg|jpeg|webp|bin)$/i, '')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .trim();
  const safeName = `${stripped || 'VoxArt_Photo'}.${ext}`;
  const cleanMime = sanitizeNativeMimeType(safeName, blob.type);
  const typedBlob = blob.type === cleanMime ? blob : new Blob([blob], { type: cleanMime });

  if (getAndroidBlobDownloader()) {
    const ok = await saveBlobViaAndroidBridge(typedBlob, safeName, cleanMime, {
      saveTarget: 'gallery',
      projectFolder: projectName,
    });
    if (ok) return 'apk_gallery';
  }

  await presentReadyDownload(typedBlob, safeName);
  return isMobileOrStandaloneEnvironment() ? 'modal' : 'download';
}

export const VOXART_DOWNLOAD_READY_EVENT = 'voxart:download-ready';

export interface DownloadReadyPayload {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  httpUrl?: string | null;
}

export function isMobileOrStandaloneEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  if (isAndroidApkEnvironment()) return true;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    document.referrer?.startsWith('android-app://');
  const isMobileUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|wv|WebView/i.test(
      navigator.userAgent || ''
    );
  const isCoarseTouch =
    window.matchMedia?.('(pointer: coarse)')?.matches &&
    typeof window.innerWidth === 'number' &&
    window.innerWidth <= 920;
  return Boolean(isStandalone || isMobileUa || isCoarseTouch);
}

export function emitDownloadReady(payload: Omit<DownloadReadyPayload, 'id'>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<DownloadReadyPayload>(VOXART_DOWNLOAD_READY_EVENT, {
      detail: {
        ...payload,
        id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    })
  );
}

export function triggerHttpUrlDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function prepareDownloadRelayUrl(
  blob: Blob,
  filename: string,
  mimeType?: string
): Promise<string | null> {
  if (typeof window === 'undefined' || !blob || blob.size <= 0 || blob.size > 25 * 1024 * 1024) {
    return null;
  }
  const cleanMime = sanitizeNativeMimeType(filename, mimeType || blob.type);
  const isVideo = cleanMime.startsWith('video/') || filename.toLowerCase().endsWith('.mp4') || filename.toLowerCase().endsWith('.webm');
  // For video files, keep timeout short (6s) so mobile/slow uploads never block final download presentation
  const relayTimeout = isVideo ? 6000 : 15000;
  try {
    const relayRes = await postFormDataForArrayBuffer('/api/prepare-download', () => {
      const formData = new FormData();
      formData.append('file', blob, filename);
      formData.append('filename', filename);
      formData.append('mimeType', cleanMime);
      return formData;
    }, relayTimeout);

    if (relayRes.ok && relayRes.buffer.byteLength > 0) {
      const raw = new TextDecoder().decode(relayRes.buffer);
      if (raw && !raw.trim().startsWith('<')) {
        const parsed = JSON.parse(raw);
        if (parsed?.url) {
          return String(parsed.url);
        }
      }
    }
  } catch (err) {
    console.warn('Relay download preparation fallback (direct Blob will be used):', err);
  }
  return null;
}

/**
 * Presents a compiled media Blob (like a freshly compiled MP4) to the user:
 * - On mobile / Android APK / standalone PWA, opens DownloadReadyModal with genuine
 *   HTTPS relay link (for Android WebView DownloadManager) + native Share Sheet.
 * - On desktop, immediately triggers the download via HTTP relay or blob fallback.
 */
export async function presentReadyDownload(
  blob: Blob,
  filename: string,
  httpUrl?: string | null
): Promise<void> {
  const safeName =
    (filename || 'VoxArt_Export.mp4').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() ||
    'VoxArt_Export.mp4';
  const mime = sanitizeNativeMimeType(safeName, inferMimeFromFilename(safeName, blob.type));
  const typedBlob = blob.type === mime ? blob : new Blob([blob], { type: mime });
  const hasBridge = Boolean(getAndroidBlobDownloader());

  try {
    getAndroidBlobDownloader()?.setPendingDownloadInfo?.(safeName, mime);
  } catch {
    // ignore optional method
  }

  let resolvedHttpUrl = httpUrl || null;
  if (!resolvedHttpUrl && !hasBridge && typedBlob.size > 0 && typedBlob.size <= 35 * 1024 * 1024) {
    resolvedHttpUrl = await prepareDownloadRelayUrl(typedBlob, safeName, mime);
  }

  if (isMobileOrStandaloneEnvironment()) {
    emitDownloadReady({
      filename: safeName,
      mimeType: mime,
      sizeBytes: typedBlob.size,
      blob: typedBlob,
      httpUrl: resolvedHttpUrl,
    });
    return;
  }

  if (resolvedHttpUrl) {
    triggerHttpUrlDownload(resolvedHttpUrl, safeName);
    return;
  }

  const url = URL.createObjectURL(typedBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

const VALID_MPEG_SAMPLE_RATES = new Set([
  8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000,
]);

function float32ToInt16(float32: Float32Array): Int16Array {
  const out = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/**
 * Encodes any browser-decodable audio Blob (e.g. WAV mix) into a genuine MP3 Blob
 * purely in JavaScript, eliminating huge uploads and _aistudio-iframe fetch errors.
 */
export async function encodeAudioBlobToMp3Locally(blob: Blob, kbps = 192): Promise<Blob> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('AudioContext non disponible pour encodage MP3 local.');
  }

  const audioCtx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    let decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));

    if (!VALID_MPEG_SAMPLE_RATES.has(decoded.sampleRate)) {
      const targetRate = 44100;
      const outFrames = Math.max(1, Math.ceil(decoded.duration * targetRate));
      const offline = new OfflineAudioContext(
        Math.min(2, decoded.numberOfChannels),
        outFrames,
        targetRate
      );
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start(0);
      decoded = await offline.startRendering();
    }

    const channels = decoded.numberOfChannels >= 2 ? 2 : 1;
    const leftInt16 = float32ToInt16(decoded.getChannelData(0));
    const rightInt16 =
      channels === 2 ? float32ToInt16(decoded.getChannelData(1)) : undefined;

    const encoder = new Mp3Encoder(channels, decoded.sampleRate, kbps);
    const chunkSize = 1152;
    const mp3Parts: Uint8Array[] = [];

    for (let i = 0; i < leftInt16.length; i += chunkSize) {
      const leftChunk = leftInt16.subarray(i, i + chunkSize);
      const encoded =
        channels === 2 && rightInt16
          ? encoder.encodeBuffer(leftChunk, rightInt16.subarray(i, i + chunkSize))
          : encoder.encodeBuffer(leftChunk);
      if (encoded.length > 0) {
        mp3Parts.push(new Uint8Array(encoded));
      }
    }

    const flushed = encoder.flush();
    if (flushed.length > 0) {
      mp3Parts.push(new Uint8Array(flushed));
    }

    const mp3Blob = new Blob(mp3Parts as BlobPart[], { type: 'audio/mpeg' });
    if (mp3Blob.size === 0) {
      throw new Error('Encodage MP3 local vide.');
    }
    return mp3Blob;
  } finally {
    audioCtx.close().catch(() => {});
  }
}

async function postFormDataForArrayBuffer(
  url: string,
  buildFormData: () => FormData,
  timeoutMs = 15000
): Promise<{ ok: boolean; status: number; buffer: ArrayBuffer; contentType: string }> {
  const sendViaXhr = () =>
    new Promise<{ ok: boolean; status: number; buffer: ArrayBuffer; contentType: string }>(
      (resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url, true);
        xhr.timeout = timeoutMs;
        xhr.responseType = 'arraybuffer';
        xhr.onload = () => {
          resolve({
            ok: xhr.status >= 200 && xhr.status < 300,
            status: xhr.status,
            buffer: (xhr.response as ArrayBuffer) || new ArrayBuffer(0),
            contentType: xhr.getResponseHeader('content-type') || '',
          });
        };
        xhr.onerror = () => reject(new Error('Connexion réseau interrompue pendant le transfert.'));
        xhr.ontimeout = () => reject(new Error('Délai dépassé pendant le transfert.'));
        xhr.send(buildFormData());
      }
    );

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      body: buildFormData(),
      signal: controller.signal,
    });
    const buffer = await res.arrayBuffer();
    return {
      ok: res.ok,
      status: res.status,
      buffer,
      contentType: res.headers.get('content-type') || '',
    };
  } catch (err) {
    // Bypass _aistudio-iframe.js fetch wrapper or transient mobile disconnect with XHR
    try {
      return await sendViaXhr();
    } catch {
      throw err;
    }
  } finally {
    window.clearTimeout(timer);
  }
}

export async function transcodeAudioBlobToMp3(
  blob: Blob,
  filename: string,
  metadata?: AudioMetadataOptions
): Promise<Blob> {
  // 0. If input is already a genuine MP3 stream, embed fresh ID3v2.3 tags cleanly
  try {
    const headerBuf = await blob.slice(0, 16).arrayBuffer();
    if (hasMp3HeaderOrSync(new Uint8Array(headerBuf))) {
      const taggedExisting = await embedAudioMetadataInBlob(blob, filename, metadata);
      return taggedExisting.type === 'audio/mpeg'
        ? taggedExisting
        : new Blob([taggedExisting], { type: 'audio/mpeg' });
    }
  } catch {
    // proceed to decode/encode
  }

  // 1. Prefer instant, lossless-upload-free local JS MP3 encoding (avoids Cloud Run 32MB limit & _aistudio-iframe fetch errors)
  try {
    const rawMp3 = await encodeAudioBlobToMp3Locally(blob, 192);
    const ab = await rawMp3.arrayBuffer();
    const taggedBytes = embedId3v2TagsInMp3Bytes(new Uint8Array(ab), filename, metadata);
    return new Blob([taggedBytes as BlobPart], { type: 'audio/mpeg' });
  } catch (localErr) {
    console.warn('Local MP3 encoding fallback to server:', localErr);
  }

  // 2. Fallback to server FFmpeg with size guard + XHR transport bypass
  const uploadBlob =
    blob.size > 12 * 1024 * 1024
      ? await compressWavForUpload(blob, 22050, 12 * 1024 * 1024)
      : blob;
  const uploadName = buildCleanAudioFilename(filename, 'wav');
  const resolvedMeta = resolveAudioMetadata(filename, metadata);

  const res = await postFormDataForArrayBuffer('/api/convert-mp3', () => {
    const formData = new FormData();
    formData.append('file', uploadBlob, uploadName);
    formData.append('filename', filename);
    formData.append('metadata', JSON.stringify(resolvedMeta));
    return formData;
  });

  if (!res.ok || !res.buffer || res.buffer.byteLength === 0) {
    throw new Error('Conversion MP3 impossible. Vérifiez votre connexion et réessayez.');
  }
  const taggedServerMp3 = embedId3v2TagsInMp3Bytes(new Uint8Array(res.buffer), filename, metadata);
  return new Blob([taggedServerMp3 as BlobPart], { type: 'audio/mpeg' });
}

export async function transcodeAudioBlobToM4a(
  blob: Blob,
  filename: string,
  metadata?: AudioMetadataOptions
): Promise<Blob> {
  const uploadBlob =
    blob.size > 14 * 1024 * 1024
      ? await compressWavForUpload(blob, 22050, 14 * 1024 * 1024)
      : blob;
  const uploadName = buildCleanAudioFilename(filename, 'wav');
  const resolvedMeta = resolveAudioMetadata(filename, metadata);

  const res = await postFormDataForArrayBuffer('/api/convert-m4a', () => {
    const formData = new FormData();
    formData.append('file', uploadBlob, uploadName);
    formData.append('filename', buildCleanAudioFilename(filename, 'm4a'));
    formData.append('metadata', JSON.stringify(resolvedMeta));
    return formData;
  });

  if (!res.ok) {
    let errDetail = 'Conversion M4A (AAC) impossible sur le serveur.';
    try {
      const txt = new TextDecoder().decode(res.buffer);
      if (txt && !txt.trim().startsWith('<')) {
        const parsed = JSON.parse(txt);
        if (parsed?.error) errDetail = parsed.error;
      }
    } catch {
      // ignore parse fallback
    }
    throw new Error(errDetail);
  }
  if (!res.buffer || res.buffer.byteLength === 0) {
    throw new Error('Fichier M4A généré vide.');
  }
  return new Blob([res.buffer], { type: 'audio/mp4' });
}

/**
 * Relays client Blob through /api/prepare-download so browsers receive real HTTP
 * Content-Type + Content-Disposition headers, and on Mobile/Android APK opens
 * DownloadReadyModal so synchronous user-tap Share / Save always works cleanly.
 */
export async function triggerSafeDownload(
  blob: Blob,
  filename: string,
  options?: { convertToMp3?: boolean; metadata?: AudioMetadataOptions }
): Promise<void> {
  let safeName = (filename || 'VoxArt_Export.wav').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() || 'VoxArt_Export.wav';
  let mime = inferMimeFromFilename(safeName, blob.type);
  let finalBlob = blob.type === mime ? blob : new Blob([blob], { type: mime });
  let relayUrl: string | null = null;

  // Convert WAV/audio to genuine 192 kbps stereo MP3 first so both mobile Share Sheet
  // and local WebView/APK downloads receive true MP3 bytes (never WAV bytes renamed .mp3).
  if (options?.convertToMp3) {
    if (!safeName.toLowerCase().endsWith('.mp3')) {
      safeName = buildCleanAudioFilename(safeName, 'mp3');
    }
    finalBlob = await transcodeAudioBlobToMp3(finalBlob, safeName, options?.metadata);
    mime = 'audio/mpeg';
  } else if (safeName.toLowerCase().endsWith('.mp3') || safeName.toLowerCase().endsWith('.wav')) {
    finalBlob = await embedAudioMetadataInBlob(finalBlob, safeName, options?.metadata);
  }

  const hasBridge = Boolean(getAndroidBlobDownloader());
  try {
    getAndroidBlobDownloader()?.setPendingDownloadInfo?.(
      safeName,
      sanitizeNativeMimeType(safeName, mime)
    );
  } catch {
    // ignore optional method
  }

  // Always prepare a real HTTPS /api/download/:id/:filename relay URL when there is no
  // native JavascriptInterface bridge (including Android APK WebViews!), because Android
  // DownloadManager cannot save blob: or data: URIs and turns them into .bin files.
  if (!hasBridge && finalBlob.size > 0 && finalBlob.size <= 35 * 1024 * 1024) {
    relayUrl = await prepareDownloadRelayUrl(finalBlob, safeName, mime);
  }

  if (isMobileOrStandaloneEnvironment()) {
    emitDownloadReady({
      filename: safeName,
      mimeType: mime,
      sizeBytes: finalBlob.size,
      blob: finalBlob,
      httpUrl: relayUrl,
    });
    return;
  }

  if (relayUrl) {
    triggerHttpUrlDownload(relayUrl, safeName);
    return;
  }

  const url = URL.createObjectURL(finalBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

/**
 * Converts a local audio Blob into a real 192 kbps MP3 file (with ID3v2.3 tags) without triggering download.
 */
export async function convertAudioBlobToMp3(
  sourceBlob: Blob,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<{ blob: Blob; filename: string }> {
  const mp3Name = buildCleanAudioFilename(rawName, 'mp3');
  const mp3Blob = await transcodeAudioBlobToMp3(sourceBlob, mp3Name, metadata);
  return { blob: mp3Blob, filename: mp3Name };
}

export async function convertAudioDataUrlToMp3(
  sourceUrl: string,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<{ blob: Blob; filename: string }> {
  const { buffer, mimeType } = await readSourceUrlToArrayBuffer(sourceUrl);
  const sourceBlob = new Blob([buffer], { type: mimeType || 'audio/wav' });
  return convertAudioBlobToMp3(sourceBlob, rawName, metadata);
}

/**
 * Converts a local audio Blob into a real 192 kbps MP3 file (with ID3v2.3 tags) and triggers download/mobile save.
 */
export async function exportAudioBlobAsMp3(
  sourceBlob: Blob,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<void> {
  const { blob, filename } = await convertAudioBlobToMp3(sourceBlob, rawName, metadata);
  await triggerSafeDownload(blob, filename, { metadata });
}

export async function exportAudioDataAsMp3(
  sourceUrl: string,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<void> {
  const { blob, filename } = await convertAudioDataUrlToMp3(sourceUrl, rawName, metadata);
  await triggerSafeDownload(blob, filename, { metadata });
}

/**
 * Converts a local audio Blob into a high-quality 192 kbps M4A (AAC-LC) file (with MP4 metadata atoms)
 * optimized for native iOS & Android playback with ~7x smaller file size than WAV.
 */
export async function convertAudioBlobToM4a(
  sourceBlob: Blob,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<{ blob: Blob; filename: string }> {
  const m4aName = buildCleanAudioFilename(rawName, 'm4a');
  const m4aBlob = await transcodeAudioBlobToM4a(sourceBlob, m4aName, metadata);
  return { blob: m4aBlob, filename: m4aName };
}

export async function convertAudioDataUrlToM4a(
  sourceUrl: string,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<{ blob: Blob; filename: string }> {
  const { buffer, mimeType } = await readSourceUrlToArrayBuffer(sourceUrl);
  const wavOrRawBlob = await normalizeAudioBufferToWavOrSourceBlob(buffer, mimeType);
  return convertAudioBlobToM4a(wavOrRawBlob, rawName, metadata);
}

export async function exportAudioBlobAsM4a(
  sourceBlob: Blob,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<void> {
  const { blob, filename } = await convertAudioBlobToM4a(sourceBlob, rawName, metadata);
  await triggerSafeDownload(blob, filename, { metadata });
}

export async function exportAudioDataAsM4a(
  sourceUrl: string,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<void> {
  const { blob, filename } = await convertAudioDataUrlToM4a(sourceUrl, rawName, metadata);
  await triggerSafeDownload(blob, filename, { metadata });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  void triggerSafeDownload(blob, filename);
}

function decodeDataUrlToBytes(dataUrl: string): { buffer: ArrayBuffer; mimeType: string } {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Format de données audio invalide.');
  }
  const meta = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeType = meta.split(';')[0] || 'application/octet-stream';
  const isBase64 = /;base64/i.test(meta);

  if (isBase64) {
    const cleanB64 = payload.replace(/\s+/g, '');
    const binary = atob(cleanB64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { buffer: bytes.buffer, mimeType };
  }

  const decodedText = decodeURIComponent(payload);
  const encoded = new TextEncoder().encode(decodedText);
  return { buffer: encoded.buffer, mimeType };
}

/**
 * Reads any data:, blob:, or HTTP(S) source URL into an ArrayBuffer without failing on
 * Service Worker / WebView fetch restrictions for data: and blob: URLs.
 */
export async function readSourceUrlToArrayBuffer(
  sourceUrl: string
): Promise<{ buffer: ArrayBuffer; mimeType: string }> {
  if (!sourceUrl) {
    throw new Error('Source multimédia introuvable.');
  }

  if (isIdbMediaUri(sourceUrl)) {
    const blob = await getMediaBlobByUri(sourceUrl);
    if (!blob) {
      throw new Error('Média local introuvable dans le stockage IndexedDB.');
    }
    return {
      buffer: await blob.arrayBuffer(),
      mimeType: blob.type || 'application/octet-stream',
    };
  }

  if (sourceUrl.startsWith('data:')) {
    return decodeDataUrlToBytes(sourceUrl);
  }

  try {
    const response = await fetch(sourceUrl);
    if (!response.ok) {
      throw new Error(`Impossible de lire la ressource (HTTP ${response.status}).`);
    }
    const blob = await response.blob();
    return {
      buffer: await blob.arrayBuffer(),
      mimeType: blob.type || response.headers.get('content-type') || 'application/octet-stream',
    };
  } catch (err) {
    if (sourceUrl.startsWith('blob:') || sourceUrl.startsWith('/')) {
      return await new Promise<{ buffer: ArrayBuffer; mimeType: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', sourceUrl, true);
        xhr.responseType = 'arraybuffer';
        xhr.onload = () => {
          if (xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300)) {
            const buf = xhr.response as ArrayBuffer;
            if (buf && buf.byteLength > 0) {
              resolve({
                buffer: buf,
                mimeType: xhr.getResponseHeader('content-type') || 'application/octet-stream',
              });
              return;
            }
          }
          reject(new Error('Ressource locale inaccessible ou expirée. Veuillez la régénérer.'));
        };
        xhr.onerror = () => {
          reject(
            new Error(
              err instanceof Error && err.message !== 'Failed to fetch'
                ? err.message
                : 'Impossible de lire la ressource audio/vidéo locale. Régénérez-la puis réessayez.'
            )
          );
        };
        xhr.send();
      });
    }
    throw new Error(
      err instanceof Error && !/failed to fetch/i.test(err.message)
        ? err.message
        : 'Erreur réseau lors de la lecture du fichier.'
    );
  }
}

/**
 * Downloads any blob:, data:, or URL resource via the HTTP relay so mobile browsers/WebViews
 * receive proper Content-Type and Content-Disposition filename headers instead of <uuid>.bin.
 */
export async function triggerUrlSourceDownload(
  sourceUrl: string,
  filename: string,
  options?: { convertToMp3?: boolean }
): Promise<void> {
  const { buffer, mimeType } = await readSourceUrlToArrayBuffer(sourceUrl);
  const blob = new Blob([buffer], { type: mimeType });
  await triggerSafeDownload(blob, filename, options);
}

async function normalizeAudioBufferToWavOrSourceBlob(
  arrayBuffer: ArrayBuffer,
  mimeType?: string
): Promise<Blob> {
  const headerBytes = new Uint8Array(arrayBuffer.slice(0, 12));
  if (hasRiffWaveHeader(headerBytes)) {
    return new Blob([arrayBuffer], { type: 'audio/wav' });
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return new Blob([arrayBuffer], { type: mimeType || 'audio/wav' });
  }

  const audioCtx = new AudioCtx();
  try {
    const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    return audioBufferToWavBlob(decodedBuffer);
  } catch {
    return new Blob([arrayBuffer], { type: mimeType || 'audio/wav' });
  } finally {
    audioCtx.close().catch(() => {});
  }
}

/**
 * Converts a local Blob to a clean 16-bit PCM WAV file (with RIFF LIST INFO tags)
 * and downloads it directly without doing any fetch(blob:...) round-trip.
 */
export async function exportAudioBlobAsWav(
  sourceBlob: Blob,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<void> {
  const downloadName = buildCleanWavFilename(rawName);
  const arrayBuffer = await sourceBlob.arrayBuffer();
  const wavBlob = await normalizeAudioBufferToWavOrSourceBlob(arrayBuffer, sourceBlob.type || 'audio/wav');
  await triggerSafeDownload(wavBlob, downloadName, { metadata });
}

/**
 * Downsamples oversized WAV blobs to mono 22.05 kHz PCM WAV before server upload
 * so mobile 4G video compilation stays fast and below Cloud Run size limits.
 */
export async function compressWavForUpload(
  sourceBlob: Blob,
  targetSampleRate = 22050,
  thresholdBytes = 2.5 * 1024 * 1024
): Promise<Blob> {
  if (sourceBlob.size <= thresholdBytes) {
    return sourceBlob;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return sourceBlob;

  const ctx = new AudioCtx();
  try {
    const ab = await sourceBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    const outFrames = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offline = new OfflineAudioContext(1, outFrames, targetSampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const compact = audioBufferToWavBlob(rendered);
    return compact.size < sourceBlob.size ? compact : sourceBlob;
  } catch {
    return sourceBlob;
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Encodes audio larger than ~350 KB into a compact 128 kbps MP3 before uploading
 * to the video compiler endpoint (reduces 5-10 MB WAVs down to ~0.4 MB on mobile 4G).
 */
export async function compressAudioForVideoUpload(sourceBlob: Blob): Promise<Blob> {
  const isAlreadyCompressed =
    sourceBlob.type.includes('mp3') ||
    sourceBlob.type.includes('mpeg') ||
    sourceBlob.type.includes('aac') ||
    sourceBlob.type.includes('mp4');
  if (isAlreadyCompressed && sourceBlob.size <= 10 * 1024 * 1024) {
    return sourceBlob;
  }
  if (sourceBlob.size <= 350 * 1024) {
    return sourceBlob;
  }
  try {
    const mp3 = await encodeAudioBlobToMp3Locally(sourceBlob, 128);
    return mp3.size > 0 && mp3.size < sourceBlob.size ? mp3 : sourceBlob;
  } catch {
    return await compressWavForUpload(sourceBlob, 22050, 1.5 * 1024 * 1024);
  }
}

/**
 * Extracts and compresses audio locally into a lightweight mono 16 kHz MP3 for /api/transcribe.
 * Shrinks 30–100 MB videos & WAVs down to ~0.5–4 MB so Cloud Run 32 MB limits and slow 4G resets are avoided.
 */
export async function prepareAudioBlobForTranscription(
  sourceBlob: Blob,
  sourceName = 'media'
): Promise<{ blob: Blob; filename: string; extractedLocally: boolean }> {
  const lowerName = (sourceName || '').toLowerCase();
  const mime = (sourceBlob.type || '').toLowerCase();
  const isVideoFile =
    mime.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(lowerName);
  const isSmallCompressedAudio =
    !isVideoFile &&
    (mime.includes('mpeg') ||
      mime.includes('mp3') ||
      mime.includes('mp4') ||
      mime.includes('aac') ||
      mime.includes('ogg') ||
      /\.(mp3|m4a|aac|ogg)$/i.test(lowerName)) &&
    sourceBlob.size <= 8 * 1024 * 1024;

  if (isSmallCompressedAudio) {
    return { blob: sourceBlob, filename: sourceName || 'audio.mp3', extractedLocally: false };
  }

  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (AudioCtx) {
    const ctx = new AudioCtx();
    try {
      const ab = await sourceBlob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      const targetRate = 16000;
      const outFrames = Math.max(1, Math.ceil(decoded.duration * targetRate));
      const offline = new OfflineAudioContext(1, outFrames, targetRate);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start(0);
      const monoBuffer = await offline.startRendering();

      const monoInt16 = float32ToInt16(monoBuffer.getChannelData(0));
      // Keep output comfortably under Gemini inlineData (~14 MB) & Cloud Run (32 MB) limits
      const kbps = decoded.duration > 1500 ? 32 : 64;
      const encoder = new Mp3Encoder(1, targetRate, kbps);
      const chunkSize = 1152;
      const mp3Parts: Uint8Array[] = [];

      for (let i = 0; i < monoInt16.length; i += chunkSize) {
        const encoded = encoder.encodeBuffer(monoInt16.subarray(i, i + chunkSize));
        if (encoded.length > 0) {
          mp3Parts.push(new Uint8Array(encoded));
        }
      }
      const flushed = encoder.flush();
      if (flushed.length > 0) {
        mp3Parts.push(new Uint8Array(flushed));
      }

      const mp3Blob = new Blob(mp3Parts as BlobPart[], { type: 'audio/mpeg' });
      if (mp3Blob.size > 0 && mp3Blob.size < sourceBlob.size) {
        const cleanBase =
          (sourceName || 'transcription')
            .replace(/\.(mp4|mov|webm|mkv|avi|m4v|wav|mp3|m4a|ogg|aac|bin)$/i, '')
            .trim() || 'transcription';
        return {
          blob: mp3Blob,
          filename: `${cleanBase}.mp3`,
          extractedLocally: true,
        };
      }
    } catch (decodeErr) {
      console.warn('Local transcription audio extraction fallback:', decodeErr);
    } finally {
      ctx.close().catch(() => {});
    }
  }

  // Guard against Cloud Run's hard 32 MB HTTP request payload limit if extraction failed
  if (sourceBlob.size > 28 * 1024 * 1024) {
    const sizeMb = (sourceBlob.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `Ce fichier (${sizeMb} Mo) dépasse la limite de transfert serveur (28 Mo) et sa piste audio n'a pas pu être extraite localement. Importez directement la piste audio (.mp3/.m4a) ou une vidéo plus courte.`
    );
  }

  return { blob: sourceBlob, filename: sourceName || 'media.bin', extractedLocally: false };
}

/**
 * Fetches an audio data URL / URL, converts it to a true 16-bit PCM WAV Blob
 * with RIFF LIST INFO tags, and downloads it as `<name>.wav`.
 */
export async function exportAudioDataAsWav(
  sourceUrl: string,
  rawName: string,
  metadata?: AudioMetadataOptions
): Promise<void> {
  const { buffer, mimeType } = await readSourceUrlToArrayBuffer(sourceUrl);
  await exportAudioBlobAsWav(new Blob([buffer], { type: mimeType }), rawName, metadata);
}

/**
 * Adapte la durée d'une voix off à la longueur cible (ex: durée d'un morceau musical)
 * via FFmpeg atempo (préservation de la hauteur / pitch vocal naturel).
 */
export async function adaptAudioDurationToTarget(
  sourceBlob: Blob,
  targetDurationSec: number,
  sourceDurationSec?: number
): Promise<{
  blob: Blob;
  durationSec: number;
  tempoRatio: number;
  clamped: boolean;
}> {
  const uploadBlob = await compressWavForUpload(sourceBlob, 22050, 8 * 1024 * 1024);
  const ext = uploadBlob.type.includes('mp3') || uploadBlob.type.includes('mpeg')
    ? 'mp3'
    : uploadBlob.type.includes('mp4') || uploadBlob.type.includes('m4a')
    ? 'm4a'
    : 'wav';

  const formData = new FormData();
  formData.append('file', uploadBlob, `voice-adapt.${ext}`);
  formData.append('targetDurationSec', String(Math.max(1.5, targetDurationSec)));
  if (typeof sourceDurationSec === 'number' && Number.isFinite(sourceDurationSec) && sourceDurationSec > 0) {
    formData.append('sourceDurationSec', String(sourceDurationSec));
  }

  const res = await authFetch('/api/adapt-audio-duration', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    let errDetail = "Impossible d'adapter la durée de la voix off.";
    try {
      const txt = await res.text();
      if (txt && !txt.trim().startsWith('<')) {
        const parsed = JSON.parse(txt);
        if (parsed?.error) errDetail = parsed.error;
      }
    } catch {
      // ignore fallback
    }
    throw new Error(errDetail);
  }

  const outBuf = await res.arrayBuffer();
  if (!outBuf || outBuf.byteLength === 0) {
    throw new Error('Fichier audio adapté vide.');
  }

  const appliedDuration = parseFloat(res.headers.get('X-Applied-Duration') || '') || targetDurationSec;
  const appliedTempo = parseFloat(res.headers.get('X-Applied-Tempo') || '') || 1;
  const clamped = res.headers.get('X-Clamped') === 'true';

  return {
    blob: new Blob([outBuf], { type: 'audio/wav' }),
    durationSec: appliedDuration,
    tempoRatio: appliedTempo,
    clamped,
  };
}

/**
 * Copies a File (e.g. picked on Android WebView/Chrome via content:// URI)
 * immediately into an in-memory ArrayBuffer-backed File so Android cannot
 * revoke read permissions later (NotReadableError).
 */
export async function materializeFileSafely(
  file: File,
  maxBytes = 180 * 1024 * 1024
): Promise<File> {
  if (!file) return file;
  if (file.size > maxBytes) {
    return file;
  }
  try {
    const buf = await file.arrayBuffer();
    const resolvedType =
      file.type && file.type !== 'application/octet-stream'
        ? file.type
        : inferMimeFromFilename(file.name, file.type);
    return new File([buf], file.name, {
      type: resolvedType,
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  }
}

export async function materializeFilesSafely(
  files: File[],
  maxBytesPerFile = 180 * 1024 * 1024
): Promise<File[]> {
  return Promise.all(files.map((f) => materializeFileSafely(f, maxBytesPerFile)));
}

