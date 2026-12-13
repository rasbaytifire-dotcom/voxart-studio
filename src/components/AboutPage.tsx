import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Compass,
  Edit3,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import studioLogo from '../assets/images/voxart_logo_1791875178885.jpg';
import { APP_VERSION } from './UpdateManager';
import { AppRouteId } from '../types/navigation';
import { cleanTextForSpeech } from '../utils/textCleaner';
import {
  ARTIST_PROFILE,
  ARTISTIC_VISION,
  ArtworkCategory,
  DEFAULT_WRITINGS,
  fetchPortfolioFromCloud,
  loadLocalArtworks,
  loadLocalCustomWritings,
  PortfolioArtwork,
  PortfolioWriting,
  saveLocalArtworks,
  saveLocalCustomWritings,
  syncPortfolioToCloud,
} from '../data/ridialartPortfolio';

export type AboutSubRouteId =
  | 'about'
  | 'about_vision'
  | 'about_artist'
  | 'about_gallery'
  | 'about_writings';

interface AboutPageProps {
  activeRoute: AboutSubRouteId;
  onNavigate: (route: AppRouteId) => void;
  onBackHome: () => void;
  onSynthesizeAudio?: (text: string) => Promise<string | null>;
  onListenWriting?: (content: string, title: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const compressArtworkPhoto = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture impossible.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide.'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponible.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
};

export const AboutPage: React.FC<AboutPageProps> = ({
  activeRoute,
  onNavigate,
  onBackHome,
  onSynthesizeAudio,
  onNotify,
}) => {
  const [liveVersion, setLiveVersion] = useState<string>(APP_VERSION);
  const [listeningTitle, setListeningTitle] = useState<string | null>(null);
  const [listeningAudioUrl, setListeningAudioUrl] = useState<string | null>(null);
  const [listeningMode, setListeningMode] = useState<'idle' | 'loading' | 'audio' | 'speech'>('idle');
  const inlineAudioRef = useRef<HTMLAudioElement | null>(null);
  const listeningAudioUrlRef = useRef<string | null>(null);
  const listeningRequestIdRef = useRef(0);
  const [artworks, setArtworks] = useState<PortfolioArtwork[]>(() => loadLocalArtworks());
  const [customWritings, setCustomWritings] = useState<PortfolioWriting[]>(() =>
    loadLocalCustomWritings()
  );

  // États Galerie
  const [galleryFilter, setGalleryFilter] = useState<'all' | ArtworkCategory>('all');
  const [selectedArtwork, setSelectedArtwork] = useState<PortfolioArtwork | null>(null);
  const [showAddArtworkModal, setShowAddArtworkModal] = useState(false);
  const [editingArtworkId, setEditingArtworkId] = useState<string | null>(null);
  const [artTitle, setArtTitle] = useState('');
  const [artYear, setArtYear] = useState(String(new Date().getFullYear()));
  const [artCategory, setArtCategory] = useState<ArtworkCategory>('visuel');
  const [artTechnique, setArtTechnique] = useState('');
  const [artDimensions, setArtDimensions] = useState('');
  const [artInstrument, setArtInstrument] = useState('');
  const [artDesc, setArtDesc] = useState('');
  const [artImageUrl, setArtImageUrl] = useState('');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // États Écrits & Blog
  const [selectedWriting, setSelectedWriting] = useState<PortfolioWriting | null>(null);
  const [showAddWritingModal, setShowAddWritingModal] = useState(false);
  const [writingTitle, setWritingTitle] = useState('');
  const [writingTheme, setWritingTheme] = useState('Réflexion · Atelier RidiaLArt-Vision');
  const [writingContent, setWritingContent] = useState('');

  useEffect(() => {
    fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.version) setLiveVersion(data.version);
      })
      .catch(() => {});

    fetchPortfolioFromCloud().then((cloud) => {
      if (!cloud) return;
      if (cloud.artworks && cloud.artworks.length > 0 && loadLocalArtworks().length === 0) {
        setArtworks(cloud.artworks);
        saveLocalArtworks(cloud.artworks);
      }
      if (
        cloud.customWritings &&
        cloud.customWritings.length > 0 &&
        loadLocalCustomWritings().length === 0
      ) {
        setCustomWritings(cloud.customWritings);
        saveLocalCustomWritings(cloud.customWritings);
      }
    });
  }, []);

  const stopInlineListening = () => {
    listeningRequestIdRef.current += 1;
    if (inlineAudioRef.current) {
      inlineAudioRef.current.pause();
      inlineAudioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (listeningAudioUrlRef.current && listeningAudioUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(listeningAudioUrlRef.current);
    }
    listeningAudioUrlRef.current = null;
    setListeningAudioUrl(null);
    setListeningTitle(null);
    setListeningMode('idle');
  };

  useEffect(() => {
    return () => {
      listeningRequestIdRef.current += 1;
      if (inlineAudioRef.current) {
        inlineAudioRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (listeningAudioUrlRef.current && listeningAudioUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(listeningAudioUrlRef.current);
      }
    };
  }, []);

  const handleToggleInlineListen = async (rawContent: string, title: string) => {
    if (listeningMode !== 'idle' && listeningTitle === title) {
      stopInlineListening();
      return;
    }

    stopInlineListening();
    const requestId = ++listeningRequestIdRef.current;
    const textToSpeak = cleanTextForSpeech(rawContent);
    if (!textToSpeak) {
      onNotify?.('Aucun texte lisible à écouter.', 'info');
      return;
    }

    setListeningTitle(title);
    setListeningMode('loading');

    try {
      if (onSynthesizeAudio) {
        const audioUrl = await onSynthesizeAudio(textToSpeak);
        if (requestId !== listeningRequestIdRef.current) {
          if (audioUrl && audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
          return;
        }
        if (audioUrl) {
          listeningAudioUrlRef.current = audioUrl;
          setListeningAudioUrl(audioUrl);
          setListeningMode('audio');
          return;
        }
      }
    } catch {
      // Fallback to browser speechSynthesis below
    }

    if (requestId !== listeningRequestIdRef.current) return;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(textToSpeak);
        utterance.lang = 'fr-FR';
        utterance.rate = 1.0;
        const voices = window.speechSynthesis.getVoices();
        const frVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fr'));
        if (frVoice) utterance.voice = frVoice;
        utterance.onend = () => {
          if (requestId === listeningRequestIdRef.current) {
            setListeningMode('idle');
            setListeningTitle(null);
          }
        };
        utterance.onerror = () => {
          if (requestId === listeningRequestIdRef.current) {
            setListeningMode('idle');
            setListeningTitle(null);
          }
        };
        setListeningMode('speech');
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        // ignore and notify below
      }
    }

    stopInlineListening();
    onNotify?.('Lecture vocale indisponible pour le moment (vérifiez votre connexion).', 'error');
  };

  const renderInlinePlayer = () => {
    if (listeningMode === 'idle') return null;
    return (
      <div className="bg-[#181825] border border-[#89b4fa]/45 rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {listeningMode === 'loading' ? (
              <Loader2 className="w-4 h-4 text-[#89b4fa] animate-spin shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#89b4fa] shrink-0" />
            )}
            <span className="text-xs font-semibold text-[#cdd6f4] truncate">
              {listeningTitle || 'Lecture audio'}
            </span>
          </div>
          <button
            type="button"
            onClick={stopInlineListening}
            className="px-2.5 py-1 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Arrêter</span>
          </button>
        </div>

        {listeningMode === 'loading' && (
          <p className="text-[11px] text-[#a6adc8]">Préparation de la lecture audio...</p>
        )}

        {listeningMode === 'audio' && listeningAudioUrl && (
          <audio
            ref={inlineAudioRef}
            src={listeningAudioUrl}
            controls
            autoPlay
            onEnded={stopInlineListening}
            className="w-full h-9 accent-[#89b4fa]"
          />
        )}

        {listeningMode === 'speech' && (
          <p className="text-[11px] text-[#a6adc8]">Lecture vocale en cours dans cette rubrique.</p>
        )}
      </div>
    );
  };

  const allWritings = useMemo(
    () => [...customWritings, ...DEFAULT_WRITINGS],
    [customWritings]
  );

  const filteredArtworks = useMemo(() => {
    if (galleryFilter === 'all') return artworks;
    return artworks.filter((a) => a.category === galleryFilter);
  }, [artworks, galleryFilter]);

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessingPhoto(true);
    try {
      const compressed = await compressArtworkPhoto(file);
      setArtImageUrl(compressed);
    } catch {
      onNotify?.("Impossible de charger cette photo d'œuvre.", 'error');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const resetArtworkForm = () => {
    setEditingArtworkId(null);
    setArtTitle('');
    setArtYear(String(new Date().getFullYear()));
    setArtCategory('visuel');
    setArtTechnique('');
    setArtDimensions('');
    setArtInstrument('');
    setArtDesc('');
    setArtImageUrl('');
  };

  const handleOpenNewArtwork = () => {
    resetArtworkForm();
    setShowAddArtworkModal(true);
  };

  const handleOpenEditArtwork = (art: PortfolioArtwork) => {
    setEditingArtworkId(art.id);
    setArtTitle(art.title);
    setArtYear(art.year || String(new Date().getFullYear()));
    setArtCategory(art.category);
    setArtTechnique(art.technique || '');
    setArtDimensions(art.dimensions || '');
    setArtInstrument(art.instrumentConcept || '');
    setArtDesc(art.description || '');
    setArtImageUrl(art.imageUrl || '');
    setShowAddArtworkModal(true);
  };

  const handleApplyPortfolioTemplate = () => {
    const tTitle = artTitle.trim() || 'Sans titre';
    const tTech = artTechnique.trim() || 'techniques mixtes';
    const tInst = artInstrument.trim()
      ? ` en dialogue avec les résonances de ${artInstrument.trim()}`
      : '';
    const template = `« ${tTitle} » explore la rencontre entre matière picturale (${tTech}) et vibration rythmique${tInst}.\n\nDémarche : À travers le geste expressif, les contrastes de texture et l'équilibre des formes traduisent une pulsation visuelle vivante inscrite dans le langage de l'Atelier RidiaLArt-Vision.`;
    setArtDesc((prev) => (prev.trim() ? `${prev.trim()}\n\n${template}` : template));
  };

  const handleSaveArtwork = () => {
    const title = artTitle.trim();
    const presentation = artDesc.trim();
    if (!title) {
      onNotify?.("Veuillez saisir le titre de l'œuvre.", 'error');
      return;
    }
    if (!artImageUrl) {
      onNotify?.("Veuillez sélectionner une image pour l'œuvre.", 'error');
      return;
    }
    if (!presentation) {
      onNotify?.("Veuillez rédiger l'écrit qui présente cette œuvre (comme dans un portfolio professionnel).", 'error');
      return;
    }

    if (editingArtworkId) {
      const existing = artworks.find((a) => a.id === editingArtworkId);
      const updatedItem: PortfolioArtwork = {
        id: editingArtworkId,
        title,
        year: artYear.trim() || String(new Date().getFullYear()),
        category: artCategory,
        technique: artTechnique.trim() || 'Techniques mixtes',
        dimensions: artDimensions.trim() || undefined,
        instrumentConcept: artInstrument.trim() || undefined,
        description: presentation,
        imageUrl: artImageUrl,
        createdAt: existing?.createdAt || Date.now(),
      };
      const nextList = artworks.map((a) => (a.id === editingArtworkId ? updatedItem : a));
      setArtworks(nextList);
      saveLocalArtworks(nextList);
      syncPortfolioToCloud(nextList, customWritings);
      if (selectedArtwork?.id === editingArtworkId) {
        setSelectedArtwork(updatedItem);
      }
      resetArtworkForm();
      setShowAddArtworkModal(false);
      onNotify?.(`Œuvre "${title}" et son écrit mis à jour.`, 'success');
      return;
    }

    const nextItem: PortfolioArtwork = {
      id: `art_${Date.now()}`,
      title,
      year: artYear.trim() || String(new Date().getFullYear()),
      category: artCategory,
      technique: artTechnique.trim() || 'Techniques mixtes',
      dimensions: artDimensions.trim() || undefined,
      instrumentConcept: artInstrument.trim() || undefined,
      description: presentation,
      imageUrl: artImageUrl,
      createdAt: Date.now(),
    };

    const nextList = [nextItem, ...artworks];
    setArtworks(nextList);
    saveLocalArtworks(nextList);
    syncPortfolioToCloud(nextList, customWritings);

    resetArtworkForm();
    setShowAddArtworkModal(false);
    onNotify?.(`Œuvre "${title}" ajoutée à la galerie.`, 'success');
  };

  const handleDeleteArtwork = (id: string) => {
    const nextList = artworks.filter((a) => a.id !== id);
    setArtworks(nextList);
    saveLocalArtworks(nextList);
    syncPortfolioToCloud(nextList, customWritings);
    setSelectedArtwork(null);
    onNotify?.('Œuvre retirée de la galerie.', 'info');
  };

  const handleSaveWriting = () => {
    const title = writingTitle.trim();
    const content = writingContent.trim();
    if (!title || !content) {
      onNotify?.('Veuillez renseigner le titre et le texte.', 'error');
      return;
    }
    const nextItem: PortfolioWriting = {
      id: `writing_${Date.now()}`,
      title,
      theme: writingTheme.trim() || 'Atelier RidiaLArt-Vision',
      dateLabel: new Date().toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
      content,
      createdAt: Date.now(),
    };

    const nextList = [nextItem, ...customWritings];
    setCustomWritings(nextList);
    saveLocalCustomWritings(nextList);
    syncPortfolioToCloud(artworks, nextList);

    setWritingTitle('');
    setWritingContent('');
    setShowAddWritingModal(false);
    onNotify?.(`Écrit "${title}" publié.`, 'success');
  };

  const handleDeleteWriting = (id: string) => {
    const nextList = customWritings.filter((w) => w.id !== id);
    setCustomWritings(nextList);
    saveLocalCustomWritings(nextList);
    syncPortfolioToCloud(artworks, nextList);
    setSelectedWriting(null);
    onNotify?.('Écrit supprimé.', 'info');
  };

  // Sous-page 1 : Vision & Démarche Artistique
  if (activeRoute === 'about_vision') {
    return (
      <div className="w-full max-w-2xl mx-auto space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('about')}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
          <span>À propos</span>
        </button>

        {renderInlinePlayer()}

        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <div className="text-xs text-[#89b4fa] font-semibold">
              Atelier RidiaLArt-Vision · Démarche Artistique
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-[#cdd6f4] mt-1">
              {ARTISTIC_VISION.headline}
            </h1>
            <p className="text-xs text-[#a6adc8] mt-1">
              Instruments de résonance : {ARTISTIC_VISION.instruments.join(' · ')}
            </p>
          </div>

          <div className="space-y-3 text-xs sm:text-sm text-[#cdd6f4]/90 leading-relaxed">
            {ARTISTIC_VISION.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </div>

        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#cdd6f4]">Axes de la démarche</h2>
          <div className="divide-y divide-[#313244]">
            {ARTISTIC_VISION.pillars.map((pillar) => (
              <div key={pillar.title} className="py-3 first:pt-1 last:pb-1">
                <div className="text-xs sm:text-sm font-semibold text-[#89b4fa]">
                  {pillar.title}
                </div>
                <p className="text-xs text-[#a6adc8] leading-relaxed mt-0.5">{pillar.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Sous-page 2 : L'Artiste Concepteur (Biographie & Parcours)
  if (activeRoute === 'about_artist') {
    return (
      <div className="w-full max-w-2xl mx-auto space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('about')}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
          <span>À propos</span>
        </button>

        {renderInlinePlayer()}

        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-4">
            <img
              src={studioLogo}
              alt={ARTIST_PROFILE.fullName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-[#89b4fa]/60 shrink-0"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#cdd6f4] truncate">
                {ARTIST_PROFILE.fullName}
              </h1>
              <div className="text-xs font-semibold text-[#89b4fa] truncate">
                {ARTIST_PROFILE.alias}
              </div>
              <div className="text-[11px] text-[#a6adc8] flex items-center gap-1 mt-1 truncate">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{ARTIST_PROFILE.location}</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#313244] space-y-2">
            <div className="text-xs font-semibold text-[#89b4fa]">{ARTIST_PROFILE.role}</div>
            <p className="text-xs sm:text-sm text-[#cdd6f4]/90 leading-relaxed">
              {ARTIST_PROFILE.bio}
            </p>
          </div>
        </div>

        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#cdd6f4]">Formation & Parcours</h2>
          <div className="divide-y divide-[#313244]">
            {ARTIST_PROFILE.timeline.map((step) => (
              <div key={step.title} className="py-3 first:pt-1 last:pb-1 space-y-0.5">
                <div className="text-[11px] font-mono tabular-nums text-[#89b4fa]">
                  {step.period}
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[#cdd6f4]">{step.title}</div>
                <p className="text-xs text-[#a6adc8] leading-relaxed">{step.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#cdd6f4]">Domaines d’expertise</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ARTIST_PROFILE.skills.map((skill) => (
              <div
                key={skill.title}
                className="p-3.5 rounded-xl bg-[#181825] border border-[#313244] space-y-1"
              >
                <div className="text-xs font-semibold text-[#89b4fa]">{skill.title}</div>
                <p className="text-xs text-[#a6adc8] leading-relaxed">{skill.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Sous-page 3 : Galerie d'Œuvres & Créations
  if (activeRoute === 'about_gallery') {
    return (
      <div className="w-full max-w-3xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
            <span>À propos</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewArtwork}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter une œuvre</span>
          </button>
        </div>

        {/* Filtre par discipline */}
        <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#1e1e2e] border border-[#313244] rounded-xl">
          {(
            [
              { id: 'all', label: 'Tout' },
              { id: 'visuel', label: 'Toiles' },
              { id: 'son', label: 'Son' },
              { id: 'video', label: 'Vidéo' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGalleryFilter(tab.id)}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                galleryFilter === tab.id
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredArtworks.length === 0 ? (
          <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-8 text-center space-y-3">
            <ImageIcon className="w-8 h-8 text-[#89b4fa] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#cdd6f4]">
                Portfolio prêt pour vos créations
              </p>
              <p className="text-xs text-[#a6adc8] max-w-md mx-auto leading-relaxed">
                Exposez chaque œuvre avec sa photographie, sa fiche technique (titre, année, médium, résonance) et son écrit de présentation éditorial.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenNewArtwork}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter votre première œuvre</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredArtworks.map((art) => {
              const catLabel =
                art.category === 'visuel'
                  ? 'Art plastique'
                  : art.category === 'son'
                  ? 'Création sonore'
                  : 'Numérique / Vidéo';
              return (
                <article
                  key={art.id}
                  className="group bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 rounded-2xl overflow-hidden transition-all flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedArtwork(art)}
                    className="aspect-[16/10] w-full bg-[#11111b] overflow-hidden cursor-pointer block text-left"
                    title={`Ouvrir la fiche complète de « ${art.title} »`}
                  >
                    <img
                      src={art.imageUrl}
                      alt={art.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  </button>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedArtwork(art)}
                          className="text-left min-w-0 cursor-pointer"
                        >
                          <h3 className="text-sm sm:text-base font-bold text-[#cdd6f4] group-hover:text-[#89b4fa] transition-colors leading-snug">
                            {art.title}
                          </h3>
                        </button>
                        <span className="px-2 py-0.5 rounded-md bg-[#181825] border border-[#313244] text-[10px] font-semibold text-[#89b4fa] shrink-0">
                          {art.year}
                        </span>
                      </div>

                      <div className="text-[11px] text-[#a6adc8] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-medium text-[#cdd6f4]/80">{catLabel}</span>
                        <span>·</span>
                        <span>{art.technique}</span>
                        {art.dimensions && (
                          <>
                            <span>·</span>
                            <span>{art.dimensions}</span>
                          </>
                        )}
                      </div>

                      {art.instrumentConcept && (
                        <div className="text-[11px] text-[#fbbf24]/90 font-medium">
                          Résonance : {art.instrumentConcept}
                        </div>
                      )}

                      {art.description ? (
                        <p className="text-xs text-[#cdd6f4]/85 leading-relaxed line-clamp-4 whitespace-pre-line border-l-2 border-[#89b4fa]/40 pl-2.5">
                          {art.description}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenEditArtwork(art)}
                          className="w-full text-left text-[11px] italic text-[#f59e0b] hover:underline flex items-center gap-1.5 cursor-pointer py-1"
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span>Rédiger l’écrit de présentation de cette œuvre...</span>
                        </button>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[#313244]/70 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedArtwork(art)}
                        className="text-[11px] font-semibold text-[#89b4fa] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Lire la fiche complète</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEditArtwork(art)}
                        className="px-2.5 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] hover:border-[#89b4fa]/50 text-[#cdd6f4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        title="Éditer cette œuvre et son écrit de présentation"
                      >
                        <Edit3 className="w-3 h-3 text-[#89b4fa]" />
                        <span>Éditer</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Modale fiche détaillée d'œuvre (Portfolio professionnel) */}
        {selectedArtwork && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setSelectedArtwork(null)}
          >
            <div
              className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#89b4fa]">
                    Notice d’œuvre · Portfolio
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[#cdd6f4] truncate">
                    {selectedArtwork.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedArtwork(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer shrink-0"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl overflow-hidden bg-[#11111b] border border-[#313244]">
                <img
                  src={selectedArtwork.imageUrl}
                  alt={selectedArtwork.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[45vh] object-contain mx-auto"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#181825] border border-[#313244] space-y-2 text-xs">
                <div className="text-[#89b4fa] font-semibold tabular-nums">
                  {selectedArtwork.year} · {selectedArtwork.technique}
                  {selectedArtwork.dimensions ? ` · ${selectedArtwork.dimensions}` : ''}
                </div>
                {selectedArtwork.instrumentConcept && (
                  <div className="text-[#fbbf24]/90 font-medium">
                    Résonance / Instrument : {selectedArtwork.instrumentConcept}
                  </div>
                )}

                <div className="pt-2 border-t border-[#313244]/70 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#89b4fa]" />
                      <span>Présentation de l’œuvre</span>
                    </span>
                    {selectedArtwork.description && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleInlineListen(
                            selectedArtwork.description,
                            selectedArtwork.title
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#89b4fa] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {listeningMode !== 'idle' && listeningTitle === selectedArtwork.title ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Arrêter</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3 h-3" />
                            <span>Écouter</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {listeningTitle === selectedArtwork.title && renderInlinePlayer()}

                  {selectedArtwork.description ? (
                    <p className="text-xs sm:text-sm text-[#cdd6f4]/95 leading-relaxed whitespace-pre-line">
                      {selectedArtwork.description}
                    </p>
                  ) : (
                    <p className="text-xs italic text-[#a6adc8]">
                      Aucun écrit de présentation enregistré pour le moment. Cliquez sur « Éditer l’œuvre » pour rédiger sa notice.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenEditArtwork(selectedArtwork)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Éditer l’œuvre</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteArtwork(selectedArtwork.id)}
                  className="min-h-[44px] px-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Retirer</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modale ajout / édition d'une œuvre */}
        {showAddArtworkModal && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => {
              setShowAddArtworkModal(false);
              resetArtworkForm();
            }}
          >
            <div
              className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#cdd6f4]">
                  {editingArtworkId ? 'Éditer l’œuvre & sa présentation' : 'Ajouter une œuvre au portfolio'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddArtworkModal(false);
                    resetArtworkForm();
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={isProcessingPhoto}
                className="w-full min-h-[108px] rounded-xl bg-[#181825] border border-dashed border-[#313244] hover:border-[#89b4fa] flex flex-col items-center justify-center gap-1.5 overflow-hidden cursor-pointer relative"
              >
                {artImageUrl ? (
                  <>
                    <img
                      src={artImageUrl}
                      alt="Aperçu"
                      className="w-full h-36 object-cover"
                    />
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-semibold text-white">
                      Changer la photo
                    </span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="w-6 h-6 text-[#89b4fa]" />
                    <span className="text-xs font-medium text-[#cdd6f4]">
                      {isProcessingPhoto ? 'Compression...' : 'Choisir la photo de l’œuvre'}
                    </span>
                  </>
                )}
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectPhoto}
                className="hidden"
              />

              <input
                type="text"
                value={artTitle}
                onChange={(e) => setArtTitle(e.target.value)}
                placeholder="Titre de l’œuvre *"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={artYear}
                  onChange={(e) => setArtYear(e.target.value)}
                  placeholder="Année (ex: 2025)"
                  className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
                />
                <select
                  value={artCategory}
                  onChange={(e) => setArtCategory(e.target.value as ArtworkCategory)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
                >
                  <option value="visuel">Toile / Art plastique</option>
                  <option value="son">Création sonore</option>
                  <option value="video">Numérique / Vidéo</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={artTechnique}
                  onChange={(e) => setArtTechnique(e.target.value)}
                  placeholder="Technique (Acrylique, Sérigraphie...)"
                  className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
                />
                <input
                  type="text"
                  value={artDimensions}
                  onChange={(e) => setArtDimensions(e.target.value)}
                  placeholder="Dimensions (ex: 100×80 cm)"
                  className="min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
                />
              </div>

              <input
                type="text"
                value={artInstrument}
                onChange={(e) => setArtInstrument(e.target.value)}
                placeholder="Instrument / Résonance associée (Kora, Sabar...)"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
              />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#cdd6f4] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#89b4fa]" />
                    <span>Écrit de présentation de l’œuvre *</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleApplyPortfolioTemplate}
                    className="px-2 py-1 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#89b4fa]/40 text-[#89b4fa] text-[10px] font-semibold cursor-pointer"
                  >
                    Modèle portfolio
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={artDesc}
                  onChange={(e) => setArtDesc(e.target.value)}
                  placeholder="Présentez l’œuvre, son intention artistique, sa matière et son dialogue rythmique comme dans un portfolio professionnel..."
                  className="w-full p-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] leading-relaxed resize-y focus:outline-none focus:border-[#89b4fa]"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveArtwork}
                className="w-full min-h-[46px] rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-sm cursor-pointer"
              >
                {editingArtworkId ? 'Enregistrer les modifications' : 'Enregistrer dans la galerie'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Sous-page 4 : Écrits, Chroniques & Blog
  if (activeRoute === 'about_writings') {
    if (selectedWriting) {
      return (
        <div className="w-full max-w-2xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedWriting(null)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
              <span>Tous les écrits</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void handleToggleInlineListen(selectedWriting.content, selectedWriting.title)
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {listeningMode !== 'idle' && listeningTitle === selectedWriting.title ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>Arrêter</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>Écouter cet écrit</span>
                </>
              )}
            </button>
          </div>

          {renderInlinePlayer()}

          <article className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <div className="text-xs text-[#89b4fa]">
                {selectedWriting.theme} · {selectedWriting.dateLabel}
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-[#cdd6f4] mt-1">
                {selectedWriting.title}
              </h1>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-[#cdd6f4]/90 leading-relaxed whitespace-pre-line">
              {selectedWriting.content}
            </div>

            {!selectedWriting.isBuiltin && (
              <div className="pt-3 border-t border-[#313244]">
                <button
                  type="button"
                  onClick={() => handleDeleteWriting(selectedWriting.id)}
                  className="min-h-[40px] px-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer cet écrit</span>
                </button>
              </div>
            )}
          </article>
        </div>
      );
    }

    return (
      <div className="w-full max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 text-xs font-semibold text-[#cdd6f4] inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
            <span>À propos</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddWritingModal(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvel écrit</span>
          </button>
        </div>

        <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-4 divide-y divide-[#313244]">
          {allWritings.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedWriting(item)}
              className="w-full py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left group cursor-pointer"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-sm font-semibold text-[#cdd6f4] group-hover:text-[#89b4fa] truncate transition-colors">
                  {item.title}
                </div>
                <div className="text-xs text-[#a6adc8] truncate">
                  {item.theme} · {item.dateLabel}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#6c7086] group-hover:text-[#cdd6f4] shrink-0" />
            </button>
          ))}
        </div>

        {showAddWritingModal && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setShowAddWritingModal(false)}
          >
            <div
              className="w-full sm:max-w-md bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#cdd6f4]">Publier un écrit</h3>
                <button
                  type="button"
                  onClick={() => setShowAddWritingModal(false)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <input
                type="text"
                value={writingTitle}
                onChange={(e) => setWritingTitle(e.target.value)}
                placeholder="Titre de l’écrit ou article *"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
              />

              <input
                type="text"
                value={writingTheme}
                onChange={(e) => setWritingTheme(e.target.value)}
                placeholder="Thème / Rubrique"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4]"
              />

              <textarea
                rows={6}
                value={writingContent}
                onChange={(e) => setWritingContent(e.target.value)}
                placeholder="Rédigez ou collez votre texte ici..."
                className="w-full p-3 rounded-xl bg-[#181825] border border-[#313244] text-xs text-[#cdd6f4] resize-y"
              />

              <button
                type="button"
                onClick={handleSaveWriting}
                className="w-full min-h-[46px] rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-sm cursor-pointer"
              >
                Enregistrer l’écrit
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Vue Principale Hub « À propos & Vision »
  const subCategories: Array<{
    route: AboutSubRouteId;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      route: 'about_vision',
      title: 'Vision & Démarche',
      subtitle: 'Synesthésie & Polyrythmie plastique',
      icon: <Compass className="w-5 h-5 text-[#89b4fa]" />,
    },
    {
      route: 'about_artist',
      title: 'L’Artiste Concepteur',
      subtitle: `${ARTIST_PROFILE.fullName} · Parcours`,
      icon: <User className="w-5 h-5 text-[#fbbf24]" />,
    },
    {
      route: 'about_gallery',
      title: 'Galerie d’Œuvres',
      subtitle:
        artworks.length > 0
          ? `${artworks.length} création${artworks.length > 1 ? 's' : ''} exposée${artworks.length > 1 ? 's' : ''}`
          : 'Toiles, créations & fiches techniques',
      icon: <Layers className="w-5 h-5 text-[#f59e0b]" />,
    },
    {
      route: 'about_writings',
      title: 'Écrits & Chroniques',
      subtitle: `${allWritings.length} texte${allWritings.length > 1 ? 's' : ''} · Lecture & audio`,
      icon: <BookOpen className="w-5 h-5 text-[#a6e3a1]" />,
    },
  ];

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 text-center space-y-2.5">
        <img
          src={studioLogo}
          alt="VoxArt Studio RidiaLArt-Vision"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-full object-cover mx-auto border border-[#89b4fa]/60"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#cdd6f4]">VoxArt Studio</h1>
          <p className="text-xs text-[#a6adc8] mt-0.5">
            Atelier RidiaLArt-Vision · {ARTIST_PROFILE.fullName} ·{' '}
            <span className="font-mono tabular-nums text-[#89b4fa]">v{liveVersion}</span>
          </p>
        </div>
      </div>

      {/* Description de l'application */}
      <section
        aria-label="Description de l'application"
        className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#cdd6f4]">
              À propos de l’application
            </h2>
            <p className="text-[11px] text-[#89b4fa] mt-0.5">
              Studio de création vocale, musicale, poétique et vidéo
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void handleToggleInlineListen(
                "VoxArt Studio est une plateforme complète de création vocale, sonore et audiovisuelle conçue au sein de l'Atelier RidiaLArt-Vision. Elle réunit la synthèse vocale multilingue en Français, Anglais et Wolof, la création de voix personnalisées, le studio Slam et Poésie avec export vidéo vertical et sous-titres synchronisés, le doublage et la transcription vidéo, ainsi qu'un atelier de polyrythmies africaines incluant Djembé, Sabar, Kora et Balafon. Vos projets sont organisés par dossiers dans la bibliothèque avec sauvegarde automatique continue et exportation en MP3, WAV, MP4 ou archive ZIP.",
                'Présentation de VoxArt Studio'
              )
            }
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#313244] hover:border-[#89b4fa]/60 text-[#89b4fa] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            {listeningMode !== 'idle' && listeningTitle === 'Présentation de VoxArt Studio' ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Arrêter</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Écouter</span>
              </>
            )}
          </button>
        </div>

        {renderInlinePlayer()}

        <p className="text-xs sm:text-sm text-[#cdd6f4]/90 leading-relaxed">
          <strong className="text-[#cdd6f4]">VoxArt Studio</strong> est un atelier de création numérique
          tout-en-un dédié à la voix, à la musique et au récit visuel. Conçue pour les créateurs,
          slameurs, narrateurs et réalisateurs, l’application associe synthèse vocale par intelligence
          artificielle, composition polyrythmique inspirée des instruments traditionnels africains et
          montage vidéo avec sous-titrage intégré.
        </p>

        <div className="divide-y divide-[#313244] text-xs">
          <div className="py-2.5 first:pt-0">
            <div className="font-semibold text-[#cdd6f4]">Studio Vocal & Voix Personnalisée</div>
            <p className="text-[#a6adc8] mt-0.5 leading-relaxed">
              Génération de voix expressives en Français, Anglais et Wolof, création de profils
              vocaux sur mesure et traitement par lots pour les scripts longs.
            </p>
          </div>
          <div className="py-2.5">
            <div className="font-semibold text-[#cdd6f4]">Slam, Poésie & Doublage Vidéo</div>
            <p className="text-[#a6adc8] mt-0.5 leading-relaxed">
              Enregistrement micro ou voix IA, transcription automatique avec sous-titres SRT
              synchronisés et export vidéo prêt pour le partage (format 9:16 et MP4).
            </p>
          </div>
          <div className="py-2.5">
            <div className="font-semibold text-[#cdd6f4]">Atelier Rythmes & Mixage</div>
            <p className="text-[#a6adc8] mt-0.5 leading-relaxed">
              Création de boucles percussives (Djembé, Sabar, Kora, Balafon, Riti, Tama), réglage
              du pitch, du fond sonore en boucle et fusion audio haute qualité.
            </p>
          </div>
          <div className="py-2.5 last:pb-0">
            <div className="font-semibold text-[#cdd6f4]">Bibliothèque Hiérarchique & Sauvegarde</div>
            <p className="text-[#a6adc8] mt-0.5 leading-relaxed">
              Organisation des projets en dossiers et sous-dossiers imbriqués, assistant créatif avec
              base documentaire, export MP3/WAV/ZIP avec métadonnées ID3 et reprise automatique après
              incident.
            </p>
          </div>
        </div>
      </section>

      {/* Grille des 4 sous-catégories À propos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {subCategories.map((sub) => (
          <button
            key={sub.route}
            type="button"
            onClick={() => onNavigate(sub.route)}
            className="group text-left p-4 rounded-2xl bg-[#1e1e2e] border border-[#313244] hover:border-[#89b4fa]/60 active:scale-[0.98] transition-all flex items-center justify-between gap-3 min-h-[82px] cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#181825] border border-[#313244] flex items-center justify-center shrink-0">
                {sub.icon}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#cdd6f4] truncate">{sub.title}</div>
                <div className="text-xs text-[#a6adc8] truncate mt-0.5">{sub.subtitle}</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#6c7086] group-hover:text-[#cdd6f4] shrink-0" />
          </button>
        ))}
      </div>

      <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-4 flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-[#181825] border border-[#313244] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#a6e3a1]" />
        </div>
        <div className="text-xs text-[#a6adc8] leading-relaxed">
          <span className="font-semibold text-[#cdd6f4] block mb-0.5">Studio & Continuité</span>
          Créations, œuvres de galerie, écrits et projets sont conservés localement sur votre appareil et synchronisés avec votre base cloud.
        </div>
      </div>

      <button
        type="button"
        onClick={onBackHome}
        className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Retour à l'accueil</span>
      </button>
    </div>
  );
};
