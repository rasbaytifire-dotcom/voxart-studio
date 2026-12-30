/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, lazy, Suspense, useCallback } from 'react';
import { 
  Mic, Play, Pause, Download, Trash2, Sparkles, Volume2, 
  BookOpen, Users, Clock, Settings2, Sliders, Check, RefreshCw, Home, 
  Music, Radio, Headphones, FileText, Bookmark, Info, ArrowRight, ArrowLeft, Settings, Scissors, AlertTriangle, Cpu, Timer, Package, Share2, Upload, Edit3, Folder, Copy,
  Layers, ListOrdered, PlayCircle, PauseCircle, Square, Plus, FileUp, AlertCircle, CheckCircle2, X, Disc, Save, Bot, Waves, Film, Search, Smartphone, Feather, Bell, Image as ImageIcon, Maximize2, Minimize2, Tag, Repeat, Repeat1, RotateCcw, ShieldCheck, Eye, Subtitles
} from 'lucide-react';
import {
  ReadingHighlightSettings,
  loadReadingHighlightSettings,
  saveReadingHighlightSettings,
} from './utils/readingSettings';
import {
  ANIMATION_OPTIONS,
  EFFECT_OPTIONS,
  SubtitleAndVisualSettings,
  TRANSITION_OPTIONS,
  getSubtitleBgColorRgba,
  getSubtitleBorderColorRgba,
  loadSubtitleAndVisualSettings,
  saveSubtitleAndVisualSettings,
  mapSlamStyleToTranscription,
  SUBTITLE_VISUAL_SETTINGS_EVENT,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
  type SubtitleBgTintOption,
  type SubtitleCornerStyleOption,
} from './utils/subtitleSettings';
import JSZip from 'jszip';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useHashRouter } from './hooks/useHashRouter';
import { AppRouteId, InterfaceMode, ROUTE_TITLES } from './types/navigation';
import { HomeHubView } from './components/HomeHubView';
import { NavigationDrawerMenu } from './components/NavigationDrawerMenu';
import { LibraryHubView, MediaCategoryTab } from './components/LibraryHubView';
import {
  LibraryAudioItem,
  LibraryImageItem,
  LibraryProjectData,
  LibraryTextItem,
  LibraryVideoItem,
  MEDIA_SUBCATEGORY_LIST,
  MediaSubCategory,
  getSubCategoryMeta,
  inferMediaSubCategory,
} from './types/media';
import { ResolvedImage, ResolvedVideo } from './components/ResolvedMedia';
import { AboutPage, AboutSubRouteId } from './components/AboutPage';
import { VocalSingleMinimalView } from './components/VocalSingleMinimalView';
import { CustomVoiceStudio } from './components/CustomVoiceStudio';
import { CustomVoiceProfile } from './types/voiceProfile';
import {
  extractCustomVoiceId,
  isCustomVoiceId,
  loadLocalCustomVoices,
  resolveVoicePayloadForTTS,
  saveLocalCustomVoices,
  syncCustomVoicesFromCloud,
  syncCustomVoicesToCloud,
  toCustomVoiceOptionId,
} from './utils/customVoiceStorage';
import { AppearanceSettingsPanel } from './components/AppearanceSettingsPanel';
import {
  AppearanceConfig,
  BUILTIN_WALLPAPERS,
  DEFAULT_APPEARANCE_CONFIG,
  WallpaperPreset,
} from './types/appearance';
import { useAppUpdate, TopBarUpdateButton, UpdateSettingsSection } from './components/UpdateManager';
import { ThemeModeSelector, StudioThemeMode } from './components/ThemeModeSelector';
import { PlasticSynesthesiaCanvas } from './components/PlasticSynesthesiaCanvas';
import { PolyrhythmicEngine } from './components/PolyrhythmicEngine';
import { AIAgentChat } from './components/AIAgentChat';
import { RhythmComposition } from './types/rhythm';
import studioLogo from './assets/images/voxart_logo_1791875178885.jpg';
import { auth, db, isAdminUser, isCloudOnline, useFirebaseAuth } from './firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import {
  LibraryExportAudioFormat,
  audioBufferToWavBlob,
  convertAudioDataUrlToM4a,
  convertAudioDataUrlToMp3,
  exportAudioDataAsM4a,
  exportAudioDataAsMp3,
  exportAudioDataAsWav,
  getCleanAudioFilename,
  getLibraryExportFormatPreference,
  materializeFilesSafely,
  readSourceUrlToArrayBuffer,
  saveImageToPhoneGallery,
  transcodeAudioBlobToMp3,
  triggerSafeDownload,
  triggerUrlSourceDownload,
} from './utils/audioExport';
import {
  getAuthorBioForId3,
  getDefaultAuthorBioForId3,
  getIncludeRichProjectId3Preference,
  setAuthorBioForId3,
  setIncludeRichProjectId3Preference,
} from './utils/audioMetadata';
import { createBroadcastEQChain } from './utils/audioDuckingEngine';
import {
  createImageThumbnailDataUrl,
  getAllProjectsOffline,
  offloadHeavyMediaDataUrl,
  saveAudioBlob,
  saveProjectOffline,
} from './utils/indexedDBStorage';
import type { BackingTrackInfo } from './components/BackgroundMusicStudio';

import { AfricanRhythmStudio } from './components/AfricanRhythmStudio';
import { KnowledgeBaseManager } from './components/KnowledgeBaseManager';
import { UnifiedStudioWorkspace } from './components/UnifiedStudioWorkspace';
import { KEMAN_SEAL_IMAGE_URL, KEMAN_SEAL_ANIMATED_GIF_URL } from './utils/kemanSeal';
import { BackgroundMusicStudio } from './components/BackgroundMusicStudio';
import { TranscriptionStudio, ProjectStudioLaunchContext } from './components/TranscriptionStudio';
import { SlamPoetryStudio } from './components/SlamPoetryStudio';
import { SlamPoetryEditor } from './components/SlamPoetryEditor';
import { WritingsBookFlowStudio } from './components/WritingsBookFlowStudio';
import { LiteraryExpertAssistant } from './components/LiteraryExpertAssistant';
import { TextToneBadge } from './components/TextToneBadge';
import { NativeOptionsPanel } from './components/NativeOptionsPanel';
import {
  autoExportLibraryItemIfEnabled,
  installGlobalNativeAudioBridge,
} from './utils/nativeFeatures';
import { 
  TRADITIONAL_RHYTHM_PRESETS, 
  DEFAULT_SOUNDSCAPES, 
  renderCompositionToWav, 
  playContinuousSoundscape 
} from './utils/africanAudioEngine';
import { cleanTextForSpeech, cleanTextForEditorDisplay, hasCleanableDirections } from './utils/textCleaner';
import { copyTextToClipboard } from './utils/clipboard';
import { useApiAuth, authFetch, apiAuthStore, safeJsonResponse } from './services/apiAuth';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  consumePendingShares,
  detectIncomingMediaKind,
  IncomingPayload,
  registerLaunchQueueConsumer,
} from './utils/incomingShareStore';
import { IncomingDestination, IncomingFileModal } from './components/IncomingFileModal';
import { DownloadReadyModal } from './components/DownloadReadyModal';
import { LibraryExportDialogTarget, LibraryExportModal } from './components/LibraryExportModal';
import { isVoiceGuideEnabled, setVoiceGuideEnabled } from './utils/voiceGuide';
import { VoiceGuideWrapper } from './components/VoiceGuideWrapper';
import {
  SoundNotificationTone,
  getSoundNotificationTone,
  initSoundNotifications,
  isSoundNotificationsEnabled,
  playTaskCompletedSound,
  setSoundNotificationTone,
  setSoundNotificationsEnabled,
  shouldPlaySoundForSuccessToast,
} from './utils/soundNotifications';
import {
  SessionRecoverySnapshot,
  clearCrashFlagOnRecovery,
  dismissRecoveryBanner,
  hasRecoverableWork,
  loadRecoveryVoiceBlob,
  loadSessionRecoverySnapshotAsync,
  registerGlobalCrashHandlers,
  safeLocalStorageGet,
  safeLocalStorageSet,
  saveRecoveryVoiceBlob,
  saveSessionRecoverySnapshot,
} from './utils/sessionRecovery';

interface SynthesisPresetConfig {
  domain: string;
  language: string;
  style: string;
  gender: string;
  voiceName: string;
  voicePitch: number;
  voiceVolume: number;
  backingVolume: number;
  enableCrossfade?: boolean;
  crossfadeDuration?: number;
  backingLoopEnabled?: boolean;
  loopCrossfadeDuration?: number;
  enableLoopCrossfade?: boolean;
  model: string;
  defaultBackingTrackId?: string;
  savedAt?: string;
}

const getStoredDefaultPreset = (): SynthesisPresetConfig | null => {
  try {
    const raw = localStorage.getItem('voxart_default_preset');
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

type SavedAudioItem = LibraryAudioItem;
type SavedTextItem = LibraryTextItem;
type SavedVideoItem = LibraryVideoItem;
type SavedImageItem = LibraryImageItem;
type ProjectData = LibraryProjectData;

interface BatchQueueItem {
  id: string;
  name: string;
  text: string;
  status: 'pending' | 'generating' | 'completed' | 'error';
  audioBlob?: Blob;
  audioUrl?: string;
  errorMsg?: string;
}

export interface SentimentAnalysisResult {
  sentiment: string;
  moodEmoji: string;
  explanation: string;
  suggestedDomain: string;
  suggestedStyleLabel: string;
  suggestedStyleVal: string;
  speechPaceTip: string;
}

const PRESET_VOICES = [
  { id: 'Kore', name: 'Kore (Femme mélodieuse)', gender: 'Femme', desc: 'Warm, articulate, balanced' },
  { id: 'Puck', name: 'Puck (Homme dynamique)', gender: 'Homme', desc: 'Enthusiastic, energetic, bright' },
  { id: 'Charon', name: 'Charon (Homme grave & profond)', gender: 'Homme', desc: 'Deep, resonant, authoritative' },
  { id: 'Fenrir', name: 'Fenrir (Homme direct)', gender: 'Homme', desc: 'Crisp, professional, direct' },
  { id: 'Zephyr', name: 'Zephyr (Femme douce)', gender: 'Femme', desc: 'Soft, calming, conversational' },
];

const stylesMap: Record<string, { label: string; val: string }[]> = {
  art: [
    { label: "Poétique & Rythmé (Synesthésique)", val: "prosodie artistique et musicale, variations de rythme, pauses expressives, grande chaleur humaine et phrasé vibrant" },
    { label: "Conte Traditionnel / Griot", val: "interprétation de conteur traditionnel, voix vivante, imagée, chaleureuse, habitée par l'oralité et le souffle" },
    { label: "Slam & Performance Urbaine", val: "déclamation scandée, percutante, pleine d'énergie, de nuances et d'émotion brute" }
  ],
  cinema: [
    { label: "Voix Off Documentaire / Court-métrage", val: "voix de cinéma immersive, texturée, grave, posée et chargée d'émotion narrative" },
    { label: "Dramatique & Intense", val: "tension dramatique palpable, intonation profonde, mystérieuse et captivante" }
  ],
  education: [
    { label: "Narratif & Pédagogique", val: "voix claire, bienveillante, chaleureuse et très expressive" }
  ],
  marketing: [
    { label: "Pub & Podcast Dynamique", val: "ton enthousiaste, accrocheur, moderne, vivant et percutant" },
    { label: "Corporate Élégant", val: "voix posée, professionnelle, inspirante et convaincante" }
  ],
  journalism: [
    { label: "Reportage & Récit", val: "ton journalistique vivant, incarné, sérieux mais doté d'une vraie présence humaine" }
  ],
  general: [
    { label: "Naturel & Expressif", val: "voix naturelle, humaine, chaleureuse et équilibrée" }
  ],
  ridialart: [
    { label: "Taasu & Scansion Oratoire", val: "déclamation oratoire scandée dans la tradition du Taasu sénégalais, tempo percutant, verve poétique, assonances rythmées et souffle habité" },
    { label: "Griot & Épopée Ancestrale", val: "voix de griot gardien des récits sacrés, louanges solennelles, voix texturée, habitée par l'oralité et les généalogies" },
    { label: "Synesthésie Plastique RidiaLArt", val: "prosodie artistique et synesthésique reliant le verbe à la matière, variations de dynamique, résonance de calebasse et de djembé" },
    { label: "Dub Roots & Poésie Mystique", val: "déclamation méditative, phrasé profond et posé, présence chaleureuse imprégnée d'écho spatial et de spiritualité" },
    { label: "Conte sous l'Arbre à Palabres", val: "narration vivante et captivante, chuchotements initiatiques, envolées dramatiques et silences signifiants" }
  ]
};

function formatTimeDisplay(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  const ms = Math.floor((secs % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ms}`;
}

function generateSRT(text: string): string {
  const sentences = text.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) || [text];
  let srtContent = '';
  let currentTime = 0;

  sentences.forEach((sentence, index) => {
    const trimmed = sentence.trim();
    if (!trimmed) return;
    
    const wordCount = trimmed.split(/\s+/).length;
    const duration = Math.max(2, wordCount * 0.35); 
    
    const startTime = currentTime;
    const endTime = currentTime + duration;

    srtContent += `${index + 1}\n`;
    srtContent += `${formatSRTTime(startTime)} --> ${formatSRTTime(endTime)}\n`;
    srtContent += `${trimmed}\n\n`;

    currentTime = endTime;
  });

  return srtContent;
}

function formatSRTTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);

  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export default function App() {
  const { authReady: firebaseAuthReady, isAdmin: isFirebaseAdmin } = useFirebaseAuth();
  const { route: hashRoute, previousRoute, navigate: navigateHash, goBack } = useHashRouter('home');
  const [interfaceMode, setInterfaceModeState] = useState<InterfaceMode>(() => {
    const saved = safeLocalStorageGet('voxart_interface_mode', 'hub');
    return saved === 'classic' ? 'classic' : 'hub';
  });
  const [voiceGuideEnabled, setVoiceGuideEnabledState] = useState<boolean>(() => isVoiceGuideEnabled());
  const handleToggleVoiceGuide = (enabled: boolean) => {
    setVoiceGuideEnabledState(enabled);
    setVoiceGuideEnabled(enabled);
    showToast(enabled ? "🔊 Guide Vocal activé : survolez les réglages et studios pour écouter les explications !" : "🔇 Guide Vocal désactivé.", "info");
  };
  const [soundNotificationsEnabled, setSoundNotificationsEnabledState] = useState<boolean>(() => isSoundNotificationsEnabled());
  const [soundNotificationTone, setSoundNotificationToneState] = useState<SoundNotificationTone>(() => getSoundNotificationTone());

  const [includeRichId3Setting, setIncludeRichId3Setting] = useState<boolean>(() =>
    getIncludeRichProjectId3Preference()
  );
  const [authorBioDraft, setAuthorBioDraft] = useState<string>(() => getAuthorBioForId3());

  const handleToggleRichId3Setting = (enabled: boolean) => {
    setIncludeRichId3Setting(enabled);
    setIncludeRichProjectId3Preference(enabled);
    showToast(
      enabled
        ? "Métadonnées ID3 enrichies activées (Biographie auteur, Date de création, Catégorie)."
        : "Métadonnées ID3 standard activées.",
      "info"
    );
  };

  const handleSaveAuthorBio = () => {
    setAuthorBioForId3(authorBioDraft);
    showToast("Biographie auteur enregistrée pour les tags ID3 !", "success");
  };

  const handleResetAuthorBio = () => {
    const def = getDefaultAuthorBioForId3();
    setAuthorBioDraft(def);
    setAuthorBioForId3(def);
    showToast("Biographie auteur réinitialisée par défaut.", "info");
  };

  const [readingSettings, setReadingSettings] = useState<ReadingHighlightSettings>(() =>
    loadReadingHighlightSettings()
  );

  const [subtitleVisualSettings, setSubtitleVisualSettings] = useState<SubtitleAndVisualSettings>(() =>
    loadSubtitleAndVisualSettings()
  );

  useEffect(() => {
    const onSubVisChange = () => {
      setSubtitleVisualSettings(loadSubtitleAndVisualSettings());
    };
    window.addEventListener(SUBTITLE_VISUAL_SETTINGS_EVENT, onSubVisChange);
    return () => {
      window.removeEventListener(SUBTITLE_VISUAL_SETTINGS_EVENT, onSubVisChange);
    };
  }, []);

  const handleUpdateSubtitleVisualSettings = (
    patch: Partial<SubtitleAndVisualSettings>,
    toastMsg?: string
  ) => {
    const next = saveSubtitleAndVisualSettings(patch);
    setSubtitleVisualSettings(next);
    if (toastMsg) showToast(toastMsg, 'info');
  };

  const handleToggleReadingHighlight = (enabled: boolean) => {
    const next = saveReadingHighlightSettings({ highlightEnabled: enabled });
    setReadingSettings(next);
    showToast(
      enabled ? '👁 Affichage du mot lu activé' : '👁 Affichage du mot lu désactivé (mode texte libre)',
      'info'
    );
  };

  const handleToggleReadingAutoScroll = (enabled: boolean) => {
    const next = saveReadingHighlightSettings({ autoScrollEnabled: enabled });
    setReadingSettings(next);
    showToast(
      enabled
        ? '📜 Défilement automatique activé'
        : '📜 Défilement libre activé : l\'application ne recentre plus le texte au scroll',
      'info'
    );
  };

  useEffect(() => initSoundNotifications(), []);

  const handleToggleSoundNotifications = (enabled: boolean) => {
    setSoundNotificationsEnabledState(enabled);
    setSoundNotificationsEnabled(enabled);
    if (enabled) {
      void playTaskCompletedSound({ force: true, skipDedupe: true });
      showToast("Notification sonore de fin de tâche activée.", "info");
    } else {
      showToast("Notification sonore désactivée.", "info");
    }
  };

  const handleSelectSoundTone = (tone: SoundNotificationTone) => {
    setSoundNotificationToneState(tone);
    setSoundNotificationTone(tone);
    void playTaskCompletedSound({ force: true, toneOverride: tone, skipDedupe: true });
  };
  const [currentView, setCurrentViewState] = useState<'home' | 'rhythm_studio' | 'library' | 'knowledge_base' | 'settings' | 'about' | 'custom_voice' | 'slam_poetry' | 'writings_book'>('home');
  const [aboutClassicRoute, setAboutClassicRoute] = useState<AboutSubRouteId>('about');
  const [studioComposition, setStudioComposition] = useState<RhythmComposition | undefined>(undefined);
  const [activeBackingTrack, setActiveBackingTrack] = useState<BackingTrackInfo | null>(null);
  const [isBackingTrackPlaying, setIsBackingTrackPlaying] = useState<boolean>(false);
  const backingAudioRef = useRef<HTMLAudioElement | null>(null);
  
  // Studio Theme Modality: 'standard' (Universal Pro Studio) vs 'ridialart' (Afrofuturisme Endogène & Synesthésie Plastique)
  const [themeMode, setThemeMode] = useState<StudioThemeMode>(() => {
    return (safeLocalStorageGet('ridialart_studio_theme', 'ridialart') as StudioThemeMode) || 'ridialart';
  });

  // Visual Theme & Wallpaper state (Noir & Or RidiaLArt / Ardoise / Indigo + Fond d'écran)
  const [appearanceConfig, setAppearanceConfig] = useState<AppearanceConfig>(() => {
    try {
      const raw = localStorage.getItem('voxart_appearance_config');
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged: AppearanceConfig = { ...DEFAULT_APPEARANCE_CONFIG, ...parsed };
        if (!parsed.glassVersion || parsed.glassVersion < 3) {
          merged.panelOpacity = Math.min(
            typeof parsed.panelOpacity === 'number' ? parsed.panelOpacity : DEFAULT_APPEARANCE_CONFIG.panelOpacity,
            0.08
          );
          merged.wallpaperScrim = Math.min(
            typeof parsed.wallpaperScrim === 'number' ? parsed.wallpaperScrim : DEFAULT_APPEARANCE_CONFIG.wallpaperScrim,
            0.1
          );
          merged.panelBlur = typeof parsed.panelBlur === 'number' && parsed.glassVersion === 3 ? parsed.panelBlur : 0;
          merged.glassVersion = 3;
          try {
            localStorage.setItem('voxart_appearance_config', JSON.stringify(merged));
          } catch {
            // ignore quota errors
          }
        }
        return merged;
      }
    } catch {
      // ignore parse errors
    }
    return DEFAULT_APPEARANCE_CONFIG;
  });

  const [customWallpapers, setCustomWallpapers] = useState<WallpaperPreset[]>(() => {
    try {
      const raw = localStorage.getItem('voxart_custom_wallpapers');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore parse errors
    }
    return [];
  });

  const handleUpdateAppearanceConfig = (next: AppearanceConfig) => {
    setAppearanceConfig(next);
    try {
      localStorage.setItem('voxart_appearance_config', JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const handleAddCustomWallpaper = (item: WallpaperPreset) => {
    setCustomWallpapers((prev) => {
      const nextList = [item, ...prev].slice(0, 6);
      try {
        localStorage.setItem('voxart_custom_wallpapers', JSON.stringify(nextList));
      } catch {
        showToast("Espace de stockage limité : ancien fond personnel non conservé.", "info");
      }
      return nextList;
    });
  };

  const handleRemoveCustomWallpaper = (id: string) => {
    setCustomWallpapers((prev) => {
      const nextList = prev.filter((w) => w.id !== id);
      try {
        localStorage.setItem('voxart_custom_wallpapers', JSON.stringify(nextList));
      } catch {
        // ignore
      }
      return nextList;
    });
    if (appearanceConfig.wallpaperId === id) {
      handleUpdateAppearanceConfig({ ...appearanceConfig, wallpaperId: 'none' });
    }
  };

  const activeWallpaperUrl =
    appearanceConfig.wallpaperId !== 'none'
      ? [...BUILTIN_WALLPAPERS, ...customWallpapers].find(
          (w) => w.id === appearanceConfig.wallpaperId
        )?.url || null
      : null;

  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(false);

  const handleSelectThemeMode = (mode: StudioThemeMode) => {
    setThemeMode(mode);
    safeLocalStorageSet('ridialart_studio_theme', mode);
    if (mode === 'ridialart') {
      if (domain !== 'ridialart' && domain !== 'art') {
        setDomain('ridialart');
        setStyle(stylesMap.ridialart[0].val);
      }
      showToast("Mode RidiaLArt Vision activé : Synesthésie plastique & Polyrythmies Djembé/Sabar déployées.", "info");
    } else {
      if (domain === 'ridialart') {
        setDomain('general');
        setStyle(stylesMap.general[0].val);
      }
      showToast("Mode Standard Pro activé : Studio audio universel prêt.", "info");
    }
  };

  // Default synthesis preset management
  const initialPresetRef = useRef<SynthesisPresetConfig | null>(getStoredDefaultPreset());
  const [hasCustomDefaultPreset, setHasCustomDefaultPreset] = useState<boolean>(() => !!getStoredDefaultPreset());
  const [defaultPresetInfo, setDefaultPresetInfo] = useState<string | null>(() => getStoredDefaultPreset()?.savedAt || null);

  // Settings State - loaded from saved default preset or factory defaults
  const [domain, setDomain] = useState(() => initialPresetRef.current?.domain || 'art');
  const [language, setLanguage] = useState(() => initialPresetRef.current?.language || 'Français');
  const [style, setStyle] = useState(() => initialPresetRef.current?.style || (stylesMap[initialPresetRef.current?.domain || 'art'] || stylesMap.art)[0].val);
  const [gender, setGender] = useState(() => initialPresetRef.current?.gender || 'voix masculine grave, profonde et résonnante (homme)');
  const [voiceName, setVoiceName] = useState(() => initialPresetRef.current?.voiceName || 'Kore');
  const [customVoices, setCustomVoices] = useState<CustomVoiceProfile[]>(() => loadLocalCustomVoices());
  const [model, setModel] = useState(() => initialPresetRef.current?.model || 'gemini-3.8-flash-lite-tts');
  const { apiKey, setApiKey, isValidKey, backendStatus } = useApiAuth();
  const [isLiveMixPlaying, setIsLiveMixPlaying] = useState<boolean>(false);

  // Home State & Continuous Auto-save
  const [text, setText] = useState<string>(() => {
    return safeLocalStorageGet('voxart_autosave_text', '');
  });
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string | null>(() => {
    return safeLocalStorageGet('voxart_autosave_time', '') || null;
  });
  const [pendingRecoverySnapshot, setPendingRecoverySnapshot] = useState<SessionRecoverySnapshot | null>(null);
  const [showMixer, setShowMixer] = useState<boolean>(false);
  const [classicSlamMode, setClassicSlamMode] = useState<boolean>(false);
  const [classicSlamCadenceWpm, setClassicSlamCadenceWpm] = useState<number>(130);
  const [classicSlamTargetDurationSec, setClassicSlamTargetDurationSec] = useState<number>(30);
  const [classicShowLiteraryExpert, setClassicShowLiteraryExpert] = useState<boolean>(false);
  const [saveTitle, setSaveTitle] = useState('Piste_01');
  const [library, setLibrary] = useState<Record<string, ProjectData>>({});
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [newProjectName, setNewProjectName] = useState('');
  const [libNewProjectName, setLibNewProjectName] = useState('');
  const [classicLibSearch, setClassicLibSearch] = useState('');
  const [classicSubCategory, setClassicSubCategory] = useState<'all' | MediaSubCategory>('all');
  const [defaultLibraryFilter, setDefaultLibraryFilter] = useState<MediaCategoryTab>(() => {
    const saved = safeLocalStorageGet('voxart_library_default_filter', 'all');
    return saved === 'audios' || saved === 'texts' || saved === 'videos' || saved === 'images' ? saved : 'all';
  });

  const normalizeFolderHierarchyPath = (raw: string): string => {
    const cleaned = (raw || '')
      .replace(/\s*>\s*/g, '/')
      .replace(/\\/g, '/')
      .split('/')
      .map((s) => s.trim())
      .filter((s) => s && s !== 'Racine');
    return cleaned.length === 0 ? 'Racine' : cleaned.join('/');
  };

  const expandFolderHierarchy = (list: string[]): string[] => {
    const set = new Set<string>(['Racine']);
    list.forEach((item) => {
      const norm = normalizeFolderHierarchyPath(item);
      if (norm === 'Racine') return;
      const parts = norm.split('/');
      for (let i = 1; i <= parts.length; i++) {
        set.add(parts.slice(0, i).join('/'));
      }
    });
    const sorted = Array.from(set).filter((f) => f !== 'Racine').sort((a, b) => a.localeCompare(b, 'fr'));
    return ['Racine', ...sorted];
  };

  const [libraryFolders, setLibraryFolders] = useState<string[]>(() => {
    try {
      const raw = safeLocalStorageGet('voxart_library_folders', '');
      const parsed = raw ? JSON.parse(raw) : ['Racine', 'Slam', 'Poésie', 'Saison 1'];
      return Array.isArray(parsed)
        ? expandFolderHierarchy(parsed)
        : ['Racine', 'Slam', 'Poésie', 'Saison 1'];
    } catch {
      return ['Racine', 'Slam', 'Poésie'];
    }
  });

  const handleCreateFolder = (folderPath: string, parentPath?: string) => {
    const combinedRaw =
      parentPath && parentPath !== 'Racine' && parentPath !== 'all'
        ? `${parentPath}/${folderPath}`
        : folderPath;
    const normalized = normalizeFolderHierarchyPath(combinedRaw);
    if (normalized === 'Racine') return;
    if (libraryFolders.includes(normalized)) {
      showToast('Ce dossier existe déjà.', 'info');
      return;
    }
    const updated = expandFolderHierarchy([...libraryFolders, normalized]);
    setLibraryFolders(updated);
    safeLocalStorageSet('voxart_library_folders', JSON.stringify(updated));
    showToast(`Dossier "${normalized.split('/').join(' > ')}" créé avec succès !`, 'success');
  };

  const handleDeleteFolder = (folderPath: string) => {
    const norm = normalizeFolderHierarchyPath(folderPath);
    if (norm === 'Racine') {
      showToast('Impossible de supprimer le dossier Racine.', 'error');
      return;
    }
    const parentParts = norm.split('/');
    const fallbackParent = parentParts.length > 1 ? parentParts.slice(0, -1).join('/') : 'Racine';

    const updatedFolders = libraryFolders.filter(
      (f) => f !== norm && !f.startsWith(`${norm}/`)
    );
    setLibraryFolders(updatedFolders);
    safeLocalStorageSet('voxart_library_folders', JSON.stringify(updatedFolders));

    const updatedLib = { ...library };
    let changedLib = false;
    Object.keys(updatedLib).forEach((proj) => {
      const pf = normalizeFolderHierarchyPath(updatedLib[proj]?.folderPath || 'Racine');
      if (pf === norm || pf.startsWith(`${norm}/`)) {
        updatedLib[proj] = { ...updatedLib[proj], folderPath: fallbackParent };
        changedLib = true;
      }
    });
    if (changedLib) {
      void saveLibraryToStorage(updatedLib);
    }
    showToast(`Dossier "${norm.split('/').join(' > ')}" supprimé.`, 'info');
  };

  const handleMoveProjectToFolder = (projectName: string, folderPath: string) => {
    if (!library[projectName]) return;
    const normalized = normalizeFolderHierarchyPath(folderPath);
    if (!libraryFolders.includes(normalized)) {
      const updatedFolders = expandFolderHierarchy([...libraryFolders, normalized]);
      setLibraryFolders(updatedFolders);
      safeLocalStorageSet('voxart_library_folders', JSON.stringify(updatedFolders));
    }
    const updated = {
      ...library,
      [projectName]: {
        ...library[projectName],
        folderPath: normalized,
      },
    };
    void saveLibraryToStorage(updated);
    showToast(
      `Projet "${projectName}" déplacé vers "${normalized.split('/').join(' > ')}".`,
      'success'
    );
  };
  const [classicLibCategory, setClassicLibCategory] = useState<MediaCategoryTab>(() => {
    const saved = safeLocalStorageGet('voxart_library_default_filter', 'all');
    return saved === 'audios' || saved === 'texts' || saved === 'videos' || saved === 'images' ? saved : 'all';
  });
  const handleChangeDefaultLibraryFilter = (next: MediaCategoryTab, notify = false) => {
    setDefaultLibraryFilter(next);
    setClassicLibCategory(next);
    if (next !== 'all') {
      setClassicSubCategory((prev) =>
        prev !== 'all' && getSubCategoryMeta(prev).macroType !== next ? 'all' : prev
      );
    }
    try {
      localStorage.setItem('voxart_library_default_filter', next);
    } catch {
      // ignore storage errors
    }
    if (notify) {
      const labels: Record<MediaCategoryTab, string> = {
        all: 'Tous les types (Audio, Script, Photo, Vidéo)',
        audios: 'Audio',
        texts: 'Script',
        images: 'Photo / Illustration',
        videos: 'Vidéo',
      };
      showToast(`Filtre bibliothèque réglé sur : ${labels[next]}`, 'info');
    }
  };
  const [classicExportTarget, setClassicExportTarget] = useState<LibraryExportDialogTarget | null>(null);

  // Initialisation et proposition clé API si non encore configurée
  useEffect(() => {
    const currentKey = apiAuthStore.getKey();
    if (!currentKey && !backendStatus.hasServerEnvKey) {
      setDialog({
        isOpen: true,
        title: "Configuration de la Clé API Gemini",
        message: "Pour accéder aux fonctionnalités avancées d'analyse et d'agent vocal, veuillez saisir votre clé API Gemini (gratuite sur aistudio.google.com).",
        type: 'prompt',
        confirmText: "Enregistrer",
        onConfirm: (val) => {
          if (val && typeof val === 'string' && val.trim()) {
            const cleanKey = val.trim();
            setApiKey(cleanKey);
            showToast("✓ Clé API enregistrée et synchronisée !", "success");
          }
        }
      });
    }
  }, [backendStatus.hasServerEnvKey]);

  
  // Audio & Trimmer State
  const [currentAudioBlob, setCurrentAudioBlob] = useState<Blob | null>(null);
  const [currentAudioUrl, setCurrentAudioUrl] = useState<string | null>(null);
  const [testAudioUrl, setTestAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(0);
  const [fadeInDuration, setFadeInDuration] = useState<number>(0.1);
  const [fadeOutDuration, setFadeOutDuration] = useState<number>(0.2);
  const [voiceVolume, setVoiceVolume] = useState<number>(() => {
    const v = initialPresetRef.current?.voiceVolume;
    return typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 1.0;
  });
  const [backingVolume, setBackingVolume] = useState<number>(() => {
    const v = initialPresetRef.current?.backingVolume;
    return typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 0.55;
  });
  const [voicePitch, setVoicePitch] = useState<number>(() => {
    const v = initialPresetRef.current?.voicePitch;
    return typeof v === 'number' ? Math.max(0.7, Math.min(1.3, v)) : 1.0;
  });
  const [enableCrossfade, setEnableCrossfade] = useState<boolean>(() => {
    const v = initialPresetRef.current?.enableCrossfade;
    return typeof v === 'boolean' ? v : true;
  });
  const [crossfadeDuration, setCrossfadeDuration] = useState<number>(() => {
    const d = initialPresetRef.current?.crossfadeDuration;
    return typeof d === 'number' ? Math.max(0.3, Math.min(4.0, d)) : 1.5;
  });
  const [backingLoopEnabled, setBackingLoopEnabled] = useState<boolean>(() => {
    const v = initialPresetRef.current?.backingLoopEnabled;
    if (typeof v === 'boolean') return v;
    try {
      return localStorage.getItem('voxart_backing_loop_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [enableLoopCrossfade, setEnableLoopCrossfade] = useState<boolean>(() => {
    const v = initialPresetRef.current?.enableLoopCrossfade;
    if (typeof v === 'boolean') return v;
    try {
      return localStorage.getItem('voxart_enable_loop_crossfade') !== 'false';
    } catch {
      return true;
    }
  });
  const [loopCrossfadeDuration, setLoopCrossfadeDuration] = useState<number>(() => {
    const d = initialPresetRef.current?.loopCrossfadeDuration;
    if (typeof d === 'number') return Math.max(0.3, Math.min(4.0, d));
    try {
      const raw = localStorage.getItem('voxart_loop_crossfade_duration');
      return raw ? Math.max(0.3, Math.min(4.0, JSON.parse(raw))) : 1.5;
    } catch {
      return 1.5;
    }
  });

  const handleToggleBackingLoop = (enabled: boolean) => {
    setBackingLoopEnabled(enabled);
    try {
      localStorage.setItem('voxart_backing_loop_enabled', JSON.stringify(enabled));
    } catch {}
    showToast(
      enabled
        ? "🔁 Répétition infinie (Loop) activée pour le fond sonore."
        : "⏹️ Répétition infinie désactivée : lecture unique (One-shot).",
      "info"
    );
  };

  const handleToggleLoopCrossfade = (enabled: boolean) => {
    setEnableLoopCrossfade(enabled);
    try {
      localStorage.setItem('voxart_enable_loop_crossfade', JSON.stringify(enabled));
    } catch {}
  };

  const handleSetLoopCrossfadeDuration = (duration: number) => {
    const clamped = Math.max(0.3, Math.min(5.0, duration));
    setLoopCrossfadeDuration(clamped);
    try {
      localStorage.setItem('voxart_loop_crossfade_duration', JSON.stringify(clamped));
    } catch {}
  };

  const [isMixingFinal, setIsMixingFinal] = useState<boolean>(false);

  // Save current synthesis settings as user default preset for future app launches
  const handleSaveDefaultPreset = () => {
    const timeStr = new Date().toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    const preset: SynthesisPresetConfig = {
      domain,
      language,
      style,
      gender,
      voiceName,
      voicePitch,
      voiceVolume,
      backingVolume,
      enableCrossfade,
      crossfadeDuration,
      backingLoopEnabled,
      loopCrossfadeDuration,
      enableLoopCrossfade,
      model,
      defaultBackingTrackId: activeBackingTrack ? activeBackingTrack.title : undefined,
      savedAt: timeStr
    };
    try {
      localStorage.setItem('voxart_default_preset', JSON.stringify(preset));
      setHasCustomDefaultPreset(true);
      setDefaultPresetInfo(timeStr);
      showToast("💾 Préréglage de synthèse enregistré par défaut à chaque ouverture !", "success");
    } catch (e) {
      console.warn("Storage error saving preset:", e);
      showToast("Erreur lors de la sauvegarde du préréglage local.", "error");
    }
  };

  // Export current voice & audio effects preset as a JSON file
  const handleExportDefaultPreset = () => {
    try {
      const customProfile = isCustomVoiceId(voiceName)
        ? customVoices.find((cv) => cv.id === extractCustomVoiceId(voiceName)) || null
        : null;

      const exportPayload = {
        app: 'VoxArt Studio — RidiaLArt-Vision',
        type: 'voxart_synthesis_preset',
        version: '1.0',
        exportedAt: new Date().toISOString(),
        voiceConfig: {
          domain,
          language,
          style,
          gender,
          voiceName,
          model,
          ...(customProfile ? { customVoiceProfile: customProfile } : {}),
        },
        effectsConfig: {
          voicePitch,
          voiceVolume,
          backingVolume,
          enableCrossfade,
          crossfadeDuration,
          fadeInDuration,
          fadeOutDuration,
          defaultBackingTrackId: activeBackingTrack ? activeBackingTrack.title : null,
        },
        preset: {
          domain,
          language,
          style,
          gender,
          voiceName,
          voicePitch,
          voiceVolume,
          backingVolume,
          enableCrossfade,
          crossfadeDuration,
          model,
          defaultBackingTrackId: activeBackingTrack ? activeBackingTrack.title : undefined,
          savedAt: defaultPresetInfo || new Date().toISOString(),
        },
      };

      const jsonStr = JSON.stringify(exportPayload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      void triggerSafeDownload(blob, `voxart_prereglage_${new Date().toISOString().slice(0, 10)}.json`);
      showToast("Préréglage de voix et d'effets exporté en JSON !", "success");
    } catch (e) {
      console.warn("Error exporting preset JSON:", e);
      showToast("Erreur lors de l'export du préréglage JSON.", "error");
    }
  };

  // Restore factory audio synthesis defaults
  const handleResetDefaultPreset = () => {
    localStorage.removeItem('voxart_default_preset');
    setHasCustomDefaultPreset(false);
    setDefaultPresetInfo(null);
    setDomain('art');
    setLanguage('Français');
    setStyle(stylesMap.art[0].val);
    setGender('voix masculine grave, profonde et résonnante (homme)');
    setVoiceName('Kore');
    setModel('gemini-3.8-flash-lite-tts');
    setVoicePitch(1.0);
    setVoiceVolume(1.0);
    setBackingVolume(0.55);
    setEnableCrossfade(true);
    setCrossfadeDuration(1.5);
    showToast("Paramètres d'usine réinitialisés avec succès.", "info");
  };

  useEffect(() => {
    if (audioRef.current) {
      try {
        const safeVol = Math.max(0, Math.min(1, voiceVolume));
        audioRef.current.volume = safeVol;
      } catch (e) {
        console.warn("Could not set voice volume:", e);
      }
    }
  }, [voiceVolume]);

  useEffect(() => {
    if (backingAudioRef.current) {
      try {
        const safeVol = Math.max(0, Math.min(1, backingVolume));
        backingAudioRef.current.volume = safeVol;
      } catch (e) {
        console.warn("Could not set backing volume:", e);
      }
    }
  }, [backingVolume]);

  // Sync custom personalized voices from cloud on startup
  useEffect(() => {
    let active = true;
    syncCustomVoicesFromCloud().then((cloudProfiles) => {
      if (!active || !cloudProfiles || cloudProfiles.length === 0) return;
      setCustomVoices((prev) => {
        const mergedMap = new Map<string, CustomVoiceProfile>();
        [...cloudProfiles, ...prev].forEach((p) => {
          const existing = mergedMap.get(p.id);
          if (!existing || (p.updatedAt || '') > (existing.updatedAt || '')) {
            mergedMap.set(p.id, p);
          }
        });
        const merged = Array.from(mergedMap.values());
        saveLocalCustomVoices(merged);
        return merged;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectVoiceName = (nextVoiceId: string, explicitPitch?: number) => {
    setVoiceName(nextVoiceId);
    if (typeof explicitPitch === 'number') {
      setVoicePitch(explicitPitch);
      return;
    }
    if (isCustomVoiceId(nextVoiceId)) {
      const profile = customVoices.find((cv) => cv.id === extractCustomVoiceId(nextVoiceId));
      if (profile) {
        setVoicePitch(profile.pitch);
      }
    }
  };

  const handleSaveCustomVoiceProfile = (profile: CustomVoiceProfile, activateImmediately = true) => {
    setCustomVoices((prev) => {
      const idx = prev.findIndex((p) => p.id === profile.id);
      const next = idx >= 0
        ? prev.map((p, i) => (i === idx ? profile : p))
        : [profile, ...prev];
      saveLocalCustomVoices(next);
      syncCustomVoicesToCloud(next);
      return next;
    });
    if (activateImmediately) {
      handleSelectVoiceName(toCustomVoiceOptionId(profile.id), profile.pitch);
    }
  };

  const handleDeleteCustomVoiceProfile = (profileId: string) => {
    setCustomVoices((prev) => {
      const next = prev.filter((p) => p.id !== profileId);
      saveLocalCustomVoices(next);
      syncCustomVoicesToCloud(next);
      return next;
    });
    if (voiceName === toCustomVoiceOptionId(profileId)) {
      setVoiceName('Kore');
    }
  };

  // Real-time pitch control on the generated speech audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = voicePitch;
      try {
        (audioRef.current as any).preservesPitch = false;
        (audioRef.current as any).mozPreservesPitch = false;
        (audioRef.current as any).webkitPreservesPitch = false;
      } catch (e) {
        // ignore
      }
    }
  }, [voicePitch]);
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [isQuotaError, setIsQuotaError] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState<number>(0);
  const [showSaveSection, setShowSaveSection] = useState(false);
  const [copiedScriptId, setCopiedScriptId] = useState<number | string | null>(null);
  const [activeVideoModal, setActiveVideoModal] = useState<{ url: string; title: string } | null>(null);
  const [isApplyingQuickBacking, setIsApplyingQuickBacking] = useState<boolean>(false);
  const backingInputRef = useRef<HTMLInputElement | null>(null);

  // Quick selection and instant generation of background music and soundscapes directly from text editor
  const handleQuickSelectPreset = async (presetId: string) => {
    if (presetId === '__NONE__') {
      if (backingAudioRef.current) backingAudioRef.current.pause();
      setActiveBackingTrack(null);
      setIsBackingTrackPlaying(false);
      showToast("Fond sonore d'accompagnement désactivé.", "info");
      return;
    }
    if (presetId === '__COMPOSE__') {
      setCurrentView('rhythm_studio');
      return;
    }
    if (presetId === '__STUDIO__') {
      setShowMixer(true);
      return;
    }
    if (presetId === '__UPLOAD__') {
      backingInputRef.current?.click();
      return;
    }

    setIsApplyingQuickBacking(true);
    try {
      // 1. Check traditional African rhythm presets
      const preset = TRADITIONAL_RHYTHM_PRESETS.find(p => p.id === presetId);
      if (preset) {
        showToast(`Génération du rythme "${preset.name}" en cours...`, "info");
        const wavBlob = await renderCompositionToWav(preset, 4);
        const url = URL.createObjectURL(wavBlob);
        setActiveBackingTrack({
          url,
          title: `🥁 ${preset.name}`,
          category: 'Rythme Traditionnel',
          icon: '🥁'
        });
        setIsBackingTrackPlaying(false);
        showToast(`Fond rythmique "${preset.name}" activé avec succès !`, "success");
        return;
      }

      // 2. Check endogenous soundscapes
      const sc = DEFAULT_SOUNDSCAPES.find(s => s.id === presetId);
      if (sc) {
        showToast(`Synthèse de l'ambiance "${sc.name}" en cours...`, "info");
        const sampleRate = 44100;
        const duration = 20;
        const offlineCtx = new OfflineAudioContext(2, sampleRate * duration, sampleRate);
        const gainNode = offlineCtx.createGain();
        gainNode.gain.setValueAtTime(0.75, 0);
        gainNode.connect(offlineCtx.destination);
        playContinuousSoundscape(offlineCtx, sc.id, 0, duration, 0.7, 0, gainNode);
        const renderedBuffer = await offlineCtx.startRendering();
        const wavBlob = audioBufferToWavBlob(renderedBuffer);
        const url = URL.createObjectURL(wavBlob);
        setActiveBackingTrack({
          url,
          title: `${sc.icon} ${sc.name}`,
          category: 'Ambiance Naturelle',
          icon: sc.icon
        });
        setIsBackingTrackPlaying(false);
        showToast(`Ambiance naturelle "${sc.name}" activée !`, "success");
        return;
      }
    } catch (err) {
      console.error("Error setting quick backing track:", err);
      showToast("Erreur lors de la génération du fond sonore.", "error");
    } finally {
      setIsApplyingQuickBacking(false);
    }
  };

  const handleVideoUpload = (proj: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      const updated = { ...library };
      if (!updated[proj]) {
        updated[proj] = { audios: [], texts: [], videos: [], images: [] };
      }
      if (!updated[proj].videos) updated[proj].videos = [];
      updated[proj].videos.push({
        id: Date.now(),
        name: file.name.replace(/\.[^/.]+$/, ""),
        data: base64,
        subCategory: 'video',
        createdAt: new Date().toISOString(),
      });
      void saveLibraryToStorage(updated);
      showToast(`Vidéo "${file.name}" importée dans le projet "${proj}" !`, "success");
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleImageUpload = (proj: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || '');
      const cleanName = file.name.replace(/\.[^/.]+$/, "") || 'Photo_VoxArt';
      const thumbnail = await createImageThumbnailDataUrl(base64, 360);
      const storedUri = await offloadHeavyMediaDataUrl(
        base64,
        `img_${Date.now()}_${cleanName.replace(/[^a-zA-Z0-9_-]/g, '_')}`
      );
      const updated = { ...library };
      if (!updated[proj]) {
        updated[proj] = { audios: [], texts: [], videos: [], images: [] };
      }
      if (!updated[proj].images) updated[proj].images = [];
      updated[proj].images.push({
        id: Date.now(),
        name: cleanName,
        data: storedUri,
        thumbnail: thumbnail || undefined,
        subCategory: 'photo',
        createdAt: new Date().toISOString(),
      });
      void saveLibraryToStorage(updated);
      showToast(`Photo "${cleanName}" enregistrée dans le projet "${proj}" !`, "success");
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveImageToGallery = async (
    dataUrl: string,
    filename: string,
    projectName?: string
  ) => {
    try {
      const target = await saveImageToPhoneGallery(dataUrl, filename, projectName);
      if (target === 'apk_gallery') {
        showToast(`Photo « ${filename} » enregistrée dans la Galerie (Pictures/VoxArt) !`, 'success');
      } else if (target === 'modal') {
        showToast(`Photo « ${filename} » prête pour la Galerie / Photos !`, 'success');
      } else {
        showToast(`Photo « ${filename} » téléchargée sur l'appareil !`, 'success');
      }
    } catch {
      showToast("Impossible d'enregistrer cette photo dans la Galerie.", 'error');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('audio/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result as string;
        setActiveBackingTrack({
          url: base64,
          title: file.name.replace(/\.[^/.]+$/, "")
        });
        setShowMixer(true);
        showToast(`Audio "${file.name}" importé comme fond sonore !`, "success");
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = (event.target?.result as string) || '';
        setText(content);
        safeLocalStorageSet('voxart_autosave_text', content);
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        safeLocalStorageSet('voxart_autosave_time', timeStr);
        setLastAutoSaveTime(timeStr);
        showToast(`Fichier texte "${file.name}" importé avec succès !`, "success");
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const testAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview Mix State (in-memory temporary rendering without disk write)
  const [isPreviewingMix, setIsPreviewingMix] = useState<boolean>(false);
  const [previewMixUrl, setPreviewMixUrl] = useState<string | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);

  // Batch & Workspace State
  const [homeMode, setHomeModeState] = useState<'single' | 'batch' | 'workspace' | 'transcription' | 'video_dubbing'>('single');

  const recoveryStateRef = useRef<Partial<SessionRecoverySnapshot>>({});

  // Keep latest work snapshot ready for synchronous crash/unload flush
  useEffect(() => {
    recoveryStateRef.current = {
      interfaceMode,
      hashRoute,
      currentView,
      homeMode,
      text,
      saveTitle,
      selectedProject,
      domain,
      language,
      style,
      gender,
      voiceName,
      model,
      voicePitch,
      voiceVolume,
      backingVolume,
      backingTrackTitle: activeBackingTrack?.title,
    };
  }, [
    interfaceMode,
    hashRoute,
    currentView,
    homeMode,
    text,
    saveTitle,
    selectedProject,
    domain,
    language,
    style,
    gender,
    voiceName,
    model,
    voicePitch,
    voiceVolume,
    backingVolume,
    activeBackingTrack?.title,
  ]);

  // Continuous debounced auto-save (~800ms) across text, settings, and active view
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const hasWork = Boolean(text.trim() || hashRoute !== 'home' || currentView !== 'home');
      if (!hasWork) return;
      saveSessionRecoverySnapshot(recoveryStateRef.current);
      if (text) {
        const timeStr = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setLastAutoSaveTime(timeStr);
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    text,
    saveTitle,
    selectedProject,
    interfaceMode,
    hashRoute,
    currentView,
    homeMode,
    domain,
    style,
    voiceName,
    voicePitch,
    voiceVolume,
    backingVolume,
  ]);

  // Back up active generated/mixed audio Blob into IndexedDB so audio survives crashes/reloads
  useEffect(() => {
    if (currentAudioBlob && currentAudioBlob.size > 0) {
      void saveRecoveryVoiceBlob(currentAudioBlob);
    }
  }, [currentAudioBlob]);

  // Emergency flush before unload / tab hide + global runtime error listeners
  useEffect(() => {
    const flushNow = () => {
      saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true });
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('beforeunload', flushNow);
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', handleVisibility);
    const unregisterCrashGuards = registerGlobalCrashHandlers(() => recoveryStateRef.current);

    return () => {
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', handleVisibility);
      unregisterCrashGuards();
    };
  }, []);

  // Check on startup if an interrupted session or unsaved audio/slam draft can be resumed
  useEffect(() => {
    let active = true;
    loadSessionRecoverySnapshotAsync().then((snap) => {
      if (!active || !snap) return;
      if (hasRecoverableWork(snap)) {
        setPendingRecoverySnapshot(snap);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRestoreRecoveredSession = async () => {
    if (!pendingRecoverySnapshot) return;
    const snap = pendingRecoverySnapshot;
    if (snap.text) {
      setText(snap.text);
      safeLocalStorageSet('voxart_autosave_text', snap.text);
    }
    if (snap.saveTitle) setSaveTitle(snap.saveTitle);
    if (snap.selectedProject) setSelectedProject(snap.selectedProject);
    if (snap.domain) setDomain(snap.domain);
    if (snap.language) setLanguage(snap.language);
    if (snap.style) setStyle(snap.style);
    if (snap.gender) setGender(snap.gender);
    if (snap.voiceName) setVoiceName(snap.voiceName);
    if (snap.model) setModel(snap.model);
    if (typeof snap.voicePitch === 'number') setVoicePitch(snap.voicePitch);
    if (typeof snap.voiceVolume === 'number') setVoiceVolume(snap.voiceVolume);
    if (typeof snap.backingVolume === 'number') setBackingVolume(snap.backingVolume);

    if (snap.interfaceMode === 'classic' || snap.interfaceMode === 'hub') {
      setInterfaceModeState(snap.interfaceMode);
      safeLocalStorageSet('voxart_interface_mode', snap.interfaceMode);
    }

    if (snap.hasAudioDraftBlob) {
      const recoveredBlob = await loadRecoveryVoiceBlob();
      if (recoveredBlob && recoveredBlob.size > 0) {
        const url = URL.createObjectURL(recoveredBlob);
        setCurrentAudioBlob(recoveredBlob);
        setCurrentAudioUrl(url);
      }
    }

    if (snap.interfaceMode === 'hub' && snap.hashRoute && snap.hashRoute !== 'home') {
      navigateHash(snap.hashRoute as AppRouteId);
    } else if (snap.interfaceMode === 'classic') {
      if (snap.homeMode) {
        setHomeModeState(snap.homeMode as any);
      }
      if (snap.currentView) {
        setCurrentViewState(snap.currentView as any);
      }
    }

    clearCrashFlagOnRecovery();
    setPendingRecoverySnapshot(null);
    showToast('Session restaurée avec succès — vous pouvez reprendre votre travail !', 'success');
  };

  const handleDismissRecoveryBanner = () => {
    dismissRecoveryBanner();
    setPendingRecoverySnapshot(null);
  };

  const handleSetInterfaceMode = (mode: InterfaceMode) => {
    setInterfaceModeState(mode);
    safeLocalStorageSet('voxart_interface_mode', mode);
    showToast(
      mode === 'hub'
        ? 'Interface Nouveau Hub Épuré activée.'
        : 'Interface Mode Classique restaurée.',
      'info'
    );
  };

  const resolveRouteFromView = (
    view: 'home' | 'rhythm_studio' | 'library' | 'knowledge_base' | 'settings' | 'about' | 'custom_voice' | 'slam_poetry' | 'writings_book',
    mode: 'single' | 'batch' | 'workspace' | 'transcription' | 'video_dubbing'
  ): AppRouteId => {
    if (view === 'rhythm_studio') return 'music_rhythm';
    if (view === 'slam_poetry') return 'slam_poetry';
    if (view === 'writings_book') return 'writings_book';
    if (view === 'library') return 'library';
    if (view === 'knowledge_base') return 'ai_knowledge';
    if (view === 'settings') return 'settings';
    if (view === 'about') return 'about';
    if (view === 'custom_voice') return 'vocal_voice_custom';
    if (mode === 'batch') return 'vocal_batch';
    if (mode === 'workspace') return 'ai_assistant';
    if (mode === 'transcription') return 'video_transcription';
    if (mode === 'video_dubbing') return 'video_dubbing';
    return 'home';
  };

  const setCurrentView = (view: 'home' | 'rhythm_studio' | 'library' | 'knowledge_base' | 'settings' | 'about' | 'custom_voice' | 'slam_poetry' | 'writings_book') => {
    setCurrentViewState(view);
    navigateHash(resolveRouteFromView(view, homeMode));
  };

  const setHomeMode = (mode: 'single' | 'batch' | 'workspace' | 'transcription' | 'video_dubbing') => {
    setHomeModeState(mode);
    if (interfaceMode === 'hub' && mode === 'single') {
      navigateHash('vocal_single');
      return;
    }
    navigateHash(resolveRouteFromView('home', mode));
  };

  useEffect(() => {
    switch (hashRoute) {
      case 'slam_poetry':
        setCurrentViewState('slam_poetry');
        break;
      case 'writings_book':
        setCurrentViewState('writings_book');
        break;
      case 'music_rhythm':
        setCurrentViewState('rhythm_studio');
        break;
      case 'library':
        setCurrentViewState('library');
        break;
      case 'ai_knowledge':
        setCurrentViewState('knowledge_base');
        break;
      case 'settings':
        setCurrentViewState('settings');
        break;
      case 'vocal_voice_custom':
        setCurrentViewState('custom_voice');
        break;
      case 'about':
      case 'about_vision':
      case 'about_artist':
      case 'about_gallery':
      case 'about_writings':
        setCurrentViewState('about');
        break;
      case 'vocal_batch':
        setCurrentViewState('home');
        setHomeModeState('batch');
        break;
      case 'ai_assistant':
        setCurrentViewState('home');
        setHomeModeState('workspace');
        break;
      case 'video_transcription':
        setCurrentViewState('home');
        setHomeModeState('transcription');
        break;
      case 'video_dubbing':
        setCurrentViewState('home');
        setHomeModeState('video_dubbing');
        break;
      case 'music_mixer':
        setCurrentViewState('home');
        setHomeModeState('single');
        setShowMixer(true);
        break;
      case 'vocal_single':
      case 'home':
      default:
        setCurrentViewState('home');
        setHomeModeState('single');
        break;
    }
  }, [hashRoute]);
  const [preloadedVideoFile, setPreloadedVideoFile] = useState<File | null>(null);
  const [preloadedVoiceoverFile, setPreloadedVoiceoverFile] = useState<File | null>(null);
  const [preloadedScriptPayload, setPreloadedScriptPayload] = useState<{ text: string; nonce: number } | null>(null);
  const [projectStudioLaunchContext, setProjectStudioLaunchContext] = useState<ProjectStudioLaunchContext | null>(null);
  const [incomingPayload, setIncomingPayload] = useState<IncomingPayload | null>(null);
  const homeVideoInputRef = useRef<HTMLInputElement | null>(null);
  const phonePickerInputRef = useRef<HTMLInputElement | null>(null);

  const handleOpenProjectVideoStudio = (ctx: ProjectStudioLaunchContext) => {
    setProjectStudioLaunchContext({ ...ctx });
    setCurrentViewState('home');
    setHomeModeState('video_dubbing');
    navigateHash('video_dubbing');
  };
  const [batchRawText, setBatchRawText] = useState('');
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [batchTargetProject, setBatchTargetProject] = useState('Projet_Audiobook_Lots');
  const [batchPrefix, setBatchPrefix] = useState('Clip');
  const [batchDelimiter, setBatchDelimiter] = useState<'paragraphs' | 'lines' | 'custom'>('paragraphs');
  const [batchCustomDelimiter, setBatchCustomDelimiter] = useState('---');
  const [batchIsRunning, setBatchIsRunning] = useState(false);
  const [batchCurrentIndex, setBatchCurrentIndex] = useState<number>(-1);
  const [batchDelayCountdown, setBatchDelayCountdown] = useState<number>(0);
  const [batchSequentialPlayingIndex, setBatchSequentialPlayingIndex] = useState<number | null>(null);
  const [batchCompressMp3, setBatchCompressMp3] = useState<boolean>(true);

  // Toast Notification System
  interface ToastItem {
    id: number;
    message: string;
    type: 'success' | 'error' | 'info' | 'warning';
  }
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const hasWarnedLocalQuotaRef = useRef<boolean>(false);
  const showToast = (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    const id = Date.now() + Math.random();
    if (type === 'success' && shouldPlaySoundForSuccessToast(message)) {
      void playTaskCompletedSound();
    }
    setToasts(prev => {
      if (prev.some(t => t.message === message)) return prev;
      return [...prev.slice(-1), { id, message, type }];
    });
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const appUpdate = useAppUpdate((msg, type) => showToast(msg, type || 'info'));
  const pwaInstall = usePWAInstall();

  const handleInstallPWA = async () => {
    const outcome = await pwaInstall.promptInstall();
    if (outcome === 'accepted') {
      showToast("VoxArt installé ! Il apparaît désormais dans « Partager » et « Ouvrir avec ».", "success");
    } else if (outcome === 'unavailable') {
      showToast("Utilisez le menu de votre navigateur (Installer l'application) pour l'ajouter.", "info");
    }
  };

  const handleOpenPhoneFilePicker = () => {
    phonePickerInputRef.current?.click();
  };

  const handlePhonePickerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (selectedFiles.length > 0) {
      const safeFiles = await materializeFilesSafely(selectedFiles);
      setIncomingPayload({
        source: 'file_picker',
        files: safeFiles,
      });
    }
  };

  // Listen to Web Share Target (?shared=1 / SW messages), File Handlers (window.launchQueue), & Native Android APK Intents
  useEffect(() => {
    let active = true;
    let androidShareInFlight = false;

    const decodeBase64ToBytes = (b64: string): Uint8Array => {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    };

    const checkAndroidShare = async () => {
      if (androidShareInFlight || !active) return;
      const bridge = (
        window as unknown as {
          AndroidIncomingShare?: {
            getPendingShareMeta?: () => string;
            readShareFileChunk?: (fileId: string, offset: number, length: number) => string;
            clearPendingShare?: (shareId: string) => void;
          };
        }
      ).AndroidIncomingShare;
      if (!bridge || typeof bridge.getPendingShareMeta !== 'function') return;

      const rawMeta = bridge.getPendingShareMeta();
      if (!rawMeta) return;

      androidShareInFlight = true;
      try {
        const meta = JSON.parse(rawMeta) as {
          id?: string;
          source?: string;
          title?: string;
          text?: string;
          files?: Array<{ id: string; name: string; mime?: string; size?: number }>;
        };
        const files: File[] = [];
        const CHUNK_SIZE = 512 * 1024;

        for (const fMeta of meta.files || []) {
          if (!fMeta?.id || typeof bridge.readShareFileChunk !== 'function') continue;
          const totalSize = Number(fMeta.size || 0);
          const parts: BlobPart[] = [];
          let offset = 0;
          while (offset < totalSize) {
            const chunkB64 = bridge.readShareFileChunk(
              fMeta.id,
              offset,
              Math.min(CHUNK_SIZE, totalSize - offset)
            );
            if (!chunkB64) break;
            const bytes = decodeBase64ToBytes(chunkB64);
            if (bytes.byteLength === 0) break;
            parts.push(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
            offset += bytes.byteLength;
          }
          const mime = fMeta.mime || 'application/octet-stream';
          const blob = new Blob(parts, { type: mime });
          files.push(new File([blob], fMeta.name || 'fichier_partage', { type: mime }));
        }

        if (typeof bridge.clearPendingShare === 'function') {
          bridge.clearPendingShare(meta.id || '');
        }

        if (active && (files.length > 0 || meta.text || meta.title)) {
          setIncomingPayload({
            source: meta.source === 'open_with' ? 'open_with' : 'share_target',
            title: meta.title || undefined,
            text: meta.text || undefined,
            files,
          });
        }
      } catch (err) {
        console.warn('Android incoming share read warning:', err);
      } finally {
        androidShareInFlight = false;
      }
    };

    const checkShareInbox = async () => {
      const items = await consumePendingShares();
      if (!active || items.length === 0) return;
      const latest = items[0];
      if (latest.files.length > 0 || latest.text || latest.title || latest.url) {
        setIncomingPayload(latest);
      }
      if (window.location.search.includes('shared=')) {
        const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    };

    checkShareInbox();
    void checkAndroidShare();

    const handleAndroidShare = () => {
      void checkAndroidShare();
    };
    window.addEventListener('voxart-android-share', handleAndroidShare);

    const handleSwMessage = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'VOXART_INCOMING_SHARE') {
        checkShareInbox();
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    const unregisterLaunchQueue = registerLaunchQueueConsumer((files) => {
      if (!active || files.length === 0) return;
      void materializeFilesSafely(files).then((safeFiles) => {
        if (!active || safeFiles.length === 0) return;
        setIncomingPayload({
          source: 'open_with',
          files: safeFiles,
        });
      });
    });

    return () => {
      active = false;
      unregisterLaunchQueue();
      window.removeEventListener('voxart-android-share', handleAndroidShare);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  // Mode Plein Écran (Web Fullscreen API + Repli Immersif iFrame/iOS + Pont Natif Android APK)
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isImmersiveExpanded, setIsImmersiveExpanded] = useState(false);
  const isFullscreen = isNativeFullscreen || isImmersiveExpanded;
  const appContainerRef = useRef<HTMLDivElement | null>(null);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);

  const toggleFullscreenRef = useRef<() => void>(() => {});
  const navStateRef = useRef({
    incomingPayload,
    isFullscreen,
    interfaceMode,
    hashRoute,
    currentView,
    goBack,
  });
  navStateRef.current = {
    incomingPayload,
    isFullscreen,
    interfaceMode,
    hashRoute,
    currentView,
    goBack,
  };

  // Auto-hide header on scroll down, reveal smoothly on scroll/swipe up or route change
  useEffect(() => {
    setIsHeaderHidden(false);
  }, [hashRoute, currentView, interfaceMode, isFullscreen]);

  // Install global Android lock-screen / MediaSession audio bridge & Wake Lock preference
  useEffect(() => {
    installGlobalNativeAudioBridge();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastY = window.scrollY || 0;
    let touchStartY = 0;
    let touchStartX = 0;
    let touchStartTime = 0;
    let ignoreTouch = false;

    const isInteractiveTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      return Boolean(
        target.closest(
          'input, textarea, select, canvas, [role="slider"], [data-no-swipe="true"]'
        )
      );
    };

    const handleScroll = () => {
      if (navStateRef.current.isFullscreen) return;
      const y = window.scrollY || 0;
      const delta = y - lastY;
      if (y <= 24) {
        setIsHeaderHidden(false);
      } else if (delta > 8 && y > 72) {
        setIsHeaderHidden(true);
      } else if (delta < -6) {
        setIsHeaderHidden(false);
      }
      lastY = y;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        ignoreTouch = true;
        return;
      }
      ignoreTouch = isInteractiveTarget(e.target);
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (ignoreTouch || e.touches.length !== 1 || navStateRef.current.isFullscreen) return;
      const dy = e.touches[0].clientY - touchStartY;
      const dx = Math.abs(e.touches[0].clientX - touchStartX);
      // Finger pulling down (scrolling up) brings the header right back
      if (dy > 32 && dy > dx * 1.3) {
        setIsHeaderHidden(false);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (ignoreTouch || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = Math.abs(e.changedTouches[0].clientY - touchStartY);
      const dt = Date.now() - touchStartTime;
      // Native-like left-edge swipe right -> go back
      if (touchStartX <= 32 && dx >= 75 && dx > dy * 1.6 && dt < 600) {
        const st = navStateRef.current;
        if (st.incomingPayload) {
          setIncomingPayload(null);
        } else if (st.interfaceMode === 'hub' && st.hashRoute !== 'home') {
          st.goBack();
        } else if (st.interfaceMode !== 'hub' && st.currentView !== 'home') {
          setCurrentView('home');
        }
      }
    };

    // Bridge used by Android APK OnBackPressedCallback (edge swipe back & hardware button)
    const win = window as unknown as { __voxartHandleBack?: () => boolean };
    win.__voxartHandleBack = () => {
      const st = navStateRef.current;
      if (st.incomingPayload) {
        setIncomingPayload(null);
        return true;
      }
      if (st.isFullscreen) {
        toggleFullscreenRef.current();
        return true;
      }
      if (st.interfaceMode === 'hub' && st.hashRoute !== 'home') {
        st.goBack();
        return true;
      }
      if (st.interfaceMode !== 'hub' && st.currentView !== 'home') {
        setCurrentView('home');
        return true;
      }
      return false;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      delete win.__voxartHandleBack;
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const el = appContainerRef.current;
    if (el) {
      el.scrollTop = 0;
    }
  }, [isFullscreen, hashRoute, currentView]);

  const isImmersiveExpandedRef = useRef(isImmersiveExpanded);
  isImmersiveExpandedRef.current = isImmersiveExpanded;
  const isNativeFullscreenRef = useRef(isNativeFullscreen);
  isNativeFullscreenRef.current = isNativeFullscreen;

  useEffect(() => {
    const syncNativeFs = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const activeNative = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsNativeFullscreen(activeNative);
      if (!activeNative) {
        setIsImmersiveExpanded(false);
      }
    };

    const handleEscKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && isImmersiveExpandedRef.current && !isNativeFullscreenRef.current) {
        setIsImmersiveExpanded(false);
        const androidBridge = (window as unknown as {
          AndroidBlobDownloader?: { setFullscreenMode?: (enabled: boolean) => boolean };
        }).AndroidBlobDownloader;
        androidBridge?.setFullscreenMode?.(false);
      }
    };

    document.addEventListener('fullscreenchange', syncNativeFs);
    document.addEventListener('webkitfullscreenchange', syncNativeFs);
    window.addEventListener('keydown', handleEscKey);
    return () => {
      document.removeEventListener('fullscreenchange', syncNativeFs);
      document.removeEventListener('webkitfullscreenchange', syncNativeFs);
      window.removeEventListener('keydown', handleEscKey);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    const androidBridge = (window as unknown as {
      AndroidBlobDownloader?: { setFullscreenMode?: (enabled: boolean) => boolean };
    }).AndroidBlobDownloader;

    if (androidBridge?.setFullscreenMode) {
      try {
        androidBridge.setFullscreenMode(next);
      } catch {
        // Ignore bridge invocation error
      }
    }

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const rootEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    const isAndroidWebView = Boolean(androidBridge?.setFullscreenMode);

    if (next) {
      setIsImmersiveExpanded(true);
      // Appelle l'API Fullscreen native avec navigationUI: 'hide' sur les navigateurs web/mobile
      // pour masquer la barre réseau/état du téléphone ; sur APK Android le pont natif s'en charge.
      if (!isAndroidWebView) {
        try {
          if (rootEl.requestFullscreen) {
            await rootEl.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
          } else if (rootEl.webkitRequestFullscreen) {
            await rootEl.webkitRequestFullscreen();
          }
        } catch {
          try {
            if (rootEl.requestFullscreen) {
              await rootEl.requestFullscreen();
            }
          } catch {
            // Repli CSS immersif actif
          }
        }
      }
    } else {
      setIsImmersiveExpanded(false);
      try {
        if (doc.fullscreenElement && doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // Ignore exitFullscreen error
      }
    }
  }, [isFullscreen]);
  toggleFullscreenRef.current = toggleFullscreen;

  const handleRouteIncomingDestination = async (dest: IncomingDestination) => {
    setIncomingPayload(null);

    if (dest.action === 'video_dubbing') {
      if (dest.file) {
        const kind = detectIncomingMediaKind(dest.file);
        if (kind === 'video') {
          setPreloadedVideoFile(dest.file);
        } else if (kind === 'audio') {
          setPreloadedVoiceoverFile(dest.file);
        } else {
          const content = await dest.file.text();
          setText(content);
          setPreloadedScriptPayload({ text: content, nonce: Date.now() });
        }
      } else if (dest.text) {
        setText(dest.text);
        setPreloadedScriptPayload({ text: dest.text, nonce: Date.now() });
      }
      setCurrentViewState('home');
      setHomeModeState('video_dubbing');
      navigateHash('video_dubbing');
      showToast('Fichier chargé dans Doublage Vidéo & Sous-titres .SRT !', 'success');
      return;
    }

    if (dest.action === 'voiceover_track') {
      setPreloadedVoiceoverFile(dest.file);
      setCurrentViewState('home');
      setHomeModeState('video_dubbing');
      navigateHash('video_dubbing');
      showToast(`Voix off "${dest.file.name}" posée dans le studio vidéo !`, 'success');
      return;
    }

    if (dest.action === 'backing_track') {
      const url = URL.createObjectURL(dest.file);
      setActiveBackingTrack({
        url,
        title: dest.file.name.replace(/\.[^/.]+$/, ''),
        category: 'Import Mobile',
      });
      setShowMixer(true);
      if (interfaceMode === 'hub') {
        navigateHash('music_mixer');
      } else {
        setCurrentView('home');
        setHomeMode('single');
      }
      showToast(`Audio "${dest.file.name}" chargé comme fond sonore !`, 'success');
      return;
    }

    if (dest.action === 'vocal_studio') {
      let content = dest.text || '';
      if (dest.file) {
        content = await dest.file.text();
      }
      setText(content);
      safeLocalStorageSet('voxart_autosave_text', content);
      if (interfaceMode === 'hub') {
        navigateHash('vocal_single');
      } else {
        setCurrentView('home');
        setHomeMode('single');
      }
      showToast('Texte chargé dans le Studio Vocal !', 'success');
      return;
    }

    if (dest.action === 'import_json') {
      try {
        const content = await dest.file.text();
        const parsed = JSON.parse(content);
        if (parsed.projectName && parsed.projectData) {
          const updated = { ...library, [parsed.projectName]: parsed.projectData };
          saveLibraryToStorage(updated);
          showToast(`Projet "${parsed.projectName}" importé dans la bibliothèque !`, 'success');
        } else if (parsed.preset || parsed.voiceConfig) {
          const p = parsed.preset || parsed.voiceConfig;
          if (p.domain) setDomain(p.domain);
          if (p.language) setLanguage(p.language);
          if (p.style) setStyle(p.style);
          if (p.gender) setGender(p.gender);
          if (p.voiceName) setVoiceName(p.voiceName);
          if (typeof p.voicePitch === 'number') setVoicePitch(p.voicePitch);
          showToast('Préréglage VoxArt importé et activé !', 'success');
        } else {
          showToast('Format JSON non reconnu pour VoxArt.', 'error');
        }
      } catch {
        showToast('Impossible de lire ce fichier JSON.', 'error');
      }
      return;
    }

    if (dest.action === 'save_to_project') {
      const targetProj = dest.projectName.trim() || 'Imports_Mobile';
      if (dest.file) {
        const kind = detectIncomingMediaKind(dest.file);
        const cleanName = dest.file.name.replace(/\.[^/.]+$/, '') || 'Import_Mobile';
        if (kind === 'video') {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Lecture impossible'));
            reader.readAsDataURL(dest.file!);
          });
          handleSaveAnyToLibrary(targetProj, 'videos', cleanName, dataUrl);
        } else if (kind === 'audio') {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Lecture impossible'));
            reader.readAsDataURL(dest.file!);
          });
          handleSaveAnyToLibrary(targetProj, 'audios', cleanName, dataUrl);
        } else {
          const content = await dest.file.text();
          const isSrt =
            /\.(srt|vtt)$/i.test(dest.file.name || '') ||
            /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(content);
          handleSaveAnyToLibrary(
            targetProj,
            'texts',
            dest.file.name,
            content,
            isSrt ? 'sous_titres' : undefined
          );
        }
      } else if (dest.text) {
        const isSrt = /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(dest.text);
        handleSaveAnyToLibrary(
          targetProj,
          'texts',
          `Partage_${new Date().toISOString().slice(11, 16).replace(':', 'h')}${isSrt ? '.srt' : ''}`,
          dest.text,
          isSrt ? 'sous_titres' : undefined
        );
      }
      setCurrentView('library');
      showToast(`Enregistré dans le projet « ${targetProj} » !`, 'success');
    }
  };

  // Safe Dialog Modal System (replaces window.prompt & window.confirm for iframe compliance)
  interface DialogConfig {
    isOpen: boolean;
    type: 'prompt' | 'confirm';
    title: string;
    message?: string;
    defaultValue?: string;
    confirmText?: string;
    onConfirm: (val: string) => void;
  }
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [dialogInputVal, setDialogInputVal] = useState('');

  const openPromptDialog = (title: string, defaultValue: string, onConfirm: (val: string) => void) => {
    setDialogInputVal(defaultValue);
    setDialog({
      isOpen: true,
      type: 'prompt',
      title,
      defaultValue,
      confirmText: 'Valider',
      onConfirm
    });
  };

  const openConfirmDialog = (title: string, message: string, onConfirm: () => void) => {
    setDialog({
      isOpen: true,
      type: 'confirm',
      title,
      message,
      confirmText: 'Confirmer',
      onConfirm: () => onConfirm()
    });
  };

  // Sentiment Analysis State & Expressiveness Optimizer
  const [isAnalyzingSentiment, setIsAnalyzingSentiment] = useState(false);
  const [sentimentResult, setSentimentResult] = useState<SentimentAnalysisResult | null>(null);
  const [autoApplySentimentStyle, setAutoApplySentimentStyle] = useState<boolean>(() => {
    return localStorage.getItem('voxart_auto_sentiment') === 'true';
  });
  const [appliedSentimentTimestamp, setAppliedSentimentTimestamp] = useState<number | null>(null);

  const batchFileInputRef = useRef<HTMLInputElement | null>(null);
  const batchAbortRef = useRef<boolean>(false);
  const batchAudioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const sentimentDebounceRef = useRef<number | null>(null);

  // Fallback heuristic sentiment analyzer if offline or network unavailable
  const analyzeSentimentLocal = (content: string): SentimentAnalysisResult => {
    const lower = content.toLowerCase();

    // 0. RidiaLArt & Endogenous Afrofuturism / Taasu / Griot / Djembé keywords
    const ridialartKeywords = ['taasu', 'griot', 'sabar', 'djembe', 'djembé', 'kora', 'balafon', 'ancêtre', 'ancêtres', 'oralité', 'initiatique', 'palabre', 'dub', 'roots', 'afrofuturism', 'afrofuturisme', 'synesthésie', 'senegal', 'sénégal', 'wolof', 'calebasse', 'ngéwél'];
    // 1. Poetry / Art keywords
    const artKeywords = ['poème', 'poésie', 'étoile', 'cœur', 'âme', 'beauté', 'lumière', 'harmonie', 'vers', 'rime', 'chant', 'sens', 'vibrant', 'souffle', 'légende', 'contes'];
    // 2. Cinema / Dramatic keywords
    const dramaKeywords = ['mystère', 'nuit', 'ombre', 'peur', 'sombre', 'tragédie', 'destin', 'guerre', 'silence', 'abîme', 'angoisse', 'drame', 'tension', 'mort', 'danger'];
    // 3. Marketing / Promo keywords
    const promoKeywords = ['nouveau', 'offre', 'découvrez', 'promo', 'incroyable', 'cliquez', 'achetez', 'gratuit', 'exceptionnel', 'profitez', 'solution', 'croissance', 'business', 'exclusif', 'lancement'];
    // 4. Education / Pedagogic keywords
    const eduKeywords = ['apprendre', 'leçon', 'comprendre', 'cours', 'méthode', 'étapes', 'explication', 'pourquoi', 'comment', 'définition', 'découverte', 'science', 'histoire', 'concept'];
    // 5. Journalism / News keywords
    const newsKeywords = ['enquête', 'selon', 'rapport', 'gouvernement', 'témoignage', 'faits', 'actualité', 'direct', 'source', 'déclaration', 'société', 'événement', 'journaliste'];

    const countMatches = (list: string[]) => list.reduce((acc, k) => acc + (lower.includes(k) ? 1 : 0), 0);

    const ridialartScore = countMatches(ridialartKeywords);
    const artScore = countMatches(artKeywords);
    const dramaScore = countMatches(dramaKeywords);
    const promoScore = countMatches(promoKeywords);
    const eduScore = countMatches(eduKeywords);
    const newsScore = countMatches(newsKeywords);

    const maxScore = Math.max(ridialartScore, artScore, dramaScore, promoScore, eduScore, newsScore);

    if (maxScore === 0) {
      return {
        sentiment: "Naturel & Équilibré",
        moodEmoji: "🎙️",
        explanation: "Ton sobre et fluide, idéal pour une restitution claire et agréable.",
        suggestedDomain: "general",
        suggestedStyleLabel: stylesMap.general[0].label,
        suggestedStyleVal: stylesMap.general[0].val,
        speechPaceTip: "Débit naturel et régulier"
      };
    }

    if (ridialartScore === maxScore) {
      return {
        sentiment: "Oralité Sacrée & Griot",
        moodEmoji: "🥁",
        explanation: "Texte d'oralité vivante ou poésie scandée : une prosodie habitée et polyrythmique sublime le verbe.",
        suggestedDomain: "ridialart",
        suggestedStyleLabel: stylesMap.ridialart[0].label,
        suggestedStyleVal: stylesMap.ridialart[0].val,
        speechPaceTip: "Scansion oratoire et silences habités"
      };
    }

    if (artScore === maxScore) {
      return {
        sentiment: "Poétique & Émotionnel",
        moodEmoji: "✨",
        explanation: "Texte évocateur et littéraire : une prosodie musicale et sensible sublime le lyrisme.",
        suggestedDomain: "art",
        suggestedStyleLabel: stylesMap.art[0].label,
        suggestedStyleVal: stylesMap.art[0].val,
        speechPaceTip: "Prosodie artistique et pauses expressives"
      };
    }

    if (dramaScore === maxScore) {
      return {
        sentiment: "Dramatique & Intense",
        moodEmoji: "🎭",
        explanation: "Texte à forte tension narrative : une voix grave et captivante amplifie le mystère.",
        suggestedDomain: "cinema",
        suggestedStyleLabel: stylesMap.cinema[1].label,
        suggestedStyleVal: stylesMap.cinema[1].val,
        speechPaceTip: "Prosodie lente, intonation profonde et suspendue"
      };
    }

    if (promoScore === maxScore) {
      return {
        sentiment: "Dynamique & Promotionnel",
        moodEmoji: "🔥",
        explanation: "Message percutant et persuasif : un phrasé moderne et entraînant capte l'attention.",
        suggestedDomain: "marketing",
        suggestedStyleLabel: stylesMap.marketing[0].label,
        suggestedStyleVal: stylesMap.marketing[0].val,
        speechPaceTip: "Rythme vif et accrocheur"
      };
    }

    if (eduScore === maxScore) {
      return {
        sentiment: "Pédagogique & Bienveillant",
        moodEmoji: "📖",
        explanation: "Contenu explicatif : une voix claire et posée facilite l'assimilation et la compréhension.",
        suggestedDomain: "education",
        suggestedStyleLabel: stylesMap.education[0].label,
        suggestedStyleVal: stylesMap.education[0].val,
        speechPaceTip: "Débit posé et articulation soignée"
      };
    }

    return {
      sentiment: "Informatif & Récit",
      moodEmoji: "📰",
      explanation: "Structure factuelle : une voix de reportage vivante donne de la crédibilité au propos.",
      suggestedDomain: "journalism",
      suggestedStyleLabel: stylesMap.journalism[0].label,
      suggestedStyleVal: stylesMap.journalism[0].val,
      speechPaceTip: "Rythme journalistique fluide et incarné"
    };
  };

  const runSentimentAnalysis = async (inputText: string, forced = false) => {
    const trimmed = inputText.trim();
    if (!trimmed || trimmed.length < 12) {
      setSentimentResult(null);
      return;
    }

    setIsAnalyzingSentiment(true);
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    try {
      const res = await authFetch('/api/sentiment-analysis', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ text: trimmed, apiKey: effectiveKey })
      }, effectiveKey);

      if (!res.ok) {
        throw new Error(`API response status ${res.status}`);
      }

      const data: SentimentAnalysisResult = await safeJsonResponse<SentimentAnalysisResult>(res, "d'analyse de style");
      if (data && data.suggestedStyleVal) {
        setSentimentResult(data);
        if (autoApplySentimentStyle || forced) {
          applySentimentSuggestion(data);
        }
      } else {
        throw new Error('Invalid JSON format from AI');
      }
    } catch (err) {
      console.warn("Using offline sentiment heuristic fallback:", err);
      const fallback = analyzeSentimentLocal(trimmed);
      setSentimentResult(fallback);
      if (autoApplySentimentStyle || forced) {
        applySentimentSuggestion(fallback);
      }
    } finally {
      setIsAnalyzingSentiment(false);
    }
  };

  const applySentimentSuggestion = (res: SentimentAnalysisResult) => {
    if (res.suggestedDomain && stylesMap[res.suggestedDomain]) {
      setDomain(res.suggestedDomain);
    }
    if (res.suggestedStyleVal) {
      setStyle(res.suggestedStyleVal);
    }
    setAppliedSentimentTimestamp(Date.now());
    setTimeout(() => {
      setAppliedSentimentTimestamp(null);
    }, 2800);
  };

  // Real-time debounced trigger for sentiment analysis on text changes
  useEffect(() => {
    if (sentimentDebounceRef.current) {
      clearTimeout(sentimentDebounceRef.current);
    }

    if (text.trim().length >= 15) {
      sentimentDebounceRef.current = window.setTimeout(() => {
        runSentimentAnalysis(text);
      }, 700);
    } else {
      setSentimentResult(null);
    }

    return () => {
      if (sentimentDebounceRef.current) {
        clearTimeout(sentimentDebounceRef.current);
      }
    };
  }, [text]);

  const handleToggleAutoApplySentiment = () => {
    const nextVal = !autoApplySentimentStyle;
    setAutoApplySentimentStyle(nextVal);
    safeLocalStorageSet('voxart_auto_sentiment', String(nextVal));
    if (nextVal && sentimentResult) {
      applySentimentSuggestion(sentimentResult);
    }
  };

  const handleTransferFromAgent = (rawText: string) => {
    if (!rawText || !rawText.trim()) return;

    // Detect explicit tone tag like [Ton: ...] or [Style: ...]
    const toneMatch = rawText.match(/\[(?:Ton|Style)\s*:\s*([^\]]+)\]/i);
    let cleanedText = rawText;
    let explicitTone: string | null = null;

    if (toneMatch) {
      explicitTone = toneMatch[1].trim();
      cleanedText = cleanedText.replace(/\[(?:Ton|Style)\s*:\s*[^\]]+\]/gi, '').trim();
    }

    // Clean surrounding markdown backticks if present
    cleanedText = cleanedText.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/```$/, '').trim();

    // Set text in state & localStorage
    setText(cleanedText);
    safeLocalStorageSet('voxart_autosave_text', cleanedText);

    // Switch view directly to Studio Vocal (single mode)
    if (interfaceMode === 'hub') {
      navigateHash('vocal_single');
    } else {
      setHomeMode('single');
    }

    // Match explicit tone with stylesMap
    let toneApplied = false;
    if (explicitTone) {
      const lower = explicitTone.toLowerCase();
      for (const [dom, styles] of Object.entries(stylesMap)) {
        const found = styles.find(s => s.label.toLowerCase().includes(lower) || lower.includes(s.label.toLowerCase()));
        if (found) {
          setDomain(dom);
          setStyle(found.val);
          toneApplied = true;
          showToast(`Texte collé dans le Studio Vocal ! Ton sélectionné : "${found.label}"`, "success");
          break;
        }
      }
    }

    // If no explicit tone was matched, trigger intelligent sentiment & style analysis
    if (!toneApplied) {
      runSentimentAnalysis(cleanedText, true);
      showToast("Texte collé dans le Studio Vocal avec adaptation automatique du ton !", "success");
    }

    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  useEffect(() => {
    // 1. Load instantly from LocalStorage / IndexedDB (Offline-First Primary Data Source)
    let loadedLib: Record<string, ProjectData> | null = null;
    try {
      const raw = localStorage.getItem('voxart_library');
      loadedLib = raw ? JSON.parse(raw) : null;
    } catch {
      loadedLib = null;
    }
    if (loadedLib && typeof loadedLib === 'object' && Object.keys(loadedLib).length > 0) {
      setLibrary(loadedLib);
    } else {
      getAllProjectsOffline().then(offlineProjects => {
        const main = offlineProjects.find(p => p.id === 'main_library');
        if (main && main.library && Object.keys(main.library).length > 0) {
          setLibrary(main.library);
          safeLocalStorageSet('voxart_library', JSON.stringify(main.library));
        }
      }).catch(() => {});
    }
  }, []);

  // 2. Sync main_library from Firestore exclusively for verified admin sessions
  useEffect(() => {
    if (!firebaseAuthReady || !isFirebaseAdmin || !isCloudOnline()) return;

    let cancelled = false;
    (async () => {
      try {
        const docRef = doc(db, 'vox_library', 'main_library');
        const docSnap = await getDoc(docRef);
        if (cancelled) return;
        if (docSnap.exists()) {
          const cloudData = docSnap.data().library as Record<string, ProjectData>;
          if (cloudData && Object.keys(cloudData).length > 0) {
            setLibrary((prevLocal) => {
              const merged: Record<string, ProjectData> = { ...cloudData };
              Object.entries(prevLocal).forEach(([projName, localProj]) => {
                const cloudProj = merged[projName];
                if (!cloudProj) {
                  merged[projName] = localProj;
                  return;
                }
                const localAudioById = new Map(
                  (localProj.audios || []).map((a) => [a.id, a])
                );
                const localVideoById = new Map(
                  (localProj.videos || []).map((v) => [v.id, v])
                );
                const localImageById = new Map(
                  (localProj.images || []).map((img) => [img.id, img])
                );
                merged[projName] = {
                  ...cloudProj,
                  audios: (cloudProj.audios || []).map((a) => {
                    const localMatch = localAudioById.get(a.id);
                    if ((!a.data || a.data === '__LOCAL_ONLY__') && localMatch?.data) {
                      return localMatch;
                    }
                    return a;
                  }),
                  videos: (cloudProj.videos || []).map((v) => {
                    const localMatch = localVideoById.get(v.id);
                    if ((!v.data || v.data === '__LOCAL_ONLY__') && localMatch?.data) {
                      return localMatch;
                    }
                    return v;
                  }),
                  images: (cloudProj.images || []).map((img) => {
                    const localMatch = localImageById.get(img.id);
                    if ((!img.data || img.data === '__LOCAL_ONLY__') && localMatch?.data) {
                      return localMatch;
                    }
                    return img;
                  }),
                };
              });
              try {
                localStorage.setItem('voxart_library', JSON.stringify(merged));
              } catch {
                // ignore quota error
              }
              saveProjectOffline({ id: 'main_library', library: merged }).catch(() => {});
              return merged;
            });
          }
        }
      } catch (e) {
        console.warn("Cloud sync load error (offline fallback active):", e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [firebaseAuthReady, isFirebaseAdmin]);

  useEffect(() => {
    if (retryCountdown > 0) {
      retryTimerRef.current = window.setTimeout(() => {
        setRetryCountdown((prev) => Math.max(0, prev - 1));
      }, 1000);
    } else if (retryCountdown === 0 && isQuotaError) {
      const sanitized = text ? cleanTextForSpeech(text).trim() : '';
      setIsQuotaError(false);
      setRetryCountdown(0);
      if (sanitized) {
        handlePreview();
      }
    }
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [retryCountdown, isQuotaError, text]);

  const cancelQuotaRetry = () => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    setIsQuotaError(false);
    setRetryCountdown(0);
    setStatusMsg("File d'attente automatique interrompue.");
    showToast("File d'attente automatique interrompue.", "info");
  };

  const offloadLibraryHeavyBlobs = async (
    lib: Record<string, ProjectData>
  ): Promise<Record<string, ProjectData>> => {
    const nextLib: Record<string, ProjectData> = {};
    for (const [projName, proj] of Object.entries(lib)) {
      const safeAudios: SavedAudioItem[] = [];
      for (const a of proj.audios || []) {
        if (a.data && a.data.startsWith('data:')) {
          const uri = await offloadHeavyMediaDataUrl(a.data, `aud_${a.id}`);
          safeAudios.push(uri === a.data ? a : { ...a, data: uri });
        } else {
          safeAudios.push(a);
        }
      }

      const safeVideos: SavedVideoItem[] = [];
      for (const v of proj.videos || []) {
        if (v.data && v.data.startsWith('data:')) {
          const uri = await offloadHeavyMediaDataUrl(v.data, `vid_${v.id}`);
          safeVideos.push(uri === v.data ? v : { ...v, data: uri });
        } else {
          safeVideos.push(v);
        }
      }

      const safeImages: SavedImageItem[] = [];
      for (const img of proj.images || []) {
        let nextImg = img;
        if (img.data && img.data.startsWith('data:')) {
          const thumb = img.thumbnail || (await createImageThumbnailDataUrl(img.data, 360));
          const uri = await offloadHeavyMediaDataUrl(img.data, `img_${img.id}`);
          nextImg = {
            ...img,
            data: uri,
            thumbnail: thumb || img.thumbnail,
          };
        }
        safeImages.push(nextImg);
      }

      nextLib[projName] = {
        ...proj,
        audios: safeAudios,
        videos: safeVideos,
        images: safeImages,
      };
    }
    return nextLib;
  };

  const compactLibraryForCloudSync = (lib: Record<string, ProjectData>): Record<string, ProjectData> => {
    const compacted: Record<string, ProjectData> = {};
    let runningChars = 0;
    const MAX_CLOUD_CHARS = 700_000;

    for (const [projName, proj] of Object.entries(lib)) {
      const safeAudios = (proj.audios || []).map((a) => {
        const len = a.data?.length || 0;
        if (a.data?.startsWith('idb://')) {
          return { ...a, data: '__LOCAL_ONLY__' };
        }
        if (len <= 60_000 && runningChars + len < MAX_CLOUD_CHARS) {
          runningChars += len;
          return a;
        }
        return { ...a, data: '__LOCAL_ONLY__' };
      });
      const safeVideos = (proj.videos || []).map((v) => {
        const len = v.data?.length || 0;
        if (v.data?.startsWith('idb://')) {
          return { ...v, data: '__LOCAL_ONLY__' };
        }
        if (len <= 60_000 && runningChars + len < MAX_CLOUD_CHARS) {
          runningChars += len;
          return v;
        }
        return { ...v, data: '__LOCAL_ONLY__' };
      });
      const safeImages = (proj.images || []).map((img) => {
        const thumb = img.thumbnail && img.thumbnail.length <= 28_000 ? img.thumbnail : undefined;
        if (img.data?.startsWith('idb://')) {
          return { ...img, data: '__LOCAL_ONLY__', thumbnail: thumb };
        }
        const len = img.data?.length || 0;
        if (len <= 50_000 && runningChars + len < MAX_CLOUD_CHARS) {
          runningChars += len;
          return img;
        }
        return { ...img, data: '__LOCAL_ONLY__', thumbnail: thumb };
      });
      compacted[projName] = {
        ...proj,
        audios: safeAudios,
        videos: safeVideos,
        images: safeImages,
      };
    }
    return compacted;
  };

  const saveLibraryToStorage = async (lib: Record<string, ProjectData>) => {
    setLibrary(lib);
    const normalizedLib = await offloadLibraryHeavyBlobs(lib).catch(() => lib);
    setLibrary(normalizedLib);

    // 1. Save immediately to LocalStorage and IndexedDB (Primary Offline-First Persistence)
    try {
      localStorage.setItem('voxart_library', JSON.stringify(normalizedLib));
    } catch (e: any) {
      console.warn("Storage quota exceeded:", e);
      if (!hasWarnedLocalQuotaRef.current) {
        hasWarnedLocalQuotaRef.current = true;
        showToast("Stockage local saturé. Sauvegarde IndexedDB prioritaire active.", "info");
      }
    }

    await saveProjectOffline({ id: 'main_library', library: normalizedLib }).catch(() => {});

    // 2. Sync to Firebase Cloud Firestore only for verified admin, keeping doc well under 1MB limit
    if (isCloudOnline() && isAdminUser(auth.currentUser)) {
      try {
        const docRef = doc(db, 'vox_library', 'main_library');
        const cloudSafeLib = compactLibraryForCloudSync(normalizedLib);
        await setDoc(docRef, { library: cloudSafeLib, updatedAt: new Date().toISOString() });
      } catch (e) {
        console.warn("Cloud sync save deferred (offline mode):", e);
      }
    }
  };

  const handleDomainChange = (newDomain: string) => {
    setDomain(newDomain);
    const available = stylesMap[newDomain] || stylesMap.art;
    setStyle(available[0].val);
  };

  const fetchWithExponentialBackoff = async (url: string, options: RequestInit, maxRetries = 3, explicitKey?: string): Promise<Response> => {
    let delay = 2000;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await authFetch(url, options, explicitKey);
        if (response.status === 429 && attempt < maxRetries) {
          setStatusMsg(`Quota atteint. Tentative ${attempt}/${maxRetries} dans ${delay / 1000}s (backoff exponentiel)...`);
          setRetryCountdown(Math.floor(delay / 1000));
          await new Promise(r => setTimeout(r, delay));
          delay *= 2;
          continue;
        }
        return response;
      } catch (e) {
        if (attempt === maxRetries) throw e;
        await new Promise(r => setTimeout(r, delay));
        delay *= 2;
      }
    }
    return authFetch(url, options, explicitKey);
  };

  const generateTTS = async (textToRead: string, isTest = false) => {
    // Sanitize text: strip markdown asterisks (*, **), bullet points, and code formatting so the voice never speaks them
    const sanitizedText = cleanTextForSpeech(textToRead);
    if (!sanitizedText.trim()) {
      showToast("Veuillez saisir un texte à convertir.", "info");
      return;
    }

    if (isTest) {
      setIsTesting(true);
    } else {
      setIsGenerating(true);
      setStatusMsg("Génération de l'aperçu audio (Studio RidiaLArt-Vision)...");
      setIsQuotaError(false);
      setRetryCountdown(0);
    }

    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    const resolvedVoice = resolveVoicePayloadForTTS(voiceName, customVoices, model, gender, style);
    const effectivePlaybackPitch = resolvedVoice.pitchOverride ?? voicePitch;
    try {
      const response = await fetchWithExponentialBackoff('/api/tts', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: sanitizedText,
          voiceName: resolvedVoice.voiceName,
          model: resolvedVoice.model,
          language,
          gender: resolvedVoice.gender,
          style: resolvedVoice.style,
          customVoiceStyle: resolvedVoice.customVoiceStyle,
          apiKey: effectiveKey
        })
      }, 3, effectiveKey);

      const data = await safeJsonResponse<any>(response, 'du moteur vocal');
      if (data.fallback || data.isKeyError || !response.ok) {
        console.warn("Gemini TTS fallback:", data.message || data.error);
        const hasBrowserSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window && !!window.speechSynthesis;
        if (hasBrowserSpeech) {
          handleBrowserSpeechFallback(textToRead);
          setStatusMsg("Lecture vocale via la synthèse du navigateur active. Configurez votre clé API Gemini dans les Paramètres pour les voix HD.");
        } else {
          showToast(data.message || "Connexion requise ou clé API Gemini à configurer dans les Réglages pour les voix HD.", "warning");
          setStatusMsg("⚠️ Voix HD indisponibles sans connexion active ou clé API Gemini.");
        }
        return;
      }

      if (!data.audio) {
        const hasBrowserSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window && !!window.speechSynthesis;
        if (hasBrowserSpeech) {
          handleBrowserSpeechFallback(textToRead);
          setStatusMsg("Lecture vocale via la synthèse du navigateur active.");
        } else {
          showToast("Aucun flux audio reçu du serveur. Vérifiez votre connexion Internet.", "warning");
          setStatusMsg("⚠️ Flux audio introuvable. Vérifiez votre connexion.");
        }
        return;
      }

      const base64Audio = data.audio;
      const binary = atob(base64Audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const isRiffWav = bytes.length >= 4 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
      const blob = new Blob([bytes], { type: isRiffWav ? 'audio/wav' : 'audio/mp3' });
      const audioUrl = URL.createObjectURL(blob);

      if (isTest) {
        setTestAudioUrl(audioUrl);
        if (testAudioRef.current) {
          testAudioRef.current.src = audioUrl;
          testAudioRef.current.playbackRate = effectivePlaybackPitch;
          testAudioRef.current.play().catch(() => {});
        }
      } else {
        setCurrentAudioBlob(blob);
        setCurrentAudioUrl(audioUrl);
        setShowSaveSection(true);
        setStatusMsg(
          resolvedVoice.activeCustomProfile
            ? `Aperçu généré avec votre voix "${resolvedVoice.activeCustomProfile.name}" !`
            : "Aperçu généré avec succès ! Écoutez ou ajustez les curseurs ci-dessous :"
        );

        const audioEl = new Audio(audioUrl);
        audioEl.onloadedmetadata = () => {
          const dur = audioEl.duration || 10;
          setAudioDuration(dur);
          setStartTime(0);
          setEndTime(dur);
        };

        if (audioRef.current) {
          audioRef.current.src = audioUrl;
          audioRef.current.playbackRate = effectivePlaybackPitch;
          audioRef.current.play().catch(() => {});
        }

        const projects = Object.keys(library);
        if (projects.length > 0 && !selectedProject) {
          setSelectedProject(projects[0]);
        } else if (projects.length === 0) {
          setSelectedProject('__NEW__');
          setNewProjectName('Mon Projet 1');
        }
      }
    } catch (err: any) {
      console.warn("TTS generation warning:", err);
      const hasBrowserSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window && !!window.speechSynthesis;
      const isDeviceOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      if (isDeviceOffline) {
        showToast("Mode hors-ligne : La synthèse vocale IA Gemini HD nécessite une connexion Internet active.", "warning");
        setStatusMsg("⚠️ Connexion Internet requise : Votre appareil est actuellement hors-ligne.");
      } else if (hasBrowserSpeech) {
        handleBrowserSpeechFallback(textToRead);
        const msg = err.message || "";
        if (msg.includes("Quota") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
          setIsQuotaError(true);
          setRetryCountdown(30);
          setStatusMsg("⚠️ Quota Gemini temporairement atteint. Lecture de secours du navigateur active.");
        } else {
          setStatusMsg("Lecture vocale de secours (navigateur) active.");
        }
      } else {
        showToast("Connexion Internet requise : La synthèse vocale haute définition s'exécute sur le serveur cloud (l'APK ne dispose pas de moteur vocal local).", "error");
        setStatusMsg("⚠️ Connexion requise : Impossible de contacter le serveur de voix Gemini.");
      }
    } finally {
      setIsGenerating(false);
      setIsTesting(false);
    }
  };

  const handleBrowserSpeechFallback = (customText?: string) => {
    const raw = customText || text || "";
    // Clean asterisks and markdown tokens so browser speech doesn't pronounce "astérisque astérisque"
    const textToSpeak = cleanTextForSpeech(raw);
    if (!textToSpeak) return;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(textToSpeak);
        utterance.lang = language === 'Wolof' ? 'fr-FR' : (language === 'Anglais' ? 'en-US' : 'fr-FR');
        utterance.rate = Math.max(0.7, Math.min(1.4, voicePitch || 1.0));
        window.speechSynthesis.speak(utterance);
        setStatusMsg("Lecture de secours via la synthèse vocale du navigateur en cours...");
      } catch (e) {
        showToast("Erreur lors de la lecture vocale de secours.", "error");
        setStatusMsg("Échec de la lecture vocale locale.");
      }
    } else {
      showToast("La synthèse vocale locale n'est pas disponible dans cet environnement APK. Une connexion Internet active est nécessaire pour les voix Gemini HD.", "warning");
      setStatusMsg("⚠️ Connexion requise pour la synthèse vocale HD (moteur local indisponible dans l'APK).");
    }
  };

  const handlePreview = () => {
    if (!text.trim()) {
      showToast("Veuillez saisir un texte à convertir.", "info");
      return;
    }
    generateTTS(text, false);
  };

  const handleSaveTextDraft = useCallback(() => {
    try {
      localStorage.setItem('voxart_autosave_text', text);
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      localStorage.setItem('voxart_autosave_time', timeStr);
      setLastAutoSaveTime(timeStr);
      showToast('Brouillon texte sauvegardé localement (Ctrl+S).', 'success');
    } catch {
      showToast('Impossible de sauvegarder le brouillon localement.', 'error');
    }
  }, [text]);

  const handleToggleGlobalPlayback = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !currentAudioUrl) return;
    if (audioEl.paused) {
      audioEl.play().catch(() => {});
    } else {
      audioEl.pause();
    }
  }, [currentAudioUrl]);

  const shortcutsRef = useRef({
    handlePreview: () => {},
    handleSaveTextDraft: () => {},
    handleToggleGlobalPlayback: () => {},
  });

  shortcutsRef.current = {
    handlePreview,
    handleSaveTextDraft,
    handleToggleGlobalPlayback,
  };

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isEditable =
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        Boolean(target?.isContentEditable);

      // Ctrl/Cmd + Enter -> Trigger vocal generation
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        shortcutsRef.current.handlePreview();
        return;
      }

      // Ctrl/Cmd + S -> Save current text draft to localStorage
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        shortcutsRef.current.handleSaveTextDraft();
        return;
      }

      // Space -> Play/Pause audio player when not typing in an input/textarea/button
      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (isEditable || tagName === 'button' || tagName === 'a') return;
        if (audioRef.current && audioRef.current.src) {
          e.preventDefault();
          shortcutsRef.current.handleToggleGlobalPlayback();
        }
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  const handleTestVoice = () => {
    generateTTS("Ceci est un test de la voix sélectionnée pour votre projet.", true);
  };

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  };

  const getTrimmedAudioBlob = async (): Promise<Blob> => {
    if (!currentAudioBlob) return new Blob();
    if (startTime <= 0 && endTime >= audioDuration - 0.1 && fadeInDuration === 0 && fadeOutDuration === 0) {
      return currentAudioBlob;
    }

    try {
      const arrayBuffer = await currentAudioBlob.arrayBuffer();
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);

      const sampleRate = decodedBuffer.sampleRate;
      const effectiveStart = Math.max(0, startTime);
      const effectiveEnd = Math.min(audioDuration || decodedBuffer.duration, endTime > 0 ? endTime : decodedBuffer.duration);
      const startSample = Math.floor(effectiveStart * sampleRate);
      const endSample = Math.min(Math.floor(effectiveEnd * sampleRate), decodedBuffer.length);
      const frameCount = Math.max(1, endSample - startSample);

      const offlineCtx = new OfflineAudioContext(decodedBuffer.numberOfChannels, frameCount, sampleRate);
      const source = offlineCtx.createBufferSource();
      source.buffer = decodedBuffer;

      const gainNode = offlineCtx.createGain();
      source.connect(gainNode);
      gainNode.connect(offlineCtx.destination);

      const totalDuration = effectiveEnd - effectiveStart;
      gainNode.gain.setValueAtTime(0, 0);

      // Fade In
      if (fadeInDuration > 0) {
        gainNode.gain.linearRampToValueAtTime(1, Math.min(fadeInDuration, totalDuration / 2));
      } else {
        gainNode.gain.setValueAtTime(1, 0);
      }

      // Fade Out
      if (fadeOutDuration > 0) {
        const fadeOutStart = Math.max(totalDuration - fadeOutDuration, totalDuration / 2);
        gainNode.gain.setValueAtTime(1, fadeOutStart);
        gainNode.gain.linearRampToValueAtTime(0, totalDuration);
      }

      source.start(0, effectiveStart, totalDuration);

      const renderedBuffer = await offlineCtx.startRendering();
      return audioBufferToWavBlob(renderedBuffer);
    } catch (e) {
      console.error("Trimming/Fade error:", e);
      return currentAudioBlob;
    }
  };

  const audioBufferToWavBlob = (buffer: AudioBuffer): Blob => {
    const numOfChan = buffer.numberOfChannels;
    const length = buffer.length * numOfChan * 2 + 44;
    const out = new DataView(new ArrayBuffer(length));
    let channels = [];
    let sampleRate = buffer.sampleRate;
    let pos = 0;

    function writeString(str: string) {
      for (let i = 0; i < str.length; i++) {
        out.setUint8(pos++, str.charCodeAt(i));
      }
    }

    function setUint16(data: number) {
      out.setUint16(pos, data, true);
      pos += 2;
    }

    function setUint32(data: number) {
      out.setUint32(pos, data, true);
      pos += 4;
    }

    writeString('RIFF');
    setUint32(length - 8);
    writeString('WAVE');
    writeString('fmt ');
    setUint32(16);
    setUint16(1);
    setUint16(numOfChan);
    setUint32(sampleRate);
    setUint32(sampleRate * 2 * numOfChan);
    setUint16(numOfChan * 2);
    setUint16(16);
    writeString('data');
    setUint32(length - pos - 4);

    for (let i = 0; i < buffer.numberOfChannels; i++) {
      channels.push(buffer.getChannelData(i));
    }

    let offset = 0;
    while (offset < buffer.length) {
      for (let i = 0; i < numOfChan; i++) {
        let sample = Math.max(-1, Math.min(1, channels[i][offset]));
        sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
        out.setInt16(pos, sample, true);
        pos += 2;
      }
      offset++;
    }

    return new Blob([out.buffer], { type: 'audio/wav' });
  };

  const renderMixedAudioBlob = async (
    voiceBlob: Blob,
    backingTrackUrl: string | null,
    voiceVol: number,
    backingVol: number,
    pitchRate: number = 1.0,
    useCrossfade: boolean = true,
    crossfadeDur: number = 1.5,
    loopBacking: boolean = true,
    useLoopCrossfade: boolean = false,
    loopCrossfadeDur: number = 1.5
  ): Promise<Blob> => {
    const voiceArrayBuffer = await voiceBlob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx();
    const decodedVoice = await ctx.decodeAudioData(voiceArrayBuffer);

    let decodedBacking: AudioBuffer | null = null;
    if (backingTrackUrl) {
      try {
        const { buffer: backingArrayBuf } = await readSourceUrlToArrayBuffer(backingTrackUrl);
        decodedBacking = await ctx.decodeAudioData(backingArrayBuf);
      } catch (e) {
        console.warn("Could not load backing track for mix:", e);
      }
    }

    const sampleRate = decodedVoice.sampleRate;
    const effectivePitch = Math.max(0.5, Math.min(2.0, pitchRate || 1.0));
    const adjustedVoiceDuration = decodedVoice.duration / effectivePitch;

    // If no backing track is selected, render trimmed voice cleanly
    if (!decodedBacking) {
      const frameCount = Math.ceil(adjustedVoiceDuration * sampleRate);
      const offlineCtx = new OfflineAudioContext(decodedVoice.numberOfChannels, frameCount, sampleRate);
      const voiceSource = offlineCtx.createBufferSource();
      voiceSource.buffer = decodedVoice;
      voiceSource.playbackRate.value = effectivePitch;
      const voiceGain = offlineCtx.createGain();
      voiceGain.gain.setValueAtTime(voiceVol, 0);
      voiceSource.connect(voiceGain);
      voiceGain.connect(offlineCtx.destination);
      voiceSource.start(0);
      const renderedBuffer = await offlineCtx.startRendering();
      return audioBufferToWavBlob(renderedBuffer);
    }

    // Crossfade calculation:
    // With crossfade: add a smooth tail so the music fades out naturally after voice ends
    const safeFadeDuration = useCrossfade ? Math.max(0.3, Math.min(4.0, crossfadeDur)) : 0.05;
    const tailDuration = useCrossfade ? safeFadeDuration : 0.05;
    const totalDuration = adjustedVoiceDuration + tailDuration;
    const frameCount = Math.ceil(totalDuration * sampleRate);

    const offlineCtx = new OfflineAudioContext(2, frameCount, sampleRate);

    // 1. Voice setup with Broadcast Vocal EQ & subtle anti-click micro-fades
    const voiceSource = offlineCtx.createBufferSource();
    voiceSource.buffer = decodedVoice;
    voiceSource.playbackRate.value = effectivePitch;
    const voiceGain = offlineCtx.createGain();

    if (useCrossfade) {
      const voiceFadeInTime = Math.min(0.04, adjustedVoiceDuration * 0.05);
      voiceGain.gain.setValueAtTime(0, 0);
      voiceGain.gain.linearRampToValueAtTime(voiceVol, voiceFadeInTime);

      const voiceFadeOutStart = Math.max(voiceFadeInTime, adjustedVoiceDuration - 0.06);
      voiceGain.gain.setValueAtTime(voiceVol, voiceFadeOutStart);
      voiceGain.gain.linearRampToValueAtTime(0, adjustedVoiceDuration);
    } else {
      voiceGain.gain.setValueAtTime(voiceVol, 0);
    }

    const eq = createBroadcastEQChain(offlineCtx);
    voiceSource.connect(voiceGain);
    voiceGain.connect(eq.input);
    eq.output.connect(offlineCtx.destination);
    voiceSource.start(0);

    // 2. Backing track setup with Automated Crossfade & Sidechain Ducking
    const backingGain = offlineCtx.createGain();

    // Professional ducking level: sitting -12dB under speech for maximum voice intelligibility
    const duckedVol = backingVol * 0.28;

    if (useCrossfade) {
      // Intro Crossfade: gentle fade-in ramp up to ducked speech volume
      const introFade = Math.min(safeFadeDuration * 0.8, 1.2);
      backingGain.gain.setValueAtTime(0, 0);
      backingGain.gain.linearRampToValueAtTime(duckedVol, introFade);

      // Sustain ducked volume during speech, then swell up to full backing volume at voice end
      const voiceEndBeforeTail = Math.max(introFade, adjustedVoiceDuration - 0.25);
      backingGain.gain.setValueAtTime(duckedVol, voiceEndBeforeTail);
      backingGain.gain.linearRampToValueAtTime(backingVol, adjustedVoiceDuration);

      // Outro Crossfade: smooth decay to 0 over the tailDuration after speech ends
      backingGain.gain.linearRampToValueAtTime(0, totalDuration);
    } else {
      backingGain.gain.setValueAtTime(duckedVol, 0);
      backingGain.gain.setValueAtTime(duckedVol, Math.max(0, adjustedVoiceDuration - 0.25));
      backingGain.gain.linearRampToValueAtTime(backingVol, adjustedVoiceDuration);
      backingGain.gain.linearRampToValueAtTime(0, totalDuration);
    }

    if (loopBacking) {
      if (useLoopCrossfade && loopCrossfadeDur > 0 && decodedBacking.duration > loopCrossfadeDur * 1.5 && decodedBacking.duration < totalDuration) {
        // High-fidelity seamless crossfaded loop sequence
        const cycleStep = decodedBacking.duration - loopCrossfadeDur;
        let t = 0;
        while (t < totalDuration) {
          const iterSource = offlineCtx.createBufferSource();
          iterSource.buffer = decodedBacking;
          const iterGain = offlineCtx.createGain();

          const iterStart = t;
          const iterEnd = Math.min(totalDuration, iterStart + decodedBacking.duration);

          if (t > 0) {
            // Fade-in at loop boundary
            iterGain.gain.setValueAtTime(0, iterStart);
            iterGain.gain.linearRampToValueAtTime(1.0, iterStart + loopCrossfadeDur);
          } else {
            iterGain.gain.setValueAtTime(1.0, 0);
          }

          if (iterEnd < totalDuration) {
            // Fade-out at loop boundary
            const fadeOutStart = Math.max(iterStart + loopCrossfadeDur, iterEnd - loopCrossfadeDur);
            iterGain.gain.setValueAtTime(1.0, fadeOutStart);
            iterGain.gain.linearRampToValueAtTime(0, iterEnd);
          }

          iterSource.connect(iterGain);
          iterGain.connect(backingGain);
          iterSource.start(iterStart);
          iterSource.stop(iterEnd);

          t += cycleStep;
        }
      } else {
        const backingSource = offlineCtx.createBufferSource();
        backingSource.buffer = decodedBacking;
        backingSource.loop = true;
        backingSource.connect(backingGain);
        backingSource.start(0);
        backingSource.stop(totalDuration);
      }
    } else {
      // One-shot: plays once and stops at its natural duration
      const backingSource = offlineCtx.createBufferSource();
      backingSource.buffer = decodedBacking;
      backingSource.loop = false;
      backingSource.connect(backingGain);
      backingSource.start(0);
      backingSource.stop(Math.min(totalDuration, decodedBacking.duration));
    }

    backingGain.connect(offlineCtx.destination);

    const renderedBuffer = await offlineCtx.startRendering();
    return audioBufferToWavBlob(renderedBuffer);
  };

  // Instant live zero-latency mixing: plays voice and backing track simultaneously in perfect sync
  const handlePreviewMix = () => {
    if (!currentAudioUrl) {
      showToast("Veuillez d'abord générer ou écouter une voix avant de mixer.", "error");
      return;
    }

    // Toggle live mix if already playing
    if (isLiveMixPlaying) {
      if (audioRef.current) audioRef.current.pause();
      if (backingAudioRef.current) backingAudioRef.current.pause();
      setIsLiveMixPlaying(false);
      setIsAudioPlaying(false);
      setIsBackingTrackPlaying(false);
      showToast("Mix en pause.", "info");
      return;
    }

    try {
      // 1. Play Voice element immediately
      if (audioRef.current) {
        audioRef.current.currentTime = startTime || 0;
        audioRef.current.playbackRate = voicePitch;
        const safeVoiceVol = Math.max(0, Math.min(1, voiceVolume));
        audioRef.current.volume = safeVoiceVol;
        audioRef.current.play().catch(e => console.warn("Voice play error:", e));
        setIsAudioPlaying(true);
      }

      // 2. Play Backing element synchronously
      if (backingAudioRef.current && activeBackingTrack) {
        backingAudioRef.current.currentTime = 0;
        const safeBackingVol = Math.max(0, Math.min(1, backingVolume));
        backingAudioRef.current.volume = safeBackingVol;
        backingAudioRef.current.play().catch(e => console.warn("Backing play error:", e));
        setIsBackingTrackPlaying(true);
      }

      setIsLiveMixPlaying(true);
      showToast("⚡ Mix Voix + Fond lancé instantanément en temps réel !", "success");
    } catch (e) {
      console.warn("Instant live mix error:", e);
    }
  };

  const handleTogglePreviewPlay = () => {
    if (!previewAudioRef.current || !previewMixUrl) return;
    if (previewAudioRef.current.paused) {
      previewAudioRef.current.play().catch(e => console.warn("Play error:", e));
      setIsPreviewPlaying(true);
    } else {
      previewAudioRef.current.pause();
      setIsPreviewPlaying(false);
    }
  };

  const handleStopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setIsPreviewPlaying(false);
  };

  const handleClosePreview = () => {
    handleStopPreview();
    if (previewMixUrl) {
      URL.revokeObjectURL(previewMixUrl);
    }
    setPreviewMixUrl(null);
  };

  const handleMixAndRecordFinal = async () => {
    if (!currentAudioBlob) {
      showToast("Veuillez d'abord générer ou importer un fichier vocal.", "error");
      return;
    }

    handleStopPreview();

    setIsMixingFinal(true);
    setStatusMsg(`Mixage ${enableCrossfade ? `avec Crossfade (${crossfadeDuration.toFixed(1)}s)` : ''} et enregistrement en cours...`);
    try {
      const mixedBlob = await renderMixedAudioBlob(
        currentAudioBlob,
        activeBackingTrack ? activeBackingTrack.url : null,
        voiceVolume,
        backingVolume,
        voicePitch,
        enableCrossfade,
        crossfadeDuration,
        backingLoopEnabled,
        enableLoopCrossfade,
        loopCrossfadeDuration
      );
      const mixedUrl = URL.createObjectURL(mixedBlob);

      setCurrentAudioBlob(mixedBlob);
      setCurrentAudioUrl(mixedUrl);
      if (audioRef.current) {
        audioRef.current.src = mixedUrl;
      }

      const audioEl = new Audio(mixedUrl);
      audioEl.onloadedmetadata = () => {
        const dur = audioEl.duration || 10;
        setAudioDuration(dur);
        setStartTime(0);
        setEndTime(dur);
      };

      showToast(
        enableCrossfade
          ? `Mix final réussi avec Crossfade automatique (${crossfadeDuration.toFixed(1)}s) !`
          : "Mix final (Voix + Fond) enregistré avec succès !",
        "success"
      );
      setStatusMsg("Mix final prêt !");
    } catch (err) {
      console.error("Mix error:", err);
      showToast("Erreur lors du mixage audio.", "error");
    } finally {
      setIsMixingFinal(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!currentAudioBlob && !text.trim()) {
      showToast("Rien à enregistrer. Saisissez du texte ou générez un audio.", "error");
      return;
    }
    
    let targetProj = selectedProject;
    if (targetProj === '__NEW__' || !targetProj) {
      targetProj = newProjectName.trim();
      if (!targetProj) {
        showToast("Veuillez saisir un nom pour le nouveau projet.", "error");
        return;
      }
    }

    const itemName = saveTitle.trim() || 'Piste_01';
    const formattedTextContent = `[Studio: VoxArt - Studio RidiaLArt-Vision]\n[Empreinte / Produit par: Studio RidiaLArt-Vision]\n[Date: ${new Date().toISOString().split('T')[0]}]\n----------------------------------------\n\n` + text;

    const updatedLib = { ...library };
    if (!updatedLib[targetProj]) {
      updatedLib[targetProj] = { audios: [], texts: [] };
    }

    if (currentAudioBlob) {
      const trimmedBlob = await getTrimmedAudioBlob();
      const base64Audio = await blobToBase64(trimmedBlob);
      updatedLib[targetProj].audios.push({
        id: Date.now(),
        name: itemName,
        data: base64Audio
      });
    }

    if (text.trim()) {
      updatedLib[targetProj].texts.push({
        id: Date.now() + 1,
        name: `${itemName}_script`,
        content: formattedTextContent
      });
    }

    saveLibraryToStorage(updatedLib);
    setSelectedProject(targetProj);
    setNewProjectName('');
    showToast(`Enregistré avec succès dans le projet "${targetProj}" (Studio RidiaLArt-Vision) !`, "success");
    setShowSaveSection(false);
    setCurrentView('library');
  };

  const handleDownloadAudioFile = async (format: 'mp3' | 'wav') => {
    try {
      const blob = await getTrimmedAudioBlob();
      const displayTitle = saveTitle.trim() || 'VoxArt Audio';
      const fileName = displayTitle.replace(/[^a-z0-9_-]/gi, '_') || 'VoxArt_Audio';
      const targetName = `${fileName}.${format === 'mp3' ? 'mp3' : 'wav'}`;
      const resolvedProj = selectedProject && selectedProject !== '__NEW__' ? selectedProject : (newProjectName.trim() || 'VoxArt Vocal Studio');
      const customVoiceMatch = isCustomVoiceId(voiceName)
        ? customVoices.find((v) => v.id === extractCustomVoiceId(voiceName))
        : undefined;
      const artistLabel = customVoiceMatch ? `${customVoiceMatch.name} · VoxArt` : `${voiceName} · VoxArt`;
      const includeRichDetails = getIncludeRichProjectId3Preference();
      const catLabel = style || domain || 'Voix Off & Studio';
      await triggerSafeDownload(blob, targetName, {
        convertToMp3: format === 'mp3',
        metadata: {
          title: displayTitle,
          artist: artistLabel,
          album: resolvedProj,
          genre: catLabel,
          artworkCategory: catLabel,
          creationDate: new Date().toISOString(),
          authorBio: includeRichDetails ? getAuthorBioForId3() : undefined,
          includeAuthorDetails: includeRichDetails,
          tags: ['VoxArt', style, language, resolvedProj].filter(Boolean),
        },
      });
      showToast(`Audio téléchargé avec succès en .${format.toUpperCase()} !`, "success");

      // Save blob into offline IndexedDB storage in background
      saveAudioBlob(`audio_${Date.now()}_${fileName}`, blob, { title: fileName, format }).catch(() => {});
    } catch (e) {
      console.error("Download error:", e);
      showToast("Erreur lors du téléchargement de l'audio.", "error");
    }
  };

  const handleDownloadStudioPackZip = async () => {
    try {
      showToast("Génération du Pack Studio Multipiste...", "info");
      const zip = new JSZip();
      const displayTitle = saveTitle.trim() || 'VoxArt Studio Pack';
      const fileName = displayTitle.replace(/[^a-z0-9_-]/gi, '_') || 'VoxArt_Studio_Pack';
      const folder = zip.folder(fileName) || zip;

      // 1. Voice Blob (universal MP3 when encodable)
      const voiceBlob = await getTrimmedAudioBlob();
      const includeRichPack = getIncludeRichProjectId3Preference();
      const packBio = includeRichPack ? getAuthorBioForId3() : undefined;
      const packCat = style || domain || 'Voix Off & Studio';
      const packDate = new Date().toISOString();
      try {
        const voiceMp3 = await transcodeAudioBlobToMp3(voiceBlob, `01_Voix_Acapella_${fileName}.mp3`, {
          title: `${displayTitle} (Voix Acapella)`,
          artist: `${voiceName} · VoxArt`,
          album: displayTitle,
          genre: packCat,
          artworkCategory: packCat,
          creationDate: packDate,
          authorBio: packBio,
          includeAuthorDetails: includeRichPack,
          tags: ['VoxArt', 'Voix Acapella', style].filter(Boolean),
        });
        folder.file(`01_Voix_Acapella_${fileName}.mp3`, voiceMp3);
      } catch {
        folder.file(`01_Voix_Acapella_${fileName}.wav`, voiceBlob);
      }

      // 2. Mix with Ducking if backing track active
      if (activeBackingTrack && activeBackingTrack.url) {
        try {
          const mixBlob = await renderMixedAudioBlob(
            voiceBlob,
            activeBackingTrack.url,
            voiceVolume,
            backingVolume,
            voicePitch,
            enableCrossfade,
            crossfadeDuration,
            backingLoopEnabled,
            enableLoopCrossfade,
            loopCrossfadeDuration
          );
          try {
            const mixMp3 = await transcodeAudioBlobToMp3(mixBlob, `02_Mix_Master_Ducked_${fileName}.mp3`, {
              title: `${displayTitle} (Mix Master)`,
              artist: `${voiceName} · VoxArt`,
              album: displayTitle,
              genre: style || 'Voix Off & Studio',
              tags: ['VoxArt', 'Mix Master', style].filter(Boolean),
            });
            folder.file(`02_Mix_Master_Ducked_${fileName}.mp3`, mixMp3);
          } catch {
            folder.file(`02_Mix_Master_Ducked_${fileName}.wav`, mixBlob);
          }

          const { buffer: backingBuf, mimeType: backingMime } = await readSourceUrlToArrayBuffer(activeBackingTrack.url);
          const backingBlob = new Blob([backingBuf], { type: backingMime || 'audio/wav' });
          try {
            const backingMp3 = await transcodeAudioBlobToMp3(backingBlob, `03_Fond_Sonore_Isole_${fileName}.mp3`, {
              title: `${displayTitle} (Fond Sonore)`,
              artist: 'VoxArt Studio',
              album: displayTitle,
              genre: 'Instrumental & Fond Sonore',
              tags: ['VoxArt', 'Instrumental'],
            });
            folder.file(`03_Fond_Sonore_Isole_${fileName}.mp3`, backingMp3);
          } catch {
            folder.file(`03_Fond_Sonore_Isole_${fileName}.wav`, backingBlob);
          }
        } catch (e) {
          console.warn("Could not generate mix for zip pack:", e);
        }
      }

      // 3. Subtitles SRT & Script
      if (text) {
        folder.file(`04_Script_${fileName}.txt`, text);
        const srtContent = generateSRT(text);
        folder.file(`05_Sous_Titres_${fileName}.srt`, srtContent);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      await triggerSafeDownload(zipBlob, `${fileName}_Multipiste_Studio.zip`);
      showToast("📦 Pack Studio Multipiste ZIP téléchargé avec succès !", "success");
    } catch (e) {
      console.error("Studio Pack ZIP Export error:", e);
      showToast("Erreur lors de la génération du Pack Studio Multipiste.", "error");
    }
  };

  const handleShareSocial = async (platform: 'whatsapp' | 'twitter' | 'facebook' | 'linkedin' | 'telegram' | 'native') => {
    const shareText = `🎙️ Écoutez cette création audio générée sur VoxArt (Studio RidiaLArt-Vision) : "${saveTitle || 'Piste Vocale'}" ! 🎧✨`;
    const shareUrl = window.location.href;

    if (platform === 'native' && navigator.share) {
      try {
        await navigator.share({
          title: 'VoxArt Audio - Studio RidiaLArt-Vision',
          text: shareText,
          url: shareUrl,
        });
        showToast("Partagé avec succès !", "success");
        return;
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          console.warn("Native share error:", err);
        }
      }
    }

    let url = '';
    switch (platform) {
      case 'whatsapp':
        url = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`;
        break;
      case 'twitter':
        url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
        break;
      case 'facebook':
        url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
        break;
      case 'linkedin':
        url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
        break;
      case 'telegram':
        url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
        break;
      default:
        break;
    }

    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      showToast("Redirection vers la plateforme de partage...", "info");
    } else {
      await copyTextToClipboard(shareText + ' ' + shareUrl);
      showToast("Lien et message copiés dans le presse-papier !", "success");
    }
  };

  const handleSaveAnyToLibrary = (
    project: string,
    category: 'audios' | 'texts' | 'videos' | 'images',
    name: string,
    data: string,
    subCategory?: MediaSubCategory
  ) => {
    const updatedLib = { ...library };
    if (!updatedLib[project]) {
      updatedLib[project] = { audios: [], texts: [], videos: [], images: [] };
    }
    if (!updatedLib[project][category]) {
      updatedLib[project][category] = [];
    }
    const detectedSub: MediaSubCategory | undefined =
      subCategory ||
      (category === 'texts' &&
      /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(data || '')
        ? 'sous_titres'
        : undefined);
    const resolvedSub = inferMediaSubCategory(category, name, detectedSub);
    const id = Date.now() + Math.floor(Math.random() * 1000);
    if (category === 'texts') {
      updatedLib[project].texts.push({
        id,
        name,
        content: data,
        subCategory: resolvedSub,
        createdAt: new Date().toISOString(),
      });
    } else if (category === 'audios') {
      updatedLib[project].audios.push({
        id,
        name,
        data,
        subCategory: resolvedSub,
        createdAt: new Date().toISOString(),
      });
    } else if (category === 'videos') {
      updatedLib[project].videos = updatedLib[project].videos || [];
      updatedLib[project].videos.push({
        id,
        name,
        data,
        subCategory: resolvedSub,
        createdAt: new Date().toISOString(),
      });
    } else if (category === 'images') {
      updatedLib[project].images = updatedLib[project].images || [];
      updatedLib[project].images.push({
        id,
        name,
        data,
        subCategory: resolvedSub,
        createdAt: new Date().toISOString(),
      });
    }
    void saveLibraryToStorage(updatedLib);
    void autoExportLibraryItemIfEnabled(project, category, name, data);
  };

  const handleSaveRhythmToLibrary = (
    _audioBlob: Blob,
    audioDataUrl: string,
    title: string,
    composition: RhythmComposition
  ) => {
    let targetProj = selectedProject;
    if (targetProj === '__NEW__' || !targetProj) {
      targetProj = Object.keys(library)[0] || 'Rythmes_Africains';
    }

    const cleanTitle = title.startsWith('[Rythme]') ? title : `[Rythme] ${title}`;
    const updatedLib = { ...library };
    if (!updatedLib[targetProj]) {
      updatedLib[targetProj] = { audios: [], texts: [] };
    }

    updatedLib[targetProj].audios.push({
      id: Date.now(),
      name: cleanTitle,
      data: audioDataUrl
    });

    const compositionMetadata = `[Composition Polyrythmique RidiaLArt]\n[Titre: ${composition.name}]\n[Tradition: ${composition.tradition}]\n[Signature: ${composition.signature} - ${composition.stepCount} pas]\n[Tempo: ${composition.bpm} BPM]\n[Date: ${new Date().toISOString()}]\n----------------------------------------\n\n` +
      `Instruments: ${composition.tracks.map(t => t.instrumentId).join(', ')}\n` +
      `Effets: Reverb ${composition.effects.reverb.enabled ? 'ON' : 'OFF'} (${composition.effects.reverb.decay}s), Delay ${composition.effects.delay.enabled ? 'ON' : 'OFF'}, Compresseur ${composition.effects.compressor.enabled ? 'ON' : 'OFF'}\n` +
      `Description: ${composition.description || 'Rythme africain composé au Studio RidiaLArt'}`;

    updatedLib[targetProj].texts.push({
      id: Date.now() + 1,
      name: `${cleanTitle}_partition`,
      content: compositionMetadata
    });

    saveLibraryToStorage(updatedLib);

    try {
      const savedComps = JSON.parse(localStorage.getItem('voxart_saved_compositions') || '{}');
      savedComps[cleanTitle] = composition;
      localStorage.setItem('voxart_saved_compositions', JSON.stringify(savedComps));
    } catch (e) {
      console.warn("Storage error", e);
    }

    showToast(`Rythme "${cleanTitle}" enregistré avec succès dans "${targetProj}" !`, "success");
  };

  const handleUseRhythmAsBackingTrack = (_audioBlob: Blob, audioUrl: string, title: string) => {
    setActiveBackingTrack({ url: audioUrl, title });
    setIsBackingTrackPlaying(false);
    showToast(`Boucle de rythme "${title}" chargée comme accompagnement pour le Studio Voix !`, "success");
    if (interfaceMode === 'hub') {
      navigateHash('vocal_single');
    } else {
      setCurrentView('home');
    }
  };

  const exportProjectAsZip = async (
    projectName: string,
    pData: ProjectData,
    options?: {
      exportFormat?: LibraryExportAudioFormat;
      convertWavToM4a?: boolean;
      onProgress?: (msg: string) => void;
    }
  ) => {
    const targetFormat: LibraryExportAudioFormat =
      options?.exportFormat ??
      (options?.convertWavToM4a === true
        ? 'm4a'
        : options?.convertWavToM4a === false
          ? 'wav'
          : getLibraryExportFormatPreference());
    try {
      const zip = new JSZip();
      const folder = zip.folder(projectName) || zip;
      const usedNames = new Set<string>();
      const makeUnique = (candidate: string) => {
        if (!usedNames.has(candidate)) {
          usedNames.add(candidate);
          return candidate;
        }
        const dot = candidate.lastIndexOf('.');
        const base = dot > 0 ? candidate.slice(0, dot) : candidate;
        const ext = dot > 0 ? candidate.slice(dot) : '';
        let counter = 2;
        while (usedNames.has(`${base} (${counter})${ext}`)) counter++;
        const unique = `${base} (${counter})${ext}`;
        usedNames.add(unique);
        return unique;
      };

      const totalAudios = pData.audios.length;
      const audiosFolder = folder.folder('Audios') || folder;
      const textsFolder = folder.folder('Scripts') || folder;
      const videosFolder = folder.folder('Videos') || folder;
      const imagesFolder = folder.folder('Images') || folder;

      for (let i = 0; i < totalAudios; i++) {
        const audio = pData.audios[i];
        const includeRichZip = getIncludeRichProjectId3Preference();
        const artCat = pData.category || audio.subCategory || 'Voix Off & Studio';
        const creationIso = audio.createdAt || pData.createdAt || pData.updatedAt || new Date().toISOString();
        const trackMeta = {
          title: audio.name,
          artist: 'VoxArt Studio',
          album: projectName,
          genre: artCat,
          artworkCategory: artCat,
          creationDate: creationIso,
          authorBio: includeRichZip ? getAuthorBioForId3() : undefined,
          includeAuthorDetails: includeRichZip,
          tags: ['VoxArt', projectName, artCat].filter(Boolean),
        };
        if (targetFormat === 'mp3') {
          options?.onProgress?.(`Encodage MP3 (${i + 1}/${totalAudios}) : ${audio.name}...`);
          try {
            const { blob, filename } = await convertAudioDataUrlToMp3(audio.data, audio.name, trackMeta);
            audiosFolder.file(makeUnique(filename), blob);
            continue;
          } catch (convErr) {
            console.warn(`Fallback WAV dans ZIP pour "${audio.name}":`, convErr);
          }
        } else if (targetFormat === 'm4a') {
          options?.onProgress?.(`Conversion M4A (${i + 1}/${totalAudios}) : ${audio.name}...`);
          try {
            const { blob, filename } = await convertAudioDataUrlToM4a(audio.data, audio.name, trackMeta);
            audiosFolder.file(makeUnique(filename), blob);
            continue;
          } catch (convErr) {
            console.warn(`Fallback WAV dans ZIP pour "${audio.name}":`, convErr);
          }
        }
        try {
          const { buffer, mimeType } = await readSourceUrlToArrayBuffer(audio.data);
          audiosFolder.file(
            makeUnique(getCleanAudioFilename(audio.name, mimeType.includes('mpeg') ? 'mp3' : 'wav')),
            buffer
          );
        } catch {
          const base64Content = audio.data.split(',')[1] || audio.data;
          audiosFolder.file(makeUnique(getCleanAudioFilename(audio.name, 'wav')), base64Content, {
            base64: true,
          });
        }
      }

      for (const txt of pData.texts) {
        const safeTxtName = txt.name.replace(/[\\/:*?"<>|]+/g, '_');
        textsFolder.file(makeUnique(`${safeTxtName}.txt`), txt.content);
        const srt = generateSRT(txt.content);
        textsFolder.file(makeUnique(`${safeTxtName.replace('_script', '')}.srt`), srt);
      }

      for (const vid of pData.videos || []) {
        try {
          const { buffer, mimeType } = await readSourceUrlToArrayBuffer(vid.data);
          const ext = mimeType.includes('webm') ? 'webm' : 'mp4';
          const safeVidName = (vid.name || 'video').replace(/[\\/:*?"<>|]+/g, '_');
          videosFolder.file(makeUnique(`${safeVidName}.${ext}`), buffer);
        } catch (vidErr) {
          console.warn(`Vidéo ignorée dans ZIP (${vid.name}):`, vidErr);
        }
      }

      for (const img of pData.images || []) {
        try {
          const { buffer, mimeType } = await readSourceUrlToArrayBuffer(img.data);
          const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
          const safeImgName = (img.name || 'image').replace(/[\\/:*?"<>|]+/g, '_');
          imagesFolder.file(makeUnique(`${safeImgName}.${ext}`), buffer);
        } catch (imgErr) {
          console.warn(`Photo ignorée dans ZIP (${img.name}):`, imgErr);
        }
      }

      options?.onProgress?.("Compression de l'archive ZIP...");
      const content = await zip.generateAsync({ type: 'blob' });
      await triggerSafeDownload(content, `${projectName.replace(/[^a-z0-9_-]/gi, '_')}_voxart_archive.zip`);
      if (totalAudios > 0) {
        if (targetFormat === 'mp3') {
          showToast("Archive ZIP générée avec audios MP3 universels !", "success");
        } else if (targetFormat === 'm4a') {
          showToast("Archive ZIP générée avec audios convertis en M4A (AAC haute qualité) !", "success");
        }
      }
    } catch (e) {
      console.error("ZIP Export Error:", e);
      showToast("Erreur lors de la création de l'archive ZIP.", "error");
    }
  };

  const exportProjectAsJson = (projectName: string, pData: ProjectData) => {
    const exportObj = {
      version: "1.0",
      studio: "VoxArt - Studio RidiaLArt-Vision",
      projectName,
      projectData: pData,
      exportedAt: new Date().toISOString()
    };
    const jsonStr = JSON.stringify(exportObj, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    void triggerSafeDownload(blob, `${projectName.replace(/[^a-z0-9_-]/gi, '_')}_voxart_share.json`);
  };

  const handleImportProjectJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        
        // Case 1: Full library database backup format ({ "Project1": { audios: [], texts: [] }, ... })
        if (parsed && typeof parsed === 'object' && !parsed.projectName && !parsed.projectData) {
          const keys = Object.keys(parsed);
          if (keys.length > 0 && (parsed[keys[0]]?.audios || parsed[keys[0]]?.texts || typeof parsed[keys[0]] === 'object')) {
            const updated = { ...library, ...parsed };
            saveLibraryToStorage(updated);
            showToast(`Base de bibliothèque importée avec succès (${keys.length} projet(s)) !`, "success");
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
          }
        }

        // Case 2: Single project export format ({ projectName, projectData })
        if (parsed.projectName && parsed.projectData) {
          const updated = { ...library, [parsed.projectName]: parsed.projectData };
          saveLibraryToStorage(updated);
          showToast(`Projet "${parsed.projectName}" importé avec succès dans la bibliothèque VoxArt !`, "success");
        } 
        // Case 3: Raw project data object ({ audios, texts })
        else if (parsed && (parsed.audios || parsed.texts)) {
          const pName = file.name.replace(/\.[^/.]+$/, "").replace(/_voxart.*$/, "") || "Projet Importé";
          const updated = { ...library, [pName]: parsed };
          saveLibraryToStorage(updated);
          showToast(`Projet "${pName}" importé avec succès !`, "success");
        } else {
          showToast("Format de fichier de sauvegarde VoxArt non reconnu.", "error");
        }
      } catch (err) {
        console.error(err);
        showToast("Erreur lors de l'importation du fichier de sauvegarde.", "error");
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const handleCreateLibraryProject = () => {
    const pName = libNewProjectName.trim();
    if (!pName) {
      showToast("Veuillez saisir un nom pour le nouveau projet.", "error");
      return;
    }
    if (library[pName]) {
      showToast("Un projet avec ce nom existe déjà dans la bibliothèque.", "error");
      return;
    }
    const updated = {
      ...library,
      [pName]: { audios: [], texts: [] }
    };
    saveLibraryToStorage(updated);
    setLibNewProjectName('');
    showToast(`Projet "${pName}" créé avec succès !`, "success");
  };

  const renameProject = (oldName: string) => {
    openPromptDialog("Renommer le projet", oldName, (newName) => {
      if (newName && newName.trim() && newName.trim() !== oldName) {
        const trimmed = newName.trim();
        if (library[trimmed]) {
          showToast("Un projet portant ce nom existe déjà.", "error");
          return;
        }
        const updated = { ...library };
        updated[trimmed] = updated[oldName];
        delete updated[oldName];
        saveLibraryToStorage(updated);
        showToast(`Projet renommé en "${trimmed}".`, "success");
      }
    });
  };

  const renameAudioItem = (proj: string, idx: number) => {
    const item = library[proj]?.audios[idx];
    if (!item) return;
    openPromptDialog("Renommer le fichier audio", item.name, (newName) => {
      if (newName && newName.trim()) {
        const updated = { ...library };
        updated[proj].audios[idx].name = newName.trim();
        saveLibraryToStorage(updated);
        showToast("Fichier audio renommé.", "success");
      }
    });
  };

  const renameTextItem = (proj: string, idx: number) => {
    const item = library[proj]?.texts[idx];
    if (!item) return;
    openPromptDialog("Renommer le fichier texte", item.name, (newName) => {
      if (newName && newName.trim()) {
        const updated = { ...library };
        updated[proj].texts[idx].name = newName.trim();
        void saveLibraryToStorage(updated);
        showToast("Fichier texte renommé.", "success");
      }
    });
  };

  const renameImageItem = (proj: string, idx: number) => {
    const item = library[proj]?.images?.[idx];
    if (!item) return;
    openPromptDialog("Renommer la photo", item.name, (newName) => {
      if (newName && newName.trim()) {
        const updated = { ...library };
        if (updated[proj].images) {
          updated[proj].images![idx].name = newName.trim();
          void saveLibraryToStorage(updated);
          showToast("Photo renommée.", "success");
        }
      }
    });
  };

  const shareAudioItem = async (base64Data: string, filename: string) => {
    try {
      const { buffer: arrayBuffer } = await readSourceUrlToArrayBuffer(base64Data);

      let wavBlob: Blob;
      const headerBytes = new Uint8Array(arrayBuffer.slice(0, 12));
      const hasRiff = headerBytes[0] === 0x52 && headerBytes[1] === 0x49 && headerBytes[2] === 0x46 && headerBytes[3] === 0x46 &&
                      headerBytes[8] === 0x57 && headerBytes[9] === 0x41 && headerBytes[10] === 0x56 && headerBytes[11] === 0x45;

      if (hasRiff) {
        wavBlob = new Blob([arrayBuffer], { type: 'audio/wav' });
      } else {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          try {
            const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
            wavBlob = audioBufferToWavBlob(decodedBuffer);
          } finally {
            audioCtx.close().catch(() => {});
          }
        } else {
          wavBlob = new Blob([arrayBuffer], { type: 'audio/wav' });
        }
      }

      const safeName = (filename || 'audio_voxart').trim().replace(/\.[^/.]+$/, "").replace(/[\\/:*?"<>|]+/g, '_');
      const file = new File([wavBlob], `${safeName}.wav`, { type: 'audio/wav' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: safeName,
          text: `VoxArt (Studio RidiaLArt-Vision) - Fichier audio : ${safeName}`
        });
      } else {
        showToast("Le partage direct de fichiers n'est pas pris en charge par votre navigateur. Utilisez le téléchargement ⬇️.", "info");
      }
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string } | null;
      if (
        errorObj?.name === 'AbortError' ||
        errorObj?.message?.toLowerCase().includes('cancel') ||
        errorObj?.message?.toLowerCase().includes('abort')
      ) {
        return;
      }
      console.error(err);
      showToast("Impossible de partager le fichier audio.", "error");
    }
  };

  const shareTextItem = async (textContent: string, filename: string) => {
    try {
      const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
      const file = new File([blob], `${filename}.txt`, { type: 'text/plain' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename,
          text: textContent
        });
      } else if (navigator.share) {
        await navigator.share({ title: filename, text: textContent });
      } else {
        showToast("Partage non supporté sur ce navigateur.", "info");
      }
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string } | null;
      if (
        errorObj?.name === 'AbortError' ||
        errorObj?.message?.toLowerCase().includes('cancel') ||
        errorObj?.message?.toLowerCase().includes('abort')
      ) {
        // User closed/cancelled the share dialog normally; no action needed
        return;
      }
      console.error(err);
      showToast("Impossible de partager le texte.", "error");
    }
  };

  const copyToClipboard = async (str: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch {
      // fallback if clipboard API fails
    }
    try {
      const textArea = document.createElement('textarea');
      textArea.value = str;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      textArea.style.top = '-9999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textArea);
      return success;
    } catch (err) {
      console.error('Fallback copy failed', err);
      return false;
    }
  };

  const handleCopyScript = async (content: string, id: number | string) => {
    // If text contains header separator, copy clean script, else entire text
    const cleanContent = content.includes('----------------------------------------\n\n')
      ? content.split('----------------------------------------\n\n')[1]
      : content;
    await copyToClipboard(cleanContent || content);
    setCopiedScriptId(id);
    setTimeout(() => {
      setCopiedScriptId(null);
    }, 2000);
  };

  const handleUseScriptInStudio = (content: string) => {
    const cleanContent = content.includes('----------------------------------------\n\n')
      ? content.split('----------------------------------------\n\n')[1]
      : content;
    setText(cleanContent || content);
    if (interfaceMode === 'hub') {
      navigateHash('vocal_single');
    } else {
      setCurrentView('home');
    }
  };

  const playTrimmedSelection = async () => {
    if (!currentAudioBlob) return;
    const trimmed = await getTrimmedAudioBlob();
    const url = URL.createObjectURL(trimmed);
    if (audioRef.current) {
      audioRef.current.src = url;
      audioRef.current.play();
    }
  };

  // Batch Processing Helper Functions
  const splitTextIntoBatchQueue = (
    rawText: string, 
    prefix = batchPrefix, 
    delimType = batchDelimiter, 
    customDelim = batchCustomDelimiter
  ) => {
    if (!rawText.trim()) {
      setBatchQueue([]);
      return;
    }

    let chunks: string[] = [];
    if (delimType === 'paragraphs') {
      chunks = rawText.split(/\n\s*\n+/);
    } else if (delimType === 'lines') {
      chunks = rawText.split(/\n+/);
    } else {
      const d = customDelim || '---';
      chunks = rawText.split(d);
    }

    const cleaned = chunks
      .map(c => c.trim())
      .filter(c => c.length > 0);

    const safePrefix = prefix.trim() || 'Clip';
    const newQueue: BatchQueueItem[] = cleaned.map((par, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      return {
        id: `batch-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        name: `${safePrefix}_${num}`,
        text: par,
        status: 'pending'
      };
    });

    setBatchQueue(newQueue);
  };

  const handleImportBatchFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setBatchRawText(content);
        const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
        if (baseName) {
          setBatchTargetProject(`Projet_${baseName}`);
        }
        splitTextIntoBatchQueue(content);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const runBatchQueue = async () => {
    if (batchQueue.length === 0) {
      showToast("Veuillez d'abord découper un texte ou importer un fichier.", "info");
      return;
    }
    const targetProj = batchTargetProject.trim() || 'Projet_Lots';

    setBatchIsRunning(true);
    batchAbortRef.current = false;

    for (let i = 0; i < batchQueue.length; i++) {
      if (batchAbortRef.current) break;
      if (batchQueue[i].status === 'completed') continue;

      setBatchCurrentIndex(i);
      setBatchQueue(prev => prev.map((item, idx) => idx === i ? { ...item, status: 'generating', errorMsg: undefined } : item));

      try {
        const textToRead = cleanTextForSpeech(batchQueue[i].text);
        const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
        const resolvedBatchVoice = resolveVoicePayloadForTTS(voiceName, customVoices, model, gender, style);
        const response = await fetchWithExponentialBackoff('/api/tts', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            text: textToRead,
            voiceName: resolvedBatchVoice.voiceName,
            model: resolvedBatchVoice.model,
            language,
            gender: resolvedBatchVoice.gender,
            style: resolvedBatchVoice.style,
            customVoiceStyle: resolvedBatchVoice.customVoiceStyle,
            apiKey: effectiveKey
          })
        }, 3, effectiveKey);

        const data = await safeJsonResponse<any>(response, 'du moteur vocal');
        if (!response.ok || data.fallback || data.error || !data.audio) {
          throw new Error(data.message || data.error || `Erreur serveur ${response.status}`);
        }

        const base64Audio = data.audio;
        const binary = atob(base64Audio);
        const bytes = new Uint8Array(binary.length);
        for (let b = 0; b < binary.length; b++) bytes[b] = binary.charCodeAt(b);
        const isRiffWav = bytes.length >= 4 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
        const mimeType = isRiffWav ? 'audio/wav' : 'audio/mp3';
        const blob = new Blob([bytes], { type: mimeType });
        const audioUrl = URL.createObjectURL(blob);

        const audioItem: SavedAudioItem = {
          id: Date.now() + i,
          name: batchQueue[i].name,
          data: `data:${mimeType};base64,${base64Audio}`
        };

        const formattedScript = `[Studio: VoxArt - RidiaLArt-Vision]
[Projet: ${targetProj}]
[Clip: ${batchQueue[i].name}]
[Paragraphe ${i + 1}/${batchQueue.length}]
[Date: ${new Date().toLocaleDateString('fr-FR')}]
----------------------------------------

${textToRead}`;

        const textItem: SavedTextItem = {
          id: Date.now() + 1000 + i,
          name: `${batchQueue[i].name}_script`,
          content: formattedScript
        };

        setLibrary(prev => {
          const nextLib = { ...prev };
          if (!nextLib[targetProj]) {
            nextLib[targetProj] = { audios: [], texts: [] };
          }
          nextLib[targetProj].audios.push(audioItem);
          nextLib[targetProj].texts.push(textItem);
          localStorage.setItem('voxart_library', JSON.stringify(nextLib));
          return nextLib;
        });

        setBatchQueue(prev => prev.map((item, idx) => idx === i ? {
          ...item,
          status: 'completed',
          audioBlob: blob,
          audioUrl
        } : item));

        // Polite delay to protect against Gemini quota limits
        if (i < batchQueue.length - 1 && !batchAbortRef.current) {
          for (let cd = 2; cd > 0; cd--) {
            if (batchAbortRef.current) break;
            setBatchDelayCountdown(cd);
            await new Promise(r => setTimeout(r, 1000));
          }
          setBatchDelayCountdown(0);
        }
      } catch (err: any) {
        console.error(`Erreur clip ${i}:`, err);
        setBatchQueue(prev => prev.map((item, idx) => idx === i ? {
          ...item,
          status: 'error',
          errorMsg: err.message || 'Erreur lors de la génération'
        } : item));
        await new Promise(r => setTimeout(r, 2000));
      }
    }

    setBatchIsRunning(false);
    setBatchCurrentIndex(-1);
    setBatchDelayCountdown(0);
    if (!batchAbortRef.current) {
      showToast("Synthèse par lots terminée !", "success");
    }
  };

  const stopBatchQueue = () => {
    batchAbortRef.current = true;
    setBatchIsRunning(false);
    setBatchCurrentIndex(-1);
    setBatchDelayCountdown(0);
  };

  const retrySingleBatchItem = async (index: number) => {
    const targetProj = batchTargetProject.trim() || 'Projet_Lots';
    const item = batchQueue[index];
    if (!item) return;

    setBatchQueue(prev => prev.map((it, idx) => idx === index ? { ...it, status: 'generating', errorMsg: undefined } : it));

    try {
      const sanitizedBatchText = cleanTextForSpeech(item.text);
      const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
      const resolvedRetryVoice = resolveVoicePayloadForTTS(voiceName, customVoices, model, gender, style);
      const response = await fetchWithExponentialBackoff('/api/tts', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: sanitizedBatchText,
          voiceName: resolvedRetryVoice.voiceName,
          model: resolvedRetryVoice.model,
          language,
          gender: resolvedRetryVoice.gender,
          style: resolvedRetryVoice.style,
          customVoiceStyle: resolvedRetryVoice.customVoiceStyle,
          apiKey: effectiveKey
        })
      }, 3, effectiveKey);

      const data = await safeJsonResponse<any>(response, 'du moteur vocal');
      if (!response.ok || data.fallback || data.error || !data.audio) {
        throw new Error(data.message || data.error || `Erreur ${response.status}`);
      }

      const base64Audio = data.audio;
      const binary = atob(base64Audio);
      const bytes = new Uint8Array(binary.length);
      for (let b = 0; b < binary.length; b++) bytes[b] = binary.charCodeAt(b);
      const isRiffWav = bytes.length >= 4 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
      let mimeType = isRiffWav ? 'audio/wav' : 'audio/mp3';
      let blob = new Blob([bytes], { type: mimeType });
      let finalBase64Audio = base64Audio;

      if (batchCompressMp3) {
        try {
          const arrayBuffer = await blob.arrayBuffer();
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          const tempCtx = new AudioCtx();
          const decoded = await tempCtx.decodeAudioData(arrayBuffer);
          const offlineCtx = new OfflineAudioContext(1, Math.floor(decoded.duration * 22050), 22050);
          const source = offlineCtx.createBufferSource();
          source.buffer = decoded;
          source.connect(offlineCtx.destination);
          source.start(0);
          const rendered = await offlineCtx.startRendering();
          blob = audioBufferToWavBlob(rendered);
          mimeType = 'audio/wav';

          const compressedBuffer = await blob.arrayBuffer();
          const compressedBytes = new Uint8Array(compressedBuffer);
          let binaryCompressed = '';
          for (let i = 0; i < compressedBytes.byteLength; i++) {
            binaryCompressed += String.fromCharCode(compressedBytes[i]);
          }
          finalBase64Audio = btoa(binaryCompressed);
        } catch (compErr) {
          console.warn("Compression warning:", compErr);
        }
      }

      const audioUrl = URL.createObjectURL(blob);

      const audioItem: SavedAudioItem = {
        id: Date.now(),
        name: item.name,
        data: `data:${mimeType};base64,${finalBase64Audio}`
      };

      const formattedScript = `[Studio: VoxArt - RidiaLArt-Vision]
[Projet: ${targetProj}]
[Clip: ${item.name}]
[Date: ${new Date().toLocaleDateString('fr-FR')}]
----------------------------------------

${item.text}`;

      const textItem: SavedTextItem = {
        id: Date.now() + 1,
        name: `${item.name}_script`,
        content: formattedScript
      };

      setLibrary(prev => {
        const nextLib = { ...prev };
        if (!nextLib[targetProj]) {
          nextLib[targetProj] = { audios: [], texts: [] };
        }
        nextLib[targetProj].audios.push(audioItem);
        nextLib[targetProj].texts.push(textItem);
        localStorage.setItem('voxart_library', JSON.stringify(nextLib));
        return nextLib;
      });

      setBatchQueue(prev => prev.map((it, idx) => idx === index ? {
        ...it,
        status: 'completed',
        audioBlob: blob,
        audioUrl
      } : it));
    } catch (err: any) {
      setBatchQueue(prev => prev.map((it, idx) => idx === index ? {
        ...it,
        status: 'error',
        errorMsg: err.message || 'Erreur lors de la génération'
      } : it));
    }
  };

  const removeBatchItem = (index: number) => {
    setBatchQueue(prev => prev.filter((_, idx) => idx !== index));
  };

  const updateBatchItemText = (index: number, newText: string) => {
    setBatchQueue(prev => prev.map((it, idx) => idx === index ? { ...it, text: newText } : it));
  };

  const updateBatchItemName = (index: number, newName: string) => {
    setBatchQueue(prev => prev.map((it, idx) => idx === index ? { ...it, name: newName } : it));
  };

  const playSequentialBatch = (startIndex = 0) => {
    const completedItems = batchQueue
      .map((item, idx) => ({ ...item, originalIndex: idx }))
      .filter(item => item.status === 'completed' && item.audioUrl);

    if (completedItems.length === 0) {
      showToast("Aucun clip audio terminé à lire.", "info");
      return;
    }

    const target = completedItems.find(it => it.originalIndex >= startIndex) || completedItems[0];
    if (!target || !target.audioUrl) {
      setBatchSequentialPlayingIndex(null);
      return;
    }

    setBatchSequentialPlayingIndex(target.originalIndex);

    if (batchAudioPlayerRef.current) {
      batchAudioPlayerRef.current.src = target.audioUrl;
      batchAudioPlayerRef.current.onended = () => {
        const nextIndex = target.originalIndex + 1;
        playSequentialBatch(nextIndex);
      };
      batchAudioPlayerRef.current.play();
    }
  };

  const stopSequentialBatch = () => {
    setBatchSequentialPlayingIndex(null);
    if (batchAudioPlayerRef.current) {
      batchAudioPlayerRef.current.pause();
      batchAudioPlayerRef.current.onended = null;
    }
  };

  const genderText = gender.includes('femme') ? 'Femme' : (gender.includes('neutre') ? 'Neutre' : 'Homme');
  const batchCompletedCount = batchQueue.filter(i => i.status === 'completed').length;
  const batchPendingCount = batchQueue.filter(i => i.status === 'pending').length;
  const batchErrorCount = batchQueue.filter(i => i.status === 'error').length;

  const panelAlpha = Math.max(0, Math.min(0.75, appearanceConfig.panelOpacity ?? 0.08));
  const surfaceAlpha = Math.max(0, Number((panelAlpha * 0.65).toFixed(3)));
  const deepAlpha = Math.max(0, Number((panelAlpha * 0.72).toFixed(3)));
  const nestedAlpha = Math.max(0, Number((panelAlpha * 0.42).toFixed(3)));
  const controlAlpha = Math.max(0.06, Math.min(0.45, Number((panelAlpha + 0.12).toFixed(3))));
  const headerAlpha = Math.max(0.04, Math.min(0.55, Number((panelAlpha + 0.1).toFixed(3))));
  const panelBlurPx = Math.max(0, Math.min(20, appearanceConfig.panelBlur ?? 0));
  const blurCss = panelBlurPx > 0 ? `blur(${panelBlurPx}px) saturate(1.22)` : 'none';

  const hideHeaderInFullscreen = isFullscreen;

  return (
    <div
      ref={appContainerRef}
      data-visual-theme={appearanceConfig.visualTheme}
      data-has-wallpaper={activeWallpaperUrl ? 'true' : 'false'}
      style={{
        '--vox-panel-alpha': String(panelAlpha),
        '--vox-surface-alpha': String(surfaceAlpha),
        '--vox-deep-alpha': String(deepAlpha),
        '--vox-nested-alpha': String(nestedAlpha),
        '--vox-control-alpha': String(controlAlpha),
        '--vox-header-alpha': String(headerAlpha),
        '--vox-blur': blurCss,
      } as React.CSSProperties}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-[100dvh] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] overflow-y-auto bg-[#181825] text-[#cdd6f4] flex flex-col font-sans'
          : 'min-h-screen relative pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] bg-[#181825] text-[#cdd6f4] flex flex-col font-sans'
      }
    >
      {activeWallpaperUrl && (
        <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none">
          <img
            src={activeWallpaperUrl}
            alt=""
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{ backgroundColor: `rgba(5, 4, 3, ${appearanceConfig.wallpaperScrim})` }}
          />
        </div>
      )}
      <OfflineIndicator />

      {/* Bouton discret flottant pour quitter le mode plein écran sans en-tête superposé */}
      {isFullscreen && (
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label="Quitter le plein écran"
          title="Quitter le plein écran"
          className="fixed top-[max(0.5rem,env(safe-area-inset-top))] right-3 z-[60] min-h-[36px] px-2.5 py-1 rounded-xl bg-[#181825]/90 hover:bg-[#313244] border border-[#89b4fa]/45 text-[#89b4fa] backdrop-blur-md shadow-lg flex items-center gap-1.5 text-[11px] font-bold cursor-pointer"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Réduire</span>
        </button>
      )}

      {/* Top Bar (totalement masquée en plein écran pour éviter toute superposition) */}
      {interfaceMode === 'hub' ? (
        <header
          aria-hidden={hideHeaderInFullscreen || isHeaderHidden}
          className={
            hideHeaderInFullscreen
              ? 'hidden'
              : `h-14 shrink-0 flex items-center justify-between gap-4 px-3 sm:px-4 bg-[#181825]/95 backdrop-blur-md sticky top-0 z-40 border-b border-[#313244]/60 transition-transform duration-300 ease-out will-change-transform ${
                  isHeaderHidden ? '-translate-y-full pointer-events-none' : 'translate-y-0'
                }`
          }
        >
          {hashRoute === 'home' ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-base font-bold text-[#cdd6f4] tracking-tight whitespace-nowrap shrink-0">
                  VoxArt
                </span>
                <NavigationDrawerMenu
                  currentRoute={hashRoute}
                  onNavigate={(r) => navigateHash(r)}
                  customVoicesCount={customVoices.length}
                  projectCount={Object.keys(library).length}
                  variant="home"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateHash('settings')}
                  title="Ouvrir les Réglages de la Voix"
                  className="min-h-[38px] px-2.5 py-1 rounded-lg bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-[#cdd6f4] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#89b4fa]" />
                  <span className="hidden sm:inline">Réglages voix</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectThemeMode(themeMode === 'ridialart' ? 'standard' : 'ridialart')}
                  className={`min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    themeMode === 'ridialart'
                      ? 'bg-[#2d1807] border-[#fbbf24]/50 text-[#fbbf24]'
                      : 'bg-[#313244] border-[#89b4fa]/40 text-[#89b4fa]'
                  }`}
                >
                  {themeMode === 'ridialart' ? <Sparkles className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{themeMode === 'ridialart' ? 'RidiaLArt' : 'Standard'}</span>
                </button>
                <TopBarUpdateButton
                  onCheck={() => appUpdate.checkForUpdate(true)}
                  isChecking={appUpdate.isChecking}
                  hasUpdate={appUpdate.hasUpdate}
                  onApplyUpdate={appUpdate.applyUpdate}
                />
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Quitter le plein écran' : 'Passer en plein écran'}
                  title={isFullscreen ? 'Quitter le plein écran (Échap)' : 'Passer en mode plein écran'}
                  className={`min-h-[38px] min-w-[38px] px-2.5 rounded-lg border transition-all flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer ${
                    isFullscreen
                      ? 'bg-[#89b4fa]/20 border-[#89b4fa]/60 text-[#89b4fa]'
                      : 'bg-[#1e1e2e] border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  <span className="hidden sm:inline">{isFullscreen ? 'Réduire' : 'Plein écran'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={goBack}
                  title={previousRoute ? `Retour vers ${ROUTE_TITLES[previousRoute]}` : "Retour à l'accueil"}
                  className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
                  <span>Retour</span>
                </button>
                {previousRoute && previousRoute !== 'home' && (
                  <button
                    type="button"
                    onClick={() => navigateHash('home')}
                    title="Aller à l'accueil"
                    aria-label="Aller à l'accueil"
                    className="min-h-[40px] min-w-[38px] rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Home className="w-4 h-4" />
                  </button>
                )}
                <NavigationDrawerMenu
                  currentRoute={hashRoute}
                  onNavigate={(r) => navigateHash(r)}
                  customVoicesCount={customVoices.length}
                  projectCount={Object.keys(library).length}
                  variant="subpage"
                />
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateHash(hashRoute === 'settings' ? 'about' : 'settings')}
                  className={`min-h-[40px] px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                    hashRoute === 'settings'
                      ? 'bg-[#89b4fa]/20 border-[#89b4fa]/60 text-[#89b4fa]'
                      : 'bg-[#1e1e2e] border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                  title={hashRoute === 'settings' ? 'À propos' : 'Réglages de la Voix'}
                >
                  {hashRoute === 'settings' ? <Info className="w-4 h-4" /> : <Sliders className="w-4 h-4 text-[#89b4fa]" />}
                  <span className="hidden sm:inline">{hashRoute === 'settings' ? 'À propos' : 'Réglages voix'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Quitter le plein écran' : 'Passer en plein écran'}
                  title={isFullscreen ? 'Quitter le plein écran (Échap)' : 'Passer en mode plein écran'}
                  className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    isFullscreen
                      ? 'bg-[#89b4fa]/20 border-[#89b4fa]/60 text-[#89b4fa]'
                      : 'bg-[#1e1e2e] border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </>
          )}
        </header>
      ) : (
        <div
          aria-hidden={hideHeaderInFullscreen || isHeaderHidden}
          className={
            hideHeaderInFullscreen
              ? 'hidden'
              : `shrink-0 flex items-center justify-between px-3 sm:px-4 py-2 bg-[#181825]/95 backdrop-blur-md sticky top-0 z-40 border-b border-[#313244]/40 transition-transform duration-300 ease-out will-change-transform ${
                  isHeaderHidden ? '-translate-y-full pointer-events-none' : 'translate-y-0'
                }`
          }
        >
          <div className="flex items-center gap-2">
            <select
              value={homeMode === 'video_dubbing' && currentView === 'home' ? 'video_dubbing' : currentView}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'video_dubbing') {
                  setCurrentView('home');
                  setHomeMode('video_dubbing');
                } else {
                  setCurrentView(val as any);
                }
              }}
              className="bg-[#1e1e2e] text-[#89b4fa] font-bold text-xs px-3 py-1.5 rounded-xl border border-[#313244] shadow-md focus:outline-none focus:border-[#89b4fa] cursor-pointer"
              title="Volet déroulant des rubriques"
            >
              <option value="home">🏠 Accueil Studio Vocal</option>
              <option value="custom_voice">🎙️ Ma Voix Personnalisée ({customVoices.length})</option>
              <option value="video_dubbing">🎬 Doublage Vidéo (Voix Off & Fond Sonore)</option>
              <option value="rhythm_studio">🥁 Atelier Rythmes</option>
              <option value="slam_poetry">🪶 Slam & Poésie</option>
              <option value="writings_book">📖 Livre des Écrits & Flow</option>
              <option value="library">📚 Bibliothèque ({Object.keys(library).length})</option>
              <option value="knowledge_base">📖 Base de Connaissance (RAG)</option>
              <option value="about">ℹ️ À propos & Vision</option>
              <option value="settings">⚙️ Réglages</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectThemeMode(themeMode === 'ridialart' ? 'standard' : 'ridialart')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 ${
                themeMode === 'ridialart'
                  ? 'bg-[#2d1807] border-[#fbbf24]/50 text-[#fbbf24]'
                  : 'bg-[#313244] border-[#89b4fa]/40 text-[#89b4fa]'
              }`}
              title="Basculer entre Mode Standard et Mode RidiaLArt"
            >
              {themeMode === 'ridialart' ? <Sparkles className="w-3 h-3 text-[#fbbf24]" /> : <Radio className="w-3 h-3 text-[#89b4fa]" />}
              <span className="hidden sm:inline">{themeMode === 'ridialart' ? 'RidiaLArt' : 'Standard'}</span>
            </button>
            <TopBarUpdateButton
              onCheck={() => appUpdate.checkForUpdate(true)}
              isChecking={appUpdate.isChecking}
              hasUpdate={appUpdate.hasUpdate}
              onApplyUpdate={appUpdate.applyUpdate}
            />
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Quitter le plein écran' : 'Passer en plein écran'}
              title={isFullscreen ? 'Quitter le plein écran (Échap)' : 'Passer en mode plein écran'}
              className={`px-2 py-1 rounded-lg border transition-all flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                isFullscreen
                  ? 'bg-[#89b4fa]/20 border-[#89b4fa]/60 text-[#89b4fa]'
                  : 'bg-[#1e1e2e] border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Synchronisation audio fond sonore en arrière-plan pour toutes les vues */}
      {activeBackingTrack && (
        <audio
          ref={backingAudioRef}
          src={activeBackingTrack.url}
          loop={backingLoopEnabled}
          onPlay={() => setIsBackingTrackPlaying(true)}
          onPause={() => setIsBackingTrackPlaying(false)}
          onEnded={() => {
            if (!backingLoopEnabled) {
              setIsBackingTrackPlaying(false);
              setIsLiveMixPlaying(false);
            }
          }}
          className="hidden"
        />
      )}

      <main className={`relative z-10 flex-1 w-full mx-auto px-2.5 py-3 sm:p-5 transition-all ${
        isFullscreen
          ? interfaceMode === 'hub' && hashRoute === 'home'
            ? 'max-w-5xl flex flex-col justify-center'
            : 'max-w-5xl'
          : interfaceMode === 'hub' && hashRoute === 'home'
          ? 'max-w-4xl flex flex-col justify-center'
          : currentView === 'writings_book' || (interfaceMode === 'hub' && hashRoute === 'writings_book')
          ? 'max-w-5xl'
          : currentView === 'rhythm_studio' || (currentView === 'home' && (homeMode === 'video_dubbing' || homeMode === 'transcription'))
          ? 'max-w-4xl'
          : homeMode === 'batch' && currentView === 'home'
          ? 'max-w-2xl'
          : interfaceMode === 'hub'
          ? 'max-w-3xl'
          : 'max-w-xl'
      }`}>
        {/* BANNIÈRE DE REPRISE DE SESSION / PROTECTION ANTI-PERTE */}
        {pendingRecoverySnapshot && (
          <div className="mb-4 p-3.5 sm:p-4 rounded-2xl bg-[#181825] border border-[#a6e3a1]/50 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#a6e3a1]/15 text-[#a6e3a1] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs sm:text-sm font-bold text-[#cdd6f4]">
                  {pendingRecoverySnapshot.crashedOrInterrupted
                    ? 'Travail protégé après interruption — reprendre la session ?'
                    : 'Brouillon non enregistré détecté'}
                </div>
                <p className="text-[11px] text-[#a6adc8] leading-relaxed">
                  {pendingRecoverySnapshot.updatedAt
                    ? `Dernière sauvegarde automatique : ${new Date(pendingRecoverySnapshot.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Sauvegarde locale disponible'}
                  {pendingRecoverySnapshot.text?.trim()
                    ? ` · ${pendingRecoverySnapshot.text.trim().length} car. de script`
                    : ''}
                  {pendingRecoverySnapshot.hasAudioDraftBlob ? ' · Brouillon audio prêt' : ''}
                  {pendingRecoverySnapshot.slamDraft?.poemTitle
                    ? ` · Slam « ${pendingRecoverySnapshot.slamDraft.poemTitle} »`
                    : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleRestoreRecoveredSession()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#a6e3a1] hover:bg-[#94e2d5] text-[#11111b] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reprendre le travail</span>
              </button>
              <button
                type="button"
                onClick={handleDismissRecoveryBanner}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-xs font-semibold cursor-pointer transition-colors"
              >
                Ignorer
              </button>
            </div>
          </div>
        )}

        <Suspense
          fallback={
            <div className="w-full py-16 flex flex-col items-center justify-center gap-2 text-xs text-[#a6adc8]">
              <RefreshCw className="w-5 h-5 animate-spin text-[#89b4fa]" />
              <span>Chargement du module...</span>
            </div>
          }
        >
        {/* HUB HOME LAUNCHER */}
        {interfaceMode === 'hub' && hashRoute === 'home' && (
          <HomeHubView
            onNavigate={(r) => navigateHash(r)}
            themeMode={themeMode}
            projectCount={Object.keys(library).length}
            hasDraftText={Boolean(text.trim())}
            activeBackingTrackTitle={activeBackingTrack?.title || null}
            onOpenPhoneFilePicker={handleOpenPhoneFilePicker}
            canInstallPWA={pwaInstall.canInstall}
            isPWAInstalled={pwaInstall.isInstalled}
            onInstallPWA={handleInstallPWA}
            isFullscreen={isFullscreen}
            showFullscreenHeader={false}
          />
        )}

        {/* ABOUT VIEW */}
        {(currentView === 'about' || (interfaceMode === 'hub' && hashRoute.startsWith('about'))) && (
          <AboutPage
            activeRoute={
              interfaceMode === 'hub'
                ? ((hashRoute.startsWith('about') ? hashRoute : 'about') as AboutSubRouteId)
                : aboutClassicRoute
            }
            onNavigate={(r) => {
              if (interfaceMode === 'hub') navigateHash(r);
              else setAboutClassicRoute(r as AboutSubRouteId);
            }}
            onBackHome={() => {
              if (interfaceMode === 'hub') navigateHash('home');
              else setCurrentView('home');
            }}
            onSynthesizeAudio={async (textToRead) => {
              const sanitizedText = cleanTextForSpeech(textToRead);
              if (!sanitizedText.trim()) return null;
              if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
              try {
                const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
                const resolvedVoice = resolveVoicePayloadForTTS(voiceName, customVoices, model, gender, style);
                const response = await fetchWithExponentialBackoff(
                  '/api/tts',
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      text: sanitizedText,
                      voiceName: resolvedVoice.voiceName,
                      model: resolvedVoice.model,
                      language,
                      gender: resolvedVoice.gender,
                      style: resolvedVoice.style,
                      customVoiceStyle: resolvedVoice.customVoiceStyle,
                      apiKey: effectiveKey,
                    }),
                  },
                  2,
                  effectiveKey
                );
                const data = await safeJsonResponse<any>(response, 'du moteur vocal');
                if (data.fallback || data.isKeyError || !response.ok || !data.audio) {
                  return null;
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
                return URL.createObjectURL(blob);
              } catch {
                return null;
              }
            }}
            onNotify={(msg, type) => showToast(msg, type)}
          />
        )}

        {/* DEDICATED MIXER PAGE IN HUB MODE */}
        {interfaceMode === 'hub' && hashRoute === 'music_mixer' && (
          <ErrorBoundary moduleName="Fond Sonore & Mixage" onResetToHome={() => navigateHash('home')} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
            <div className="space-y-4">
              {currentAudioUrl && (
                <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-4 space-y-2">
                  <div className="text-xs font-semibold text-[#cdd6f4]">Voix prête pour le mixage</div>
                  <audio
                    ref={audioRef}
                    controls
                    className="w-full accent-[#89b4fa]"
                    src={currentAudioUrl}
                    onPlay={() => setIsAudioPlaying(true)}
                    onPause={() => setIsAudioPlaying(false)}
                    onEnded={() => setIsAudioPlaying(false)}
                  />
                </div>
              )}
              <BackgroundMusicStudio
                activeBackingTrack={activeBackingTrack}
                setActiveBackingTrack={setActiveBackingTrack}
                voiceVolume={voiceVolume}
                setVoiceVolume={setVoiceVolume}
                backingVolume={backingVolume}
                setBackingVolume={setBackingVolume}
                voicePitch={voicePitch}
                setVoicePitch={setVoicePitch}
                enableCrossfade={enableCrossfade}
                setEnableCrossfade={setEnableCrossfade}
                crossfadeDuration={crossfadeDuration}
                setCrossfadeDuration={setCrossfadeDuration}
                loopEnabled={backingLoopEnabled}
                setLoopEnabled={handleToggleBackingLoop}
                loopCrossfadeDuration={loopCrossfadeDuration}
                setLoopCrossfadeDuration={handleSetLoopCrossfadeDuration}
                enableLoopCrossfade={enableLoopCrossfade}
                setEnableLoopCrossfade={handleToggleLoopCrossfade}
                currentAudioBlob={currentAudioBlob}
                onPreviewMix={handlePreviewMix}
                isPreviewingMix={isPreviewingMix}
                onMixAndRecordFinal={handleMixAndRecordFinal}
                isMixingFinal={isMixingFinal}
                previewMixUrl={previewMixUrl}
                isPreviewPlaying={isPreviewPlaying}
                onTogglePreviewPlay={handleTogglePreviewPlay}
                onStopPreview={handleStopPreview}
                library={library}
                onOpenRhythmStudio={() => navigateHash('music_rhythm')}
                showToast={showToast}
                onClose={() => navigateHash('home')}
                scriptText={text}
                onExportLyricVideo={() => {
                  navigateHash('video_dubbing');
                  showToast("Redirection vers le studio de doublage vidéo pour l’incrustation et l’export vidéo.", "success");
                }}
              />
            </div>
          </ErrorBoundary>
        )}

        {/* DEDICATED MINIMAL VOCAL SINGLE PAGE IN HUB MODE */}
        {interfaceMode === 'hub' && hashRoute === 'vocal_single' && (
          <ErrorBoundary moduleName="Synthèse Vocale" onResetToHome={() => navigateHash('home')} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
            <VocalSingleMinimalView
              text={text}
              setText={setText}
              voiceName={voiceName}
              setVoiceName={handleSelectVoiceName}
              presetVoices={PRESET_VOICES}
              customVoices={customVoices}
              onOpenCustomVoice={() => setCurrentView('custom_voice')}
              language={language}
              setLanguage={setLanguage}
              gender={gender}
              setGender={setGender}
              isGenerating={isGenerating}
              onGenerate={handlePreview}
              isQuotaError={isQuotaError}
              retryCountdown={retryCountdown}
              onCancelQuotaRetry={cancelQuotaRetry}
              statusMsg={statusMsg}
              showSaveSection={showSaveSection}
              setShowSaveSection={setShowSaveSection}
              saveTitle={saveTitle}
              setSaveTitle={setSaveTitle}
              selectedProject={selectedProject}
              setSelectedProject={setSelectedProject}
              newProjectName={newProjectName}
              setNewProjectName={setNewProjectName}
              libraryKeys={Object.keys(library)}
              onConfirmSave={handleSaveToLibrary}
              currentAudioUrl={currentAudioUrl}
              audioRef={audioRef}
              isAudioPlaying={isAudioPlaying}
              setIsAudioPlaying={setIsAudioPlaying}
              themeMode={themeMode}
              startTime={startTime}
              setStartTime={setStartTime}
              endTime={endTime}
              setEndTime={setEndTime}
              audioDuration={audioDuration}
              formatTimeDisplay={formatTimeDisplay}
              onPlayTrimmed={playTrimmedSelection}
              onDownloadAudio={handleDownloadAudioFile}
              onDownloadZipPack={handleDownloadStudioPackZip}
              onShareSocial={handleShareSocial}
              activeBackingTrackTitle={activeBackingTrack?.title || null}
              onOpenMixerPage={() => navigateHash('music_mixer')}
              onOpenSettingsPage={() => navigateHash('settings')}
              onImportTextClick={() => fileInputRef.current?.click()}
              fileInputRef={fileInputRef}
              onImportFile={handleImportFile}
              showToast={showToast}
              apiKey={apiKey}
            />
          </ErrorBoundary>
        )}

        {/* HOME VIEW (CLASSIC OU SOUS-PAGES PARTAGEES HUB) */}
        {currentView === 'home' && !(interfaceMode === 'hub' && (hashRoute === 'home' || hashRoute === 'vocal_single' || hashRoute === 'music_mixer' || hashRoute.startsWith('about'))) && (
          <div className="space-y-4">
            {interfaceMode === 'classic' && (
              <>
                <div
                  aria-hidden={hideHeaderInFullscreen}
                  className={`flex flex-col items-center text-center transition-all duration-300 ease-out overflow-hidden ${
                    hideHeaderInFullscreen
                      ? 'max-h-0 opacity-0 -translate-y-4 mb-0 pointer-events-none'
                      : 'max-h-56 opacity-100 translate-y-0 mb-3'
                  }`}
                >
                  <img
                    src={studioLogo}
                    alt="VoxArt - Studio RidiaLArt-Vision"
                    className="w-[120px] h-[120px] rounded-full object-cover border-2 border-[#00f2ff] shadow-[0_0_20px_rgba(0,242,255,0.4)] mb-2.5 transition-transform duration-300 hover:scale-105"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.dataset.triedPng) {
                        target.dataset.triedPng = 'true';
                        target.src = 'logo.png';
                      } else if (!target.dataset.triedJpg) {
                        target.dataset.triedJpg = 'true';
                        target.src = 'logo.jpg';
                      }
                    }}
                  />
                  <h1 className="text-2xl font-bold text-[#89b4fa] tracking-wide">VoxArt</h1>
                  <div className="text-xs text-[#a6adc8] uppercase tracking-widest font-medium mt-1">Studio RidiaLArt-Vision</div>
                </div>
                
                {/* Mode Switcher */}
                <div className="flex p-1 bg-[#181825] rounded-xl border border-[#313244] gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setHomeMode('single')}
                    className={`flex-1 min-w-[100px] py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      homeMode === 'single'
                        ? themeMode === 'ridialart' ? 'bg-[#d97706] text-[#1c0f04] shadow-md font-bold' : 'bg-[#89b4fa] text-[#11111b] shadow-md'
                        : 'text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244]/50'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>🎙️ Studio Vocal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHomeMode('video_dubbing')}
                    className={`flex-1 min-w-[130px] py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      homeMode === 'video_dubbing' || homeMode === 'transcription'
                        ? 'bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] text-[#1c0f04] shadow-md font-black'
                        : 'text-[#fbbf24] border border-[#fbbf24]/40 hover:bg-[#fbbf24]/10'
                    }`}
                    title="Importer une vidéo pour y ajouter une Voix Off et un Fond Sonore"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>🎬 Doublage Vidéo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHomeMode('workspace')}
                    className={`flex-1 min-w-[95px] py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      homeMode === 'workspace'
                        ? themeMode === 'ridialart' ? 'bg-[#d97706] text-[#1c0f04] shadow-md font-bold' : 'bg-[#89b4fa] text-[#11111b] shadow-md'
                        : 'text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244]/50'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full overflow-hidden ring-1 ring-amber-400/50 shrink-0 bg-black">
                      <img
                        src={homeMode === 'workspace' ? KEMAN_SEAL_ANIMATED_GIF_URL : KEMAN_SEAL_IMAGE_URL}
                        alt="Keman AI"
                        className={homeMode === 'workspace' ? 'w-full h-full object-cover object-center scale-[1.09]' : 'w-full h-full object-cover scale-[1.15]'}
                      />
                    </span>
                    <span>Keman AI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHomeMode('batch')}
                    className={`flex-1 min-w-[75px] py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      homeMode === 'batch'
                        ? themeMode === 'ridialart' ? 'bg-[#d97706] text-[#1c0f04] shadow-md font-bold' : 'bg-[#89b4fa] text-[#11111b] shadow-md'
                        : 'text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244]/50'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>📦 Lots</span>
                    {batchQueue.length > 0 && (
                      <span className="text-[10px] bg-[#11111b]/20 px-1.5 py-0.2 rounded-full font-bold">
                        {batchCompletedCount}/{batchQueue.length}
                      </span>
                    )}
                  </button>
                </div>
              </>
            )}

            {homeMode === 'workspace' && (
              <ErrorBoundary moduleName="Keman AI" onResetToHome={() => { setCurrentView('home'); setHomeModeState('single'); }} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
                <UnifiedStudioWorkspace
                  currentText={text}
                  setCurrentText={setText}
                  apiKey={apiKey}
                  onOpenSettings={() => setCurrentView('settings')}
                  addToast={showToast}
                  library={library}
                  onSaveToLibrary={handleSaveAnyToLibrary}
                  onPreviewTTS={handlePreview}
                  onPreviewMix={handlePreviewMix}
                  isGenerating={isGenerating}
                  currentAudioUrl={currentAudioUrl}
                  onSpeakText={(txt: string) => generateTTS(txt)}
                  onTransferToVocalStudio={handleTransferFromAgent}
                  onSwitchToStudio={() => interfaceMode === 'hub' ? navigateHash('vocal_single') : setHomeMode('single')}
                />
              </ErrorBoundary>
            )}

            {(homeMode === 'transcription' || homeMode === 'video_dubbing') && (
              <ErrorBoundary moduleName="Studio Vidéo & Transcription" onResetToHome={() => { setCurrentView('home'); setHomeModeState('single'); }} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
                <TranscriptionStudio
                  apiKey={apiKey}
                  addToast={showToast}
                  activeBackingTrack={activeBackingTrack}
                  initialVideoFile={preloadedVideoFile}
                  initialVoiceoverFile={preloadedVoiceoverFile}
                  initialText={text}
                  initialScriptPayload={preloadedScriptPayload}
                  library={library}
                  customVoices={customVoices}
                  launchContext={projectStudioLaunchContext}
                  onSaveAssetToProject={handleSaveAnyToLibrary}
                  onCreateProject={(projName) => {
                    const trimmed = projName.trim();
                    if (!trimmed || library[trimmed]) return;
                    const updated: Record<string, ProjectData> = {
                      ...library,
                      [trimmed]: { audios: [], texts: [], videos: [] },
                    };
                    void saveLibraryToStorage(updated);
                  }}
                  onBackToProject={
                    projectStudioLaunchContext
                      ? () => {
                          setCurrentView('library');
                        }
                      : undefined
                  }
                  onSwitchMode={(mode) => setHomeMode(mode as any)}
                  onInsertTextToStudio={(transcribedText) => {
                    setText(transcribedText);
                    if (interfaceMode === 'hub') {
                      navigateHash('vocal_single');
                    } else {
                      setHomeMode('single');
                    }
                    showToast('Texte injecté dans le Studio Vocal !', 'success');
                  }}
                  onInsertTextToAgent={(transcribedText) => {
                    setText(transcribedText);
                    setHomeMode('workspace');
                    showToast('Texte transféré dans l\'Agent IA pour analyse & scénarios !', 'success');
                  }}
                />
              </ErrorBoundary>
            )}

            {homeMode === 'single' ? (
              <div className="space-y-3.5 animate-fadeIn">
                {/* CARTE MIS EN AVANT : IMPORTER UNE VIDÉO (VOIX OFF + FOND SONORE) */}
                <div className="bg-gradient-to-r from-[#181825] via-[#24172a] to-[#1c1429] rounded-2xl border-2 border-[#fbbf24]/50 p-4 shadow-xl space-y-3 relative overflow-hidden group">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#fbbf24] via-[#f59e0b] to-[#ec4899] flex items-center justify-center text-[#11111b] shadow-lg shrink-0">
                        <Film className="w-5 h-5 font-black" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-white tracking-wide">
                            🎬 Doublage Vidéo : Voix Off & Fond Sonore
                          </h3>
                          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#fbbf24]/20 text-[#fbbf24] border border-[#fbbf24]/30">
                            Nouveau
                          </span>
                        </div>
                        <p className="text-xs text-[#a6adc8]">
                          Importez une vidéo pour générer une voix off synchronisée, ajouter une musique d'ambiance et incruster les sous-titres.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setHomeMode('video_dubbing')}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#fbbf24] text-[#1c0f04] hover:bg-[#f59e0b] transition-all flex items-center justify-center gap-1.5 shadow-md shrink-0 cursor-pointer"
                    >
                      <span>Ouvrir Studio Vidéo</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Zone Drag & Drop Vidéo */}
                  <div
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const droppedFile = e.dataTransfer.files?.[0];
                      if (droppedFile && (droppedFile.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi)$/i.test(droppedFile.name))) {
                        setPreloadedVideoFile(droppedFile);
                        setHomeMode('video_dubbing');
                        showToast(`Vidéo "${droppedFile.name}" importée avec succès !`, "success");
                      } else {
                        showToast("Veuillez déposer un fichier vidéo valide (MP4, WebM, MOV)", "error");
                      }
                    }}
                    className="border-2 border-dashed border-[#fbbf24]/40 hover:border-[#fbbf24] bg-[#11111b]/70 hover:bg-[#11111b]/95 rounded-xl p-3.5 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-1.5"
                    onClick={() => homeVideoInputRef.current?.click()}
                  >
                    <input
                      ref={homeVideoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/*"
                      className="hidden"
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        if (selected) {
                          setPreloadedVideoFile(selected);
                          setHomeMode('video_dubbing');
                          showToast(`Vidéo "${selected.name}" importée avec succès !`, "success");
                          e.target.value = '';
                        }
                      }}
                    />
                    <div className="flex items-center gap-2 text-xs font-bold text-[#f9e2af]">
                      <Upload className="w-4 h-4 text-[#fbbf24]" />
                      <span>Cliquez pour importer une vidéo ou glissez-déposez votre fichier ici</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-[#a6adc8] flex-wrap justify-center">
                      <span className="bg-[#313244] px-2 py-0.5 rounded text-[#89b4fa]">MP4 • WebM • MOV</span>
                      <span>•</span>
                      <span className="text-[#a6e3a1]">🎙️ Voix Off IA</span>
                      <span>•</span>
                      <span className="text-[#fbbf24]">🎵 Fond Sonore & Rythmes Africains</span>
                      <span>•</span>
                      <span className="text-[#cba6f7]">📜 Sous-titres Hardsub</span>
                    </div>
                  </div>
                </div>

                {isQuotaError && (
                  <div className="p-3.5 rounded-xl bg-red-500/20 border border-red-500/30 text-red-200 text-xs space-y-2">
                    <div className="flex items-center gap-2 font-bold text-red-300">
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                      <span>Quota temporairement atteint</span>
                    </div>
                    <p className="leading-relaxed">
                      Rétablissement automatique dans : <strong className="text-white font-mono">{retryCountdown}s</strong>
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => { setRetryCountdown(0); handlePreview(); }}
                        className="py-1.5 px-3 rounded-lg bg-red-500 text-white font-bold text-xs hover:bg-red-600 transition-all"
                      >
                        Réessayer
                      </button>
                      <button
                        onClick={cancelQuotaRetry}
                        className="py-1.5 px-3 rounded-lg bg-red-950/60 text-red-300 border border-red-500/30 hover:bg-red-900/60 text-xs transition-all"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                )}

                {/* STUDIO DE VOIX, LANGUE & ACCENT (TEXT-TO-AUDIO) */}
                <div className="bg-[#181825]/95 rounded-2xl border border-[#89b4fa]/30 p-3.5 sm:p-4 space-y-3 shadow-lg animate-fadeIn">
                  <div className="flex items-center justify-between border-b border-[#313244]/80 pb-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow">
                        <Mic className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-[#89b4fa] flex items-center gap-2">
                          <span>Configuration Vocale, Langue & Accent</span>
                        </h4>
                        <p className="text-[10px] text-[#a6adc8]">
                          Personnalisez le timbre (homme/femme), la voix Gemini, la langue et l'accent de sortie
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentView('settings')}
                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] border border-[#89b4fa]/30 transition-all flex items-center gap-1 cursor-pointer"
                      title="Ouvrir les paramètres avancés"
                    >
                      <Settings className="w-3 h-3" />
                      <span>Paramètres Avancés</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Voix Gemini Prebuilt & Voix Personnalisées */}
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-[11px] font-semibold text-[#a6adc8]">
                          Voix Gemini :
                        </label>
                        <button
                          type="button"
                          onClick={() => setCurrentView('custom_voice')}
                          className="text-[11px] font-bold text-[#fbbf24] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Ma Voix</span>
                        </button>
                      </div>
                      <select
                        value={voiceName}
                        onChange={(e) => handleSelectVoiceName(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-[#11111b] border border-[#45475a] text-[#cdd6f4] text-xs font-medium focus:outline-none focus:border-[#89b4fa] cursor-pointer"
                      >
                        {customVoices.length > 0 && (
                          <optgroup label="Mes Voix Personnalisées">
                            {customVoices.map(cv => (
                              <option key={cv.id} value={toCustomVoiceOptionId(cv.id)}>
                                ★ {cv.name} ({cv.baseVoiceName})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Voix Studio Gemini">
                          {PRESET_VOICES.map(v => (
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    {/* Langue */}
                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">
                        Langue :
                      </label>
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-[#11111b] border border-[#45475a] text-[#cdd6f4] text-xs font-medium focus:outline-none focus:border-[#89b4fa] cursor-pointer"
                      >
                        <option value="Français">🇫🇷 Français (Standard / International)</option>
                        <option value="Anglais">🇬🇧 Anglais (English)</option>
                        <option value="Wolof">🇸🇳 Wolof (Sénégal & Afrique de l'Ouest)</option>
                      </select>
                    </div>

                    {/* Timbre & Genre */}
                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">
                        Timbre & Genre :
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-[#11111b] border border-[#45475a] text-[#cdd6f4] text-xs font-medium focus:outline-none focus:border-[#89b4fa] cursor-pointer"
                      >
                        <option value="voix masculine grave, profonde et résonnante (homme)">🚹 Homme (Grave & Profond)</option>
                        <option value="voix féminine mélodieuse, claire et expressive (femme)">🚺 Femme (Mélodieuse & Claire)</option>
                        <option value="voix neutre, posée et feutrée">⚖️ Neutre & Feutré</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Espace Épuré : Zone de texte & Auto-sauvegarde 30s */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="block text-xs font-semibold text-[#a6adc8]">Texte à convertir :</label>
                      <button
                        type="button"
                        onClick={() => setClassicSlamMode((prev) => !prev)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                          classicSlamMode
                            ? 'bg-[#f59e0b]/20 text-[#fbbf24] border-[#f59e0b]/50'
                            : 'bg-[#313244] hover:bg-[#45475a] text-[#f9e2af] border-[#f9e2af]/30'
                        }`}
                        title="Activer l'éditeur dédié Slam & Poésie avec temps de parole estimé et marqueurs de respiration/emphase"
                      >
                        <Feather className="w-2.5 h-2.5" />
                        <span>{classicSlamMode ? 'Éditeur Slam actif' : 'Mode Slam & Poésie'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setClassicShowLiteraryExpert((prev) => !prev)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                          classicShowLiteraryExpert
                            ? 'bg-[#89b4fa]/20 text-[#89b4fa] border-[#89b4fa]/50'
                            : 'bg-[#313244] hover:bg-[#45475a] text-[#cba6f7] border-[#cba6f7]/30'
                        }`}
                        title="Ouvrir l'assistant littéraire expert en histoire, courants poétiques et métrique"
                      >
                        <BookOpen className="w-2.5 h-2.5" />
                        <span>Assistant Poète Expert</span>
                      </button>
                      <TextToneBadge text={text} compact />
                      {/* Outil de nettoyage immédiat des crochets, indications et markdown */}
                      <button
                        type="button"
                        onClick={() => {
                          if (!text.trim()) {
                            showToast("Aucun texte à nettoyer.", "info");
                            return;
                          }
                          const cleaned = cleanTextForEditorDisplay(text);
                          setText(cleaned);
                          showToast("Crochets, indications et balises nettoyés (ponctuation conservée) !", "success");
                        }}
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] border border-[#89b4fa]/30 transition-all flex items-center gap-1 cursor-pointer"
                        title="Supprime les [crochets], indications entre parenthèses, astérisques (*) et markdown tout en gardant la ponctuation"
                      >
                        <span>Nettoyer balises</span>
                      </button>

                      {text.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setText("");
                            showToast("Texte effacé.", "info");
                          }}
                          className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#313244] hover:bg-[#f38ba8]/20 text-[#f38ba8] border border-[#f38ba8]/30 transition-all flex items-center gap-1 cursor-pointer"
                          title="Effacer tout le texte"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                          <span>Effacer</span>
                        </button>
                      )}

                      {/* Bouton de sauvegarde du préréglage par défaut */}
                      <button
                        type="button"
                        onClick={handleSaveDefaultPreset}
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] border border-[#a6e3a1]/30 transition-all flex items-center gap-1 cursor-pointer"
                        title="Sauvegarder ce réglage de voix et volumes par défaut à chaque ouverture"
                      >
                        <Save className="w-2.5 h-2.5 text-[#a6e3a1]" />
                        <span>{hasCustomDefaultPreset ? 'Préréglage par défaut actif' : 'Sauvegarder par défaut'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {lastAutoSaveTime && (
                        <span className="text-[10px] text-[#a6e3a1] bg-[#a6e3a1]/10 border border-[#a6e3a1]/20 px-2 py-0.5 rounded-md flex items-center gap-1 font-mono" title="Auto-sauvegarde active toutes les 30 secondes">
                          <Check className="w-2.5 h-2.5 text-[#a6e3a1]" /> Auto-sauvegardé ({lastAutoSaveTime})
                        </span>
                      )}
                      {!classicSlamMode && (
                        <span className="text-[10px] text-[#6c7086] font-mono">{text.length} caractères</span>
                      )}
                    </div>
                  </div>

                  {classicShowLiteraryExpert && (
                    <LiteraryExpertAssistant
                      currentText={text}
                      apiKey={apiKey}
                      language={language}
                      cadenceWpm={classicSlamCadenceWpm}
                      onChangeCadenceWpm={setClassicSlamCadenceWpm}
                      targetDurationSec={classicSlamTargetDurationSec}
                      onChangeTargetDurationSec={setClassicSlamTargetDurationSec}
                      onApplyPoem={(poem) => {
                        setText(poem);
                        setClassicSlamMode(true);
                      }}
                      onAppendPoem={(poem) => {
                        setText(text.trim() ? `${text.trim()}\n\n${poem}` : poem);
                        setClassicSlamMode(true);
                      }}
                      onClose={() => setClassicShowLiteraryExpert(false)}
                      addToast={showToast}
                    />
                  )}

                  {classicSlamMode ? (
                    <SlamPoetryEditor
                      value={text}
                      onChange={setText}
                      cadenceWpm={classicSlamCadenceWpm}
                      onChangeCadenceWpm={setClassicSlamCadenceWpm}
                      targetDurationSec={classicSlamTargetDurationSec}
                      onChangeTargetDurationSec={setClassicSlamTargetDurationSec}
                      rows={6}
                      accentColor="blue"
                      label="Éditeur Slam & Poésie"
                      showToneBadge={false}
                      onOpenLiteraryAssistant={() => setClassicShowLiteraryExpert((prev) => !prev)}
                      onNotify={showToast}
                      isAudioPlaying={isAudioPlaying}
                      audioElementRef={audioRef}
                      playbackDurationSec={audioDuration}
                      hasGeneratedAudio={Boolean(currentAudioUrl)}
                      onToggleAudioPlay={handleToggleGlobalPlayback}
                      onSeekAudioSec={(sec) => {
                        if (audioRef.current) {
                          audioRef.current.currentTime = sec;
                        }
                      }}
                      onGenerateVoice={handlePreview}
                      isGeneratingVoice={isGenerating}
                      selectedVoiceLabel={voiceName}
                    />
                  ) : (
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Saisissez ou collez votre texte ici..."
                      className="w-full h-36 p-3 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm resize-y focus:outline-none focus:border-[#89b4fa] transition-colors"
                    />
                  )}
                  {hasCleanableDirections(text) && (
                    <p className="text-[11px] text-[#a6adc8]/85 px-1">
                      Les crochets […], balises et indications de jeu sont automatiquement retirés lors de la génération audio.
                    </p>
                  )}
                </div>

                {/* MODULE INTÉGRÉ DANS LA PAGE D'ACCUEIL : CHOIX, COMPOSITION ET MIXAGE DU FOND SONORE */}
                <div className="bg-[#181825]/95 rounded-2xl border border-[#fbbf24]/30 p-3.5 sm:p-4 space-y-3 shadow-lg animate-fadeIn">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#313244]/80 pb-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-[#d97706] to-[#fbbf24] flex items-center justify-center text-[#1c0f04] shadow">
                        <Music className="w-4 h-4 font-black" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-[#f9e2af] flex items-center gap-2">
                          <span>Fond Sonore, Composition & Mixage</span>
                          {activeBackingTrack && (
                            <span className="text-[10px] bg-[#fbbf24]/20 text-[#fbbf24] px-1.5 py-0.2 rounded font-mono">
                              Actif
                            </span>
                          )}
                        </h4>
                        <p className="text-[10px] text-[#a6adc8]">
                          Choisissez une ambiance musicale, composez vos rythmes ou mixez en direct avec la voix
                        </p>
                      </div>
                    </div>

                    {/* Actions directes vers les studios de composition et mixage complets */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCurrentView('rhythm_studio')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#2b1708] border border-[#fbbf24]/40 text-[#fbbf24] hover:bg-[#fbbf24] hover:text-[#1c0f04] transition-all flex items-center gap-1 shadow-sm cursor-pointer"
                        title="Ouvrir le séquenceur pas-à-pas pour composer des polyrythmies sur mesure"
                      >
                        <Sparkles className="w-3 h-3 text-[#fbbf24]" />
                        <span>Composer un Rythme</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowMixer(prev => !prev)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 shadow-sm cursor-pointer ${
                          showMixer
                            ? 'bg-[#fbbf24] text-[#1c0f04] border-[#fbbf24]'
                            : 'bg-[#313244] text-[#cdd6f4] border-[#45475a] hover:bg-[#45475a]'
                        }`}
                        title="Ouvrir le panneau complet du studio de mixage (bibliothèque, importation, presets)"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>{showMixer ? 'Masquer Studio' : 'Studio Complet'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Barre de sélection directe du fond sonore */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">
                        Sélectionner le fond sonore d'accompagnement :
                      </label>
                      <div className="relative">
                        <select
                          value={activeBackingTrack ? activeBackingTrack.title : '__NONE__'}
                          disabled={isApplyingQuickBacking}
                          onChange={(e) => handleQuickSelectPreset(e.target.value)}
                          className="w-full p-2.5 rounded-xl bg-[#11111b] border border-[#45475a] text-[#cdd6f4] text-xs font-medium focus:outline-none focus:border-[#fbbf24] disabled:opacity-50 cursor-pointer"
                        >
                          <option value="__NONE__">🔇 Aucun fond sonore (Voix a cappella)</option>
                          <optgroup label="── Rythmes Traditionnels Africains (Loops) ──">
                            <option value="aube_kora_sahel">🪕 Aube Sahélienne & Kora Mandingue (12/8 - 104 BPM)</option>
                            <option value="sabar_kaolack">🥁 Sabar Kaolack Polyrythmique (12/8 - 114 BPM)</option>
                            <option value="balafon_casamance_fleuve">🪵 Balafon Solaire de Casamance (4/4 - 108 BPM)</option>
                            <option value="mystique_flute_peulh">🪈 Mystique Pastorale & Flûte Peulh (6/8 - 96 BPM)</option>
                            <option value="rituel_appel_ancetres">⚡ Djembé & Rituel Ancestral (4/4 - 92 BPM)</option>
                            <option value="mbalax_thieboudienne">🎉 Mbalax Thiéboudiène Festif (12/8 - 118 BPM)</option>
                            <option value="dub_roots_senegal">🌌 Dub Roots Ancestral RidiaLArt (4/4 - 76 BPM)</option>
                          </optgroup>
                          <optgroup label="── Ambiances Naturelles & Sahéliennes ──">
                            <option value="foret_brousse">🌳 Forêt Sacrée & Brousse (Casamance)</option>
                            <option value="village_pilon">🛖 Matinée au Village (Pilons de mil & aube)</option>
                            <option value="marche_sandaga">🧺 Marché Sandaga & Palabres Sahéliennes</option>
                            <option value="fleuve_pirogue">🛶 Fleuve Sénégal & Clapotis de Pirogue</option>
                            <option value="nuit_savane">✨ Nuit Sahélienne & Grillons Mystiques</option>
                          </optgroup>
                          <optgroup label="── Création & Personnalisation ──">
                            <option value="__COMPOSE__">✨ Composer un rythme sur mesure (Studio Rythmique)...</option>
                            <option value="__STUDIO__">🎛️ Ouvrir le Studio complet (Bibliothèque, Effets, Mix)...</option>
                            <option value="__UPLOAD__">📁 Importer un fichier audio MP3/WAV personnel...</option>
                          </optgroup>
                        </select>
                        {isApplyingQuickBacking && (
                          <div className="absolute right-3 top-2.5">
                            <RefreshCw className="w-4 h-4 text-[#fbbf24] animate-spin" />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Input invisible pour l'upload rapide d'un fichier audio */}
                    <input
                      ref={backingInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const url = URL.createObjectURL(file);
                        setActiveBackingTrack({
                          url,
                          title: `📁 ${file.name.replace(/\.[^/.]+$/, "")}`,
                          category: 'Fichier Personnel',
                          icon: '📁'
                        });
                        showToast(`Fichier "${file.name}" chargé comme fond sonore !`, "success");
                        e.target.value = '';
                      }}
                    />
                  </div>

                  {/* Carte d'état de la piste active, pré-écoute et curseurs de mixage & pitch */}
                  {activeBackingTrack && (
                    <div className="bg-[#11111b] p-3 rounded-xl border border-[#fbbf24]/20 space-y-3 animate-fadeIn">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Disc className={`w-4 h-4 text-[#fbbf24] shrink-0 ${isBackingTrackPlaying ? 'animate-spin' : ''}`} />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#f9e2af] truncate">
                              {activeBackingTrack.title}
                            </div>
                            <div className="text-[10px] text-[#a6adc8]">
                              {activeBackingTrack.category || 'Accompagnement'} • Boucle synchronisée
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (backingAudioRef.current) {
                                if (isBackingTrackPlaying) backingAudioRef.current.pause();
                                else backingAudioRef.current.play().catch(() => {});
                              }
                            }}
                            className="py-1 px-2.5 rounded-lg text-xs font-bold bg-[#d97706] text-[#1c0f04] hover:bg-[#fbbf24] transition-all flex items-center gap-1 shadow cursor-pointer"
                          >
                            {isBackingTrackPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
                            <span>{isBackingTrackPlaying ? 'Pause Fond' : 'Écouter Fond'}</span>
                          </button>

                          {/* Bouton de mix instantané en temps réel (0ms) */}
                          <button
                            type="button"
                            onClick={handlePreviewMix}
                            disabled={!currentAudioUrl}
                            className={`py-1 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 shadow cursor-pointer ${
                              isLiveMixPlaying
                                ? 'bg-[#fbbf24] text-[#1c0f04]'
                                : 'bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b]'
                            }`}
                            title="Lancer ou mettre en pause l'écoute mixée instantanée de la voix et du fond sonore"
                          >
                            {isLiveMixPlaying ? <Pause className="w-3 h-3" /> : <Sliders className="w-3 h-3" />}
                            <span>{isLiveMixPlaying ? 'Pause Mix' : '⚡ Mixer Voix + Fond'}</span>
                          </button>

                          {/* Bouton pour fusionner et enregistrer le mix définitif dans la bibliothèque */}
                          <button
                            type="button"
                            onClick={handleMixAndRecordFinal}
                            disabled={isMixingFinal || !currentAudioBlob}
                            className="py-1 px-2.5 rounded-lg text-xs font-bold bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] border border-[#a6e3a1]/40 transition-all flex items-center gap-1 shadow cursor-pointer disabled:opacity-50"
                            title="Calculer et fusionner le fichier audio mixé final dans la bibliothèque"
                          >
                            {isMixingFinal ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                            <span>Fusionner Mix</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (backingAudioRef.current) backingAudioRef.current.pause();
                              setActiveBackingTrack(null);
                              setIsBackingTrackPlaying(false);
                              if (isLiveMixPlaying) setIsLiveMixPlaying(false);
                              showToast("Fond sonore retiré.", "info");
                            }}
                            className="p-1 rounded-lg text-red-400 hover:bg-red-500/20 transition-all text-xs cursor-pointer"
                            title="Désactiver le fond sonore"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Sliders temps réel : Volume Voix, Volume Fond Sonore, et Pitch (Hauteur) */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-[#313244]/50">
                        <div>
                          <div className="flex justify-between text-[10px] text-[#a6adc8] mb-1">
                            <span>🎙️ Volume Voix :</span>
                            <span className="font-mono font-bold text-[#89b4fa]">{Math.round(voiceVolume * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={Math.max(0, Math.min(1, voiceVolume))}
                            onChange={(e) => setVoiceVolume(parseFloat(e.target.value))}
                            className="w-full accent-[#89b4fa]"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-[10px] text-[#a6adc8] mb-1">
                            <span>🥁 Volume Fond :</span>
                            <span className="font-mono font-bold text-[#fbbf24]">{Math.round(backingVolume * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={Math.max(0, Math.min(1, backingVolume))}
                            onChange={(e) => setBackingVolume(parseFloat(e.target.value))}
                            className="w-full accent-[#fbbf24]"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-[10px] text-[#a6adc8] mb-1">
                            <span>🎚️ Pitch (Hauteur) :</span>
                            <span className="font-mono font-bold text-[#cba6f7]">
                              {voicePitch === 1.0 ? '1.0x (Neutre)' : `${voicePitch > 1.0 ? '+' : ''}${Math.round((voicePitch - 1) * 100)}% (${voicePitch.toFixed(2)}x)`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.70}
                            max={1.30}
                            step={0.02}
                            value={voicePitch}
                            onChange={(e) => setVoicePitch(parseFloat(e.target.value))}
                            className="w-full accent-[#cba6f7]"
                          />
                        </div>
                      </div>

                      {/* Option Crossfade Automatique Rapide */}
                      <div className="flex items-center justify-between pt-2 border-t border-[#313244]/50 text-[11px]">
                        <div className="flex items-center gap-1.5 text-[#a6adc8]">
                          <Waves className={`w-3.5 h-3.5 ${enableCrossfade ? 'text-[#a6e3a1]' : 'text-[#6c7086]'}`} />
                          <span className="font-medium">Crossfade automatique ({crossfadeDuration.toFixed(1)}s) :</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEnableCrossfade(!enableCrossfade)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                              enableCrossfade
                                ? 'bg-[#a6e3a1]/20 text-[#a6e3a1] border border-[#a6e3a1]/40'
                                : 'bg-[#313244] text-[#a6adc8] hover:text-white'
                            }`}
                          >
                            {enableCrossfade ? '✓ Activé' : 'Désactivé'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Barre de commandes épurée : Écouter, Enregistrer, Mixer, + Importer */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                  {/* Bouton Écouter */}
                  <button
                    type="button"
                    onClick={handlePreview}
                    disabled={isGenerating || !text.trim()}
                    className="py-2.5 px-3 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                    title="Écouter l'aperçu vocal"
                  >
                    {isGenerating ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Génération...</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Écouter</span>
                      </>
                    )}
                  </button>

                  {/* Bouton Enregistrer */}
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentAudioUrl && !text.trim()) {
                        showToast("Saisissez d'abord du texte ou générez un audio avant d'enregistrer.", "error");
                        return;
                      }
                      setShowSaveSection(prev => !prev);
                    }}
                    disabled={!text.trim() && !currentAudioUrl}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
                      showSaveSection
                        ? 'bg-[#a6e3a1] text-[#11111b]'
                        : 'bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] border border-[#a6e3a1]/30'
                    }`}
                    title="Enregistrer dans la bibliothèque"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Enregistrer</span>
                  </button>

                  {/* Bouton Fond Sonore & Mixage */}
                  <button
                    type="button"
                    onClick={() => setShowMixer(prev => !prev)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 border ${
                      showMixer || activeBackingTrack
                        ? 'bg-gradient-to-r from-[#d97706] to-[#fbbf24] text-[#1c0f04] border-[#fbbf24]'
                        : 'bg-[#313244] hover:bg-[#45475a] text-[#fbbf24] border-[#fbbf24]/30'
                    }`}
                    title="Ouvrir le studio de composition, de choix du fond sonore et de mixage"
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>{activeBackingTrack ? '🎵 Fond Actif' : '🎵 Fond Sonore & Mixage'}</span>
                    {activeBackingTrack && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-0.5" />
                    )}
                  </button>

                  {/* Bouton + Importer */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2.5 px-3 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] hover:text-[#89b4fa] font-bold text-xs border border-[#45475a] hover:border-[#89b4fa]/50 shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                    title="Importer un fichier texte (.txt, .md) ou audio"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#89b4fa]" />
                    <span>+ Importer</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.text,audio/*"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                </div>

                {statusMsg && (
                  <div className="text-xs text-center text-[#a6adc8] italic">
                    {statusMsg}
                  </div>
                )}

                {/* Panneau d'enregistrement dans la bibliothèque */}
                {showSaveSection && (
                  <div className="p-4 rounded-xl bg-[#181825] border border-[#a6e3a1]/40 space-y-3 animate-fadeIn shadow-lg">
                    <div className="flex items-center justify-between text-xs font-bold text-[#a6e3a1]">
                      <span className="flex items-center gap-1.5"><Save className="w-4 h-4" /> Enregistrer dans la Bibliothèque</span>
                      <button
                        type="button"
                        onClick={() => setShowSaveSection(false)}
                        className="text-[#a6adc8] hover:text-white"
                      >
                        ✕
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">Nom du fichier / piste :</label>
                      <input
                        type="text"
                        value={saveTitle}
                        onChange={(e) => setSaveTitle(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs font-medium focus:outline-none focus:border-[#a6e3a1]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">Dossier / Projet cible :</label>
                      <select
                        value={selectedProject}
                        onChange={(e) => setSelectedProject(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs"
                      >
                        {Object.keys(library).map(proj => (
                          <option key={proj} value={proj}>{proj}</option>
                        ))}
                        <option value="__NEW__">+ Créer un nouveau projet...</option>
                      </select>

                      {selectedProject === '__NEW__' && (
                        <input
                          type="text"
                          value={newProjectName}
                          onChange={(e) => setNewProjectName(e.target.value)}
                          placeholder="Nom du nouveau projet..."
                          className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs mt-2"
                        />
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveToLibrary}
                      className="w-full py-2.5 rounded-xl bg-[#a6e3a1] text-[#11111b] font-bold text-xs text-center shadow hover:opacity-90 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Confirmer l'enregistrement (Studio RidiaLArt-Vision)</span>
                    </button>
                  </div>
                )}

                {/* Lecteur Audio, Synesthésie Plastique & Découpe */}
                {currentAudioUrl && (
                  <div className="pt-2 space-y-3 animate-fadeIn">
                    <audio
                      ref={audioRef}
                      controls
                      className={`w-full ${themeMode === 'ridialart' ? 'accent-[#fbbf24]' : 'accent-[#89b4fa]'}`}
                      src={currentAudioUrl}
                      onPlay={() => setIsAudioPlaying(true)}
                      onPause={() => {
                        setIsAudioPlaying(false);
                        if (isLiveMixPlaying) {
                          if (backingAudioRef.current) backingAudioRef.current.pause();
                          setIsBackingTrackPlaying(false);
                          setIsLiveMixPlaying(false);
                        }
                      }}
                      onEnded={() => {
                        setIsAudioPlaying(false);
                        if (isLiveMixPlaying) {
                          if (backingAudioRef.current) backingAudioRef.current.pause();
                          setIsBackingTrackPlaying(false);
                          setIsLiveMixPlaying(false);
                        }
                      }}
                    />

                    {/* RIDIALART PLASTIC SYNESTHESIA CANVAS */}
                    {themeMode === 'ridialart' && (
                      <PlasticSynesthesiaCanvas
                        audioElement={audioRef.current}
                        audioUrl={currentAudioUrl}
                        isPlaying={isAudioPlaying}
                        themeMode={themeMode}
                        title={saveTitle || 'Voix_VoxArt'}
                      />
                    )}

                    {/* TRIMMER RANGE SLIDER UI */}
                    <div className="bg-[#313244]/60 p-3.5 rounded-xl border border-[#45475a] space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#89b4fa]">
                        <span className="flex items-center gap-1.5"><Scissors className="w-3.5 h-3.5" /> Découpe & Silences</span>
                        <span className="tabular-nums text-[11px] text-[#a6adc8]">{formatTimeDisplay(startTime)} — {formatTimeDisplay(endTime)} / {formatTimeDisplay(audioDuration)}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <div className="flex justify-between text-[10px] text-[#a6adc8] mb-1">
                            <span>Début : {formatTimeDisplay(startTime)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={audioDuration || 1}
                            step={0.05}
                            value={startTime}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (val < endTime) setStartTime(val);
                            }}
                            className="w-full accent-[#89b4fa]"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-[10px] text-[#a6adc8] mb-1">
                            <span>Fin : {formatTimeDisplay(endTime)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={audioDuration || 1}
                            step={0.05}
                            value={endTime}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              if (val > startTime) setEndTime(val);
                            }}
                            className="w-full accent-[#f9e2af]"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={playTrimmedSelection}
                        className="w-full py-1.5 rounded-lg bg-[#313244] border border-[#89b4fa]/50 text-[#89b4fa] text-xs font-bold hover:bg-[#89b4fa] hover:text-[#11111b] transition-all"
                      >
                        ▶️ Écouter la sélection rognée
                      </button>
                    </div>

                    {/* SECTION: Téléchargement & Partage Réseaux Sociaux */}
                    <div className="bg-[#181825] p-4 rounded-xl border border-[#89b4fa]/30 space-y-3 shadow-lg">
                      <div className="flex items-center justify-between text-xs font-bold text-[#89b4fa]">
                        <span className="flex items-center gap-1.5"><Download className="w-4 h-4 text-[#89b4fa]" /> Téléchargement & Partage Direct</span>
                        <span className="text-[10px] bg-[#313244] px-2 py-0.5 rounded-full text-[#a6adc8]">MP3 / WAV / Réseaux</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadAudioFile('mp3')}
                          className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:opacity-90 text-white font-bold text-xs flex items-center justify-center gap-2 shadow transition-all cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>📥 Télécharger (.mp3)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadAudioFile('wav')}
                          className="py-2.5 px-3 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] border border-[#89b4fa]/40 font-bold text-xs flex items-center justify-center gap-2 shadow transition-all cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>📥 Télécharger (.wav)</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleDownloadStudioPackZip}
                        className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-600/30 via-orange-600/30 to-amber-600/30 hover:from-amber-600/40 hover:to-orange-600/40 border border-amber-500/50 text-amber-200 font-bold text-xs flex items-center justify-center gap-2 shadow transition-all cursor-pointer"
                        title="Télécharge une archive ZIP contenant la voix acapella isolée, le fond sonore, le master ducké et les sous-titres SRT"
                      >
                        <Package className="w-4 h-4 text-[#fbbf24]" />
                        <span>📦 Télécharger Pack Studio Multipiste (Voix + Fond + Mix + SRT)</span>
                      </button>

                      <div className="pt-2 border-t border-[#45475a]/60 space-y-2">
                        <div className="text-[11px] font-semibold text-[#a6adc8] flex items-center gap-1">
                          <Share2 className="w-3.5 h-3.5 text-[#fbbf24]" /> Partager sur les réseaux sociaux :
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleShareSocial('whatsapp')}
                            className="py-2 px-2 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold hover:bg-emerald-950 transition-all flex items-center justify-center gap-1"
                            title="WhatsApp"
                          >
                            <span>💬 WhatsApp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareSocial('twitter')}
                            className="py-2 px-2 rounded-lg bg-blue-950/60 border border-blue-500/40 text-blue-200 text-[11px] font-bold hover:bg-blue-950 transition-all flex items-center justify-center gap-1"
                            title="X / Twitter"
                          >
                            <span>🐦 X</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareSocial('facebook')}
                            className="py-2 px-2 rounded-lg bg-indigo-950/60 border border-indigo-500/40 text-indigo-200 text-[11px] font-bold hover:bg-indigo-950 transition-all flex items-center justify-center gap-1"
                            title="Facebook"
                          >
                            <span>📘 Facebook</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareSocial('linkedin')}
                            className="py-2 px-2 rounded-lg bg-sky-950/60 border border-sky-500/40 text-sky-200 text-[11px] font-bold hover:bg-sky-950 transition-all flex items-center justify-center gap-1"
                            title="LinkedIn"
                          >
                            <span>🔗 LinkedIn</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareSocial('telegram')}
                            className="py-2 px-2 rounded-lg bg-cyan-950/60 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold hover:bg-cyan-950 transition-all flex items-center justify-center gap-1"
                            title="Telegram"
                          >
                            <span>✈️ Telegram</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareSocial('native')}
                            className="py-2 px-2 rounded-lg bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-[11px] font-bold hover:bg-[#45475a] transition-all flex items-center justify-center gap-1"
                            title="Partager via l'appareil"
                          >
                            <span>📤 Partager</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* STUDIO DE FOND SONORE & MIXAGE (COMPOSITION, PRESETS, BIBLIO, PITCH, MIX) */}
                {showMixer && (
                  <ErrorBoundary moduleName="Studio Fond Sonore & Mixage" onResetToHome={() => setShowMixer(false)} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
                    <BackgroundMusicStudio
                      activeBackingTrack={activeBackingTrack}
                      setActiveBackingTrack={setActiveBackingTrack}
                      voiceVolume={voiceVolume}
                      setVoiceVolume={setVoiceVolume}
                      backingVolume={backingVolume}
                      setBackingVolume={setBackingVolume}
                      voicePitch={voicePitch}
                      setVoicePitch={setVoicePitch}
                      enableCrossfade={enableCrossfade}
                      setEnableCrossfade={setEnableCrossfade}
                      crossfadeDuration={crossfadeDuration}
                      setCrossfadeDuration={setCrossfadeDuration}
                      loopEnabled={backingLoopEnabled}
                      setLoopEnabled={handleToggleBackingLoop}
                      loopCrossfadeDuration={loopCrossfadeDuration}
                      setLoopCrossfadeDuration={handleSetLoopCrossfadeDuration}
                      enableLoopCrossfade={enableLoopCrossfade}
                      setEnableLoopCrossfade={handleToggleLoopCrossfade}
                      currentAudioBlob={currentAudioBlob}
                      onPreviewMix={handlePreviewMix}
                      isPreviewingMix={isPreviewingMix}
                      onMixAndRecordFinal={handleMixAndRecordFinal}
                      isMixingFinal={isMixingFinal}
                      previewMixUrl={previewMixUrl}
                      isPreviewPlaying={isPreviewPlaying}
                      onTogglePreviewPlay={handleTogglePreviewPlay}
                      onStopPreview={handleStopPreview}
                      library={library}
                      onOpenRhythmStudio={() => setCurrentView('rhythm_studio')}
                      showToast={showToast}
                      onClose={() => setShowMixer(false)}
                    />
                  </ErrorBoundary>
                )}

                {/* Barre récapitulative compacte du fond sonore actif lorsque le panneau est fermé */}
                {activeBackingTrack && !showMixer && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#181825] border border-[#fbbf24]/30 text-xs shadow-md animate-fadeIn">
                    <div className="flex items-center gap-2.5 truncate">
                      <Disc className={`w-4 h-4 text-[#fbbf24] shrink-0 ${isBackingTrackPlaying ? 'animate-spin' : ''}`} />
                      <div className="truncate">
                        <span className="text-[#a6adc8] text-[11px] block sm:inline mr-1">Fond sonore actif :</span>
                        <span className="text-[#f9e2af] font-bold truncate">{activeBackingTrack.title}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (backingAudioRef.current) {
                            if (isBackingTrackPlaying) backingAudioRef.current.pause();
                            else backingAudioRef.current.play().catch(() => {});
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#d97706] text-[#1c0f04] hover:bg-[#fbbf24] transition-all flex items-center gap-1 shadow"
                      >
                        {isBackingTrackPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
                        <span>{isBackingTrackPlaying ? 'Pause' : 'Écouter'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMixer(true)}
                        className="py-1 px-2.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#fbbf24] font-bold text-xs transition-all border border-[#fbbf24]/30"
                      >
                        🎛️ Mixer / Changer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (backingAudioRef.current) backingAudioRef.current.pause();
                          setActiveBackingTrack(null);
                          setIsBackingTrackPlaying(false);
                          showToast("Fond sonore retiré.", "info");
                        }}
                        className="p-1 text-red-400 hover:bg-red-500/20 rounded-lg text-xs"
                        title="Retirer le fond sonore"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : homeMode === 'batch' ? (
              /* BATCH PROCESSING MODE */
              <div className="space-y-4 animate-fadeIn">
                {/* Project & Configuration Card */}
                <div className="bg-[#313244]/50 p-4 rounded-xl border border-[#45475a] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#89b4fa] flex items-center gap-1.5">
                      <Folder className="w-4 h-4" /> Projet & Organisation de la file d'attente
                    </span>
                    <span className="text-[10px] text-[#f9e2af] bg-[#313244] px-2 py-0.5 rounded-full font-mono">
                      Archivage automatique
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#a6adc8] mb-1">
                      📁 Nom du projet cible dans la Bibliothèque :
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={batchTargetProject}
                        onChange={(e) => setBatchTargetProject(e.target.value)}
                        placeholder="Nom du projet cible..."
                        className="p-2.5 rounded-xl bg-[#1e1e2e] border border-[#45475a] text-[#cdd6f4] text-xs font-medium"
                      />
                      {Object.keys(library).length > 0 && (
                        <select
                          onChange={(e) => {
                            if (e.target.value) setBatchTargetProject(e.target.value);
                          }}
                          className="p-2.5 rounded-xl bg-[#1e1e2e] border border-[#45475a] text-[#cdd6f4] text-xs"
                          defaultValue=""
                        >
                          <option value="" disabled>Choisir un projet existant...</option>
                          {Object.keys(library).map(p => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#45475a]/40">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#cdd6f4]">
                      <input
                        type="checkbox"
                        checked={batchCompressMp3}
                        onChange={(e) => setBatchCompressMp3(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#89b4fa]"
                      />
                      <span>🗜️ Optimiser & Compresser les clips MP3 dans la Bibliothèque (Réduction taille ~50-70%)</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#45475a]/40">
                    <div>
                      <label className="block text-xs font-semibold text-[#a6adc8] mb-1">
                        🏷️ Préfixe des noms de clips :
                      </label>
                      <input
                        type="text"
                        value={batchPrefix}
                        onChange={(e) => {
                          setBatchPrefix(e.target.value);
                          if (batchRawText) splitTextIntoBatchQueue(batchRawText, e.target.value, batchDelimiter, batchCustomDelimiter);
                        }}
                        placeholder="ex: Clip, Piste, Chapitre"
                        className="w-full p-2 rounded-lg bg-[#1e1e2e] border border-[#45475a] text-[#cdd6f4] text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#a6adc8] mb-1">
                        ✂️ Règle de découpage :
                      </label>
                      <select
                        value={batchDelimiter}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setBatchDelimiter(val);
                          if (batchRawText) splitTextIntoBatchQueue(batchRawText, batchPrefix, val, batchCustomDelimiter);
                        }}
                        className="w-full p-2 rounded-lg bg-[#1e1e2e] border border-[#45475a] text-[#cdd6f4] text-xs"
                      >
                        <option value="paragraphs">Paragraphes (Saut double \n\n)</option>
                        <option value="lines">Ligne par ligne (Saut simple \n)</option>
                        <option value="custom">Séparateur personnalisé</option>
                      </select>
                      {batchDelimiter === 'custom' && (
                        <input
                          type="text"
                          value={batchCustomDelimiter}
                          onChange={(e) => {
                            setBatchCustomDelimiter(e.target.value);
                            if (batchRawText) splitTextIntoBatchQueue(batchRawText, batchPrefix, 'custom', e.target.value);
                          }}
                          placeholder="Séparateur (ex: --- ou ###)"
                          className="w-full p-1.5 mt-1.5 rounded-lg bg-[#1e1e2e] border border-[#45475a] text-[#cdd6f4] text-xs font-mono"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Text Input & File Import */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-[#a6adc8]">
                      📄 Manuscrit ou texte long à découper :
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        ref={batchFileInputRef}
                        accept=".txt,.md,.srt,text/plain"
                        onChange={handleImportBatchFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => batchFileInputRef.current?.click()}
                        className="px-2.5 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] border border-[#89b4fa]/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Importer un fichier (.txt, .md)</span>
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={batchRawText}
                    onChange={(e) => {
                      setBatchRawText(e.target.value);
                      splitTextIntoBatchQueue(e.target.value);
                    }}
                    placeholder="Collez ou tapez ici votre texte complet divisé par paragraphes...&#10;&#10;Chaque paragraphe deviendra automatiquement un clip audio dans la file d'attente !"
                    className="w-full h-36 p-3 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs font-sans resize-y"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#a6adc8]">
                    <span>{batchRawText.length} caractères • {batchQueue.length} clip(s) prêt(s)</span>
                    {batchRawText && (
                      <button
                        type="button"
                        onClick={() => {
                          setBatchRawText('');
                          setBatchQueue([]);
                        }}
                        className="text-red-400 hover:underline"
                      >
                        Effacer le texte
                      </button>
                    )}
                  </div>
                </div>

                {/* Batch Queue & Production Section */}
                {batchQueue.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-[#313244]">
                    {/* Stats Dashboard */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                      <div className="bg-[#313244] p-2 rounded-xl border border-[#45475a]/30">
                        <div className="text-[10px] text-[#a6adc8]">Total Clips</div>
                        <div className="font-bold text-[#89b4fa]">{batchQueue.length}</div>
                      </div>
                      <div className="bg-[#313244] p-2 rounded-xl border border-[#45475a]/30">
                        <div className="text-[10px] text-[#a6adc8]">Terminés</div>
                        <div className="font-bold text-[#a6e3a1]">{batchCompletedCount}</div>
                      </div>
                      <div className="bg-[#313244] p-2 rounded-xl border border-[#45475a]/30">
                        <div className="text-[10px] text-[#a6adc8]">En attente</div>
                        <div className="font-bold text-[#f9e2af]">{batchPendingCount}</div>
                      </div>
                      <div className="bg-[#313244] p-2 rounded-xl border border-[#45475a]/30">
                        <div className="text-[10px] text-[#a6adc8]">Erreurs</div>
                        <div className="font-bold text-[#f38ba8]">{batchErrorCount}</div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#a6adc8]">Progression de la synthèse :</span>
                        <span className="font-mono font-bold text-[#89b4fa]">
                          {Math.round((batchCompletedCount / batchQueue.length) * 100)}% ({batchCompletedCount}/{batchQueue.length})
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-[#313244] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#89b4fa] to-[#a6e3a1] transition-all duration-300 rounded-full"
                          style={{ width: `${(batchCompletedCount / batchQueue.length) * 100}%` }}
                        />
                      </div>
                    </div>

                    {/* Live Processing / Rate Limit Alert */}
                    {batchIsRunning && (
                      <div className="bg-[#313244] p-3 rounded-xl border border-[#89b4fa]/40 flex items-center justify-between text-xs animate-pulse">
                        <div className="flex items-center gap-2 text-[#89b4fa] font-semibold">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Synthèse du clip {batchCurrentIndex + 1}/{batchQueue.length} ({batchQueue[batchCurrentIndex]?.name})...</span>
                        </div>
                        {batchDelayCountdown > 0 && (
                          <div className="text-[#fab387] font-mono text-[11px] bg-[#1e1e2e] px-2 py-0.5 rounded-full border border-[#fab387]/30">
                            ⏱️ Anti-quota: {batchDelayCountdown}s
                          </div>
                        )}
                      </div>
                    )}

                    {/* Control Buttons */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {!batchIsRunning ? (
                        <button
                          type="button"
                          onClick={runBatchQueue}
                          disabled={batchPendingCount === 0}
                          className="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Lancer la génération ({batchPendingCount} restant{batchPendingCount > 1 ? 's' : ''})</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopBatchQueue}
                          className="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
                        >
                          <Square className="w-4 h-4 fill-current" />
                          <span>Arrêter la file d'attente</span>
                        </button>
                      )}

                      {batchCompletedCount > 0 && (
                        <>
                          {batchSequentialPlayingIndex === null ? (
                            <button
                              type="button"
                              onClick={() => playSequentialBatch(0)}
                              className="py-2.5 px-3 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] border border-[#89b4fa]/40 font-semibold text-xs flex items-center gap-1.5 transition-all"
                              title="Écouter tous les clips terminés dans l'ordre"
                            >
                              <PlayCircle className="w-4 h-4" />
                              <span>Écouter la suite</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={stopSequentialBatch}
                              className="py-2.5 px-3 rounded-xl bg-[#fab387]/20 text-[#fab387] border border-[#fab387]/40 font-semibold text-xs flex items-center gap-1.5 transition-all"
                            >
                              <PauseCircle className="w-4 h-4" />
                              <span>Pause écoute</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              const projData = library[batchTargetProject.trim() || 'Projet_Lots'];
                              if (projData) {
                                exportProjectAsZip(batchTargetProject.trim() || 'Projet_Lots', projData);
                              } else {
                                showToast("Le projet n'est pas encore enregistré dans la bibliothèque.", "info");
                              }
                            }}
                            className="py-2.5 px-3 rounded-xl bg-[#a6e3a1]/20 hover:bg-[#a6e3a1]/30 text-[#a6e3a1] border border-[#a6e3a1]/40 font-semibold text-xs flex items-center gap-1.5 transition-all"
                            title="Exporter l'archive ZIP du projet complet (MP3 + TXT + SRT)"
                          >
                            <Package className="w-4 h-4" />
                            <span>Exporter ZIP</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setCurrentView('library')}
                        className="py-2.5 px-3 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] border border-[#45475a] font-semibold text-xs flex items-center gap-1.5 transition-all"
                      >
                        <Folder className="w-4 h-4" />
                        <span>Biblio</span>
                      </button>
                    </div>

                    {/* Sequential Continuous Player Banner */}
                    <audio ref={batchAudioPlayerRef} className="hidden" />
                    {batchSequentialPlayingIndex !== null && (
                      <div className="bg-[#181825] p-2.5 rounded-xl border border-[#89b4fa]/40 flex items-center justify-between text-xs text-[#89b4fa]">
                        <div className="flex items-center gap-2 truncate">
                          <Volume2 className="w-4 h-4 animate-bounce shrink-0" />
                          <span className="truncate">
                            Lecture en continu : <strong>{batchQueue[batchSequentialPlayingIndex]?.name}</strong> ({batchSequentialPlayingIndex + 1}/{batchQueue.length})
                          </span>
                        </div>
                        <button
                          onClick={stopSequentialBatch}
                          className="text-xs text-red-400 hover:text-red-300 font-semibold shrink-0 ml-2"
                        >
                          Arrêter
                        </button>
                      </div>
                    )}

                    {/* Queue Items List */}
                    <div className="space-y-2 pt-1 max-h-[420px] overflow-y-auto pr-1">
                      {batchQueue.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`p-3 rounded-xl border transition-all text-xs space-y-2 ${
                            item.status === 'generating'
                              ? 'bg-[#313244] border-[#89b4fa] shadow-md shadow-[#89b4fa]/10'
                              : item.status === 'completed'
                              ? 'bg-[#1e1e2e] border-[#a6e3a1]/30'
                              : item.status === 'error'
                              ? 'bg-[#1e1e2e] border-red-500/40'
                              : 'bg-[#1e1e2e] border-[#313244]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#313244] text-[#a6adc8]">
                                #{idx + 1}
                              </span>
                              <input
                                type="text"
                                value={item.name}
                                disabled={batchIsRunning}
                                onChange={(e) => updateBatchItemName(idx, e.target.value)}
                                className="font-bold text-xs bg-transparent border-b border-transparent hover:border-[#89b4fa] focus:border-[#89b4fa] outline-none text-[#89b4fa] w-24 sm:w-32"
                              />
                              <span className="text-[10px] text-[#6c7086]">
                                ({item.text.length} car.)
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              {/* Status Badge */}
                              {item.status === 'pending' && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#313244] text-[#a6adc8] font-medium">
                                  ⏳ En attente
                                </span>
                              )}
                              {item.status === 'generating' && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#89b4fa]/20 text-[#89b4fa] font-bold animate-pulse flex items-center gap-1">
                                  <RefreshCw className="w-2.5 h-2.5 animate-spin" /> Synthèse...
                                </span>
                              )}
                              {item.status === 'completed' && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#a6e3a1]/20 text-[#a6e3a1] font-bold flex items-center gap-1">
                                  <Check className="w-2.5 h-2.5" /> Prêt
                                </span>
                              )}
                              {item.status === 'error' && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] bg-red-500/20 text-red-400 font-bold">
                                  ❌ Erreur
                                </span>
                              )}

                              {/* Completed Audio Actions */}
                              {item.status === 'completed' && item.audioUrl && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (batchAudioPlayerRef.current) {
                                        batchAudioPlayerRef.current.src = item.audioUrl!;
                                        batchAudioPlayerRef.current.play();
                                        setBatchSequentialPlayingIndex(idx);
                                      }
                                    }}
                                    className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded text-[11px] font-medium"
                                    title="Écouter ce clip"
                                  >
                                    ▶️
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (item.audioUrl) {
                                        void triggerUrlSourceDownload(item.audioUrl, `${item.name}.mp3`, { convertToMp3: true });
                                      }
                                    }}
                                    className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] rounded text-[11px]"
                                    title="Télécharger MP3"
                                  >
                                    ⬇️
                                  </button>
                                </>
                              )}

                              {/* Error Retry */}
                              {item.status === 'error' && (
                                <button
                                    type="button"
                                    onClick={() => retrySingleBatchItem(idx)}
                                    className="px-2 py-0.5 bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded text-[11px] font-semibold"
                                  >
                                    🔄 Réessayer
                                  </button>
                              )}

                              {/* Delete button */}
                              {!batchIsRunning && (
                                <button
                                  type="button"
                                  onClick={() => removeBatchItem(idx)}
                                  className="p-1 rounded text-[#6c7086] hover:text-red-400 hover:bg-[#313244]"
                                  title="Supprimer de la file"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Paragraph Text Preview */}
                          <p className="text-[11px] text-[#a6adc8] leading-relaxed bg-[#181825] p-2 rounded-lg border border-[#313244]/50 line-clamp-3">
                            {item.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* AFRICAN RHYTHM STUDIO VIEW (COMPOSITION, EFFETS, EXPORT WAV & BIBLIO) */}
        {currentView === 'rhythm_studio' && (
          <ErrorBoundary moduleName="Atelier Rythmes" onResetToHome={() => setCurrentView('home')} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
            <AfricanRhythmStudio
              onBackToStudio={() => setCurrentView('home')}
              onSaveToLibrary={handleSaveRhythmToLibrary}
              onUseAsBackingTrack={handleUseRhythmAsBackingTrack}
              existingProjects={Object.keys(library)}
              initialComposition={studioComposition}
            />
          </ErrorBoundary>
        )}

        {/* SLAM & POETRY STUDIO VIEW */}
        {(currentView === 'slam_poetry' || (interfaceMode === 'hub' && hashRoute === 'slam_poetry')) && (
          <ErrorBoundary moduleName="Slam & Poésie" onResetToHome={() => navigateHash('home')} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
            <SlamPoetryStudio
              apiKey={apiKey}
              customVoices={customVoices}
              library={library}
              addToast={showToast}
              onCreateProject={(projName) => {
                const trimmed = projName.trim();
                if (!trimmed) return;
                if (library[trimmed]) return;
                const updated: Record<string, ProjectData> = {
                  ...library,
                  [trimmed]: { audios: [], texts: [], videos: [], images: [] },
                };
                void saveLibraryToStorage(updated);
              }}
              onSaveAssetToProject={(proj, cat, name, data, subCategory) => {
                handleSaveAnyToLibrary(proj, cat, name, data, subCategory);
                showToast(`"${name}" enregistré dans "${proj}" !`, 'success');
              }}
              onBackToHome={() => navigateHash('home')}
              onGoBack={goBack}
              onOpenVoiceSettings={() => navigateHash('settings')}
            />
          </ErrorBoundary>
        )}

        {/* LIVRE DES ÉCRITS & STUDIO FLOW MUSIC VIEW */}
        {(currentView === 'writings_book' || (interfaceMode === 'hub' && hashRoute === 'writings_book')) && (
          <ErrorBoundary moduleName="Livre des Écrits & Flow" onResetToHome={() => navigateHash('home')} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
            <WritingsBookFlowStudio
              library={library}
              currentDraftText={text}
              selectedProject={selectedProject}
              apiKey={apiKey}
              defaultVoiceName={voiceName}
              customVoices={customVoices}
              defaultLanguage={language}
              defaultModel={model as 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'}
              defaultGender={gender}
              defaultStyle={style}
              onSaveToLibrary={handleSaveAnyToLibrary}
              onSendToVocalStudio={(passage) => {
                setText(passage);
                if (interfaceMode === 'hub') navigateHash('vocal_single');
                else {
                  setCurrentView('home');
                  setHomeMode('single');
                }
                showToast('Texte transféré dans le Studio Vocal.', 'success');
              }}
              onSendToSlamStudio={(entryTitle, passage) => {
                const targetProj =
                  selectedProject && selectedProject !== '__NEW__'
                    ? selectedProject
                    : Object.keys(library)[0] || 'Slam_Poésie';
                handleSaveAnyToLibrary(targetProj, 'texts', entryTitle, passage, 'script');
                setText(passage);
                if (interfaceMode === 'hub') navigateHash('slam_poetry');
                else setCurrentView('slam_poetry');
                showToast(`« ${entryTitle} » enregistré dans « ${targetProj} » et ouvert pour Slam & Poésie.`, 'success');
              }}
              addToast={showToast}
            />
          </ErrorBoundary>
        )}

        {/* LIBRARY VIEW */}
        {currentView === 'library' && interfaceMode === 'hub' && (
          <LibraryHubView
            library={library}
            folders={libraryFolders}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onMoveProjectToFolder={handleMoveProjectToFolder}
            defaultCategoryFilter={defaultLibraryFilter}
            onCategoryFilterChange={(cat) => handleChangeDefaultLibraryFilter(cat, false)}
            newProjectName={libNewProjectName}
            onNewProjectNameChange={setLibNewProjectName}
            onCreateProject={handleCreateLibraryProject}
            onRenameProject={renameProject}
            onDeleteProject={(proj) => {
              openConfirmDialog(
                "Supprimer le projet",
                `Êtes-vous sûr de vouloir supprimer définitivement le projet "${proj}" et tout son contenu ?`,
                () => {
                  const updated = { ...library };
                  delete updated[proj];
                  void saveLibraryToStorage(updated);
                  showToast(`Projet "${proj}" supprimé.`, "info");
                }
              );
            }}
            onExportProjectJson={exportProjectAsJson}
            onExportProjectZip={exportProjectAsZip}
            onExportAllDatabaseJson={() => {
              const backupBlob = new Blob([JSON.stringify(library, null, 2)], { type: 'application/json;charset=utf-8' });
              void triggerSafeDownload(backupBlob, `voxart_database_backup_${new Date().toISOString().slice(0, 10)}.json`);
              showToast("Base de données téléchargée avec succès sur votre appareil !", "success");
            }}
            onImportProjectJson={handleImportProjectJson}
            onPlayAudio={async (dataUrl) => {
              const { buffer, mimeType } = await readSourceUrlToArrayBuffer(dataUrl);
              const blob = new Blob([buffer], { type: mimeType || 'audio/wav' });
              const url = URL.createObjectURL(blob);
              setCurrentAudioBlob(blob);
              setCurrentAudioUrl(url);
              navigateHash('vocal_single');
              setTimeout(() => {
                if (audioRef.current) {
                  audioRef.current.src = url;
                  audioRef.current.play().catch(() => {});
                }
              }, 80);
            }}
            onRenameAudio={renameAudioItem}
            onShareAudio={shareAudioItem}
            onExportAudioWav={async (dataUrl, filename, metadata) => {
              try {
                await exportAudioDataAsWav(dataUrl, filename, metadata);
                showToast(`Audio "${filename}" exporté en WAV !`, "success");
              } catch {
                showToast("Erreur lors de l'export WAV de ce fichier.", "error");
              }
            }}
            onExportAudioM4a={async (dataUrl, filename, metadata) => {
              try {
                await exportAudioDataAsM4a(dataUrl, filename, metadata);
                showToast(`Audio "${filename}" converti et exporté en M4A (AAC) !`, "success");
              } catch (err: unknown) {
                const msg = err instanceof Error && err.message ? err.message : "Erreur lors de la conversion M4A.";
                showToast(msg, "error");
                throw err;
              }
            }}
            onExportAudioMp3={async (dataUrl, filename, metadata) => {
              try {
                await exportAudioDataAsMp3(dataUrl, filename, metadata);
                showToast(`Audio "${filename}" exporté en .MP3 universel !`, "success");
              } catch (err: unknown) {
                const msg = err instanceof Error && err.message ? err.message : "Erreur lors de l'encodage MP3.";
                showToast(msg, "error");
                throw err;
              }
            }}
            onDeleteAudio={(proj, idx) => {
              const updated = { ...library };
              if (updated[proj]) {
                updated[proj] = {
                  ...updated[proj],
                  audios: updated[proj].audios.filter((_, i) => i !== idx),
                };
                void saveLibraryToStorage(updated);
              }
            }}
            onEditRhythm={(itemName) => {
              try {
                const savedComps = JSON.parse(localStorage.getItem('voxart_saved_compositions') || '{}');
                if (savedComps[itemName]) {
                  setStudioComposition(savedComps[itemName]);
                }
              } catch {
                // ignore
              }
              setCurrentView('rhythm_studio');
            }}
            onUseAudioAsBackingTrack={(dataUrl, itemName) => {
              setActiveBackingTrack({ url: dataUrl, title: itemName });
              setIsBackingTrackPlaying(false);
              showToast(`Boucle "${itemName}" chargée comme accompagnement du studio vocal !`, "success");
              navigateHash('vocal_single');
            }}
            onCopyScript={handleCopyScript}
            onCopyAllScripts={async (proj, texts) => {
              const allText = texts
                .map((t) => {
                  const clean = t.content.includes('----------------------------------------\n\n')
                    ? t.content.split('----------------------------------------\n\n')[1]
                    : t.content;
                  return (clean || t.content).trim();
                })
                .filter(Boolean)
                .join('\n\n---\n\n');
              await copyToClipboard(allText);
              setCopiedScriptId(`section-${proj}`);
              setTimeout(() => setCopiedScriptId(null), 2000);
            }}
            copiedScriptId={copiedScriptId}
            onUseScriptInStudio={handleUseScriptInStudio}
            onRenameText={renameTextItem}
            onShareText={shareTextItem}
            onDeleteText={(proj, idx) => {
              const updated = { ...library };
              if (updated[proj]) {
                updated[proj] = {
                  ...updated[proj],
                  texts: updated[proj].texts.filter((_, i) => i !== idx),
                };
                void saveLibraryToStorage(updated);
              }
            }}
            onDownloadTextSrt={(content, filename, projectName) => {
              const srtRe = /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/;
              const srt = srtRe.test(content || '') ? content : generateSRT(content);
              const baseName = (filename || 'sous_titres').replace(/\.(txt|srt|vtt)$/i, '').trim() || 'sous_titres';
              const srtFileName = `${baseName}.srt`;
              const blob = new Blob([srt], { type: 'application/x-subrip;charset=utf-8' });
              void triggerSafeDownload(blob, srtFileName);

              if (projectName && library[projectName]) {
                const updated = { ...library };
                const existingTexts = [...(updated[projectName].texts || [])];
                const existingIdx = existingTexts.findIndex(
                  (t) => t.name.toLowerCase() === srtFileName.toLowerCase()
                );
                const nowIso = new Date().toISOString();
                if (existingIdx >= 0) {
                  existingTexts[existingIdx] = {
                    ...existingTexts[existingIdx],
                    content: srt,
                    subCategory: 'sous_titres',
                    createdAt: nowIso,
                  };
                } else {
                  existingTexts.push({
                    id: Date.now() + Math.floor(Math.random() * 1000),
                    name: srtFileName,
                    content: srt,
                    subCategory: 'sous_titres',
                    createdAt: nowIso,
                  });
                }
                updated[projectName] = {
                  ...updated[projectName],
                  texts: existingTexts,
                  updatedAt: nowIso,
                };
                void saveLibraryToStorage(updated);
                showToast(`« ${srtFileName} » enregistré dans la rubrique SRT et téléchargé !`, 'success');
              }
            }}
            onUploadVideo={handleVideoUpload}
            onWatchVideo={(url, title) => setActiveVideoModal({ url, title })}
            onDeleteVideo={(proj, idx) => {
              const updated = { ...library };
              if (updated[proj]?.videos) {
                updated[proj] = {
                  ...updated[proj],
                  videos: updated[proj].videos!.filter((_, i) => i !== idx),
                };
                void saveLibraryToStorage(updated);
                showToast("Vidéo supprimée.", "info");
              }
            }}
            onUploadImage={handleImageUpload}
            onRenameImage={renameImageItem}
            onDeleteImage={(proj, idx) => {
              const updated = { ...library };
              if (updated[proj]?.images) {
                updated[proj] = {
                  ...updated[proj],
                  images: updated[proj].images!.filter((_, i) => i !== idx),
                };
                void saveLibraryToStorage(updated);
                showToast("Photo supprimée.", "info");
              }
            }}
            onSaveImageToGallery={handleSaveImageToGallery}
            onOpenProjectVideoStudio={handleOpenProjectVideoStudio}
            onSaveCameraCapture={({
              projectName,
              imageName,
              imageDataUrl,
              analysisTitle,
              analysisText,
              saveAnalysisAsText,
              openInStudioAfter,
            }) => {
              const target = (projectName || 'Captures Caméra').trim();
              const updatedLib = { ...library };
              const prevProj = updatedLib[target] || {
                audios: [],
                texts: [],
                videos: [],
                images: [],
              };
              const nowIso = new Date().toISOString();
              const baseId = Date.now() + Math.floor(Math.random() * 1000);
              const nextImages = [
                ...(prevProj.images || []),
                {
                  id: baseId,
                  name: imageName,
                  data: imageDataUrl,
                  subCategory: 'photo' as MediaSubCategory,
                  createdAt: nowIso,
                },
              ];
              const nextTexts = [...(prevProj.texts || [])];
              const analysisName = `${analysisTitle || imageName.replace(/\.[^/.]+$/, '')} (Analyse)`;
              if (saveAnalysisAsText && analysisText) {
                nextTexts.push({
                  id: baseId + 1,
                  name: analysisName,
                  content: analysisText,
                  subCategory: 'prompt' as MediaSubCategory,
                  createdAt: nowIso,
                });
              }
              updatedLib[target] = {
                ...prevProj,
                images: nextImages,
                texts: nextTexts,
                updatedAt: nowIso,
              };
              void saveLibraryToStorage(updatedLib);
              void autoExportLibraryItemIfEnabled(target, 'images', imageName, imageDataUrl);
              if (saveAnalysisAsText && analysisText) {
                void autoExportLibraryItemIfEnabled(target, 'texts', analysisName, analysisText);
              }
              showToast(
                saveAnalysisAsText && analysisText
                  ? `Photo et analyse enregistrées dans « ${target} » !`
                  : `Photo enregistrée dans « ${target} » !`,
                'success'
              );
              if (openInStudioAfter && analysisText) {
                handleUseScriptInStudio(analysisText);
              }
            }}
            onSaveQuickMemo={({ projectName, name, audioDataUrl, noteText }) => {
              const target = (projectName || 'Idées').trim();
              const updatedLib = { ...library };
              const prevProj = updatedLib[target] || {
                audios: [],
                texts: [],
                videos: [],
                images: [],
              };
              const nowIso = new Date().toISOString();
              const baseId = Date.now() + Math.floor(Math.random() * 1000);
              const nextAudios = [
                ...(prevProj.audios || []),
                {
                  id: baseId,
                  name,
                  data: audioDataUrl,
                  subCategory: 'voix_off' as MediaSubCategory,
                  createdAt: nowIso,
                },
              ];
              const nextTexts = [...(prevProj.texts || [])];
              if (noteText) {
                nextTexts.push({
                  id: baseId + 1,
                  name: `${name} (Note)`,
                  content: noteText,
                  subCategory: 'script' as MediaSubCategory,
                  createdAt: nowIso,
                });
              }
              updatedLib[target] = {
                ...prevProj,
                audios: nextAudios,
                texts: nextTexts,
                updatedAt: nowIso,
              };
              void saveLibraryToStorage(updatedLib);
              void autoExportLibraryItemIfEnabled(target, 'audios', name, audioDataUrl);
              showToast(`Mémo vocal enregistré dans « ${target} » !`, 'success');
            }}
            onSaveTeleprompterRecording={({ projectName, name, dataUrl }) => {
              const target = (projectName || 'Idées').trim();
              handleSaveAnyToLibrary(target, 'audios', name, dataUrl, 'voix_off');
              showToast(`Prise scène enregistrée dans « ${target} » !`, 'success');
            }}
            onUpdateTextContent={(projectName, textId, newContent, newTitle) => {
              const updatedLib = { ...library };
              const proj = updatedLib[projectName];
              if (!proj?.texts) return;
              updatedLib[projectName] = {
                ...proj,
                texts: proj.texts.map((t) =>
                  String(t.id) === String(textId)
                    ? { ...t, name: newTitle || t.name, content: newContent }
                    : t
                ),
                updatedAt: new Date().toISOString(),
              };
              void saveLibraryToStorage(updatedLib);
              showToast('Version enregistrée avec succès.', 'success');
            }}
          />
        )}

        {currentView === 'library' && interfaceMode === 'classic' && (
          <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
            {interfaceMode === 'classic' && (
              <div className="flex flex-col items-center mb-1 text-center">
                <img
                  src={studioLogo}
                  alt="VoxArt"
                  className="w-[70px] h-[70px] rounded-full object-cover border-2 border-[#00f2ff] shadow-[0_0_15px_rgba(0,242,255,0.4)] mb-1.5 transition-transform duration-300 hover:scale-105"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (!target.dataset.triedPng) {
                      target.dataset.triedPng = 'true';
                      target.src = 'logo.png';
                    } else if (!target.dataset.triedJpg) {
                      target.dataset.triedJpg = 'true';
                      target.src = 'logo.jpg';
                    }
                  }}
                />
                <h1 className="text-xl font-bold text-[#89b4fa]">Bibliothèque VoxArt</h1>
                <div className="text-[10px] text-[#a6adc8] uppercase tracking-widest font-medium">Studio RidiaLArt-Vision</div>
              </div>
            )}
            
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1">
              {interfaceMode === 'classic' && (
                <button
                  onClick={() => setCurrentView('home')}
                  className="w-full sm:w-auto py-2 px-4 rounded-xl bg-[#313244] text-[#89b4fa] font-semibold text-xs border border-[#89b4fa]/50 hover:bg-[#89b4fa] hover:text-[#11111b] transition-all"
                >
                  ⬅️ Retour à l'accueil
                </button>
              )}

              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                <button
                  onClick={() => {
                    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(library, null, 2));
                    const downloadAnchor = document.createElement('a');
                    downloadAnchor.setAttribute("href", dataStr);
                    downloadAnchor.setAttribute("download", `voxart_database_backup_${new Date().toISOString().slice(0,10)}.json`);
                    document.body.appendChild(downloadAnchor);
                    downloadAnchor.click();
                    downloadAnchor.remove();
                    showToast("Base de données téléchargée avec succès sur votre appareil !", "success");
                  }}
                  className="w-full sm:w-auto py-2 px-4 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-500 transition-all flex items-center justify-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>💾 Télécharger la base (JSON)</span>
                </button>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".json"
                  onChange={handleImportProjectJson}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full sm:w-auto py-2 px-4 rounded-xl bg-[#fab387] text-[#11111b] font-bold text-xs hover:opacity-90 transition-all flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>📥 Importer (.json)</span>
                </button>
              </div>
            </div>

            {/* Create Project Card in Library */}
            <div className="bg-[#313244] p-4 rounded-xl border border-[#45475a] space-y-2 mt-4">
              <label className="block text-xs font-semibold text-[#89b4fa]">✨ Créer un nouveau projet :</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={libNewProjectName}
                  onChange={(e) => setLibNewProjectName(e.target.value)}
                  placeholder="Nom du nouveau projet..."
                  className="flex-1 p-2 rounded-lg bg-[#1e1e2e] border border-[#45475a] text-[#cdd6f4] text-xs"
                />
                <button
                  onClick={handleCreateLibraryProject}
                  className="px-4 py-2 bg-[#89b4fa] text-[#11111b] font-bold text-xs rounded-lg hover:bg-[#b4befe] transition-all shrink-0"
                >
                  + Créer
                </button>
              </div>
            </div>

            {/* Recherche & Filtres de Catégorie */}
            <div className="bg-[#313244]/70 p-3.5 rounded-xl border border-[#45475a] space-y-2.5 mt-4">
              <div className="relative">
                <Search className="w-4 h-4 text-[#a6adc8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={classicLibSearch}
                  onChange={(e) => setClassicLibSearch(e.target.value)}
                  placeholder="Rechercher un projet, audio, script ou vidéo..."
                  aria-label="Rechercher dans la bibliothèque"
                  className="w-full pl-9 pr-8 py-2 rounded-lg bg-[#1e1e2e] border border-[#45475a] focus:border-[#89b4fa] focus:outline-none text-[#cdd6f4] text-xs"
                />
                {classicLibSearch && (
                  <button
                    type="button"
                    onClick={() => setClassicLibSearch('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#a6adc8] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tous' },
                    { id: 'audios', label: 'Audio' },
                    { id: 'texts', label: 'Script' },
                    { id: 'images', label: 'Photo' },
                    { id: 'videos', label: 'Vidéo' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleChangeDefaultLibraryFilter(cat.id, false)}
                    className={`py-1.5 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      classicLibCategory === cat.id
                        ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa] font-bold'
                        : 'bg-[#1e1e2e] text-[#a6adc8] border-[#45475a] hover:text-[#cdd6f4]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setClassicSubCategory('all')}
                  className={`shrink-0 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                    classicSubCategory === 'all'
                      ? 'bg-[#cdd6f4] text-[#11111b] border-[#cdd6f4]'
                      : 'bg-[#1e1e2e] text-[#a6adc8] border-[#45475a] hover:text-[#cdd6f4]'
                  }`}
                >
                  Toutes sous-catégories
                </button>
                {MEDIA_SUBCATEGORY_LIST.filter(
                  (sub) => classicLibCategory === 'all' || sub.macroType === classicLibCategory
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setClassicSubCategory((prev) => (prev === sub.id ? 'all' : sub.id))}
                    className={`shrink-0 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                      classicSubCategory === sub.id
                        ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa]'
                        : 'bg-[#1e1e2e] text-[#a6adc8] border-[#45475a] hover:text-[#cdd6f4]'
                    }`}
                  >
                    {sub.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 mt-4">
              {Object.keys(library).length === 0 ? (
                <div className="text-center py-12 text-[#a6adc8] text-xs">
                  Aucun projet dans la bibliothèque VoxArt pour le moment.
                </div>
              ) : (() => {
                const q = classicLibSearch.trim().toLowerCase();
                const filteredClassicEntries = Object.keys(library)
                  .map((proj) => {
                    const pData = library[proj];
                    const projMetaMatch = !q || proj.toLowerCase().includes(q);
                    const audioEntries = (pData.audios || [])
                      .map((item, idx) => ({
                        item,
                        idx,
                        subCat: inferMediaSubCategory('audios', item.name, item.subCategory),
                      }))
                      .filter(({ item, subCat }) => {
                        if (classicSubCategory !== 'all' && subCat !== classicSubCategory) return false;
                        if (!q || projMetaMatch) return true;
                        return (
                          item.name.toLowerCase().includes(q) ||
                          getSubCategoryMeta(subCat).label.toLowerCase().includes(q)
                        );
                      });
                    const textEntries = (pData.texts || [])
                      .map((item, idx) => ({
                        item,
                        idx,
                        subCat: inferMediaSubCategory('texts', item.name, item.subCategory),
                      }))
                      .filter(({ item, subCat }) => {
                        if (classicSubCategory !== 'all' && subCat !== classicSubCategory) return false;
                        if (!q || projMetaMatch) return true;
                        return (
                          item.name.toLowerCase().includes(q) ||
                          item.content.toLowerCase().includes(q) ||
                          getSubCategoryMeta(subCat).label.toLowerCase().includes(q)
                        );
                      });
                    const imageEntries = (pData.images || [])
                      .map((item, idx) => ({
                        item,
                        idx,
                        subCat: inferMediaSubCategory('images', item.name, item.subCategory),
                      }))
                      .filter(({ item, subCat }) => {
                        if (classicSubCategory !== 'all' && subCat !== classicSubCategory) return false;
                        if (!q || projMetaMatch) return true;
                        return (
                          item.name.toLowerCase().includes(q) ||
                          getSubCategoryMeta(subCat).label.toLowerCase().includes(q)
                        );
                      });
                    const videoEntries = (pData.videos || [])
                      .map((item, idx) => ({
                        item,
                        idx,
                        subCat: inferMediaSubCategory('videos', item.name, item.subCategory),
                      }))
                      .filter(({ item, subCat }) => {
                        if (classicSubCategory !== 'all' && subCat !== classicSubCategory) return false;
                        if (!q || projMetaMatch) return true;
                        return (
                          item.name.toLowerCase().includes(q) ||
                          getSubCategoryMeta(subCat).label.toLowerCase().includes(q)
                        );
                      });

                    if (classicLibCategory === 'audios' && audioEntries.length === 0) return null;
                    if (classicLibCategory === 'texts' && textEntries.length === 0) return null;
                    if (classicLibCategory === 'images' && imageEntries.length === 0) return null;
                    if (classicLibCategory === 'videos' && videoEntries.length === 0) return null;
                    if (
                      classicSubCategory !== 'all' &&
                      audioEntries.length === 0 &&
                      textEntries.length === 0 &&
                      imageEntries.length === 0 &&
                      videoEntries.length === 0
                    ) {
                      return null;
                    }
                    if (
                      q &&
                      !projMetaMatch &&
                      audioEntries.length === 0 &&
                      textEntries.length === 0 &&
                      imageEntries.length === 0 &&
                      videoEntries.length === 0
                    ) {
                      return null;
                    }

                    return { proj, pData, audioEntries, textEntries, imageEntries, videoEntries };
                  })
                  .filter((e): e is NonNullable<typeof e> => e !== null);

                if (filteredClassicEntries.length === 0) {
                  return (
                    <div className="text-center py-10 bg-[#313244]/40 border border-dashed border-[#45475a] rounded-xl text-xs text-[#a6adc8] space-y-2">
                      <p>Aucun projet ou élément ne correspond à votre recherche.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setClassicLibSearch('');
                          setClassicSubCategory('all');
                          setClassicLibCategory('all');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] font-semibold cursor-pointer"
                      >
                        Réinitialiser les filtres
                      </button>
                    </div>
                  );
                }

                return filteredClassicEntries.map(({ proj, pData, audioEntries, textEntries, imageEntries, videoEntries }) => {
                  const showAudios = classicLibCategory === 'all' || classicLibCategory === 'audios';
                  const showTexts = classicLibCategory === 'all' || classicLibCategory === 'texts';
                  const showImages = classicLibCategory === 'all' || classicLibCategory === 'images';
                  const showVideos = classicLibCategory === 'all' || classicLibCategory === 'videos';
                  return (
                    <div key={proj} className="bg-[#313244] p-4 rounded-xl border-l-4 border-[#89b4fa] space-y-3">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#89b4fa]">📁 {proj}</h3>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenProjectVideoStudio({
                                projectName: proj,
                                videoItem: pData.videos?.[0] || null,
                                textItem: pData.texts?.[0] || null,
                                audioItem: pData.audios?.[0] || null,
                                focusSection: 'subtitles',
                              })
                            }
                            className="px-2.5 py-1 rounded bg-[#a6e3a1] text-[#11111b] text-xs font-bold hover:opacity-90 flex items-center gap-1 cursor-pointer"
                            title="Générer sous-titres, poser une voix off ou enregistrer au micro"
                          >
                            <Film className="w-3.5 h-3.5" />
                            <span>Voix Off & Sous-titres</span>
                          </button>
                          <button
                            onClick={() => renameProject(proj)}
                            className="px-2.5 py-1 rounded bg-[#313244] border border-[#89b4fa]/50 text-[#89b4fa] text-xs font-semibold hover:bg-[#89b4fa] hover:text-[#11111b]"
                          >
                            ✏️ Renommer
                          </button>
                          <button
                            onClick={() => exportProjectAsJson(proj, pData)}
                            className="px-2.5 py-1 rounded bg-[#f9e2af] text-[#11111b] text-xs font-bold hover:opacity-90 flex items-center gap-1"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Partager (JSON)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const estimatedWavBytes = (pData.audios || []).reduce((acc, a) => {
                                const idx = (a.data || '').indexOf(',');
                                return idx === -1 ? acc : acc + Math.round(((a.data.length - idx - 1) * 3) / 4);
                              }, 0);
                              setClassicExportTarget({
                                kind: 'project_zip',
                                title: `Projet « ${proj} »`,
                                projectName: proj,
                                audioCount: pData.audios?.length || 0,
                                textCount: pData.texts?.length || 0,
                                estimatedWavBytes,
                                onExecute: async ({ exportFormat, convertWavToM4a, onProgress }) => {
                                  await exportProjectAsZip(proj, pData, {
                                    exportFormat,
                                    convertWavToM4a,
                                    onProgress,
                                  });
                                },
                              });
                            }}
                            className="px-2.5 py-1 rounded bg-[#89b4fa] text-[#11111b] text-xs font-bold hover:bg-[#b4befe] flex items-center gap-1 cursor-pointer"
                            title="Exporter l'archive ZIP (M4A AAC / WAV)"
                          >
                            <Package className="w-3.5 h-3.5" />
                            <span>ZIP</span>
                          </button>
                          <button
                            onClick={() => {
                              openConfirmDialog(
                                "Supprimer le projet",
                                `Êtes-vous sûr de vouloir supprimer définitivement le projet "${proj}" et tout son contenu ?`,
                                () => {
                                  const updated = { ...library };
                                  delete updated[proj];
                                  saveLibraryToStorage(updated);
                                  showToast(`Projet "${proj}" supprimé.`, "info");
                                }
                              );
                            }}
                            className="px-2.5 py-1 rounded bg-red-500/20 text-red-400 text-xs font-semibold hover:bg-red-500/30"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>

                      {/* Audios */}
                      {showAudios && (
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-[#f9e2af]">🎵 Fichiers Audio (.mp3 / .wav) :</div>
                        {audioEntries.length === 0 ? (
                          <div className="text-[11px] text-[#6c7086]">Aucun audio</div>
                        ) : (
                          audioEntries.map(({ item, idx }) => {
                            const isRhythm = item.name.includes('[Rythme]');
                            return (
                            <div key={item.id} className={`flex items-center justify-between p-2 rounded-lg text-xs ${isRhythm ? 'bg-[#241307] border border-[#fbbf24]/30' : 'bg-[#1e1e2e]'}`}>
                              <div className="flex items-center gap-1.5 truncate max-w-[130px] sm:max-w-[190px]">
                                <span>{isRhythm ? '🥁' : '🎧'}</span>
                                <span className={`truncate font-medium ${isRhythm ? 'text-[#fbbf24]' : 'text-[#cdd6f4]'}`}>
                                  {item.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isRhythm && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        try {
                                          const savedComps = JSON.parse(localStorage.getItem('voxart_saved_compositions') || '{}');
                                          if (savedComps[item.name]) {
                                            setStudioComposition(savedComps[item.name]);
                                          }
                                        } catch (e) {
                                          // ignore
                                        }
                                        setCurrentView('rhythm_studio');
                                      }}
                                      className="px-2 py-1 bg-[#d97706]/25 hover:bg-[#d97706]/45 text-[#fbbf24] border border-[#fbbf24]/40 rounded text-[10px] font-bold"
                                      title="Éditer cette partition dans l'Atelier de Rythmes"
                                    >
                                      🎛️ Éditer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveBackingTrack({ url: item.data, title: item.name });
                                        setIsBackingTrackPlaying(false);
                                        showToast(`Boucle "${item.name}" chargée comme accompagnement du studio vocal !`, "success");
                                        setCurrentView('home');
                                      }}
                                      className="px-2 py-1 bg-[#ea580c]/25 hover:bg-[#ea580c]/45 text-[#fdba74] border border-[#ea580c]/40 rounded text-[10px] font-bold"
                                      title="Utiliser en boucle de fond pour la voix"
                                    >
                                      🎙️ Fond
                                    </button>
                                  </>
                                )}
                                <button
                                  onClick={() => renameAudioItem(proj, idx)}
                                  className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded text-[11px]"
                                  title="Renommer"
                                >
                                  ✏️
                                </button>
                                <button
                                  onClick={async () => {
                                    const { buffer, mimeType } = await readSourceUrlToArrayBuffer(item.data);
                                    const blob = new Blob([buffer], { type: mimeType || 'audio/wav' });
                                    const url = URL.createObjectURL(blob);
                                    setCurrentAudioBlob(blob);
                                    setCurrentAudioUrl(url);
                                    if (audioRef.current) {
                                      audioRef.current.src = url;
                                      audioRef.current.play().catch(() => {});
                                    }
                                    setCurrentView('home');
                                  }}
                                  className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded text-[11px]"
                                >
                                  ▶️ Écouter
                                </button>
                                <button
                                  onClick={() => shareAudioItem(item.data, item.name)}
                                  className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#f9e2af] rounded text-[11px]"
                                  title="Partager"
                                >
                                  📤
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setClassicExportTarget({
                                      kind: 'audio',
                                      title: `${proj} · Audio`,
                                      audioName: item.name,
                                      audioData: item.data,
                                      projectName: proj,
                                    })
                                  }
                                  className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                  title="Options d'export (M4A AAC / WAV)"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Exporter</span>
                                </button>
                                <button
                                  onClick={() => {
                                    const updated = { ...library };
                                    updated[proj].audios.splice(idx, 1);
                                    saveLibraryToStorage(updated);
                                  }}
                                  className="p-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            );
                          })
                        )}
                      </div>
                      )}

                      {/* Texts */}
                      {showTexts && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between pb-1">
                          <div className="text-xs font-semibold text-[#f9e2af]">📜 Scripts & Sous-titres (.txt / .srt) :</div>
                          {textEntries.length > 0 && (
                            <button
                              onClick={async () => {
                                const allText = textEntries
                                  .map(({ item: t }) => {
                                    const clean = t.content.includes('----------------------------------------\n\n')
                                      ? t.content.split('----------------------------------------\n\n')[1]
                                      : t.content;
                                    return (clean || t.content).trim();
                                  })
                                  .filter(Boolean)
                                  .join('\n\n---\n\n');
                                await copyToClipboard(allText);
                                setCopiedScriptId(`section-${proj}`);
                                setTimeout(() => setCopiedScriptId(null), 2000);
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all flex items-center gap-1.5 ${
                                copiedScriptId === `section-${proj}`
                                  ? 'bg-[#a6e3a1] text-[#11111b]'
                                  : 'bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] border border-[#89b4fa]/40'
                              }`}
                              title="Copier le script de cette section"
                            >
                              {copiedScriptId === `section-${proj}` ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Copié !</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copier le script</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        {textEntries.length === 0 ? (
                          <div className="text-[11px] text-[#6c7086]">Aucun texte</div>
                        ) : (
                          textEntries.map(({ item, idx }) => {
                            const cleanExcerpt = (
                              item.content.includes('----------------------------------------\n\n')
                                ? item.content.split('----------------------------------------\n\n')[1]
                                : item.content
                            ) || item.content;
                            const preview = cleanExcerpt.trim().slice(0, 90) + (cleanExcerpt.trim().length > 90 ? '...' : '');

                            return (
                              <div key={item.id} className="bg-[#1e1e2e] p-2.5 rounded-lg text-xs space-y-1.5 border border-[#45475a]/30">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-medium text-[#cdd6f4] truncate max-w-[160px] sm:max-w-[220px]">
                                    📄 {item.name}
                                  </span>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <button
                                      onClick={() => handleCopyScript(item.content, item.id)}
                                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all flex items-center gap-1 ${
                                        copiedScriptId === item.id 
                                          ? 'bg-[#a6e3a1] text-[#11111b] shadow-sm' 
                                          : 'bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] border border-[#89b4fa]/40'
                                      }`}
                                      title="Copier le script dans le presse-papier"
                                    >
                                      {copiedScriptId === item.id ? (
                                        <>
                                          <Check className="w-3.5 h-3.5" />
                                          <span>Copié !</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5" />
                                          <span>Copier le script</span>
                                        </>
                                      )}
                                    </button>
                                    <button
                                      onClick={() => handleUseScriptInStudio(item.content)}
                                      className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#fab387] rounded text-[11px] font-medium"
                                      title="Réutiliser le texte dans le Studio"
                                    >
                                      🎙️ Réutiliser
                                    </button>
                                    <button
                                      onClick={() => renameTextItem(proj, idx)}
                                      className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded text-[11px]"
                                      title="Renommer"
                                    >
                                      ✏️
                                    </button>
                                    <button
                                      onClick={() => shareTextItem(item.content, item.name)}
                                      className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#f9e2af] rounded text-[11px]"
                                      title="Partager"
                                    >
                                      📤
                                    </button>
                                    <button
                                      onClick={() => {
                                        const blob = new Blob([item.content], { type: 'text/plain;charset=utf-8' });
                                        void triggerSafeDownload(blob, `${item.name}.txt`);
                                      }}
                                      className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded text-[11px]"
                                    >
                                      ⬇️ TXT
                                    </button>
                                    <button
                                      onClick={() => {
                                        const srt = generateSRT(item.content);
                                        const blob = new Blob([srt], { type: 'application/x-subrip;charset=utf-8' });
                                        void triggerSafeDownload(blob, `${item.name}.srt`);
                                      }}
                                      className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#fab387] rounded text-[11px]"
                                    >
                                      ⬇️ SRT
                                    </button>
                                    <button
                                      onClick={() => {
                                        const updated = { ...library };
                                        updated[proj].texts.splice(idx, 1);
                                        saveLibraryToStorage(updated);
                                      }}
                                      className="p-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                      title="Supprimer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                {preview && (
                                  <div className="bg-[#181825] px-2.5 py-1.5 rounded text-[11px] text-[#a6adc8] italic line-clamp-2 border border-[#313244]">
                                    "{preview}"
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                      )}

                      {/* Photos & Illustrations */}
                      {showImages && (
                        <div className="space-y-1.5 pt-2 border-t border-[#45475a]/40">
                          <div className="flex items-center justify-between pb-1">
                            <div className="text-xs font-semibold text-[#fab387] flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Photos &amp; Illustrations ({imageEntries.length}) :</span>
                            </div>
                            <label className="px-2.5 py-1 rounded bg-[#fab387] hover:opacity-90 text-[#11111b] text-[11px] font-bold cursor-pointer flex items-center gap-1 shadow-sm transition-all">
                              <span>+ Importer Photo</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/*"
                                onChange={(e) => handleImageUpload(proj, e)}
                                className="hidden"
                              />
                            </label>
                          </div>
                          {imageEntries.length === 0 ? (
                            <div className="text-[11px] text-[#6c7086] italic py-1">
                              Aucune photo dans ce projet.
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {imageEntries.map(({ item: img, idx, subCat }) => {
                                const subMeta = getSubCategoryMeta(subCat);
                                return (
                                  <div
                                    key={img.id}
                                    className="rounded-lg bg-[#1e1e2e] border border-[#45475a]/50 overflow-hidden flex flex-col"
                                  >
                                    <div className="relative aspect-[4/3] bg-black/50">
                                      <ResolvedImage
                                        src={img.thumbnail || img.data}
                                        alt={img.name}
                                        className="w-full h-full object-cover"
                                      />
                                      <span className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded border text-[9px] font-semibold backdrop-blur-sm ${subMeta.badgeClass}`}>
                                        {subMeta.shortLabel}
                                      </span>
                                    </div>
                                    <div className="p-2 space-y-1.5">
                                      <div className="text-[11px] font-medium text-[#cdd6f4] truncate" title={img.name}>
                                        {img.name}
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => void handleSaveImageToGallery(img.data, img.name, proj)}
                                          className="flex-1 py-1 px-1.5 bg-[#a6e3a1]/20 hover:bg-[#a6e3a1]/35 text-[#a6e3a1] rounded text-[10px] font-bold cursor-pointer truncate"
                                          title="Enregistrer dans la Galerie"
                                        >
                                          Galerie
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => renameImageItem(proj, idx)}
                                          className="p-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded text-[10px]"
                                          title="Renommer"
                                        >
                                          ✏️
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const updated = { ...library };
                                            updated[proj].images?.splice(idx, 1);
                                            void saveLibraryToStorage(updated);
                                            showToast("Photo supprimée.", "info");
                                          }}
                                          className="p-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                          title="Supprimer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Videos (Google Flow / Veo 9:16) */}
                      {showVideos && (
                      <div className="space-y-1.5 pt-2 border-t border-[#45475a]/40">
                        <div className="flex items-center justify-between pb-1">
                          <div className="text-xs font-semibold text-[#89b4fa] flex items-center gap-1.5">
                            <span>🎞️ Séquences Vidéo 9:16 (Google Flow / Veo) :</span>
                          </div>
                          <label className="px-2.5 py-1 rounded bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-[11px] font-bold cursor-pointer flex items-center gap-1 shadow-sm transition-all">
                            <span>+ Importer Vidéo</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/*"
                              onChange={(e) => handleVideoUpload(proj, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                        {videoEntries.length === 0 ? (
                          <div className="text-[11px] text-[#6c7086] italic py-1">
                            Aucune vidéo importée. Générez un clip 9:16 sur Google Flow et importez-le ici.
                          </div>
                        ) : (
                          videoEntries.map(({ item: vid, idx }) => (
                            <div key={vid.id} className="flex items-center justify-between p-2 rounded-lg text-xs bg-[#1e1e2e] border border-[#313244]">
                              <div className="flex items-center gap-2 truncate max-w-[140px] sm:max-w-[210px]">
                                <span>📱</span>
                                <span className="truncate font-medium text-[#cdd6f4]" title={vid.name}>
                                  {vid.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenProjectVideoStudio({
                                      projectName: proj,
                                      videoItem: vid,
                                      textItem: pData.texts?.[0] || null,
                                      focusSection: 'subtitles',
                                    })
                                  }
                                  className="px-2.5 py-1 bg-[#a6e3a1]/20 hover:bg-[#a6e3a1]/35 text-[#a6e3a1] border border-[#a6e3a1]/40 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                  title="Réglages Voix off, Micro & Sous-titres sur cette vidéo"
                                >
                                  <Mic className="w-3 h-3" />
                                  <span>Voix off & Sous-titres</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveVideoModal({ url: vid.data, title: vid.name })}
                                  className="px-2.5 py-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:opacity-90 text-white rounded text-[11px] font-bold flex items-center gap-1 shadow-sm"
                                  title="Lire en format vertical 9:16"
                                >
                                  ▶️ Regarder
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void triggerUrlSourceDownload(vid.data, `${vid.name}.mp4`)}
                                  className="px-2 py-1 bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] rounded text-[11px]"
                                  title="Télécharger"
                                >
                                  ⬇️
                                </button>
                                <button
                                  onClick={() => {
                                    const updated = { ...library };
                                    updated[proj].videos?.splice(idx, 1);
                                    void saveLibraryToStorage(updated);
                                    showToast("Vidéo supprimée.", "info");
                                  }}
                                  className="p-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                  title="Supprimer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}

        {/* SETTINGS VIEW */}
        {currentView === 'settings' && (
          <div className="space-y-4">
            {interfaceMode === 'classic' && (
              <>
                <div className="flex flex-col items-center mb-1 text-center">
                  <img
                    src={studioLogo}
                    alt="VoxArt"
                    className="w-[70px] h-[70px] rounded-full object-cover border-2 border-[#00f2ff] shadow-[0_0_15px_rgba(0,242,255,0.4)] mb-1.5 transition-transform duration-300 hover:scale-105"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.dataset.triedPng) {
                        target.dataset.triedPng = 'true';
                        target.src = 'logo.png';
                      } else if (!target.dataset.triedJpg) {
                        target.dataset.triedJpg = 'true';
                        target.src = 'logo.jpg';
                      }
                    }}
                  />
                  <h1 className="text-xl font-bold text-[#89b4fa]">Réglages de la Voix</h1>
                  <div className="text-[10px] text-[#a6adc8] uppercase tracking-widest font-medium">Studio RidiaLArt-Vision</div>
                </div>
                
                <button
                  onClick={() => setCurrentView('home')}
                  className="py-2 px-4 rounded-xl bg-[#313244] text-[#89b4fa] font-semibold text-xs border border-[#89b4fa]/50 hover:bg-[#89b4fa] hover:text-[#11111b] transition-all"
                >
                  ⬅️ Retour à l'accueil
                </button>
              </>
            )}

            {/* Sélecteur d'interface (permet de revenir en arrière à tout moment) */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-2.5">
              <div>
                <h3 className="text-xs font-bold text-[#cdd6f4]">Interface de navigation</h3>
                <p className="text-[11px] text-[#a6adc8] mt-0.5">
                  Basculez entre le nouveau Hub par catégories et l'ancien affichage classique à tout moment.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#11111b] rounded-xl border border-[#313244]">
                <button
                  type="button"
                  onClick={() => handleSetInterfaceMode('hub')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    interfaceMode === 'hub'
                      ? 'bg-[#89b4fa] text-[#11111b]'
                      : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  Nouveau Hub Épuré
                </button>
                <button
                  type="button"
                  onClick={() => handleSetInterfaceMode('classic')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    interfaceMode === 'classic'
                      ? 'bg-[#89b4fa] text-[#11111b]'
                      : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  Mode Classique
                </button>
              </div>
            </div>

            {/* Options natives Android & Mobile (export auto, arrière-plan, écran, haptique, verrouillage, cache) */}
            <NativeOptionsPanel onToast={showToast} />

            {/* Filtre par type dans la Bibliothèque */}
            {(() => {
              const allProjects = Object.values(library);
              const totalAudios = allProjects.reduce((acc, p) => acc + (p?.audios?.length || 0), 0);
              const totalTexts = allProjects.reduce((acc, p) => acc + (p?.texts?.length || 0), 0);
              const totalImages = allProjects.reduce((acc, p) => acc + (p?.images?.length || 0), 0);
              const totalVideos = allProjects.reduce((acc, p) => acc + (p?.videos?.length || 0), 0);
              return (
                <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold text-[#cdd6f4]">
                        Filtre de la Bibliothèque (Type de média)
                      </h3>
                      <p className="text-[11px] text-[#a6adc8] mt-0.5">
                        Sélectionnez le type d&apos;éléments affiché par défaut dans la bibliothèque.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentView('library')}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[11px] font-semibold text-[#89b4fa] shrink-0 cursor-pointer transition-colors"
                    >
                      Ouvrir
                    </button>
                  </div>

                  <select
                    aria-label="Filtrer par type dans la bibliothèque"
                    value={defaultLibraryFilter}
                    onChange={(e) =>
                      handleChangeDefaultLibraryFilter(e.target.value as MediaCategoryTab, true)
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-xs font-semibold text-[#cdd6f4] cursor-pointer"
                  >
                    <option value="all">Tous les types ({totalAudios + totalTexts + totalImages + totalVideos})</option>
                    <option value="audios">Audio ({totalAudios})</option>
                    <option value="texts">Script ({totalTexts})</option>
                    <option value="images">Photo / Illustration ({totalImages})</option>
                    <option value="videos">Vidéo ({totalVideos})</option>
                  </select>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#a6adc8]">
                    <span className="inline-flex items-center gap-1">
                      <Music className="w-3 h-3 text-[#89b4fa]" /> {totalAudios} audio{totalAudios > 1 ? 's' : ''}
                    </span>
                    <span className="text-[#45475a]">·</span>
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3 h-3 text-[#a6e3a1]" /> {totalTexts} script{totalTexts > 1 ? 's' : ''}
                    </span>
                    <span className="text-[#45475a]">·</span>
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="w-3 h-3 text-[#fab387]" /> {totalImages} photo{totalImages > 1 ? 's' : ''}
                    </span>
                    <span className="text-[#45475a]">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Film className="w-3 h-3 text-[#cba6f7]" /> {totalVideos} vidéo{totalVideos > 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#11111b]/80 border border-[#313244] text-[11px] text-[#a6adc8] space-y-1">
                    <div className="font-semibold text-[#cdd6f4] flex items-center gap-1.5">
                      <Folder className="w-3.5 h-3.5 text-[#a6e3a1]" />
                      <span>Dossiers téléphone (Android / Gestionnaire de fichiers)</span>
                    </div>
                    <p>
                      Photos Galerie : <span className="text-[#fab387]">Images / Pictures/VoxArt</span> · Fichiers exportés : <span className="text-[#89b4fa]">Téléchargements / Download/VoxArt/</span> (Audios, Videos, Scripts, Projets_ZIP).
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Métadonnées ID3 enrichies (Export MP3) */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#f59e0b]/40 space-y-3.5 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-lg bg-[#f59e0b]/15 text-[#fbbf24] shrink-0">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                      Métadonnées ID3 enrichies (Export MP3)
                    </h3>
                    <p className="text-[11px] text-[#a6adc8] mt-0.5 leading-relaxed">
                      Incorpore automatiquement la biographie de l&apos;auteur, la date de création et la catégorie de chaque œuvre dans les tags ID3 (TIT1, TPE2, TEXT, TCON, COMM, TXXX).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={includeRichId3Setting}
                  onClick={() => handleToggleRichId3Setting(!includeRichId3Setting)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                    includeRichId3Setting
                      ? 'bg-[#f59e0b] text-[#11111b] shadow-md'
                      : 'bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  {includeRichId3Setting ? '✓ Activé' : 'Désactivé'}
                </button>
              </div>

              {includeRichId3Setting && (
                <div className="space-y-2.5 pt-2 border-t border-[#313244]/80">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-[#fbbf24]">
                      Biographie de l&apos;auteur pour les fichiers MP3 :
                    </label>
                    <button
                      type="button"
                      onClick={handleResetAuthorBio}
                      className="text-[10px] text-[#89b4fa] hover:underline cursor-pointer"
                    >
                      Réinitialiser par défaut
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    value={authorBioDraft}
                    onChange={(e) => setAuthorBioDraft(e.target.value)}
                    placeholder="Biographie de l'artiste ou du créateur du projet..."
                    className="w-full p-2.5 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] text-xs text-[#cdd6f4] leading-relaxed resize-y outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[10px] text-[#a6adc8] space-x-2">
                      <span>Artiste : <strong className="text-[#cdd6f4]">Mamadou Baytir Ndiaye (RidiaLArt)</strong></span>
                      <span>·</span>
                      <span>Atelier : <strong className="text-[#cdd6f4]">RidiaLArt-Vision</strong></span>
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveAuthorBio}
                      className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-[#f59e0b]/20 hover:bg-[#f59e0b]/30 border border-[#f59e0b]/50 text-[#fbbf24] text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Enregistrer la biographie
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Apparence, Thème Noir & Or et Fond d'écran */}
            <AppearanceSettingsPanel
              config={appearanceConfig}
              customWallpapers={customWallpapers}
              onChangeConfig={handleUpdateAppearanceConfig}
              onAddCustomWallpaper={handleAddCustomWallpaper}
              onRemoveCustomWallpaper={handleRemoveCustomWallpaper}
              onNotify={(msg, type) => showToast(msg, type)}
            />

            {/* Guide Vocal Pédagogique au Survol */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#89b4fa]/35 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-[#89b4fa]/15 text-[#89b4fa]">
                    <Volume2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#cdd6f4]">
                      Guide Vocal Pédagogique (Survol des réglages)
                    </h3>
                    <p className="text-[11px] text-[#a6adc8] mt-0.5">
                      Active une voix off pédagogique expliquant les réglages courants (ex: mode RidiaLArt, pitch, voix) au survol.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleVoiceGuide(!voiceGuideEnabled)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    voiceGuideEnabled
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  {voiceGuideEnabled ? '🔊 Actif (Activé)' : '🔇 Inactif (Désactivé)'}
                </button>
              </div>
            </div>

            {/* Notification sonore de fin de tâche */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#89b4fa]/35 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-[#89b4fa]/15 text-[#89b4fa]">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#cdd6f4]">
                      Notification sonore de fin de tâche
                    </h3>
                    <p className="text-[11px] text-[#a6adc8] mt-0.5">
                      Joue un carillon discret lorsqu’un export, un mixage, une transcription ou une synthèse est terminé.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleSoundNotifications(!soundNotificationsEnabled)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                    soundNotificationsEnabled
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                  }`}
                >
                  {soundNotificationsEnabled ? '🔔 Activée' : '🔕 Désactivée'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'chime', label: 'Carillon Studio' },
                      { id: 'kora', label: 'Kora Douce' },
                      { id: 'bell', label: 'Clochette' },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => handleSelectSoundTone(option.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                        soundNotificationTone === option.id
                          ? 'bg-[#89b4fa]/20 border-[#89b4fa] text-[#cdd6f4]'
                          : 'bg-[#11111b] border-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void playTaskCompletedSound({ force: true, skipDedupe: true })}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#89b4fa]" />
                  <span>Tester le son</span>
                </button>
              </div>
            </div>

            {/* Options de Lecture : Affichage du mot lu & Défilement automatique */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#89b4fa]/35 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-[#89b4fa]/15 text-[#89b4fa]">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#cdd6f4]">
                      Affichage et Défilement du Mot Lu (Lecture & Slam)
                    </h3>
                    <p className="text-[11px] text-[#a6adc8] mt-0.5">
                      Contrôlez l'affichage du mot en surbrillance et empêchez l'application de recentrer l'écran quand vous scrollez.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* Option 1: Afficher le mot lu en surbrillance */}
                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] flex flex-col justify-between gap-2.5">
                  <div>
                    <span className="text-xs font-bold text-[#cdd6f4] flex items-center gap-1.5">
                      <span>Affichage du mot lu</span>
                    </span>
                    <p className="text-[10px] text-[#a6adc8] mt-1 leading-relaxed">
                      Met en surbrillance animée le mot prononcé lors de la lecture audio.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleReadingHighlight(!readingSettings.highlightEnabled)}
                    className={`w-full min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      readingSettings.highlightEnabled
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                    }`}
                  >
                    {readingSettings.highlightEnabled ? '✓ Activé (Surbrillance active)' : '✕ Désactivé (Mode texte libre)'}
                  </button>
                </div>

                {/* Option 2: Défilement automatique */}
                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] flex flex-col justify-between gap-2.5">
                  <div>
                    <span className="text-xs font-bold text-[#cdd6f4] flex items-center gap-1.5">
                      <span>Défilement auto (Auto-scroll)</span>
                    </span>
                    <p className="text-[10px] text-[#a6adc8] mt-1 leading-relaxed">
                      Désactivez cette option pour pouvoir scroller librement dans le texte sans que l'application ne vous ramène sur le mot en cours.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleReadingAutoScroll(!readingSettings.autoScrollEnabled)}
                    className={`w-full min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      readingSettings.autoScrollEnabled
                        ? 'bg-[#89b4fa] text-[#11111b] font-extrabold shadow-sm'
                        : 'bg-emerald-700/80 hover:bg-emerald-700 text-white shadow-sm'
                    }`}
                  >
                    {readingSettings.autoScrollEnabled ? '✓ Auto-scroll actif' : '✓ Défilement libre (Recentrage désactivé)'}
                  </button>
                </div>
              </div>
            </div>

            {/* Sous-titres, Synchro Légende / Voix & Transitions Diaporama (Persistant & Partagé entre Studios) */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#f59e0b]/40 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-[#f59e0b]/15 text-[#f59e0b]">
                    <Subtitles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#cdd6f4]">
                      Sous-titres, Synchro Légende & Transitions Multi-Images
                    </h3>
                    <p className="text-[11px] text-[#a6adc8] mt-0.5">
                      Ces réglages sont enregistrés automatiquement et appliqués dans Slam & Poésie ainsi que dans Montage & Doublage, même après fermeture de l’application.
                    </p>
                  </div>
                </div>
              </div>

              {/* Position, Style, Taille */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-1.5">
                  <label className="text-[11px] font-bold text-[#cdd6f4] block">Position des sous-titres</label>
                  <select
                    value={subtitleVisualSettings.position}
                    onChange={(e) =>
                      handleUpdateSubtitleVisualSettings(
                        { position: e.target.value as 'bottom' | 'center' | 'top' },
                        'Position des sous-titres enregistrée.'
                      )
                    }
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                  >
                    <option value="bottom">Bas de l’écran</option>
                    <option value="center">Centre</option>
                    <option value="top">Haut de l’écran</option>
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-1.5">
                  <label className="text-[11px] font-bold text-[#cdd6f4] block">Style visuel</label>
                  <select
                    value={subtitleVisualSettings.slamStyle}
                    onChange={(e) => {
                      const nextSlam = e.target.value as 'dark_white' | 'gold_slam' | 'neon_cyan';
                      handleUpdateSubtitleVisualSettings(
                        {
                          slamStyle: nextSlam,
                          transcriptionStyle: mapSlamStyleToTranscription(nextSlam),
                        },
                        'Style des sous-titres enregistré.'
                      );
                    }}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                  >
                    <option value="gold_slam">Or Slam / Reels Jaune</option>
                    <option value="dark_white">Classique / Blanc Pro</option>
                    <option value="neon_cyan">Néon Cyan / Ocre</option>
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-1.5">
                  <label className="text-[11px] font-bold text-[#cdd6f4] block">Taille du texte</label>
                  <select
                    value={subtitleVisualSettings.size}
                    onChange={(e) =>
                      handleUpdateSubtitleVisualSettings(
                        { size: e.target.value as 'sm' | 'md' | 'lg' },
                        'Taille des sous-titres enregistrée.'
                      )
                    }
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                  >
                    <option value="sm">Petite / Compacte</option>
                    <option value="md">Moyenne / Standard</option>
                    <option value="lg">Grande / Cinéma</option>
                  </select>
                </div>
              </div>

              {/* Opacité du fond, Teinte, Forme, Contour & Aperçu en direct */}
              <div className="p-3.5 rounded-xl bg-[#11111b] border border-[#313244] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#f59e0b]">
                    Fond & Lisibilité des sous-titres
                  </span>
                  <span className="text-[11px] font-mono font-bold text-[#67e8f9]">
                    Opacité fond : {subtitleVisualSettings.subtitleBgOpacity ?? 80}%
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={subtitleVisualSettings.subtitleBgOpacity ?? 80}
                    onChange={(e) =>
                      handleUpdateSubtitleVisualSettings({ subtitleBgOpacity: Number(e.target.value) })
                    }
                    aria-label="Opacité du fond des sous-titres"
                    className="w-full accent-[#f59e0b] cursor-pointer"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { val: 0, label: '0% Transparent' },
                      { val: 40, label: '40% Léger' },
                      { val: 80, label: '80% Standard' },
                      { val: 100, label: '100% Opaque' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() =>
                          handleUpdateSubtitleVisualSettings(
                            { subtitleBgOpacity: preset.val },
                            `Opacité du fond réglée à ${preset.val}%.`
                          )
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors ${
                          (subtitleVisualSettings.subtitleBgOpacity ?? 80) === preset.val
                            ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                            : 'bg-[#181825] text-[#cdd6f4] border-[#313244] hover:border-[#f59e0b]/60'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-[#a6adc8] block">Couleur du fond</label>
                    <select
                      value={subtitleVisualSettings.subtitleBgTint || 'auto'}
                      onChange={(e) =>
                        handleUpdateSubtitleVisualSettings(
                          { subtitleBgTint: e.target.value as SubtitleBgTintOption },
                          'Couleur du fond enregistrée.'
                        )
                      }
                      className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                    >
                      <option value="auto">Auto (selon style)</option>
                      <option value="black">Noir pur</option>
                      <option value="obsidian">Obsidienne</option>
                      <option value="amber">Ambre sombre</option>
                      <option value="navy">Bleu nuit</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-[#a6adc8] block">Forme du cadre</label>
                    <select
                      value={subtitleVisualSettings.subtitleCornerStyle || 'rounded'}
                      onChange={(e) =>
                        handleUpdateSubtitleVisualSettings(
                          { subtitleCornerStyle: e.target.value as SubtitleCornerStyleOption },
                          'Forme du cadre enregistrée.'
                        )
                      }
                      className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                    >
                      <option value="rounded">Arrondi doux</option>
                      <option value="sharp">Rectangulaire</option>
                      <option value="pill">Pilule</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#181825] border border-[#313244] text-[11px] font-semibold text-[#cdd6f4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={subtitleVisualSettings.subtitleOutline !== false}
                      onChange={(e) =>
                        handleUpdateSubtitleVisualSettings({ subtitleOutline: e.target.checked })
                      }
                      className="accent-[#f59e0b]"
                    />
                    <span>Contour & ombre texte</span>
                  </label>

                  <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#181825] border border-[#313244] text-[11px] font-semibold text-[#cdd6f4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(subtitleVisualSettings.subtitleUppercase)}
                      onChange={(e) =>
                        handleUpdateSubtitleVisualSettings({ subtitleUppercase: e.target.checked })
                      }
                      className="accent-[#f59e0b]"
                    />
                    <span>Majuscules (MAJ.)</span>
                  </label>
                </div>

                {/* Mini Aperçu en Direct */}
                <div className="relative h-20 rounded-xl overflow-hidden bg-gradient-to-r from-[#2e1065] via-[#92400e] to-[#0f172a] border border-[#313244] flex items-center justify-center px-3">
                  <div
                    className={`px-4 py-1.5 font-black text-center transition-all ${
                      subtitleVisualSettings.subtitleCornerStyle === 'sharp'
                        ? 'rounded-sm'
                        : subtitleVisualSettings.subtitleCornerStyle === 'pill'
                        ? 'rounded-full'
                        : 'rounded-xl'
                    } ${(subtitleVisualSettings.subtitleBgOpacity ?? 80) > 5 ? 'backdrop-blur-sm border' : ''} ${
                      subtitleVisualSettings.subtitleUppercase ? 'uppercase' : ''
                    } ${
                      subtitleVisualSettings.size === 'sm'
                        ? 'text-xs'
                        : subtitleVisualSettings.size === 'lg'
                        ? 'text-base'
                        : 'text-sm'
                    }`}
                    style={{
                      backgroundColor: getSubtitleBgColorRgba(
                        subtitleVisualSettings.slamStyle,
                        subtitleVisualSettings.subtitleBgOpacity ?? 80,
                        subtitleVisualSettings.subtitleBgTint || 'auto'
                      ),
                      borderColor: getSubtitleBorderColorRgba(
                        subtitleVisualSettings.slamStyle,
                        subtitleVisualSettings.subtitleBgOpacity ?? 80,
                        subtitleVisualSettings.subtitleBgTint || 'auto'
                      ),
                      color:
                        subtitleVisualSettings.slamStyle === 'gold_slam'
                          ? '#fde68a'
                          : subtitleVisualSettings.slamStyle === 'neon_cyan'
                          ? '#e0f2fe'
                          : '#ffffff',
                      textShadow:
                        subtitleVisualSettings.subtitleOutline !== false
                          ? '0 2px 4px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)'
                          : '0 1px 2px rgba(0,0,0,0.5)',
                    }}
                  >
                    Aperçu des sous-titres sur votre vidéo
                  </div>
                </div>
              </div>

              {/* Transition Multi-Images & Calage Synchro */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#f59e0b]">Transitions, Animations & Effets</span>
                    <label className="flex items-center gap-1.5 text-[10px] text-[#a6adc8] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={subtitleVisualSettings.autoFitSlidesToAudio}
                        onChange={(e) =>
                          handleUpdateSubtitleVisualSettings({ autoFitSlidesToAudio: e.target.checked })
                        }
                        className="accent-[#f59e0b]"
                      />
                      <span>Auto sur durée audio</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-[#a6adc8] block">Transition par défaut</label>
                      <select
                        value={subtitleVisualSettings.transitionStyle}
                        onChange={(e) =>
                          handleUpdateSubtitleVisualSettings(
                            { transitionStyle: e.target.value as SlideTransitionStyle },
                            'Transition entre images enregistrée.'
                          )
                        }
                        className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                      >
                        {TRANSITION_OPTIONS.map((tr) => (
                          <option key={tr.id} value={tr.id}>{tr.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[10px] font-semibold text-[#a6adc8] block">Animation caméra</label>
                        <select
                          value={subtitleVisualSettings.animationStyle}
                          onChange={(e) =>
                            handleUpdateSubtitleVisualSettings(
                              { animationStyle: e.target.value as SlideAnimationStyle },
                              'Animation enregistrée.'
                            )
                          }
                          className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                        >
                          {ANIMATION_OPTIONS.map((an) => (
                            <option key={an.id} value={an.id}>{an.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-semibold text-[#a6adc8] block">Effet visuel</label>
                        <select
                          value={subtitleVisualSettings.effectStyle}
                          onChange={(e) =>
                            handleUpdateSubtitleVisualSettings(
                              { effectStyle: e.target.value as SlideEffectStyle },
                              'Effet visuel enregistré.'
                            )
                          }
                          className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
                        >
                          {EFFECT_OPTIONS.map((ef) => (
                            <option key={ef.id} value={ef.id}>{ef.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-[#a6adc8]">
                      <span className="font-semibold">Valeur / Intensité ({subtitleVisualSettings.effectIntensity ?? 70}%) :</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={subtitleVisualSettings.effectIntensity ?? 70}
                        onChange={(e) =>
                          handleUpdateSubtitleVisualSettings({ effectIntensity: Number(e.target.value) })
                        }
                        aria-label="Intensité effet et animation"
                        className="flex-1 max-w-[160px] accent-[#67e8f9] cursor-pointer"
                      />
                    </div>
                  </div>
                  {!subtitleVisualSettings.autoFitSlidesToAudio && (
                    <div className="flex items-center justify-between text-[10px] text-[#a6adc8] pt-1">
                      <span>Durée fixe par image :</span>
                      <div className="flex items-center gap-1">
                        {[2, 3, 4, 6, 8].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => handleUpdateSubtitleVisualSettings({ slideDurationSec: sec })}
                            className={`px-2 py-0.5 rounded font-mono cursor-pointer border ${
                              Math.abs(subtitleVisualSettings.slideDurationSec - sec) < 0.2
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

                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#89b4fa]">Calage Synchro Légende / Voix Off</span>
                      <span className="font-mono font-bold text-[#f59e0b]">
                        {subtitleVisualSettings.syncOffsetSec > 0
                          ? `+${subtitleVisualSettings.syncOffsetSec.toFixed(2)}s`
                          : `${subtitleVisualSettings.syncOffsetSec.toFixed(2)}s`}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#a6adc8] mt-1">
                      Corrige finement une légende légèrement en avance (+) ou en retard (-) par rapport à la voix off.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <input
                      type="range"
                      min={-2.5}
                      max={2.5}
                      step={0.05}
                      value={subtitleVisualSettings.syncOffsetSec}
                      onChange={(e) =>
                        handleUpdateSubtitleVisualSettings({ syncOffsetSec: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#89b4fa]"
                    />
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateSubtitleVisualSettings({
                            syncOffsetSec: subtitleVisualSettings.syncOffsetSec - 0.2,
                          })
                        }
                        className="flex-1 py-1 rounded bg-[#181825] border border-[#313244] text-[10px] font-semibold text-[#cdd6f4] hover:border-[#89b4fa] cursor-pointer"
                      >
                        -0.2s
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateSubtitleVisualSettings({ syncOffsetSec: 0 }, 'Synchro remise à 0.00s.')}
                        className="flex-1 py-1 rounded bg-[#181825] border border-[#313244] text-[10px] font-semibold text-[#a6adc8] hover:text-white cursor-pointer"
                      >
                        Réinitialiser (0s)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateSubtitleVisualSettings({
                            syncOffsetSec: subtitleVisualSettings.syncOffsetSec + 0.2,
                          })
                        }
                        className="flex-1 py-1 rounded bg-[#181825] border border-[#313244] text-[10px] font-semibold text-[#cdd6f4] hover:border-[#89b4fa] cursor-pointer"
                      >
                        +0.2s
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Sauvegarde Automatique & Continuité de Session */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#a6e3a1]/35 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-[#a6e3a1]/15 text-[#a6e3a1]">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#cdd6f4]">
                      Sauvegarde Automatique en Direct & Continuité de Travail
                    </h3>
                    <p className="text-[11px] text-[#a6adc8] mt-0.5">
                      Vos projets Slam & Poésie, textes, enregistrements et visuels sont sauvegardés en temps réel en mémoire locale (IndexedDB).
                    </p>
                  </div>
                </div>
                <span className="min-h-[28px] px-2.5 py-1 rounded-lg bg-[#a6e3a1]/15 border border-[#a6e3a1]/40 text-[#a6e3a1] text-[10px] font-bold flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#a6e3a1] animate-pulse" />
                  <span>En temps réel</span>
                </span>
              </div>
              <p className="text-[11px] text-[#a6adc8] leading-relaxed">
                Si vous fermez l'application, quittez l'écran ou éteignez votre téléphone, rouvrir VoxArt vous ramène directement sur votre projet en cours avec tous vos textes, voix et visuels préservés.
              </p>
            </div>

            {/* Application Mobile PWA : Installer, Partager & Ouvrir avec (VoxArt) */}
            <div className="p-4 bg-[#181825] rounded-xl border border-[#89b4fa]/35 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-[#89b4fa]/15 text-[#89b4fa]">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#cdd6f4]">
                      Application Téléphone · « Partager » & « Ouvrir avec VoxArt »
                    </h3>
                    <p className="text-[11px] text-[#a6adc8] mt-0.5">
                      Installez VoxArt sur votre téléphone pour que (VoxArt) apparaisse dans les menus système Partager et Ouvrir avec.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {pwaInstall.isInstalled ? (
                  <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#a6e3a1]/15 border border-[#a6e3a1]/35 text-[#a6e3a1] text-xs font-bold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>VoxArt installé · Partager & Ouvrir avec actifs</span>
                  </span>
                ) : pwaInstall.canInstall ? (
                  <button
                    type="button"
                    onClick={handleInstallPWA}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#a6e3a1] hover:opacity-95 text-[#11111b] font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Installer VoxArt sur l’appareil</span>
                  </button>
                ) : pwaInstall.isIOS ? (
                  <p className="text-[11px] text-[#f9e2af]">
                    Sur iPhone/iPad (Safari) : touchez le bouton Partager puis « Sur l’écran d’accueil ».
                  </p>
                ) : (
                  <p className="text-[11px] text-[#a6adc8]">
                    Dans Chrome/Edge mobile : menu ⋮ puis « Installer l’application » pour activer Partager et Ouvrir avec VoxArt.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleOpenPhoneFilePicker}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] border border-[#89b4fa]/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Sélectionner un fichier du téléphone</span>
                </button>
              </div>
            </div>

            {/* Thématique & Mode du Studio */}
            <div className="space-y-2 pt-2">
              <label className="block text-xs font-semibold text-[#a6adc8]">Thématique active & Mode du Studio :</label>
              <VoiceGuideWrapper tip="Vous êtes dans le mode RidiaLArt ou Standard. Choisissez votre thématique artistique pour adapter l'ambiance visuelle et sonore.">
                <ThemeModeSelector
                  currentMode={themeMode}
                  onSelectMode={handleSelectThemeMode}
                />
              </VoiceGuideWrapper>
            </div>

            <div className="space-y-1.5 mt-3 p-3 bg-[#1e1e2e]/80 rounded-xl border border-[#45475a]/50">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[#89b4fa]">🔑 Clé API Google AI Studio :</label>
                {apiKey ? (
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-medium">✓ Clé active</span>
                ) : (
                  <span className="text-[10px] bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-full font-medium">Optionnelle (par défaut)</span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => {
                    const clean = e.target.value;
                    setApiKey(clean);
                  }}
                  placeholder="Collez votre clé API Gemini (ex: AIzaSy... ou AQ...)"
                  className="flex-1 p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm focus:outline-none focus:border-[#89b4fa]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = apiKey.trim();
                    setApiKey(clean);
                    showToast(clean ? "✓ Clé API synchronisée avec succès !" : "Clé API réinitialisée (clé du système active).", "success");
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs shadow transition-all shrink-0 cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
              <p className="text-[11px] text-[#a6adc8] leading-relaxed">
                Vous pouvez intégrer ici la clé API de votre compte <a href="https://aistudio.google.com" target="_blank" rel="noreferrer" className="text-[#89b4fa] underline hover:text-[#b4befe]">Google AI Studio</a> pour utiliser vos propres quotas sur l'assistant vocal, les analyses multimédias et les prompts 9:16.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
              <div>
                <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Domaine / Univers :</label>
                <select
                  value={domain}
                  onChange={(e) => handleDomainChange(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm"
                >
                  <option value="ridialart">⚡ RidiaLArt — Afrofuturisme Endogène & Oralité</option>
                  <option value="art">Création Artistique, Poésie & Conte</option>
                  <option value="cinema">Cinéma, Voix Off & Storytelling</option>
                  <option value="education">Pédagogie & Formation</option>
                  <option value="marketing">Pub, Marketing & Promotion</option>
                  <option value="journalism">Journalisme & Reportage</option>
                  <option value="general">Général & Neutre</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Langue de sortie :</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm"
                >
                  <option value="Français">Français</option>
                  <option value="Anglais">Anglais</option>
                  <option value="Wolof">Wolof</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Style / Intention :</label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm"
                >
                  {(stylesMap[domain] || stylesMap.art).map((s, idx) => (
                    <option key={idx} value={s.val}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Timbre & Genre :</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm"
                >
                  <option value="voix masculine grave, profonde et résonnante (homme)">Homme (Grave & Profond)</option>
                  <option value="voix féminine mélodieuse, claire et expressive (femme)">Femme (Mélodieuse & Expressive)</option>
                  <option value="voix neutre, posée et feutrée">Neutre & Feutré</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Modèle TTS par défaut :</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm"
                >
                  <option value="gemini-3.8-flash-lite-tts">Flash Lite TTS (Rapide & Efficace)</option>
                  <option value="gemini-3.8-flash-tts">Flash TTS (Voix Design & Podcasts)</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-[#a6adc8]">Voix Gemini / Personnalisée :</label>
                  <button
                    type="button"
                    onClick={() => setCurrentView('custom_voice')}
                    className="text-xs font-bold text-[#fbbf24] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Personnaliser ma voix</span>
                  </button>
                </div>
                <select
                  value={voiceName}
                  onChange={(e) => handleSelectVoiceName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-sm"
                >
                  {customVoices.length > 0 && (
                    <optgroup label="Mes Voix Personnalisées">
                      {customVoices.map(cv => (
                        <option key={cv.id} value={toCustomVoiceOptionId(cv.id)}>
                          ★ {cv.name} ({cv.baseVoiceName})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Voix Studio Gemini">
                    {PRESET_VOICES.map(v => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {themeMode === 'ridialart' && (
              <div className="bg-[#2d1807]/80 p-3.5 rounded-xl border border-[#fbbf24]/30 space-y-2 text-xs">
                <div className="font-bold text-[#fbbf24] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#fbbf24]" />
                  <span>Modules RidiaLArt & Afrofuturisme Endogène Actifs</span>
                </div>
                <ul className="text-[11px] text-[#fde68a]/80 space-y-1 list-disc list-inside">
                  <li><strong>Polyrythmies Djembé & Sabar</strong> : Algorithmes euclidiens (Doundounba 12/8, Kuku, Sabar Kaolack, Dub Roots Sénégal).</li>
                  <li><strong>Synesthésie Plastique</strong> : Traduction spectrale FFT de la voix en ondes de forme et couleurs d'Afrique (or impérial, indigo, latérite).</li>
                  <li><strong>Export de la Toile Plastique</strong> : Téléchargement en PNG HD de l'empreinte graphique générée par votre audio.</li>
                </ul>
              </div>
            )}

            {/* PRÉRÉGLAGE DE SYNTHÈSE AUDIO PAR DÉFAUT */}
            <div className="bg-[#181825] p-4 rounded-xl border border-[#fbbf24]/30 space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-[#fbbf24]" />
                  <span className="text-xs font-bold text-[#f9e2af]">Préréglage de Synthèse par Défaut à l'Ouverture</span>
                </div>
                {hasCustomDefaultPreset && (
                  <span className="text-[10px] bg-[#fbbf24]/20 text-[#fbbf24] px-2 py-0.5 rounded-full font-mono font-bold flex items-center gap-1">
                    <Check className="w-2.5 h-2.5" /> Personnalisé actif
                  </span>
                )}
              </div>
              
              <p className="text-[11px] text-[#a6adc8] leading-relaxed">
                Enregistrez vos paramètres actuels (Langue : <strong className="text-white">{language}</strong>, Voix : <strong className="text-white">{isCustomVoiceId(voiceName) ? (customVoices.find(cv => cv.id === extractCustomVoiceId(voiceName))?.name || voiceName) : voiceName}</strong>, Modèle : <strong className="text-white">{model}</strong>, Timbre : <strong className="text-white">{genderText}</strong>, Pitch : <strong className="text-white">{voicePitch.toFixed(2)}x</strong>). Ils seront automatiquement restaurés par défaut à chaque lancement de l'application.
              </p>

              {defaultPresetInfo && (
                <div className="text-[10px] text-[#a6adc8] font-mono italic">
                  Dernier enregistrement : {defaultPresetInfo}
                </div>
              )}

              <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveDefaultPreset}
                  className="flex-1 min-h-[40px] py-2 px-3 rounded-lg bg-gradient-to-r from-[#d97706] to-[#fbbf24] text-[#1c0f04] font-bold text-xs flex items-center justify-center gap-1.5 shadow hover:opacity-90 transition-all cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 shrink-0" />
                  <span>Enregistrer ces réglages par défaut</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportDefaultPreset}
                  className="flex-1 min-h-[40px] py-2 px-3 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#a6e3a1] border border-[#a6e3a1]/35 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Exporter préréglage</span>
                </button>

                {hasCustomDefaultPreset && (
                  <button
                    type="button"
                    onClick={handleResetDefaultPreset}
                    className="flex-1 min-h-[40px] py-2 px-3 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#f38ba8] border border-[#f38ba8]/30 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Rétablir valeurs d'usine</span>
                  </button>
                )}
              </div>
            </div>

            <div className="bg-[#313244] p-3 rounded-xl space-y-2">
              <label className="block text-xs font-semibold text-[#a6adc8]">Test rapide des réglages :</label>
              <button
                onClick={handleTestVoice}
                disabled={isTesting}
                className="w-full py-2.5 rounded-lg bg-[#313244] border border-[#89b4fa] text-[#89b4fa] text-xs font-bold hover:bg-[#89b4fa] hover:text-[#11111b] transition-all flex items-center justify-center gap-2"
              >
                {isTesting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>🔊 Tester la voix sélectionnée</span>
              </button>
              {testAudioUrl && (
                <audio ref={testAudioRef} controls className="w-full accent-[#89b4fa] mt-2" src={testAudioUrl} />
              )}
            </div>

            <UpdateSettingsSection
              isChecking={appUpdate.isChecking}
              hasUpdate={appUpdate.hasUpdate}
              lastChecked={appUpdate.lastChecked}
              serverVersion={appUpdate.serverVersion}
              serverBuildId={appUpdate.serverBuildId}
              message={appUpdate.message}
              onCheck={() => appUpdate.checkForUpdate(true)}
              onApply={appUpdate.applyUpdate}
              showToast={showToast}
            />

            <button
              onClick={() => setCurrentView('home')}
              className="w-full py-3 rounded-xl bg-[#89b4fa] text-[#11111b] font-bold text-sm shadow-md hover:bg-[#b4befe] transition-all"
            >
              Valider & Retourner à l'accueil
            </button>
          </div>
        )}

        {/* KNOWLEDGE BASE VIEW */}
        {currentView === 'knowledge_base' && (
          <ErrorBoundary moduleName="Base de Connaissance" onResetToHome={() => setCurrentView('home')} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
            <KnowledgeBaseManager apiKey={apiKey} addToast={showToast} />
          </ErrorBoundary>
        )}

        {/* CUSTOM VOICE STUDIO VIEW */}
        {currentView === 'custom_voice' && (
          <ErrorBoundary moduleName="Ma Voix Personnalisée" onResetToHome={() => setCurrentView('home')} onEmergencyBackup={() => saveSessionRecoverySnapshot(recoveryStateRef.current, { syncIdb: true })}>
            <CustomVoiceStudio
              customVoices={customVoices}
              activeVoiceName={voiceName}
              language={language}
              apiKey={apiKey}
              themeMode={themeMode}
              onSaveProfile={handleSaveCustomVoiceProfile}
              onDeleteProfile={handleDeleteCustomVoiceProfile}
              onActivateVoice={handleSelectVoiceName}
              onGoToVocalStudio={() => {
                if (interfaceMode === 'hub') {
                  navigateHash('vocal_single');
                } else {
                  setCurrentView('home');
                  setHomeMode('single');
                }
              }}
              showToast={showToast}
            />
          </ErrorBoundary>
        )}

        </Suspense>
      </main>

      {/* Toast Notifications (positionnées en bas pour ne jamais masquer la barre de navigation) */}
      <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-[90] flex flex-col gap-2 sm:max-w-sm pointer-events-none">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md border text-xs sm:text-sm font-medium transition-all transform animate-in fade-in slide-in-from-bottom-2 ${
              toast.type === 'error'
                ? 'bg-red-950/90 border-red-500/50 text-red-200'
                : toast.type === 'warning'
                ? 'bg-amber-950/90 border-[#fbbf24]/60 text-amber-200'
                : toast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
                : 'bg-[#1e1e2e]/95 border-[#89b4fa]/40 text-[#cdd6f4]'
            }`}
          >
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />}
            {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-[#fbbf24] shrink-0" />}
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-[#89b4fa] shrink-0" />}
            <span className="flex-1">{toast.message}</span>
            <button
              onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
              className="p-1 hover:bg-white/10 rounded transition-all text-[#a6adc8] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Safe Modal Dialog for Prompt and Confirm (Iframe & sandboxing friendly) */}
      {dialog && dialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#1e1e2e] border border-[#45475a] p-6 rounded-2xl max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#89b4fa] flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span>{dialog.title}</span>
            </h3>
            {dialog.message && (
              <p className="text-sm text-[#a6adc8] leading-relaxed">{dialog.message}</p>
            )}
            {dialog.type === 'prompt' && (
              <input
                type="text"
                autoFocus
                value={dialogInputVal}
                onChange={(e) => setDialogInputVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    dialog.onConfirm(dialogInputVal);
                    setDialog(null);
                  } else if (e.key === 'Escape') {
                    setDialog(null);
                  }
                }}
                className="w-full p-3 rounded-xl border border-[#45475a] bg-[#313244] text-[#cdd6f4] text-sm focus:outline-none focus:border-[#89b4fa] ring-1 ring-transparent focus:ring-[#89b4fa]/30 transition-all"
              />
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="px-4 py-2 rounded-xl bg-[#313244] text-[#a6adc8] hover:text-white hover:bg-[#45475a] text-xs font-semibold transition-all"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  dialog.onConfirm(dialogInputVal);
                  setDialog(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#89b4fa] text-[#11111b] font-bold text-xs hover:bg-[#b4befe] transition-all shadow-md"
              >
                {dialog.confirmText || 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9:16 Vertical Video Preview Modal */}
      {activeVideoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-fadeIn">
          <div className="w-full max-w-sm rounded-3xl bg-[#1e1e2e] border border-[#45475a] p-5 shadow-2xl relative text-[#cdd6f4] flex flex-col items-center">
            <button
              onClick={() => setActiveVideoModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl text-[#a6adc8] hover:text-white hover:bg-[#313244] transition-all z-10"
              title="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-sm font-bold text-[#89b4fa] mb-3 truncate max-w-[260px]">
              📱 {activeVideoModal.title}
            </div>
            {/* 9:16 Vertical Container */}
            <div className="relative w-full aspect-[9/16] max-h-[70vh] bg-black rounded-2xl overflow-hidden shadow-2xl border-2 border-[#89b4fa]/40 flex items-center justify-center">
              <ResolvedVideo
                src={activeVideoModal.url}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
            <div className="mt-4 w-full flex gap-2">
              <button
                type="button"
                onClick={() => void triggerUrlSourceDownload(activeVideoModal.url, `${activeVideoModal.title}.mp4`)}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-xs font-bold text-white text-center hover:opacity-90 shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger (.mp4)</span>
              </button>
              <button
                onClick={() => setActiveVideoModal(null)}
                className="py-2.5 px-4 rounded-xl bg-[#313244] hover:bg-[#45475a] text-xs font-bold text-[#cdd6f4]"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Agent Chat Widget (mode classique uniquement pour éviter l'encombrement mobile) */}
      {interfaceMode === 'classic' && (
        <AIAgentChat 
          currentText={text} 
          currentAudioUrl={currentAudioUrl}
          apiKey={apiKey} 
          library={library}
          onSaveToLibrary={handleSaveAnyToLibrary}
          onOpenSettings={() => setCurrentView('settings')} 
          addToast={showToast} 
          onTransferToVocalStudio={handleTransferFromAgent}
        />
      )}

      {/* Sélecteur universel de fichiers du téléphone (vidéo, audio, texte, SRT, JSON) */}
      <input
        ref={phonePickerInputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.mov,.webm,.mkv,.avi,.mp3,.wav,.ogg,.m4a,.txt,.srt,.vtt,.md,.json"
        className="hidden"
        onChange={handlePhonePickerChange}
      />

      {/* Modale d'acheminement pour fichiers sélectionnés / partagés / ouverts avec VoxArt */}
      <IncomingFileModal
        payload={incomingPayload}
        projectNames={Object.keys(library)}
        onClose={() => setIncomingPayload(null)}
        onSelectDestination={handleRouteIncomingDestination}
      />

      {/* Dialogue d'export de la bibliothèque (mode classique / lots) avec conversion MP3 / M4A / WAV */}
      <LibraryExportModal
        target={classicExportTarget}
        onClose={() => setClassicExportTarget(null)}
        onExportSingleAudio={async ({ audioData, audioName, exportFormat, convertWavToM4a, metadata, onProgress }) => {
          if (exportFormat === 'mp3') {
            onProgress(`Encodage MP3 de « ${audioName} » (192 kbps universel)...`);
            await exportAudioDataAsMp3(audioData, audioName, metadata);
            showToast(`Audio « ${audioName} » exporté en .MP3 universel !`, "success");
          } else if (exportFormat === 'm4a' || convertWavToM4a) {
            onProgress(`Conversion de « ${audioName} » en M4A (AAC 192 kbps)...`);
            await exportAudioDataAsM4a(audioData, audioName, metadata);
            showToast(`Audio « ${audioName} » exporté en M4A (AAC haute qualité) !`, "success");
          } else {
            onProgress(`Préparation du fichier WAV « ${audioName} »...`);
            await exportAudioDataAsWav(audioData, audioName, metadata);
            showToast(`Audio « ${audioName} » exporté en WAV !`, "success");
          }
        }}
      />

      {/* Modale mobile / APK d'export et partage natif (audio WAV/M4A/MP3, vidéo MP4, SRT, ZIP) */}
      <DownloadReadyModal onToast={showToast} />
    </div>
  );
}
