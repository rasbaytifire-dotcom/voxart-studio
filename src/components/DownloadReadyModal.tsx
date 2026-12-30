/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit2,
  ExternalLink,
  Film,
  FileText,
  FolderDown,
  Image as ImageIcon,
  Music,
  RefreshCw,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import {
  DownloadReadyPayload,
  VOXART_DOWNLOAD_READY_EVENT,
  getAndroidBlobDownloader,
  isAndroidApkEnvironment,
  prepareDownloadRelayUrl,
  sanitizeNativeMimeType,
  saveBlobViaAndroidBridge,
} from '../utils/audioExport';
import { playTaskCompletedSound } from '../utils/soundNotifications';
import { openLastExportedFile } from '../utils/nativeFeatures';

interface DownloadReadyModalProps {
  onToast?: (msg: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export const DownloadReadyModal: React.FC<DownloadReadyModalProps> = ({ onToast }) => {
  const [payload, setPayload] = useState<DownloadReadyPayload | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [resolvedHttpPath, setResolvedHttpPath] = useState<string | null>(null);
  const [isPreparingRelay, setIsPreparingRelay] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [apkSaveBusy, setApkSaveBusy] = useState(false);
  const [apkSavedName, setApkSavedName] = useState<string | null>(null);
  const [customBaseName, setCustomBaseName] = useState<string>('');

  useEffect(() => {
    const handleEvent = (e: Event) => {
      const custom = e as CustomEvent<DownloadReadyPayload>;
      if (custom.detail?.blob && custom.detail?.filename) {
        setApkSavedName(null);
        setApkSaveBusy(false);
        const dotIdx = custom.detail.filename.lastIndexOf('.');
        setCustomBaseName(dotIdx > 0 ? custom.detail.filename.slice(0, dotIdx) : custom.detail.filename);
        setPayload(custom.detail);
        void playTaskCompletedSound();
      }
    };
    window.addEventListener(VOXART_DOWNLOAD_READY_EVENT, handleEvent);
    return () => {
      window.removeEventListener(VOXART_DOWNLOAD_READY_EVENT, handleEvent);
    };
  }, []);

  const hasAndroidBridge = useMemo(() => Boolean(getAndroidBlobDownloader()), [payload]);

  useEffect(() => {
    if (!payload) {
      setBlobUrl(null);
      setDataUrl(null);
      setResolvedHttpPath(null);
      setIsPreparingRelay(false);
      return;
    }

    const nextBlobUrl = URL.createObjectURL(payload.blob);
    setBlobUrl(nextBlobUrl);
    setDataUrl(null);
    setResolvedHttpPath(payload.httpUrl || null);

    let cancelled = false;
    if (!hasAndroidBridge && !payload.httpUrl && payload.blob.size > 0 && payload.blob.size <= 35 * 1024 * 1024) {
      setIsPreparingRelay(true);
      void prepareDownloadRelayUrl(payload.blob, payload.filename, payload.mimeType)
        .then((url) => {
          if (!cancelled && url) setResolvedHttpPath(url);
        })
        .finally(() => {
          if (!cancelled) setIsPreparingRelay(false);
        });
    } else {
      setIsPreparingRelay(false);
    }

    // Generate local base64 data: URI only as offline fallback for iOS Safari / non-relay environments
    if (!hasAndroidBridge && payload.blob.size > 0 && payload.blob.size <= 16 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (!cancelled && typeof reader.result === 'string') {
          setDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(payload.blob);
    }

    return () => {
      cancelled = true;
      URL.revokeObjectURL(nextBlobUrl);
    };
  }, [payload, hasAndroidBridge]);

  const rawFilename = payload?.filename || 'Creation_VoxArt';
  const dotIdx = rawFilename.lastIndexOf('.');
  const originalBase = dotIdx > 0 ? rawFilename.slice(0, dotIdx) : rawFilename;
  const extWithDot = dotIdx > 0 ? rawFilename.slice(dotIdx) : '';
  const sanitizedCustomBase =
    customBaseName.replace(/[\\/:*?"<>|]+/g, '_').trim() || originalBase || 'Creation_VoxArt';
  const effectiveFilename = `${sanitizedCustomBase}${extWithDot}`;

  const shareFile = useMemo(() => {
    if (!payload) return null;
    try {
      const cleanMime = sanitizeNativeMimeType(effectiveFilename, payload.mimeType || payload.blob.type);
      return new File([payload.blob], effectiveFilename, {
        type: cleanMime,
      });
    } catch {
      return null;
    }
  }, [payload, effectiveFilename]);

  const canShareFiles = useMemo(() => {
    if (!shareFile || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return false;
    }
    try {
      if (typeof navigator.canShare === 'function') {
        return navigator.canShare({ files: [shareFile] });
      }
      return true;
    } catch {
      return false;
    }
  }, [shareFile]);

  const hasSavePicker =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function';

  const isWebView = useMemo(() => isAndroidApkEnvironment(), [payload]);

  if (!payload || !blobUrl) return null;

  const lower = effectiveFilename.toLowerCase();
  const isVideo =
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mov') ||
    payload.mimeType.startsWith('video/');
  const isImage =
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    payload.mimeType.startsWith('image/');
  const isAudio =
    lower.endsWith('.wav') ||
    lower.endsWith('.mp3') ||
    lower.endsWith('.m4a') ||
    lower.endsWith('.ogg') ||
    payload.mimeType.startsWith('audio/');
  const extLabel = (effectiveFilename.split('.').pop() || 'FILE').toUpperCase();
  const cleanNativeMime = sanitizeNativeMimeType(effectiveFilename, payload.mimeType);

  const handleAndroidApkSave = async () => {
    if (apkSaveBusy) return;
    setApkSaveBusy(true);
    try {
      const saveTarget = isImage ? 'gallery' : isAudio ? 'music' : isVideo ? 'movies' : 'downloads';
      const saved = await saveBlobViaAndroidBridge(
        payload.blob,
        effectiveFilename,
        cleanNativeMime,
        { saveTarget }
      );
      if (saved) {
        setApkSavedName(effectiveFilename);
        onToast?.(
          isImage
            ? `Photo enregistrée dans la Galerie (Pictures/VoxArt/${effectiveFilename}) !`
            : isAudio
              ? `Audio enregistré dans Musique (Music/VoxArt/${effectiveFilename}) !`
              : isVideo
                ? `Vidéo enregistrée dans la Galerie (Movies/VoxArt/${effectiveFilename}) !`
                : `Enregistré dans Téléchargements/VoxArt/${effectiveFilename} !`,
          'success'
        );
      } else {
        onToast?.("Enregistrement natif APK indisponible sur cet appareil.", 'warning');
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Impossible d'enregistrer le fichier sur le téléphone.";
      onToast?.(msg, 'error');
    } finally {
      setApkSaveBusy(false);
    }
  };

  // Synchronous user-gesture Share Sheet (no await before navigator.share!)
  const handleNativeShareSave = () => {
    if (!shareFile || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      onToast?.('Utilisez les boutons Enregistrer ci-dessous.', 'info');
      return;
    }
    setShareBusy(true);
    try {
      const sharePromise = navigator.share({
        files: [shareFile],
        title: effectiveFilename,
      });
      sharePromise
        .then(() => {
          onToast?.(`Fichier "${effectiveFilename}" enregistré / partagé !`, 'success');
        })
        .catch((err: any) => {
          if (err?.name === 'AbortError') return;
          console.warn('Native file share error:', err);
          onToast?.('Utilisez le bouton Enregistrer sur l’appareil ci-dessous.', 'info');
        })
        .finally(() => {
          setShareBusy(false);
        });
    } catch (err: any) {
      setShareBusy(false);
      if (err?.name !== 'AbortError') {
        onToast?.('Utilisez le bouton Enregistrer sur l’appareil ci-dessous.', 'info');
      }
    }
  };

  const handleSaveFilePicker = async () => {
    try {
      const picker = (
        window as unknown as {
          showSaveFilePicker: (opts: {
            suggestedName: string;
            types?: Array<{ description: string; accept: Record<string, string[]> }>;
          }) => Promise<FileSystemFileHandle>;
        }
      ).showSaveFilePicker;
      const handle = await picker({
        suggestedName: effectiveFilename,
        types: [
          {
            description: `Fichier ${extLabel}`,
            accept: { [cleanNativeMime]: [extWithDot || `.${extLabel.toLowerCase()}`] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(payload.blob);
      await writable.close();
      onToast?.(`Fichier "${effectiveFilename}" enregistré avec succès !`, 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.warn('showSaveFilePicker error:', err);
        onToast?.('Utilisez le bouton de téléchargement local ci-dessous.', 'info');
      }
    }
  };

  const rawRelayPath = resolvedHttpPath || payload.httpUrl || null;
  const relayMatch = rawRelayPath ? /^(\/api\/download\/[^/?]+)(?:\/[^?]*)?$/.exec(rawRelayPath) : null;
  const activeRelayPath = relayMatch
    ? `${relayMatch[1]}/${encodeURIComponent(effectiveFilename)}`
    : rawRelayPath;
  const fullHttpUrl =
    activeRelayPath && typeof window !== 'undefined'
      ? new URL(activeRelayPath, window.location.origin).toString()
      : null;

  const localHref: string = fullHttpUrl || (isWebView ? dataUrl || blobUrl : blobUrl || dataUrl || '');

  return (
    <div className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
      <div className="w-full sm:max-w-md bg-[#1e1e2e] border border-[#f59e0b]/45 rounded-t-3xl sm:rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0 text-emerald-400">
              {isVideo ? (
                <Film className="w-5 h-5" />
              ) : isImage ? (
                <ImageIcon className="w-5 h-5" />
              ) : isAudio ? (
                <Music className="w-5 h-5" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-xs font-extrabold text-emerald-300 uppercase tracking-wide">
                  Fichier {extLabel} prêt ({formatBytes(payload.sizeBytes)})
                </span>
              </div>
              <p className="text-[11px] text-[#a6adc8] truncate" title={effectiveFilename}>
                Renommez ci-dessous si besoin avant d&apos;enregistrer
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPayload(null)}
            aria-label="Fermer"
            className="p-2 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#a6adc8] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Editable filename input before saving */}
        <div className="flex items-center gap-1.5 bg-[#11111b] border border-[#313244] focus-within:border-[#f59e0b] rounded-xl px-3 py-2">
          <Edit2 className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
          <input
            type="text"
            value={customBaseName}
            onChange={(e) => setCustomBaseName(e.target.value)}
            placeholder={originalBase}
            aria-label="Nom du fichier à enregistrer"
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-semibold text-[#cdd6f4] placeholder-[#6c7086] focus:outline-none"
          />
          {extWithDot && (
            <span className="px-2 py-0.5 rounded-md bg-[#313244] text-[11px] font-mono font-bold text-[#a6adc8] shrink-0">
              {extWithDot}
            </span>
          )}
        </div>

        {/* Built-in verification preview */}
        {isVideo && (
          <div className="rounded-xl overflow-hidden bg-black border border-[#313244] max-h-52 flex items-center justify-center">
            <video src={blobUrl} controls playsInline className="w-full max-h-52 object-contain" />
          </div>
        )}
        {isImage && (
          <div className="rounded-xl overflow-hidden bg-black border border-[#313244] max-h-52 flex items-center justify-center">
            <img src={blobUrl} alt={effectiveFilename} className="w-full max-h-52 object-contain" />
          </div>
        )}
        {isAudio && (
          <div className="p-2.5 rounded-xl bg-[#11111b] border border-[#313244]">
            <audio src={blobUrl} controls className="w-full h-9" />
          </div>
        )}

        {apkSavedName && (
          <div className="px-3 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200 flex items-center justify-between gap-2 font-semibold">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">
                {isImage
                  ? `Galerie : Pictures / VoxArt / ${apkSavedName}`
                  : isAudio
                    ? `Musique : Music / VoxArt / ${apkSavedName}`
                    : isVideo
                      ? `Vidéos : Movies / VoxArt / ${apkSavedName}`
                      : `Téléchargements / VoxArt / ${apkSavedName}`}
              </span>
            </div>
            {hasAndroidBridge && (
              <button
                type="button"
                onClick={() => {
                  const ok = openLastExportedFile();
                  if (!ok) {
                    onToast?.("Ouverture directe disponible après mise à jour de l'APK (1.5+).", 'info');
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-[#11111b] font-bold text-[11px] shrink-0 cursor-pointer hover:brightness-110"
              >
                <ExternalLink className="w-3 h-3" />
                Ouvrir
              </button>
            )}
          </div>
        )}

        {/* Native APK Bridge & Local Save Actions */}
        <div className="space-y-2">
          {hasAndroidBridge && (
            <button
              type="button"
              disabled={apkSaveBusy}
              onClick={() => void handleAndroidApkSave()}
              className="w-full min-h-[50px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-105 text-[#11111b] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
            >
              {apkSaveBusy ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>Enregistrement .{extLabel.toLowerCase()} en cours...</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>
                    {isImage
                      ? `Enregistrer dans la Galerie (Pictures/VoxArt)`
                      : isAudio
                        ? `Enregistrer dans Musique (Music/VoxArt)`
                        : isVideo
                          ? `Enregistrer dans Vidéos / Galerie (Movies/VoxArt)`
                          : `Enregistrer dans Téléchargements/VoxArt (.${extLabel.toLowerCase()})`}
                  </span>
                </>
              )}
            </button>
          )}

          {canShareFiles && (
            <button
              type="button"
              disabled={shareBusy}
              onClick={handleNativeShareSave}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] hover:brightness-105 text-[#11111b] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span className="text-left leading-tight">
                {isImage
                  ? 'Enregistrer dans la Galerie / Partager (Photos)'
                  : hasAndroidBridge
                    ? 'Partager / Ouvrir (InShot, CapCut, WhatsApp)'
                    : 'Enregistrer sur Téléphone / Ouvrir (Fichiers, InShot, CapCut)'}
              </span>
            </button>
          )}

          {hasSavePicker && (
            <button
              type="button"
              onClick={() => void handleSaveFilePicker()}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#11111b] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
            >
              <FolderDown className="w-4 h-4 shrink-0" />
              <span>Enregistrer dans un dossier (.{extLabel.toLowerCase()})</span>
            </button>
          )}

          {/* Primary HTTPS DownloadManager anchor for Android APK / Mobile WebViews without bridge */}
          {!hasAndroidBridge && (
            fullHttpUrl ? (
              <a
                href={fullHttpUrl}
                download={effectiveFilename}
                onClick={() => {
                  onToast?.(`Téléchargement de "${effectiveFilename}" lancé !`, 'success');
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-105 text-[#11111b] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Télécharger le fichier (.{extLabel.toLowerCase()})</span>
              </a>
            ) : isPreparingRelay ? (
              <div className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#313244] text-[#cdd6f4] font-bold text-xs flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#89b4fa]" />
                <span>Préparation du téléchargement (.{extLabel.toLowerCase()})...</span>
              </div>
            ) : (
              <a
                href={localHref}
                download={effectiveFilename}
                onClick={() => {
                  onToast?.(`Enregistrement local de "${effectiveFilename}" lancé !`, 'success');
                }}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Télécharger le fichier (.{extLabel.toLowerCase()})</span>
              </a>
            )
          )}

          {/* External Browser / Chrome fallback for WebViews that ignore DownloadListener */}
          {!hasAndroidBridge && fullHttpUrl && (
            <a
              href={fullHttpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#11111b] hover:bg-[#313244] text-[#89b4fa] border border-[#89b4fa]/40 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Ouvrir dans Chrome / Navigateur (.{extLabel.toLowerCase()})</span>
            </a>
          )}
        </div>

        <p className="text-[10px] text-[#a6adc8] text-center leading-relaxed">
          {hasAndroidBridge
            ? `Enregistrement natif APK : le fichier .${extLabel.toLowerCase()} complet est sauvegardé directement dans Téléchargements/VoxArt (compatible lecteur audio/vidéo, CapCut & InShot, sans aucun .bin).`
            : fullHttpUrl
              ? `Lien direct serveur prêt (.${extLabel.toLowerCase()}) : évite les fichiers .bin dans l'APK. Si l'APK ouvre le lecteur au lieu de sauver, touchez « Ouvrir dans Chrome / Navigateur ».`
              : `Utilisez « Enregistrer sur Téléphone / Ouvrir » pour exporter un fichier .${extLabel.toLowerCase()} complet et lisible.`}
        </p>
      </div>
    </div>
  );
};
