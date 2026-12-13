/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  EFFECT_OPTIONS,
  TRANSITION_OPTIONS,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
} from '../utils/subtitleSettings';

export interface InlineVisualStudioDrawerProps {
  slidesCount: number;
  pairIndex: number;
  transitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  perPairTransitions: Record<number, SlideTransitionStyle>;
  onChangeGlobalTransition: (style: SlideTransitionStyle) => void;
  onChangePairTransition: (pairIdx: number, style: SlideTransitionStyle | null) => void;
  onChangeAnimation: (style: SlideAnimationStyle) => void;
  onChangeEffect: (style: SlideEffectStyle) => void;
}

export const InlineVisualStudioDrawer: React.FC<InlineVisualStudioDrawerProps> = ({
  slidesCount,
  pairIndex,
  transitionStyle,
  animationStyle,
  effectStyle,
  perPairTransitions,
  onChangeGlobalTransition,
  onChangePairTransition,
  onChangeAnimation,
  onChangeEffect,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'transitions' | 'animations' | 'effects'>('transitions');
  const [applyToAll, setApplyToAll] = useState<boolean>(perPairTransitions[pairIndex] === undefined);

  const activeTransitionForPair =
    !applyToAll && perPairTransitions[pairIndex]
      ? perPairTransitions[pairIndex]
      : transitionStyle;

  return (
    <div className="rounded-xl bg-[#11111b] border border-[#313244] overflow-hidden transition-all shadow-sm">
      {/* Bouton à tiroir principal sous l'écran de visualisation */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full min-h-[40px] px-3 py-2 bg-[#181825] hover:bg-[#313244] text-xs font-bold text-[#cdd6f4] flex items-center justify-between gap-2 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Wand2 className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
          <span className="truncate">
            Tiroir Studio Visuel · Transitions, Animations & Effets
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-[#f59e0b] shrink-0 font-semibold">
          <span>{isOpen ? 'Fermer' : 'Ouvrir'}</span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Contenu du tiroir repliable */}
      {isOpen && (
        <div className="p-3 space-y-3 bg-[#11111b] border-t border-[#313244]">
          {/* Onglets sélecteurs de catégorie */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#181825] rounded-xl border border-[#313244]">
            <button
              type="button"
              onClick={() => setActiveTab('transitions')}
              className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                activeTab === 'transitions'
                  ? 'bg-[#f59e0b] text-[#11111b] shadow'
                  : 'text-[#a6adc8] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Transitions</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('animations')}
              className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                activeTab === 'animations'
                  ? 'bg-[#89b4fa] text-[#11111b] shadow'
                  : 'text-[#a6adc8] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Animations</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('effects')}
              className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                activeTab === 'effects'
                  ? 'bg-[#cba6f7] text-[#11111b] shadow'
                  : 'text-[#a6adc8] hover:text-white'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Effets</span>
            </button>
          </div>

          {/* Options pour Transitions */}
          {activeTab === 'transitions' && (
            <div className="space-y-2">
              {slidesCount >= 2 && (
                <div className="flex items-center justify-between px-1 text-[10px] text-[#a6adc8]">
                  <span>Paire actuelle #{pairIndex + 1}</span>
                  <label className="flex items-center gap-1 cursor-pointer font-semibold text-[#fbbf24]">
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

              <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
                {TRANSITION_OPTIONS.map((opt) => {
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
                      }}
                      className={`shrink-0 min-h-[48px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                        isActive
                          ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-white ring-1 ring-[#f59e0b]/50'
                          : 'bg-[#181825] border-[#313244] text-[#cdd6f4] hover:border-[#89b4fa]/60'
                      }`}
                      title={opt.description}
                    >
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-bold whitespace-nowrap">{opt.label}</span>
                        {isActive && <Check className="w-3 h-3 text-[#f59e0b]" />}
                      </div>
                      <span className="text-[9px] text-[#a6adc8]">{opt.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Options pour Animations */}
          {activeTab === 'animations' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
              {ANIMATION_OPTIONS.map((opt) => {
                const isActive = animationStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAnimation(opt.id)}
                    className={`shrink-0 min-h-[48px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                      isActive
                        ? 'bg-[#89b4fa]/20 border-[#89b4fa] text-white ring-1 ring-[#89b4fa]/50'
                        : 'bg-[#181825] border-[#313244] text-[#cdd6f4] hover:border-[#89b4fa]/60'
                    }`}
                    title={opt.description}
                  >
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold whitespace-nowrap">{opt.label}</span>
                      {isActive && <Check className="w-3 h-3 text-[#89b4fa]" />}
                    </div>
                    <span className="text-[9px] text-[#a6adc8]">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Options pour Effets */}
          {activeTab === 'effects' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar">
              {EFFECT_OPTIONS.map((opt) => {
                const isActive = effectStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeEffect(opt.id)}
                    className={`shrink-0 min-h-[48px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                      isActive
                        ? 'bg-[#cba6f7]/20 border-[#cba6f7] text-white ring-1 ring-[#cba6f7]/50'
                        : 'bg-[#181825] border-[#313244] text-[#cdd6f4] hover:border-[#cba6f7]/60'
                    }`}
                    title={opt.description}
                  >
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold whitespace-nowrap">{opt.label}</span>
                      {isActive && <Check className="w-3 h-3 text-[#cba6f7]" />}
                    </div>
                    <span className="text-[9px] text-[#a6adc8]">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
