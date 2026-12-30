/**
 * VoxArt Studio - Full Local Data Backup & Restore Utility
 * Exports and restores localStorage settings + IndexedDB projects & media blobs
 * so users keep all local work across APK reinstallations or device changes.
 */

import { getAndroidBlobDownloader, saveBlobViaAndroidBridge } from './audioExport';

const IDB_NAME = 'voxart_studio_db';
const IDB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_AUDIO_BLOBS = 'audio_blobs';
const STORE_MEDIA_BLOBS = 'media_blobs';

const BACKUP_FORMAT = 'voxart-full-backup';
const BACKUP_SCHEMA_VERSION = 1;
const MAX_TOTAL_MEDIA_BYTES = 40 * 1024 * 1024; // 40 MB safe cap for single JSON file on mobile

const SKIP_LOCAL_STORAGE_KEYS = new Set([
  'voxart_client_version',
  'voxart_client_build_id',
]);

interface SerializedBlobRecord {
  key: string;
  mimeType: string;
  size: number;
  timestamp?: number;
  base64: string;
}

interface FullBackupPayload {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  localStorage: Record<string, string>;
  indexedDB: {
    projects: any[];
    audioBlobs: SerializedBlobRecord[];
    mediaBlobs: SerializedBlobRecord[];
  };
  skippedBlobsCount?: number;
}

export interface BackupExportSummary {
  fileName: string;
  settingsCount: number;
  projectsCount: number;
  blobsCount: number;
  skippedBlobsCount: number;
  sizeBytes: number;
  savedViaApk: boolean;
}

export interface BackupRestoreSummary {
  settingsRestored: number;
  projectsRestored: number;
  blobsRestored: number;
}

function isSensitiveKey(key: string): boolean {
  if (SKIP_LOCAL_STORAGE_KEYS.has(key)) return true;
  return /(api.?key|secret|token|password|credential)/i.test(key);
}

function openStudioDbIfExists(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (event) => {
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
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve) => {
    if (!db.objectStoreNames.contains(storeName)) {
      resolve([]);
      return;
    }
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function putAllToStore(db: IDBDatabase, storeName: string, items: any[]): Promise<number> {
  return new Promise((resolve) => {
    if (!db.objectStoreNames.contains(storeName) || items.length === 0) {
      resolve(0);
      return;
    }
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      let count = 0;
      for (const item of items) {
        if (item && typeof item === 'object') {
          store.put(item);
          count += 1;
        }
      }
      tx.oncomplete = () => resolve(count);
      tx.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Lecture du fichier impossible'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

export async function exportFullLocalBackup(options?: {
  includeMediaBlobs?: boolean;
}): Promise<BackupExportSummary> {
  const includeMediaBlobs = options?.includeMediaBlobs !== false;

  const lsData: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || isSensitiveKey(key)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) {
      lsData[key] = value;
    }
  }

  let projects: any[] = [];
  const audioBlobs: SerializedBlobRecord[] = [];
  const mediaBlobs: SerializedBlobRecord[] = [];
  let totalBlobBytes = 0;
  let skippedBlobsCount = 0;

  const db = await openStudioDbIfExists();
  if (db) {
    try {
      projects = await readAllFromStore<any>(db, STORE_PROJECTS);

      if (includeMediaBlobs) {
        const rawAudios = await readAllFromStore<any>(db, STORE_AUDIO_BLOBS);
        for (const rec of rawAudios) {
          const blob = rec?.blob instanceof Blob ? rec.blob : null;
          if (!blob || !rec?.key) continue;
          if (totalBlobBytes + blob.size > MAX_TOTAL_MEDIA_BYTES) {
            skippedBlobsCount += 1;
            continue;
          }
          const base64 = await blobToBase64(blob);
          audioBlobs.push({
            key: String(rec.key),
            mimeType: rec.mimeType || blob.type || 'audio/mpeg',
            size: blob.size,
            timestamp: rec.timestamp || Date.now(),
            base64,
          });
          totalBlobBytes += blob.size;
        }

        const rawMedias = await readAllFromStore<any>(db, STORE_MEDIA_BLOBS);
        for (const rec of rawMedias) {
          const blob = rec?.blob instanceof Blob ? rec.blob : null;
          if (!blob || !rec?.key) continue;
          if (totalBlobBytes + blob.size > MAX_TOTAL_MEDIA_BYTES) {
            skippedBlobsCount += 1;
            continue;
          }
          const base64 = await blobToBase64(blob);
          mediaBlobs.push({
            key: String(rec.key),
            mimeType: rec.mimeType || blob.type || 'application/octet-stream',
            size: blob.size,
            timestamp: rec.timestamp || Date.now(),
            base64,
          });
          totalBlobBytes += blob.size;
        }
      }
    } finally {
      db.close();
    }
  }

  const payload: FullBackupPayload = {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    localStorage: lsData,
    indexedDB: {
      projects,
      audioBlobs,
      mediaBlobs,
    },
    skippedBlobsCount,
  };

  const jsonText = JSON.stringify(payload);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `voxart_sauvegarde_complete_${dateStamp}.json`;

  let savedViaApk = false;
  if (getAndroidBlobDownloader()) {
    savedViaApk = await saveBlobViaAndroidBridge(blob, fileName, 'application/json', {
      saveTarget: 'downloads',
    });
  }

  if (!savedViaApk) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return {
    fileName,
    settingsCount: Object.keys(lsData).length,
    projectsCount: projects.length,
    blobsCount: audioBlobs.length + mediaBlobs.length,
    skippedBlobsCount,
    sizeBytes: blob.size,
    savedViaApk,
  };
}

export async function restoreFullLocalBackup(file: File): Promise<BackupRestoreSummary> {
  const rawText = await file.text();
  let parsed: Partial<FullBackupPayload> | null = null;
  try {
    parsed = JSON.parse(rawText) as Partial<FullBackupPayload>;
  } catch {
    throw new Error('Le fichier sélectionné n’est pas un JSON valide.');
  }

  if (!parsed || parsed.format !== BACKUP_FORMAT || typeof parsed !== 'object') {
    throw new Error(
      'Ce fichier ne correspond pas à une sauvegarde complète VoxArt Studio.'
    );
  }

  let settingsRestored = 0;
  if (parsed.localStorage && typeof parsed.localStorage === 'object') {
    for (const [key, value] of Object.entries(parsed.localStorage)) {
      if (!key || isSensitiveKey(key) || typeof value !== 'string') continue;
      try {
        localStorage.setItem(key, value);
        settingsRestored += 1;
      } catch {
        // Ignore quota errors on single oversized keys
      }
    }
  }

  let projectsRestored = 0;
  let blobsRestored = 0;
  const idbData = parsed.indexedDB;
  if (idbData && typeof idbData === 'object') {
    const db = await openStudioDbIfExists();
    if (db) {
      try {
        if (Array.isArray(idbData.projects) && idbData.projects.length > 0) {
          projectsRestored = await putAllToStore(
            db,
            STORE_PROJECTS,
            idbData.projects.filter((p) => p && typeof p === 'object' && 'id' in p)
          );
        }

        if (Array.isArray(idbData.audioBlobs) && idbData.audioBlobs.length > 0) {
          const decoded = idbData.audioBlobs
            .filter((r) => r && r.key && r.base64)
            .map((r) => ({
              key: r.key,
              blob: base64ToBlob(r.base64, r.mimeType),
              mimeType: r.mimeType || 'audio/mpeg',
              size: r.size || 0,
              timestamp: r.timestamp || Date.now(),
            }));
          blobsRestored += await putAllToStore(db, STORE_AUDIO_BLOBS, decoded);
        }

        if (Array.isArray(idbData.mediaBlobs) && idbData.mediaBlobs.length > 0) {
          const decoded = idbData.mediaBlobs
            .filter((r) => r && r.key && r.base64)
            .map((r) => ({
              key: r.key,
              blob: base64ToBlob(r.base64, r.mimeType),
              mimeType: r.mimeType || 'application/octet-stream',
              size: r.size || 0,
              timestamp: r.timestamp || Date.now(),
            }));
          blobsRestored += await putAllToStore(db, STORE_MEDIA_BLOBS, decoded);
        }
      } finally {
        db.close();
      }
    }
  }

  return {
    settingsRestored,
    projectsRestored,
    blobsRestored,
  };
}
