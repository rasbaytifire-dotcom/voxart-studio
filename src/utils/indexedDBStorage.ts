/**
 * VoxArt Studio - High-Capacity Offline Storage Engine (IndexedDB)
 * Stores heavy audio, video, and photo/image Blobs cleanly outside localStorage's 5MB limit
 * and keeps project state + metadata fast & responsive on mobile devices.
 */

const DB_NAME = 'voxart_studio_db';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_AUDIO_BLOBS = 'audio_blobs';
const STORE_MEDIA_BLOBS = 'media_blobs';

export const IDB_MEDIA_PREFIX = 'idb://media/';

const objectUrlCache = new Map<string, string>();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported in this environment'));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO_BLOBS)) {
        db.createObjectStore(STORE_AUDIO_BLOBS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA_BLOBS)) {
        db.createObjectStore(STORE_MEDIA_BLOBS, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function isIdbMediaUri(uri?: string | null): boolean {
  return typeof uri === 'string' && uri.startsWith(IDB_MEDIA_PREFIX);
}

function extractIdbKey(uri: string): string {
  return uri.startsWith(IDB_MEDIA_PREFIX) ? uri.slice(IDB_MEDIA_PREFIX.length) : uri;
}

function dataUrlToBlobSync(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid data URL');
  }
  const meta = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeType = meta.split(';')[0] || 'application/octet-stream';
  if (/;base64/i.test(meta)) {
    const clean = payload.replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }
  return new Blob([decodeURIComponent(payload)], { type: mimeType });
}

export async function saveMediaBlob(key: string, blob: Blob): Promise<string> {
  const cleanKey = key.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA_BLOBS, 'readwrite');
    const store = tx.objectStore(STORE_MEDIA_BLOBS);
    store.put({
      key: cleanKey,
      blob,
      mimeType: blob.type || 'application/octet-stream',
      size: blob.size,
      timestamp: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const uri = `${IDB_MEDIA_PREFIX}${cleanKey}`;
  const prevUrl = objectUrlCache.get(uri);
  if (prevUrl) {
    URL.revokeObjectURL(prevUrl);
    objectUrlCache.delete(uri);
  }
  return uri;
}

export async function getMediaBlobByUri(uri: string): Promise<Blob | null> {
  if (!uri) return null;
  try {
    const key = extractIdbKey(uri);
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_BLOBS, 'readonly');
      const store = tx.objectStore(STORE_MEDIA_BLOBS);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve(req.result?.blob instanceof Blob ? req.result.blob : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('IndexedDB getMediaBlobByUri fallback:', e);
    return null;
  }
}

export async function deleteMediaBlobByUri(uri: string): Promise<void> {
  if (!isIdbMediaUri(uri)) return;
  try {
    const prevUrl = objectUrlCache.get(uri);
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
      objectUrlCache.delete(uri);
    }
    const key = extractIdbKey(uri);
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_BLOBS, 'readwrite');
      tx.objectStore(STORE_MEDIA_BLOBS).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup errors
  }
}

/**
 * Resolves an idb://media/... URI into a reusable Object URL for <img>, <video>, <audio>.
 * Non-IDB URLs (data:, blob:, https:) are returned unchanged.
 */
export async function resolveMediaSourceUrl(src: string): Promise<string> {
  if (!isIdbMediaUri(src)) return src;
  const cached = objectUrlCache.get(src);
  if (cached) return cached;
  const blob = await getMediaBlobByUri(src);
  if (!blob) return '';
  const objUrl = URL.createObjectURL(blob);
  objectUrlCache.set(src, objUrl);
  return objUrl;
}

/**
 * Offloads heavy Base64 data URLs (> 160 KB) to IndexedDB and returns `idb://media/...`.
 * Small strings remain intact; failures safely return the original dataUrl.
 */
export async function offloadHeavyMediaDataUrl(
  dataUrlOrUri: string,
  keyHint: string,
  minLengthBytes = 160_000
): Promise<string> {
  if (!dataUrlOrUri || isIdbMediaUri(dataUrlOrUri)) return dataUrlOrUri;
  if (!dataUrlOrUri.startsWith('data:') || dataUrlOrUri.length < minLengthBytes) {
    return dataUrlOrUri;
  }
  try {
    const blob = dataUrlToBlobSync(dataUrlOrUri);
    const uniqueKey = `${keyHint}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    return await saveMediaBlob(uniqueKey, blob);
  } catch (err) {
    console.warn('offloadHeavyMediaDataUrl fallback to inline:', err);
    return dataUrlOrUri;
  }
}

/**
 * Creates a lightweight JPEG thumbnail (~<= 15KB) from an image Data URL or Blob
 * so previews render instantaneously even when full-res binary lives in IndexedDB.
 */
export async function createImageThumbnailDataUrl(
  source: string | Blob,
  maxDim = 220
): Promise<string | undefined> {
  if (typeof document === 'undefined') return undefined;
  const srcUrl = source instanceof Blob ? URL.createObjectURL(source) : source;
  const shouldRevoke = source instanceof Blob;
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = srcUrl;
    });
    if (!img || !img.naturalWidth || !img.naturalHeight) return undefined;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(32, Math.round(img.naturalWidth * scale));
    const h = Math.max(32, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return undefined;
  } finally {
    if (shouldRevoke) URL.revokeObjectURL(srcUrl);
  }
}

export async function saveAudioBlob(key: string, blob: Blob, metadata?: Record<string, any>): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO_BLOBS, 'readwrite');
      const store = tx.objectStore(STORE_AUDIO_BLOBS);
      store.put({
        key,
        blob,
        timestamp: Date.now(),
        metadata: metadata || {}
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('IndexedDB saveAudioBlob fallback:', e);
  }
}

export async function getAudioBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO_BLOBS, 'readonly');
      const store = tx.objectStore(STORE_AUDIO_BLOBS);
      const req = store.get(key);
      req.onsuccess = () => {
        if (req.result && req.result.blob) {
          resolve(req.result.blob);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('IndexedDB getAudioBlob fallback:', e);
    return null;
  }
}

export async function saveProjectOffline(project: { id: string; [key: string]: any }): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      store.put({
        ...project,
        updatedAt: Date.now()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('IndexedDB saveProjectOffline fallback:', e);
  }
}

export async function getAllProjectsOffline(): Promise<any[]> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('IndexedDB getAllProjectsOffline fallback:', e);
    return [];
  }
}

export async function deleteProjectOffline(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('IndexedDB deleteProjectOffline fallback:', e);
  }
}
