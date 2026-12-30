import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  RefreshCw,
  Sparkles,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { authFetch } from '../services/apiAuth';

export interface CameraSavePayload {
  projectName: string;
  imageName: string;
  imageDataUrl: string;
  analysisTitle?: string;
  analysisText?: string;
  saveAnalysisAsText: boolean;
  openInStudioAfter?: boolean;
}

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectNames: string[];
  defaultProjectName?: string;
  onSaveToProject: (payload: CameraSavePayload) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  projectNames,
  defaultProjectName,
  onSaveToProject,
}) => {
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [capturedMime, setCapturedMime] = useState<string>('image/jpeg');
  const [title, setTitle] = useState<string>('');
  const [analysisText, setAnalysisText] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [targetProject, setTargetProject] = useState<string>(
    defaultProjectName || projectNames[0] || 'Nouveau projet Caméra'
  );
  const [newProjectInput, setNewProjectInput] = useState<string>('');
  const [saveAnalysisAsText, setSaveAnalysisAsText] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedDataUrl(null);
      setTitle('');
      setAnalysisText('');
      setAnalysisError(null);
      setCameraError(null);
      return;
    }
    setTargetProject(defaultProjectName || projectNames[0] || '__new__');
  }, [isOpen, defaultProjectName, projectNames]);

  useEffect(() => {
    if (!isOpen || capturedDataUrl) return;
    let cancelled = false;

    const startCamera = async () => {
      stopStream();
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Utilisez le bouton « Appareil photo » ou « Galerie » ci-dessous.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
      } catch {
        setCameraError(
          "Accès direct à la caméra indisponible : utilisez « Appareil photo » ou « Choisir une image »."
        );
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, facingMode, capturedDataUrl]);

  if (!isOpen) return null;

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const maxW = 1440;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setCapturedMime('image/jpeg');
    setCapturedDataUrl(dataUrl);
    if (!title) {
      setTitle(`Capture_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`);
    }
    stopStream();
  };

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedDataUrl(reader.result);
        setCapturedMime(file.type || 'image/jpeg');
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        setTitle(cleanName || `Photo_${Date.now()}`);
        stopStream();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyzeImage = async () => {
    if (!capturedDataUrl) return;
    setAnalysisError(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAnalysisError(
        "Hors-ligne : vous pouvez quand même enregistrer l'image dans votre projet et l'analyser plus tard."
      );
      return;
    }
    setIsAnalyzing(true);
    try {
      const base64 = capturedDataUrl.includes(',')
        ? capturedDataUrl.split(',')[1]
        : capturedDataUrl;
      const res = await authFetch('/api/analyze-reference-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: capturedMime,
          hintTitle: title,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible d'analyser cette image.");
      }
      if (data?.title) setTitle(String(data.title));
      if (data?.description) setAnalysisText(String(data.description));
      setSaveAnalysisAsText(true);
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : "Analyse indisponible (vérifiez la connexion internet)."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = (openInStudioAfter: boolean) => {
    if (!capturedDataUrl) return;
    const finalProject =
      targetProject === '__new__'
        ? newProjectInput.trim() || 'Captures Caméra'
        : targetProject || 'Captures Caméra';
    const finalImageName = (title.trim() || `Capture_${Date.now()}`).replace(/\.(png|jpg|jpeg|webp)$/i, '');
    onSaveToProject({
      projectName: finalProject,
      imageName: `${finalImageName}.jpg`,
      imageDataUrl: capturedDataUrl,
      analysisTitle: finalImageName,
      analysisText: analysisText.trim(),
      saveAnalysisAsText: Boolean(saveAnalysisAsText && analysisText.trim()),
      openInStudioAfter,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[#1e1e2e] border border-[#313244] rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#f59e0b]" />
            <h3 className="text-sm font-bold text-[#cdd6f4]">
              Caméra, Analyse &amp; Projet
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#313244] text-[#cdd6f4] flex items-center justify-center cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hidden native camera/gallery file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handlePickFile}
        />

        {/* Viewfinder / Preview */}
        {!capturedDataUrl ? (
          <div className="space-y-3">
            <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#11111b] border border-[#313244] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              {!cameraActive && (
                <div className="px-6 text-center space-y-2">
                  <Camera className="w-10 h-10 text-[#6c7086] mx-auto" />
                  <p className="text-xs text-[#a6adc8]">
                    {cameraError || 'Ouverture de la caméra...'}
                  </p>
                </div>
              )}
              {cameraActive && (
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
                  title="Changer de caméra"
                >
                  <SwitchCamera className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {cameraActive ? (
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="min-h-[48px] px-4 rounded-xl bg-[#f59e0b] text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capturer</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[48px] px-4 rounded-xl bg-[#f59e0b] text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Appareil photo</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[48px] px-4 rounded-xl bg-[#313244] text-[#cdd6f4] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Photo / Fichier</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#11111b] border border-[#313244]">
              <img
                src={capturedDataUrl}
                alt="Image capturée"
                className="w-full h-full object-contain"
              />
              <button
                type="button"
                onClick={() => {
                  setCapturedDataUrl(null);
                  setAnalysisError(null);
                }}
                className="absolute top-2 right-2 px-3 py-1.5 rounded-xl bg-black/70 text-white text-[11px] font-semibold cursor-pointer"
              >
                Reprendre
              </button>
            </div>

            {/* Analyze action */}
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void handleAnalyzeImage()}
              className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#89b4fa] to-[#cba6f7] text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isAnalyzing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Analyse Keman AI en cours...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Analyser avec Keman AI</span>
                </>
              )}
            </button>

            {analysisError && (
              <div className="p-2.5 rounded-xl bg-[#f59e0b]/15 border border-[#f59e0b]/40 text-[11px] text-[#fde68a]">
                {analysisError}
              </div>
            )}

            {/* Title & Project selection */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-[#a6adc8]">
                Titre de l&apos;image
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex : Croquis costume Wolof"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] focus:outline-none text-xs text-[#cdd6f4]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-[#a6adc8]">
                Projet de destination
              </label>
              <select
                value={targetProject}
                onChange={(e) => setTargetProject(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] focus:outline-none text-xs text-[#cdd6f4] cursor-pointer"
              >
                {projectNames.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
                <option value="__new__">+ Créer un nouveau projet...</option>
              </select>
              {targetProject === '__new__' && (
                <input
                  type="text"
                  value={newProjectInput}
                  onChange={(e) => setNewProjectInput(e.target.value)}
                  placeholder="Nom du nouveau projet"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] focus:outline-none text-xs text-[#cdd6f4]"
                />
              )}
            </div>

            {/* Editable Analysis / Prompt */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-[#a6adc8]">
                  Analyse / Description / Prompt
                </label>
                {analysisText.trim() && (
                  <button
                    type="button"
                    onClick={() => setSaveAnalysisAsText((v) => !v)}
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold cursor-pointer ${
                      saveAnalysisAsText ? 'text-emerald-400' : 'text-[#6c7086]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    <span>Enregistrer aussi en texte</span>
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                value={analysisText}
                onChange={(e) => setAnalysisText(e.target.value)}
                placeholder="Lancez l'analyse IA ou saisissez vos notes manuellement (utile aussi hors-ligne)..."
                className="w-full px-3 py-2 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] focus:outline-none text-xs text-[#cdd6f4] resize-y"
              />
            </div>

            {/* Save Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSave(false)}
                className="min-h-[46px] px-4 rounded-xl bg-emerald-500 text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Sauvegarder dans le projet</span>
              </button>
              <button
                type="button"
                onClick={() => handleSave(true)}
                className="min-h-[46px] px-4 rounded-xl bg-[#f59e0b] text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Sauvegarder &amp; Utiliser</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
