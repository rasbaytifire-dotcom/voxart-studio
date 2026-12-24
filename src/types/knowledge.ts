/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type KemanInstrumentTag =
  | 'kora'
  | 'sabar'
  | 'xalam'
  | 'riti'
  | 'tama'
  | 'balafon'
  | 'flute'
  | 'voix_griot'
  | 'multi'
  | 'aucun';

export type ProtocoleEtapeTag =
  | '1_observation'
  | '2_esquisse'
  | '3_synesthesie'
  | '4_transposition'
  | 'transversal';

export type KnowledgeSourceTag =
  | 'doctrine_ridialart'
  | 'validation_admin'
  | 'contribution_communaute'
  | 'web_verifie'
  | 'starter_pack';

export type KnowledgeMediaType = 'text' | 'image' | 'audio' | 'video';

export type SubmissionStatusTag = 'en_attente' | 'en_analyse' | 'valide' | 'rejete';
export type RawSubmissionStatus = SubmissionStatusTag | 'pending' | 'approved' | 'rejected';

export interface KnowledgeOptionMeta<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
}

export const INSTRUMENT_OPTIONS: ReadonlyArray<KnowledgeOptionMeta<KemanInstrumentTag>> = [
  { id: 'aucun', label: 'Aucun instrument ciblé (Général / Culture)', shortLabel: 'Général' },
  { id: 'kora', label: 'Kora (Harpe-luth 21 cordes)', shortLabel: 'Kora' },
  { id: 'sabar', label: 'Sabar (Tambours wolofs & lebous)', shortLabel: 'Sabar' },
  { id: 'xalam', label: 'Xalam / Khalam (Luth ouest-africain)', shortLabel: 'Xalam' },
  { id: 'riti', label: 'Riti / Nyanyeru (Vièle monocorde peule)', shortLabel: 'Riti' },
  { id: 'tama', label: 'Tama (Tambour d’aisselle parleur)', shortLabel: 'Tama' },
  { id: 'balafon', label: 'Balafon (Xylophone calebasse)', shortLabel: 'Balafon' },
  { id: 'flute', label: 'Flûte peule (Tambin / Serndu)', shortLabel: 'Flûte' },
  { id: 'voix_griot', label: 'Voix, Griot & Taasu (Oralité)', shortLabel: 'Voix / Taasu' },
  { id: 'multi', label: 'Ensemble polyrythmique multi-instruments', shortLabel: 'Multi-instruments' },
];

export const PROTOCOLE_ETAPE_OPTIONS: ReadonlyArray<KnowledgeOptionMeta<ProtocoleEtapeTag>> = [
  { id: 'transversal', label: 'Transversal (Toutes étapes / Doctrine)', shortLabel: 'Transversal' },
  { id: '1_observation', label: 'Étape 1 · Observation & Patrimoine', shortLabel: '1 · Observation' },
  { id: '2_esquisse', label: 'Étape 2 · Esquisse & Déconstruction abstraite', shortLabel: '2 · Esquisse' },
  { id: '3_synesthesie', label: 'Étape 3 · Synesthésie & Polyrythmie plastique', shortLabel: '3 · Synesthésie' },
  { id: '4_transposition', label: 'Étape 4 · Transposition numérique & Montage', shortLabel: '4 · Transposition' },
];

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatusTag, string> = {
  en_attente: 'En attente',
  en_analyse: 'En analyse',
  valide: 'Validé',
  rejete: 'Rejeté',
};

export const KNOWLEDGE_SOURCE_LABELS: Record<KnowledgeSourceTag, string> = {
  doctrine_ridialart: 'Doctrine RidiaLArt',
  validation_admin: 'Validation Admin',
  contribution_communaute: 'Contribution Communauté',
  web_verifie: 'Veille Web Vérifiée',
  starter_pack: 'Pack Initial Keman AI',
};

export function normalizeSubmissionStatus(raw: unknown): SubmissionStatusTag {
  switch (raw) {
    case 'en_analyse':
      return 'en_analyse';
    case 'valide':
    case 'approved':
      return 'valide';
    case 'rejete':
    case 'rejected':
      return 'rejete';
    case 'en_attente':
    case 'pending':
    default:
      return 'en_attente';
  }
}

export function sanitizeSlug(val: unknown, fallback = 'general', maxLen = 50): string {
  if (typeof val !== 'string') return fallback;
  const clean = val
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return clean || fallback;
}

export function normalizeInstrumentTag(val: unknown): KemanInstrumentTag {
  if (typeof val === 'string') {
    const found = INSTRUMENT_OPTIONS.find((opt) => opt.id === val.trim().toLowerCase());
    if (found) return found.id;
  }
  return 'aucun';
}

export function normalizeEtapeProtocole(val: unknown): ProtocoleEtapeTag {
  if (typeof val === 'string') {
    const found = PROTOCOLE_ETAPE_OPTIONS.find((opt) => opt.id === val.trim());
    if (found) return found.id;
  }
  return 'transversal';
}

export function normalizeMediaType(val: unknown): KnowledgeMediaType {
  if (val === 'image' || val === 'audio' || val === 'video' || val === 'text') return val;
  return 'text';
}

export function getInstrumentLabel(tag?: string, short = true): string {
  const found = INSTRUMENT_OPTIONS.find((opt) => opt.id === tag);
  return found ? (short ? found.shortLabel : found.label) : 'Général';
}

export function getEtapeLabel(tag?: string, short = true): string {
  const found = PROTOCOLE_ETAPE_OPTIONS.find((opt) => opt.id === tag);
  return found ? (short ? found.shortLabel : found.label) : 'Transversal';
}

export function getSourceLabel(source?: string): string {
  if (!source) return 'Corpus RidiaLArt';
  return KNOWLEDGE_SOURCE_LABELS[source as KnowledgeSourceTag] || source;
}

export function inferKnowledgeMetadataHeuristic(input: {
  title?: string;
  content?: string;
  category?: string;
  hasImage?: boolean;
  hasAudio?: boolean;
  hasVideo?: boolean;
}): {
  instrument: KemanInstrumentTag;
  etape_protocole: ProtocoleEtapeTag;
  category: string;
  mediaType: KnowledgeMediaType;
} {
  const combined = `${input.title || ''} ${input.content || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const instrumentChecks: Array<[KemanInstrumentTag, RegExp]> = [
    ['kora', /\bkora\b|calebasse.*21 cordes|toumani|ballake|ablaye cissoko|lamine konte/],
    ['sabar', /\bsabar\b|nder\b|mbeng|talmbatt|doudou ndiaye rose|lambe\b|mbalax/],
    ['tama', /\btama\b|tambour d'aisselle|assane thiam|sabador.*tama/],
    ['xalam', /\bxalam\b|\bkhalam\b|samba diabar|ngoni/],
    ['riti', /\briti\b|nyanyeru|viele peule|issakha|dioulde/],
    ['balafon', /\bbalafon\b|lames de bois|kelefa/],
    ['flute', /\bflute\b|tambin|serndu|fulani flute/],
    ['voix_griot', /\bgriot\b|\btaasu\b|\btassu\b|dyeli|djeli|oralite|declamation/],
  ];

  const matchedInstruments = instrumentChecks
    .filter(([, re]) => re.test(combined))
    .map(([id]) => id);

  let instrument: KemanInstrumentTag = 'aucun';
  if (matchedInstruments.length >= 2) {
    instrument = 'multi';
  } else if (matchedInstruments.length === 1) {
    instrument = matchedInstruments[0];
  }

  let etape_protocole: ProtocoleEtapeTag = 'transversal';
  if (/(etape\s*1|observation|patrimoine|organologie|facture|posture|habillement|maitre|heritage)/.test(combined)) {
    etape_protocole = '1_observation';
  } else if (/(etape\s*2|esquisse|deconstruction|geometrie|épure|epure|ligne force|abstrait)/.test(combined)) {
    etape_protocole = '2_esquisse';
  } else if (/(etape\s*3|synesthesie|polyrythmie|palette|vibration|transduction|chromat)/.test(combined)) {
    etape_protocole = '3_synesthesie';
  } else if (/(etape\s*4|transposition|montage|sous-titre|video|prompt|numerique|9:16|16:9)/.test(combined)) {
    etape_protocole = '4_transposition';
  }

  let category = sanitizeSlug(input.category || '', '', 50);
  if (!category) {
    if (/(bogolan|indigo|teinture)/.test(combined)) category = 'bogolan';
    else if (/(attaya|the\b|samovar|trois normes)/.test(combined)) category = 'attaya';
    else if (/(yere|mbubb|tiaya|tubey|costume|vetement|tenue)/.test(combined)) category = 'vestimentaire';
    else if (/(conte|taasu|poeme|slam|recit|oralite)/.test(combined)) category = 'contes';
    else if (instrument !== 'aucun') category = 'organologie';
    else category = 'axes';
  }

  let mediaType: KnowledgeMediaType = 'text';
  if (input.hasVideo) mediaType = 'video';
  else if (input.hasAudio) mediaType = 'audio';
  else if (input.hasImage) mediaType = 'image';

  return {
    instrument,
    etape_protocole,
    category,
    mediaType,
  };
}
