/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  RIDIALART_INSTRUMENT_ONTOLOGY,
  resolvePlasticRulesFromAudio,
} from '../data/ridialartOntology';
import type { KemanInstrumentTag } from '../types/knowledge';
import {
  analyzeAudioSourceForTransduction,
  computeSuggestedSlideStartTimesFromAnalysis,
  type AudioSignalAnalysisResult,
} from '../utils/audioTransduction';
import {
  getAnimationLabel,
  getEffectLabel,
  getTransitionLabel,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
} from '../utils/subtitleSettings';

export interface TransductionApplyPayload {
  transitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  effectIntensity: number;
  slideDurationSec: number;
  perSlideStartTimes?: Record<number, number>;
  analysis: AudioSignalAnalysisResult;
}

interface AudioTransductionPanelProps {
  audioSource: string | Blob | null;
  slidesCount: number;
  onApplyTransduction: (payload: TransductionApplyPayload) => void;
  addToast?: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export const AudioTransductionPanel: React.FC<AudioTransductionPanelProps> = ({
  audioSource,
  slidesCount,
  onApplyTransduction,
  addToast,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [instrumentHint, setInstrumentHint] = useState<'auto' | KemanInstrumentTag>('auto');
  const [customAudioBlob, setCustomAudioBlob] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AudioSignalAnalysisResult | null>(null);
  const [alignSlideTimes, setAlignSlideTimes] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveSource = customAudioBlob || audioSource;

  // Live ontology override if user switches instrument after DSP analysis
  const activeDecision = useMemo(() => {
    if (!analysis) return null;
    if (instrumentHint === 'auto') return analysis.plasticDecision;
    return resolvePlasticRulesFromAudio({
      instrumentHint,
      estimatedBpm: analysis.estimatedBpm,
      transientDensity: analysis.transientDensity,
      avgRmsDb: analysis.avgRmsDb,
    });
  }, [analysis, instrumentHint]);

  const handleAnalyze = async (sourceOverride?: File) => {
    const src = sourceOverride || effectiveSource;
    if (!src) {
      addToast?.(
        'Ajoutez une voix off, un fond musical ou importez un extrait sonore pour lancer la transduction.',
        'info'
      );
      return;
    }

    setIsAnalyzing(true);
    try {
      const hint = instrumentHint === 'auto' ? 'aucun' : instrumentHint;
      const result = await analyzeAudioSourceForTransduction(src, hint);
      setAnalysis(result);
      setIsOpen(true);
      addToast?.(
        `Signal décodé : ~${result.estimatedBpm} BPM · ${result.transientDensity.toFixed(1)} attaques/s (${result.plasticDecision.rule.label}).`,
        'success'
      );
    } catch (err: any) {
      addToast?.(
        err?.message || "Impossible de décoder cet audio pour l'analyse de transduction.",
        'error'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleApply = () => {
    if (!analysis || !activeDecision) return;
    const perSlideStartTimes =
      alignSlideTimes && slidesCount >= 2
        ? computeSuggestedSlideStartTimesFromAnalysis(analysis, slidesCount)
        : undefined;

    onApplyTransduction({
      transitionStyle: activeDecision.transitionStyle,
      animationStyle: activeDecision.animationStyle,
      effectStyle: activeDecision.effectStyle,
      effectIntensity: activeDecision.effectIntensity,
      slideDurationSec: activeDecision.targetSlideIntervalSec,
      perSlideStartTimes,
      analysis: {
        ...analysis,
        plasticDecision: activeDecision,
      },
    });
  };

  const ontologyEntries = Object.values(RIDIALART_INSTRUMENT_ONTOLOGY);

  return (
    <div className="rounded-2xl bg-[#11111b] border border-[#313244] overflow-hidden shadow-lg">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full min-h-[44px] px-3 py-2 bg-[#181825] hover:bg-[#242538] text-xs font-bold text-[#cdd6f4] flex items-center justify-between gap-2 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
            <Activity className="w-3.5 h-3.5" />
          </span>
          <div className="flex flex-col items-start min-w-0 flex-1 overflow-hidden text-left">
            <span className="block w-full text-xs font-extrabold text-white truncate">
              Transduction Audio → Plastique (Étapes 3 &amp; 4 · Ontologie RidiaLArt)
            </span>
            <span className="block w-full text-[10px] font-medium text-[#a6adc8] truncate">
              {analysis && activeDecision
                ? `${activeDecision.rule.label} · ~${analysis.estimatedBpm} BPM · ${analysis.silences.length} silence(s)`
                : 'Analyse tempo, transitoires, silences → transitions, effets & rythme de coupe'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-amber-300 shrink-0 font-extrabold whitespace-nowrap px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/35">
          <span>{isOpen ? 'Fermer' : 'Ouvrir'}</span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="p-3 space-y-3 bg-[#0f1016] border-t border-[#313244] text-xs">
          {/* Controls Row */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex-1">
              <label className="block text-[10px] font-semibold text-[#a6adc8] mb-1">
                Archétype sonore / Instrument (Graphe ontologique) :
              </label>
              <select
                value={instrumentHint}
                onChange={(e) => setInstrumentHint(e.target.value as 'auto' | KemanInstrumentTag)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#181825] border border-[#313244] text-[#cdd6f4] text-xs focus:outline-none focus:border-amber-400"
              >
                <option value="auto">Détection automatique depuis le signal audio</option>
                {ontologyEntries.map((entry) => (
                  <option key={entry.instrument} value={entry.instrument}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end gap-1.5 pt-1 sm:pt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setCustomAudioBlob(file);
                  void handleAnalyze(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-2 rounded-xl bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] text-[11px] font-semibold flex items-center gap-1.5"
                title="Charger un extrait audio dédié (sabar, kora, tama, voix...)"
              >
                <Upload className="w-3.5 h-3.5 text-amber-300" />
                <span>{customAudioBlob ? customAudioBlob.name.slice(0, 14) : 'Extrait'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleAnalyze()}
                disabled={isAnalyzing || !effectiveSource}
                className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#11111b] text-[11px] font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Activity className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-pulse' : ''}`} />
                <span>{isAnalyzing ? 'Analyse...' : 'Analyser Signal'}</span>
              </button>
            </div>
          </div>

          {!effectiveSource && (
            <div className="p-2.5 rounded-xl bg-[#181825] border border-dashed border-[#313244] text-[11px] text-[#a6adc8]">
              Aucune piste audio active détectée pour le moment : générez/importez une voix off ou cliquez sur <strong className="text-amber-300">Extrait</strong> pour décoder un rythme sénégalais.
            </div>
          )}

          {analysis && activeDecision && (
            <div className="p-3 rounded-xl bg-[#181825] border border-amber-500/30 space-y-2.5">
              {/* DSP Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-lg bg-[#11111b] border border-[#313244]">
                  <div className="text-[10px] text-[#a6adc8]">Tempo estimé</div>
                  <div className="text-sm font-black text-amber-300">~{analysis.estimatedBpm} BPM</div>
                </div>
                <div className="p-2 rounded-lg bg-[#11111b] border border-[#313244]">
                  <div className="text-[10px] text-[#a6adc8]">Transitoires</div>
                  <div className="text-sm font-black text-[#89b4fa]">{analysis.transientDensity.toFixed(1)}/s</div>
                </div>
                <div className="p-2 rounded-lg bg-[#11111b] border border-[#313244]">
                  <div className="text-[10px] text-[#a6adc8]">Niveau RMS / Crête</div>
                  <div className="text-xs font-bold text-[#cdd6f4]">
                    {analysis.avgRmsDb} / {analysis.peakRmsDb} dB
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-[#11111b] border border-[#313244]">
                  <div className="text-[10px] text-[#a6adc8]">Silences habités</div>
                  <div className="text-sm font-black text-emerald-300">{analysis.silences.length}</div>
                </div>
              </div>

              {/* 48-bar Energy Curve Sparkline (SVG, zero inline style) */}
              {analysis.energyCurve.length > 0 && (
                <div className="p-2 rounded-lg bg-[#11111b] border border-[#313244]">
                  <div className="flex items-center justify-between text-[10px] text-[#a6adc8] mb-1">
                    <span>Enveloppe énergétique ({analysis.durationSec}s)</span>
                    <span className="text-amber-300 font-semibold uppercase">
                      Énergie {activeDecision.energyBand === 'high' ? 'Haute' : activeDecision.energyBand === 'medium' ? 'Modérée' : 'Posée'}
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${analysis.energyCurve.length * 4} 32`}
                    className="w-full h-8 overflow-visible"
                    role="img"
                    aria-label="Courbe énergétique du signal audio"
                  >
                    {analysis.energyCurve.map((val, idx) => {
                      const barH = Math.max(3, Math.round(val * 30));
                      return (
                        <rect
                          key={idx}
                          x={idx * 4}
                          y={32 - barH}
                          width={2.6}
                          height={barH}
                          rx={1}
                          fill={val > 0.72 ? '#f59e0b' : val > 0.4 ? '#89b4fa' : '#45475a'}
                        />
                      );
                    })}
                  </svg>
                </div>
              )}

              {/* Ontologie & Paramètres plastiques déduits */}
              <div className="space-y-1.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white">{activeDecision.rule.label}</span>
                  <span className="text-[10px] text-[#a6adc8]">{activeDecision.rule.regionOrigin}</span>
                </div>
                <p className="text-[10px] text-[#bac2de] leading-relaxed">
                  <strong className="text-amber-300">Posture &amp; Geste :</strong> {activeDecision.rule.executionPosture}
                </p>
                <p className="text-[10px] text-[#bac2de] leading-relaxed">
                  <strong className="text-[#89b4fa]">Formes &amp; Synesthésie :</strong> {activeDecision.rule.dominantForms} ({activeDecision.rule.textures})
                </p>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-[#a6adc8] font-semibold">Palette ontologique :</span>
                  {activeDecision.rule.paletteHex.map((hex) => (
                    <span
                      key={hex}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#11111b] border border-[#313244] text-[10px] font-mono text-[#cdd6f4]"
                    >
                      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                        <circle cx="5" cy="5" r="5" fill={hex} />
                      </svg>
                      {hex}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1 text-[10px]">
                  <div className="px-2 py-1 rounded bg-[#11111b] border border-[#313244]">
                    <span className="text-[#6c7086] block">Transition</span>
                    <span className="font-bold text-[#f59e0b]">{getTransitionLabel(activeDecision.transitionStyle, true)}</span>
                  </div>
                  <div className="px-2 py-1 rounded bg-[#11111b] border border-[#313244]">
                    <span className="text-[#6c7086] block">Animation</span>
                    <span className="font-bold text-[#67e8f9]">{getAnimationLabel(activeDecision.animationStyle, true)}</span>
                  </div>
                  <div className="px-2 py-1 rounded bg-[#11111b] border border-[#313244]">
                    <span className="text-[#6c7086] block">Effet ({activeDecision.effectIntensity}%)</span>
                    <span className="font-bold text-white">{getEffectLabel(activeDecision.effectStyle, true)}</span>
                  </div>
                  <div className="px-2 py-1 rounded bg-[#11111b] border border-[#313244]">
                    <span className="text-[#6c7086] block">Cadence coupe</span>
                    <span className="font-bold text-emerald-300">{activeDecision.targetSlideIntervalSec}s / plan</span>
                  </div>
                </div>
              </div>

              {/* Apply to Studio Montage */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#313244]">
                {slidesCount >= 2 ? (
                  <label className="flex items-center gap-2 text-[11px] text-[#cdd6f4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alignSlideTimes}
                      onChange={(e) => setAlignSlideTimes(e.target.checked)}
                      className="accent-amber-400"
                    />
                    <span>Caler automatiquement les {slidesCount} plans sur les transitoires</span>
                  </label>
                ) : (
                  <span className="text-[10px] text-[#a6adc8]">
                    Applique les règles plastiques aux réglages visuels du studio.
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleApply}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#11111b] font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Appliquer au Montage (Styles &amp; Rythme)</span>
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
