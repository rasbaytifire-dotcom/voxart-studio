/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface KemanStarterDoc {
  title: string;
  category: string;
  content: string;
}

export const KEMAN_STARTER_KNOWLEDGE_PACK: KemanStarterDoc[] = [
  {
    title: 'Keman AI — Charte Visuelle Anti-Clichés (Sénégal & Afrique)',
    category: 'axes',
    content: `RÈGLE D'OR VISUELLE DE KEMAN AI (PAR RIDIALART) :
1. À BANNIR ABSOLUMENT : Les scènes « africaines » génériques (savane stéréotypée, masques inventés sans origine, huttes génériques est-africaines posées au Sénégal, tenues hybrides fantaisistes, pauvreté misérabiliste ou futurisme occidental plaqué).
2. ANCRAGE SÉNÉGALAIS PRIORITAIRE :
   - Paysages & lieux précis : steppe du Ferlo, terres salées du Sine, rives du Fleuve Sénégal, mangroves et fromagers de Casamance (cases à impluvium diola), façades ocres et balcons de Saint-Louis, pierre volcanique et ruelles de Gorée, corniche et architecture contemporaine de Dakar.
   - Lumières naturelles : brume dorée d'harmattan, lumière rasante du matin sur le sable ocre, crépuscule ambre du Sine, nuit bleu cobalt sous clair de lune.
   - Tenues & gestuelles : Grand Boubou (Mbubb mi), sous-boubou col montant (Jamp Poot), pantalon bouffant (Caya / Tiaya), tenue Baye Lahad, foulard Musóor noué avec port de tête droit, babouches Marakiss en cuir gravé, bonnet incliné 11h ou 1h.
3. ÉLARGISSEMENT CONTINENTAL MAÎTRISÉ :
   - Quand le sujet dépasse le Sénégal, nommer explicitement l'aire culturelle (Mandingue, Peul, Akan/Ashanti Kente, Yoruba, Éthiopie lalibela/habesha, Congo, Touareg/Sahel) et décrire ses étoffes, motifs et architectures réels sans jamais tout mélanger.`,
  },
  {
    title: 'Keman AI — Oralité Sénégalaise, Griot & Taasu (Direction Vocale)',
    category: 'contes',
    content: `CODES D'ORALITÉ SÉNÉGALAISE POUR LA SYNTHÈSE VOCALE :
- Ouverture : Interpeller l'auditoire avec présence et respect (ex. appel calme, pause courte avant le thème, image ancrée dans la terre ou la parole des anciens).
- Rythme Taasu : Phrases courtes, percutantes, symétrie sonore, retours rythmiques et césures nettes (—) pour donner l'effet de scansion sur un tempo de Sabar ou de Tama.
- Cadence Griot / Conte sous l'arbre à palabres : Alterner respiration posée, phrases graves sur la mémoire et accélérations vivantes dans les dialogues ou les proverbes.
- Mise en forme pour voix IA : Aérer les phrases avec des virgules respiratoires et des points plutôt que de longues phrases complexes ; indiquer les moments d'emphase ou de pause pour guider le rendu sonore.`,
  },
  {
    title: 'Keman AI — Lexique Wolof & Repères de Prononciation Vocale',
    category: 'axes',
    content: `LEXIQUE ENDOGENE WOLOF & REPÈRES DE PRONONCIATION :
- Kémaan (prononcé « ké-maane ») : miracle, prodige créatif.
- Kàddu (prononcé « kaad-dou ») : la parole, le propos qui porte du sens.
- Cosaan (prononcé « tcho-saane ») : les racines, l'origine, la tradition fondatrice.
- Xam-Xam (prononcé avec « kh » raclé : « kham-kham ») : la connaissance, le savoir profond.
- Teranga (prononcé « té-rane-ga ») : l'hospitalité noble, le sens de l'accueil et du partage.
- Jàmm (prononcé « diam ») : la paix. Ex. « Jàmm rekk » (la paix seulement).
- Jërëjëf (prononcé « diè-reu-dièf ») : merci.
- Ndank-ndank (prononcé « ndane-k ndane-k ») : doucement, avec patience et maîtrise.
- Ndimbal (prononcé « ndim-bale ») : l'entraide, le soutien.
- Nit (prononcé « nite ») : l'être humain, la personne digne.
CONSEIL PRATIQUE POUR LA LECTURE AUDIO : Lors de la génération de scripts vocaux, privilégier les mots wolof bien orthographiés à l'écrit tout en évitant les abréviations, et ajouter une courte pause autour des mots-clés pour que l'intonation reste claire et respectueuse.`,
  },
  {
    title: 'Keman AI — Proverbes & Dictons Sénégalais d’Oralité',
    category: 'contes',
    content: `RÉPERTOIRE DE DICTONS & PROVERBES À INTÉGRER DANS LES RÉCITS :
1. « Nit, nit ay garabam. » — L'être humain est le remède de l'être humain (valeur de solidarité et de lien social).
2. « Ndank-ndank mooy jàpp golo ci ñaay. » — C'est pas à pas, avec patience, qu'on attrape le singe dans la brousse (maîtrise, persévérance).
3. « Ku bëgg lem, ñeme yamb. » — Qui veut le miel doit avoir le courage d'affronter les abeilles (exigence artistique et effort).
4. « Xam sa bopp mooy xam sa cosaan. » — Se connaître soi-même, c'est connaître ses racines.
5. « Lu jafe-jafe metti, Yàlla moo ko gëna mag. » — Quelle que soit l'épreuve, l'espérance et le dépassement restent plus grands.
6. « Bennoo mooy doole. » — L'union fait la force.
USAGE : Utiliser ces dictons avec justesse en ouverture, en pivot moral d'un conte ou en chute percutante d'un slam.`,
  },
  {
    title: 'Keman AI — Repères Sonores & Instruments Authentiques',
    category: 'organologie',
    content: `CORRESPONDANCE ÉMOTIONS NARRATIVES <-> INSTRUMENTS AUTHENTIQUES :
- Kora (21 cordes, jeu vertical aux 2 pouces et 2 index) : narration noble, méditation, mémoires royales, transitions douces et lumineuses.
- Sabar (Nder soliste, Mbëng-mbëng, Thiol basse ; main gauche nue + baguette Galagne) : énergie urbaine ou villageoise, danse, urgence rythmique, taasu festif ou épique.
- Tama (tambour d'aisselle parlant, baguette coudée) : dialogues rythmés, modulation tonale expressive qui suit les inflexions de la voix humaine.
- Riti / Ñañeru (violon monocorde peul en bois de fromager et peau de varan) : nostalgie, grands espaces sahéliens, recueillement, émotion profonde.
- Xalam (luth traditionnel ouest-africain) : chroniques généalogiques, poésie sèche et incisive, ancrage terrien.
- Balafon (lames de bois accordées sur calebasses) : chaleur mélodique mandingue/casamançaise, ouverture cérémonielle ou contemplative.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Standards Visuels Kora, Yëre Wolof & Tiaya',
    category: 'vestimentaire',
    content: `RÉFÉRENTIEL VISUEL VALIDÉ (RIDIALART-VISION) :
1. TERMINOLOGIE WOLOF EXACTE :
   - 'Mbubb' = haut uniquement ; 'Tubëy' = bas uniquement ; 'Yëre Wolof' (ou 'Sabador ak Tubëy / Caaya') = ensemble complet.
   - Textile signature : tissage artisanal Manjak allié au Bazin indigo profond, broderies géométriques cuivre/or et micro-filaments cyan discrets tissés dans la matière.
2. COUPE AUTHENTIQUE DU TIAYA / CAAYA (ANTI-SAROUEL) :
   - Étoffe très large froncée et plissée à la taille, entrejambe très bas et plat, plis verticaux abondants tombant droit avec ouvertures larges et souples aux chevilles.
   - INTERDIT : pantalon tubulaire, sarouel fuselé, bas resserré aux chevilles (Negative: tapered trousers, narrow ankle cuffs, modern sarouel).
3. MAROQUINERIE DE NGAYE MÉKHÉ :
   - 'Marakiss' / 'Dallou Ngay' : babouches artisanales en cuir cognac véritable à bout pointu allongé, motifs géométriques repoussés à la main et talon ouvert (Negative: rounded sandals, open-toed strappy sandals).
4. ANATOMIE EXACTE DE LA KORA (ANTI-CLÉS DE GUITARE) :
   - Calebasse recouverte de peau de vache + clous bronze (tanka), grand chevalet central vertical, double rangée de 21 cordes, manche en ébène avec anneaux d'accordage en cuir tressé (konso).
   - INTERDIT : mécaniques métalliques de guitare moderne (Negative: NO metal guitar tuning pegs, NO guitar machine heads).
   - Jeu : mains tenant les deux poignées en bois, seuls les 2 pouces et les 2 index pincent activement les cordes.
5. INVARIANTS IDENTITAIRES :
   - Chevalière en argent martelé à l'annulaire gauche (gravée 'STUDIO RIDIALART VISION' si pertinent), décor en impasto argile ocre + cuivre oxydé + fissures dorées façon kintsugi, clair-obscur doré de fin d'après-midi, et sceau matriciel circulaire cyan/or 'RIDIALART-VISION' en bas à droite si demandé.`,
  },
  {
    title: 'Keman AI — Gabarit de Prompt Image 6 Blocs & Contraintes Négatives',
    category: 'axes',
    content: `MÉTHODE DE RÉDACTION D'UN PROMPT PARFAIT DU 1ER COUP (EN ANGLAIS) :
Chaque prompt généré par Keman AI pour Imagen / Nano Banana / Gemini / Midjourney doit respecter ces 6 blocs :
1. CADRAGE & SUJET : ratio (ex. vertical 9:16), type de plan (portrait poitrine / plan pied complet / gros plan macro), âge, posture digne, geste exact des doigts.
2. ANATOMIE INSTRUMENTALE + ANTI-ERREURS : matériaux réels + pièces authentiques (ex: traditional leather konso tuning rings tied on dark ebony neck, tall vertical wooden bridge splitting 21 strings, NO metal guitar tuning pegs, NO machine heads).
3. TENUE YËRE WOLOF & MAROQUINERIE : décrire la géométrie textile en anglais (ample deep indigo woven Manjak and Bazin grand boubou, authentic wide-draped pleated tiaya with flat low drop crotch and wide straight non-tapered ankle openings, handcrafted cognac leather marakiss babouches with elongated pointed toe tips and open backless heels).
4. CYBER-ARTISANAT DOSÉ : micro-gravures capillaires de cuivre conducteur et fins fils optiques cyan/or intégrés dans le bois et le tissage — JAMAIS d'éclairs néon criards.
5. DÉCOR & LUMIÈRE : impasto épais d'argile ocre, patine de cuivre oxydé, reliefs géométriques gravés et fissures dorées kintsugi sous lumière clair-obscur dorée de fin d'après-midi.
6. CONTRAINTES À ÉVITER (Avoid) : generic African village, western tuning pegs, tapered sarouel cuffs, rounded sandals, plastic texture, deformed hands.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Triptyque Maître de la Kora (Plans 1, 2, 3)',
    category: 'prompt_templates',
    content: `TEMPLATES VALIDÉS & CORRIGÉS (KORA KONSO SANS CLÉS DE GUITARE) — COLLECTION LES GARDIENS DE LA VIBRATION (9:16) :

[PLAN 1 — PORTRAIT RAPPROCHÉ POITRINE]
Prompt (EN) : Cinematic medium close-up, vertical 9:16, 8k resolution, photorealistic with heavy sculptural impasto plastic art aesthetic. A distinguished elderly Senegalese patriarch master Kora player in his late 50s with short salt-and-pepper graying hair and beard, seated with noble composure, wearing a complete traditional yëre wolof grand boubou crafted from heavy deep indigo woven Manjak and Bazin fabric, richly adorned with raised copper-gold geometric embroidery seamlessly fused with subtle glowing cyan and golden endogenous micro-circuit filaments. He holds a 21-string Kora vertically using the ancestral technique: only thumbs and index fingers actively plucking the double parallel rows of strings over a tall central wooden bridge while ring and little fingers grip the wooden handposts. On his left ring finger, a heavy handcrafted hammered silver signet ring engraved with 'STUDIO RIDIALART VISION'. The Kora features an authentic cowhide-covered calabash resonator with bronze tack patterns and a long dark ebony neck wrapped strictly with traditional woven leather konso tuning rings and finely engraved hairline cyan fiber-optic traces—absolutely no metal guitar tuning pegs. Background: sculptural heavy impasto ochre clay and oxidized copper walls carved with West African geometric reliefs, golden kintsugi cracks, and subtle circuit veins under dramatic chiaroscuro golden late-afternoon light. Optional bottom-right circular cyan-and-gold matrix seal 'RIDIALART-VISION - STUDIO DE CRÉATION NUMÉRIQUE'.
Negative : metal guitar tuning pegs, guitar machine heads, sarouel, narrow cuffs, rounded sandals, generic smooth digital background, western clothing, deformed hands, blurry text.

[PLAN 2 — PLAN PIED COMPLET (YËRE WOLOF & TIAYA)]
Prompt (EN) : Full-body vertical 9:16 shot of a distinguished elderly Senegalese patriarch master Kora player in his late 50s with short salt-and-pepper graying hair and beard, seated on a carved wooden bench inside the sculptural Studio RidiaLArt-Vision sanctuary. Complete authentic yëre wolof ensemble: ample deep indigo woven Manjak and Bazin grand boubou paired with an authentic wide-draped traditional tiaya (caaya)—a single expansive piece of indigo fabric gathered into abundant vertical pleats with a flat low-draped drop crotch and loose, straight, non-tapered openings around the ankles, embroidered with copper-gold geometry and subtle cyan micro-circuit threads. Handcrafted cognac-brown leather Senegalese babouches (marakiss / dallou ngay) with distinctly elongated sharply pointed toe tips, hand-tooled geometric embossing, and open backless heels resting on an earthen impasto floor inlaid with bronze and cyan veins. He holds his 21-string calabash Kora with leather konso tuning rings on its dark ebony neck (no metal guitar tuning pegs) and wears his engraved silver signet ring on his left ring finger. Impasto ochre clay and oxidized copper relief walls with golden kintsugi cracks in warm chiaroscuro late-afternoon light.
Negative : metal guitar tuning pegs, guitar machine heads, tapered trousers, sarouel pants, narrow ankle cuffs, open-toed strappy sandals, rounded shoes, flat lighting.

[PLAN 3 — GROS PLAN MACRO (TIAYA & DALLOU NGAY)]
Prompt (EN) : Cinematic macro close-up, vertical 9:16, focusing on the lower drape of a seated Senegalese Kora player's outfit. Abundant vertical pleats and wide straight non-tapered fall of an authentic deep indigo woven Manjak and Bazin tiaya (caaya), featuring raised gold and copper geometric embroidery intertwined with subtle glowing cyan micro-circuit traces. Handcrafted cognac-brown leather Senegalese babouches (marakiss / dallou ngay) with distinctly elongated sharply pointed toe tips, intricate hand-tooled geometric embossing, and open heels resting on a sculptural earthen impasto floor inlaid with glowing cyan circuit veins. Bottom edge of the cowhide calabash Kora resonator with bronze tacks visible at the top of the frame. Warm chiaroscuro golden afternoon light grazing the tactile weave and leather grain, shallow depth of field.
Negative : tapered pants, cuffed trousers, open-toed sandals, plastic leather texture, blurry embroidery.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Maître du Sabar (Organologie, Pantalon Tiaya & Animation)',
    category: 'prompt_templates',
    content: `RÉFÉRENTIEL VALIDÉ — COLLECTION LES GARDIENS DE LA VIBRATION (MAÎTRE DU SABAR, 9:16) :

1. PROPORTIONS & ANATOMIE DU SABAR (ANTI-DJEMBÉ) :
   - Fût élancé en bois sombre sculpté de motifs horizontaux, légèrement cintré vers le bas sur une base pleine (NO open cutout drum base, NO djembe, NO ashiko).
   - Hauteur stricte : s'arrête au niveau du milieu des cuisses du batteur debout (NO tall chest-high drum).
   - Tension : 6 chevilles horizontales en bois (pëgs) au total — en vue de face, seules 3 ou 4 chevilles perpendiculaires au fût sont visibles (1 par profil latéral, 1 ou 2 au centre) avec longues lanières blanches regroupées vers le bas par un lien horizontal.
   - Jeu : main gauche nue + baguette droite fine et souple (galan) en main droite (chevalière argent 'STUDIO RIDIALART VISION' à l'annulaire), générant ondes acoustiques dorées et étincelles cyan.
2. DISTINCTION VESTIMENTAIRE :
   - Pour le Maître du Sabar : Grand Boubou indigo (mbubb, manches relevées sur les épaules) + Pantalon Tiaya brodé (coupe contemporaine à 2 jambes resserrées aux chevilles), à ne pas confondre avec le Tiaya/Caaya authentique non fuselé.

[TEMPLATE IMAGE VALIDÉ — PLAN PIED SABAR (EN)]
Prompt : Full-body vertical 9:16 shot of a young, energetic Senegalese Sabar virtuoso (géwël) in his late 20s with short tied-back locs standing inside the sculptural Studio RidiaLArt-Vision sanctuary, leaning slightly forward over a compact, slender dark carved hardwood Sabar drum whose goatskin drumhead reaches strictly to mid-thigh level and whose flat solid wooden base rests on the earthen floor. Horizontal geometric wood carvings with glowing cyan fiber-optic micro-circuits, upper rawhide collar with braided white lacing, 4 horizontally protruding wooden tension pegs visible across the front (1 left profile, 2 center, 1 right profile, 6 equidistant pegs total), and long vertical white cords gathered near the waist. Bare left hand and thin straight wooden galan drumstick in right hand (wearing hammered silver signet ring) strike the goatskin head, generating subtle golden acoustic ripples. Deep indigo woven Manjak and Bazin grand boubou with sleeves folded back over shoulders, copper-gold and cyan embroidery, paired with matching embroidered pantalon tiaya and cognac-brown pointed-toe Senegalese babouches (marakiss / dallou ngay). Impasto ochre clay wall with carved reliefs and golden kintsugi cracks, warm chiaroscuro afternoon light.
Negative : tall chest-high drum, djembe, ashiko, open cutout drum base, 5 or more front pegs, upward pointing pegs, bent tama stick, flat lighting.

[TEMPLATE ANIMATION VIDÉO 9:16 (GOOGLE FLOW / VEO)]
Motion Prompt : Dynamic slow-motion cinematic push-in (Slow Dolly In, Cinema Gimbal) on the Senegalese master Sabar drummer. Bare hand and slender straight galan stick strike the mid-thigh-level goatskin drumhead in a rapid polyrhythmic Senegalese cadence. With every strike, golden acoustic shockwaves and luminous cyan pulses ripple across the drumhead, travel down the carved fiber-optic circuits of the slender Sabar body, and shimmer along the indigo grand boubou and pantalon tiaya. Fine golden dust motes float in warm chiaroscuro afternoon light against the impasto clay and golden kintsugi wall. Photorealistic, 24fps.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Maître du Balafon (Organologie, Jeu au Sol & Animation)',
    category: 'prompt_templates',
    content: `RÉFÉRENTIEL VALIDÉ — COLLECTION LES GARDIENS DE LA VIBRATION (MAÎTRE DU BALAFON, 9:16) :

1. ARCHITECTURE DU BALAFON AUTHENTIQUE (ANTI-MARIMBA) :
   - Châssis léger en bois/bambou ligaturé par des lanières de cuir brut en **trapèze asymétrique** : large et haut côté graves (lames longues en bois de vène, grandes calebasses suspendues), puis affiné et plus bas côté aigus (lames courtes, petites calebasses).
   - Posé directement à même le sol devant le musicien assis sur un tabouret bas en bois sculpté (NO rectangular xylophone, NO balafon on lap, NO western marimba).
   - Jeu avec deux fines mailloches en bois terminées par des têtes en caoutchouc naturel sombre, générant des ondes dorées et des impulsions cyan dans les calebasses graduées et sur le sol en terre.
2. TENUE & INVARIANTS :
   - Yëre Wolof en tissage Manjak + Bazin indigo profond avec broderies cuivre/or et filaments cyan, chevalière argent 'STUDIO RIDIALART VISION' à l'annulaire gauche, mur impasto ocre/cuivre oxydé et kintsugi doré.

[TEMPLATE IMAGE VALIDÉ — PLAN PIED BALAFON (EN)]
Prompt : Full-body vertical 9:16 shot of a middle-aged Senegalese master Balafon player (griot / balafoniste) in his late 40s with a cleanly shaved bald head, seated on a very low carved wooden stool inside the sculptural Studio RidiaLArt-Vision sanctuary, leaning slightly forward to play an authentic West African trapezoidal Balafon resting directly on the earthen floor in front of him. Lightweight bamboo and wooden frame bound with braided rawhide leather thongs forming a distinct asymmetric trapezoid—wide and tall on the left bass end (long dark rosewood keys and large suspended natural calabash resonators) and tapering sharply into a narrow, much lower treble end on the right (short hardwood keys and small suspended calabash resonators). Glowing cyan fiber-optic micro-circuits pulse along the slender wooden rails and graduated calabashes. Both hands hold thin wooden mallets tipped with dark rubber heads, striking the floor-standing Balafon keys and emitting golden acoustic light ripples. Hammered silver signet ring engraved with 'STUDIO RIDIALART VISION' on his left ring finger, deep indigo woven Manjak and Bazin yëre wolof grand boubou with copper-gold embroidery and glowing cyan micro-circuits. Impasto ochre clay and oxidized copper wall with West African geometric reliefs, golden kintsugi cracks, earthen floor inlaid with cyan circuit veins, warm chiaroscuro late-afternoon light.
Negative : rectangular xylophone, balafon on lap, heavy thick furniture legs, western marimba, flat lighting, blurry text.

[TEMPLATE ANIMATION VIDÉO 9:16 (GOOGLE FLOW / VEO)]
Motion Prompt : Slow, fluid cinematic push-in (Slow Dolly In, Very Slow, Cinema Gimbal) on the Senegalese master Balafon player seated on his low wooden stool. Hands move gracefully with rubber-tipped wooden mallets striking the rosewood keys of the trapezoidal floor-standing Balafon in a cascading mandingue melody. Golden acoustic light ripples radiate from the keys, luminous cyan energy pulses travel through the graduated calabash resonators and along the earthen floor circuits, and cyber-endogenous embroidery on his indigo Manjak yëre wolof shimmers softly in warm golden sunbeams against the impasto clay and kintsugi wall. Photorealistic, 24fps.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Maître du Xalam (Organologie, Grand Boubou & Animation)',
    category: 'prompt_templates',
    content: `RÉFÉRENTIEL VALIDÉ — COLLECTION LES GARDIENS DE LA VIBRATION (MAÎTRE DU XALAM, 9:16) :

1. PROPORTIONS & ANATOMIE DU XALAM (ANTI-GUITARE) :
   - Luth wolof compact et élancé : caisse monoxyle en pirogue étroite d'environ 30 à 35 cm (à l'échelle de l'avant-bras), intégralement enveloppée de peau tendue (NO protruding wooden rim on soundboard) avec ouverture acoustique circulaire à l'extrémité gauche.
   - Manche cylindrique fin, lisse et sans frettes (NO fretted neck, NO western tuning pegs), ligaturé de fines lanières de cuir coulissantes pendant librement.
   - Tenu horizontalement : main gauche soutenant le manche (chevalière argent 'STUDIO RIDIALART VISION' à l'annulaire), pouce et index droits pinçant les cordes au-dessus de la peau (cadence xawaré) avec lueur acoustique dorée et cyan.
2. AMPLEUR DU GRAND BOUBOU (MBUBB / YËRE WOLOF) :
   - Bazin damassé et tissage Manjak indigo profond véritablement ample et enveloppant, manches larges drapées sur les épaules retombant jusqu'aux chevilles sur les babouches pointues (marakiss / dallou ngay).

[TEMPLATE IMAGE VALIDÉ — PLAN PIED XALAM (EN)]
Prompt : Full-body vertical 9:16 shot of a seasoned Senegalese master Xalam player (géwël) in his early 50s wearing a finely embroidered deep indigo Senegalese kufi cap (bonnet traditionnel), seated on a carved wooden bench inside the sculptural Studio RidiaLArt-Vision sanctuary, playing a compact, authentically proportioned traditional Wolof Xalam lute held horizontally across his lap. True compact forearm scale: small, narrow rawhide-wrapped canoe-shaped resonator body (about 30 to 35 cm long, no protruding wooden rim on top) with circular sound hole at the far left end, paired with a thin slender cylindrical wooden stick neck without frets, bound with thin leather tuning rings and long hanging leather thongs, accented with subtle glowing cyan fiber-optic micro-circuits. Right hand rests over the rawhide resonator plucking strings with thumb and index finger (soft golden-cyan glow); left hand wearing a hammered silver signet ring engraved with 'STUDIO RIDIALART VISION' grips the thin cylindrical neck. Truly voluminous Senegalese grand boubou (mbubb): expansive heavyweight flowing Bazin damassé and woven Manjak indigo robe with wide sweeping sleeves cascading down to his ankles, with gold, copper, and glowing cyan cyber-endogenous embroidery on the chest. Cognac-brown leather pointed-toe babouches (marakiss / dallou ngay) on earthen impasto floor with cyan circuit veins, impasto ochre clay wall with West African geometric reliefs and golden kintsugi cracks, warm chiaroscuro late-afternoon light.
Negative : oversized guitar-sized lute, fretted neck, western tuning pegs, protruding wooden rim on soundboard, tight robe, flat lighting, blurry text.

[TEMPLATE ANIMATION VIDÉO 9:16 (GOOGLE FLOW / VEO)]
Motion Prompt : Slow, intimate cinematic push-in (Slow Dolly In, Very Slow, Cinema Gimbal) on the Senegalese master Xalam player seated on his carved wooden bench. Right thumb and index finger delicately pluck the strings of the compact rawhide-wrapped Xalam lute in an expressive Wolof xawaré cadence while hanging leather thongs sway gently. Golden acoustic light ripples and luminous cyan pulses shimmer along the slender fretless neck and the cyber-endogenous embroidery of his voluminous indigo Bazin grand boubou in warm chiaroscuro afternoon light against the impasto clay and golden kintsugi wall. Photorealistic, 24fps.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Synthèse Intégrale du Quatuor (Kora, Sabar, Balafon, Xalam)',
    category: 'axes',
    content: `CORPUS INTÉGRAL — LES GARDIENS DE LA VIBRATION (STUDIO RIDIALART-VISION) :

1. MANIFESTE SYNTHESTHÉSIQUE :
   - Transposer l'éphémère sonore sénégalais en matière sculpturale (impasto argile ocre, cuivre oxydé, fissures dorées kintsugi) fusionnée à des circuits en fibre optique cyan et or. Le griot / géwël incarne un maître contemporain dont le geste active des flux lumineux.
2. TAXONOMIE & DIFFÉRENCIATION DES 4 MAÎTRES (ZÉRO CLONE) :
   - KORA : patriarche aîné (~60 ans, barbe et cheveux courts grisonnants sel-et-poivre), assis, 21 cordes verticales, calebasse peau cloutée, manche ébène à anneaux de cuir konso (NO guitar pegs), jeu pouces + index.
   - BALAFON : maître ~45-50 ans au crâne rasé net, assis sur tabouret bas, trapèze asymétrique posé directement au sol, châssis léger cuir brut, calebasses graduées, 2 mailloches caoutchouc.
   - SABAR : jeune virtuose énergique (~25-30 ans, tresses courtes / locs relevées), debout, fût élancé base pleine hauteur mi-cuisse (jamais évasé en djembé), 6 chevilles horizontales pëgs (4 max visibles de face), lanières blanches, main gauche nue + baguette droite galan ; pantalon tiaya brodé.
   - XALAM : maître ~50 ans portant un bonnet traditionnel sénégalais brodé indigo, assis, format compact (30-35 cm avant-bras), caisse en pirogue recouverte de peau avec trou gauche, manche cylindrique fin sans frettes à lanières de cuir, tenu horizontalement, grand boubou Bazin/Manjak ample jusqu'aux chevilles.
3. GARDE-FOUS ANTI-HALLUCINATION :
   - Jamais 4 visages identiques/clonés ; jamais de djembé/pied ajouré ni forme évasée à la place du Sabar ; jamais de marimba rectangulaire à la place du Balafon ; jamais de guitare/frettes sur le Xalam ni de clés métalliques sur la Kora ; jamais de sarouel à la place du Tiaya/Caaya authentique.

[TEMPLATE IMAGE D'ENSEMBLE — QUATUOR DANS LE SANCTUAIRE (16:9 / 9:16)]
Prompt : Cinematic wide shot, 16:9, 8k resolution, photorealistic with heavy sculptural impasto plastic art aesthetic inside the grand Studio RidiaLArt-Vision sanctuary. Four visually distinct Senegalese master musicians (griots / géwël) perform together in a harmonious semi-circle bathed in dramatic chiaroscuro golden late-afternoon sunbeams: on the left, an elderly patriarch Kora master (late 50s, graying salt-and-pepper hair and beard) seated holding his 21-string calabash Kora with leather konso tuning rings and glowing cyan fiber-optic ebony neck (no metal guitar tuning pegs); center-left, a middle-aged Balafon master with a cleanly shaved bald head seated on a low wooden stool playing an asymmetric trapezoidal Balafon resting directly on the earthen floor with graduated calabash resonators; center-right, a young energetic Sabar virtuoso (late 20s, short tied-back locs) standing and leaning forward over a slender, non-flared mid-thigh-height dark wooden Sabar drum with a solid cylindrical lower base, strictly 4 horizontal wooden tension pegs visible across the front, and vertical white cords, striking it with bare hand and thin wooden galan stick; on the right, a seasoned Xalam master (early 50s, wearing a deep indigo embroidered traditional Senegalese kufi cap) seated in a voluminous indigo Bazin grand boubou holding a compact forearm-sized rawhide-wrapped fretless Xalam lute. Deep indigo woven Manjak and Bazin yëre wolof ensembles with copper-gold and glowing cyan cyber-endogenous embroidery, authentic tiaya drapes (plus pantalon tiaya for Sabar), cognac-brown pointed-toe marakiss / dallou ngay babouches, hammered silver signet rings. Golden and cyan acoustic waves connect the four instruments against monumental impasto ochre clay and oxidized copper walls with West African geometric reliefs and golden kintsugi cracks.
Negative : identical faces, clone characters, djembe goblet shape, wide flared drum, 5 or more front pegs, western guitar, metal guitar tuning pegs, rectangular marimba, sarouel pants, rounded sandals, generic smooth CGI, deformed hands, blurry text.

[TEMPLATE ANIMATION QUATUOR 6s (GOOGLE FLOW / VEO)]
Motion Prompt : Slow, sweeping cinematic crane shot (Slow Lateral Pan / Gentle Push-In, Very Slow, Cinema Gimbal) moving across the four Senegalese master musicians performing together inside the Studio RidiaLArt-Vision sanctuary. Thumbs and index fingers pluck the 21-string Kora, rubber-tipped mallets dance across the floor-standing trapezoidal Balafon, bare hand and slender galan stick strike the mid-thigh Sabar drum, and fingers pluck the compact rawhide Xalam lute. Luminous golden acoustic waves and cyan fiber-optic pulses weave together into a polyrhythmic light tapestry against the impasto clay and golden kintsugi wall. Photorealistic, 24fps.`,
  },
  {
    title: 'Patrimoine Sénégal — Grands Maîtres & Références par Instrument (Tama, Sabar, Kora, Balafon, Xalam, Riti)',
    category: 'organologie',
    content: `FIGURES MAJEURES & MAÎTRES DE RÉFÉRENCE DES INSTRUMENTS DU SÉNÉGAL :

1. TAMA (Tambour d'aisselle parlant / Talking Drum — jeu à la baguette coudée + modulation par pression du bras) :
   - Massamba Diop : virtuose international originaire du Sénégal, pilier du groupe Dande Lenol de Baaba Maal et interprète solo du tama sur la bande originale oscarisée de Black Panther (thème de T'Challa).
   - Assane Thiam : maître incontesté du tama au sein du Super Étoile de Dakar de Youssou N'Dour, célèbre pour son dialogue tonal millimétré avec la voix et les phrases sabar du mbalax.
   - Lignées des maîtres du tama (Cayor, Sine, Fouta) : transmis dans les familles de griots géwël et gawlo pour « faire parler » le tambour selon les tons des langues wolof et pulaar.

2. SABAR (Tambours royaux wolof & sérères : Nder, Mbëng-mbëng, Thiol, Tungoné, Talmbatt — main nue + baguette galan) :
   - Doudou Ndiaye Rose (1930–2015) : « Tambour-Major » légendaire, reconnu Trésor Humain Vivant par l'UNESCO, chef de l'orchestre des Rosettes et créateur/codificateur de centaines de rythmes (Mbalax, Gaïndé, Chant des Oiseaux).
   - Héritiers et maîtres de la lignée Ndiaye Rose : Moustapha Ndiaye Rose, Birame Ndiaye Rose, Bakane Seck, Thio Mbaye, Mbaye Dieye Faye (Super Étoile de Dakar), Alioune Mbaye Nder.

3. KORA (Harpe-luth mandingue et casamançaise à 21 cordes et anneaux en cuir konso) :
   - Soundioulou Cissoko : surnommé le « Roi de la Kora », figure fondatrice du rayonnement sénégambien de la kora à Dakar et en Casamance.
   - Lamine Konté : pionnier de la kora contemporaine et des répertoires de Casamance, auteur de ponts entre tradition jali et musique savante.
   - Ablaye Cissoko : maître originaire de Saint-Louis (Ndar), reconnu pour la pureté acoustique de son jeu et ses dialogues transculturels.
   - Seckou Keita (originaire de Ziguinchor/Casamance) et Soriba Kouyaté : virtuoses ayant renouvelé la vélocité polyphonique de la kora.

4. BALAFON (Xylophone trapézoïdal posé au sol à lames de bois de vène et calebasses graduées) :
   - Traditions maîtresses du Sénégal méridional et oriental : grands ensembles mandingues et balantes de Casamance (Sédhiou, Kolda, Ziguinchor — balafons sacrés kunye) et traditions bassari/bédik de Kédougou.
   - Référence sénégambienne : les lignées de jali et balafonistes de Casamance ainsi que l'influence historique de Kélétigui Diabaté sur le répertoire mandingue ouest-africain.

5. XALAM / HODDU (Luth traditionnel wolof, peul et toucouleur à caisse en peau sans frettes) :
   - Samba Diabaré Samb (1924–2008) : grand maître géwël du xalam classique wolof, gardien des récits épiques et généalogiques du Cayor et du Djolof (cadences xawaré).
   - Mansour Seck (Dande Lenol), Doudou Ndiaye Mbengue, Ibrahima Mboup : maîtres du xalam et du hoddu pulaar.
   - Cheikh Tidiane Tall : guitariste majeur ayant transposé les phrasés percussifs et pincés du xalam sur la guitare sénégalaise moderne.

6. RITI / ÑAÑERU (Vièle monocorde peule / toucouleur en bois de fromager, peau de varan et crin de cheval) :
   - Alioune Diop, Issa Sow et les maîtres ñeeño/bergers du Ferlo et du Fouta-Toro, ainsi que Juldeh Camara dans l'aire sénégambienne, dont l'archet accompagne chants pastoraux, éloges et récits épiques du Sahel.`,
  },
  {
    title: 'Patrimoine Sénégal — Peuples, Aires Ethniques & Identités Esthétiques',
    category: 'axes',
    content: `RÉFÉRENCES ETHNIQUES, TEXTILES, ARCHITECTURALES & ESTHÉTIQUES DU SÉNÉGAL :

1. WOLOF & LÉBOU (Cap-Vert, Dakar, Rufisque, Bargny, Cayor, Baol, Djolof, Walo) :
   - Expression culturelle : griots géwël, sabar, xalam, tama, oralité taasu, lutte, théâtre populaire du Simb (faux-lion), danses côtières Ndawrabine (Lébou) et rituel thérapeutique du Ndëpp.
   - Esthétique : Yëre Wolof complet (Mbubb + Tiaya / Caaya ample ou Pantalon Tiaya), Bazin damassé, maroquinerie de Ngaye Mékhé (Marakiss / Dallou Ngay), foulard Musóor noué avec port altier.

2. SÉRÈRES (Siin / Sine, Saalum / Saloum, Petite-Côte, Joal-Fadiouth) :
   - Culture & spiritualité : tradition des Saltigué (devins-guérisseurs), cérémonie annuelle du Xoy à Fatick, culte des Pangool, luttes traditionnelles Mbappat accompagnées de chants héroïques bakk et percussions njuup.
   - Architecture & lieux : greniers sur pilotis sur l'eau et île aux coquillages de Joal-Fadiouth, terroirs de rôniers et terres salées (tannes).

3. HALPULAAR — PEULS & TOUCOULEURS (Fouta-Toro, Ferlo, Fouladou) :
   - Musique & poésie : Riti (ñañeru), Hoddu (xalam peul), chants épiques Gumbala, chants pastoraux Yela et récits des gawlo / wammbaaɓe.
   - Esthétique : teintures indigo profond, coiffes coniques en paille tressée des bergers du Ferlo, parures d'ambre, cornaline et pièces d'argent, architecture en terre (banco) du Fouta-Toro.

4. DIOLA / JOOLA (Basse-Casamance : Oussouye, Mlomp, Brin, Kabrousse) :
   - Architecture unique : cases à impluvium (toit circulaire en entonnoir collectant l'eau de pluie au cœur de l'habitation) et maisons à étages en banco de Mlomp.
   - Traditions : royauté sacrée d'Oussouye, grande cérémonie initiatique du Boukout, luttes traditionnelles Ekonkon, tambours bugarabu, figure historique d'Alin Sitoe Diatta.

5. MANDINGUES / SOCÉS & BALANTES (Moyenne & Haute-Casamance : Sédhiou, Kolda, Ziguinchor) :
   - Musique & rites : harpe-luth Kora des jali, grands Balafons trapézoïdaux (et balafons sacrés balantes), sortie rituelle du Kankurang (masque protecteur en écorces/feuilles rouges inscrit au patrimoine UNESCO).
   - Artisanat Manjak (Mandjaque) : pagnes royaux et rituels tissés à la main en bandes étroites aux motifs géométriques complexes symbolisant lignage, sagesse et protection.

6. BASSARI, BÉDIK & CONIAGUI (Sénégal Oriental — Kédougou / Pays Bassari, UNESCO) :
   - Paysages culturels classés (villages perchés d'Iwol et Ethiwar), architectures circulaires de pierre et d'argile, masques rituels Lukuta, danses agraires et initiatiques de la falaise.`,
  },
  {
    title: 'Patrimoine Sénégal — Pratiques Culturelles, Cérémonies, Lutte & Teranga',
    category: 'contes',
    content: `PRATIQUES CULTURELLES, RITUELS SOCIAUX & ARTS VIVANTS DU SÉNÉGAL :

1. TÀNNIBÉER, SABAR & TAASU :
   - Tànnibéer : veillées nocturnes de sabar au cœur des quartiers ou villages, où danseuses, batteurs (nder soliste) et griots répondent en improvisation rythmique et corporelle.
   - Taasu : art poétique parlé-rythmé traditionnellement porté par les femmes et les griots sur un tempo rapide de sabar ou de tama, mêlant éloquence, satire sociale, éloge et proverbes.

2. LAAMB & MBAPPAT (LUTTE SÉNÉGALAISE) :
   - Plus qu'un sport, un art total réunissant chorégraphie d'entrée, chants de bravoure (bakk) déclamés par le lutteur, percussions sabar/tama, amulettes/préparation mystique et liesse communautaire.

3. FANAL, SIMB, XOY & KANKURANG :
   - Fanal de Saint-Louis (Ndar) : créations nocturnes de lanternes monumentales en bois et papier ajouré éclairées de l'intérieur, portées en procession musicale dans les rues historiques.
   - Simb (Jeu du faux-lion) : performance théâtrale de rue spectaculaire née entre Saint-Louis et Dakar avec grimage, peau, grelots et interactions rythmées avec le sabar.
   - Xoy (Sine) & Boukout (Casamance) & Kankurang (Mandingue/Casamance) : rituels majeurs de cohésion, transmission intergénérationnelle, écologie sacrée et mémoire ancestrale.

4. SPIRITUALITÉ, HOSPITALITÉ (TERANGA) & ART CULINAIRE :
   - Grands rassemblements : Grand Magal de Touba (chants des Xassaïdes de Cheikh Ahmadou Bamba), Gamou de Tivaouane et Kaolack, pèlerinage marial de Popenguine — espaces d'architecture monumentale, calligraphie et ferveur vocale.
   - Attaya (rituel des trois thés) : premier verre amer et corsé, deuxième équilibré, troisième doux et parfumé à la menthe — symbole de patience, d'écoute et de Teranga.
   - Thiéboudienne (Ceebu Jën) inscrit au patrimoine immatériel de l'UNESCO, symbole du savoir-faire culinaire et du partage autour du bol commun.`,
  },
  {
    title: 'Patrimoine Sénégal — Géographie Culturelle & Hauts Lieux Artistiques',
    category: 'axes',
    content: `GÉOGRAPHIE CULTURELLE, RÉGIONS & SANCTUAIRES ARTISTIQUES DU SÉNÉGAL :

1. DAKAR & CAP-VERT (Pôle contemporain & mémoires atlantiques) :
   - Biennale de Dakar (Dak'Art) : grande biennale internationale d'art contemporain africain.
   - Institutions & ateliers : Musée des Civilisations Noires (MCN), Musée Théodore Monod d'Art Africain (IFAN), Village des Arts de Dakar (ateliers de plasticiens et sculpteurs), Île de Gorée (patrimoine mondial UNESCO, basalte, ocres pastel, mémoire historique et résidences d'art).

2. SAINT-LOUIS / NDAR (Mémoire fluviale & architecture métisse) :
   - Ville insulaire classée UNESCO : pont Faidherbe, façades ocres et balcons en fer forgé, quartier des pêcheurs de Guet Ndar, tradition des Signares, Fanal et festival international de Jazz.

3. THIÈS, CAYOR & PETITE-CÔTE (Haute-lisse, cuir & ateliers contemporains) :
   - Thiès : Manufactures Sénégalaises des Arts Décoratifs (MSAD), célèbres mondialement pour la tapisserie monumentale issue de l'École de Dakar.
   - Ngaye Mékhé : capitale artisanale du cuir et de la chaussure traditionnelle (babouches Marakiss / Dallou Ngay).
   - Petite-Côte (Saly, Ngaparou, Popenguine, Joal-Fadiouth) : littoral, amas coquilliers et ateliers de création plastique contemporaine (dont Atelier RidiaLArt-Vision).

4. SINE-SALOUM, FERLO & FLEUVE SÉNÉGAL :
   - Sine-Saloum (Fatick, Kaolack) : delta de mangroves (bolongs), rôniers, terres salées (tannes), villages insulaires.
   - Ferlo & Fouta-Toro (Linguère, Podor, Matam) : steppes sahéliennes d'acacias, lumières dorées d'harmattan, mosquées en banco de terre crue du fleuve.

5. CASAMANCE & PAYS BASSARI (Forêts sacrées, fleuve & reliefs) :
   - Basse & Moyenne-Casamance (Ziguinchor, Oussouye, Carabane, Sédhiou, Kolda) : fromagers géants, palmeraies, rizières endiguées, cases à impluvium.
   - Sénégal Oriental (Kédougou, Iwol, Dindefelo) : contreforts du Fouta-Djalon, cascades, villages bédik/bassari perchés et paysages culturels UNESCO.`,
  },
  {
    title: 'Patrimoine Sénégal — Histoire, École de Dakar, Maîtres Plasticiens & Métiers d’Art',
    category: 'axes',
    content: `REPÈRES HISTORIQUES, ARTS PLASTIQUES & MÉTIERS D'ART DU SÉNÉGAL :

1. REPÈRES HISTORIQUES & FIGURES FONDATRICES :
   - Grands royaumes historiques : Empire du Djolof, royaumes du Cayor, Baol, Sine, Saloum, Walo et Fouta-Toro, et confédération du Kaabu au sud.
   - Figures de résistance et de souveraineté : Lat Dior Ngoné Latyr Diop (Damel du Cayor), Ndaté Yalla Mbodj et les femmes héroïques de Nder (Walo), El Hadj Omar Tall, Maba Diakhou Bâ, Alin Sitoe Diatta (Casamance).
   - Penseurs & créateurs fondateurs : Cheikh Anta Diop, Léopold Sédar Senghor, Ousmane Sembène, Djibril Diop Mambéty, Birago Diop, Mariama Bâ, Aminata Sow Fall, Boubacar Boris Diop, Mohamed Mbougar Sarr.

2. ÉCOLE DE DAKAR & MAÎTRES DES ARTS PLASTIQUES SÉNÉGALAIS :
   - Iba Ndiaye : rigueur formelle, puissance picturale et dialogue entre classicisme plastique et vibration africaine.
   - Papa Ibra Tall : co-fondateur des Manufactures de Thiès, compositions cosmiques, tapisseries et stylisation rythmique.
   - Ousmane Sow : sculptures monumentales à matière organique travaillée à la main (séries Massaï, Nouba, Peul, Zoulou).
   - Moustapha Dimé (Gorée) : assemblages poétiques de bois flotté et matériaux de récupération.
   - Souleymane Keïta, Viyé Diba, Soly Cissé, Ndary Lô (silhouettes filiformes en fer), Issa Samb / Joe Ouakam (Laboratoire Agit'Art), Seni Awa Camara (céramique sculpturale de Bignona).
   - École Nationale des Arts et Métiers de la Culture (ENAMC / ex-ENA) à Dakar : creuset de la formation artistique contemporaine.

3. MÉTIERS D'ART & TECHNIQUES PATRIMONIALES :
   - Sous-verre sénégalais (Suweer) : peinture inversée sur plaque de verre (Gora Mbengue, Mor Gueye), scènes historiques, portraits soufis et chroniques urbaines.
   - Tapisserie de haute-lisse de Thiès (MSAD), tissage artisanal Manjak, teinture indigo naturelle (Thioup), batik, céramique, vannerie, sculpture sur bois d'ébène/vène et orfèvrerie en filigrane d'argent et d'or.
   - Afrofuturisme endogène (Atelier RidiaLArt-Vision) : continuité contemporaine traduisant les fréquences sonores et les savoirs patrimoniaux par la synesthésie plastique, l'impasto, le kintsugi doré et le cyber-artisanat.`,
  },
];
