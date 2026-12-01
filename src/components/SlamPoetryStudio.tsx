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
  DEFAULT_SOUNDSCAPES,
  TRADITIONAL_RHYTHM_PRESETS,
  playContinuousSoundscape,
  renderCompositionToWav,
} from '../utils/africanAudioEngine';
import {
  adaptAudioDurationToTarget,
  audioBufferToWavBlob,
  compressWavForUpload,
  exportAudioBlobAsMp3,
  exportAudioBlobAsWav,
  exportAudioDataAsWav,
  presentReadyDownload,
  readSourceUrlToArrayBuffer,
  saveImageToPhoneGallery,
  triggerSafeDownload,
} from '../utils/audioExport';
import { renderStudioMixWithDucking } from '../utils/audioDuckingEngine';
import { SlamPoetryEditor } from './SlamPoetryEditor';
import { LiteraryExpertAssistant } from './LiteraryExpertAssistant';
import { LibraryMediaPickerModal, PickedLibraryMediaItem } from './LibraryMediaPickerModal';
import { useResolvedMediaUrl } from './ResolvedMedia';
import {
  loadSessionRecoverySnapshot,
  saveRecoveryVoiceBlob,
  saveSlamDraftSnapshot,
} from '../utils/sessionRecovery';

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

export const SlamPoetryStudio: React.FC<SlamPoetryStudioProps> = ({
  apiKey,
  customVoices,
  library,
  addToast,
  onSaveAssetToProject,
  onCreateProject,
  onBackToHome,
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
    addToast(`Projet « ${trimmed} » créé et sélectionné !`, 'success');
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
  const [voiceVolume, setVoiceVolume] = useState<number>(1.0);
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
  const [bgMusicTitle, setBgMusicTitle] = useState<string | null>(null);
  const [bgMusicDurationSec, setBgMusicDurationSec] = useState<number | null>(null);
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(0.28);
  const [bgMusicSourceTab, setBgMusicSourceTab] = useState<'studio' | 'upload' | 'library'>('studio');
  const [bgLibScope, setBgLibScope] = useState<'current' | 'all'>('all');
  const [bgLibSubFilter, setBgLibSubFilter] = useState<MediaSubCategory | 'all'>('all');
  const [isGeneratingBgMusic, setIsGeneratingBgMusic] = useState<boolean>(false);
  const [isPreviewingBgOnly, setIsPreviewingBgOnly] = useState<boolean>(false);

  // Mixed Audio State
  const [mixedAudioUrl, setMixedAudioUrl] = useState<string | null>(null);
  const [mixedBlob, setMixedBlob] = useState<Blob | null>(null);
  const [isMixingAudio, setIsMixingAudio] = useState<boolean>(false);

  // Illustration / Photo / Background Video State
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageIsPhoto, setImageIsPhoto] = useState<boolean>(false);
  const [imagePrompt, setImagePrompt] = useState<string>(
    () =>
      initialSlamDraftRef.current?.imagePrompt ||
      'Afrofuturistic poetic art, neon colors, cinematic lighting, 8k'
  );
  const [isGeneratingImage, setIsGeneratingImage] = useState<boolean>(false);
  const [bgVideoUrl, setBgVideoUrl] = useState<string | null>(null);
  const [bgVideoBlob, setBgVideoBlob] = useState<Blob | null>(null);
  const [bgVideoTitle, setBgVideoTitle] = useState<string | null>(null);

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

  // Video Format (9:16 Vertical Smartphone by default) & Subtitle Display Settings
  const [videoFormat, setVideoFormat] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [subtitlePosition, setSubtitlePosition] = useState<'bottom' | 'center' | 'top'>('bottom');
  const [subtitleStyle, setSubtitleStyle] = useState<'dark_white' | 'gold_slam' | 'neon_cyan'>('dark_white');
  const [subtitleSize, setSubtitleSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [videoExportProgress, setVideoExportProgress] = useState<number>(0);
  const [compiledVideoBlob, setCompiledVideoBlob] = useState<Blob | null>(null);
  const [compiledVideoUrl, setCompiledVideoUrl] = useState<string | null>(null);

  // Subtitles State
  const [segments, setSegments] = useState<Segment[]>([]);

  // Playback State
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);

  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const textFileInputRef = useRef<HTMLInputElement | null>(null);
  const voiceFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgVideoFileInputRef = useRef<HTMLInputElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const resolvedImageUrl = useResolvedMediaUrl(imageUrl);
  const resolvedBgVideoUrl = useResolvedMediaUrl(bgVideoUrl);
  const resolvedVoiceUrl = useResolvedMediaUrl(voiceAudioUrl);
  const resolvedBgMusicUrl = useResolvedMediaUrl(bgMusicUrl);

  const effectiveDuration = measuredVoiceDuration || Math.max(4, estimatedMetrics.estimatedSeconds);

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

  // Continuous auto-save of Slam Poetry draft so work is never lost on crash or reload
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSlamDraftSnapshot({
        poemTitle,
        poemText,
        cadenceWpm,
        targetDurationSec,
        selectedVoice,
        selectedProject,
        imagePrompt,
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [poemTitle, poemText, cadenceWpm, targetDurationSec, selectedVoice, selectedProject, imagePrompt]);

  // Back up generated Slam voice blob into IndexedDB for recovery
  useEffect(() => {
    if (voiceBlob && voiceBlob.size > 0) {
      void saveRecoveryVoiceBlob(voiceBlob);
    }
  }, [voiceBlob]);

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

  // Auto-generate smartphone-friendly SRT segments stripped of raw prosody tags
  useEffect(() => {
    const maxChars = videoFormat === '9:16' ? 38 : videoFormat === '1:1' ? 46 : 58;
    const generated = buildSlamSubtitles(poemText, effectiveDuration, maxChars);
    setSegments(generated);
  }, [poemText, effectiveDuration, videoFormat]);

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
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|webm)$/i.test(file.name)) {
      addToast('Veuillez sélectionner un fichier audio valide (.mp3, .wav, .m4a, .ogg).', 'error');
      return;
    }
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
        setImageUrl(picked.dataOrContent);
        setImageIsPhoto(picked.subCategory === 'photo');
        addToast(`Image « ${picked.name} » chargée (${picked.projectName}) !`, 'success');
        return;
      }

      if (picked.macroType === 'videos') {
        const { buffer, mimeType } = await readSourceUrlToArrayBuffer(picked.dataOrContent);
        const vidBlob = new Blob([buffer], { type: mimeType || 'video/mp4' });
        const objUrl = URL.createObjectURL(vidBlob);
        if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
        setBgVideoUrl(objUrl);
        setBgVideoBlob(vidBlob);
        setBgVideoTitle(`${picked.name} (${picked.projectName})`);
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
  const handleUploadBgMusicFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      addToast('Veuillez sélectionner un fichier audio valide (.mp3, .wav, .m4a, .ogg).', 'error');
      e.target.value = '';
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    if (bgMusicUrl?.startsWith('blob:')) URL.revokeObjectURL(bgMusicUrl);
    setBgMusicUrl(nextUrl);
    setBgMusicTitle(`🎵 ${cleanName}`);
    setIsPreviewingBgOnly(false);
    clearPreviousMix();
    addToast(`Musique "${cleanName}" importée comme fond !`, 'success');
    e.target.value = '';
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
      if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
      setBgVideoUrl(null);
      setBgVideoBlob(null);
      setBgVideoTitle(null);
      setImageUrl(dataUrl);
      setImageIsPhoto(false);
      addToast(`Illustration artistique générée (${videoFormat}) !`, 'success');
    } catch {
      addToast('Erreur lors de la génération de l’illustration.', 'error');
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleUploadIllustration = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast('Veuillez sélectionner une image (.jpg, .png, .webp).', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
        setBgVideoUrl(null);
        setBgVideoBlob(null);
        setBgVideoTitle(null);
        setImageUrl(ev.target.result);
        setImageIsPhoto(true);
        addToast('Photo chargée pour la vidéo slam !', 'success');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadBgVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov)$/i.test(file.name)) {
      addToast('Veuillez sélectionner une vidéo (.mp4, .webm, .mov).', 'error');
      return;
    }
    const objUrl = URL.createObjectURL(file);
    if (bgVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(bgVideoUrl);
    setBgVideoUrl(objUrl);
    setBgVideoBlob(file);
    setBgVideoTitle(file.name.replace(/\.[^/.]+$/, ''));
    addToast(`Vidéo « ${file.name} » chargée en arrière-plan !`, 'success');
  };

  const handleSaveCurrentImageToGallery = async () => {
    if (!imageUrl) {
      addToast('Générez ou importez d’abord une image/photo.', 'info');
      return;
    }
    try {
      const targetProj = selectedProject && selectedProject !== '__NEW__' ? selectedProject : undefined;
      const result = await saveImageToPhoneGallery(
        imageUrl,
        `${sanitizeFileSlug(poemTitle)}_Visuel`,
        targetProj
      );
      if (result === 'apk_gallery') {
        addToast('Photo enregistrée dans la Galerie du téléphone (Pictures/VoxArt) !', 'success');
      } else {
        addToast('Image prête à enregistrer dans votre Galerie / Téléchargements !', 'success');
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

      const width = videoFormat === '9:16' ? 720 : videoFormat === '1:1' ? 1080 : 1280;
      const height = videoFormat === '9:16' ? 1280 : videoFormat === '1:1' ? 1080 : 720;
      const isVertical = videoFormat === '9:16';

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D indisponible.');

      let bgImg: HTMLImageElement | null = null;
      if (resolvedImageUrl && !bgVideoBlob) {
        bgImg = await new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = resolvedImageUrl;
        });
      }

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
      ctx.font = `bold ${isVertical ? 26 : 28}px sans-serif`;
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8;
      ctx.fillText(poemTitle.toUpperCase(), width / 2, isVertical ? 96 : 68, width - 80);
      ctx.shadowBlur = 0;

      const fontPx =
        subtitleSize === 'sm'
          ? isVertical ? 30 : 32
          : subtitleSize === 'lg'
          ? isVertical ? 42 : 46
          : isVertical ? 36 : 40;

      // Pre-wrap subtitle cues to fit exact canvas bounds
      ctx.font = `bold ${fontPx}px sans-serif`;
      const maxTextWidth = width - (isVertical ? 110 : 190);
      const wrappedSegments = segments.map((seg) => ({
        start: seg.start,
        end: seg.end,
        text: wrapCanvasLines(ctx, seg.text, maxTextWidth).join('\n') || seg.text,
      }));

      const backdropBlob = bgVideoBlob
        ? null
        : await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
          );
      setVideoExportProgress(38);

      const uploadAudioBlob = await compressWavForUpload(audioBlobForVideo, 22050);

      const formData = new FormData();
      const audioExt = uploadAudioBlob.type.includes('mp3') || uploadAudioBlob.type.includes('mpeg') ? 'mp3' : 'wav';
      formData.append('audio', uploadAudioBlob, `slam-audio.${audioExt}`);
      if (bgVideoBlob) {
        const vidExt = bgVideoBlob.type.includes('webm') ? 'webm' : 'mp4';
        formData.append('video', bgVideoBlob, `slam-bg.${vidExt}`);
      } else if (backdropBlob) {
        formData.append('image', backdropBlob, 'slam-backdrop.jpg');
      }
      const fileName = `${sanitizeFileSlug(poemTitle)}_${videoFormat.replace(':', 'x')}.mp4`;
      formData.append('outputFilename', fileName);
      formData.append('width', String(width));
      formData.append('height', String(height));
      formData.append('durationSec', String(totalDur));
      formData.append('subtitleStyle', subtitleStyle);
      formData.append('subtitlePosition', subtitlePosition);
      formData.append('subtitleFontPx', String(fontPx));
      formData.append('segmentsJson', JSON.stringify(wrappedSegments));

      progressTimer = window.setInterval(() => {
        setVideoExportProgress((prev) => (prev < 92 ? prev + 3 : prev));
      }, 350);

      const response = await authFetch('/api/compile-slam-video', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errJson = await safeJsonResponse<any>(response, 'du compilateur vidéo').catch((e) => ({ error: e?.message }));
        throw new Error(errJson.error || 'Échec de la compilation MP4 côté serveur.');
      }

      const directUrl = response.headers.get('X-Download-Url');
      const mp4Buffer = await response.arrayBuffer();
      const videoBlob = new Blob([mp4Buffer], { type: 'video/mp4' });
      if (compiledVideoUrl?.startsWith('blob:')) URL.revokeObjectURL(compiledVideoUrl);
      const nextUrl = URL.createObjectURL(videoBlob);
      setCompiledVideoBlob(videoBlob);
      setCompiledVideoUrl(nextUrl);

      await presentReadyDownload(videoBlob, fileName, directUrl);
      setVideoExportProgress(100);
      addToast(`Vidéo MP4 (${videoFormat}) prête à enregistrer sur votre appareil !`, 'success');
    } catch (err: any) {
      console.error('Video compile error:', err);
      addToast(err?.message || 'Erreur lors de la compilation vidéo MP4.', 'error');
    } finally {
      if (progressTimer !== null) clearInterval(progressTimer);
      setIsExportingVideo(false);
    }
  };

  // Handle Play/Pause (Synchronized Voice + Backing Music)
  const togglePlay = () => {
    if (!voiceAudioUrl) {
      addToast('Générez d’abord la voix off audio.', 'info');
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
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    } else {
      setIsPlaying(true);
      if (voiceAudioRef.current) {
        voiceAudioRef.current.volume = Math.max(0, Math.min(1, voiceVolume));
        voiceAudioRef.current.currentTime = currentTime;
        voiceAudioRef.current.play().catch(() => {});
      }
      if (musicAudioRef.current && bgMusicUrl) {
        musicAudioRef.current.currentTime = currentTime % (musicAudioRef.current.duration || 10);
        musicAudioRef.current.volume = Math.max(0, Math.min(1, bgMusicVolume));
        musicAudioRef.current.play().catch(() => {});
      }

      const startTime = performance.now() - currentTime * 1000;
      const updateTime = () => {
        const audioPos =
          voiceAudioRef.current && !voiceAudioRef.current.paused
            ? voiceAudioRef.current.currentTime
            : (performance.now() - startTime) / 1000;
        if (audioPos >= effectiveDuration) {
          setIsPlaying(false);
          setCurrentTime(0);
          if (musicAudioRef.current) musicAudioRef.current.pause();
          return;
        }
        setCurrentTime(audioPos);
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
            onClick={onBackToHome}
            className="p-2 rounded-xl bg-[#313244] text-[#89b4fa] hover:bg-[#89b4fa] hover:text-[#11111b] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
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
          <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-3">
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
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__NEW__') {
                    setShowNewProjInput(true);
                  } else {
                    setSelectedProject(val);
                  }
                }}
                className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
              >
                {availableProjects.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
                <option value="__NEW__">+ Créer un nouveau projet...</option>
              </select>
            )}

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
                  <span className="text-[10px] text-[#94e2d5]">Prêt pour génération &amp; suivi mot à mot</span>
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
          <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#f59e0b] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Visuel Vidéo (Photo, Illustration ou Vidéo)</span>
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={imageFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadIllustration}
                />
                <input
                  ref={bgVideoFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*"
                  className="hidden"
                  onChange={handleUploadBgVideo}
                />
                <button
                  type="button"
                  onClick={() => imageFileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#89b4fa] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => bgVideoFileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#f38ba8] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Film className="w-3 h-3" />
                  <span>Vidéo</span>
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
                  className="text-[11px] font-semibold text-[#fbbf24] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Bibliothèque</span>
                </button>
              </div>
            </div>

            {bgVideoTitle && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#11111b] border border-[#f38ba8]/40 text-[11px] text-[#f38ba8]">
                <span className="truncate">🎬 Vidéo de fond : {bgVideoTitle}</span>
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
                src={resolvedBgVideoUrl}
                muted
                loop
                autoPlay
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-70"
              />
            ) : resolvedImageUrl ? (
              <img src={resolvedImageUrl} alt="Art Illustration" className="absolute inset-0 w-full h-full object-cover opacity-65" />
            ) : (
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

              const styleClass =
                subtitleStyle === 'gold_slam'
                  ? 'bg-[#140c04]/80 text-[#fde68a] border border-[#f59e0b]/50'
                  : subtitleStyle === 'neon_cyan'
                  ? 'bg-[#06101c]/80 text-[#e0f2fe] border border-[#38bdf8]/50'
                  : 'bg-black/70 text-white border border-white/10';

              const sizeClass =
                subtitleSize === 'sm'
                  ? 'text-xs sm:text-sm'
                  : subtitleSize === 'lg'
                  ? 'text-base sm:text-xl'
                  : 'text-sm sm:text-base';

              const stageWordTimeline =
                isPlaying && activeCue
                  ? buildWordPlaybackTimeline(activeCue.text, Math.max(0.5, activeCue.end - activeCue.start), cadenceWpm)
                  : null;
              const cueLocalTime = activeCue ? Math.max(0, currentTime - activeCue.start) : 0;

              return (
                <div className={`relative z-10 flex-1 flex flex-col items-center px-2 ${posClass}`}>
                  {segments.length > 0 && activeCue ? (
                    <div
                      className={`max-w-[94%] text-center font-extrabold leading-snug break-words whitespace-pre-wrap px-3.5 py-2 rounded-xl backdrop-blur-sm shadow-lg ${styleClass} ${sizeClass}`}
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

            {/* Hidden audio elements */}
            {resolvedVoiceUrl && (
              <audio
                ref={voiceAudioRef}
                src={resolvedVoiceUrl}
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

            {/* Play/Pause Control Bar */}
            <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black/70 backdrop-blur-md border border-white/10">
              <button
                type="button"
                onClick={togglePlay}
                disabled={!voiceAudioUrl}
                className="w-9 h-9 rounded-full bg-[#f59e0b] text-[#11111b] flex items-center justify-center cursor-pointer hover:scale-105 transition-transform disabled:opacity-45 shrink-0"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>

              <div className="flex-1 mx-1.5 min-w-0">
                <div className="flex justify-between text-[10px] text-[#a6adc8] mb-1 tabular-nums">
                  <span>{currentTime.toFixed(1)}s</span>
                  <span>
                    {effectiveDuration.toFixed(1)}s {measuredVoiceDuration ? '(voix)' : `(${cadenceWpm} mpm)`}
                  </span>
                </div>
                <div className="w-full bg-white/20 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[#f59e0b] h-full transition-all"
                    style={{ width: `${Math.min(100, (currentTime / (effectiveDuration || 1)) * 100)}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={bgMusicUrl ? () => void handleMixAndDownload('mp3') : () => void handleDownloadVoiceMp3()}
                disabled={!voiceAudioUrl || isMixingAudio}
                className="px-2.5 py-1.5 rounded-lg bg-[#89b4fa] text-[#11111b] font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                title="Télécharger l'audio MP3 universel"
              >
                <Download className="w-3.5 h-3.5" />
                <span>MP3</span>
              </button>
            </div>
          </div>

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
                    const fileName = `${sanitizeFileSlug(poemTitle)}_${videoFormat.replace(':', 'x')}.mp4`;
                    if (compiledVideoBlob) {
                      void presentReadyDownload(compiledVideoBlob, fileName);
                    } else if (compiledVideoUrl) {
                      void presentReadyDownload(new Blob([], { type: 'video/mp4' }), fileName, compiledVideoUrl);
                    }
                  }}
                  className="text-[#f59e0b] font-semibold hover:underline cursor-pointer"
                >
                  Re-télécharger le MP4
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

            {/* Subtitle Visual Customization */}
            <div className="flex flex-wrap gap-2">
              <select
                value={subtitlePosition}
                onChange={(e) => setSubtitlePosition(e.target.value as 'bottom' | 'center' | 'top')}
                aria-label="Position des sous-titres"
                className="flex-1 min-w-[130px] p-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4]"
              >
                <option value="bottom">Position : Bas</option>
                <option value="center">Position : Centre</option>
                <option value="top">Position : Haut</option>
              </select>

              <select
                value={subtitleStyle}
                onChange={(e) => setSubtitleStyle(e.target.value as 'dark_white' | 'gold_slam' | 'neon_cyan')}
                aria-label="Style des sous-titres"
                className="flex-1 min-w-[130px] p-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4]"
              >
                <option value="dark_white">Style : Classique</option>
                <option value="gold_slam">Style : Or Slam</option>
                <option value="neon_cyan">Style : Néon Cyan</option>
              </select>

              <select
                value={subtitleSize}
                onChange={(e) => setSubtitleSize(e.target.value as 'sm' | 'md' | 'lg')}
                aria-label="Taille des sous-titres"
                className="flex-1 min-w-[120px] p-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4]"
              >
                <option value="sm">Taille : Petite</option>
                <option value="md">Taille : Moyenne</option>
                <option value="lg">Taille : Grande</option>
              </select>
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
    </div>
  );
};
