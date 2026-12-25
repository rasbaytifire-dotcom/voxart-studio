/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  deleteMediaBlobByUri,
  getAllProjectsOffline,
  getAudioBlob,
  getMediaBlobByUri,
  IDB_MEDIA_PREFIX,
  saveAudioBlob,
  saveMediaBlob,
  saveProjectOffline,
} from './indexedDBStorage';
import type {
  SlideAnimationStyle,
  SlideEffectStyle,
  SlideTransitionStyle,
} from './subtitleSettings';

export const SESSION_RECOVERY_STORAGE_KEY = 'voxart_session_recovery_v1';
export const RECOVERY_VOICE_BLOB_KEY = 'recovery_active_voice_blob';
export const RECOVERY_TRANS_SOURCE_KEY = 'recovery_trans_source_blob';
export const RECOVERY_TRANS_VOICE_KEY = 'recovery_trans_voice_blob';
export const RECOVERY_TRANS_MUSIC_KEY = 'recovery_trans_music_blob';
export const TRANSCRIPTION_DRAFT_STORAGE_KEY = 'voxart_transcription_draft_v1';
const IDB_RECOVERY_PROJECT_ID = 'active_session_recovery_v1';

export const SLAM_PROJECT_DRAFT_PREFIX = 'voxart_slam_project_draft_v1_';

export interface VisualMediaItem {
  id: string;
  type: 'image' | 'video';
  name: string;
  url: string;
  isPhoto?: boolean;
  date: number;
}

export interface SlamDraftSnapshot {
  poemTitle: string;
  poemText: string;
  cadenceWpm: number;
  targetDurationSec: number;
  selectedVoice: string;
  selectedProject: string;
  imagePrompt: string;
  bgMusicTitle?: string | null;
  bgMusicPresetId?: string | null;
  bgMusicVolume?: number;
  voiceVolume?: number;
  subtitleStyle?: 'dark_white' | 'gold_slam' | 'neon_cyan';
  subtitlePosition?: 'bottom' | 'center' | 'top';
  subtitleSize?: 'sm' | 'md' | 'lg';
  syncOffsetSec?: number;
  transitionStyle?: SlideTransitionStyle;
  animationStyle?: SlideAnimationStyle;
  effectStyle?: SlideEffectStyle;
  effectIntensity?: number;
  perPairTransitions?: Record<number, SlideTransitionStyle>;
  perSlideDurations?: Record<number, number>;
  perSlideStartTimes?: Record<number, number>;
  slideDurationSec?: number;
  autoFitSlidesToAudio?: boolean;
  voiceSourceTab?: 'tts' | 'upload' | 'library';
  activeVisualUrl?: string | null;
  activeVisualType?: 'image' | 'video' | null;
  visualMediaList?: VisualMediaItem[];
  updatedAt: number;
}

export interface TranscriptionSegmentSnapshot {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptionGallerySnapshot {
  id: string;
  type: 'image' | 'video';
  name: string;
  idbUri: string;
}

export interface TranscriptionDraftSnapshot {
  activeProjectName: string;
  rawText: string;
  segments: TranscriptionSegmentSnapshot[];
  isVideo: boolean;
  sourceFileName?: string | null;
  sourceMimeType?: string | null;
  hasSourceMediaBlob?: boolean;
  hasVoiceoverBlob?: boolean;
  voiceoverLabel?: string | null;
  voiceoverDuration?: number;
  voiceDelaySeconds?: number;
  hasMusicBlob?: boolean;
  selectedMusicId?: string;
  customMusicName?: string | null;
  musicDuration?: number;
  originalAudioVolume?: number;
  voiceVolume?: number;
  musicVolume?: number;
  videoAspectFormat?: '9:16' | '16:9' | '1:1';
  burnSubtitlesInExport?: boolean;
  coverImageLabel?: string | null;
  coverImagePrompt?: string;
  coverImageIdbUri?: string | null;
  selectedVisualId?: string | null;
  minSubtitleDuration?: number;
  maxCharsPerLine?: number;
  customExportTitle?: string;
  subtitleOnlyFromVideo?: boolean;
  visualGalleryItems?: TranscriptionGallerySnapshot[];
  updatedAt: number;
}

export interface SessionRecoverySnapshot {
  version: 1;
  updatedAt: number;
  workUpdatedAt?: number;
  crashedOrInterrupted: boolean;
  lastErrorSummary?: string;
  dismissedAt?: number;
  interfaceMode: 'hub' | 'classic';
  hashRoute: string;
  currentView: string;
  homeMode: string;
  text: string;
  saveTitle: string;
  selectedProject: string;
  domain: string;
  language: string;
  style: string;
  gender: string;
  voiceName: string;
  model: string;
  voicePitch: number;
  voiceVolume: number;
  backingVolume: number;
  backingTrackTitle?: string;
  hasAudioDraftBlob?: boolean;
  slamDraft?: SlamDraftSnapshot;
  transcriptionDraft?: TranscriptionDraftSnapshot;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeLocalStorageGet(key: string, fallback = ''): string {
  if (typeof window === 'undefined') return fallback;
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function safeLocalStorageSet(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

const DEFAULT_SNAPSHOT: SessionRecoverySnapshot = {
  version: 1,
  updatedAt: 0,
  crashedOrInterrupted: false,
  interfaceMode: 'hub',
  hashRoute: 'home',
  currentView: 'home',
  homeMode: 'single',
  text: '',
  saveTitle: 'Piste_01',
  selectedProject: '',
  domain: 'art',
  language: 'Français',
  style: '',
  gender: '',
  voiceName: 'Kore',
  model: 'gemini-3.8-flash-lite-tts',
  voicePitch: 1.0,
  voiceVolume: 1.0,
  backingVolume: 0.55,
};

export function loadSessionRecoverySnapshot(): SessionRecoverySnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_RECOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionRecoverySnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      ...DEFAULT_SNAPSHOT,
      ...parsed,
      version: 1,
    };
  } catch {
    return null;
  }
}

export async function loadSessionRecoverySnapshotAsync(): Promise<SessionRecoverySnapshot | null> {
  const local = loadSessionRecoverySnapshot();
  if (local) return local;
  try {
    const all = await getAllProjectsOffline();
    const record = all.find((p) => p?.id === IDB_RECOVERY_PROJECT_ID);
    if (record?.snapshot && typeof record.snapshot === 'object') {
      return {
        ...DEFAULT_SNAPSHOT,
        ...(record.snapshot as Partial<SessionRecoverySnapshot>),
        version: 1,
      };
    }
  } catch {
    // ignore IDB fallback errors
  }
  return null;
}

export function saveSessionRecoverySnapshot(
  patch: Partial<SessionRecoverySnapshot>,
  options?: { syncIdb?: boolean }
): SessionRecoverySnapshot {
  const existing = loadSessionRecoverySnapshot() || { ...DEFAULT_SNAPSHOT };
  const now = Date.now();
  const hasRealWorkPatch =
    (typeof patch.text === 'string' && patch.text !== existing.text) ||
    patch.hasAudioDraftBlob !== undefined ||
    patch.slamDraft !== undefined ||
    patch.transcriptionDraft !== undefined ||
    patch.crashedOrInterrupted === true;

  const next: SessionRecoverySnapshot = {
    ...existing,
    ...patch,
    version: 1,
    updatedAt: now,
    workUpdatedAt:
      patch.workUpdatedAt !== undefined
        ? patch.workUpdatedAt
        : hasRealWorkPatch
        ? now
        : existing.workUpdatedAt,
  };

  safeLocalStorageSet(SESSION_RECOVERY_STORAGE_KEY, JSON.stringify(next));

  // Keep lightweight autosave keys in sync for backward compatibility
  if (typeof patch.text === 'string') {
    safeLocalStorageSet('voxart_autosave_text', patch.text);
    const timeStr = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    safeLocalStorageSet('voxart_autosave_time', timeStr);
  }

  if (options?.syncIdb !== false) {
    saveProjectOffline({
      id: IDB_RECOVERY_PROJECT_ID,
      snapshot: next,
    }).catch(() => {});
  }

  return next;
}

export function saveSlamProjectDraft(
  projectName: string,
  slamDraft: Omit<SlamDraftSnapshot, 'updatedAt'>
): void {
  const safeName = (projectName || '').trim();
  if (!safeName || safeName === '__NEW__') return;
  const fullDraft: SlamDraftSnapshot = {
    ...slamDraft,
    selectedProject: safeName,
    updatedAt: Date.now(),
  };
  safeLocalStorageSet(`${SLAM_PROJECT_DRAFT_PREFIX}${encodeURIComponent(safeName)}`, JSON.stringify(fullDraft));
}

export function loadSlamProjectDraft(projectName: string): SlamDraftSnapshot | null {
  const safeName = (projectName || '').trim();
  if (!safeName || safeName === '__NEW__') return null;
  try {
    const raw = safeLocalStorageGet(`${SLAM_PROJECT_DRAFT_PREFIX}${encodeURIComponent(safeName)}`, '');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SlamDraftSnapshot;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSlamDraftSnapshot(slamDraft: Omit<SlamDraftSnapshot, 'updatedAt'>): void {
  const fullDraft: SlamDraftSnapshot = {
    ...slamDraft,
    updatedAt: Date.now(),
  };
  saveSessionRecoverySnapshot(
    {
      slamDraft: fullDraft,
    },
    { syncIdb: true }
  );
  if (slamDraft.selectedProject && slamDraft.selectedProject !== '__NEW__') {
    saveSlamProjectDraft(slamDraft.selectedProject, slamDraft);
  }
}

export function markSessionCrashIncident(reason: string): SessionRecoverySnapshot {
  const cleanReason = (reason || 'Incident inattendu').slice(0, 260);
  const existing = loadSessionRecoverySnapshot() || { ...DEFAULT_SNAPSHOT };
  const currentAutosaveText = safeLocalStorageGet('voxart_autosave_text', '');
  const nextText = existing.text || currentAutosaveText;

  return saveSessionRecoverySnapshot(
    {
      ...existing,
      text: nextText,
      crashedOrInterrupted: true,
      lastErrorSummary: cleanReason,
      dismissedAt: undefined,
    },
    { syncIdb: true }
  );
}

export function clearCrashFlagOnRecovery(): void {
  const existing = loadSessionRecoverySnapshot();
  if (!existing) return;
  const now = Date.now();
  saveSessionRecoverySnapshot(
    {
      crashedOrInterrupted: false,
      lastErrorSummary: undefined,
      dismissedAt: now,
    },
    { syncIdb: true }
  );
}

export function dismissRecoveryBanner(): void {
  const existing = loadSessionRecoverySnapshot();
  if (!existing) return;
  const now = Date.now();
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(TRANSCRIPTION_DRAFT_STORAGE_KEY);
    } catch {}
  }
  saveSessionRecoverySnapshot(
    {
      crashedOrInterrupted: false,
      lastErrorSummary: undefined,
      dismissedAt: now,
      workUpdatedAt: 0,
      text: '',
      hasAudioDraftBlob: false,
      slamDraft: undefined,
      transcriptionDraft: undefined,
    },
    { syncIdb: true }
  );
}

export async function saveRecoveryVoiceBlob(blob: Blob | null): Promise<void> {
  if (!blob || blob.size === 0) return;
  try {
    await saveAudioBlob(RECOVERY_VOICE_BLOB_KEY, blob, {
      mimeType: blob.type || 'audio/wav',
      size: blob.size,
      savedAt: Date.now(),
    });
    saveSessionRecoverySnapshot({ hasAudioDraftBlob: true }, { syncIdb: false });
  } catch {
    // ignore storage errors
  }
}

export async function loadRecoveryVoiceBlob(): Promise<Blob | null> {
  try {
    return await getAudioBlob(RECOVERY_VOICE_BLOB_KEY);
  } catch {
    return null;
  }
}

export function saveTranscriptionDraftSnapshot(
  draft: Omit<TranscriptionDraftSnapshot, 'updatedAt'>
): void {
  const fullDraft: TranscriptionDraftSnapshot = {
    ...draft,
    updatedAt: Date.now(),
  };
  safeLocalStorageSet(TRANSCRIPTION_DRAFT_STORAGE_KEY, JSON.stringify(fullDraft));
  saveSessionRecoverySnapshot(
    {
      transcriptionDraft: fullDraft,
    },
    { syncIdb: true }
  );
}

export function loadTranscriptionDraftSnapshot(): TranscriptionDraftSnapshot | null {
  try {
    const raw = safeLocalStorageGet(TRANSCRIPTION_DRAFT_STORAGE_KEY, '');
    if (raw) {
      const parsed = JSON.parse(raw) as TranscriptionDraftSnapshot;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  const snap = loadSessionRecoverySnapshot();
  return snap?.transcriptionDraft || null;
}

export function clearTranscriptionDraftSnapshot(): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(TRANSCRIPTION_DRAFT_STORAGE_KEY);
    } catch {}
  }
  const existing = loadSessionRecoverySnapshot();
  if (existing?.transcriptionDraft) {
    saveSessionRecoverySnapshot({ transcriptionDraft: undefined }, { syncIdb: true });
  }
  void deleteRecoveryMediaBlob(RECOVERY_TRANS_SOURCE_KEY);
  void deleteRecoveryMediaBlob(RECOVERY_TRANS_VOICE_KEY);
  void deleteRecoveryMediaBlob(RECOVERY_TRANS_MUSIC_KEY);
}

export async function saveRecoveryMediaBlob(key: string, blob: Blob | null): Promise<string | null> {
  if (!blob || blob.size === 0) return null;
  try {
    return await saveMediaBlob(key, blob);
  } catch {
    return null;
  }
}

export async function loadRecoveryMediaBlob(keyOrUri: string): Promise<Blob | null> {
  if (!keyOrUri) return null;
  try {
    const uri = keyOrUri.startsWith(IDB_MEDIA_PREFIX)
      ? keyOrUri
      : `${IDB_MEDIA_PREFIX}${keyOrUri}`;
    return await getMediaBlobByUri(uri);
  } catch {
    return null;
  }
}

export async function deleteRecoveryMediaBlob(keyOrUri: string): Promise<void> {
  if (!keyOrUri) return;
  const uri = keyOrUri.startsWith(IDB_MEDIA_PREFIX)
    ? keyOrUri
    : `${IDB_MEDIA_PREFIX}${keyOrUri}`;
  await deleteMediaBlobByUri(uri);
}

export function hasRecoverableWork(snapshot: SessionRecoverySnapshot | null): boolean {
  if (!snapshot) return false;
  const dismissedAt = snapshot.dismissedAt || 0;
  const isCrashed = Boolean(snapshot.crashedOrInterrupted);

  // If not an active crash, ignore stale drafts older than 12 hours or already dismissed
  const MAX_IDLE_DRAFT_AGE_MS = 12 * 60 * 60 * 1000;
  const now = Date.now();

  const mainWorkTimestamp = snapshot.workUpdatedAt ?? snapshot.updatedAt ?? 0;
  const mainNotDismissed =
    isCrashed ||
    ((!dismissedAt || mainWorkTimestamp > dismissedAt) &&
      now - mainWorkTimestamp < MAX_IDLE_DRAFT_AGE_MS);

  const hasMainText = Boolean(mainNotDismissed && snapshot.text && snapshot.text.trim().length > 0);
  const hasAudio = Boolean(mainNotDismissed && snapshot.hasAudioDraftBlob);

  const slam = snapshot.slamDraft;
  const slamTimestamp = slam?.updatedAt || 0;
  const slamNotDismissed =
    Boolean(slam) &&
    (isCrashed ||
      ((!dismissedAt || slamTimestamp > dismissedAt) &&
        now - slamTimestamp < MAX_IDLE_DRAFT_AGE_MS));

  const hasSlamText = Boolean(
    slamNotDismissed &&
      slam?.poemText &&
      slam.poemText.trim().length > 0 &&
      !slam.poemText.includes("Dans l'écho des ruelles où le temps suspend son vol")
  );
  const hasSlamProgress = Boolean(
    slamNotDismissed &&
      slam &&
      ((slam.selectedProject && slam.selectedProject !== 'Projet_Slam') ||
        (slam.poemTitle && slam.poemTitle !== 'Écho de l’Âme') ||
        (slam.visualMediaList && slam.visualMediaList.length > 0) ||
        Boolean(slam.activeVisualUrl))
  );

  const trans = snapshot.transcriptionDraft;
  const transTimestamp = trans?.updatedAt || 0;
  const transNotDismissed =
    Boolean(trans) &&
    (isCrashed ||
      ((!dismissedAt || transTimestamp > dismissedAt) &&
        now - transTimestamp < MAX_IDLE_DRAFT_AGE_MS));

  const hasTranscriptionWork = Boolean(
    transNotDismissed &&
      trans &&
      (Boolean(trans.rawText?.trim()) ||
        (trans.segments && trans.segments.length > 0) ||
        Boolean(trans.hasSourceMediaBlob) ||
        Boolean(trans.hasVoiceoverBlob) ||
        Boolean(trans.hasMusicBlob) ||
        (trans.visualGalleryItems && trans.visualGalleryItems.length > 0))
  );

  if (
    isCrashed &&
    (hasMainText || hasSlamText || hasSlamProgress || hasTranscriptionWork || hasAudio)
  ) {
    return true;
  }
  return hasSlamText || hasSlamProgress || hasTranscriptionWork || hasAudio;
}

const IGNORED_GLOBAL_ERRORS = [
  'ResizeObserver loop',
  'WebSocket',
  'Script error',
];

export function registerGlobalCrashHandlers(
  onEmergencySnapshot?: () => Partial<SessionRecoverySnapshot> | void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleWindowError = (event: ErrorEvent) => {
    const msg = event.message || event.error?.message || '';
    if (IGNORED_GLOBAL_ERRORS.some((ignored) => msg.includes(ignored))) return;
    const extra = onEmergencySnapshot?.();
    if (extra) {
      saveSessionRecoverySnapshot(extra, { syncIdb: true });
    }
    markSessionCrashIncident(msg || 'Erreur JavaScript imprévue');
  };

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    const rawReason = event.reason;
    const msg =
      rawReason instanceof Error
        ? rawReason.message
        : typeof rawReason === 'string'
        ? rawReason
        : '';
    if (IGNORED_GLOBAL_ERRORS.some((ignored) => msg.includes(ignored))) return;
    // Ignore transient network / abort rejections unless critical
    if (rawReason?.name === 'AbortError') return;
    const extra = onEmergencySnapshot?.();
    if (extra) {
      saveSessionRecoverySnapshot(extra, { syncIdb: true });
    }
    if (msg) {
      markSessionCrashIncident(msg);
    }
  };

  window.addEventListener('error', handleWindowError);
  window.addEventListener('unhandledrejection', handleUnhandledRejection);

  return () => {
    window.removeEventListener('error', handleWindowError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
  };
}
