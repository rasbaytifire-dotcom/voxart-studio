/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SubtitlePositionOption = 'bottom' | 'center' | 'top';
export type SlamSubtitleStyleOption = 'dark_white' | 'gold_slam' | 'neon_cyan';
export type TranscriptionSubtitleStyleOption = 'yellow' | 'classic' | 'afro';
export type SubtitleSizeOption = 'sm' | 'md' | 'lg';

export type SlideTransitionStyle =
  | 'fade'
  | 'zoom'
  | 'slide'
  | 'slide_up'
  | 'wipe'
  | 'fade_black'
  | 'none';

export type SlideAnimationStyle =
  | 'none'
  | 'ken_burns_in'
  | 'ken_burns_out'
  | 'pan_left'
  | 'pan_right'
  | 'float';

export type SlideEffectStyle =
  | 'none'
  | 'warm_cinema'
  | 'bw_contrast'
  | 'neon_night'
  | 'sepia_vintage'
  | 'vignette'
  | 'soft_dream';

export interface VisualChoiceMeta<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  description: string;
}

export const TRANSITION_OPTIONS: ReadonlyArray<VisualChoiceMeta<SlideTransitionStyle>> = [
  { id: 'fade', label: 'Fondu doux', shortLabel: 'Fondu', description: 'Enchaînement progressif et fluide' },
  { id: 'zoom', label: 'Zoom Cinéma', shortLabel: 'Zoom', description: 'Ouverture en profondeur vers l’image suivante' },
  { id: 'slide', label: 'Glissement ←', shortLabel: 'Glisse ←', description: 'Défilement latéral horizontal' },
  { id: 'slide_up', label: 'Glissement ↑', shortLabel: 'Glisse ↑', description: 'Montée verticale fluide' },
  { id: 'wipe', label: 'Balayage rideau', shortLabel: 'Rideau', description: 'Révélation progressive de gauche à droite' },
  { id: 'fade_black', label: 'Fondu au noir', shortLabel: 'Au noir', description: 'Respiration dramatique entre deux scènes' },
  { id: 'none', label: 'Coupe directe', shortLabel: 'Direct', description: 'Changement instantané sans fondu' },
];

export const ANIMATION_OPTIONS: ReadonlyArray<VisualChoiceMeta<SlideAnimationStyle>> = [
  { id: 'none', label: 'Statique', shortLabel: 'Fixe', description: 'Image fixe sans mouvement de caméra' },
  { id: 'ken_burns_in', label: 'Zoom avant', shortLabel: 'Zoom +', description: 'Approche lente type documentaire' },
  { id: 'ken_burns_out', label: 'Zoom arrière', shortLabel: 'Zoom −', description: 'Recul progressif révélant la scène' },
  { id: 'pan_left', label: 'Panoramique →', shortLabel: 'Pano →', description: 'Balayage caméra vers la droite' },
  { id: 'pan_right', label: 'Panoramique ←', shortLabel: 'Pano ←', description: 'Balayage caméra vers la gauche' },
  { id: 'float', label: 'Respiration douce', shortLabel: 'Flottant', description: 'Mouvement léger et organique continu' },
];

export const EFFECT_OPTIONS: ReadonlyArray<VisualChoiceMeta<SlideEffectStyle>> = [
  { id: 'none', label: 'Original', shortLabel: 'Aucun', description: 'Couleurs et contraste d’origine' },
  { id: 'warm_cinema', label: 'Cinéma Doré', shortLabel: 'Cinéma', description: 'Teintes chaudes ambrées et contraste riche' },
  { id: 'bw_contrast', label: 'Noir & Blanc', shortLabel: 'N & B', description: 'Monochrome dramatique contrasté' },
  { id: 'neon_night', label: 'Néon Nocturne', shortLabel: 'Néon', description: 'Saturation vibrante et éclat nocturne' },
  { id: 'sepia_vintage', label: 'Rétro Sépia', shortLabel: 'Sépia', description: 'Grain poétique et patine ancienne' },
  { id: 'vignette', label: 'Vignette Sombre', shortLabel: 'Vignette', description: 'Bords assombris pour centrer le regard' },
  { id: 'soft_dream', label: 'Halo Doux', shortLabel: 'Halo', description: 'Lumière vaporeuse et atmosphère onirique' },
];

export interface SubtitleAndVisualSettings {
  position: SubtitlePositionOption;
  slamStyle: SlamSubtitleStyleOption;
  transcriptionStyle: TranscriptionSubtitleStyleOption;
  size: SubtitleSizeOption;
  /** Décalage manuel en secondes (-3.0 à +3.0s) pour caler précisément la légende sur la voix off */
  syncOffsetSec: number;
  /** Style de transition global entre les images du diaporama */
  transitionStyle: SlideTransitionStyle;
  /** Animation continue appliquée pendant l'affichage de chaque image */
  animationStyle: SlideAnimationStyle;
  /** Effet colorimétrique / filtre appliqué sur les visuels */
  effectStyle: SlideEffectStyle;
  /** Transitions personnalisées par intervalle (index i => transition entre image i et i+1) */
  perPairTransitions?: Record<number, SlideTransitionStyle>;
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
  animationStyle: 'ken_burns_in',
  effectStyle: 'none',
  perPairTransitions: {},
  slideDurationSec: 4,
  autoFitSlidesToAudio: true,
};

export function isValidTransitionStyle(val: unknown): val is SlideTransitionStyle {
  return (
    val === 'fade' ||
    val === 'zoom' ||
    val === 'slide' ||
    val === 'slide_up' ||
    val === 'wipe' ||
    val === 'fade_black' ||
    val === 'none'
  );
}

export function isValidAnimationStyle(val: unknown): val is SlideAnimationStyle {
  return (
    val === 'none' ||
    val === 'ken_burns_in' ||
    val === 'ken_burns_out' ||
    val === 'pan_left' ||
    val === 'pan_right' ||
    val === 'float'
  );
}

export function isValidEffectStyle(val: unknown): val is SlideEffectStyle {
  return (
    val === 'none' ||
    val === 'warm_cinema' ||
    val === 'bw_contrast' ||
    val === 'neon_night' ||
    val === 'sepia_vintage' ||
    val === 'vignette' ||
    val === 'soft_dream'
  );
}

export function getTransitionLabel(style: SlideTransitionStyle, short = false): string {
  const found = TRANSITION_OPTIONS.find((o) => o.id === style);
  return found ? (short ? found.shortLabel : found.label) : 'Fondu doux';
}

export function getAnimationLabel(style: SlideAnimationStyle, short = false): string {
  const found = ANIMATION_OPTIONS.find((o) => o.id === style);
  return found ? (short ? found.shortLabel : found.label) : 'Statique';
}

export function getEffectLabel(style: SlideEffectStyle, short = false): string {
  const found = EFFECT_OPTIONS.find((o) => o.id === style);
  return found ? (short ? found.shortLabel : found.label) : 'Original';
}

export function getCssFilterForEffect(effect: SlideEffectStyle): string {
  switch (effect) {
    case 'warm_cinema':
      return 'contrast(1.12) saturate(1.22) sepia(0.18) brightness(0.98)';
    case 'bw_contrast':
      return 'grayscale(1) contrast(1.24) brightness(0.96)';
    case 'neon_night':
      return 'saturate(1.48) contrast(1.16) hue-rotate(-12deg) brightness(0.95)';
    case 'sepia_vintage':
      return 'sepia(0.68) contrast(1.06) brightness(0.95) saturate(0.88)';
    case 'vignette':
      return 'contrast(1.08) brightness(0.94)';
    case 'soft_dream':
      return 'brightness(1.06) contrast(0.93) saturate(1.14) blur(0.8px)';
    case 'none':
    default:
      return 'none';
  }
}

export interface SlideMotionOffsets {
  zoom: number;
  panXRatio: number;
  panYRatio: number;
}

/**
 * Calcule le facteur de zoom et le décalage caméra normalisé (-0.06..+0.06)
 * pour l'animation continue d'une diapositive à l'instant `slideProgress` (0..1).
 */
export function computeAnimationMotion(
  animation: SlideAnimationStyle,
  slideProgress: number
): SlideMotionOffsets {
  const p = Math.max(0, Math.min(1, slideProgress));
  switch (animation) {
    case 'ken_burns_in':
      return { zoom: 1.02 + p * 0.12, panXRatio: 0, panYRatio: 0 };
    case 'ken_burns_out':
      return { zoom: 1.14 - p * 0.12, panXRatio: 0, panYRatio: 0 };
    case 'pan_left':
      return { zoom: 1.12, panXRatio: 0.045 - p * 0.09, panYRatio: 0 };
    case 'pan_right':
      return { zoom: 1.12, panXRatio: -0.045 + p * 0.09, panYRatio: 0 };
    case 'float':
      return {
        zoom: 1.06 + Math.sin(p * Math.PI) * 0.04,
        panXRatio: Math.sin(p * Math.PI * 2) * 0.015,
        panYRatio: Math.cos(p * Math.PI * 2) * 0.015,
      };
    case 'none':
    default:
      return { zoom: 1.02, panXRatio: 0, panYRatio: 0 };
  }
}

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

function sanitizePerPairTransitions(raw: unknown): Record<number, SlideTransitionStyle> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<number, SlideTransitionStyle> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (Number.isInteger(idx) && idx >= 0 && isValidTransitionStyle(v)) {
      out[idx] = v;
    }
  }
  return out;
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
    const transitionStyle: SlideTransitionStyle = isValidTransitionStyle(parsed?.transitionStyle)
      ? parsed.transitionStyle
      : DEFAULT_SUBTITLE_VISUAL_SETTINGS.transitionStyle;
    const animationStyle: SlideAnimationStyle = isValidAnimationStyle(parsed?.animationStyle)
      ? parsed.animationStyle
      : DEFAULT_SUBTITLE_VISUAL_SETTINGS.animationStyle;
    const effectStyle: SlideEffectStyle = isValidEffectStyle(parsed?.effectStyle)
      ? parsed.effectStyle
      : DEFAULT_SUBTITLE_VISUAL_SETTINGS.effectStyle;

    return {
      position,
      slamStyle,
      transcriptionStyle,
      size,
      syncOffsetSec: clampSyncOffset(parsed?.syncOffsetSec),
      transitionStyle,
      animationStyle,
      effectStyle,
      perPairTransitions: sanitizePerPairTransitions(parsed?.perPairTransitions),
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
    perPairTransitions:
      patch.perPairTransitions !== undefined
        ? sanitizePerPairTransitions(patch.perPairTransitions)
        : current.perPairTransitions || {},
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
  activeTransitionStyle: SlideTransitionStyle;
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
  autoFitSlidesToAudio: boolean,
  perPairTransitions?: Record<number, SlideTransitionStyle>
): ActiveSlideFrameState {
  if (totalSlides <= 1) {
    const safeDur = Math.max(1.5, totalDurationSec || slideDurationSec || 4);
    return {
      currentIndex: 0,
      nextIndex: 0,
      activeTransitionStyle: transitionStyle,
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

  const pairOverride = perPairTransitions?.[currentIndex];
  const activeTransitionStyle: SlideTransitionStyle = isValidTransitionStyle(pairOverride)
    ? pairOverride
    : transitionStyle;

  if (activeTransitionStyle === 'none') {
    return {
      currentIndex,
      nextIndex,
      activeTransitionStyle,
      slideProgress,
      transitionProgress: 0,
      slotDurationSec,
    };
  }

  // Transition fluide sur les dernières 0.85s de chaque image (max 38% de la durée de la slide)
  const transitionWindow = Math.min(0.85, slotDurationSec * 0.38);
  const transitionStart = Math.max(0, slotDurationSec - transitionWindow);
  const transitionProgress =
    localTime > transitionStart && transitionWindow > 0.02
      ? Math.max(0, Math.min(1, (localTime - transitionStart) / transitionWindow))
      : 0;

  return {
    currentIndex,
    nextIndex,
    activeTransitionStyle,
    slideProgress,
    transitionProgress,
    slotDurationSec,
  };
}
