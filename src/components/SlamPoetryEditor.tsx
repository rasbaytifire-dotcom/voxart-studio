/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Wind,
  Zap,
  Sparkles,
  Eraser,
  BookOpen,
  Gauge,
  Mic,
  Play,
  Pause,
  RefreshCw,
  Pencil,
  Eye,
} from 'lucide-react';
import {
  SLAM_CADENCE_PRESETS,
  SLAM_QUICK_MARKERS,
  SlamQuickMarker,
  applyQuickMarkerToText,
  buildWordPlaybackTimeline,
  computeAutoTempoForDuration,
  computeSlamMetrics,
  formatMinutesSeconds,
  getCadenceZoneInfo,
} from '../utils/slamMetrics';
import { stripProsodyMarkersForSubtitles } from '../utils/textCleaner';
import { TextToneBadge } from './TextToneBadge';
import {
  loadReadingHighlightSettings,
  saveReadingHighlightSettings,
  ReadingHighlightSettings,
} from '../utils/readingSettings';

interface SlamPoetryEditorProps {
  value: string;
  onChange: (next: string) => void;
  cadenceWpm: number;
  onChangeCadenceWpm: (wpm: number) => void;
  targetDurationSec?: number;
  onChangeTargetDurationSec?: (sec: number) => void;
  placeholder?: string;
  rows?: number;
  onOpenLiteraryAssistant?: () => void;
  accentColor?: 'amber' | 'blue';
  label?: string;
  showToneBadge?: boolean;
  onNotify?: (msg: string, type?: 'info' | 'success' | 'error') => void;
  // Synchronisation lecture & génération vocale Gemini TTS
  isAudioPlaying?: boolean;
  playbackTimeSec?: number;
  playbackDurationSec?: number;
  audioElementRef?: React.RefObject<HTMLAudioElement | null>;
  hasGeneratedAudio?: boolean;
  onToggleAudioPlay?: () => void;
  onSeekAudioSec?: (sec: number) => void;
  onGenerateVoice?: () => void;
  isGeneratingVoice?: boolean;
  selectedVoiceLabel?: string;
}

export const SlamPoetryEditor: React.FC<SlamPoetryEditorProps> = ({
  value,
  onChange,
  cadenceWpm,
  onChangeCadenceWpm,
  targetDurationSec,
  onChangeTargetDurationSec,
  placeholder = "Écrivez votre slam ou poème vers par vers...\nUtilisez les boutons ci-dessus pour placer vos respirations et emphases.",
  rows = 7,
  onOpenLiteraryAssistant,
  accentColor = 'amber',
  label = 'Éditeur Slam & Poésie',
  showToneBadge = true,
  onNotify,
  isAudioPlaying = false,
  playbackTimeSec,
  playbackDurationSec,
  audioElementRef,
  hasGeneratedAudio = false,
  onToggleAudioPlay,
  onSeekAudioSec,
  onGenerateVoice,
  isGeneratingVoice = false,
  selectedVoiceLabel,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const isUserScrollingRef = useRef<boolean>(false);
  const scrollCooldownTimerRef = useRef<number | null>(null);
  const [localTargetDuration, setLocalTargetDuration] = useState<number>(30);
  const [followMode, setFollowMode] = useState<boolean>(false);
  const [liveTimeSec, setLiveTimeSec] = useState<number>(0);
  const [probedAudioDur, setProbedAudioDur] = useState<number>(0);
  const [readingSettings, setReadingSettings] = useState<ReadingHighlightSettings>(() =>
    loadReadingHighlightSettings()
  );

  useEffect(() => {
    const syncReadingSettings = () => {
      setReadingSettings(loadReadingHighlightSettings());
    };
    window.addEventListener('voxart_reading_settings_changed', syncReadingSettings);
    return () => {
      window.removeEventListener('voxart_reading_settings_changed', syncReadingSettings);
      if (scrollCooldownTimerRef.current) {
        window.clearTimeout(scrollCooldownTimerRef.current);
      }
    };
  }, []);

  const handleStageScroll = () => {
    isUserScrollingRef.current = true;
    if (scrollCooldownTimerRef.current) {
      window.clearTimeout(scrollCooldownTimerRef.current);
    }
    scrollCooldownTimerRef.current = window.setTimeout(() => {
      isUserScrollingRef.current = false;
    }, 7000);
  };

  const toggleAutoScrollSetting = () => {
    const next = saveReadingHighlightSettings({
      autoScrollEnabled: !readingSettings.autoScrollEnabled,
    });
    setReadingSettings(next);
    if (!next.autoScrollEnabled) {
      isUserScrollingRef.current = false;
    }
  };

  const effectiveTargetDuration =
    typeof targetDurationSec === 'number' && targetDurationSec > 0
      ? targetDurationSec
      : localTargetDuration;

  const [durationDraft, setDurationDraft] = useState<string>(String(effectiveTargetDuration));

  useEffect(() => {
    setDurationDraft(String(effectiveTargetDuration));
  }, [effectiveTargetDuration]);

  // Bascule sur la lecture mot par mot uniquement si l'option "Afficher le mot lu" est activée dans Réglages
  useEffect(() => {
    if (!readingSettings.highlightEnabled) {
      setFollowMode(false);
      return;
    }
    if (isAudioPlaying) {
      setFollowMode(true);
    }
  }, [isAudioPlaying, readingSettings.highlightEnabled]);

  const hasExternalDriver = typeof playbackTimeSec === 'number' && Number.isFinite(playbackTimeSec);
  const hasExternalDriverRef = useRef<boolean>(hasExternalDriver);
  hasExternalDriverRef.current = hasExternalDriver;

  // Synchronisation haute fluidité avec <audio> ou playbackTimeSec externe
  useEffect(() => {
    if (typeof playbackTimeSec === 'number' && Number.isFinite(playbackTimeSec)) {
      setLiveTimeSec((prev) => (Math.abs(prev - playbackTimeSec) < 0.04 ? prev : playbackTimeSec));
    }
  }, [playbackTimeSec]);

  useEffect(() => {
    const el = audioElementRef?.current;
    if (!el) return;

    const syncFromAudio = () => {
      if (!hasExternalDriverRef.current && Number.isFinite(el.currentTime)) {
        setLiveTimeSec((prev) => (Math.abs(prev - el.currentTime) < 0.04 ? prev : el.currentTime));
      }
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setProbedAudioDur((prev) => (Math.abs(prev - el.duration) < 0.1 ? prev : el.duration));
      }
    };

    syncFromAudio();
    el.addEventListener('timeupdate', syncFromAudio);
    el.addEventListener('loadedmetadata', syncFromAudio);
    el.addEventListener('seeked', syncFromAudio);
    el.addEventListener('ended', syncFromAudio);

    let rafId = 0;
    const tick = () => {
      if (!hasExternalDriverRef.current && el && !el.paused) {
        setLiveTimeSec((prev) => (Math.abs(prev - (el.currentTime || 0)) < 0.04 ? prev : (el.currentTime || 0)));
        rafId = requestAnimationFrame(tick);
      }
    };
    if (isAudioPlaying && !hasExternalDriverRef.current) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      el.removeEventListener('timeupdate', syncFromAudio);
      el.removeEventListener('loadedmetadata', syncFromAudio);
      el.removeEventListener('seeked', syncFromAudio);
      el.removeEventListener('ended', syncFromAudio);
    };
  }, [audioElementRef, isAudioPlaying, hasGeneratedAudio]);

  const updateTargetDuration = (nextSec: number) => {
    const safe = Math.max(5, Math.min(600, Math.round(nextSec || 30)));
    setLocalTargetDuration(safe);
    setDurationDraft(String(safe));
    onChangeTargetDurationSec?.(safe);
  };

  const metrics = useMemo(() => computeSlamMetrics(value, cadenceWpm), [value, cadenceWpm]);
  const cadenceZone = useMemo(() => getCadenceZoneInfo(cadenceWpm), [cadenceWpm]);
  const isPresetCadence = useMemo(
    () => SLAM_CADENCE_PRESETS.some((p) => p.wpm === cadenceWpm),
    [cadenceWpm]
  );

  const effectiveTimelineDuration =
    typeof playbackDurationSec === 'number' && playbackDurationSec > 0
      ? playbackDurationSec
      : probedAudioDur > 0
        ? probedAudioDur
        : Math.max(2, metrics.estimatedSeconds);

  const timeline = useMemo(
    () => buildWordPlaybackTimeline(value, effectiveTimelineDuration, cadenceWpm),
    [value, effectiveTimelineDuration, cadenceWpm]
  );

  const activeTokenState = useMemo(() => {
    if (!isAudioPlaying && liveTimeSec <= 0.02) {
      return { activeTokenId: null as string | null, activeLineIdx: -1, progress: 0 };
    }
    const clampedTime = Math.max(0, Math.min(liveTimeSec, timeline.totalDurationSec));
    for (const line of timeline.lines) {
      for (const tok of line.tokens) {
        if (clampedTime >= tok.startSec && clampedTime <= tok.endSec + 0.001) {
          const span = Math.max(0.04, tok.endSec - tok.startSec);
          const progress = Math.max(0, Math.min(1, (clampedTime - tok.startSec) / span));
          return {
            activeTokenId: tok.id,
            activeLineIdx: tok.lineIndex,
            progress,
          };
        }
      }
    }
    const lastLine = [...timeline.lines].reverse().find((l) => l.tokens.length > 0);
    if (lastLine && clampedTime >= lastLine.endSec) {
      const lastTok = lastLine.tokens[lastLine.tokens.length - 1];
      return {
        activeTokenId: lastTok.id,
        activeLineIdx: lastLine.lineIndex,
        progress: 1,
      };
    }
    return { activeTokenId: null as string | null, activeLineIdx: -1, progress: 0 };
  }, [timeline, liveTimeSec, isAudioPlaying]);

  // Défilement de la ligne active pendant la lecture (uniquement si activé dans les réglages et non scrollé manuellement)
  useEffect(() => {
    if (!readingSettings.autoScrollEnabled) return;
    if (!followMode || !isAudioPlaying || activeTokenState.activeLineIdx < 0) return;
    if (isUserScrollingRef.current) return;
    const node = lineRefs.current[activeTokenState.activeLineIdx];
    if (node) {
      node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [followMode, isAudioPlaying, activeTokenState.activeLineIdx, readingSettings.autoScrollEnabled]);

  const breathMarkers = useMemo(
    () => SLAM_QUICK_MARKERS.filter((m) => m.category === 'breath'),
    []
  );
  const emphasisMarkers = useMemo(
    () => SLAM_QUICK_MARKERS.filter((m) => m.category === 'emphasis'),
    []
  );

  const hasMarkers = metrics.breathCount > 0 || metrics.emphasisCount > 0 || /\[[^\]]+\]/.test(value);

  const handleInsertMarker = (marker: SlamQuickMarker) => {
    if (followMode) setFollowMode(false);
    const el = textareaRef.current;
    const selStart = el ? el.selectionStart : value.length;
    const selEnd = el ? el.selectionEnd : value.length;

    const { nextText, nextCursorStart, nextCursorEnd } = applyQuickMarkerToText(
      value,
      selStart,
      selEnd,
      marker
    );

    onChange(nextText);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursorStart, nextCursorEnd);
      }
    });
  };

  const handleStripMarkers = () => {
    if (!value.trim()) return;
    const clean = stripProsodyMarkersForSubtitles(value);
    onChange(clean);
    onNotify?.('Marqueurs scéniques retirés du texte.', 'info');
  };

  const handleSeekToToken = (startSec: number) => {
    setLiveTimeSec(startSec);
    if (onSeekAudioSec) {
      onSeekAudioSec(startSec);
    } else if (audioElementRef?.current) {
      audioElementRef.current.currentTime = startSec;
    }
  };

  const accentBorder = accentColor === 'amber' ? 'focus:border-[#f59e0b]' : 'focus:border-[#89b4fa]';
  const accentText = accentColor === 'amber' ? 'text-[#f59e0b]' : 'text-[#89b4fa]';
  const badgeBg =
    accentColor === 'amber'
      ? 'bg-[#f59e0b]/15 border-[#f59e0b]/40 text-[#fbbf24]'
      : 'bg-[#89b4fa]/15 border-[#89b4fa]/40 text-[#89b4fa]';
  const activeWordHighlightBg = accentColor === 'amber' ? 'bg-[#f59e0b]/28' : 'bg-[#89b4fa]/28';
  const activeWordBarColor = accentColor === 'amber' ? 'bg-[#fbbf24]' : 'bg-[#89b4fa]';
  const activeWordGlowRing =
    accentColor === 'amber' ? 'ring-[#f59e0b]/55 text-[#fde68a]' : 'ring-[#89b4fa]/55 text-[#e0f2fe]';

  const handleAutoTempo = () => {
    if (!value.trim() || metrics.wordCount === 0) {
      onNotify?.("Saisissez d'abord un texte pour calculer le tempo automatique.", 'info');
      return;
    }
    const desired = effectiveTargetDuration > 0 ? effectiveTargetDuration : 30;
    const { idealWpm, clamped, rawWpm } = computeAutoTempoForDuration(value, desired);
    onChangeCadenceWpm(idealWpm);
    if (clamped) {
      onNotify?.(
        `Tempo ajusté au maximum/minimum (${idealWpm} mpm, calcul théorique ${rawWpm} mpm). Adaptez la longueur du texte pour atteindre exactement ${desired}s.`,
        'info'
      );
    } else {
      onNotify?.(
        `Tempo ajusté automatiquement à ${idealWpm} mots/min pour ~${desired}s !`,
        'success'
      );
    }
  };

  const showKaraokeStage = followMode && readingSettings.highlightEnabled && metrics.wordCount > 0;

  return (
    <div className="space-y-3">
      {/* En-tête + Compteur de temps de parole estimé */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-xs font-bold flex items-center gap-1.5 ${accentText}`}>
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </span>

          {onOpenLiteraryAssistant && (
            <button
              type="button"
              onClick={onOpenLiteraryAssistant}
              className="px-2.5 py-1 rounded-lg bg-[#cba6f7]/15 hover:bg-[#cba6f7]/25 border border-[#cba6f7]/45 text-[#cba6f7] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Assistant Poète Expert</span>
            </button>
          )}
          {showToneBadge && <TextToneBadge text={value} compact />}
        </div>

        {/* Compteur de temps de parole estimé + sélecteur de débit slam */}
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className={`px-2.5 py-1 rounded-xl border text-xs font-bold flex items-center gap-1.5 tabular-nums ${badgeBg}`}
            title={`Temps de parole estimé sur un débit de ${metrics.wpm} mots/min incluant pauses et respirations`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>~{metrics.formattedTime}</span>
            {(targetDurationSec ?? 0) > 0 && (
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                  Math.abs(metrics.estimatedSeconds - (targetDurationSec || 0)) <=
                  Math.max(4, (targetDurationSec || 0) * 0.15)
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-black/30 text-[#cdd6f4]'
                }`}
              >
                / {formatMinutesSeconds(targetDurationSec || 0)}
              </span>
            )}
          </div>

          <select
            value={cadenceWpm}
            onChange={(e) => onChangeCadenceWpm(Number(e.target.value))}
            aria-label="Débit de slam pour l'estimation"
            title="Choisir le débit de slam moyen pour le calcul du temps de parole"
            className="px-2 py-1 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4] focus:outline-none focus:border-[#f59e0b] cursor-pointer"
          >
            {SLAM_CADENCE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.wpm}>
                {preset.label}
              </option>
            ))}
            {!isPresetCadence && (
              <option value={cadenceWpm}>{cadenceWpm} mpm (Auto / Perso)</option>
            )}
          </select>
        </div>
      </div>

      {/* Indicateur Visuel de Cadence (mots/min) & Ajustement Tempo Automatique */}
      <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className={`w-4 h-4 shrink-0 ${cadenceZone.textClass}`} />
            <span className="text-[11px] font-bold text-[#cdd6f4]">
              Cadence :{' '}
              <span className={`font-mono ${cadenceZone.textClass}`}>{cadenceWpm} mots/min</span>
            </span>
          </div>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/5 border border-white/10 ${cadenceZone.textClass}`}
          >
            {cadenceZone.label}
          </span>
        </div>

        {/* Jauge visuelle + Curseur interactif */}
        <div className="space-y-1">
          <div className="relative h-2 w-full rounded-full bg-[#1e1e2e] overflow-hidden border border-[#313244]">
            <div
              className={`h-full transition-all duration-200 ${cadenceZone.barClass}`}
              style={{ width: `${cadenceZone.percent}%` }}
            />
          </div>
          <input
            type="range"
            min={60}
            max={240}
            step={5}
            value={cadenceWpm}
            onChange={(e) => onChangeCadenceWpm(Number(e.target.value))}
            aria-label="Curseur de cadence en mots par minute"
            className="w-full h-1.5 accent-[#f59e0b] cursor-pointer"
          />
          <div className="flex justify-between text-[9px] font-mono text-[#6c7086]">
            <span>60 (Très lent)</span>
            <span>105</span>
            <span>130 (Slam)</span>
            <span>155</span>
            <span>180</span>
            <span>240</span>
          </div>
        </div>

        {/* Option d'ajustement automatique du tempo selon la durée souhaitée */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#313244]/70">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-semibold text-[#a6adc8]">Durée souhaitée :</span>
            {[15, 30, 45, 60].map((secPreset) => (
              <button
                key={secPreset}
                type="button"
                onClick={() => updateTargetDuration(secPreset)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                  effectiveTargetDuration === secPreset
                    ? 'bg-[#f59e0b]/25 border-[#f59e0b]/60 text-[#fbbf24] font-bold'
                    : 'bg-[#181825] border-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                {secPreset}s
              </button>
            ))}
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={5}
                max={600}
                step={5}
                value={durationDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDurationDraft(raw);
                  const parsed = parseInt(raw, 10);
                  if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 600) {
                    setLocalTargetDuration(parsed);
                    onChangeTargetDurationSec?.(parsed);
                  }
                }}
                onBlur={() => {
                  const parsed = parseInt(durationDraft, 10);
                  if (!Number.isFinite(parsed) || parsed < 5) {
                    updateTargetDuration(5);
                  } else if (parsed > 600) {
                    updateTargetDuration(600);
                  } else {
                    updateTargetDuration(parsed);
                  }
                }}
                aria-label="Durée souhaitée en secondes"
                className="w-14 px-1.5 py-0.5 rounded bg-[#181825] border border-[#313244] text-[10px] font-mono text-[#cdd6f4] text-center"
              />
              <span className="text-[10px] text-[#6c7086]">s</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAutoTempo}
            disabled={!value.trim()}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/45 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors"
            title="Calcule automatiquement les mots/min pour que ce texte dure la durée souhaitée"
          >
            <Zap className="w-3 h-3" />
            <span>Ajuster tempo auto ({effectiveTargetDuration}s)</span>
          </button>
        </div>
      </div>

      {/* Barre d'insertion rapide : Respiration & Emphase */}
      <div className="p-2.5 rounded-xl bg-[#11111b] border border-[#313244] space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#94e2d5] flex items-center gap-1 mr-1">
            <Wind className="w-3 h-3" />
            <span>Respiration :</span>
          </span>
          {breathMarkers.map((marker) => (
            <button
              key={marker.id}
              type="button"
              onClick={() => handleInsertMarker(marker)}
              title={marker.hint}
              className="px-2 py-1 rounded-lg bg-[#181825] hover:bg-[#94e2d5]/15 border border-[#313244] hover:border-[#94e2d5]/50 text-[11px] font-medium text-[#cdd6f4] hover:text-[#94e2d5] cursor-pointer transition-colors"
            >
              + {marker.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-[#313244]/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#fbbf24] flex items-center gap-1 mr-1">
              <Zap className="w-3 h-3" />
              <span>Emphase :</span>
            </span>
            {emphasisMarkers.map((marker) => (
              <button
                key={marker.id}
                type="button"
                onClick={() => handleInsertMarker(marker)}
                title={`${marker.hint} (sélectionnez un mot puis cliquez, ou cliquez pour insérer)`}
                className="px-2 py-1 rounded-lg bg-[#181825] hover:bg-[#fbbf24]/15 border border-[#313244] hover:border-[#fbbf24]/50 text-[11px] font-medium text-[#cdd6f4] hover:text-[#fbbf24] cursor-pointer transition-colors"
              >
                {marker.shortLabel}
              </button>
            ))}
          </div>

          {hasMarkers && (
            <button
              type="button"
              onClick={handleStripMarkers}
              title="Supprimer les marqueurs [respiration], [pause], [emphase] du texte"
              className="px-2 py-1 rounded-lg bg-[#181825] hover:bg-[#f38ba8]/15 border border-[#313244] hover:border-[#f38ba8]/40 text-[10px] font-semibold text-[#a6adc8] hover:text-[#f38ba8] flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Eraser className="w-3 h-3" />
              <span>Retirer marqueurs</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Saisie OU Scène Suivi Mot à Mot Synchronisée Audio */}
      {showKaraokeStage ? (
        <div
          aria-live="off"
          className="rounded-xl bg-[#11111b] border border-[#f59e0b]/40 p-3.5 space-y-2.5 shadow-inner"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#313244]/70">
            <div className="flex items-center gap-2 text-[11px] font-bold text-[#cdd6f4]">
              <Eye className={`w-3.5 h-3.5 ${accentText}`} />
              <span>Suivi mot à mot</span>
              <span className="font-mono text-[10px] text-[#a6adc8] tabular-nums">
                {liveTimeSec.toFixed(1)}s / {timeline.totalDurationSec.toFixed(1)}s
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Toggle rapide du défilement automatique */}
              <button
                type="button"
                onClick={toggleAutoScrollSetting}
                title="Active ou désactive le défilement automatique sur le mot lu (modifiable aussi dans Réglages)"
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  readingSettings.autoScrollEnabled
                    ? 'bg-[#89b4fa]/20 text-[#89b4fa] border border-[#89b4fa]/40'
                    : 'bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4] border border-[#45475a]'
                }`}
              >
                <span>Auto-scroll :</span>
                <span>{readingSettings.autoScrollEnabled ? 'Actif' : 'Libre'}</span>
              </button>

              <button
                type="button"
                onClick={() => setFollowMode(false)}
                className="px-2.5 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-semibold text-[#cdd6f4] flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Éditer le texte</span>
              </button>
            </div>
          </div>

          <div
            onScroll={handleStageScroll}
            onTouchMove={handleStageScroll}
            onWheel={handleStageScroll}
            className="max-h-72 overflow-y-auto space-y-2 pr-1"
          >
            {timeline.lines.map((line) => {
              if (line.tokens.length === 0) {
                return <div key={`gap_${line.lineIndex}`} className="h-2.5" />;
              }
              const isLineActive = activeTokenState.activeLineIdx === line.lineIndex;
              return (
                <div
                  key={`line_${line.lineIndex}`}
                  ref={(el) => {
                    lineRefs.current[line.lineIndex] = el;
                  }}
                  className={`flex flex-wrap items-baseline gap-x-1.5 gap-y-1.5 px-2.5 py-1.5 rounded-lg transition-colors duration-200 ${
                    isLineActive ? 'bg-white/[0.05]' : ''
                  }`}
                >
                  {line.tokens.map((tok) => {
                    const isActive = activeTokenState.activeTokenId === tok.id;
                    const isPast =
                      !isActive && (isAudioPlaying || liveTimeSec > 0.02) && liveTimeSec > tok.endSec;

                    if (tok.kind === 'marker') {
                      return (
                        <span
                          key={tok.id}
                          onClick={() => handleSeekToToken(tok.startSec)}
                          title={`Marqueur scénique (${tok.startSec.toFixed(1)}s)`}
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-all duration-150 ${
                            isActive
                              ? 'bg-[#94e2d5]/25 text-[#94e2d5] scale-[1.04] font-bold'
                              : isPast
                                ? 'bg-[#181825] text-[#6c7086]'
                                : 'bg-[#181825] text-[#94e2d5]/75 hover:text-[#94e2d5]'
                          }`}
                        >
                          {tok.text}
                        </span>
                      );
                    }

                    return (
                      <button
                        key={tok.id}
                        type="button"
                        onClick={() => handleSeekToToken(tok.startSec)}
                        title={`${tok.startSec.toFixed(1)}s`}
                        className={`relative inline-block px-1 py-0.5 rounded-md text-sm leading-relaxed transition-transform duration-150 cursor-pointer will-change-transform ${
                          isActive
                            ? `scale-[1.06] font-extrabold ring-1 ${activeWordHighlightBg} ${activeWordGlowRing}`
                            : isPast
                              ? 'text-[#a6adc8] opacity-70 hover:opacity-100'
                              : 'text-[#cdd6f4] hover:text-white'
                        }`}
                      >
                        <span className="relative z-10">{tok.text}</span>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-0.5 right-0.5 bottom-0 h-[2.5px] rounded-full origin-left ${activeWordBarColor}`}
                            style={{
                              transform: `scaleX(${Math.max(0.08, activeTokenState.progress).toFixed(3)})`,
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          placeholder={placeholder}
          className={`w-full p-3.5 rounded-xl bg-[#11111b] border border-[#45475a] text-sm leading-relaxed text-[#cdd6f4] placeholder:text-[#6c7086] focus:outline-none ${accentBorder} resize-y font-sans`}
        />
      )}

      {/* Barre de génération directe Gemini TTS + Contrôle lecture & suivi mot par mot */}
      {(onGenerateVoice || onToggleAudioPlay || hasGeneratedAudio) && (
        <div className="flex flex-wrap items-center gap-2">
          {onGenerateVoice && (
            <button
              type="button"
              onClick={onGenerateVoice}
              disabled={isGeneratingVoice || !value.trim()}
              className={`flex-1 min-w-[200px] min-h-[44px] px-4 py-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                accentColor === 'amber'
                  ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#11111b] hover:brightness-105'
                  : 'bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b]'
              }`}
            >
              {isGeneratingVoice ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>Génération vocale Gemini...</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>
                    Générer la voix{selectedVoiceLabel ? ` (${selectedVoiceLabel})` : ''}
                  </span>
                </>
              )}
            </button>
          )}

          {hasGeneratedAudio && onToggleAudioPlay && (
            <button
              type="button"
              onClick={onToggleAudioPlay}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/45 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isAudioPlaying ? (
                <>
                  <Pause className="w-4 h-4 shrink-0" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 shrink-0" />
                  <span>Écouter</span>
                </>
              )}
            </button>
          )}

          {readingSettings.highlightEnabled &&
            metrics.wordCount > 0 &&
            (hasGeneratedAudio || isAudioPlaying || followMode) && (
              <button
                type="button"
                onClick={() => setFollowMode((prev) => !prev)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  followMode
                    ? 'bg-[#f59e0b]/20 border-[#f59e0b]/60 text-[#fbbf24]'
                    : 'bg-[#181825] border-[#313244] text-[#cdd6f4] hover:border-[#89b4fa]/50'
                }`}
                title="Basculer entre l'édition et l'animation fluide mot par mot"
              >
                {followMode ? (
                  <>
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>Éditer</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>Suivi mot à mot</span>
                  </>
                )}
              </button>
            )}
        </div>
      )}

      {/* Barre de métriques détaillées en direct */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#a6adc8] tabular-nums">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            <strong className="text-[#cdd6f4]">{metrics.wordCount}</strong> mot{metrics.wordCount > 1 ? 's' : ''}
          </span>
          <span>
            <strong className="text-[#cdd6f4]">{metrics.verseCount}</strong> ver{metrics.verseCount > 1 ? 's' : ''}
          </span>
          <span>
            <strong className="text-[#cdd6f4]">{metrics.stanzaCount}</strong> strophe{metrics.stanzaCount > 1 ? 's' : ''}
          </span>
          {metrics.breathCount > 0 && (
            <span className="text-[#94e2d5]">
              <strong>{metrics.breathCount}</strong> souffle{metrics.breathCount > 1 ? 's' : ''}
            </span>
          )}
          {metrics.emphasisCount > 0 && (
            <span className="text-[#fbbf24]">
              <strong>{metrics.emphasisCount}</strong> emphase{metrics.emphasisCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
        <span className="text-[10px] text-[#6c7086]">
          Les marqueurs guident le rythme sans être lus à voix haute.
        </span>
      </div>
    </div>
  );
};
