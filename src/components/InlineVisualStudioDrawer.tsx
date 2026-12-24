/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  ANIMATION_SUBCATEGORIES,
  EFFECT_OPTIONS,
  EFFECT_SUBCATEGORIES,
  TRANSITION_OPTIONS,
  TRANSITION_SUBCATEGORIES,
  clampIntensity,
  getAnimationLabel,
  getEffectLabel,
  getTransitionLabel,
  type AnimationSubCategory,
  type EffectSubCategory,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
  type TransitionSubCategory,
} from '../utils/subtitleSettings';
import { AnimatedVisualOptionIcon } from './AnimatedVisualOptionIcon';

export type VisualDrawerCategory = 'transitions' | 'animations' | 'effects';

export interface InlineVisualStudioDrawerProps {
  slidesCount: number;
  pairIndex: number;
  transitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  effectIntensity?: number;
  perPairTransitions: Record<number, SlideTransitionStyle>;
  onChangeGlobalTransition: (style: SlideTransitionStyle) => void;
  onChangePairTransition: (pairIdx: number, style: SlideTransitionStyle | null) => void;
  onChangeAnimation: (style: SlideAnimationStyle) => void;
  onChangeEffect: (style: SlideEffectStyle) => void;
  onChangeEffectIntensity?: (val: number) => void;
  previewThumbUrl?: string | null;
  defaultOpen?: boolean;
  initialTab?: VisualDrawerCategory;
  onOptionPicked?: (category: VisualDrawerCategory) => void;
  onValidate?: () => void;
}

export const InlineVisualStudioDrawer: React.FC<InlineVisualStudioDrawerProps> = ({
  slidesCount,
  pairIndex,
  transitionStyle,
  animationStyle,
  effectStyle,
  effectIntensity = 70,
  perPairTransitions,
  onChangeGlobalTransition,
  onChangePairTransition,
  onChangeAnimation,
  onChangeEffect,
  onChangeEffectIntensity,
  previewThumbUrl = null,
  defaultOpen = false,
  initialTab = 'effects',
  onOptionPicked,
  onValidate,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(onValidate ? true : defaultOpen);
  const [activeTab, setActiveTab] = useState<VisualDrawerCategory>(initialTab);

  const [applyToAll, setApplyToAll] = useState<boolean>(
    perPairTransitions[pairIndex] === undefined
  );

  const activeTransitionForPair =
    !applyToAll && perPairTransitions[pairIndex]
      ? perPairTransitions[pairIndex]
      : transitionStyle;

  const [transitionSubCat, setTransitionSubCat] = useState<TransitionSubCategory>(() => {
    const matched = TRANSITION_OPTIONS.find((o) => o.id === activeTransitionForPair)?.subCategory;
    return matched || 'analogique';
  });

  const [animationSubCat, setAnimationSubCat] = useState<AnimationSubCategory>(() => {
    const matched = ANIMATION_OPTIONS.find((o) => o.id === animationStyle)?.subCategory;
    return matched || 'basique';
  });

  const [effectSubCat, setEffectSubCat] = useState<EffectSubCategory>(() => {
    const matched = EFFECT_OPTIONS.find((o) => o.id === effectStyle)?.subCategory;
    return matched || 'afrofuturism';
  });

  useEffect(() => {
    setApplyToAll(perPairTransitions[pairIndex] === undefined);
  }, [pairIndex, perPairTransitions]);

  useEffect(() => {
    if (activeTransitionForPair !== 'none') {
      const matched = TRANSITION_OPTIONS.find((o) => o.id === activeTransitionForPair)?.subCategory;
      if (matched) setTransitionSubCat(matched);
    }
  }, [activeTransitionForPair]);

  useEffect(() => {
    if (animationStyle !== 'none') {
      const matched = ANIMATION_OPTIONS.find((o) => o.id === animationStyle)?.subCategory;
      if (matched) setAnimationSubCat(matched);
    }
  }, [animationStyle]);

  useEffect(() => {
    if (effectStyle !== 'none') {
      const matched = EFFECT_OPTIONS.find((o) => o.id === effectStyle)?.subCategory;
      if (matched) setEffectSubCat(matched);
    }
  }, [effectStyle]);

  const safeIntensity = clampIntensity(effectIntensity, 70);

  const visibleTransitions = useMemo(
    () =>
      TRANSITION_OPTIONS.filter(
        (opt) => opt.id !== 'none' && (opt.subCategory || 'basique') === transitionSubCat
      ),
    [transitionSubCat]
  );

  const visibleAnimations = useMemo(
    () =>
      ANIMATION_OPTIONS.filter(
        (opt) => opt.id !== 'none' && (opt.subCategory || 'basique') === animationSubCat
      ),
    [animationSubCat]
  );

  const visibleEffects = useMemo(
    () =>
      EFFECT_OPTIONS.filter(
        (opt) => opt.id !== 'none' && (opt.subCategory || 'basique') === effectSubCat
      ),
    [effectSubCat]
  );

  const handleToggleDrawer = () => {
    setIsOpen((prev) => !prev);
  };

  const handleSelectCategory = (cat: VisualDrawerCategory) => {
    if (!isOpen) setIsOpen(true);
    setActiveTab(cat);
  };

  const handleResetToOriginal = () => {
    if (activeTab === 'transitions') {
      if (applyToAll || slidesCount < 2) {
        onChangeGlobalTransition('none');
        if (perPairTransitions[pairIndex] !== undefined) {
          onChangePairTransition(pairIndex, null);
        }
      } else {
        onChangePairTransition(pairIndex, 'none');
      }
      onOptionPicked?.('transitions');
    } else if (activeTab === 'animations') {
      onChangeAnimation('none');
      onOptionPicked?.('animations');
    } else {
      onChangeEffect('none');
      onOptionPicked?.('effects');
    }
  };

  const isOriginalActive =
    (activeTab === 'transitions' && activeTransitionForPair === 'none') ||
    (activeTab === 'animations' && animationStyle === 'none') ||
    (activeTab === 'effects' && effectStyle === 'none');

  const subCategories =
    activeTab === 'transitions'
      ? TRANSITION_SUBCATEGORIES
      : activeTab === 'animations'
      ? ANIMATION_SUBCATEGORIES
      : EFFECT_SUBCATEGORIES;

  const activeSubCategory =
    activeTab === 'transitions'
      ? transitionSubCat
      : activeTab === 'animations'
      ? animationSubCat
      : effectSubCat;

  const handleSelectSubCategory = (subId: string) => {
    if (activeTab === 'transitions') {
      setTransitionSubCat(subId as TransitionSubCategory);
    } else if (activeTab === 'animations') {
      setAnimationSubCat(subId as AnimationSubCategory);
    } else {
      setEffectSubCat(subId as EffectSubCategory);
    }
  };

  return (
    <div className="rounded-2xl bg-[#11111b] border border-[#313244] overflow-hidden shadow-lg">
      {/* Bouton à tiroir repliable uniquement en vue studio inline */}
      {!onValidate && (
        <button
          type="button"
          onClick={handleToggleDrawer}
          aria-expanded={isOpen}
          className="w-full min-h-[44px] px-3 py-2 bg-[#181825] hover:bg-[#242538] text-xs font-bold text-[#cdd6f4] flex items-center justify-between gap-2 cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <span className="w-7 h-7 rounded-lg bg-[#f59e0b]/15 text-[#f59e0b] flex items-center justify-center shrink-0">
              <Wand2 className="w-3.5 h-3.5" />
            </span>
            <div className="flex flex-col items-start min-w-0 flex-1 overflow-hidden text-left">
              <span className="block w-full text-xs font-extrabold text-white truncate">
                Tiroir Pro : Transitions ({TRANSITION_OPTIONS.length - 1}), Animations ({ANIMATION_OPTIONS.length - 1}) &amp; Effets ({EFFECT_OPTIONS.length - 1})
              </span>
              <span className="block w-full text-[10px] font-medium text-[#a6adc8] truncate">
                {getTransitionLabel(activeTransitionForPair, true)} ·{' '}
                {getAnimationLabel(animationStyle, true)} ·{' '}
                {getEffectLabel(effectStyle, true)} ({safeIntensity}%)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-[#f59e0b] shrink-0 font-extrabold whitespace-nowrap px-2 py-1 rounded-lg bg-[#f59e0b]/10 border border-[#f59e0b]/35">
            <span>{isOpen ? 'Fermer' : 'Ouvrir'}</span>
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>
      )}

      {(isOpen || Boolean(onValidate)) && (
        <div
          className={`vox-drawer-reveal p-2.5 space-y-2.5 bg-[#0f1016] ${
            !onValidate ? 'border-t border-[#313244]' : ''
          }`}
        >
          {/* Rangée 1 : Sélecteur principal (Transitions | Animations | Effets) + Validation ✓ */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 grid grid-cols-3 gap-1 p-1 bg-[#181825] rounded-xl border border-[#313244]">
              <button
                type="button"
                onClick={() => handleSelectCategory('transitions')}
                className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                  activeTab === 'transitions'
                    ? 'bg-[#f59e0b] text-[#11111b] shadow'
                    : 'text-[#a6adc8] hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Transitions</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectCategory('animations')}
                className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                  activeTab === 'animations'
                    ? 'bg-[#67e8f9] text-[#09090b] shadow'
                    : 'text-[#a6adc8] hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Animations</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectCategory('effects')}
                className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                  activeTab === 'effects'
                    ? 'bg-white text-[#09090b] shadow'
                    : 'text-[#a6adc8] hover:text-white'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5 shrink-0" />
                <span>Effets</span>
              </button>
            </div>

            {onValidate && (
              <button
                type="button"
                onClick={onValidate}
                aria-label="Valider les réglages visuels"
                title="Valider et revenir à Visuel Vidéo"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#181825] hover:bg-[#313244] border border-[#313244] text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <Check className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Rangée 2 : Sous-catégories pro défilables pour Transitions, Animations & Effets */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {subCategories.map((sub) => {
              const isSubActive = activeSubCategory === sub.id;
              const isRidiaLArt =
                (activeTab === 'effects' && sub.id === 'afrofuturism') ||
                (activeTab === 'transitions' && sub.id === 'analogique');
              return (
                <button
                  key={`${activeTab}-${sub.id}`}
                  type="button"
                  onClick={() => handleSelectSubCategory(sub.id)}
                  className={`min-h-[32px] px-3.5 py-1 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-all shrink-0 ${
                    isSubActive
                      ? isRidiaLArt
                        ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#09090b] shadow-sm'
                        : 'bg-white text-[#0b0b12] shadow-sm'
                      : isRidiaLArt
                      ? 'text-[#fbbf24] hover:text-white bg-[#f59e0b]/15 border border-[#f59e0b]/35'
                      : 'text-[#cdd6f4]/80 hover:text-white bg-transparent'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>

          {/* Option par paire quand Transitions est ouvert */}
          {activeTab === 'transitions' && slidesCount >= 2 && (
            <div className="flex items-center justify-between px-1.5 text-[11px] text-[#a6adc8]">
              <span>Passage image #{pairIndex + 1} ⇄ #{pairIndex + 2}</span>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-[#fbbf24]">
                <input
                  type="checkbox"
                  checked={applyToAll}
                  onChange={(e) => {
                    setApplyToAll(e.target.checked);
                    if (e.target.checked && perPairTransitions[pairIndex] !== undefined) {
                      onChangePairTransition(pairIndex, null);
                    } else if (!e.target.checked && perPairTransitions[pairIndex] === undefined) {
                      onChangePairTransition(pairIndex, transitionStyle);
                    }
                  }}
                  className="accent-[#fbbf24]"
                />
                <span>Appliquer à toutes</span>
              </label>
            </div>
          )}

          {/* Barre de réglage VALEUR (intensité / amplitude en temps réel) */}
          {(activeTab === 'effects' || activeTab === 'animations') && onChangeEffectIntensity && (
            <div className="px-2">
              <div className="relative max-w-sm mx-auto h-8 rounded-full bg-[#1e293b] border border-[#334155] overflow-hidden flex items-center select-none">
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#5eead4] to-[#67e8f9] transition-[width] duration-75"
                  style={{ width: `${Math.max(6, safeIntensity)}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={safeIntensity}
                  onChange={(e) => onChangeEffectIntensity(Number(e.target.value))}
                  aria-label="Valeur d'intensité de l'effet"
                  className="relative z-10 w-full h-full opacity-0 cursor-pointer"
                />
                <span className="pointer-events-none absolute left-3 text-[11px] font-black text-[#09090b] mix-blend-normal">
                  {safeIntensity}%
                </span>
                <span className="pointer-events-none absolute right-3 text-[11px] font-black tracking-wide uppercase text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                  VALEUR
                </span>
              </div>
            </div>
          )}

          {/* Bande horizontale des vignettes animées (ORIGINAL + Options filtrées par sous-catégorie) */}
          <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={handleResetToOriginal}
              className={`shrink-0 w-[68px] h-[78px] rounded-xl overflow-hidden border flex flex-col cursor-pointer transition-all ${
                isOriginalActive
                  ? 'border-white ring-2 ring-white/50'
                  : 'border-[#2e303c] hover:border-white/40'
              }`}
              title="Revenir à l'original (sans effet ni mouvement)"
            >
              <div className="flex-1 w-full bg-[#24262e] flex items-center justify-center">
                <Ban className="w-7 h-7 text-white stroke-[2.2]" />
              </div>
              <div className="w-full py-0.5 bg-black text-center">
                <span className="text-[9px] font-black tracking-tight uppercase text-white block truncate px-0.5">
                  ORIGINAL
                </span>
              </div>
            </button>

            {activeTab === 'transitions' &&
              visibleTransitions.map((opt) => {
                const isActive = activeTransitionForPair === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (applyToAll || slidesCount < 2) {
                        onChangeGlobalTransition(opt.id);
                        if (perPairTransitions[pairIndex] !== undefined) {
                          onChangePairTransition(pairIndex, null);
                        }
                      } else {
                        onChangePairTransition(pairIndex, opt.id);
                      }
                      onOptionPicked?.('transitions');
                    }}
                    className={`shrink-0 w-[68px] h-[78px] rounded-xl overflow-hidden border flex flex-col cursor-pointer transition-all ${
                      isActive
                        ? 'border-[#f59e0b] ring-2 ring-[#f59e0b]/60'
                        : 'border-[#2e303c] hover:border-[#f59e0b]/60'
                    }`}
                    title={opt.description}
                  >
                    <div className="flex-1 w-full min-h-0">
                      <AnimatedVisualOptionIcon
                        category="transitions"
                        optionId={opt.id}
                        isActive={isActive}
                        previewThumbUrl={previewThumbUrl}
                        fillCard
                      />
                    </div>
                    <div
                      className={`w-full py-0.5 px-0.5 text-center ${
                        isActive ? 'bg-[#f59e0b] text-[#09090b]' : 'bg-[#67e8f9] text-[#09090b]'
                      }`}
                    >
                      <span className="text-[9px] font-black tracking-tight uppercase block truncate">
                        {opt.shortLabel}
                      </span>
                    </div>
                  </button>
                );
              })}

            {activeTab === 'animations' &&
              visibleAnimations.map((opt) => {
                const isActive = animationStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeAnimation(opt.id);
                      onOptionPicked?.('animations');
                    }}
                    className={`shrink-0 w-[68px] h-[78px] rounded-xl overflow-hidden border flex flex-col cursor-pointer transition-all ${
                      isActive
                        ? 'border-[#67e8f9] ring-2 ring-[#67e8f9]/70'
                        : 'border-[#2e303c] hover:border-[#67e8f9]/60'
                    }`}
                    title={opt.description}
                  >
                    <div className="flex-1 w-full min-h-0">
                      <AnimatedVisualOptionIcon
                        category="animations"
                        optionId={opt.id}
                        isActive={isActive}
                        previewThumbUrl={previewThumbUrl}
                        intensity={safeIntensity}
                        fillCard
                      />
                    </div>
                    <div
                      className={`w-full py-0.5 px-0.5 text-center ${
                        isActive ? 'bg-white text-[#09090b]' : 'bg-[#67e8f9] text-[#09090b]'
                      }`}
                    >
                      <span className="text-[9px] font-black tracking-tight uppercase block truncate">
                        {opt.shortLabel}
                      </span>
                    </div>
                  </button>
                );
              })}

            {activeTab === 'effects' &&
              visibleEffects.map((opt) => {
                const isActive = effectStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeEffect(opt.id);
                      onOptionPicked?.('effects');
                    }}
                    className={`shrink-0 w-[68px] h-[78px] rounded-xl overflow-hidden border flex flex-col cursor-pointer transition-all ${
                      isActive
                        ? 'border-white ring-2 ring-white/70'
                        : 'border-[#2e303c] hover:border-[#67e8f9]/60'
                    }`}
                    title={opt.description}
                  >
                    <div className="flex-1 w-full min-h-0">
                      <AnimatedVisualOptionIcon
                        category="effects"
                        optionId={opt.id}
                        isActive={isActive}
                        previewThumbUrl={previewThumbUrl}
                        intensity={safeIntensity}
                        fillCard
                      />
                    </div>
                    <div
                      className={`w-full py-0.5 px-0.5 text-center ${
                        isActive ? 'bg-white text-[#09090b]' : 'bg-[#67e8f9] text-[#09090b]'
                      }`}
                    >
                      <span className="text-[9px] font-black tracking-tight uppercase block truncate">
                        {opt.shortLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};
