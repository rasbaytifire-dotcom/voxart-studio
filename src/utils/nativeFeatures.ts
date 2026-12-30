import {
  getAndroidBlobDownloader,
  readSourceUrlToArrayBuffer,
  sanitizeNativeMimeType,
  saveBlobViaAndroidBridge,
} from './audioExport';
import { cacheRecentAudioFromUrl, cacheRecentText } from './recentOfflineCache';

export interface NativeFeaturePrefs {
  autoExportToPhone: boolean;
  hapticsEnabled: boolean;
  keepScreenAwake: boolean;
  backgroundAudioEnabled: boolean;
  offlineRecentCacheEnabled: boolean;
}

const PREFS_KEY = 'voxart_native_feature_prefs_v1';

const DEFAULT_PREFS: NativeFeaturePrefs = {
  autoExportToPhone: false,
  hapticsEnabled: true,
  keepScreenAwake: false,
  backgroundAudioEnabled: true,
  offlineRecentCacheEnabled: true,
};

export function loadNativePrefs(): NativeFeaturePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<NativeFeaturePrefs>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNativePrefs(patch: Partial<NativeFeaturePrefs>): NativeFeaturePrefs {
  const next = { ...loadNativePrefs(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  if (typeof patch.keepScreenAwake === 'boolean') {
    void applyKeepScreenAwake(patch.keepScreenAwake);
  }
  if (patch.backgroundAudioEnabled === false) {
    stopMediaSessionAndNative();
  }
  return next;
}

export function hasEnhancedNativeBridge(): boolean {
  const bridge = getAndroidBlobDownloader();
  return Boolean(bridge && typeof bridge.getNativeCapabilitiesVersion === 'function');
}

export function triggerHaptic(type: 'light' | 'medium' | 'success' | 'warning' | 'error' = 'light'): void {
  if (!loadNativePrefs().hapticsEnabled) return;
  const bridge = getAndroidBlobDownloader();
  if (bridge?.haptic) {
    try {
      bridge.haptic(type);
      return;
    } catch {
      // fallback below
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      const pattern =
        type === 'success'
          ? [18, 35, 24]
          : type === 'error'
            ? [35, 35, 35]
            : type === 'medium' || type === 'warning'
              ? 28
              : 14;
      navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }
}

let activeWebWakeLock: { release?: () => Promise<void> } | null = null;
let tempKeepAwakeDepth = 0;

async function syncWakeLockState(): Promise<void> {
  const shouldKeepAwake = loadNativePrefs().keepScreenAwake || tempKeepAwakeDepth > 0;
  const bridge = getAndroidBlobDownloader();
  if (bridge?.setKeepScreenOn) {
    try {
      bridge.setKeepScreenOn(shouldKeepAwake);
    } catch {
      // ignore
    }
  }
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release?: () => Promise<void> }> } }) : null;
  if (!nav?.wakeLock) return;
  try {
    if (shouldKeepAwake && !activeWebWakeLock) {
      activeWebWakeLock = await nav.wakeLock.request('screen');
    } else if (!shouldKeepAwake && activeWebWakeLock) {
      await activeWebWakeLock.release?.();
      activeWebWakeLock = null;
    }
  } catch {
    // Wake Lock unsupported or denied
  }
}

export async function applyKeepScreenAwake(enabled: boolean): Promise<void> {
  void enabled;
  await syncWakeLockState();
}

export function pushKeepScreenAwake(): () => void {
  tempKeepAwakeDepth += 1;
  void syncWakeLockState();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    tempKeepAwakeDepth = Math.max(0, tempKeepAwakeDepth - 1);
    void syncWakeLockState();
  };
}

export function openLastExportedFile(): boolean {
  const bridge = getAndroidBlobDownloader();
  if (bridge?.openLastSavedFile) {
    try {
      return Boolean(bridge.openLastSavedFile());
    } catch {
      return false;
    }
  }
  return false;
}

export function canUseNativeAppLock(): boolean {
  const bridge = getAndroidBlobDownloader();
  if (bridge?.canUseAppLock) {
    try {
      return Boolean(bridge.canUseAppLock());
    } catch {
      return false;
    }
  }
  return false;
}

export function isNativeAppLockEnabled(): boolean {
  const bridge = getAndroidBlobDownloader();
  if (bridge?.isAppLockEnabled) {
    try {
      return Boolean(bridge.isAppLockEnabled());
    } catch {
      return false;
    }
  }
  return false;
}

export function setNativeAppLockEnabled(enabled: boolean): boolean {
  const bridge = getAndroidBlobDownloader();
  if (bridge?.setAppLockEnabled) {
    try {
      return Boolean(bridge.setAppLockEnabled(enabled));
    } catch {
      return false;
    }
  }
  return false;
}

export function syncMediaSessionAndNative(title: string, subtitle: string, isPlaying: boolean): void {
  if (!loadNativePrefs().backgroundAudioEnabled) return;
  const cleanTitle = (title || 'VoxArt Studio').slice(0, 80);
  const cleanSub = (subtitle || 'Lecture audio').slice(0, 80);
  const bridge = getAndroidBlobDownloader();
  if (bridge?.updateMediaPlayback) {
    try {
      bridge.updateMediaPlayback(cleanTitle, cleanSub, isPlaying);
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      const ms = navigator.mediaSession;
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: cleanTitle,
          artist: cleanSub,
          album: 'VoxArt Studio',
        });
      }
      ms.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // ignore
    }
  }
}

export function stopMediaSessionAndNative(): void {
  const bridge = getAndroidBlobDownloader();
  if (bridge?.stopMediaPlayback) {
    try {
      bridge.stopMediaPlayback();
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = 'none';
    } catch {
      // ignore
    }
  }
}

let activeAudioEl: HTMLAudioElement | null = null;
let globalAudioBridgeInstalled = false;

function deriveAudioTitle(el: HTMLAudioElement): string {
  const attr = el.getAttribute('data-title') || el.title || el.getAttribute('aria-label');
  if (attr && attr.trim()) return attr.trim();
  return 'Lecture VoxArt';
}

export function installGlobalNativeAudioBridge(): void {
  if (typeof window === 'undefined' || globalAudioBridgeInstalled) return;
  globalAudioBridgeInstalled = true;

  const w = window as unknown as {
    __voxartMediaControl?: (action: string) => void;
  };

  w.__voxartMediaControl = (action: string) => {
    const el = activeAudioEl || document.querySelector('audio');
    if (!el) return;
    if (action === 'play') {
      void el.play().catch(() => {});
    } else if (action === 'pause') {
      el.pause();
    } else if (action === 'toggle') {
      if (el.paused) {
        void el.play().catch(() => {});
      } else {
        el.pause();
      }
    } else if (action === 'prev') {
      el.currentTime = Math.max(0, (el.currentTime || 0) - 10);
    } else if (action === 'next') {
      el.currentTime = Math.min(el.duration || 0, (el.currentTime || 0) + 10);
    } else if (action === 'stop') {
      el.pause();
      stopMediaSessionAndNative();
    }
  };

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => w.__voxartMediaControl?.('play'));
      navigator.mediaSession.setActionHandler('pause', () => w.__voxartMediaControl?.('pause'));
      navigator.mediaSession.setActionHandler('seekbackward', () => w.__voxartMediaControl?.('prev'));
      navigator.mediaSession.setActionHandler('seekforward', () => w.__voxartMediaControl?.('next'));
      navigator.mediaSession.setActionHandler('stop', () => w.__voxartMediaControl?.('stop'));
    } catch {
      // ignore unsupported action handlers
    }
  }

  document.addEventListener(
    'play',
    (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLAudioElement)) return;
      activeAudioEl = target;
      const title = deriveAudioTitle(target);
      syncMediaSessionAndNative(title, 'VoxArt Studio', true);
      if (loadNativePrefs().offlineRecentCacheEnabled && target.currentSrc) {
        void cacheRecentAudioFromUrl(target.currentSrc, title);
      }
    },
    true
  );

  document.addEventListener(
    'pause',
    (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLAudioElement)) return;
      if (activeAudioEl === target && !target.ended) {
        syncMediaSessionAndNative(deriveAudioTitle(target), 'En pause', false);
      }
    },
    true
  );

  document.addEventListener(
    'ended',
    (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLAudioElement)) return;
      if (activeAudioEl === target) {
        stopMediaSessionAndNative();
      }
    },
    true
  );

  // Apply persisted keep-screen-awake on startup
  if (loadNativePrefs().keepScreenAwake) {
    void syncWakeLockState();
  }
}

export async function autoExportLibraryItemIfEnabled(
  project: string,
  category: 'audios' | 'texts' | 'videos' | 'images',
  name: string,
  data: string
): Promise<void> {
  const prefs = loadNativePrefs();

  if (prefs.offlineRecentCacheEnabled && category === 'texts' && data) {
    void cacheRecentText(`${project}_${name}`, name, data);
  }

  if (!prefs.autoExportToPhone) return;
  if (!getAndroidBlobDownloader()) return;

  try {
    let blob: Blob;
    let fileName = (name || 'VoxArt_Export').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim();

    if (category === 'texts') {
      if (!/\.(txt|srt|vtt|md)$/i.test(fileName)) {
        const isSrt = /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(data || '');
        fileName = `${fileName}${isSrt ? '.srt' : '.txt'}`;
      }
      blob = new Blob([data || ''], {
        type: fileName.endsWith('.srt') ? 'application/x-subrip' : 'text/plain; charset=utf-8',
      });
    } else {
      const { buffer, mimeType } = await readSourceUrlToArrayBuffer(data);
      const extMatch = fileName.match(/\.[a-z0-9]{2,5}$/i);
      if (!extMatch) {
        const ext =
          category === 'images'
            ? mimeType.includes('jpeg')
              ? '.jpg'
              : mimeType.includes('webp')
                ? '.webp'
                : '.png'
            : category === 'videos'
              ? '.mp4'
              : mimeType.includes('wav')
                ? '.wav'
                : mimeType.includes('mp4') || mimeType.includes('aac')
                  ? '.m4a'
                  : '.mp3';
        fileName = `${fileName}${ext}`;
      }
      blob = new Blob([buffer], { type: sanitizeNativeMimeType(fileName, mimeType) });
    }

    const saveTarget =
      category === 'images'
        ? 'gallery'
        : category === 'audios'
          ? 'music'
          : category === 'videos'
            ? 'movies'
            : 'downloads';

    await saveBlobViaAndroidBridge(blob, fileName, sanitizeNativeMimeType(fileName, blob.type), {
      saveTarget,
      projectFolder: project,
    });
  } catch {
    // Silent best-effort auto-export — never block library saving
  }
}
