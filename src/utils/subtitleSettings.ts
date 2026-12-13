/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SubtitlePositionOption = 'bottom' | 'center' | 'top';
export type SlamSubtitleStyleOption = 'dark_white' | 'gold_slam' | 'neon_cyan';
export type TranscriptionSubtitleStyleOption = 'yellow' | 'classic' | 'afro';
export type SubtitleSizeOption = 'sm' | 'md' | 'lg';
export type SlideTransitionStyle = 'fade' | 'zoom' | 'slide' | 'none';

export interface SubtitleAndVisualSettings {
  position: SubtitlePositionOption;
  slamStyle: SlamSubtitleStyleOption;
  transcriptionStyle: TranscriptionSubtitleStyleOption;
  size: SubtitleSizeOption;
  /** Décalage manuel en secondes (-3.0 à +3.0s) pour caler précisément la légende sur la voix off */
  syncOffsetSec: number;
  /** Style de transition entre les images du diaporama */
  transitionStyle: SlideTransitionStyle;
  /** Durée par image en secondes lorsque autoFitSlidesToAudio est désactivé */
  slideDurationSec: number;
  /** Répartit automatiquement la durée totale audio sur toutes les images sélectionnées */
  autoFitSlidesToAudio: boolean;
}

export const SUBTITLE_VISUAL_SETTINGS_KEY = 'voxart_subtitle_visual_settings_v1';
export const SUBTITLE_VISUAL_SETTINGS_EVENT = 'voxart_subtitle_settings_changed';

export const DEFAULT_SUBTITLE_VISUAL_SETTINGS: SubtitleAndVisualSettings = {
  position: 'bottom',
  slamStyle: 'gold_slam',
  transcriptionStyle: 'yellow',
  size: 'md',
  syncOffsetSec: 0,
  transitionStyle: 'fade',
  slideDurationSec: 4,
  autoFitSlidesToAudio: true,
};

function clampSyncOffset(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(Math.max(-3.0, Math.min(3.0, num)) * 20) / 20;
}

function clampSlideDuration(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return 4;
  return Math.round(Math.max(1.5, Math.min(15, num)) * 2) / 2;
}

export function sizeOptionToFontPx(size: SubtitleSizeOption): number {
  if (size === 'sm') return 15;
  if (size === 'lg') return 22;
  return 18;
}

export function fontPxToSizeOption(px: number): SubtitleSizeOption {
  if (px <= 15) return 'sm';
  if (px >= 22) return 'lg';
  return 'md';
}

export function mapSlamStyleToTranscription(
  style: SlamSubtitleStyleOption
): TranscriptionSubtitleStyleOption {
  if (style === 'dark_white') return 'classic';
  if (style === 'neon_cyan') return 'afro';
  return 'yellow';
}

export function mapTranscriptionStyleToSlam(
  style: TranscriptionSubtitleStyleOption
): SlamSubtitleStyleOption {
  if (style === 'classic') return 'dark_white';
  if (style === 'afro') return 'neon_cyan';
  return 'gold_slam';
}

export function loadSubtitleAndVisualSettings(): SubtitleAndVisualSettings {
  if (typeof window === 'undefined') return DEFAULT_SUBTITLE_VISUAL_SETTINGS;
  try {
    const raw = localStorage.getItem(SUBTITLE_VISUAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_SUBTITLE_VISUAL_SETTINGS;
    const parsed = JSON.parse(raw);
    const position: SubtitlePositionOption =
      parsed?.position === 'top' || parsed?.position === 'center' || parsed?.position === 'bottom'
        ? parsed.position
        : DEFAULT_SUBTITLE_VISUAL_SETTINGS.position;
    const slamStyle: SlamSubtitleStyleOption =
      parsed?.slamStyle === 'dark_white' ||
      parsed?.slamStyle === 'gold_slam' ||
      parsed?.slamStyle === 'neon_cyan'
        ? parsed.slamStyle
        : DEFAULT_SUBTITLE_VISUAL_SETTINGS.slamStyle;
    const transcriptionStyle: TranscriptionSubtitleStyleOption =
      parsed?.transcriptionStyle === 'yellow' ||
      parsed?.transcriptionStyle === 'classic' ||
      parsed?.transcriptionStyle === 'afro'
        ? parsed.transcriptionStyle
        : mapSlamStyleToTranscription(slamStyle);
    const size: SubtitleSizeOption =
      parsed?.size === 'sm' || parsed?.size === 'md' || parsed?.size === 'lg'
        ? parsed.size
        : DEFAULT_SUBTITLE_VISUAL_SETTINGS.size;
    const transitionStyle: SlideTransitionStyle =
      parsed?.transitionStyle === 'fade' ||
      parsed?.transitionStyle === 'zoom' ||
      parsed?.transitionStyle === 'slide' ||
      parsed?.transitionStyle === 'none'
        ? parsed.transitionStyle
        : DEFAULT_SUBTITLE_VISUAL_SETTINGS.transitionStyle;

    return {
      position,
      slamStyle,
      transcriptionStyle,
      size,
      syncOffsetSec: clampSyncOffset(parsed?.syncOffsetSec),
      transitionStyle,
      slideDurationSec: clampSlideDuration(parsed?.slideDurationSec),
      autoFitSlidesToAudio:
        typeof parsed?.autoFitSlidesToAudio === 'boolean'
          ? parsed.autoFitSlidesToAudio
          : DEFAULT_SUBTITLE_VISUAL_SETTINGS.autoFitSlidesToAudio,
    };
  } catch {
    return DEFAULT_SUBTITLE_VISUAL_SETTINGS;
  }
}

export function saveSubtitleAndVisualSettings(
  patch: Partial<SubtitleAndVisualSettings>
): SubtitleAndVisualSettings {
  const current = loadSubtitleAndVisualSettings();
  const next: SubtitleAndVisualSettings = {
    ...current,
    ...patch,
    syncOffsetSec:
      patch.syncOffsetSec !== undefined
        ? clampSyncOffset(patch.syncOffsetSec)
        : current.syncOffsetSec,
    slideDurationSec:
      patch.slideDurationSec !== undefined
        ? clampSlideDuration(patch.slideDurationSec)
        : current.slideDurationSec,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SUBTITLE_VISUAL_SETTINGS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(SUBTITLE_VISUAL_SETTINGS_EVENT, { detail: next }));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export interface ActiveSlideFrameState {
  currentIndex: number;
  nextIndex: number;
  /** Progression normalisée (0..1) dans la diapositive courante */
  slideProgress: number;
  /** Progression normalisée (0..1) de la transition vers la suivante ; 0 hors fenêtre de transition */
  transitionProgress: number;
  slotDurationSec: number;
}

/**
 * Calcule l'index d'image actif et la progression de transition à l'instant `timeSec`.
 * Utilisé à l'identique dans l'aperçu temps réel et lors du rendu MP4 Canvas.
 */
export function computeActiveSlideState(
  totalSlides: number,
  timeSec: number,
  totalDurationSec: number,
  transitionStyle: SlideTransitionStyle,
  slideDurationSec: number,
  autoFitSlidesToAudio: boolean
): ActiveSlideFrameState {
  if (totalSlides <= 1) {
    const safeDur = Math.max(1.5, totalDurationSec || slideDurationSec || 4);
    return {
      currentIndex: 0,
      nextIndex: 0,
      slideProgress: Math.max(0, Math.min(1, timeSec / safeDur)),
      transitionProgress: 0,
      slotDurationSec: safeDur,
    };
  }

  const slotDurationSec =
    autoFitSlidesToAudio && totalDurationSec > 0
      ? Math.max(1.4, totalDurationSec / totalSlides)
      : Math.max(1.5, slideDurationSec || 4);

  const safeTime = Math.max(0, timeSec);
  const rawStep = Math.floor(safeTime / slotDurationSec);
  const currentIndex = rawStep % totalSlides;
  const nextIndex = (currentIndex + 1) % totalSlides;
  const localTime = safeTime - rawStep * slotDurationSec;
  const slideProgress = Math.max(0, Math.min(1, localTime / slotDurationSec));

  if (transitionStyle === 'none') {
    return {
      currentIndex,
      nextIndex,
      slideProgress,
      transitionProgress: 0,
      slotDurationSec,
    };
  }

  // Transition fluide sur les dernières 0.75s de chaque image (max 35% de la durée de la slide)
  const transitionWindow = Math.min(0.75, slotDurationSec * 0.35);
  const transitionStart = Math.max(0, slotDurationSec - transitionWindow);
  const transitionProgress =
    localTime > transitionStart && transitionWindow > 0.02
      ? Math.max(0, Math.min(1, (localTime - transitionStart) / transitionWindow))
      : 0;

  return {
    currentIndex,
    nextIndex,
    slideProgress,
    transitionProgress,
    slotDurationSec,
  };
}
