import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Mic, Upload, RefreshCw, Download, Search, FolderDown, Trash2,
  Play, Pause, Music, Video, FileText, Check, Copy, Edit2,
  Subtitles, Eye, ArrowRight, Sparkles, Volume2, Clock, Film,
  Sliders, CheckCircle2, Wand2, Square, ArrowLeft, Plus, Save, Folder,
  AlertCircle, Image as ImageIcon, Smartphone, Monitor, Square as SquareIcon, Layers, MapPin,
  RotateCcw, ShieldCheck, ChevronDown, X, Languages
} from 'lucide-react';
import JSZip from 'jszip';
import { authFetch, apiAuthStore, safeJsonResponse } from '../services/apiAuth';
import {
  TRADITIONAL_RHYTHM_PRESETS,
  renderCompositionToWav
} from '../utils/africanAudioEngine';
import { cleanTextForSpeech } from '../utils/textCleaner';
import {
  adaptAudioDurationToTarget,
  audioBufferToWavBlob,
  compressAudioForVideoUpload,
  compressWavForUpload,
  isAndroidApkEnvironment,
  materializeFileSafely,
  prepareAudioBlobForTranscription,
  presentReadyDownload,
  readSourceUrlToArrayBuffer,
  triggerSafeDownload,
} from '../utils/audioExport';
import { compileSlamVideoInBrowser } from '../utils/clientVideoCompiler';
import {
  alignChunksToVoiceProfile,
  analyzeVoiceSpeechEnvelope,
  type VoiceSpeechProfile,
} from '../utils/voiceSubtitleAligner';
import { CustomVoiceProfile } from '../types/voiceProfile';
import {
  resolveVoicePayloadForTTS,
  toCustomVoiceOptionId
} from '../utils/customVoiceStorage';
import {
  loadReadingHighlightSettings,
  ReadingHighlightSettings,
} from '../utils/readingSettings';
import {
  computeActiveSlideState,
  computeSlideTimelineSlots,
  duplicateSlideRecordIndex,
  fontPxToSizeOption,
  getAnimationLabel,
  getEffectLabel,
  getSubtitleBgColorRgba,
  getSubtitleBorderColorRgba,
  getTransitionLabel,
  insertSlideRecordIndices,
  loadSubtitleAndVisualSettings,
  removeSlideRecordIndex,
  saveSubtitleAndVisualSettings,
  shiftSlideRecordIndices,
  sizeOptionToFontPx,
  SUBTITLE_VISUAL_SETTINGS_EVENT,
  swapSlideRecordIndices,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
  type SubtitleBgTintOption,
  type SubtitleCornerStyleOption,
} from '../utils/subtitleSettings';
import {
  clearTranscriptionDraftSnapshot,
  loadRecoveryMediaBlob,
  loadTranscriptionDraftSnapshot,
  RECOVERY_TRANS_MUSIC_KEY,
  RECOVERY_TRANS_SOURCE_KEY,
  RECOVERY_TRANS_VOICE_KEY,
  saveRecoveryMediaBlob,
  saveTranscriptionDraftSnapshot,
  deleteRecoveryMediaBlob,
  type TranscriptionDraftSnapshot,
  type TranscriptionGallerySnapshot,
} from '../utils/sessionRecovery';
import {
  SlideshowStageView,
  VisualTransitionStudioModal,
  type VisualSlidePreviewItem,
} from './VisualTransitionStudioModal';
import { InlineVisualStudioDrawer } from './InlineVisualStudioDrawer';
import { SlideDurationEditorBar } from './SlideDurationEditorBar';
import { VoiceoverWaveformTimeline } from './VoiceoverWaveformTimeline';
import { AudioTransductionPanel } from './AudioTransductionPanel';
import { AudioInputControl } from './AudioInputControl';
import type { AudioAsset } from '../utils/audioInputHelpers';

export interface ProjectStudioLaunchContext {
  projectName: string;
  videoItem?: { id: number; name: string; data: string } | null;
  textItem?: { id: number; name: string; content: string } | null;
  audioItem?: { id: number; name: string; data: string } | null;
  focusSection?: 'subtitles' | 'voiceover' | 'mic';
}

export interface TranscriptionStudioProps {
  apiKey: string;
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  activeBackingTrack?: any;
  onSwitchMode: (mode: 'single' | 'workspace' | 'transcription' | 'video_dubbing') => void;
  onInsertTextToStudio?: (text: string) => void;
  onInsertTextToAgent?: (text: string) => void;
  initialVideoFile?: File | null;
  initialVoiceoverFile?: File | null;
  initialText?: string;
  initialScriptPayload?: { text: string; nonce: number } | null;
  library?: Record<string, any>;
  customVoices?: CustomVoiceProfile[];
  launchContext?: ProjectStudioLaunchContext | null;
  onSaveAssetToProject?: (
    projectName: string,
    category: 'audios' | 'texts' | 'videos',
    name: string,
    data: string
  ) => void;
  onCreateProject?: (projectName: string) => void;
  onBackToProject?: () => void;
}

export interface Segment {
  start: number;
  end: number;
  text: string;
}

interface HistoryItem {
  id: string;
  name: string;
  type: 'video' | 'audio';
  transcription: string;
  srtContent: string;
  date: string;
}

const PRESET_VOICE_OPTIONS = [
  { id: 'Puck', name: 'Puck (Grave & Chaleureux)', gender: 'Masculin' },
  { id: 'Charon', name: 'Charon (Profond & Solennel - Griot)', gender: 'Masculin' },
  { id: 'Fenrir', name: 'Fenrir (Dynamique & Percutant)', gender: 'Masculin' },
  { id: 'Aoede', name: 'Aoede (Claire & Expressive)', gender: 'Féminin' },
  { id: 'Kore', name: 'Kore (Mélodieuse & Douce)', gender: 'Féminin' },
  { id: 'Zephyr', name: 'Zephyr (Posé & Documentaire)', gender: 'Neutre' },
];

export const BACKGROUND_MUSIC_OPTIONS = [
  { id: '__NONE__', name: 'Aucun fond sonore (Voix & Vidéo uniquement)' },
  { id: '__ACTIVE__', name: 'Fond sonore actif du Studio (si sélectionné)' },
  { id: 'aube_kora_sahel', name: 'Aube Sahélienne & Kora Mandingue (104 BPM)' },
  { id: 'balafon_casamance_fleuve', name: 'Balafon Solaire de Casamance (108 BPM)' },
  { id: 'sabar_kaolack', name: 'Sabar Kaolack Polyrythmique (114 BPM)' },
  { id: 'rituel_appel_ancetres', name: 'Djembé & Rituel Ancestral (92 BPM)' },
  { id: 'dub_roots_senegal', name: 'Dub Roots Ancestral RidiaLArt (76 BPM)' },
  { id: '__CUSTOM__', name: 'Importer un fichier MP3/WAV personnel...' },
];

function stripLibraryMetadataHeader(rawContent: string): string {
  if (!rawContent) return '';
  const separator = '----------------------------------------\n\n';
  if (rawContent.includes(separator)) {
    return rawContent.split(separator).slice(1).join(separator).trim();
  }
  return rawContent.trim();
}

function looksLikeSRT(content: string): boolean {
  return /\d{1,2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{3}/.test(content || '');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de convertir le fichier'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || 'data:image/png;base64';
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function generateCoverArtworkDataUrl(
  title: string,
  prompt: string,
  width = 720,
  height = 1280
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const seed = (title + prompt + 'ridialart').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palettes = [
    ['#0f172a', '#312e81', '#f59e0b'],
    ['#1c0f04', '#7c2d12', '#fbbf24'],
    ['#11111b', '#1e1b4b', '#38bdf8'],
    ['#090d16', '#3b0764', '#f472b6'],
  ];
  const [c1, c2, c3] = palettes[seed % palettes.length];

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 6; i++) {
    const x = ((seed * (i + 3) * 137) % Math.max(200, width - 160)) + 80;
    const y = ((seed * (i + 5) * 89) % Math.max(200, height - 160)) + 80;
    const r = 140 + ((seed + i * 47) % 190);
    const orb = ctx.createRadialGradient(x, y, 8, x, y, r);
    orb.addColorStop(0, i % 2 === 0 ? `${c3}55` : '#89b4fa44');
    orb.addColorStop(1, 'transparent');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = `${c3}30`;
  ctx.lineWidth = 2;
  for (let ring = 1; ring <= 6; ring++) {
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, ring * Math.min(width, height) * 0.085, 0, Math.PI * 2);
    ctx.stroke();
  }

  return canvas.toDataURL('image/png');
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  zoom = 1
) {
  const imgRatio = (img.naturalWidth || img.width || 1) / (img.naturalHeight || img.height || 1);
  const canvasRatio = canvasW / canvasH;
  let drawW = canvasW;
  let drawH = canvasH;
  if (imgRatio > canvasRatio) {
    drawH = canvasH * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = canvasW * zoom;
    drawH = drawW / imgRatio;
  }
  const dx = (canvasW - drawW) / 2;
  const dy = (canvasH - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function mixAudioStemsToWavBlob(
  stems: Array<{ blob: Blob; volume: number; delaySec?: number; loop?: boolean }>,
  minDurationSec = 3
): Promise<{ wavBlob: Blob; durationSec: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('AudioContext non supporté sur cet appareil.');
  }

  const decodeCtx = new AudioCtx();
  try {
    const decodedStems: Array<{
      buffer: AudioBuffer;
      volume: number;
      delaySec: number;
      loop: boolean;
    }> = [];

    for (const stem of stems) {
      if (!stem.blob || stem.volume <= 0) continue;
      const ab = await stem.blob.arrayBuffer();
      const decoded = await decodeCtx.decodeAudioData(ab.slice(0));
      decodedStems.push({
        buffer: decoded,
        volume: stem.volume,
        delaySec: Math.max(0, stem.delaySec || 0),
        loop: Boolean(stem.loop),
      });
    }

    if (decodedStems.length === 0) {
      throw new Error('Aucune piste audio active avec un volume supérieur à 0%.');
    }

    const nonLoopEnd = decodedStems
      .filter((s) => !s.loop)
      .reduce((max, s) => Math.max(max, s.delaySec + s.buffer.duration), 0);
    const fallbackMusicEnd = decodedStems.reduce(
      (max, s) => Math.max(max, s.delaySec + s.buffer.duration),
      0
    );
    const totalDur = Math.max(
      2,
      minDurationSec,
      nonLoopEnd > 0 ? nonLoopEnd : fallbackMusicEnd
    );

    const sampleRate = totalDur > 180 ? 22050 : 44100;
    const totalFrames = Math.max(1, Math.ceil(totalDur * sampleRate));
    const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-2, 0);
    compressor.knee.setValueAtTime(6, 0);
    compressor.ratio.setValueAtTime(4, 0);
    compressor.attack.setValueAtTime(0.005, 0);
    compressor.release.setValueAtTime(0.15, 0);
    compressor.connect(offline.destination);

    for (const stem of decodedStems) {
      const src = offline.createBufferSource();
      src.buffer = stem.buffer;
      src.loop = stem.loop;
      const gain = offline.createGain();
      gain.gain.setValueAtTime(Math.max(0, Math.min(2, stem.volume)), 0);
      if (stem.loop && totalDur > 0.6) {
        gain.gain.setValueAtTime(Math.max(0, Math.min(2, stem.volume)), Math.max(0, totalDur - 0.5));
        gain.gain.linearRampToValueAtTime(0, totalDur);
      }
      src.connect(gain);
      gain.connect(compressor);
      src.start(stem.delaySec);
      if (stem.loop) {
        src.stop(totalDur);
      }
    }

    const rendered = await offline.startRendering();
    return {
      wavBlob: audioBufferToWavBlob(rendered),
      durationSec: rendered.duration || totalDur,
    };
  } finally {
    decodeCtx.close().catch(() => {});
  }
}

async function measureAudioBlobDuration(blob: Blob): Promise<number> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const ab = await blob.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(ab.slice(0));
        if (audioBuf && Number.isFinite(audioBuf.duration) && audioBuf.duration > 0) {
          return audioBuf.duration;
        }
      } catch {
        // Fallback to HTMLAudioElement below
      } finally {
        ctx.close().catch(() => {});
      }
    }
  } catch {
    // Fallback below
  }

  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(blob);
    const audio = new Audio();
    let settled = false;
    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(tempUrl);
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 0);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    setTimeout(() => finish(0), 2500);
    audio.src = tempUrl;
  });
}

interface VoiceSyncMetrics {
  charsPerSec: number;
  wordsPerSec: number;
  wpm: number;
  durationSec: number;
  source: 'voice' | 'estimated';
}

export const TranscriptionStudio: React.FC<TranscriptionStudioProps> = ({
  apiKey,
  addToast,
  activeBackingTrack,
  onSwitchMode,
  onInsertTextToStudio,
  onInsertTextToAgent,
  initialVideoFile,
  initialVoiceoverFile,
  initialText,
  initialScriptPayload,
  library,
  customVoices = [],
  launchContext,
  onSaveAssetToProject,
  onCreateProject,
  onBackToProject,
}) => {
  const projectNames = useMemo(() => (library ? Object.keys(library) : []), [library]);

  const [activeProjectName, setActiveProjectName] = useState<string>(
    () => launchContext?.projectName || projectNames[0] || ''
  );
  const [showInlineNewProject, setShowInlineNewProject] = useState<boolean>(false);
  const [inlineNewProjectName, setInlineNewProjectName] = useState<string>('');
  const [showProjectPickerModal, setShowProjectPickerModal] = useState<boolean>(false);
  const [projectSearchQuery, setProjectSearchQuery] = useState<string>('');

  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [isVideo, setIsVideo] = useState<boolean>(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('transcription_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isTranscribingVoiceover, setIsTranscribingVoiceover] = useState<boolean>(false);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [rawText, setRawText] = useState<string>('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Subtitle Visual & Readability Config State (Persisted & Synced with Réglages)
  const initialSubVisRef = useRef(loadSubtitleAndVisualSettings());
  const [showSubtitlesOverlay, setShowSubtitlesOverlay] = useState(true);
  const [subtitleStyle, setSubtitleStyle] = useState<'yellow' | 'classic' | 'afro'>(
    () => initialSubVisRef.current.transcriptionStyle
  );
  const [subtitlePosition, setSubtitlePosition] = useState<'bottom' | 'center' | 'top'>(
    () => initialSubVisRef.current.position
  );
  const [subtitleFontSize, setSubtitleFontSize] = useState<number>(
    () => sizeOptionToFontPx(initialSubVisRef.current.size)
  );
  const [subtitleBgOpacity, setSubtitleBgOpacity] = useState<number>(
    () => initialSubVisRef.current.subtitleBgOpacity
  );
  const [subtitleBgTint, setSubtitleBgTint] = useState<SubtitleBgTintOption>(
    () => initialSubVisRef.current.subtitleBgTint
  );
  const [subtitleOutline, setSubtitleOutline] = useState<boolean>(
    () => initialSubVisRef.current.subtitleOutline
  );
  const [subtitleUppercase, setSubtitleUppercase] = useState<boolean>(
    () => initialSubVisRef.current.subtitleUppercase
  );
  const [subtitleCornerStyle, setSubtitleCornerStyle] = useState<SubtitleCornerStyleOption>(
    () => initialSubVisRef.current.subtitleCornerStyle
  );
  const [syncOffsetSec, setSyncOffsetSec] = useState<number>(
    () => initialSubVisRef.current.syncOffsetSec
  );
  const prevSyncOffsetRef = useRef<number>(initialSubVisRef.current.syncOffsetSec);
  const [transitionStyle, setTransitionStyle] = useState<SlideTransitionStyle>(
    () => initialSubVisRef.current.transitionStyle
  );
  const [animationStyle, setAnimationStyle] = useState<SlideAnimationStyle>(
    () => initialSubVisRef.current.animationStyle
  );
  const [effectStyle, setEffectStyle] = useState<SlideEffectStyle>(
    () => initialSubVisRef.current.effectStyle
  );
  const [effectIntensity, setEffectIntensity] = useState<number>(
    () => initialSubVisRef.current.effectIntensity
  );
  const [perPairTransitions, setPerPairTransitions] = useState<Record<number, SlideTransitionStyle>>(
    () => initialSubVisRef.current.perPairTransitions || {}
  );
  const [perSlideDurations, setPerSlideDurations] = useState<Record<number, number>>(
    () => initialSubVisRef.current.perSlideDurations || {}
  );
  const [perSlideStartTimes, setPerSlideStartTimes] = useState<Record<number, number>>(
    () => initialSubVisRef.current.perSlideStartTimes || {}
  );
  const [transitionStudioModal, setTransitionStudioModal] = useState<{
    isOpen: boolean;
    pairIndex: number;
  }>({ isOpen: false, pairIndex: 0 });
  const [slideDurationSec, setSlideDurationSec] = useState<number>(
    () => initialSubVisRef.current.slideDurationSec
  );
  const [autoFitSlidesToAudio, setAutoFitSlidesToAudio] = useState<boolean>(
    () => initialSubVisRef.current.autoFitSlidesToAudio
  );
  const [editingSegmentIdx, setEditingSegmentIdx] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [minSubtitleDuration, setMinSubtitleDuration] = useState<number>(2.0);
  const [maxCharsPerLine, setMaxCharsPerLine] = useState<number>(42);
  const [showSubtitleConfigPanel, setShowSubtitleConfigPanel] = useState<boolean>(false);
  const [autoSyncSrtWithVoice, setAutoSyncSrtWithVoice] = useState<boolean>(true);
  const [speechPaceMultiplier, setSpeechPaceMultiplier] = useState<number>(1.0);
  const [lastVoiceSyncMetrics, setLastVoiceSyncMetrics] = useState<VoiceSyncMetrics | null>(null);

  // Video Voiceover Source & Mix State
  const [voiceoverSourceTab, setVoiceoverSourceTab] = useState<'mic' | 'ai' | 'library'>('mic');
  const [isGeneratingVoiceover, setIsGeneratingVoiceover] = useState(false);
  const [voiceoverAudioBlob, setVoiceoverAudioBlob] = useState<Blob | null>(null);
  const [voiceSpeechProfile, setVoiceSpeechProfile] = useState<VoiceSpeechProfile | null>(null);
  const [voiceoverAudioUrl, setVoiceoverAudioUrl] = useState<string | null>(null);
  const [voiceoverLabel, setVoiceoverLabel] = useState<string | null>(null);
  const [voiceoverDuration, setVoiceoverDuration] = useState<number>(0);
  const [voiceDelaySeconds, setVoiceDelaySeconds] = useState<number>(0);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>('Charon');
  const [voiceoverLanguage, setVoiceoverLanguage] = useState<string>('Français');
  const [translationTargetLang, setTranslationTargetLang] = useState<string>('Français');
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [originalBeforeTranslation, setOriginalBeforeTranslation] = useState<{
    rawText: string;
    segments: Segment[];
    language: string;
  } | null>(null);
  const [voiceVolume, setVoiceVolume] = useState<number>(1.0);
  const [originalAudioVolume, setOriginalAudioVolume] = useState<number>(0.15);
  const [burnSubtitlesInExport, setBurnSubtitlesInExport] = useState<boolean>(true);
  const [subtitleOnlyFromVideo, setSubtitleOnlyFromVideo] = useState<boolean>(false);
  const [showVideoScriptPanel, setShowVideoScriptPanel] = useState<boolean>(false);
  const [isAnalyzingVideoScript, setIsAnalyzingVideoScript] = useState<boolean>(false);
  const [videoScriptTone, setVideoScriptTone] = useState<string>('Narratif & Cinématographique');
  const [videoScriptInstructions, setVideoScriptInstructions] = useState<string>('');
  const [videoScriptAutoVoiceover, setVideoScriptAutoVoiceover] = useState<boolean>(false);
  const [videoAnalysisSummary, setVideoAnalysisSummary] = useState<{
    title: string;
    summary: string;
    framesAnalyzed: number;
    durationSec: number;
  } | null>(null);
  const [mediaSpeechProfile, setMediaSpeechProfile] = useState<VoiceSpeechProfile | null>(null);
  const [customExportTitle, setCustomExportTitle] = useState<string>('');
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportProgressMsg, setExportProgressMsg] = useState<string>('');
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [exportedVideoBlob, setExportedVideoBlob] = useState<Blob | null>(null);

  // Microphone Voiceover Recording State
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);
  const [syncVideoWhileRecording, setSyncVideoWhileRecording] = useState(true);
  const [isProcessingMicRecording, setIsProcessingMicRecording] = useState(false);

  // Background Music State
  const [selectedMusicId, setSelectedMusicId] = useState<string>('__NONE__');
  const [musicVolume, setMusicVolume] = useState<number>(0.25);
  const [musicAudioUrl, setMusicAudioUrl] = useState<string | null>(null);
  const [musicAudioBlob, setMusicAudioBlob] = useState<Blob | null>(null);
  const [isPreparingMusic, setIsPreparingMusic] = useState<boolean>(false);
  const [customMusicName, setCustomMusicName] = useState<string | null>(null);
  const [musicDuration, setMusicDuration] = useState<number>(0);
  const [isAdaptingVoiceover, setIsAdaptingVoiceover] = useState<boolean>(false);
  const [voInputAsset, setVoInputAsset] = useState<AudioAsset | null>(null);
  const [bgMusicInputAsset, setBgMusicInputAsset] = useState<AudioAsset | null>(null);

  // Cover Visual / Artwork & Output Aspect Ratio State (for Audio + Voiceover + Image + Subtitles Video)
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [coverImageBlob, setCoverImageBlob] = useState<Blob | null>(null);
  const [coverImageLabel, setCoverImageLabel] = useState<string | null>(null);
  const [coverImagePrompt, setCoverImagePrompt] = useState<string>('');
  const [isGeneratingCoverImage, setIsGeneratingCoverImage] = useState<boolean>(false);
  const [videoAspectFormat, setVideoAspectFormat] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [visualGallery, setVisualGallery] = useState<
    Array<{ id: string; type: 'image' | 'video'; url: string; blob: Blob; name: string }>
  >([]);
  const [selectedVisualId, setSelectedVisualId] = useState<string | null>(null);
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
    };
  }, []);

  // Synchronisation bidirectionnelle des options Sous-titres & Transitions avec Réglages
  useEffect(() => {
    const syncSubtitleVisSettings = () => {
      const latest = loadSubtitleAndVisualSettings();
      setSubtitleStyle(latest.transcriptionStyle);
      setSubtitlePosition(latest.position);
      setSubtitleFontSize(sizeOptionToFontPx(latest.size));
      setSubtitleBgOpacity(latest.subtitleBgOpacity);
      setSubtitleBgTint(latest.subtitleBgTint);
      setSubtitleOutline(latest.subtitleOutline);
      setSubtitleUppercase(latest.subtitleUppercase);
      setSubtitleCornerStyle(latest.subtitleCornerStyle);
      setTransitionStyle(latest.transitionStyle);
      setAnimationStyle(latest.animationStyle);
      setEffectStyle(latest.effectStyle);
      setEffectIntensity(latest.effectIntensity);
      setPerPairTransitions(latest.perPairTransitions || {});
      setPerSlideDurations(latest.perSlideDurations || {});
      setPerSlideStartTimes(latest.perSlideStartTimes || {});
      setSlideDurationSec(latest.slideDurationSec);
      setAutoFitSlidesToAudio(latest.autoFitSlidesToAudio);

      const prevOff = prevSyncOffsetRef.current;
      if (Math.abs(latest.syncOffsetSec - prevOff) >= 0.01) {
        const delta = latest.syncOffsetSec - prevOff;
        prevSyncOffsetRef.current = latest.syncOffsetSec;
        setSyncOffsetSec(latest.syncOffsetSec);
        setSegments((prev) =>
          prev.length === 0
            ? prev
            : prev.map((seg) => {
                const ns = Math.max(0, Number((seg.start + delta).toFixed(2)));
                const ne = Math.max(ns + 0.4, Number((seg.end + delta).toFixed(2)));
                return { ...seg, start: ns, end: ne };
              })
        );
      }
    };
    window.addEventListener(SUBTITLE_VISUAL_SETTINGS_EVENT, syncSubtitleVisSettings);
    return () => {
      window.removeEventListener(SUBTITLE_VISUAL_SETTINGS_EVENT, syncSubtitleVisSettings);
    };
  }, []);

  const updateSubtitleStyle = (nextStyle: 'yellow' | 'classic' | 'afro') => {
    setSubtitleStyle(nextStyle);
    saveSubtitleAndVisualSettings({ transcriptionStyle: nextStyle });
  };
  const updateSubtitlePosition = (nextPos: 'bottom' | 'center' | 'top') => {
    setSubtitlePosition(nextPos);
    saveSubtitleAndVisualSettings({ position: nextPos });
  };
  const updateSubtitleFontSize = (nextPx: number) => {
    setSubtitleFontSize(nextPx);
    saveSubtitleAndVisualSettings({ size: fontPxToSizeOption(nextPx) });
  };
  const updateSubtitleBgOpacity = (nextOpacity: number) => {
    const clamped = Math.round(Math.max(0, Math.min(100, nextOpacity)));
    setSubtitleBgOpacity(clamped);
    saveSubtitleAndVisualSettings({ subtitleBgOpacity: clamped });
  };
  const updateSubtitleBgTint = (nextTint: SubtitleBgTintOption) => {
    setSubtitleBgTint(nextTint);
    saveSubtitleAndVisualSettings({ subtitleBgTint: nextTint });
  };
  const updateSubtitleOutline = (nextOutline: boolean) => {
    setSubtitleOutline(nextOutline);
    saveSubtitleAndVisualSettings({ subtitleOutline: nextOutline });
  };
  const updateSubtitleUppercase = (nextUppercase: boolean) => {
    setSubtitleUppercase(nextUppercase);
    saveSubtitleAndVisualSettings({ subtitleUppercase: nextUppercase });
  };
  const updateSubtitleCornerStyle = (nextCorner: SubtitleCornerStyleOption) => {
    setSubtitleCornerStyle(nextCorner);
    saveSubtitleAndVisualSettings({ subtitleCornerStyle: nextCorner });
  };
  const updateSyncOffsetSec = (nextOffset: number) => {
    const clamped = Math.round(Math.max(-3.0, Math.min(3.0, nextOffset)) * 20) / 20;
    const delta = clamped - prevSyncOffsetRef.current;
    prevSyncOffsetRef.current = clamped;
    setSyncOffsetSec(clamped);
    if (Math.abs(delta) >= 0.01) {
      setSegments((prev) =>
        prev.length === 0
          ? prev
          : prev.map((seg) => {
              const ns = Math.max(0, Number((seg.start + delta).toFixed(2)));
              const ne = Math.max(ns + 0.4, Number((seg.end + delta).toFixed(2)));
              return { ...seg, start: ns, end: ne };
            })
      );
    }
    saveSubtitleAndVisualSettings({ syncOffsetSec: clamped });
  };
  const updateTransitionStyle = (nextTrans: SlideTransitionStyle) => {
    setTransitionStyle(nextTrans);
    saveSubtitleAndVisualSettings({ transitionStyle: nextTrans });
  };
  const updateAnimationStyle = (nextAnim: SlideAnimationStyle) => {
    setAnimationStyle(nextAnim);
    saveSubtitleAndVisualSettings({ animationStyle: nextAnim });
  };
  const updateEffectStyle = (nextEff: SlideEffectStyle) => {
    setEffectStyle(nextEff);
    saveSubtitleAndVisualSettings({ effectStyle: nextEff });
  };
  const updateEffectIntensity = (nextVal: number) => {
    const clamped = Math.round(Math.max(0, Math.min(100, nextVal)));
    setEffectIntensity(clamped);
    saveSubtitleAndVisualSettings({ effectIntensity: clamped });
  };
  const updatePairTransition = (pairIdx: number, style: SlideTransitionStyle | null) => {
    const next = { ...perPairTransitions };
    if (style === null) {
      delete next[pairIdx];
    } else {
      next[pairIdx] = style;
    }
    setPerPairTransitions(next);
    saveSubtitleAndVisualSettings({ perPairTransitions: next });
  };
  const updateSlideCustomDuration = (slideIdx: number, nextDur: number | null) => {
    const next = { ...perSlideDurations };
    if (nextDur === null) {
      delete next[slideIdx];
    } else {
      next[slideIdx] = Math.round(Math.max(0.3, Math.min(180, nextDur)) * 10) / 10;
    }
    setPerSlideDurations(next);
    saveSubtitleAndVisualSettings({ perSlideDurations: next });
  };
  const updateSlideStartTime = (slideIdx: number, nextStartSec: number | null) => {
    if (slideIdx <= 0) return;
    const next = { ...perSlideStartTimes };
    if (nextStartSec === null) {
      delete next[slideIdx];
    } else {
      next[slideIdx] = Math.round(Math.max(0.3, Math.min(3600, nextStartSec)) * 10) / 10;
    }
    setPerSlideStartTimes(next);
    saveSubtitleAndVisualSettings({ perSlideStartTimes: next });
  };
  const resetAllSlideDurations = () => {
    setPerSlideDurations({});
    setPerSlideStartTimes({});
    saveSubtitleAndVisualSettings({ perSlideDurations: {}, perSlideStartTimes: {} });
  };
  const updateSlideDurationSec = (nextDur: number) => {
    setSlideDurationSec(nextDur);
    saveSubtitleAndVisualSettings({ slideDurationSec: nextDur });
  };
  const updateAutoFitSlidesToAudio = (nextAuto: boolean) => {
    setAutoFitSlidesToAudio(nextAuto);
    saveSubtitleAndVisualSettings({ autoFitSlidesToAudio: nextAuto });
  };

  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const voiceoverAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const customMusicInputRef = useRef<HTMLInputElement | null>(null);
  const voiceoverFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverImageInputRef = useRef<HTMLInputElement | null>(null);
  const standaloneRafRef = useRef<number | null>(null);
  const standaloneStartClockRef = useRef<number>(0);
  const mediaRafRef = useRef<number | null>(null);
  const voiceoverSectionRef = useRef<HTMLDivElement | null>(null);
  const subtitlesSectionRef = useRef<HTMLDivElement | null>(null);

  // Mic Recorder Refs
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micTimerRef = useRef<number | null>(null);
  const micAnalyserCtxRef = useRef<AudioContext | null>(null);
  const micAnimFrameRef = useRef<number | null>(null);
  const lastLoadedContextRef = useRef<string | null>(null);

  // Auto-save & Crash Recovery State / Refs (protège texte, sous-titres, voix off, médias et galerie)
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const isDraftHydratedRef = useRef<boolean>(false);
  const savedSourceBlobRef = useRef<Blob | null>(null);
  const savedVoiceBlobRef = useRef<Blob | null>(null);
  const savedMusicBlobRef = useRef<Blob | null>(null);
  const savedCoverBlobRef = useRef<{ blob: Blob; uri: string } | null>(null);
  const galleryBlobUriCacheRef = useRef<Map<Blob, string>>(new Map());
  const latestDraftSnapshotRef = useRef<Omit<TranscriptionDraftSnapshot, 'updatedAt'> | null>(null);

  const activeProjectData = activeProjectName && library ? library[activeProjectName] : null;
  const projectAudios: any[] = activeProjectData?.audios || [];
  const projectTexts: any[] = activeProjectData?.texts || [];
  const projectVideos: any[] = activeProjectData?.videos || [];

  // Keep activeProjectName valid if library updates
  useEffect(() => {
    if (activeProjectName && library && !library[activeProjectName]) {
      setActiveProjectName(Object.keys(library)[0] || '');
    } else if (!activeProjectName && projectNames.length > 0) {
      setActiveProjectName(projectNames[0]);
    }
  }, [library, activeProjectName, projectNames]);

  // React to initialVideoFile passed from Home page or phone share/open-with
  useEffect(() => {
    if (!initialVideoFile) return;
    let cancelled = false;
    void materializeFileSafely(initialVideoFile).then((safeFile) => {
      if (cancelled) return;
      setFile(safeFile);
      setIsVideo(true);
      setFileUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(safeFile);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [initialVideoFile]);

  // React to initialVoiceoverFile passed from phone share/open-with
  useEffect(() => {
    if (!initialVoiceoverFile) return;
    let cancelled = false;
    void materializeFileSafely(initialVoiceoverFile).then((safeVoice) => {
      if (cancelled) return;
      const url = URL.createObjectURL(safeVoice);
      setVoiceoverAudioBlob(safeVoice);
      setVoiceoverAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setVoiceoverLabel(safeVoice.name);
      setVoiceoverSourceTab('library');
      measureAudioBlobDuration(safeVoice).then((dur) => {
        if (cancelled || dur <= 0) return;
        setVoiceoverDuration(dur);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [initialVoiceoverFile]);

  // Measure loaded background music track duration so voice-over can adapt to it
  useEffect(() => {
    if (!musicAudioBlob) {
      setMusicDuration(0);
      return;
    }
    let cancelled = false;
    measureAudioBlobDuration(musicAudioBlob).then((dur) => {
      if (!cancelled && dur > 0) {
        setMusicDuration(dur);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [musicAudioBlob]);

  // React to initialText passed from Home Studio or phone share/open-with
  useEffect(() => {
    if (!initialText) return;
    if (looksLikeSRT(initialText)) {
      const parsed = parseSRT(initialText);
      if (parsed.length > 0) {
        setSegments(parsed);
        setRawText(parsed.map((s) => s.text.replace(/\n+/g, ' ')).join(' '));
        return;
      }
    }
    if (!rawText && segments.length === 0) {
      setRawText(initialText);
    }
  }, [initialText]);

  // Force-load explicit phone/share script or SRT payloads
  useEffect(() => {
    if (!initialScriptPayload?.text) return;
    const content = stripLibraryMetadataHeader(initialScriptPayload.text);
    if (looksLikeSRT(content)) {
      const parsed = parseSRT(content);
      if (parsed.length > 0) {
        setSegments(parsed);
        setRawText(parsed.map((s) => s.text.replace(/\n+/g, ' ')).join(' '));
        return;
      }
    }
    setRawText(content);
  }, [initialScriptPayload]);

  // Analyze acoustic speech envelope whenever voiceover audio changes
  useEffect(() => {
    if (!voiceoverAudioBlob || voiceoverAudioBlob.size === 0) {
      setVoiceSpeechProfile(null);
      return;
    }
    let cancelled = false;
    void analyzeVoiceSpeechEnvelope(voiceoverAudioBlob).then((profile) => {
      if (!cancelled) {
        setVoiceSpeechProfile(profile);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [voiceoverAudioBlob]);

  // Auto-generate / re-calibrate synchronized subtitles when rawText or measured voiceover profile becomes available
  useEffect(() => {
    if (!rawText || looksLikeSRT(rawText)) return;
    const cleanScript = cleanTextForSpeech(stripLibraryMetadataHeader(rawText));
    if (!cleanScript.trim()) return;

    const shouldInit = segments.length === 0;
    const shouldResyncWithMeasuredVoice =
      autoSyncSrtWithVoice &&
      (voiceoverDuration > 0.3 || Boolean(voiceSpeechProfile)) &&
      lastVoiceSyncMetrics?.source !== 'voice';

    if (shouldInit || shouldResyncWithMeasuredVoice) {
      const { segments: generated, metrics } = buildVoiceSynchronizedSRT(
        rawText,
        voiceSpeechProfile?.durationSec || voiceoverDuration,
        voiceDelaySeconds + syncOffsetSec,
        voiceSpeechProfile
      );
      if (generated.length > 0) {
        setSegments(generated);
        setLastVoiceSyncMetrics(metrics);
      }
    }
  }, [rawText, voiceoverDuration, voiceSpeechProfile, autoSyncSrtWithVoice, syncOffsetSec]);

  // Auto-restauration du dernier brouillon de montage (après crash, rechargement ou changement d'onglet)
  useEffect(() => {
    let cancelled = false;
    const hasExplicitIncomingLaunch = Boolean(
      launchContext?.projectName ||
        initialVideoFile ||
        initialVoiceoverFile ||
        initialScriptPayload?.text ||
        (initialText && initialText.trim().length > 0)
    );
    if (hasExplicitIncomingLaunch) {
      isDraftHydratedRef.current = true;
      return;
    }

    const saved = loadTranscriptionDraftSnapshot();
    const hasAnySavedData = Boolean(
      saved &&
        (saved.rawText?.trim() ||
          (saved.segments && saved.segments.length > 0) ||
          saved.hasSourceMediaBlob ||
          saved.hasVoiceoverBlob ||
          saved.hasMusicBlob ||
          (saved.visualGalleryItems && saved.visualGalleryItems.length > 0) ||
          saved.coverImageIdbUri)
    );

    if (!saved || !hasAnySavedData) {
      isDraftHydratedRef.current = true;
      return;
    }

    const restore = async () => {
      try {
        if (saved.activeProjectName) setActiveProjectName(saved.activeProjectName);
        if (typeof saved.rawText === 'string' && saved.rawText) setRawText(saved.rawText);
        if (Array.isArray(saved.segments) && saved.segments.length > 0) setSegments(saved.segments);
        if (typeof saved.isVideo === 'boolean') setIsVideo(saved.isVideo);
        if (saved.voiceoverLabel !== undefined) setVoiceoverLabel(saved.voiceoverLabel ?? null);
        if (typeof saved.voiceoverDuration === 'number') setVoiceoverDuration(saved.voiceoverDuration);
        if (typeof saved.voiceDelaySeconds === 'number') setVoiceDelaySeconds(saved.voiceDelaySeconds);
        if (saved.selectedMusicId) setSelectedMusicId(saved.selectedMusicId);
        if (saved.customMusicName !== undefined) setCustomMusicName(saved.customMusicName ?? null);
        if (typeof saved.musicDuration === 'number') setMusicDuration(saved.musicDuration);
        if (typeof saved.originalAudioVolume === 'number') setOriginalAudioVolume(saved.originalAudioVolume);
        if (typeof saved.voiceVolume === 'number') setVoiceVolume(saved.voiceVolume);
        if (typeof saved.musicVolume === 'number') setMusicVolume(saved.musicVolume);
        if (saved.videoAspectFormat) setVideoAspectFormat(saved.videoAspectFormat);
        if (typeof saved.burnSubtitlesInExport === 'boolean') setBurnSubtitlesInExport(saved.burnSubtitlesInExport);
        if (saved.coverImageLabel !== undefined) setCoverImageLabel(saved.coverImageLabel ?? null);
        if (typeof saved.coverImagePrompt === 'string') setCoverImagePrompt(saved.coverImagePrompt);
        if (saved.selectedVisualId !== undefined) setSelectedVisualId(saved.selectedVisualId ?? null);
        if (typeof saved.minSubtitleDuration === 'number') setMinSubtitleDuration(saved.minSubtitleDuration);
        if (typeof saved.maxCharsPerLine === 'number') setMaxCharsPerLine(saved.maxCharsPerLine);
        if (typeof saved.customExportTitle === 'string') setCustomExportTitle(saved.customExportTitle);
        if (typeof saved.subtitleOnlyFromVideo === 'boolean') setSubtitleOnlyFromVideo(saved.subtitleOnlyFromVideo);

        const [srcBlob, voiceBlob, musicBlob, coverBlob] = await Promise.all([
          saved.hasSourceMediaBlob ? loadRecoveryMediaBlob(RECOVERY_TRANS_SOURCE_KEY) : Promise.resolve(null),
          saved.hasVoiceoverBlob ? loadRecoveryMediaBlob(RECOVERY_TRANS_VOICE_KEY) : Promise.resolve(null),
          saved.hasMusicBlob ? loadRecoveryMediaBlob(RECOVERY_TRANS_MUSIC_KEY) : Promise.resolve(null),
          saved.coverImageIdbUri ? loadRecoveryMediaBlob(saved.coverImageIdbUri) : Promise.resolve(null),
        ]);

        if (cancelled) return;

        if (srcBlob) {
          const restoredFile = new File(
            [srcBlob],
            saved.sourceFileName || (saved.isVideo ? 'media_restaure.mp4' : 'audio_restaure.wav'),
            { type: saved.sourceMimeType || srcBlob.type || (saved.isVideo ? 'video/mp4' : 'audio/wav') }
          );
          savedSourceBlobRef.current = restoredFile;
          setFile(restoredFile);
          setFileUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(restoredFile);
          });
        }

        if (voiceBlob) {
          savedVoiceBlobRef.current = voiceBlob;
          setVoiceoverAudioBlob(voiceBlob);
          setVoiceoverAudioUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(voiceBlob);
          });
        }

        if (musicBlob) {
          savedMusicBlobRef.current = musicBlob;
          setMusicAudioBlob(musicBlob);
          setMusicAudioUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(musicBlob);
          });
        }

        let restoredGallery: Array<{ id: string; type: 'image' | 'video'; url: string; blob: Blob; name: string }> = [];
        if (Array.isArray(saved.visualGalleryItems) && saved.visualGalleryItems.length > 0) {
          const loadedItems = await Promise.all(
            saved.visualGalleryItems.map(async (item) => {
              const b = await loadRecoveryMediaBlob(item.idbUri);
              if (!b) return null;
              galleryBlobUriCacheRef.current.set(b, item.idbUri);
              return {
                id: item.id,
                type: item.type,
                url: URL.createObjectURL(b),
                blob: b,
                name: item.name,
              };
            })
          );
          if (cancelled) return;
          restoredGallery = loadedItems.filter(Boolean) as typeof restoredGallery;
          if (restoredGallery.length > 0) {
            setVisualGallery(restoredGallery);
          }
        }

        if (coverBlob && saved.coverImageIdbUri) {
          savedCoverBlobRef.current = { blob: coverBlob, uri: saved.coverImageIdbUri };
          setCoverImageBlob(coverBlob);
          setCoverImageUrl(URL.createObjectURL(coverBlob));
        } else if (restoredGallery.length > 0) {
          const matched =
            (saved.selectedVisualId && restoredGallery.find((g) => g.id === saved.selectedVisualId)) ||
            restoredGallery[0];
          if (matched && matched.type === 'image') {
            setCoverImageBlob(matched.blob);
            setCoverImageUrl(matched.url);
            setCoverImageLabel(matched.name);
          }
        }

        if (saved.updatedAt) {
          setLastAutosavedAt(
            new Date(saved.updatedAt).toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        }
        addToast('Travail de montage et sous-titres restauré automatiquement.', 'info');
      } finally {
        if (!cancelled) {
          isDraftHydratedRef.current = true;
        }
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sauvegarde automatique continue (localStorage + IndexedDB pour médias/voix off/galerie)
  useEffect(() => {
    if (!isDraftHydratedRef.current) return;
    let cancelled = false;

    const persistDraft = async () => {
      try {
        if (file !== savedSourceBlobRef.current) {
          if (file) {
            await saveRecoveryMediaBlob(RECOVERY_TRANS_SOURCE_KEY, file);
          } else if (savedSourceBlobRef.current) {
            await deleteRecoveryMediaBlob(RECOVERY_TRANS_SOURCE_KEY);
          }
          savedSourceBlobRef.current = file;
        }

        if (voiceoverAudioBlob !== savedVoiceBlobRef.current) {
          if (voiceoverAudioBlob) {
            await saveRecoveryMediaBlob(RECOVERY_TRANS_VOICE_KEY, voiceoverAudioBlob);
          } else if (savedVoiceBlobRef.current) {
            await deleteRecoveryMediaBlob(RECOVERY_TRANS_VOICE_KEY);
          }
          savedVoiceBlobRef.current = voiceoverAudioBlob;
        }

        if (musicAudioBlob !== savedMusicBlobRef.current) {
          if (musicAudioBlob) {
            await saveRecoveryMediaBlob(RECOVERY_TRANS_MUSIC_KEY, musicAudioBlob);
          } else if (savedMusicBlobRef.current) {
            await deleteRecoveryMediaBlob(RECOVERY_TRANS_MUSIC_KEY);
          }
          savedMusicBlobRef.current = musicAudioBlob;
        }

        const visualGalleryItems: TranscriptionGallerySnapshot[] = [];
        for (const item of visualGallery) {
          let uri = galleryBlobUriCacheRef.current.get(item.blob);
          if (!uri) {
            const savedUri = await saveRecoveryMediaBlob(`recovery_trans_vis_${item.id}`, item.blob);
            if (savedUri) {
              uri = savedUri;
              galleryBlobUriCacheRef.current.set(item.blob, savedUri);
            }
          }
          if (uri) {
            visualGalleryItems.push({
              id: item.id,
              type: item.type,
              name: item.name,
              idbUri: uri,
            });
          }
        }

        let coverImageIdbUri: string | null = null;
        if (coverImageBlob) {
          const cachedInGallery = galleryBlobUriCacheRef.current.get(coverImageBlob);
          if (cachedInGallery) {
            coverImageIdbUri = cachedInGallery;
          } else if (savedCoverBlobRef.current?.blob === coverImageBlob) {
            coverImageIdbUri = savedCoverBlobRef.current.uri;
          } else {
            const savedUri = await saveRecoveryMediaBlob('recovery_trans_cover', coverImageBlob);
            if (savedUri) {
              coverImageIdbUri = savedUri;
              savedCoverBlobRef.current = { blob: coverImageBlob, uri: savedUri };
            }
          }
        } else {
          savedCoverBlobRef.current = null;
        }

        if (cancelled) return;

        const snapshotPayload: Omit<TranscriptionDraftSnapshot, 'updatedAt'> = {
          activeProjectName,
          rawText,
          segments: segments.map((s) => ({ start: s.start, end: s.end, text: s.text })),
          isVideo,
          sourceFileName: file?.name ?? null,
          sourceMimeType: file?.type ?? null,
          hasSourceMediaBlob: Boolean(file),
          hasVoiceoverBlob: Boolean(voiceoverAudioBlob),
          voiceoverLabel,
          voiceoverDuration,
          voiceDelaySeconds,
          hasMusicBlob: Boolean(musicAudioBlob),
          selectedMusicId,
          customMusicName,
          musicDuration,
          originalAudioVolume,
          voiceVolume,
          musicVolume,
          videoAspectFormat,
          burnSubtitlesInExport,
          coverImageLabel,
          coverImagePrompt,
          coverImageIdbUri,
          selectedVisualId,
          minSubtitleDuration,
          maxCharsPerLine,
          customExportTitle,
          subtitleOnlyFromVideo,
          visualGalleryItems,
        };

        latestDraftSnapshotRef.current = snapshotPayload;
        saveTranscriptionDraftSnapshot(snapshotPayload);
        setLastAutosavedAt(
          new Date().toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      } catch {
        // ignore storage quota failures
      }
    };

    const timer = window.setTimeout(() => {
      void persistDraft();
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeProjectName,
    rawText,
    segments,
    isVideo,
    file,
    voiceoverAudioBlob,
    voiceoverLabel,
    voiceoverDuration,
    voiceDelaySeconds,
    musicAudioBlob,
    selectedMusicId,
    customMusicName,
    musicDuration,
    originalAudioVolume,
    voiceVolume,
    musicVolume,
    videoAspectFormat,
    burnSubtitlesInExport,
    coverImageBlob,
    coverImageLabel,
    coverImagePrompt,
    selectedVisualId,
    minSubtitleDuration,
    maxCharsPerLine,
    customExportTitle,
    subtitleOnlyFromVideo,
    visualGallery,
  ]);

  // Flush d'urgence avant fermeture, crash ou mise en arrière-plan mobile
  useEffect(() => {
    const flushNow = () => {
      if (!isDraftHydratedRef.current || !latestDraftSnapshotRef.current) return;
      saveTranscriptionDraftSnapshot(latestDraftSnapshotRef.current);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('beforeunload', flushNow);
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      flushNow();
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const handleResetWorkspaceDraft = () => {
    clearTranscriptionDraftSnapshot();
    savedSourceBlobRef.current = null;
    savedVoiceBlobRef.current = null;
    savedMusicBlobRef.current = null;
    savedCoverBlobRef.current = null;
    galleryBlobUriCacheRef.current.clear();
    latestDraftSnapshotRef.current = null;

    if (fileUrl) URL.revokeObjectURL(fileUrl);
    if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
    if (musicAudioUrl) URL.revokeObjectURL(musicAudioUrl);
    if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);

    setFile(null);
    setFileUrl(null);
    setIsVideo(false);
    setSegments([]);
    setRawText('');
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setVoiceoverAudioBlob(null);
    setVoiceoverAudioUrl(null);
    setVoiceoverLabel(null);
    setVoiceoverDuration(0);
    setVoiceDelaySeconds(0);
    setMusicAudioBlob(null);
    setMusicAudioUrl(null);
    setSelectedMusicId('__NONE__');
    setCustomMusicName(null);
    setMusicDuration(0);
    setCoverImageBlob(null);
    setCoverImageUrl(null);
    setCoverImageLabel(null);
    setCoverImagePrompt('');
    setVisualGallery([]);
    setSelectedVisualId(null);
    setCustomExportTitle('');
    setSubtitleOnlyFromVideo(false);
    setMediaSpeechProfile(null);
    setOriginalBeforeTranslation(null);
    setExportedVideoUrl(null);
    setExportedVideoBlob(null);
    setLastAutosavedAt(null);
    addToast('Nouveau montage vierge prêt (brouillon précédent effacé).', 'info');
  };

  // Cleanup mic & preview animation resources on unmount
  useEffect(() => {
    return () => {
      if (micTimerRef.current) window.clearInterval(micTimerRef.current);
      if (micAnimFrameRef.current) cancelAnimationFrame(micAnimFrameRef.current);
      if (standaloneRafRef.current) cancelAnimationFrame(standaloneRafRef.current);
      if (mediaRafRef.current) cancelAnimationFrame(mediaRafRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (micAnalyserCtxRef.current) {
        micAnalyserCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('transcription_history', JSON.stringify(history));
    } catch {
      try {
        localStorage.setItem('transcription_history', JSON.stringify(history.slice(0, 15)));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [history]);

  // Sync Voiceover playback volume
  useEffect(() => {
    if (voiceoverAudioRef.current) {
      voiceoverAudioRef.current.volume = Math.max(0, Math.min(1.0, voiceVolume));
    }
  }, [voiceVolume]);

  // Sync Background Music volume
  useEffect(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = Math.max(0, Math.min(1.0, musicVolume));
    }
  }, [musicVolume]);

  // Convert time "00:01:23,456" or "01:23.456" to seconds
  const timeToSeconds = (timeStr: string): number => {
    if (!timeStr) return 0;
    const clean = timeStr.trim().replace(',', '.');
    const parts = clean.split(':');
    if (parts.length === 3) {
      return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
    } else if (parts.length === 2) {
      return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    }
    return parseFloat(clean) || 0;
  };

  // Convert seconds to SRT timestamp format "00:00:00,000"
  const secondsToSRT = (seconds: number): string => {
    const s = Math.max(0, seconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = Math.floor(s % 60);
    const ms = Math.floor((s % 1) * 1000);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };

  // Convert seconds to WebVTT timestamp format "00:00:00.000"
  const secondsToVTT = (seconds: number): string => {
    return secondsToSRT(seconds).replace(',', '.');
  };

  const formatSegmentText = (text: string, maxLen: number): string => {
    if (!text || text.length <= maxLen) return text;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      if ((currentLine + ' ' + word).trim().length <= maxLen) {
        currentLine = currentLine ? currentLine + ' ' + word : word;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines.join('\n');
  };

  const processSegmentsWithConfig = (parsed: Segment[]): Segment[] => {
    return parsed.map((seg, idx, arr) => {
      let effectiveEnd = seg.end;
      const segDur = effectiveEnd - seg.start;
      if (segDur < minSubtitleDuration) {
        effectiveEnd = seg.start + minSubtitleDuration;
        if (idx < arr.length - 1 && effectiveEnd > arr[idx + 1].start) {
          effectiveEnd = Math.max(seg.start + 0.8, arr[idx + 1].start - 0.05);
        }
      }
      const formattedText = formatSegmentText(seg.text.replace(/\n+/g, ' '), maxCharsPerLine);
      return {
        start: Math.max(0, seg.start),
        end: Math.max(seg.start + 0.4, effectiveEnd),
        text: formattedText
      };
    });
  };

  // Parse raw SRT block with flexible line finding
  const parseSRT = (srt: string): Segment[] => {
    if (!srt) return [];
    const blocks = srt.split(/(?:\r?\n){2,}/);
    const parsed: Segment[] = [];

    for (const block of blocks) {
      const lines = block.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) continue;

      const timeLineIdx = lines.findIndex(l => l.includes('-->'));
      if (timeLineIdx === -1) continue;

      const timeParts = lines[timeLineIdx].split('-->').map(s => s.trim());
      if (timeParts.length !== 2) continue;

      const start = timeToSeconds(timeParts[0]);
      const end = timeToSeconds(timeParts[1]);
      const text = lines.slice(timeLineIdx + 1).join(' ').trim();

      if (!isNaN(start) && !isNaN(end) && text) {
        parsed.push({ start, end, text });
      }
    }
    return processSegmentsWithConfig(parsed);
  };

  // Load a video from Project library dataUrl/URL
  const handleLoadProjectVideo = async (vidItem: { id: number; name: string; data: string }) => {
    try {
      const { buffer, mimeType } = await readSourceUrlToArrayBuffer(vidItem.data);
      const mime = mimeType || 'video/mp4';
      const blob = new Blob([buffer], { type: mime });
      const ext = mime.includes('webm') ? '.webm' : mime.includes('quicktime') ? '.mov' : '.mp4';
      const loadedFile = new File([blob], `${vidItem.name}${ext}`, { type: mime });
      setFile(loadedFile);
      setIsVideo(true);
      setMediaSpeechProfile(null);
      if (subtitleOnlyFromVideo) {
        setOriginalAudioVolume(1.0);
      }
      if (fileUrl) URL.revokeObjectURL(fileUrl);
      setFileUrl(URL.createObjectURL(loadedFile));
      setCurrentTime(0);
      setIsPlaying(false);
      setExportedVideoUrl(null);
      setExportedVideoBlob(null);
      addToast(`Vidéo "${vidItem.name}" chargée dans le studio.`, 'success');
    } catch (e) {
      console.error('Failed loading project video:', e);
      addToast('Impossible de charger cette vidéo depuis le projet.', 'error');
    }
  };

  // Load a script from Project library (supports both plain text and .srt)
  const handleLoadProjectScript = (textItem: { id: number; name: string; content: string }) => {
    const clean = stripLibraryMetadataHeader(textItem.content);
    if (looksLikeSRT(clean)) {
      const parsed = parseSRT(clean);
      if (parsed.length > 0) {
        setSegments(parsed);
        setRawText(parsed.map((s) => s.text.replace(/\n+/g, ' ')).join(' '));
        addToast(`Sous-titres SRT "${textItem.name}" chargés (${parsed.length} segments).`, 'success');
        return;
      }
    }
    setRawText(clean);
    addToast(`Script "${textItem.name}" chargé dans l'éditeur.`, 'success');
  };

  // Select voiceover from library
  const handleSelectVoiceoverFromLibrary = async (base64Data: string, trackName: string) => {
    try {
      const { buffer, mimeType } = await readSourceUrlToArrayBuffer(base64Data);
      const blob = new Blob([buffer], { type: mimeType || 'audio/wav' });
      if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
      const newUrl = URL.createObjectURL(blob);

      setVoiceoverAudioBlob(blob);
      setVoiceoverAudioUrl(newUrl);
      setVoiceoverLabel(trackName);

      const [measuredDur, speechProfile] = await Promise.all([
        measureAudioBlobDuration(blob),
        analyzeVoiceSpeechEnvelope(blob),
      ]);
      if (speechProfile) setVoiceSpeechProfile(speechProfile);
      if (measuredDur > 0 || speechProfile) {
        const resolvedDur = speechProfile?.durationSec || measuredDur;
        setVoiceoverDuration(resolvedDur);
        if (autoSyncSrtWithVoice && rawText.trim() && !looksLikeSRT(rawText)) {
          const { segments: synced, metrics } = buildVoiceSynchronizedSRT(
            rawText,
            resolvedDur,
            voiceDelaySeconds + syncOffsetSec,
            speechProfile
          );
          if (synced.length > 0) {
            setSegments(synced);
            setLastVoiceSyncMetrics(metrics);
            const rateTxt = metrics ? ` (${metrics.charsPerSec.toFixed(1)} car./s)` : '';
            addToast(`Voix off "${trackName}" (${resolvedDur.toFixed(1)}s) chargée et ${synced.length} sous-titres synchronisés${rateTxt} !`, 'success');
            return;
          }
        }
      }
      addToast(`Voix off "${trackName}" chargée !`, 'success');
    } catch (e) {
      console.error('Library audio import error:', e);
      addToast("Erreur lors de l'importation de la piste audio.", 'error');
    }
  };

  // React to launchContext when opened from a Project
  useEffect(() => {
    if (!launchContext) return;
    const contextKey = JSON.stringify({
      p: launchContext.projectName,
      v: launchContext.videoItem?.id,
      t: launchContext.textItem?.id,
      a: launchContext.audioItem?.id,
      f: launchContext.focusSection,
    });
    if (lastLoadedContextRef.current === contextKey) return;
    lastLoadedContextRef.current = contextKey;

    if (launchContext.projectName) {
      setActiveProjectName(launchContext.projectName);
    }

    const projObj = library?.[launchContext.projectName];

    // Load video item (or first playable video in the project)
    const videoToLoad =
      launchContext.videoItem ||
      projObj?.videos?.find((v: any) => typeof v?.data === 'string' && v.data.startsWith('data:video')) ||
      null;
    if (videoToLoad) {
      handleLoadProjectVideo(videoToLoad);
    }

    // Load text item (or first text in the project)
    const textToLoad = launchContext.textItem || projObj?.texts?.[0] || null;
    if (textToLoad) {
      handleLoadProjectScript(textToLoad);
    }

    // Load audio item if specified
    if (launchContext.audioItem) {
      handleSelectVoiceoverFromLibrary(launchContext.audioItem.data, launchContext.audioItem.name);
      setVoiceoverSourceTab('library');
    }

    if (launchContext.focusSection === 'mic') {
      setVoiceoverSourceTab('mic');
      setTimeout(() => voiceoverSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    } else if (launchContext.focusSection === 'subtitles') {
      setTimeout(() => subtitlesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }
  }, [launchContext]);

  // Synchronized Play/Pause/TimeUpdate respecting voiceDelaySeconds
  const syncAuxiliaryTracksToTime = (t: number, shouldPlay: boolean, forceSeek = false) => {
    if (voiceoverAudioRef.current && voiceoverAudioUrl) {
      const vAudio = voiceoverAudioRef.current;
      if (isVideo && subtitleOnlyFromVideo) {
        if (!vAudio.paused) vAudio.pause();
      } else {
        const offsetTime = t - voiceDelaySeconds;
        if (offsetTime < 0) {
          if (!vAudio.paused) vAudio.pause();
          vAudio.currentTime = 0;
        } else if (!vAudio.duration || offsetTime <= vAudio.duration) {
          if (forceSeek || Math.abs(vAudio.currentTime - offsetTime) > 0.12) {
            vAudio.currentTime = offsetTime;
          }
          if (shouldPlay && vAudio.paused) {
            vAudio.play().catch(() => {});
          }
        } else {
          if (!vAudio.paused) vAudio.pause();
        }
      }
    }
    if (musicAudioRef.current && musicAudioUrl) {
      const mAudio = musicAudioRef.current;
      const dur = mAudio.duration || 10;
      const target = t % dur;
      if (forceSeek || Math.abs(mAudio.currentTime - target) > 0.25) {
        mAudio.currentTime = target;
      }
      if (shouldPlay && mAudio.paused) {
        mAudio.play().catch(() => {});
      }
    }
  };

  const startMediaRaf = () => {
    if (mediaRafRef.current) cancelAnimationFrame(mediaRafRef.current);
    let lastPos = -1;
    const pump = () => {
      const el = mediaRef.current;
      if (!el || el.paused || el.ended) {
        mediaRafRef.current = null;
        return;
      }
      const t = el.currentTime;
      if (Math.abs(t - lastPos) >= 0.03) {
        lastPos = t;
        setCurrentTime(t);
        syncAuxiliaryTracksToTime(t, true);
      }
      mediaRafRef.current = requestAnimationFrame(pump);
    };
    mediaRafRef.current = requestAnimationFrame(pump);
  };

  const handleMediaPlay = () => {
    setIsPlaying(true);
    const t = mediaRef.current?.currentTime || 0;
    syncAuxiliaryTracksToTime(t, true, true);
    startMediaRaf();
  };

  const handleMediaPause = () => {
    setIsPlaying(false);
    if (mediaRafRef.current) {
      cancelAnimationFrame(mediaRafRef.current);
      mediaRafRef.current = null;
    }
    if (voiceoverAudioRef.current) voiceoverAudioRef.current.pause();
    if (musicAudioRef.current) musicAudioRef.current.pause();
  };

  const handleMediaTimeUpdate = () => {
    if (!mediaRef.current) return;
    const t = mediaRef.current.currentTime;
    setCurrentTime(t);
    if (!mediaRef.current.paused) {
      syncAuxiliaryTracksToTime(t, true);
    }
  };

  const handleMediaSeek = (seconds: number) => {
    if (!mediaRef.current) return;
    mediaRef.current.currentTime = seconds;
    setCurrentTime(seconds);
    syncAuxiliaryTracksToTime(seconds, !mediaRef.current.paused, true);
  };

  const handleApplySubtitleConfig = () => {
    if (segments.length === 0) {
      addToast('Aucun segment de sous-titre à configurer.', 'info');
      return;
    }
    setSegments(prev => processSegmentsWithConfig(prev));
    addToast(`Paramètres appliqués : min ${minSubtitleDuration.toFixed(1)}s, max ${maxCharsPerLine} car./ligne.`, 'success');
  };

  const getCombinedSRTString = (): string => {
    if (segments.length === 0) return '';
    return segments.map((seg, idx) =>
      `${idx + 1}\n${secondsToSRT(seg.start)} --> ${secondsToSRT(seg.end)}\n${seg.text}\n`
    ).join('\n');
  };

  const ensureTargetProjectName = (): string => {
    if (activeProjectName && activeProjectName.trim()) {
      return activeProjectName.trim();
    }
    const defaultProj = projectNames[0] || 'Doublage_Video';
    onCreateProject?.(defaultProj);
    setActiveProjectName(defaultProj);
    return defaultProj;
  };

  const handleConfirmInlineNewProject = () => {
    const trimmed = inlineNewProjectName.trim();
    if (!trimmed) {
      addToast('Saisissez un nom pour le nouveau projet.', 'info');
      return;
    }
    onCreateProject?.(trimmed);
    setActiveProjectName(trimmed);
    setInlineNewProjectName('');
    setShowInlineNewProject(false);
    addToast(`Projet « ${trimmed} » créé et sélectionné !`, 'success');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;

    const f = await materializeFileSafely(rawFile);
    setFile(f);
    const isVid = f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(f.name);
    setIsVideo(isVid);
    setMediaSpeechProfile(null);
    // When importing an audio track (e.g. instrumental/song), keep its mix level audible by default
    if (!isVid) {
      setSubtitleOnlyFromVideo(false);
      if (originalAudioVolume <= 0.25) {
        setOriginalAudioVolume(0.9);
      }
    } else if (subtitleOnlyFromVideo) {
      setOriginalAudioVolume(1.0);
    } else if (originalAudioVolume >= 0.85) {
      setOriginalAudioVolume(0.15);
    }

    if (fileUrl) URL.revokeObjectURL(fileUrl);
    if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);

    const newUrl = URL.createObjectURL(f);
    setFileUrl(newUrl);
    setCurrentTime(0);
    setIsPlaying(false);
    setExportedVideoUrl(null);
    setExportedVideoBlob(null);
    addToast(`Fichier ${isVid ? 'vidéo' : 'audio'} prêt pour le montage`, 'info');
  };

  const handleLoadProjectAudioAsSource = async (audItem: { id: number; name: string; data: string }) => {
    try {
      const { buffer, mimeType } = await readSourceUrlToArrayBuffer(audItem.data);
      const mime = mimeType || 'audio/wav';
      const blob = new Blob([buffer], { type: mime });
      const ext = mime.includes('mpeg') || mime.includes('mp3') ? '.mp3' : mime.includes('mp4') || mime.includes('m4a') ? '.m4a' : '.wav';
      const loadedFile = new File([blob], `${audItem.name}${ext}`, { type: mime });
      setFile(loadedFile);
      setIsVideo(false);
      if (originalAudioVolume <= 0.25) {
        setOriginalAudioVolume(0.9);
      }
      if (fileUrl) URL.revokeObjectURL(fileUrl);
      setFileUrl(URL.createObjectURL(loadedFile));
      setCurrentTime(0);
      setIsPlaying(false);
      setExportedVideoUrl(null);
      setExportedVideoBlob(null);
      addToast(`Morceau "${audItem.name}" chargé comme piste source !`, 'success');
    } catch {
      addToast('Impossible de charger cet audio du projet.', 'error');
    }
  };

  const getGalleryInsertionIndices = (
    list: Array<{ id: string; type: 'image' | 'video'; url: string; blob: Blob; name: string }>
  ) => {
    if (list.length === 0) {
      return { insertListIdx: 0, insertImgIdx: 0 };
    }
    let selectedListIdx = selectedVisualId
      ? list.findIndex((it) => it.id === selectedVisualId)
      : -1;
    if (selectedListIdx < 0 && coverImageUrl) {
      selectedListIdx = list.findIndex((it) => it.type === 'image' && it.url === coverImageUrl);
    }
    if (selectedListIdx < 0 && fileUrl) {
      selectedListIdx = list.findIndex((it) => it.type === 'video' && it.url === fileUrl);
    }
    if (selectedListIdx < 0) {
      const firstImgIdx = list.findIndex((it) => it.type === 'image');
      selectedListIdx = firstImgIdx >= 0 ? firstImgIdx : list.length - 1;
    }
    const insertListIdx = Math.min(list.length, selectedListIdx + 1);
    const insertImgIdx = list.slice(0, insertListIdx).filter((it) => it.type === 'image').length;
    return { insertListIdx, insertImgIdx };
  };

  const insertGalleryItemsAfterSelected = (
    itemsToInsert: Array<{ id: string; type: 'image' | 'video'; url: string; blob: Blob; name: string }>
  ) => {
    if (itemsToInsert.length === 0) return;
    const { insertListIdx, insertImgIdx } = getGalleryInsertionIndices(visualGallery);
    const nextList = [...visualGallery];
    nextList.splice(insertListIdx, 0, ...itemsToInsert);
    setVisualGallery(nextList);

    const addedImgsCount = itemsToInsert.filter((g) => g.type === 'image').length;
    if (addedImgsCount > 0) {
      const nextDurations = insertSlideRecordIndices(perSlideDurations, insertImgIdx, addedImgsCount);
      const nextTransitions = insertSlideRecordIndices(perPairTransitions, insertImgIdx, addedImgsCount);
      const nextStartTimes = insertSlideRecordIndices(perSlideStartTimes, insertImgIdx, addedImgsCount);
      setPerSlideDurations(nextDurations);
      setPerPairTransitions(nextTransitions);
      setPerSlideStartTimes(nextStartTimes);
      saveSubtitleAndVisualSettings({
        perSlideDurations: nextDurations,
        perPairTransitions: nextTransitions,
        perSlideStartTimes: nextStartTimes,
      });
    }
  };

  const handleSelectGalleryVisual = (item: {
    id: string;
    type: 'image' | 'video';
    url: string;
    blob: Blob;
    name: string;
  }) => {
    setSelectedVisualId(item.id);
    if (item.type === 'video') {
      const vidFile =
        item.blob instanceof File
          ? item.blob
          : new File([item.blob], item.name, { type: item.blob.type || 'video/mp4' });
      setFile(vidFile);
      setIsVideo(true);
      setFileUrl(item.url);
      setCurrentTime(0);
      setIsPlaying(false);
      setCoverImageLabel(item.name);
      addToast(`Vidéo « ${item.name} » sélectionnée !`, 'info');
    } else {
      setCoverImageUrl(item.url);
      setCoverImageBlob(item.blob);
      setCoverImageLabel(item.name);
      addToast(`Image « ${item.name} » sélectionnée !`, 'info');
    }
    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
      setExportedVideoBlob(null);
    }
  };

  const handleDuplicateGalleryVisual = (
    targetItem: { id: string; type: 'image' | 'video'; url: string; blob: Blob; name: string },
    ev?: React.MouseEvent
  ) => {
    ev?.stopPropagation();
    const sourceListIdx = visualGallery.findIndex((it) => it.id === targetItem.id);
    if (sourceListIdx < 0) return;

    const cleanBase =
      targetItem.name.replace(/\s*\(copie(?:\s+\d+)?\)$/i, '').trim() || 'Image';
    const dupItem = {
      ...targetItem,
      id: `dup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${cleanBase} (copie)`,
    };

    const nextList = [...visualGallery];
    nextList.splice(sourceListIdx + 1, 0, dupItem);
    setVisualGallery(nextList);

    if (targetItem.type === 'image') {
      const imgsOnly = visualGallery.filter((g) => g.type === 'image');
      const sourceImgIdx = imgsOnly.findIndex((g) => g.id === targetItem.id);
      if (sourceImgIdx >= 0) {
        const nextDurations = duplicateSlideRecordIndex(perSlideDurations, sourceImgIdx, true);
        const nextTransitions = insertSlideRecordIndices(perPairTransitions, sourceImgIdx + 1, 1);
        const nextStartTimes = duplicateSlideRecordIndex(perSlideStartTimes, sourceImgIdx, false);
        setPerSlideDurations(nextDurations);
        setPerPairTransitions(nextTransitions);
        setPerSlideStartTimes(nextStartTimes);
        saveSubtitleAndVisualSettings({
          perSlideDurations: nextDurations,
          perPairTransitions: nextTransitions,
          perSlideStartTimes: nextStartTimes,
        });
      }
      setSelectedVisualId(dupItem.id);
      setCoverImageUrl(dupItem.url);
      setCoverImageBlob(dupItem.blob);
      setCoverImageLabel(dupItem.name);
      addToast(
        `Image « ${targetItem.name} » dupliquée${sourceImgIdx >= 0 ? ` en #${sourceImgIdx + 2}` : ''} !`,
        'success'
      );
    } else {
      setSelectedVisualId(dupItem.id);
      addToast(`Visuel « ${targetItem.name} » dupliqué !`, 'success');
    }

    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
      setExportedVideoBlob(null);
    }
  };

  const handleMoveGalleryVisual = (index: number, direction: -1 | 1, ev: React.MouseEvent) => {
    ev.stopPropagation();
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= visualGallery.length) return;
    const itemA = visualGallery[index];
    const itemB = visualGallery[targetIdx];
    if (itemA?.type === 'image' && itemB?.type === 'image') {
      const imgsOnly = visualGallery.filter((g) => g.type === 'image');
      const imgIdxA = imgsOnly.findIndex((g) => g.id === itemA.id);
      const imgIdxB = imgsOnly.findIndex((g) => g.id === itemB.id);
      if (imgIdxA >= 0 && imgIdxB >= 0) {
        const nextDurations = swapSlideRecordIndices(perSlideDurations, imgIdxA, imgIdxB);
        setPerSlideDurations(nextDurations);
        saveSubtitleAndVisualSettings({ perSlideDurations: nextDurations });
      }
    }
    setVisualGallery((prev) => {
      const tIdx = index + direction;
      if (tIdx < 0 || tIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(tIdx, 0, moved);
      return next;
    });
  };

  const handleUploadCoverImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (rawFiles.length === 0) return;

    const newGalleryItems: Array<{
      id: string;
      type: 'image' | 'video';
      url: string;
      blob: Blob;
      name: string;
    }> = [];

    for (let idx = 0; idx < rawFiles.length; idx++) {
      const raw = rawFiles[idx];
      const isImg = raw.type.startsWith('image/');
      const isVid = raw.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(raw.name);
      if (!isImg && !isVid) continue;
      const f = await materializeFileSafely(raw);
      const objUrl = URL.createObjectURL(f);
      newGalleryItems.push({
        id: `vis_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        type: isVid ? 'video' : 'image',
        url: objUrl,
        blob: f,
        name: f.name,
      });
    }

    if (newGalleryItems.length === 0) {
      addToast('Veuillez sélectionner une ou plusieurs images/vidéos valides.', 'error');
      return;
    }

    insertGalleryItemsAfterSelected(newGalleryItems);

    const firstImage = newGalleryItems.find((item) => item.type === 'image');
    const firstItem = firstImage || newGalleryItems[0];
    setSelectedVisualId(firstItem.id);
    if (firstItem.type === 'image') {
      setCoverImageUrl(firstItem.url);
      setCoverImageBlob(firstItem.blob);
      setCoverImageLabel(firstItem.name);
    } else {
      const vidFile = firstItem.blob as File;
      setFile(vidFile);
      setIsVideo(true);
      setFileUrl(firstItem.url);
      setCurrentTime(0);
      setIsPlaying(false);
    }

    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
      setExportedVideoBlob(null);
    }

    if (newGalleryItems.length === 1) {
      addToast(`Visuel « ${firstItem.name} » chargé !`, 'success');
    } else {
      addToast(`${newGalleryItems.length} visuels importés depuis votre téléphone !`, 'success');
    }
  };

  const handleGenerateCoverArtwork = () => {
    setIsGeneratingCoverImage(true);
    try {
      const w = videoAspectFormat === '9:16' ? 720 : videoAspectFormat === '1:1' ? 1080 : 1280;
      const h = videoAspectFormat === '9:16' ? 1280 : videoAspectFormat === '1:1' ? 1080 : 720;
      const titleSeed = file?.name?.replace(/\.[^/.]+$/, '') || activeProjectName || 'VoxArt';
      const promptSeed = coverImagePrompt.trim() || rawText.slice(0, 120) || 'RidiaLArt Studio';
      const dataUrl = generateCoverArtworkDataUrl(titleSeed, promptSeed, w, h);
      const blob = dataUrlToBlob(dataUrl);
      const label = `Visuel RidiaLArt (${videoAspectFormat})`;
      const newGenItem = {
        id: `gen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'image' as const,
        url: dataUrl,
        blob,
        name: label,
      };
      insertGalleryItemsAfterSelected([newGenItem]);
      setSelectedVisualId(newGenItem.id);
      setCoverImageUrl(dataUrl);
      setCoverImageBlob(blob);
      setCoverImageLabel(label);
      if (exportedVideoUrl) {
        URL.revokeObjectURL(exportedVideoUrl);
        setExportedVideoUrl(null);
        setExportedVideoBlob(null);
      }
      addToast(`Visuel artistique généré (${videoAspectFormat}) !`, 'success');
    } catch {
      addToast('Erreur lors de la génération du visuel.', 'error');
    } finally {
      setIsGeneratingCoverImage(false);
    }
  };

  // Transcribe either the primary video/audio file OR the posed voiceover audio
  const handleTranscribeMediaBlob = async (sourceBlob: Blob, sourceName: string, mode: 'media' | 'voiceover') => {
    if (mode === 'media') setIsLoading(true);
    else setIsTranscribingVoiceover(true);

    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();

    try {
      const prepared = await prepareAudioBlobForTranscription(sourceBlob, sourceName);
      const profilePromise = analyzeVoiceSpeechEnvelope(prepared.blob)
        .then((prof) => {
          if (prof) {
            if (mode === 'media') setMediaSpeechProfile(prof);
            else setVoiceSpeechProfile(prof);
          }
          return prof;
        })
        .catch(() => null);

      const knownProfile = await profilePromise;
      const knownDur =
        knownProfile?.durationSec ||
        (mode === 'media' ? duration : voiceoverDuration) ||
        0;

      const formData = new FormData();
      formData.append('file', prepared.blob, prepared.filename);
      if (knownDur > 0) formData.append('durationSec', knownDur.toFixed(2));
      if (effectiveKey) formData.append('apiKey', effectiveKey);

      const response = await authFetch('/api/transcribe', {
        method: 'POST',
        body: formData
      }, effectiveKey);

      if (!response.ok) {
        const errorData = await safeJsonResponse<any>(response, 'de la transcription').catch((e) => ({ error: e?.message }));
        throw new Error(errorData.error || 'Échec de la transcription');
      }

      const data = await safeJsonResponse<any>(response, 'de la transcription');
      const transcriptionText: string = data.transcription || '';

      let extractedRaw = '';
      let srtPart = '';

      if (transcriptionText.includes('### SRT ###')) {
        const parts = transcriptionText.split('### SRT ###');
        extractedRaw = parts[0].replace('[TRANSCRIPTION_BRUTE]', '').trim();
        srtPart = parts[1].trim();
      } else {
        extractedRaw = transcriptionText.replace('[TRANSCRIPTION_BRUTE]', '').trim();
        srtPart = transcriptionText;
      }

      setRawText(extractedRaw);
      let parsedSegments = parseSRT(srtPart);
      // If transcribing voiceover with a start delay, shift SRT timestamps by voiceDelaySeconds
      if (mode === 'voiceover' && voiceDelaySeconds > 0 && parsedSegments.length > 0) {
        parsedSegments = parsedSegments.map((s) => ({
          ...s,
          start: s.start + voiceDelaySeconds,
          end: s.end + voiceDelaySeconds,
        }));
      }
      if (parsedSegments.length === 0 && extractedRaw.trim()) {
        const speechProfile = await profilePromise;
        const baseDur = speechProfile?.durationSec || (mode === 'media' ? duration : voiceoverDuration) || 0;
        const baseDelay = mode === 'voiceover' ? voiceDelaySeconds : 0;
        const { segments: autoSegs } = buildVoiceSynchronizedSRT(
          extractedRaw,
          baseDur,
          baseDelay + syncOffsetSec,
          speechProfile
        );
        if (autoSegs.length > 0) {
          parsedSegments = autoSegs;
        }
      }
      setSegments(parsedSegments);

      const newItem: HistoryItem = {
        id: Date.now().toString(),
        name: sourceName,
        type: mode === 'media' && isVideo ? 'video' : 'audio',
        transcription: extractedRaw,
        srtContent: srtPart,
        date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      };

      setHistory(prev => [newItem, ...prev]);
      addToast(`Extraction réussie (${parsedSegments.length} sous-titres synchronisés)`, 'success');
    } catch (err: any) {
      console.error(err);
      addToast(err?.message || 'Erreur lors de la transcription', 'error');
    } finally {
      if (mode === 'media') setIsLoading(false);
      else setIsTranscribingVoiceover(false);
    }
  };

  const handleTranscribe = async () => {
    if (!file) return;
    await handleTranscribeMediaBlob(file, file.name, 'media');
  };

  const activateSubtitleOnlyFromVideo = async (autoExtract = true) => {
    setSubtitleOnlyFromVideo(true);
    setOriginalAudioVolume(1.0);
    setBurnSubtitlesInExport(true);
    if (mediaRef.current) {
      mediaRef.current.volume = 1.0;
    }
    if (voiceoverAudioRef.current && !voiceoverAudioRef.current.paused) {
      voiceoverAudioRef.current.pause();
    }
    if (autoExtract && file && !isLoading) {
      await handleTranscribeMediaBlob(file, file.name, 'media');
    } else {
      addToast("Mode Sous-titres seuls activé : la voix d'origine de la vidéo est conservée à 100%.", 'success');
    }
  };

  // Build voice-speed-synchronized SRT segments from project text (using acoustic speech envelope when available)
  const buildVoiceSynchronizedSRT = (
    scriptSource: string,
    measuredVoiceDurationSec: number,
    delaySec: number,
    speechProfileOverride?: VoiceSpeechProfile | null
  ): { segments: Segment[]; metrics: VoiceSyncMetrics | null } => {
    const cleanScript = cleanTextForSpeech(stripLibraryMetadataHeader(scriptSource));
    if (!cleanScript.trim()) return { segments: [], metrics: null };

    // Split cleanly by sentences/clauses, preserving punctuation pause cues
    const rawChunks = cleanScript
      .replace(/\r\n/g, '\n')
      .split(/(?<=[.!?…;:\n])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const subtitleChunks: string[] = [];
    const targetChunkLen = Math.max(26, Math.min(86, Math.round(maxCharsPerLine * 1.85)));

    for (const chunk of rawChunks) {
      if (chunk.length <= targetChunkLen) {
        subtitleChunks.push(chunk);
      } else {
        // Prefer splitting on commas before breaking by raw word count
        const commaClauses = chunk.split(/(?<=,)\s+/);
        for (const clause of commaClauses) {
          if (clause.length <= targetChunkLen) {
            subtitleChunks.push(clause);
          } else {
            const words = clause.split(/\s+/);
            let buf = '';
            for (const w of words) {
              if ((buf + ' ' + w).trim().length <= targetChunkLen) {
                buf = buf ? `${buf} ${w}` : w;
              } else {
                if (buf) subtitleChunks.push(buf);
                buf = w;
              }
            }
            if (buf) subtitleChunks.push(buf);
          }
        }
      }
    }

    if (subtitleChunks.length === 0) return { segments: [], metrics: null };

    // Separate spoken articulation weight from post-chunk punctuation pause weight
    const chunkStats = subtitleChunks.map((chunk) => {
      const spokenChars = chunk.replace(/\s+/g, '').length;
      const wordCount = chunk.split(/\s+/).filter(Boolean).length;
      const endsMajorPause = /[.!?…]$/.test(chunk);
      const endsMinorPause = /[,;:]$/.test(chunk);
      const speechWeight = Math.max(3, spokenChars + wordCount * 1.15);
      const pauseWeight = endsMajorPause ? 4.5 : endsMinorPause ? 1.8 : 0.35;
      const weight = Math.max(4, speechWeight + pauseWeight);
      return { chunk, spokenChars, wordCount, speechWeight, pauseWeight, weight };
    });

    const totalWeight = chunkStats.reduce((acc, s) => acc + s.weight, 0);
    const totalSpokenChars = chunkStats.reduce((acc, s) => acc + s.spokenChars, 0);
    const totalWords = chunkStats.reduce((acc, s) => acc + s.wordCount, 0);

    const activeProfile =
      speechProfileOverride !== undefined ? speechProfileOverride : voiceSpeechProfile;
    const hasMeasuredVoice = measuredVoiceDurationSec > 0.3 || Boolean(activeProfile);

    if (activeProfile && activeProfile.cdf.length > 1) {
      const aligned = alignChunksToVoiceProfile(
        chunkStats.map((s) => ({
          speechWeight: s.speechWeight,
          pauseWeight: s.pauseWeight,
        })),
        activeProfile,
        delaySec
      );
      if (aligned.length === chunkStats.length) {
        const spokenSpan = Math.max(
          0.5,
          activeProfile.speechEndSec - activeProfile.speechStartSec
        );
        const charsPerSec = totalSpokenChars / spokenSpan;
        const wordsPerSec = totalWords / spokenSpan;
        return {
          segments: chunkStats.map((stat, idx) => ({
            start: aligned[idx].start,
            end: aligned[idx].end,
            text: formatSegmentText(stat.chunk, maxCharsPerLine),
          })),
          metrics: {
            charsPerSec,
            wordsPerSec,
            wpm: Math.round(wordsPerSec * 60),
            durationSec: activeProfile.durationSec,
            source: 'voice',
          },
        };
      }
    }

    // Base natural reading rate ~13.8 non-space chars/sec (adjusted by user pace multiplier if no voice yet)
    const estimatedSpan = Math.max(
      subtitleChunks.length * Math.min(1.4, minSubtitleDuration),
      totalWeight / (13.8 * Math.max(0.65, Math.min(1.75, speechPaceMultiplier)))
    );

    const totalSpan = hasMeasuredVoice ? measuredVoiceDurationSec : estimatedSpan;
    const interGap = subtitleChunks.length > 1 ? 0.04 : 0;
    const totalGapTime = interGap * Math.max(0, subtitleChunks.length - 1);
    const usableSpeechSpan = Math.max(subtitleChunks.length * 0.55, totalSpan - totalGapTime);

    // Proportional distribution with readable floor normalized to preserve exact voice span
    const rawDurations = chunkStats.map((s) =>
      Math.max(0.55, (s.weight / (totalWeight || 1)) * usableSpeechSpan)
    );
    const rawSum = rawDurations.reduce((a, b) => a + b, 0);
    const scaleFactor = rawSum > 0 ? usableSpeechSpan / rawSum : 1;

    let cursor = Math.max(0, delaySec);
    const generated: Segment[] = chunkStats.map((stat, idx) => {
      const segDur = Math.max(0.45, rawDurations[idx] * scaleFactor);
      const start = Number(cursor.toFixed(2));
      const end = Number((cursor + segDur).toFixed(2));
      cursor = end + interGap;

      return {
        start,
        end: Math.max(start + 0.45, end),
        text: formatSegmentText(stat.chunk, maxCharsPerLine),
      };
    });

    const charsPerSec = totalSpan > 0 ? totalSpokenChars / totalSpan : 0;
    const wordsPerSec = totalSpan > 0 ? totalWords / totalSpan : 0;

    return {
      segments: generated,
      metrics: {
        charsPerSec,
        wordsPerSec,
        wpm: Math.round(wordsPerSec * 60),
        durationSec: totalSpan,
        source: hasMeasuredVoice ? 'voice' : 'estimated',
      },
    };
  };

  // Generate timed SRT segments from project text synchronized with generated voice reading speed
  const handleGenerateSubtitlesFromScript = async (overrideVoiceDur?: number, overrideDelay?: number) => {
    const cleanScript = cleanTextForSpeech(stripLibraryMetadataHeader(rawText));
    if (!cleanScript.trim()) {
      addToast('Saisissez ou sélectionnez un texte de projet pour générer le fichier .SRT.', 'info');
      return;
    }

    if (looksLikeSRT(rawText)) {
      const parsed = parseSRT(rawText);
      if (parsed.length > 0) {
        setSegments(parsed);
        addToast(`${parsed.length} sous-titres SRT importés depuis votre texte.`, 'success');
        return;
      }
    }

    const useMediaVoiceEnvelope = Boolean(isVideo && (subtitleOnlyFromVideo || !voiceoverAudioBlob));
    let activeProfile = useMediaVoiceEnvelope ? mediaSpeechProfile : voiceSpeechProfile;
    if (!activeProfile && !useMediaVoiceEnvelope && voiceoverAudioBlob && voiceoverAudioBlob.size > 0) {
      activeProfile = await analyzeVoiceSpeechEnvelope(voiceoverAudioBlob);
      if (activeProfile) setVoiceSpeechProfile(activeProfile);
    }

    const effectiveDur =
      typeof overrideVoiceDur === 'number'
        ? overrideVoiceDur
        : activeProfile?.durationSec || (useMediaVoiceEnvelope ? duration : voiceoverDuration);
    const effectiveDelay =
      (useMediaVoiceEnvelope ? 0 : typeof overrideDelay === 'number' ? overrideDelay : voiceDelaySeconds) +
      syncOffsetSec;
    const { segments: generated, metrics } = buildVoiceSynchronizedSRT(
      rawText,
      effectiveDur,
      effectiveDelay,
      activeProfile
    );

    if (generated.length === 0) return;

    setSegments(generated);
    setLastVoiceSyncMetrics(metrics);

    if (metrics?.source === 'voice') {
      addToast(
        `${generated.length} sous-titres .SRT synchronisés sur la voix (${metrics.charsPerSec.toFixed(1)} car./s · ${metrics.wpm} mots/min sur ${metrics.durationSec.toFixed(1)}s) !`,
        'success'
      );
    } else {
      addToast(
        `${generated.length} sous-titres .SRT générés à vitesse ${speechPaceMultiplier.toFixed(2)}× (${metrics?.wpm || 140} mots/min).`,
        'success'
      );
    }
  };

  // Generate synthetic voiceover (supports both preset Gemini voices AND user CustomVoiceProfiles)
  const handleGenerateVoiceover = async (overrideText?: string, overrideLanguage?: string) => {
    const sourceText =
      typeof overrideText === 'string'
        ? overrideText
        : rawText.trim() || segments.map(s => s.text).join(' ').trim();
    const textToSpeak = cleanTextForSpeech(sourceText);
    const activeLang =
      typeof overrideLanguage === 'string' && overrideLanguage.trim()
        ? overrideLanguage.trim()
        : voiceoverLanguage;
    if (!textToSpeak) {
      addToast('Aucun texte disponible pour synthétiser la voix off.', 'error');
      return;
    }

    setIsGeneratingVoiceover(true);
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    const resolved = resolveVoicePayloadForTTS(
      selectedVoiceName,
      customVoices,
      'gemini-3.8-flash-tts',
      'Masculin',
      activeLang === 'Wolof'
        ? 'voix posée, expressive et incarnée pour narration vidéo avec diction wolof / sénégalaise naturelle'
        : `voix posée, expressive et incarnée pour narration vidéo (${activeLang})`
    );

    try {
      const response = await authFetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToSpeak,
          voiceName: resolved.voiceName,
          model: resolved.model,
          language: activeLang,
          gender: resolved.gender,
          style: resolved.style,
          customVoiceStyle: resolved.customVoiceStyle,
          apiKey: effectiveKey
        })
      }, effectiveKey);

      const data = await safeJsonResponse<any>(response, 'du moteur vocal');
      if (!response.ok || !data.audio || data.fallback) {
        throw new Error(data.error || data.message || 'Erreur lors de la synthèse vocale Gemini');
      }

      const binary = atob(data.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const isRiffWav = bytes.length >= 4 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
      const blob = new Blob([bytes], { type: isRiffWav ? 'audio/wav' : 'audio/mp3' });
      if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
      const newUrl = URL.createObjectURL(blob);

      setVoiceoverAudioBlob(blob);
      setVoiceoverAudioUrl(newUrl);
      setVoiceoverLabel(
        `Voix IA (${resolved.activeCustomProfile?.name || resolved.voiceName} · ${activeLang})`
      );

      if (mediaRef.current && isVideo) {
        mediaRef.current.volume = originalAudioVolume;
      }

      const [measuredDur, speechProfile] = await Promise.all([
        measureAudioBlobDuration(blob),
        analyzeVoiceSpeechEnvelope(blob),
      ]);
      if (measuredDur > 0) {
        setVoiceoverDuration(measuredDur);
      }
      if (speechProfile) {
        setVoiceSpeechProfile(speechProfile);
      }

      // When translating & dubbing, preserve existing translated segment timecodes if caller already provided them
      if (
        !overrideText &&
        autoSyncSrtWithVoice &&
        rawText.trim() &&
        !looksLikeSRT(rawText) &&
        (measuredDur > 0 || speechProfile)
      ) {
        const { segments: synced, metrics } = buildVoiceSynchronizedSRT(
          rawText,
          speechProfile?.durationSec || measuredDur,
          voiceDelaySeconds + syncOffsetSec,
          speechProfile
        );
        if (synced.length > 0) {
          setSegments(synced);
          setLastVoiceSyncMetrics(metrics);
          addToast(
            `Voix off générée (${(speechProfile?.durationSec || measuredDur).toFixed(1)}s) · ${synced.length} sous-titres .SRT synchronisés (${metrics?.charsPerSec.toFixed(1)} car./s) !`,
            'success'
          );
          return;
        }
      }

      addToast(`Voix off (${resolved.activeCustomProfile?.name || resolved.voiceName} · ${activeLang}) générée !`, 'success');
    } catch (err: any) {
      const msg = err?.message || '';
      const isWolofActive = activeLang.toLowerCase().includes('wolof');
      const isSafetyBlocked = msg.toLowerCase().includes('filtre de sécurité') || msg.toLowerCase().includes('prohibited_content');
      if (isSafetyBlocked || isWolofActive) {
        console.warn('Voiceover generation failed:', err);
        addToast(
          msg || 'Échec de la voix off wolof (les navigateurs ne disposent pas de voix wolof locale).',
          'error'
        );
        return;
      }
      console.warn('Voiceover generation warning, using browser speech fallback:', err);
      handleBrowserSpeechFallback(textToSpeak);
      if (msg.includes('Quota') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        addToast('Quota Gemini atteint. Synthèse vocale locale (navigateur) active.', 'info');
      } else {
        addToast('Synthèse vocale locale (navigateur) active.', 'info');
      }
    } finally {
      setIsGeneratingVoiceover(false);
    }
  };

  // Translate subtitle segments (preserving exact timecodes) and optionally generate dubbed AI voiceover
  const handleTranslateContent = async (alsoGenerateVoiceover: boolean) => {
    if (segments.length === 0 && !rawText.trim()) {
      addToast('Extrayez ou saisissez d’abord des sous-titres ou un script à traduire.', 'info');
      return;
    }

    setIsTranslating(true);
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();

    try {
      // Save original version once so user can revert back effortlessly
      if (!originalBeforeTranslation) {
        setOriginalBeforeTranslation({
          rawText,
          segments: segments.map((s) => ({ ...s })),
          language: voiceoverLanguage,
        });
      }

      const response = await authFetch(
        '/api/translate-subtitles',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetLanguage: translationTargetLang,
            segments,
            rawText,
            apiKey: effectiveKey,
          }),
        },
        effectiveKey
      );

      const data = await safeJsonResponse<any>(response, 'de la traduction');
      if (!response.ok) {
        throw new Error(data?.error || 'Échec de la traduction.');
      }

      const translatedText: string = String(data.translatedText || '').trim();
      const translatedSegments: Segment[] = Array.isArray(data.translatedSegments)
        ? data.translatedSegments.map((s: any, idx: number) => ({
            start: Number(s.start ?? segments[idx]?.start ?? 0),
            end: Number(s.end ?? segments[idx]?.end ?? 0),
            text: formatSegmentText(String(s.text || '').replace(/\n+/g, ' ').trim(), maxCharsPerLine),
          }))
        : [];

      if (translatedText) {
        setRawText(translatedText);
      }
      if (translatedSegments.length > 0) {
        setSegments(translatedSegments);
      }
      setVoiceoverLanguage(translationTargetLang);

      if (alsoGenerateVoiceover) {
        if (isVideo && subtitleOnlyFromVideo) {
          setSubtitleOnlyFromVideo(false);
        }
        if (isVideo && originalAudioVolume >= 0.85) {
          setOriginalAudioVolume(0.15);
          if (mediaRef.current) mediaRef.current.volume = 0.15;
        }
        addToast(
          `Traduction en ${translationTargetLang} terminée — génération de la voix off doublée...`,
          'info'
        );
        const textForDub =
          translatedText || translatedSegments.map((s) => s.text.replace(/\n+/g, ' ')).join(' ');
        await handleGenerateVoiceover(textForDub, translationTargetLang);
      } else {
        addToast(
          `Sous-titres traduits en ${translationTargetLang}${translatedSegments.length > 0 ? ` (${translatedSegments.length} segments synchronisés)` : ''} !`,
          'success'
        );
      }
    } catch (err: any) {
      console.error('Translation error:', err);
      addToast(err?.message || 'Erreur lors de la traduction.', 'error');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleRestoreOriginalBeforeTranslation = () => {
    if (!originalBeforeTranslation) return;
    setRawText(originalBeforeTranslation.rawText);
    setSegments(originalBeforeTranslation.segments);
    setVoiceoverLanguage(originalBeforeTranslation.language);
    setOriginalBeforeTranslation(null);
    addToast('Version originale restaurée.', 'info');
  };

  const extractVideoKeyframesInBrowser = async (
    videoFile: File,
    durationHint: number
  ): Promise<{ durationSec: number; frames: Array<{ tSec: number; base64: string }> }> => {
    const objectUrl = URL.createObjectURL(videoFile);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = objectUrl;

    try {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('Délai dépassé lors de la lecture des métadonnées vidéo.')), 7000);
        video.onloadedmetadata = () => {
          window.clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('Format vidéo non décodable localement.'));
        };
      });

      const resolvedDuration =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : durationHint > 0
          ? durationHint
          : 15;
      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 360;
      const scale = Math.min(1, 512 / Math.max(vw, vh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(64, Math.round(vw * scale));
      canvas.height = Math.max(64, Math.round(vh * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas indisponible pour extraire les images clés.');
      }

      const frameCount = Math.max(4, Math.min(14, Math.round(resolvedDuration / 2.5) + 1));
      const frames: Array<{ tSec: number; base64: string }> = [];

      for (let i = 0; i < frameCount; i++) {
        const tSec =
          frameCount === 1
            ? resolvedDuration * 0.2
            : (i / (frameCount - 1)) * Math.max(0.2, resolvedDuration - 0.15);
        const clampedT = Number(Math.max(0, Math.min(Math.max(0, resolvedDuration - 0.05), tSec)).toFixed(2));

        const seekOk = await new Promise<boolean>((resolve) => {
          const timer = window.setTimeout(() => resolve(false), 3000);
          const onSeeked = () => {
            window.clearTimeout(timer);
            video.removeEventListener('seeked', onSeeked);
            resolve(true);
          };
          video.addEventListener('seeked', onSeeked);
          try {
            video.currentTime = clampedT;
          } catch {
            window.clearTimeout(timer);
            video.removeEventListener('seeked', onSeeked);
            resolve(false);
          }
        });

        if (!seekOk && i > 0) continue;
        try {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          const b64 = dataUrl.split(',')[1];
          if (b64 && b64.length > 0) {
            frames.push({ tSec: clampedT, base64: b64 });
          }
        } catch {
          // ignore individual frame failure
        }
      }

      return { durationSec: Number(resolvedDuration.toFixed(2)), frames };
    } finally {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleAnalyzeVideoForScript = async () => {
    if (!file || !isVideo) {
      addToast('Importez d’abord une vidéo à analyser.', 'error');
      return;
    }
    setIsAnalyzingVideoScript(true);
    try {
      const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
      let response: Response;

      // Extract lightweight JPEG keyframes in the browser so even large HD videos (>30MB) never hit HTTP 413
      let extracted: { durationSec: number; frames: Array<{ tSec: number; base64: string }> } | null = null;
      try {
        extracted = await extractVideoKeyframesInBrowser(file, duration);
      } catch (extractErr) {
        console.warn('Browser keyframe extraction failed:', extractErr);
      }

      if (extracted && extracted.frames.length > 0) {
        response = await authFetch(
          '/api/analyze-video-script',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              language: voiceoverLanguage,
              tone: videoScriptTone,
              instructions: videoScriptInstructions.trim() || undefined,
              durationSec: extracted.durationSec,
              frames: extracted.frames,
            }),
          },
          effectiveKey
        );
      } else if (file.size <= 20 * 1024 * 1024) {
        const formData = new FormData();
        formData.append('file', file, file.name || 'video.mp4');
        formData.append('language', voiceoverLanguage);
        formData.append('tone', videoScriptTone);
        if (videoScriptInstructions.trim()) {
          formData.append('instructions', videoScriptInstructions.trim());
        }
        if (duration > 0) {
          formData.append('durationSec', duration.toFixed(2));
        }
        response = await authFetch(
          '/api/analyze-video-script',
          { method: 'POST', body: formData },
          effectiveKey
        );
      } else {
        throw new Error(
          'Impossible d’extraire les images clés de cette vidéo dans le navigateur. Essayez un fichier MP4 standard.'
        );
      }

      const data = await safeJsonResponse<any>(response, 'd’analyse vidéo');
      if (!response.ok) {
        throw new Error(data?.error || 'Erreur lors de l’analyse de la vidéo.');
      }

      const generatedSegments: Segment[] = Array.isArray(data.segments)
        ? data.segments
            .map((s: any) => ({
              start: Number(s.start) || 0,
              end: Number(s.end) || 0,
              text: formatSegmentText(String(s.text || '').replace(/\n+/g, ' ').trim(), maxCharsPerLine),
            }))
            .filter((s: Segment) => s.text.length > 0)
        : [];
      const generatedText = String(data.rawText || generatedSegments.map((s) => s.text).join(' ')).trim();

      if (generatedSegments.length === 0 && !generatedText) {
        throw new Error('Aucun script synchronisé généré pour cette vidéo.');
      }

      setSubtitleOnlyFromVideo(false);
      if (originalAudioVolume >= 0.85) {
        setOriginalAudioVolume(0.15);
        if (mediaRef.current) mediaRef.current.volume = 0.15;
      }
      if (generatedText) setRawText(generatedText);
      if (generatedSegments.length > 0) setSegments(generatedSegments);
      setVideoAnalysisSummary({
        title: String(data.title || 'Script généré'),
        summary: String(data.summary || ''),
        framesAnalyzed: Number(data.framesAnalyzed) || 0,
        durationSec: Number(data.durationSec) || duration,
      });

      if (videoScriptAutoVoiceover && generatedText) {
        addToast(
          `Analyse terminée (${generatedSegments.length} plans) — génération de la voix off IA en ${voiceoverLanguage}...`,
          'info'
        );
        setVoiceoverSourceTab('ai');
        await handleGenerateVoiceover(generatedText, voiceoverLanguage);
      } else {
        addToast(
          `Script synchronisé généré (${generatedSegments.length} segments sur ${Number(data.framesAnalyzed || 0)} plans analysés) !`,
          'success'
        );
      }
    } catch (err: any) {
      console.error('Analyze video script error:', err);
      addToast(err?.message || 'Erreur lors de l’analyse vidéo.', 'error');
    } finally {
      setIsAnalyzingVideoScript(false);
    }
  };

  const handleBrowserSpeechFallback = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      addToast('Synthèse vocale non supportée par ce navigateur.', 'error');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fr-FR';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  };

  // Start / Stop Live Microphone Voiceover Recording
  const stopMicStreamAndMeter = () => {
    if (micTimerRef.current) {
      window.clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (micAnimFrameRef.current) {
      cancelAnimationFrame(micAnimFrameRef.current);
      micAnimFrameRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micAnalyserCtxRef.current) {
      micAnalyserCtxRef.current.close().catch(() => {});
      micAnalyserCtxRef.current = null;
    }
    setMicLevel(0);
  };

  const handleStartMicRecording = async () => {
    setMicPermissionError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicPermissionError("L'enregistrement microphone n'est pas supporté sur ce navigateur ou contexte non sécurisé.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      // Setup live RMS input level meter
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        micAnalyserCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const tickMeter = () => {
          analyser.getByteTimeDomainData(dataArr);
          let sum = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const v = (dataArr[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / dataArr.length);
          setMicLevel(Math.min(100, Math.round(rms * 280)));
          micAnimFrameRef.current = requestAnimationFrame(tickMeter);
        };
        tickMeter();
      }

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const supportedMime = preferredTypes.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      micChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) micChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stopMicStreamAndMeter();
        setIsRecordingMic(false);
        if (syncVideoWhileRecording && mediaRef.current && !mediaRef.current.paused) {
          mediaRef.current.pause();
          if (mediaRef.current) mediaRef.current.muted = false;
        }

        const rawBlob = new Blob(micChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (rawBlob.size < 200) {
          addToast('Enregistrement trop court ou vide.', 'info');
          return;
        }

        setIsProcessingMicRecording(true);
        try {
          let finalBlob: Blob = rawBlob;
          let decodedDuration = 0;
          const AudioCtxDecode = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtxDecode) {
            const decodeCtx = new AudioCtxDecode();
            try {
              const ab = await rawBlob.arrayBuffer();
              const audioBuf = await decodeCtx.decodeAudioData(ab.slice(0));
              decodedDuration = audioBuf.duration || 0;
              finalBlob = audioBufferToWavBlob(audioBuf);
            } catch {
              finalBlob = rawBlob;
            } finally {
              decodeCtx.close().catch(() => {});
            }
          }

          if (decodedDuration <= 0) {
            decodedDuration = await measureAudioBlobDuration(finalBlob);
          }

          if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
          const url = URL.createObjectURL(finalBlob);
          setVoiceoverAudioBlob(finalBlob);
          setVoiceoverAudioUrl(url);
          setVoiceoverLabel(`Voix Micro (${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})`);
          const speechProfile = await analyzeVoiceSpeechEnvelope(finalBlob);
          if (speechProfile) {
            setVoiceSpeechProfile(speechProfile);
          }

          if (decodedDuration > 0 || speechProfile) {
            const resolvedDur = speechProfile?.durationSec || decodedDuration;
            setVoiceoverDuration(resolvedDur);
            if (autoSyncSrtWithVoice && rawText.trim() && !looksLikeSRT(rawText)) {
              const { segments: synced, metrics } = buildVoiceSynchronizedSRT(
                rawText,
                resolvedDur,
                voiceDelaySeconds + syncOffsetSec,
                speechProfile
              );
              if (synced.length > 0) {
                setSegments(synced);
                setLastVoiceSyncMetrics(metrics);
                addToast(`Voix micro enregistrée (${resolvedDur.toFixed(1)}s) et ${synced.length} sous-titres .SRT synchronisés !`, 'success');
                return;
              }
            }
          }
          addToast('Voix off enregistrée au microphone et prête pour le montage !', 'success');
        } finally {
          setIsProcessingMicRecording(false);
        }
      };

      micRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecordingMic(true);
      setRecordingSeconds(0);

      // Sync video playback muted if requested
      if (syncVideoWhileRecording && mediaRef.current) {
        mediaRef.current.muted = true;
        mediaRef.current.currentTime = Math.max(0, voiceDelaySeconds);
        mediaRef.current.play().catch(() => {});
      }

      const startAt = Date.now();
      micTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((Date.now() - startAt) / 1000);
      }, 100);
    } catch (err: any) {
      stopMicStreamAndMeter();
      setIsRecordingMic(false);
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicPermissionError(
          "Autorisation du microphone refusée. Cliquez sur l'icône de cadenas/caméra à côté de l'URL de votre navigateur pour autoriser le micro, puis réessayez."
        );
      } else if (errName === 'NotFoundError') {
        setMicPermissionError('Aucun microphone détecté sur cet appareil.');
      } else {
        setMicPermissionError(err?.message || "Impossible d'accéder au microphone.");
      }
    }
  };

  const handleStopMicRecording = () => {
    if (micRecorderRef.current && micRecorderRef.current.state !== 'inactive') {
      micRecorderRef.current.stop();
    } else {
      stopMicStreamAndMeter();
      setIsRecordingMic(false);
    }
  };

  const handleUploadVoiceoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawUploaded = e.target.files?.[0];
    e.target.value = '';
    if (!rawUploaded) return;
    const uploaded = await materializeFileSafely(rawUploaded);
    const url = URL.createObjectURL(uploaded);
    if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
    setVoiceoverAudioBlob(uploaded);
    setVoiceoverAudioUrl(url);
    setVoiceoverLabel(uploaded.name);

    const [measuredDur, speechProfile] = await Promise.all([
      measureAudioBlobDuration(uploaded),
      analyzeVoiceSpeechEnvelope(uploaded),
    ]);
    if (speechProfile) setVoiceSpeechProfile(speechProfile);
    if (measuredDur > 0 || speechProfile) {
      const resolvedDur = speechProfile?.durationSec || measuredDur;
      setVoiceoverDuration(resolvedDur);
      if (autoSyncSrtWithVoice && rawText.trim() && !looksLikeSRT(rawText)) {
        const { segments: synced, metrics } = buildVoiceSynchronizedSRT(
          rawText,
          resolvedDur,
          voiceDelaySeconds + syncOffsetSec,
          speechProfile
        );
        if (synced.length > 0) {
          setSegments(synced);
          setLastVoiceSyncMetrics(metrics);
          addToast(`Voix "${uploaded.name}" (${resolvedDur.toFixed(1)}s) chargée et ${synced.length} sous-titres .SRT synchronisés !`, 'success');
          return;
        }
      }
    }
    addToast(`Piste de voix off "${uploaded.name}" chargée !`, 'success');
  };

  const handleVoiceoverAssetChange = async (asset: AudioAsset | null) => {
    setVoInputAsset(asset);
    if (!asset) {
      if (voiceoverAudioRef.current) voiceoverAudioRef.current.pause();
      if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
      setVoiceoverAudioBlob(null);
      setVoiceoverAudioUrl(null);
      setVoiceoverLabel('');
      setVoiceoverDuration(0);
      return;
    }

    const url = URL.createObjectURL(asset.blob);
    if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
    setVoiceoverAudioBlob(asset.blob);
    setVoiceoverAudioUrl(url);
    setVoiceoverLabel(asset.filename);

    const speechProfile = await analyzeVoiceSpeechEnvelope(asset.blob);
    if (speechProfile) setVoiceSpeechProfile(speechProfile);
    const resolvedDur = speechProfile?.durationSec || asset.durationSec;
    if (resolvedDur > 0) {
      setVoiceoverDuration(resolvedDur);
      if (autoSyncSrtWithVoice && rawText.trim() && !looksLikeSRT(rawText)) {
        const { segments: synced, metrics } = buildVoiceSynchronizedSRT(
          rawText,
          resolvedDur,
          voiceDelaySeconds + syncOffsetSec,
          speechProfile
        );
        if (synced.length > 0) {
          setSegments(synced);
          setLastVoiceSyncMetrics(metrics);
          addToast(
            `Voix "${asset.filename}" (${resolvedDur.toFixed(1)}s) chargée et ${synced.length} sous-titres .SRT synchronisés !`,
            'success'
          );
          return;
        }
      }
    }
    addToast(`Piste de voix off "${asset.filename}" chargée !`, 'success');
  };

  const handleSaveVoiceoverToProject = async () => {
    if (!voiceoverAudioBlob || !onSaveAssetToProject) {
      addToast('Enregistrez, importez ou générez une voix off d’abord.', 'info');
      return;
    }
    try {
      const targetProject = ensureTargetProjectName();
      const dataUrl = await blobToDataUrl(voiceoverAudioBlob);
      const safeLabel = (voiceoverLabel || `VoixOff_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}`)
        .replace(/\.[^/.]+$/, '');
      onSaveAssetToProject(targetProject, 'audios', safeLabel, dataUrl);
      addToast(`Voix off "${safeLabel}" sauvegardée dans le projet "${targetProject}" !`, 'success');
    } catch {
      addToast('Erreur lors de la sauvegarde de la voix off dans le projet.', 'error');
    }
  };

  const handleSaveSubtitlesToProject = () => {
    if (!onSaveAssetToProject) {
      addToast('Sauvegarde projet indisponible.', 'error');
      return;
    }
    const srt = getCombinedSRTString();
    if (!srt.trim()) {
      addToast('Aucun sous-titre généré à sauvegarder.', 'info');
      return;
    }
    const targetProject = ensureTargetProjectName();
    const baseName = (file?.name || voiceoverLabel || targetProject || 'Sous_titres').replace(/\.[^/.]+$/, '');
    const itemName = `${baseName}_sous_titres.srt`;
    onSaveAssetToProject(targetProject, 'texts', itemName, srt);
    addToast(`Sous-titres "${itemName}" enregistrés dans "${targetProject}" !`, 'success');
  };

  const cleanExportNamePart = (raw?: string | null) =>
    (raw || '')
      .replace(/\.[^/.]+$/, '')
      .replace(/[\\/:*?"<>|]+/g, '_')
      .trim();

  const resolveExportFileBase = () => {
    const custom = cleanExportNamePart(customExportTitle);
    if (custom) return { base: custom, isCustom: true };
    const proj =
      activeProjectName &&
      activeProjectName !== 'Général' &&
      activeProjectName !== 'Doublage_Video'
        ? cleanExportNamePart(activeProjectName)
        : '';
    if (proj) return { base: proj, isCustom: false };
    const voice = cleanExportNamePart(voiceoverLabel);
    if (voice) return { base: voice, isCustom: false };
    const orig = cleanExportNamePart(file?.name);
    if (orig) return { base: orig, isCustom: false };
    return { base: 'Creation_VoxArt', isCustom: false };
  };

  const handleSaveExportedVideoToProject = async () => {
    if (!exportedVideoBlob || !onSaveAssetToProject) return;
    if (exportedVideoBlob.size > 25 * 1024 * 1024) {
      addToast('Vidéo supérieure à 25 Mo : utilisez le téléchargement MP4 direct.', 'info');
      return;
    }
    try {
      const targetProject = ensureTargetProjectName();
      const dataUrl = await blobToDataUrl(exportedVideoBlob);
      const { base, isCustom } = resolveExportFileBase();
      const assetName = isCustom ? base : `${base}_montage`;
      onSaveAssetToProject(targetProject, 'videos', assetName, dataUrl);
      addToast(`Vidéo "${assetName}" sauvegardée dans le projet "${targetProject}" !`, 'success');
    } catch {
      addToast('Erreur lors de la sauvegarde vidéo dans le projet.', 'error');
    }
  };

  const stopStandalonePlayback = () => {
    if (standaloneRafRef.current) {
      cancelAnimationFrame(standaloneRafRef.current);
      standaloneRafRef.current = null;
    }
    if (voiceoverAudioRef.current) voiceoverAudioRef.current.pause();
    if (musicAudioRef.current) musicAudioRef.current.pause();
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (mediaRef.current && fileUrl) {
      if (mediaRef.current.paused) {
        mediaRef.current.volume = Math.max(0, Math.min(1, originalAudioVolume));
        mediaRef.current.play().catch(() => {});
      } else {
        mediaRef.current.pause();
      }
      return;
    }

    // Standalone audio/image preview playback when voiceover, music, or visual gallery is loaded (without primary fileUrl)
    const galleryImgsCount = visualGallery.filter((g) => g.type === 'image').length;
    const hasVisualMedia = galleryImgsCount > 0 || Boolean(coverImageUrl);
    if (!voiceoverAudioUrl && !musicAudioUrl && !hasVisualMedia) {
      addToast('Importez un morceau audio, une voix off ou des visuels pour lancer la lecture.', 'info');
      return;
    }

    if (isPlaying) {
      stopStandalonePlayback();
      return;
    }

    const lastSegEnd = segments.length > 0 ? segments[segments.length - 1].end : 0;
    const baseSpanForSlides = Math.max(
      duration || 0,
      voiceoverDuration > 0 ? voiceDelaySeconds + voiceoverDuration : 0,
      lastSegEnd,
      musicAudioRef.current?.duration || 0,
      5
    );
    const customSlideSpan =
      galleryImgsCount > 0
        ? computeSlideTimelineSlots(
            galleryImgsCount,
            baseSpanForSlides,
            slideDurationSec,
            autoFitSlidesToAudio,
            perSlideDurations,
            perSlideStartTimes
          ).totalSlidesDurationSec
        : 0;
    const targetSpan = Math.max(baseSpanForSlides, customSlideSpan);
    if (duration <= 0) setDuration(targetSpan);

    const startAt = currentTime >= targetSpan - 0.05 ? 0 : currentTime;
    if (startAt !== currentTime) setCurrentTime(startAt);

    setIsPlaying(true);
    standaloneStartClockRef.current = performance.now() - startAt * 1000;
    let lastReportedTime = -1;
    syncAuxiliaryTracksToTime(startAt, true, true);

    const tick = () => {
      const vAudio = voiceoverAudioRef.current;
      let nextTime: number;
      if (vAudio && voiceoverAudioUrl && !vAudio.paused && !vAudio.ended && vAudio.readyState >= 2) {
        nextTime = vAudio.currentTime + voiceDelaySeconds;
        standaloneStartClockRef.current = performance.now() - nextTime * 1000;
      } else {
        nextTime = (performance.now() - standaloneStartClockRef.current) / 1000;
      }
      if (nextTime >= targetSpan) {
        setCurrentTime(0);
        standaloneStartClockRef.current = performance.now();
        stopStandalonePlayback();
        return;
      }
      if (Math.abs(nextTime - lastReportedTime) >= 0.03) {
        lastReportedTime = nextTime;
        setCurrentTime(nextTime);
      }
      syncAuxiliaryTracksToTime(nextTime, true);
      standaloneRafRef.current = requestAnimationFrame(tick);
    };
    standaloneRafRef.current = requestAnimationFrame(tick);
  };

  const handleUpdateSegment = (idx: number, patch: Partial<Segment>) => {
    setSegments(prev => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], ...patch };
      return updated;
    });
  };

  const handleShiftAllSegments = (deltaSec: number) => {
    if (segments.length === 0) return;
    setSegments((prev) =>
      prev.map((seg) => {
        const nextStart = Math.max(0, Number((seg.start + deltaSec).toFixed(2)));
        const nextEnd = Math.max(nextStart + 0.5, Number((seg.end + deltaSec).toFixed(2)));
        return { ...seg, start: nextStart, end: nextEnd };
      })
    );
    addToast(`Tous les sous-titres décalés de ${deltaSec > 0 ? '+' : ''}${deltaSec.toFixed(1)}s.`, 'info');
  };

  const handleAddSegment = () => {
    const start = Number(Math.max(0, currentTime).toFixed(2));
    const end = Number((start + Math.max(1.5, minSubtitleDuration)).toFixed(2));
    setSegments((prev) => {
      const next = [...prev, { start, end, text: 'Nouveau sous-titre' }].sort((a, b) => a.start - b.start);
      return next;
    });
  };

  const handleDeleteSegment = (idx: number) => {
    setSegments((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSelectMusicTrack = async (trackId: string) => {
    setSelectedMusicId(trackId);
    if (trackId === '__NONE__') {
      if (musicAudioRef.current) musicAudioRef.current.pause();
      if (musicAudioUrl && !activeBackingTrack?.url) {
        URL.revokeObjectURL(musicAudioUrl);
      }
      setMusicAudioUrl(null);
      setMusicAudioBlob(null);
      setCustomMusicName(null);
      addToast('Fond sonore désactivé.', 'info');
      return;
    }

    if (trackId === '__CUSTOM__') {
      customMusicInputRef.current?.click();
      return;
    }

    if (trackId === '__ACTIVE__') {
      if (activeBackingTrack?.url) {
        setMusicAudioUrl(activeBackingTrack.url);
        setCustomMusicName(activeBackingTrack.title || 'Fond actif du Studio');
        try {
          const { buffer, mimeType } = await readSourceUrlToArrayBuffer(activeBackingTrack.url);
          const b = new Blob([buffer], { type: mimeType || 'audio/wav' });
          setMusicAudioBlob(b);
          addToast(`Fond sonore "${activeBackingTrack.title}" associé à la vidéo !`, 'success');
        } catch (e) {
          console.warn('Could not fetch active backing track blob:', e);
        }
      } else {
        addToast('Aucun fond sonore actif trouvé dans le Studio Vocal.', 'info');
        setSelectedMusicId('__NONE__');
      }
      return;
    }

    if (trackId.startsWith('proj:::') && activeProjectData) {
      const audioIdStr = trackId.replace('proj:::', '');
      const item = projectAudios.find((a) => String(a.id) === audioIdStr);
      if (item) {
        try {
          const { buffer, mimeType } = await readSourceUrlToArrayBuffer(item.data);
          const b = new Blob([buffer], { type: mimeType || 'audio/wav' });
          setMusicAudioBlob(b);
          setMusicAudioUrl(URL.createObjectURL(b));
          setCustomMusicName(item.name);
          addToast(`Fond sonore "${item.name}" chargé depuis le projet !`, 'success');
        } catch {
          addToast('Erreur lors du chargement du fond sonore du projet.', 'error');
        }
      }
      return;
    }

    // Traditional rhythm presets from AfricanAudioEngine
    const preset = (TRADITIONAL_RHYTHM_PRESETS as any)[trackId];
    if (preset) {
      try {
        setIsPreparingMusic(true);
        addToast(`Préparation du rythme "${preset.name || trackId}"...`, 'info');
        const blob = await renderCompositionToWav(preset);
        const url = URL.createObjectURL(blob);
        setMusicAudioBlob(blob);
        setMusicAudioUrl(url);
        setCustomMusicName(preset.name);
        addToast(`Rythme "${preset.name}" prêt !`, 'success');
      } catch (e) {
        console.warn('Error rendering rhythm preset:', e);
        addToast('Erreur lors de la génération du fond sonore', 'error');
      } finally {
        setIsPreparingMusic(false);
      }
    }
  };

  const handleCustomMusicUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawMusic = e.target.files?.[0];
    e.target.value = '';
    if (!rawMusic) return;
    const musicF = await materializeFileSafely(rawMusic);
    const url = URL.createObjectURL(musicF);
    setMusicAudioBlob(musicF);
    setMusicAudioUrl(url);
    setSelectedMusicId('__CUSTOM__');
    setCustomMusicName(musicF.name);
    addToast(`Musique "${musicF.name}" chargée !`, 'success');
  };

  const handleBgMusicAssetChange = (asset: AudioAsset | null) => {
    setBgMusicInputAsset(asset);
    if (!asset) {
      if (musicAudioRef.current) musicAudioRef.current.pause();
      if (musicAudioUrl && !activeBackingTrack?.url) {
        URL.revokeObjectURL(musicAudioUrl);
      }
      setSelectedMusicId('__NONE__');
      setMusicAudioBlob(null);
      setMusicAudioUrl(null);
      setCustomMusicName(null);
      return;
    }
    const url = URL.createObjectURL(asset.blob);
    setMusicAudioBlob(asset.blob);
    setMusicAudioUrl(url);
    setSelectedMusicId('__CUSTOM__');
    setCustomMusicName(asset.filename);
    addToast(`Musique "${asset.filename}" définie comme fond sonore !`, 'success');
  };

  const targetTrackDurationSec = duration > 1.5 ? duration : musicDuration;

  const handleAdaptVoiceoverToTrackDuration = async () => {
    if (!voiceoverAudioBlob) {
      addToast("Chargez ou générez d'abord une voix off.", 'info');
      return;
    }
    if (targetTrackDurationSec < 1.5) {
      addToast("Importez d'abord un morceau audio, une musique ou une vidéo dont la durée est connue.", 'info');
      return;
    }
    const desiredVoiceDur = Math.max(1.5, targetTrackDurationSec - Math.max(0, voiceDelaySeconds));
    setIsAdaptingVoiceover(true);
    try {
      const prevDur = voiceoverDuration > 0 ? voiceoverDuration : await measureAudioBlobDuration(voiceoverAudioBlob);
      const res = await adaptAudioDurationToTarget(
        voiceoverAudioBlob,
        desiredVoiceDur,
        prevDur > 0 ? prevDur : undefined
      );

      if (voiceoverAudioUrl?.startsWith('blob:')) URL.revokeObjectURL(voiceoverAudioUrl);
      const nextUrl = URL.createObjectURL(res.blob);
      setVoiceoverAudioBlob(res.blob);
      setVoiceoverAudioUrl(nextUrl);
      setVoiceoverDuration(res.durationSec);

      const adaptedProfile = await analyzeVoiceSpeechEnvelope(res.blob);
      if (adaptedProfile) setVoiceSpeechProfile(adaptedProfile);

      if (rawText.trim()) {
        const { segments: synced, metrics } = buildVoiceSynchronizedSRT(
          rawText,
          adaptedProfile?.durationSec || res.durationSec,
          voiceDelaySeconds + syncOffsetSec,
          adaptedProfile
        );
        if (synced.length > 0) {
          setSegments(synced);
          setLastVoiceSyncMetrics(metrics);
        }
      } else if (prevDur > 0 && segments.length > 0) {
        const scale = res.durationSec / prevDur;
        setSegments((prev) =>
          prev.map((s) => ({
            ...s,
            start: Number((s.start * scale).toFixed(2)),
            end: Number(Math.max(s.start * scale + 0.2, s.end * scale).toFixed(2)),
          }))
        );
      }

      if (res.clamped) {
        addToast(
          `Voix off adaptée au maximum naturel (${res.durationSec.toFixed(1)}s pour un morceau de ${targetTrackDurationSec.toFixed(1)}s) afin de préserver un timbre naturel.`,
          'info'
        );
      } else {
        addToast(
          `Voix off adaptée à la durée du morceau (${res.durationSec.toFixed(1)}s, hauteur préservée) !`,
          'success'
        );
      }
    } catch (err: any) {
      console.error('Voiceover adapt error:', err);
      addToast(err?.message || "Erreur lors de l'adaptation de la durée vocale.", 'error');
    } finally {
      setIsAdaptingVoiceover(false);
    }
  };

  // Render & Export final assembled MP4 video:
  // - If primary file is a video -> /api/export-video (dubbing + mix + hardsub)
  // - Otherwise -> Audio Track + Voiceover + Music + Generated/Imported Image + Burned Subtitles -> /api/compile-slam-video
  const handleExportEditedVideo = async () => {
    const hasCustomMusic = Boolean(musicAudioBlob && selectedMusicId !== '__NONE__');
    const hasAnyAudioOrVideo = Boolean((file && fileUrl) || voiceoverAudioBlob || hasCustomMusic);

    if (!hasAnyAudioOrVideo) {
      addToast("Importez un morceau audio, une vidéo ou une voix off pour créer votre vidéo.", 'error');
      return;
    }

    // Ensure subtitles are freshly aligned to real voice audio if needed
    let exportSegments = segments;
    if (
      rawText.trim() &&
      !looksLikeSRT(rawText) &&
      (exportSegments.length === 0 ||
        (autoSyncSrtWithVoice && voiceoverAudioBlob && lastVoiceSyncMetrics?.source !== 'voice'))
    ) {
      const profile =
        voiceSpeechProfile ||
        (voiceoverAudioBlob ? await analyzeVoiceSpeechEnvelope(voiceoverAudioBlob) : null);
      if (profile && !voiceSpeechProfile) {
        setVoiceSpeechProfile(profile);
      }
      const { segments: autoSegs, metrics } = buildVoiceSynchronizedSRT(
        rawText,
        profile?.durationSec || voiceoverDuration || duration || 0,
        voiceDelaySeconds + syncOffsetSec,
        profile
      );
      if (autoSegs.length > 0) {
        exportSegments = autoSegs;
        setSegments(autoSegs);
        setLastVoiceSyncMetrics(metrics);
      }
    }

    setIsExportingVideo(true);
    setExportProgressMsg(
      isVideo
        ? 'Assemblage vidéo, voix off, musique & sous-titres...'
        : 'Mixage du morceau, de la voix off et préparation visuelle...'
    );

    try {
      const srtString = exportSegments
        .map(
          (seg, idx) =>
            `${idx + 1}\n${secondsToSRT(seg.start)} --> ${secondsToSRT(seg.end)}\n${seg.text}\n`
        )
        .join('\n');

      if (file && isVideo) {
        const safeVideoFile = await materializeFileSafely(file);
        const { base: baseName, isCustom } = resolveExportFileBase();
        const activeVoiceBlob = subtitleOnlyFromVideo ? null : voiceoverAudioBlob;
        let downloadName = isCustom ? `${baseName}.mp4` : `${baseName}_voxart_subtitled.mp4`;

        const compressedVoice = activeVoiceBlob
          ? await compressAudioForVideoUpload(activeVoiceBlob).catch(() => activeVoiceBlob)
          : null;
        const compressedMusic =
          hasCustomMusic && musicAudioBlob
            ? await compressAudioForVideoUpload(musicAudioBlob).catch(() => musicAudioBlob)
            : null;

        const estimatedPayloadBytes =
          safeVideoFile.size + (compressedVoice?.size || 0) + (compressedMusic?.size || 0);
        const MAX_CLOUD_UPLOAD_BYTES = isAndroidApkEnvironment()
          ? 10 * 1024 * 1024
          : 24 * 1024 * 1024;

        let blob: Blob | null = null;
        let serverDownloadUrl: string | null = null;

        if (estimatedPayloadBytes <= MAX_CLOUD_UPLOAD_BYTES) {
          const uploadAbort = new AbortController();
          const uploadTimeout = window.setTimeout(() => uploadAbort.abort(), 35_000);
          try {
            const formData = new FormData();
            formData.append('video', safeVideoFile);

            if (compressedVoice) {
              const ext = compressedVoice.type.includes('wav')
                ? 'wav'
                : compressedVoice.type.includes('webm')
                  ? 'webm'
                  : compressedVoice.type.includes('ogg')
                    ? 'ogg'
                    : compressedVoice.type.includes('mp4') || compressedVoice.type.includes('m4a')
                      ? 'm4a'
                      : 'mp3';
              formData.append('voice', compressedVoice, `voiceover.${ext}`);
              formData.append('voiceDelaySeconds', voiceDelaySeconds.toString());
            }

            if (compressedMusic) {
              const mExt =
                compressedMusic.type.includes('mp3') || compressedMusic.type.includes('mpeg')
                  ? 'mp3'
                  : compressedMusic.type.includes('mp4') || compressedMusic.type.includes('m4a')
                    ? 'm4a'
                    : 'wav';
              formData.append('music', compressedMusic, `music.${mExt}`);
              formData.append('musicVolume', musicVolume.toString());
            }

            formData.append('outputFilename', downloadName);
            formData.append('srtContent', srtString);
            formData.append('burnSubtitles', burnSubtitlesInExport ? 'true' : 'false');
            formData.append('originalAudioVolume', originalAudioVolume.toString());
            formData.append('voiceVolume', voiceVolume.toString());
            formData.append('subtitleStyle', subtitleStyle);
            formData.append('subtitlePosition', subtitlePosition);
            formData.append('subtitleFontSize', subtitleFontSize.toString());
            formData.append('subtitleBgOpacity', subtitleBgOpacity.toString());
            formData.append('subtitleBgTint', subtitleBgTint);
            formData.append('subtitleOutline', subtitleOutline ? 'true' : 'false');
            formData.append('subtitleUppercase', subtitleUppercase ? 'true' : 'false');

            const response = await authFetch('/api/export-video', {
              method: 'POST',
              body: formData,
              signal: uploadAbort.signal,
            });

            if (response.ok) {
              const rawBuffer = await response.arrayBuffer();
              if (rawBuffer.byteLength > 512) {
                blob = new Blob([rawBuffer], { type: 'video/mp4' });
                serverDownloadUrl = response.headers.get('X-Download-Url');
              }
            } else {
              console.warn('Server video export returned non-OK, using local compiler fallback:', response.status);
            }
          } catch (srvErr) {
            console.warn('Server video export fallback triggered (4G / size / timeout):', srvErr);
          } finally {
            window.clearTimeout(uploadTimeout);
          }
        } else {
          addToast(
            `Vidéo volumineuse (${(safeVideoFile.size / (1024 * 1024)).toFixed(1)} Mo) — encodage local sur l'appareil activé pour éviter la coupure réseau.`,
            'info'
          );
        }

        if (!blob) {
          setExportProgressMsg('Encodage vidéo local sur appareil (anti-coupure)...');
          const vidEl = mediaRef.current as HTMLVideoElement | null;
          const nativeW = vidEl?.videoWidth || 0;
          const nativeH = vidEl?.videoHeight || 0;
          let targetW = videoAspectFormat === '9:16' ? 1080 : videoAspectFormat === '1:1' ? 1080 : 1920;
          let targetH = videoAspectFormat === '9:16' ? 1920 : videoAspectFormat === '1:1' ? 1080 : 1080;
          if (nativeW > 0 && nativeH > 0) {
            const maxDim = 1920;
            const scale = Math.min(1, maxDim / Math.max(nativeW, nativeH));
            targetW = Math.max(2, Math.round((nativeW * scale) / 2) * 2);
            targetH = Math.max(2, Math.round((nativeH * scale) / 2) * 2);
          }
          const isVert = targetH > targetW;
          const lastSegEnd = exportSegments.length > 0 ? exportSegments[exportSegments.length - 1].end : 0;
          const totalDur = Math.max(
            duration || vidEl?.duration || 0,
            activeVoiceBlob && voiceoverDuration > 0 ? voiceDelaySeconds + voiceoverDuration : 0,
            lastSegEnd,
            3
          );

          // Mix available audio stems cleanly (ignore video stream if silent)
          const fallbackStems: Array<{ blob: Blob; volume: number; delaySec?: number; loop?: boolean }> = [];
          if (originalAudioVolume > 0) {
            fallbackStems.push({ blob: safeVideoFile, volume: originalAudioVolume, delaySec: 0, loop: false });
          }
          if (activeVoiceBlob && voiceVolume > 0) {
            fallbackStems.push({ blob: activeVoiceBlob, volume: voiceVolume, delaySec: voiceDelaySeconds, loop: false });
          }
          if (hasCustomMusic && musicAudioBlob && musicVolume > 0) {
            fallbackStems.push({ blob: musicAudioBlob, volume: musicVolume, delaySec: 0, loop: true });
          }

          let mixedWav: Blob | null = null;
          let mixedDur = totalDur;
          if (fallbackStems.length > 0) {
            try {
              const res = await mixAudioStemsToWavBlob(fallbackStems, totalDur);
              mixedWav = res.wavBlob;
              mixedDur = res.durationSec;
            } catch {
              // If video has no audio stream, retry without video stem
              const voiceAndMusicOnly = fallbackStems.filter((s) => s.blob !== safeVideoFile);
              if (voiceAndMusicOnly.length > 0) {
                try {
                  const res = await mixAudioStemsToWavBlob(voiceAndMusicOnly, totalDur);
                  mixedWav = res.wavBlob;
                  mixedDur = res.durationSec;
                } catch {
                  mixedWav = null;
                }
              }
            }
          }
          if (!mixedWav) {
            // Generate silent WAV fallback so local compiler muxes video + burned subtitles cleanly
            const silenceSampleRate = 22050;
            const silenceFrames = Math.max(silenceSampleRate, Math.ceil(totalDur * silenceSampleRate));
            const offlineCtx = new OfflineAudioContext(1, silenceFrames, silenceSampleRate);
            const rendered = await offlineCtx.startRendering();
            mixedWav = audioBufferToWavBlob(rendered);
          }

          const resScale = Math.max(0.65, Math.min(1.15, targetW / 1080));
          const baseFontPx =
            subtitleFontSize <= 15
              ? isVert ? 44 : 46
              : subtitleFontSize >= 22
              ? isVert ? 62 : 66
              : isVert ? 52 : 56;
          const fontPx = Math.round(baseFontPx * resScale);
          const measureCanvas = document.createElement('canvas');
          const mCtx = measureCanvas.getContext('2d');
          const maxTextW = targetW - (isVert ? Math.round(targetW * 0.13) : Math.round(targetW * 0.14));
          if (mCtx) mCtx.font = `bold ${fontPx}px sans-serif`;

          const wrappedSegs = burnSubtitlesInExport
            ? exportSegments.map((seg) => {
                const rawLine = subtitleUppercase ? seg.text.toUpperCase() : seg.text;
                return {
                  start: seg.start,
                  end: seg.end,
                  text: (mCtx ? wrapCanvasLines(mCtx, rawLine, maxTextW).join('\n') : rawLine) || rawLine,
                };
              })
            : [];

          const localRes = await compileSlamVideoInBrowser({
            audioBlob: mixedWav,
            bgVideoBlob: safeVideoFile,
            width: targetW,
            height: targetH,
            durationSec: mixedDur,
            subtitleStyle: subtitleStyle === 'classic' ? 'dark_white' : 'gold_slam',
            subtitlePosition,
            subtitleFontPx: fontPx,
            subtitleBgOpacity,
            subtitleBgTint,
            subtitleOutline,
            subtitleUppercase,
            subtitleCornerStyle,
            segments: wrappedSegs,
            onProgress: (pct) => setExportProgressMsg(`Encodage vidéo local (${pct}%)...`),
          });
          blob = localRes.blob;
          downloadName = isCustom
            ? `${baseName}.${localRes.extension}`
            : `${baseName}_voxart_subtitled.${localRes.extension}`;
          serverDownloadUrl = null;
        }

        if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
        const outputUrl = URL.createObjectURL(blob);
        setExportedVideoUrl(outputUrl);
        setExportedVideoBlob(blob);

        const historyEntry: HistoryItem = {
          id: Date.now().toString(),
          name: downloadName,
          type: 'video',
          transcription: rawText || exportSegments.map((s) => s.text).join(' '),
          srtContent: srtString,
          date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        };
        setHistory((prev) => [historyEntry, ...prev]);

        await presentReadyDownload(blob, downloadName, serverDownloadUrl);
        addToast('Vidéo prête à enregistrer sur votre appareil !', 'success');
        return;
      }

      // NON-VIDEO FLOW: Audio Track + Voiceover + Music + Imported/Generated Image + Burned Subtitles -> MP4
      const stems: Array<{ blob: Blob; volume: number; delaySec?: number; loop?: boolean }> = [];
      if (file && !isVideo) {
        stems.push({
          blob: file,
          volume: originalAudioVolume > 0 ? originalAudioVolume : 0.01,
          delaySec: 0,
          loop: false,
        });
      }
      if (voiceoverAudioBlob) {
        stems.push({
          blob: voiceoverAudioBlob,
          volume: voiceVolume > 0 ? voiceVolume : 0.01,
          delaySec: voiceDelaySeconds,
          loop: false,
        });
      }
      if (hasCustomMusic && musicAudioBlob) {
        stems.push({
          blob: musicAudioBlob,
          volume: musicVolume > 0 ? musicVolume : 0.25,
          delaySec: 0,
          loop: stems.length > 0,
        });
      }

      if (stems.length === 0) {
        throw new Error('Ajoutez au moins un morceau audio ou une voix off.');
      }

      const lastSegEnd = exportSegments.length > 0 ? exportSegments[exportSegments.length - 1].end : 0;
      const minDur = Math.max(duration || 0, voiceoverDuration > 0 ? voiceDelaySeconds + voiceoverDuration : 0, lastSegEnd, 3);
      const { wavBlob: mixedWavBlob, durationSec: totalAudioDur } = await mixAudioStemsToWavBlob(stems, minDur);

      setExportProgressMsg('Préparation du visuel & compression audio...');
      const uploadAudioBlob = await compressAudioForVideoUpload(mixedWavBlob);

      const width = videoAspectFormat === '9:16' ? 1080 : videoAspectFormat === '1:1' ? 1080 : 1920;
      const height = videoAspectFormat === '9:16' ? 1920 : videoAspectFormat === '1:1' ? 1080 : 1080;
      const isVertical = videoAspectFormat === '9:16';

      const activeImgSrc =
        coverImageUrl ||
        generateCoverArtworkDataUrl(
          file?.name?.replace(/\.[^/.]+$/, '') || activeProjectName || 'VoxArt',
          coverImagePrompt.trim() || rawText.slice(0, 120) || 'RidiaLArt',
          width,
          height
        );

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D indisponible.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Charger toutes les images de la galerie dans l'ordre exact organisé par l'utilisateur
      const galleryImageUrls = visualGallery
        .filter((item) => item.type === 'image')
        .map((item) => item.url);
      const slideUrlsToLoad =
        galleryImageUrls.length > 0
          ? galleryImageUrls
          : [activeImgSrc];

      const loadedSlides: HTMLImageElement[] = [];
      const rawImgs = await Promise.all(
        slideUrlsToLoad.map(
          (src) =>
            new Promise<HTMLImageElement | null>((resolve) => {
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => resolve(img);
              img.onerror = () => resolve(null);
              img.src = src;
            })
        )
      );
      rawImgs.forEach((im) => {
        if (im) loadedSlides.push(im);
      });

      const bgImg: HTMLImageElement | null = loadedSlides[0] || null;

      if (bgImg) {
        drawImageCover(ctx, bgImg, width, height, 1.0);
        // Subtle scrim so burned subtitles remain readable over any photo
        ctx.fillStyle = 'rgba(10, 10, 18, 0.24)';
        ctx.fillRect(0, 0, width, height);
      } else {
        const g = ctx.createLinearGradient(0, 0, width, height);
        g.addColorStop(0, '#1e1b4b');
        g.addColorStop(0.5, '#181825');
        g.addColorStop(1, '#09090b');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      const fontPx =
        subtitleFontSize <= 15
          ? isVertical ? 44 : 46
          : subtitleFontSize >= 22
          ? isVertical ? 62 : 66
          : isVertical ? 52 : 56;

      ctx.font = `bold ${fontPx}px sans-serif`;
      const maxTextWidth = width - (isVertical ? 140 : 240);
      const wrappedSegments = burnSubtitlesInExport
        ? exportSegments.map((seg) => {
            const rawLine = subtitleUppercase ? seg.text.toUpperCase() : seg.text;
            return {
              start: seg.start,
              end: seg.end,
              text: wrapCanvasLines(ctx, rawLine, maxTextWidth).join('\n') || rawLine,
            };
          })
        : [];

      const backdropBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
      );

      const { base: resolvedBase, isCustom: isCustomAudioExport } = resolveExportFileBase();
      const baseSlug = isCustomAudioExport
        ? resolvedBase
        : `${resolvedBase}_${videoAspectFormat.replace(':', 'x')}_subtitled`;
      let downloadName = `${baseSlug}.mp4`;

      const useClientSlideshow =
        loadedSlides.length >= 2 ||
        (loadedSlides.length === 1 &&
          (transitionStyle === 'zoom' || animationStyle !== 'none' || effectStyle !== 'none'));

      let blob: Blob | null = null;
      let serverDownloadUrl: string | null = null;

      if (!useClientSlideshow) {
        setExportProgressMsg('Encodage vidéo MP4 (H.264/AAC) & sous-titres...');
        const formData = new FormData();
        const audioExt =
          uploadAudioBlob.type.includes('mp3') || uploadAudioBlob.type.includes('mpeg')
            ? 'mp3'
            : uploadAudioBlob.type.includes('mp4') || uploadAudioBlob.type.includes('m4a')
            ? 'm4a'
            : 'wav';
        formData.append('audio', uploadAudioBlob, `dubbing-mix.${audioExt}`);
        if (backdropBlob) {
          formData.append('image', backdropBlob, 'dubbing-cover.jpg');
        }
        formData.append('outputFilename', downloadName);
        formData.append('width', String(width));
        formData.append('height', String(height));
        formData.append('durationSec', String(totalAudioDur));
        formData.append('subtitleStyle', subtitleStyle === 'classic' ? 'dark_white' : 'gold_slam');
        formData.append('subtitlePosition', subtitlePosition);
        formData.append('subtitleFontPx', String(fontPx));
        formData.append('subtitleBgOpacity', String(subtitleBgOpacity));
        formData.append('subtitleBgTint', subtitleBgTint);
        formData.append('subtitleOutline', subtitleOutline ? 'true' : 'false');
        formData.append('subtitleUppercase', subtitleUppercase ? 'true' : 'false');
        formData.append('subtitleCornerStyle', subtitleCornerStyle);
        formData.append('segmentsJson', JSON.stringify(wrappedSegments));

        const abortController = new AbortController();
        const timeoutId = window.setTimeout(() => abortController.abort(), 45_000);
        try {
          const response = await authFetch('/api/compile-slam-video', {
            method: 'POST',
            body: formData,
            signal: abortController.signal,
          });
          if (response.ok) {
            serverDownloadUrl = response.headers.get('X-Download-Url');
            const rawBuffer = await response.arrayBuffer();
            if (rawBuffer.byteLength > 512) {
              blob = new Blob([rawBuffer], { type: 'video/mp4' });
            }
          }
        } catch (srvErr) {
          console.warn('Transcription server video compile fallback triggered:', srvErr);
        } finally {
          window.clearTimeout(timeoutId);
        }
      }

      if (!blob) {
        setExportProgressMsg('Encodage vidéo MP4 avec transitions, animations & effets...');
        const localRes = await compileSlamVideoInBrowser({
          audioBlob: mixedWavBlob,
          backdropCanvas: canvas,
          slides: loadedSlides,
          transitionStyle,
          animationStyle,
          effectStyle,
          effectIntensity,
          perPairTransitions,
          perSlideDurations,
          perSlideStartTimes,
          slideDurationSec,
          autoFitSlidesToAudio,
          width,
          height,
          durationSec: totalAudioDur,
          subtitleStyle: subtitleStyle === 'classic' ? 'dark_white' : 'gold_slam',
          subtitlePosition,
          subtitleFontPx: fontPx,
          subtitleBgOpacity,
          subtitleBgTint,
          subtitleOutline,
          subtitleUppercase,
          subtitleCornerStyle,
          segments: wrappedSegments,
          onProgress: (pct) => setExportProgressMsg(`Encodage vidéo (${pct}%)...`),
        });
        blob = localRes.blob;
        downloadName = `${baseSlug}.${localRes.extension}`;
        serverDownloadUrl = null;
      }

      if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
      const outputUrl = URL.createObjectURL(blob);
      setExportedVideoUrl(outputUrl);
      setExportedVideoBlob(blob);

      const historyEntry: HistoryItem = {
        id: Date.now().toString(),
        name: downloadName,
        type: 'video',
        transcription: rawText || exportSegments.map((s) => s.text).join(' '),
        srtContent: srtString,
        date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      };
      setHistory((prev) => [historyEntry, ...prev]);

      await presentReadyDownload(blob, downloadName, serverDownloadUrl);
      addToast('Vidéo sous-titrée créée et prête à enregistrer !', 'success');
    } catch (err: any) {
      console.error(err);
      addToast(err?.message || "Erreur lors de la création de la vidéo", 'error');
    } finally {
      setIsExportingVideo(false);
      setExportProgressMsg('');
    }
  };

  const exportCurrentAsSRT = () => {
    if (segments.length === 0) return;
    const srt = getCombinedSRTString();
    const blob = new Blob([srt], { type: 'application/x-subrip;charset=utf-8' });
    void triggerSafeDownload(blob, `${(file?.name || 'sous-titres').replace(/\.[^/.]+$/, '')}.srt`);
    addToast('Fichier .SRT téléchargé', 'success');
  };

  const exportCurrentAsVTT = () => {
    if (segments.length === 0) return;
    let vtt = 'WEBVTT\n\n';
    segments.forEach((seg, idx) => {
      vtt += `${idx + 1}\n${secondsToVTT(seg.start)} --> ${secondsToVTT(seg.end)}\n${seg.text}\n\n`;
    });

    const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
    void triggerSafeDownload(blob, `${(file?.name || 'sous-titres').replace(/\.[^/.]+$/, '')}.vtt`);
    addToast('Fichier .VTT WebVTT téléchargé', 'success');
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    addToast('Copié dans le presse-papier !', 'info');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const exportAllAsZip = async () => {
    const zip = new JSZip();
    filteredHistory.forEach(item => {
      const baseName = item.name.replace(/\.[^/.]+$/, '');
      zip.file(`${baseName}.txt`, item.transcription || '');
      if (item.srtContent) {
        zip.file(`${baseName}.srt`, item.srtContent);
      }
    });

    const content = await zip.generateAsync({ type: 'blob' });
    await triggerSafeDownload(content, 'voxart_transcriptions_subtitles.zip');
    addToast('Archive ZIP téléchargée', 'success');
  };

  const activeSegment = segments.find(seg => currentTime >= seg.start && currentTime <= seg.end);

  const filteredHistory = history.filter(item =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.transcription.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const overlayPositionClass =
    subtitlePosition === 'top'
      ? 'top-5'
      : subtitlePosition === 'center'
        ? 'top-1/2 -translate-y-1/2'
        : 'bottom-6';

  const overlayTextSizeClass =
    subtitleFontSize >= 21
      ? 'text-base sm:text-lg'
      : subtitleFontSize <= 15
        ? 'text-xs sm:text-sm'
        : 'text-sm sm:text-base';

  return (
    <div className="space-y-4 text-[#cdd6f4]">
      {/* Éléments audio de pré-écoute cachés */}
      <audio
        ref={voiceoverAudioRef}
        src={voiceoverAudioUrl || undefined}
        preload="auto"
        onLoadedMetadata={() => {
          if (voiceoverAudioRef.current) {
            setVoiceoverDuration(voiceoverAudioRef.current.duration || 0);
          }
        }}
      />
      <audio ref={musicAudioRef} src={musicAudioUrl || undefined} loop preload="auto" />
      <input
        ref={customMusicInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a"
        className="hidden"
        onChange={handleCustomMusicUpload}
      />

      {/* Top navigation tabs */}
      <div className="flex items-center gap-2 bg-[#181825] p-1.5 rounded-xl border border-[#313244]/60 flex-wrap sm:flex-nowrap">
        {onBackToProject && (
          <button
            type="button"
            onClick={onBackToProject}
            className="px-3 py-2 text-xs font-bold text-[#a6e3a1] hover:bg-[#313244] rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Retour au projet</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onSwitchMode('single')}
          className="flex-1 py-2 px-3 text-xs font-bold text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] rounded-lg transition-all whitespace-nowrap cursor-pointer"
        >
          Studio Vocal
        </button>
        <button
          type="button"
          onClick={() => onSwitchMode('workspace')}
          className="flex-1 py-2 px-3 text-xs font-bold text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] rounded-lg transition-all whitespace-nowrap cursor-pointer"
        >
          Agent IA & Scénarios
        </button>
        <button
          type="button"
          className="flex-1 py-2 px-3 text-xs font-bold text-[#89b4fa] bg-[#313244] rounded-lg shadow-sm whitespace-nowrap"
        >
          Montage Vidéo, Voix Off & Sous-titres
        </button>
      </div>

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#313244]">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#181825] rounded-2xl border border-[#89b4fa]/30">
            <Film className="w-6 h-6 text-[#89b4fa]" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Studio Montage : Voix Off, Micro & Sous-titres
            </h2>
            <p className="text-xs text-[#a6adc8]">
              Assemblez vos éléments de projet, enregistrez votre voix au micro, générez vos sous-titres et exportez en MP4 HD.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {lastAutosavedAt && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#181825] border border-[#a6e3a1]/30 rounded-xl text-[11px] text-[#a6e3a1]"
              title="Vos textes, sous-titres, voix off et visuels sont sauvegardés localement en continu."
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Sauvegarde auto · {lastAutosavedAt}</span>
            </div>
          )}

          {(rawText.trim() || segments.length > 0 || file || voiceoverAudioBlob || musicAudioBlob || visualGallery.length > 0) && (
            <button
              type="button"
              onClick={handleResetWorkspaceDraft}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#181825] hover:bg-[#313244] border border-[#313244] rounded-xl text-[11px] font-semibold text-[#a6adc8] hover:text-white transition-colors cursor-pointer"
              title="Effacer le brouillon actuel et démarrer un nouveau montage vierge"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Nouveau</span>
            </button>
          )}

          {activeBackingTrack && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#181825] border border-[#fbbf24]/30 rounded-xl text-xs text-[#fde68a]">
              <Music className="w-3.5 h-3.5 text-[#fbbf24]" />
              <span className="truncate max-w-[160px]">Fond : {activeBackingTrack.title}</span>
            </div>
          )}
        </div>
      </div>

      {/* BARRE PROJET ACTIF : Sélecteur épuré & accès rapide aux médias non-vides */}
      <div className="p-3.5 bg-[#181825] rounded-2xl border border-[#89b4fa]/30 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#89b4fa]">
            <Folder className="w-4 h-4 shrink-0" />
            <span>Projet actif</span>
          </div>

          <div className="flex items-center gap-2">
            {projectNames.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setProjectSearchQuery('');
                  setShowProjectPickerModal(true);
                }}
                aria-label="Choisir le projet actif"
                className="flex-1 sm:flex-initial min-w-0 max-w-[240px] min-h-[38px] px-3 py-1.5 rounded-xl bg-[#11111b] hover:bg-[#1e1e2e] border border-[#45475a] text-xs font-semibold text-[#cdd6f4] flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="truncate">{activeProjectName || 'Choisir un projet'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
              </button>
            )}

            {onCreateProject && (
              <button
                type="button"
                onClick={() => setShowInlineNewProject((prev) => !prev)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouveau</span>
              </button>
            )}
          </div>
        </div>

        {showInlineNewProject && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={inlineNewProjectName}
              onChange={(e) => setInlineNewProjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleConfirmInlineNewProject();
                }
              }}
              placeholder="Nom du projet (ex: Clip_Slam)..."
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#11111b] border border-[#89b4fa]/45 text-xs text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleConfirmInlineNewProject}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#a6e3a1] text-[#11111b] text-xs font-bold cursor-pointer"
            >
              Créer
            </button>
          </div>
        )}

        {activeProjectData && (projectVideos.length + projectAudios.length + projectTexts.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
            {projectVideos.length + projectAudios.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('vid:')) {
                    const v = projectVideos.find((item) => String(item.id) === val.slice(4));
                    if (v) handleLoadProjectVideo(v);
                  } else if (val.startsWith('aud:')) {
                    const a = projectAudios.find((item) => String(item.id) === val.slice(4));
                    if (a) handleLoadProjectAudioAsSource(a);
                  }
                }}
                aria-label="Charger vidéo ou morceau du projet"
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer focus:outline-none focus:border-[#f38ba8]"
              >
                <option value="">Vidéo / Morceau ({projectVideos.length + projectAudios.length})</option>
                {projectVideos.map((v) => (
                  <option key={`vid-${v.id}`} value={`vid:${v.id}`}>
                    {v.name}
                  </option>
                ))}
                {projectAudios.map((a) => (
                  <option key={`aud-${a.id}`} value={`aud:${a.id}`}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}

            {projectTexts.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const t = projectTexts.find((item) => String(item.id) === e.target.value);
                  if (t) handleLoadProjectScript(t);
                }}
                aria-label="Charger un script du projet"
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer focus:outline-none focus:border-[#cba6f7]"
              >
                <option value="">Script / SRT ({projectTexts.length})</option>
                {projectTexts.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}

            {projectAudios.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const a = projectAudios.find((item) => String(item.id) === e.target.value);
                  if (a) {
                    handleSelectVoiceoverFromLibrary(a.data, a.name);
                    setVoiceoverSourceTab('library');
                  }
                }}
                aria-label="Charger une voix off du projet"
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer focus:outline-none focus:border-[#a6e3a1]"
              >
                <option value="">Voix off ({projectAudios.length})</option>
                {projectAudios.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* 1. Média Source & Génération des Sous-titres */}
      <div className="p-4 bg-[#181825] rounded-2xl border border-[#313244] space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <label className="cursor-pointer flex-1 flex items-center justify-center gap-2.5 p-3.5 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-xs font-bold transition-all border border-[#89b4fa]/30 hover:border-[#89b4fa] shadow-sm group">
            <Upload className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-[260px] sm:max-w-none">
              {file ? `${isVideo ? 'Vidéo' : 'Morceau Audio'} : ${file.name}` : 'Importer un morceau audio (.mp3, .wav, .m4a) ou une vidéo (.mp4)'}
            </span>
            <input
              type="file"
              accept="video/*,audio/*,.mp4,.mov,.webm,.mkv,.avi,.mp3,.wav,.m4a"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleTranscribe}
            disabled={!file || isLoading}
            className="min-h-[44px] px-5 py-3 bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] rounded-xl text-xs font-bold transition-all disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Extraction...</span>
              </>
            ) : (
              <>
                <Subtitles className="w-4 h-4" />
                <span>{isVideo ? 'Extraire sous-titres vidéo' : 'Extraire paroles / sous-titres'}</span>
              </>
            )}
          </button>
        </div>

        {/* Sélecteur rapide quand une vidéo est importée : Doublage, Sous-titres seuls OU Analyse IA du script voix off */}
        {isVideo && file && (
          <div className="space-y-2">
            <div className="p-2.5 rounded-xl bg-[#11111b]/80 border border-[#313244] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSubtitleOnlyFromVideo(false);
                    setShowVideoScriptPanel(false);
                    if (originalAudioVolume >= 0.85) setOriginalAudioVolume(0.15);
                    if (mediaRef.current) mediaRef.current.volume = originalAudioVolume >= 0.85 ? 0.15 : originalAudioVolume;
                  }}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                    !subtitleOnlyFromVideo && !showVideoScriptPanel
                      ? 'bg-[#89b4fa]/20 border-[#89b4fa] text-[#89b4fa]'
                      : 'bg-[#181825] border-[#313244] text-[#a6adc8] hover:text-white'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Doubler / Ajouter voix off</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowVideoScriptPanel(false);
                    void activateSubtitleOnlyFromVideo(segments.length === 0);
                  }}
                  disabled={isLoading}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border disabled:opacity-50 ${
                    subtitleOnlyFromVideo
                      ? 'bg-[#a6e3a1]/20 border-[#a6e3a1] text-[#a6e3a1]'
                      : 'bg-[#181825] border-[#313244] text-[#cdd6f4] hover:border-[#a6e3a1]/60'
                  }`}
                >
                  <Subtitles className="w-3.5 h-3.5" />
                  <span>Sous-titres seuls (voix vidéo 100%)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubtitleOnlyFromVideo(false);
                    setShowVideoScriptPanel((prev) => !prev);
                  }}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                    showVideoScriptPanel
                      ? 'bg-[#cba6f7]/20 border-[#cba6f7] text-[#cba6f7]'
                      : 'bg-[#181825] border-[#313244] text-[#cdd6f4] hover:border-[#cba6f7]/60'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Analyser &amp; créer script voix off IA</span>
                </button>
              </div>
              <span className="text-[10px] text-[#a6adc8]">
                {subtitleOnlyFromVideo
                  ? 'Son original à 100% — génère uniquement les sous-titres de votre voix off.'
                  : showVideoScriptPanel
                  ? 'L’IA analyse les plans de la vidéo et écrit un script calé sur la durée.'
                  : 'Vidéo muette ou montée ? Choisissez l’analyse IA ou « Sous-titres seuls ».'}
              </span>
            </div>

            {showVideoScriptPanel && (
              <div className="p-3.5 rounded-xl bg-[#11111b] border border-[#cba6f7]/40 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#a6adc8]">Langue du script :</label>
                    <select
                      value={voiceoverLanguage}
                      onChange={(e) => setVoiceoverLanguage(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-white focus:outline-none focus:border-[#cba6f7] cursor-pointer"
                    >
                      <option value="Français">Français</option>
                      <option value="Wolof">Wolof / Bilingue</option>
                      <option value="English">English</option>
                      <option value="Español">Español</option>
                      <option value="Arabe">Arabe</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#a6adc8]">Ton / Style :</label>
                    <select
                      value={videoScriptTone}
                      onChange={(e) => setVideoScriptTone(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-white focus:outline-none focus:border-[#cba6f7] cursor-pointer"
                    >
                      <option value="Narratif & Cinématographique">Narratif &amp; Cinématographique</option>
                      <option value="Griot & Poétique">Griot &amp; Poétique</option>
                      <option value="Dynamique Réseaux (9:16)">Dynamique Réseaux (9:16)</option>
                      <option value="Documentaire / Pédagogique">Documentaire / Pédagogique</option>
                      <option value="Taasu / Rythmé">Taasu / Rythmé</option>
                      <option value="Publicitaire / Accrocheur">Publicitaire / Accrocheur</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#a6adc8]">
                    Consigne optionnelle (contexte, message clé, marque...) :
                  </label>
                  <input
                    type="text"
                    value={videoScriptInstructions}
                    onChange={(e) => setVideoScriptInstructions(e.target.value)}
                    placeholder="Ex. Présenter le savoir-faire de l'atelier, finir par un appel à l'action..."
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] focus:outline-none focus:border-[#cba6f7]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  <label className="flex items-center gap-2 text-[11px] text-[#cdd6f4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={videoScriptAutoVoiceover}
                      onChange={(e) => setVideoScriptAutoVoiceover(e.target.checked)}
                      className="w-4 h-4 accent-[#cba6f7] cursor-pointer"
                    />
                    <span>Générer aussi la voix off IA directement</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => void handleAnalyzeVideoForScript()}
                    disabled={isAnalyzingVideoScript || isGeneratingVoiceover}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#cba6f7] hover:bg-[#d6bbf9] text-[#11111b] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isAnalyzingVideoScript ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Analyse des plans en cours...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Analyser &amp; générer le script</span>
                      </>
                    )}
                  </button>
                </div>

                {videoAnalysisSummary && (
                  <div className="p-2.5 rounded-lg bg-[#181825] border border-[#a6e3a1]/30 text-[11px] space-y-0.5">
                    <div className="font-semibold text-[#a6e3a1] flex items-center justify-between gap-2">
                      <span>{videoAnalysisSummary.title}</span>
                      <span className="font-mono text-[10px] text-[#a6adc8] tabular-nums">
                        {videoAnalysisSummary.framesAnalyzed} plans · {videoAnalysisSummary.durationSec.toFixed(1)}s
                      </span>
                    </div>
                    {videoAnalysisSummary.summary && (
                      <p className="text-[#cdd6f4]/90">{videoAnalysisSummary.summary}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Options complémentaires de génération de sous-titres */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#313244]/70">
          <div className="text-[11px] text-[#a6adc8] tabular-nums">
            {file
              ? `Taille : ${(file.size / (1024 * 1024)).toFixed(2)} Mo · ${isVideo ? 'Vidéo' : 'Morceau Audio'}`
              : 'Importez un morceau audio ou une vidéo ci-dessus, ou chargez depuis votre projet.'}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {voiceoverAudioBlob && (
              <button
                type="button"
                onClick={() => handleTranscribeMediaBlob(voiceoverAudioBlob, voiceoverLabel || 'voix_off.wav', 'voiceover')}
                disabled={isTranscribingVoiceover}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#11111b] border border-[#a6e3a1]/40 hover:border-[#a6e3a1] text-[#a6e3a1] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isTranscribingVoiceover ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                <span>Transcrire la voix off en sous-titres</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleGenerateSubtitlesFromScript()}
              disabled={!rawText.trim()}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#cba6f7]/15 border border-[#cba6f7]/50 hover:border-[#cba6f7] text-[#cba6f7] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {voiceoverDuration > 0
                  ? 'Générer .SRT synchro voix'
                  : 'Générer .SRT depuis le texte'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 1.5 Visuel / Image pour Création Vidéo (lorsque la source est un morceau audio / voix off) */}
      {!isVideo && (
        <div className="p-4 bg-[#181825] rounded-2xl border border-[#fbbf24]/35 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-[#fbbf24]/15 rounded-xl text-[#fbbf24]">
                <ImageIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-white">
                  Visuel de la Vidéo : Importer une Image ou Générer par IA
                </h3>
                <p className="text-[11px] text-[#a6adc8]">
                  Choisissez l’image de fond et le format de sortie pour assembler votre morceau, voix off et sous-titres en MP4.
                </p>
              </div>
            </div>

            {/* Sélecteur Format Vidéo */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setVideoAspectFormat('9:16')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                  videoAspectFormat === '9:16'
                    ? 'bg-[#fbbf24] text-[#11111b] border-[#fbbf24]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-white'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span>9:16</span>
              </button>
              <button
                type="button"
                onClick={() => setVideoAspectFormat('16:9')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                  videoAspectFormat === '16:9'
                    ? 'bg-[#fbbf24] text-[#11111b] border-[#fbbf24]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-white'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>16:9</span>
              </button>
              <button
                type="button"
                onClick={() => setVideoAspectFormat('1:1')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                  videoAspectFormat === '1:1'
                    ? 'bg-[#fbbf24] text-[#11111b] border-[#fbbf24]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-white'
                }`}
              >
                <SquareIcon className="w-3 h-3" />
                <span>1:1</span>
              </button>
            </div>
          </div>

          <input
            ref={coverImageInputRef}
            type="file"
            multiple
            accept="image/*,video/*,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.mkv"
            className="hidden"
            onChange={handleUploadCoverImage}
          />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => coverImageInputRef.current?.click()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-xs font-bold flex items-center justify-center gap-2 border border-[#89b4fa]/35 cursor-pointer shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>
                {visualGallery.length > 1
                  ? `Importer Médias (${visualGallery.length} prêts)`
                  : coverImageLabel && !coverImageLabel.startsWith('Visuel')
                  ? `Visuel : ${coverImageLabel}`
                  : 'Importer Photos / Vidéos'}
              </span>
            </button>

            <input
              type="text"
              value={coverImagePrompt}
              onChange={(e) => setCoverImagePrompt(e.target.value)}
              placeholder="Ambiance visuelle ou mots-clés pour générer l'image..."
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] focus:outline-none focus:border-[#fbbf24]"
            />

            <button
              type="button"
              onClick={handleGenerateCoverArtwork}
              disabled={isGeneratingCoverImage}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#fbbf24]/20 hover:bg-[#fbbf24]/30 text-[#fbbf24] border border-[#fbbf24]/45 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
            >
              {isGeneratingCoverImage ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Générer Visuel</span>
            </button>
          </div>

          {visualGallery.length > 0 && (() => {
            const galleryImageItems = visualGallery.filter((g) => g.type === 'image');
            const totalAudioForSlots = Math.max(
              duration || 0,
              voiceoverDuration > 0 ? voiceDelaySeconds + voiceoverDuration : 0,
              segments[segments.length - 1]?.end || 0,
              5
            );
            const gallerySlotsMeta = computeSlideTimelineSlots(
              Math.max(1, galleryImageItems.length),
              totalAudioForSlots,
              slideDurationSec,
              autoFitSlidesToAudio,
              perSlideDurations,
              perSlideStartTimes
            );
            const activeSelectedImgIdx = (() => {
              if (galleryImageItems.length === 0) return 0;
              if (selectedVisualId) {
                const byId = galleryImageItems.findIndex((g) => g.id === selectedVisualId);
                if (byId >= 0) return byId;
              }
              const matched = coverImageUrl
                ? galleryImageItems.findIndex((g) => g.url === coverImageUrl)
                : -1;
              return matched >= 0 ? matched : 0;
            })();
            const hasActiveIdMatch = Boolean(
              selectedVisualId && visualGallery.some((g) => g.id === selectedVisualId)
            );

            return (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#a6adc8]">
                  <span className="font-semibold">
                    Ordre pour la voix off ({visualGallery.length} visuel{visualGallery.length > 1 ? 's' : ''}) · Déplacez ◀ / ▶
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {galleryImageItems.length > 0 && galleryImageItems[activeSelectedImgIdx] && (
                      <button
                        type="button"
                        onClick={() => handleDuplicateGalleryVisual(galleryImageItems[activeSelectedImgIdx])}
                        className="px-2 py-1 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] border border-[#89b4fa]/40 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Dupliquer l'image sélectionnée juste après elle"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Dupliquer #{activeSelectedImgIdx + 1}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => coverImageInputRef.current?.click()}
                      className="px-2 py-1 rounded-lg bg-[#fbbf24]/15 hover:bg-[#fbbf24]/25 text-[#fbbf24] border border-[#fbbf24]/40 text-[10px] font-bold cursor-pointer transition-colors"
                      title="Ajouter automatiquement juste après l'image sélectionnée"
                    >
                      {galleryImageItems.length > 0
                        ? `+ Ajouter après #${activeSelectedImgIdx + 1}`
                        : '+ Ajouter'}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 pt-0.5">
                  {visualGallery.map((item, idx) => {
                    const isActive = hasActiveIdMatch
                      ? item.id === selectedVisualId
                      : item.type === 'image'
                      ? coverImageUrl === item.url
                      : fileUrl === item.url;
                    const imgOrderIdx =
                      item.type === 'image' ? galleryImageItems.findIndex((g) => g.id === item.id) : -1;
                    const nextItem = visualGallery[idx + 1];
                    const showTransitionConnector =
                      item.type === 'image' && nextItem && nextItem.type === 'image' && imgOrderIdx >= 0;
                    const pairStyle =
                      imgOrderIdx >= 0 && perPairTransitions[imgOrderIdx]
                        ? perPairTransitions[imgOrderIdx]
                        : transitionStyle;
                    const activeSlot =
                      imgOrderIdx >= 0 ? gallerySlotsMeta.slots[imgOrderIdx] : null;
                    const slotStart = activeSlot ? Math.round(activeSlot.startSec * 10) / 10 : 0;
                    const slotEnd = activeSlot ? Math.round(activeSlot.endSec * 10) / 10 : 0;

                    return (
                      <React.Fragment key={item.id}>
                        <div className="shrink-0 flex flex-col items-center gap-1">
                          <div
                            onClick={() => handleSelectGalleryVisual(item)}
                            className={`relative group w-20 h-20 rounded-xl overflow-hidden border-2 cursor-pointer transition-all bg-[#11111b] ${
                              isActive
                                ? 'border-[#fbbf24] ring-2 ring-[#fbbf24]/30'
                                : 'border-[#313244] hover:border-[#89b4fa]/60'
                            }`}
                            title={item.name}
                          >
                            {item.type === 'image' ? (
                              <img
                                src={item.url}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center bg-[#1e1b4b]/60 text-[#89b4fa] p-1">
                                <Film className="w-4 h-4 mb-0.5" />
                                <span className="text-[8px] font-bold truncate max-w-full">
                                  {item.name}
                                </span>
                              </div>
                            )}

                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-black/80 text-white">
                              {item.type === 'video' ? 'Vidéo' : `#${imgOrderIdx + 1}`}
                            </span>

                            {item.type === 'image' && activeSlot && (
                              <span
                                className={`absolute bottom-1 left-1 px-1 py-0.5 rounded text-[8px] font-mono ${
                                  activeSlot.isAnchored || activeSlot.isCustom
                                    ? 'bg-[#f59e0b] text-[#11111b] font-extrabold'
                                    : 'bg-black/75 text-[#fde68a]'
                                }`}
                              >
                                {activeSlot.isAnchored ? `📍${slotStart}s` : `${slotStart}–${slotEnd}s`}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                if (item.type === 'image' && imgOrderIdx >= 0) {
                                  const nextDurations = removeSlideRecordIndex(perSlideDurations, imgOrderIdx);
                                  const nextTransitions = removeSlideRecordIndex(perPairTransitions, imgOrderIdx);
                                  const nextStartTimes = removeSlideRecordIndex(perSlideStartTimes, imgOrderIdx);
                                  setPerSlideDurations(nextDurations);
                                  setPerPairTransitions(nextTransitions);
                                  setPerSlideStartTimes(nextStartTimes);
                                  saveSubtitleAndVisualSettings({
                                    perSlideDurations: nextDurations,
                                    perPairTransitions: nextTransitions,
                                    perSlideStartTimes: nextStartTimes,
                                  });
                                }
                                const remaining = visualGallery.filter((g) => g.id !== item.id);
                                setVisualGallery(remaining);
                                const otherSelected = Boolean(
                                  selectedVisualId &&
                                    selectedVisualId !== item.id &&
                                    remaining.some((g) => g.id === selectedVisualId)
                                );
                                if (!otherSelected && (selectedVisualId === item.id || coverImageUrl === item.url)) {
                                  const fallback =
                                    remaining.length > 0
                                      ? remaining[Math.min(idx, remaining.length - 1)]
                                      : null;
                                  if (fallback) {
                                    handleSelectGalleryVisual(fallback);
                                  } else {
                                    setSelectedVisualId(null);
                                    setCoverImageUrl(null);
                                    setCoverImageBlob(null);
                                    setCoverImageLabel(null);
                                  }
                                }
                              }}
                              aria-label="Retirer ce visuel"
                              className="absolute top-1 right-1 p-1 rounded-full bg-black/80 text-red-400 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          {(visualGallery.length > 1 || item.type === 'image') && (
                            <div className="flex items-center gap-1">
                              {visualGallery.length > 1 && (
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={(ev) => handleMoveGalleryVisual(idx, -1, ev)}
                                  title="Déplacer vers la gauche"
                                  aria-label="Déplacer l'image vers la gauche"
                                  className="min-w-[24px] min-h-[26px] px-1 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                              )}
                              {item.type === 'image' && (
                                <button
                                  type="button"
                                  onClick={(ev) => handleDuplicateGalleryVisual(item, ev)}
                                  title="Dupliquer cette image juste après"
                                  aria-label={`Dupliquer l'image ${imgOrderIdx + 1}`}
                                  className="min-w-[24px] min-h-[26px] px-1 rounded-lg bg-[#11111b] hover:bg-[#89b4fa]/25 border border-[#89b4fa]/40 text-[#89b4fa] flex items-center justify-center cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              )}
                              {visualGallery.length > 1 && (
                                <button
                                  type="button"
                                  disabled={idx === visualGallery.length - 1}
                                  onClick={(ev) => handleMoveGalleryVisual(idx, 1, ev)}
                                  title="Déplacer vers la droite"
                                  aria-label="Déplacer l'image vers la droite"
                                  className="min-w-[24px] min-h-[26px] px-1 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {showTransitionConnector && (
                          <button
                            type="button"
                            onClick={() =>
                              setTransitionStudioModal({ isOpen: true, pairIndex: imgOrderIdx })
                            }
                            title="Cliquer pour ouvrir la prévisualisation temps réel (Transitions, Animations & Effets)"
                            className="shrink-0 self-center -mt-6 min-h-[42px] px-2 py-1 rounded-xl bg-[#11111b] hover:bg-[#fbbf24]/20 border border-[#fbbf24]/50 hover:border-[#fbbf24] text-[#fbbf24] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span className="text-[9px] font-extrabold whitespace-nowrap">
                              {getTransitionLabel(pairStyle, true)}
                            </span>
                          </button>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {galleryImageItems.length > 0 && (
                  <SlideDurationEditorBar
                    selectedSlideIndex={activeSelectedImgIdx}
                    selectedSlideName={galleryImageItems[activeSelectedImgIdx]?.name}
                    slots={gallerySlotsMeta.slots}
                    totalSlidesDurationSec={gallerySlotsMeta.totalSlidesDurationSec}
                    referenceAudioDurationSec={totalAudioForSlots}
                    currentTimeSec={currentTime}
                    onSelectSlideIndex={(nextIdx) => {
                      const target = galleryImageItems[nextIdx];
                      if (target) handleSelectGalleryVisual(target);
                    }}
                    onChangeSlideDuration={updateSlideCustomDuration}
                    onAnchorAtTime={(slideIdx, sec) => {
                      updateSlideStartTime(slideIdx, sec);
                      if (sec !== null) {
                        addToast(`Image #${slideIdx + 1} placée à ${sec.toFixed(1)}s !`, 'success');
                      }
                    }}
                    onDuplicateSlide={(slideIdx) => {
                      const target = galleryImageItems[slideIdx];
                      if (target) handleDuplicateGalleryVisual(target);
                    }}
                    onResetAllDurations={resetAllSlideDurations}
                    onPreviewFromTime={(startSec) => {
                      if (mediaRef.current && fileUrl) {
                        handleMediaSeek(startSec);
                      } else {
                        standaloneStartClockRef.current = performance.now() - startSec * 1000;
                        setCurrentTime(startSec);
                        syncAuxiliaryTracksToTime(startSec, isPlaying, true);
                      }
                    }}
                  />
                )}
              </div>
            );
          })()}

          {(visualGallery.some((g) => g.type === 'image') || coverImageUrl) && (
            <div className="p-3 bg-[#11111b] rounded-xl border border-[#313244] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-[#fbbf24] flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>
                    Transitions, Animations & Effets ({visualGallery.filter((g) => g.type === 'image').length > 1
                      ? `${visualGallery.filter((g) => g.type === 'image').length} images`
                      : '1 image'})
                  </span>
                </span>
                <label className="flex items-center gap-1.5 text-[10px] text-[#a6adc8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoFitSlidesToAudio}
                    onChange={(e) => updateAutoFitSlidesToAudio(e.target.checked)}
                    className="accent-[#fbbf24]"
                  />
                  <span>Caler sur la durée audio</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#cdd6f4]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Transition : <strong className="text-[#fbbf24]">{getTransitionLabel(transitionStyle)}</strong></span>
                  <span className="text-[#45475a]">·</span>
                  <span>Animation : <strong className="text-[#89b4fa]">{getAnimationLabel(animationStyle)}</strong></span>
                  <span className="text-[#45475a]">·</span>
                  <span>Effet : <strong className="text-[#cba6f7]">{getEffectLabel(effectStyle)}</strong></span>
                </div>

                <button
                  type="button"
                  onClick={() => setTransitionStudioModal({ isOpen: true, pairIndex: 0 })}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#fbbf24] hover:bg-[#f59e0b] text-[#11111b] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ouvrir Studio Temps Réel</span>
                </button>
              </div>

              {!autoFitSlidesToAudio && visualGallery.filter((g) => g.type === 'image').length > 1 && (
                <div className="flex items-center justify-between gap-2 text-[10px] text-[#a6adc8]">
                  <span>Durée par image :</span>
                  <div className="flex items-center gap-1.5">
                    {[2, 3, 4, 6, 8].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => updateSlideDurationSec(sec)}
                        className={`px-2 py-0.5 rounded font-mono text-[10px] cursor-pointer border ${
                          Math.abs(slideDurationSec - sec) < 0.2
                            ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa] font-bold'
                            : 'bg-[#181825] text-[#cdd6f4] border-[#313244]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {coverImageUrl && (
            <div className="flex items-center justify-between gap-3 p-2.5 bg-[#11111b] rounded-xl border border-[#fbbf24]/30">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={coverImageUrl}
                  alt="Aperçu visuel"
                  className="w-12 h-12 rounded-lg object-cover border border-[#313244] shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#fbbf24] truncate">{coverImageLabel || 'Visuel prêt'}</p>
                  <p className="text-[11px] text-[#a6adc8]">Format cible : {videoAspectFormat}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCoverImageUrl(null);
                  setCoverImageBlob(null);
                  setCoverImageLabel(null);
                }}
                aria-label="Retirer l'image"
                className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Video / Audio + Cover Image Player with Live Subtitle Overlay */}
      {(fileUrl || voiceoverAudioUrl || musicAudioUrl || coverImageUrl || visualGallery.length > 0) && (() => {
        const galleryImgsForTimeline = visualGallery.filter((g) => g.type === 'image').map((g) => g.url);
        const timelineOrderedImgs =
          galleryImgsForTimeline.length > 0
            ? galleryImgsForTimeline
            : coverImageUrl
            ? [coverImageUrl]
            : [];
        const baseAudioSpan = Math.max(
          duration || 0,
          voiceoverDuration > 0 ? voiceDelaySeconds + voiceoverDuration : 0,
          segments[segments.length - 1]?.end || 0,
          5
        );
        const playerGalleryImgs = visualGallery.filter((g) => g.type === 'image');
        const playerTimelineMeta =
          timelineOrderedImgs.length > 0
            ? computeSlideTimelineSlots(
                timelineOrderedImgs.length,
                baseAudioSpan,
                slideDurationSec,
                autoFitSlidesToAudio,
                perSlideDurations,
                perSlideStartTimes
              )
            : null;
        const slidesSpan = playerTimelineMeta ? playerTimelineMeta.totalSlidesDurationSec : 0;
        const playerTotalSpan = Math.max(baseAudioSpan, slidesSpan);
        const clampedPos = Math.min(currentTime, playerTotalSpan);
        const timelinePct = Math.min(100, Math.max(0, (clampedPos / Math.max(0.1, playerTotalSpan)) * 100));
        const activePlayerImgIdx = (() => {
          if (playerGalleryImgs.length === 0) return 0;
          if (selectedVisualId) {
            const byId = playerGalleryImgs.findIndex((g) => g.id === selectedVisualId);
            if (byId >= 0) return byId;
          }
          const matched = coverImageUrl ? playerGalleryImgs.findIndex((g) => g.url === coverImageUrl) : -1;
          return matched >= 0 ? matched : 0;
        })();
        const activeSlideCounter =
          timelineOrderedImgs.length > 1
            ? (() => {
                const sState = computeActiveSlideState(
                  timelineOrderedImgs.length,
                  clampedPos,
                  playerTotalSpan,
                  transitionStyle,
                  slideDurationSec,
                  autoFitSlidesToAudio,
                  perPairTransitions,
                  perSlideDurations,
                  perSlideStartTimes
                );
                return `Img ${sState.currentIndex + 1}/${timelineOrderedImgs.length}`;
              })()
            : null;

        return (
        <div className="space-y-3 p-4 bg-[#11111b] rounded-2xl border border-[#313244] shadow-inner">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#89b4fa]">
              <Eye className="w-4 h-4" />
              <span>
                Aperçu synchronisé · {voiceoverAudioUrl ? `Voix off active (${voiceDelaySeconds.toFixed(1)}s)` : isVideo ? 'Vidéo originale' : 'Création audio + visuel'}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => updateSubtitleStyle('yellow')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${subtitleStyle === 'yellow' ? 'bg-[#f9e2af] text-[#11111b]' : 'bg-[#313244] text-[#a6adc8]'}`}
              >
                Reels Jaune
              </button>
              <button
                type="button"
                onClick={() => updateSubtitleStyle('classic')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${subtitleStyle === 'classic' ? 'bg-white text-[#11111b]' : 'bg-[#313244] text-[#a6adc8]'}`}
              >
                Blanc Pro
              </button>
              <button
                type="button"
                onClick={() => updateSubtitleStyle('afro')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${subtitleStyle === 'afro' ? 'bg-[#fab387] text-[#11111b]' : 'bg-[#313244] text-[#a6adc8]'}`}
              >
                RidiaLArt Ocre
              </button>

              <select
                value={subtitlePosition}
                onChange={(e) => updateSubtitlePosition(e.target.value as 'bottom' | 'center' | 'top')}
                aria-label="Position des sous-titres"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4] cursor-pointer"
              >
                <option value="bottom">Position : Bas</option>
                <option value="center">Position : Centre</option>
                <option value="top">Position : Haut</option>
              </select>

              <select
                value={subtitleFontSize}
                onChange={(e) => updateSubtitleFontSize(Number(e.target.value))}
                aria-label="Taille des sous-titres"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4] cursor-pointer"
              >
                <option value={15}>Taille : Compact</option>
                <option value={18}>Taille : Standard</option>
                <option value={22}>Taille : Grand</option>
              </select>

              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4]">
                <span className="text-[#a6adc8]">Fond</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={subtitleBgOpacity}
                  onChange={(e) => updateSubtitleBgOpacity(Number(e.target.value))}
                  aria-label="Opacité du fond des sous-titres"
                  className="w-16 accent-[#f9e2af] cursor-pointer"
                />
                <span className="font-mono tabular-nums text-[#f9e2af] w-8 text-right">{subtitleBgOpacity}%</span>
              </div>

              <button
                type="button"
                onClick={() => setShowSubtitlesOverlay(!showSubtitlesOverlay)}
                className={`p-1.5 rounded-lg text-xs cursor-pointer ${showSubtitlesOverlay ? 'text-[#89b4fa] bg-[#313244]' : 'text-[#6c7086] bg-[#181825]'}`}
                title="Afficher/Masquer l'aperçu des sous-titres"
              >
                <Subtitles className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Player Screen */}
          <div className="relative rounded-xl overflow-hidden bg-black/95 border border-[#313244] flex items-center justify-center min-h-[240px] max-h-[440px]">
            {isVideo && fileUrl ? (
              <video
                ref={mediaRef as React.RefObject<HTMLVideoElement>}
                src={fileUrl}
                preload="auto"
                poster="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3Crect width='16' height='9' fill='%230b0b12'/%3E%3C/svg%3E"
                onTimeUpdate={handleMediaTimeUpdate}
                onLoadedMetadata={() => {
                  if (mediaRef.current) setDuration(mediaRef.current.duration);
                }}
                onPlay={handleMediaPlay}
                onPause={handleMediaPause}
                onError={() => {
                  if (savedSourceBlobRef.current) {
                    const freshUrl = URL.createObjectURL(savedSourceBlobRef.current);
                    setFileUrl((prev) => {
                      if (prev) URL.revokeObjectURL(prev);
                      return freshUrl;
                    });
                  }
                }}
                className="w-full h-auto max-h-[440px] object-contain rounded-xl bg-black"
                playsInline
                onClick={togglePlay}
              />
            ) : (
              <div
                onClick={togglePlay}
                className={`relative w-full flex flex-col items-center justify-center cursor-pointer overflow-hidden ${
                  videoAspectFormat === '9:16'
                    ? 'aspect-[9/16] max-h-[400px] max-w-[240px] mx-auto my-2 rounded-xl border border-[#313244]'
                    : videoAspectFormat === '1:1'
                    ? 'aspect-square max-h-[340px] max-w-[340px] mx-auto my-2 rounded-xl border border-[#313244]'
                    : 'aspect-video max-h-[340px] w-full'
                }`}
              >
                {fileUrl && (
                  <audio
                    ref={mediaRef as React.RefObject<HTMLAudioElement>}
                    src={fileUrl}
                    onTimeUpdate={handleMediaTimeUpdate}
                    onLoadedMetadata={() => {
                      if (mediaRef.current) setDuration(mediaRef.current.duration);
                    }}
                    onPlay={handleMediaPlay}
                    onPause={handleMediaPause}
                    className="hidden"
                  />
                )}
                {(() => {
                  const galleryImgs = visualGallery.filter((g) => g.type === 'image').map((g) => g.url);
                  const orderedImgs =
                    galleryImgs.length > 0
                      ? galleryImgs
                      : coverImageUrl
                      ? [coverImageUrl]
                      : [];
                  if (orderedImgs.length === 0) {
                    return (
                      <div className="absolute inset-0 bg-gradient-to-br from-[#1e1b4b] via-[#181825] to-[#09090b] flex flex-col items-center justify-center gap-2 p-4 text-center">
                        <div className="p-3.5 rounded-full bg-[#89b4fa]/10 border border-[#89b4fa]/30 text-[#89b4fa]">
                          <Music className="w-7 h-7" />
                        </div>
                        <p className="text-[11px] text-[#a6adc8] font-medium">
                          Visuel automatique prêt (ou importez/générez une image ci-dessus)
                        </p>
                      </div>
                    );
                  }
                  const slideState = computeActiveSlideState(
                    orderedImgs.length,
                    currentTime,
                    playerTotalSpan,
                    transitionStyle,
                    slideDurationSec,
                    autoFitSlidesToAudio,
                    perPairTransitions,
                    perSlideDurations,
                    perSlideStartTimes
                  );
                  const currSrc = orderedImgs[slideState.currentIndex] || orderedImgs[0];
                  const nextSrc = orderedImgs[slideState.nextIndex] || currSrc;
                  const isMulti = orderedImgs.length > 1;

                  return (
                    <SlideshowStageView
                      currSrc={currSrc}
                      nextSrc={nextSrc}
                      activeTransitionStyle={slideState.activeTransitionStyle}
                      animationStyle={animationStyle}
                      effectStyle={effectStyle}
                      effectIntensity={effectIntensity}
                      timeSec={currentTime}
                      slideProgress={slideState.slideProgress}
                      transitionProgress={slideState.transitionProgress}
                      isMulti={isMulti}
                    />
                  );
                })()}
                <div className="absolute inset-0 bg-black/20 pointer-events-none" />
              </div>
            )}

            {/* Live Subtitles Overlay with Karaoké Word-Level Highlight */}
            {showSubtitlesOverlay && activeSegment && (() => {
              const segDur = Math.max(0.1, activeSegment.end - activeSegment.start);
              const progress = Math.max(0, Math.min(1, (currentTime - activeSegment.start) / segDur));
              const words = activeSegment.text.trim().split(/\s+/);
              const currentWordIndex = Math.min(words.length - 1, Math.floor(progress * words.length));

              const cornerClass =
                subtitleCornerStyle === 'sharp'
                  ? 'rounded-none'
                  : subtitleCornerStyle === 'pill'
                  ? 'rounded-full px-5'
                  : 'rounded-2xl';
              const bgColorRgba = getSubtitleBgColorRgba(subtitleStyle, subtitleBgOpacity, subtitleBgTint);
              const borderColorRgba = getSubtitleBorderColorRgba(subtitleStyle, subtitleBgOpacity, subtitleBgTint);
              const textShadowCss = subtitleOutline
                ? '0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)'
                : 'none';

              return (
                <div className={`absolute ${overlayPositionClass} left-3 right-3 flex justify-center pointer-events-none transition-all duration-150 z-20`}>
                  <div
                    style={{
                      backgroundColor: bgColorRgba,
                      borderColor: borderColorRgba,
                      textShadow: textShadowCss,
                    }}
                    className={`px-4 py-2.5 ${cornerClass} text-center max-w-[92%] font-black ${overlayTextSizeClass} leading-relaxed flex flex-wrap justify-center gap-1.5 ${
                      subtitleUppercase ? 'uppercase' : ''
                    } ${
                      subtitleBgOpacity > 5 ? 'shadow-2xl backdrop-blur-md border' : 'border border-transparent'
                    } ${subtitleStyle === 'yellow' || subtitleStyle === 'afro' ? 'tracking-wide' : ''}`}
                  >
                    {words.map((word, wIdx) => {
                      const isCurrent = readingSettings.highlightEnabled && wIdx === currentWordIndex;
                      const isPast = readingSettings.highlightEnabled && wIdx < currentWordIndex;

                      return (
                        <span
                          key={wIdx}
                          className={`transition-all duration-150 inline-block ${
                            !readingSettings.highlightEnabled
                              ? subtitleStyle === 'yellow'
                                ? 'text-[#f9e2af]'
                                : subtitleStyle === 'afro'
                                  ? 'text-[#fbbf24]'
                                  : 'text-white'
                              : isCurrent
                                ? subtitleStyle === 'afro'
                                  ? 'text-[#f59e0b] scale-110 font-black'
                                  : subtitleStyle === 'yellow'
                                    ? 'text-[#fbbf24] scale-110 font-black'
                                    : 'text-[#38bdf8] scale-110 font-black'
                                : isPast
                                  ? subtitleStyle === 'yellow'
                                    ? 'text-[#f9e2af]'
                                    : subtitleStyle === 'afro'
                                      ? 'text-[#fbbf24]'
                                      : 'text-white'
                                  : 'text-white/55'
                          }`}
                        >
                          {word}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Player controls bar with real-time seek cursor */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={togglePlay}
              className="w-10 h-10 bg-[#f59e0b] text-[#11111b] rounded-full hover:scale-105 transition-transform shadow-md shrink-0 flex items-center justify-center cursor-pointer"
              title={isPlaying ? 'Mettre en pause' : 'Lire'}
              aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            <div className="flex-1 flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#a6adc8] gap-2">
                <span className="font-bold text-[#fbbf24]">{secondsToSRT(clampedPos).split(',')[0]}</span>
                {activeSlideCounter && (
                  <span className="font-sans font-semibold text-[#cdd6f4] truncate">{activeSlideCounter}</span>
                )}
                <span>{secondsToSRT(playerTotalSpan).split(',')[0]}</span>
              </div>

              <div className="relative w-full h-7 flex items-center select-none touch-none">
                <div className="w-full h-2 rounded-full bg-[#313244] overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-gradient-to-r from-[#f59e0b] to-[#fbbf24]"
                    style={{ width: `${timelinePct}%` }}
                  />
                </div>
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#fbbf24] border-2 border-[#11111b] shadow-[0_0_10px_rgba(245,158,11,0.9)] pointer-events-none"
                  style={{ left: `${timelinePct}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={playerTotalSpan}
                  step={0.05}
                  value={clampedPos}
                  onChange={(e) => {
                    const nextSec = Math.max(0, Math.min(playerTotalSpan, parseFloat(e.target.value) || 0));
                    if (mediaRef.current && fileUrl) {
                      handleMediaSeek(nextSec);
                    } else {
                      standaloneStartClockRef.current = performance.now() - nextSec * 1000;
                      setCurrentTime(nextSec);
                      syncAuxiliaryTracksToTime(nextSec, isPlaying, true);
                    }
                  }}
                  aria-label="Curseur de position sur la timeline"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {playerTimelineMeta && !isVideo && (
            <VoiceoverWaveformTimeline
              audioSource={voiceoverAudioBlob || voiceoverAudioUrl || file || fileUrl || musicAudioUrl || null}
              totalDurationSec={playerTotalSpan}
              currentTimeSec={clampedPos}
              slots={playerTimelineMeta.slots}
              selectedSlideIndex={activePlayerImgIdx}
              slideNames={
                playerGalleryImgs.length > 0
                  ? playerGalleryImgs.map((g) => g.name)
                  : coverImageLabel
                  ? [coverImageLabel]
                  : undefined
              }
              segments={segments}
              isPlaying={isPlaying}
              onTogglePlay={togglePlay}
              onSelectSlideIndex={(nextIdx) => {
                const target = playerGalleryImgs[nextIdx];
                if (target) handleSelectGalleryVisual(target);
              }}
              onSeekTime={(nextSec) => {
                if (mediaRef.current && fileUrl) {
                  handleMediaSeek(nextSec);
                } else {
                  standaloneStartClockRef.current = performance.now() - nextSec * 1000;
                  setCurrentTime(nextSec);
                  syncAuxiliaryTracksToTime(nextSec, isPlaying, true);
                }
              }}
              onAnchorSlideStartTime={(slideIdx, sec) => {
                updateSlideStartTime(slideIdx, sec);
              }}
            />
          )}
        </div>
        );
      })()}

      <InlineVisualStudioDrawer
        slidesCount={Math.max(1, visualGallery.filter((g) => g.type === 'image').length)}
        pairIndex={transitionStudioModal.pairIndex}
        transitionStyle={transitionStyle}
        animationStyle={animationStyle}
        effectStyle={effectStyle}
        effectIntensity={effectIntensity}
        perPairTransitions={perPairTransitions}
        onChangeGlobalTransition={updateTransitionStyle}
        onChangePairTransition={updatePairTransition}
        onChangeAnimation={updateAnimationStyle}
        onChangeEffect={updateEffectStyle}
        onChangeEffectIntensity={updateEffectIntensity}
        previewThumbUrl={visualGallery.find((g) => g.type === 'image')?.url || coverImageUrl || null}
      />

      <AudioTransductionPanel
        audioSource={voiceoverAudioBlob || voiceoverAudioUrl || file || fileUrl || musicAudioUrl || null}
        slidesCount={visualGallery.filter((g) => g.type === 'image').length}
        addToast={addToast}
        onApplyTransduction={(payload) => {
          setTransitionStyle(payload.transitionStyle);
          setAnimationStyle(payload.animationStyle);
          setEffectStyle(payload.effectStyle);
          setEffectIntensity(payload.effectIntensity);
          setSlideDurationSec(payload.slideDurationSec);
          if (payload.perSlideStartTimes) {
            setPerSlideStartTimes(payload.perSlideStartTimes);
          }
          saveSubtitleAndVisualSettings({
            transitionStyle: payload.transitionStyle,
            animationStyle: payload.animationStyle,
            effectStyle: payload.effectStyle,
            effectIntensity: payload.effectIntensity,
            slideDurationSec: payload.slideDurationSec,
            ...(payload.perSlideStartTimes ? { perSlideStartTimes: payload.perSlideStartTimes } : {}),
          });
          addToast(
            `Transduction "${payload.analysis.plasticDecision.rule.label}" appliquée (~${payload.analysis.estimatedBpm} BPM) !`,
            'success'
          );
        }}
      />

      {/* 2. Studio Voix Off (Micro en direct · Synthèse IA · Bibliothèque) & Mixage Audio */}
      <div
        ref={voiceoverSectionRef}
        className="p-5 bg-[#181825] rounded-2xl border border-[#89b4fa]/35 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#313244] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#89b4fa]/15 rounded-xl text-[#89b4fa]">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                <span>2. Réglages Voix Off : Microphone, IA & Mixage</span>
                {voiceoverAudioUrl && (
                  <span className="text-[11px] font-semibold text-[#a6e3a1]">
                    · Voix active ({voiceoverLabel || 'prête'})
                  </span>
                )}
              </h3>
              <p className="text-xs text-[#a6adc8]">
                Enregistrez votre voix directement par microphone, générez-la par IA ou posez un audio du projet.
              </p>
            </div>
          </div>

          {isVideo && subtitleOnlyFromVideo && (
            <div className="p-3 rounded-xl bg-[#a6e3a1]/10 border border-[#a6e3a1]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-[#a6e3a1] font-semibold">
                Mode Sous-titres seuls actif : la voix off d&apos;origine de votre vidéo est conservée à 100% (aucune autre voix ne sera ajoutée au mix).
              </div>
              <button
                type="button"
                onClick={() => {
                  setSubtitleOnlyFromVideo(false);
                  setOriginalAudioVolume(0.15);
                  if (mediaRef.current) mediaRef.current.volume = 0.15;
                }}
                className="px-3 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] font-bold text-[#cdd6f4] hover:border-[#89b4fa] shrink-0 cursor-pointer"
              >
                Passer en Doublage
              </button>
            </div>
          )}

          <input
            ref={voiceoverFileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg"
            className="hidden"
            onChange={handleUploadVoiceoverFile}
          />

          {/* Onglets Source Voix Off */}
          <div className="flex items-center gap-1 p-1 bg-[#11111b] rounded-xl border border-[#313244] shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => voiceoverFileInputRef.current?.click()}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap bg-[#a6e3a1]/20 text-[#a6e3a1] hover:bg-[#a6e3a1]/30 border border-[#a6e3a1]/40"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importer Voix Off</span>
            </button>
            <button
              type="button"
              onClick={() => setVoiceoverSourceTab('mic')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                voiceoverSourceTab === 'mic'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-white'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Micro</span>
            </button>
            <button
              type="button"
              onClick={() => setVoiceoverSourceTab('ai')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                voiceoverSourceTab === 'ai'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-white'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Voix IA</span>
            </button>
            <button
              type="button"
              onClick={() => setVoiceoverSourceTab('library')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                voiceoverSourceTab === 'library'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-white'
              }`}
            >
              <FolderDown className="w-3.5 h-3.5" />
              <span>Biblio</span>
            </button>
          </div>
        </div>

        {/* Source Tab 1 : Enregistrement Microphone en direct */}
        {voiceoverSourceTab === 'mic' && (
          <div className="bg-[#11111b] p-4 rounded-xl border border-[#313244] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#cdd6f4]">
                  Enregistrement Microphone en direct
                </div>
                <label className="flex items-center gap-2 text-xs text-[#a6adc8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncVideoWhileRecording}
                    onChange={(e) => setSyncVideoWhileRecording(e.target.checked)}
                    disabled={isRecordingMic}
                    className="w-4 h-4 accent-[#89b4fa] cursor-pointer"
                  />
                  <span>Lire la vidéo en sourdine pendant l’enregistrement pour rester synchronisé</span>
                </label>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {isRecordingMic && (
                  <span className="font-mono tabular-nums text-xs font-bold text-[#f38ba8] px-2.5 py-1.5 rounded-lg bg-[#f38ba8]/10 border border-[#f38ba8]/30">
                    {recordingSeconds.toFixed(1)}s
                  </span>
                )}

                {!isRecordingMic ? (
                  <button
                    type="button"
                    onClick={handleStartMicRecording}
                    disabled={isProcessingMicRecording}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#f38ba8] hover:opacity-90 text-[#11111b] font-bold text-xs flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                  >
                    {isProcessingMicRecording ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Finalisation WAV...</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>{voiceoverAudioUrl ? 'Réenregistrer au micro' : 'Démarrer l’enregistrement micro'}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopMicRecording}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#a6e3a1] hover:opacity-90 text-[#11111b] font-bold text-xs flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Arrêter & Valider</span>
                  </button>
                )}
              </div>
            </div>

            {/* Vumètre en temps réel pendant l'enregistrement */}
            {isRecordingMic && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-[#a6adc8]">
                  <span>Niveau d’entrée microphone</span>
                  <span className="font-mono tabular-nums">{micLevel}%</span>
                </div>
                <div className="w-full h-2 bg-[#181825] rounded-full overflow-hidden border border-[#313244]">
                  <div
                    className="h-full bg-[#a6e3a1] transition-all duration-75"
                    style={{ width: `${Math.max(4, micLevel)}%` }}
                  />
                </div>
              </div>
            )}

            {micPermissionError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{micPermissionError}</span>
              </div>
            )}
          </div>
        )}

        {/* Source Tab 2 : Voix Off IA Gemini */}
        {voiceoverSourceTab === 'ai' && (
          <div className="bg-[#11111b] p-4 rounded-xl border border-[#313244] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5 space-y-1.5">
                <label className="block text-xs font-semibold text-[#a6adc8]">
                  Voix de synthèse (Gemini &amp; Voix Perso) :
                </label>
                <select
                  value={selectedVoiceName}
                  onChange={(e) => setSelectedVoiceName(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#181825] border border-[#45475a] text-white text-xs font-medium focus:outline-none focus:border-[#89b4fa] cursor-pointer"
                >
                  {customVoices.length > 0 && (
                    <optgroup label="Mes Voix Personnalisées">
                      {customVoices.map((cv) => (
                        <option key={cv.id} value={toCustomVoiceOptionId(cv.id)}>
                          {cv.name} ({cv.baseVoiceName})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Voix Studio Gemini">
                    {PRESET_VOICE_OPTIONS.map(v => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="sm:col-span-3 space-y-1.5">
                <label className="block text-xs font-semibold text-[#a6adc8]">
                  Langue d&apos;élocution :
                </label>
                <select
                  value={voiceoverLanguage}
                  onChange={(e) => setVoiceoverLanguage(e.target.value)}
                  aria-label="Langue d'élocution pour la voix off IA"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#181825] border border-[#45475a] text-white text-xs font-medium focus:outline-none focus:border-[#89b4fa] cursor-pointer"
                >
                  <option value="Français">Français</option>
                  <option value="Wolof">Wolof / Bilingue</option>
                  <option value="English">English</option>
                  <option value="Español">Español</option>
                  <option value="Arabe">Arabe</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <button
                  type="button"
                  onClick={() => void handleGenerateVoiceover()}
                  disabled={isGeneratingVoiceover || (!rawText.trim() && segments.length === 0)}
                  className="w-full min-h-[42px] px-4 py-2.5 bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isGeneratingVoiceover ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Synthèse en cours...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      <span>Générer Voix Off</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Source Tab 3 : Bibliothèque / Options audio */}
        {voiceoverSourceTab === 'library' && (
          <div className="bg-[#11111b] p-4 rounded-xl border border-[#313244] space-y-2.5">
            <span className="text-xs font-semibold text-[#cdd6f4] block">
              Poser une piste audio existante en voix off
            </span>
            <AudioInputControl
              value={voInputAsset}
              onChange={(asset) => void handleVoiceoverAssetChange(asset)}
              flowPromptSuggestion="Voix off narrative chaleureuse et claire, ou chœur doux pour doublage vidéo."
            />

            {library && Object.keys(library).length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  const [projName, audioIdStr] = val.split(':::');
                  const audioItem = library[projName]?.audios?.find((a: any) => String(a.id) === audioIdStr);
                  if (audioItem) {
                    handleSelectVoiceoverFromLibrary(audioItem.data, audioItem.name);
                  }
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#181825] border border-[#45475a] text-[#cdd6f4] text-xs font-medium focus:outline-none focus:border-[#89b4fa] cursor-pointer"
              >
                <option value="">Sélectionner une piste enregistrée dans la Bibliothèque...</option>
                {activeProjectName && library[activeProjectName]?.audios?.length > 0 && (
                  <optgroup label={`Projet actif : ${activeProjectName}`}>
                    {library[activeProjectName].audios.map((audio: any) => (
                      <option key={`active-${audio.id}`} value={`${activeProjectName}:::${audio.id}`}>
                        {audio.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {Object.entries(library)
                  .filter(([p]) => p !== activeProjectName)
                  .map(([projName, projData]: [string, any]) => (
                    <optgroup key={projName} label={`Projet : ${projName}`}>
                      {projData.audios?.map((audio: any) => (
                        <option key={audio.id} value={`${projName}:::${audio.id}`}>
                          {audio.name} ({projName})
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </select>
            )}
          </div>
        )}

        {/* Aperçu Voix Off active + Actions (Transcrire SRT / Enregistrer dans le projet) */}
        {voiceoverAudioUrl && (
          <div className="bg-[#11111b] p-3.5 rounded-xl border border-[#a6e3a1]/35 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#a6e3a1] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate">Voix off prête : {voiceoverLabel || 'Piste active'}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => voiceoverAudioBlob && handleTranscribeMediaBlob(voiceoverAudioBlob, voiceoverLabel || 'voix_off.wav', 'voiceover')}
                  disabled={isTranscribingVoiceover || !voiceoverAudioBlob}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#181825] border border-[#89b4fa]/40 hover:border-[#89b4fa] text-[#89b4fa] text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isTranscribingVoiceover ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Subtitles className="w-3 h-3" />}
                  <span>Générer SRT depuis cette voix</span>
                </button>

                {onSaveAssetToProject && (
                  <button
                    type="button"
                    onClick={handleSaveVoiceoverToProject}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#a6e3a1]/15 border border-[#a6e3a1]/40 hover:bg-[#a6e3a1]/25 text-[#a6e3a1] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    <span>Sauvegarder dans &quot;{activeProjectName || 'Doublage_Video'}&quot;</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (voiceoverAudioUrl) URL.revokeObjectURL(voiceoverAudioUrl);
                    setVoiceoverAudioUrl(null);
                    setVoiceoverAudioBlob(null);
                    setVoiceoverLabel(null);
                    setVoiceoverDuration(0);
                  }}
                  aria-label="Retirer la voix off"
                  className="min-h-[34px] px-2 py-1 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 text-[11px] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <audio controls src={voiceoverAudioUrl} className="w-full h-9 accent-[#a6e3a1]" />

            {targetTrackDurationSec >= 2 && voiceoverAudioBlob && (
              <button
                type="button"
                onClick={handleAdaptVoiceoverToTrackDuration}
                disabled={isAdaptingVoiceover}
                className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 border border-[#89b4fa]/45 text-[#89b4fa] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Adapte la vitesse de la voix off à la durée du morceau sans altérer le timbre vocal"
              >
                {isAdaptingVoiceover ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
                <span>
                  {isAdaptingVoiceover
                    ? 'Adaptation de la voix off en cours...'
                    : `Adapter la voix off (${voiceoverDuration > 0 ? `${voiceoverDuration.toFixed(1)}s` : 'auto'}) à la durée du morceau (${targetTrackDurationSec.toFixed(1)}s)`}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Éditeur Script / Narration & Génération .SRT synchronisée sur la vitesse de la voix */}
        <div className="space-y-2.5 bg-[#11111b]/80 p-3.5 rounded-xl border border-[#313244]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#cdd6f4] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#89b4fa]" />
              <span>Texte du projet pour Voix Off & Sous-titres .SRT :</span>
            </label>

            <div className="flex items-center gap-1.5 flex-wrap">
              {initialText && (
                <button
                  type="button"
                  onClick={() => {
                    setRawText(initialText);
                    addToast("Texte du Studio copié dans le script !", 'success');
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] cursor-pointer"
                >
                  Importer du Studio Vocal
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!rawText.trim()) return;
                  setRawText(cleanTextForSpeech(rawText));
                  addToast('Formatage markdown nettoyé pour la diction.', 'success');
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] cursor-pointer"
              >
                Nettoyer pour voix off
              </button>

              <button
                type="button"
                onClick={() => handleGenerateSubtitlesFromScript()}
                disabled={!rawText.trim()}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#cba6f7]/20 hover:bg-[#cba6f7]/30 text-[#cba6f7] border border-[#cba6f7]/40 disabled:opacity-45 cursor-pointer flex items-center gap-1"
              >
                <Subtitles className="w-3 h-3" />
                <span>
                  {voiceoverDuration > 0
                    ? `Générer .SRT synchro voix (${voiceoverDuration.toFixed(1)}s)`
                    : 'Générer .SRT depuis le texte'}
                </span>
              </button>
            </div>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Rédigez ou chargez le texte de votre projet pour synthétiser une voix off et générer le fichier .SRT synchronisé avec sa vitesse de lecture..."
            rows={3}
            className="w-full p-2.5 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] focus:outline-none focus:border-[#89b4fa] resize-y"
          />

          {/* Barre de synchronisation vitesse de lecture <-> .SRT */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-[#313244]/80 text-[11px]">
            <label className="flex items-center gap-2 text-[#cdd6f4] cursor-pointer">
              <input
                type="checkbox"
                checked={autoSyncSrtWithVoice}
                onChange={(e) => setAutoSyncSrtWithVoice(e.target.checked)}
                className="w-4 h-4 accent-[#cba6f7] cursor-pointer"
              />
              <span>Auto-synchroniser le .SRT avec la vitesse de lecture dès qu’une voix est prête</span>
            </label>

            {voiceoverDuration > 0 ? (
              <div className="font-mono tabular-nums text-[#a6e3a1] flex items-center gap-2">
                <span>
                  Voix : {voiceoverDuration.toFixed(1)}s
                  {lastVoiceSyncMetrics ? ` · ${lastVoiceSyncMetrics.charsPerSec.toFixed(1)} car./s (${lastVoiceSyncMetrics.wpm} mots/min)` : ''}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[#a6adc8]">
                <span>Vitesse estimée :</span>
                <select
                  value={speechPaceMultiplier}
                  onChange={(e) => setSpeechPaceMultiplier(parseFloat(e.target.value))}
                  aria-label="Vitesse de lecture estimée pour le SRT"
                  className="px-2 py-1 rounded bg-[#181825] border border-[#45475a] text-[11px] font-mono tabular-nums text-[#cdd6f4] cursor-pointer"
                >
                  <option value={0.8}>0.80× (Posé)</option>
                  <option value={1.0}>1.00× (Normal)</option>
                  <option value={1.2}>1.20× (Dynamique)</option>
                  <option value={1.4}>1.40× (Rapide)</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Positionnement temporel voix off & Fond Sonore */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 bg-[#11111b]/70 rounded-xl border border-[#313244] space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#cdd6f4]">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#89b4fa]" />
                <span>Départ voix off sur la vidéo :</span>
              </span>
              <span className="font-mono tabular-nums text-[#89b4fa]">{voiceDelaySeconds.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(15, Math.ceil(duration || 30))}
              step={0.5}
              value={voiceDelaySeconds}
              onChange={(e) => {
                const nextDelay = parseFloat(e.target.value);
                setVoiceDelaySeconds(nextDelay);
                if (autoSyncSrtWithVoice && voiceoverDuration > 0 && rawText.trim() && !looksLikeSRT(rawText)) {
                  const { segments: synced, metrics } = buildVoiceSynchronizedSRT(
                    rawText,
                    voiceoverDuration,
                    nextDelay + syncOffsetSec
                  );
                  if (synced.length > 0) {
                    setSegments(synced);
                    setLastVoiceSyncMetrics(metrics);
                  }
                }
              }}
              className="w-full h-1.5 bg-[#313244] rounded-lg appearance-none cursor-pointer accent-[#89b4fa]"
            />
            <span className="text-[10px] text-[#6c7086] block">
              Décale le départ de la voix off (et des sous-titres synchronisés) après une intro.
            </span>
          </div>

          <div className="p-3 bg-[#11111b]/70 rounded-xl border border-[#fbbf24]/30 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#f9e2af] flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-[#fbbf24]" />
                <span>Fond Sonore / Musique d'Ambiance :</span>
              </label>
              {isPreparingMusic && <RefreshCw className="w-3 h-3 text-[#fbbf24] animate-spin" />}
            </div>

            <select
              value={selectedMusicId}
              onChange={(e) => handleSelectMusicTrack(e.target.value)}
              disabled={isPreparingMusic}
              className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-[#cdd6f4] text-xs font-medium focus:outline-none focus:border-[#fbbf24] cursor-pointer"
            >
              {BACKGROUND_MUSIC_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
              {projectAudios.length > 0 && (
                <optgroup label={`Audios du projet (${activeProjectName})`}>
                  {projectAudios.map((a) => (
                    <option key={a.id} value={`proj:::${a.id}`}>
                      Projet : {a.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {customMusicName && selectedMusicId !== '__NONE__' && (
              <div className="text-[11px] text-[#fbbf24] flex items-center justify-between">
                <span className="truncate">Piste : {customMusicName}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (musicAudioRef.current) {
                      if (musicAudioRef.current.paused) musicAudioRef.current.play().catch(() => {});
                      else musicAudioRef.current.pause();
                    }
                  }}
                  className="text-[11px] underline hover:text-white shrink-0 ml-2 cursor-pointer"
                >
                  Tester audio
                </button>
              </div>
            )}

            <AudioInputControl
              value={bgMusicInputAsset}
              onChange={handleBgMusicAssetChange}
              flowPromptSuggestion="Ambiance musicale douce et cinématographique (instrumentale, sans paroles), tempo calme pour doublage et narration vidéo."
            />
          </div>
        </div>

        {/* Mixeur 3 Canaux : Vidéo Originale · Voix Off · Fond Sonore */}
        <div className="p-3.5 bg-[#11111b] rounded-xl border border-[#313244] space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 text-xs font-bold text-[#cdd6f4]">
            <span className="flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
              <span>Mixeur Audio 3 Canaux</span>
            </span>
            <span className="text-[11px] text-[#a6adc8] font-normal">
              Vidéo, voix off et musique
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="bg-[#181825] p-2.5 rounded-lg border border-[#313244] space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-semibold text-[#89b4fa] flex items-center gap-1">
                  <Volume2 className="w-3 h-3" />
                  <span>{isVideo ? 'Vidéo Originale' : 'Morceau Importé'}</span>
                </label>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[#89b4fa]">
                  {Math.round(originalAudioVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={originalAudioVolume}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setOriginalAudioVolume(val);
                  if (mediaRef.current) mediaRef.current.volume = val;
                }}
                className="w-full h-1.5 bg-[#313244] rounded-lg appearance-none cursor-pointer accent-[#89b4fa]"
              />
              <span className="text-[10px] text-[#6c7086] block">
                {originalAudioVolume === 0 ? 'Muet (remplacement total)' : 'Atténuation d’ambiance'}
              </span>
            </div>

            <div className="bg-[#181825] p-2.5 rounded-lg border border-[#313244] space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-semibold text-[#a6e3a1] flex items-center gap-1">
                  <Mic className="w-3 h-3" />
                  <span>Voix Off</span>
                </label>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[#a6e3a1]">
                  {Math.round(voiceVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={voiceVolume}
                onChange={(e) => setVoiceVolume(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-[#313244] rounded-lg appearance-none cursor-pointer accent-[#a6e3a1]"
              />
              <span className="text-[10px] text-[#6c7086] block">
                Présence de la narration
              </span>
            </div>

            <div className="bg-[#181825] p-2.5 rounded-lg border border-[#fbbf24]/30 space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-semibold text-[#fbbf24] flex items-center gap-1">
                  <Music className="w-3 h-3" />
                  <span>Fond Sonore</span>
                </label>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[#fbbf24]">
                  {Math.round(musicVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                disabled={selectedMusicId === '__NONE__'}
                className="w-full h-1.5 bg-[#313244] rounded-lg appearance-none cursor-pointer accent-[#fbbf24] disabled:opacity-40"
              />
              <span className="text-[10px] text-[#6c7086] block">
                {selectedMusicId === '__NONE__' ? 'Aucun fond sélectionné' : 'Volume musical'}
              </span>
            </div>
          </div>
        </div>

        {/* Unified Video Creator, Exporter & Project Saver (Works for Video Dubbing OR Audio + Voiceover + Image + Subtitles) */}
        <div className="pt-3 border-t border-[#313244] space-y-3 bg-[#11111b]/60 p-3.5 rounded-xl">
          {/* Champ explicite pour renommer la vidéo mixée / exportée */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-xs font-semibold text-[#cdd6f4] flex items-center gap-1.5 shrink-0">
              <Edit2 className="w-3.5 h-3.5 text-[#f9e2af]" />
              <span>Nom du fichier vidéo :</span>
            </label>
            <div className="flex-1 flex items-center gap-1.5 bg-[#181825] border border-[#313244] focus-within:border-[#f9e2af] rounded-xl px-3 py-1.5">
              <input
                type="text"
                value={customExportTitle}
                onChange={(e) => setCustomExportTitle(e.target.value)}
                placeholder={`${resolveExportFileBase().base} (modifiable)`}
                aria-label="Nom personnalisé du fichier vidéo exporté"
                className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[#cdd6f4] placeholder-[#6c7086] focus:outline-none"
              />
              <span className="text-[11px] font-mono text-[#a6adc8] shrink-0">.mp4</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#cdd6f4]">
              <input
                type="checkbox"
                checked={burnSubtitlesInExport}
                onChange={(e) => setBurnSubtitlesInExport(e.target.checked)}
                className="w-4 h-4 rounded text-[#89b4fa] focus:ring-0 cursor-pointer accent-[#89b4fa]"
              />
              <span>Incruster les sous-titres dans la vidéo finale (Hardsub)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportEditedVideo}
                disabled={isExportingVideo || (!file && !voiceoverAudioBlob && (!musicAudioBlob || selectedMusicId === '__NONE__'))}
                className="min-h-[44px] px-5 py-2.5 bg-[#a6e3a1] hover:opacity-95 text-[#11111b] rounded-xl text-xs font-bold transition-all disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                {isExportingVideo ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{exportProgressMsg || 'Création vidéo MP4...'}</span>
                  </>
                ) : (
                  <>
                    <Film className="w-4 h-4" />
                    <span>
                      {isVideo
                        ? subtitleOnlyFromVideo
                          ? 'Exporter la Vidéo Sous-titrée (.MP4)'
                          : 'Créer & Exporter la Vidéo (.MP4)'
                        : `Créer la Vidéo Sous-titrée (${videoAspectFormat} .MP4)`}
                    </span>
                  </>
                )}
              </button>

              {exportedVideoUrl && exportedVideoBlob && onSaveAssetToProject && (
                <button
                  type="button"
                  onClick={handleSaveExportedVideoToProject}
                  className="min-h-[44px] px-4 py-2.5 bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] border border-[#89b4fa]/40 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Enregistrer dans &quot;{activeProjectName || 'Doublage_Video'}&quot;</span>
                </button>
              )}
            </div>
          </div>

          {!file && !voiceoverAudioBlob && (!musicAudioBlob || selectedMusicId === '__NONE__') && (
            <p className="text-[11px] text-[#a6adc8]">
              Importez un morceau audio (étape 1) ou une voix off (étape 2) pour activer la création vidéo MP4.
            </p>
          )}

          {exportedVideoUrl && exportedVideoBlob && (
            <div className="p-3 bg-[#181825] rounded-xl border border-[#a6e3a1]/45 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#a6e3a1] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Vidéo MP4 créée ({(exportedVideoBlob.size / (1024 * 1024)).toFixed(2)} Mo)</span>
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const { base, isCustom } = resolveExportFileBase();
                      const outName = isCustom ? `${base}.mp4` : `${base}_voxart.mp4`;
                      void presentReadyDownload(exportedVideoBlob, outName);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-[#a6e3a1] text-[#11111b] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Télécharger MP4</span>
                  </button>
                  {onSaveAssetToProject && (
                    <button
                      type="button"
                      onClick={handleSaveExportedVideoToProject}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-[#89b4fa]/20 text-[#89b4fa] border border-[#89b4fa]/40 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Sauver dans Projet</span>
                    </button>
                  )}
                </div>
              </div>
              <video
                controls
                playsInline
                src={exportedVideoUrl}
                className="w-full max-h-[320px] rounded-lg bg-black border border-[#313244]"
              />
            </div>
          )}
        </div>
      </div>

      {/* 3. Sous-titres Synchronisés & Réglages Timeline */}
      <div
        ref={subtitlesSectionRef}
        className="space-y-3 p-4 bg-[#181825] rounded-2xl border border-[#313244]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#313244]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#89b4fa]" />
            <h3 className="text-sm font-bold text-white tabular-nums">
              3. Sous-titres synchronisés ({segments.length} segments)
            </h3>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowSubtitleConfigPanel(prev => !prev)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                showSubtitleConfigPanel
                  ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa]'
                  : 'bg-[#313244] text-[#cdd6f4] border-[#45475a] hover:bg-[#45475a]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Réglages Lisibilité</span>
            </button>

            <button
              type="button"
              onClick={handleAddSegment}
              className="min-h-[36px] px-3 py-1.5 bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter segment</span>
            </button>

            {segments.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={exportCurrentAsSRT}
                  className="min-h-[36px] px-3 py-1.5 bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] border border-[#89b4fa]/35 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.SRT</span>
                </button>
                <button
                  type="button"
                  onClick={exportCurrentAsVTT}
                  className="min-h-[36px] px-3 py-1.5 bg-[#a6e3a1]/15 hover:bg-[#a6e3a1]/25 text-[#a6e3a1] border border-[#a6e3a1]/35 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.VTT</span>
                </button>
                {onSaveAssetToProject && (
                  <button
                    type="button"
                    onClick={handleSaveSubtitlesToProject}
                    className="min-h-[36px] px-3 py-1.5 bg-[#cba6f7]/15 hover:bg-[#cba6f7]/25 text-[#cba6f7] border border-[#cba6f7]/35 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Sauver SRT</span>
                  </button>
                )}
              </>
            )}

            {onInsertTextToStudio && rawText && (
              <button
                type="button"
                onClick={() => onInsertTextToStudio(rawText)}
                className="min-h-[36px] px-3 py-1.5 bg-[#f9e2af]/15 hover:bg-[#f9e2af]/25 text-[#f9e2af] border border-[#f9e2af]/35 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Studio Vocal</span>
              </button>
            )}
          </div>
        </div>

        {/* Traduction des sous-titres et doublage voix off IA */}
        <div className="p-3 bg-[#11111b]/80 rounded-xl border border-[#313244] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Languages className="w-4 h-4 text-[#89b4fa] shrink-0" />
            <label className="text-xs font-semibold text-[#cdd6f4] shrink-0">
              Traduire vers :
            </label>
            <select
              value={translationTargetLang}
              onChange={(e) => setTranslationTargetLang(e.target.value)}
              disabled={isTranslating || isGeneratingVoiceover}
              aria-label="Langue cible de traduction"
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#181825] border border-[#45475a] text-xs font-medium text-white focus:outline-none focus:border-[#89b4fa] cursor-pointer disabled:opacity-50"
            >
              <option value="Français">Français</option>
              <option value="English">English</option>
              <option value="Wolof">Wolof</option>
              <option value="Español">Español</option>
              <option value="Arabe">Arabe</option>
            </select>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void handleTranslateContent(false)}
              disabled={isTranslating || isGeneratingVoiceover || (segments.length === 0 && !rawText.trim())}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] border border-[#89b4fa]/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {isTranslating ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Subtitles className="w-3.5 h-3.5" />
              )}
              <span>Traduire sous-titres</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTranslateContent(true)}
              disabled={isTranslating || isGeneratingVoiceover || (segments.length === 0 && !rawText.trim())}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#a6e3a1]/15 hover:bg-[#a6e3a1]/25 text-[#a6e3a1] border border-[#a6e3a1]/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {isTranslating || isGeneratingVoiceover ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>Traduire + Voix off IA</span>
            </button>

            {originalBeforeTranslation && (
              <button
                type="button"
                onClick={handleRestoreOriginalBeforeTranslation}
                disabled={isTranslating}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                title="Revenir aux sous-titres et au texte avant traduction"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Original</span>
              </button>
            )}
          </div>
        </div>

        {/* Panneau repliable de configuration des sous-titres */}
        {showSubtitleConfigPanel && (
          <div className="p-4 bg-[#11111b] rounded-xl border border-[#89b4fa]/35 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#89b4fa]">
              <span>Paramètres de Lisibilité & Synchronisation SRT</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    if (segments.length === 0) return;
                    const span = voiceoverDuration > 1 ? voiceoverDuration : (duration > 1 ? duration : segments.length * 3);
                    const chunkTime = span / segments.length;
                    let cursor = Math.max(0, voiceDelaySeconds);
                    const updated = segments.map((seg) => {
                      const start = Number(cursor.toFixed(2));
                      const end = Number((cursor + Math.max(1.2, chunkTime - 0.05)).toFixed(2));
                      cursor = end + 0.05;
                      return { ...seg, start, end };
                    });
                    setSegments(updated);
                    addToast("Sous-titres étalés uniformément sur la durée de la voix.", "success");
                  }}
                  disabled={segments.length === 0}
                  className="px-2.5 py-1 rounded bg-[#89b4fa]/20 border border-[#89b4fa]/40 text-[11px] text-[#89b4fa] font-semibold hover:bg-[#89b4fa]/30 disabled:opacity-40 cursor-pointer"
                >
                  Étaler uniformément
                </button>
                <button
                  type="button"
                  onClick={() => updateSyncOffsetSec(syncOffsetSec - 0.2)}
                  disabled={segments.length === 0}
                  className="px-2 py-1 rounded bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4] hover:border-[#89b4fa] disabled:opacity-40 cursor-pointer"
                >
                  Décaler -0.2s
                </button>
                <span className="px-2 py-1 rounded bg-[#181825] border border-[#89b4fa]/40 text-[11px] font-mono text-[#89b4fa]">
                  {syncOffsetSec > 0 ? `+${syncOffsetSec.toFixed(2)}s` : `${syncOffsetSec.toFixed(2)}s`}
                </span>
                <button
                  type="button"
                  onClick={() => updateSyncOffsetSec(syncOffsetSec + 0.2)}
                  disabled={segments.length === 0}
                  className="px-2 py-1 rounded bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4] hover:border-[#89b4fa] disabled:opacity-40 cursor-pointer"
                >
                  Décaler +0.2s
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs text-[#a6adc8] mb-1">
                  <span>Durée minimale par sous-titre :</span>
                  <span className="font-mono tabular-nums font-bold text-[#89b4fa]">{minSubtitleDuration.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={5.0}
                  step={0.5}
                  value={minSubtitleDuration}
                  onChange={(e) => setMinSubtitleDuration(parseFloat(e.target.value))}
                  className="w-full accent-[#89b4fa]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#a6adc8] mb-1">
                  <span>Caractères max par ligne :</span>
                  <span className="font-mono tabular-nums font-bold text-[#f9e2af]">{maxCharsPerLine} car.</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={70}
                  step={1}
                  value={maxCharsPerLine}
                  onChange={(e) => setMaxCharsPerLine(parseInt(e.target.value, 10))}
                  className="w-full accent-[#f9e2af]"
                />
              </div>
            </div>

            {/* Réglages d'affichage & opacité du fond des sous-titres (synchronisés avec Réglages & Export MP4) */}
            <div className="pt-3 border-t border-[#313244] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#f9e2af]">
                  Affichage & Opacité du fond des sous-titres
                </span>
                <div className="flex items-center gap-1">
                  {[0, 35, 65, 85, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateSubtitleBgOpacity(preset)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                        subtitleBgOpacity === preset
                          ? 'bg-[#f9e2af]/20 border-[#f9e2af] text-[#f9e2af]'
                          : 'bg-[#181825] border-[#313244] text-[#a6adc8] hover:text-white'
                      }`}
                    >
                      {preset === 0 ? 'Transparent' : `${preset}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <div>
                  <div className="flex justify-between text-[11px] text-[#a6adc8] mb-1">
                    <span>Opacité du fond :</span>
                    <span className="font-mono tabular-nums font-bold text-[#f9e2af]">
                      {subtitleBgOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={subtitleBgOpacity}
                    onChange={(e) => updateSubtitleBgOpacity(parseInt(e.target.value, 10))}
                    className="w-full accent-[#f9e2af] cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#a6adc8] mb-1">
                    Teinte du fond :
                  </label>
                  <select
                    value={subtitleBgTint}
                    onChange={(e) => updateSubtitleBgTint(e.target.value as SubtitleBgTintOption)}
                    className="w-full min-h-[32px] px-2.5 py-1 rounded-lg bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4] cursor-pointer"
                  >
                    <option value="auto">Auto (selon le thème)</option>
                    <option value="black">Noir pur</option>
                    <option value="obsidian">Obsidienne</option>
                    <option value="amber">Ambre foncé</option>
                    <option value="navy">Bleu nuit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#a6adc8] mb-1">
                    Forme du cadre :
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'rounded', label: 'Arrondi' },
                        { id: 'sharp', label: 'Carré' },
                        { id: 'pill', label: 'Pilule' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateSubtitleCornerStyle(opt.id)}
                        className={`min-h-[32px] px-2 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          subtitleCornerStyle === opt.id
                            ? 'bg-[#89b4fa]/20 border-[#89b4fa] text-[#89b4fa]'
                            : 'bg-[#181825] border-[#313244] text-[#a6adc8] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateSubtitleOutline(!subtitleOutline)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      subtitleOutline
                        ? 'bg-[#a6e3a1]/15 border-[#a6e3a1]/50 text-[#a6e3a1]'
                        : 'bg-[#181825] border-[#313244] text-[#a6adc8]'
                    }`}
                  >
                    Contour texte : {subtitleOutline ? 'Activé' : 'Désactivé'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSubtitleUppercase(!subtitleUppercase)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      subtitleUppercase
                        ? 'bg-[#f9e2af]/15 border-[#f9e2af]/50 text-[#f9e2af]'
                        : 'bg-[#181825] border-[#313244] text-[#a6adc8]'
                    }`}
                  >
                    MAJUSCULES : {subtitleUppercase ? 'Oui' : 'Non'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleApplySubtitleConfig}
                  className="px-4 py-2 rounded-lg bg-[#89b4fa] text-[#11111b] font-bold text-xs hover:bg-[#b4befe] transition-all cursor-pointer"
                >
                  Appliquer aux sous-titres actuels
                </button>
              </div>
            </div>
          </div>
        )}

        {segments.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#a6adc8] border border-dashed border-[#313244] rounded-xl space-y-2">
            <p>Aucun sous-titre pour le moment.</p>
            <p className="text-[11px] text-[#6c7086]">
              Extrayez les sous-titres depuis votre vidéo ou voix off, générez-les depuis votre script, ou ajoutez un segment manuellement.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {segments.map((seg, idx) => {
              const isActive = currentTime >= seg.start && currentTime <= seg.end;
              const isEditing = editingSegmentIdx === idx;

              return (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border transition-all flex flex-col gap-2 ${
                    isActive
                      ? 'bg-[#89b4fa]/15 border-[#89b4fa]'
                      : 'bg-[#11111b] border-[#313244] hover:border-[#45475a]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div
                      onClick={() => !isEditing && handleMediaSeek(seg.start)}
                      className="cursor-pointer flex-1 flex flex-col sm:flex-row sm:items-center gap-2.5"
                    >
                      <span className="font-mono tabular-nums text-[11px] px-2 py-1 rounded bg-[#313244] text-[#a6adc8] shrink-0 font-semibold inline-flex items-center gap-1 w-fit">
                        <Play className="w-2.5 h-2.5 text-[#89b4fa]" />
                        {secondsToSRT(seg.start).slice(3, 8)} → {secondsToSRT(seg.end).slice(3, 8)}
                      </span>

                      {isEditing ? (
                        <input
                          type="text"
                          value={seg.text}
                          onChange={(e) => handleUpdateSegment(idx, { text: e.target.value })}
                          autoFocus
                          className="flex-1 p-1.5 bg-[#181825] border border-[#89b4fa] rounded text-xs text-white focus:outline-none"
                        />
                      ) : (
                        <span className={`text-xs whitespace-pre-line ${isActive ? 'text-[#89b4fa] font-bold' : 'text-[#cdd6f4]'}`}>
                          {seg.text}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                      {(() => {
                        const galleryImgs = visualGallery.filter((g) => g.type === 'image');
                        if (galleryImgs.length <= 1) return null;
                        const selIdx = selectedVisualId
                          ? galleryImgs.findIndex((g) => g.id === selectedVisualId)
                          : coverImageUrl
                          ? galleryImgs.findIndex((g) => g.url === coverImageUrl)
                          : 0;
                        const targetImgIdx = selIdx > 0 ? selIdx : 1;
                        return (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              const snapSec = Math.round(Math.max(0.3, seg.start) * 10) / 10;
                              updateSlideStartTime(targetImgIdx, snapSec);
                              addToast(
                                `Image #${targetImgIdx + 1} calée à ${snapSec.toFixed(1)}s sur ce sous-titre !`,
                                'success'
                              );
                            }}
                            className="p-1.5 rounded-lg text-[11px] text-[#f59e0b] hover:bg-[#f59e0b]/20 cursor-pointer flex items-center gap-0.5"
                            title={`Placer l'image #${targetImgIdx + 1} exactement à ${seg.start.toFixed(1)}s`}
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span className="text-[10px] font-bold">#{targetImgIdx + 1}</span>
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => setEditingSegmentIdx(isEditing ? null : idx)}
                        className={`p-1.5 rounded-lg text-[11px] cursor-pointer ${isEditing ? 'bg-[#89b4fa] text-[#11111b]' : 'text-[#a6adc8] hover:text-[#89b4fa] hover:bg-[#313244]'}`}
                        title="Modifier texte et timing"
                      >
                        {isEditing ? <Check className="w-3.5 h-3.5" /> : <Edit2 className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(seg.text, `seg-${idx}`)}
                        className="p-1.5 text-[#a6adc8] hover:text-[#a6e3a1] hover:bg-[#313244] rounded-lg text-[11px] cursor-pointer"
                        title="Copier ce segment"
                      >
                        {copiedKey === `seg-${idx}` ? <Check className="w-3.5 h-3.5 text-[#a6e3a1]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSegment(idx)}
                        className="p-1.5 text-[#a6adc8] hover:text-red-400 hover:bg-red-500/10 rounded-lg text-[11px] cursor-pointer"
                        title="Supprimer ce segment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[#313244] text-[11px]">
                      <label className="flex items-center gap-1.5 text-[#a6adc8]">
                        <span>Début (s) :</span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          value={Number(seg.start.toFixed(2))}
                          onChange={(e) => {
                            const val = Math.max(0, parseFloat(e.target.value) || 0);
                            handleUpdateSegment(idx, { start: val, end: Math.max(val + 0.4, seg.end) });
                          }}
                          className="w-20 px-2 py-1 rounded bg-[#181825] border border-[#45475a] font-mono tabular-nums text-white"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[#a6adc8]">
                        <span>Fin (s) :</span>
                        <input
                          type="number"
                          step={0.1}
                          min={seg.start + 0.4}
                          value={Number(seg.end.toFixed(2))}
                          onChange={(e) => {
                            const val = Math.max(seg.start + 0.4, parseFloat(e.target.value) || seg.start + 1);
                            handleUpdateSegment(idx, { end: val });
                          }}
                          className="w-20 px-2 py-1 rounded bg-[#181825] border border-[#45475a] font-mono tabular-nums text-white"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Raw continuous text view */}
      {rawText && (
        <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#89b4fa]" />
              <span>Texte intégral fluide</span>
            </h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyToClipboard(rawText, 'raw-full')}
                className="px-2.5 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'raw-full' ? <Check className="w-3 h-3 text-[#a6e3a1]" /> : <Copy className="w-3 h-3" />}
                <span>Copier tout le texte</span>
              </button>
              {onInsertTextToAgent && (
                <button
                  type="button"
                  onClick={() => onInsertTextToAgent(rawText)}
                  className="px-2.5 py-1 bg-[#89b4fa]/20 hover:bg-[#89b4fa]/30 text-[#89b4fa] rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Analyser avec l'Agent IA</span>
                </button>
              )}
            </div>
          </div>
          <p className="text-xs text-[#cdd6f4] leading-relaxed bg-[#11111b] p-3 rounded-lg border border-[#313244] max-h-36 overflow-y-auto font-sans">
            {rawText}
          </p>
        </div>
      )}

      {/* Transcription & Subtitles History Section */}
      <div className="space-y-3 pt-4 border-t border-[#313244]">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 w-4 h-4 text-[#a6adc8]" />
            <input
              type="text"
              placeholder="Rechercher dans l'historique des vidéos et sous-titres..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 p-2.5 bg-[#181825] border border-[#313244] rounded-xl text-xs focus:outline-none focus:border-[#89b4fa]"
            />
          </div>

          <button
            type="button"
            onClick={exportAllAsZip}
            disabled={filteredHistory.length === 0}
            className="px-4 py-2.5 bg-[#a6e3a1] text-[#11111b] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#94e2d5] transition-all disabled:opacity-50 shadow-md cursor-pointer"
          >
            <FolderDown className="w-4 h-4" />
            <span>Exporter Tout en ZIP</span>
          </button>
        </div>

        <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
          {filteredHistory.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6c7086] border border-dashed border-[#313244] rounded-xl">
              Aucun fichier dans l'historique pour le moment.
            </div>
          ) : (
            filteredHistory.map(item => (
              <div
                key={item.id}
                className="p-3 bg-[#181825] rounded-xl border border-[#313244] flex items-center justify-between gap-3 hover:border-[#45475a] transition-all"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <div className="p-2 rounded-lg bg-[#313244] text-[#89b4fa] shrink-0">
                    {item.type === 'video' ? <Video className="w-4 h-4" /> : <Music className="w-4 h-4" />}
                  </div>
                  <div className="truncate">
                    <p className="text-xs font-bold text-white truncate">{item.name}</p>
                    <p className="text-[10px] text-[#a6adc8] truncate">{item.date || 'Récemment'} · {item.transcription.slice(0, 50)}...</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.srtContent) {
                        const blob = new Blob([item.srtContent], { type: 'application/x-subrip;charset=utf-8' });
                        void triggerSafeDownload(blob, `${item.name.replace(/\.[^/.]+$/, '')}.srt`);
                        addToast('.SRT téléchargé', 'success');
                      }
                    }}
                    className="p-1.5 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded-lg text-xs cursor-pointer"
                    title="Télécharger les sous-titres .SRT"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistory(prev => prev.filter(h => h.id !== item.id))}
                    className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-all cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <VisualTransitionStudioModal
        isOpen={transitionStudioModal.isOpen}
        onClose={() => setTransitionStudioModal((prev) => ({ ...prev, isOpen: false }))}
        slides={(() => {
          const imgItems: VisualSlidePreviewItem[] = visualGallery
            .filter((g) => g.type === 'image')
            .map((g) => ({ id: g.id, name: g.name, src: g.url }));
          if (imgItems.length === 0 && coverImageUrl) {
            imgItems.push({
              id: 'cover_active',
              name: coverImageLabel || 'Visuel',
              src: coverImageUrl,
            });
          }
          return imgItems;
        })()}
        initialPairIndex={transitionStudioModal.pairIndex}
        initialAspectFormat={videoAspectFormat}
        transitionStyle={transitionStyle}
        animationStyle={animationStyle}
        effectStyle={effectStyle}
        effectIntensity={effectIntensity}
        perPairTransitions={perPairTransitions}
        onChangeGlobalTransition={updateTransitionStyle}
        onChangePairTransition={updatePairTransition}
        onChangeAnimation={updateAnimationStyle}
        onChangeEffect={updateEffectStyle}
        onChangeEffectIntensity={updateEffectIntensity}
      />

      {showProjectPickerModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowProjectPickerModal(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[#181825] border border-[#313244] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#313244] flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Folder className="w-4 h-4 text-[#89b4fa]" />
                <span>Choisir un projet</span>
              </div>
              <button
                type="button"
                onClick={() => setShowProjectPickerModal(false)}
                className="p-1.5 rounded-lg text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {projectNames.length > 5 && (
              <div className="px-4 pt-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#a6adc8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={projectSearchQuery}
                    onChange={(e) => setProjectSearchQuery(e.target.value)}
                    placeholder="Filtrer..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-white focus:outline-none focus:border-[#89b4fa]"
                  />
                </div>
              </div>
            )}

            <div className="p-3 overflow-y-auto space-y-1.5">
              {projectNames
                .filter((p) =>
                  !projectSearchQuery.trim()
                    ? true
                    : p.toLowerCase().includes(projectSearchQuery.trim().toLowerCase())
                )
                .map((p) => {
                  const totalAssets =
                    (library?.[p]?.videos?.length || 0) +
                    (library?.[p]?.audios?.length || 0) +
                    (library?.[p]?.texts?.length || 0);
                  const isCurrent = p === activeProjectName;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setActiveProjectName(p);
                        setShowProjectPickerModal(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#89b4fa]/15 border border-[#89b4fa]/50 text-white'
                          : 'bg-[#11111b] hover:bg-[#313244]/60 border border-transparent text-[#cdd6f4]'
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">{p}</span>
                      <span className="flex items-center gap-2 shrink-0">
                        {totalAssets > 0 && (
                          <span className="text-[11px] text-[#a6adc8] font-mono">
                            {totalAssets}
                          </span>
                        )}
                        {isCurrent && <Check className="w-3.5 h-3.5 text-[#89b4fa]" />}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
