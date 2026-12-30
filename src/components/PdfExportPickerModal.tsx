import React, { useEffect, useMemo, useState } from 'react';
import { Check, FileDown, FileText, RefreshCw, X } from 'lucide-react';
import { PdfTextDocumentItem, exportTextsToStructuredPdf } from '../utils/pdfExport';

interface PdfExportPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableItems: PdfTextDocumentItem[];
  defaultTitle?: string;
  initialProjectFilter?: string;
}

export const PdfExportPickerModal: React.FC<PdfExportPickerModalProps> = ({
  isOpen,
  onClose,
  availableItems,
  defaultTitle = 'Recueil de Textes — Studio RidiaLArt-Vision',
  initialProjectFilter = 'all',
}) => {
  const [projectFilter, setProjectFilter] = useState<string>(initialProjectFilter);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [docTitle, setDocTitle] = useState<string>(defaultTitle);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const projects = useMemo(() => {
    const set = new Set<string>();
    availableItems.forEach((it) => {
      if (it.projectName) set.add(it.projectName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [availableItems]);

  const filteredItems = useMemo(() => {
    if (projectFilter === 'all') return availableItems;
    return availableItems.filter((it) => it.projectName === projectFilter);
  }, [availableItems, projectFilter]);

  useEffect(() => {
    if (!isOpen) return;
    setProjectFilter(initialProjectFilter || 'all');
    setDocTitle(
      initialProjectFilter && initialProjectFilter !== 'all'
        ? initialProjectFilter
        : defaultTitle
    );
    setError(null);
    const list =
      initialProjectFilter && initialProjectFilter !== 'all'
        ? availableItems.filter((it) => it.projectName === initialProjectFilter)
        : availableItems;
    setSelectedIds(new Set(list.map((it) => `${it.projectName}::${it.id}`)));
  }, [isOpen, initialProjectFilter, defaultTitle, availableItems]);

  if (!isOpen) return null;

  const keyFor = (it: PdfTextDocumentItem) => `${it.projectName}::${it.id}`;

  const toggleItem = (it: PdfTextDocumentItem) => {
    const k = keyFor(it);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredItems.map(keyFor)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const selectedItems = availableItems.filter((it) => selectedIds.has(keyFor(it)));

  const handleExport = async () => {
    if (selectedItems.length === 0) {
      setError('Sélectionnez au moins un fichier texte.');
      return;
    }
    setIsExporting(true);
    setError(null);
    try {
      await exportTextsToStructuredPdf({
        documentTitle:
          docTitle.trim() ||
          (selectedItems.length === 1 ? selectedItems[0].title : 'Recueil_VoxArt_Studio'),
        items: selectedItems,
        includeToc: selectedItems.length > 1,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération du PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-[#1e1e2e] border border-[#313244] rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileDown className="w-5 h-5 text-[#f59e0b]" />
            <div>
              <h3 className="text-sm font-bold text-[#cdd6f4]">Exporter en PDF structuré</h3>
              <p className="text-[11px] text-[#a6adc8]">
                En-tête officiel Studio RidiaLArt-Vision + sommaire automatique
              </p>
            </div>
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

        <input
          type="text"
          value={docTitle}
          onChange={(e) => setDocTitle(e.target.value)}
          placeholder="Titre du document PDF"
          className="w-full min-h-[40px] px-3 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] focus:outline-none text-xs font-semibold text-[#cdd6f4]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => {
              const nextProj = e.target.value;
              setProjectFilter(nextProj);
              if (nextProj !== 'all') {
                setDocTitle(nextProj);
              }
            }}
            className="flex-1 min-w-[140px] min-h-[38px] px-3 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
          >
            <option value="all">Tous les projets ({availableItems.length})</option>
            {projects.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={selectAllFiltered}
            className="min-h-[38px] px-3 rounded-xl bg-[#313244] text-[#cdd6f4] text-[11px] font-semibold cursor-pointer"
          >
            Tout cocher
          </button>
          <button
            type="button"
            onClick={clearSelection}
            className="min-h-[38px] px-3 rounded-xl bg-[#181825] border border-[#313244] text-[#a6adc8] text-[11px] font-semibold cursor-pointer"
          >
            Aucun
          </button>
        </div>

        <div className="flex-1 min-h-[140px] max-h-[42vh] overflow-y-auto space-y-1.5 pr-1">
          {filteredItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6c7086]">
              Aucun texte disponible dans ce filtre.
            </div>
          ) : (
            filteredItems.map((it) => {
              const checked = selectedIds.has(keyFor(it));
              return (
                <button
                  key={keyFor(it)}
                  type="button"
                  onClick={() => toggleItem(it)}
                  className={`w-full p-2.5 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#f59e0b]/12 border-[#f59e0b]/50'
                      : 'bg-[#181825] border-[#313244] hover:border-[#45475a]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-[#f59e0b] border-[#f59e0b] text-[#11111b]'
                        : 'border-[#585b70]'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                  <FileText className="w-4 h-4 text-[#89b4fa] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#cdd6f4] truncate">
                      {it.title}
                    </div>
                    <div className="text-[10px] text-[#a6adc8] truncate">
                      {it.projectName}
                      {it.typeLabel ? ` · ${it.typeLabel}` : ''}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {error && (
          <div className="p-2 rounded-xl bg-red-500/15 border border-red-500/40 text-[11px] text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={isExporting || selectedItems.length === 0}
          onClick={() => void handleExport()}
          className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#11111b] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {isExporting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Génération du PDF...</span>
            </>
          ) : (
            <>
              <FileDown className="w-4 h-4" />
              <span>
                Exporter {selectedItems.length} texte{selectedItems.length > 1 ? 's' : ''} en PDF
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
