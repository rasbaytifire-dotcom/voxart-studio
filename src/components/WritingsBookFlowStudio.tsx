/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Disc,
  Download,
  ExternalLink,
  Feather,
  FilePlus2,
  FolderPlus,
  Layers,
  Mic,
  Music,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Send,
  Sliders,
  Sparkles,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { AudioInputControl } from './AudioInputControl';
import type { AudioAsset } from '../utils/audioInputHelpers';
import type { LibraryProjectData, MediaSubCategory } from '../types/media';
import type { CustomVoiceProfile } from '../types/voiceProfile';
import {
  DEFAULT_WRITINGS,
  loadLocalCustomWritings,
  saveLocalCustomWritings,
  type PortfolioWriting,
} from '../data/ridialartPortfolio';
import { detectTextToneRealTime } from '../utils/textToneDetector';
import { cleanTextForSpeech } from '../utils/textCleaner';
import { computeSlamMetrics, formatMinutesSeconds } from '../utils/slamMetrics';
import {
  BASE_GEMINI_VOICES,
  buildFlowVoiceSignature,
  resolveVoicePayloadForTTS,
  toCustomVoiceOptionId,
} from '../utils/customVoiceStorage';
import { authFetch, apiAuthStore, safeJsonResponse } from '../services/apiAuth';
import {
  SONG_STYLE_PRESETS,
  SongStylePresetId,
  renderSongSequence,
} from '../utils/songSequenceEngine';
import { TRADITIONAL_RHYTHM_PRESETS } from '../utils/africanAudioEngine';
import { blobToBase64DataUrl, triggerSafeDownload } from '../utils/audioExport';

export interface BookWritingEntry {
  id: string;
  title: string;
  sourceType: 'draft' | 'project' | 'chronicle';
  sourceLabel: string;
  projectName?: string;
  subCategory?: MediaSubCategory;
  dateLabel: string;
  content: string;
  createdAtMs: number;
}

interface WritingsBookFlowStudioProps {
  library: Record<string, LibraryProjectData>;
  currentDraftText: string;
  selectedProject: string;
  apiKey: string;
  defaultVoiceName: string;
  customVoices: CustomVoiceProfile[];
  defaultLanguage: string;
  defaultModel: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
  defaultGender: string;
  defaultStyle: string;
  onSaveToLibrary: (
    project: string,
    category: 'audios' | 'texts' | 'videos' | 'images',
    name: string,
    data: string,
    subCategory?: MediaSubCategory
  ) => void;
  onSendToVocalStudio: (text: string) => void;
  onSendToSlamStudio: (title: string, text: string) => void;
  addToast: (msg: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
}

export interface VocalStructureStep {
  section: string;
  tone: string;
  cue: string;
  duckingNote: string;
  text: string;
}

interface AgentMessageItem {
  role: 'user' | 'assistant';
  content: string;
}

interface AgentStoryDraft {
  title: string;
  text: string;
  vocalStructure: VocalStructureStep[];
  flowMusicPrompt: string;
  recommendedBpm: number;
  recommendedDuckingDb: number;
  savedInBook: boolean;
}

type FlowMoodId =
  | 'conte_nocturne'
  | 'griotique'
  | 'sabar'
  | 'slam'
  | 'cinematique'
  | 'afrobeat'
  | 'berceuse';

type FlowOutputMode = 'story_bed' | 'choir_bed' | 'song_lyrics' | 'instrumental';
type FlowVoiceStrategy = 'flow_voice_signature' | 'voxart_instrumental_bed';
const HARMONIZED_VOICE_STORAGE_KEY = 'voxart_harmonized_flow_voice_v1';

interface FlowMoodPreset {
  id: FlowMoodId;
  label: string;
  bpm: number;
  instruments: string;
  styleDescriptor: string;
}

const FLOW_MOOD_PRESETS: FlowMoodPreset[] = [
  {
    id: 'conte_nocturne',
    label: 'Conte au Coin du Feu',
    bpm: 70,
    instruments: 'solo 21-string calabash kora plucked gently, sparse bowed riti (peulh single-string fiddle), soft Tambin wooden flute breaths, warm calabash resonance',
    styleDescriptor: 'Dry intimate Senegalese acoustic chamber storytelling, calm unhurried pacing, wide quiet midrange (300 Hz - 3.5 kHz) reserved for close narrator voiceover',
  },
  {
    id: 'berceuse',
    label: 'Berceuse & Flûte Peulh',
    bpm: 68,
    instruments: 'Tambin / Serndu wooden flute, soft bowed riti ñañeru fiddle, gentle calabash kora arpeggios, quiet open-air courtyard night warmth',
    styleDescriptor: 'Meditative, purely acoustic, deep breathing pauses suited for serene storytelling narration',
  },
  {
    id: 'griotique',
    label: 'Kora, Xalam & Balafon',
    bpm: 76,
    instruments: 'acoustic 21-string calabash kora, horizontal wolof xalam lute, rosewood balafon on calabash resonators, subtle dry wood resonance',
    styleDescriptor: 'Warm West African acoustic griot storytelling chamber feel, bright yet restrained below spoken voice',
  },
  {
    id: 'slam',
    label: 'Slam & Synesthésie Douce',
    bpm: 74,
    instruments: 'sparse xalam plucks, bowed riti harmonics, gentle wooden balafon resonance, deep breathing spaces',
    styleDescriptor: 'Minimalist acoustic texture leaving open vocal clarity for rhythmic French & Wolof spoken word',
  },
  {
    id: 'cinematique',
    label: 'Épopée & Clair-Obscur',
    bpm: 80,
    instruments: 'warm kora arpeggios, expressive riti bowed strings, wooden balafon swells, tambin flute, subtle dry tama talking drum accents',
    styleDescriptor: 'Noble West African acoustic storytelling arc with emotional depth and clear vocal foreground',
  },
  {
    id: 'afrobeat',
    label: 'Acoustique Dakar Soul',
    bpm: 90,
    instruments: 'warm acoustic guitar, plucked kora motifs, deep round acoustic bass, gentle calabash shaker',
    styleDescriptor: 'Contemporary Senegalese acoustic warmth, sunlit and melodic',
  },
  {
    id: 'sabar',
    label: 'Polyrythmie Sabar & Tama',
    bpm: 102,
    instruments: 'authentic Sabar nder drum with galan stick, expressive Tama hourglass talking drum, xalam lute, deep acoustic bass',
    styleDescriptor: 'Living Senegalese polyrhythmic energy rooted in Baol and Cayor acoustic tradition',
  },
];

const LANGUAGE_CHOICES = [
  'Français',
  'Wolof',
  'Bilingue Wolof / Français',
  'English',
  'Español',
  'Arabe',
];

function stripSrtFormattingIfNeeded(raw: string): string {
  if (!/\d{2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{2}:\d{2}:\d{2},\d{3}/.test(raw)) {
    return raw;
  }
  return raw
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

function prepareStorytellingTtsText(raw: string): string {
  const withStoryPauses = raw
    .replace(/\[silence\s*(\d+(?:\.\d+)?)\s*s?\]/gi, ' ... ... ')
    .replace(/\[pause\]/gi, ' ... ')
    .replace(/\[respiration\]/gi, ', ');
  return cleanTextForSpeech(withStoryPauses)
    .replace(/\n{2,}/g, ' ... ')
    .replace(/\n/g, ', ')
    .trim();
}

function buildDefaultVocalStructure(
  rawText: string,
  duckingDb: number,
  introSec: number,
  outroSec: number
): VocalStructureStep[] {
  const cleaned = cleanTextForSpeech(rawText).trim();
  if (!cleaned) return [];

  const blocks = cleaned
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Ý«])/)
    .map((b) => b.trim())
    .filter(Boolean);

  const pickChunk = (startRatio: number, endRatio: number): string => {
    if (blocks.length === 1) return blocks[0].slice(0, 180);
    const s = Math.min(blocks.length - 1, Math.floor(startRatio * blocks.length));
    const e = Math.max(s + 1, Math.min(blocks.length, Math.ceil(endRatio * blocks.length)));
    return blocks.slice(s, e).join(' ').slice(0, 210);
  };

  return [
    {
      section: '1. Ouverture & Accroche du Conte',
      tone: 'Voix proche, posée et chaleureuse (registre intime)',
      cue: 'Débit lent ~110 mots/min · respiration après la phrase d’appel',
      duckingNote: `Intro musicale seule ${introSec.toFixed(1)}s, puis ducking progressif à ${duckingDb} dB dès le premier mot`,
      text: pickChunk(0, 0.25),
    },
    {
      section: '2. Développement & Tableaux',
      tone: 'Narration fluide, articulée et imagée au premier plan',
      cue: 'Débit mesuré ~118 mots/min · micro-pauses de 0.6s entre scènes',
      duckingNote: `Fond sonore maintenu bas (${duckingDb} dB), coupe-aigus 4.2 kHz pour préserver la clarté vocale`,
      text: pickChunk(0.25, 0.65),
    },
    {
      section: '3. Cœur du Récit & Tension Douce',
      tone: 'Intensité contenue, emphase naturelle sur les mots-clés',
      cue: 'Ralentir légèrement sur le passage central · pause respiratoire',
      duckingNote: 'Remontée douce du fond (+4 dB) durant les silences de narration',
      text: pickChunk(0.65, 0.85),
    },
    {
      section: '4. Chute & Résonance Finale',
      tone: 'Voix apaisée et descendante sur les derniers mots',
      cue: 'Débit posé ~105 mots/min · laisser suspendre la dernière phrase',
      duckingNote: `Relâchement progressif (520ms) et épanouissement musical sur ${outroSec.toFixed(1)}s d’outro`,
      text: pickChunk(0.85, 1),
    },
  ];
}

function buildFlowMusicPromptText(params: {
  title: string;
  excerpt: string;
  mood: FlowMoodPreset;
  flowMode: FlowOutputMode;
  vocalLanguage: string;
  detectedMoodLabel: string;
  bpmOverride: number;
  duckingDb: number;
  includeFullText?: boolean;
  voiceStrategy?: FlowVoiceStrategy;
  voiceLabel?: string;
  voiceSignatureEn?: string;
}): string {
  const {
    title,
    excerpt,
    mood,
    flowMode,
    vocalLanguage,
    detectedMoodLabel,
    bpmOverride,
    duckingDb,
    includeFullText = true,
    voiceStrategy = 'flow_voice_signature',
    voiceLabel = '',
    voiceSignatureEn = '',
  } = params;
  const fullStoryText = cleanTextForSpeech(excerpt).trim().slice(0, 2600);
  const shortAtmosphere = fullStoryText.slice(0, 240);
  const useInstrumentalBedForVoxArt =
    voiceStrategy === 'voxart_instrumental_bed' || flowMode === 'instrumental';

  if (flowMode === 'story_bed') {
    const lines = [
      `Title: "${title}"`,
      useInstrumentalBedForVoxArt
        ? `Audio Role: Purely Acoustic Instrumental Storytelling Bed (zero vocals generated — open 300 Hz - 3.5 kHz midrange reserved for VoxArt voice "${voiceLabel || 'Custom Voice'}").`
        : `Vocal Signature (Fixed Series Identity — ${voiceLabel || 'Griot Narrator'}): ${voiceSignatureEn}`,
      `Style & Acoustic Direction: ${mood.label} — ${mood.styleDescriptor}.`,
      `Instruments (100% Acoustic & Dry): ${mood.instruments}.`,
      `Tempo & Vocal Space: ${bpmOverride} BPM · ${detectedMoodLabel} mood · calm unhurried pacing for ${vocalLanguage} storytelling.`,
      `Structure & Ducking:`,
      `[Intro — 6s gentle solo acoustic kora & tambin breath, zero voice]`,
      useInstrumentalBedForVoxArt
        ? `[Story Bed — Instrumental only, calm acoustic progression supporting external voiceover at ${duckingDb} dB]`
        : `[Narration posée — Voix constante selon Signature Vocale ci-dessus, fond acoustique calé à ${duckingDb} dB sous la parole, respirations de 1.5s entre les actes]`,
    ];
    if (includeFullText && fullStoryText) {
      lines.push(fullStoryText);
    } else if (shortAtmosphere) {
      lines.push(`Thème & climat du conte : « ${shortAtmosphere}... »`);
    }
    lines.push(`[Outro — 6s warm acoustic kora & riti fade out]`);
    return lines.join('\n');
  }

  const roleLine =
    flowMode === 'song_lyrics'
      ? `Complete melodic acoustic song in ${vocalLanguage} interpreting the full text below.`
      : flowMode === 'choir_bed'
      ? `Soft acoustic choral harmonies in ${vocalLanguage} leaving clear center vocal space for spoken storytelling voiceover.`
      : `Purely acoustic instrumental track (zero spoken or sung vocals) expressing the exact emotional arc and rhythm of the text below.`;

  const lines = [
    `Title: "${title}"`,
    !useInstrumentalBedForVoxArt && voiceSignatureEn
      ? `Vocal Signature (Fixed Series Identity — ${voiceLabel}): ${voiceSignatureEn}`
      : `Audio Role: Purely Acoustic Instrumental Track (reserved for VoxArt voice "${voiceLabel || 'Custom Voice'}").`,
    `Style & Acoustic Direction: ${mood.label} — ${mood.styleDescriptor}.`,
    `Instruments (Acoustic): ${mood.instruments}.`,
    `Tempo: ${bpmOverride} BPM · Emotional tone: ${detectedMoodLabel}.`,
    `Direction: ${roleLine}`,
  ];

  const textBlock = includeFullText ? fullStoryText : shortAtmosphere;
  if (textBlock) {
    lines.push(
      flowMode === 'instrumental' || useInstrumentalBedForVoxArt
        ? `[Récit littéraire complet à traduire acoustiquement]\n${textBlock}`
        : `[Texte / Paroles complètes en ${vocalLanguage}]\n${textBlock}`
    );
  }

  return lines.join('\n');
}

export const WritingsBookFlowStudio: React.FC<WritingsBookFlowStudioProps> = ({
  library,
  currentDraftText,
  selectedProject,
  apiKey,
  defaultVoiceName,
  customVoices,
  defaultLanguage,
  defaultModel,
  defaultGender,
  defaultStyle,
  onSaveToLibrary,
  onSendToVocalStudio,
  onSendToSlamStudio,
  addToast,
}) => {
  const [customWritings, setCustomWritings] = useState<PortfolioWriting[]>(() =>
    loadLocalCustomWritings()
  );
  const [chapterFilter, setChapterFilter] = useState<'all' | 'project' | 'chronicle' | 'draft'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  // New writing composer modal/drawer
  const [showNewWritingForm, setShowNewWritingForm] = useState(false);
  const [newWritingTitle, setNewWritingTitle] = useState('');
  const [newWritingContent, setNewWritingContent] = useState('');
  const [newWritingDest, setNewWritingDest] = useState<string>('chronicles');
  const importTxtRef = useRef<HTMLInputElement | null>(null);

  // Selection & Excerpt editor on the open book page
  const [selectionMode, setSelectionMode] = useState<'full' | 'excerpt'>('full');
  const [customExcerpt, setCustomExcerpt] = useState('');
  const [highlightedPassage, setHighlightedPassage] = useState('');
  const readerContainerRef = useRef<HTMLDivElement | null>(null);

  // Flow Music Prompt Builder state
  const [flowMoodId, setFlowMoodId] = useState<FlowMoodId>('conte_nocturne');
  const [flowOutputMode, setFlowOutputMode] = useState<FlowOutputMode>('story_bed');
  const [promptLanguage, setPromptLanguage] = useState<string>(defaultLanguage || 'Français');
  const [bpmOverride, setBpmOverride] = useState<number>(70);
  const [flowPromptText, setFlowPromptText] = useState('');
  const [includeFullStoryInPrompt, setIncludeFullStoryInPrompt] = useState<boolean>(true);
  const [promptManuallyEdited, setPromptManuallyEdited] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [gfDispatchReady, setGfDispatchReady] = useState(false);
  const flowSectionRef = useRef<HTMLDivElement | null>(null);

  // Storyteller AI Agent state
  const [agentInstruction, setAgentInstruction] = useState('');
  const [agentMessages, setAgentMessages] = useState<AgentMessageItem[]>([]);
  const [isAgentWorking, setIsAgentWorking] = useState(false);
  const [agentDraft, setAgentDraft] = useState<AgentStoryDraft | null>(null);
  const [customVocalStructure, setCustomVocalStructure] = useState<VocalStructureStep[] | null>(null);
  const [showVocalStructureDetails, setShowVocalStructureDetails] = useState<boolean>(false);

  // Compact Accordion & Dropdown Panels (eviter le scroll long)
  type BookSectionKey = 'agent' | 'reader' | 'flow' | 'assembly';
  const [compactFocusMode, setCompactFocusMode] = useState<boolean>(true);
  const [openSections, setOpenSections] = useState<Record<BookSectionKey, boolean>>({
    agent: false,
    reader: true,
    flow: false,
    assembly: false,
  });
  const [showTocList, setShowTocList] = useState<boolean>(true);
  const [showFlowConfigDrawer, setShowFlowConfigDrawer] = useState<boolean>(false);
  const [showMixSettingsDrawer, setShowMixSettingsDrawer] = useState<boolean>(false);

  const toggleMainSection = (key: BookSectionKey) => {
    setOpenSections((prev) => {
      const nextOpen = !prev[key];
      if (compactFocusMode && nextOpen) {
        return {
          agent: key === 'agent',
          reader: key === 'reader',
          flow: key === 'flow',
          assembly: key === 'assembly',
        };
      }
      return { ...prev, [key]: nextOpen };
    });
  };

  const openSpecificSection = (key: BookSectionKey) => {
    setOpenSections((prev) =>
      compactFocusMode
        ? {
            agent: key === 'agent',
            reader: key === 'reader',
            flow: key === 'flow',
            assembly: key === 'assembly',
          }
        : { ...prev, [key]: true }
    );
  };

  // Imported / Recorded / Local Flow Music Asset
  const [flowMusicAsset, setFlowMusicAsset] = useState<AudioAsset | null>(null);

  // Voiceover generation / custom vocal state + Harmonized Flow Voice Identity
  const [voVoiceName, setVoVoiceName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(HARMONIZED_VOICE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.voiceName) return String(parsed.voiceName);
      }
    } catch {
      // ignore storage error
    }
    return defaultVoiceName || 'Charon';
  });
  const [flowVoiceStrategy, setFlowVoiceStrategy] = useState<FlowVoiceStrategy>(() => {
    try {
      const saved = localStorage.getItem(HARMONIZED_VOICE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.strategy === 'voxart_instrumental_bed') return 'voxart_instrumental_bed';
      }
    } catch {
      // ignore storage error
    }
    return 'flow_voice_signature';
  });
  const [flowVoiceCustomNote, setFlowVoiceCustomNote] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(HARMONIZED_VOICE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.extraNote === 'string') return parsed.extraNote;
      }
    } catch {
      // ignore storage error
    }
    return '';
  });
  const [voLanguage, setVoLanguage] = useState<string>(defaultLanguage || 'Français');
  const [voModel, setVoModel] = useState<'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'>(
    defaultModel || 'gemini-3.8-flash-lite-tts'
  );
  const [voStoryCadence, setVoStoryCadence] = useState<boolean>(true);
  const [isGeneratingVo, setIsGeneratingVo] = useState(false);
  const [voBlob, setVoBlob] = useState<Blob | null>(null);
  const [voUrl, setVoUrl] = useState<string | null>(null);
  const [voLabel, setVoLabel] = useState<string>('');
  const [customVoAsset, setCustomVoAsset] = useState<AudioAsset | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        HARMONIZED_VOICE_STORAGE_KEY,
        JSON.stringify({
          voiceName: voVoiceName,
          strategy: flowVoiceStrategy,
          extraNote: flowVoiceCustomNote,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [voVoiceName, flowVoiceStrategy, flowVoiceCustomNote]);

  const flowVoiceSig = useMemo(
    () => buildFlowVoiceSignature(voVoiceName, customVoices, promptLanguage, flowVoiceCustomNote),
    [voVoiceName, customVoices, promptLanguage, flowVoiceCustomNote]
  );

  // Song Mix & Conte Ducking Assembly state (Voiceover + Flow Music / Local Rhythm)
  const [mixPresetId, setMixPresetId] = useState<SongStylePresetId>('conte_intime');
  const [fallbackRhythmId, setFallbackRhythmId] = useState<string>('mystique_flute_peulh');
  const [voiceVol, setVoiceVol] = useState<number>(1.15);
  const [musicVol, setMusicVol] = useState<number>(0.34);
  const [duckingEnabled, setDuckingEnabled] = useState<boolean>(true);
  const [duckingDepth, setDuckingDepth] = useState<number>(0.74); // ~-11.7 dB under voice
  const [introSec, setIntroSec] = useState<number>(3.0);
  const [outroSec, setOutroSec] = useState<number>(3.4);
  const [isAssembling, setIsAssembling] = useState(false);
  const [assembledBlob, setAssembledBlob] = useState<Blob | null>(null);
  const [assembledUrl, setAssembledUrl] = useState<string | null>(null);
  const [assembledDuration, setAssembledDuration] = useState<number>(0);
  const [lastMixSummary, setLastMixSummary] = useState<string>('');

  // Target project for saving assembled track or new writing
  const projectNames = useMemo(() => Object.keys(library || {}), [library]);
  const [saveTargetProject, setSaveTargetProject] = useState<string>(() => {
    if (selectedProject && selectedProject !== '__NEW__') return selectedProject;
    return projectNames[0] || 'Recueil_VoxArt';
  });

  useEffect(() => {
    if (selectedProject && selectedProject !== '__NEW__') {
      setSaveTargetProject(selectedProject);
    } else if (projectNames.length > 0 && !projectNames.includes(saveTargetProject)) {
      setSaveTargetProject(projectNames[0]);
    }
  }, [selectedProject, projectNames, saveTargetProject]);

  // Cleanup blob URLs on unmount
  const voUrlRef = useRef<string | null>(null);
  const assembledUrlRef = useRef<string | null>(null);
  voUrlRef.current = voUrl;
  assembledUrlRef.current = assembledUrl;
  useEffect(() => {
    return () => {
      if (voUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(voUrlRef.current);
      if (assembledUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(assembledUrlRef.current);
    };
  }, []);

  // Build unified book catalog of all writings across VoxArt
  const allBookEntries = useMemo<BookWritingEntry[]>(() => {
    const entries: BookWritingEntry[] = [];

    if (currentDraftText.trim()) {
      entries.push({
        id: 'draft::current',
        title: 'Brouillon actif (Studio Vocal)',
        sourceType: 'draft',
        sourceLabel: 'Studio en cours',
        dateLabel: 'Maintenant',
        content: currentDraftText.trim(),
        createdAtMs: Date.now(),
      });
    }

    Object.entries(library || {}).forEach(([projName, projData]) => {
      (projData.texts || []).forEach((txt) => {
        const cleanBody = stripSrtFormattingIfNeeded(txt.content || '').trim();
        if (!cleanBody) return;
        entries.push({
          id: `proj::${projName}::${txt.id}`,
          title: txt.name || 'Texte sans titre',
          sourceType: 'project',
          sourceLabel: projName,
          projectName: projName,
          subCategory: txt.subCategory,
          dateLabel: txt.createdAt
            ? new Date(txt.createdAt).toLocaleDateString('fr-FR')
            : 'Projet',
          content: cleanBody,
          createdAtMs: txt.createdAt ? new Date(txt.createdAt).getTime() : txt.id || 0,
        });
      });
    });

    [...customWritings, ...DEFAULT_WRITINGS].forEach((w) => {
      if (!w.content.trim()) return;
      entries.push({
        id: `chron::${w.id}`,
        title: w.title,
        sourceType: 'chronicle',
        sourceLabel: w.theme || 'Écrits & Chroniques',
        dateLabel: w.dateLabel || 'Chronique',
        content: w.content.trim(),
        createdAtMs: w.createdAt || 0,
      });
    });

    return entries;
  }, [currentDraftText, library, customWritings]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allBookEntries.filter((entry) => {
      if (chapterFilter !== 'all' && entry.sourceType !== chapterFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.sourceLabel.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q)
      );
    });
  }, [allBookEntries, chapterFilter, searchQuery]);

  // Keep active page synchronized cleanly
  const activeIndex = useMemo(() => {
    if (filteredEntries.length === 0) return -1;
    const found = filteredEntries.findIndex((e) => e.id === selectedBookId);
    return found >= 0 ? found : 0;
  }, [filteredEntries, selectedBookId]);

  const activeEntry: BookWritingEntry | null =
    activeIndex >= 0 ? filteredEntries[activeIndex] : null;

  const duckingDb = useMemo(
    () =>
      duckingEnabled && duckingDepth > 0.02
        ? Math.round(20 * Math.log10(Math.max(0.08, 1 - duckingDepth)) * 10) / 10
        : 0,
    [duckingEnabled, duckingDepth]
  );

  // Reset excerpt, vocal structure & prompt when switching book page
  useEffect(() => {
    if (!activeEntry) return;
    setSelectionMode('full');
    setCustomExcerpt(activeEntry.content);
    setHighlightedPassage('');
    setCustomVocalStructure(null);
    setPromptManuallyEdited(false);
  }, [activeEntry?.id]);

  const activeMoodPreset = useMemo(
    () => FLOW_MOOD_PRESETS.find((m) => m.id === flowMoodId) || FLOW_MOOD_PRESETS[0],
    [flowMoodId]
  );

  // Selected passage fed to Flow Prompt + Voiceover
  const effectivePassage = useMemo(() => {
    if (!activeEntry) return '';
    return (selectionMode === 'excerpt' ? customExcerpt : activeEntry.content).trim();
  }, [activeEntry, selectionMode, customExcerpt]);

  const toneInfo = useMemo(
    () => detectTextToneRealTime(effectivePassage || activeEntry?.content || ''),
    [effectivePassage, activeEntry?.content]
  );

  const metrics = useMemo(
    () => computeSlamMetrics(effectivePassage || activeEntry?.content || '', voStoryCadence ? 116 : 130),
    [effectivePassage, activeEntry?.content, voStoryCadence]
  );

  const activeVocalStructure = useMemo<VocalStructureStep[]>(() => {
    if (customVocalStructure && customVocalStructure.length > 0) {
      return customVocalStructure;
    }
    return buildDefaultVocalStructure(effectivePassage, duckingDb || -12, introSec, outroSec);
  }, [customVocalStructure, effectivePassage, duckingDb, introSec, outroSec]);

  // Sync generated Flow Music prompt whenever user toggles options unless manually edited
  useEffect(() => {
    if (promptManuallyEdited || !activeEntry) return;
    setFlowPromptText(
      buildFlowMusicPromptText({
        title: activeEntry.title,
        excerpt: effectivePassage,
        mood: activeMoodPreset,
        flowMode: flowOutputMode,
        vocalLanguage: promptLanguage,
        detectedMoodLabel: toneInfo.label || 'Posé & Narratif',
        bpmOverride,
        duckingDb: duckingDb || -12,
        includeFullText: includeFullStoryInPrompt,
        voiceStrategy: flowVoiceStrategy,
        voiceLabel: flowVoiceSig.label,
        voiceSignatureEn: flowVoiceSig.signatureEn,
      })
    );
  }, [
    activeEntry,
    effectivePassage,
    activeMoodPreset,
    flowOutputMode,
    promptLanguage,
    toneInfo.label,
    bpmOverride,
    duckingDb,
    includeFullStoryInPrompt,
    flowVoiceStrategy,
    flowVoiceSig.label,
    flowVoiceSig.signatureEn,
    promptManuallyEdited,
  ]);

  const handleSelectMood = (mood: FlowMoodPreset) => {
    setFlowMoodId(mood.id);
    setBpmOverride(mood.bpm);
    setPromptManuallyEdited(false);
  };

  // Capture highlighted text directly inside the book reading page
  const handleReaderSelectionCheck = () => {
    if (typeof window === 'undefined') return;
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    if (text && readerContainerRef.current && sel?.anchorNode) {
      if (readerContainerRef.current.contains(sel.anchorNode)) {
        setHighlightedPassage(text);
        return;
      }
    }
    setHighlightedPassage('');
  };

  const handleApplyHighlightedSelection = () => {
    if (!highlightedPassage.trim()) return;
    setCustomExcerpt(highlightedPassage.trim());
    setSelectionMode('excerpt');
    setCustomVocalStructure(null);
    setPromptManuallyEdited(false);
    setHighlightedPassage('');
    addToast('Passage sélectionné extrait pour le prompt Flow Music et la voix off.', 'success');
  };

  const handleCopyPrompt = async (customText?: string) => {
    const textToCopy = (customText ?? flowPromptText).trim();
    if (!textToCopy) return false;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
      addToast('Prompt Flow Music copié !', 'success');
      return true;
    } catch {
      addToast('Copie automatique bloquée ; copiez le texte affiché ci-dessous.', 'warning');
      return false;
    }
  };

  const saveStoryEntryToBook = (
    title: string,
    body: string,
    destination: string = 'chronicles'
  ) => {
    const cleanTitle = title.trim() || 'Conte sans titre';
    const cleanBody = body.trim();
    if (!cleanBody) {
      addToast('Le texte du conte est vide.', 'warning');
      return;
    }

    if (destination === 'chronicles') {
      const created: PortfolioWriting = {
        id: `custom_${Date.now()}`,
        title: cleanTitle,
        theme: 'Conte & Carnet · Livre VoxArt',
        dateLabel: new Date().toLocaleDateString('fr-FR', {
          month: 'short',
          year: 'numeric',
        }),
        content: cleanBody,
        createdAt: Date.now(),
      };
      const updated = [created, ...customWritings];
      setCustomWritings(updated);
      saveLocalCustomWritings(updated);
      setChapterFilter('all');
      setSelectedBookId(`chron::${created.id}`);
    } else {
      const targetProj = destination || saveTargetProject || 'Recueil_VoxArt';
      onSaveToLibrary(targetProj, 'texts', cleanTitle, cleanBody, 'script');
      setChapterFilter('all');
    }

    addToast(`Conte « ${cleanTitle} » sauvegardé dans le Livre !`, 'success');
  };

  const sendPromptToGoogleFlow = async (promptOverride?: string) => {
    const targetPrompt = (promptOverride ?? flowPromptText).trim();
    if (!targetPrompt) {
      addToast('Sélectionnez un écrit ou créez un conte avec l’agent avant l’envoi vers Google Flow.', 'warning');
      return;
    }
    if (promptOverride) {
      setFlowPromptText(targetPrompt);
      setPromptManuallyEdited(true);
    }
    await handleCopyPrompt(targetPrompt);
    setGfDispatchReady(true);
    openSpecificSection('flow');
    setTimeout(() => {
      flowSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  const handleLoadAgentDraftIntoReader = (draft: AgentStoryDraft, saveNow = false) => {
    if (saveNow) {
      saveStoryEntryToBook(draft.title, draft.text, 'chronicles');
      setAgentDraft((prev) => (prev ? { ...prev, savedInBook: true } : prev));
    } else {
      setCustomExcerpt(draft.text);
      setSelectionMode('excerpt');
    }
    if (draft.vocalStructure?.length > 0) {
      setCustomVocalStructure(draft.vocalStructure);
    }
    if (draft.flowMusicPrompt) {
      setFlowPromptText(draft.flowMusicPrompt);
      setPromptManuallyEdited(true);
    }
    if (draft.recommendedBpm) {
      setBpmOverride(Math.max(64, Math.min(136, Math.round(draft.recommendedBpm))));
    }
    setFlowOutputMode('story_bed');
    setMixPresetId('conte_intime');
  };

  const handleAgentSubmit = async (directInstruction?: string) => {
    const rawCmd = (directInstruction ?? agentInstruction).trim();
    if (!rawCmd || isAgentWorking) return;

    const lower = rawCmd.toLowerCase();
    const isDirectGfOnly =
      /^(envoi(e|er)?|mets?|transmets?)\s+(vers\s+)?(gf|google\s*flow(\s*music)?|flow\s*music)\s*\.?!?$/i.test(
        lower
      ) || /^gf$/i.test(lower);
    const isDirectSaveOnly =
      /^(sauvegarde(r)?|enregistre(r)?|ajoute(r)?)\s+(ce\s+conte\s+|cet\s+ecrit\s+|l[’']ecrit\s+)?(dans\s+le\s+livre)?\s*\.?!?$/i.test(
        lower
      );

    if (isDirectGfOnly && (agentDraft?.flowMusicPrompt || flowPromptText.trim())) {
      const targetPrompt = agentDraft?.flowMusicPrompt || flowPromptText;
      setAgentMessages((prev) => [
        ...prev,
        { role: 'user', content: rawCmd },
        {
          role: 'assistant',
          content:
            'Prompt conte structuré pour Google Flow Music copié dans votre presse-papiers ! Cliquez sur « Ouvrir Google Flow Music (GF) » ci-dessous pour coller directement et générer votre fond musical.',
        },
      ]);
      if (!directInstruction) setAgentInstruction('');
      await sendPromptToGoogleFlow(targetPrompt);
      return;
    }

    if (isDirectSaveOnly && (agentDraft?.text || effectivePassage)) {
      const titleToSave = agentDraft?.title || activeEntry?.title || 'Conte VoxArt';
      const textToSave = agentDraft?.text || effectivePassage;
      saveStoryEntryToBook(titleToSave, textToSave, 'chronicles');
      if (agentDraft) {
        setAgentDraft({ ...agentDraft, savedInBook: true });
      }
      setAgentMessages((prev) => [
        ...prev,
        { role: 'user', content: rawCmd },
        {
          role: 'assistant',
          content: `C’est fait : « ${titleToSave} » est sauvegardé dans votre Livre des Écrits et sélectionné pour le montage vocal.`,
        },
      ]);
      if (!directInstruction) setAgentInstruction('');
      return;
    }

    setAgentMessages((prev) => [...prev, { role: 'user', content: rawCmd }]);
    if (!directInstruction) setAgentInstruction('');
    setIsAgentWorking(true);

    try {
      const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
      const response = await authFetch(
        '/api/story-agent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            instruction: rawCmd,
            currentTitle: agentDraft?.title || activeEntry?.title || '',
            currentText: agentDraft?.text || effectivePassage || '',
            language: voLanguage || promptLanguage || 'Français',
            moodLabel: activeMoodPreset.label,
            voiceSignature: {
              label: flowVoiceSig.label,
              signatureEn: flowVoiceSig.signatureEn,
              strategy: flowVoiceStrategy,
            },
            history: agentMessages.slice(-6),
            apiKey: effectiveKey,
          }),
        },
        effectiveKey
      );

      const data = await safeJsonResponse<any>(response, 'de l’Agent Conteur');
      if (!response.ok || data.error) {
        throw new Error(data.error || 'Impossible de joindre l’Agent Conteur.');
      }

      const nextTitle = String(data.storyTitle || activeEntry?.title || 'Conte VoxArt').trim();
      const nextText = String(data.storyText || effectivePassage || '').trim();
      const nextStructure: VocalStructureStep[] = Array.isArray(data.vocalStructure)
        ? data.vocalStructure
        : [];
      const nextFlowPrompt = String(data.flowMusicPrompt || '').trim();
      const nextBpm = Number(data.recommendedBpm) || 72;
      const nextDuckDb = Number(data.recommendedDuckingDb) || -12;
      const action = String(data.action || 'create_story');

      const draftObj: AgentStoryDraft = {
        title: nextTitle,
        text: nextText,
        vocalStructure: nextStructure,
        flowMusicPrompt: nextFlowPrompt || flowPromptText,
        recommendedBpm: nextBpm,
        recommendedDuckingDb: nextDuckDb,
        savedInBook: action === 'save_to_book' || action === 'save_and_send_gf',
      };

      setAgentDraft(draftObj);
      if (nextStructure.length > 0) {
        setCustomVocalStructure(nextStructure);
        setShowVocalStructureDetails(true);
      }
      if (nextFlowPrompt) {
        setFlowPromptText(nextFlowPrompt);
        setPromptManuallyEdited(true);
      }
      setBpmOverride(Math.max(64, Math.min(136, Math.round(nextBpm))));
      setFlowOutputMode('story_bed');
      setMixPresetId('conte_intime');

      if (nextDuckDb <= -6 && nextDuckDb >= -20) {
        const computedDepth = Math.min(0.88, Math.max(0.45, 1 - Math.pow(10, nextDuckDb / 20)));
        setDuckingDepth(Number(computedDepth.toFixed(2)));
        setDuckingEnabled(true);
      }

      if (action === 'save_to_book' || action === 'save_and_send_gf') {
        if (nextText) {
          saveStoryEntryToBook(nextTitle, nextText, 'chronicles');
        }
      } else if (action === 'create_story' && nextText) {
        setCustomExcerpt(nextText);
        setSelectionMode('excerpt');
      }

      if (action === 'send_to_gf' || action === 'save_and_send_gf') {
        await sendPromptToGoogleFlow(nextFlowPrompt || flowPromptText);
      }

      setAgentMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: String(
            data.assistantMessage ||
              'Votre conte, sa structure vocale avec ducking et le prompt Google Flow Music sont prêts.'
          ),
        },
      ]);
    } catch (err: any) {
      const errMsg = err?.message || 'Erreur lors de la génération par l’Agent Conteur.';
      setAgentMessages((prev) => [...prev, { role: 'assistant', content: errMsg }]);
      addToast(errMsg, 'error');
    } finally {
      setIsAgentWorking(false);
    }
  };

  const handleCreateNewWriting = () => {
    const cleanTitle = newWritingTitle.trim();
    const cleanBody = newWritingContent.trim();
    if (!cleanTitle || !cleanBody) {
      addToast('Indiquez un titre et le texte de votre écrit.', 'warning');
      return;
    }

    saveStoryEntryToBook(cleanTitle, cleanBody, newWritingDest);
    setNewWritingTitle('');
    setNewWritingContent('');
    setShowNewWritingForm(false);
  };

  const handleImportTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const cleaned = stripSrtFormattingIfNeeded(raw).trim();
      if (!cleaned) {
        addToast('Ce fichier texte est vide.', 'info');
        return;
      }
      setNewWritingTitle(file.name.replace(/\.[^/.]+$/, ''));
      setNewWritingContent(cleaned);
      setShowNewWritingForm(true);
    } catch {
      addToast('Impossible de lire ce fichier texte.', 'error');
    }
  };

  // Generate Voiceover via VoxArt /api/tts for the selected book passage
  const handleGenerateVoiceover = async () => {
    const sourceText = effectivePassage || agentDraft?.text || '';
    const cleanBody = voStoryCadence
      ? prepareStorytellingTtsText(sourceText)
      : cleanTextForSpeech(sourceText);
    if (!cleanBody) {
      addToast('Sélectionnez ou saisissez un passage texte avant de générer la voix off.', 'warning');
      return;
    }

    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    setIsGeneratingVo(true);
    try {
      const resolved = resolveVoicePayloadForTTS(
        voVoiceName,
        customVoices,
        voModel,
        defaultGender,
        defaultStyle
      );
      const isWolof = voLanguage.toLowerCase().includes('wolof');
      const storyDeliveryStyle =
        voStoryCadence && !isWolof
          ? [
              resolved.style,
              'Narration de conte posée et chaleureuse, voix proche du micro, rythme calme avec pauses respiratoires expressives entre les phrases.',
            ]
              .filter(Boolean)
              .join(' ')
          : resolved.style;

      const response = await authFetch(
        '/api/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanBody,
            voiceName: resolved.voiceName,
            model: resolved.model,
            language: voLanguage,
            gender: resolved.gender,
            style: storyDeliveryStyle,
            customVoiceStyle: resolved.customVoiceStyle,
            apiKey: effectiveKey,
          }),
        },
        effectiveKey
      );
      const data = await safeJsonResponse<any>(response, 'du moteur vocal');
      if (!response.ok || !data.audio || data.fallback) {
        throw new Error(data.error || data.message || 'Échec de synthèse vocale.');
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
      const nextUrl = URL.createObjectURL(blob);

      if (voUrl?.startsWith('blob:')) URL.revokeObjectURL(voUrl);
      setVoBlob(blob);
      setVoUrl(nextUrl);
      setVoLabel(voStoryCadence ? `Voix Conte (${voLanguage})` : `Voix IA (${voLanguage})`);
      setCustomVoAsset(null);
      addToast('Voix off générée ! Lancez l’assemblage avec ducking Conte.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de la synthèse de la voix off.', 'error');
    } finally {
      setIsGeneratingVo(false);
    }
  };

  const handleCustomVoChange = (asset: AudioAsset | null) => {
    setCustomVoAsset(asset);
    if (!asset) {
      if (voUrl?.startsWith('blob:')) URL.revokeObjectURL(voUrl);
      setVoBlob(null);
      setVoUrl(null);
      setVoLabel('');
      return;
    }
    if (voUrl?.startsWith('blob:')) URL.revokeObjectURL(voUrl);
    setVoBlob(asset.blob);
    setVoUrl(URL.createObjectURL(asset.blob));
    setVoLabel(asset.filename);
    addToast(`Voix off « ${asset.filename} » prête pour le morceau.`, 'success');
  };

  // Assemble Voiceover + Flow Music track (or local traditional accompaniment) into final .wav Conte track
  const handleAssembleTrack = async () => {
    if (!voBlob && !flowMusicAsset?.blob) {
      addToast('Générez/importez une voix off ou importez une piste Flow Music.', 'warning');
      return;
    }

    setIsAssembling(true);
    try {
      let finalBlob: Blob;
      let finalDur = 0;
      let mixInfo = '';

      if (voBlob) {
        const preset =
          SONG_STYLE_PRESETS.find((p) => p.id === mixPresetId) || SONG_STYLE_PRESETS[0];
        const isStory = Boolean(preset.effects.storytellingMode) || mixPresetId === 'conte_intime';
        const result = await renderSongSequence({
          vocalBlob: voBlob,
          rhythmPresetId: flowMusicAsset ? 'none' : fallbackRhythmId,
          customMusicBlob: flowMusicAsset?.blob || null,
          effects: {
            ...preset.effects,
            voiceVolume: voiceVol,
            musicVolume: musicVol,
            introOutroPad: true,
            storytellingMode: isStory,
            introSec,
            outroSec,
            bedLowpassHz: isStory ? 4200 : 11000,
            ducking: {
              enabled: duckingEnabled,
              depth: duckingEnabled ? duckingDepth : 0,
              thresholdDb: -34,
              attackMs: 120,
              releaseMs: 520,
            },
          },
        });
        finalBlob = result.blob;
        finalDur = result.durationSec;
        mixInfo = `Voix off ${Math.round(voiceVol * 100)}% · Fond ${Math.round(musicVol * 100)}% · Ducking ${
          duckingEnabled ? `${result.appliedDuckingDb} dB` : 'inactif'
        } · Intro ${result.introSec.toFixed(1)}s / Outro ${result.outroSec.toFixed(1)}s`;
      } else if (flowMusicAsset) {
        // Flow Music track alone without voiceover
        finalBlob = flowMusicAsset.blob;
        finalDur = flowMusicAsset.durationSec;
        mixInfo = 'Piste Flow Music seule (sans voix off)';
      } else {
        return;
      }

      if (assembledUrl?.startsWith('blob:')) URL.revokeObjectURL(assembledUrl);
      setAssembledBlob(finalBlob);
      setAssembledUrl(URL.createObjectURL(finalBlob));
      setAssembledDuration(finalDur);
      setLastMixSummary(mixInfo);
      addToast('Morceau Conte assemblé avec ducking dynamique !', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de l’assemblage audio du morceau.', 'error');
    } finally {
      setIsAssembling(false);
    }
  };

  const handleSaveAssembledToLibrary = async () => {
    const blobToSave = assembledBlob || flowMusicAsset?.blob || voBlob;
    if (!blobToSave) {
      addToast('Aucun audio prêt à sauvegarder.', 'info');
      return;
    }
    const baseName = (activeEntry?.title || 'Morceau_VoxArt')
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 42);
    const title = assembledBlob
      ? `Morceau_${baseName}`
      : flowMusicAsset
      ? `Flow_${baseName}`
      : `Voix_${baseName}`;
    try {
      const dataUrl = await blobToBase64DataUrl(blobToSave);
      onSaveToLibrary(saveTargetProject || 'Recueil_VoxArt', 'audios', title, dataUrl, 'mix');
      addToast(`« ${title} » sauvegardé dans le projet « ${saveTargetProject} » !`, 'success');
    } catch {
      addToast('Impossible de sauvegarder cet audio dans la bibliothèque.', 'error');
    }
  };

  const handleDownloadAssembled = () => {
    const blobToSave = assembledBlob || flowMusicAsset?.blob || voBlob;
    if (!blobToSave) return;
    const baseName = (activeEntry?.title || 'morceau_voxart')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 42);
    const ext = blobToSave.type.includes('mp3') ? 'mp3' : 'wav';
    void triggerSafeDownload(blobToSave, `${baseName}_morceau.${ext}`);
    addToast('Téléchargement du morceau lancé !', 'success');
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4">
      {/* Book Header */}
      <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#a6e3a1]/15 border border-[#a6e3a1]/35 text-[#a6e3a1] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#cdd6f4] tracking-tight truncate">
                Livre des Écrits &amp; Studio Flow
              </h1>
              <p className="text-xs text-[#a6adc8] tabular-nums">
                {allBookEntries.length} écrit{allBookEntries.length > 1 ? 's' : ''} réuni
                {allBookEntries.length > 1 ? 's' : ''} · Sélectionnez un texte, générez son prompt Flow Music et assemblez votre morceau
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <input
              ref={importTxtRef}
              type="file"
              accept=".txt,.md,.srt,text/plain"
              className="hidden"
              onChange={(e) => void handleImportTextFile(e)}
            />
            <button
              type="button"
              onClick={() => importTxtRef.current?.click()}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#181825] hover:bg-[#313244] border border-[#45475a] text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#89b4fa]" />
              <span>Importer .txt</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewWritingForm((v) => !v)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouvel écrit</span>
            </button>
          </div>
        </div>

        {/* New Writing Drawer */}
        {showNewWritingForm && (
          <div className="vox-drawer-reveal p-3.5 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#cdd6f4] inline-flex items-center gap-1.5">
                <FilePlus2 className="w-4 h-4 text-[#a6e3a1]" />
                <span>Ajouter une page au Livre des Écrits</span>
              </span>
              <button
                type="button"
                onClick={() => setShowNewWritingForm(false)}
                aria-label="Fermer"
                className="p-1 rounded-lg text-[#a6adc8] hover:text-[#cdd6f4] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Titre du poème, chant ou récit..."
                value={newWritingTitle}
                onChange={(e) => setNewWritingTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] focus:outline-none focus:border-[#89b4fa]"
              />
              <select
                value={newWritingDest}
                onChange={(e) => setNewWritingDest(e.target.value)}
                aria-label="Chapitre de destination"
                className="w-full px-3 py-2 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] focus:outline-none focus:border-[#89b4fa] cursor-pointer"
              >
                <option value="chronicles">Enregistrer dans Chroniques &amp; Carnet</option>
                {projectNames.map((pn) => (
                  <option key={pn} value={pn}>
                    Projet : {pn}
                  </option>
                ))}
                {projectNames.length === 0 && (
                  <option value="Recueil_VoxArt">Nouveau projet : Recueil_VoxArt</option>
                )}
              </select>
            </div>
            <textarea
              rows={4}
              placeholder="Collez ou composez votre texte ici..."
              value={newWritingContent}
              onChange={(e) => setNewWritingContent(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] leading-relaxed focus:outline-none focus:border-[#89b4fa]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewWritingForm(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#181825] border border-[#313244] text-xs font-semibold text-[#a6adc8] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleCreateNewWriting}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#a6e3a1] hover:opacity-95 text-[#11111b] text-xs font-bold cursor-pointer"
              >
                Ajouter au livre
              </button>
            </div>
          </div>
        )}

        {/* Filter & Search bar */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#a6adc8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Rechercher un titre, un vers, un projet..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] focus:outline-none focus:border-[#89b4fa]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#11111b] border border-[#313244] overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Tout' },
                { id: 'project', label: 'Projets' },
                { id: 'chronicle', label: 'Chroniques' },
                { id: 'draft', label: 'Brouillon' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChapterFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  chapterFilter === tab.id
                    ? 'bg-[#89b4fa] text-[#11111b]'
                    : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Two-Page Open Book Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PAGE: Table of Contents (Index du Livre - déroulant compact) */}
        <aside className="lg:col-span-4 bg-[#1e1e2e] border border-[#313244] rounded-2xl p-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowTocList((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded-xl hover:bg-[#181825] transition-colors cursor-pointer text-left"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold text-[#cdd6f4]">Table des matières</h2>
                <span className="text-[10px] text-[#89b4fa] font-mono tabular-nums">
                  ({filteredEntries.length})
                </span>
              </div>
              {!showTocList && activeEntry && (
                <div className="text-[11px] text-[#a6adc8] truncate mt-0.5">
                  Page active : {activeEntry.title}
                </div>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa] shrink-0">
              <span>{showTocList ? 'Réduire' : 'Ouvrir'}</span>
              {showTocList ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>

          {showTocList && (
            <>
              {filteredEntries.length > 0 ? (
                <div className="divide-y divide-[#313244] max-h-[260px] lg:max-h-[460px] overflow-y-auto pr-1">
                  {filteredEntries.map((item, idx) => {
                    const isSelected = activeEntry?.id === item.id;
                    const words = item.content.split(/\s+/).filter(Boolean).length;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSelectedBookId(item.id);
                          openSpecificSection('reader');
                        }}
                        className={`w-full text-left py-2 px-2.5 my-0.5 rounded-xl transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#89b4fa]/15 text-[#cdd6f4]'
                            : 'hover:bg-[#181825] text-[#cdd6f4]'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`text-xs font-semibold truncate ${
                              isSelected ? 'text-[#89b4fa]' : 'text-[#cdd6f4]'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}. {item.title}
                          </span>
                          <span className="text-[10px] font-mono text-[#a6adc8] tabular-nums shrink-0">
                            {words} mots
                          </span>
                        </div>
                        <div className="text-[11px] text-[#a6adc8] truncate mt-0.5">
                          {item.sourceLabel} · {item.dateLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-8 px-4 text-center space-y-2.5">
                  <p className="text-xs text-[#a6adc8]">
                    Aucun écrit ne correspond à cette recherche.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setChapterFilter('all');
                      setShowNewWritingForm(true);
                    }}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#89b4fa] text-[#11111b] text-xs font-bold cursor-pointer"
                  >
                    Écrire ou importer un texte
                  </button>
                </div>
              )}

              {/* Book Pagination Controls */}
              {filteredEntries.length > 1 && activeIndex >= 0 && (
                <div className="pt-2 border-t border-[#313244] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => setSelectedBookId(filteredEntries[activeIndex - 1].id)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#181825] border border-[#313244] text-xs font-semibold text-[#cdd6f4] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Précédent</span>
                  </button>
                  <span className="text-[11px] font-mono text-[#a6adc8] tabular-nums">
                    {activeIndex + 1} / {filteredEntries.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeIndex >= filteredEntries.length - 1}
                    onClick={() => setSelectedBookId(filteredEntries[activeIndex + 1].id)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#181825] border border-[#313244] text-xs font-semibold text-[#cdd6f4] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Suivant</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </aside>

        {/* RIGHT PAGE: Accordéon épuré des composants (évite le scroll long) */}
        <section className="lg:col-span-8 space-y-2.5">
          {/* Barre de contrôle rapide / Mode compact */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#181825] border border-[#313244]">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'agent', label: 'Agent Conteur' },
                  { id: 'reader', label: 'Page du Livre' },
                  { id: 'flow', label: '1. Flow Music (GF)' },
                  { id: 'assembly', label: '2. Voix & Mix' },
                ] as const
              ).map((tab) => {
                const isOpen = openSections[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => toggleMainSection(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      isOpen
                        ? 'bg-[#89b4fa] text-[#11111b]'
                        : 'bg-[#11111b] text-[#a6adc8] hover:text-[#cdd6f4] border border-[#313244]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setCompactFocusMode((v) => !v)}
              className="text-[11px] font-medium text-[#a6adc8] hover:text-[#cdd6f4] cursor-pointer whitespace-nowrap"
              title="En mode focus, ouvrir un bloc referme automatiquement les autres pour éviter tout scroll."
            >
              {compactFocusMode ? 'Mode épuré : 1 bloc ouvert' : 'Mode multi-blocs'}
            </button>
          </div>

          {/* BLOC DEROULANT 0 : AGENT CONTEUR & ENVOI VERS GOOGLE FLOW MUSIC */}
          <div className="bg-[#1e1e2e] border border-[#89b4fa]/35 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleMainSection('agent')}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#181825]/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#89b4fa]/15 border border-[#89b4fa]/40 text-[#89b4fa] flex items-center justify-center shrink-0">
                  <Bot className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                    Agent Conteur &amp; Envoi vers Google Flow Music (GF)
                  </div>
                  <div className="text-[11px] text-[#a6adc8] truncate">
                    {agentDraft
                      ? `Conte prêt : « ${agentDraft.title} »`
                      : 'Créer un conte RidiaLArt-Vision, sauvegarder dans le livre ou « envoi vers gf »'}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa] shrink-0">
                <span>{openSections.agent ? 'Réduire' : 'Ouvrir'}</span>
                {openSections.agent ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            {openSections.agent && (
              <div className="px-4 pb-4 pt-1 border-t border-[#313244] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-[#a6adc8]">
                    Doctrine RidiaLArt-Vision (Observation → Esquisse → Synesthésie → Transposition)
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAgentInstruction(
                          'Crée un conte RidiaLArt-Vision ancré à Saly et Ngaparou sur la naissance d’une œuvre : un vieux joueur de kora et un peintre relient les 4 étapes (Observation, Esquisse, Synesthésie, Transposition) entre bois de vène, Bazin indigo et VoxArt.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-medium text-[#cdd6f4] cursor-pointer"
                    >
                      Idée de conte
                    </button>
                    <button
                      type="button"
                      disabled={isAgentWorking}
                      onClick={() => void handleAgentSubmit('sauvegarde dans le livre')}
                      className="px-2.5 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#a6e3a1]/40 text-[11px] font-semibold text-[#a6e3a1] cursor-pointer disabled:opacity-50"
                    >
                      Sauvegarder dans le livre
                    </button>
                    <button
                      type="button"
                      disabled={isAgentWorking}
                      onClick={() => void handleAgentSubmit('envoi vers gf')}
                      className="px-2.5 py-1 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 border border-[#89b4fa]/50 text-[11px] font-semibold text-[#89b4fa] cursor-pointer disabled:opacity-50"
                    >
                      Envoi vers GF
                    </button>
                  </div>
                </div>

                {agentMessages.length > 0 && (
                  <div className="max-h-32 overflow-y-auto space-y-1.5 p-2.5 rounded-xl bg-[#11111b] border border-[#313244]">
                    {agentMessages.slice(-4).map((msg, i) => (
                      <div
                        key={i}
                        className={`text-xs leading-relaxed px-2.5 py-1.5 rounded-lg ${
                          msg.role === 'user'
                            ? 'bg-[#89b4fa]/15 text-[#cdd6f4] ml-6'
                            : 'bg-[#181825] text-[#a6adc8] mr-6 border border-[#313244]'
                        }`}
                      >
                        <span className="font-bold text-[#cdd6f4] mr-1.5">
                          {msg.role === 'user' ? 'Vous :' : 'Agent :'}
                        </span>
                        {msg.content}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAgentSubmit();
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={agentInstruction}
                    onChange={(e) => setAgentInstruction(e.target.value)}
                    placeholder="Ex : Invente un conte ancré à Saint-Louis · ou « envoi vers gf »..."
                    className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#11111b] border border-[#45475a] text-xs text-[#cdd6f4] focus:outline-none focus:border-[#89b4fa]"
                  />
                  <button
                    type="submit"
                    disabled={isAgentWorking || !agentInstruction.trim()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    {isAgentWorking ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{isAgentWorking ? 'Création...' : 'Demander à l’Agent'}</span>
                  </button>
                </form>

                {agentDraft && (
                  <div className="p-2.5 rounded-xl bg-[#11111b] border border-[#a6e3a1]/40 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#a6e3a1]">
                        Conte préparé
                      </span>
                      <div className="text-xs font-bold text-[#cdd6f4] truncate">
                        {agentDraft.title}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!agentDraft.savedInBook ? (
                        <button
                          type="button"
                          onClick={() => handleLoadAgentDraftIntoReader(agentDraft, true)}
                          className="min-h-[32px] px-3 py-1 rounded-lg bg-[#a6e3a1] text-[#11111b] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Sauvegarder dans le Livre</span>
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-[#a6e3a1]/15 text-[#a6e3a1] text-[11px] font-semibold inline-flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          <span>Sauvegardé</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void sendPromptToGoogleFlow(agentDraft.flowMusicPrompt)}
                        className="min-h-[32px] px-3 py-1 rounded-lg bg-[#89b4fa] text-[#11111b] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Envoi vers GF</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {activeEntry ? (
            <>
              {/* BLOC DEROULANT 1 : PAGE READING & SELECTION CARD */}
              <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleMainSection('reader')}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#181825]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#a6e3a1]/15 border border-[#a6e3a1]/35 text-[#a6e3a1] flex items-center justify-center shrink-0">
                      <BookOpen className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                        Page du Livre : {activeEntry.title}
                      </div>
                      <div className="text-[11px] text-[#a6adc8] truncate tabular-nums">
                        {activeEntry.sourceLabel} · {metrics.wordCount} mots · ~{formatMinutesSeconds(metrics.estimatedSeconds)} · {toneInfo.label}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa] shrink-0">
                    <span>{openSections.reader ? 'Réduire' : 'Ouvrir'}</span>
                    {openSections.reader ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                {openSections.reader && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#313244] space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSendToSlamStudio(activeEntry.title, effectivePassage)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-semibold text-[#fbbf24] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Feather className="w-3.5 h-3.5" />
                          <span>Slam</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendToVocalStudio(effectivePassage)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] text-[11px] font-semibold text-[#89b4fa] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Studio Vocal</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openSpecificSection('flow')}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 border border-[#89b4fa]/40 text-[11px] font-semibold text-[#89b4fa] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Music className="w-3.5 h-3.5" />
                          <span>Créer Prompt Flow</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {highlightedPassage && (
                          <button
                            type="button"
                            onClick={handleApplyHighlightedSelection}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#a6e3a1] text-[#11111b] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Scissors className="w-3 h-3" />
                            <span>Extraire la sélection</span>
                          </button>
                        )}
                        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#11111b] border border-[#313244]">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectionMode('full');
                              setCustomVocalStructure(null);
                              setPromptManuallyEdited(false);
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                              selectionMode === 'full'
                                ? 'bg-[#89b4fa] text-[#11111b]'
                                : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                            }`}
                          >
                            Texte entier
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectionMode('excerpt');
                              setCustomVocalStructure(null);
                              setPromptManuallyEdited(false);
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                              selectionMode === 'excerpt'
                                ? 'bg-[#89b4fa] text-[#11111b]'
                                : 'text-[#a6adc8] hover:text-[#cdd6f4]'
                            }`}
                          >
                            Extrait choisi
                          </button>
                        </div>
                      </div>
                    </div>

                    {selectionMode === 'full' ? (
                      <div
                        ref={readerContainerRef}
                        onMouseUp={handleReaderSelectionCheck}
                        onKeyUp={handleReaderSelectionCheck}
                        onTouchEnd={handleReaderSelectionCheck}
                        className="max-h-52 overflow-y-auto p-3.5 rounded-xl bg-[#11111b] border border-[#313244] text-xs sm:text-sm text-[#cdd6f4]/95 leading-relaxed whitespace-pre-line select-text"
                      >
                        {activeEntry.content}
                      </div>
                    ) : (
                      <textarea
                        rows={5}
                        value={customExcerpt}
                        onChange={(e) => {
                          setCustomExcerpt(e.target.value);
                          setCustomVocalStructure(null);
                          setPromptManuallyEdited(false);
                        }}
                        placeholder="Saisissez ou ajustez ici les vers ou le passage exact pour votre conte ou morceau..."
                        className="w-full p-3 rounded-xl bg-[#11111b] border border-[#89b4fa]/50 text-xs sm:text-sm text-[#cdd6f4] leading-relaxed focus:outline-none focus:border-[#89b4fa]"
                      />
                    )}

                    {/* SUB-DROPDOWN: STRUCTURED VOCAL BREAKDOWN & DUCKING CUES */}
                    {activeVocalStructure.length > 0 && (
                      <div className="pt-2 border-t border-[#313244] space-y-2">
                        <button
                          type="button"
                          onClick={() => setShowVocalStructureDetails((v) => !v)}
                          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer py-1 px-1.5 rounded-lg hover:bg-[#181825]"
                        >
                          <span className="text-xs font-bold text-[#cdd6f4] inline-flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-[#a6e3a1]" />
                            <span>Structure vocale &amp; indications du ducking ({activeVocalStructure.length} temps)</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa]">
                            <span>{showVocalStructureDetails ? 'Masquer' : 'Afficher'}</span>
                            {showVocalStructureDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </span>
                        </button>

                        {showVocalStructureDetails && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {activeVocalStructure.map((step, idx) => (
                              <div
                                key={idx}
                                className="p-2.5 rounded-xl bg-[#11111b] border border-[#313244] space-y-1"
                              >
                                <div className="text-xs font-bold text-[#89b4fa]">{step.section}</div>
                                <div className="text-[11px] text-[#cdd6f4]">
                                  <span className="font-semibold text-[#fbbf24]">Voix :</span> {step.tone}
                                </div>
                                <div className="text-[11px] text-[#a6adc8]">
                                  <span className="font-semibold text-[#cdd6f4]">Débit :</span> {step.cue}
                                </div>
                                <div className="text-[11px] text-[#a6e3a1]">
                                  <span className="font-semibold">Ducking :</span> {step.duckingNote}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* BLOC DEROULANT 2 : PROMPT FLOW MUSIC BUILDER + IMPORT */}
              <div
                ref={flowSectionRef}
                className="bg-[#1e1e2e] border border-[#313244] rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleMainSection('flow')}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#181825]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#fbbf24]/15 border border-[#fbbf24]/35 text-[#fbbf24] flex items-center justify-center shrink-0">
                      <Music className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                        1. Prompt Google Flow Music (GF) &amp; Voix Signature
                      </div>
                      <div className="text-[11px] text-[#a6adc8] truncate">
                        {activeMoodPreset.label} · {bpmOverride} BPM · Voix : {flowVoiceSig.label}
                        {flowMusicAsset ? ' · Audio importé prêt' : ''}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa] shrink-0">
                    <span>{openSections.flow ? 'Réduire' : 'Ouvrir'}</span>
                    {openSections.flow ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                {openSections.flow && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#313244] space-y-3">
                    {/* Bouton déroulant secondaire : Réglages Ambiance, Voix Signature & Tempo */}
                    <div className="rounded-xl bg-[#11111b] border border-[#313244] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowFlowConfigDrawer((v) => !v)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#181825] transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-[#89b4fa]" />
                          <span>Réglages : Ambiance ({activeMoodPreset.label}, {bpmOverride} BPM) &amp; Voix Signature</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa] shrink-0">
                          <span>{showFlowConfigDrawer ? 'Masquer' : 'Configurer'}</span>
                          {showFlowConfigDrawer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                      </button>

                      {showFlowConfigDrawer && (
                        <div className="p-3 border-t border-[#313244] space-y-3">
                          {/* Musical Ambiance Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {FLOW_MOOD_PRESETS.map((preset) => {
                              const active = flowMoodId === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => handleSelectMood(preset)}
                                  className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#89b4fa]/15 border-[#89b4fa]/70 text-[#cdd6f4]'
                                      : 'bg-[#181825] border-[#313244] hover:border-[#45475a] text-[#a6adc8]'
                                  }`}
                                >
                                  <div className={`text-xs font-semibold truncate ${active ? 'text-[#89b4fa]' : 'text-[#cdd6f4]'}`}>
                                    {preset.label}
                                  </div>
                                  <div className="text-[10px] font-mono tabular-nums mt-0.5 text-[#a6adc8]">
                                    {preset.bpm} BPM
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                {/* Harmonized Voice Identity for Series Consistency */}
                <div className="p-3 rounded-xl bg-[#11111b] border border-[#89b4fa]/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#cdd6f4] inline-flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-[#89b4fa]" />
                      <span>Voix Signature de la Série (harmonisation Flow Music &amp; VoxArt)</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#a6e3a1]">
                      {flowVoiceSig.isCustom ? 'Profil Personnalisé actif' : `Voix Studio : ${flowVoiceSig.label}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#a6adc8]">
                        Voix personnalisée / Profil de référence
                      </label>
                      <select
                        value={voVoiceName}
                        onChange={(e) => {
                          setVoVoiceName(e.target.value);
                          setPromptManuallyEdited(false);
                        }}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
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
                        <optgroup label="Voix Studio">
                          {BASE_GEMINI_VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} — {v.summary}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#a6adc8]">
                        Mode d’harmonisation vocale
                      </label>
                      <select
                        value={flowVoiceStrategy}
                        onChange={(e) => {
                          setFlowVoiceStrategy(e.target.value as FlowVoiceStrategy);
                          setPromptManuallyEdited(false);
                        }}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                      >
                        <option value="flow_voice_signature">
                          Injecter la Signature Vocale fixe dans Flow Music
                        </option>
                        <option value="voxart_instrumental_bed">
                          Lit 100 % Instrumental Flow + Ma Voix VoxArt (identique à 100 %)
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <input
                      type="text"
                      value={flowVoiceCustomNote}
                      onChange={(e) => {
                        setFlowVoiceCustomNote(e.target.value);
                        setPromptManuallyEdited(false);
                      }}
                      placeholder="Précision vocale fixe optionnelle (ex: Senegalese French accent, deep calm elder griot warmth...)"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#181825] border border-[#313244] text-[11px] text-[#cdd6f4] focus:outline-none focus:border-[#89b4fa]"
                    />
                    <p className="text-[10px] text-[#a6adc8] leading-snug">
                      {flowVoiceStrategy === 'flow_voice_signature'
                        ? `Signature injectée automatiquement : ${flowVoiceSig.signatureEn}`
                        : `Flow Music produira uniquement le lit acoustique ; vous poserez ensuite exactement votre voix « ${flowVoiceSig.label} » à l’étape 2 ci-dessous.`}
                    </p>
                  </div>
                </div>

                {/* Flow Mode, Language, Tempo */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#a6adc8]">
                      Rôle de l’audio Flow Music
                    </label>
                    <select
                      value={flowOutputMode}
                      onChange={(e) => {
                        setFlowOutputMode(e.target.value as FlowOutputMode);
                        setPromptManuallyEdited(false);
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#11111b] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                    >
                      <option value="story_bed">Lit sonore de Conte (Voix off devant + Ducking prêt)</option>
                      <option value="choir_bed">Chœur doux + Fond pour Voix Off</option>
                      <option value="song_lyrics">Chanson complète chantée</option>
                      <option value="instrumental">Instrumental pur d’après le texte</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#a6adc8]">
                      Langue musicale
                    </label>
                    <select
                      value={promptLanguage}
                      onChange={(e) => {
                        setPromptLanguage(e.target.value);
                        setPromptManuallyEdited(false);
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#11111b] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                    >
                      {LANGUAGE_CHOICES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#a6adc8]">
                      <span>Tempo suggéré</span>
                      <span className="font-mono tabular-nums text-[#89b4fa]">{bpmOverride} BPM</span>
                    </div>
                    <input
                      type="range"
                      min={64}
                      max={136}
                      step={2}
                      value={bpmOverride}
                      onChange={(e) => {
                        setBpmOverride(Number(e.target.value));
                        setPromptManuallyEdited(false);
                      }}
                      className="w-full accent-[#89b4fa] cursor-pointer mt-2"
                    />
                  </div>
                </div>

                        </div>
                      )}
                    </div>

                {/* Editable Prompt Output + Flow Music Links */}
                <div className="p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
                  <label className="flex items-center justify-between gap-2 text-xs text-[#cdd6f4] cursor-pointer select-none">
                    <span className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeFullStoryInPrompt}
                        onChange={(e) => {
                          setIncludeFullStoryInPrompt(e.target.checked);
                          setPromptManuallyEdited(false);
                        }}
                        className="accent-[#89b4fa] cursor-pointer"
                      />
                      <span>Intégrer le texte complet du conte dans le prompt Flow Music</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#a6adc8]">
                      {includeFullStoryInPrompt ? 'Récit complet inclus' : 'Climat seul'}
                    </span>
                  </label>

                  <textarea
                    rows={7}
                    value={flowPromptText}
                    onChange={(e) => {
                      setFlowPromptText(e.target.value);
                      setPromptManuallyEdited(true);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] leading-relaxed focus:outline-none focus:border-[#89b4fa]"
                  />

                  {gfDispatchReady && (
                    <div className="p-2.5 rounded-xl bg-[#a6e3a1]/15 border border-[#a6e3a1]/45 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#a6e3a1]">
                        Prêt pour Google Flow Music (GF) : prompt copié — ouvrez le lien, collez-le et réimportez l’audio juste en dessous.
                      </span>
                      <a
                        href="https://flowmusic.google"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1 rounded-lg bg-[#a6e3a1] text-[#11111b] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>Aller sur Flow Music (GF)</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt()}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        copiedPrompt
                          ? 'bg-[#a6e3a1]/15 border-[#a6e3a1]/50 text-[#a6e3a1]'
                          : 'bg-[#181825] hover:bg-[#313244] border-[#45475a] text-[#cdd6f4]'
                      }`}
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Prompt copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#a6adc8] shrink-0" />
                          <span>Copier le prompt</span>
                        </>
                      )}
                    </button>

                    <a
                      href="https://flowmusic.google"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        void handleCopyPrompt();
                        setGfDispatchReady(true);
                      }}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <span>Envoi vers GF (Flow Music)</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>

                    <a
                      href="https://labs.google/fx/tools/music-fx"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleCopyPrompt()}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-[#181825] hover:bg-[#313244] border border-[#45475a] text-xs font-semibold text-[#89b4fa] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <span>Ouvrir MusicFX</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>

                  {/* AudioInputControl to import Flow Music generated audio */}
                  <div className="pt-1 space-y-1">
                    <div className="text-[11px] font-semibold text-[#a6adc8]">
                      Importer l’audio créé avec Flow Music (ou choisir un fond local) :
                    </div>
                    <AudioInputControl
                      value={flowMusicAsset}
                      onChange={setFlowMusicAsset}
                      flowPromptSuggestion={flowPromptText}
                    />
                  </div>
                    </div>
                  </div>
                )}
              </div>

              {/* BLOC DEROULANT 3 : VOICEOVER + ASSEMBLE AS A SONG */}
              <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleMainSection('assembly')}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#181825]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#a6e3a1]/15 border border-[#a6e3a1]/35 text-[#a6e3a1] flex items-center justify-center shrink-0">
                      <Disc className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                        2. Voix Off &amp; Assemblage en Morceau
                      </div>
                      <div className="text-[11px] text-[#a6adc8] truncate">
                        {assembledUrl
                          ? `Morceau prêt (${assembledDuration.toFixed(1)}s)`
                          : voUrl
                          ? `Voix prête : ${voLabel} · Ducking ${duckingEnabled ? `${duckingDb} dB` : 'off'}`
                          : `Voix : ${flowVoiceSig.label} · Ducking ${duckingEnabled ? `${duckingDb} dB` : 'off'}`}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa] shrink-0">
                    <span>{openSections.assembly ? 'Réduire' : 'Ouvrir'}</span>
                    {openSections.assembly ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                {openSections.assembly && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#313244] space-y-3">

                {/* Voiceover Controls */}
                <div className="p-3.5 rounded-xl bg-[#11111b] border border-[#313244] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#a6adc8]">
                        Voix Off
                      </label>
                      <select
                        value={voVoiceName}
                        onChange={(e) => setVoVoiceName(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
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
                        <optgroup label="Voix Studio">
                          {BASE_GEMINI_VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#a6adc8]">
                        Langue d’élocution
                      </label>
                      <select
                        value={voLanguage}
                        onChange={(e) => setVoLanguage(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                      >
                        {LANGUAGE_CHOICES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#a6adc8]">
                        Moteur vocal
                      </label>
                      <select
                        value={voModel}
                        onChange={(e) =>
                          setVoModel(
                            e.target.value as 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'
                          )
                        }
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                      >
                        <option value="gemini-3.8-flash-lite-tts">Rapide (Lite TTS)</option>
                        <option value="gemini-3.8-flash-tts">Haute Fidélité (Flash TTS)</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[#cdd6f4] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={voStoryCadence}
                      onChange={(e) => setVoStoryCadence(e.target.checked)}
                      className="accent-[#89b4fa] cursor-pointer"
                    />
                    <span>Cadence de conte posée (respirations naturelles &amp; proximité micro)</span>
                  </label>

                  <div className="flex flex-col sm:flex-row gap-2 items-stretch">
                    <button
                      type="button"
                      disabled={isGeneratingVo}
                      onClick={() => void handleGenerateVoiceover()}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      {isGeneratingVo ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Wand2 className="w-4 h-4" />
                      )}
                      <span>
                        {isGeneratingVo
                          ? 'Génération de la voix off...'
                          : 'Générer Voix Off Conte'}
                      </span>
                    </button>

                    <div className="flex-1 min-w-[220px]">
                      <AudioInputControl
                        value={customVoAsset}
                        onChange={handleCustomVoChange}
                        flowPromptSuggestion={flowPromptText}
                      />
                    </div>
                  </div>

                  {voUrl && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-[#313244]">
                      <span className="text-xs font-semibold text-[#a6e3a1] truncate inline-flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Voix prête : {voLabel}</span>
                      </span>
                      <audio controls src={voUrl} className="h-8 w-full sm:w-64 accent-[#89b4fa]" />
                    </div>
                  )}
                </div>

                {/* Bouton déroulant secondaire : Réglages mixage, ducking & intro/outro */}
                <div className="rounded-xl bg-[#11111b] border border-[#313244] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowMixSettingsDrawer((v) => !v)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#181825] transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-[#fbbf24]" />
                      <span>Réglages Mixage &amp; Ducking (Voix {Math.round(voiceVol * 100)}% · Fond {Math.round(musicVol * 100)}% · {duckingEnabled ? `${duckingDb} dB` : 'off'})</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#89b4fa] shrink-0">
                      <span>{showMixSettingsDrawer ? 'Masquer' : 'Régler'}</span>
                      {showMixSettingsDrawer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </span>
                  </button>

                  {showMixSettingsDrawer && (
                    <div className="p-3.5 border-t border-[#313244] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#a6adc8] flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-[#fbbf24]" />
                        <span>Habillage vocal du morceau</span>
                      </label>
                      <select
                        value={mixPresetId}
                        onChange={(e) => setMixPresetId(e.target.value as SongStylePresetId)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                      >
                        {SONG_STYLE_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} — {p.description}
                          </option>
                        ))}
                      </select>
                    </div>

                    {!flowMusicAsset && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[#a6adc8] flex items-center gap-1.5">
                          <Music className="w-3.5 h-3.5 text-[#a6e3a1]" />
                          <span>Accompagnement local (si pas de piste Flow)</span>
                        </label>
                        <select
                          value={fallbackRhythmId}
                          onChange={(e) => setFallbackRhythmId(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] cursor-pointer"
                        >
                          <option value="none">Voix seule (sans musique)</option>
                          {TRADITIONAL_RHYTHM_PRESETS.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.bpm} BPM)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Presence & Calm Bed Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#a6adc8]">
                        <span>Présence Voix Off (devant)</span>
                        <span className="font-mono tabular-nums text-[#89b4fa]">
                          {Math.round(voiceVol * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.5}
                        step={0.05}
                        value={voiceVol}
                        onChange={(e) => setVoiceVol(Number(e.target.value))}
                        className="w-full accent-[#89b4fa] cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#a6adc8]">
                        <span>Fond sonore posé (sous la voix)</span>
                        <span className="font-mono tabular-nums text-[#fbbf24]">
                          {Math.round(musicVol * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.9}
                        step={0.02}
                        value={musicVol}
                        onChange={(e) => setMusicVol(Number(e.target.value))}
                        className="w-full accent-[#fbbf24] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Dynamic Envelope Ducking & Intro/Outro Indications */}
                  <div className="p-2.5 rounded-xl bg-[#181825] border border-[#313244] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#cdd6f4] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={duckingEnabled}
                          onChange={(e) => setDuckingEnabled(e.target.checked)}
                          className="accent-[#a6e3a1] cursor-pointer"
                        />
                        <span>Ducking automatique sur la voix off</span>
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-[#a6e3a1]">
                        {duckingEnabled ? `${duckingDb} dB pendant la parole` : 'Désactivé'}
                      </span>
                    </div>

                    {duckingEnabled && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { label: 'Doux (-6 dB)', val: 0.5 },
                            { label: 'Conte posé (-12 dB)', val: 0.74 },
                            { label: 'Cinéma fort (-16 dB)', val: 0.84 },
                          ].map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => setDuckingDepth(opt.val)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                Math.abs(duckingDepth - opt.val) < 0.04
                                  ? 'bg-[#a6e3a1]/20 border-[#a6e3a1]/60 text-[#a6e3a1]'
                                  : 'bg-[#11111b] border-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="range"
                          min={0.3}
                          max={0.88}
                          step={0.02}
                          value={duckingDepth}
                          onChange={(e) => setDuckingDepth(Number(e.target.value))}
                          className="w-full accent-[#a6e3a1] cursor-pointer"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[#a6adc8]">
                          <span>Intro musicale</span>
                          <span className="font-mono tabular-nums text-[#cdd6f4]">{introSec.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={6.0}
                          step={0.5}
                          value={introSec}
                          onChange={(e) => setIntroSec(Number(e.target.value))}
                          className="w-full accent-[#89b4fa] cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[#a6adc8]">
                          <span>Outro finale</span>
                          <span className="font-mono tabular-nums text-[#cdd6f4]">{outroSec.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={1.0}
                          max={6.0}
                          step={0.5}
                          value={outroSec}
                          onChange={(e) => setOutroSec(Number(e.target.value))}
                          className="w-full accent-[#89b4fa] cursor-pointer"
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-[#a6adc8] leading-snug">
                      Indications mix : Intro posée {introSec.toFixed(1)}s → Attaque 120ms / Relâchement 520ms (le fond remonte dans vos respirations) · Coupe-aigus du fond à 4.2 kHz + creux médium -4.5 dB pour garder la voix off nette.
                    </p>
                  </div>
                    </div>
                  )}
                </div>

                  <button
                    type="button"
                    disabled={isAssembling || (!voBlob && !flowMusicAsset)}
                    onClick={() => void handleAssembleTrack()}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#a6e3a1] hover:opacity-95 text-[#11111b] text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer transition-all"
                  >
                    {isAssembling ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {isAssembling
                        ? 'Mixage & Ducking Conte en cours...'
                        : flowMusicAsset && voBlob
                        ? 'Assembler le Conte Final (Voix Off devant + Flow Music posée)'
                        : voBlob
                        ? 'Assembler le Conte (Voix Off + Accompagnement posé)'
                        : 'Préparer la piste Flow Music'}
                    </span>
                  </button>

                {/* Final Assembled Track Player & Export */}
                {(assembledUrl || flowMusicAsset || voUrl) && (
                  <div className="p-3.5 rounded-xl bg-[#181825] border border-[#a6e3a1]/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-[#a6e3a1] block">
                          {assembledUrl
                            ? `Conte masterisé prêt · ${assembledDuration.toFixed(1)}s`
                            : 'Aperçu de la piste prête'}
                        </span>
                        {lastMixSummary && assembledUrl && (
                          <span className="text-[11px] text-[#a6adc8] block font-mono">
                            {lastMixSummary}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={saveTargetProject}
                          onChange={(e) => setSaveTargetProject(e.target.value)}
                          aria-label="Projet cible de sauvegarde"
                          className="min-h-[34px] px-2 py-1 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4] cursor-pointer"
                        >
                          {projectNames.map((pn) => (
                            <option key={pn} value={pn}>
                              {pn}
                            </option>
                          ))}
                          {!projectNames.includes(saveTargetProject) && (
                            <option value={saveTargetProject}>{saveTargetProject}</option>
                          )}
                        </select>
                      </div>
                    </div>

                    <audio
                      controls
                      src={assembledUrl || flowMusicAsset?.url || voUrl || undefined}
                      className="w-full accent-[#a6e3a1]"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadAssembled}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#11111b] hover:bg-[#313244] border border-[#45475a] text-xs font-semibold text-[#cdd6f4] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#89b4fa]" />
                        <span>Télécharger le morceau</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSaveAssembledToLibrary()}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>Sauvegarder dans la Bibliothèque</span>
                      </button>
                    </div>
                  </div>
                )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-8 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-[#89b4fa] mx-auto" />
              <div className="text-sm font-bold text-[#cdd6f4]">Votre Livre des Écrits est prêt</div>
              <p className="text-xs text-[#a6adc8] max-w-md mx-auto">
                Ajoutez ou sélectionnez un texte à gauche pour le feuilleter, extraire un passage, générer un prompt Flow Music et produire votre morceau.
              </p>
              <button
                type="button"
                onClick={() => setShowNewWritingForm(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#89b4fa] text-[#11111b] text-xs font-bold cursor-pointer"
              >
                Écrire mon premier texte
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
