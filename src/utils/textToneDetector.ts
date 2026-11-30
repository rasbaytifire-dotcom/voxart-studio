/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TextToneId =
  | 'empty'
  | 'slam'
  | 'poetic'
  | 'griot'
  | 'professional'
  | 'narrative'
  | 'dramatic'
  | 'educational'
  | 'dynamic'
  | 'neutral';

export interface DetectedTextTone {
  id: TextToneId;
  label: string;
  shortHint: string;
  confidence: 'low' | 'medium' | 'high';
  badgeClass: string;
  dotClass: string;
}

const TONE_META: Record<
  TextToneId,
  Omit<DetectedTextTone, 'confidence'>
> = {
  empty: {
    id: 'empty',
    label: 'En attente',
    shortHint: 'Saisissez du texte pour détecter sa tonalité en temps réel',
    badgeClass: 'bg-[#181825]/80 border-[#313244] text-[#6c7086]',
    dotClass: 'bg-[#6c7086]',
  },
  slam: {
    id: 'slam',
    label: 'Slam',
    shortHint: 'Rythme percutant, scansion orale ou marqueurs scéniques détectés',
    badgeClass: 'bg-[#f59e0b]/15 border-[#f59e0b]/45 text-[#fbbf24]',
    dotClass: 'bg-[#fbbf24]',
  },
  poetic: {
    id: 'poetic',
    label: 'Poétique',
    shortHint: 'Versification, images lyriques ou sonorités poétiques',
    badgeClass: 'bg-[#cba6f7]/15 border-[#cba6f7]/45 text-[#cba6f7]',
    dotClass: 'bg-[#cba6f7]',
  },
  griot: {
    id: 'griot',
    label: 'Griot / Oralité',
    shortHint: 'Oralité ancestrale, taasu ou lexique d’héritage culturel',
    badgeClass: 'bg-[#fab387]/15 border-[#fab387]/45 text-[#fab387]',
    dotClass: 'bg-[#fab387]',
  },
  professional: {
    id: 'professional',
    label: 'Professionnel',
    shortHint: 'Registre formel, corporatif ou structuré pour présentation',
    badgeClass: 'bg-[#89b4fa]/15 border-[#89b4fa]/45 text-[#89b4fa]',
    dotClass: 'bg-[#89b4fa]',
  },
  narrative: {
    id: 'narrative',
    label: 'Narratif',
    shortHint: 'Récit fluide, conte ou narration descriptive',
    badgeClass: 'bg-[#94e2d5]/15 border-[#94e2d5]/45 text-[#94e2d5]',
    dotClass: 'bg-[#94e2d5]',
  },
  dramatic: {
    id: 'dramatic',
    label: 'Dramatique',
    shortHint: 'Tension émotionnelle, suspense ou intensité théâtrale',
    badgeClass: 'bg-[#f38ba8]/15 border-[#f38ba8]/45 text-[#f38ba8]',
    dotClass: 'bg-[#f38ba8]',
  },
  educational: {
    id: 'educational',
    label: 'Éducatif',
    shortHint: 'Ton explicatif, pédagogique ou méthodique',
    badgeClass: 'bg-[#a6e3a1]/15 border-[#a6e3a1]/45 text-[#a6e3a1]',
    dotClass: 'bg-[#a6e3a1]',
  },
  dynamic: {
    id: 'dynamic',
    label: 'Dynamique',
    shortHint: 'Accroche énergique, promotionnelle ou engageante',
    badgeClass: 'bg-[#f9e2af]/15 border-[#f9e2af]/45 text-[#f9e2af]',
    dotClass: 'bg-[#f9e2af]',
  },
  neutral: {
    id: 'neutral',
    label: 'Neutre',
    shortHint: 'Expression naturelle et équilibrée',
    badgeClass: 'bg-[#313244]/70 border-[#45475a] text-[#cdd6f4]',
    dotClass: 'bg-[#94e2d5]',
  },
};

function normalizeForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function countPatternHits(normalized: string, keywords: string[]): number {
  let hits = 0;
  for (const kw of keywords) {
    if (normalized.includes(kw)) {
      hits += 1;
    }
  }
  return hits;
}

const SLAM_KEYWORDS = [
  'slam', 'micro', 'scene', 'rythme', 'cadence', 'scander', 'pav', 'bitume',
  'debout', 'poing', 'voix', 'cri', 'battement', 'pulsation', 'flow', 'tempo',
  'echo', 'fracture', 'resistance', 'verbe', 'frappe', 'inspire', 'souffle fort',
];

const POETIC_KEYWORDS = [
  'poeme', 'poesie', 'etoile', 'etoiles', 'ame', 'coeur', 'lumiere', 'ombre',
  'reve', 'reves', 'horizon', 'aube', 'crepuscule', 'lune', 'soleil', 'ocean',
  'vague', 'fleur', 'larme', 'eternite', 'vers', 'rime', 'chant', 'lyrique',
  'muse', 'celeste', 'silence', 'vent', 'murmure', 'frisson', 'beaute', 'harmonie',
  'poem', 'poetry', 'star', 'soul', 'moon', 'whisper', 'dawn', 'dream',
];

const GRIOT_KEYWORDS = [
  'taasu', 'griot', 'sabar', 'djembe', 'kora', 'balafon', 'calebasse',
  'ancetre', 'ancetres', 'oralite', 'palabre', 'heritage', 'racines', 'aieux',
  'wolof', 'afrique', 'senegal', 'tamtam', 'tam-tam', 'ngewel', 'lignee',
  'benediction', 'conteur', 'initiatique', 'roots', 'afrofuturisme', 'afrofuturism',
];

const PROFESSIONAL_KEYWORDS = [
  'entreprise', 'client', 'clients', 'solution', 'solutions', 'strategie',
  'objectif', 'objectifs', 'partenaire', 'partenaires', 'rapport', 'bonjour',
  'bienvenue', 'merci', 'projet', 'service', 'services', 'qualite', 'equipe',
  'performance', 'croissance', 'innovation', 'direction', 'collaboration',
  'madame', 'monsieur', 'cordialement', 'veuillez', 'reunion', 'presentation',
  'bilan', 'budget', 'analyse', 'business', 'company', 'strategy', 'report',
  'professional', 'meeting', 'welcome', 'revenue',
];

const NARRATIVE_KEYWORDS = [
  'il etait', 'jadis', 'autrefois', 'chapitre', 'histoire', 'recit',
  'legende', 'conte', 'voyage', 'heros', 'royaume', 'village', 'soudain',
  'alors', 'ensuite', 'souvenir', 'memoire', 'chemin', 'sentier', 'personnage',
  'once upon', 'story', 'chapter', 'journey', 'suddenly',
];

const DRAMATIC_KEYWORDS = [
  'destin', 'trahison', 'terrible', 'danger', 'secret', 'combat', 'douleur',
  'obscurite', 'abime', 'tragedie', 'angoisse', 'peur', 'tension', 'menace',
  'tempete', 'orage', 'chaos', 'sang', 'guerre', 'sombre', 'brutal', 'fatal',
  'betrayal', 'darkness', 'storm', 'fate', 'fear', 'war',
];

const EDUCATIONAL_KEYWORDS = [
  'apprendre', 'lecon', 'comprendre', 'methode', 'etape', 'etapes', 'exemple',
  'definition', 'pourquoi', 'comment', 'savoir', 'decouvrir', 'principe',
  'exercice', 'tutoriel', 'astuce', 'conseil', 'guide', 'premierement',
  'deuxiemement', 'formation', 'cours', 'explanation', 'learn', 'tutorial', 'step',
];

const DYNAMIC_KEYWORDS = [
  'nouveau', 'offre', 'decouvrez', 'incroyable', 'profitez', 'gratuit',
  'exclusif', 'maintenant', 'cliquez', 'rejoignez', 'boostez', 'transformez',
  'record', 'vite', 'urgent', 'promo', 'lancement', 'exceptionnel',
  'discover', 'launch', 'exclusive', 'amazing', 'today', 'join now',
];

/**
 * Détecte instantanément la tonalité dominante d'un texte en cours de frappe.
 * Fonction pure et synchrone (< 1 ms), adaptée au temps réel sans appel réseau.
 */
export function detectTextToneRealTime(rawText: string): DetectedTextTone {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ...TONE_META.empty, confidence: 'low' };
  }

  const normalized = normalizeForMatch(trimmed);
  const words = normalized.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const lineCount = lines.length;
  const avgWordsPerLine = lineCount > 0 ? wordCount / lineCount : wordCount;

  // Marqueurs prosodiques / scéniques ([respiration], [emphase], [pause], [murmure], etc.)
  const stageMarkers =
    trimmed.match(/\[(respiration|pause|silence|emphase|fort|murmure|crescendo|lent|rapide|\/[^\]]+)\]/gi) || [];
  const exclamationCount = (trimmed.match(/!/g) || []).length;
  const dialogueMarks = (trimmed.match(/[«»]/g) || []).length + (trimmed.match(/^[-—]\s+/gm) || []).length;
  const numberedSteps = (trimmed.match(/^\s*\d+[.)]\s+/gm) || []).length;

  // Détection basique d'assonance / rimes sur fins de lignes pour la poésie/slam
  let rhymePairs = 0;
  if (lines.length >= 2) {
    const endings = lines
      .map((l) =>
        normalizeForMatch(l)
          .replace(/[^a-z]+$/g, '')
          .slice(-2)
      )
      .filter((end) => end.length === 2);
    for (let i = 1; i < endings.length; i++) {
      if (endings[i] === endings[i - 1] || (i >= 2 && endings[i] === endings[i - 2])) {
        rhymePairs += 1;
      }
    }
  }

  const scores: Record<Exclude<TextToneId, 'empty' | 'neutral'>, number> = {
    slam: 0,
    poetic: 0,
    griot: 0,
    professional: 0,
    narrative: 0,
    dramatic: 0,
    educational: 0,
    dynamic: 0,
  };

  scores.slam += countPatternHits(normalized, SLAM_KEYWORDS) * 2.2;
  scores.poetic += countPatternHits(normalized, POETIC_KEYWORDS) * 2.0;
  scores.griot += countPatternHits(normalized, GRIOT_KEYWORDS) * 2.8;
  scores.professional += countPatternHits(normalized, PROFESSIONAL_KEYWORDS) * 2.3;
  scores.narrative += countPatternHits(normalized, NARRATIVE_KEYWORDS) * 2.1;
  scores.dramatic += countPatternHits(normalized, DRAMATIC_KEYWORDS) * 2.2;
  scores.educational += countPatternHits(normalized, EDUCATIONAL_KEYWORDS) * 2.2;
  scores.dynamic += countPatternHits(normalized, DYNAMIC_KEYWORDS) * 2.2;

  // Indices structurels
  if (stageMarkers.length > 0) {
    scores.slam += stageMarkers.length * 2.6;
    scores.poetic += stageMarkers.length * 0.8;
  }

  if (lineCount >= 3 && avgWordsPerLine <= 11) {
    if (rhymePairs >= 1 || exclamationCount >= 2 || stageMarkers.length > 0) {
      scores.slam += 2.2;
    }
    scores.poetic += 2.4;
  }

  if (rhymePairs >= 1) {
    scores.poetic += rhymePairs * 1.4;
    scores.slam += rhymePairs * 1.1;
  }

  if (exclamationCount >= 2) {
    scores.dynamic += Math.min(3, exclamationCount * 0.9);
    scores.slam += Math.min(2.5, exclamationCount * 0.7);
  }

  if (dialogueMarks >= 2) {
    scores.narrative += 2.0;
  }

  if (numberedSteps >= 2) {
    scores.educational += 3.0;
  }

  // Phrases structurées longues sans versification ni ponctuation théâtrale -> bonus léger pro/narratif
  const sentencePunctuation = (trimmed.match(/[.?!]/g) || []).length;
  if (lineCount <= 2 && wordCount >= 18 && sentencePunctuation >= 2 && scores.professional > 0) {
    scores.professional += 1.5;
  }

  let bestTone: Exclude<TextToneId, 'empty' | 'neutral'> | null = null;
  let bestScore = 0;

  const toneKeys = Object.keys(scores) as Array<Exclude<TextToneId, 'empty' | 'neutral'>>;
  for (const tone of toneKeys) {
    if (scores[tone] > bestScore) {
      bestScore = scores[tone];
      bestTone = tone;
    }
  }

  if (!bestTone || bestScore < 1.5) {
    return {
      ...TONE_META.neutral,
      confidence: wordCount >= 6 ? 'medium' : 'low',
    };
  }

  const confidence: DetectedTextTone['confidence'] =
    bestScore >= 5 ? 'high' : bestScore >= 2.6 ? 'medium' : 'low';

  return {
    ...TONE_META[bestTone],
    confidence,
  };
}
