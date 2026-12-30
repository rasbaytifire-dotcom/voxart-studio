import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Disc,
  Download,
  FileDown,
  FileText,
  Film,
  Folder,
  FolderPlus,
  History,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MoreHorizontal,
  Music,
  Package,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sliders,
  Subtitles,
  Mic,
  Trash2,
  Tv,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  AudioMetadataOptions,
  LibraryExportAudioFormat,
  exportAudioDataAsM4a,
  exportAudioDataAsMp3,
  exportAudioDataAsWav,
  readSourceUrlToArrayBuffer,
  saveImageToPhoneGallery,
  triggerSafeDownload,
  triggerUrlSourceDownload,
} from '../utils/audioExport';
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
} from '../types/media';
import { LibraryExportDialogTarget, LibraryExportModal } from './LibraryExportModal';
import { ResolvedImage } from './ResolvedMedia';
import { copyTextToClipboard } from '../utils/clipboard';
import { CameraCaptureModal, CameraSavePayload } from './CameraCaptureModal';
import { PdfExportPickerModal } from './PdfExportPickerModal';
import { PdfTextDocumentItem, exportTextsToStructuredPdf } from '../utils/pdfExport';
import { TeleprompterModal } from './TeleprompterModal';
import { QuickMemoSavePayload, QuickVoiceMemoModal } from './QuickVoiceMemoModal';
import { TextVersionHistoryModal } from './TextVersionHistoryModal';
import { LexiconNotebookModal } from './LexiconNotebookModal';
import { exportProjectDeliverablePack } from '../utils/projectPackExport';

export type {
  LibraryAudioItem,
  LibraryImageItem,
  LibraryProjectData,
  LibraryTextItem,
  LibraryVideoItem,
};

export type MediaCategoryTab = 'all' | 'audios' | 'texts' | 'videos' | 'images';

const SRT_TIMESTAMP_RE = /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/;

function isSrtTextItem(item: LibraryTextItem): boolean {
  const name = item.name || '';
  return (
    item.subCategory === 'sous_titres' ||
    /\.(srt|vtt)$/i.test(name) ||
    /srt|sous-titre|subtitle/i.test(name) ||
    SRT_TIMESTAMP_RE.test(item.content || '')
  );
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

type FlatLibraryItem =
  | {
      uid: string;
      kind: 'audio';
      name: string;
      projectName: string;
      folderPath: string;
      pathLabel: string;
      subCat: MediaSubCategory;
      createdAt?: string;
      idx: number;
      item: LibraryAudioItem;
    }
  | {
      uid: string;
      kind: 'video';
      name: string;
      projectName: string;
      folderPath: string;
      pathLabel: string;
      subCat: MediaSubCategory;
      createdAt?: string;
      idx: number;
      item: LibraryVideoItem;
    }
  | {
      uid: string;
      kind: 'text' | 'srt';
      name: string;
      projectName: string;
      folderPath: string;
      pathLabel: string;
      subCat: MediaSubCategory;
      createdAt?: string;
      idx: number;
      item: LibraryTextItem;
    }
  | {
      uid: string;
      kind: 'image';
      name: string;
      projectName: string;
      folderPath: string;
      pathLabel: string;
      subCat: MediaSubCategory;
      createdAt?: string;
      idx: number;
      item: LibraryImageItem;
    };

type LibraryRubriqueId =
  | 'musique'
  | 'voix_off'
  | 'fond_sonore'
  | 'mix'
  | 'script'
  | 'srt'
  | 'video'
  | 'photo'
  | 'projects'
  | 'all_files'
  | 'all_audios'
  | 'all_texts';

interface LibraryHubViewProps {
  library: Record<string, LibraryProjectData>;
  defaultCategoryFilter?: MediaCategoryTab;
  onCategoryFilterChange?: (category: MediaCategoryTab) => void;
  newProjectName: string;
  onNewProjectNameChange: (val: string) => void;
  onCreateProject: () => void;
  onRenameProject: (oldName: string) => void;
  onDeleteProject: (projectName: string) => void;
  onExportProjectJson: (projectName: string, data: LibraryProjectData) => void;
  onExportProjectZip: (
    projectName: string,
    data: LibraryProjectData,
    options?: {
      exportFormat?: LibraryExportAudioFormat;
      convertWavToM4a?: boolean;
      onProgress?: (msg: string) => void;
    }
  ) => Promise<void> | void;
  onExportAllDatabaseJson: () => void;
  onImportProjectJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPlayAudio: (dataUrl: string) => Promise<void> | void;
  onRenameAudio: (projectName: string, idx: number) => void;
  onShareAudio: (dataUrl: string, filename: string) => Promise<void> | void;
  onExportAudioWav?: (dataUrl: string, filename: string, metadata?: AudioMetadataOptions) => Promise<void> | void;
  onExportAudioM4a?: (dataUrl: string, filename: string, metadata?: AudioMetadataOptions) => Promise<void> | void;
  onExportAudioMp3?: (dataUrl: string, filename: string, metadata?: AudioMetadataOptions) => Promise<void> | void;
  onDeleteAudio: (projectName: string, idx: number) => void;
  onEditRhythm: (itemName: string) => void;
  onUseAudioAsBackingTrack: (dataUrl: string, itemName: string) => void;
  onCopyScript: (content: string, id: number | string) => Promise<void> | void;
  onCopyAllScripts: (projectName: string, texts: LibraryTextItem[]) => Promise<void> | void;
  copiedScriptId: number | string | null;
  onUseScriptInStudio: (content: string) => void;
  onRenameText: (projectName: string, idx: number) => void;
  onShareText: (content: string, filename: string) => Promise<void> | void;
  onDeleteText: (projectName: string, idx: number) => void;
  onDownloadTextSrt: (content: string, filename: string, projectName?: string) => void;
  onUploadVideo: (projectName: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  onWatchVideo: (url: string, title: string) => void;
  onDeleteVideo: (projectName: string, idx: number) => void;
  onUploadImage?: (projectName: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  onRenameImage?: (projectName: string, idx: number) => void;
  onDeleteImage?: (projectName: string, idx: number) => void;
  onSaveImageToGallery?: (dataUrl: string, filename: string, projectName?: string) => Promise<void> | void;
  onOpenProjectVideoStudio?: (options: {
    projectName: string;
    videoItem?: LibraryVideoItem | null;
    textItem?: LibraryTextItem | null;
    audioItem?: LibraryAudioItem | null;
    focusSection?: 'subtitles' | 'voiceover' | 'mic';
  }) => void;
  folders?: string[];
  onCreateFolder?: (folderPath: string, parentPath?: string) => void;
  onDeleteFolder?: (folderPath: string) => void;
  onMoveProjectToFolder?: (projectName: string, folderPath: string) => void;
  onSaveCameraCapture?: (payload: CameraSavePayload) => void;
  onSaveQuickMemo?: (payload: QuickMemoSavePayload) => void;
  onSaveTeleprompterRecording?: (payload: {
    projectName: string;
    name: string;
    dataUrl: string;
  }) => void;
  onUpdateTextContent?: (
    projectName: string,
    textId: string | number,
    newContent: string,
    newTitle: string
  ) => void;
}

export const LibraryHubView: React.FC<LibraryHubViewProps> = ({
  library,
  defaultCategoryFilter = 'all',
  onCategoryFilterChange,
  newProjectName,
  onNewProjectNameChange,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onExportProjectJson,
  onExportProjectZip,
  onExportAllDatabaseJson,
  onImportProjectJson,
  onPlayAudio,
  onRenameAudio,
  onShareAudio,
  onExportAudioWav,
  onExportAudioM4a,
  onExportAudioMp3,
  onDeleteAudio,
  onEditRhythm,
  onUseAudioAsBackingTrack,
  onCopyScript,
  onCopyAllScripts,
  copiedScriptId,
  onUseScriptInStudio,
  onRenameText,
  onShareText,
  onDeleteText,
  onDownloadTextSrt,
  onUploadVideo,
  onWatchVideo,
  onDeleteVideo,
  onUploadImage,
  onRenameImage,
  onDeleteImage,
  onSaveImageToGallery,
  onOpenProjectVideoStudio,
  folders = ['Racine', 'Slam', 'Poésie'],
  onCreateFolder,
  onDeleteFolder,
  onMoveProjectToFolder,
  onSaveCameraCapture,
  onSaveQuickMemo,
  onSaveTeleprompterRecording,
  onUpdateTextContent,
}) => {
  const projectNames = useMemo(() => Object.keys(library), [library]);

  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MediaCategoryTab>(defaultCategoryFilter);
  const [hubSearchQuery, setHubSearchQuery] = useState('');
  const [hubCategoryFilter, setHubCategoryFilter] = useState<MediaCategoryTab>(defaultCategoryFilter);
  const [subCategoryFilter, setSubCategoryFilter] = useState<'all' | MediaSubCategory>('all');
  const [projectSearchQuery, setProjectSearchQuery] = useState('');
  const [activeFolderPath, setActiveFolderPath] = useState<string>('all');
  const [showCreateFolderModal, setShowCreateFolderModal] = useState<boolean>(false);
  const [folderModalMode, setFolderModalMode] = useState<'folder' | 'subfolder'>('folder');
  const [folderModalParent, setFolderModalParent] = useState<string>('Racine');
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [isManagePanelOpen, setIsManagePanelOpen] = useState<boolean>(false);
  const [managedProjectName, setManagedProjectName] = useState<string>('');
  const [copiedProjectAction, setCopiedProjectAction] = useState<boolean>(false);

  const normalizeFolderPath = (raw: string): string => {
    const cleaned = (raw || '')
      .replace(/\s*>\s*/g, '/')
      .replace(/\\/g, '/')
      .split('/')
      .map((s) => s.trim())
      .filter((s) => s && s !== 'Racine');
    return cleaned.length === 0 ? 'Racine' : cleaned.join('/');
  };

  const formatFolderDisplay = (path: string): string => {
    const norm = normalizeFolderPath(path);
    return norm === 'Racine' ? 'Racine' : norm.split('/').join(' > ');
  };

  const allNormalizedFolders = useMemo(() => {
    const set = new Set<string>(['Racine']);
    (folders || []).forEach((f) => {
      const norm = normalizeFolderPath(f);
      if (norm === 'Racine') return;
      const parts = norm.split('/');
      for (let i = 1; i <= parts.length; i++) {
        set.add(parts.slice(0, i).join('/'));
      }
    });
    projectNames.forEach((p) => {
      const raw = library[p]?.folderPath;
      if (raw) {
        const norm = normalizeFolderPath(raw);
        if (norm !== 'Racine') {
          const parts = norm.split('/');
          for (let i = 1; i <= parts.length; i++) {
            set.add(parts.slice(0, i).join('/'));
          }
        }
      }
    });
    const list = Array.from(set).filter((f) => f !== 'Racine').sort((a, b) => a.localeCompare(b, 'fr'));
    return ['Racine', ...list];
  }, [folders, projectNames, library]);

  const displayedChildFolders = useMemo(() => {
    if (activeFolderPath === 'all' || activeFolderPath === 'Racine') {
      return allNormalizedFolders.filter((f) => f !== 'Racine' && !f.includes('/'));
    }
    const prefix = `${activeFolderPath}/`;
    return allNormalizedFolders.filter(
      (f) => f.startsWith(prefix) && !f.slice(prefix.length).includes('/')
    );
  }, [allNormalizedFolders, activeFolderPath]);

  const activeBreadcrumbSegments = useMemo(() => {
    if (activeFolderPath === 'all' || activeFolderPath === 'Racine') return [];
    const parts = normalizeFolderPath(activeFolderPath).split('/');
    return parts.map((label, idx) => ({
      label,
      path: parts.slice(0, idx + 1).join('/'),
    }));
  }, [activeFolderPath]);

  const countProjectsInFolderTree = (folderPath: string): number => {
    const norm = normalizeFolderPath(folderPath);
    return projectNames.filter((p) => {
      const pf = normalizeFolderPath(library[p]?.folderPath || 'Racine');
      if (norm === 'Racine') return pf === 'Racine';
      return pf === norm || pf.startsWith(`${norm}/`);
    }).length;
  };

  const openCreateFolderDialog = (mode: 'folder' | 'subfolder') => {
    setFolderModalMode(mode);
    if (mode === 'subfolder') {
      const defaultParent =
        activeFolderPath !== 'all'
          ? activeFolderPath
          : allNormalizedFolders.find((f) => f !== 'Racine') || 'Racine';
      setFolderModalParent(defaultParent);
    } else {
      setFolderModalParent('Racine');
    }
    setNewFolderName('');
    setShowCreateFolderModal(true);
  };

  const [hubDisplayMode, setHubDisplayMode] = useState<'auto' | 'projects' | 'files'>('auto');
  const [isSrtQuickFilter, setIsSrtQuickFilter] = useState(false);
  const [activeRubrique, setActiveRubrique] = useState<LibraryRubriqueId | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedFlatFile, setSelectedFlatFile] = useState<FlatLibraryItem | null>(null);
  const [previewFlatText, setPreviewFlatText] = useState<FlatLibraryItem | null>(null);
  const [previewFlatImage, setPreviewFlatImage] = useState<{ item: LibraryImageItem; projectName: string } | null>(null);

  useEffect(() => {
    setHubCategoryFilter(defaultCategoryFilter);
    setActiveTab(defaultCategoryFilter);
    setSubCategoryFilter('all');
    setIsSrtQuickFilter(false);
    if (defaultCategoryFilter === 'audios') setActiveRubrique('all_audios');
    else if (defaultCategoryFilter === 'texts') setActiveRubrique('all_texts');
    else if (defaultCategoryFilter === 'videos') setActiveRubrique('video');
    else if (defaultCategoryFilter === 'images') setActiveRubrique('photo');
    else setActiveRubrique(null);
  }, [defaultCategoryFilter]);

  const handleOpenRubrique = (rubrique: LibraryRubriqueId) => {
    setActiveRubrique(rubrique);
    setIsSearchFocused(false);
    if (rubrique === 'projects') {
      setHubDisplayMode('projects');
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('all');
      setSubCategoryFilter('all');
      return;
    }
    setHubDisplayMode('files');
    if (rubrique === 'all_files') {
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('all');
      setSubCategoryFilter('all');
    } else if (rubrique === 'all_audios') {
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('audios');
      setSubCategoryFilter('all');
    } else if (rubrique === 'all_texts') {
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('texts');
      setSubCategoryFilter('all');
    } else if (rubrique === 'srt') {
      setIsSrtQuickFilter(true);
      setHubCategoryFilter('texts');
      setSubCategoryFilter('all');
    } else if (rubrique === 'video') {
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('videos');
      setSubCategoryFilter('all');
    } else if (rubrique === 'photo') {
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('images');
      setSubCategoryFilter('all');
    } else if (rubrique === 'script') {
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('texts');
      setSubCategoryFilter('script');
    } else {
      // musique | voix_off | fond_sonore | mix
      setIsSrtQuickFilter(false);
      setHubCategoryFilter('audios');
      setSubCategoryFilter(rubrique);
    }
  };

  const handleBackToRubriques = () => {
    setActiveRubrique(null);
    setHubSearchQuery('');
    setIsSrtQuickFilter(false);
    setHubCategoryFilter('all');
    setSubCategoryFilter('all');
    setHubDisplayMode('auto');
  };

  const handleSelectHubCategory = (cat: MediaCategoryTab) => {
    if (cat === 'all') handleOpenRubrique('all_files');
    else if (cat === 'audios') handleOpenRubrique('all_audios');
    else if (cat === 'texts') handleOpenRubrique('all_texts');
    else if (cat === 'videos') handleOpenRubrique('video');
    else if (cat === 'images') handleOpenRubrique('photo');
  };

  const shareMediaSource = async (
    dataUrl: string,
    filename: string,
    fallbackExt: string,
    fallbackMime: string
  ) => {
    const safeBase = (filename || 'media_voxart')
      .trim()
      .replace(/\.[^/.]+$/, '')
      .replace(/[\\/:*?"<>|]+/g, '_');
    const outName = `${safeBase}.${fallbackExt}`;
    try {
      const { buffer, mimeType } = await readSourceUrlToArrayBuffer(dataUrl);
      const blob = new Blob([buffer], { type: mimeType || fallbackMime });
      const file = new File([blob], outName, { type: mimeType || fallbackMime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: safeBase,
          text: `VoxArt Studio - ${safeBase}`,
        });
        return;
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
    }
    void triggerUrlSourceDownload(dataUrl, outName);
  };

  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [showBackupSheet, setShowBackupSheet] = useState(false);
  const [showProjectActionsSheet, setShowProjectActionsSheet] = useState(false);

  const [selectedAudioIdx, setSelectedAudioIdx] = useState<number | null>(null);
  const [selectedTextIdx, setSelectedTextIdx] = useState<number | null>(null);
  const [selectedVideoIdx, setSelectedVideoIdx] = useState<number | null>(null);
  const [selectedImageIdx, setSelectedImageIdx] = useState<number | null>(null);
  const [previewImageItem, setPreviewImageItem] = useState<{ item: LibraryImageItem; idx: number } | null>(null);
  const [exportingAudioId, setExportingAudioId] = useState<number | null>(null);
  const [exportDialogTarget, setExportDialogTarget] = useState<LibraryExportDialogTarget | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showPdfPickerModal, setShowPdfPickerModal] = useState(false);
  const [pdfPickerInitialProject, setPdfPickerInitialProject] = useState<string>('all');
  const [showQuickMemoModal, setShowQuickMemoModal] = useState(false);
  const [showLexiconModal, setShowLexiconModal] = useState(false);
  const [teleprompterTarget, setTeleprompterTarget] = useState<{
    projectName: string;
    title: string;
    content: string;
  } | null>(null);
  const [versionHistoryTarget, setVersionHistoryTarget] = useState<{
    projectName: string;
    textId: string | number;
    title: string;
    content: string;
  } | null>(null);
  const [packingProject, setPackingProject] = useState<string | null>(null);

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const visibleSubCategories = useMemo(() => {
    const activeMacro = selectedProject ? activeTab : hubCategoryFilter;
    if (activeMacro === 'all') return MEDIA_SUBCATEGORY_LIST;
    return MEDIA_SUBCATEGORY_LIST.filter((s) => s.macroType === activeMacro);
  }, [selectedProject, activeTab, hubCategoryFilter]);

  const allFlatFiles = useMemo<FlatLibraryItem[]>(() => {
    const items: FlatLibraryItem[] = [];
    projectNames.forEach((proj) => {
      const pData = library[proj];
      if (!pData) return;
      const folderPath = normalizeFolderPath(pData.folderPath || 'Racine');
      const folderDisplay = formatFolderDisplay(folderPath);
      const pathLabel = `${folderDisplay} › ${proj}`;

      if (activeFolderPath !== 'all') {
        const activeNorm = normalizeFolderPath(activeFolderPath);
        if (activeNorm === 'Racine') {
          if (folderPath !== 'Racine') return;
        } else if (folderPath !== activeNorm && !folderPath.startsWith(`${activeNorm}/`)) {
          return;
        }
      }

      (pData.audios || []).forEach((item, idx) => {
        const subCat = inferMediaSubCategory('audios', item.name, item.subCategory);
        items.push({
          uid: `audio-${proj}-${item.id}-${idx}`,
          kind: 'audio',
          name: item.name,
          projectName: proj,
          folderPath,
          pathLabel,
          subCat,
          createdAt: item.createdAt || pData.updatedAt || pData.createdAt,
          idx,
          item,
        });
      });

      (pData.videos || []).forEach((item, idx) => {
        const subCat = inferMediaSubCategory('videos', item.name, item.subCategory);
        items.push({
          uid: `video-${proj}-${item.id}-${idx}`,
          kind: 'video',
          name: item.name,
          projectName: proj,
          folderPath,
          pathLabel,
          subCat,
          createdAt: item.createdAt || pData.updatedAt || pData.createdAt,
          idx,
          item,
        });
      });

      (pData.texts || []).forEach((item, idx) => {
        const isSrt = isSrtTextItem(item);
        const subCat: MediaSubCategory = isSrt
          ? 'sous_titres'
          : inferMediaSubCategory('texts', item.name, item.subCategory);
        items.push({
          uid: `text-${proj}-${item.id}-${idx}`,
          kind: isSrt ? 'srt' : 'text',
          name: item.name,
          projectName: proj,
          folderPath,
          pathLabel,
          subCat,
          createdAt: item.createdAt || pData.updatedAt || pData.createdAt,
          idx,
          item,
        });
      });

      (pData.images || []).forEach((item, idx) => {
        const subCat = inferMediaSubCategory('images', item.name, item.subCategory);
        items.push({
          uid: `image-${proj}-${item.id}-${idx}`,
          kind: 'image',
          name: item.name,
          projectName: proj,
          folderPath,
          pathLabel,
          subCat,
          createdAt: item.createdAt || pData.updatedAt || pData.createdAt,
          idx,
          item,
        });
      });
    });

    items.sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (tB !== tA) return tB - tA;
      return a.name.localeCompare(b.name, 'fr');
    });

    return items;
  }, [library, projectNames, activeFolderPath]);

  const rubriqueTiles = useMemo(() => {
    const counts = {
      musique: 0,
      voix_off: 0,
      fond_sonore: 0,
      mix: 0,
      script: 0,
      srt: 0,
      video: 0,
      photo: 0,
    };
    allFlatFiles.forEach((f) => {
      if (f.kind === 'video') counts.video++;
      else if (f.kind === 'image') counts.photo++;
      else if (f.kind === 'srt') counts.srt++;
      else if (f.kind === 'text') counts.script++;
      else if (f.kind === 'audio') {
        if (f.subCat === 'musique') counts.musique++;
        else if (f.subCat === 'fond_sonore') counts.fond_sonore++;
        else if (f.subCat === 'mix') counts.mix++;
        else counts.voix_off++;
      }
    });

    const folderProjectsCount = projectNames.filter((p) => {
      if (activeFolderPath === 'all') return true;
      const pf = normalizeFolderPath(library[p]?.folderPath || 'Racine');
      const activeNorm = normalizeFolderPath(activeFolderPath);
      if (activeNorm === 'Racine') return pf === 'Racine';
      return pf === activeNorm || pf.startsWith(`${activeNorm}/`);
    }).length;

    return [
      { id: 'musique' as const, label: 'Musique', subtitle: `${counts.musique} piste${counts.musique > 1 ? 's' : ''}`, count: counts.musique, accent: '#fbbf24', icon: Disc },
      { id: 'voix_off' as const, label: 'Voix Off', subtitle: `${counts.voix_off} audio${counts.voix_off > 1 ? 's' : ''}`, count: counts.voix_off, accent: '#89b4fa', icon: Mic },
      { id: 'fond_sonore' as const, label: 'Fond sonore', subtitle: `${counts.fond_sonore} ambiance${counts.fond_sonore > 1 ? 's' : ''}`, count: counts.fond_sonore, accent: '#94e2d5', icon: Volume2 },
      { id: 'mix' as const, label: 'Mix', subtitle: `${counts.mix} mix`, count: counts.mix, accent: '#a6e3a1', icon: Sliders },
      { id: 'script' as const, label: 'Scripts', subtitle: `${counts.script} texte${counts.script > 1 ? 's' : ''}`, count: counts.script, accent: '#cba6f7', icon: FileText },
      { id: 'srt' as const, label: 'SRT', subtitle: `${counts.srt} sous-titre${counts.srt > 1 ? 's' : ''}`, count: counts.srt, accent: '#74c7ec', icon: Subtitles },
      { id: 'video' as const, label: 'Vidéos', subtitle: `${counts.video} vidéo${counts.video > 1 ? 's' : ''}`, count: counts.video, accent: '#f38ba8', icon: Film },
      { id: 'photo' as const, label: 'Photos', subtitle: `${counts.photo} visuel${counts.photo > 1 ? 's' : ''}`, count: counts.photo, accent: '#fab387', icon: ImageIcon },
      { id: 'projects' as const, label: 'Projets', subtitle: `${folderProjectsCount} projet${folderProjectsCount > 1 ? 's' : ''}`, count: folderProjectsCount, accent: '#89b4fa', icon: Folder },
      { id: 'all_files' as const, label: 'Tous les fichiers', subtitle: `${allFlatFiles.length} élément${allFlatFiles.length > 1 ? 's' : ''}`, count: allFlatFiles.length, accent: '#cdd6f4', icon: List },
    ];
  }, [allFlatFiles, projectNames, library, activeFolderPath]);

  const searchSuggestions = useMemo(() => {
    const q = hubSearchQuery.trim().toLowerCase();
    const matchedRubriques = rubriqueTiles.filter(
      (r) => !q || r.label.toLowerCase().includes(q)
    );
    const matchedFiles = q
      ? allFlatFiles
          .filter(
            (f) =>
              f.name.toLowerCase().includes(q) ||
              f.pathLabel.toLowerCase().includes(q) ||
              getSubCategoryMeta(f.subCat).label.toLowerCase().includes(q)
          )
          .slice(0, 5)
      : allFlatFiles.slice(0, 4);
    const matchedProjects = projectNames
      .filter((p) => !q || p.toLowerCase().includes(q))
      .slice(0, q ? 4 : 3);
    return { matchedRubriques, matchedFiles, matchedProjects };
  }, [hubSearchQuery, rubriqueTiles, allFlatFiles, projectNames]);

  const activeRubriqueMeta = useMemo(() => {
    if (!activeRubrique) return null;
    if (activeRubrique === 'all_audios') {
      return { id: 'all_audios' as const, label: 'Tous les Audios', accent: '#89b4fa', icon: Music };
    }
    if (activeRubrique === 'all_texts') {
      return { id: 'all_texts' as const, label: 'Tous les Textes & SRT', accent: '#cba6f7', icon: FileText };
    }
    return rubriqueTiles.find((r) => r.id === activeRubrique) || null;
  }, [activeRubrique, rubriqueTiles]);

  const categoryTotals = useMemo(() => {
    let audios = 0;
    let texts = 0;
    let srt = 0;
    let videos = 0;
    let images = 0;
    allFlatFiles.forEach((f) => {
      if (f.kind === 'audio') audios++;
      else if (f.kind === 'srt') srt++;
      else if (f.kind === 'text') texts++;
      else if (f.kind === 'video') videos++;
      else if (f.kind === 'image') images++;
    });
    return {
      all: allFlatFiles.length,
      audios,
      texts: texts + srt,
      srt,
      videos,
      images,
    };
  }, [allFlatFiles]);

  const filteredFlatFiles = useMemo(() => {
    const q = hubSearchQuery.trim().toLowerCase();
    return allFlatFiles.filter((f) => {
      if (isSrtQuickFilter) {
        if (f.kind !== 'srt') return false;
      } else if (hubCategoryFilter === 'audios' && f.kind !== 'audio') {
        return false;
      } else if (hubCategoryFilter === 'texts' && f.kind !== 'text' && f.kind !== 'srt') {
        return false;
      } else if (hubCategoryFilter === 'videos' && f.kind !== 'video') {
        return false;
      } else if (hubCategoryFilter === 'images' && f.kind !== 'image') {
        return false;
      }

      if (subCategoryFilter !== 'all') {
        if (subCategoryFilter === 'script') {
          if (f.kind !== 'text') return false;
        } else if (f.subCat !== subCategoryFilter) {
          return false;
        }
      }

      if (!q) return true;
      const meta = getSubCategoryMeta(f.subCat);
      const matchName = f.name.toLowerCase().includes(q);
      const matchPath = f.pathLabel.toLowerCase().includes(q);
      const matchMeta = meta.label.toLowerCase().includes(q);
      const matchTags = (f.item.tags || []).some((tag) => tag.toLowerCase().includes(q));
      const matchContent =
        (f.kind === 'text' || f.kind === 'srt') && f.item.content.toLowerCase().includes(q);
      return matchName || matchPath || matchMeta || matchTags || matchContent;
    });
  }, [allFlatFiles, hubCategoryFilter, isSrtQuickFilter, subCategoryFilter, hubSearchQuery]);

  const hasActiveSearch = hubSearchQuery.trim() !== '';
  const showRubriquesHomeGrid = !activeRubrique && !hasActiveSearch;
  const showFlatFilesView = !showRubriquesHomeGrid && activeRubrique !== 'projects';

  const filteredHubProjects = useMemo(() => {
    const q = hubSearchQuery.trim().toLowerCase();
    return projectNames
      .filter((proj) => {
        if (activeFolderPath !== 'all') {
          const pFolder = normalizeFolderPath(library[proj]?.folderPath || 'Racine');
          const activeNorm = normalizeFolderPath(activeFolderPath);
          if (activeNorm === 'Racine') {
            if (pFolder !== 'Racine') return false;
          } else if (pFolder !== activeNorm && !pFolder.startsWith(activeNorm + '/')) {
            return false;
          }
        }
        return true;
      })
      .map((proj) => {
        const pData = library[proj];
        const audios = pData?.audios || [];
        const texts = pData?.texts || [];
        const videos = pData?.videos || [];
        const images = pData?.images || [];

        const matchingAudios = audios.filter((a) => {
          const sub = inferMediaSubCategory('audios', a.name, a.subCategory);
          if (subCategoryFilter !== 'all' && sub !== subCategoryFilter) return false;
          if (!q) return true;
          const meta = getSubCategoryMeta(sub);
          return (
            a.name.toLowerCase().includes(q) ||
            meta.label.toLowerCase().includes(q) ||
            (a.tags || []).some((t) => t.toLowerCase().includes(q))
          );
        });
        const matchingTexts = texts.filter((t) => {
          const isSrt = isSrtTextItem(t);
          if (isSrtQuickFilter && !isSrt) return false;
          const sub: MediaSubCategory = isSrt
            ? 'sous_titres'
            : inferMediaSubCategory('texts', t.name, t.subCategory);
          if (subCategoryFilter !== 'all' && sub !== subCategoryFilter) return false;
          if (!q) return true;
          const meta = getSubCategoryMeta(sub);
          return (
            t.name.toLowerCase().includes(q) ||
            t.content.toLowerCase().includes(q) ||
            meta.label.toLowerCase().includes(q) ||
            (t.tags || []).some((tag) => tag.toLowerCase().includes(q))
          );
        });
        const matchingVideos = videos.filter((v) => {
          const sub = inferMediaSubCategory('videos', v.name, v.subCategory);
          if (subCategoryFilter !== 'all' && sub !== subCategoryFilter) return false;
          if (!q) return true;
          const meta = getSubCategoryMeta(sub);
          return (
            v.name.toLowerCase().includes(q) ||
            meta.label.toLowerCase().includes(q) ||
            (v.tags || []).some((tag) => tag.toLowerCase().includes(q))
          );
        });
        const matchingImages = images.filter((img) => {
          const sub = inferMediaSubCategory('images', img.name, img.subCategory);
          if (subCategoryFilter !== 'all' && sub !== subCategoryFilter) return false;
          if (!q) return true;
          const meta = getSubCategoryMeta(sub);
          return (
            img.name.toLowerCase().includes(q) ||
            meta.label.toLowerCase().includes(q) ||
            (img.tags || []).some((tag) => tag.toLowerCase().includes(q))
          );
        });

        if (hubCategoryFilter === 'audios' && matchingAudios.length === 0) return null;
        if (hubCategoryFilter === 'texts' && matchingTexts.length === 0) return null;
        if (hubCategoryFilter === 'videos' && matchingVideos.length === 0) return null;
        if (hubCategoryFilter === 'images' && matchingImages.length === 0) return null;

        const categoryItemMatches =
          hubCategoryFilter === 'audios'
            ? matchingAudios.length
            : hubCategoryFilter === 'texts'
              ? matchingTexts.length
              : hubCategoryFilter === 'videos'
                ? matchingVideos.length
                : hubCategoryFilter === 'images'
                  ? matchingImages.length
                  : matchingAudios.length + matchingTexts.length + matchingVideos.length + matchingImages.length;

        if (subCategoryFilter !== 'all' && categoryItemMatches === 0) {
          return null;
        }

        if (!q) {
          return { proj, pData, matchCount: subCategoryFilter !== 'all' ? categoryItemMatches : 0 };
        }

        const projMetaMatch =
          proj.toLowerCase().includes(q) ||
          (pData?.category || '').toLowerCase().includes(q) ||
          (pData?.folderPath || '').toLowerCase().includes(q);

        if (!projMetaMatch && categoryItemMatches === 0) return null;
        return { proj, pData, matchCount: categoryItemMatches };
      })
      .filter(
        (entry): entry is { proj: string; pData: LibraryProjectData; matchCount: number } =>
          entry !== null
      );
  }, [library, projectNames, activeFolderPath, hubSearchQuery, hubCategoryFilter, isSrtQuickFilter, subCategoryFilter]);

  const handleExportSingleAudioFromDialog = async ({
    audioData,
    audioName,
    exportFormat,
    convertWavToM4a,
    metadata,
    onProgress,
  }: {
    audioData: string;
    audioName: string;
    exportFormat: LibraryExportAudioFormat;
    convertWavToM4a: boolean;
    metadata?: AudioMetadataOptions;
    onProgress: (msg: string) => void;
  }) => {
    if (exportFormat === 'mp3') {
      onProgress(`Encodage MP3 de « ${audioName} » (192 kbps universel)...`);
      if (onExportAudioMp3) {
        await onExportAudioMp3(audioData, audioName, metadata);
      } else {
        await exportAudioDataAsMp3(audioData, audioName, metadata);
      }
      return;
    }

    if (exportFormat === 'm4a' || convertWavToM4a) {
      onProgress(`Conversion de « ${audioName} » en M4A (AAC 192 kbps)...`);
      if (onExportAudioM4a) {
        await onExportAudioM4a(audioData, audioName, metadata);
      } else {
        await exportAudioDataAsM4a(audioData, audioName, metadata);
      }
      return;
    }

    onProgress(`Préparation du fichier WAV « ${audioName} »...`);
    if (onExportAudioWav) {
      await onExportAudioWav(audioData, audioName, metadata);
    } else {
      await exportAudioDataAsWav(audioData, audioName, metadata);
    }
  };

  const openAudioExportDialog = (item: LibraryAudioItem, projectName?: string) => {
    const pData = projectName ? library[projectName] : undefined;
    const subCatMeta = getSubCategoryMeta(inferMediaSubCategory('audios', item.name, item.subCategory));
    const derivedCategory = pData?.category || subCatMeta.label || 'Voix Off & Studio';
    const derivedDate = item.createdAt || pData?.createdAt || pData?.updatedAt;

    setExportingAudioId(item.id);
    setExportDialogTarget({
      kind: 'audio',
      title: projectName ? `${projectName} · Audio` : 'Export Audio',
      audioName: item.name,
      audioData: item.data,
      projectName,
      projectCategory: derivedCategory,
      createdAt: derivedDate,
    });
    setExportingAudioId((prev) => (prev === item.id ? null : prev));
  };

  const openProjectZipExportDialog = (projectName: string, pData: LibraryProjectData) => {
    const estimatedWavBytes = (pData.audios || []).reduce((acc, a) => {
      const idx = (a.data || '').indexOf(',');
      if (idx === -1) return acc;
      return acc + Math.round(((a.data.length - idx - 1) * 3) / 4);
    }, 0);

    setExportDialogTarget({
      kind: 'project_zip',
      title: `Projet « ${projectName} »`,
      projectName,
      projectCategory: pData.category || 'Création Studio',
      createdAt: pData.createdAt || pData.updatedAt,
      audioCount: pData.audios?.length || 0,
      textCount: pData.texts?.length || 0,
      estimatedWavBytes,
      onExecute: async ({ exportFormat, convertWavToM4a, onProgress }) => {
        await onExportProjectZip(projectName, pData, {
          exportFormat,
          convertWavToM4a,
          onProgress,
        });
      },
    });
  };

  const activeProjectData =
    selectedProject && library[selectedProject] ? library[selectedProject] : null;

  const openProject = (name: string) => {
    const data = library[name];
    setSelectedProject(name);
    setProjectSearchQuery(hubSearchQuery);
    if (hubCategoryFilter !== 'all') {
      setActiveTab(hubCategoryFilter);
    } else if (data) {
      if (
        data.audios.length > 0 ||
        data.texts.length > 0 ||
        (data.videos?.length || 0) > 0 ||
        (data.images?.length || 0) > 0
      ) {
        setActiveTab('all');
      } else {
        setActiveTab('audios');
      }
    }
  };

  // Vue Niveau 2 : Page dédiée d'un projet sélectionné
  if (selectedProject && activeProjectData) {
    const q = projectSearchQuery.trim().toLowerCase();
    const audioEntries = (activeProjectData.audios || [])
      .map((item, idx) => ({
        item,
        idx,
        subCat: inferMediaSubCategory('audios', item.name, item.subCategory),
      }))
      .filter(({ item, subCat }) => {
        if (subCategoryFilter !== 'all' && subCat !== subCategoryFilter) return false;
        if (!q) return true;
        const meta = getSubCategoryMeta(subCat);
        return (
          item.name.toLowerCase().includes(q) ||
          meta.label.toLowerCase().includes(q) ||
          (item.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      });
    const textEntries = (activeProjectData.texts || [])
      .map((item, idx) => ({
        item,
        idx,
        subCat: inferMediaSubCategory('texts', item.name, item.subCategory),
      }))
      .filter(({ item, subCat }) => {
        if (subCategoryFilter !== 'all' && subCat !== subCategoryFilter) return false;
        if (!q) return true;
        const meta = getSubCategoryMeta(subCat);
        return (
          item.name.toLowerCase().includes(q) ||
          item.content.toLowerCase().includes(q) ||
          meta.label.toLowerCase().includes(q) ||
          (item.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      });
    const videoEntries = (activeProjectData.videos || [])
      .map((item, idx) => ({
        item,
        idx,
        subCat: inferMediaSubCategory('videos', item.name, item.subCategory),
      }))
      .filter(({ item, subCat }) => {
        if (subCategoryFilter !== 'all' && subCat !== subCategoryFilter) return false;
        if (!q) return true;
        const meta = getSubCategoryMeta(subCat);
        return (
          item.name.toLowerCase().includes(q) ||
          meta.label.toLowerCase().includes(q) ||
          (item.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      });
    const imageEntries = (activeProjectData.images || [])
      .map((item, idx) => ({
        item,
        idx,
        subCat: inferMediaSubCategory('images', item.name, item.subCategory),
      }))
      .filter(({ item, subCat }) => {
        if (subCategoryFilter !== 'all' && subCat !== subCategoryFilter) return false;
        if (!q) return true;
        const meta = getSubCategoryMeta(subCat);
        return (
          item.name.toLowerCase().includes(q) ||
          meta.label.toLowerCase().includes(q) ||
          (item.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      });

    const audioCount = audioEntries.length;
    const textCount = textEntries.length;
    const videoCount = videoEntries.length;
    const imageCount = imageEntries.length;
    const totalCount = audioCount + textCount + videoCount + imageCount;

    const rawAudioTotal = activeProjectData.audios.length;
    const rawTextTotal = activeProjectData.texts.length;
    const rawVideoTotal = activeProjectData.videos?.length || 0;
    const rawImageTotal = activeProjectData.images?.length || 0;

    const activeAudio =
      selectedAudioIdx !== null ? activeProjectData.audios[selectedAudioIdx] : null;
    const activeText =
      selectedTextIdx !== null ? activeProjectData.texts[selectedTextIdx] : null;
    const activeVideo =
      selectedVideoIdx !== null && activeProjectData.videos
        ? activeProjectData.videos[selectedVideoIdx]
        : null;
    const activeImage =
      selectedImageIdx !== null && activeProjectData.images
        ? activeProjectData.images[selectedImageIdx]
        : null;

    const showAudiosSection = activeTab === 'audios' || (activeTab === 'all' && (audioCount > 0 || (!q && subCategoryFilter === 'all')));
    const showTextsSection = activeTab === 'texts' || (activeTab === 'all' && (textCount > 0 || (!q && subCategoryFilter === 'all')));
    const showVideosSection = activeTab === 'videos' || (activeTab === 'all' && (videoCount > 0 || (!q && subCategoryFilter === 'all')));
    const showImagesSection = activeTab === 'images' || (activeTab === 'all' && (imageCount > 0 || (!q && subCategoryFilter === 'all')));

    return (
      <div className="w-full max-w-4xl mx-auto space-y-4">
        {/* En-tête minimal du projet */}
        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedProject(null);
              setProjectSearchQuery('');
            }}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
            <span>Projets</span>
          </button>

          <div className="min-w-0 flex-1 text-center">
            <h2 className="text-sm sm:text-base font-bold text-[#cdd6f4] truncate">
              {selectedProject}
            </h2>
            <p className="text-[11px] text-[#a6adc8] tabular-nums truncate">
              {rawAudioTotal} audio{rawAudioTotal > 1 ? 's' : ''} · {rawTextTotal} script
              {rawTextTotal > 1 ? 's' : ''} · {rawImageTotal} photo{rawImageTotal > 1 ? 's' : ''} · {rawVideoTotal} vidéo{rawVideoTotal > 1 ? 's' : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowProjectActionsSheet(true)}
            aria-label="Actions du projet"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 text-[#cdd6f4] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>

        {/* Barre Réglages Montage : Sous-titres & Voix Off / Micro */}
        {onOpenProjectVideoStudio && (
          <div className="bg-[#1e1e2e] border border-[#89b4fa]/40 rounded-2xl p-4 space-y-3 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[#cdd6f4] flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#89b4fa]" />
                  <span>Studio Vidéo du Projet : Audio, Mixage & Sous-titres</span>
                </h3>
                <p className="text-[11px] text-[#a6adc8] mt-0.5">
                  Chargez ce projet, mixez l'audio, générez les sous-titres et exportez la vidéo complète.
                </p>
              </div>
            </div>

            {/* Primary Hero Button */}
            <button
              type="button"
              onClick={() =>
                onOpenProjectVideoStudio({
                  projectName: selectedProject,
                  videoItem: activeProjectData.videos?.[0] || null,
                  textItem: activeProjectData.texts?.[0] || null,
                  audioItem: activeProjectData.audios?.[0] || null,
                  focusSection: 'voiceover',
                })
              }
              className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#89b4fa] via-[#cba6f7] to-[#fab387] text-[#11111b] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-[0_0_20px_rgba(137,180,250,0.3)] hover:opacity-95 cursor-pointer transition-transform duration-200 hover:scale-[1.01]"
            >
              <Film className="w-5 h-5 shrink-0" />
              <span>🎬 Créer / Mixer la Vidéo avec Audio & Sous-titres</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenProjectVideoStudio({
                    projectName: selectedProject,
                    videoItem: activeProjectData.videos?.[0] || null,
                    textItem: activeProjectData.texts?.[0] || null,
                    focusSection: 'subtitles',
                  })
                }
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#181825] border border-[#89b4fa]/40 hover:border-[#89b4fa] text-[#89b4fa] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Subtitles className="w-4 h-4 shrink-0" />
                <span>Générer / Éditer Sous-titres</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenProjectVideoStudio({
                    projectName: selectedProject,
                    videoItem: activeProjectData.videos?.[0] || null,
                    textItem: activeProjectData.texts?.[0] || null,
                    focusSection: 'mic',
                  })
                }
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#181825] border border-[#f38ba8]/40 hover:border-[#f38ba8] text-[#f38ba8] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4 shrink-0" />
                <span>Poser / Enregistrer Micro</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenProjectVideoStudio({
                    projectName: selectedProject,
                    videoItem: activeProjectData.videos?.[0] || null,
                    textItem: activeProjectData.texts?.[0] || null,
                    audioItem: activeProjectData.audios?.[0] || null,
                    focusSection: 'voiceover',
                  })
                }
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#181825] border border-[#a6e3a1]/40 hover:border-[#a6e3a1] text-[#a6e3a1] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Music className="w-4 h-4 shrink-0" />
                <span>Mixage & Voix Off</span>
              </button>
            </div>
          </div>
        )}

        {/* Recherche interne au projet */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#a6adc8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={projectSearchQuery}
            onChange={(e) => setProjectSearchQuery(e.target.value)}
            placeholder={`Rechercher dans "${selectedProject}" (audio, script, vidéo)...`}
            aria-label="Rechercher dans le projet"
            className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-xs sm:text-sm text-[#cdd6f4] placeholder:text-[#6c7086]"
          />
          {projectSearchQuery && (
            <button
              type="button"
              onClick={() => setProjectSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[#a6adc8] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sélecteur de catégorie du projet */}
        <div className="space-y-2 p-1.5 bg-[#1e1e2e] border border-[#313244] rounded-2xl">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('all');
              }}
              className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'all'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <span>Tous</span>
              <span className="tabular-nums opacity-80">({totalCount})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('audios');
                setSubCategoryFilter((prev) =>
                  prev !== 'all' && getSubCategoryMeta(prev).macroType !== 'audios' ? 'all' : prev
                );
              }}
              className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'audios'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <Music className="w-4 h-4 shrink-0" />
              <span>Audio</span>
              <span className="tabular-nums opacity-80">({audioCount})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('texts');
                setSubCategoryFilter((prev) =>
                  prev !== 'all' && getSubCategoryMeta(prev).macroType !== 'texts' ? 'all' : prev
                );
              }}
              className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'texts'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Script</span>
              <span className="tabular-nums opacity-80">({textCount})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('images');
                setSubCategoryFilter((prev) =>
                  prev !== 'all' && getSubCategoryMeta(prev).macroType !== 'images' ? 'all' : prev
                );
              }}
              className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'images'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>Photo</span>
              <span className="tabular-nums opacity-80">({imageCount})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('videos');
                setSubCategoryFilter((prev) =>
                  prev !== 'all' && getSubCategoryMeta(prev).macroType !== 'videos' ? 'all' : prev
                );
              }}
              className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'videos'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              <Film className="w-4 h-4 shrink-0" />
              <span>Vidéo</span>
              <span className="tabular-nums opacity-80">({videoCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 px-1">
            <button
              type="button"
              onClick={() => setSubCategoryFilter('all')}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                subCategoryFilter === 'all'
                  ? 'bg-[#cdd6f4] text-[#11111b] border-[#cdd6f4]'
                  : 'bg-[#181825] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
              }`}
            >
              Toutes sous-catégories
            </button>
            {visibleSubCategories.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSubCategoryFilter((prev) => (prev === sub.id ? 'all' : sub.id))}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  subCategoryFilter === sub.id
                    ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa]'
                    : 'bg-[#181825] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                }`}
              >
                {sub.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Contenu filtré du projet */}
        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-4 space-y-5">
          {activeTab === 'all' && totalCount === 0 && (
            <div className="py-10 text-center space-y-2 text-xs text-[#a6adc8]">
              <p>
                {q
                  ? `Aucun élément ne correspond à « ${projectSearchQuery.trim()} » dans ce projet.`
                  : 'Ce projet ne contient encore aucun média.'}
              </p>
              {q && (
                <button
                  type="button"
                  onClick={() => setProjectSearchQuery('')}
                  className="px-3 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] font-semibold cursor-pointer"
                >
                  Effacer la recherche
                </button>
              )}
            </div>
          )}

          {showAudiosSection && (activeTab === 'audios' || audioCount > 0) && (
            <div className="space-y-2.5">
              {activeTab === 'all' && (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#f9e2af]">
                  <Music className="w-3.5 h-3.5" />
                  <span>Audios ({audioCount})</span>
                </div>
              )}

              {audioCount === 0 ? (
                <div className="py-8 text-center text-xs text-[#a6adc8]">
                  {q
                    ? `Aucun fichier audio ne correspond à « ${projectSearchQuery.trim()} ».`
                    : 'Aucun fichier audio dans ce projet.'}
                </div>
              ) : (
                <div className="divide-y divide-[#313244]">
                  {audioEntries.map(({ item, idx, subCat }) => {
                    const isRhythm = item.name.includes('[Rythme]') || subCat === 'musique';
                    const subMeta = getSubCategoryMeta(subCat);
                    return (
                      <div
                        key={item.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayAudio(item.data)}
                          className="flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              isRhythm
                                ? 'bg-[#fbbf24]/15 text-[#fbbf24]'
                                : 'bg-[#89b4fa]/15 text-[#89b4fa]'
                            }`}
                          >
                            {isRhythm ? (
                              <Disc className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 fill-current" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[#cdd6f4] group-hover:text-[#89b4fa] truncate transition-colors">
                                {item.name}
                              </span>
                              <span className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${subMeta.badgeClass}`}>
                                {subMeta.shortLabel}
                              </span>
                            </span>
                            <span className="block text-[11px] text-[#a6adc8]">
                              {subMeta.label} · Toucher pour écouter
                            </span>
                          </span>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openAudioExportDialog(item, selectedProject)}
                            disabled={exportingAudioId === item.id}
                            aria-label={`Exporter ${item.name}`}
                            title="Options d'export (M4A AAC / WAV)"
                            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#181825] border border-[#a6e3a1]/35 hover:border-[#a6e3a1] hover:bg-[#a6e3a1]/15 text-[#a6e3a1] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            {exportingAudioId === item.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <Download className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span className="whitespace-nowrap">Exporter</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedAudioIdx(idx)}
                            aria-label={`Options pour ${item.name}`}
                            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {showTextsSection && (activeTab === 'texts' || textCount > 0) && (
            <div className={`space-y-2.5 ${activeTab === 'all' && audioCount > 0 ? 'pt-3 border-t border-[#313244]' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                {activeTab === 'all' ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#cba6f7]">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Scripts ({textCount})</span>
                  </div>
                ) : (
                  <span />
                )}

                {textCount > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onCopyAllScripts(
                        selectedProject,
                        textEntries.map((entry) => entry.item)
                      )
                    }
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                      copiedScriptId === `section-${selectedProject}`
                        ? 'bg-[#a6e3a1] text-[#11111b] border-[#a6e3a1]'
                        : 'bg-[#181825] text-[#89b4fa] border-[#313244] hover:border-[#89b4fa]/60'
                    }`}
                  >
                    {copiedScriptId === `section-${selectedProject}` ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Tout copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Tout copier</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {textCount === 0 ? (
                <div className="py-8 text-center text-xs text-[#a6adc8]">
                  {q
                    ? `Aucun script ne correspond à « ${projectSearchQuery.trim()} ».`
                    : 'Aucun script ou sous-titre dans ce projet.'}
                </div>
              ) : (
                <div className="divide-y divide-[#313244]">
                  {textEntries.map(({ item, idx, subCat }) => {
                    const cleanExcerpt =
                      (item.content.includes('----------------------------------------\n\n')
                        ? item.content.split('----------------------------------------\n\n')[1]
                        : item.content) || item.content;
                    const preview = cleanExcerpt.trim();
                    const subMeta = getSubCategoryMeta(subCat);

                    return (
                      <div
                        key={item.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onCopyScript(item.content, item.id)}
                          className="flex-1 min-w-0 min-h-[48px] flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              copiedScriptId === item.id
                                ? 'bg-[#a6e3a1]/20 text-[#a6e3a1]'
                                : 'bg-[#cba6f7]/15 text-[#cba6f7]'
                            }`}
                          >
                            {copiedScriptId === item.id ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <FileText className="w-4 h-4" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[#cdd6f4] group-hover:text-[#89b4fa] truncate transition-colors">
                                {item.name}
                              </span>
                              <span className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${subMeta.badgeClass}`}>
                                {subMeta.shortLabel}
                              </span>
                            </span>
                            <span className="block text-[11px] text-[#a6adc8] truncate">
                              {copiedScriptId === item.id
                                ? 'Copié dans le presse-papier'
                                : preview || 'Toucher pour copier'}
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedTextIdx(idx)}
                          aria-label={`Options pour ${item.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {showImagesSection && (activeTab === 'images' || imageCount > 0) && (
            <div className={`space-y-3 ${activeTab === 'all' && (audioCount > 0 || textCount > 0) ? 'pt-3 border-t border-[#313244]' : ''}`}>
              <div className="flex items-center justify-between gap-2 pb-1">
                {activeTab === 'all' ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#fab387]">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Photos &amp; Illustrations ({imageCount})</span>
                  </div>
                ) : (
                  <span className="text-xs text-[#a6adc8]">Visuels sauvegardables dans la Galerie du téléphone</span>
                )}
                {onUploadImage && (
                  <>
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#fab387] hover:opacity-90 text-[#11111b] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Importer photo</span>
                    </button>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/*"
                      onChange={(e) => {
                        onUploadImage(selectedProject, e);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </>
                )}
              </div>

              {imageCount === 0 ? (
                <div className="py-8 text-center text-xs text-[#a6adc8]">
                  {q || subCategoryFilter !== 'all'
                    ? 'Aucune photo ou illustration ne correspond à ce filtre.'
                    : 'Aucune photo enregistrée dans ce projet.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {imageEntries.map(({ item: img, idx, subCat }) => {
                    const subMeta = getSubCategoryMeta(subCat);
                    return (
                      <div
                        key={img.id}
                        className="rounded-xl bg-[#181825] border border-[#313244] overflow-hidden flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewImageItem({ item: img, idx })}
                          className="relative aspect-[4/3] w-full bg-black/50 overflow-hidden group cursor-pointer"
                        >
                          <ResolvedImage
                            src={img.thumbnail || img.data}
                            alt={img.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className={`absolute top-2 left-2 px-1.5 py-0.5 rounded border text-[10px] font-semibold backdrop-blur-sm ${subMeta.badgeClass}`}>
                            {subMeta.shortLabel}
                          </span>
                        </button>
                        <div className="p-2.5 flex flex-col gap-2">
                          <div className="text-xs font-medium text-[#cdd6f4] truncate" title={img.name}>
                            {img.name}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (onSaveImageToGallery) {
                                  void onSaveImageToGallery(img.data, img.name, selectedProject);
                                } else {
                                  void saveImageToPhoneGallery(img.data, img.name, selectedProject);
                                }
                              }}
                              className="flex-1 min-h-[34px] px-2 rounded-lg bg-[#a6e3a1]/15 hover:bg-[#a6e3a1]/25 border border-[#a6e3a1]/35 text-[#a6e3a1] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                              title="Enregistrer dans la Galerie du téléphone"
                            >
                              <Download className="w-3 h-3 shrink-0" />
                              <span className="truncate">Galerie</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedImageIdx(idx)}
                              aria-label={`Options pour ${img.name}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4] flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4" />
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

          {showVideosSection && (activeTab === 'videos' || videoCount > 0) && (
            <div className={`space-y-2.5 ${activeTab === 'all' && (audioCount > 0 || textCount > 0 || imageCount > 0) ? 'pt-3 border-t border-[#313244]' : ''}`}>
              <div className="flex items-center justify-between gap-2 pb-1">
                {activeTab === 'all' ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f38ba8]">
                    <Film className="w-3.5 h-3.5" />
                    <span>Vidéos ({videoCount})</span>
                  </div>
                ) : (
                  <span className="text-xs text-[#a6adc8]">Format vertical 9:16 (Veo / Flow)</span>
                )}
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Importer</span>
                </button>
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  onChange={(e) => {
                    onUploadVideo(selectedProject, e);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>

              {videoCount === 0 ? (
                <div className="py-8 text-center text-xs text-[#a6adc8]">
                  {q
                    ? `Aucune vidéo ne correspond à « ${projectSearchQuery.trim()} ».`
                    : 'Aucune vidéo importée dans ce projet.'}
                </div>
              ) : (
                <div className="divide-y divide-[#313244]">
                  {videoEntries.map(({ item: vid, idx, subCat }) => {
                    const subMeta = getSubCategoryMeta(subCat);
                    return (
                    <div
                      key={vid.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onWatchVideo(vid.data, vid.name)}
                        className="flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <span className="w-9 h-9 rounded-xl bg-[#f38ba8]/15 text-[#f38ba8] flex items-center justify-center shrink-0">
                          <Play className="w-4 h-4 fill-current" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[#cdd6f4] group-hover:text-[#89b4fa] truncate transition-colors">
                              {vid.name}
                            </span>
                            <span className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${subMeta.badgeClass}`}>
                              {subMeta.shortLabel}
                            </span>
                          </span>
                          <span className="block text-[11px] text-[#a6adc8]">
                            Vidéo 9:16 · Toucher pour lire
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedVideoIdx(idx)}
                        aria-label={`Options pour ${vid.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 text-[#a6adc8] hover:text-[#cdd6f4] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Tiroir Actions du Projet */}
        {showProjectActionsSheet && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setShowProjectActionsSheet(false)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate">{selectedProject}</h3>
                <button
                  type="button"
                  onClick={() => setShowProjectActionsSheet(false)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectActionsSheet(false);
                    onRenameProject(selectedProject);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Pencil className="w-4 h-4 text-[#89b4fa]" />
                  <span>Renommer le projet</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProjectActionsSheet(false);
                    openProjectZipExportDialog(selectedProject, activeProjectData);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Package className="w-4 h-4 text-[#89b4fa]" />
                  <span>Exporter en archive ZIP (M4A / WAV)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProjectActionsSheet(false);
                    onExportProjectJson(selectedProject, activeProjectData);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#f9e2af]" />
                  <span>Partager le projet (JSON)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = selectedProject;
                    setShowProjectActionsSheet(false);
                    onDeleteProject(target);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 flex items-center gap-3 text-sm font-medium text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Supprimer le projet</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tiroir Actions Audio */}
        {activeAudio && selectedAudioIdx !== null && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setSelectedAudioIdx(null)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate">{activeAudio.name}</h3>
                <button
                  type="button"
                  onClick={() => setSelectedAudioIdx(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAudioIdx(null);
                    onPlayAudio(activeAudio.data);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Écouter dans le studio</span>
                </button>

                {onOpenProjectVideoStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      const audioChoice = activeAudio;
                      setSelectedAudioIdx(null);
                      onOpenProjectVideoStudio({
                        projectName: selectedProject,
                        videoItem: activeProjectData.videos?.[0] || null,
                        audioItem: audioChoice,
                        focusSection: 'voiceover',
                      });
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#a6e3a1]/40 hover:border-[#a6e3a1] flex items-center gap-3 text-sm font-semibold text-[#a6e3a1] cursor-pointer"
                  >
                    <Film className="w-4 h-4" />
                    <span>Poser comme voix off vidéo</span>
                  </button>
                )}

                {activeAudio.name.includes('[Rythme]') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAudioIdx(null);
                        onEditRhythm(activeAudio.name);
                      }}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#fbbf24]/60 flex items-center gap-3 text-sm font-medium text-[#fbbf24] cursor-pointer"
                    >
                      <Sliders className="w-4 h-4" />
                      <span>Éditer la partition</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAudioIdx(null);
                        onUseAudioAsBackingTrack(activeAudio.data, activeAudio.name);
                      }}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#fbbf24]/60 flex items-center gap-3 text-sm font-medium text-[#fab387] cursor-pointer"
                    >
                      <Music className="w-4 h-4" />
                      <span>Utiliser comme fond sonore</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const idx = selectedAudioIdx;
                    setSelectedAudioIdx(null);
                    onRenameAudio(selectedProject, idx);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Pencil className="w-4 h-4 text-[#89b4fa]" />
                  <span>Renommer</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedAudioIdx(null);
                    onShareAudio(activeAudio.data, activeAudio.name);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#f9e2af]" />
                  <span>Partager</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const targetAudio = activeAudio;
                    setSelectedAudioIdx(null);
                    openAudioExportDialog(targetAudio, selectedProject);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#a6e3a1]/60 flex items-center gap-3 text-sm font-medium text-[#a6e3a1] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Exporter l&apos;audio (M4A AAC / WAV)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const idx = selectedAudioIdx;
                    setSelectedAudioIdx(null);
                    onDeleteAudio(selectedProject, idx);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-sm font-medium text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tiroir Actions Script */}
        {activeText && selectedTextIdx !== null && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setSelectedTextIdx(null)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate">{activeText.name}</h3>
                <button
                  type="button"
                  onClick={() => setSelectedTextIdx(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTextIdx(null);
                    onUseScriptInStudio(activeText.content);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Ouvrir dans le studio vocal</span>
                </button>

                {onOpenProjectVideoStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      const textChoice = activeText;
                      setSelectedTextIdx(null);
                      onOpenProjectVideoStudio({
                        projectName: selectedProject,
                        videoItem: activeProjectData.videos?.[0] || null,
                        textItem: textChoice,
                        focusSection: 'subtitles',
                      });
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#cba6f7]/40 hover:border-[#cba6f7] flex items-center gap-3 text-sm font-semibold text-[#cba6f7] cursor-pointer"
                  >
                    <Subtitles className="w-4 h-4" />
                    <span>Générer sous-titres & Voix off</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onCopyScript(activeText.content, activeText.id);
                    setSelectedTextIdx(null);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-[#89b4fa]" />
                  <span>Copier le texte</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const idx = selectedTextIdx;
                    setSelectedTextIdx(null);
                    onRenameText(selectedProject, idx);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Pencil className="w-4 h-4 text-[#89b4fa]" />
                  <span>Renommer</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedTextIdx(null);
                    onShareText(activeText.content, activeText.name);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#f9e2af]" />
                  <span>Partager</span>
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([activeText.content], {
                        type: 'text/plain;charset=utf-8',
                      });
                      void triggerSafeDownload(blob, `${activeText.name}.txt`);
                      setSelectedTextIdx(null);
                    }}
                    className="min-h-[48px] px-2 rounded-xl bg-[#181825] border border-[#313244] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#89b4fa] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>TXT</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onDownloadTextSrt(activeText.content, activeText.name, selectedProject);
                      setSelectedTextIdx(null);
                    }}
                    className="min-h-[48px] px-2 rounded-xl bg-[#181825] border border-[#313244] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#fab387] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>SRT</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void exportTextsToStructuredPdf({
                        documentTitle: activeText.name,
                        items: [
                          {
                            id: activeText.id,
                            title: activeText.name,
                            content: activeText.content,
                            projectName: selectedProject,
                            createdAt: activeText.createdAt,
                          },
                        ],
                        includeToc: false,
                      });
                      setSelectedTextIdx(null);
                    }}
                    className="min-h-[48px] px-2 rounded-xl bg-[#f59e0b]/15 border border-[#f59e0b]/40 flex items-center justify-center gap-1.5 text-xs font-bold text-[#fbbf24] cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>PDF</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTeleprompterTarget({
                        projectName: selectedProject,
                        title: activeText.name,
                        content: activeText.content,
                      });
                      setSelectedTextIdx(null);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#f59e0b]/60 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#fbbf24] cursor-pointer"
                  >
                    <Tv className="w-4 h-4" />
                    <span>Mode Scène</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVersionHistoryTarget({
                        projectName: selectedProject,
                        textId: activeText.id,
                        title: activeText.name,
                        content: activeText.content,
                      });
                      setSelectedTextIdx(null);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#cba6f7]/60 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#cba6f7] cursor-pointer"
                  >
                    <History className="w-4 h-4" />
                    <span>Versions</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const idx = selectedTextIdx;
                    setSelectedTextIdx(null);
                    onDeleteText(selectedProject, idx);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-sm font-medium text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tiroir Actions Vidéo */}
        {activeVideo && selectedVideoIdx !== null && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setSelectedVideoIdx(null)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate">{activeVideo.name}</h3>
                <button
                  type="button"
                  onClick={() => setSelectedVideoIdx(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVideoIdx(null);
                    onWatchVideo(activeVideo.data, activeVideo.name);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Lire en format 9:16</span>
                </button>

                {onOpenProjectVideoStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      const vidChoice = activeVideo;
                      setSelectedVideoIdx(null);
                      onOpenProjectVideoStudio({
                        projectName: selectedProject,
                        videoItem: vidChoice,
                        textItem: activeProjectData.texts?.[0] || null,
                        focusSection: 'subtitles',
                      });
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#f9e2af]/45 hover:border-[#f9e2af] flex items-center gap-3 text-sm font-semibold text-[#f9e2af] cursor-pointer"
                  >
                    <Sliders className="w-4 h-4" />
                    <span>Réglages Voix off, Micro & Sous-titres</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const vidUrl = activeVideo.data;
                    const vidName = `${activeVideo.name || 'video'}.mp4`;
                    setSelectedVideoIdx(null);
                    void triggerUrlSourceDownload(vidUrl, vidName);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] flex items-center gap-3 text-sm font-medium text-[#a6e3a1] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Télécharger (.mp4)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const idx = selectedVideoIdx;
                    setSelectedVideoIdx(null);
                    onDeleteVideo(selectedProject, idx);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-sm font-medium text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tiroir Actions Photo / Illustration */}
        {activeImage && selectedImageIdx !== null && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setSelectedImageIdx(null)}
          >
            <div
              className="w-full sm:max-w-sm bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate">{activeImage.name}</h3>
                <button
                  type="button"
                  onClick={() => setSelectedImageIdx(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = { item: activeImage, idx: selectedImageIdx };
                    setSelectedImageIdx(null);
                    setPreviewImageItem(target);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Afficher en grand</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const imgChoice = activeImage;
                    setSelectedImageIdx(null);
                    if (onSaveImageToGallery) {
                      void onSaveImageToGallery(imgChoice.data, imgChoice.name, selectedProject);
                    } else {
                      void saveImageToPhoneGallery(imgChoice.data, imgChoice.name, selectedProject);
                    }
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#a6e3a1]/40 hover:border-[#a6e3a1] flex items-center gap-3 text-sm font-semibold text-[#a6e3a1] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Enregistrer dans la Galerie du téléphone</span>
                </button>

                {onRenameImage && (
                  <button
                    type="button"
                    onClick={() => {
                      const idx = selectedImageIdx;
                      setSelectedImageIdx(null);
                      onRenameImage(selectedProject, idx);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 text-[#89b4fa]" />
                    <span>Renommer</span>
                  </button>
                )}

                {onDeleteImage && (
                  <button
                    type="button"
                    onClick={() => {
                      const idx = selectedImageIdx;
                      setSelectedImageIdx(null);
                      onDeleteImage(selectedProject, idx);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-sm font-medium text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Supprimer</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Aperçu Photo Plein Écran */}
        {previewImageItem && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
            onClick={() => setPreviewImageItem(null)}
          >
            <div
              className="w-full max-w-lg rounded-2xl bg-[#1e1e2e] border border-[#313244] p-4 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate">{previewImageItem.item.name}</h3>
                <button
                  type="button"
                  onClick={() => setPreviewImageItem(null)}
                  className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="w-full max-h-[65vh] rounded-xl overflow-hidden bg-black flex items-center justify-center">
                <ResolvedImage
                  src={previewImageItem.item.data}
                  alt={previewImageItem.item.name}
                  className="max-h-[65vh] w-auto object-contain"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onSaveImageToGallery) {
                      void onSaveImageToGallery(
                        previewImageItem.item.data,
                        previewImageItem.item.name,
                        selectedProject
                      );
                    } else {
                      void saveImageToPhoneGallery(
                        previewImageItem.item.data,
                        previewImageItem.item.name,
                        selectedProject
                      );
                    }
                  }}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#a6e3a1] text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Enregistrer dans la Galerie</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewImageItem(null)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#313244] text-[#cdd6f4] font-semibold text-xs cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        )}

        <LibraryExportModal
          target={exportDialogTarget}
          onClose={() => setExportDialogTarget(null)}
          onExportSingleAudio={handleExportSingleAudioFromDialog}
        />

        <TeleprompterModal
          isOpen={Boolean(teleprompterTarget)}
          onClose={() => setTeleprompterTarget(null)}
          title={teleprompterTarget?.title || ''}
          content={teleprompterTarget?.content || ''}
          projectName={teleprompterTarget?.projectName || selectedProject}
          onSaveRecording={onSaveTeleprompterRecording}
        />

        <TextVersionHistoryModal
          isOpen={Boolean(versionHistoryTarget)}
          onClose={() => setVersionHistoryTarget(null)}
          projectName={versionHistoryTarget?.projectName || selectedProject}
          textId={versionHistoryTarget?.textId || ''}
          currentTitle={versionHistoryTarget?.title || ''}
          currentContent={versionHistoryTarget?.content || ''}
          onRestoreContent={(newContent, newTitle) => {
            if (versionHistoryTarget && onUpdateTextContent) {
              onUpdateTextContent(
                versionHistoryTarget.projectName,
                versionHistoryTarget.textId,
                newContent,
                newTitle
              );
            }
          }}
        />
      </div>
    );
  }

  // Vue Niveau 1 : Grille Hub des Projets
  const activeFolderLabel =
    activeFolderPath === 'all' ? 'Tous les dossiers' : formatFolderDisplay(activeFolderPath);
  const folderCountExcludingRoot = allNormalizedFolders.filter((f) => f !== 'Racine').length;
  const effectiveManagedProject =
    managedProjectName && library[managedProjectName]
      ? managedProjectName
      : filteredHubProjects[0]?.proj || projectNames[0] || '';
  const effectiveManagedData = effectiveManagedProject ? library[effectiveManagedProject] : null;

  return (
    <div className="w-full max-w-4xl mx-auto space-y-3.5">
      {/* Entrée masquable : toute la gestion avant la barre de recherche */}
      <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl overflow-hidden">
        <div className="flex items-center gap-2 p-2">
          <button
            type="button"
            onClick={() => setIsManagePanelOpen((prev) => !prev)}
            aria-expanded={isManagePanelOpen}
            className="flex-1 min-w-0 min-h-[46px] px-3 py-2 rounded-xl bg-[#181825] hover:bg-[#232433] border border-[#313244] hover:border-[#89b4fa]/50 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="w-8 h-8 rounded-lg bg-[#89b4fa]/15 text-[#89b4fa] flex items-center justify-center shrink-0">
                <Folder className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                  Gérer &amp; Dossiers
                </div>
                <div className="text-[11px] text-[#a6adc8] truncate tabular-nums">
                  {activeFolderLabel} · {projectNames.length} projet{projectNames.length > 1 ? 's' : ''}
                  {folderCountExcludingRoot > 0
                    ? ` · ${folderCountExcludingRoot} dossier${folderCountExcludingRoot > 1 ? 's' : ''}`
                    : ''}
                </div>
              </div>
            </div>

            <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#313244]/70 text-[11px] font-semibold text-[#89b4fa]">
              <span>{isManagePanelOpen ? 'Masquer' : 'Options'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  isManagePanelOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowQuickMemoModal(true)}
            title="Mémo éclair vocal hors-ligne"
            aria-label="Mémo éclair vocal hors-ligne"
            className="min-h-[46px] min-w-[46px] rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <Mic className="w-4 h-4" />
          </button>

          {activeFolderPath !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveFolderPath('all')}
              title="Revenir à tous les dossiers"
              aria-label="Revenir à tous les dossiers"
              className="min-h-[46px] min-w-[42px] rounded-xl bg-[#181825] border border-[#fbbf24]/40 text-[#fbbf24] hover:bg-[#fbbf24]/15 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {isManagePanelOpen && (
          <div className="border-t border-[#313244] p-3.5 space-y-4 bg-[#181825]/55">
            {/* 1. Créer */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8]">
                Créer
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateSheet(true)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <FolderPlus className="w-4 h-4 shrink-0" />
                  <span>Nouveau projet</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateFolderDialog('folder')}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] border border-[#89b4fa]/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <FolderPlus className="w-4 h-4 shrink-0" />
                  <span>Nouveau dossier</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateFolderDialog('subfolder')}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 text-[#fbbf24] border border-[#f59e0b]/40 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Créer un sous-dossier imbriqué (ex: Slam > 2026 > Janvier)"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Sous-dossier</span>
                </button>
              </div>
            </div>

            {/* 2. Importer & Sauvegarder */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8]">
                Importer &amp; Sauvegarder
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#fab387]/60 text-[#fab387] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>Importer (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onExportAllDatabaseJson()}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#a6e3a1]/60 text-[#a6e3a1] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Sauvegarder (JSON)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsManagePanelOpen(false);
                    setShowCameraModal(true);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#f59e0b]/15 border border-[#f59e0b]/45 hover:bg-[#f59e0b]/25 text-[#fbbf24] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Caméra &amp; Analyse</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPdfPickerInitialProject('all');
                    setIsManagePanelOpen(false);
                    setShowPdfPickerModal(true);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#89b4fa]/15 border border-[#89b4fa]/45 hover:bg-[#89b4fa]/25 text-[#89b4fa] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span>Textes en PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsManagePanelOpen(false);
                    setShowLexiconModal(true);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#cba6f7]/15 border border-[#cba6f7]/45 hover:bg-[#cba6f7]/25 text-[#cba6f7] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Carnet &amp; Rimes</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsManagePanelOpen(false);
                    setShowQuickMemoModal(true);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 hover:bg-red-500/25 text-red-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Mémo éclair</span>
                </button>
              </div>
            </div>

            {/* 3. Actions sur un projet (Renommer, Partager, Copier, ZIP, Supprimer) */}
            {effectiveManagedProject && effectiveManagedData && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8]">
                  Actions sur un projet
                </div>
                <select
                  aria-label="Choisir un projet à gérer"
                  value={effectiveManagedProject}
                  onChange={(e) => setManagedProjectName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#1e1e2e] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-xs font-semibold text-[#cdd6f4] cursor-pointer"
                >
                  {projectNames.map((p) => (
                    <option key={p} value={p}>
                      {p} ({formatFolderDisplay(library[p]?.folderPath || 'Racine')})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRenameProject(effectiveManagedProject)}
                    className="min-h-[40px] px-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-[#cdd6f4] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
                    <span>Renommer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportProjectJson(effectiveManagedProject, effectiveManagedData)}
                    className="min-h-[40px] px-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#f9e2af]/60 text-[#f9e2af] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Partager</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const summaryParts = [
                        `Projet : ${effectiveManagedProject}`,
                        `Chemin : ${formatFolderDisplay(effectiveManagedData.folderPath || 'Racine')}`,
                        effectiveManagedData.audios?.length
                          ? `Audios (${effectiveManagedData.audios.length}) : ${effectiveManagedData.audios.map((a) => a.name).join(', ')}`
                          : '',
                        effectiveManagedData.texts?.length
                          ? `Textes (${effectiveManagedData.texts.length}) : ${effectiveManagedData.texts.map((t) => t.name).join(', ')}`
                          : '',
                        effectiveManagedData.videos?.length
                          ? `Vidéos (${effectiveManagedData.videos.length}) : ${effectiveManagedData.videos.map((v) => v.name).join(', ')}`
                          : '',
                      ].filter(Boolean);
                      const ok = await copyTextToClipboard(summaryParts.join('\n'));
                      if (ok) {
                        setCopiedProjectAction(true);
                        setTimeout(() => setCopiedProjectAction(false), 1800);
                      }
                    }}
                    className="min-h-[40px] px-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-[#cdd6f4] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    {copiedProjectAction ? (
                      <Check className="w-3.5 h-3.5 text-[#a6e3a1] shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
                    )}
                    <span>{copiedProjectAction ? 'Copié' : 'Copier'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openProjectZipExportDialog(effectiveManagedProject, effectiveManagedData)}
                    className="min-h-[40px] px-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#a6e3a1]/60 text-[#a6e3a1] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Package className="w-3.5 h-3.5 shrink-0" />
                    <span>ZIP</span>
                  </button>
                  <button
                    type="button"
                    disabled={packingProject === effectiveManagedProject}
                    onClick={async () => {
                      setPackingProject(effectiveManagedProject);
                      try {
                        await exportProjectDeliverablePack(
                          effectiveManagedProject,
                          effectiveManagedData
                        );
                      } finally {
                        setPackingProject(null);
                      }
                    }}
                    title="Pack Projet complet : PDF RidiaLArt-Vision + Audios + SRT + Visuels"
                    className="min-h-[40px] px-2 rounded-xl bg-[#f59e0b]/15 border border-[#f59e0b]/45 hover:bg-[#f59e0b]/25 text-[#fbbf24] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Briefcase className="w-3.5 h-3.5 shrink-0" />
                    <span>{packingProject === effectiveManagedProject ? '...' : 'Pack'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(effectiveManagedProject)}
                    className="min-h-[40px] px-2 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-red-400 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors col-span-2 sm:col-span-1"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Supprimer</span>
                  </button>
                </div>
              </div>
            )}

            {/* 4. Dossiers & Hiérarchie imbriquée */}
            <div className="space-y-2.5 pt-2 border-t border-[#313244]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8]">
                Navigation des dossiers
              </div>

              {/* Fil d'Ariane hiérarchique (cliquable et cible de glisser-déposer) */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveFolderPath('all')}
                  className={`shrink-0 px-2.5 py-1.5 rounded-xl font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    activeFolderPath === 'all'
                      ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa]'
                      : 'bg-[#1e1e2e] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                  }`}
                >
                  <Folder className="w-3.5 h-3.5" />
                  <span>Tous ({projectNames.length})</span>
                </button>

                <ChevronRight className="w-3.5 h-3.5 text-[#585b70] shrink-0" />

                <button
                  type="button"
                  onClick={() => setActiveFolderPath('Racine')}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverFolder('Racine');
                  }}
                  onDragLeave={() => setDragOverFolder(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverFolder(null);
                    const proj = e.dataTransfer.getData('text/plain');
                    if (proj && onMoveProjectToFolder) {
                      onMoveProjectToFolder(proj, 'Racine');
                    }
                  }}
                  className={`shrink-0 px-2.5 py-1.5 rounded-xl font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                    dragOverFolder === 'Racine'
                      ? 'ring-2 ring-[#89b4fa] bg-[#89b4fa]/20 text-[#cdd6f4] border-[#89b4fa]'
                      : activeFolderPath === 'Racine'
                      ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                      : 'bg-[#1e1e2e] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                  }`}
                  title="Glissez un projet ici pour le remettre à la Racine"
                >
                  <span>Racine ({countProjectsInFolderTree('Racine')})</span>
                </button>

                {activeBreadcrumbSegments.map((seg, idx) => {
                  const isLast = idx === activeBreadcrumbSegments.length - 1;
                  const isOver = dragOverFolder === seg.path;
                  return (
                    <React.Fragment key={seg.path}>
                      <ChevronRight className="w-3.5 h-3.5 text-[#585b70] shrink-0" />
                      <button
                        type="button"
                        onClick={() => setActiveFolderPath(seg.path)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverFolder(seg.path);
                        }}
                        onDragLeave={() => setDragOverFolder(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverFolder(null);
                          const proj = e.dataTransfer.getData('text/plain');
                          if (proj && onMoveProjectToFolder) {
                            onMoveProjectToFolder(proj, seg.path);
                          }
                        }}
                        className={`shrink-0 px-2.5 py-1.5 rounded-xl font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                          isOver
                            ? 'ring-2 ring-[#89b4fa] bg-[#89b4fa]/20 text-[#cdd6f4] border-[#89b4fa]'
                            : isLast
                            ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                            : 'bg-[#1e1e2e] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                        }`}
                        title={`Ouvrir ou déposer dans ${formatFolderDisplay(seg.path)}`}
                      >
                        <span>{seg.label}</span>
                        <span className="opacity-75 tabular-nums">({countProjectsInFolderTree(seg.path)})</span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Sous-dossiers du niveau courant (cibles de glisser-déposer) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {activeFolderPath !== 'all' && activeFolderPath !== 'Racine' && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = normalizeFolderPath(activeFolderPath).split('/');
                      if (parts.length <= 1) {
                        setActiveFolderPath('all');
                      } else {
                        setActiveFolderPath(parts.slice(0, -1).join('/'));
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/50 text-xs font-semibold text-[#a6adc8] hover:text-[#cdd6f4] flex items-center gap-1 cursor-pointer"
                    title="Remonter d'un niveau"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Parent</span>
                  </button>
                )}

                {displayedChildFolders.map((folder) => {
                  const shortName = folder.split('/').pop() || folder;
                  const count = countProjectsInFolderTree(folder);
                  const subCount = allNormalizedFolders.filter(
                    (f) => f.startsWith(`${folder}/`) && !f.slice(folder.length + 1).includes('/')
                  ).length;
                  const isOver = dragOverFolder === folder;
                  return (
                    <div
                      key={folder}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverFolder(folder);
                      }}
                      onDragLeave={() => setDragOverFolder(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverFolder(null);
                        const proj = e.dataTransfer.getData('text/plain');
                        if (proj && onMoveProjectToFolder) {
                          onMoveProjectToFolder(proj, folder);
                        }
                      }}
                      onClick={() => setActiveFolderPath(folder)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        isOver
                          ? 'ring-2 ring-[#89b4fa] bg-[#89b4fa]/20 text-[#cdd6f4] border-[#89b4fa]'
                          : 'bg-[#1e1e2e] text-[#cdd6f4] border-[#313244] hover:border-[#89b4fa]/60'
                      }`}
                      title={`Ouvrir ${formatFolderDisplay(folder)} ou y glisser un projet`}
                    >
                      <Folder className="w-3.5 h-3.5 text-[#fbbf24]" />
                      <span>{shortName}</span>
                      <span className="text-[#a6adc8] tabular-nums">({count})</span>
                      {subCount > 0 && (
                        <span className="text-[10px] text-[#89b4fa] tabular-nums">
                          · {subCount} sous-dossier{subCount > 1 ? 's' : ''}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFolderModalMode('subfolder');
                          setFolderModalParent(folder);
                          setNewFolderName('');
                          setShowCreateFolderModal(true);
                        }}
                        className="ml-0.5 p-0.5 rounded hover:bg-[#313244] text-[#89b4fa]"
                        title={`Créer un sous-dossier dans ${formatFolderDisplay(folder)}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      {onDeleteFolder && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeFolderPath === folder || activeFolderPath.startsWith(`${folder}/`)) {
                              const parts = folder.split('/');
                              setActiveFolderPath(parts.length > 1 ? parts.slice(0, -1).join('/') : 'all');
                            }
                            onDeleteFolder(folder);
                          }}
                          className="p-0.5 rounded hover:bg-black/20 text-red-400"
                          title="Supprimer ce dossier et ses sous-dossiers"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {displayedChildFolders.length === 0 && activeFolderPath !== 'all' && (
                  <span className="text-[11px] text-[#6c7086] italic px-1">
                    Aucun sous-dossier ici — utilisez « Sous-dossier » pour imbriquer.
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input JSON toujours monté pour import direct en 1 clic */}
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json"
        onChange={(e) => {
          onImportProjectJson(e);
          e.target.value = '';
          setShowBackupSheet(false);
        }}
        className="hidden"
      />

      {/* Barre de recherche intelligente avec suggestions (rubriques & contenus présents) */}
      {projectNames.length > 0 && (
        <div className="relative z-20">
          <div className="relative">
            <Search className="w-4 h-4 text-[#a6adc8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={hubSearchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(e) => {
                setHubSearchQuery(e.target.value);
                setIsSearchFocused(true);
              }}
              placeholder="Rechercher une rubrique, musique, vidéo, SRT, projet..."
              aria-label="Rechercher dans la bibliothèque"
              className="w-full min-h-[46px] pl-10 pr-10 py-2 rounded-2xl bg-[#1e1e2e] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-xs sm:text-sm text-[#cdd6f4] placeholder:text-[#6c7086]"
            />
            {hubSearchQuery && (
              <button
                type="button"
                onClick={() => setHubSearchQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {isSearchFocused &&
            (searchSuggestions.matchedRubriques.length > 0 ||
              searchSuggestions.matchedFiles.length > 0 ||
              searchSuggestions.matchedProjects.length > 0) && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="mt-1.5 w-full rounded-2xl bg-[#1e1e2e] border border-[#45475a] shadow-2xl overflow-hidden max-h-[60vh] overflow-y-auto divide-y divide-[#313244]"
              >
                {searchSuggestions.matchedRubriques.length > 0 && (
                  <div className="p-2 space-y-1">
                    <div className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a6adc8]">
                      Rubriques
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-1 pb-1">
                      {searchSuggestions.matchedRubriques.map((rub) => {
                        const RIcon = rub.icon;
                        return (
                          <button
                            key={rub.id}
                            type="button"
                            onClick={() => {
                              setHubSearchQuery('');
                              handleOpenRubrique(rub.id);
                            }}
                            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#181825] hover:bg-[#313244] border border-[#313244] hover:border-[#89b4fa]/50 text-xs font-semibold text-[#cdd6f4] flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <RIcon className="w-3.5 h-3.5 shrink-0" style={{ color: rub.accent }} />
                            <span>{rub.label}</span>
                            <span className="text-[10px] text-[#a6adc8] tabular-nums">
                              ({rub.count})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {searchSuggestions.matchedProjects.length > 0 && (
                  <div className="p-2 space-y-1">
                    <div className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a6adc8]">
                      Projets
                    </div>
                    {searchSuggestions.matchedProjects.map((proj) => (
                      <button
                        key={proj}
                        type="button"
                        onClick={() => {
                          setIsSearchFocused(false);
                          openProject(proj);
                        }}
                        className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl hover:bg-[#232433] flex items-center gap-2.5 text-left text-xs text-[#cdd6f4] cursor-pointer"
                      >
                        <Folder className="w-4 h-4 text-[#fbbf24] shrink-0" />
                        <span className="font-semibold truncate flex-1">{proj}</span>
                        <span className="text-[10px] text-[#a6adc8] shrink-0 truncate max-w-[120px]">
                          {formatFolderDisplay(library[proj]?.folderPath || 'Racine')}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {searchSuggestions.matchedFiles.length > 0 && (
                  <div className="p-2 space-y-1">
                    <div className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a6adc8]">
                      Contenus présents
                    </div>
                    {searchSuggestions.matchedFiles.map((entry) => (
                      <button
                        key={entry.uid}
                        type="button"
                        onClick={() => {
                          setIsSearchFocused(false);
                          setSelectedFlatFile(entry);
                        }}
                        className="w-full min-h-[42px] px-2.5 py-1.5 rounded-xl hover:bg-[#232433] flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[#cdd6f4] truncate">
                            {entry.name}
                          </div>
                          <div className="text-[10px] text-[#a6adc8] truncate">
                            {entry.pathLabel}
                          </div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-[#6c7086] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
        </div>
      )}

      {/* En-tête de retour lorsque l'on est dans une rubrique ouverte ou en recherche */}
      {projectNames.length > 0 && !showRubriquesHomeGrid && (
        <div className="flex items-center justify-between gap-2 bg-[#1e1e2e] border border-[#313244] rounded-2xl p-2">
          <button
            type="button"
            onClick={handleBackToRubriques}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#89b4fa]" />
            <span>Rubriques</span>
          </button>

          <div className="flex items-center gap-2 min-w-0 flex-1 justify-end pr-2">
            {activeRubriqueMeta ? (
              <>
                <activeRubriqueMeta.icon
                  className="w-4 h-4 shrink-0"
                  style={{ color: activeRubriqueMeta.accent }}
                />
                <span className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                  {activeRubriqueMeta.label}
                </span>
              </>
            ) : (
              <span className="text-xs sm:text-sm font-bold text-[#cdd6f4] truncate">
                Résultats de recherche
              </span>
            )}
            <span className="text-[11px] text-[#a6adc8] tabular-nums shrink-0">
              ({activeRubrique === 'projects' ? filteredHubProjects.length : filteredFlatFiles.length})
            </span>
          </div>
        </div>
      )}

      {/* Grille des rubriques (style Accueil) OU Liste des fichiers / Projets */}
      {projectNames.length === 0 ? (
        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-8 text-center space-y-2">
          <Folder className="w-8 h-8 text-[#6c7086] mx-auto" />
          <p className="text-sm font-medium text-[#cdd6f4]">Aucun projet enregistré</p>
          <p className="text-xs text-[#a6adc8]">
            Ouvrez « Gérer &amp; Dossiers » ci-dessus pour créer votre premier projet.
          </p>
        </div>
      ) : showRubriquesHomeGrid ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {rubriqueTiles.map((rub) => {
            const Icon = rub.icon;
            const isEmpty = rub.count === 0;
            return (
              <button
                key={rub.id}
                type="button"
                onClick={() => handleOpenRubrique(rub.id)}
                className={`group text-left p-3.5 sm:p-4 rounded-2xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 active:scale-[0.98] transition-all flex flex-col justify-between min-h-[104px] sm:min-h-[112px] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#89b4fa] ${
                  isEmpty ? 'opacity-65 hover:opacity-100' : ''
                }`}
              >
                <div className="flex items-start justify-between w-full gap-2">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${rub.accent}1a`,
                      color: rub.accent,
                    }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#6c7086] group-hover:text-[#cdd6f4] transition-colors shrink-0 mt-1" />
                </div>

                <div className="mt-2.5 min-w-0">
                  <div className="text-sm font-semibold text-[#cdd6f4] truncate">{rub.label}</div>
                  <div className="text-[11px] text-[#a6adc8] tabular-nums truncate mt-0.5">
                    {rub.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : showFlatFilesView ? (
        filteredFlatFiles.length === 0 ? (
          <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-8 text-center space-y-3">
            <Search className="w-8 h-8 text-[#6c7086] mx-auto" />
            <p className="text-sm font-medium text-[#cdd6f4]">Aucun fichier trouvé</p>
            <p className="text-xs text-[#a6adc8]">
              Essayez un autre mot-clé ou revenez aux rubriques.
            </p>
            <button
              type="button"
              onClick={handleBackToRubriques}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-xs font-semibold cursor-pointer"
            >
              Retour aux rubriques
            </button>
          </div>
        ) : (
          <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#313244] flex items-center justify-between gap-2 bg-[#181825]/60">
              <span className="text-xs font-semibold text-[#cdd6f4] tabular-nums">
                {filteredFlatFiles.length} fichier{filteredFlatFiles.length > 1 ? 's' : ''}
              </span>
              <span className="text-[11px] text-[#a6adc8]">
                Touchez un fichier pour les options
              </span>
            </div>

            <div className="divide-y divide-[#313244]">
              {filteredFlatFiles.map((entry) => {
                const subMeta = getSubCategoryMeta(entry.subCat);
                const shortDate = formatShortDate(entry.createdAt);
                const isRhythm =
                  entry.kind === 'audio' &&
                  (entry.name.includes('[Rythme]') || entry.subCat === 'musique');

                return (
                  <button
                    key={entry.uid}
                    type="button"
                    onClick={() => setSelectedFlatFile(entry)}
                    className="w-full min-h-[60px] px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-[#232433] active:bg-[#2a2b3c] transition-colors cursor-pointer group"
                  >
                    {entry.kind === 'image' ? (
                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-black/50 shrink-0 border border-[#313244]">
                        <ResolvedImage
                          src={entry.item.thumbnail || entry.item.data}
                          alt={entry.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          entry.kind === 'audio'
                            ? isRhythm
                              ? 'bg-[#fbbf24]/15 text-[#fbbf24]'
                              : 'bg-[#89b4fa]/15 text-[#89b4fa]'
                            : entry.kind === 'video'
                              ? 'bg-[#f38ba8]/15 text-[#f38ba8]'
                              : entry.kind === 'srt'
                                ? 'bg-[#74c7ec]/15 text-[#74c7ec]'
                                : 'bg-[#cba6f7]/15 text-[#cba6f7]'
                        }`}
                      >
                        {entry.kind === 'audio' ? (
                          isRhythm ? <Disc className="w-5 h-5" /> : <Music className="w-5 h-5" />
                        ) : entry.kind === 'video' ? (
                          <Film className="w-5 h-5" />
                        ) : entry.kind === 'srt' ? (
                          <Subtitles className="w-5 h-5" />
                        ) : (
                          <FileText className="w-5 h-5" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-[#cdd6f4] group-hover:text-[#89b4fa] truncate transition-colors">
                          {entry.name}
                        </span>
                        <span
                          className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${subMeta.badgeClass}`}
                        >
                          {entry.kind === 'srt' ? 'SRT' : subMeta.shortLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#a6adc8] mt-0.5 min-w-0">
                        <Folder className="w-3 h-3 text-[#fbbf24]/85 shrink-0" />
                        <span className="truncate">{entry.pathLabel}</span>
                        {shortDate && (
                          <span className="shrink-0 text-[#6c7086]">· {shortDate}</span>
                        )}
                      </div>
                    </div>

                    <div className="w-9 h-9 rounded-xl bg-[#181825] border border-[#313244] group-hover:border-[#89b4fa]/50 flex items-center justify-center text-[#a6adc8] group-hover:text-[#cdd6f4] shrink-0 transition-colors">
                      <MoreHorizontal className="w-4 h-4" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )
      ) : filteredHubProjects.length === 0 ? (
        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-8 text-center space-y-3">
          <Search className="w-8 h-8 text-[#6c7086] mx-auto" />
          <p className="text-sm font-medium text-[#cdd6f4]">Aucun résultat trouvé</p>
          <p className="text-xs text-[#a6adc8]">
            Essayez un autre mot-clé ou réinitialisez le filtre de catégorie.
          </p>
          <button
            type="button"
            onClick={() => {
              setHubSearchQuery('');
              setSubCategoryFilter('all');
              setIsSrtQuickFilter(false);
              handleSelectHubCategory('all');
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-xs font-semibold cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredHubProjects.map(({ proj, pData, matchCount }) => {
            const audioCount = pData.audios.length;
            const textCount = pData.texts.length;
            const imageCount = pData.images?.length || 0;
            const videoCount = pData.videos?.length || 0;

            return (
              <div
                key={proj}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', proj);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                className="group text-left p-4 rounded-2xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 active:scale-[0.98] transition-all flex items-center justify-between gap-3 min-h-[84px] cursor-grab active:cursor-grabbing"
              >
                <button
                  type="button"
                  onClick={() => openProject(proj)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#89b4fa]/15 text-[#89b4fa] flex items-center justify-center shrink-0">
                    <Folder className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-sm font-semibold text-[#cdd6f4] truncate">{proj}</div>
                      <span className="shrink-0 text-[11px] text-[#fbbf24]/90 truncate max-w-[160px]">
                        {formatFolderDisplay(pData.folderPath || 'Racine')}
                      </span>
                    </div>
                    <div className="text-xs text-[#a6adc8] tabular-nums truncate mt-0.5">
                      {audioCount} audio{audioCount > 1 ? 's' : ''} · {textCount} script
                      {textCount > 1 ? 's' : ''} · {imageCount} photo{imageCount > 1 ? 's' : ''} · {videoCount} vidéo{videoCount > 1 ? 's' : ''}
                    </div>
                    {(hubSearchQuery.trim() || subCategoryFilter !== 'all') && matchCount > 0 && (
                      <div className="text-[11px] text-[#a6e3a1] font-medium tabular-nums mt-0.5">
                        {matchCount} correspondance{matchCount > 1 ? 's' : ''}
                      </div>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <select
                    value={normalizeFolderPath(pData.folderPath || 'Racine')}
                    onChange={(e) => {
                      onMoveProjectToFolder?.(proj, e.target.value);
                    }}
                    className="text-[10px] max-w-[115px] bg-[#181825] text-[#a6adc8] border border-[#313244] rounded-lg px-2 py-1 focus:outline-none cursor-pointer"
                    title="Déplacer vers un dossier"
                  >
                    {allNormalizedFolders.map((f) => (
                      <option key={f} value={f}>
                        {formatFolderDisplay(f)}
                      </option>
                    ))}
                  </select>
                  <ChevronRight className="w-4 h-4 text-[#6c7086] group-hover:text-[#cdd6f4] transition-colors shrink-0" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Création de Dossier / Sous-dossier */}
      {showCreateFolderModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowCreateFolderModal(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#cdd6f4]">
                {folderModalMode === 'subfolder' ? 'Créer un sous-dossier' : 'Nouveau dossier'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateFolderModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#a6adc8]">
                Dossier parent
              </label>
              <select
                value={folderModalParent}
                onChange={(e) => setFolderModalParent(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#181825] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-xs text-[#cdd6f4]"
              >
                {allNormalizedFolders.map((f) => (
                  <option key={f} value={f}>
                    {f === 'Racine' ? 'Racine (niveau principal)' : formatFolderDisplay(f)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#a6adc8]">
                Nom du {folderModalMode === 'subfolder' ? 'sous-dossier' : 'dossier'}
              </label>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={
                  folderModalMode === 'subfolder'
                    ? 'Ex: 2026 ou 2026 > Janvier'
                    : 'Ex: Slam ou Slam > 2026 > Janvier'
                }
                autoFocus
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#181825] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-sm text-[#cdd6f4]"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const trimmed = newFolderName.trim();
                    if (trimmed && onCreateFolder) {
                      onCreateFolder(trimmed, folderModalParent);
                      setNewFolderName('');
                      setShowCreateFolderModal(false);
                    }
                  }
                }}
              />
            </div>

            {newFolderName.trim() && (
              <div className="px-3 py-2 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#a6adc8]">
                Chemin complet :{' '}
                <strong className="text-[#fbbf24]">
                  {formatFolderDisplay(
                    folderModalParent && folderModalParent !== 'Racine'
                      ? `${folderModalParent}/${newFolderName.trim()}`
                      : newFolderName.trim()
                  )}
                </strong>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const trimmed = newFolderName.trim();
                if (trimmed && onCreateFolder) {
                  onCreateFolder(trimmed, folderModalParent);
                  setNewFolderName('');
                  setShowCreateFolderModal(false);
                }
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-sm cursor-pointer transition-colors"
            >
              {folderModalMode === 'subfolder' ? 'Créer le sous-dossier' : 'Créer le dossier'}
            </button>
          </div>
        </div>
      )}

      {/* Tiroir Création de projet */}
      {showCreateSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowCreateSheet(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#cdd6f4]">Nouveau projet</h3>
              <button
                type="button"
                onClick={() => setShowCreateSheet(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={newProjectName}
              onChange={(e) => onNewProjectNameChange(e.target.value)}
              placeholder="Nom du projet..."
              autoFocus
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#181825] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-sm text-[#cdd6f4]"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const trimmed = newProjectName.trim();
                  onCreateProject();
                  if (trimmed) setShowCreateSheet(false);
                }
              }}
            />

            <button
              type="button"
              onClick={() => {
                const trimmed = newProjectName.trim();
                onCreateProject();
                if (trimmed) setShowCreateSheet(false);
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-sm cursor-pointer transition-colors"
            >
              Créer le projet
            </button>
          </div>
        </div>
      )}

      {/* Tiroir Sauvegarde / Import JSON */}
      {showBackupSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowBackupSheet(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#cdd6f4]">Sauvegarde & Import</h3>
              <button
                type="button"
                onClick={() => setShowBackupSheet(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowBackupSheet(false);
                onExportAllDatabaseJson();
              }}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#a6e3a1]/60 flex items-center gap-3 text-sm font-medium text-[#a6e3a1] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exporter toute la base (JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#fab387]/60 flex items-center gap-3 text-sm font-medium text-[#fab387] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Importer un projet (.json)</span>
            </button>
          </div>
        </div>
      )}

      {/* Tiroir Options d'un fichier (Lire, Partager, Télécharger, Ouvrir dans) */}
      {selectedFlatFile && (() => {
        const file = selectedFlatFile;
        const projData = library[file.projectName];
        const subMeta = getSubCategoryMeta(file.subCat);
        const isRhythm =
          file.kind === 'audio' && (file.name.includes('[Rythme]') || file.subCat === 'musique');
        const excerpt =
          file.kind === 'text' || file.kind === 'srt'
            ? (
                file.item.content.includes('----------------------------------------\n\n')
                  ? file.item.content.split('----------------------------------------\n\n')[1]
                  : file.item.content
              )
                .trim()
                .slice(0, 140)
            : '';

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setSelectedFlatFile(null)}
          >
            <div
              className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />

              {/* En-tête fichier + chemin */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      file.kind === 'audio'
                        ? isRhythm
                          ? 'bg-[#fbbf24]/15 text-[#fbbf24]'
                          : 'bg-[#89b4fa]/15 text-[#89b4fa]'
                        : file.kind === 'video'
                          ? 'bg-[#f38ba8]/15 text-[#f38ba8]'
                          : file.kind === 'srt'
                            ? 'bg-[#74c7ec]/15 text-[#74c7ec]'
                            : file.kind === 'image'
                              ? 'bg-[#fab387]/15 text-[#fab387]'
                              : 'bg-[#cba6f7]/15 text-[#cba6f7]'
                    }`}
                  >
                    {file.kind === 'audio' ? (
                      isRhythm ? <Disc className="w-5 h-5" /> : <Music className="w-5 h-5" />
                    ) : file.kind === 'video' ? (
                      <Film className="w-5 h-5" />
                    ) : file.kind === 'srt' ? (
                      <Subtitles className="w-5 h-5" />
                    ) : file.kind === 'image' ? (
                      <ImageIcon className="w-5 h-5" />
                    ) : (
                      <FileText className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-[#cdd6f4] break-words leading-snug">
                      {file.name}
                    </h3>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1">
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${subMeta.badgeClass}`}
                      >
                        {file.kind === 'srt' ? 'SRT' : subMeta.shortLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#a6adc8] min-w-0">
                        <Folder className="w-3 h-3 text-[#fbbf24]/85 shrink-0" />
                        <span className="truncate">{file.pathLabel}</span>
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFlatFile(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer shrink-0"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {excerpt && (
                <div className="px-3 py-2 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#a6adc8] italic line-clamp-3">
                  {excerpt}
                </div>
              )}

              {/* 1. Action principale : Lire / Aperçu */}
              <div className="space-y-2">
                {file.kind === 'audio' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      void onPlayAudio(file.item.data);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Lire / Écouter</span>
                  </button>
                )}

                {file.kind === 'video' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      onWatchVideo(file.item.data, file.name);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Lire en format 9:16</span>
                  </button>
                )}

                {(file.kind === 'text' || file.kind === 'srt') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      setPreviewFlatText(file);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{file.kind === 'srt' ? 'Lire les sous-titres' : 'Lire le texte'}</span>
                  </button>
                )}

                {file.kind === 'image' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      setPreviewFlatImage({ item: file.item, projectName: file.projectName });
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#89b4fa] text-[#11111b] flex items-center gap-3 text-sm font-bold cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Afficher en grand</span>
                  </button>
                )}
              </div>

              {/* 2. Ouvrir dans (rubriques compatibles) */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8]">
                  Ouvrir dans
                </div>

                {file.kind === 'audio' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFlatFile(null);
                        onUseAudioAsBackingTrack(file.item.data, file.name);
                      }}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#fab387]/35 hover:border-[#fab387] flex items-center gap-3 text-sm font-medium text-[#fab387] cursor-pointer"
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>Studio Vocal (Fond sonore)</span>
                    </button>

                    {onOpenProjectVideoStudio && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFlatFile(null);
                          onOpenProjectVideoStudio({
                            projectName: file.projectName,
                            videoItem: projData?.videos?.[0] || null,
                            audioItem: file.item,
                            focusSection: 'voiceover',
                          });
                        }}
                        className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#a6e3a1]/35 hover:border-[#a6e3a1] flex items-center gap-3 text-sm font-medium text-[#a6e3a1] cursor-pointer"
                      >
                        <Film className="w-4 h-4 shrink-0" />
                        <span>Studio Vidéo (Voix off / Mixage)</span>
                      </button>
                    )}

                    {isRhythm && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFlatFile(null);
                          onEditRhythm(file.name);
                        }}
                        className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#fbbf24]/35 hover:border-[#fbbf24] flex items-center gap-3 text-sm font-medium text-[#fbbf24] cursor-pointer"
                      >
                        <Sliders className="w-4 h-4 shrink-0" />
                        <span>Atelier de Rythmes</span>
                      </button>
                    )}
                  </>
                )}

                {file.kind === 'video' && onOpenProjectVideoStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      onOpenProjectVideoStudio({
                        projectName: file.projectName,
                        videoItem: file.item,
                        textItem: projData?.texts?.[0] || null,
                        focusSection: 'subtitles',
                      });
                    }}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#f9e2af]/40 hover:border-[#f9e2af] flex items-center gap-3 text-sm font-medium text-[#f9e2af] cursor-pointer"
                  >
                    <Sliders className="w-4 h-4 shrink-0" />
                    <span>Studio Vidéo (Voix off &amp; Sous-titres)</span>
                  </button>
                )}

                {(file.kind === 'text' || file.kind === 'srt') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFlatFile(null);
                        onUseScriptInStudio(file.item.content);
                      }}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#89b4fa]/35 hover:border-[#89b4fa] flex items-center gap-3 text-sm font-medium text-[#89b4fa] cursor-pointer"
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>Studio Vocal</span>
                    </button>

                    {onOpenProjectVideoStudio && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFlatFile(null);
                          onOpenProjectVideoStudio({
                            projectName: file.projectName,
                            videoItem: projData?.videos?.[0] || null,
                            textItem: file.item,
                            focusSection: 'subtitles',
                          });
                        }}
                        className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#cba6f7]/35 hover:border-[#cba6f7] flex items-center gap-3 text-sm font-medium text-[#cba6f7] cursor-pointer"
                      >
                        <Subtitles className="w-4 h-4 shrink-0" />
                        <span>
                          {file.kind === 'srt'
                            ? 'Studio Vidéo (Sous-titres)'
                            : 'Studio Vidéo (Sous-titres & Voix off)'}
                        </span>
                      </button>
                    )}
                  </>
                )}

                {file.kind === 'image' && onOpenProjectVideoStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      onOpenProjectVideoStudio({
                        projectName: file.projectName,
                        videoItem: projData?.videos?.[0] || null,
                        focusSection: 'voiceover',
                      });
                    }}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#fab387]/35 hover:border-[#fab387] flex items-center gap-3 text-sm font-medium text-[#fab387] cursor-pointer"
                  >
                    <Film className="w-4 h-4 shrink-0" />
                    <span>Studio Vidéo du projet</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const targetProj = file.projectName;
                    setSelectedFlatFile(null);
                    openProject(targetProj);
                  }}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/50 flex items-center gap-3 text-sm font-medium text-[#cdd6f4] cursor-pointer"
                >
                  <Folder className="w-4 h-4 text-[#fbbf24] shrink-0" />
                  <span className="truncate">Ouvrir le projet « {file.projectName} »</span>
                </button>
              </div>

              {/* 3. Partager & Exporter */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8]">
                  Partager &amp; Exporter
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      if (file.kind === 'audio') {
                        void onShareAudio(file.item.data, file.name);
                      } else if (file.kind === 'text' || file.kind === 'srt') {
                        void onShareText(file.item.content, file.name);
                      } else if (file.kind === 'video') {
                        void shareMediaSource(file.item.data, file.name, 'mp4', 'video/mp4');
                      } else if (file.kind === 'image') {
                        void shareMediaSource(file.item.data, file.name, 'png', 'image/png');
                      }
                    }}
                    className="min-h-[46px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#f9e2af]/60 flex items-center justify-center gap-2 text-xs font-semibold text-[#f9e2af] cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Partager</span>
                  </button>

                  {file.kind === 'audio' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFlatFile(null);
                        openAudioExportDialog(file.item, file.projectName);
                      }}
                      className="min-h-[46px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#a6e3a1]/60 flex items-center justify-center gap-2 text-xs font-semibold text-[#a6e3a1] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Exporter</span>
                    </button>
                  )}

                  {file.kind === 'video' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFlatFile(null);
                        void triggerUrlSourceDownload(file.item.data, `${file.name || 'video'}.mp4`);
                      }}
                      className="min-h-[46px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#a6e3a1]/60 flex items-center justify-center gap-2 text-xs font-semibold text-[#a6e3a1] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Télécharger</span>
                    </button>
                  )}

                  {file.kind === 'image' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFlatFile(null);
                        if (onSaveImageToGallery) {
                          void onSaveImageToGallery(file.item.data, file.name, file.projectName);
                        } else {
                          void saveImageToPhoneGallery(file.item.data, file.name, file.projectName);
                        }
                      }}
                      className="min-h-[46px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#a6e3a1]/60 flex items-center justify-center gap-2 text-xs font-semibold text-[#a6e3a1] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Galerie</span>
                    </button>
                  )}

                  {(file.kind === 'text' || file.kind === 'srt') && (
                    <button
                      type="button"
                      onClick={() => {
                        void onCopyScript(file.item.content, file.item.id);
                        setSelectedFlatFile(null);
                      }}
                      className="min-h-[46px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/60 flex items-center justify-center gap-2 text-xs font-semibold text-[#89b4fa] cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copier</span>
                    </button>
                  )}
                </div>

                {(file.kind === 'text' || file.kind === 'srt') && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([file.item.content], {
                          type: 'text/plain;charset=utf-8',
                        });
                        void triggerSafeDownload(blob, `${file.name}.txt`);
                        setSelectedFlatFile(null);
                      }}
                      className="min-h-[44px] px-2 rounded-xl bg-[#181825] border border-[#313244] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#89b4fa] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>TXT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (file.kind === 'srt' && SRT_TIMESTAMP_RE.test(file.item.content)) {
                          const blob = new Blob([file.item.content], {
                            type: 'application/x-subrip;charset=utf-8',
                          });
                          const outName = /\.srt$/i.test(file.name) ? file.name : `${file.name}.srt`;
                          void triggerSafeDownload(blob, outName);
                        } else {
                          onDownloadTextSrt(file.item.content, file.name, file.projectName);
                        }
                        setSelectedFlatFile(null);
                      }}
                      className="min-h-[44px] px-2 rounded-xl bg-[#181825] border border-[#313244] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#fab387] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>SRT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void exportTextsToStructuredPdf({
                          documentTitle: file.name,
                          items: [
                            {
                              id: file.item.id,
                              title: file.name,
                              content: file.item.content,
                              projectName: file.projectName,
                              typeLabel: file.kind === 'srt' ? 'Sous-titres SRT' : undefined,
                              createdAt: file.item.createdAt,
                            },
                          ],
                          includeToc: false,
                        });
                        setSelectedFlatFile(null);
                      }}
                      className="min-h-[44px] px-2 rounded-xl bg-[#f59e0b]/15 border border-[#f59e0b]/40 flex items-center justify-center gap-1.5 text-xs font-bold text-[#fbbf24] cursor-pointer"
                    >
                      <FileDown className="w-4 h-4" />
                      <span>PDF</span>
                    </button>
                  </div>
                )}

                {(file.kind === 'text' || file.kind === 'srt') && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTeleprompterTarget({
                          projectName: file.projectName,
                          title: file.name,
                          content: file.item.content,
                        });
                        setSelectedFlatFile(null);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#f59e0b]/60 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#fbbf24] cursor-pointer"
                    >
                      <Tv className="w-4 h-4" />
                      <span>Mode Scène</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVersionHistoryTarget({
                          projectName: file.projectName,
                          textId: file.item.id,
                          title: file.name,
                          content: file.item.content,
                        });
                        setSelectedFlatFile(null);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#cba6f7]/60 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#cba6f7] cursor-pointer"
                    >
                      <History className="w-4 h-4" />
                      <span>Versions</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 4. Gestion */}
              <div className="pt-2 border-t border-[#313244] flex items-center gap-2">
                {(file.kind === 'audio' ||
                  file.kind === 'text' ||
                  file.kind === 'srt' ||
                  (file.kind === 'image' && onRenameImage)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      if (file.kind === 'audio') {
                        onRenameAudio(file.projectName, file.idx);
                      } else if (file.kind === 'text' || file.kind === 'srt') {
                        onRenameText(file.projectName, file.idx);
                      } else if (file.kind === 'image' && onRenameImage) {
                        onRenameImage(file.projectName, file.idx);
                      }
                    }}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#89b4fa]/50 flex items-center justify-center gap-2 text-xs font-semibold text-[#cdd6f4] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#89b4fa]" />
                    <span>Renommer</span>
                  </button>
                )}

                {(file.kind !== 'image' || onDeleteImage) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFlatFile(null);
                      if (file.kind === 'audio') {
                        onDeleteAudio(file.projectName, file.idx);
                      } else if (file.kind === 'text' || file.kind === 'srt') {
                        onDeleteText(file.projectName, file.idx);
                      } else if (file.kind === 'video') {
                        onDeleteVideo(file.projectName, file.idx);
                      } else if (file.kind === 'image' && onDeleteImage) {
                        onDeleteImage(file.projectName, file.idx);
                      }
                    }}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 flex items-center justify-center gap-2 text-xs font-semibold text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Aperçu complet Texte / SRT depuis la liste plate */}
      {previewFlatText && (previewFlatText.kind === 'text' || previewFlatText.kind === 'srt') && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setPreviewFlatText(null)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-[#1e1e2e] border border-[#313244] p-5 gap-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate">
                  {previewFlatText.name}
                </h3>
                <p className="text-[11px] text-[#a6adc8] truncate">{previewFlatText.pathLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFlatText(null)}
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="flex-1 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[#181825] border border-[#313244] p-3.5 text-xs text-[#cdd6f4] font-sans leading-relaxed">
              {previewFlatText.item.content}
            </pre>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const content = previewFlatText.item.content;
                  setPreviewFlatText(null);
                  onUseScriptInStudio(content);
                }}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#89b4fa] text-[#11111b] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>Studio Vocal</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void onCopyScript(previewFlatText.item.content, previewFlatText.item.id);
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>Copier</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void onShareText(previewFlatText.item.content, previewFlatText.name);
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#f9e2af] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Partager</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Aperçu Photo Plein Écran depuis la liste plate */}
      {previewFlatImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
          onClick={() => setPreviewFlatImage(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#1e1e2e] border border-[#313244] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#cdd6f4] truncate">
                {previewFlatImage.item.name}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewFlatImage(null)}
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-full max-h-[65vh] rounded-xl overflow-hidden bg-black flex items-center justify-center">
              <ResolvedImage
                src={previewFlatImage.item.data}
                alt={previewFlatImage.item.name}
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (onSaveImageToGallery) {
                    void onSaveImageToGallery(
                      previewFlatImage.item.data,
                      previewFlatImage.item.name,
                      previewFlatImage.projectName
                    );
                  } else {
                    void saveImageToPhoneGallery(
                      previewFlatImage.item.data,
                      previewFlatImage.item.name,
                      previewFlatImage.projectName
                    );
                  }
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#a6e3a1] text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Enregistrer dans la Galerie</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewFlatImage(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#313244] text-[#cdd6f4] font-semibold text-xs cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      <LibraryExportModal
        target={exportDialogTarget}
        onClose={() => setExportDialogTarget(null)}
        onExportSingleAudio={handleExportSingleAudioFromDialog}
      />

      <CameraCaptureModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        projectNames={projectNames}
        defaultProjectName={selectedProject || effectiveManagedProject || projectNames[0]}
        onSaveToProject={(payload) => {
          onSaveCameraCapture?.(payload);
        }}
      />

      <PdfExportPickerModal
        isOpen={showPdfPickerModal}
        onClose={() => setShowPdfPickerModal(false)}
        initialProjectFilter={pdfPickerInitialProject}
        availableItems={allFlatFiles
          .filter((f): f is Extract<FlatLibraryItem, { kind: 'text' | 'srt' }> => f.kind === 'text' || f.kind === 'srt')
          .map((f): PdfTextDocumentItem => ({
            id: f.item.id,
            title: f.name,
            content: f.item.content,
            projectName: f.projectName,
            typeLabel: f.kind === 'srt' ? 'Sous-titres SRT' : undefined,
            createdAt: f.item.createdAt,
          }))}
      />

      <QuickVoiceMemoModal
        isOpen={showQuickMemoModal}
        onClose={() => setShowQuickMemoModal(false)}
        projectNames={projectNames}
        onSaveMemo={(payload) => {
          onSaveQuickMemo?.(payload);
        }}
      />

      <LexiconNotebookModal
        isOpen={showLexiconModal}
        onClose={() => setShowLexiconModal(false)}
      />

      <TeleprompterModal
        isOpen={Boolean(teleprompterTarget)}
        onClose={() => setTeleprompterTarget(null)}
        title={teleprompterTarget?.title || ''}
        content={teleprompterTarget?.content || ''}
        projectName={teleprompterTarget?.projectName || projectNames[0] || 'Idées'}
        onSaveRecording={onSaveTeleprompterRecording}
      />

      <TextVersionHistoryModal
        isOpen={Boolean(versionHistoryTarget)}
        onClose={() => setVersionHistoryTarget(null)}
        projectName={versionHistoryTarget?.projectName || ''}
        textId={versionHistoryTarget?.textId || ''}
        currentTitle={versionHistoryTarget?.title || ''}
        currentContent={versionHistoryTarget?.content || ''}
        onRestoreContent={(newContent, newTitle) => {
          if (versionHistoryTarget && onUpdateTextContent) {
            onUpdateTextContent(
              versionHistoryTarget.projectName,
              versionHistoryTarget.textId,
              newContent,
              newTitle
            );
          }
        }}
      />
    </div>
  );
};
