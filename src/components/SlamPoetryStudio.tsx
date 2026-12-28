/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Mic,
  Music,
  Sparkles,
  Play,
  Pause,
  Save,
  RefreshCw,
  Subtitles,
  Image as ImageIcon,
  ArrowLeft,
  ArrowRight,
  Feather,
  Download,
  Upload,
  Volume2,
  Trash2,
  Sliders,
  Film,
  FolderOpen,
  Smartphone,
  Monitor,
  Square as SquareIcon,
  FileUp,
  BookOpen,
  Clock,
  Tag,
  Layers,
  Wand2,
  Copy,
} from 'lucide-react';
import { TextToneBadge } from './TextToneBadge';
import { detectTextToneRealTime } from '../utils/textToneDetector';
import { CustomVoiceProfile } from '../types/voiceProfile';
import { SoundscapeId } from '../types/rhythm';
import {
  LibraryProjectData,
  MediaMacroType,
  MediaSubCategory,
  MEDIA_SUBCATEGORY_LIST,
  getSubCategoryMeta,
  inferMediaSubCategory,
} from '../types/media';
import {
  BASE_GEMINI_VOICES,
  extractCustomVoiceId,
  isCustomVoiceId,
  toCustomVoiceOptionId,
  resolveVoicePayloadForTTS,
} from '../utils/customVoiceStorage';
import {
  getAuthorBioForId3,
  getIncludeRichProjectId3Preference,
  setIncludeRichProjectId3Preference,
} from '../utils/audioMetadata';
import { authFetch, apiAuthStore, safeJsonResponse } from '../services/apiAuth';
import { cleanTextForSpeech } from '../utils/textCleaner';
import {
  buildSlamSubtitles,
  buildWordPlaybackTimeline,
  computeAutoTempoForDuration,
  computeSlamMetrics,
  formatMinutesSeconds,
} from '../utils/slamMetrics';
import {
  analyzeVoiceSpeechEnvelope,
  type VoiceSpeechProfile,
} from '../utils/voiceSubtitleAligner';
import {
  DEFAULT_SOUNDSCAPES,
  TRADITIONAL_RHYTHM_PRESETS,
  playContinuousSoundscape,
  renderCompositionToWav,
} from '../utils/africanAudioEngine';
import {
  adaptAudioDurationToTarget,
  audioBufferToWavBlob,
  compressAudioForVideoUpload,
  compressWavForUpload,
  exportAudioBlobAsMp3,
  exportAudioBlobAsWav,
  exportAudioDataAsWav,
  materializeFileSafely,
  presentReadyDownload,
  readSourceUrlToArrayBuffer,
  saveImageToPhoneGallery,
  triggerSafeDownload,
} from '../utils/audioExport';
import { compileSlamVideoInBrowser } from '../utils/clientVideoCompiler';
import {
  KEMAN_SEAL_IMAGE_URL,
  KEMAN_SEAL_ANIMATED_GIF_URL,
  KEMAN_SEAL_INTRO_VIDEO_URL,
  drawKemanSealOverlay,
  loadKemanSealImage,
  stampKemanSealOnImageUrl,
} from '../utils/kemanSeal';
import { renderStudioMixWithDucking } from '../utils/audioDuckingEngine';
import { SlamPoetryEditor } from './SlamPoetryEditor';
import { LiteraryExpertAssistant } from './LiteraryExpertAssistant';
import { LibraryMediaPickerModal, PickedLibraryMediaItem } from './LibraryMediaPickerModal';
import { ResolvedImage, useResolvedMediaUrl } from './ResolvedMedia';
import {
  getAudioBlob,
  getMediaBlobByUri,
  isIdbMediaUri,
  offloadHeavyMediaDataUrl,
  resolveMediaSourceUrl,
  saveAudioBlob,
  saveMediaBlob,
} from '../utils/indexedDBStorage';
import {
  loadSessionRecoverySnapshot,
  saveRecoveryVoiceBlob,
  saveSlamDraftSnapshot,
  saveSlamProjectDraft,
  loadSlamProjectDraft,
  VisualMediaItem,
} from '../utils/sessionRecovery';
import {
  computeActiveSlideState,
  computeSlideTimelineSlots,
  duplicateSlideRecordIndex,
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
  SUBTITLE_VISUAL_SETTINGS_EVENT,
  swapSlideRecordIndices,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
  type SubtitleBgTintOption,
  type SubtitleCornerStyleOption,
} from '../utils/subtitleSettings';
import {
  SlideshowStageView,
  VisualTransitionStudioModal,
  type VisualSlidePreviewItem,
} from './VisualTransitionStudioModal';
import { InlineVisualStudioDrawer } from './InlineVisualStudioDrawer';
import { SlideDurationEditorBar } from './SlideDurationEditorBar';
import { VoiceoverWaveformTimeline } from './VoiceoverWaveformTimeline';
import { AudioTransductionPanel } from './AudioTransductionPanel';
import { SongSequenceStudioPanel } from './SongSequenceStudioPanel';

interface SlamPoetryStudioProps {
  apiKey: string;
  customVoices: CustomVoiceProfile[];
  library: Record<string, LibraryProjectData>;
  addToast: (msg: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  onSaveAssetToProject: (
    projectName: string,
    category: 'audios' | 'texts' | 'videos' | 'images',
    name: string,
    data: string,
    subCategory?: MediaSubCategory
  ) => void;
  onCreateProject?: (projectName: string) => void;
  onBackToHome: () => void;
  onGoBack?: () => void;
  onOpenVoiceSettings?: () => void;
}

interface Segment {
  start: number;
  end: number;
  text: string;
}

const DEFAULT_POEM_TEXT = `Dans l'écho des ruelles où le temps suspend son vol, [respiration]
Les mots s'entrechoquent et résonnent sur le sol.
[emphase]Slam de l'âme[/emphase], poésie des temps modernes et profonds, [pause]
Nous naviguons ensemble au cœur de nos horizons.`;

function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

function sanitizeFileSlug(raw: string, fallback = 'VoxArt_Slam'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || fallback;
}

function triggerFileDownload(blob: Blob, filename: string) {
  void triggerSafeDownload(blob, filename);
}

function generatePoeticArtworkDataUrl(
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

  const seed = (title + prompt).split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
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

  // Atmospheric glowing halo orbs
  for (let i = 0; i < 5; i++) {
    const x = ((seed * (i + 3) * 137) % Math.max(200, width - 160)) + 80;
    const y = ((seed * (i + 5) * 89) % Math.max(200, height - 160)) + 80;
    const r = 130 + ((seed + i * 47) % 180);
    const orb = ctx.createRadialGradient(x, y, 8, x, y, r);
    orb.addColorStop(0, i % 2 === 0 ? `${c3}55` : '#89b4fa44');
    orb.addColorStop(1, 'transparent');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle concentric acoustic rings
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

async function measureAudioBlobDurationSec(blob: Blob): Promise<number> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const ab = await blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        if (decoded?.duration && Number.isFinite(decoded.duration) && decoded.duration > 0) {
          return decoded.duration;
        }
      } catch {
        // fallback to <audio>
      } finally {
        ctx.close().catch(() => {});
      }
    }
  } catch {
    // ignore
  }
  return await new Promise<number>((resolve) => {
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

export const SlamPoetryStudio: React.FC<SlamPoetryStudioProps> = ({
  apiKey,
  customVoices,
  library,
  addToast,
  onSaveAssetToProject,
  onCreateProject,
  onBackToHome,
  onGoBack,
  onOpenVoiceSettings,
}) => {
  const initialSlamDraftRef = useRef(loadSessionRecoverySnapshot()?.slamDraft);
  const projectNames = useMemo(() => Object.keys(library || {}), [library]);
  const [selectedProject, setSelectedProject] = useState<string>(
    () => initialSlamDraftRef.current?.selectedProject || projectNames[0] || 'Projet_Slam'
  );
  const [newProjectInput, setNewProjectInput] = useState('');
  const [showNewProjInput, setShowNewProjInput] = useState(false);

  const availableProjects = useMemo(() => {
    const base = projectNames.length > 0 ? [...projectNames] : ['Projet_Slam'];
    if (selectedProject && selectedProject !== '__NEW__' && !base.includes(selectedProject)) {
      base.unshift(selectedProject);
    }
    return base;
  }, [projectNames, selectedProject]);

  const handleSelectProject = (projName: string) => {
    if (projName === '__NEW__') {
      setShowNewProjInput(true);
      return;
    }
    setSelectedProject(projName);

    const projDraft = loadSlamProjectDraft(projName);
    if (projDraft) {
      if (projDraft.poemTitle) setPoemTitle(projDraft.poemTitle);
      if (projDraft.poemText) setPoemText(projDraft.poemText);
      if (typeof projDraft.cadenceWpm === 'number') setCadenceWpm(projDraft.cadenceWpm);
      if (typeof projDraft.targetDurationSec === 'number') setTargetDurationSec(projDraft.targetDurationSec);
      if (projDraft.selectedVoice) setSelectedVoice(projDraft.selectedVoice);
      if (projDraft.visualMediaList) setVisualMediaList(projDraft.visualMediaList);
      if (projDraft.bgMusicTitle) setBgMusicTitle(projDraft.bgMusicTitle);
      if (typeof projDraft.bgMusicVolume === 'number') setBgMusicVolume(projDraft.bgMusicVolume);
      if (typeof projDraft.voiceVolume === 'number') setVoiceVolume(projDraft.voiceVolume);
      if (projDraft.subtitleStyle) setSubtitleStyle(projDraft.subtitleStyle);
      if (projDraft.subtitlePosition) setSubtitlePosition(projDraft.subtitlePosition);
      if (projDraft.subtitleSize) setSubtitleSize(projDraft.subtitleSize);
      if (typeof projDraft.syncOffsetSec === 'number') setSyncOffsetSec(projDraft.syncOffsetSec);
      if (projDraft.transitionStyle) setTransitionStyle(projDraft.transitionStyle);
      if (projDraft.animationStyle) setAnimationStyle(projDraft.animationStyle);
      if (projDraft.effectStyle) setEffectStyle(projDraft.effectStyle);
      if (projDraft.perPairTransitions) setPerPairTransitions(projDraft.perPairTransitions);
      if (projDraft.perSlideDurations) setPerSlideDurations(projDraft.perSlideDurations);
      if (projDraft.perSlideStartTimes) setPerSlideStartTimes(projDraft.perSlideStartTimes);
      if (typeof projDraft.slideDurationSec === 'number') setSlideDurationSec(projDraft.slideDurationSec);
      if (typeof projDraft.autoFitSlidesToAudio === 'boolean') setAutoFitSlidesToAudio(projDraft.autoFitSlidesToAudio);
      if (projDraft.activeVisualType === 'video' && projDraft.activeVisualUrl) {
        setBgVideoUrl(projDraft.activeVisualUrl);
        setImageUrl(null);
        const matched = projDraft.visualMediaList?.find(
          (v) => v.type === 'video' && v.url === projDraft.activeVisualUrl
        );
        setSelectedVisualId(matched?.id || null);
      } else if (projDraft.activeVisualType === 'image' && projDraft.activeVisualUrl) {
        setImageUrl(projDraft.activeVisualUrl);
        setBgVideoUrl(null);
        const matched = projDraft.visualMediaList?.find(
          (v) => v.type === 'image' && v.url === projDraft.activeVisualUrl
        );
        setSelectedVisualId(matched?.id || null);
      }
      addToast(`Projet « ${projName} » restauré depuis la sauvegarde automatique !`, 'info');
    } else {
      const libData = library?.[projName];
      if (libData?.texts?.[0]?.content) {
        setPoemText(libData.texts[0].content);
        setPoemTitle(libData.texts[0].name.replace(/\s*\(Poème\)|\s*\(Script\)/gi, ''));
        addToast(`Texte chargé depuis la bibliothèque de « ${projName} ».`, 'info');
      }
    }

    // Restaure également la voix off générée pour ce projet depuis IndexedDB si présente
    const projKey = `slam_voice_blob_${encodeURIComponent(projName.trim())}`;
    void getAudioBlob(projKey).then(async (blob) => {
      if (blob && blob.size > 0) {
        const nextUrl = URL.createObjectURL(blob);
        setVoiceBlob(blob);
        setVoiceAudioUrl(nextUrl);
        const dur = await measureAudioBlobDurationSec(blob);
        if (dur > 0) setMeasuredVoiceDuration(dur);
      }
    });
  };

  const handleConfirmNewProject = () => {
    const trimmed = newProjectInput.trim();
    if (!trimmed) {
      addToast('Veuillez saisir un nom pour le nouveau projet.', 'info');
      return;
    }
    onCreateProject?.(trimmed);
    setSelectedProject(trimmed);
    setShowNewProjInput(false);
    setNewProjectInput('');
    setPoemTitle(`Slam_${trimmed}`);
    setPoemText(DEFAULT_POEM_TEXT);
    setVisualMediaList([]);
    setImageUrl(null);
    setBgVideoUrl(null);
    setBgVideoBlob(null);
    setBgVideoTitle(null);
    setVoiceAudioUrl(null);
    setVoiceBlob(null);
    addToast(`Nouveau projet « ${trimmed} » créé et prêt !`, 'success');
  };

  // Poem Text & Slam Cadence State (hydrated from auto-saved draft if present)
  const [poemText, setPoemText] = useState<string>(
    () => initialSlamDraftRef.current?.poemText || DEFAULT_POEM_TEXT
  );
  const [poemTitle, setPoemTitle] = useState<string>(
    () => initialSlamDraftRef.current?.poemTitle || 'Écho de l’Âme'
  );
  const [cadenceWpm, setCadenceWpm] = useState<number>(
    () => initialSlamDraftRef.current?.cadenceWpm || 130
  );
  const [targetDurationSec, setTargetDurationSec] = useState<number>(
    () => initialSlamDraftRef.current?.targetDurationSec || 30
  );
  const [showLiteraryExpert, setShowLiteraryExpert] = useState<boolean>(false);

  const estimatedMetrics = useMemo(
    () => computeSlamMetrics(poemText, cadenceWpm),
    [poemText, cadenceWpm]
  );

  // Voice State (TTS, Phone Import, or Library)
  const [selectedVoice, setSelectedVoice] = useState<string>(
    () => initialSlamDraftRef.current?.selectedVoice || 'Charon'
  );
  const [ttsModel, setTtsModel] = useState<'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'>('gemini-3.8-flash-lite-tts');
  const [ttsLanguage, setTtsLanguage] = useState<string>('Français');
  const [includeRichId3, setIncludeRichId3] = useState<boolean>(() => getIncludeRichProjectId3Preference());
  const [voiceSourceTab, setVoiceSourceTab] = useState<'tts' | 'upload' | 'library'>('tts');
  const [voiceSourceLabel, setVoiceSourceLabel] = useState<string | null>(null);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState<boolean>(false);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState<string | null>(null);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [measuredVoiceDuration, setMeasuredVoiceDuration] = useState<number | null>(null);
  const [voiceVolume, setVoiceVolume] = useState<number>(
    () => initialSlamDraftRef.current?.voiceVolume ?? 1.0
  );
  const [isAdaptingVoiceDuration, setIsAdaptingVoiceDuration] = useState<boolean>(false);

  const selectedVoiceDisplayLabel = useMemo(() => {
    if (isCustomVoiceId(selectedVoice)) {
      const id = extractCustomVoiceId(selectedVoice);
      return customVoices.find((cv) => cv.id === id)?.name || 'Voix Perso';
    }
    return selectedVoice;
  }, [selectedVoice, customVoices]);

  // Pending imported text conflict prompt (Remplacer vs Insérer)
  const [pendingImportedText, setPendingImportedText] = useState<{ name: string; content: string } | null>(null);

  // Background Music State
  const [bgMusicUrl, setBgMusicUrl] = useState<string | null>(null);
  const [bgMusicTitle, setBgMusicTitle] = useState<string | null>(
    () => initialSlamDraftRef.current?.bgMusicTitle || null
  );
  const [bgMusicDurationSec, setBgMusicDurationSec] = useState<number | null>(null);
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(
    () => initialSlamDraftRef.current?.bgMusicVolume ?? 0.28
  );
  const [bgMusicSourceTab, setBgMusicSourceTab] = useState<'studio' | 'upload' | 'library'>('studio');
  const [bgLibScope, setBgLibScope] = useState<'current' | 'all'>('all');
  const [bgLibSubFilter, setBgLibSubFilter] = useState<MediaSubCategory | 'all'>('all');
  const [isGeneratingBgMusic, setIsGeneratingBgMusic] = useState<boolean>(false);
  const [isPreviewingBgOnly, setIsPreviewingBgOnly] = useState<boolean>(false);

  // Mixed Audio State
  const [mixedAudioUrl, setMixedAudioUrl] = useState<string | null>(null);
  const [mixedBlob, setMixedBlob] = useState<Blob | null>(null);
  const [isMixingAudio, setIsMixingAudio] = useState<boolean>(false);

  // Illustration / Photo / Background Video State & Multi-Media Selection
  const [visualMediaList, setVisualMediaList] = useState<VisualMediaItem[]>(
    () => initialSlamDraftRef.current?.visualMediaList || []
  );
  const [imageUrl, setImageUrl] = useState<string | null>(() => {
    if (initialSlamDraftRef.current?.activeVisualType === 'image') {
      return initialSlamDraftRef.current.activeVisualUrl || null;
    }
    return null;
  });
  const [imageIsPhoto, setImageIsPhoto] = useState<boolean>(true);
  const [imagePrompt, setImagePrompt] = useState<string>(
    () =>
      initialSlamDraftRef.current?.imagePrompt ||
      'Afrofuturistic poetic art, neon colors, cinematic lighting, 8k'
  );
  const [isGeneratingImage, setIsGeneratingImage] = useState<boolean>(false);
  const [bgVideoUrl, setBgVideoUrl] = useState<string | null>(() => {
    if (initialSlamDraftRef.current?.activeVisualType === 'video') {
      return initialSlamDraftRef.current.activeVisualUrl || null;
    }
    return null;
  });
  const [bgVideoBlob, setBgVideoBlob] = useState<Blob | null>(null);
  const [bgVideoTitle, setBgVideoTitle] = useState<string | null>(
    () => (initialSlamDraftRef.current?.activeVisualType === 'video' ? 'Vidéo sauvegardée' : null)
  );
  const [selectedVisualId, setSelectedVisualId] = useState<string | null>(() => {
    const draftList = initialSlamDraftRef.current?.visualMediaList || [];
    const activeUrl = initialSlamDraftRef.current?.activeVisualUrl;
    const activeType = initialSlamDraftRef.current?.activeVisualType;
    if (activeUrl && draftList.length > 0) {
      const matched = draftList.find(
        (it) => it.url === activeUrl && (!activeType || it.type === activeType)
      );
      if (matched) return matched.id;
    }
    return draftList[0]?.id || null;
  });
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string | null>(() => {
    if (initialSlamDraftRef.current?.updatedAt) {
      return new Date(initialSlamDraftRef.current.updatedAt).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
    return null;
  });

  // Reusable Cross-Project Picker Modal State
  const [pickerConfig, setPickerConfig] = useState<{
    isOpen: boolean;
    target: 'text' | 'voice' | 'bg_music' | 'visual';
    title: string;
    allowedMacroTypes: MediaMacroType[];
    initialSubCategory: MediaSubCategory | 'all';
  }>({
    isOpen: false,
    target: 'text',
    title: '',
    allowedMacroTypes: ['texts'],
    initialSubCategory: 'all',
  });

  // Video Format (9:16 Vertical Smartphone by default) & Persisted Subtitle/Visual Display Settings
  const initialSubSettingsRef = useRef(loadSubtitleAndVisualSettings());
  const [videoFormat, setVideoFormat] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [showKemanSeal, setShowKemanSeal] = useState<boolean>(() => {
    try {
      return localStorage.getItem('voxart_slam_keman_seal') === 'true';
    } catch {
      return false;
    }
  });
  const toggleKemanSeal = () => {
    setShowKemanSeal((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('voxart_slam_keman_seal', String(next));
      } catch {}
      return next;
    });
  };
  const [subtitlePosition, setSubtitlePosition] = useState<'bottom' | 'center' | 'top'>(
    () => initialSlamDraftRef.current?.subtitlePosition || initialSubSettingsRef.current.position
  );
  const [subtitleStyle, setSubtitleStyle] = useState<'dark_white' | 'gold_slam' | 'neon_cyan'>(
    () => initialSlamDraftRef.current?.subtitleStyle || initialSubSettingsRef.current.slamStyle
  );
  const [subtitleSize, setSubtitleSize] = useState<'sm' | 'md' | 'lg'>(
    () => initialSlamDraftRef.current?.subtitleSize || initialSubSettingsRef.current.size
  );
  const [subtitleBgOpacity, setSubtitleBgOpacity] = useState<number>(
    () => initialSubSettingsRef.current.subtitleBgOpacity ?? 80
  );
  const [subtitleBgTint, setSubtitleBgTint] = useState<SubtitleBgTintOption>(
    () => initialSubSettingsRef.current.subtitleBgTint || 'auto'
  );
  const [subtitleOutline, setSubtitleOutline] = useState<boolean>(
    () => initialSubSettingsRef.current.subtitleOutline !== false
  );
  const [subtitleUppercase, setSubtitleUppercase] = useState<boolean>(
    () => Boolean(initialSubSettingsRef.current.subtitleUppercase)
  );
  const [subtitleCornerStyle, setSubtitleCornerStyle] = useState<SubtitleCornerStyleOption>(
    () => initialSubSettingsRef.current.subtitleCornerStyle || 'rounded'
  );
  const [syncOffsetSec, setSyncOffsetSec] = useState<number>(
    () =>
      typeof initialSlamDraftRef.current?.syncOffsetSec === 'number'
        ? initialSlamDraftRef.current.syncOffsetSec
        : initialSubSettingsRef.current.syncOffsetSec
  );
  const [transitionStyle, setTransitionStyle] = useState<SlideTransitionStyle>(
    () => initialSlamDraftRef.current?.transitionStyle || initialSubSettingsRef.current.transitionStyle
  );
  const [animationStyle, setAnimationStyle] = useState<SlideAnimationStyle>(
    () => initialSlamDraftRef.current?.animationStyle || initialSubSettingsRef.current.animationStyle
  );
  const [effectStyle, setEffectStyle] = useState<SlideEffectStyle>(
    () => initialSlamDraftRef.current?.effectStyle || initialSubSettingsRef.current.effectStyle
  );
  const [effectIntensity, setEffectIntensity] = useState<number>(
    () =>
      typeof initialSlamDraftRef.current?.effectIntensity === 'number'
        ? initialSlamDraftRef.current.effectIntensity
        : initialSubSettingsRef.current.effectIntensity
  );
  const [perPairTransitions, setPerPairTransitions] = useState<Record<number, SlideTransitionStyle>>(
    () => initialSlamDraftRef.current?.perPairTransitions || initialSubSettingsRef.current.perPairTransitions || {}
  );
  const [perSlideDurations, setPerSlideDurations] = useState<Record<number, number>>(
    () => initialSlamDraftRef.current?.perSlideDurations || initialSubSettingsRef.current.perSlideDurations || {}
  );
  const [perSlideStartTimes, setPerSlideStartTimes] = useState<Record<number, number>>(
    () => initialSlamDraftRef.current?.perSlideStartTimes || initialSubSettingsRef.current.perSlideStartTimes || {}
  );
  const [transitionStudioModal, setTransitionStudioModal] = useState<{
    isOpen: boolean;
    pairIndex: number;
  }>({ isOpen: false, pairIndex: 0 });
  const [slideDurationSec, setSlideDurationSec] = useState<number>(
    () =>
      typeof initialSlamDraftRef.current?.slideDurationSec === 'number'
        ? initialSlamDraftRef.current.slideDurationSec
        : initialSubSettingsRef.current.slideDurationSec
  );
  const [autoFitSlidesToAudio, setAutoFitSlidesToAudio] = useState<boolean>(
    () =>
      typeof initialSlamDraftRef.current?.autoFitSlidesToAudio === 'boolean'
        ? initialSlamDraftRef.current.autoFitSlidesToAudio
        : initialSubSettingsRef.current.autoFitSlidesToAudio
  );
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [videoExportProgress, setVideoExportProgress] = useState<number>(0);
  const [compiledVideoBlob, setCompiledVideoBlob] = useState<Blob | null>(null);
  const [compiledVideoUrl, setCompiledVideoUrl] = useState<string | null>(null);

  // Subtitles & Acoustic Voice Profile State
  const [segments, setSegments] = useState<Segment[]>([]);
  const [voiceSpeechProfile, setVoiceSpeechProfile] = useState<VoiceSpeechProfile | null>(null);

  // Playback State
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);

  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const textFileInputRef = useRef<HTMLInputElement | null>(null);
  const voiceFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgVideoFileInputRef = useRef<HTMLInputElement | null>(null);
  const multiMediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const playbackAnchorMsRef = useRef<number>(0);
  const lastReportedTimeRef = useRef<number>(0);

  const resolvedImageUrl = useResolvedMediaUrl(imageUrl);
  const resolvedBgVideoUrl = useResolvedMediaUrl(bgVideoUrl);
  const resolvedVoiceUrl = useResolvedMediaUrl(voiceAudioUrl);
  const resolvedBgMusicUrl = useResolvedMediaUrl(bgMusicUrl);

  // Synchronisation en direct avec les réglages globaux (Réglages & autre studio)
  useEffect(() => {
    const handleSettingsChanged = () => {
      const latest = loadSubtitleAndVisualSettings();
      setSubtitlePosition(latest.position);
      setSubtitleStyle(latest.slamStyle);
      setSubtitleSize(latest.size);
      setSubtitleBgOpacity(latest.subtitleBgOpacity ?? 80);
      setSubtitleBgTint(latest.subtitleBgTint || 'auto');
      setSubtitleOutline(latest.subtitleOutline !== false);
      setSubtitleUppercase(Boolean(latest.subtitleUppercase));
      setSubtitleCornerStyle(latest.subtitleCornerStyle || 'rounded');
      setSyncOffsetSec(latest.syncOffsetSec);
      setTransitionStyle(latest.transitionStyle);
      setAnimationStyle(latest.animationStyle);
      setEffectStyle(latest.effectStyle);
      setEffectIntensity(latest.effectIntensity);
      setPerPairTransitions(latest.perPairTransitions || {});
      setPerSlideDurations(latest.perSlideDurations || {});
      setPerSlideStartTimes(latest.perSlideStartTimes || {});
      setSlideDurationSec(latest.slideDurationSec);
      setAutoFitSlidesToAudio(latest.autoFitSlidesToAudio);
    };
    window.addEventListener(SUBTITLE_VISUAL_SETTINGS_EVENT, handleSettingsChanged);
    return () => {
      window.removeEventListener(SUBTITLE_VISUAL_SETTINGS_EVENT, handleSettingsChanged);
    };
  }, []);

  const updateSubtitlePosition = (pos: 'bottom' | 'center' | 'top') => {
    setSubtitlePosition(pos);
    saveSubtitleAndVisualSettings({ position: pos });
  };
  const updateSubtitleStyle = (style: 'dark_white' | 'gold_slam' | 'neon_cyan') => {
    setSubtitleStyle(style);
    saveSubtitleAndVisualSettings({ slamStyle: style });
  };
  const updateSubtitleSize = (sz: 'sm' | 'md' | 'lg') => {
    setSubtitleSize(sz);
    saveSubtitleAndVisualSettings({ size: sz });
  };
  const updateSubtitleBgOpacity = (op: number) => {
    const clamped = Math.round(Math.max(0, Math.min(100, op)));
    setSubtitleBgOpacity(clamped);
    saveSubtitleAndVisualSettings({ subtitleBgOpacity: clamped });
  };
  const updateSubtitleBgTint = (tint: SubtitleBgTintOption) => {
    setSubtitleBgTint(tint);
    saveSubtitleAndVisualSettings({ subtitleBgTint: tint });
  };
  const updateSubtitleOutline = (enabled: boolean) => {
    setSubtitleOutline(enabled);
    saveSubtitleAndVisualSettings({ subtitleOutline: enabled });
  };
  const updateSubtitleUppercase = (enabled: boolean) => {
    setSubtitleUppercase(enabled);
    saveSubtitleAndVisualSettings({ subtitleUppercase: enabled });
  };
  const updateSubtitleCornerStyle = (corner: SubtitleCornerStyleOption) => {
    setSubtitleCornerStyle(corner);
    saveSubtitleAndVisualSettings({ subtitleCornerStyle: corner });
  };
  const updateSyncOffsetSec = (nextOffset: number) => {
    const clamped = Math.round(Math.max(-3.0, Math.min(3.0, nextOffset)) * 20) / 20;
    setSyncOffsetSec(clamped);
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

  // Liste résolue des images dans l'ordre exact gauche -> droite organisé par l'utilisateur
  const [resolvedSlideItems, setResolvedSlideItems] = useState<VisualSlidePreviewItem[]>([]);
  const resolvedSlideshowUrls = useMemo(
    () => resolvedSlideItems.map((it) => it.src),
    [resolvedSlideItems]
  );
  const rawImageItems = useMemo(
    () => visualMediaList.filter((item) => item.type === 'image'),
    [visualMediaList]
  );
  const activeSelectedImgIdx = useMemo(() => {
    if (rawImageItems.length === 0) return 0;
    if (selectedVisualId) {
      const byId = rawImageItems.findIndex((it) => it.id === selectedVisualId);
      if (byId >= 0) return byId;
    }
    const matched = imageUrl ? rawImageItems.findIndex((it) => it.url === imageUrl) : -1;
    return matched >= 0 ? matched : 0;
  }, [rawImageItems, selectedVisualId, imageUrl]);

  const getVisualInsertionIndices = (list: VisualMediaItem[]) => {
    if (list.length === 0) {
      return { insertListIdx: 0, insertImgIdx: 0 };
    }
    let selectedListIdx = selectedVisualId
      ? list.findIndex((it) => it.id === selectedVisualId)
      : -1;
    if (selectedListIdx < 0 && imageUrl) {
      selectedListIdx = list.findIndex((it) => it.type === 'image' && it.url === imageUrl);
    }
    if (selectedListIdx < 0 && bgVideoUrl) {
      selectedListIdx = list.findIndex((it) => it.type === 'video' && it.url === bgVideoUrl);
    }
    if (selectedListIdx < 0) {
      const firstImgIdx = list.findIndex((it) => it.type === 'image');
      selectedListIdx = firstImgIdx >= 0 ? firstImgIdx : list.length - 1;
    }
    const insertListIdx = Math.min(list.length, selectedListIdx + 1);
    const insertImgIdx = list.slice(0, insertListIdx).filter((it) => it.type === 'image').length;
    return { insertListIdx, insertImgIdx };
  };

  const insertVisualItemsAfterSelected = (itemsToInsert: VisualMediaItem[]) => {
    if (itemsToInsert.length === 0) return;
    const { insertListIdx, insertImgIdx } = getVisualInsertionIndices(visualMediaList);
    const nextList = [...visualMediaList];
    nextList.splice(insertListIdx, 0, ...itemsToInsert);
    setVisualMediaList(nextList);

    const addedImgsCount = itemsToInsert.filter((it) => it.type === 'image').length;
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

  useEffect(() => {
    let cancelled = false;
    const resolveAll = async () => {
      const resolved = await Promise.all(
        rawImageItems.map(async (it) => {
          const src = await resolveMediaSourceUrl(it.url);
          return src ? { id: it.id, name: it.name, src } : null;
        })
      );
      const cleanList = resolved.filter((u): u is VisualSlidePreviewItem => Boolean(u));
      if (cleanList.length === 0 && resolvedImageUrl) {
        cleanList.push({ id: 'active_img', name: poemTitle || 'Visuel', src: resolvedImageUrl });
      }
      if (!cancelled) setResolvedSlideItems(cleanList);
    };
    void resolveAll();
    return () => {
      cancelled = true;
    };
  }, [rawImageItems, resolvedImageUrl, poemTitle]);

  const effectiveDuration = measuredVoiceDuration || Math.max(4, estimatedMetrics.estimatedSeconds);
  const slideTimelineMeta = useMemo(
    () =>
      computeSlideTimelineSlots(
        rawImageItems.length,
        effectiveDuration,
        slideDurationSec,
        autoFitSlidesToAudio,
        perSlideDurations,
        perSlideStartTimes
      ),
    [rawImageItems.length, effectiveDuration, slideDurationSec, autoFitSlidesToAudio, perSlideDurations, perSlideStartTimes]
  );
  const stageTotalDuration = useMemo(() => {
    if (rawImageItems.length === 0) return effectiveDuration;
    if (!measuredVoiceDuration || !autoFitSlidesToAudio) {
      return Math.max(effectiveDuration, slideTimelineMeta.totalSlidesDurationSec);
    }
    return effectiveDuration;
  }, [
    rawImageItems.length,
    measuredVoiceDuration,
    autoFitSlidesToAudio,
    effectiveDuration,
    slideTimelineMeta.totalSlidesDurationSec,
  ]);

  // Flatten saved library audio tracks with project scope & fine sub-category filters
  const libraryAudioTracks = useMemo(() => {
    const items: Array<{ projectName: string; id: number; name: string; data: string; subCategory: MediaSubCategory }> = [];
    const targetNames =
      bgLibScope === 'current'
        ? selectedProject && library?.[selectedProject]
          ? [selectedProject]
          : []
        : Object.keys(library || {});

    targetNames.forEach((projName) => {
      const projData = library?.[projName];
      const audios = Array.isArray(projData?.audios) ? projData.audios : [];
      audios.forEach((a) => {
        if (a?.data && a.data !== '__LOCAL_ONLY__') {
          const sub = inferMediaSubCategory('audios', a.name, a.subCategory);
          if (bgLibSubFilter !== 'all' && sub !== bgLibSubFilter) return;
          items.push({
            projectName: projName,
            id: a.id || Math.random(),
            name: a.name || 'Audio sans titre',
            data: a.data,
            subCategory: sub,
          });
        }
      });
    });
    return items;
  }, [library, bgLibScope, selectedProject, bgLibSubFilter]);

  // Keep audio element volumes synchronized in real time
  useEffect(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.volume = Math.max(0, Math.min(1, voiceVolume));
    }
  }, [voiceVolume]);

  useEffect(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = Math.max(0, Math.min(1, bgMusicVolume));
    }
  }, [bgMusicVolume]);

  const activeObjectUrlsRef = useRef<{
    voice: string | null;
    bg: string | null;
    bgVideo: string | null;
    mixed: string | null;
    compiled: string | null;
  }>({ voice: null, bg: null, bgVideo: null, mixed: null, compiled: null });

  useEffect(() => {
    activeObjectUrlsRef.current = {
      voice: voiceAudioUrl,
      bg: bgMusicUrl,
      bgVideo: bgVideoUrl,
      mixed: mixedAudioUrl,
      compiled: compiledVideoUrl,
    };
  }, [voiceAudioUrl, bgMusicUrl, bgVideoUrl, mixedAudioUrl, compiledVideoUrl]);

  // Track whether user actually modified anything in Slam during this mount
  const didMountSlamAutosaveRef = useRef(false);
  const hasDirtySlamEditsRef = useRef(false);

  // Continuous auto-save of Slam Poetry draft & project draft so work is never lost on crash or reload
  useEffect(() => {
    if (!didMountSlamAutosaveRef.current) {
      didMountSlamAutosaveRef.current = true;
      return;
    }
    hasDirtySlamEditsRef.current = true;

    const timer = window.setTimeout(() => {
      const activeUrl = bgVideoUrl || imageUrl;
      const activeType = bgVideoUrl ? ('video' as const) : imageUrl ? ('image' as const) : null;
      const draftPayload = {
        poemTitle,
        poemText,
        cadenceWpm,
        targetDurationSec,
        selectedVoice,
        selectedProject,
        imagePrompt,
        bgMusicTitle,
        bgMusicVolume,
        voiceVolume,
        subtitleStyle,
        subtitlePosition,
        subtitleSize,
        syncOffsetSec,
        transitionStyle,
        animationStyle,
        effectStyle,
        effectIntensity,
        perPairTransitions,
        perSlideDurations,
        perSlideStartTimes,
        slideDurationSec,
        autoFitSlidesToAudio,
        voiceSourceTab,
        activeVisualUrl: activeUrl,
        activeVisualType: activeType,
        visualMediaList,
      };

      saveSlamDraftSnapshot(draftPayload);
      if (selectedProject && selectedProject !== '__NEW__') {
        saveSlamProjectDraft(selectedProject, draftPayload);
      }

      setLastAutoSaveTime(
        new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    poemTitle,
    poemText,
    cadenceWpm,
    targetDurationSec,
    selectedVoice,
    selectedProject,
    imagePrompt,
    bgMusicTitle,
    bgMusicVolume,
    voiceVolume,
    subtitleStyle,
    subtitlePosition,
    subtitleSize,
    syncOffsetSec,
    transitionStyle,
    animationStyle,
    effectStyle,
    effectIntensity,
    perPairTransitions,
    perSlideDurations,
    perSlideStartTimes,
    slideDurationSec,
    autoFitSlidesToAudio,
    voiceSourceTab,
    bgVideoUrl,
    imageUrl,
    visualMediaList,
  ]);

  // Sauvegarde d'urgence immédiate avant fermeture / changement d'onglet ou mise en veille téléphone
  const latestSlamPayloadRef = useRef<Parameters<typeof saveSlamDraftSnapshot>[0] | null>(null);
  useEffect(() => {
    const activeUrl = bgVideoUrl || imageUrl;
    const activeType = bgVideoUrl ? ('video' as const) : imageUrl ? ('image' as const) : null;
    latestSlamPayloadRef.current = {
      poemTitle,
      poemText,
      cadenceWpm,
      targetDurationSec,
      selectedVoice,
      selectedProject,
      imagePrompt,
      bgMusicTitle,
      bgMusicVolume,
      voiceVolume,
      subtitleStyle,
      subtitlePosition,
      subtitleSize,
      syncOffsetSec,
      transitionStyle,
      animationStyle,
      effectStyle,
      effectIntensity,
      perPairTransitions,
      perSlideDurations,
      perSlideStartTimes,
      slideDurationSec,
      autoFitSlidesToAudio,
      voiceSourceTab,
      activeVisualUrl: activeUrl,
      activeVisualType: activeType,
      visualMediaList,
    };
  }, [
    poemTitle,
    poemText,
    cadenceWpm,
    targetDurationSec,
    selectedVoice,
    selectedProject,
    imagePrompt,
    bgMusicTitle,
    bgMusicVolume,
    voiceVolume,
    subtitleStyle,
    subtitlePosition,
    subtitleSize,
    syncOffsetSec,
    transitionStyle,
    animationStyle,
    effectStyle,
    effectIntensity,
    perPairTransitions,
    perSlideDurations,
    slideDurationSec,
    autoFitSlidesToAudio,
    voiceSourceTab,
    bgVideoUrl,
    imageUrl,
    visualMediaList,
  ]);

  useEffect(() => {
    const flushSlamNow = () => {
      if (!hasDirtySlamEditsRef.current) return;
      const payload = latestSlamPayloadRef.current;
      if (!payload) return;
      saveSlamDraftSnapshot(payload);
      if (payload.selectedProject && payload.selectedProject !== '__NEW__') {
        saveSlamProjectDraft(payload.selectedProject, payload);
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushSlamNow();
    };
    window.addEventListener('beforeunload', flushSlamNow);
    window.addEventListener('pagehide', flushSlamNow);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      flushSlamNow();
      window.removeEventListener('beforeunload', flushSlamNow);
      window.removeEventListener('pagehide', flushSlamNow);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Restauration au démarrage de la voix générée et de la vidéo de fond depuis IndexedDB
  useEffect(() => {
    let active = true;
    const projName = selectedProject && selectedProject !== '__NEW__' ? selectedProject.trim() : 'Projet_Slam';
    const projVoiceKey = `slam_voice_blob_${encodeURIComponent(projName)}`;

    void getAudioBlob(projVoiceKey).then(async (blob) => {
      if (!active) return;
      if (blob && blob.size > 0 && !voiceAudioUrl) {
        const url = URL.createObjectURL(blob);
        setVoiceBlob(blob);
        setVoiceAudioUrl(url);
        const dur = await measureAudioBlobDurationSec(blob);
        if (active && dur > 0) {
          setMeasuredVoiceDuration(dur);
        }
      }
    });

    if (bgVideoUrl && !bgVideoBlob && isIdbMediaUri(bgVideoUrl)) {
      void getMediaBlobByUri(bgVideoUrl).then((blob) => {
        if (active && blob && blob.size > 0) {
          setBgVideoBlob(blob);
        }
      });
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back up generated Slam voice blob into IndexedDB for recovery (global + par projet)
  useEffect(() => {
    if (voiceBlob && voiceBlob.size > 0) {
      void saveRecoveryVoiceBlob(voiceBlob);
      const projName = selectedProject && selectedProject !== '__NEW__' ? selectedProject.trim() : 'Projet_Slam';
      const projVoiceKey = `slam_voice_blob_${encodeURIComponent(projName)}`;
      void saveAudioBlob(projVoiceKey, voiceBlob, {
        mimeType: voiceBlob.type || 'audio/wav',
        size: voiceBlob.size,
        savedAt: Date.now(),
      });
    }
  }, [voiceBlob, selectedProject]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      const urls = activeObjectUrlsRef.current;
      Object.values(urls).forEach((u) => {
        if (u?.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // ignore
          }
        }
      });
    };
  }, []);

  // Measure background music duration whenever resolvedBgMusicUrl changes
  useEffect(() => {
    if (!resolvedBgMusicUrl) {
      setBgMusicDurationSec(null);
      return;
    }
    let cancelled = false;
    const probe = new Audio(resolvedBgMusicUrl);
    probe.onloadedmetadata = () => {
      if (!cancelled && probe.duration && Number.isFinite(probe.duration) && probe.duration > 0) {
        setBgMusicDurationSec(Math.round(probe.duration));
      }
    };
    return () => {
      cancelled = true;
    };
  }, [resolvedBgMusicUrl]);

  // Analyse acoustique de la voix (détection réelle début/fin de parole & pauses) pour synchroniser les sous-titres
  useEffect(() => {
    if (!voiceBlob || voiceBlob.size === 0) {
      setVoiceSpeechProfile(null);
      return;
    }
    let cancelled = false;
    void analyzeVoiceSpeechEnvelope(voiceBlob).then((profile) => {
      if (!cancelled) {
        setVoiceSpeechProfile(profile);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [voiceBlob]);

  // Auto-generate smartphone-friendly SRT segments stripped of raw prosody tags, synchronized with real voice & pauses
  useEffect(() => {
    const maxChars = videoFormat === '9:16' ? 38 : videoFormat === '1:1' ? 46 : 58;
    const generated = buildSlamSubtitles(
      poemText,
      effectiveDuration,
      maxChars,
      syncOffsetSec,
      voiceSpeechProfile
    );
    setSegments(generated);
  }, [poemText, effectiveDuration, videoFormat, syncOffsetSec, voiceSpeechProfile]);

  // Invalidate previous mix when voice or backing track changes
  const clearPreviousMix = () => {
    if (mixedAudioUrl?.startsWith('blob:')) URL.revokeObjectURL(mixedAudioUrl);
    setMixedAudioUrl(null);
    setMixedBlob(null);
  };

  // Handle Voice Generation via Gemini TTS
  const handleGenerateVoice = async () => {
    const clean = cleanTextForSpeech(poemText.trim());
    if (!clean) {
      addToast('Veuillez saisir un texte de poème ou de slam.', 'info');
      return;
    }

    setIsGeneratingVoice(true);
    const detectedTone = detectTextToneRealTime(poemText);
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    const resolved = resolveVoicePayloadForTTS(
      selectedVoice,
      customVoices,
      ttsModel,
      'Masculin / Neutre',
      `voix posée, expressive et théâtrale (tonalité ${detectedTone.label}, débit ~${cadenceWpm} mots/min, langue ${ttsLanguage})`
    );

    try {
      const response = await authFetch('/api/tts', {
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
      }, effectiveKey);

      const data = await safeJsonResponse<any>(response, 'du moteur vocal');
      if (!response.ok || !data.audio || data.fallback) {
        throw new Error(data.error || data.message || 'Erreur lors de la génération vocale');
      }

      const binary = atob(data.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const isRiffWav =
        bytes.length >= 4 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46;
      const blob = new Blob([bytes], { type: isRiffWav ? 'audio/wav' : 'audio/mp3' });
      setCurrentTime(0);
      setIsPlaying(false);
      await applyVoiceBlob(blob, `Gemini TTS (${selectedVoiceDisplayLabel} · ${ttsLanguage})`);

      addToast('Voix Gemini générée et prête ! Lancez la lecture pour suivre le débit mot à mot.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de la synthèse vocale.', 'error');
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  const applyVoiceBlob = async (blob: Blob, label: string) => {
    const url = URL.createObjectURL(blob);
    if (voiceAudioUrl?.startsWith('blob:')) URL.revokeObjectURL(voiceAudioUrl);
    setVoiceAudioUrl(url);
    setVoiceBlob(blob);
    setVoiceSourceLabel(label);
    clearPreviousMix();

    // Probe duration reliably via <audio> + AudioContext fallback
    let probed = false;
    const audio = new Audio(url);
    audio.onloadedmetadata = () => {
      if (!probed && audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
        probed = true;
        setMeasuredVoiceDuration(audio.duration);
      }
    };
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const ab = await blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        if (decoded?.duration > 0) {
          probed = true;
          setMeasuredVoiceDuration(decoded.duration);
        }
        ctx.close().catch(() => {});
      }
    } catch {
      // rely on <audio> metadata
    }
  };

  const handleUploadVoiceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;
    if (!rawFile.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|webm)$/i.test(rawFile.name)) {
      addToast('Veuillez sélectionner un fichier audio valide (.mp3, .wav, .m4a, .ogg).', 'error');
      return;
    }
    const file = await materializeFileSafely(rawFile);
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    await applyVoiceBlob(file, `Import : ${cleanName}`);
    addToast(`Voix off « ${cleanName} » importée et synchronisée !`, 'success');
  };

  // Parse .txt / .srt / .md file imported from phone
  const cleanImportedSubtitleText = (raw: string, fileName: string): string => {
    if (/\.srt$/i.test(fileName)) {
      return raw
        .replace(/^\uFEFF/, '')
        .split(/\r?\n\r?\n/)
        .map((block) =>
          block
            .split(/\r?\n/)
            .filter((line) => !/^\d+$/.test(line.trim()) && !/-->/.test(line))
            .join(' ')
            .trim()
        )
        .filter(Boolean)
        .join('\n');
    }
    if (/\.vtt$/i.test(fileName)) {
      return raw
        .replace(/^WEBVTT[^\n]*\n+/i, '')
        .split(/\r?\n/)
        .filter((line) => !/-->/.test(line) && !/^\d+$/.test(line.trim()))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
    return raw.trim();
  };

  const handleUploadTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const cleaned = cleanImportedSubtitleText(raw, file.name);
      if (!cleaned) {
        addToast('Ce fichier texte est vide.', 'info');
        return;
      }
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      if (!poemText.trim() || poemText.trim() === DEFAULT_POEM_TEXT.trim()) {
        setPoemText(cleaned);
        setPoemTitle(cleanName);
        setMeasuredVoiceDuration(null);
        addToast(`Texte « ${cleanName} » importé !`, 'success');
      } else {
        setPendingImportedText({ name: cleanName, content: cleaned });
      }
    } catch {
      addToast('Impossible de lire ce fichier texte.', 'error');
    }
  };

  const handlePickedLibraryMedia = async (picked: PickedLibraryMediaItem) => {
    try {
      if (picked.macroType === 'texts') {
        const cleanBody = picked.dataOrContent.includes('----------------------------------------\n\n')
          ? picked.dataOrContent.split('----------------------------------------\n\n')[1] || picked.dataOrContent
          : picked.dataOrContent;
        const cleanText = cleanImportedSubtitleText(cleanBody, picked.name);
        if (picked.insertMode === 'insert' && poemText.trim()) {
          setPoemText((prev) => `${prev.trim()}\n\n${cleanText}`);
          addToast(`Script « ${picked.name} » inséré dans votre poème !`, 'success');
        } else {
          setPoemText(cleanText);
          setPoemTitle(picked.name.replace(/\s*\(Poème\)$/i, '').trim() || poemTitle);
          setMeasuredVoiceDuration(null);
          addToast(`Script « ${picked.name} » chargé !`, 'success');
        }
        return;
      }

      if (picked.macroType === 'audios') {
        if (pickerConfig.target === 'voice') {
          const { buffer, mimeType } = await readSourceUrlToArrayBuffer(picked.dataOrContent);
          const blob = new Blob([buffer], { type: mimeType || 'audio/wav' });
          await applyVoiceBlob(blob, `${picked.name} (${picked.projectName})`);
          addToast(`Voix off « ${picked.name} » chargée depuis ${picked.projectName} !`, 'success');
        } else {
          handleSelectLibraryTrack({
            projectName: picked.projectName,
            name: picked.name,
            data: picked.dataOrContent,
          });
        }
        return;
      }

      if (picked.macroType === 'images') {
        if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
        setBgVideoUrl(null);
        setBgVideoBlob(null);
        setBgVideoTitle(null);
        const newItem: VisualMediaItem = {
          id: `lib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'image',
          name: picked.name,
          url: picked.dataOrContent,
          isPhoto: picked.subCategory === 'photo',
          date: Date.now(),
        };
        insertVisualItemsAfterSelected([newItem]);
        setSelectedVisualId(newItem.id);
        setImageUrl(newItem.url);
        setImageIsPhoto(Boolean(newItem.isPhoto));
        addToast(`Image « ${picked.name} » ajoutée après la sélection (${picked.projectName}) !`, 'success');
        return;
      }

      if (picked.macroType === 'videos') {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(picked.dataOrContent);
        const vidBlob = new Blob([buffer], { type: mimeType || 'video/mp4' });
        const objUrl = URL.createObjectURL(vidBlob);
        if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
        const newVidItem: VisualMediaItem = {
          id: `libvid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'video',
          name: picked.name,
          url: objUrl,
          date: Date.now(),
        };
        insertVisualItemsAfterSelected([newVidItem]);
        setSelectedVisualId(newVidItem.id);
        setBgVideoUrl(objUrl);
        setBgVideoBlob(vidBlob);
        setBgVideoTitle(`${picked.name} (${picked.projectName})`);
        setImageUrl(null);
        addToast(`Vidéo d'arrière-plan « ${picked.name} » chargée !`, 'success');
      }
    } catch (err: any) {
      addToast(err?.message || 'Impossible de charger ce média depuis la bibliothèque.', 'error');
    }
  };

  // Apply Traditional Rhythm Preset as local WAV backing track
  const handleApplyStudioRhythm = async (presetId: string) => {
    const preset = TRADITIONAL_RHYTHM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setIsGeneratingBgMusic(true);
    try {
      const wavBlob = await renderCompositionToWav(preset, 4);
      const nextUrl = URL.createObjectURL(wavBlob);
      if (bgMusicUrl?.startsWith('blob:')) URL.revokeObjectURL(bgMusicUrl);
      setBgMusicUrl(nextUrl);
      setBgMusicTitle(`🥁 ${preset.name}`);
      setIsPreviewingBgOnly(false);
      clearPreviousMix();
      addToast(`Musique de fond "${preset.name}" ajoutée !`, 'success');
    } catch (err) {
      console.error('Rhythm render error:', err);
      addToast('Erreur lors de la génération du rythme musical.', 'error');
    } finally {
      setIsGeneratingBgMusic(false);
    }
  };

  // Apply Natural Soundscape as local WAV backing track
  const handleApplySoundscape = async (scId: SoundscapeId, title: string) => {
    setIsGeneratingBgMusic(true);
    try {
      const sampleRate = 44100;
      const duration = 16;
      const offlineCtx = new OfflineAudioContext(2, sampleRate * duration, sampleRate);
      const gainNode = offlineCtx.createGain();
      gainNode.gain.setValueAtTime(0.75, 0);
      gainNode.connect(offlineCtx.destination);

      playContinuousSoundscape(offlineCtx, scId, 0, duration, 0.7, 0, gainNode);
      const renderedBuffer = await offlineCtx.startRendering();
      const wavBlob = audioBufferToWavBlob(renderedBuffer);
      const nextUrl = URL.createObjectURL(wavBlob);

      if (bgMusicUrl?.startsWith('blob:')) URL.revokeObjectURL(bgMusicUrl);
      setBgMusicUrl(nextUrl);
      setBgMusicTitle(`🌿 ${title}`);
      setIsPreviewingBgOnly(false);
      clearPreviousMix();
      addToast(`Ambiance "${title}" ajoutée comme fond sonore !`, 'success');
    } catch (err) {
      console.error('Soundscape render error:', err);
      addToast("Erreur lors de la création de l'ambiance sonore.", 'error');
    } finally {
      setIsGeneratingBgMusic(false);
    }
  };

  // Import local background music file (MP3, WAV, M4A, OGG...)
  const handleUploadBgMusicFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;
    if (!rawFile.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|webm)$/i.test(rawFile.name)) {
      addToast('Veuillez sélectionner un fichier audio valide (.mp3, .wav, .m4a, .ogg).', 'error');
      return;
    }
    const file = await materializeFileSafely(rawFile);
    const nextUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    if (bgMusicUrl?.startsWith('blob:')) URL.revokeObjectURL(bgMusicUrl);
    setBgMusicUrl(nextUrl);
    setBgMusicTitle(`🎵 ${cleanName}`);
    setIsPreviewingBgOnly(false);
    clearPreviousMix();
    addToast(`Musique "${cleanName}" importée comme fond !`, 'success');
  };

  // Load backing music from Library
  const handleSelectLibraryTrack = (track: { projectName: string; name: string; data: string }) => {
    if (bgMusicUrl?.startsWith('blob:')) URL.revokeObjectURL(bgMusicUrl);
    setBgMusicUrl(track.data);
    setBgMusicTitle(`📚 ${track.name} (${track.projectName})`);
    setIsPreviewingBgOnly(false);
    clearPreviousMix();
    addToast(`Piste "${track.name}" ajoutée depuis la bibliothèque !`, 'success');
  };

  const handleRemoveBgMusic = () => {
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
    }
    if (bgMusicUrl?.startsWith('blob:')) URL.revokeObjectURL(bgMusicUrl);
    setBgMusicUrl(null);
    setBgMusicTitle(null);
    setIsPreviewingBgOnly(false);
    clearPreviousMix();
    addToast('Musique de fond retirée.', 'info');
  };

  const togglePreviewBgMusicOnly = () => {
    if (!musicAudioRef.current || !bgMusicUrl) return;
    if (isPreviewingBgOnly) {
      musicAudioRef.current.pause();
      setIsPreviewingBgOnly(false);
    } else {
      musicAudioRef.current.volume = Math.max(0, Math.min(1, bgMusicVolume));
      musicAudioRef.current.play().catch(() => {});
      setIsPreviewingBgOnly(true);
    }
  };

  // Render mixed WAV (Voice + Background Music with Broadcast EQ & Ducking)
  const buildMixedAudioBlob = async (): Promise<Blob | null> => {
    let effectiveVoiceBlob = voiceBlob;
    if (!effectiveVoiceBlob && voiceAudioUrl) {
      const { buffer, mimeType } = await readSourceUrlToArrayBuffer(voiceAudioUrl);
      effectiveVoiceBlob = new Blob([buffer], { type: mimeType || 'audio/wav' });
    }
    if (!effectiveVoiceBlob) return null;
    if (!bgMusicUrl) return effectiveVoiceBlob;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) throw new Error('AudioContext non supporté par ce navigateur.');

    const ctx = new AudioCtx();
    try {
      const voiceArrayBuffer = await effectiveVoiceBlob.arrayBuffer();
      const voiceBuffer = await ctx.decodeAudioData(voiceArrayBuffer.slice(0));

      const { buffer: bgArrayBuffer } = await readSourceUrlToArrayBuffer(bgMusicUrl);
      const backingBuffer = await ctx.decodeAudioData(bgArrayBuffer.slice(0));

      const mixedBuffer = await renderStudioMixWithDucking(voiceBuffer, backingBuffer, {
        voiceVolume,
        backingVolume: bgMusicVolume,
        duckingAmountDb: -10,
        eqEnabled: true,
      });

      // Trim to voice duration + smooth 1.8s musical outro tail so track doesn't drag past poem end
      const targetFrames = Math.min(
        mixedBuffer.length,
        Math.ceil((voiceBuffer.duration + 1.8) * mixedBuffer.sampleRate)
      );
      if (targetFrames < mixedBuffer.length && targetFrames > 0) {
        const trimmedCtx = new OfflineAudioContext(
          mixedBuffer.numberOfChannels,
          targetFrames,
          mixedBuffer.sampleRate
        );
        const src = trimmedCtx.createBufferSource();
        src.buffer = mixedBuffer;
        const fadeGain = trimmedCtx.createGain();
        const fadeStart = Math.max(0, voiceBuffer.duration + 0.1);
        const endSec = targetFrames / mixedBuffer.sampleRate;
        fadeGain.gain.setValueAtTime(1, 0);
        fadeGain.gain.setValueAtTime(1, fadeStart);
        fadeGain.gain.linearRampToValueAtTime(0, endSec);
        src.connect(fadeGain);
        fadeGain.connect(trimmedCtx.destination);
        src.start(0);
        const finalBuf = await trimmedCtx.startRendering();
        return audioBufferToWavBlob(finalBuf);
      }

      return audioBufferToWavBlob(mixedBuffer);
    } finally {
      ctx.close().catch(() => {});
    }
  };

  // Adapt existing voice-over duration to match the loaded background music track length (pitch-preserved)
  const handleAdaptVoiceToMusicDuration = async () => {
    if (!bgMusicDurationSec || bgMusicDurationSec < 1.5) {
      addToast('Chargez d’abord un morceau musical de fond avec une durée mesurable.', 'info');
      return;
    }
    if (!voiceBlob && !voiceAudioUrl) {
      addToast('Générez ou importez d’abord une voix off.', 'info');
      return;
    }

    setIsAdaptingVoiceDuration(true);
    try {
      let sourceBlob = voiceBlob;
      if (!sourceBlob && voiceAudioUrl) {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(voiceAudioUrl);
        sourceBlob = new Blob([buffer], { type: mimeType || 'audio/wav' });
      }
      if (!sourceBlob) throw new Error('Voix off indisponible.');

      const prevDuration = measuredVoiceDuration || effectiveDuration;
      const result = await adaptAudioDurationToTarget(
        sourceBlob,
        bgMusicDurationSec,
        prevDuration > 0 ? prevDuration : undefined
      );

      if (voiceAudioUrl?.startsWith('blob:')) URL.revokeObjectURL(voiceAudioUrl);
      const nextUrl = URL.createObjectURL(result.blob);
      setVoiceBlob(result.blob);
      setVoiceAudioUrl(nextUrl);
      setMeasuredVoiceDuration(result.durationSec);
      clearPreviousMix();

      if (prevDuration > 0 && segments.length > 0) {
        const scale = result.durationSec / prevDuration;
        setSegments((prev) =>
          prev.map((s) => ({
            ...s,
            start: Number((s.start * scale).toFixed(2)),
            end: Number(Math.max(s.start * scale + 0.15, s.end * scale).toFixed(2)),
          }))
        );
      }

      if (result.clamped) {
        addToast(
          `Voix adaptée au maximum naturel (${result.durationSec.toFixed(1)}s sur un morceau de ${bgMusicDurationSec.toFixed(1)}s) pour préserver le timbre naturel.`,
          'info'
        );
      } else {
        addToast(
          `Durée de la voix off adaptée à celle du morceau (${result.durationSec.toFixed(1)}s, hauteur préservée) !`,
          'success'
        );
      }
    } catch (err: any) {
      console.error('Voice adapt duration error:', err);
      addToast(err?.message || "Erreur lors de l'adaptation de durée de la voix off.", 'error');
    } finally {
      setIsAdaptingVoiceDuration(false);
    }
  };

  const buildSlamTrackMetadata = (suffixLabel: string, extraTags: string[] = []) => {
    const activeProjName = selectedProject && selectedProject !== '__NEW__' ? selectedProject : '';
    const activeProjData = activeProjName ? library?.[activeProjName] : undefined;
    const categoryLabel = activeProjData?.category || 'Slam & Poésie';
    return {
      title: `${poemTitle.trim() || 'Slam'} (${suffixLabel})`,
      artist: 'VoxArt Slam Studio',
      album: activeProjName || 'Slam & Poésie',
      genre: categoryLabel,
      artworkCategory: categoryLabel,
      creationDate: activeProjData?.createdAt || new Date().toISOString(),
      authorBio: includeRichId3 ? getAuthorBioForId3() : undefined,
      includeAuthorDetails: includeRichId3,
      tags: ['VoxArt', 'Slam', 'Poésie', categoryLabel, ...extraTags].filter(Boolean),
    };
  };

  // Download generated voice WAV directly from in-memory Blob (never fetch blob: URL)
  const handleDownloadVoiceWav = async () => {
    if (!voiceBlob && !voiceAudioUrl) {
      addToast('Générez d’abord la voix off narrative.', 'info');
      return;
    }
    try {
      const slug = `${sanitizeFileSlug(poemTitle)}_Voix`;
      const meta = buildSlamTrackMetadata('Voix Off', ['Voix Off']);
      if (voiceBlob) {
        await exportAudioBlobAsWav(voiceBlob, slug, meta);
      } else if (voiceAudioUrl) {
        await exportAudioDataAsWav(voiceAudioUrl, slug, meta);
      }
      addToast('Voix générée prête en .WAV !', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors du téléchargement WAV.', 'error');
    }
  };

  // Download generated voice as universal 192 kbps MP3 (compatible all Android/iPhone players)
  const handleDownloadVoiceMp3 = async () => {
    if (!voiceBlob && !voiceAudioUrl) {
      addToast('Générez d’abord la voix off narrative.', 'info');
      return;
    }
    setIsMixingAudio(true);
    try {
      const slug = `${sanitizeFileSlug(poemTitle)}_Voix`;
      const meta = buildSlamTrackMetadata('Voix Off', ['Voix Off']);
      if (voiceBlob) {
        await exportAudioBlobAsMp3(voiceBlob, slug, meta);
      } else if (voiceAudioUrl) {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(voiceAudioUrl);
        await exportAudioBlobAsMp3(new Blob([buffer], { type: mimeType || 'audio/wav' }), slug, meta);
      }
      addToast('Voix prête en .MP3 universel !', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de la conversion MP3.', 'error');
    } finally {
      setIsMixingAudio(false);
    }
  };

  // Mix Voice + Background Music & Download WAV or MP3
  const handleMixAndDownload = async (format: 'wav' | 'mp3' = 'wav') => {
    if (!voiceBlob && !voiceAudioUrl) {
      addToast('Générez d’abord la voix off narrative.', 'info');
      return;
    }
    if (!bgMusicUrl) {
      if (format === 'mp3') {
        await handleDownloadVoiceMp3();
      } else {
        await handleDownloadVoiceWav();
      }
      return;
    }

    setIsMixingAudio(true);
    try {
      const resultBlob = await buildMixedAudioBlob();
      if (!resultBlob) return;
      const nextMixUrl = URL.createObjectURL(resultBlob);
      if (mixedAudioUrl?.startsWith('blob:')) URL.revokeObjectURL(mixedAudioUrl);
      setMixedBlob(resultBlob);
      setMixedAudioUrl(nextMixUrl);

      const mixMeta = buildSlamTrackMetadata('Mix Final', ['Mix']);

      if (format === 'mp3') {
        await exportAudioBlobAsMp3(resultBlob, `${sanitizeFileSlug(poemTitle)}_Mix_Slam`, mixMeta);
        addToast('Mix (Voix + Musique) prêt en .MP3 universel !', 'success');
      } else {
        await triggerSafeDownload(resultBlob, `${sanitizeFileSlug(poemTitle)}_Mix_Slam.wav`, { metadata: mixMeta });
        addToast('Mix (Voix + Musique) prêt en .WAV !', 'success');
      }
    } catch (err: any) {
      console.error('Slam mix download error:', err);
      addToast(err?.message || 'Erreur lors du mixage audio.', 'error');
    } finally {
      setIsMixingAudio(false);
    }
  };

  const handleMixAndDownloadWav = () => handleMixAndDownload('wav');

  // Download SRT subtitles
  const handleDownloadSrt = () => {
    if (segments.length === 0) {
      addToast('Aucun sous-titre à exporter.', 'info');
      return;
    }
    const srtContent = segments
      .map(
        (seg, idx) =>
          `${idx + 1}\n${formatSrtTimestamp(seg.start)} --> ${formatSrtTimestamp(seg.end)}\n${seg.text}`
      )
      .join('\n\n');
    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    triggerFileDownload(blob, `${sanitizeFileSlug(poemTitle)}_SousTitres.srt`);
    addToast('Fichier sous-titres .SRT téléchargé !', 'success');
  };

  // Handle AI / Procedural Artwork Generation or Image/Video Upload matching selected aspect ratio
  const handleGenerateIllustration = async () => {
    setIsGeneratingImage(true);
    try {
      const w = videoFormat === '9:16' ? 720 : videoFormat === '1:1' ? 1080 : 1280;
      const h = videoFormat === '9:16' ? 1280 : videoFormat === '1:1' ? 1080 : 720;
      const dataUrl = generatePoeticArtworkDataUrl(poemTitle, imagePrompt, w, h);
      const persistedUri = await offloadHeavyMediaDataUrl(dataUrl, `slam_gen_${Date.now()}`);
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(null);
      setBgVideoBlob(null);
      setBgVideoTitle(null);
      setImageUrl(persistedUri);
      setImageIsPhoto(false);

      const newItem: VisualMediaItem = {
        id: `gen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        name: `Illustration IA (${videoFormat})`,
        url: persistedUri,
        isPhoto: false,
        date: Date.now(),
      };
      insertVisualItemsAfterSelected([newItem]);
      setSelectedVisualId(newItem.id);
      addToast(`Illustration artistique générée (${videoFormat}) !`, 'success');
    } catch {
      addToast('Erreur lors de la génération de l’illustration.', 'error');
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleUploadIllustration = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const validImages = files.filter((f) => f.type.startsWith('image/'));
    if (validImages.length === 0) {
      addToast('Veuillez sélectionner au moins une image valide (.jpg, .png, .webp).', 'error');
      return;
    }

    const pName = selectedProject && selectedProject !== '__NEW__' ? selectedProject.trim() : 'Projet_Slam';
    const newItems: VisualMediaItem[] = [];

    for (let i = 0; i < validImages.length; i++) {
      const file = await materializeFileSafely(validImages[i]);
      try {
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        const idbUri = await saveMediaBlob(`slam_img_${Date.now()}_${i}`, file);

        const item: VisualMediaItem = {
          id: `img_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'image',
          name: cleanName,
          url: idbUri,
          isPhoto: true,
          date: Date.now(),
        };
        newItems.push(item);

        try {
          onSaveAssetToProject(pName, 'images', cleanName, idbUri, 'illustration');
        } catch {
          // ignore
        }
      } catch (err) {
        console.warn('Image read error:', err);
      }
    }

    if (newItems.length > 0) {
      insertVisualItemsAfterSelected(newItems);
      setSelectedVisualId(newItems[0].id);
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(null);
      setBgVideoBlob(null);
      setBgVideoTitle(null);
      setImageUrl(newItems[0].url);
      setImageIsPhoto(true);

      if (newItems.length === 1) {
        addToast(`Photo « ${newItems[0].name} » importée et sauvegardée !`, 'success');
      } else {
        addToast(`${newItems.length} photos importées dans votre sélection visuelle !`, 'success');
      }
    }
  };

  const handleUploadBgVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const validVideos = files.filter(
      (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(f.name)
    );
    if (validVideos.length === 0) {
      addToast('Veuillez sélectionner au moins une vidéo valide (.mp4, .webm, .mov).', 'error');
      return;
    }

    const pName = selectedProject && selectedProject !== '__NEW__' ? selectedProject.trim() : 'Projet_Slam';
    const newItems: VisualMediaItem[] = [];

    for (let i = 0; i < validVideos.length; i++) {
      const file = await materializeFileSafely(validVideos[i]);
      validVideos[i] = file;
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      const idbUri = await saveMediaBlob(`slam_vid_${Date.now()}_${i}`, file);
      const item: VisualMediaItem = {
        id: `vid_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'video',
        name: cleanName,
        url: idbUri,
        date: Date.now(),
      };
      newItems.push(item);

      try {
        onSaveAssetToProject(pName, 'videos', cleanName, idbUri, 'video');
      } catch {
        // ignore
      }
    }

    if (newItems.length > 0) {
      insertVisualItemsAfterSelected(newItems);
      const first = newItems[0];
      const firstFile = validVideos[0];
      setSelectedVisualId(first.id);
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(first.url);
      setBgVideoBlob(firstFile);
      setBgVideoTitle(first.name);
      setImageUrl(null);

      if (newItems.length === 1) {
        addToast(`Vidéo « ${first.name} » chargée en arrière-plan !`, 'success');
      } else {
        addToast(`${newItems.length} vidéos ajoutées à votre sélection !`, 'success');
      }
    }
  };

  const handleUploadMultipleMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const pName = selectedProject && selectedProject !== '__NEW__' ? selectedProject.trim() : 'Projet_Slam';
    const newItems: VisualMediaItem[] = [];
    let imageCount = 0;
    let videoCount = 0;
    let firstVideoFile: File | null = null;

    for (let i = 0; i < files.length; i++) {
      const rawFile = files[i];
      const isImg = rawFile.type.startsWith('image/');
      const isVid = rawFile.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(rawFile.name);
      if (!isImg && !isVid) continue;

      const file = await materializeFileSafely(rawFile);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      if (isImg) {
        imageCount++;
        try {
          const idbUri = await saveMediaBlob(`slam_img_${Date.now()}_${i}`, file);
          const item: VisualMediaItem = {
            id: `img_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'image',
            name: cleanName,
            url: idbUri,
            isPhoto: true,
            date: Date.now(),
          };
          newItems.push(item);
          try {
            onSaveAssetToProject(pName, 'images', cleanName, idbUri, 'illustration');
          } catch {
            // ignore
          }
        } catch {
          // ignore single file error
        }
      } else if (isVid) {
        videoCount++;
        if (!firstVideoFile) firstVideoFile = file;
        try {
          const idbUri = await saveMediaBlob(`slam_vid_${Date.now()}_${i}`, file);
          const item: VisualMediaItem = {
            id: `vid_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'video',
            name: cleanName,
            url: idbUri,
            date: Date.now(),
          };
          newItems.push(item);
          try {
            onSaveAssetToProject(pName, 'videos', cleanName, idbUri, 'video');
          } catch {
            // ignore
          }
        } catch {
          // ignore
        }
      }
    }

    if (newItems.length === 0) {
      addToast('Aucune image ou vidéo valide reconnue.', 'error');
      return;
    }

    insertVisualItemsAfterSelected(newItems);

    // Activate the first imported item
    const first = newItems[0];
    setSelectedVisualId(first.id);
    if (first.type === 'image') {
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(null);
      setBgVideoBlob(null);
      setBgVideoTitle(null);
      setImageUrl(first.url);
      setImageIsPhoto(true);
    } else {
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(first.url);
      setBgVideoBlob(firstVideoFile);
      setBgVideoTitle(first.name);
      setImageUrl(null);
    }

    const parts: string[] = [];
    if (imageCount > 0) parts.push(`${imageCount} photo(s)`);
    if (videoCount > 0) parts.push(`${videoCount} vidéo(s)`);
    addToast(`${parts.join(' et ')} importée(s) et sauvegardée(s) !`, 'success');
  };

  const handleUseKemanSealIntroVideo = async () => {
    try {
      const res = await fetch(KEMAN_SEAL_INTRO_VIDEO_URL);
      if (!res.ok) throw new Error('Vidéo introuvable');
      const blob = await res.blob();
      let mediaUri: string;
      try {
        mediaUri = await saveMediaBlob(`slam_keman_intro_${Date.now()}`, blob);
      } catch {
        mediaUri = URL.createObjectURL(blob);
      }
      const item: VisualMediaItem = {
        id: `vid_keman_${Date.now()}`,
        type: 'video',
        name: 'Intro Sceau Keman AI',
        url: mediaUri,
        date: Date.now(),
      };
      insertVisualItemsAfterSelected([item]);
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setSelectedVisualId(item.id);
      setBgVideoUrl(mediaUri);
      setBgVideoBlob(blob);
      setBgVideoTitle('Intro Sceau Keman AI · by RidiaLArt');
      setImageUrl(null);
      addToast('Animation « Intro Sceau Keman AI » activée en fond vidéo !', 'success');
    } catch {
      addToast("Impossible de charger l'animation vidéo du sceau Keman AI.", 'error');
    }
  };

  const handleSelectVisualMedia = (item: VisualMediaItem) => {
    setSelectedVisualId(item.id);
    if (item.type === 'video') {
      if (bgVideoUrl?.startsWith('blob:') && bgVideoUrl !== item.url) {
        URL.revokeObjectURL(bgVideoUrl);
      }
      setBgVideoUrl(item.url);
      setBgVideoTitle(item.name);
      setImageUrl(null);
      if (isIdbMediaUri(item.url)) {
        void getMediaBlobByUri(item.url).then((blob) => {
          if (blob) setBgVideoBlob(blob);
        });
      }
      addToast(`Vidéo « ${item.name} » activée en fond de slam !`, 'info');
    } else {
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(null);
      setBgVideoBlob(null);
      setBgVideoTitle(null);
      setImageUrl(item.url);
      setImageIsPhoto(Boolean(item.isPhoto));
      addToast(`Image « ${item.name} » sélectionnée pour la vidéo !`, 'info');
    }
  };

  const handleDuplicateVisualMedia = (targetItem: VisualMediaItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const sourceListIdx = visualMediaList.findIndex((it) => it.id === targetItem.id);
    if (sourceListIdx < 0) return;

    const cleanBase =
      targetItem.name.replace(/\s*\(copie(?:\s+\d+)?\)$/i, '').trim() || 'Image';
    const dupItem: VisualMediaItem = {
      ...targetItem,
      id: `dup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${cleanBase} (copie)`,
      date: Date.now(),
    };

    const nextList = [...visualMediaList];
    nextList.splice(sourceListIdx + 1, 0, dupItem);
    setVisualMediaList(nextList);

    if (targetItem.type === 'image') {
      const sourceImgIdx = rawImageItems.findIndex((r) => r.id === targetItem.id);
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
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(null);
      setBgVideoBlob(null);
      setBgVideoTitle(null);
      setSelectedVisualId(dupItem.id);
      setImageUrl(dupItem.url);
      setImageIsPhoto(Boolean(dupItem.isPhoto));
      addToast(
        `Image « ${targetItem.name} » dupliquée${sourceImgIdx >= 0 ? ` en #${sourceImgIdx + 2}` : ''} !`,
        'success'
      );
    } else {
      setSelectedVisualId(dupItem.id);
      addToast(`Visuel « ${targetItem.name} » dupliqué !`, 'success');
    }
  };

  const handleMoveVisualMedia = (index: number, direction: -1 | 1, e: React.MouseEvent) => {
    e.stopPropagation();
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= visualMediaList.length) return;
    const itemA = visualMediaList[index];
    const itemB = visualMediaList[targetIdx];
    if (itemA?.type === 'image' && itemB?.type === 'image') {
      const imgIdxA = rawImageItems.findIndex((r) => r.id === itemA.id);
      const imgIdxB = rawImageItems.findIndex((r) => r.id === itemB.id);
      if (imgIdxA >= 0 && imgIdxB >= 0) {
        const nextDurations = swapSlideRecordIndices(perSlideDurations, imgIdxA, imgIdxB);
        setPerSlideDurations(nextDurations);
        saveSubtitleAndVisualSettings({ perSlideDurations: nextDurations });
      }
    }
    setVisualMediaList((prev) => {
      const tIdx = index + direction;
      if (tIdx < 0 || tIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(tIdx, 0, moved);
      return next;
    });
  };

  const handleRemoveVisualMedia = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const removedListIdx = visualMediaList.findIndex((it) => it.id === id);
    const target = removedListIdx >= 0 ? visualMediaList[removedListIdx] : undefined;
    if (target?.type === 'image') {
      const removedImgIdx = rawImageItems.findIndex((r) => r.id === id);
      if (removedImgIdx >= 0) {
        const nextDurations = removeSlideRecordIndex(perSlideDurations, removedImgIdx);
        const nextTransitions = removeSlideRecordIndex(perPairTransitions, removedImgIdx);
        const nextStartTimes = removeSlideRecordIndex(perSlideStartTimes, removedImgIdx);
        setPerSlideDurations(nextDurations);
        setPerPairTransitions(nextTransitions);
        setPerSlideStartTimes(nextStartTimes);
        saveSubtitleAndVisualSettings({
          perSlideDurations: nextDurations,
          perPairTransitions: nextTransitions,
          perSlideStartTimes: nextStartTimes,
        });
      }
    }
    const remaining = visualMediaList.filter((it) => it.id !== id);
    setVisualMediaList(remaining);

    const hasOtherActiveId = Boolean(selectedVisualId && selectedVisualId !== id && remaining.some((r) => r.id === selectedVisualId));
    if (target && !hasOtherActiveId) {
      const fallbackItem =
        remaining.length > 0
          ? remaining[Math.min(Math.max(0, removedListIdx), remaining.length - 1)]
          : null;
      if (target.type === 'video' && bgVideoUrl === target.url) {
        setBgVideoUrl(null);
        setBgVideoBlob(null);
        setBgVideoTitle(null);
        if (fallbackItem) {
          handleSelectVisualMedia(fallbackItem);
        } else {
          setSelectedVisualId(null);
        }
      } else if (target.type === 'image' && (selectedVisualId === id || imageUrl === target.url)) {
        setImageUrl(null);
        if (fallbackItem) {
          handleSelectVisualMedia(fallbackItem);
        } else {
          setSelectedVisualId(null);
        }
      }
    }
  };

  const handleSaveCurrentImageToGallery = async () => {
    const targetImageSource = resolvedImageUrl || imageUrl;
    if (!targetImageSource) {
      addToast('Générez ou importez d’abord une image/photo.', 'info');
      return;
    }
    try {
      const finalImageSource = showKemanSeal
        ? await stampKemanSealOnImageUrl(targetImageSource)
        : targetImageSource;
      const targetProj = selectedProject && selectedProject !== '__NEW__' ? selectedProject : undefined;
      const result = await saveImageToPhoneGallery(
        finalImageSource,
        `${sanitizeFileSlug(poemTitle)}_Visuel`,
        targetProj
      );
      if (result === 'apk_gallery') {
        addToast(
          showKemanSeal
            ? 'Photo avec sceau Keman AI enregistrée dans la Galerie (Pictures/VoxArt) !'
            : 'Photo enregistrée dans la Galerie du téléphone (Pictures/VoxArt) !',
          'success'
        );
      } else {
        addToast(
          showKemanSeal
            ? 'Image avec sceau Keman AI prête à enregistrer !'
            : 'Image prête à enregistrer dans votre Galerie / Téléchargements !',
          'success'
        );
      }
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de la sauvegarde photo.', 'error');
    }
  };

  // Export complete Slam Video to universal mobile MP4 (H.264 Main@L4.0 + AAC-LC 44.1kHz stereo)
  const handleCompileAndDownloadVideo = async () => {
    if (!voiceBlob && !voiceAudioUrl) {
      addToast('Générez ou importez d’abord la voix off avant de compiler la vidéo.', 'info');
      return;
    }

    setIsExportingVideo(true);
    setVideoExportProgress(8);

    let progressTimer: number | null = null;
    try {
      let resolvedVoiceBlob = voiceBlob;
      if (!resolvedVoiceBlob && voiceAudioUrl) {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(voiceAudioUrl);
        resolvedVoiceBlob = new Blob([buffer], { type: mimeType || 'audio/wav' });
      }
      if (!resolvedVoiceBlob) throw new Error('Voix off indisponible.');

      const audioBlobForVideo = bgMusicUrl ? await buildMixedAudioBlob() : resolvedVoiceBlob;
      if (!audioBlobForVideo) throw new Error('Audio indisponible pour la vidéo.');
      setVideoExportProgress(22);

      // Measure exact audio duration when AudioContext is available
      let totalDur = Math.max(2, effectiveDuration);
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          const audioAb = await audioBlobForVideo.arrayBuffer();
          const decodedAudio = await audioCtx.decodeAudioData(audioAb.slice(0));
          totalDur = Math.max(2, decodedAudio.duration);
          audioCtx.close().catch(() => {});
        }
      } catch {
        // Fallback to effectiveDuration probed server-side by ffprobe
      }

      const width = videoFormat === '9:16' ? 1080 : videoFormat === '1:1' ? 1080 : 1920;
      const height = videoFormat === '9:16' ? 1920 : videoFormat === '1:1' ? 1080 : 1080;
      const isVertical = videoFormat === '9:16';

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D indisponible.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      let activeBgVideoBlob = bgVideoBlob;
      if (!activeBgVideoBlob && bgVideoUrl && isIdbMediaUri(bgVideoUrl)) {
        activeBgVideoBlob = await getMediaBlobByUri(bgVideoUrl);
      }

      // Load all selected slideshow images when no background video is active
      const slideUrlsToLoad =
        !activeBgVideoBlob && resolvedSlideshowUrls.length > 0
          ? resolvedSlideshowUrls
          : !activeBgVideoBlob && resolvedImageUrl
          ? [resolvedImageUrl]
          : [];

      const loadedSlideImages: HTMLImageElement[] = [];
      if (slideUrlsToLoad.length > 0) {
        const loaded = await Promise.all(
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
        loaded.forEach((img) => {
          if (img) loadedSlideImages.push(img);
        });
      }

      const bgImg: HTMLImageElement | null = loadedSlideImages[0] || null;

      // Draw crisp base backdrop + subtle dark overlay + title watermark
      if (bgImg) {
        drawImageCover(ctx, bgImg, width, height, 1.02);
        ctx.fillStyle = 'rgba(10, 10, 18, 0.45)';
        ctx.fillRect(0, 0, width, height);
      } else {
        const g = ctx.createLinearGradient(0, 0, width, height);
        g.addColorStop(0, '#1e1b4b');
        g.addColorStop(0.5, '#181825');
        g.addColorStop(1, '#09090b');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f59e0b';
      ctx.font = `bold ${isVertical ? 38 : 40}px sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 10;
      ctx.fillText(poemTitle.toUpperCase(), width / 2, isVertical ? 136 : 96, width - 120);
      ctx.shadowBlur = 0;

      const kemanSealImg = showKemanSeal ? await loadKemanSealImage() : null;
      if (kemanSealImg && !activeBgVideoBlob) {
        drawKemanSealOverlay(ctx, kemanSealImg, width, height);
      }

      const fontPx =
        subtitleSize === 'sm'
          ? isVertical ? 44 : 46
          : subtitleSize === 'lg'
          ? isVertical ? 62 : 66
          : isVertical ? 52 : 56;

      // Pre-wrap subtitle cues to fit exact canvas bounds
      ctx.font = `bold ${fontPx}px sans-serif`;
      const maxTextWidth = width - (isVertical ? 140 : 240);
      const wrappedSegments = segments.map((seg) => ({
        start: seg.start,
        end: seg.end,
        text: wrapCanvasLines(ctx, seg.text, maxTextWidth).join('\n') || seg.text,
      }));

      const backdropBlob = activeBgVideoBlob
        ? null
        : await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
          );
      setVideoExportProgress(38);

      const baseSlug = `${sanitizeFileSlug(poemTitle)}_${videoFormat.replace(':', 'x')}`;
      let finalFileName = `${baseSlug}.mp4`;
      let videoBlob: Blob | null = null;
      let directUrl: string | null = null;

      // Si diaporama multi-images (>= 2 images), transition/animation/effet actif sans vidéo de fond, on passe par le compilateur multi-frames local
      const useClientSlideshowCompiler =
        !activeBgVideoBlob &&
        (loadedSlideImages.length >= 2 ||
          (loadedSlideImages.length === 1 &&
            (transitionStyle === 'zoom' || animationStyle !== 'none' || effectStyle !== 'none')));

      // Skip server upload if user attached a huge >24 MB background video, active Keman seal on video, or slideshow compiler
      const skipServerUpload =
        useClientSlideshowCompiler ||
        Boolean(activeBgVideoBlob && (activeBgVideoBlob.size > 24 * 1024 * 1024 || Boolean(kemanSealImg)));

      if (!skipServerUpload) {
        const uploadAudioBlob = await compressAudioForVideoUpload(audioBlobForVideo);

        const formData = new FormData();
        const audioExt =
          uploadAudioBlob.type.includes('mp3') || uploadAudioBlob.type.includes('mpeg')
            ? 'mp3'
            : uploadAudioBlob.type.includes('mp4') || uploadAudioBlob.type.includes('m4a')
            ? 'm4a'
            : 'wav';
        formData.append('audio', uploadAudioBlob, `slam-audio.${audioExt}`);
        if (activeBgVideoBlob) {
          const vidExt = activeBgVideoBlob.type.includes('webm') ? 'webm' : 'mp4';
          formData.append('video', activeBgVideoBlob, `slam-bg.${vidExt}`);
        } else if (backdropBlob) {
          formData.append('image', backdropBlob, 'slam-backdrop.jpg');
        }
        formData.append('outputFilename', finalFileName);
        formData.append('width', String(width));
        formData.append('height', String(height));
        formData.append('durationSec', String(totalDur));
        formData.append('subtitleStyle', subtitleStyle);
        formData.append('subtitlePosition', subtitlePosition);
        formData.append('subtitleFontPx', String(fontPx));
        formData.append('subtitleBgOpacity', String(subtitleBgOpacity));
        formData.append('subtitleBgTint', subtitleBgTint);
        formData.append('subtitleOutline', subtitleOutline ? 'true' : 'false');
        formData.append('subtitleUppercase', subtitleUppercase ? 'true' : 'false');
        formData.append('segmentsJson', JSON.stringify(wrappedSegments));

        progressTimer = window.setInterval(() => {
          setVideoExportProgress((prev) => (prev < 88 ? prev + 3 : prev));
        }, 350);

        const abortController = new AbortController();
        const timeoutMs = activeBgVideoBlob ? 70_000 : 45_000;
        const timeoutId = window.setTimeout(() => abortController.abort(), timeoutMs);

        try {
          const response = await authFetch('/api/compile-slam-video', {
            method: 'POST',
            body: formData,
            signal: abortController.signal,
          });

          if (response.ok) {
            directUrl = response.headers.get('X-Download-Url');
            const mp4Buffer = await response.arrayBuffer();
            if (mp4Buffer.byteLength > 512) {
              videoBlob = new Blob([mp4Buffer], { type: 'video/mp4' });
              setVideoExportProgress(96);
            }
          } else {
            const errJson = await safeJsonResponse<any>(response, 'du compilateur vidéo').catch(() => null);
            console.warn('Server video compile fallback triggered:', response.status, errJson?.code || errJson?.error);
          }
        } catch (serverErr) {
          console.warn('Server video compile failed/timed out, switching to local compiler:', serverErr);
        } finally {
          window.clearTimeout(timeoutId);
          if (progressTimer !== null) {
            clearInterval(progressTimer);
            progressTimer = null;
          }
        }
      }

      // Compilateur navigateur H.264+AAC (WebCodecs / MediaRecorder) avec transitions, animations & effets
      if (!videoBlob) {
        const localResult = await compileSlamVideoInBrowser({
          audioBlob: audioBlobForVideo,
          backdropCanvas: canvas,
          slides: loadedSlideImages,
          kemanSealImage: kemanSealImg,
          transitionStyle,
          animationStyle,
          effectStyle,
          effectIntensity,
          perPairTransitions,
          perSlideDurations,
          perSlideStartTimes,
          slideDurationSec,
          autoFitSlidesToAudio,
          bgVideoBlob: activeBgVideoBlob,
          width,
          height,
          durationSec: totalDur,
          subtitleStyle,
          subtitlePosition,
          subtitleFontPx: fontPx,
          subtitleBgOpacity,
          subtitleBgTint,
          subtitleOutline,
          subtitleUppercase,
          subtitleCornerStyle,
          segments: wrappedSegments,
          title: poemTitle,
          onProgress: (pct) => setVideoExportProgress(pct),
        });
        videoBlob = localResult.blob;
        finalFileName = `${baseSlug}.${localResult.extension}`;
        directUrl = null;
      }

      if (compiledVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(compiledVideoUrl);
      const nextUrl = URL.createObjectURL(videoBlob);
      setCompiledVideoBlob(videoBlob);
      setCompiledVideoUrl(nextUrl);

      setVideoExportProgress(98);
      await presentReadyDownload(videoBlob, finalFileName, directUrl);
      setVideoExportProgress(100);
      addToast(`Vidéo (${videoFormat}) prête à enregistrer sur votre appareil !`, 'success');
    } catch (err: any) {
      console.error('Video compile error:', err);
      setVideoExportProgress(0);
      addToast(err?.message || 'Erreur lors de la compilation vidéo.', 'error');
    } finally {
      if (progressTimer !== null) clearInterval(progressTimer);
      setIsExportingVideo(false);
    }
  };

  // Scrub / Seek Timeline in Real Time (updates visual slide, subtitles, voice, music & background video)
  const handleSeekTimeline = (nextSec: number) => {
    const maxDuration = Math.max(0.1, stageTotalDuration);
    const clamped = Math.max(0, Math.min(maxDuration, Number.isFinite(nextSec) ? nextSec : 0));
    playbackAnchorMsRef.current = performance.now() - clamped * 1000;
    lastReportedTimeRef.current = clamped;
    setCurrentTime(clamped);

    if (voiceAudioRef.current) {
      const vDur = voiceAudioRef.current.duration;
      const vTarget =
        vDur && Number.isFinite(vDur) && vDur > 0
          ? Math.min(clamped, Math.max(0, vDur - 0.01))
          : clamped;
      voiceAudioRef.current.currentTime = vTarget;
    }
    if (musicAudioRef.current && bgMusicUrl) {
      const mDur = musicAudioRef.current.duration;
      musicAudioRef.current.currentTime =
        mDur && Number.isFinite(mDur) && mDur > 0 ? clamped % mDur : clamped;
    }
    if (bgVideoRef.current) {
      const bDur = bgVideoRef.current.duration;
      bgVideoRef.current.currentTime =
        bDur && Number.isFinite(bDur) && bDur > 0 ? clamped % bDur : clamped;
    }
  };

  // Handle Play/Pause (Synchronized Voice + Backing Music + Visual Timeline)
  const togglePlay = () => {
    const canPlay =
      Boolean(voiceAudioUrl) ||
      resolvedSlideshowUrls.length > 0 ||
      Boolean(resolvedBgVideoUrl) ||
      segments.length > 0;
    if (!canPlay) {
      addToast('Ajoutez un texte, un visuel ou générez la voix off pour lancer la lecture.', 'info');
      return;
    }

    if (isPreviewingBgOnly && musicAudioRef.current) {
      musicAudioRef.current.pause();
      setIsPreviewingBgOnly(false);
    }

    if (isPlaying) {
      setIsPlaying(false);
      if (voiceAudioRef.current) voiceAudioRef.current.pause();
      if (musicAudioRef.current) musicAudioRef.current.pause();
      if (bgVideoRef.current) bgVideoRef.current.pause();
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    } else {
      const startAt = currentTime >= stageTotalDuration - 0.05 ? 0 : currentTime;
      if (startAt !== currentTime) {
        setCurrentTime(startAt);
      }
      setIsPlaying(true);
      if (voiceAudioRef.current) {
        voiceAudioRef.current.volume = Math.max(0, Math.min(1, voiceVolume));
        voiceAudioRef.current.currentTime = startAt;
        voiceAudioRef.current.play().catch(() => {});
      }
      if (musicAudioRef.current && bgMusicUrl) {
        musicAudioRef.current.currentTime = startAt % (musicAudioRef.current.duration || 10);
        musicAudioRef.current.volume = Math.max(0, Math.min(1, bgMusicVolume));
        musicAudioRef.current.play().catch(() => {});
      }
      if (bgVideoRef.current) {
        const bDur = bgVideoRef.current.duration;
        bgVideoRef.current.currentTime = bDur && Number.isFinite(bDur) && bDur > 0 ? startAt % bDur : startAt;
        bgVideoRef.current.play().catch(() => {});
      }

      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      playbackAnchorMsRef.current = performance.now() - startAt * 1000;
      lastReportedTimeRef.current = startAt;
      const updateTime = () => {
        const vEl = voiceAudioRef.current;
        let audioPos: number;
        if (vEl && !vEl.paused && !vEl.ended && vEl.readyState >= 2) {
          audioPos = vEl.currentTime;
          playbackAnchorMsRef.current = performance.now() - audioPos * 1000;
        } else {
          audioPos = (performance.now() - playbackAnchorMsRef.current) / 1000;
        }
        const stopLimit = vEl && vEl.duration && Number.isFinite(vEl.duration) ? vEl.duration : stageTotalDuration;
        if (audioPos >= stopLimit) {
          setIsPlaying(false);
          setCurrentTime(0);
          playbackAnchorMsRef.current = performance.now();
          lastReportedTimeRef.current = 0;
          if (musicAudioRef.current) musicAudioRef.current.pause();
          if (bgVideoRef.current) bgVideoRef.current.pause();
          animFrameRef.current = null;
          return;
        }
        if (Math.abs(audioPos - lastReportedTimeRef.current) >= 0.04) {
          lastReportedTimeRef.current = audioPos;
          setCurrentTime(audioPos);
        }
        animFrameRef.current = requestAnimationFrame(updateTime);
      };
      animFrameRef.current = requestAnimationFrame(updateTime);
    }
  };

  // Save assets to project library (audio, text, photo/illustration, and compiled video with subCategory)
  const handleSaveToLibrary = () => {
    const typedNewName = showNewProjInput ? newProjectInput.trim() : '';
    const pName = typedNewName || (selectedProject !== '__NEW__' ? selectedProject.trim() : '') || 'Projet_Slam';
    if (typedNewName) {
      onCreateProject?.(typedNewName);
      setSelectedProject(typedNewName);
      setShowNewProjInput(false);
      setNewProjectInput('');
    }
    const blobToSave = mixedBlob || voiceBlob;
    const audioSuffix = mixedBlob ? 'Mix Slam' : 'Voix';
    const audioSubCat: MediaSubCategory = mixedBlob ? 'mix' : 'voix_off';

    if (blobToSave) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        if (dataUrl) {
          onSaveAssetToProject(pName, 'audios', `${poemTitle} (${audioSuffix})`, dataUrl, audioSubCat);
        }
      };
      reader.readAsDataURL(blobToSave);
    }
    if (poemText) {
      onSaveAssetToProject(pName, 'texts', `${poemTitle} (Poème)`, poemText, 'script');
    }
    if (imageUrl) {
      const imgSubCat: MediaSubCategory = imageIsPhoto ? 'photo' : 'illustration';
      onSaveAssetToProject(
        pName,
        'images',
        `${poemTitle} (${imageIsPhoto ? 'Photo' : 'Illustration'})`,
        imageUrl,
        imgSubCat
      );
    }
    if (compiledVideoBlob && compiledVideoBlob.size <= 35 * 1024 * 1024) {
      const vidReader = new FileReader();
      vidReader.onload = (e) => {
        const vidDataUrl = e.target?.result as string;
        if (vidDataUrl) {
          onSaveAssetToProject(pName, 'videos', `${poemTitle} (${videoFormat})`, vidDataUrl, 'video');
        }
      };
      vidReader.readAsDataURL(compiledVideoBlob);
    }
    if (!blobToSave && !poemText.trim() && !imageUrl) {
      addToast('Rien à enregistrer : saisissez un texte, ajoutez une image ou générez un audio.', 'info');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#1e1e2e] border border-[#f59e0b]/30 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onGoBack || onBackToHome}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-[#313244] text-[#89b4fa] hover:bg-[#89b4fa] hover:text-[#11111b] transition-colors flex items-center gap-1.5 text-xs font-bold shrink-0 cursor-pointer"
            title="Retour en arrière"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour</span>
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#f59e0b] flex items-center gap-2">
              <Mic className="w-5 h-5" />
              <span>Studio Slam & Poésie</span>
            </h1>
            <p className="text-xs text-[#a6adc8]">
              Écrivez avec le compteur slam, générez et téléchargez la voix off, ajoutez une musique de fond et exportez audio ou vidéo.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <button
            type="button"
            onClick={() => setShowLiteraryExpert((prev) => !prev)}
            className={`min-h-[40px] px-3.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
              showLiteraryExpert
                ? 'bg-[#cba6f7] text-[#11111b] border-[#cba6f7]'
                : 'bg-[#181825] text-[#cba6f7] border-[#cba6f7]/45 hover:border-[#cba6f7]'
            }`}
          >
            <Feather className="w-4 h-4" />
            <span>Assistant Littéraire Expert</span>
          </button>

          <TextToneBadge text={poemText} />

          <button
            type="button"
            onClick={() => {
              const card = document.getElementById('slam-voice-settings-card');
              if (card) {
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
              } else {
                onOpenVoiceSettings?.();
              }
            }}
            className="min-h-[40px] px-3 rounded-xl bg-[#181825] border border-[#89b4fa]/40 hover:border-[#89b4fa] text-[#89b4fa] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            title="Accéder aux réglages de la voix (voix narrative, langue, moteur)"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Réglages voix</span>
          </button>

          <button
            type="button"
            onClick={handleSaveToLibrary}
            className="flex-1 sm:flex-none min-h-[40px] px-4 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#11111b] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
          >
            <Save className="w-4 h-4" />
            <span>Enregistrer au Projet</span>
          </button>
        </div>
      </div>

      {/* Panneau Assistant Expert Littérature, Histoire & Poésie */}
      {showLiteraryExpert && (
        <LiteraryExpertAssistant
          currentText={poemText}
          apiKey={apiKey}
          language="Français"
          cadenceWpm={cadenceWpm}
          onChangeCadenceWpm={setCadenceWpm}
          targetDurationSec={targetDurationSec}
          onChangeTargetDurationSec={setTargetDurationSec}
          bgMusicDurationSec={bgMusicDurationSec}
          onApplyPoem={(poem) => {
            setPoemText(poem);
            setMeasuredVoiceDuration(null);
          }}
          onAppendPoem={(poem) => {
            setPoemText((prev) => (prev.trim() ? `${prev.trim()}\n\n${poem}` : poem));
            setMeasuredVoiceDuration(null);
          }}
          onClose={() => setShowLiteraryExpert(false)}
          addToast={addToast}
        />
      )}

      {/* Main Grid Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column 1: Poem Editor, Voice, Download & Background Music */}
        <div className="space-y-4">
          {/* Project & Title selector */}
          <div id="slam-voice-settings-card" className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-3 scroll-mt-20">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#89b4fa]">
                Projet Cible :{' '}
                {!showNewProjInput && (
                  <span className="text-[#fbbf24] font-bold">{selectedProject}</span>
                )}
              </label>
              <button
                type="button"
                onClick={() => setShowNewProjInput((prev) => !prev)}
                className="text-[11px] font-semibold text-[#f59e0b] hover:underline cursor-pointer"
              >
                {showNewProjInput ? 'Annuler' : '+ Nouveau projet'}
              </button>
            </div>
            {showNewProjInput ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={newProjectInput}
                  onChange={(e) => setNewProjectInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleConfirmNewProject();
                    }
                  }}
                  placeholder="Nom du nouveau projet..."
                  className="flex-1 p-2 rounded-lg bg-[#313244] border border-[#f59e0b]/40 text-xs text-[#cdd6f4] focus:outline-none focus:border-[#f59e0b]"
                />
                <button
                  type="button"
                  onClick={handleConfirmNewProject}
                  className="px-3.5 py-1.5 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] text-xs font-bold rounded-lg cursor-pointer shrink-0"
                >
                  Créer
                </button>
              </div>
            ) : (
              <select
                value={selectedProject}
                onChange={(e) => handleSelectProject(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
              >
                {availableProjects.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
                <option value="__NEW__">+ Créer un nouveau projet...</option>
              </select>
            )}

            <div className="flex items-center justify-between text-[11px] pt-0.5">
              <span className="text-[#a6e3a1] font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#a6e3a1] animate-pulse shrink-0" />
                <span>Auto-sauvegarde active {lastAutoSaveTime ? `(${lastAutoSaveTime})` : ''}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setPoemText(DEFAULT_POEM_TEXT);
                  setPoemTitle(`Slam_${Date.now().toString().slice(-4)}`);
                  setVisualMediaList([]);
                  setImageUrl(null);
                  setBgVideoUrl(null);
                  setBgVideoBlob(null);
                  setBgVideoTitle(null);
                  setVoiceAudioUrl(null);
                  setVoiceBlob(null);
                  addToast('Nouveau brouillon vierge prêt !', 'info');
                }}
                className="text-[10px] text-[#a6adc8] hover:text-[#f38ba8] underline cursor-pointer"
              >
                Nouveau brouillon
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#a6adc8]">Titre du Poème / Slam :</label>
                <input
                  type="text"
                  value={poemTitle}
                  onChange={(e) => setPoemTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-xs text-[#cdd6f4]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#a6adc8]">Voix Narrative :</label>
                <select
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-xs text-[#cdd6f4]"
                >
                  {customVoices.length > 0 && (
                    <optgroup label="Mes Voix Personnalisées">
                      {customVoices.map((cv) => (
                        <option key={cv.id} value={toCustomVoiceOptionId(cv.id)}>
                          ★ {cv.name} ({cv.baseVoiceName})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Voix Studio Gemini">
                    {BASE_GEMINI_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} ({v.gender})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#a6adc8]">Moteur Gemini TTS :</label>
                <select
                  value={ttsModel}
                  onChange={(e) => setTtsModel(e.target.value as 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts')}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                >
                  <option value="gemini-3.8-flash-lite-tts">Gemini Flash-Lite TTS (Rapide &amp; Précis)</option>
                  <option value="gemini-3.8-flash-tts">Gemini Flash TTS (Expressif HD)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#a6adc8]">Langue d&apos;élocution :</label>
                <select
                  value={ttsLanguage}
                  onChange={(e) => setTtsLanguage(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                >
                  <option value="Français">Français</option>
                  <option value="English">English</option>
                  <option value="Wolof">Wolof / Bilingue</option>
                  <option value="Español">Español</option>
                  <option value="Arabe">Arabe</option>
                </select>
              </div>
            </div>
          </div>

          {/* Dedicated Slam/Poetry Input Interface with Text Import + Multi-Source Voice */}
          <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-3">
            {/* Import / Insérer texte depuis Téléphone ou Bibliothèque (projet actif ou tous projets) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#313244]/70">
              <span className="text-[11px] font-bold text-[#a6adc8] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#f59e0b]" />
                <span>Source du texte :</span>
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={textFileInputRef}
                  type="file"
                  accept=".txt,.srt,.vtt,.md,.lrc,text/plain"
                  className="hidden"
                  onChange={handleUploadTextFile}
                />
                <button
                  type="button"
                  onClick={() => textFileInputRef.current?.click()}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#89b4fa]/45 text-[#89b4fa] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Importer Téléphone (.txt/.srt)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPickerConfig({
                      isOpen: true,
                      target: 'text',
                      title: 'Insérer / Charger un Texte ou Script',
                      allowedMacroTypes: ['texts'],
                      initialSubCategory: 'all',
                    })
                  }
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#f59e0b]/45 text-[#fbbf24] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Bibliothèque (Projets)</span>
                </button>
              </div>
            </div>

            {pendingImportedText && (
              <div className="p-3 rounded-xl bg-[#11111b] border border-[#89b4fa]/50 space-y-2">
                <p className="text-xs text-[#cdd6f4] font-semibold">
                  Fichier « {pendingImportedText.name} » prêt : comment l’appliquer ?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPoemText(pendingImportedText.content);
                      setPoemTitle(pendingImportedText.name);
                      setMeasuredVoiceDuration(null);
                      setPendingImportedText(null);
                      addToast(`Poème remplacé par « ${pendingImportedText.name} » !`, 'success');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#f59e0b] text-[#11111b] text-xs font-bold cursor-pointer"
                  >
                    Remplacer le poème
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPoemText((prev) => `${prev.trim()}\n\n${pendingImportedText.content}`);
                      setMeasuredVoiceDuration(null);
                      setPendingImportedText(null);
                      addToast(`Texte « ${pendingImportedText.name} » inséré à la suite !`, 'success');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#89b4fa] text-[#11111b] text-xs font-bold cursor-pointer"
                  >
                    Insérer à la suite
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingImportedText(null)}
                    className="px-3 py-1.5 rounded-lg bg-[#313244] text-[#cdd6f4] text-xs font-semibold cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}

            <SlamPoetryEditor
              value={poemText}
              onChange={(val) => {
                setPoemText(val);
                if (measuredVoiceDuration) setMeasuredVoiceDuration(null);
              }}
              cadenceWpm={cadenceWpm}
              onChangeCadenceWpm={setCadenceWpm}
              targetDurationSec={targetDurationSec}
              onChangeTargetDurationSec={setTargetDurationSec}
              onOpenLiteraryAssistant={() => setShowLiteraryExpert(true)}
              accentColor="amber"
              label="Texte du Poème / Slam"
              onNotify={addToast}
              isAudioPlaying={isPlaying}
              playbackTimeSec={currentTime}
              playbackDurationSec={effectiveDuration}
              audioElementRef={voiceAudioRef}
              hasGeneratedAudio={Boolean(voiceAudioUrl)}
              onToggleAudioPlay={togglePlay}
              onSeekAudioSec={(sec) => {
                setCurrentTime(sec);
                if (voiceAudioRef.current) voiceAudioRef.current.currentTime = sec;
              }}
              onGenerateVoice={handleGenerateVoice}
              isGeneratingVoice={isGeneratingVoice}
              selectedVoiceLabel={selectedVoiceDisplayLabel}
            />

            {/* Voice Off Source Selector: TTS AI, Phone Import, or Project Library */}
            <div className="pt-2 border-t border-[#313244]/70 space-y-2.5">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#11111b] border border-[#313244]">
                <button
                  type="button"
                  onClick={() => setVoiceSourceTab('tts')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    voiceSourceTab === 'tts'
                      ? 'bg-[#f59e0b] text-[#11111b]'
                      : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  🎙️ Voix IA
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceSourceTab('upload')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    voiceSourceTab === 'upload'
                      ? 'bg-[#f59e0b] text-[#11111b]'
                      : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  📱 Importer Voix
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceSourceTab('library')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    voiceSourceTab === 'library'
                      ? 'bg-[#f59e0b] text-[#11111b]'
                      : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  📚 Bibliothèque
                </button>
              </div>

              {voiceSourceTab === 'tts' && (
                <div className="px-3 py-2 rounded-xl bg-[#11111b] border border-[#f59e0b]/25 text-[11px] text-[#a6adc8] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Moteur actif : <strong className="text-[#fbbf24]">{selectedVoiceDisplayLabel}</strong> · {ttsLanguage} · ~{cadenceWpm} mpm
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const card = document.getElementById('slam-voice-settings-card');
                        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className="text-[11px] font-semibold text-[#89b4fa] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>Changer voix / langue</span>
                    </button>
                  </div>
                </div>
              )}

              {voiceSourceTab === 'upload' && (
                <div>
                  <input
                    ref={voiceFileInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={handleUploadVoiceFile}
                  />
                  <button
                    type="button"
                    onClick={() => voiceFileInputRef.current?.click()}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#11111b] hover:bg-[#313244] border border-dashed border-[#f59e0b]/60 text-[#fbbf24] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Importer une Voix Off depuis le téléphone (.mp3, .wav, .m4a...)</span>
                  </button>
                </div>
              )}

              {voiceSourceTab === 'library' && (
                <button
                  type="button"
                  onClick={() =>
                    setPickerConfig({
                      isOpen: true,
                      target: 'voice',
                      title: 'Choisir une Voix Off / Audio dans un Projet',
                      allowedMacroTypes: ['audios'],
                      initialSubCategory: 'voix_off',
                    })
                  }
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#11111b] hover:bg-[#313244] border border-[#f59e0b]/50 text-[#fbbf24] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>Parcourir les Voix Off (Projet actuel ou Tous les projets)</span>
                </button>
              )}
            </div>

            {/* Immediate Generated / Loaded Audio & Download Bar */}
            {voiceAudioUrl && (
              <div className="p-3 rounded-xl bg-[#11111b] border border-emerald-500/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300 min-w-0">
                    <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {voiceSourceLabel ? `${voiceSourceLabel} · ` : 'Voix prête · '}
                      ({effectiveDuration.toFixed(1)}s)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isPlaying ? 'Pause' : 'Écouter'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadVoiceMp3()}
                    disabled={isMixingAudio}
                    className="min-h-[38px] px-3 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Voix (.MP3)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadVoiceWav}
                    className="min-h-[38px] px-3 py-2 rounded-lg bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Voix (.WAV)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleMixAndDownload('mp3')}
                    disabled={isMixingAudio}
                    className="min-h-[38px] px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#11111b] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isMixingAudio ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sliders className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {bgMusicUrl
                        ? 'Mix Final (.MP3)'
                        : 'Exporter (.MP3)'}
                    </span>
                  </button>
                </div>

                {bgMusicUrl && bgMusicDurationSec && bgMusicDurationSec >= 2 && (
                  <button
                    type="button"
                    onClick={handleAdaptVoiceToMusicDuration}
                    disabled={isAdaptingVoiceDuration || isMixingAudio}
                    className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 border border-[#89b4fa]/45 text-[#89b4fa] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    title="Ajuste la vitesse d'élocution de la voix off pour épouser la durée du morceau sans modifier la hauteur de la voix"
                  >
                    {isAdaptingVoiceDuration ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isAdaptingVoiceDuration
                        ? 'Adaptation de la durée vocale en cours...'
                        : `Adapter la durée de la voix (${effectiveDuration.toFixed(1)}s) à celle du morceau (${bgMusicDurationSec.toFixed(1)}s)`}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Free Local Singing Sequence / Song Creator (Wolof Tales & Poetry) */}
          <SongSequenceStudioPanel
            apiKey={apiKey}
            selectedVoice={selectedVoice}
            customVoices={customVoices}
            ttsModel={ttsModel}
            ttsLanguage={ttsLanguage}
            onChangeVoice={setSelectedVoice}
            onChangeLanguage={setTtsLanguage}
            onChangeTtsModel={setTtsModel}
            onOpenVoiceSettings={onOpenVoiceSettings}
            currentPoemText={poemText}
            existingVoiceBlob={voiceBlob}
            projectTitle={poemTitle}
            onApplyAsMainVoice={async (blob, label) => {
              setCurrentTime(0);
              setIsPlaying(false);
              await applyVoiceBlob(blob, label);
              addToast(`« ${label} » appliquée comme piste principale !`, 'success');
            }}
            onApplyAsBgMusic={(blob, label) => {
              const nextUrl = URL.createObjectURL(blob);
              if (bgMusicUrl?.startsWith('blob:')) URL.revokeObjectURL(bgMusicUrl);
              setBgMusicUrl(nextUrl);
              setBgMusicTitle(label);
              setIsPreviewingBgOnly(false);
              clearPreviousMix();
              addToast(`« ${label} » définie comme fond sonore !`, 'success');
            }}
            addToast={addToast}
          />

          {/* Dedicated Background Music Panel (Upload, Studio Rhythms/Soundscapes, Library) */}
          <div className="p-4 bg-[#181825] rounded-xl border border-[#89b4fa]/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-[#89b4fa]" />
                <h3 className="text-xs font-bold text-[#cdd6f4]">Ajouter une Musique de Fond</h3>
              </div>
              {bgMusicUrl && (
                <button
                  type="button"
                  onClick={handleRemoveBgMusic}
                  className="text-[11px] text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Retirer</span>
                </button>
              )}
            </div>

            {/* Source Selector Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#11111b] border border-[#313244]">
              <button
                type="button"
                onClick={() => setBgMusicSourceTab('studio')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  bgMusicSourceTab === 'studio'
                    ? 'bg-[#89b4fa] text-[#11111b]'
                    : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                Rythmes Studio
              </button>
              <button
                type="button"
                onClick={() => setBgMusicSourceTab('upload')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  bgMusicSourceTab === 'upload'
                    ? 'bg-[#89b4fa] text-[#11111b]'
                    : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                Importer Audio
              </button>
              <button
                type="button"
                onClick={() => setBgMusicSourceTab('library')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  bgMusicSourceTab === 'library'
                    ? 'bg-[#89b4fa] text-[#11111b]'
                    : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                Bibliothèque ({libraryAudioTracks.length})
              </button>
            </div>

            {bgMusicSourceTab === 'studio' && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-[11px] text-[#a6adc8]">Instruments & Rythmes Traditionnels (générés en WAV) :</label>
                  <select
                    defaultValue=""
                    disabled={isGeneratingBgMusic}
                    onChange={(e) => {
                      if (e.target.value) handleApplyStudioRhythm(e.target.value);
                    }}
                    className="w-full p-2.5 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                  >
                    <option value="">-- Choisir un fond musical / instrumental --</option>
                    {TRADITIONAL_RHYTHM_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name} ({preset.bpm} BPM)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#a6adc8]">Ambiances Poétiques Naturelles :</label>
                  <div className="flex flex-wrap gap-1.5">
                    {DEFAULT_SOUNDSCAPES.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        disabled={isGeneratingBgMusic}
                        onClick={() => handleApplySoundscape(sc.id, sc.name)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#313244] text-[11px] text-[#cdd6f4] cursor-pointer disabled:opacity-50"
                      >
                        🌿 {sc.name}
                      </button>
                    ))}
                  </div>
                </div>

                {isGeneratingBgMusic && (
                  <div className="flex items-center gap-2 text-[11px] text-[#89b4fa]">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Synthèse du fond musical en cours...</span>
                  </div>
                )}
              </div>
            )}

            {bgMusicSourceTab === 'upload' && (
              <div className="space-y-2">
                <input
                  ref={bgFileInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={handleUploadBgMusicFile}
                />
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#11111b] hover:bg-[#313244] border border-dashed border-[#89b4fa]/60 text-[#89b4fa] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Importer une musique depuis votre appareil (.mp3, .wav, .m4a...)</span>
                </button>
              </div>
            )}

            {bgMusicSourceTab === 'library' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#11111b] border border-[#313244]">
                    <button
                      type="button"
                      onClick={() => setBgLibScope('current')}
                      className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                        bgLibScope === 'current'
                          ? 'bg-[#f59e0b] text-[#11111b]'
                          : 'text-[#a6adc8]'
                      }`}
                    >
                      Projet actuel
                    </button>
                    <button
                      type="button"
                      onClick={() => setBgLibScope('all')}
                      className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                        bgLibScope === 'all'
                          ? 'bg-[#89b4fa] text-[#11111b]'
                          : 'text-[#a6adc8]'
                      }`}
                    >
                      Tous les projets
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setPickerConfig({
                        isOpen: true,
                        target: 'bg_music',
                        title: 'Choisir Musique, Fond Sonore ou Mix',
                        allowedMacroTypes: ['audios'],
                        initialSubCategory: bgLibSubFilter,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-[10px] font-bold cursor-pointer"
                  >
                    Recherche avancée
                  </button>
                </div>

                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setBgLibSubFilter('all')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                      bgLibSubFilter === 'all'
                        ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa]'
                        : 'bg-[#11111b] text-[#a6adc8] border-[#313244]'
                    }`}
                  >
                    Tout
                  </button>
                  {MEDIA_SUBCATEGORY_LIST.filter((m) => m.macroType === 'audios').map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setBgLibSubFilter(cat.id)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        bgLibSubFilter === cat.id
                          ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                          : 'bg-[#11111b] text-[#a6adc8] border-[#313244]'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  ))}
                </div>

                {libraryAudioTracks.length === 0 ? (
                  <p className="text-[11px] text-[#6c7086] py-2">
                    Aucun audio correspondant dans {bgLibScope === 'current' ? `« ${selectedProject} »` : 'vos projets'}.
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {libraryAudioTracks.map((track) => {
                      const meta = getSubCategoryMeta(track.subCategory);
                      return (
                        <button
                          key={`${track.projectName}-${track.id}`}
                          type="button"
                          onClick={() => handleSelectLibraryTrack(track)}
                          className="w-full text-left px-3 py-2 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#313244] text-xs text-[#cdd6f4] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate flex items-center gap-1.5 min-w-0">
                            <FolderOpen className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                            <span className="truncate">{track.name}</span>
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border shrink-0 ${meta.badgeClass}`}>
                              {meta.shortLabel}
                            </span>
                          </span>
                          <span className="text-[10px] text-[#6c7086] shrink-0">{track.projectName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Active Background Track + Mix Volumes */}
            {bgMusicUrl && (
              <div className="p-3 rounded-xl bg-[#11111b] border border-[#89b4fa]/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#89b4fa] truncate">
                    Fond actif : {bgMusicTitle || 'Musique sélectionnée'}
                    {bgMusicDurationSec ? ` (${formatMinutesSeconds(bgMusicDurationSec)})` : ''}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {bgMusicDurationSec && bgMusicDurationSec >= 5 && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = Math.round(bgMusicDurationSec);
                          setTargetDurationSec(target);
                          const { idealWpm } = computeAutoTempoForDuration(poemText, target);
                          setCadenceWpm(idealWpm);
                          addToast(`Tempo du texte calé sur ${formatMinutesSeconds(bgMusicDurationSec)} (${idealWpm} mots/min) !`, 'success');
                        }}
                        className="px-2 py-1 rounded-lg bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 text-[#fbbf24] border border-[#f59e0b]/40 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Calcule automatiquement le tempo du texte pour qu'il corresponde à la longueur du morceau"
                      >
                        <Clock className="w-3 h-3" />
                        <span>Caler tempo texte</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={togglePreviewBgMusicOnly}
                      className="px-2.5 py-1 rounded-lg bg-[#89b4fa]/15 text-[#89b4fa] border border-[#89b4fa]/40 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {isPreviewingBgOnly ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      <span>{isPreviewingBgOnly ? 'Stop' : 'Tester'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  <label className="space-y-1 text-[#a6adc8]">
                    <div className="flex justify-between">
                      <span>Volume Voix</span>
                      <span className="font-mono text-[#cdd6f4]">{Math.round(voiceVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.4}
                      step={0.05}
                      value={voiceVolume}
                      onChange={(e) => {
                        setVoiceVolume(parseFloat(e.target.value));
                        clearPreviousMix();
                      }}
                      className="w-full accent-[#f59e0b]"
                    />
                  </label>

                  <label className="space-y-1 text-[#a6adc8]">
                    <div className="flex justify-between">
                      <span>Volume Musique</span>
                      <span className="font-mono text-[#cdd6f4]">{Math.round(bgMusicVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      value={bgMusicVolume}
                      onChange={(e) => {
                        setBgMusicVolume(parseFloat(e.target.value));
                        clearPreviousMix();
                      }}
                      className="w-full accent-[#89b4fa]"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Illustration, Photo or Video Background + Gallery Save */}
          <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#f59e0b] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Visuel Vidéo (Photo, Illustration ou Vidéo)</span>
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  ref={multiMediaFileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadMultipleMedia}
                />
                <input
                  ref={imageFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadIllustration}
                />
                <input
                  ref={bgVideoFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadBgVideo}
                />
                <button
                  type="button"
                  onClick={() => multiMediaFileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-[#f59e0b]/20 hover:bg-[#f59e0b]/30 text-[#f59e0b] border border-[#f59e0b]/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  title="Sélectionnez plusieurs photos ou vidéos à la fois depuis votre téléphone"
                >
                  <Upload className="w-3 h-3" />
                  <span>Importer Médias (Sélection multiple)</span>
                </button>
                <button
                  type="button"
                  onClick={() => imageFileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#89b4fa] hover:underline flex items-center gap-1 cursor-pointer px-1"
                >
                  <ImageIcon className="w-3 h-3" />
                  <span>Photos</span>
                </button>
                <button
                  type="button"
                  onClick={() => bgVideoFileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#f38ba8] hover:underline flex items-center gap-1 cursor-pointer px-1"
                >
                  <Film className="w-3 h-3" />
                  <span>Vidéos</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleUseKemanSealIntroVideo()}
                  className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-400/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  title="Charger l'animation vidéo officielle du sceau Keman AI (9:16) en fond"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Sceau Intro</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPickerConfig({
                      isOpen: true,
                      target: 'visual',
                      title: 'Choisir une Photo ou Vidéo (Projets)',
                      allowedMacroTypes: ['images', 'videos'],
                      initialSubCategory: 'all',
                    })
                  }
                  className="text-[11px] font-semibold text-[#fbbf24] hover:underline flex items-center gap-1 cursor-pointer px-1"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Bibliothèque</span>
                </button>
              </div>
            </div>

            {/* Ruban horizontal des visuels importés & générés (ordre gauche-droite + transitions cliquables) */}
            {visualMediaList.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#a6adc8]">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span>Ordre pour la voix off ({visualMediaList.length}) · Déplacez ◀ / ▶</span>
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {rawImageItems.length > 0 && rawImageItems[activeSelectedImgIdx] && (
                      <button
                        type="button"
                        onClick={() => handleDuplicateVisualMedia(rawImageItems[activeSelectedImgIdx])}
                        className="px-2 py-1 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] border border-[#89b4fa]/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Dupliquer l'image sélectionnée juste après elle"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Dupliquer #{activeSelectedImgIdx + 1}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => multiMediaFileInputRef.current?.click()}
                      className="px-2 py-1 rounded-lg bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 text-[#f59e0b] border border-[#f59e0b]/40 text-[11px] font-bold cursor-pointer transition-colors"
                      title="Ajouter automatiquement juste après l'image sélectionnée"
                    >
                      {rawImageItems.length > 0
                        ? `+ Ajouter après #${activeSelectedImgIdx + 1}`
                        : '+ Ajouter'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 pt-0.5 no-scrollbar">
                  {(() => {
                    const hasActiveIdMatch = Boolean(
                      selectedVisualId && visualMediaList.some((v) => v.id === selectedVisualId)
                    );
                    return visualMediaList.map((item, idx) => {
                      const isSelected = hasActiveIdMatch
                        ? item.id === selectedVisualId
                        : item.type === 'video'
                        ? bgVideoUrl === item.url
                        : imageUrl === item.url;
                      const imgOrderIdx = item.type === 'image' ? rawImageItems.findIndex((r) => r.id === item.id) : -1;
                      const nextItem = visualMediaList[idx + 1];
                      const showTransitionConnector =
                        item.type === 'image' && nextItem && nextItem.type === 'image' && imgOrderIdx >= 0;
                      const pairStyle =
                        imgOrderIdx >= 0 && perPairTransitions[imgOrderIdx]
                          ? perPairTransitions[imgOrderIdx]
                          : transitionStyle;

                      const activeSlot =
                        imgOrderIdx >= 0 ? slideTimelineMeta.slots[imgOrderIdx] : null;
                      const slotStart = activeSlot ? Math.round(activeSlot.startSec * 10) / 10 : 0;
                      const slotEnd = activeSlot ? Math.round(activeSlot.endSec * 10) / 10 : 0;

                      return (
                        <React.Fragment key={item.id}>
                          <div className="shrink-0 flex flex-col items-center gap-1">
                            <div
                              onClick={() => handleSelectVisualMedia(item)}
                              className={`group relative w-22 h-22 sm:w-24 sm:h-24 rounded-xl overflow-hidden border-2 cursor-pointer transition-all duration-150 ${
                                isSelected
                                  ? 'border-[#f59e0b] ring-2 ring-[#f59e0b]/45 shadow-lg'
                                  : 'border-[#313244] hover:border-[#89b4fa]/60'
                              }`}
                              title={item.name}
                            >
                              {item.type === 'video' ? (
                                <div className="w-full h-full bg-[#11111b] flex flex-col items-center justify-center p-1 text-center">
                                  <Film className={`w-5 h-5 mb-1 ${isSelected ? 'text-[#f59e0b]' : 'text-[#f38ba8]'}`} />
                                  <span className="text-[9px] font-bold text-[#cdd6f4] truncate w-full px-1">{item.name}</span>
                                  <span className="text-[8px] text-[#a6adc8] uppercase">Vidéo</span>
                                </div>
                              ) : (
                                <ResolvedImage
                                  src={item.url}
                                  alt={item.name}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              )}

                              {/* Badge ordre chrono ou type */}
                              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-black/80 text-white">
                                {item.type === 'video' ? 'Vidéo' : `#${imgOrderIdx + 1}`}
                              </span>

                              {/* Créneau estimé sur la voix off ou durée personnalisée / ancrée */}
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

                              {/* Retirer */}
                              <button
                                type="button"
                                onClick={(e) => handleRemoveVisualMedia(item.id, e)}
                                title="Retirer de la sélection"
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/85 hover:bg-red-600 text-white flex items-center justify-center text-[10px] cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>

                            {/* Contrôles Gauche / Dupliquer / Droite */}
                            {(visualMediaList.length > 1 || item.type === 'image') && (
                              <div className="flex items-center gap-1">
                                {visualMediaList.length > 1 && (
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={(e) => handleMoveVisualMedia(idx, -1, e)}
                                    title="Déplacer vers la gauche"
                                    aria-label="Déplacer l'image vers la gauche"
                                    className="min-w-[26px] min-h-[28px] px-1 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                  >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {item.type === 'image' && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleDuplicateVisualMedia(item, e)}
                                    title="Dupliquer cette image juste après"
                                    aria-label={`Dupliquer l'image ${imgOrderIdx + 1}`}
                                    className="min-w-[26px] min-h-[28px] px-1.5 rounded-lg bg-[#11111b] hover:bg-[#89b4fa]/25 border border-[#89b4fa]/40 text-[#89b4fa] flex items-center justify-center cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                )}
                                {visualMediaList.length > 1 && (
                                  <button
                                    type="button"
                                    disabled={idx === visualMediaList.length - 1}
                                    onClick={(e) => handleMoveVisualMedia(idx, 1, e)}
                                    title="Déplacer vers la droite"
                                    aria-label="Déplacer l'image vers la droite"
                                    className="min-w-[26px] min-h-[28px] px-1 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                  >
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Connecteur de transition cliquable entre deux images */}
                          {showTransitionConnector && (
                            <button
                              type="button"
                              onClick={() =>
                                setTransitionStudioModal({ isOpen: true, pairIndex: imgOrderIdx })
                              }
                              title="Cliquer pour configurer et prévisualiser en temps réel la transition, les animations et les effets"
                              className="shrink-0 self-center -mt-7 min-h-[44px] px-2 py-1.5 rounded-xl bg-[#11111b] hover:bg-[#f59e0b]/20 border border-[#f59e0b]/50 hover:border-[#f59e0b] text-[#fbbf24] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all shadow-sm"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              <span className="text-[9px] font-extrabold whitespace-nowrap">
                                {getTransitionLabel(pairStyle, true)}
                              </span>
                            </button>
                          )}
                        </React.Fragment>
                      );
                    });
                  })()}
                </div>

                {/* Éditeur de durée individuelle pour l'image sélectionnée */}
                {rawImageItems.length > 0 && (
                  <SlideDurationEditorBar
                    selectedSlideIndex={activeSelectedImgIdx}
                    selectedSlideName={rawImageItems[activeSelectedImgIdx]?.name}
                    slots={slideTimelineMeta.slots}
                    totalSlidesDurationSec={slideTimelineMeta.totalSlidesDurationSec}
                    referenceAudioDurationSec={effectiveDuration}
                    currentTimeSec={currentTime}
                    onSelectSlideIndex={(nextIdx) => {
                      const target = rawImageItems[nextIdx];
                      if (target) handleSelectVisualMedia(target);
                    }}
                    onChangeSlideDuration={updateSlideCustomDuration}
                    onAnchorAtTime={(slideIdx, sec) => {
                      updateSlideStartTime(slideIdx, sec);
                      if (sec !== null) {
                        addToast(`Image #${slideIdx + 1} placée à ${sec.toFixed(1)}s !`, 'success');
                      }
                    }}
                    onDuplicateSlide={(slideIdx) => {
                      const target = rawImageItems[slideIdx];
                      if (target) handleDuplicateVisualMedia(target);
                    }}
                    onResetAllDurations={resetAllSlideDurations}
                    onPreviewFromTime={(startSec) => handleSeekTimeline(startSec)}
                  />
                )}
              </div>
            )}

            {/* Résumé Transitions, Animations & Effets + Accès Studio Temps Réel */}
            {rawImageItems.length > 0 && (
              <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-bold text-[#f59e0b] flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>
                      Transitions, Animations & Effets ({rawImageItems.length} image{rawImageItems.length > 1 ? 's' : ''})
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 text-[10px] text-[#a6adc8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoFitSlidesToAudio}
                      onChange={(e) => updateAutoFitSlidesToAudio(e.target.checked)}
                      className="accent-[#f59e0b]"
                    />
                    <span>Caler sur la durée vocale</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#cdd6f4]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>Transition : <strong className="text-[#f59e0b]">{getTransitionLabel(transitionStyle)}</strong></span>
                    <span className="text-[#45475a]">·</span>
                    <span>Animation : <strong className="text-[#89b4fa]">{getAnimationLabel(animationStyle)}</strong></span>
                    <span className="text-[#45475a]">·</span>
                    <span>Effet : <strong className="text-[#cba6f7]">{getEffectLabel(effectStyle)}</strong></span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTransitionStudioModal({ isOpen: true, pairIndex: 0 })}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Ouvrir Studio Temps Réel</span>
                  </button>
                </div>

                {!autoFitSlidesToAudio && rawImageItems.length > 1 && (
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[#a6adc8] pt-0.5">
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

            {bgVideoTitle && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#11111b] border border-[#f38ba8]/40 text-[11px] text-[#f38ba8]">
                <span className="truncate">🎬 Vidéo active en fond : {bgVideoTitle}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
                    setBgVideoUrl(null);
                    setBgVideoBlob(null);
                    setBgVideoTitle(null);
                  }}
                  className="text-red-400 hover:text-red-300 font-bold shrink-0 cursor-pointer"
                >
                  Retirer
                </button>
              </div>
            )}

            <input
              type="text"
              value={imagePrompt}
              onChange={(e) => setImagePrompt(e.target.value)}
              placeholder="Ambiance visuelle ou mots-clés..."
              className="w-full p-2 rounded-lg bg-[#313244] text-xs text-[#cdd6f4]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleGenerateIllustration}
                disabled={isGeneratingImage}
                className="w-full py-2 px-3 rounded-lg bg-[#f59e0b]/20 hover:bg-[#f59e0b]/30 text-[#f59e0b] border border-[#f59e0b]/40 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
              >
                {isGeneratingImage ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Générer Visuel</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveCurrentImageToGallery()}
                disabled={!imageUrl}
                className="w-full py-2 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold cursor-pointer disabled:opacity-45 flex items-center justify-center gap-1.5"
                title="Enregistrer cette photo dans la Galerie du téléphone (Pictures/VoxArt)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Photo → Galerie</span>
              </button>
            </div>
          </div>
        </div>

        {/* Column 2: Visual Preview (9:16 Default), Audio/Video Downloads & Subtitles Editor */}
        <div className="space-y-4">
          {/* Format Selector Bar (9:16 Smartphone Vertical Default) */}
          <div className="p-2.5 bg-[#181825] rounded-xl border border-[#313244] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#cdd6f4] flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>Format Vidéo :</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVideoFormat('9:16')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                  videoFormat === '9:16'
                    ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span>9:16 Smartphone</span>
              </button>
              <button
                type="button"
                onClick={() => setVideoFormat('16:9')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                  videoFormat === '16:9'
                    ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>16:9</span>
              </button>
              <button
                type="button"
                onClick={() => setVideoFormat('1:1')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                  videoFormat === '1:1'
                    ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                }`}
              >
                <SquareIcon className="w-3 h-3" />
                <span>1:1</span>
              </button>

              <button
                type="button"
                onClick={toggleKemanSeal}
                aria-pressed={showKemanSeal}
                title="Apposer le sceau officiel Keman AI · by RidiaLArt en bas à droite de vos images et vidéos"
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  showKemanSeal
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/60 shadow-sm'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                }`}
              >
                <span className="w-4 h-4 rounded-full overflow-hidden ring-1 ring-amber-400/50 bg-black shrink-0">
                  <img
                    src={showKemanSeal ? KEMAN_SEAL_ANIMATED_GIF_URL : KEMAN_SEAL_IMAGE_URL}
                    alt="Sceau Keman AI"
                    className={showKemanSeal ? 'w-full h-full object-cover object-center scale-[1.09]' : 'w-full h-full object-cover scale-[1.15]'}
                  />
                </span>
                <span>Sceau {showKemanSeal ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          </div>

          {/* Preview Stage */}
          <div
            className={`p-4 bg-[#11111b] rounded-2xl border border-[#313244] relative overflow-hidden flex flex-col justify-between shadow-inner ${
              videoFormat === '9:16'
                ? 'aspect-[9/16] max-w-[310px] sm:max-w-[340px] w-full mx-auto'
                : videoFormat === '1:1'
                ? 'aspect-square max-w-[390px] w-full mx-auto'
                : 'aspect-video w-full'
            }`}
          >
            {resolvedBgVideoUrl ? (
              <video
                ref={bgVideoRef}
                src={resolvedBgVideoUrl}
                muted
                loop
                autoPlay
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-70"
              />
            ) : resolvedSlideshowUrls.length > 0 ? (() => {
              const slideState = computeActiveSlideState(
                resolvedSlideshowUrls.length,
                currentTime,
                stageTotalDuration,
                transitionStyle,
                slideDurationSec,
                autoFitSlidesToAudio,
                perPairTransitions,
                perSlideDurations,
                perSlideStartTimes
              );
              const currSrc = resolvedSlideshowUrls[slideState.currentIndex] || resolvedSlideshowUrls[0];
              const nextSrc = resolvedSlideshowUrls[slideState.nextIndex] || currSrc;
              const isMulti = resolvedSlideshowUrls.length > 1;

              return (
                <>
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
                    baseOpacity={0.78}
                  />
                  <div className="absolute inset-0 bg-[#0a0a12]/30 pointer-events-none" />
                </>
              );
            })() : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#1e1b4b] via-[#181825] to-[#09090b] opacity-95" />
            )}

            {/* Top Title Safe Zone */}
            <div className="relative z-10 text-center pt-2 px-2">
              <h2 className="text-xs sm:text-sm font-bold text-[#f59e0b] tracking-wider uppercase drop-shadow">
                {poemTitle}
              </h2>
            </div>

            {/* Active Subtitles Stage Overlay */}
            {(() => {
              const activeCue =
                segments.find((s) => currentTime >= s.start && currentTime < s.end) ||
                (currentTime >= (segments[segments.length - 1]?.end || 0)
                  ? segments[segments.length - 1]
                  : segments[0]);

              const posClass =
                subtitlePosition === 'top'
                  ? 'justify-start pt-4'
                  : subtitlePosition === 'center'
                  ? 'justify-center'
                  : 'justify-end pb-20';

              const textColor =
                subtitleStyle === 'gold_slam'
                  ? '#fde68a'
                  : subtitleStyle === 'neon_cyan'
                  ? '#e0f2fe'
                  : '#ffffff';

              const cornerClass =
                subtitleCornerStyle === 'sharp'
                  ? 'rounded-sm'
                  : subtitleCornerStyle === 'pill'
                  ? 'rounded-full'
                  : 'rounded-xl';

              const sizeClass =
                subtitleSize === 'sm'
                  ? 'text-xs sm:text-sm'
                  : subtitleSize === 'lg'
                  ? 'text-base sm:text-xl'
                  : 'text-sm sm:text-base';

              const stageWordTimeline =
                (isPlaying || currentTime > 0) && activeCue
                  ? buildWordPlaybackTimeline(activeCue.text, Math.max(0.5, activeCue.end - activeCue.start), cadenceWpm)
                  : null;
              const cueLocalTime = activeCue ? Math.max(0, currentTime - activeCue.start) : 0;

              return (
                <div className={`relative z-10 flex-1 flex flex-col items-center px-2 ${posClass}`}>
                  {segments.length > 0 && activeCue ? (
                    <div
                      className={`max-w-[94%] text-center font-extrabold leading-snug break-words whitespace-pre-wrap px-3.5 py-2 ${cornerClass} ${
                        subtitleBgOpacity > 5 ? 'backdrop-blur-sm border shadow-lg' : ''
                      } ${subtitleUppercase ? 'uppercase' : ''} ${sizeClass}`}
                      style={{
                        backgroundColor: getSubtitleBgColorRgba(subtitleStyle, subtitleBgOpacity, subtitleBgTint),
                        borderColor: getSubtitleBorderColorRgba(subtitleStyle, subtitleBgOpacity, subtitleBgTint),
                        color: textColor,
                        textShadow: subtitleOutline
                          ? '0 2px 4px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)'
                          : '0 1px 2px rgba(0,0,0,0.45)',
                      }}
                    >
                      {stageWordTimeline && stageWordTimeline.words.length > 0 ? (
                        <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                          {stageWordTimeline.words.map((w) => {
                            const isActive = cueLocalTime >= w.startSec && cueLocalTime <= w.endSec + 0.02;
                            return (
                              <span
                                key={w.id}
                                className={`inline-block transition-transform duration-150 ${
                                  isActive ? 'text-[#fbbf24] scale-[1.08] underline decoration-[#fbbf24]' : ''
                                }`}
                              >
                                {w.text}
                              </span>
                            );
                          })}
                        </span>
                      ) : (
                        activeCue.text
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[#a6adc8] text-center">
                      Rédigez votre poème pour prévisualiser les sous-titres.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Optional Keman AI by RidiaLArt Bottom-Right Animated Seal Overlay */}
            {showKemanSeal && (
              <div
                className="absolute bottom-[74px] right-3 z-[15] w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden ring-1 ring-amber-400/60 shadow-lg bg-black/90 pointer-events-none opacity-95"
                title="Sceau officiel Keman AI by RidiaLArt"
              >
                <img
                  src={KEMAN_SEAL_ANIMATED_GIF_URL}
                  alt="Sceau Keman AI by RidiaLArt"
                  className="w-full h-full object-cover object-center scale-[1.09]"
                />
              </div>
            )}

            {/* Hidden audio elements */}
            {resolvedVoiceUrl && (
              <audio
                ref={voiceAudioRef}
                src={resolvedVoiceUrl}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (d && Number.isFinite(d) && d > 0) {
                    setMeasuredVoiceDuration(d);
                  }
                }}
                onEnded={() => {
                  setIsPlaying(false);
                  if (musicAudioRef.current) musicAudioRef.current.pause();
                }}
              />
            )}
            {resolvedBgMusicUrl && (
              <audio
                ref={musicAudioRef}
                src={resolvedBgMusicUrl}
                loop
                onEnded={() => setIsPreviewingBgOnly(false)}
              />
            )}

            {/* Play/Pause & Interactive Timeline Seek Control Bar */}
            {(() => {
              const totalTimelineSpan = Math.max(0.1, stageTotalDuration);
              const clampedTimelinePos = Math.min(currentTime, totalTimelineSpan);
              const timelinePct = Math.min(100, Math.max(0, (clampedTimelinePos / totalTimelineSpan) * 100));
              const canPlayTimeline =
                Boolean(voiceAudioUrl) ||
                resolvedSlideshowUrls.length > 0 ||
                Boolean(resolvedBgVideoUrl) ||
                segments.length > 0;
              const activeSlideLabel =
                resolvedSlideshowUrls.length > 1
                  ? (() => {
                      const sState = computeActiveSlideState(
                        resolvedSlideshowUrls.length,
                        clampedTimelinePos,
                        totalTimelineSpan,
                        transitionStyle,
                        slideDurationSec,
                        autoFitSlidesToAudio,
                        perPairTransitions,
                        perSlideDurations,
                        perSlideStartTimes
                      );
                      return `Img ${sState.currentIndex + 1}/${resolvedSlideshowUrls.length}`;
                    })()
                  : null;

              return (
                <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-black/75 backdrop-blur-md border border-white/15">
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={!canPlayTimeline}
                    aria-label={isPlaying ? 'Mettre en pause' : 'Lire la timeline'}
                    className="w-10 h-10 rounded-full bg-[#f59e0b] text-[#11111b] flex items-center justify-center cursor-pointer hover:scale-105 transition-transform disabled:opacity-45 shrink-0 shadow-md"
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>

                  <div className="flex-1 mx-1 min-w-0">
                    <div className="flex items-center justify-between text-[10px] mb-0.5 tabular-nums gap-2">
                      <span className="font-bold text-[#fbbf24]">{clampedTimelinePos.toFixed(1)}s</span>
                      {activeSlideLabel && (
                        <span className="font-semibold text-[#cdd6f4] truncate">{activeSlideLabel}</span>
                      )}
                      <span className="text-[#a6adc8]">
                        {totalTimelineSpan.toFixed(1)}s {measuredVoiceDuration ? '(voix)' : `(${cadenceWpm} mpm)`}
                      </span>
                    </div>

                    <div className="relative w-full h-7 flex items-center select-none touch-none">
                      <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden pointer-events-none">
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
                        max={totalTimelineSpan}
                        step={0.05}
                        value={clampedTimelinePos}
                        onChange={(e) => handleSeekTimeline(parseFloat(e.target.value))}
                        aria-label="Curseur de position sur la timeline"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={bgMusicUrl ? () => void handleMixAndDownload('mp3') : () => void handleDownloadVoiceMp3()}
                    disabled={!voiceAudioUrl || isMixingAudio}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#89b4fa] text-[#11111b] font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                    title="Télécharger l'audio MP3 universel"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>MP3</span>
                  </button>
                </div>
              );
            })()}
          </div>

          {rawImageItems.length > 0 && (
            <VoiceoverWaveformTimeline
              audioSource={voiceBlob || resolvedVoiceUrl || resolvedBgMusicUrl || null}
              totalDurationSec={Math.max(effectiveDuration, stageTotalDuration)}
              currentTimeSec={currentTime}
              slots={slideTimelineMeta.slots}
              selectedSlideIndex={activeSelectedImgIdx}
              slideNames={rawImageItems.map((it) => it.name)}
              segments={segments}
              isPlaying={isPlaying}
              onTogglePlay={togglePlay}
              onSelectSlideIndex={(nextIdx) => {
                const target = rawImageItems[nextIdx];
                if (target) handleSelectVisualMedia(target);
              }}
              onSeekTime={(sec) => handleSeekTimeline(sec)}
              onAnchorSlideStartTime={(slideIdx, sec) => {
                updateSlideStartTime(slideIdx, sec);
              }}
            />
          )}

          <InlineVisualStudioDrawer
            slidesCount={Math.max(1, rawImageItems.length)}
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
            previewThumbUrl={resolvedSlideItems[0]?.src || resolvedImageUrl || null}
          />

          <AudioTransductionPanel
            audioSource={voiceBlob || resolvedVoiceUrl || resolvedBgMusicUrl || null}
            slidesCount={rawImageItems.length}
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

          {/* Export Audio, SRT & Video Bar */}
          <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#cdd6f4] flex items-center gap-1.5">
                <Download className="w-4 h-4 text-[#89b4fa]" />
                <span>Export Audio, Sous-titres &amp; Vidéo ({videoFormat})</span>
              </h3>
              <button
                type="button"
                role="switch"
                aria-checked={includeRichId3}
                onClick={() => {
                  const next = !includeRichId3;
                  setIncludeRichId3(next);
                  setIncludeRichProjectId3Preference(next);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
                  includeRichId3
                    ? 'bg-[#f59e0b]/20 border-[#f59e0b]/55 text-[#fbbf24]'
                    : 'bg-[#11111b] border-[#313244] text-[#a6adc8]'
                }`}
                title="Inclure biographie de l'auteur, date de création et catégorie de l'œuvre dans les tags ID3 MP3"
              >
                <Tag className="w-3 h-3 shrink-0" />
                <span>ID3 Auteur &amp; Date : {includeRichId3 ? 'Inclus' : 'Off'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadVoiceMp3()}
                disabled={!voiceAudioUrl || isMixingAudio}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#11111b] hover:bg-[#313244] border border-[#f59e0b]/45 text-[#fbbf24] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Voix (.MP3)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleMixAndDownload('mp3')}
                disabled={!voiceAudioUrl || isMixingAudio}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#11111b] hover:bg-[#313244] border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                {isMixingAudio ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sliders className="w-3.5 h-3.5" />
                )}
                <span>Mix Final (.MP3)</span>
              </button>

              <button
                type="button"
                onClick={handleMixAndDownloadWav}
                disabled={!voiceAudioUrl || isMixingAudio}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#11111b] hover:bg-[#313244] border border-[#89b4fa]/40 text-[#89b4fa] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Audio (.WAV)</span>
              </button>

              <button
                type="button"
                onClick={handleCompileAndDownloadVideo}
                disabled={!voiceAudioUrl || isExportingVideo}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#11111b] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                {isExportingVideo ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Film className="w-3.5 h-3.5" />
                )}
                <span>
                  {isExportingVideo ? `MP4 ${videoExportProgress}%` : `Vidéo MP4 (${videoFormat})`}
                </span>
              </button>
            </div>
            <p className="text-[10px] text-[#a6adc8] flex flex-wrap items-center justify-between gap-2">
              <span>Format MP4 universel (H.264 + AAC) compatible InShot, CapCut, Android & iPhone.</span>
              {(compiledVideoBlob || compiledVideoUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    const ext = compiledVideoBlob?.type?.includes('webm') ? 'webm' : 'mp4';
                    const fileName = `${sanitizeFileSlug(poemTitle)}_${videoFormat.replace(':', 'x')}.${ext}`;
                    if (compiledVideoBlob) {
                      void presentReadyDownload(compiledVideoBlob, fileName);
                    } else if (compiledVideoUrl) {
                      void presentReadyDownload(new Blob([], { type: `video/${ext}` }), fileName, compiledVideoUrl);
                    }
                  }}
                  className="text-[#f59e0b] font-semibold hover:underline cursor-pointer"
                >
                  Re-télécharger la vidéo
                </button>
              )}
            </p>
          </div>

          {/* Subtitles Style & Timeline Editor */}
          <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#cdd6f4] flex items-center gap-1.5">
                <Subtitles className="w-4 h-4 text-[#f59e0b]" />
                <span>Sous-titres ({segments.length} séquences)</span>
              </h3>
              <button
                type="button"
                onClick={handleDownloadSrt}
                disabled={segments.length === 0}
                className="px-2.5 py-1 rounded-lg bg-[#11111b] hover:bg-[#313244] border border-[#f59e0b]/40 text-[#f59e0b] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <Download className="w-3 h-3" />
                <span>Exporter .SRT</span>
              </button>
            </div>

            {/* Subtitle Visual Customization (Persisted & Synced with Réglages) */}
            <div className="flex flex-wrap gap-2">
              <select
                value={subtitlePosition}
                onChange={(e) => updateSubtitlePosition(e.target.value as 'bottom' | 'center' | 'top')}
                aria-label="Position des sous-titres"
                className="flex-1 min-w-[130px] p-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4]"
              >
                <option value="bottom">Position : Bas</option>
                <option value="center">Position : Centre</option>
                <option value="top">Position : Haut</option>
              </select>

              <select
                value={subtitleStyle}
                onChange={(e) => updateSubtitleStyle(e.target.value as 'dark_white' | 'gold_slam' | 'neon_cyan')}
                aria-label="Style des sous-titres"
                className="flex-1 min-w-[130px] p-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4]"
              >
                <option value="dark_white">Style : Classique</option>
                <option value="gold_slam">Style : Or Slam</option>
                <option value="neon_cyan">Style : Néon Cyan</option>
              </select>

              <select
                value={subtitleSize}
                onChange={(e) => updateSubtitleSize(e.target.value as 'sm' | 'md' | 'lg')}
                aria-label="Taille des sous-titres"
                className="flex-1 min-w-[120px] p-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4]"
              >
                <option value="sm">Taille : Petite</option>
                <option value="md">Taille : Moyenne</option>
                <option value="lg">Taille : Grande</option>
              </select>
            </div>

            {/* Opacité du fond & options d'affichage */}
            <div className="p-2.5 rounded-lg bg-[#11111b] border border-[#313244] space-y-2 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#a6adc8] font-semibold">
                  Opacité du fond :
                  <span className="ml-1.5 font-mono font-bold text-[#67e8f9]">{subtitleBgOpacity}%</span>
                </span>
                <div className="flex items-center gap-1 flex-wrap">
                  {[0, 40, 80, 100].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => updateSubtitleBgOpacity(v)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                        subtitleBgOpacity === v
                          ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                          : 'bg-[#181825] text-[#cdd6f4] border-[#313244]'
                      }`}
                    >
                      {v === 0 ? '0% Transp.' : `${v}%`}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={subtitleBgOpacity}
                onChange={(e) => updateSubtitleBgOpacity(Number(e.target.value))}
                aria-label="Opacité du fond des sous-titres"
                className="w-full accent-[#f59e0b] cursor-pointer"
              />
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <select
                  value={subtitleBgTint}
                  onChange={(e) => updateSubtitleBgTint(e.target.value as SubtitleBgTintOption)}
                  aria-label="Couleur du fond des sous-titres"
                  className="flex-1 min-w-[120px] p-1.5 rounded-lg bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4]"
                >
                  <option value="auto">Fond : Auto</option>
                  <option value="black">Fond : Noir pur</option>
                  <option value="obsidian">Fond : Obsidienne</option>
                  <option value="amber">Fond : Ambre sombre</option>
                  <option value="navy">Fond : Bleu nuit</option>
                </select>
                <select
                  value={subtitleCornerStyle}
                  onChange={(e) => updateSubtitleCornerStyle(e.target.value as SubtitleCornerStyleOption)}
                  aria-label="Forme du fond des sous-titres"
                  className="flex-1 min-w-[115px] p-1.5 rounded-lg bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4]"
                >
                  <option value="rounded">Cadre : Arrondi</option>
                  <option value="sharp">Cadre : Rectangulaire</option>
                  <option value="pill">Cadre : Pilule</option>
                </select>
                <label className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#181825] border border-[#313244] text-[#cdd6f4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subtitleOutline}
                    onChange={(e) => updateSubtitleOutline(e.target.checked)}
                    className="accent-[#f59e0b]"
                  />
                  <span>Contour</span>
                </label>
                <label className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#181825] border border-[#313244] text-[#cdd6f4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subtitleUppercase}
                    onChange={(e) => updateSubtitleUppercase(e.target.checked)}
                    className="accent-[#f59e0b]"
                  />
                  <span>MAJ.</span>
                </label>
              </div>
            </div>

            {/* Calibration Synchro Légende / Voix Off */}
            <div className="p-2.5 rounded-lg bg-[#11111b] border border-[#313244] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-[#a6adc8] font-semibold">
                Calage Synchro Voix / Légende :
                <span className="ml-1.5 font-mono text-[#f59e0b]">
                  {syncOffsetSec > 0 ? `+${syncOffsetSec.toFixed(2)}s` : `${syncOffsetSec.toFixed(2)}s`}
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateSyncOffsetSec(syncOffsetSec - 0.2)}
                  className="px-2 py-0.5 rounded bg-[#181825] border border-[#313244] text-[#cdd6f4] hover:border-[#f59e0b] cursor-pointer"
                >
                  -0.2s
                </button>
                <button
                  type="button"
                  onClick={() => updateSyncOffsetSec(0)}
                  className="px-2 py-0.5 rounded bg-[#181825] border border-[#313244] text-[#a6adc8] hover:text-white cursor-pointer"
                >
                  0s
                </button>
                <button
                  type="button"
                  onClick={() => updateSyncOffsetSec(syncOffsetSec + 0.2)}
                  className="px-2 py-0.5 rounded bg-[#181825] border border-[#313244] text-[#cdd6f4] hover:border-[#f59e0b] cursor-pointer"
                >
                  +0.2s
                </button>
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {segments.map((seg, idx) => {
                const isActiveSeg = isPlaying && currentTime >= seg.start && currentTime < seg.end;
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 p-2 rounded-lg border text-xs transition-colors ${
                      isActiveSeg
                        ? 'bg-[#f59e0b]/15 border-[#f59e0b]/60'
                        : 'bg-[#11111b] border-[#313244]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentTime(seg.start);
                        if (voiceAudioRef.current) voiceAudioRef.current.currentTime = seg.start;
                      }}
                      title="Aller à ce moment"
                      className="text-[10px] font-mono text-[#f59e0b] hover:underline shrink-0 cursor-pointer"
                    >
                      {seg.start.toFixed(1)}s-{seg.end.toFixed(1)}s
                    </button>
                    <input
                      type="text"
                      value={seg.text}
                      onChange={(e) => {
                        const next = [...segments];
                        next[idx].text = e.target.value;
                        setSegments(next);
                      }}
                      className="flex-1 bg-transparent text-[#cdd6f4] focus:outline-none min-w-0"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <LibraryMediaPickerModal
        isOpen={pickerConfig.isOpen}
        onClose={() => setPickerConfig((prev) => ({ ...prev, isOpen: false }))}
        library={library}
        activeProject={selectedProject !== '__NEW__' ? selectedProject : ''}
        title={pickerConfig.title}
        allowedMacroTypes={pickerConfig.allowedMacroTypes}
        initialSubCategory={pickerConfig.initialSubCategory}
        allowInsertModeForText={pickerConfig.target === 'text'}
        onSelect={(item) => void handlePickedLibraryMedia(item)}
      />

      <VisualTransitionStudioModal
        isOpen={transitionStudioModal.isOpen}
        onClose={() => setTransitionStudioModal((prev) => ({ ...prev, isOpen: false }))}
        slides={resolvedSlideItems}
        initialPairIndex={transitionStudioModal.pairIndex}
        initialAspectFormat={videoFormat}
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
    </div>
  );
};
