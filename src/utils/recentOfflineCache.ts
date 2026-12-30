export interface RecentOfflineEntry {
  key: string;
  title: string;
  kind: 'audio' | 'text' | 'image';
  sizeBytes: number;
  cachedAt: string;
}

const CACHE_NAME = 'voxart-recent-offline-v1';
const INDEX_KEY = 'voxart_recent_offline_index_v1';
const MAX_ITEMS = 25;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024; // 40 MB safety cap

function readIndex(): RecentOfflineEntry[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeIndex(entries: RecentOfflineEntry[]): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(entries));
  } catch {
    // quota full — ignore safely
  }
}

async function pruneIfNeeded(entries: RecentOfflineEntry[]): Promise<RecentOfflineEntry[]> {
  let list = [...entries].sort((a, b) => b.cachedAt.localeCompare(a.cachedAt));
  let total = list.reduce((sum, e) => sum + (e.sizeBytes || 0), 0);
  const removed: RecentOfflineEntry[] = [];

  while (list.length > MAX_ITEMS || (total > MAX_TOTAL_BYTES && list.length > 1)) {
    const victim = list.pop();
    if (!victim) break;
    removed.push(victim);
    total -= victim.sizeBytes || 0;
  }

  if (removed.length > 0 && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(removed.map((r) => cache.delete(r.key)));
    } catch {
      // ignore
    }
  }
  return list;
}

export async function cacheRecentMediaBlob(
  id: string,
  title: string,
  kind: 'audio' | 'text' | 'image',
  blob: Blob
): Promise<boolean> {
  if (typeof caches === 'undefined' || !blob || blob.size === 0) return false;
  if (blob.size > 15 * 1024 * 1024) return false; // skip huge files

  const key = `/__voxart_recent__/${encodeURIComponent(id)}`;
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(
      key,
      new Response(blob, {
        headers: {
          'Content-Type': blob.type || (kind === 'text' ? 'text/plain; charset=utf-8' : 'application/octet-stream'),
          'X-VoxArt-Title': encodeURIComponent(title),
        },
      })
    );
    const existing = readIndex().filter((e) => e.key !== key);
    const updated = await pruneIfNeeded([
      {
        key,
        title,
        kind,
        sizeBytes: blob.size,
        cachedAt: new Date().toISOString(),
      },
      ...existing,
    ]);
    writeIndex(updated);
    return true;
  } catch {
    return false;
  }
}

export async function cacheRecentAudioFromUrl(url: string, title: string): Promise<boolean> {
  if (!url || typeof caches === 'undefined') return false;
  if (!url.startsWith('blob:') && !url.startsWith('data:') && !url.startsWith('https://')) {
    return false;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    const blob = await res.blob();
    if (!blob || blob.size === 0 || blob.size > 15 * 1024 * 1024) return false;
    const id = `audio_${title.slice(0, 32)}_${blob.size}`;
    return cacheRecentMediaBlob(id, title, 'audio', blob);
  } catch {
    return false;
  }
}

export async function cacheRecentText(id: string, title: string, text: string): Promise<boolean> {
  if (!text) return false;
  const blob = new Blob([text], { type: 'text/plain; charset=utf-8' });
  return cacheRecentMediaBlob(`text_${id}`, title, 'text', blob);
}

export function getRecentOfflineEntries(): RecentOfflineEntry[] {
  return readIndex();
}

export function getRecentOfflineStats(): { count: number; totalBytes: number } {
  const list = readIndex();
  return {
    count: list.length,
    totalBytes: list.reduce((sum, e) => sum + (e.sizeBytes || 0), 0),
  };
}

export async function clearRecentOfflineCache(): Promise<void> {
  try {
    localStorage.removeItem(INDEX_KEY);
  } catch {
    // ignore
  }
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(CACHE_NAME);
    } catch {
      // ignore
    }
  }
}
