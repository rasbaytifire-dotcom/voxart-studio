/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SubtitlePositionOption = 'bottom' | 'center' | 'top';
export type SlamSubtitleStyleOption = 'dark_white' | 'gold_slam' | 'neon_cyan';
export type TranscriptionSubtitleStyleOption = 'yellow' | 'classic' | 'afro';
export type SubtitleSizeOption = 'sm' | 'md' | 'lg';
export type SubtitleBgTintOption = 'auto' | 'black' | 'obsidian' | 'amber' | 'navy';
export type SubtitleCornerStyleOption = 'rounded' | 'sharp' | 'pill';

export type TransitionSubCategory =
  | 'basique'
  | 'beats'
  | 'secouer'
  | 'glitch'
  | 'analogique';

export type AnimationSubCategory =
  | 'basique'
  | 'beats'
  | 'secouer'
  | 'cinema'
  | 'analogique';

export type EffectSubCategory =
  | 'afrofuturism'
  | 'cinema'
  | 'basique'
  | 'glitch'
  | 'disparaitre'
  | 'film'
  | 'analogique'
  | 'brouille'
  | 'beats'
  | 'secouer';

export type SlideTransitionStyle =
  | 'none'
  // Basique & Disparaître
  | 'fade'
  | 'fade_black'
  | 'blur_dissolve'
  | 'wipe'
  | 'split_curtain'
  | 'iris_reveal'
  // Mouvement & Zoom
  | 'zoom'
  | 'zoom_blur_rush'
  | 'whip_pan'
  | 'slide'
  | 'slide_up'
  | 'spin_cut'
  // Beats & Secouer
  | 'flash_white'
  | 'shake_cut'
  | 'beat_pump_cut'
  | 'strobe_cut'
  // Glitch & Brouille
  | 'glitch_cut'
  | 'rgb_split_cut'
  | 'crt_power_off'
  | 'motion_blur_slide'
  // Film, Analogique & RidiaLArt
  | 'solar_gold_eclipse'
  | 'kente_wipe'
  | 'film_burn'
  | 'super8_flash'
  | 'kaleido_flip';

export type SlideAnimationStyle =
  | 'none'
  // Basique
  | 'ken_burns_in'
  | 'ken_burns_out'
  | 'pan_left'
  | 'pan_right'
  | 'crane_up'
  | 'crane_down'
  // Beats
  | 'jump_zoom'
  | 'pulse_beat'
  | 'beat_bump_in'
  | 'beat_bounce_v'
  | 'beat_swing_lr'
  // Secouer
  | 'tremble'
  | 'quake_hard'
  | 'handheld_doc'
  | 'jolt_snap'
  | 'ripple_sway'
  // Cinéma & 3D
  | 'dutch_tilt'
  | 'vertigo_dolly'
  | 'orbit_drift'
  | 'float'
  | 'pendulum_tilt'
  // Analogique & Disparaître
  | 'fade_breathe'
  | 'super8_gate'
  | 'vhs_jitter';

export type SlideEffectStyle =
  | 'none'
  // Afrofuturisme Endogène — Studio RidiaLArt-Vision
  | 'ridia_solar_gold'
  | 'ridia_sacred_geo'
  | 'ridia_ancestral_aura'
  | 'ridia_vibranium_grid'
  | 'ridia_kente_hologram'
  | 'ridia_sun_ra_cosmos'
  // Cinéma VFX
  | 'anamorphic_flare'
  | 'halation_35mm'
  | 'teal_orange_lut'
  | 'biolum_prism'
  | 'rain_noir'
  | 'cinema_lens_vignette'
  // Basique
  | 'warm_cinema'
  | 'flash_beat'
  | 'mirror_split'
  | 'quad_mirror'
  | 'edge_glow'
  | 'auto_hdr'
  // Glitch
  | 'glitch_rgb'
  | 'vhs_retro'
  | 'rgb_shift'
  | 'glitch_wave'
  | 'signal_noise'
  | 'cyber_slice'
  // Disparaître
  | 'vignette'
  | 'fade_pulse'
  | 'soft_dream'
  | 'mist_veil'
  | 'spotlight_focus'
  // Film
  | 'bw_contrast'
  | 'sepia_vintage'
  | 'neon_night'
  | 'cinema_bars'
  | 'kodachrome_gold'
  | 'silver_halide'
  // Analogique
  | 'super8_frame'
  | 'old_tv_crt'
  | 'light_leak_amber'
  | 'sepia_dust'
  | 'camcorder_rec'
  // Brouille
  | 'blur_soft'
  | 'motion_blur'
  | 'pixel_mosaic'
  | 'radial_blur_fx'
  | 'frosted_prism'
  // Beats & Secouer
  | 'beat_strobe_gold'
  | 'beat_flash_color'
  | 'beat_rgb_pulse'
  | 'beat_shockwave'
  | 'effect_quake_blur'
  | 'effect_impact_rgb';

export interface VisualChoiceMeta<T extends string, S extends string = EffectSubCategory> {
  id: T;
  label: string;
  shortLabel: string;
  description: string;
  subCategory?: S;
}

export const TRANSITION_SUBCATEGORIES: ReadonlyArray<{ id: TransitionSubCategory; label: string }> = [
  { id: 'analogique', label: 'RidiaLArt & Film' },
  { id: 'basique', label: 'Basique & Fondu' },
  { id: 'beats', label: 'Beats & Zoom' },
  { id: 'secouer', label: 'Secouer & Choc' },
  { id: 'glitch', label: 'Glitch & Brouille' },
];

export const ANIMATION_SUBCATEGORIES: ReadonlyArray<{ id: AnimationSubCategory; label: string }> = [
  { id: 'basique', label: 'Basique' },
  { id: 'beats', label: 'Beats' },
  { id: 'secouer', label: 'Secouer' },
  { id: 'cinema', label: 'Cinéma' },
  { id: 'analogique', label: 'Analogique' },
];

export const EFFECT_SUBCATEGORIES: ReadonlyArray<{ id: EffectSubCategory; label: string }> = [
  { id: 'afrofuturism', label: 'RidiaLArt' },
  { id: 'cinema', label: 'Cinéma VFX' },
  { id: 'basique', label: 'Basique' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'disparaitre', label: 'Disparaître' },
  { id: 'film', label: 'Film' },
  { id: 'analogique', label: 'Analogique' },
  { id: 'brouille', label: 'Brouille' },
  { id: 'beats', label: 'Beats' },
  { id: 'secouer', label: 'Secouer' },
];

export const TRANSITION_OPTIONS: ReadonlyArray<VisualChoiceMeta<SlideTransitionStyle, TransitionSubCategory>> = [
  { id: 'none', label: 'Original', shortLabel: 'ORIGINAL', description: 'Coupe directe sans transition', subCategory: 'basique' },

  // RidiaLArt, Film & Analogique
  { id: 'solar_gold_eclipse', label: 'Éclipse Solaire Or (RidiaLArt)', shortLabel: 'ÉCLIPSE OR', description: 'Transition signature afrofuturiste : halo solaire doré et onde sacrée', subCategory: 'analogique' },
  { id: 'kente_wipe', label: 'Volet Kente Doré (RidiaLArt)', shortLabel: 'VOLET KENTE', description: 'Révélation par faisceaux géométriques or & émeraude', subCategory: 'analogique' },
  { id: 'film_burn', label: 'Brûlure Pellicule 35mm', shortLabel: 'FILM BURN', description: 'Fuite de lumière ambre-feu façon pellicule argentique', subCategory: 'analogique' },
  { id: 'super8_flash', label: 'Flash Super 8', shortLabel: 'SUPER 8', description: 'Saut de bobine 8mm + éclat doré analogique', subCategory: 'analogique' },
  { id: 'kaleido_flip', label: 'Prisme 3D', shortLabel: 'PRISME 3D', description: 'Rotation panoramique 3D dynamique avec éclat doré', subCategory: 'analogique' },

  // Basique & Disparaître
  { id: 'fade', label: 'Fondu doux', shortLabel: 'FONDU', description: 'Enchaînement progressif et fluide', subCategory: 'basique' },
  { id: 'fade_black', label: 'Fondu au noir', shortLabel: 'AU NOIR', description: 'Respiration dramatique entre deux scènes', subCategory: 'basique' },
  { id: 'blur_dissolve', label: 'Fondu Optique Flou', shortLabel: 'FLOU CINÉ', description: 'Défocalisation progressive fluide entre les plans', subCategory: 'basique' },
  { id: 'wipe', label: 'Balayage rideau', shortLabel: 'RIDEAU', description: 'Révélation progressive de gauche à droite', subCategory: 'basique' },
  { id: 'split_curtain', label: 'Double Volet', shortLabel: 'VOLET 2X', description: 'Ouverture symétrique théâtrale du centre vers les bords', subCategory: 'basique' },
  { id: 'iris_reveal', label: 'Ouverture Iris', shortLabel: 'IRIS', description: 'Révélation circulaire cinématographique depuis le centre', subCategory: 'basique' },

  // Beats & Mouvement Zoom
  { id: 'zoom', label: 'Zoom Cinéma', shortLabel: 'ZOOM', description: 'Ouverture en profondeur vers l’image suivante', subCategory: 'beats' },
  { id: 'zoom_blur_rush', label: 'Zoom Rush Rapide', shortLabel: 'ZOOM RUSH', description: 'Accélération zoom optique type CapCut / Resolve', subCategory: 'beats' },
  { id: 'whip_pan', label: 'Whip Pan Cinéma', shortLabel: 'WHIP PAN', description: 'Balayage ultra-rapide avec filé directionnel', subCategory: 'beats' },
  { id: 'slide', label: 'Glissement ←', shortLabel: 'GLISSE ←', description: 'Défilement latéral horizontal', subCategory: 'beats' },
  { id: 'slide_up', label: 'Glissement ↑', shortLabel: 'GLISSE ↑', description: 'Montée verticale fluide', subCategory: 'beats' },
  { id: 'spin_cut', label: 'Rotation Spin', shortLabel: 'SPIN 360', description: 'Transition rotative rapide sur le rythme', subCategory: 'beats' },

  // Secouer & Choc
  { id: 'shake_cut', label: 'Secousse Impact', shortLabel: 'SECOUE CUT', description: 'Transition percutante par secousse caméra (Alight Motion)', subCategory: 'secouer' },
  { id: 'beat_pump_cut', label: 'Beat Pump', shortLabel: 'BEAT PUMP', description: 'Impulsion rythmique double pompage', subCategory: 'secouer' },
  { id: 'flash_white', label: 'Flash Lumière', shortLabel: 'FLASH CUT', description: 'Éclat stroboscopique dynamique entre deux plans', subCategory: 'secouer' },
  { id: 'strobe_cut', label: 'Strobe Club', shortLabel: 'STROBE', description: 'Double éclat stroboscopique haute énergie', subCategory: 'secouer' },

  // Glitch & Brouille
  { id: 'glitch_cut', label: 'Glitch Cut RGB', shortLabel: 'GLITCH CUT', description: 'Rupture numérique RVB haute énergie', subCategory: 'glitch' },
  { id: 'rgb_split_cut', label: 'Déchirure Prismatique', shortLabel: 'RGB SPLIT', description: 'Séparation chromatique rouge/cyan en transition', subCategory: 'glitch' },
  { id: 'crt_power_off', label: 'Extinction TV CRT', shortLabel: 'TÉLÉ OFF', description: 'Fermeture cathodique horizontale rétro', subCategory: 'glitch' },
  { id: 'motion_blur_slide', label: 'Filé Flou Rapide', shortLabel: 'FILÉ FLOU', description: 'Glissement accompagné d’un flou directionnel', subCategory: 'glitch' },
];

export const ANIMATION_OPTIONS: ReadonlyArray<VisualChoiceMeta<SlideAnimationStyle, AnimationSubCategory>> = [
  { id: 'none', label: 'Original', shortLabel: 'ORIGINAL', description: 'Image fixe sans mouvement', subCategory: 'basique' },

  // Basique
  { id: 'ken_burns_in', label: 'Slow Zoom', shortLabel: 'SLOW ZOOM', description: 'Approche lente type documentaire', subCategory: 'basique' },
  { id: 'ken_burns_out', label: 'Zoom Out', shortLabel: 'ZOOM OUT', description: 'Recul progressif révélant la scène', subCategory: 'basique' },
  { id: 'pan_left', label: 'Panoramique →', shortLabel: 'PANO →', description: 'Balayage caméra vers la droite', subCategory: 'basique' },
  { id: 'pan_right', label: 'Panoramique ←', shortLabel: 'PANO ←', description: 'Balayage caméra vers la gauche', subCategory: 'basique' },
  { id: 'crane_up', label: 'Travelling Grue ↑', shortLabel: 'GRUE ↑', description: 'Élévation verticale solennelle', subCategory: 'basique' },
  { id: 'crane_down', label: 'Plongée Grue ↓', shortLabel: 'PLONGÉE ↓', description: 'Descente cinématographique fluide', subCategory: 'basique' },

  // Beats
  { id: 'jump_zoom', label: 'Jump Zoom', shortLabel: 'JUMP ZOOM', description: 'Impulsions rapides de zoom cadencé', subCategory: 'beats' },
  { id: 'pulse_beat', label: 'Pulse', shortLabel: 'PULSE', description: 'Battement rythmique sur le tempo', subCategory: 'beats' },
  { id: 'beat_bump_in', label: 'Bass Drop', shortLabel: 'BASS DROP', description: 'Attaque sèche sur les basses avec rebond élastique', subCategory: 'beats' },
  { id: 'beat_bounce_v', label: 'Rebond Vertical', shortLabel: 'BOUNCE ↕', description: 'Rebond vertical synchronisé façon AMV', subCategory: 'beats' },
  { id: 'beat_swing_lr', label: 'Swing Tempo', shortLabel: 'SWING ↔', description: 'Balancier latéral souple sur la mesure', subCategory: 'beats' },

  // Secouer
  { id: 'tremble', label: 'Tremble', shortLabel: 'TREMBLE', description: 'Vibration dynamique et énergie scénique', subCategory: 'secouer' },
  { id: 'quake_hard', label: 'Séisme Intense', shortLabel: 'SÉISME HD', description: 'Secousse multi-axes haute amplitude (Alight Motion)', subCategory: 'secouer' },
  { id: 'handheld_doc', label: 'Caméra Épaule', shortLabel: 'CAM ÉPAULE', description: 'Micro-mouvements organiques cinéma-vérité', subCategory: 'secouer' },
  { id: 'jolt_snap', label: 'Choc Répété', shortLabel: 'SNAP CHOC', description: 'Secousses ponctuelles type impact rythmique', subCategory: 'secouer' },
  { id: 'ripple_sway', label: 'Roulis Vague', shortLabel: 'VAGUE', description: 'Flottement roulis fluide et hypnotique', subCategory: 'secouer' },

  // Cinéma
  { id: 'dutch_tilt', label: 'Dutch Tilt Ciné', shortLabel: 'DUTCH TILT', description: 'Inclinaison dramatique cinéma avec mouvement lent', subCategory: 'cinema' },
  { id: 'vertigo_dolly', label: 'Dolly Vertigo', shortLabel: 'DOLLY Z', description: 'Respiration focale inspirée d’Hitchcock / Resolve', subCategory: 'cinema' },
  { id: 'orbit_drift', label: 'Orbite Cosmique', shortLabel: 'ORBITE', description: 'Dérive orbitale fluide et majestueuse', subCategory: 'cinema' },
  { id: 'float', label: 'Respiration', shortLabel: 'FLOTTANT', description: 'Mouvement léger et organique continu', subCategory: 'cinema' },
  { id: 'pendulum_tilt', label: 'Pendule Ciné', shortLabel: 'PENDULE', description: 'Oscillation lente et élégante de l’horizon', subCategory: 'cinema' },

  // Analogique
  { id: 'super8_gate', label: 'Saut Pellicule 8mm', shortLabel: 'SAUT 8MM', description: 'Micro-dérive mécanique authentique de projecteur 8mm', subCategory: 'analogique' },
  { id: 'vhs_jitter', label: 'Bande VHS Instable', shortLabel: 'BANDE VHS', description: 'Flottement horizontal analogique de cassette', subCategory: 'analogique' },
  { id: 'fade_breathe', label: 'Respiration Optique', shortLabel: 'OPTIC BREATH', description: 'Léger va-et-vient focal lent et méditatif', subCategory: 'analogique' },
];

export const EFFECT_OPTIONS: ReadonlyArray<VisualChoiceMeta<SlideEffectStyle, EffectSubCategory>> = [
  { id: 'none', label: 'Original', shortLabel: 'ORIGINAL', description: 'Couleurs et netteté d’origine', subCategory: 'afrofuturism' },

  // Afrofuturisme Endogène — Studio RidiaLArt-Vision
  { id: 'ridia_solar_gold', label: 'Or Solaire Endogène (RidiaLArt)', shortLabel: 'OR ENDOGÈNE', description: 'Lumière royale or-ambre magnifiant les teintes chaudes', subCategory: 'afrofuturism' },
  { id: 'ridia_sacred_geo', label: 'Géométrie Sacrée (RidiaLArt)', shortLabel: 'GÉO SACRÉE', description: 'Anneaux cosmiques dorés rotatifs inspirés de l’architecture fractale africaine', subCategory: 'afrofuturism' },
  { id: 'ridia_ancestral_aura', label: 'Plan Ancestral (RidiaLArt)', shortLabel: 'AURA ANCESTR.', description: 'Nébuleuse indigo-améthyste et halo doré spirituel', subCategory: 'afrofuturism' },
  { id: 'ridia_vibranium_grid', label: 'Impulsion Vibranium (RidiaLArt)', shortLabel: 'VIBRANIUM', description: 'Ondes énergétiques bioluminescentes violet & or pulsantes', subCategory: 'afrofuturism' },
  { id: 'ridia_kente_hologram', label: 'Hologramme Kente (RidiaLArt)', shortLabel: 'HOLO KENTE', description: 'Tissage holographique géométrique or, émeraude et ambre sur les bords', subCategory: 'afrofuturism' },
  { id: 'ridia_sun_ra_cosmos', label: 'Cosmos Sun Ra (RidiaLArt)', shortLabel: 'COSMOS RA', description: 'Constellation d’étoiles dorées et poussière galactique chaleureuse', subCategory: 'afrofuturism' },

  // Cinéma VFX Inédits
  { id: 'anamorphic_flare', label: 'Flare Anamorphique Panavision', shortLabel: 'FLARE ANAM.', description: 'Faisceau optique horizontal bleu-or cinéma', subCategory: 'cinema' },
  { id: 'halation_35mm', label: 'Halation Kodak 35mm', shortLabel: 'HALATION 35', description: 'Halo argentique rouge-ambre sur les contours lumineux', subCategory: 'cinema' },
  { id: 'teal_orange_lut', label: 'LUT Blockbuster Teal & Orange', shortLabel: 'TEAL & OR', description: 'Étalonnage cinéma contrasté : peaux ambrées et ombres cyan', subCategory: 'cinema' },
  { id: 'biolum_prism', label: 'Prisme Optique Cinéma', shortLabel: 'PRISME VFX', description: 'Diffraction cristalline multi-spectre sur le pourtour', subCategory: 'cinema' },
  { id: 'rain_noir', label: 'Pluie Néo-Noir', shortLabel: 'PLUIE NOIR', description: 'Averse cinématographique oblique et contraste sombre', subCategory: 'cinema' },
  { id: 'cinema_lens_vignette', label: 'Optique Anamorphique Pro', shortLabel: 'OPTIC PRO', description: 'Vignetage doux grand angle + profondeur piquée', subCategory: 'cinema' },

  // Basique
  { id: 'warm_cinema', label: 'Cinéma Doré', shortLabel: 'CINÉMA', description: 'Teintes chaudes ambrées et contraste riche', subCategory: 'basique' },
  { id: 'flash_beat', label: 'Flash Lumineux', shortLabel: 'FLASH', description: 'Éclats lumineux rythmés', subCategory: 'basique' },
  { id: 'mirror_split', label: 'Miroir Double', shortLabel: 'MIROIR', description: 'Reflet symétrique artistique', subCategory: 'basique' },
  { id: 'quad_mirror', label: 'Kaléidoscope 4x', shortLabel: 'MIRROR X4', description: 'Symétrie miroir en 4 quadrants style CapCut', subCategory: 'basique' },
  { id: 'edge_glow', label: 'Lueur Dorée Bords', shortLabel: 'CONTOUR OR', description: 'Aura lumineuse chaleureuse sur le cadre', subCategory: 'basique' },
  { id: 'auto_hdr', label: 'HDR Studio Net', shortLabel: 'HDR PRO', description: 'Contraste dynamique et couleurs éclatantes', subCategory: 'basique' },

  // Glitch
  { id: 'glitch_rgb', label: 'Glitch RGB', shortLabel: 'GLITCH RGB', description: 'Décalage numérique RGB et secousses', subCategory: 'glitch' },
  { id: 'vhs_retro', label: 'VHS Analogique', shortLabel: 'VHS', description: 'Lignes de balayage rétro et teinte cassette', subCategory: 'glitch' },
  { id: 'rgb_shift', label: 'Chromatic', shortLabel: 'CHROMATIC', description: 'Séparation prismatique rouge/cyan', subCategory: 'glitch' },
  { id: 'glitch_wave', label: 'Distorsion Onde TV', shortLabel: 'ONDE TV', description: 'Bandes horizontales décalées par fréquences', subCategory: 'glitch' },
  { id: 'signal_noise', label: 'Neige Signal TV', shortLabel: 'NEIGE TV', description: 'Parasites de signal télévisuel animé', subCategory: 'glitch' },
  { id: 'cyber_slice', label: 'Tranches Cyber RVB', shortLabel: 'SLICE RVB', description: 'Découpage numérique cyber-néon', subCategory: 'glitch' },

  // Disparaître
  { id: 'vignette', label: 'Vignette Sombre', shortLabel: 'VIGNETTE', description: 'Bords assombris pour centrer le regard', subCategory: 'disparaitre' },
  { id: 'fade_pulse', label: 'Éclipse Douce', shortLabel: 'ÉCLIPSE', description: 'Voile d’ombre progressif respirant', subCategory: 'disparaitre' },
  { id: 'soft_dream', label: 'Halo Doux', shortLabel: 'HALO DOUX', description: 'Lumière vaporeuse et atmosphère onirique', subCategory: 'disparaitre' },
  { id: 'mist_veil', label: 'Brume Horizon', shortLabel: 'BRUME', description: 'Voile brumeux ascendant pour adoucir le bas', subCategory: 'disparaitre' },
  { id: 'spotlight_focus', label: 'Projecteur Scène', shortLabel: 'PROJECTEUR', description: 'Halo central lumineux noyant le décor dans l’ombre', subCategory: 'disparaitre' },

  // Film
  { id: 'bw_contrast', label: 'Noir & Blanc', shortLabel: 'N & B', description: 'Monochrome dramatique contrasté', subCategory: 'film' },
  { id: 'sepia_vintage', label: 'Rétro Sépia', shortLabel: 'SÉPIA', description: 'Patine ancienne et grain chaleureux', subCategory: 'film' },
  { id: 'neon_night', label: 'Néon Nocturne', shortLabel: 'NÉON', description: 'Saturation vibrante et éclat nocturne', subCategory: 'film' },
  { id: 'cinema_bars', label: 'Cadre 21:9', shortLabel: 'FILM 21:9', description: 'Bandes cinéma grand écran + contraste', subCategory: 'film' },
  { id: 'kodachrome_gold', label: 'Pellicule Kodak 70s', shortLabel: 'KODAK 70s', description: 'Couleurs saturées chaudes et blancs crème', subCategory: 'film' },
  { id: 'silver_halide', label: 'Argentique Pur', shortLabel: 'ARGENTIQUE', description: 'Noir & blanc profond à grain argentique', subCategory: 'film' },

  // Analogique
  { id: 'super8_frame', label: 'Cadre Super 8', shortLabel: 'SUPER 8', description: 'Masque pellicule 8mm avec perforations vintage', subCategory: 'analogique' },
  { id: 'old_tv_crt', label: 'Écran CRT 90s', shortLabel: 'CRT 90s', description: 'Tube cathodique rétro et lignes phosphore', subCategory: 'analogique' },
  { id: 'light_leak_amber', label: 'Fuite Lumière Or', shortLabel: 'FUITE OR', description: 'Brûlure de lumière analogique chaude sur le bord', subCategory: 'analogique' },
  { id: 'sepia_dust', label: 'Poussière 16mm', shortLabel: 'GRAIN 16MM', description: 'Rayures fines et patine 16mm authentique', subCategory: 'analogique' },
  { id: 'camcorder_rec', label: 'Viseur Caméscope REC', shortLabel: 'CAMÉRA 98', description: 'Viseur analogique rétro avec repères REC', subCategory: 'analogique' },

  // Brouille
  { id: 'blur_soft', label: 'Flou Doux', shortLabel: 'FLOU DOUX', description: 'Adoucissement de la netteté selon Valeur', subCategory: 'brouille' },
  { id: 'motion_blur', label: 'Flou Vitesse', shortLabel: 'VITESSE', description: 'Effet de traînée dynamique', subCategory: 'brouille' },
  { id: 'pixel_mosaic', label: 'Verre Givrée', shortLabel: 'BROUILLE', description: 'Texture givrée artistique', subCategory: 'brouille' },
  { id: 'radial_blur_fx', label: 'Tunnel Flou Zoom', shortLabel: 'FLOU ZOOM', description: 'Focus central net avec bords en vitesse radiale', subCategory: 'brouille' },
  { id: 'frosted_prism', label: 'Cristal Givrée', shortLabel: 'CRISTAL', description: 'Double réfraction floutée élégante', subCategory: 'brouille' },

  // Beats
  { id: 'beat_strobe_gold', label: 'Strobe Or Beat', shortLabel: 'BEAT OR', description: 'Impulsions lumineuses dorées synchronisées', subCategory: 'beats' },
  { id: 'beat_flash_color', label: 'Nightclub Flash', shortLabel: 'NIGHTCLUB', description: 'Alternance d’éclats scéniques vibrants', subCategory: 'beats' },
  { id: 'beat_rgb_pulse', label: 'Pulsation Bass RGB', shortLabel: 'BASS RGB', description: 'Halo coloré pulsant sur les graves', subCategory: 'beats' },
  { id: 'beat_shockwave', label: 'Onde de Choc', shortLabel: 'ONDE CHOC', description: 'Cercle d’énergie expansif à chaque temps', subCategory: 'beats' },

  // Secouer
  { id: 'effect_quake_blur', label: 'Séisme Impact + Flash', shortLabel: 'SÉISME', description: 'Vibration visuelle intense avec éclair d’impact', subCategory: 'secouer' },
  { id: 'effect_impact_rgb', label: 'Choc Chromatique', shortLabel: 'CHOC RVB', description: 'Éclatement RVB rapide façon coup de poing vidéo', subCategory: 'secouer' },
];

export interface SubtitleAndVisualSettings {
  position: SubtitlePositionOption;
  slamStyle: SlamSubtitleStyleOption;
  transcriptionStyle: TranscriptionSubtitleStyleOption;
  size: SubtitleSizeOption;
  subtitleBgOpacity: number;
  subtitleBgTint: SubtitleBgTintOption;
  subtitleOutline: boolean;
  subtitleUppercase: boolean;
  subtitleCornerStyle: SubtitleCornerStyleOption;
  syncOffsetSec: number;
  transitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  effectIntensity: number;
  perPairTransitions?: Record<number, SlideTransitionStyle>;
  perSlideDurations?: Record<number, number>;
  perSlideStartTimes?: Record<number, number>;
  slideDurationSec: number;
  autoFitSlidesToAudio: boolean;
}

export const SUBTITLE_VISUAL_SETTINGS_KEY = 'voxart_subtitle_visual_settings_v1';
export const SUBTITLE_VISUAL_SETTINGS_EVENT = 'voxart_subtitle_settings_changed';

export const DEFAULT_SUBTITLE_VISUAL_SETTINGS: SubtitleAndVisualSettings = {
  position: 'bottom',
  slamStyle: 'gold_slam',
  transcriptionStyle: 'yellow',
  size: 'md',
  subtitleBgOpacity: 80,
  subtitleBgTint: 'auto',
  subtitleOutline: true,
  subtitleUppercase: false,
  subtitleCornerStyle: 'rounded',
  syncOffsetSec: 0,
  transitionStyle: 'fade',
  animationStyle: 'ken_burns_in',
  effectStyle: 'none',
  effectIntensity: 70,
  perPairTransitions: {},
  perSlideDurations: {},
  perSlideStartTimes: {},
  slideDurationSec: 4,
  autoFitSlidesToAudio: true,
};

export function isValidTransitionStyle(val: unknown): val is SlideTransitionStyle {
  return TRANSITION_OPTIONS.some((o) => o.id === val);
}

export function isValidAnimationStyle(val: unknown): val is SlideAnimationStyle {
  return ANIMATION_OPTIONS.some((o) => o.id === val);
}

export function isValidEffectStyle(val: unknown): val is SlideEffectStyle {
  return EFFECT_OPTIONS.some((o) => o.id === val);
}

export function getTransitionLabel(style: SlideTransitionStyle, short = false): string {
  const found = TRANSITION_OPTIONS.find((o) => o.id === style);
  return found ? (short ? found.shortLabel : found.label) : 'Fondu doux';
}

export function getAnimationLabel(style: SlideAnimationStyle, short = false): string {
  const found = ANIMATION_OPTIONS.find((o) => o.id === style);
  return found ? (short ? found.shortLabel : found.label) : 'Original';
}

export function getEffectLabel(style: SlideEffectStyle, short = false): string {
  const found = EFFECT_OPTIONS.find((o) => o.id === style);
  return found ? (short ? found.shortLabel : found.label) : 'Original';
}

export function clampIntensity(val: unknown, fallback = 70): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(0, Math.min(100, num)));
}

export function getCssFilterForEffect(
  effect: SlideEffectStyle,
  intensity = 70
): string {
  const k = Math.max(0, Math.min(1, intensity / 100));
  switch (effect) {
    case 'ridia_solar_gold':
      return `contrast(${(1 + 0.16 * k).toFixed(2)}) saturate(${(1 + 0.34 * k).toFixed(2)}) sepia(${(0.24 * k).toFixed(2)}) brightness(${(1 + 0.05 * k).toFixed(2)})`;
    case 'ridia_sacred_geo':
      return `contrast(${(1 + 0.14 * k).toFixed(2)}) saturate(${(1 + 0.22 * k).toFixed(2)})`;
    case 'ridia_ancestral_aura':
      return `contrast(${(1 + 0.18 * k).toFixed(2)}) saturate(${(1 + 0.38 * k).toFixed(2)}) hue-rotate(${Math.round(-12 * k)}deg)`;
    case 'ridia_vibranium_grid':
      return `contrast(${(1 + 0.22 * k).toFixed(2)}) saturate(${(1 + 0.42 * k).toFixed(2)})`;
    case 'ridia_kente_hologram':
      return `contrast(${(1 + 0.14 * k).toFixed(2)}) saturate(${(1 + 0.32 * k).toFixed(2)})`;
    case 'ridia_sun_ra_cosmos':
      return `contrast(${(1 + 0.2 * k).toFixed(2)}) saturate(${(1 + 0.26 * k).toFixed(2)}) brightness(${(1 - 0.06 * k).toFixed(2)})`;
    case 'anamorphic_flare':
    case 'cinema_lens_vignette':
      return `contrast(${(1 + 0.18 * k).toFixed(2)}) saturate(${(1 + 0.12 * k).toFixed(2)})`;
    case 'halation_35mm':
      return `contrast(${(1 + 0.15 * k).toFixed(2)}) saturate(${(1 + 0.2 * k).toFixed(2)}) sepia(${(0.12 * k).toFixed(2)})`;
    case 'teal_orange_lut':
      return `contrast(${(1 + 0.24 * k).toFixed(2)}) saturate(${(1 + 0.36 * k).toFixed(2)}) hue-rotate(${Math.round(-8 * k)}deg)`;
    case 'biolum_prism':
      return `saturate(${(1 + 0.4 * k).toFixed(2)}) contrast(${(1 + 0.12 * k).toFixed(2)})`;
    case 'rain_noir':
      return `grayscale(${(0.55 * k).toFixed(2)}) contrast(${(1 + 0.32 * k).toFixed(2)}) brightness(${(1 - 0.1 * k).toFixed(2)})`;
    case 'warm_cinema':
    case 'light_leak_amber':
      return `contrast(${(1 + 0.14 * k).toFixed(2)}) saturate(${(1 + 0.28 * k).toFixed(2)}) sepia(${(0.22 * k).toFixed(2)})`;
    case 'flash_beat':
    case 'beat_strobe_gold':
      return `brightness(${(1 + 0.12 * k).toFixed(2)}) contrast(${(1 + 0.1 * k).toFixed(2)})`;
    case 'auto_hdr':
      return `contrast(${(1 + 0.32 * k).toFixed(2)}) saturate(${(1 + 0.35 * k).toFixed(2)}) brightness(${(1 + 0.04 * k).toFixed(2)})`;
    case 'mirror_split':
    case 'quad_mirror':
    case 'edge_glow':
      return `contrast(${(1 + 0.1 * k).toFixed(2)}) saturate(${(1 + 0.18 * k).toFixed(2)})`;
    case 'glitch_rgb':
    case 'glitch_wave':
    case 'cyber_slice':
    case 'effect_impact_rgb':
      return `contrast(${(1 + 0.22 * k).toFixed(2)}) saturate(${(1 + 0.38 * k).toFixed(2)})`;
    case 'vhs_retro':
    case 'old_tv_crt':
    case 'camcorder_rec':
      return `contrast(${(1 + 0.16 * k).toFixed(2)}) saturate(${(1 - 0.16 * k).toFixed(2)}) sepia(${(0.22 * k).toFixed(2)})`;
    case 'signal_noise':
      return `contrast(${(1 + 0.26 * k).toFixed(2)}) saturate(${(1 - 0.35 * k).toFixed(2)})`;
    case 'rgb_shift':
    case 'beat_rgb_pulse':
      return `saturate(${(1 + 0.45 * k).toFixed(2)}) hue-rotate(${Math.round(-16 * k)}deg) contrast(${(1 + 0.12 * k).toFixed(2)})`;
    case 'bw_contrast':
    case 'silver_halide':
      return `grayscale(${k.toFixed(2)}) contrast(${(1 + (effect === 'silver_halide' ? 0.42 : 0.28) * k).toFixed(2)})`;
    case 'neon_night':
    case 'beat_flash_color':
      return `saturate(${(1 + 0.6 * k).toFixed(2)}) contrast(${(1 + 0.2 * k).toFixed(2)}) hue-rotate(${Math.round(-18 * k)}deg)`;
    case 'sepia_vintage':
    case 'sepia_dust':
    case 'super8_frame':
      return `sepia(${(0.75 * k).toFixed(2)}) contrast(${(1 + 0.1 * k).toFixed(2)}) saturate(${(1 - 0.12 * k).toFixed(2)})`;
    case 'kodachrome_gold':
      return `contrast(${(1 + 0.2 * k).toFixed(2)}) saturate(${(1 + 0.42 * k).toFixed(2)}) sepia(${(0.18 * k).toFixed(2)})`;
    case 'vignette':
    case 'spotlight_focus':
      return `contrast(${(1 + 0.12 * k).toFixed(2)}) brightness(${(1 - 0.08 * k).toFixed(2)})`;
    case 'fade_pulse':
    case 'mist_veil':
      return `contrast(${(1 - 0.08 * k).toFixed(2)}) brightness(${(1 - 0.05 * k).toFixed(2)})`;
    case 'soft_dream':
      return `brightness(${(1 + 0.09 * k).toFixed(2)}) contrast(${(1 - 0.09 * k).toFixed(2)}) saturate(${(1 + 0.18 * k).toFixed(2)}) blur(${(1.2 * k).toFixed(2)}px)`;
    case 'cinema_bars':
    case 'beat_shockwave':
      return `contrast(${(1 + 0.18 * k).toFixed(2)}) saturate(${(1 + 0.12 * k).toFixed(2)})`;
    case 'blur_soft':
      return `blur(${(0.5 + 7.5 * k).toFixed(2)}px)`;
    case 'motion_blur':
    case 'effect_quake_blur':
      return `blur(${(0.4 + 3.2 * k).toFixed(2)}px) contrast(${(1 + 0.12 * k).toFixed(2)})`;
    case 'radial_blur_fx':
      return `blur(${(0.4 + 2.6 * k).toFixed(2)}px) saturate(${(1 + 0.18 * k).toFixed(2)})`;
    case 'pixel_mosaic':
    case 'frosted_prism':
      return `blur(${(0.8 + 3.0 * k).toFixed(2)}px) contrast(${(1 + 0.2 * k).toFixed(2)}) brightness(${(1 + 0.05 * k).toFixed(2)})`;
    case 'none':
    default:
      return 'none';
  }
}

export interface SlideMotionOffsets {
  zoom: number;
  panXRatio: number;
  panYRatio: number;
  rotateDeg?: number;
}

export function computeAnimationMotion(
  animation: SlideAnimationStyle,
  slideProgress: number,
  intensity = 70,
  timeSec = 0
): SlideMotionOffsets {
  const p = Math.max(0, Math.min(1, slideProgress));
  const k = Math.max(0.1, Math.min(1.4, (intensity / 100) * 1.25));
  const t = timeSec > 0 ? timeSec : p * 3.2;

  switch (animation) {
    case 'ken_burns_in':
      return { zoom: 1.02 + p * 0.14 * k, panXRatio: 0, panYRatio: 0, rotateDeg: 0 };
    case 'jump_zoom': {
      const beatPhase = (t * 1.8) % 1;
      const punch = Math.pow(1 - beatPhase, 3);
      return { zoom: 1.03 + punch * 0.16 * k, panXRatio: 0, panYRatio: 0, rotateDeg: 0 };
    }
    case 'beat_bump_in': {
      const phase = (t * 1.6) % 1;
      const kick = Math.exp(-phase * 5.5);
      return { zoom: 1.02 + kick * 0.22 * k, panXRatio: 0, panYRatio: 0, rotateDeg: 0 };
    }
    case 'beat_bounce_v': {
      const bounce = Math.abs(Math.sin(t * 4.2));
      return { zoom: 1.08 + bounce * 0.04 * k, panXRatio: 0, panYRatio: (0.02 - bounce * 0.045) * k, rotateDeg: 0 };
    }
    case 'beat_swing_lr': {
      const swing = Math.sin(t * 3.1);
      return { zoom: 1.12, panXRatio: swing * 0.032 * k, panYRatio: 0, rotateDeg: swing * 2.4 * k };
    }
    case 'ken_burns_out':
      return { zoom: 1.02 + (1 - p) * 0.14 * k, panXRatio: 0, panYRatio: 0, rotateDeg: 0 };
    case 'dutch_tilt':
      return {
        zoom: 1.14 + 0.04 * k,
        panXRatio: Math.sin(p * Math.PI) * 0.015 * k,
        panYRatio: 0,
        rotateDeg: (-3.2 + p * 6.4) * k,
      };
    case 'pendulum_tilt': {
      const sway = Math.sin(t * 1.6);
      return { zoom: 1.14, panXRatio: 0, panYRatio: 0, rotateDeg: sway * 4.2 * k };
    }
    case 'vertigo_dolly': {
      const wave = 0.5 + 0.5 * Math.sin(p * Math.PI * 2);
      return { zoom: 1.04 + wave * 0.15 * k, panXRatio: 0, panYRatio: (0.02 - wave * 0.04) * k, rotateDeg: 0 };
    }
    case 'crane_up':
      return { zoom: 1.14, panXRatio: 0, panYRatio: (0.045 - p * 0.09) * k, rotateDeg: 0 };
    case 'crane_down':
      return { zoom: 1.14, panXRatio: 0, panYRatio: (-0.045 + p * 0.09) * k, rotateDeg: 0 };
    case 'handheld_doc':
      return {
        zoom: 1.08 + Math.sin(t * 2.1) * 0.025 * k,
        panXRatio: (Math.sin(t * 3.3) * 0.012 + Math.cos(t * 1.4) * 0.008) * k,
        panYRatio: (Math.cos(t * 2.9) * 0.012 + Math.sin(t * 1.7) * 0.008) * k,
        rotateDeg: Math.sin(t * 2.2) * 1.1 * k,
      };
    case 'quake_hard': {
      const freq = t * 34;
      return {
        zoom: 1.1 + 0.05 * k,
        panXRatio: Math.sin(freq * 1.9) * 0.028 * k,
        panYRatio: Math.cos(freq * 2.7) * 0.028 * k,
        rotateDeg: Math.sin(freq * 1.5) * 1.9 * k,
      };
    }
    case 'jolt_snap': {
      const cycle = (t * 1.4) % 1;
      const shock = cycle < 0.25 ? Math.sin(cycle * 35) * (1 - cycle * 4) : 0;
      return {
        zoom: 1.08 + Math.abs(shock) * 0.08 * k,
        panXRatio: shock * 0.03 * k,
        panYRatio: shock * 0.015 * k,
        rotateDeg: shock * 2.2 * k,
      };
    }
    case 'ripple_sway':
      return {
        zoom: 1.1,
        panXRatio: Math.sin(t * 2.2) * 0.02 * k,
        panYRatio: Math.cos(t * 1.9) * 0.015 * k,
        rotateDeg: Math.sin(t * 1.4) * 2.5 * k,
      };
    case 'super8_gate':
      return {
        zoom: 1.04,
        panXRatio: Math.sin(t * 17) * 0.004 * k,
        panYRatio: (Math.cos(t * 23) * 0.007) * k,
        rotateDeg: Math.sin(t * 13) * 0.3 * k,
      };
    case 'vhs_jitter':
      return {
        zoom: 1.05,
        panXRatio: (Math.sin(t * 31) > 0.7 ? Math.sin(t * 53) * 0.022 : Math.sin(t * 5) * 0.004) * k,
        panYRatio: 0,
        rotateDeg: 0,
      };
    case 'fade_breathe': {
      const wave = 0.5 + 0.5 * Math.sin(t * 1.8);
      return { zoom: 1.01 + wave * 0.07 * k, panXRatio: 0, panYRatio: 0, rotateDeg: 0 };
    }
    case 'orbit_drift':
      return {
        zoom: 1.13 + Math.sin(p * Math.PI) * 0.04 * k,
        panXRatio: Math.cos(t * 1.3) * 0.028 * k,
        panYRatio: Math.sin(t * 1.3) * 0.022 * k,
        rotateDeg: Math.sin(t * 0.9) * 2.0 * k,
      };
    case 'tremble': {
      const freq = t * 24;
      return {
        zoom: 1.05 + 0.03 * k,
        panXRatio: Math.sin(freq * 1.7) * 0.016 * k,
        panYRatio: Math.cos(freq * 2.3) * 0.016 * k,
        rotateDeg: Math.sin(freq * 1.3) * 0.8 * k,
      };
    }
    case 'pulse_beat': {
      const wave = 0.5 + 0.5 * Math.sin(t * 5.2);
      return { zoom: 1.02 + wave * 0.1 * k, panXRatio: 0, panYRatio: 0, rotateDeg: 0 };
    }
    case 'pan_left':
      return { zoom: 1.12, panXRatio: (0.045 - p * 0.09) * k, panYRatio: 0, rotateDeg: 0 };
    case 'pan_right':
      return { zoom: 1.12, panXRatio: (-0.045 + p * 0.09) * k, panYRatio: 0, rotateDeg: 0 };
    case 'float':
      return {
        zoom: 1.06 + Math.sin(p * Math.PI) * 0.04 * k,
        panXRatio: Math.sin(p * Math.PI * 2) * 0.016 * k,
        panYRatio: Math.cos(p * Math.PI * 2) * 0.016 * k,
        rotateDeg: 0,
      };
    case 'none':
    default:
      return { zoom: 1.01, panXRatio: 0, panYRatio: 0, rotateDeg: 0 };
  }
}

function clampSyncOffset(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(Math.max(-3.0, Math.min(3.0, num)) * 20) / 20;
}

function clampSlideDuration(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return 4;
  return Math.round(Math.max(1.5, Math.min(15, num)) * 2) / 2;
}

export function clampIndividualSlideDuration(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) return 4;
  return Math.round(Math.max(0.3, Math.min(180, num)) * 10) / 10;
}

export function clampSlideStartTime(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(Math.max(0, Math.min(3600, num)) * 10) / 10;
}

function sanitizePerPairTransitions(raw: unknown): Record<number, SlideTransitionStyle> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<number, SlideTransitionStyle> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (Number.isInteger(idx) && idx >= 0 && isValidTransitionStyle(v)) {
      out[idx] = v;
    }
  }
  return out;
}

function sanitizePerSlideDurations(raw: unknown): Record<number, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<number, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    const num = typeof v === 'number' ? v : Number(v);
    if (Number.isInteger(idx) && idx >= 0 && Number.isFinite(num) && num >= 0.3) {
      out[idx] = clampIndividualSlideDuration(num);
    }
  }
  return out;
}

function sanitizePerSlideStartTimes(raw: unknown): Record<number, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<number, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    const num = typeof v === 'number' ? v : Number(v);
    if (Number.isInteger(idx) && idx >= 0 && Number.isFinite(num) && num >= 0) {
      out[idx] = clampSlideStartTime(num);
    }
  }
  return out;
}

export function swapSlideRecordIndices<T>(
  record: Record<number, T> | undefined,
  idxA: number,
  idxB: number
): Record<number, T> {
  const next: Record<number, T> = { ...(record || {}) };
  const hasA = Object.prototype.hasOwnProperty.call(next, idxA);
  const hasB = Object.prototype.hasOwnProperty.call(next, idxB);
  const valA = next[idxA];
  const valB = next[idxB];
  if (hasB) next[idxA] = valB;
  else delete next[idxA];
  if (hasA) next[idxB] = valA;
  else delete next[idxB];
  return next;
}

export function removeSlideRecordIndex<T>(
  record: Record<number, T> | undefined,
  removedIdx: number
): Record<number, T> {
  const next: Record<number, T> = {};
  if (!record) return next;
  for (const [k, v] of Object.entries(record)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx === removedIdx) continue;
    next[idx > removedIdx ? idx - 1 : idx] = v;
  }
  return next;
}

export function insertSlideRecordIndices<T>(
  record: Record<number, T> | undefined,
  insertAtIdx: number,
  insertCount: number
): Record<number, T> {
  const next: Record<number, T> = {};
  if (!record || insertCount <= 0) return { ...(record || {}) };
  const safeInsertAt = Math.max(0, Math.floor(insertAtIdx));
  for (const [k, v] of Object.entries(record)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0) continue;
    next[idx >= safeInsertAt ? idx + insertCount : idx] = v;
  }
  return next;
}

export function duplicateSlideRecordIndex<T>(
  record: Record<number, T> | undefined,
  sourceIdx: number,
  copyValue = true
): Record<number, T> {
  const safeSource = Math.max(0, Math.floor(sourceIdx));
  const next = insertSlideRecordIndices(record, safeSource + 1, 1);
  if (copyValue && record && record[safeSource] !== undefined) {
    next[safeSource + 1] = record[safeSource];
  }
  return next;
}

export function shiftSlideRecordIndices<T>(
  record: Record<number, T> | undefined,
  shiftBy: number
): Record<number, T> {
  return insertSlideRecordIndices(record, 0, shiftBy);
}

export function sizeOptionToFontPx(size: SubtitleSizeOption): number {
  if (size === 'sm') return 15;
  if (size === 'lg') return 22;
  return 18;
}

export function fontPxToSizeOption(px: number): SubtitleSizeOption {
  if (px <= 15) return 'sm';
  if (px >= 22) return 'lg';
  return 'md';
}

export function mapSlamStyleToTranscription(
  style: SlamSubtitleStyleOption
): TranscriptionSubtitleStyleOption {
  if (style === 'dark_white') return 'classic';
  if (style === 'neon_cyan') return 'afro';
  return 'yellow';
}

export function mapTranscriptionStyleToSlam(
  style: TranscriptionSubtitleStyleOption
): SlamSubtitleStyleOption {
  if (style === 'classic') return 'dark_white';
  if (style === 'afro') return 'neon_cyan';
  return 'gold_slam';
}

export function clampSubtitleBgOpacity(val: unknown, fallback = 80): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(0, Math.min(100, num)));
}

function resolveSubtitleBgRgb(
  style: string,
  bgTint: SubtitleBgTintOption = 'auto'
): [number, number, number] {
  if (bgTint === 'black') return [0, 0, 0];
  if (bgTint === 'obsidian') return [17, 17, 27];
  if (bgTint === 'amber') return [28, 15, 4];
  if (bgTint === 'navy') return [6, 16, 28];

  if (style === 'afro' || style === 'gold_slam') return [24, 13, 4];
  if (style === 'neon_cyan') return [6, 16, 28];
  return [0, 0, 0];
}

export function getSubtitleBgColorRgba(
  style: string,
  bgOpacityPct = 80,
  bgTint: SubtitleBgTintOption = 'auto'
): string {
  const alpha = Math.max(0, Math.min(1, clampSubtitleBgOpacity(bgOpacityPct) / 100));
  if (alpha <= 0) return 'rgba(0, 0, 0, 0)';
  const [r, g, b] = resolveSubtitleBgRgb(style, bgTint);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
}

export function getSubtitleBorderColorRgba(
  style: string,
  bgOpacityPct = 80,
  _bgTint: SubtitleBgTintOption = 'auto'
): string {
  const opacityFactor = Math.max(0, Math.min(1, clampSubtitleBgOpacity(bgOpacityPct) / 100));
  if (opacityFactor <= 0.02) return 'rgba(0, 0, 0, 0)';
  const borderAlpha = Math.min(0.75, 0.22 + opacityFactor * 0.45) * Math.min(1, opacityFactor * 2.5);
  if (style === 'gold_slam' || style === 'yellow') {
    return `rgba(245, 158, 11, ${borderAlpha.toFixed(2)})`;
  }
  if (style === 'afro') {
    return `rgba(217, 119, 6, ${borderAlpha.toFixed(2)})`;
  }
  if (style === 'neon_cyan') {
    return `rgba(56, 189, 248, ${borderAlpha.toFixed(2)})`;
  }
  return `rgba(255, 255, 255, ${(borderAlpha * 0.45).toFixed(2)})`;
}

export function sanitizeSubtitleBgTint(val: unknown): SubtitleBgTintOption {
  return val === 'black' || val === 'obsidian' || val === 'amber' || val === 'navy' || val === 'auto'
    ? val
    : 'auto';
}

export function sanitizeSubtitleCornerStyle(val: unknown): SubtitleCornerStyleOption {
  return val === 'sharp' || val === 'pill' || val === 'rounded' ? val : 'rounded';
}

export function loadSubtitleAndVisualSettings(): SubtitleAndVisualSettings {
  if (typeof window === 'undefined') return DEFAULT_SUBTITLE_VISUAL_SETTINGS;
  try {
    const raw = localStorage.getItem(SUBTITLE_VISUAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_SUBTITLE_VISUAL_SETTINGS;
    const parsed = JSON.parse(raw);
    const position: SubtitlePositionOption =
      parsed?.position === 'top' || parsed?.position === 'center' || parsed?.position === 'bottom'
        ? parsed.position
        : DEFAULT_SUBTITLE_VISUAL_SETTINGS.position;
    const slamStyle: SlamSubtitleStyleOption =
      parsed?.slamStyle === 'dark_white' ||
      parsed?.slamStyle === 'gold_slam' ||
      parsed?.slamStyle === 'neon_cyan'
        ? parsed.slamStyle
        : DEFAULT_SUBTITLE_VISUAL_SETTINGS.slamStyle;
    const transcriptionStyle: TranscriptionSubtitleStyleOption =
      parsed?.transcriptionStyle === 'yellow' ||
      parsed?.transcriptionStyle === 'classic' ||
      parsed?.transcriptionStyle === 'afro'
        ? parsed.transcriptionStyle
        : mapSlamStyleToTranscription(slamStyle);
    const size: SubtitleSizeOption =
      parsed?.size === 'sm' || parsed?.size === 'md' || parsed?.size === 'lg'
        ? parsed.size
        : DEFAULT_SUBTITLE_VISUAL_SETTINGS.size;
    const transitionStyle: SlideTransitionStyle = isValidTransitionStyle(parsed?.transitionStyle)
      ? parsed.transitionStyle
      : DEFAULT_SUBTITLE_VISUAL_SETTINGS.transitionStyle;
    const animationStyle: SlideAnimationStyle = isValidAnimationStyle(parsed?.animationStyle)
      ? parsed.animationStyle
      : DEFAULT_SUBTITLE_VISUAL_SETTINGS.animationStyle;
    const effectStyle: SlideEffectStyle = isValidEffectStyle(parsed?.effectStyle)
      ? parsed.effectStyle
      : DEFAULT_SUBTITLE_VISUAL_SETTINGS.effectStyle;

    return {
      position,
      slamStyle,
      transcriptionStyle,
      size,
      subtitleBgOpacity: clampSubtitleBgOpacity(
        parsed?.subtitleBgOpacity,
        DEFAULT_SUBTITLE_VISUAL_SETTINGS.subtitleBgOpacity
      ),
      subtitleBgTint: sanitizeSubtitleBgTint(parsed?.subtitleBgTint),
      subtitleOutline:
        typeof parsed?.subtitleOutline === 'boolean'
          ? parsed.subtitleOutline
          : DEFAULT_SUBTITLE_VISUAL_SETTINGS.subtitleOutline,
      subtitleUppercase:
        typeof parsed?.subtitleUppercase === 'boolean'
          ? parsed.subtitleUppercase
          : DEFAULT_SUBTITLE_VISUAL_SETTINGS.subtitleUppercase,
      subtitleCornerStyle: sanitizeSubtitleCornerStyle(parsed?.subtitleCornerStyle),
      syncOffsetSec: clampSyncOffset(parsed?.syncOffsetSec),
      transitionStyle,
      animationStyle,
      effectStyle,
      effectIntensity: clampIntensity(
        parsed?.effectIntensity,
        DEFAULT_SUBTITLE_VISUAL_SETTINGS.effectIntensity
      ),
      perPairTransitions: sanitizePerPairTransitions(parsed?.perPairTransitions),
      perSlideDurations: sanitizePerSlideDurations(parsed?.perSlideDurations),
      perSlideStartTimes: sanitizePerSlideStartTimes(parsed?.perSlideStartTimes),
      slideDurationSec: clampSlideDuration(parsed?.slideDurationSec),
      autoFitSlidesToAudio:
        typeof parsed?.autoFitSlidesToAudio === 'boolean'
          ? parsed.autoFitSlidesToAudio
          : DEFAULT_SUBTITLE_VISUAL_SETTINGS.autoFitSlidesToAudio,
    };
  } catch {
    return DEFAULT_SUBTITLE_VISUAL_SETTINGS;
  }
}

export function saveSubtitleAndVisualSettings(
  patch: Partial<SubtitleAndVisualSettings>
): SubtitleAndVisualSettings {
  const current = loadSubtitleAndVisualSettings();
  const next: SubtitleAndVisualSettings = {
    ...current,
    ...patch,
    subtitleBgOpacity:
      patch.subtitleBgOpacity !== undefined
        ? clampSubtitleBgOpacity(patch.subtitleBgOpacity, current.subtitleBgOpacity)
        : current.subtitleBgOpacity,
    subtitleBgTint:
      patch.subtitleBgTint !== undefined
        ? sanitizeSubtitleBgTint(patch.subtitleBgTint)
        : current.subtitleBgTint,
    subtitleOutline:
      typeof patch.subtitleOutline === 'boolean'
        ? patch.subtitleOutline
        : current.subtitleOutline,
    subtitleUppercase:
      typeof patch.subtitleUppercase === 'boolean'
        ? patch.subtitleUppercase
        : current.subtitleUppercase,
    subtitleCornerStyle:
      patch.subtitleCornerStyle !== undefined
        ? sanitizeSubtitleCornerStyle(patch.subtitleCornerStyle)
        : current.subtitleCornerStyle,
    syncOffsetSec:
      patch.syncOffsetSec !== undefined
        ? clampSyncOffset(patch.syncOffsetSec)
        : current.syncOffsetSec,
    effectIntensity:
      patch.effectIntensity !== undefined
        ? clampIntensity(patch.effectIntensity, current.effectIntensity)
        : current.effectIntensity,
    slideDurationSec:
      patch.slideDurationSec !== undefined
        ? clampSlideDuration(patch.slideDurationSec)
        : current.slideDurationSec,
    perPairTransitions:
      patch.perPairTransitions !== undefined
        ? sanitizePerPairTransitions(patch.perPairTransitions)
        : current.perPairTransitions || {},
    perSlideDurations:
      patch.perSlideDurations !== undefined
        ? sanitizePerSlideDurations(patch.perSlideDurations)
        : current.perSlideDurations || {},
    perSlideStartTimes:
      patch.perSlideStartTimes !== undefined
        ? sanitizePerSlideStartTimes(patch.perSlideStartTimes)
        : current.perSlideStartTimes || {},
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SUBTITLE_VISUAL_SETTINGS_KEY, JSON.stringify(next));
      const notifyListeners = () => {
        window.dispatchEvent(new CustomEvent(SUBTITLE_VISUAL_SETTINGS_EVENT, { detail: next }));
      };
      if (typeof queueMicrotask === 'function') {
        queueMicrotask(notifyListeners);
      } else {
        window.setTimeout(notifyListeners, 0);
      }
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export interface SlideTimelineSlot {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  isCustom: boolean;
  isAnchored: boolean;
}

export function computeSlideAnchorBounds(
  slots: SlideTimelineSlot[],
  slideIdx: number,
  totalSpanSec: number
): { minSec: number; maxSec: number } {
  if (slideIdx <= 0 || slots.length <= 1) {
    return { minSec: 0, maxSec: 0 };
  }
  let prevAnchorIdx = 0;
  for (let i = slideIdx - 1; i >= 1; i--) {
    if (slots[i]?.isAnchored) {
      prevAnchorIdx = i;
      break;
    }
  }
  const prevAnchorTime = slots[prevAnchorIdx]?.startSec ?? 0;
  const minSec = Math.round((prevAnchorTime + 0.3 * (slideIdx - prevAnchorIdx)) * 10) / 10;

  let nextAnchorIdx = -1;
  for (let i = slideIdx + 1; i < slots.length; i++) {
    if (slots[i]?.isAnchored) {
      nextAnchorIdx = i;
      break;
    }
  }
  const rawMax =
    nextAnchorIdx >= 0
      ? slots[nextAnchorIdx].startSec - 0.3 * (nextAnchorIdx - slideIdx)
      : Math.max(minSec + 0.5, totalSpanSec - 0.3);
  const maxSec = Math.round(Math.max(minSec, rawMax) * 10) / 10;
  return { minSec, maxSec };
}

export function computeSlideTimelineSlots(
  totalSlides: number,
  totalDurationSec: number,
  slideDurationSec: number,
  autoFitSlidesToAudio: boolean,
  perSlideDurations?: Record<number, number>,
  perSlideStartTimes?: Record<number, number>
): { slots: SlideTimelineSlot[]; totalSlidesDurationSec: number } {
  const count = Math.max(1, totalSlides);
  const rawOverrides: Array<number | null> = [];
  for (let i = 0; i < count; i++) {
    const ov = perSlideDurations?.[i];
    if (typeof ov === 'number' && Number.isFinite(ov) && ov >= 0.3) {
      rawOverrides.push(clampIndividualSlideDuration(ov));
    } else {
      rawOverrides.push(null);
    }
  }

  // Monotonically resolve pinned start-time anchors (slide #0 always opens at 0.0s)
  const anchors: Array<{ idx: number; time: number }> = [{ idx: 0, time: 0 }];
  const isAnchoredFlags: boolean[] = Array(count).fill(false);
  let lastAnchorIdx = 0;
  let lastAnchorTime = 0;

  for (let i = 1; i < count; i++) {
    const rawStart = perSlideStartTimes?.[i];
    if (typeof rawStart === 'number' && Number.isFinite(rawStart) && rawStart >= 0) {
      const minGap = 0.3 * (i - lastAnchorIdx);
      const clampedStart = Math.round(Math.max(lastAnchorTime + minGap, rawStart) * 10) / 10;
      anchors.push({ idx: i, time: clampedStart });
      isAnchoredFlags[i] = true;
      lastAnchorIdx = i;
      lastAnchorTime = clampedStart;
    }
  }

  const slots: SlideTimelineSlot[] = [];

  for (let m = 0; m < anchors.length; m++) {
    const segStartIdx = anchors[m].idx;
    const segStartTime = anchors[m].time;
    const nextAnchor = anchors[m + 1];

    if (nextAnchor) {
      // Bounded segment between segStartIdx and nextAnchor.idx
      const segEndIdx = nextAnchor.idx - 1;
      const segCount = Math.max(1, segEndIdx - segStartIdx + 1);
      const availSpan = Math.max(segCount * 0.3, nextAnchor.time - segStartTime);

      let customSum = 0;
      let uncustomCount = 0;
      for (let i = segStartIdx; i <= segEndIdx; i++) {
        const ov = rawOverrides[i];
        if (ov !== null) customSum += ov;
        else uncustomCount += 1;
      }

      const resolvedDurs: number[] = [];
      if (uncustomCount === 0) {
        const scale = customSum > 0 ? availSpan / customSum : 1;
        for (let i = segStartIdx; i <= segEndIdx; i++) {
          resolvedDurs.push(Math.max(0.3, (rawOverrides[i] ?? 1) * scale));
        }
      } else {
        const minForUncustom = uncustomCount * 0.3;
        const maxForCustom = Math.max(0, availSpan - minForUncustom);
        const customScale = customSum > maxForCustom && customSum > 0 ? maxForCustom / customSum : 1;
        const effectiveCustomSum = customSum * customScale;
        const uncustomDur = Math.max(0.3, (availSpan - effectiveCustomSum) / uncustomCount);
        for (let i = segStartIdx; i <= segEndIdx; i++) {
          const ov = rawOverrides[i];
          resolvedDurs.push(ov !== null ? Math.max(0.3, ov * customScale) : uncustomDur);
        }
      }

      let cursor = segStartTime;
      for (let offset = 0; offset < segCount; offset++) {
        const i = segStartIdx + offset;
        const isLastInSeg = offset === segCount - 1;
        const startSec = cursor;
        const endSec = isLastInSeg ? segStartTime + availSpan : startSec + resolvedDurs[offset];
        slots.push({
          index: i,
          startSec,
          endSec,
          durationSec: Math.max(0.3, endSec - startSec),
          isCustom: rawOverrides[i] !== null,
          isAnchored: isAnchoredFlags[i],
        });
        cursor = endSec;
      }
    } else {
      // Open trailing segment from segStartIdx .. count - 1
      const segCount = count - segStartIdx;
      const remainingTotalDur = Math.max(0, (totalDurationSec || 0) - segStartTime);
      let customSum = 0;
      let uncustomCount = 0;
      for (let i = segStartIdx; i < count; i++) {
        const ov = rawOverrides[i];
        if (ov !== null) customSum += ov;
        else uncustomCount += 1;
      }

      let uncustomDur: number;
      if (autoFitSlidesToAudio && remainingTotalDur > 0) {
        if (uncustomCount === segCount) {
          uncustomDur = Math.max(0.8, remainingTotalDur / segCount);
        } else if (uncustomCount > 0) {
          const remaining = remainingTotalDur - customSum;
          uncustomDur =
            remaining >= uncustomCount * 0.5
              ? Math.max(0.5, remaining / uncustomCount)
              : Math.max(1.5, slideDurationSec || 4);
        } else {
          uncustomDur = Math.max(1.5, slideDurationSec || 4);
        }
      } else {
        uncustomDur = Math.max(1.5, slideDurationSec || 4);
      }

      let cursor = segStartTime;
      for (let i = segStartIdx; i < count; i++) {
        const ov = rawOverrides[i];
        const dur = ov !== null ? ov : uncustomDur;
        const startSec = cursor;
        const endSec = cursor + dur;
        slots.push({
          index: i,
          startSec,
          endSec,
          durationSec: dur,
          isCustom: ov !== null,
          isAnchored: isAnchoredFlags[i],
        });
        cursor = endSec;
      }
    }
  }

  const lastEnd = slots.length > 0 ? slots[slots.length - 1].endSec : 0.5;
  return {
    slots,
    totalSlidesDurationSec: Math.max(0.5, lastEnd),
  };
}

export interface ActiveSlideFrameState {
  currentIndex: number;
  nextIndex: number;
  activeTransitionStyle: SlideTransitionStyle;
  slideProgress: number;
  transitionProgress: number;
  slotDurationSec: number;
}

export function computeActiveSlideState(
  totalSlides: number,
  timeSec: number,
  totalDurationSec: number,
  transitionStyle: SlideTransitionStyle,
  slideDurationSec: number,
  autoFitSlidesToAudio: boolean,
  perPairTransitions?: Record<number, SlideTransitionStyle>,
  perSlideDurations?: Record<number, number>,
  perSlideStartTimes?: Record<number, number>
): ActiveSlideFrameState {
  if (totalSlides <= 1) {
    const customSingle = perSlideDurations?.[0];
    const safeDur =
      typeof customSingle === 'number' && Number.isFinite(customSingle) && customSingle >= 0.3
        ? clampIndividualSlideDuration(customSingle)
        : Math.max(1.5, totalDurationSec || slideDurationSec || 4);
    return {
      currentIndex: 0,
      nextIndex: 0,
      activeTransitionStyle: transitionStyle,
      slideProgress: Math.max(0, Math.min(1, timeSec / safeDur)),
      transitionProgress: 0,
      slotDurationSec: safeDur,
    };
  }

  const { slots, totalSlidesDurationSec } = computeSlideTimelineSlots(
    totalSlides,
    totalDurationSec,
    slideDurationSec,
    autoFitSlidesToAudio,
    perSlideDurations,
    perSlideStartTimes
  );

  const safeTime = Math.max(0, timeSec);
  const cycleTime = totalSlidesDurationSec > 0 ? safeTime % totalSlidesDurationSec : 0;

  let activeSlot = slots[slots.length - 1];
  for (let i = 0; i < slots.length; i++) {
    if (cycleTime < slots[i].endSec - 1e-6 || i === slots.length - 1) {
      activeSlot = slots[i];
      break;
    }
  }

  const currentIndex = activeSlot.index;
  const nextIndex = (currentIndex + 1) % totalSlides;
  const slotDurationSec = Math.max(0.3, activeSlot.durationSec);
  const localTime = Math.max(0, cycleTime - activeSlot.startSec);
  const slideProgress = Math.max(0, Math.min(1, localTime / slotDurationSec));

  const pairOverride = perPairTransitions?.[currentIndex];
  const activeTransitionStyle: SlideTransitionStyle = isValidTransitionStyle(pairOverride)
    ? pairOverride
    : transitionStyle;

  if (activeTransitionStyle === 'none') {
    return {
      currentIndex,
      nextIndex,
      activeTransitionStyle,
      slideProgress,
      transitionProgress: 0,
      slotDurationSec,
    };
  }

  const transitionWindow = Math.min(0.85, slotDurationSec * 0.38);
  const transitionStart = Math.max(0, slotDurationSec - transitionWindow);
  const transitionProgress =
    localTime > transitionStart && transitionWindow > 0.02
      ? Math.max(0, Math.min(1, (localTime - transitionStart) / transitionWindow))
      : 0;

  return {
    currentIndex,
    nextIndex,
    activeTransitionStyle,
    slideProgress,
    transitionProgress,
    slotDurationSec,
  };
}
