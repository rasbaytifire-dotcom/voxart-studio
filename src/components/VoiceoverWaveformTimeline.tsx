/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Magnet,
  Play,
  Pause,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  AudioWaveform,
} from 'lucide-react';
import {
  computeSlideAnchorBounds,
  type SlideTimelineSlot,
} from '../utils/subtitleSettings';
import {
  extractAudioWaveformProfile,
  type AudioWaveformProfile,
} from '../utils/audioWaveform';

export interface TimelineSubtitleCue {
  start: number;
  end: number;
  text: string;
}

interface VoiceoverWaveformTimelineProps {
  audioSource?: Blob | string | null;
  totalDurationSec: number;
  currentTimeSec: number;
  slots: SlideTimelineSlot[];
  selectedSlideIndex: number;
  slideNames?: string[];
  segments?: TimelineSubtitleCue[];
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onSelectSlideIndex: (idx: number) => void;
  onSeekTime: (sec: number) => void;
  onAnchorSlideStartTime: (slideIdx: number, startSec: number | null) => void;
}

function formatTimeTenths(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10 + 1e-4);
  if (mins > 0) {
    return `${mins}:${String(whole).padStart(2, '0')}.${tenths}`;
  }
  return `${whole}.${tenths}s`;
}

export const VoiceoverWaveformTimeline: React.FC<VoiceoverWaveformTimelineProps> = ({
  audioSource,
  totalDurationSec,
  currentTimeSec,
  slots,
  selectedSlideIndex,
  slideNames,
  segments = [],
  isPlaying = false,
  onTogglePlay,
  onSelectSlideIndex,
  onSeekTime,
  onAnchorSlideStartTime,
}) => {
  const [waveform, setWaveform] = useState<AudioWaveformProfile | null>(null);
  const [zoomFactor, setZoomFactor] = useState<1 | 3 | 5>(1);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [showSubtitleSnapList, setShowSubtitleSnapList] = useState<boolean>(false);
  const [draggingSlideIdx, setDraggingSlideIdx] = useState<number | null>(null);
  const [isScrubbingWave, setIsScrubbingWave] = useState<boolean>(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const lockedWindowRef = useRef<{ start: number; end: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!audioSource) {
      setWaveform(null);
      return;
    }
    void extractAudioWaveformProfile(audioSource, 160).then((profile) => {
      if (!cancelled) {
        setWaveform(profile);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [audioSource]);

  const effectiveTotalSec = Math.max(1, totalDurationSec || waveform?.durationSec || 4);
  const safeCurrentTime = Math.max(0, Math.min(effectiveTotalSec, currentTimeSec));

  // Target slide for anchoring (slide #0 always opens at 0.0s, so default quick-pin target is #1 if > 1 slides)
  const targetPinIdx = useMemo(() => {
    if (slots.length <= 1) return 0;
    if (selectedSlideIndex >= 1 && selectedSlideIndex < slots.length) return selectedSlideIndex;
    return 1;
  }, [selectedSlideIndex, slots.length]);

  const targetSlot = slots[targetPinIdx];
  const canPinTarget = slots.length > 1 && targetPinIdx >= 1;

  // Viewport calculation (freeze during pointer drags so the zoomed timeline doesn't jump under finger)
  const computedWindow = useMemo(() => {
    if (zoomFactor === 1 || effectiveTotalSec <= 4) {
      return { start: 0, end: effectiveTotalSec };
    }
    const span = Math.max(3, effectiveTotalSec / zoomFactor);
    const half = span / 2;
    let start = safeCurrentTime - half;
    let end = safeCurrentTime + half;
    if (start < 0) {
      end = Math.min(effectiveTotalSec, end - start);
      start = 0;
    }
    if (end > effectiveTotalSec) {
      start = Math.max(0, start - (end - effectiveTotalSec));
      end = effectiveTotalSec;
    }
    return { start, end };
  }, [zoomFactor, effectiveTotalSec, safeCurrentTime]);

  const activeWindow =
    (draggingSlideIdx !== null || isScrubbingWave) && lockedWindowRef.current
      ? lockedWindowRef.current
      : computedWindow;

  const viewSpan = Math.max(0.5, activeWindow.end - activeWindow.start);

  const timeToPct = (sec: number) =>
    Math.max(0, Math.min(100, ((sec - activeWindow.start) / viewSpan) * 100));

  const clientXToTime = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return safeCurrentTime;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round((activeWindow.start + ratio * viewSpan) * 10) / 10;
  };

  // Snap candidate time toward nearby subtitle start or speech onset
  const applySmartSnap = (rawSec: number, minSec: number, maxSec: number): number => {
    let best = rawSec;
    if (snapEnabled) {
      const threshold = zoomFactor >= 3 ? 0.15 : 0.25;
      let bestDist = threshold;
      for (const seg of segments) {
        const d = Math.abs(seg.start - rawSec);
        if (d <= bestDist) {
          bestDist = d;
          best = seg.start;
        }
      }
      if (waveform?.silenceStartsSec) {
        for (const onset of waveform.silenceStartsSec) {
          const d = Math.abs(onset - rawSec);
          if (d <= bestDist) {
            bestDist = d;
            best = onset;
          }
        }
      }
    }
    const rounded = Math.round(best * 10) / 10;
    return Math.max(minSec, Math.min(maxSec, rounded));
  };

  const activeSubtitleCue = useMemo(
    () =>
      segments.find((s) => safeCurrentTime >= s.start && safeCurrentTime <= s.end + 0.05) || null,
    [segments, safeCurrentTime]
  );

  // Visible bars sliced to zoomed window
  const visibleBars = useMemo(() => {
    const peaks = waveform?.peaks;
    if (!peaks || peaks.length === 0) return [];
    const totalBars = peaks.length;
    const startIdx = Math.max(0, Math.floor((activeWindow.start / effectiveTotalSec) * totalBars));
    const endIdx = Math.min(
      totalBars,
      Math.max(startIdx + 1, Math.ceil((activeWindow.end / effectiveTotalSec) * totalBars))
    );
    const out: Array<{ idx: number; peak: number; sec: number }> = [];
    for (let i = startIdx; i < endIdx; i++) {
      out.push({
        idx: i,
        peak: peaks[i],
        sec: (i / totalBars) * effectiveTotalSec,
      });
    }
    return out;
  }, [waveform, activeWindow.start, activeWindow.end, effectiveTotalSec]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSlideIdx !== null) return;
    lockedWindowRef.current = computedWindow;
    setIsScrubbingWave(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore unsupported or expired pointer capture
    }
    onSeekTime(clientXToTime(e.clientX));
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSlideIdx !== null) {
      const rawSec = clientXToTime(e.clientX);
      const { minSec, maxSec } = computeSlideAnchorBounds(
        slots,
        draggingSlideIdx,
        effectiveTotalSec
      );
      const snapped = applySmartSnap(rawSec, minSec, maxSec);
      onAnchorSlideStartTime(draggingSlideIdx, snapped);
      onSeekTime(snapped);
      return;
    }
    if (isScrubbingWave) {
      onSeekTime(clientXToTime(e.clientX));
    }
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore pointer capture release error
    }
    setDraggingSlideIdx(null);
    setIsScrubbingWave(false);
    lockedWindowRef.current = null;
  };

  const handlePinSlideAtCurrentTime = (slideIdx: number) => {
    if (slideIdx <= 0 || slideIdx >= slots.length) return;
    const { minSec, maxSec } = computeSlideAnchorBounds(slots, slideIdx, effectiveTotalSec);
    const clamped = Math.round(Math.max(minSec, Math.min(maxSec, safeCurrentTime)) * 10) / 10;
    onSelectSlideIndex(slideIdx);
    onAnchorSlideStartTime(slideIdx, clamped);
  };

  const handleStepSlideAnchor = (slideIdx: number, deltaSec: number) => {
    if (slideIdx <= 0 || !slots[slideIdx]) return;
    const { minSec, maxSec } = computeSlideAnchorBounds(slots, slideIdx, effectiveTotalSec);
    const next = Math.round(
      Math.max(minSec, Math.min(maxSec, slots[slideIdx].startSec + deltaSec)) * 10
    ) / 10;
    onAnchorSlideStartTime(slideIdx, next);
    onSeekTime(next);
  };

  const targetBounds = canPinTarget
    ? computeSlideAnchorBounds(slots, targetPinIdx, effectiveTotalSec)
    : { minSec: 0, maxSec: 0 };

  return (
    <div className="p-3.5 rounded-2xl bg-[#181825] border border-[#313244] space-y-3">
      {/* Header Row: Title, Live Timecode & Zoom / Snap Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AudioWaveform className="w-4 h-4 text-[#f59e0b] shrink-0" />
          <span className="text-xs font-bold text-[#cdd6f4] truncate">
            Calage précis sur la voix off
          </span>
          <span className="text-xs font-mono tabular-nums font-bold text-[#fbbf24]">
            {formatTimeTenths(safeCurrentTime)}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#a6adc8]">
            / {formatTimeTenths(effectiveTotalSec)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSnapEnabled((v) => !v)}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
              snapEnabled
                ? 'bg-[#89b4fa]/20 text-[#89b4fa] border-[#89b4fa]/50'
                : 'bg-[#11111b] text-[#a6adc8] border-[#313244]'
            }`}
            title="Aimanter automatiquement les repères sur les débuts de phrases et respirations"
          >
            <Magnet className="w-3.5 h-3.5" />
            <span>Aimant</span>
          </button>

          <div
            className="flex items-center bg-[#11111b] border border-[#313244] rounded-lg p-0.5"
            role="group"
            aria-label="Zoom de la timeline audio"
          >
            <ZoomIn className="w-3.5 h-3.5 text-[#a6adc8] mx-1.5 shrink-0" />
            {([1, 3, 5] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomFactor(z)}
                className={`min-w-[32px] min-h-[28px] px-2 rounded-md text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                  zoomFactor === z
                    ? 'bg-[#f59e0b] text-[#11111b]'
                    : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                {z}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live spoken cue at cursor */}
      {activeSubtitleCue && (
        <div className="px-3 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#cdd6f4] truncate">
            « {activeSubtitleCue.text} »
          </span>
          <span className="font-mono tabular-nums text-[#a6adc8] shrink-0">
            {formatTimeTenths(activeSubtitleCue.start)} → {formatTimeTenths(activeSubtitleCue.end)}
          </span>
        </div>
      )}

      {/* Interactive Waveform + Draggable Image Pin Track */}
      <div
        ref={trackRef}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        onPointerCancel={handleTrackPointerUp}
        className="relative h-24 rounded-xl bg-[#11111b] border border-[#313244] overflow-hidden select-none touch-none cursor-crosshair"
      >
        {/* Top Track Strip for Slide Anchor Pins */}
        <div className="absolute top-0 left-0 right-0 h-7 bg-white/[0.03] border-b border-white/10 pointer-events-none" />

        {/* Subtitle Cue Boundaries */}
        {segments.map((seg, idx) => {
          if (seg.start < activeWindow.start || seg.start > activeWindow.end) return null;
          const pct = timeToPct(seg.start);
          return (
            <div
              key={`seg-${idx}`}
              className="absolute top-7 bottom-0 w-px bg-[#89b4fa]/25 pointer-events-none"
              style={{ left: `${pct}%` }}
            />
          );
        })}

        {/* Waveform Amplitude Bars */}
        <div className="absolute top-8 bottom-3 left-0 right-0 px-0.5 flex items-center gap-[1px] pointer-events-none">
          {visibleBars.length > 0 ? (
            visibleBars.map((bar) => {
              const isPast = bar.sec <= safeCurrentTime;
              const hPct = Math.round(bar.peak * 92);
              return (
                <div
                  key={bar.idx}
                  className={`flex-1 rounded-full transition-colors duration-75 ${
                    isPast ? 'bg-[#f59e0b]/85' : 'bg-[#89b4fa]/35'
                  }`}
                  style={{ height: `${Math.max(8, hPct)}%` }}
                />
              );
            })
          ) : (
            <div className="w-full h-1 bg-[#313244]/70 rounded-full mx-2" />
          )}
        </div>

        {/* Ruler Time Stamps */}
        <div className="absolute bottom-0.5 left-2 right-2 flex items-center justify-between text-[9px] font-mono tabular-nums text-[#a6adc8]/80 pointer-events-none">
          <span>{formatTimeTenths(activeWindow.start)}</span>
          <span>{formatTimeTenths(activeWindow.start + viewSpan * 0.5)}</span>
          <span>{formatTimeTenths(activeWindow.end)}</span>
        </div>

        {/* Draggable Image Markers (#2, #3, ...) */}
        {slots.map((slot) => {
          if (slot.index === 0) return null;
          if (slot.startSec < activeWindow.start - 0.1 || slot.startSec > activeWindow.end + 0.1) {
            return null;
          }
          const pct = timeToPct(slot.startSec);
          const isSelected = slot.index === selectedSlideIndex || slot.index === targetPinIdx;
          const isBeingDragged = draggingSlideIdx === slot.index;

          return (
            <div
              key={`pin-${slot.index}`}
              style={{ left: `${pct}%` }}
              className={`absolute top-0 bottom-0 -translate-x-1/2 z-20 ${
                isSelected ? 'z-30' : ''
              }`}
            >
              {/* Vertical marker cut line */}
              <div
                className={`absolute top-6 bottom-0 left-1/2 -translate-x-1/2 w-[2px] pointer-events-none ${
                  slot.isAnchored
                    ? 'bg-[#f59e0b]'
                    : isSelected
                    ? 'bg-[#89b4fa]'
                    : 'bg-white/30'
                }`}
              />
              {/* Draggable handle */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  lockedWindowRef.current = computedWindow;
                  setDraggingSlideIdx(slot.index);
                  onSelectSlideIndex(slot.index);
                  try {
                    trackRef.current?.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore unsupported or expired pointer capture
                  }
                }}
                title={`Image #${slot.index + 1} · ${formatTimeTenths(slot.startSec)} (glisser pour caler)`}
                aria-label={`Déplacer le repère de l'image ${slot.index + 1}`}
                className={`relative mt-0.5 min-w-[28px] h-6 px-1.5 rounded-md text-[10px] font-mono tabular-nums font-extrabold flex items-center justify-center shadow cursor-grab active:cursor-grabbing border transition-transform ${
                  isBeingDragged ? 'scale-110' : ''
                } ${
                  slot.isAnchored
                    ? 'bg-[#f59e0b] text-[#11111b] border-[#fde68a]'
                    : isSelected
                    ? 'bg-[#89b4fa] text-[#11111b] border-white'
                    : 'bg-[#313244] text-[#cdd6f4] border-white/25'
                }`}
              >
                #{slot.index + 1}
              </button>
            </div>
          );
        })}

        {/* Active Playhead Scrubber Line */}
        {safeCurrentTime >= activeWindow.start && safeCurrentTime <= activeWindow.end && (
          <div
            className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] pointer-events-none z-40"
            style={{ left: `${timeToPct(safeCurrentTime)}%` }}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-white border border-[#11111b] -translate-x-[4px] -translate-y-0.5" />
          </div>
        )}
      </div>

      {/* Primary Action Bar: Select Slide + "Placer ici à XX.Xs" + Micro-Adjust */}
      {slots.length > 1 && targetSlot ? (
        <div className="space-y-2.5">
          {/* Slide Selector Pills (Compact Interactive Buttons) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {onTogglePlay && (
              <button
                type="button"
                onClick={onTogglePlay}
                className="min-w-[40px] min-h-[38px] px-2.5 rounded-lg bg-[#f59e0b] text-[#11111b] font-bold text-xs flex items-center justify-center gap-1 cursor-pointer shrink-0"
                title={isPlaying ? 'Mettre en pause' : 'Lire la voix off'}
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
              </button>
            )}

            {slots.map((slot) => {
              const isTarget = slot.index === targetPinIdx;
              const isFirst = slot.index === 0;
              return (
                <button
                  key={`pick-${slot.index}`}
                  type="button"
                  onClick={() => {
                    onSelectSlideIndex(slot.index);
                    onSeekTime(slot.startSec);
                  }}
                  className={`min-h-[38px] px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                    isTarget
                      ? 'bg-[#f59e0b]/20 text-[#fbbf24] border-[#f59e0b]'
                      : isFirst
                      ? 'bg-[#11111b] text-[#a6adc8] border-[#313244] opacity-75'
                      : 'bg-[#11111b] text-[#cdd6f4] border-[#313244] hover:border-[#89b4fa]/60'
                  }`}
                >
                  <span>#{slot.index + 1}</span>
                  <span className="text-[10px] opacity-85">{formatTimeTenths(slot.startSec)}</span>
                  {slot.isAnchored && <MapPin className="w-3 h-3 text-[#f59e0b]" />}
                </button>
              );
            })}
          </div>

          {/* 1-Tap Anchor + 0.1s Fine Controls for Selected Slide */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#11111b] border border-[#313244]">
            <button
              type="button"
              onClick={() => handlePinSlideAtCurrentTime(targetPinIdx)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
              title={`Ancrer l'apparition de l'image #${targetPinIdx + 1} exactement à ${formatTimeTenths(safeCurrentTime)}`}
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span>
                Placer #{targetPinIdx + 1}
                {slideNames?.[targetPinIdx] ? '' : ''} ici ({formatTimeTenths(safeCurrentTime)})
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleStepSlideAnchor(targetPinIdx, -0.5)}
                disabled={targetSlot.startSec <= targetBounds.minSec}
                className="min-h-[38px] px-2 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-mono tabular-nums font-bold text-[#cdd6f4] disabled:opacity-35 cursor-pointer"
              >
                -0.5s
              </button>
              <button
                type="button"
                onClick={() => handleStepSlideAnchor(targetPinIdx, -0.1)}
                disabled={targetSlot.startSec <= targetBounds.minSec}
                className="min-h-[38px] px-2 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-mono tabular-nums font-bold text-[#89b4fa] disabled:opacity-35 cursor-pointer"
              >
                -0.1s
              </button>

              <span className="min-w-[54px] text-center font-mono tabular-nums text-xs font-extrabold text-[#fbbf24]">
                {formatTimeTenths(targetSlot.startSec)}
              </span>

              <button
                type="button"
                onClick={() => handleStepSlideAnchor(targetPinIdx, 0.1)}
                disabled={targetSlot.startSec >= targetBounds.maxSec}
                className="min-h-[38px] px-2 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-mono tabular-nums font-bold text-[#89b4fa] disabled:opacity-35 cursor-pointer"
              >
                +0.1s
              </button>
              <button
                type="button"
                onClick={() => handleStepSlideAnchor(targetPinIdx, 0.5)}
                disabled={targetSlot.startSec >= targetBounds.maxSec}
                className="min-h-[38px] px-2 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-mono tabular-nums font-bold text-[#cdd6f4] disabled:opacity-35 cursor-pointer"
              >
                +0.5s
              </button>

              <button
                type="button"
                onClick={() => onSeekTime(Math.max(0, targetSlot.startSec - 1.0))}
                className="min-h-[38px] px-2.5 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#f59e0b]/40 text-[11px] font-bold text-[#fbbf24] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="Se placer 1s avant l'apparition de cette image pour vérifier l'enchaînement avec la voix"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Tester -1s</span>
              </button>

              {targetSlot.isAnchored && (
                <button
                  type="button"
                  onClick={() => onAnchorSlideStartTime(targetPinIdx, null)}
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-semibold text-[#a6adc8] hover:text-[#cdd6f4] flex items-center gap-1 cursor-pointer"
                  title="Libérer le timecode fixe et revenir au placement automatique"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Auto</span>
                </button>
              )}
            </div>
          </div>

          {/* Clickable Subtitle / Verse Anchor Picker */}
          {segments.length > 0 && (
            <div className="rounded-xl bg-[#11111b] border border-[#313244] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSubtitleSnapList((v) => !v)}
                className="w-full min-h-[40px] px-3 py-2 flex items-center justify-between text-xs font-bold text-[#89b4fa] hover:bg-white/[0.02] cursor-pointer"
              >
                <span>
                  Caler #{targetPinIdx + 1} sur un vers ou sous-titre ({segments.length})
                </span>
                {showSubtitleSnapList ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {showSubtitleSnapList && (
                <div className="max-h-48 overflow-y-auto divide-y divide-white/5 border-t border-[#313244]">
                  {segments.map((seg, sIdx) => {
                    const isPinnedHere =
                      targetSlot.isAnchored && Math.abs(targetSlot.startSec - seg.start) < 0.15;
                    return (
                      <div
                        key={`cue-snap-${sIdx}`}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-white/[0.03]"
                      >
                        <button
                          type="button"
                          onClick={() => onSeekTime(seg.start)}
                          className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                        >
                          <span className="font-mono tabular-nums text-[11px] text-[#fbbf24] shrink-0">
                            {formatTimeTenths(seg.start)}
                          </span>
                          <span className="text-[#cdd6f4] truncate">{seg.text}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const { minSec, maxSec } = computeSlideAnchorBounds(
                              slots,
                              targetPinIdx,
                              effectiveTotalSec
                            );
                            const clamped = Math.round(
                              Math.max(minSec, Math.min(maxSec, seg.start)) * 10
                            ) / 10;
                            onAnchorSlideStartTime(targetPinIdx, clamped);
                            onSeekTime(clamped);
                          }}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer border ${
                            isPinnedHere
                              ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                              : 'bg-[#181825] hover:bg-[#313244] text-[#89b4fa] border-[#89b4fa]/40'
                          }`}
                        >
                          {isPinnedHere ? `Calée (${formatTimeTenths(seg.start)})` : `Caler #${targetPinIdx + 1} ici`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-[#a6adc8]">
          Ajoutez au moins 2 images pour placer chacune à une seconde exacte sur la voix off.
        </p>
      )}
    </div>
  );
};
