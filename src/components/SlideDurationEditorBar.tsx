/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Clock, ChevronLeft, ChevronRight, RotateCcw, Play, Copy, MapPin } from 'lucide-react';
import { clampIndividualSlideDuration, type SlideTimelineSlot } from '../utils/subtitleSettings';

interface SlideDurationEditorBarProps {
  selectedSlideIndex: number;
  selectedSlideName?: string;
  slots: SlideTimelineSlot[];
  totalSlidesDurationSec: number;
  referenceAudioDurationSec: number;
  currentTimeSec?: number;
  onSelectSlideIndex?: (nextIdx: number) => void;
  onChangeSlideDuration: (slideIdx: number, nextSec: number | null) => void;
  onAnchorAtTime?: (slideIdx: number, startSec: number | null) => void;
  onDuplicateSlide?: (slideIdx: number) => void;
  onResetAllDurations?: () => void;
  onPreviewFromTime?: (startSec: number) => void;
}

const QUICK_DURATION_PRESETS = [2, 3, 4, 6, 8, 12, 15];

function formatCompactSec(sec: number): string {
  const rounded = Math.round(sec * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}s` : `${rounded.toFixed(1)}s`;
}

export const SlideDurationEditorBar: React.FC<SlideDurationEditorBarProps> = ({
  selectedSlideIndex,
  selectedSlideName,
  slots,
  totalSlidesDurationSec,
  referenceAudioDurationSec,
  currentTimeSec,
  onSelectSlideIndex,
  onChangeSlideDuration,
  onAnchorAtTime,
  onDuplicateSlide,
  onResetAllDurations,
  onPreviewFromTime,
}) => {
  if (slots.length === 0) return null;

  const safeIdx = Math.max(0, Math.min(slots.length - 1, selectedSlideIndex));
  const activeSlot = slots[safeIdx];
  const hasAnyCustom = slots.some((s) => s.isCustom || s.isAnchored);
  const currentDur = Math.round(activeSlot.durationSec * 10) / 10;
  const sliderMax = Math.max(30, Math.min(90, Math.ceil(Math.max(currentDur + 10, referenceAudioDurationSec || 30))));

  const stepDuration = (delta: number) => {
    const next = clampIndividualSlideDuration(currentDur + delta);
    onChangeSlideDuration(safeIdx, next);
  };

  return (
    <div className="p-3 rounded-xl bg-[#11111b] border border-[#f59e0b]/35 space-y-2.5">
      {/* Header: Selected slide + interval metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
          <span className="text-xs font-bold text-[#cdd6f4] truncate">
            Durée de l&apos;image #{safeIdx + 1}
            {selectedSlideName ? ` · ${selectedSlideName}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] tabular-nums text-[#a6adc8]">
          <span className="font-semibold text-[#fbbf24]">
            {formatCompactSec(activeSlot.startSec)} → {formatCompactSec(activeSlot.endSec)}
          </span>
          <span aria-hidden="true">·</span>
          <span className={activeSlot.isAnchored || activeSlot.isCustom ? 'text-[#f59e0b] font-bold' : 'text-[#a6adc8]'}>
            {activeSlot.isAnchored ? 'Ancré' : activeSlot.isCustom ? 'Perso' : 'Auto'}
          </span>
        </div>
      </div>

      {/* Main Stepper + Range Slider Row */}
      <div className="flex items-center gap-2">
        {slots.length > 1 && onSelectSlideIndex && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={() => onSelectSlideIndex(Math.max(0, safeIdx - 1))}
              title="Image précédente"
              aria-label="Sélectionner l'image précédente"
              className="min-w-[36px] min-h-[40px] rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] disabled:opacity-30 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safeIdx >= slots.length - 1}
              onClick={() => onSelectSlideIndex(Math.min(slots.length - 1, safeIdx + 1))}
              title="Image suivante"
              aria-label="Sélectionner l'image suivante"
              className="min-w-[36px] min-h-[40px] rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] disabled:opacity-30 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => stepDuration(-0.1)}
          disabled={currentDur <= 0.3}
          aria-label="Réduire la durée de 0.1 seconde"
          className="min-w-[40px] min-h-[40px] px-1.5 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-bold text-[#cdd6f4] disabled:opacity-35 cursor-pointer shrink-0 tabular-nums"
        >
          -0.1s
        </button>

        <div className="flex-1 min-w-[80px] flex items-center">
          <input
            type="range"
            min={0.3}
            max={sliderMax}
            step={0.1}
            value={Math.min(sliderMax, currentDur)}
            onChange={(e) => onChangeSlideDuration(safeIdx, parseFloat(e.target.value))}
            aria-label={`Durée d'affichage de l'image ${safeIdx + 1} en secondes`}
            className="w-full h-2.5 bg-[#313244] rounded-lg appearance-none cursor-pointer accent-[#f59e0b]"
          />
        </div>

        <button
          type="button"
          onClick={() => stepDuration(0.1)}
          aria-label="Augmenter la durée de 0.1 seconde"
          className="min-w-[40px] min-h-[40px] px-1.5 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-bold text-[#cdd6f4] cursor-pointer shrink-0 tabular-nums"
        >
          +0.1s
        </button>

        <span className="min-w-[46px] text-right font-mono font-extrabold text-xs text-[#fbbf24] tabular-nums shrink-0">
          {formatCompactSec(currentDur)}
        </span>
      </div>

      {/* Quick Presets + Auto + Preview Jump */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_DURATION_PRESETS.map((sec) => {
            const isMatch = activeSlot.isCustom && Math.abs(currentDur - sec) < 0.25;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeSlideDuration(safeIdx, sec)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold cursor-pointer border transition-colors ${
                  isMatch
                    ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                    : 'bg-[#181825] hover:bg-[#313244] text-[#cdd6f4] border-[#313244]'
                }`}
              >
                {sec}s
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onChangeSlideDuration(safeIdx, null)}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors ${
              !activeSlot.isCustom
                ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa]'
                : 'bg-[#181825] hover:bg-[#313244] text-[#89b4fa] border-[#89b4fa]/40'
            }`}
            title="Revenir au calcul automatique selon la voix ou la musique"
          >
            Auto
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {onAnchorAtTime && safeIdx > 0 && typeof currentTimeSec === 'number' && (
            <button
              type="button"
              onClick={() => onAnchorAtTime(safeIdx, Math.round(Math.max(0.3, currentTimeSec) * 10) / 10)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] text-[11px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title={`Caler l'apparition de l'image #${safeIdx + 1} à la position du lecteur (${formatCompactSec(currentTimeSec)})`}
            >
              <MapPin className="w-3 h-3" />
              <span>Placer à {formatCompactSec(currentTimeSec)}</span>
            </button>
          )}

          {onDuplicateSlide && (
            <button
              type="button"
              onClick={() => onDuplicateSlide(safeIdx)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 border border-[#89b4fa]/45 text-[#89b4fa] text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Dupliquer l'image sélectionnée juste après celle-ci"
            >
              <Copy className="w-3 h-3" />
              <span>Dupliquer</span>
            </button>
          )}

          {onPreviewFromTime && (
            <button
              type="button"
              onClick={() => onPreviewFromTime(activeSlot.startSec)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 border border-[#f59e0b]/45 text-[#fbbf24] text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Positionner le lecteur au début de cette image"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Tester à {formatCompactSec(activeSlot.startSec)}</span>
            </button>
          )}

          {hasAnyCustom && onResetAllDurations && (
            <button
              type="button"
              onClick={onResetAllDurations}
              className="min-h-[34px] px-2 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[#a6adc8] hover:text-[#cdd6f4] text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Réinitialiser toutes les durées individuelles"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Tout Auto</span>
            </button>
          )}
        </div>
      </div>

      {/* Footer comparison: Slideshow total vs Voice/Music duration */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5 text-[11px] text-[#a6adc8] tabular-nums">
        <span>
          Total visuels : <strong className="text-[#cdd6f4]">{formatCompactSec(totalSlidesDurationSec)}</strong>
        </span>
        {referenceAudioDurationSec > 0 && (
          <span>
            Voix / Musique : <strong className="text-[#89b4fa]">{formatCompactSec(referenceAudioDurationSec)}</strong>
          </span>
        )}
      </div>
    </div>
  );
};
