/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Sparkles,
  Upload,
  Music,
  Play,
  Pause,
  Download,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Sliders,
  Plus,
  Replace,
  AudioLines,
  Trash2,
} from 'lucide-react';
import { TRADITIONAL_RHYTHM_PRESETS } from '../utils/africanAudioEngine';
import {
  SONG_STYLE_PRESETS,
  SongStylePresetId,
  SongVocalEffects,
  concatAudioBlobs,
  renderSongSequence,
} from '../utils/songSequenceEngine';
import { cleanTextForSpeech } from '../utils/textCleaner';
import { authFetch, apiAuthStore, safeJsonResponse } from '../services/apiAuth';
import {
  BASE_GEMINI_VOICES,
  resolveVoicePayloadForTTS,
  toCustomVoiceOptionId,
} from '../utils/customVoiceStorage';
import { CustomVoiceProfile } from '../types/voiceProfile';
import { materializeFileSafely, triggerSafeDownload } from '../utils/audioExport';

interface SongSequenceStudioPanelProps {
  apiKey: string;
  selectedVoice: string;
  customVoices: CustomVoiceProfile[];
  ttsModel: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
  ttsLanguage: string;
  onChangeVoice?: (voice: string) => void;
  onChangeLanguage?: (lang: string) => void;
  onChangeTtsModel?: (model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts') => void;
  onOpenVoiceSettings?: () => void;
  currentPoemText: string;
  existingVoiceBlob: Blob | null;
  projectTitle: string;
  onApplyAsMainVoice: (blob: Blob, label: string) => Promise<void>;
  onApplyAsBgMusic: (blob: Blob, label: string) => void;
  addToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

type SongSourceMode = 'mic' | 'ai' | 'import';

export const SongSequenceStudioPanel: React.FC<SongSequenceStudioPanelProps> = ({
  apiKey,
  selectedVoice,
  customVoices,
  ttsModel,
  ttsLanguage,
  onChangeVoice,
  onChangeLanguage,
  onChangeTtsModel,
  onOpenVoiceSettings,
  currentPoemText,
  existingVoiceBlob,
  projectTitle,
  onApplyAsMainVoice,
  onApplyAsBgMusic,
  addToast,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [sourceMode, setSourceMode] = useState<SongSourceMode>('mic');

  // Raw vocal source (recorded, AI-generated, or imported)
  const [rawVocalBlob, setRawVocalBlob] = useState<Blob | null>(null);
  const [rawVocalLabel, setRawVocalLabel] = useState<string>('');
  const [rawVocalUrl, setRawVocalUrl] = useState<string | null>(null);

  // Microphone recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);

  // AI Wolof / Multilingual refrain input
  const [aiLyrics, setAiLyrics] = useState('');
  const [isGeneratingAiVocal, setIsGeneratingAiVocal] = useState(false);

  // Musical style & effects
  const [selectedStyleId, setSelectedStyleId] = useState<SongStylePresetId>('griotique');
  const [selectedRhythmId, setSelectedRhythmId] = useState<string>('aube_kora_sahel');
  const [effects, setEffects] = useState<SongVocalEffects>({
    ...SONG_STYLE_PRESETS[0].effects,
    voiceVolume: 1.0,
    musicVolume: 0.55,
    introOutroPad: true,
  });

  // Final rendered song output
  const [isRendering, setIsRendering] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [renderedBlob, setRenderedBlob] = useState<Blob | null>(null);
  const [renderedUrl, setRenderedUrl] = useState<string | null>(null);
  const [renderedDuration, setRenderedDuration] = useState<number>(0);
  const [isPlayingRendered, setIsPlayingRendered] = useState(false);
  const renderedAudioRef = useRef<HTMLAudioElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const rawVocalUrlRef = useRef<string | null>(null);
  const renderedUrlRef = useRef<string | null>(null);
  rawVocalUrlRef.current = rawVocalUrl;
  renderedUrlRef.current = renderedUrl;

  // Clean up object URLs and active mic streams strictly on unmount
  useEffect(() => {
    return () => {
      if (rawVocalUrlRef.current) URL.revokeObjectURL(rawVocalUrlRef.current);
      if (renderedUrlRef.current) URL.revokeObjectURL(renderedUrlRef.current);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const setNewRawVocal = (blob: Blob, label: string) => {
    if (rawVocalUrl) URL.revokeObjectURL(rawVocalUrl);
    const nextUrl = URL.createObjectURL(blob);
    setRawVocalBlob(blob);
    setRawVocalLabel(label);
    setRawVocalUrl(nextUrl);
    if (renderedUrl) URL.revokeObjectURL(renderedUrl);
    setRenderedBlob(null);
    setRenderedUrl(null);
    setRenderedDuration(0);
    setIsPlayingRendered(false);
  };

  const handleSelectStylePreset = (presetId: SongStylePresetId) => {
    const preset = SONG_STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedStyleId(presetId);
    setSelectedRhythmId(preset.defaultRhythmId);
    setEffects((prev) => ({
      ...prev,
      ...preset.effects,
    }));
  };

  // Start live singing microphone recording
  const handleStartRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        addToast('Microphone non disponible sur ce navigateur.', 'error');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      recordChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const finalType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordChunksRef.current, { type: finalType });
        if (blob.size > 0) {
          setNewRawVocal(blob, `Enregistrement micro (${recordSecondsRef.current}s)`);
          addToast('Séquence chantée enregistrée ! Cliquez sur « Créer la chanson ».', 'success');
        }
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      recordSecondsRef.current = 0;
      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      addToast('Accès au microphone refusé ou indisponible.', 'error');
      setIsRecording(false);
    }
  };

  const handleStopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  // Generate free vocal refrain via existing /api/tts endpoint
  const handleGenerateAiRefrain = async () => {
    const clean = cleanTextForSpeech(aiLyrics.trim());
    if (!clean) {
      addToast('Saisissez d’abord les paroles du refrain ou de la séquence.', 'info');
      return;
    }
    setIsGeneratingAiVocal(true);
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    const isWolof = ttsLanguage.toLowerCase().includes('wolof');
    const resolved = resolveVoicePayloadForTTS(
      selectedVoice,
      customVoices,
      ttsModel,
      'Masculin / Neutre',
      isWolof ? '' : `chanté-parlé poétique et doux, cadence de refrain musical (${ttsLanguage})`
    );
    try {
      const response = await authFetch(
        '/api/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            voiceName: resolved.voiceName,
            model: resolved.model,
            language: ttsLanguage,
            gender: resolved.gender,
            style: resolved.style,
            customVoiceStyle: resolved.customVoiceStyle,
            apiKey: effectiveKey,
          }),
        },
        effectiveKey
      );
      const data = await safeJsonResponse<any>(response, 'du moteur vocal');
      if (!response.ok || !data.audio || data.fallback) {
        throw new Error(data.error || data.message || 'Erreur lors de la synthèse vocale.');
      }
      const binary = atob(data.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const isRiffWav =
        bytes.length >= 4 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46;
      const blob = new Blob([bytes], { type: isRiffWav ? 'audio/wav' : 'audio/mp3' });
      setNewRawVocal(blob, `Voix IA (${resolved.voiceName} · ${ttsLanguage})`);
      addToast('Refrain vocal prêt ! Choisissez une ambiance et créez la chanson.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de la génération du refrain.', 'error');
    } finally {
      setIsGeneratingAiVocal(false);
    }
  };

  // Import existing sung clip from device
  const handleImportSungAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;
    if (!rawFile.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|webm)$/i.test(rawFile.name)) {
      addToast('Veuillez sélectionner un fichier audio valide (.mp3, .wav, .m4a, .ogg).', 'error');
      return;
    }
    const file = await materializeFileSafely(rawFile);
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    setNewRawVocal(file, `Import : ${cleanName}`);
    addToast(`Séquence « ${cleanName} » importée !`, 'success');
  };

  // Pull a quick excerpt from the current poem editor into the refrain box
  const handleCopyExcerptFromPoem = () => {
    const trimmed = currentPoemText.trim();
    if (!trimmed) {
      addToast('Le texte du poème est vide.', 'info');
      return;
    }
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const excerpt = lines.slice(0, 4).join('\n');
    setAiLyrics(excerpt);
    addToast('Extrait du poème copié dans le refrain.', 'info');
  };

  // Render full local song / sung sequence (voice effects + African accompaniment)
  const handleRenderSong = async () => {
    if (!rawVocalBlob) {
      addToast('Enregistrez, générez ou importez d’abord une voix chantée.', 'info');
      return;
    }
    setIsRendering(true);
    try {
      const result = await renderSongSequence({
        vocalBlob: rawVocalBlob,
        rhythmPresetId: selectedRhythmId,
        effects,
      });
      if (renderedUrl) URL.revokeObjectURL(renderedUrl);
      const nextUrl = URL.createObjectURL(result.blob);
      setRenderedBlob(result.blob);
      setRenderedUrl(nextUrl);
      setRenderedDuration(result.durationSec);
      setIsPlayingRendered(false);
      addToast(`Chanson créée localement (${result.durationSec.toFixed(1)}s) !`, 'success');
    } catch (err: any) {
      console.error('Song render error:', err);
      addToast(err?.message || 'Erreur lors du mixage de la séquence chantée.', 'error');
    } finally {
      setIsRendering(false);
    }
  };

  const togglePlayRendered = () => {
    const el = renderedAudioRef.current;
    if (!el || !renderedUrl) return;
    if (isPlayingRendered) {
      el.pause();
      setIsPlayingRendered(false);
    } else {
      el.play().catch(() => {});
      setIsPlayingRendered(true);
    }
  };

  const handleDownloadSongWav = () => {
    if (!renderedBlob) return;
    const safeTitle = (projectTitle || 'Chanson_Wolof').replace(/[\\/:*?"<>|\s]+/g, '_');
    void triggerSafeDownload(renderedBlob, `${safeTitle}_Sequence_Chantee.wav`);
    addToast('Séquence chantée téléchargée en .WAV !', 'success');
  };

  const handleMergeWithNarration = async (position: 'append' | 'prepend') => {
    if (!renderedBlob) return;
    if (!existingVoiceBlob) {
      await onApplyAsMainVoice(renderedBlob, '🎶 Séquence chantée');
      addToast('Séquence chantée appliquée comme piste principale !', 'success');
      return;
    }
    setIsMerging(true);
    try {
      const merged =
        position === 'append'
          ? await concatAudioBlobs(existingVoiceBlob, renderedBlob, 0.55)
          : await concatAudioBlobs(renderedBlob, existingVoiceBlob, 0.55);
      await onApplyAsMainVoice(
        merged.blob,
        position === 'append' ? '🎙️+🎶 Conte + Séquence chantée' : '🎶+🎙️ Intro chantée + Conte'
      );
      addToast(
        position === 'append'
          ? `Séquence chantée ajoutée à la fin (${merged.durationSec.toFixed(1)}s) !`
          : `Intro chantée placée au début (${merged.durationSec.toFixed(1)}s) !`,
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || 'Impossible d’assembler la narration et la chanson.', 'error');
    } finally {
      setIsMerging(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const selectedRhythmName =
    selectedRhythmId === 'none'
      ? 'Aucune (a cappella)'
      : TRADITIONAL_RHYTHM_PRESETS.find((p) => p.id === selectedRhythmId)?.name || 'Accompagnement';

  return (
    <div className="p-4 bg-[#181825] rounded-xl border border-amber-500/35 space-y-3">
      {/* Header / Toggle */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <AudioLines className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-[#cdd6f4] flex items-center gap-2 flex-wrap">
              <span>Créer une Chanson / Séquence chantée</span>
              <span className="text-[10px] font-semibold text-emerald-300">100 % gratuit</span>
            </h3>
            <p className="text-[11px] text-[#a6adc8] truncate">
              Chantez au micro, utilisez la voix IA wolof ou importez un refrain + accompagnement kora / sabar / balafon.
            </p>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-[#a6adc8] shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="pt-2 border-t border-[#313244] space-y-3.5">
          {/* 1. Source tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#11111b] border border-[#313244]">
            <button
              type="button"
              onClick={() => setSourceMode('mic')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                sourceMode === 'mic'
                  ? 'bg-amber-500 text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Micro chanté</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('ai')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                sourceMode === 'ai'
                  ? 'bg-amber-500 text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Voix IA ({ttsLanguage})</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('import')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                sourceMode === 'import'
                  ? 'bg-amber-500 text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importer audio</span>
            </button>
          </div>

          {/* Source content */}
          {sourceMode === 'mic' && (
            <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
              <p className="text-[11px] text-[#a6adc8]">
                Enregistrez directement votre séquence chantée en wolof : votre timbre et votre mélodie restent authentiques, puis le studio ajoute chœur, réverbération et musique africaine.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{rawVocalBlob ? 'Ré-enregistrer' : 'Enregistrer ma voix chantée'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11111b] text-xs font-bold flex items-center gap-1.5 cursor-pointer animate-pulse"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Arrêter ({formatTimer(recordSeconds)})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {sourceMode === 'ai' && (
            <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
              {/* Inline voice / language / model settings right where the user expects them */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pb-2 border-b border-[#313244]/70">
                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-[#a6adc8] block">Voix</span>
                  <select
                    value={selectedVoice}
                    onChange={(e) => onChangeVoice?.(e.target.value)}
                    disabled={!onChangeVoice}
                    className="w-full rounded-lg bg-[#181825] border border-[#313244] px-2 py-1.5 text-[11px] text-[#cdd6f4] focus:outline-none focus:border-amber-500/60"
                  >
                    {customVoices.length > 0 && (
                      <optgroup label="Mes Voix">
                        {customVoices.map((cv) => (
                          <option key={cv.id} value={toCustomVoiceOptionId(cv.id)}>
                            ★ {cv.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Voix Studio">
                      {BASE_GEMINI_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ({v.gender})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-[#a6adc8] block">Langue</span>
                  <select
                    value={ttsLanguage}
                    onChange={(e) => onChangeLanguage?.(e.target.value)}
                    disabled={!onChangeLanguage}
                    className="w-full rounded-lg bg-[#181825] border border-[#313244] px-2 py-1.5 text-[11px] text-[#cdd6f4] focus:outline-none focus:border-amber-500/60"
                  >
                    <option value="Français">Français</option>
                    <option value="Wolof">Wolof / Bilingue</option>
                    <option value="English">English</option>
                    <option value="Español">Español</option>
                    <option value="Arabe">Arabe</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-semibold text-[#a6adc8] block">Moteur vocal</span>
                  <select
                    value={ttsModel}
                    onChange={(e) =>
                      onChangeTtsModel?.(e.target.value as 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts')
                    }
                    disabled={!onChangeTtsModel}
                    className="w-full rounded-lg bg-[#181825] border border-[#313244] px-2 py-1.5 text-[11px] text-[#cdd6f4] focus:outline-none focus:border-amber-500/60"
                  >
                    <option value="gemini-3.8-flash-lite-tts">Rapide (conseillé wolof)</option>
                    <option value="gemini-3.8-flash-tts">Expressif HD</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-[#cdd6f4]">
                  Paroles du refrain / séquence ({ttsLanguage})
                </label>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {onOpenVoiceSettings && (
                    <button
                      type="button"
                      onClick={onOpenVoiceSettings}
                      className="text-[11px] text-[#89b4fa] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>Réglages voix</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyExcerptFromPoem}
                    className="text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    Reprendre du poème
                  </button>
                  {aiLyrics && (
                    <button
                      type="button"
                      onClick={() => setAiLyrics('')}
                      className="text-[11px] text-[#a6adc8] hover:text-red-400 flex items-center gap-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Effacer</span>
                    </button>
                  )}
                </div>
              </div>
              <textarea
                value={aiLyrics}
                onChange={(e) => setAiLyrics(e.target.value)}
                rows={3}
                placeholder="Ex. : Ci biir askan wi doole ak cosaan di fees..."
                className="w-full rounded-lg bg-[#181825] border border-[#313244] px-3 py-2 text-xs text-[#cdd6f4] focus:outline-none focus:border-amber-500/60"
              />
              <button
                type="button"
                onClick={handleGenerateAiRefrain}
                disabled={isGeneratingAiVocal}
                className="w-full sm:w-auto px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11111b] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isGeneratingAiVocal ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isGeneratingAiVocal ? 'Génération de la voix...' : 'Générer le refrain vocal gratuit'}</span>
              </button>
            </div>
          )}

          {sourceMode === 'import' && (
            <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
              <p className="text-[11px] text-[#a6adc8]">
                Importez un extrait chanté (.mp3, .wav, .m4a, .ogg) depuis votre téléphone ou créé ailleurs gratuitement, pour lui ajouter un habillage africain et le fondre dans votre conte.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.webm"
                onChange={handleImportSungAudio}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Choisir un fichier audio chanté</span>
              </button>
            </div>
          )}

          {/* Active raw vocal confirmation */}
          {rawVocalUrl && (
            <div className="px-3 py-2 rounded-lg bg-[#11111b]/80 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-emerald-300 truncate">
                Voix source prête : {rawVocalLabel}
              </span>
              <audio src={rawVocalUrl} controls className="h-7 max-w-[220px]" />
            </div>
          )}

          {/* 2. Singing style presets */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-[#cdd6f4] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span>Couleur vocale & chœur</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SONG_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectStylePreset(preset.id)}
                  title={preset.description}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    selectedStyleId === preset.id
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#11111b] border-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. African accompaniment selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#cdd6f4] flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-[#89b4fa]" />
                <span>Accompagnement africain gratuit</span>
              </label>
              <select
                value={selectedRhythmId}
                onChange={(e) => setSelectedRhythmId(e.target.value)}
                className="w-full rounded-lg bg-[#11111b] border border-[#313244] px-2.5 py-2 text-xs text-[#cdd6f4] focus:outline-none focus:border-amber-500/60"
              >
                <option value="none">Aucune (chant a cappella)</option>
                {TRADITIONAL_RHYTHM_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-[11px] text-[#cdd6f4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={effects.introOutroPad}
                  onChange={(e) => setEffects((p) => ({ ...p, introOutroPad: e.target.checked }))}
                  className="accent-amber-500"
                />
                <span>Intro & sortie musicale douce (format chanson)</span>
              </label>
            </div>
          </div>

          {/* 4. Compact sliders */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
            <label className="space-y-1">
              <div className="flex justify-between text-[#a6adc8]">
                <span>Réverbération</span>
                <span className="text-[#cdd6f4]">{Math.round(effects.reverb * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={effects.reverb}
                onChange={(e) => setEffects((p) => ({ ...p, reverb: parseFloat(e.target.value) }))}
                className="w-full accent-amber-500"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[#a6adc8]">
                <span>Chœur / Double voix</span>
                <span className="text-[#cdd6f4]">{Math.round(effects.choir * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={effects.choir}
                onChange={(e) => setEffects((p) => ({ ...p, choir: parseFloat(e.target.value) }))}
                className="w-full accent-amber-500"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[#a6adc8]">
                <span>Écho sahélien</span>
                <span className="text-[#cdd6f4]">{Math.round(effects.echo * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={effects.echo}
                onChange={(e) => setEffects((p) => ({ ...p, echo: parseFloat(e.target.value) }))}
                className="w-full accent-amber-500"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[#a6adc8]">
                <span>Volume musique</span>
                <span className="text-[#cdd6f4]">{Math.round(effects.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={effects.musicVolume}
                onChange={(e) => setEffects((p) => ({ ...p, musicVolume: parseFloat(e.target.value) }))}
                className="w-full accent-[#89b4fa]"
              />
            </label>
          </div>

          {/* 5. Render CTA */}
          <button
            type="button"
            onClick={handleRenderSong}
            disabled={!rawVocalBlob || isRendering}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-[#11111b] font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
          >
            {isRendering ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <AudioLines className="w-4 h-4" />
            )}
            <span>
              {isRendering
                ? 'Mixage en cours...'
                : `Créer la chanson / séquence (${selectedRhythmName})`}
            </span>
          </button>

          {/* 6. Output player & integration into Slam & Poésie */}
          {renderedUrl && renderedBlob && (
            <div className="p-3 rounded-xl bg-[#11111b] border border-amber-400/45 space-y-2.5">
              <audio
                ref={renderedAudioRef}
                src={renderedUrl}
                onEnded={() => setIsPlayingRendered(false)}
                className="hidden"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-amber-300">
                  Séquence chantée prête ({renderedDuration.toFixed(1)}s)
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={togglePlayRendered}
                    className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {isPlayingRendered ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isPlayingRendered ? 'Pause' : 'Écouter'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSongWav}
                    className="px-3 py-1 rounded-lg bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>.WAV</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => void handleMergeWithNarration('prepend')}
                  className="px-2.5 py-2 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3 h-3 text-amber-400" />
                  <span>En intro du conte</span>
                </button>
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => void handleMergeWithNarration('append')}
                  className="px-2.5 py-2 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3 h-3 text-emerald-400" />
                  <span>Ajouter à la fin</span>
                </button>
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => void onApplyAsMainVoice(renderedBlob, '🎶 Séquence chantée')}
                  className="px-2.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Replace className="w-3 h-3" />
                  <span>Piste principale</span>
                </button>
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => onApplyAsBgMusic(renderedBlob, '🎶 Refrain chanté (fond)')}
                  className="px-2.5 py-2 rounded-lg bg-[#89b4fa]/20 hover:bg-[#89b4fa]/30 border border-[#89b4fa]/40 text-[#89b4fa] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Music className="w-3 h-3" />
                  <span>Mettre en fond</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
