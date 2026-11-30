/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MediaMacroType = 'audios' | 'texts' | 'videos' | 'images';

export type MediaSubCategory =
  | 'voix_off'
  | 'musique'
  | 'fond_sonore'
  | 'mix'
  | 'photo'
  | 'illustration'
  | 'script'
  | 'sous_titres'
  | 'video';

export interface LibraryAudioItem {
  id: number;
  name: string;
  data: string;
  subCategory?: MediaSubCategory;
  tags?: string[];
  createdAt?: string;
}

export interface LibraryTextItem {
  id: number;
  name: string;
  content: string;
  subCategory?: MediaSubCategory;
  tags?: string[];
  createdAt?: string;
}

export interface LibraryVideoItem {
  id: number;
  name: string;
  data: string;
  subCategory?: MediaSubCategory;
  tags?: string[];
  createdAt?: string;
}

export interface LibraryImageItem {
  id: number;
  name: string;
  data: string;
  thumbnail?: string;
  subCategory?: MediaSubCategory;
  tags?: string[];
  createdAt?: string;
}

export interface LibraryProjectData {
  audios: LibraryAudioItem[];
  texts: LibraryTextItem[];
  videos?: LibraryVideoItem[];
  images?: LibraryImageItem[];
  category?: string;
  folderPath?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SubCategoryMeta {
  id: MediaSubCategory;
  label: string;
  shortLabel: string;
  macroType: MediaMacroType;
  badgeClass: string;
}

export const MEDIA_SUBCATEGORY_LIST: SubCategoryMeta[] = [
  {
    id: 'voix_off',
    label: 'Voix Off',
    shortLabel: 'Voix Off',
    macroType: 'audios',
    badgeClass: 'bg-[#89b4fa]/15 text-[#89b4fa] border-[#89b4fa]/30',
  },
  {
    id: 'musique',
    label: 'Musique / Rythme',
    shortLabel: 'Musique',
    macroType: 'audios',
    badgeClass: 'bg-[#f59e0b]/15 text-[#fbbf24] border-[#f59e0b]/30',
  },
  {
    id: 'fond_sonore',
    label: 'Fond Sonore',
    shortLabel: 'Fond sonore',
    macroType: 'audios',
    badgeClass: 'bg-[#94e2d5]/15 text-[#94e2d5] border-[#94e2d5]/30',
  },
  {
    id: 'mix',
    label: 'Mix Final',
    shortLabel: 'Mix',
    macroType: 'audios',
    badgeClass: 'bg-[#a6e3a1]/15 text-[#a6e3a1] border-[#a6e3a1]/30',
  },
  {
    id: 'photo',
    label: 'Photo',
    shortLabel: 'Photo',
    macroType: 'images',
    badgeClass: 'bg-[#fab387]/15 text-[#fab387] border-[#fab387]/30',
  },
  {
    id: 'illustration',
    label: 'Illustration',
    shortLabel: 'Illustration',
    macroType: 'images',
    badgeClass: 'bg-[#f9e2af]/15 text-[#f9e2af] border-[#f9e2af]/30',
  },
  {
    id: 'script',
    label: 'Script / Poème',
    shortLabel: 'Script',
    macroType: 'texts',
    badgeClass: 'bg-[#cba6f7]/15 text-[#cba6f7] border-[#cba6f7]/30',
  },
  {
    id: 'sous_titres',
    label: 'Sous-titres SRT',
    shortLabel: 'Sous-titres',
    macroType: 'texts',
    badgeClass: 'bg-[#74c7ec]/15 text-[#74c7ec] border-[#74c7ec]/30',
  },
  {
    id: 'video',
    label: 'Vidéo',
    shortLabel: 'Vidéo',
    macroType: 'videos',
    badgeClass: 'bg-[#f38ba8]/15 text-[#f38ba8] border-[#f38ba8]/30',
  },
];

const META_BY_ID: Record<MediaSubCategory, SubCategoryMeta> = MEDIA_SUBCATEGORY_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MediaSubCategory, SubCategoryMeta>
);

export function getSubCategoryMeta(subCategory: MediaSubCategory): SubCategoryMeta {
  return META_BY_ID[subCategory];
}

export function inferMediaSubCategory(
  macroType: MediaMacroType,
  name: string,
  explicit?: MediaSubCategory
): MediaSubCategory {
  if (explicit && META_BY_ID[explicit]) return explicit;
  const lower = (name || '').toLowerCase();

  if (macroType === 'videos') return 'video';

  if (macroType === 'images') {
    if (lower.includes('illustration') || lower.includes('visuel') || lower.includes('cover') || lower.includes('artwork')) {
      return 'illustration';
    }
    return 'photo';
  }

  if (macroType === 'texts') {
    if (lower.includes('srt') || lower.includes('sous-titre') || lower.includes('subtitle')) {
      return 'sous_titres';
    }
    return 'script';
  }

  // audios
  if (lower.includes('mix') || lower.includes('master')) {
    return 'mix';
  }
  if (
    lower.includes('fond') ||
    lower.includes('ambiance') ||
    lower.includes('soundscape') ||
    lower.includes('pluie') ||
    lower.includes('nature') ||
    lower.includes('nuit')
  ) {
    return 'fond_sonore';
  }
  if (
    lower.includes('[rythme]') ||
    lower.includes('rythme') ||
    lower.includes('musique') ||
    lower.includes('beat') ||
    lower.includes('instrumental') ||
    lower.includes('kora') ||
    lower.includes('djemb') ||
    lower.includes('balafon') ||
    lower.includes('tama')
  ) {
    return 'musique';
  }
  return 'voix_off';
}
