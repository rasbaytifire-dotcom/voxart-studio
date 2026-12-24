/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { KemanInstrumentTag } from '../types/knowledge';
import type {
  SlideAnimationStyle,
  SlideEffectStyle,
  SlideTransitionStyle,
} from '../utils/subtitleSettings';

export interface PlasticTransductionRule {
  instrument: KemanInstrumentTag;
  label: string;
  regionOrigin: string;
  executionPosture: string;
  acousticSignature: string;
  bpmRange: [number, number];
  paletteHex: [string, string, string];
  dominantForms: string;
  textures: string;
  lowEnergy: {
    transition: SlideTransitionStyle;
    animation: SlideAnimationStyle;
    effect: SlideEffectStyle;
    intensity: number;
  };
  mediumEnergy: {
    transition: SlideTransitionStyle;
    animation: SlideAnimationStyle;
    effect: SlideEffectStyle;
    intensity: number;
  };
  highEnergy: {
    transition: SlideTransitionStyle;
    animation: SlideAnimationStyle;
    effect: SlideEffectStyle;
    intensity: number;
  };
  recommendedCutIntervalSec: [number, number];
}

export const RIDIALART_INSTRUMENT_ONTOLOGY: Record<string, PlasticTransductionRule> = {
  sabar: {
    instrument: 'sabar',
    label: 'Sabar (Nder, Mbëng-mbëng, Talmbatt)',
    regionOrigin: 'Pays Wolof & Lébou (Dakar, Cayor, Sine-Saloum)',
    executionPosture: 'Debout ou incliné en avant, frappe mixte baguette (galan) + main nue ouverte, tension musculaire dynamique.',
    acousticSignature: 'Transitoires secs et claquants (800–4000 Hz) avec contretemps polyrythmiques rapides.',
    bpmRange: [110, 155],
    paletteHex: ['#f59e0b', '#dc2626', '#11111b'],
    dominantForms: 'Triangles obliques, ruptures angulaires, éclairs asymétriques et faisceaux dynamiques.',
    textures: 'Bois de dimb nervuré, cuir tendu par chevilles, éclats dorés et braises numériques.',
    lowEnergy: { transition: 'whip_pan', animation: 'handheld_doc', effect: 'ridia_kente_hologram', intensity: 65 },
    mediumEnergy: { transition: 'beat_pump_cut', animation: 'beat_bump_in', effect: 'beat_strobe_gold', intensity: 78 },
    highEnergy: { transition: 'shake_cut', animation: 'quake_hard', effect: 'effect_quake_blur', intensity: 88 },
    recommendedCutIntervalSec: [1.6, 2.8],
  },
  kora: {
    instrument: 'kora',
    label: 'Kora (Harpe-luth 21 cordes)',
    regionOrigin: 'Casamance, Haute-Gambie, Empire du Kaabu',
    executionPosture: 'Assis en stabilité droite, calebasse en appui frontal, pouces et index en pincement bilatéral en miroir.',
    acousticSignature: 'Arpèges cristallins continus, résonance chaude de grande calebasse (180–900 Hz), faible brutalité transitoire.',
    bpmRange: [76, 118],
    paletteHex: ['#fbbf24', '#38bdf8', '#1e1b4b'],
    dominantForms: 'Cercles concentriques, spirales d’or, fils lumineux tendus et géométrie sacrée symétrique.',
    textures: 'Poussière d’or fluide, calebasse vernie, circuits cyan bioluminescents.',
    lowEnergy: { transition: 'solar_gold_eclipse', animation: 'orbit_drift', effect: 'ridia_ancestral_aura', intensity: 62 },
    mediumEnergy: { transition: 'fade', animation: 'float', effect: 'ridia_sacred_geo', intensity: 74 },
    highEnergy: { transition: 'kaleido_flip', animation: 'pulse_beat', effect: 'ridia_solar_gold', intensity: 82 },
    recommendedCutIntervalSec: [3.2, 5.2],
  },
  xalam: {
    instrument: 'xalam',
    label: 'Xalam / Khalam (Luth ouest-africain)',
    regionOrigin: 'Fouta-Toro, Cayor, Baol, Djolof',
    executionPosture: 'Assis, manche incliné contre le buste, main droite percutant la peau de la caisse tout en pinçant les cordes.',
    acousticSignature: 'Attaques sèches pincées suivies d’harmoniques brèves et narratives, phrasé proche de la parole.',
    bpmRange: [84, 128],
    paletteHex: ['#d97706', '#fef3c7', '#1c0f04'],
    dominantForms: 'Lignes tendues obliques, ellipses serrées et calligraphies sonores rythmées.',
    textures: 'Cuir tanné, bois sculpté patiné, trame de fils d’ambre.',
    lowEnergy: { transition: 'blur_dissolve', animation: 'ken_burns_in', effect: 'warm_cinema', intensity: 60 },
    mediumEnergy: { transition: 'wipe', animation: 'pan_right', effect: 'kodachrome_gold', intensity: 70 },
    highEnergy: { transition: 'zoom_blur_rush', animation: 'jolt_snap', effect: 'ridia_solar_gold', intensity: 78 },
    recommendedCutIntervalSec: [2.4, 4.0],
  },
  riti: {
    instrument: 'riti',
    label: 'Riti / Nyanyeru (Vièle monocorde peule)',
    regionOrigin: 'Ferlo, Fouta-Toro, Sénégal oriental',
    executionPosture: 'Assis ou debout immobile, archet courbe frottant l’unique corde de crin contre l’épaule ou la poitrine.',
    acousticSignature: 'Soutien continu frotté (glissandos, vibratos plaintifs 400–2500 Hz), rares transitoires brusques.',
    bpmRange: [65, 102],
    paletteHex: ['#a855f7', '#f59e0b', '#090d16'],
    dominantForms: 'Courbes continues ondulantes, rubans calligraphiques flottants et horizons épurés.',
    textures: 'Crin tendu, soie lumineuse, voile brumeux sahélien et halos nocturnes.',
    lowEnergy: { transition: 'fade', animation: 'fade_breathe', effect: 'ridia_ancestral_aura', intensity: 65 },
    mediumEnergy: { transition: 'blur_dissolve', animation: 'pendulum_tilt', effect: 'soft_dream', intensity: 70 },
    highEnergy: { transition: 'iris_reveal', animation: 'vertigo_dolly', effect: 'biolum_prism', intensity: 76 },
    recommendedCutIntervalSec: [3.6, 5.8],
  },
  tama: {
    instrument: 'tama',
    label: 'Tama (Tambour d’aisselle parleur)',
    regionOrigin: 'Sénégal (Pays Wolof, Sérère, Mandingue)',
    executionPosture: 'Calé sous le bras gauche, pression modulée du coude sur les lanières tandis que la mailloche courbe frappe la peau.',
    acousticSignature: 'Inflexions tonales glissées (pitch-bend organique) reproduisant les tons linguistiques et appels fulgurants.',
    bpmRange: [95, 145],
    paletteHex: ['#fbbf24', '#ec4899', '#181825'],
    dominantForms: 'Ondes elliptiques extensibles, anneaux vibratoires en contraction/dilatation.',
    textures: 'Lanières tendues, motifs géométriques vibrants, échos chromatiques synchronisés.',
    lowEnergy: { transition: 'slide', animation: 'beat_swing_lr', effect: 'ridia_vibranium_grid', intensity: 68 },
    mediumEnergy: { transition: 'kente_wipe', animation: 'beat_bounce_v', effect: 'beat_flash_color', intensity: 78 },
    highEnergy: { transition: 'spin_cut', animation: 'jump_zoom', effect: 'beat_shockwave', intensity: 86 },
    recommendedCutIntervalSec: [1.8, 3.0],
  },
  balafon: {
    instrument: 'balafon',
    label: 'Balafon (Xylophone sur calebasses)',
    regionOrigin: 'Casamance, Sénégal oriental, Mandé',
    executionPosture: 'Assis face aux lames de bois de vène disposées en trapèze, deux maillets caoutchoutés frappant en polyphonie.',
    acousticSignature: 'Impacts boisés clairs et rebondissants avec résonance ronde des calebasses graduées.',
    bpmRange: [92, 134],
    paletteHex: ['#f59e0b', '#10b981', '#1c1917'],
    dominantForms: 'Grilles scalaires graduées, mosaïques en escalier, percussions lumineuses étagées.',
    textures: 'Bois de vène chaud, éclats émeraude & or, géométrie Kente structurée.',
    lowEnergy: { transition: 'kente_wipe', animation: 'pan_left', effect: 'ridia_kente_hologram', intensity: 65 },
    mediumEnergy: { transition: 'split_curtain', animation: 'beat_bounce_v', effect: 'warm_cinema', intensity: 75 },
    highEnergy: { transition: 'beat_pump_cut', animation: 'jump_zoom', effect: 'beat_strobe_gold', intensity: 84 },
    recommendedCutIntervalSec: [2.0, 3.4],
  },
  flute: {
    instrument: 'flute',
    label: 'Flûte peule (Tambin / Serndu)',
    regionOrigin: 'Fouta-Toro, Ferlo, Guinée/Sénégal',
    executionPosture: 'Debout ou assis en ouverture respiratoire, souffle oblique combiné à une vocalisation gutturale subtile.',
    acousticSignature: 'Souffle aérien traversier, fréquences aiguës pures (1000–3500 Hz) entrecoupées de respirations.',
    bpmRange: [72, 114],
    paletteHex: ['#38bdf8', '#fde68a', '#0f172a'],
    dominantForms: 'Trajectoires ascendantes, colonnes d’air translucides et rayons obliques légers.',
    textures: 'Brume dorée, poussière galactique et lumière anamorphique.',
    lowEnergy: { transition: 'fade', animation: 'crane_up', effect: 'mist_veil', intensity: 58 },
    mediumEnergy: { transition: 'solar_gold_eclipse', animation: 'float', effect: 'anamorphic_flare', intensity: 68 },
    highEnergy: { transition: 'film_burn', animation: 'orbit_drift', effect: 'ridia_sun_ra_cosmos', intensity: 78 },
    recommendedCutIntervalSec: [2.8, 4.8],
  },
  voix_griot: {
    instrument: 'voix_griot',
    label: 'Voix, Griot & Taasu (Oralité sénégalaise)',
    regionOrigin: 'Sénégal — Répertoire oral Wolof, Sérère, Pulaar, Mandingue',
    executionPosture: 'Présence frontale ancrée, buste ouvert, gestuelle rythmée par les silences habités et la césure.',
    acousticSignature: 'Alternance entre scansion percussive rapide (taasu) et silences solennels d’appel.',
    bpmRange: [78, 126],
    paletteHex: ['#f59e0b', '#e2e8f0', '#11111b'],
    dominantForms: 'Cadres concentriques, typographie centrale respirante et contrastes nobles.',
    textures: 'Or solaire, halation argentique 35mm et lumière de scène chaleureuse.',
    lowEnergy: { transition: 'fade_black', animation: 'ken_burns_in', effect: 'cinema_lens_vignette', intensity: 62 },
    mediumEnergy: { transition: 'solar_gold_eclipse', animation: 'float', effect: 'ridia_solar_gold', intensity: 72 },
    highEnergy: { transition: 'zoom', animation: 'pulse_beat', effect: 'halation_35mm', intensity: 80 },
    recommendedCutIntervalSec: [2.5, 4.2],
  },
};

export interface AudioPlasticDecision {
  rule: PlasticTransductionRule;
  energyBand: 'low' | 'medium' | 'high';
  transitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  effectIntensity: number;
  targetSlideIntervalSec: number;
  rationale: string;
}

export function resolvePlasticRulesFromAudio(input: {
  instrumentHint?: KemanInstrumentTag;
  estimatedBpm: number;
  transientDensity: number;
  avgRmsDb: number;
}): AudioPlasticDecision {
  let chosenKey: string =
    input.instrumentHint &&
    input.instrumentHint !== 'aucun' &&
    input.instrumentHint !== 'multi' &&
    RIDIALART_INSTRUMENT_ONTOLOGY[input.instrumentHint]
      ? input.instrumentHint
      : '';

  if (!chosenKey) {
    if (input.transientDensity >= 2.2 || input.estimatedBpm >= 122) {
      chosenKey = 'sabar';
    } else if (input.transientDensity >= 1.35 || input.estimatedBpm >= 106) {
      chosenKey = 'tama';
    } else if (input.avgRmsDb >= -19) {
      chosenKey = 'kora';
    } else if (input.transientDensity < 0.65) {
      chosenKey = 'riti';
    } else {
      chosenKey = 'voix_griot';
    }
  }

  const rule = RIDIALART_INSTRUMENT_ONTOLOGY[chosenKey] || RIDIALART_INSTRUMENT_ONTOLOGY.voix_griot;
  const energyBand: 'low' | 'medium' | 'high' =
    input.transientDensity >= 1.9 || input.estimatedBpm >= 124 || input.avgRmsDb >= -12.5
      ? 'high'
      : input.transientDensity >= 0.9 || input.estimatedBpm >= 96 || input.avgRmsDb >= -21
        ? 'medium'
        : 'low';

  const preset =
    energyBand === 'high'
      ? rule.highEnergy
      : energyBand === 'medium'
        ? rule.mediumEnergy
        : rule.lowEnergy;

  const [minCut, maxCut] = rule.recommendedCutIntervalSec;
  const rawTempoCut = input.estimatedBpm > 40 ? (60 / input.estimatedBpm) * (energyBand === 'high' ? 4 : 6) : minCut;
  const targetSlideIntervalSec = Math.round(Math.max(minCut, Math.min(maxCut, rawTempoCut)) * 10) / 10;

  const rationale = `${rule.label} · Énergie ${energyBand === 'high' ? 'haute' : energyBand === 'medium' ? 'modérée' : 'posée'} (~${Math.round(input.estimatedBpm)} BPM, ${input.transientDensity.toFixed(1)} attaques/s). ${rule.dominantForms}`;

  return {
    rule,
    energyBand,
    transitionStyle: preset.transition,
    animationStyle: preset.animation,
    effectStyle: preset.effect,
    effectIntensity: preset.intensity,
    targetSlideIntervalSec,
    rationale,
  };
}
