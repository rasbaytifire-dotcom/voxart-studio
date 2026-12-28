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
1. À BANNIR ABSOLUMENT : Les scènes « africaines » génériques (savane stéréotypée, masques inventés sans origine, huttes génériques est-africaines posées au Sénégal, tenues hybrides fantaisistes, ruines misérabilistes, kintsugi japonais plaqué sur des murs en terre, ou circuits imprimés dessinés sur le bois et le tissu).
2. ANCRAGE SÉNÉGALAIS PRIORITAIRE :
   - Paysages & lieux précis : steppe du Ferlo, terres salées du Sine, rives du Fleuve Sénégal, mangroves et fromagers de Casamance (cases à impluvium diola), façades ocres et balcons en fer forgé de Saint-Louis, pierre volcanique et ruelles pastel de Gorée, corniche et architecture contemporaine en pierre et bois de Dakar, cours ombragées à enduit ocre lissé à la main.
   - Lumières naturelles : brume dorée d'harmattan, lumière rasante du matin sur le sable ocre, crépuscule ambre du Sine, nuit bleu cobalt sous clair de lune et lanternes ambrées.
   - Tenues & gestuelles : Grand Boubou (Mbubb mi), sous-boubou à col montant (Jamp Poot), pantalon bouffant ample (Tiaya / Caaya), tenue Baye Lahad, foulard Musóor noué avec port de tête droit, babouches pointues repoussées de Ngaye Mékhé (Marakiss / Dallou Ngay), bonnet sénégalais incliné à 11h ou 1h ou foulard tagu plié compact dégageant oreilles et nuque.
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
- Kora (21 cordes, chevalet vertical, anneaux en cuir konso, jeu aux 2 pouces et 2 index) : narration noble, méditation, mémoires royales, transitions douces et lumineuses.
- Sabar (Nder soliste, Mbëng-mbëng, Thiol basse ; cordes blanches verticales tendues, chevilles horizontales pëgs, main gauche nue + baguette galan parfaitement droite) : énergie urbaine ou villageoise, danse, urgence rythmique, taasu festif ou épique.
- Tama (tambour d'aisselle parlant, baguette coudée en crochet) : dialogues rythmés, modulation tonale expressive qui suit les inflexions de la voix humaine.
- Riti / Ñañeru (violon monocorde peul en bois de fromager et peau de varan) : nostalgie, grands espaces sahéliens, recueillement, émotion profonde.
- Xalam (luth traditionnel ouest-africain compact en peau sans frettes) : chroniques généalogiques, poésie sèche et incisive, ancrage terrien.
- Balafon (châssis trapézoïdal asymétrique posé au sol, lames de bois de vène accordées sur calebasses graduées) : chaleur mélodique mandingue/casamançaise, ouverture cérémonielle ou contemplative.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Standards Visuels Kora, Yëre Wolof & Tiaya',
    category: 'vestimentaire',
    content: `RÉFÉRENTIEL VISUEL ENDOGÈNE VALIDÉ (RIDIALART-VISION) :
1. TERMINOLOGIE WOLOF EXACTE :
   - 'Mbubb' = haut uniquement ; 'Tubëy' = bas uniquement ; 'Yëre Wolof' (ou 'Sabador ak Tubëy / Caaya') = ensemble complet.
   - Textile signature : Bazin indigo profond damassé et amidonné allié au tissage artisanal Manjak en bandes géométriques, rehaussé de broderies géométriques ton sur ton, cuivre ou fil d'or tissées dans la matière.
2. COUPE AUTHENTIQUE DU TIAYA / CAAYA :
   - Étoffe très large froncée et plissée à la taille, entrejambe très bas et plat, plis verticaux abondants tombant droit sur de larges ouvertures souples aux chevilles. (Ne recourir à un pantalon tiaya contemporain deux jambes que sur demande explicite.)
3. MAROQUINERIE DE NGAYE MÉKHÉ & PHYSIQUE DES PIEDS :
   - 'Marakiss' / 'Dallou Ngay' : babouches artisanales en cuir cognac véritable à bout pointu allongé, motifs géométriques repoussés à la main et talon ouvert.
   - Physique : privilégier les appuis dynamiques ancrés au sol avec ombre de contact nette pour les babouches ouvertes. Si un saut aérien est demandé, privilégier les pieds nus, des chaussures en cuir fermées/lacées, ou montrer un léger décollement réaliste entre le talon et la semelle plate.
4. COUVERCHEFS (TAGU / BONNET) :
   - Bonnet sénégalais brodé compact incliné à 11h ou 1h (kufi / Sangué), ou foulard tagu plié compact au-dessus des oreilles laissant oreilles, mâchoire et nuque dégagées.
5. ANATOMIE EXACTE DE LA KORA :
   - Calebasse couverte de peau de vache cloutée de bronze (tanka), grand chevalet central vertical (bambali), double rangée de 21 cordes, manche en ébène lisse enserré d'anneaux d'accordage en cuir tressé (konso).
   - Jeu : annulaires et auriculaires tenant les deux poignées latérales en bois, seuls les 2 pouces et les 2 index pincent activement les cordes.
6. MATIÈRES & LUMIÈRE :
   - Chevalière en argent martelé à l'annulaire gauche, murs sculpturaux en enduit ocre lissé à la main avec reliefs géométriques sobres et boiseries patinées, lumière naturelle dorée clair-obscur de fin d'après-midi.`,
  },
  {
    title: 'Keman AI — Méthode de Prompt Image en Prose Positive (Zéro Crochets)',
    category: 'axes',
    content: `MÉTHODE DE RÉDACTION D'UN PROMPT EXPLOITABLE DU 1ER COUP (MIDJOURNEY / FLUX / IMAGEN / NANO BANANA) :
1. ZÉRO BALISES ENTRE CROCHETS : La structure (cadrage/sujet -> anatomie instrumentale -> tenue/chaussures/couvre-chef -> décor architectural/matières -> lumière naturelle & optique) reste strictement mentale. Le prompt final en anglais doit être une prose continue, fluide et cinématographique.
2. ZÉRO FORMULATION NÉGATIVE DANS LE PROMPT POSITIF : Remplacer toute tournure négative (no, not, without, never) par une description physique concrète et positive de ce qui EST présent à l'image.
3. TRADUCTION VISUELLE IMMÉDIATE DES TERMES WOLOF : Chaque terme local (tiaya, marakiss, tagu, sabar, galan, pëgs, konso, kora, balafon, xalam) est immédiatement accompagné de sa forme géométrique, sa matière et son usage réel en anglais.
4. MODERNITÉ ENDOGÈNE : Privilégier l'architecture sénégalaise digne (Saint-Louis, Gorée, Dakar, Casamance, enduit ocre lissé à la main, bois sculpté, bronze et argent martelés), les textiles réels (Manjak, Bazin damassé) et la lumière naturelle d'harmattan ou de fin d'après-midi. Ne pas ajouter de kintsugi japonais ni de pistes PCB dessinées sur le bois ou le tissu.`,
  },
  {
    title: 'Studio RidiaLArt-Vision — Triptyque Maître de la Kora (Plans 1, 2, 3)',
    category: 'prompt_templates',
    content: `TEMPLATES ENDOGÈNES VALIDÉS — COLLECTION LES GARDIENS DE LA VIBRATION (MAÎTRE DE LA KORA, 9:16) :

Plan 1 — Portrait rapproché poitrine (EN, prose positive) :
\`\`\`prompt
Cinematic medium close-up, vertical 9:16, photorealistic editorial photography bathed in dramatic late-afternoon chiaroscuro sunlight. A distinguished elderly Senegalese master Kora player in his late 50s with short salt-and-pepper graying hair and a neatly trimmed beard sits with calm, noble composure inside a serene Dakar courtyard lined with hand-troweled warm ochre lime-plaster walls and carved dark wood shutters. He wears an expansive deep indigo damasked Bazin grand boubou paired with hand-woven Manjak narrow-strip fabric accents featuring refined raised copper-gold geometric embroidery woven directly into the cloth. Upright in front of him rests a traditional 21-string West African calabash Kora faced with taut pale cowhide studded in neat geometric rows of small hammered bronze tacks (tanka), a tall notched vertical wooden bridge (bambali) splitting the strings into two parallel rows, and a long slender dark ebony neck (falos) bound tightly with braided dark leather tuning rings (konso). His ring and pinky fingers securely grip the two parallel wooden handposts while only his thumbs and index fingers actively pluck the strings. On his left ring finger shines a heavy handcrafted hammered silver signet ring. Natural golden raking light catches the sheen of starched indigo cloth, weathered leather grain, and warm bronze reflections, shot on 85mm lens with shallow depth of field.
\`\`\`

Plan 2 — Plan pied complet, Yëre Wolof & Tiaya (EN, prose positive) :
\`\`\`prompt
Full-body vertical 9:16 editorial photograph of a distinguished elderly Senegalese master Kora player in his late 50s with short salt-and-pepper graying hair and beard, seated on a carved rosewood bench inside a dignified sunlit Senegalese architectural courtyard with smooth hand-troweled ochre plaster walls, subtle carved West African geometric wall reliefs, and a brushed earthen terrace floor. He wears a complete traditional yëre wolof ensemble consisting of an ample deep indigo damasked Bazin and Manjak-woven grand boubou over extremely voluminous pleated draped Senegalese trousers (tiaya) gathered tightly at the waist with a very low flat drop crotch, abundant heavy vertical fabric folds, and wide straight open hems falling loosely around his ankles. On his feet sit handcrafted cognac-brown leather open-back Senegalese slippers from Ngaye Mékhé (marakiss / dallou ngay) featuring elongated sharply pointed toes, fine hand-tooled geometric embossed leatherwork, and flat stitched leather soles resting firmly on the floor with crisp natural shadows. He holds upright his 21-string cowhide-and-calabash Kora with bronze tacks, tall central vertical wooden bridge, and dark ebony neck wrapped with braided leather konso tuning rings, plucking gently with thumbs and index fingers while wearing his hammered silver signet ring on his left ring finger. Warm late-afternoon golden sunlight sculpting every fold of indigo cloth and wood grain, 50mm cinema lens, natural filmic grain.
\`\`\`

Plan 3 — Gros plan macro, Tiaya & Dallou Ngay (EN, prose positive) :
\`\`\`prompt
Cinematic macro vertical 9:16 detail photograph focusing on the lower drape of a seated Senegalese Kora master's attire. Abundant heavy vertical pleats and wide straight open ankle hems of extremely voluminous deep indigo damasked Bazin and woven Manjak tiaya trousers fall softly over handcrafted cognac-brown leather open-back Senegalese slippers (marakiss / dallou ngay) featuring elongated sharply pointed toes, crisp hand-tooled geometric embossing, and stitched flat leather soles resting naturally on a warm hand-finished earthen terracotta floor. The rounded lower curve of the taut cowhide calabash Kora resonator studded with small bronze tacks appears gently at the top of the frame. Warm raking golden late-afternoon sunlight grazes the tactile woven textile, embossed leather pores, and fine terracotta dust, 90mm macro lens with shallow depth of field.
\`\`\``,
  },
  {
    title: 'Studio RidiaLArt-Vision — Maître du Sabar (Organologie, Danse & Animation)',
    category: 'prompt_templates',
    content: `RÉFÉRENTIEL ENDOGÈNE VALIDÉ — MAÎTRE DU SABAR & DANSEUR (9:16) :

1. ANATOMIE EXACTE DU SABAR (NDER / MBËNG-MBËNG) :
   - Fût élancé en bois sombre sculpté, s'arrêtant strictement à hauteur de mi-cuisse du batteur debout, posé sur une base cylindrique pleine entièrement à plat sur le sol.
   - Tension : peau de chèvre claire, 6 chevilles horizontales en bois (pëgs) perpendiculaires au fût (3 à 4 visibles de face), et **cordes blanches verticales nettement tendues** reliant le cerclage supérieur aux chevilles et resserrées vers la taille.
   - Jeu : main gauche nue posée à plat sur la peau + **fine baguette en bois droite et lisse (galan)** dans la main droite.
2. TENUE & PHYSIQUE DES PIEDS :
   - Danseur : grand boubou indigo (mbubb) + tiaya traditionnel très ample plissé à entrejambe bas et ourlets droits larges aux chevilles + bonnet sénégalais incliné (tagu/kufi) ou foulard tagu plié compact dégageant les oreilles.
   - Babouches pointues repoussées de Ngaye Mékhé (marakiss) : privilégier un appui dynamique ancré, pivot ou fente basse soulevant un voile de poussière ocre pour garantir une gravité irréprochable.

Template Image — Batteur & Danseur de Sabar dans cour sénégalaise (EN, prose positive) :
\`\`\`prompt
Vertical 9:16 candid editorial photograph inside a dignified sun-drenched courtyard in Saint-Louis, Senegal, framed by smooth hand-troweled warm ochre plaster walls, painted timber louvered shutters, and a warm packed-earth floor dotted with subtle footprints. In the foreground, a young Senegalese Sabar dancer in his late 20s drops into an explosive, deeply grounded low pivot stance with one knee bent forward and his weight planted dynamically on the balls of his feet, kicking up a fine swirl of sunlit golden dust. He wears an expansive deep indigo damasked Bazin grand boubou billowing outward with momentum, extremely voluminous pleated draped Senegalese trousers (tiaya) gathered tightly at the waist with a very low flat drop crotch, abundant heavy vertical fabric folds, and wide straight open hems swirling around his ankles, topped with a compact neatly folded indigo cloth headwrap (tagu) sitting cleanly above his ears so his ears, jaw, and focused expression remain completely visible. On his feet are handcrafted cognac-brown leather open-back Senegalese slippers (marakiss / dallou ngay) with elongated sharply pointed toes and hand-tooled geometric embossed leatherwork firmly gripping the stance with crisp ground contact shadows. Slightly behind him to the right, a seasoned Senegalese Sabar drummer in his 40s wearing a deep indigo short-sleeved tunic and a slightly tilted embroidered kufi cap stands leaning slightly over a slender carved dark hardwood Sabar drum (nder) rising strictly to mid-thigh height with a solid cylindrical wooden base sitting completely flat on the ground. The drum features a taut pale goatskin head, six horizontal carved wooden tension pegs (pëgs) protruding perpendicular around the upper rim with four clearly visible across the front, and distinct taut vertical white cotton tension cords stretching straight down from the upper rawhide hoop to the wooden pegs. The drummer strikes the skin with his bare left hand flat on the head and a thin, completely straight flexible smooth wooden galan stick held in his right hand. Seated neighbors in crisp traditional wax and bazin attire watch warmly from a shaded timber veranda in the soft-focus background. Golden late-afternoon raking sunlight creates rich chiaroscuro shadows and warm highlights across indigo folds, embossed leather, and wood grain, shot on 35mm documentary cinema lens with natural film grain.
\`\`\`

Template Animation Vidéo 9:16 (Veo / Google Flow, prose positive) :
\`\`\`prompt
Dynamic cinema gimbal push-in at 24fps following a grounded Senegalese Sabar dancer pivoting forcefully across a sunlit packed-earth courtyard in Saint-Louis framed by smooth warm ochre plaster walls and shaded wooden verandas. His expansive indigo damasked Bazin grand boubou and wide voluminous pleated tiaya trousers ripple dramatically with authentic fabric weight while fine golden dust lifts beneath his pointed embossed cognac leather marakiss slippers planted in fast rhythmic footwork. Behind him, the drummer leans into the slender mid-thigh dark hardwood Sabar drum, bare left hand slapping flat against the pale goatskin head and a thin completely straight wooden galan stick flashing down cleanly past the taut vertical white tension cords and horizontal wooden pegs. Warm late-afternoon sunlight catches airborne dust motes and natural indigo sheen with realistic motion blur and crisp natural shadows.
\`\`\``,
  },
  {
    title: 'Studio RidiaLArt-Vision — Maître du Balafon (Organologie, Jeu au Sol & Animation)',
    category: 'prompt_templates',
    content: `RÉFÉRENTIEL ENDOGÈNE VALIDÉ — MAÎTRE DU BALAFON (9:16) :

1. ARCHITECTURE DU BALAFON AUTHENTIQUE :
   - Châssis léger en bois/bambou ligaturé de lanières en cuir brut formant un **trapèze asymétrique posé directement à même le sol** : large et haut côté graves (longues lames en bois de vène et grandes calebasses suspendues), affiné et plus bas côté aigus (lames courtes et petites calebasses).
   - Joué assis sur un tabouret bas en bois sculpté avec deux fines mailloches en bois terminées par des têtes rondes en caoutchouc naturel sombre.

Template Image — Plan pied Balafon (EN, prose positive) :
\`\`\`prompt
Full-body vertical 9:16 documentary editorial photograph of a middle-aged Senegalese master Balafon player in his late 40s with a cleanly shaved bald head, seated on a low carved dark rosewood stool inside a warm open-air Casamance timber courtyard with smooth ochre earthen walls, woven palm ceiling beams, and natural swept earth flooring. Directly on the flat floor before him rests a lightweight bamboo-and-hardwood asymmetric trapezoidal Balafon bound with braided rawhide leather thongs, wide and tall on the left bass end with long dark rosewood keys over large suspended natural calabash resonators and tapering sharply into a narrow, much lower treble end on the right with short keys over small graduated calabashes. Leaning slightly forward in deep rhythmic concentration, both hands hold thin wooden mallets tipped with dark natural rubber heads poised cleanly above the wooden keys, a heavy hammered silver signet ring resting on his left ring finger. He wears an ample deep indigo damasked Bazin and woven Manjak grand boubou with subtle copper-gold geometric chest embroidery over wide pleated draped tiaya trousers and handcrafted cognac-brown leather pointed-toe embossed marakiss slippers planted solidly on the ground. Warm golden late-afternoon sunbeams filter beneath the courtyard eaves, highlighting wood patina, leather bindings, and natural calabash curves, shot on 50mm lens with organic film grain.
\`\`\`

Template Animation Vidéo 9:16 (Veo / Google Flow, prose positive) :
\`\`\`prompt
Slow, fluid cinema gimbal dolly-in at 24fps toward a Senegalese master Balafon player seated on a low carved stool in a sunlit Casamance courtyard. Both hands move with crisp melodic precision, thin wooden mallets with dark rubber tips rebounding smoothly off the long bass and short treble rosewood keys of the asymmetric trapezoidal floor-standing Balafon while natural calabash resonators tremble subtly. Warm afternoon shafts of light glide through fine courtyard dust onto the indigo folds of his Bazin and Manjak grand boubou and weathered bamboo frame.
\`\`\``,
  },
  {
    title: 'Studio RidiaLArt-Vision — Maître du Xalam (Organologie, Grand Boubou & Animation)',
    category: 'prompt_templates',
    content: `RÉFÉRENTIEL ENDOGÈNE VALIDÉ — MAÎTRE DU XALAM (9:16) :

1. PROPORTIONS & ANATOMIE DU XALAM :
   - Format compact à l'échelle de l'avant-bras (~30 à 35 cm), caisse monoxyle en pirogue étroite entièrement enveloppée de peau tendue lisse avec petite ouverture circulaire à l'extrémité gauche.
   - Manche cylindrique fin et lisse sans frettes, ligaturé de fines lanières coulissantes en cuir sombre pendant librement.
   - Tenu horizontalement : main gauche soutenant le manche fin, pouce et index droits pinçant les cordes au-dessus de la peau (cadence xawaré).

Template Image — Plan pied Xalam (EN, prose positive) :
\`\`\`prompt
Full-body vertical 9:16 editorial portrait of a seasoned Senegalese master Xalam player (géwël) in his early 50s wearing a compact finely embroidered deep indigo Senegalese kufi cap (tagu) tilted gently to one side, seated on a carved rosewood bench inside a tranquil Gorée courtyard framed by smooth warm ochre plaster walls, weathered basalt stone framing, and dappled shade from a courtyard tree. Held horizontally across his lap is a compact forearm-sized (about 30 to 35 cm) narrow canoe-shaped carved hardwood Wolof Xalam lute fully wrapped smoothly in taut dark rawhide leather across its top face with a single small circular sound hole at the far left end, joined to a thin smooth cylindrical unfretted wooden neck tied with thin sliding dark leather tuning rings and short hanging leather thongs. His right hand rests lightly near the hide resonator plucking the strings with thumb and index finger while his left hand, wearing a hammered silver signet ring, supports the slender neck. He is draped in a truly voluminous deep indigo damasked Bazin and hand-woven Manjak grand boubou with sweeping wide sleeves cascading down to his ankles, richly detailed with subtle copper-gold geometric chest embroidery, over wide pleated tiaya folds and handcrafted cognac-brown leather pointed-toe embossed marakiss slippers grounded solidly on the stone terrace. Golden late-afternoon raking light reveals textile luster, rawhide grain, and natural facial character, shot on 50mm cinema lens with authentic film grain.
\`\`\`

Template Animation Vidéo 9:16 (Veo / Google Flow, prose positive) :
\`\`\`prompt
Slow, intimate cinema dolly-in at 24fps toward a Senegalese master Xalam player seated calmly in a sunlit Gorée courtyard. His right thumb and index finger pluck crisp rhythmic Wolof xawaré cadences across the compact rawhide-wrapped forearm-sized Xalam lute while the short hanging leather tuning thongs sway softly. A gentle warm coastal breeze shifts the heavy sweeping folds of his voluminous indigo Bazin grand boubou in dappled golden late-afternoon light against smooth warm ochre plaster and basalt walls.
\`\`\``,
  },
  {
    title: 'Studio RidiaLArt-Vision — Synthèse Intégrale du Quatuor (Kora, Sabar, Balafon, Xalam)',
    category: 'axes',
    content: `CORPUS ENDOGÈNE INTÉGRAL — LES GARDIENS DE LA VIBRATION (QUATUOR) :

1. DIFFÉRENCIATION VISUELLE DES 4 MAÎTRES (ZÉRO VISAGE CLONÉ) :
   - KORA : patriarche aîné (~60 ans, cheveux et barbe grisonnants sel-et-poivre), assis, calebasse cloutée de bronze (tanka), chevalet vertical (bambali), 21 cordes, manche ébène à anneaux de cuir tressé (konso), jeu pouces + index.
   - BALAFON : maître ~45-50 ans au crâne rasé net, assis sur tabouret bas, trapèze asymétrique posé directement au sol, châssis léger ligaturé cuir brut, calebasses graduées, 2 mailloches caoutchouc.
   - SABAR : jeune virtuose énergique (~25-30 ans, courtes tresses/locs attachées), debout, fût élancé base cylindrique pleine à plat hauteur mi-cuisse, 6 chevilles horizontales pëgs (4 visibles de face), cordes blanches verticales tendues, main gauche nue + baguette droite et lisse (galan).
   - XALAM : maître ~50 ans portant un bonnet sénégalais brodé incliné (tagu/kufi), assis, format compact 30-35 cm enveloppé de peau tendue avec trou gauche, manche cylindrique fin lisse sans frettes à lanières de cuir, tenu horizontalement, grand boubou Bazin/Manjak ample.

Template Image d'ensemble — Quatuor (16:9, EN, prose positive) :
\`\`\`prompt
Cinematic wide 16:9 editorial photograph inside a spacious sunlit contemporary Senegalese cultural pavilion in Dakar framed by tall hand-troweled warm ochre plaster walls, carved rosewood acoustic slats, and a brushed earthen floor bathed in warm golden late-afternoon chiaroscuro sunbeams. Four visually distinct Senegalese master musicians perform together in a harmonious semi-circle. On the far left, an elderly patriarch Kora master in his late 50s with short salt-and-pepper graying hair and beard sits upright holding a 21-string calabash Kora faced with bronze-tacked cowhide, a tall central vertical wooden bridge, and a dark ebony neck wrapped in braided leather konso tuning rings, plucking with thumbs and index fingers. Center-left, a middle-aged Balafon master with a cleanly shaved bald head sits on a low carved wooden stool playing an asymmetric trapezoidal bamboo-and-rosewood Balafon resting directly on the flat floor with graduated suspended calabash resonators and dark rubber-tipped wooden mallets. Center-right, a young energetic Sabar virtuoso in his late 20s with short tied-back locs stands leaning slightly forward over a slender mid-thigh-height carved dark hardwood Sabar drum resting on a solid cylindrical flat base, displaying four horizontal wooden tension pegs across the front and distinct taut vertical white cotton tension cords, striking the pale goatskin head with his bare left hand and a thin completely straight wooden galan stick. On the far right, a seasoned Xalam master in his early 50s wearing a compact tilted embroidered indigo Senegalese kufi cap (tagu) sits draped in a voluminous indigo Bazin grand boubou holding a compact forearm-sized rawhide-wrapped fretless Xalam lute horizontally with sliding leather tuning rings and hanging thongs. All four musicians wear dignified variations of deep indigo damasked Bazin and hand-woven Manjak yëre wolof ensembles with subtle copper-gold geometric embroidery, voluminous pleated draped tiaya trousers, hammered silver signet rings, and handcrafted cognac-brown leather pointed-toe embossed marakiss slippers firmly planted on the earthen floor. Shot on 35mm cinema wide lens with rich natural shadow falloff, warm airborne dust motes, and authentic film grain.
\`\`\`

Template Animation Quatuor 6s (Veo / Google Flow, prose positive) :
\`\`\`prompt
Slow sweeping cinematic lateral pan at 24fps moving smoothly across four distinct Senegalese master musicians performing live inside a sunlit ochre-plaster Dakar pavilion. Thumbs and index fingers pluck the 21-string calabash Kora, rubber-tipped wooden mallets dance across the floor-standing asymmetric trapezoidal Balafon, bare left hand and completely straight wooden galan stick strike the mid-thigh Sabar drum ringed with taut white vertical cords, and fingers pluck crisp cadences along the compact rawhide Xalam lute. Warm golden afternoon shafts catch floating dust motes and rippling indigo Bazin folds with natural shadows and organic camera parallax.
\`\`\``,
  },
  {
    title: 'Patrimoine Sénégal — Grands Maîtres & Références par Instrument (Tama, Sabar, Kora, Balafon, Xalam, Riti)',
    category: 'organologie',
    content: `FIGURES MAJEURES & MAÎTRES DE RÉFÉRENCE DES INSTRUMENTS DU SÉNÉGAL :

1. TAMA (Tambour d'aisselle parlant / Talking Drum — jeu à la baguette coudée + modulation par pression du bras) :
   - Massamba Diop : virtuose international originaire du Sénégal, pilier du groupe Dande Lenol de Baaba Maal et interprète solo du tama sur la bande originale oscarisée de Black Panther (thème de T'Challa).
   - Assane Thiam : maître incontesté du tama au sein du Super Étoile de Dakar de Youssou N'Dour, célèbre pour son dialogue tonal millimétré avec la voix et les phrases sabar du mbalax.
   - Lignées des maîtres du tama (Cayor, Sine, Fouta) : transmis dans les familles de griots géwël et gawlo pour « faire parler » le tambour selon les tons des langues wolof et pulaar.

2. SABAR (Tambours royaux wolof & sérères : Nder, Mbëng-mbëng, Thiol, Tungoné, Talmbatt — main nue + baguette galan droite) :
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
   - Modernité endogène (Atelier RidiaLArt-Vision) : continuité contemporaine traduisant les fréquences sonores et les savoirs patrimoniaux par la rigueur plastique, la matière noble, la lumière sculpturale et l'artisanat sénégalais de précision.`,
  },
];
