/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  Replace,
  Search,
  X,
} from 'lucide-react';
import {
  LibraryProjectData,
  MEDIA_SUBCATEGORY_LIST,
  MediaMacroType,
  MediaSubCategory,
  getSubCategoryMeta,
  inferMediaSubCategory,
} from '../types/media';
import { ResolvedImage } from './ResolvedMedia';

export interface PickedLibraryMediaItem {
  macroType: MediaMacroType;
  subCategory: MediaSubCategory;
  projectName: string;
  id: number;
  name: string;
  dataOrContent: string;
  thumbnail?: string;
  insertMode?: 'replace' | 'insert';
}

interface LibraryMediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  library: Record<string, LibraryProjectData>;
  activeProject: string;
  title: string;
  allowedMacroTypes: MediaMacroType[];
  initialSubCategory?: MediaSubCategory | 'all';
  allowInsertModeForText?: boolean;
  onSelect: (item: PickedLibraryMediaItem) => void;
}

export const LibraryMediaPickerModal: React.FC<LibraryMediaPickerModalProps> = ({
  isOpen,
  onClose,
  library,
  activeProject,
  title,
  allowedMacroTypes,
  initialSubCategory = 'all',
  allowInsertModeForText = true,
  onSelect,
}) => {
  const projectNames = useMemo(() => Object.keys(library || {}), [library]);
  const [scope, setScope] = useState<'current' | 'all' | string>(
    activeProject && library?.[activeProject] ? 'current' : 'all'
  );
  const [subFilter, setSubFilter] = useState<MediaSubCategory | 'all'>(initialSubCategory);
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setSubFilter(initialSubCategory);
      setScope(activeProject && library?.[activeProject] ? 'current' : 'all');
      setSearchQuery('');
    }
  }, [isOpen, initialSubCategory, activeProject]);

  const availableSubCategories = useMemo(
    () => MEDIA_SUBCATEGORY_LIST.filter((m) => allowedMacroTypes.includes(m.macroType)),
    [allowedMacroTypes]
  );

  const flatItems = useMemo(() => {
    const targetProjects =
      scope === 'current'
        ? activeProject && library?.[activeProject]
          ? [activeProject]
          : []
        : scope === 'all'
          ? projectNames
          : library?.[scope]
            ? [scope]
            : [];

    const out: PickedLibraryMediaItem[] = [];

    targetProjects.forEach((projName) => {
      const proj = library[projName];
      if (!proj) return;

      if (allowedMacroTypes.includes('audios')) {
        (proj.audios || []).forEach((a) => {
          if (!a?.data || a.data === '__LOCAL_ONLY__') return;
          const sub = inferMediaSubCategory('audios', a.name, a.subCategory);
          out.push({
            macroType: 'audios',
            subCategory: sub,
            projectName: projName,
            id: a.id,
            name: a.name,
            dataOrContent: a.data,
          });
        });
      }

      if (allowedMacroTypes.includes('texts')) {
        (proj.texts || []).forEach((t) => {
          if (!t?.content) return;
          const sub = inferMediaSubCategory('texts', t.name, t.subCategory);
          out.push({
            macroType: 'texts',
            subCategory: sub,
            projectName: projName,
            id: t.id,
            name: t.name,
            dataOrContent: t.content,
          });
        });
      }

      if (allowedMacroTypes.includes('images')) {
        (proj.images || []).forEach((img) => {
          if (!img?.data || img.data === '__LOCAL_ONLY__') return;
          const sub = inferMediaSubCategory('images', img.name, img.subCategory);
          out.push({
            macroType: 'images',
            subCategory: sub,
            projectName: projName,
            id: img.id,
            name: img.name,
            dataOrContent: img.data,
            thumbnail: img.thumbnail,
          });
        });
      }

      if (allowedMacroTypes.includes('videos')) {
        (proj.videos || []).forEach((v) => {
          if (!v?.data || v.data === '__LOCAL_ONLY__') return;
          const sub = inferMediaSubCategory('videos', v.name, v.subCategory);
          out.push({
            macroType: 'videos',
            subCategory: sub,
            projectName: projName,
            id: v.id,
            name: v.name,
            dataOrContent: v.data,
          });
        });
      }
    });

    const q = searchQuery.trim().toLowerCase();
    return out.filter((item) => {
      if (subFilter !== 'all' && item.subCategory !== subFilter) return false;
      if (!q) return true;
      const meta = getSubCategoryMeta(item.subCategory);
      return (
        item.name.toLowerCase().includes(q) ||
        item.projectName.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        (item.macroType === 'texts' && item.dataOrContent.toLowerCase().includes(q))
      );
    });
  }, [library, projectNames, scope, activeProject, allowedMacroTypes, subFilter, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88vh] flex flex-col bg-[#1e1e2e] border-t sm:border border-[#313244] rounded-t-3xl sm:rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#45475a] rounded-full mx-auto sm:hidden shrink-0" />

        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#cdd6f4] flex items-center gap-2 truncate">
              <FolderOpen className="w-4 h-4 text-[#f59e0b] shrink-0" />
              <span className="truncate">{title}</span>
            </h3>
            <p className="text-[11px] text-[#a6adc8]">
              Choisissez dans le projet actif ou parmi tous vos projets enregistrés.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sélecteur Projet actif vs Tous les projets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#11111b] border border-[#313244]">
            <button
              type="button"
              onClick={() => setScope('current')}
              disabled={!activeProject || !library?.[activeProject]}
              className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 truncate ${
                scope === 'current'
                  ? 'bg-[#f59e0b] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              Projet actuel
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-[#89b4fa] text-[#11111b]'
                  : 'text-[#a6adc8] hover:text-[#cdd6f4]'
              }`}
            >
              Tous les projets
            </button>
          </div>

          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="Filtrer par projet"
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#11111b] border border-[#313244] text-xs font-semibold text-[#cdd6f4] cursor-pointer"
          >
            {activeProject && library?.[activeProject] && (
              <option value="current">Projet actif ({activeProject})</option>
            )}
            <option value="all">Tous les projets ({projectNames.length})</option>
            {projectNames.map((p) => (
              <option key={p} value={p}>
                Projet : {p}
              </option>
            ))}
          </select>
        </div>

        {/* Barre de recherche */}
        <div className="relative shrink-0">
          <Search className="w-4 h-4 text-[#a6adc8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par titre, projet, catégorie..."
            className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#89b4fa] focus:outline-none text-xs text-[#cdd6f4] placeholder:text-[#6c7086]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#a6adc8] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filtres par sous-catégorie */}
        {availableSubCategories.length > 1 && (
          <div className="flex flex-wrap gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSubFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                subFilter === 'all'
                  ? 'bg-[#89b4fa] text-[#11111b] border-[#89b4fa]'
                  : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Tout</span>
            </button>
            {availableSubCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSubFilter(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  subFilter === cat.id
                    ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-[#cdd6f4]'
                }`}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>
        )}

        {/* Liste des résultats */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[180px]">
          {flatItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#a6adc8] bg-[#11111b] rounded-xl border border-[#313244]">
              Aucun élément disponible pour cette sélection.
            </div>
          ) : (
            flatItems.map((item) => {
              const meta = getSubCategoryMeta(item.subCategory);
              const isText = item.macroType === 'texts';
              const isImage = item.macroType === 'images';
              const isVideo = item.macroType === 'videos';

              return (
                <div
                  key={`${item.projectName}-${item.macroType}-${item.id}`}
                  className="p-2.5 rounded-xl bg-[#11111b] border border-[#313244] hover:border-[#89b4fa]/50 flex items-center justify-between gap-2.5 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {isImage ? (
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#181825] border border-[#313244] shrink-0 flex items-center justify-center">
                        <ResolvedImage
                          src={item.dataOrContent}
                          thumbnail={item.thumbnail}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${meta.badgeClass}`}
                      >
                        {isVideo ? (
                          <Film className="w-4 h-4" />
                        ) : isText ? (
                          <FileText className="w-4 h-4" />
                        ) : (
                          <Music className="w-4 h-4" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#cdd6f4] truncate max-w-[190px] sm:max-w-[260px]">
                          {item.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${meta.badgeClass}`}
                        >
                          {meta.shortLabel}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#a6adc8] truncate">
                        Projet : {item.projectName}
                        {isText ? ` · ${item.dataOrContent.replace(/\s+/g, ' ').slice(0, 60)}` : ''}
                      </div>
                    </div>
                  </div>

                  {isText && allowInsertModeForText ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect({ ...item, insertMode: 'insert' });
                          onClose();
                        }}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Ajouter à la suite du texte actuel"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Insérer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect({ ...item, insertMode: 'replace' });
                          onClose();
                        }}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Remplacer le texte actuel"
                      >
                        <Replace className="w-3 h-3" />
                        <span>Charger</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item);
                        onClose();
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Choisir
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
