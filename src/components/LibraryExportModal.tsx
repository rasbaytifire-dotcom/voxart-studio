/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileAudio,
  Package,
  RefreshCw,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  AudioMetadataOptions,
  LibraryExportAudioFormat,
  getLibraryExportFormatPreference,
  setLibraryExportFormatPreference,
} from '../utils/audioExport';
import {
  deriveReadableTitleFromFilename,
  getAuthorBioForId3,
  getIncludeRichProjectId3Preference,
  setIncludeRichProjectId3Preference,
} from '../utils/audioMetadata';

export type LibraryExportDialogTarget =
  | {
      kind: 'audio';
      title: string;
      audioName: string;
      audioData: string;
      projectName?: string;
      projectCategory?: string;
      createdAt?: string;
    }
  | {
      kind: 'project_zip';
      title: string;
      projectName: string;
      projectCategory?: string;
      createdAt?: string;
      audioCount: number;
      textCount: number;
      estimatedWavBytes?: number;
      onExecute: (options: {
        exportFormat: LibraryExportAudioFormat;
        convertWavToM4a: boolean;
        onProgress: (msg: string) => void;
      }) => Promise<void>;
    }
  | {
      kind: 'folder_zip';
      title: string;
      folderLabel: string;
      projectCount: number;
      audioCount: number;
      textCount: number;
      estimatedWavBytes?: number;
      onExecute: (options: {
        exportFormat: LibraryExportAudioFormat;
        convertWavToM4a: boolean;
        onProgress: (msg: string) => void;
      }) => Promise<void>;
    };

interface LibraryExportModalProps {
  target: LibraryExportDialogTarget | null;
  onClose: () => void;
  onExportSingleAudio: (options: {
    audioData: string;
    audioName: string;
    exportFormat: LibraryExportAudioFormat;
    convertWavToM4a: boolean;
    metadata?: AudioMetadataOptions;
    onProgress: (msg: string) => void;
  }) => Promise<void>;
}

function estimateDataUrlBytes(dataUrl?: string): number {
  if (!dataUrl || typeof dataUrl !== 'string') return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const payload = dataUrl.slice(commaIdx + 1);
  if (!payload) return 0;
  if (/;base64/i.test(dataUrl.slice(0, commaIdx))) {
    return Math.round((payload.length * 3) / 4);
  }
  return payload.length;
}

function formatReadableBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function normalizeIsoDateForInput(rawDate?: string): string {
  if (rawDate && rawDate.trim()) {
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

export const LibraryExportModal: React.FC<LibraryExportModalProps> = ({
  target,
  onClose,
  onExportSingleAudio,
}) => {
  const [selectedFormat, setSelectedFormat] = useState<LibraryExportAudioFormat>(() =>
    getLibraryExportFormatPreference()
  );
  const [isExporting, setIsExporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaTags, setMetaTags] = useState('');
  const [metaCategory, setMetaCategory] = useState('');
  const [metaCreationDate, setMetaCreationDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [includeRichId3, setIncludeRichId3] = useState<boolean>(() =>
    getIncludeRichProjectId3Preference()
  );

  useEffect(() => {
    if (target) {
      setSelectedFormat(getLibraryExportFormatPreference());
      setIncludeRichId3(getIncludeRichProjectId3Preference());
      setIsExporting(false);
      setProgressText('');
      setErrorMessage(null);
      if (target.kind === 'audio') {
        setMetaTitle(deriveReadableTitleFromFilename(target.audioName));
        setMetaTags(target.projectName ? `VoxArt, ${target.projectName}` : 'VoxArt');
        setMetaCategory(target.projectCategory || 'Slam & Poésie');
        setMetaCreationDate(normalizeIsoDateForInput(target.createdAt));
      } else if (target.kind === 'project_zip') {
        setMetaTitle(target.projectName);
        setMetaTags('');
        setMetaCategory(target.projectCategory || 'Création Studio');
        setMetaCreationDate(normalizeIsoDateForInput(target.createdAt));
      } else {
        setMetaTitle('');
        setMetaTags('');
        setMetaCategory('Collection');
        setMetaCreationDate(new Date().toISOString().slice(0, 10));
      }
    }
  }, [target]);

  const sizeStats = useMemo(() => {
    if (!target) return null;
    const rawBytes =
      target.kind === 'audio'
        ? estimateDataUrlBytes(target.audioData)
        : target.estimatedWavBytes || 0;
    if (rawBytes <= 0) return null;
    const estimatedCompressedBytes = Math.max(8 * 1024, Math.round(rawBytes * 0.16));
    return {
      wavLabel: formatReadableBytes(rawBytes),
      compressedLabel: formatReadableBytes(estimatedCompressedBytes),
    };
  }, [target]);

  if (!target) return null;

  const handleSelectFormat = (fmt: LibraryExportAudioFormat) => {
    setSelectedFormat(fmt);
    setLibraryExportFormatPreference(fmt);
  };

  const handleToggleRichId3 = () => {
    const next = !includeRichId3;
    setIncludeRichId3(next);
    setIncludeRichProjectId3Preference(next);
  };

  const handleConfirm = async () => {
    if (isExporting) return;
    setIncludeRichProjectId3Preference(includeRichId3);
    setIsExporting(true);
    setErrorMessage(null);
    setProgressText(
      selectedFormat === 'mp3'
        ? 'Encodage local MP3 (192 kbps universel) en cours...'
        : selectedFormat === 'm4a'
          ? 'Conversion WAV → M4A (AAC 192 kbps) en cours...'
          : 'Préparation du fichier WAV...'
    );
    try {
      if (target.kind === 'audio') {
        const cleanTitle = metaTitle.trim() || deriveReadableTitleFromFilename(target.audioName);
        const categoryVal = metaCategory.trim() || target.projectCategory || 'Voix Off & Studio';
        const metadata: AudioMetadataOptions = {
          title: cleanTitle,
          artist: 'VoxArt Studio',
          album: target.projectName || 'Bibliothèque VoxArt',
          genre: categoryVal,
          artworkCategory: categoryVal,
          creationDate: metaCreationDate,
          authorBio: includeRichId3 ? getAuthorBioForId3() : undefined,
          includeAuthorDetails: includeRichId3,
          tags: metaTags,
        };
        await onExportSingleAudio({
          audioData: target.audioData,
          audioName: target.audioName,
          exportFormat: selectedFormat,
          convertWavToM4a: selectedFormat === 'm4a',
          metadata,
          onProgress: setProgressText,
        });
      } else {
        await target.onExecute({
          exportFormat: selectedFormat,
          convertWavToM4a: selectedFormat === 'm4a',
          onProgress: setProgressText,
        });
      }
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Erreur lors de l'exportation depuis la bibliothèque.";
      setErrorMessage(msg);
    } finally {
      setIsExporting(false);
      setProgressText('');
    }
  };

  const isArchive = target.kind !== 'audio';
  const hasAudioItems = target.kind === 'audio' || target.audioCount > 0;
  const formatUpper = selectedFormat.toUpperCase();

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
      onClick={() => {
        if (!isExporting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-export-modal-title"
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#89b4fa]/15 border border-[#89b4fa]/35 flex items-center justify-center text-[#89b4fa] shrink-0">
              {isArchive ? <Package className="w-5 h-5" /> : <FileAudio className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3
                id="library-export-modal-title"
                className="text-sm sm:text-base font-bold text-[#cdd6f4] truncate"
              >
                Exporter de la bibliothèque
              </h3>
              <p className="text-xs text-[#a6adc8] truncate">{target.title}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#a6adc8] hover:text-white hover:bg-[#313244] cursor-pointer disabled:opacity-40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary details */}
        <div className="bg-[#181825] border border-[#313244] rounded-xl p-3 space-y-1.5 text-xs">
          {target.kind === 'audio' ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#a6adc8]">Piste sélectionnée</span>
              <span className="font-semibold text-[#cdd6f4] truncate max-w-[200px]">
                {target.audioName}
              </span>
            </div>
          ) : target.kind === 'project_zip' ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#a6adc8]">Contenu de l&apos;archive ZIP</span>
              <span className="font-semibold text-[#cdd6f4] tabular-nums">
                {target.audioCount} audio{target.audioCount > 1 ? 's' : ''} · {target.textCount}{' '}
                script{target.textCount > 1 ? 's' : ''}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#a6adc8]">Contenu du dossier ZIP</span>
              <span className="font-semibold text-[#cdd6f4] tabular-nums">
                {target.projectCount} projet{target.projectCount > 1 ? 's' : ''} ·{' '}
                {target.audioCount} audio{target.audioCount > 1 ? 's' : ''}
              </span>
            </div>
          )}

          {sizeStats && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#313244]/70">
              <span className="text-[#a6adc8]">Poids estimé</span>
              <span className="font-mono text-[11px] text-[#cdd6f4]">
                WAV {sizeStats.wavLabel}
                {selectedFormat !== 'wav' && (
                  <span className="text-[#a6e3a1] font-bold">
                    {' '}
                    → {formatUpper} ~{sizeStats.compressedLabel}
                  </span>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Option ID3 enrichie : Biographie auteur, Date de création, Catégorie de l'œuvre */}
        {hasAudioItems && (
          <div className="bg-[#181825] border border-[#313244] rounded-xl p-3 space-y-2.5">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 space-y-0.5">
                <span className="text-[11px] font-bold text-[#cdd6f4] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                  <span>Métadonnées ID3 de l&apos;auteur &amp; du projet</span>
                </span>
                <p className="text-[10px] text-[#a6adc8] leading-snug">
                  Inclure automatiquement biographie de l&apos;auteur, date de création et catégorie de l&apos;œuvre lors de l&apos;export MP3.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeRichId3}
                disabled={isExporting}
                onClick={handleToggleRichId3}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors shrink-0 cursor-pointer ${
                  includeRichId3
                    ? 'bg-[#f59e0b]/20 border-[#f59e0b]/60 text-[#fbbf24]'
                    : 'bg-[#11111b] border-[#313244] text-[#6c7086]'
                }`}
              >
                {includeRichId3 ? 'Inclus' : 'Désactivé'}
              </button>
            </div>

            {target.kind === 'audio' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-[#313244]/60">
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  disabled={isExporting}
                  placeholder="Titre du morceau"
                  aria-label="Titre du morceau"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] focus:border-[#89b4fa] outline-none text-xs text-[#cdd6f4] placeholder:text-[#6c7086]"
                />
                <input
                  type="text"
                  value={metaTags}
                  onChange={(e) => setMetaTags(e.target.value)}
                  disabled={isExporting}
                  placeholder="Tags (ex: VoxArt, Slam)"
                  aria-label="Tags audio"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] focus:border-[#89b4fa] outline-none text-xs text-[#cdd6f4] placeholder:text-[#6c7086]"
                />
                {includeRichId3 && (
                  <>
                    <input
                      type="text"
                      value={metaCategory}
                      onChange={(e) => setMetaCategory(e.target.value)}
                      disabled={isExporting}
                      placeholder="Catégorie (ex: Slam & Poésie)"
                      aria-label="Catégorie de l'œuvre"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] outline-none text-xs text-[#cdd6f4] placeholder:text-[#6c7086]"
                    />
                    <input
                      type="date"
                      value={metaCreationDate}
                      onChange={(e) => setMetaCreationDate(e.target.value)}
                      disabled={isExporting}
                      aria-label="Date de création"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] outline-none text-xs text-[#cdd6f4] tabular-nums"
                    />
                  </>
                )}
              </div>
            )}

            {target.kind !== 'audio' && includeRichId3 && (
              <div className="pt-1 border-t border-[#313244]/60 text-[10px] text-[#a6adc8] flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  Catégorie : <strong className="text-[#cdd6f4]">{metaCategory}</strong>
                </span>
                <span>
                  Date : <strong className="text-[#cdd6f4] tabular-nums">{metaCreationDate}</strong>
                </span>
                <span>
                  Auteur : <strong className="text-[#fbbf24]">Mamadou Baytir Ndiaye (RidiaLArt)</strong>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Compatible Format Options (MP3 / M4A / WAV) */}
        {hasAudioItems && (
          <div className={`space-y-2 ${isExporting ? 'opacity-60 pointer-events-none' : ''}`}>
            <button
              type="button"
              onClick={() => handleSelectFormat('mp3')}
              className={`w-full text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                selectedFormat === 'mp3'
                  ? 'bg-[#f59e0b]/12 border-[#f59e0b]/60'
                  : 'bg-[#181825] border-[#313244] hover:border-[#45475a]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-1 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    selectedFormat === 'mp3'
                      ? 'border-[#f59e0b] bg-[#f59e0b]'
                      : 'border-[#585b70]'
                  }`}
                >
                  {selectedFormat === 'mp3' && <span className="w-1.5 h-1.5 rounded-full bg-[#11111b]" />}
                </span>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-bold text-[#cdd6f4]">
                      MP3 Universel (192 kbps)
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#f59e0b]/20 text-[#fbbf24] text-[10px] font-extrabold uppercase tracking-wide">
                      <Sparkles className="w-3 h-3" />
                      APK &amp; Téléphone
                    </span>
                  </div>
                  <p className="text-[11px] text-[#a6adc8] leading-relaxed">
                    Encodé localement sans coupure : compatible tous lecteurs Android, iPhone, WhatsApp, CapCut &amp; InShot.
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectFormat('m4a')}
              className={`w-full text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                selectedFormat === 'm4a'
                  ? 'bg-[#a6e3a1]/10 border-[#a6e3a1]/50'
                  : 'bg-[#181825] border-[#313244] hover:border-[#45475a]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-1 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    selectedFormat === 'm4a'
                      ? 'border-[#a6e3a1] bg-[#a6e3a1]'
                      : 'border-[#585b70]'
                  }`}
                >
                  {selectedFormat === 'm4a' && <span className="w-1.5 h-1.5 rounded-full bg-[#11111b]" />}
                </span>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-bold text-[#cdd6f4]">
                      M4A (AAC-LC haute qualité)
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#a6e3a1]/20 text-[#a6e3a1] text-[10px] font-bold uppercase tracking-wide">
                      <Smartphone className="w-3 h-3" />
                      iOS &amp; Android
                    </span>
                  </div>
                  <p className="text-[11px] text-[#a6adc8] leading-relaxed">
                    Convertit automatiquement le WAV en M4A (AAC 192 kbps) pour une lecture native optimale et taille réduite.
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectFormat('wav')}
              className={`w-full text-left rounded-2xl border p-2.5 transition-all cursor-pointer ${
                selectedFormat === 'wav'
                  ? 'bg-[#89b4fa]/10 border-[#89b4fa]/50'
                  : 'bg-[#181825] border-[#313244] hover:border-[#45475a]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    selectedFormat === 'wav'
                      ? 'border-[#89b4fa] bg-[#89b4fa]'
                      : 'border-[#585b70]'
                  }`}
                >
                  {selectedFormat === 'wav' && <span className="w-1.5 h-1.5 rounded-full bg-[#11111b]" />}
                </span>
                <div className="flex-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#cdd6f4]">WAV (Brut 16-bit PCM)</span>
                  {selectedFormat === 'wav' && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#89b4fa] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      Sélectionné
                    </span>
                  )}
                </div>
              </div>
            </button>
          </div>
        )}

        {/* Error state */}
        {errorMessage && (
          <div className="px-3 py-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-300">
            {errorMessage}
          </div>
        )}

        {/* Progress state */}
        {isExporting && progressText && (
          <div className="px-3 py-2.5 rounded-xl bg-[#89b4fa]/10 border border-[#89b4fa]/30 text-xs text-[#89b4fa] flex items-center gap-2 font-medium">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span>{progressText}</span>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl bg-[#181825] border border-[#313244] hover:border-[#45475a] text-xs sm:text-sm font-semibold text-[#a6adc8] hover:text-[#cdd6f4] cursor-pointer disabled:opacity-40"
          >
            Annuler
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleConfirm()}
            className={`flex-1 min-h-[46px] px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all disabled:opacity-60 ${
              selectedFormat === 'mp3'
                ? 'bg-[#f59e0b] hover:brightness-105 text-[#11111b]'
                : selectedFormat === 'm4a' || !hasAudioItems
                  ? 'bg-[#a6e3a1] hover:brightness-105 text-[#11111b]'
                  : 'bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b]'
            }`}
          >
            {isExporting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                <span>Export en cours...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {isArchive
                    ? hasAudioItems
                      ? `Exporter ZIP (Audios ${formatUpper})`
                      : 'Exporter Archive ZIP'
                    : `Exporter en .${formatUpper}`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
