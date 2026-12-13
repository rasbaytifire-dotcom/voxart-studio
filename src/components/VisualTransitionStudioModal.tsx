/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Film,
  Layers,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Sparkles,
  Square as SquareIcon,
  Wand2,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  EFFECT_OPTIONS,
  TRANSITION_OPTIONS,
  computeAnimationMotion,
  getAnimationLabel,
  getCssFilterForEffect,
  getEffectLabel,
  getTransitionLabel,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
} from '../utils/subtitleSettings';

export interface VisualSlidePreviewItem {
  id: string;
  name: string;
  src: string;
}

export interface SlideshowStageViewProps {
  currSrc: string;
  nextSrc?: string;
  activeTransitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  slideProgress: number;
  transitionProgress: number;
  isMulti: boolean;
  baseOpacity?: number;
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Composant partagé de rendu visuel temps réel (Transitions + Animations + Effets).
 * Utilisé à l'identique dans l'aperçu Slam, l'aperçu Doublage/Sous-titres et la page Studio Transitions.
 */
export const SlideshowStageView: React.FC<SlideshowStageViewProps> = ({
  currSrc,
  nextSrc,
  activeTransitionStyle,
  animationStyle,
  effectStyle,
  slideProgress,
  transitionProgress,
  isMulti,
  baseOpacity = 1,
}) => {
  const tpRaw = isMulti ? Math.max(0, Math.min(1, transitionProgress)) : 0;
  const tp = easeInOutCubic(tpRaw);
  const filterCss = getCssFilterForEffect(effectStyle);
  const currMotion = computeAnimationMotion(animationStyle, slideProgress);
  const nextMotion = computeAnimationMotion(animationStyle, Math.max(0, tp * 0.25));

  // Calcule l'échelle et le décalage combinés (animation continue + transition active)
  let currScale = currMotion.zoom;
  let currTx = currMotion.panXRatio * 100;
  let currTy = currMotion.panYRatio * 100;
  let currOpacity = baseOpacity;

  let nextScale = nextMotion.zoom;
  let nextTx = nextMotion.panXRatio * 100;
  let nextTy = nextMotion.panYRatio * 100;
  let nextOpacity = 0;
  let nextClipPath: string | undefined = undefined;
  let showNextLayer = isMulti && tp > 0 && activeTransitionStyle !== 'none' && Boolean(nextSrc);

  if (showNextLayer) {
    switch (activeTransitionStyle) {
      case 'slide': {
        currTx -= tp * 100;
        nextTx += (1 - tp) * 100;
        nextOpacity = baseOpacity;
        break;
      }
      case 'slide_up': {
        currTy -= tp * 100;
        nextTy += (1 - tp) * 100;
        nextOpacity = baseOpacity;
        break;
      }
      case 'zoom': {
        currScale += tp * 0.14;
        currOpacity = baseOpacity * (1 - tp * 0.75);
        nextScale += (1 - tp) * 0.14;
        nextOpacity = baseOpacity * tp;
        break;
      }
      case 'wipe': {
        nextOpacity = baseOpacity;
        nextClipPath = `inset(0 ${((1 - tp) * 100).toFixed(2)}% 0 0)`;
        break;
      }
      case 'fade_black': {
        if (tp < 0.5) {
          currOpacity = baseOpacity * Math.max(0, 1 - tp * 2);
          showNextLayer = false;
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity * Math.min(1, (tp - 0.5) * 2);
        }
        break;
      }
      case 'fade':
      default: {
        nextOpacity = baseOpacity * tp;
        break;
      }
    }
  }

  return (
    <div className="absolute inset-0 bg-[#050509] overflow-hidden">
      <img
        key={`stage-curr-${currSrc}`}
        src={currSrc}
        alt="Visuel actif"
        style={{
          transform: `translate3d(${currTx.toFixed(2)}%, ${currTy.toFixed(2)}%, 0) scale(${currScale.toFixed(4)})`,
          opacity: currOpacity,
          filter: filterCss,
          transformOrigin: 'center center',
        }}
        className="absolute inset-0 w-full h-full object-cover will-change-transform"
      />

      {showNextLayer && nextSrc && (
        <img
          key={`stage-next-${nextSrc}`}
          src={nextSrc}
          alt="Visuel suivant"
          style={{
            transform: `translate3d(${nextTx.toFixed(2)}%, ${nextTy.toFixed(2)}%, 0) scale(${nextScale.toFixed(4)})`,
            opacity: nextOpacity,
            clipPath: nextClipPath,
            filter: filterCss,
            transformOrigin: 'center center',
          }}
          className="absolute inset-0 w-full h-full object-cover will-change-transform"
        />
      )}

      {/* Couches atmosphériques complémentaires pour certains effets */}
      {effectStyle === 'vignette' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(0,0,0,0) 42%, rgba(0,0,0,0.74) 100%)',
          }}
        />
      )}
      {effectStyle === 'warm_cinema' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-soft-light"
          style={{
            background:
              'linear-gradient(135deg, rgba(245,158,11,0.22) 0%, rgba(180,83,9,0.12) 100%)',
          }}
        />
      )}
      {effectStyle === 'neon_night' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.18), transparent 55%), radial-gradient(circle at 80% 80%, rgba(192,132,252,0.18), transparent 55%)',
          }}
        />
      )}
      {effectStyle === 'soft_dream' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255,248,235,0.16) 0%, rgba(15,15,26,0.18) 100%)',
          }}
        />
      )}
    </div>
  );
};

interface VisualTransitionStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  slides: VisualSlidePreviewItem[];
  initialPairIndex?: number;
  initialAspectFormat?: '9:16' | '16:9' | '1:1';
  transitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  perPairTransitions: Record<number, SlideTransitionStyle>;
  onChangeGlobalTransition: (style: SlideTransitionStyle) => void;
  onChangePairTransition: (pairIdx: number, style: SlideTransitionStyle | null) => void;
  onChangeAnimation: (style: SlideAnimationStyle) => void;
  onChangeEffect: (style: SlideEffectStyle) => void;
}

const DEMO_CYCLE_SEC = 3.2;
const TRANSITION_START_RATIO = 0.42;
const TRANSITION_END_RATIO = 0.72;

export const VisualTransitionStudioModal: React.FC<VisualTransitionStudioModalProps> = ({
  isOpen,
  onClose,
  slides,
  initialPairIndex = 0,
  initialAspectFormat = '9:16',
  transitionStyle,
  animationStyle,
  effectStyle,
  perPairTransitions,
  onChangeGlobalTransition,
  onChangePairTransition,
  onChangeAnimation,
  onChangeEffect,
}) => {
  const safePairCount = Math.max(0, slides.length - 1);
  const [pairIndex, setPairIndex] = useState<number>(
    Math.min(Math.max(0, initialPairIndex), Math.max(0, safePairCount - 1))
  );
  const [applyToAllTransitions, setApplyToAllTransitions] = useState<boolean>(
    () => perPairTransitions[initialPairIndex] === undefined
  );
  const [previewFormat, setPreviewFormat] = useState<'9:16' | '16:9' | '1:1'>(initialAspectFormat);
  const [isPlayingDemo, setIsPlayingDemo] = useState<boolean>(true);
  const [cycleProgress, setCycleProgress] = useState<number>(0.36);

  const cycleProgressRef = useRef<number>(0.36);
  const lastRafTsRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const clampedIdx = Math.min(Math.max(0, initialPairIndex), Math.max(0, slides.length - 2));
    setPairIndex(clampedIdx);
    setApplyToAllTransitions(perPairTransitions[clampedIdx] === undefined);
    setPreviewFormat(initialAspectFormat);
    cycleProgressRef.current = 0.34;
    setCycleProgress(0.34);
    setIsPlayingDemo(true);
    lastRafTsRef.current = null;
  }, [isOpen, initialPairIndex, initialAspectFormat, slides.length]);

  useEffect(() => {
    if (!isOpen || !isPlayingDemo) {
      lastRafTsRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastRafTsRef.current === null) {
        lastRafTsRef.current = now;
      }
      const dtSec = Math.min(0.08, (now - lastRafTsRef.current) / 1000);
      lastRafTsRef.current = now;
      const nextP = (cycleProgressRef.current + dtSec / DEMO_CYCLE_SEC) % 1;
      cycleProgressRef.current = nextP;
      setCycleProgress(nextP);
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      lastRafTsRef.current = null;
    };
  }, [isOpen, isPlayingDemo]);

  const { imgA, imgB } = useMemo(() => {
    if (slides.length === 0) {
      return { imgA: null, imgB: null };
    }
    if (slides.length === 1) {
      return { imgA: slides[0], imgB: slides[0] };
    }
    const idxA = Math.min(pairIndex, slides.length - 2);
    const idxB = idxA + 1;
    return { imgA: slides[idxA], imgB: slides[idxB] };
  }, [slides, pairIndex]);

  if (!isOpen) return null;

  const activeTransitionForPair: SlideTransitionStyle =
    !applyToAllTransitions && perPairTransitions[pairIndex]
      ? perPairTransitions[pairIndex]
      : transitionStyle;

  // Calcule l'état instantané du lecteur de démonstration en temps réel
  const isInTransition =
    cycleProgress >= TRANSITION_START_RATIO && cycleProgress <= TRANSITION_END_RATIO;
  const isSettledOnB = cycleProgress > TRANSITION_END_RATIO;

  const demoTransitionProgress = isInTransition
    ? (cycleProgress - TRANSITION_START_RATIO) / (TRANSITION_END_RATIO - TRANSITION_START_RATIO)
    : 0;

  const demoCurrSrc = isSettledOnB && imgB ? imgB.src : imgA?.src || '';
  const demoNextSrc = imgB?.src || imgA?.src || '';
  const demoSlideProgress = isSettledOnB
    ? (cycleProgress - TRANSITION_END_RATIO) / (1 - TRANSITION_END_RATIO)
    : cycleProgress / TRANSITION_END_RATIO;

  const phaseLabel = isInTransition
    ? `Transition : ${getTransitionLabel(activeTransitionForPair)}`
    : isSettledOnB
    ? `Image #${Math.min(pairIndex + 2, Math.max(1, slides.length))} (${imgB?.name || 'Suivante'})`
    : `Image #${pairIndex + 1} (${imgA?.name || 'Active'})`;

  const triggerReplayTransition = () => {
    cycleProgressRef.current = 0.36;
    setCycleProgress(0.36);
    lastRafTsRef.current = null;
    setIsPlayingDemo(true);
  };

  const handleSelectTransitionChoice = (style: SlideTransitionStyle) => {
    if (applyToAllTransitions || slides.length < 2) {
      onChangeGlobalTransition(style);
      if (perPairTransitions[pairIndex] !== undefined) {
        onChangePairTransition(pairIndex, null);
      }
    } else {
      onChangePairTransition(pairIndex, style);
    }
    triggerReplayTransition();
  };

  const handleSelectAnimationChoice = (style: SlideAnimationStyle) => {
    onChangeAnimation(style);
    if (!isPlayingDemo) {
      lastRafTsRef.current = null;
      setIsPlayingDemo(true);
    }
    if (cycleProgressRef.current > 0.35 && cycleProgressRef.current < 0.72) {
      cycleProgressRef.current = 0.05;
      setCycleProgress(0.05);
    }
  };

  const handleSelectEffectChoice = (style: SlideEffectStyle) => {
    onChangeEffect(style);
  };

  const handleToggleScopeAll = (checked: boolean) => {
    setApplyToAllTransitions(checked);
    if (checked && perPairTransitions[pairIndex] !== undefined) {
      onChangePairTransition(pairIndex, null);
    } else if (!checked && perPairTransitions[pairIndex] === undefined) {
      onChangePairTransition(pairIndex, transitionStyle);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b0b12] text-[#cdd6f4] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Transitions, Animations et Effets"
    >
      {/* En-tête compact fixe */}
      <header className="h-14 shrink-0 px-3 sm:px-5 bg-[#13131f]/95 backdrop-blur-md border-b border-[#313244] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#1e1e2e] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Retour</span>
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
              Studio Visuel Temps Réel
            </h2>
            <p className="text-[11px] text-[#a6adc8] truncate">
              {slides.length >= 2
                ? `Transition #${pairIndex + 1} (${imgA?.name || 'Img A'} → ${imgB?.name || 'Img B'})`
                : 'Aperçu Animations & Effets visuels'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 shadow-md whitespace-nowrap"
        >
          <Check className="w-4 h-4" />
          <span>Valider</span>
        </button>
      </header>

      {/* Corps scrollable / double colonne sur grand écran */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-5 items-start">
          {/* Espace de visualisation en temps réel */}
          <section className="bg-[#181825] border border-[#313244] rounded-2xl p-3.5 sm:p-4 space-y-3 lg:sticky lg:top-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Film className="w-4 h-4 text-[#f59e0b] shrink-0" />
                <span className="text-xs font-bold text-white truncate">{phaseLabel}</span>
              </div>

              {/* Sélecteur rapide de format */}
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: '9:16', Icon: Smartphone, label: '9:16' },
                    { id: '1:1', Icon: SquareIcon, label: '1:1' },
                    { id: '16:9', Icon: Monitor, label: '16:9' },
                  ] as const
                ).map(({ id, Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreviewFormat(id)}
                    className={`min-h-[32px] px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                      previewFormat === id
                        ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                        : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Sélecteur de passage si >= 2 images */}
            {slides.length >= 2 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#11111b] border border-[#313244]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pairIndex <= 0}
                    onClick={() => {
                      const nextIdx = Math.max(0, pairIndex - 1);
                      setPairIndex(nextIdx);
                      setApplyToAllTransitions(perPairTransitions[nextIdx] === undefined);
                      triggerReplayTransition();
                    }}
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-[#181825] border border-[#313244] text-[#cdd6f4] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    aria-label="Transition précédente"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-bold text-[#cdd6f4] px-1">
                    Image {pairIndex + 1} ⇄ Image {pairIndex + 2}
                  </span>
                  <button
                    type="button"
                    disabled={pairIndex >= slides.length - 2}
                    onClick={() => {
                      const nextIdx = Math.min(slides.length - 2, pairIndex + 1);
                      setPairIndex(nextIdx);
                      setApplyToAllTransitions(perPairTransitions[nextIdx] === undefined);
                      triggerReplayTransition();
                    }}
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-[#181825] border border-[#313244] text-[#cdd6f4] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    aria-label="Transition suivante"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <label className="flex items-center gap-1.5 text-[11px] text-[#a6adc8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyToAllTransitions}
                    onChange={(e) => handleToggleScopeAll(e.target.checked)}
                    className="accent-[#f59e0b]"
                  />
                  <span>Appliquer à toutes</span>
                </label>
              </div>
            )}

            {/* Scène de visualisation temps réel */}
            <div className="w-full flex items-center justify-center bg-[#09090f] rounded-2xl border border-[#313244] p-2.5 sm:p-4">
              <div
                onClick={() => setIsPlayingDemo((p) => !p)}
                className={`relative overflow-hidden rounded-xl border border-[#313244] shadow-2xl cursor-pointer ${
                  previewFormat === '9:16'
                    ? 'aspect-[9/16] w-[210px] sm:w-[250px]'
                    : previewFormat === '1:1'
                    ? 'aspect-square w-[250px] sm:w-[300px]'
                    : 'aspect-video w-full max-w-[460px]'
                }`}
              >
                {imgA ? (
                  <SlideshowStageView
                    currSrc={demoCurrSrc}
                    nextSrc={demoNextSrc}
                    activeTransitionStyle={activeTransitionForPair}
                    animationStyle={animationStyle}
                    effectStyle={effectStyle}
                    slideProgress={demoSlideProgress}
                    transitionProgress={demoTransitionProgress}
                    isMulti={slides.length >= 2 && isInTransition}
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 text-[#a6adc8] text-xs">
                    Aucune image sélectionnée pour la prévisualisation.
                  </div>
                )}

                {/* Légende sobre en bas du cadre */}
                <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none flex items-center justify-between text-[10px] font-semibold text-white/90">
                  <span>{getTransitionLabel(activeTransitionForPair, true)}</span>
                  <span>
                    {getAnimationLabel(animationStyle, true)} · {getEffectLabel(effectStyle, true)}
                  </span>
                </div>
              </div>
            </div>

            {/* Barre de lecture & timeline de démonstration */}
            <div className="space-y-2">
              <input
                type="range"
                min={0}
                max={0.999}
                step={0.005}
                value={cycleProgress}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  cycleProgressRef.current = val;
                  setCycleProgress(val);
                  setIsPlayingDemo(false);
                }}
                aria-label="Position dans l'aperçu temps réel"
                className="w-full accent-[#f59e0b] cursor-pointer"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPlayingDemo((p) => !p)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#313244] hover:bg-[#45475a] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {isPlayingDemo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlayingDemo ? 'Pause' : 'Lire'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerReplayTransition}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#f59e0b]/20 hover:bg-[#f59e0b]/30 text-[#f59e0b] border border-[#f59e0b]/45 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Rejouer transition</span>
                  </button>
                </div>

                <span className="text-[11px] font-mono text-[#a6adc8]">
                  {isInTransition ? 'En transition' : isSettledOnB ? 'Image B' : 'Image A'}
                </span>
              </div>
            </div>
          </section>

          {/* Les Trois Rubriques : Transitions, Animations, Effets */}
          <div className="space-y-4 pb-6">
            {/* Rubrique 1 : Transitions */}
            <section className="bg-[#181825] border border-[#313244] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#f59e0b]/15 text-[#f59e0b] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">1. Transitions</h3>
                    <p className="text-[11px] text-[#a6adc8]">
                      Passage d&apos;une image à la suivante
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#f59e0b]">
                  {getTransitionLabel(activeTransitionForPair)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TRANSITION_OPTIONS.map((opt) => {
                  const isActive = activeTransitionForPair === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectTransitionChoice(opt.id)}
                      className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isActive
                          ? 'bg-[#f59e0b]/15 border-[#f59e0b] text-white ring-1 ring-[#f59e0b]/50'
                          : 'bg-[#11111b] border-[#313244] text-[#cdd6f4] hover:border-[#89b4fa]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold leading-tight">{opt.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />}
                      </div>
                      <span className="text-[10px] text-[#a6adc8] line-clamp-1 mt-0.5">
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Rubrique 2 : Animations */}
            <section className="bg-[#181825] border border-[#313244] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#89b4fa]/15 text-[#89b4fa] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">2. Animations</h3>
                    <p className="text-[11px] text-[#a6adc8]">
                      Mouvement continu pendant l&apos;image
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#89b4fa]">
                  {getAnimationLabel(animationStyle)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ANIMATION_OPTIONS.map((opt) => {
                  const isActive = animationStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectAnimationChoice(opt.id)}
                      className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isActive
                          ? 'bg-[#89b4fa]/15 border-[#89b4fa] text-white ring-1 ring-[#89b4fa]/50'
                          : 'bg-[#11111b] border-[#313244] text-[#cdd6f4] hover:border-[#89b4fa]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold leading-tight">{opt.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />}
                      </div>
                      <span className="text-[10px] text-[#a6adc8] line-clamp-1 mt-0.5">
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Rubrique 3 : Effets */}
            <section className="bg-[#181825] border border-[#313244] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#cba6f7]/15 text-[#cba6f7] flex items-center justify-center shrink-0">
                    <Wand2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">3. Effets</h3>
                    <p className="text-[11px] text-[#a6adc8]">
                      Atmosphère lumineuse et filtre couleur
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#cba6f7]">
                  {getEffectLabel(effectStyle)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {EFFECT_OPTIONS.map((opt) => {
                  const isActive = effectStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectEffectChoice(opt.id)}
                      className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isActive
                          ? 'bg-[#cba6f7]/15 border-[#cba6f7] text-white ring-1 ring-[#cba6f7]/50'
                          : 'bg-[#11111b] border-[#313244] text-[#cdd6f4] hover:border-[#cba6f7]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold leading-tight">{opt.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-[#cba6f7] shrink-0" />}
                      </div>
                      <span className="text-[10px] text-[#a6adc8] line-clamp-1 mt-0.5">
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
