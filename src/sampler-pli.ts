/** Les échantillons du moteur PLI, partagés entre le spécimen et le catalogue Presse. */
import { CUI_EFFECTS } from "./gpu/cui.ts";
import { pushRipple, settings } from "./state.ts";

type Photo = "fig" | "glass" | "fluid" | "none";
export type Sample = {
  id: string;
  label: string;
  text: string;
  stage?: string;
  photo?: Photo;
  blocks?: string[];
  forms?: string[];
  /** Matière posée par attribut (data-gl-material) sur les éléments visés. */
  material?: { sel: string; name: string };
  patch?: () => void;
  /** `gpu` : l'action ne se voit qu'avec le moteur. */
  action?: { label: string; run: () => void; gpu?: true };
};
export type Category = { id: string; name: string; intro: string; samples: Sample[] };

const TRANSITIONS = ["Impression", "Trame", "Quadrichromie", "Buvard", "Massicot", "Fondu", "Rouleau", "Composition", "Ligne à ligne", "Révélateur", "Pli", "Aucune", "Tri de pixels"];
const TRANSITION_TEXT = [
  "Un front d'encre irrégulier, plus sombre là où l'encre est encore humide.",
  "Des points de trame qui grossissent jusqu'à se toucher, puis l'aplat.",
  "Le jaune, puis le magenta, puis le cyan : des épreuves progressives.",
  "L'encre gagne par taches, avec un halo plus sombre.",
  "Une coupe nette, en biais, sans bavure.",
  "Un dégradé d'opacité : ce que ferait une transition CSS, pour comparer.",
  "Les stries d'un rouleau peu chargé ; son ombre passe devant l'encre.",
  "Des blocs de plomb posés un à un, au hasard dans la ligne.",
  "Comme une linotype : chaque ligne se compose de gauche à droite derrière un curseur.",
  "Comme une épreuve dans le bain : les noirs montent d'abord, le rouge traîne.",
  "La feuille se déplie, avec l'ombre au creux du pli.",
  "Rien : la page est imprimée d'avance. Le point de comparaison.",
  "Chaque colonne coule vers le bas : la ligne du front s'étire en traînées de longueurs inégales, comme un tri de pixels.",
];
const FILTERS = [
  ["Trame noire", "Une grille de points dont la taille porte la valeur (halftone-dots de Paper Shaders)."],
  ["Tramage", "Un tramage ordonné de Bayer 8 × 8 (image-dithering de Paper Shaders)."],
  ["Verre cannelé", "Des cannelures qui réfractent ce qui est derrière (fluted-glass de Paper Shaders)."],
  ["Lentille", "Une distorsion en barillet sous le pointeur, avec aberration chromatique."],
  ["Papier froissé", "Un relief de bruit éclairé de biais, multiplié sur l'image."],
  ["Casse de plomb", "Chaque cellule devient le caractère dont la noirceur lui correspond : de l'ASCII typographique."],
  ["CMJN", "Quatre trames tournées, cyan, magenta, jaune et noir, qui se mêlent comme l'encre (halftone-cmyk de Paper Shaders)."],
  ["Eau", "Des caustiques qui ondulent sur l'image (water de Paper Shaders)."],
  ["Dispersion", "Un éventail de prises décalées, teintées comme un prisme (lens-distortion de Paper Shaders)."],
];
const SOURCES = [
  ["Dégradé maillé", "Cinq taches de couleur qui dérivent, mêlées à travers un champ déformé."],
  ["Encre marbrée", "Du bruit replié sur lui-même : trois encres sur papier."],
  ["Ondes", "Deux sources qui interfèrent, en courbes de niveau."],
  ["Métaballes", "Des gouttes de mercure qui se rejoignent, éclairées."],
];
const MATTERS = [
  ["flammes", "Flammes", "Le feu monte du pied de la plaque, en HDR avant le bloom ; l'air ondule, la fumée voile le haut."],
  ["nuages", "Brume", "Un voile qui floute et dévie le texte. Passez le pointeur : il s'écarte, puis revient."],
  ["toile", "Toile", "Le contenu peint sur une toile de lin. Tirez la peinture avec le pointeur."],
  ["gouttes", "Gouttes", "Buée, gouttes-lentilles, gouttes qui coulent. Le pointeur essuie la vitre."],
  ["givre", "Givre", "Une vitre gelée. Gardez le pointeur dessus : elle fond, puis regèle."],
];
const MENUS = [
  ["leporello", "Leporello", "Un dépliant en accordéon : plis alternés, creux assombris."],
  ["index", "Index", "De grands titres ; l'épreuve s'imprime avec la transition choisie."],
  ["lettres", "Lettres", "Les titres se composent lettre à lettre sous un masque, et roulent d'une ligne au survol."],
  ["ramette", "Ramette", "Une pile de feuilles : la première s'envole, puis revient se poser."],
  ["planche", "Planche contact", "Des vues de pellicule, un cercle au crayon gras."],
  ["nuancier", "Nuancier", "Des bandes rivetées qui pivotent en éventail."],
  ["bande", "Bande", "Une bande sans fin ; la vitesse décale les plaques de couleur."],
  ["rotative", "Rotative", "Des feuilles sur un cylindre à facettes."],
  ["galerie", "Galerie", "Des feuilles suspendues dans la profondeur."],
  ["salle", "Salle", "Au centre d'une pièce ronde : les feuilles tournent autour de vous."],
];
const CUI: [string, string, string, string?][] = [
  ["ondes", "Ondes", "Chaque clic jette un caillou dans la page : des rides qui s'écartent et la réfractent, avec un reflet sur les crêtes.", "Lancer une onde"],
  ["vhs", "VHS", "Une cassette usée : l'image ondule, une bande de suivi passe, la couleur bave vers la droite, le bas de l'écran crépite."],
  ["glitch", "Glitch", "Des salves : la page se déchire en tranches décalées, les canaux se séparent, des blocs se corrompent."],
  ["pli", "Pli de cube", "Le haut et le bas de la page passent sur les faces d'un cube : faites défiler, le texte tourne autour des arêtes."],
  ["tuiles", "Tuiles", "La page posée sur des carreaux qui se soulèvent en vagues autour du pointeur."],
  ["ascii", "Loupe ASCII", "Sous le pointeur, la page est recomposée en caractères de la casse, du plus clair au plus noir."],
  ["tramage", "Loupe tramée", "Sous le pointeur, un tramage ordonné en deux encres, pixel par pixel."],
  ["deplacement", "Déplacement", "La page en cellules : un geste vif du pointeur les fait glisser dans son sens, frangées de couleur et grenées ; elles reviennent seules. Au chargement, elles arrivent en désordre."],
  ["champ", "Champ de force", "Un bouclier hexagonal qui luit près du pointeur ; un clic déclenche une onde de choc qui réfracte la page.", "Onde de choc"],
  ["eclats", "Éclats", "La page brisée en éclats de verre : près du pointeur ils se soulèvent, tournent et s'écartent, avec un liseré qui réfracte et leur ombre dans les joints."],
  ["particules", "Particules", "Toute la page en grains fins qui frémissent ; sous le pointeur, ils se rassemblent en interface nette."],
  ["sable", "Sable", "Sous une ligne, la page se défait en sable de plus en plus clairsemé ; faites défiler, elle se reforme en passant au-dessus."],
  ["tissu", "Tissu", "La page suspendue comme une étoffe : le vent souffle par rafales, un lustre court sur les plis ; le pointeur la soulève sous lui et y envoie des vagues."],
  ["dechiffrer", "Déchiffrer", "La page n'est plus qu'un chiffre ; autour du pointeur elle se déchiffre, derrière un front d'onde vert où les signes s'affolent et où la couleur se frange."],
  ["pluie", "Pluie de glyphes", "Des colonnes de caractères tombent et allument l'encre de la page au passage ; elles accélèrent sous le pointeur."],
  ["hexagones", "Hexagones", "La page sur des tuiles hexagonales brillantes qui se soulèvent et se penchent vers le pointeur."],
  ["laser", "Laser", "Un faisceau effilé près du bas de l'écran : sous lui la page attend dans le noir ; faites défiler, elle le franchit et sort chauffée, luisante, dans un air qui tremble."],
  ["bulle", "Bulle", "Une goutte de verre suit le pointeur et traîne derrière elle : elle réfracte la page, sépare les couleurs à son bord, et un film irisé roule dessus."],
  ["gouttes", "Gouttes", "Il pleut sur la vitre : des gouttes glissent par à-coups en laissant leur traînée de perles, chacune réfracte la page ; le pointeur essuie la vitre."],
];
/** Une onde au centre du spécimen (pour l'essayer sans viser). */
function rippleHere() {
  const r = document.querySelector("[data-sp-stage]")?.getBoundingClientRect();
  pushRipple(r ? r.left + r.width / 2 : innerWidth / 2, r ? r.top + r.height / 2 : innerHeight / 2);
}
const VISIONS = ["Protanopie", "Deutéranopie", "Tritanopie", "Achromatopsie"];

const radio = (name: string, value: string) => {
  const r = document.querySelector<HTMLInputElement>(`input[name='${name}'][value='${value}']`);
  if (!r) return;
  r.checked = true;
  r.dispatchEvent(new Event("change", { bubbles: true }));
};
type Actions = { ouvrirMenu(retour?: HTMLElement): void; replay(): void; morphSpecimen(): void };
const ignorer = () => {};
export function categoriesPli({ ouvrirMenu = ignorer, replay = ignorer, morphSpecimen = ignorer }: Partial<Actions> = {}): Category[] {
  const openSommaire = (style: string, screen = "0") => {
    radio("menu-style", style);
    radio("menu-screen", screen);
    ouvrirMenu(document.querySelector<HTMLElement>("[data-sp-action]") ?? undefined);
  };
  return [
  {
    id: "transitions",
    name: "Transitions",
    intro: "Le front d'impression, style par style. Seule l'impression est active ; le spécimen se réimprime à chaque choix.",
    samples: TRANSITIONS.map((label, i) => ({
      id: `transition-${i}`,
      label,
      text: TRANSITION_TEXT[i]!,
      // La chaîne aussi : on combine l'impression avec le repérage au défilement, le grain ou le bloom.
      forms: ["transition", "chain"],
      patch: () => {
        settings.chain.print = true;
        settings.transition.style = i;
      },
      action: { label: "Rejouer", run: replay, gpu: true },
    })),
  },
  {
    id: "filtres",
    name: "Filtres d'image",
    intro: "Les filtres de la passe composite, sur le texte et la photo du spécimen.",
    samples: FILTERS.map(([label, text], i) => ({
      id: `filtre-${i}`,
      label: label!,
      text: text!,
      stage: "filtre",
      forms: ["filter"],
      patch: () => {
        settings.filter.kind = i;
      },
    })),
  },
  {
    id: "sources",
    name: "Sources animées",
    intro: "Des shaders animés à la place de la photo, sans filtre. Posez un filtre dessus depuis la catégorie précédente.",
    samples: SOURCES.map(([label, text], i) => ({
      id: `source-${i + 1}`,
      label: label!,
      text: text!,
      patch: () => {
        settings.filter.source = i + 1;
      },
    })),
  },
  {
    id: "matieres",
    name: "Matières",
    intro: "Des matières sur du HTML vivant : le texte reste dans le DOM, sélectionnable.",
    samples: [
      ...MATTERS.map(([stage, label, text]) => ({ id: `matiere-${stage}`, label: label!, text: text!, stage, forms: ["matter"] })),
      {
        id: "matiere-enveloppe",
        label: "Enveloppe de feu",
        text: "Une bordure de flammes autour d'un vrai bouton, peint par le DOM. Plus vive au survol.",
        blocks: ["wrap"],
        forms: ["matter"],
      },
    ],
  },
  {
    id: "plans",
    name: "Plans et images",
    intro: "Une photo est un rectangle dessiné par fonctions de distance : coins, ombre, élévation, décollement, calques.",
    samples: [
      { id: "plan-sdf", label: "Coins, ombre, élévation", text: "Coins arrondis et ombre portée calculés pixel par pixel ; survolez pour soulever le plan.", forms: ["quad"] },
      { id: "plan-wire", label: "Les deux triangles", text: "Un plan n'est que deux triangles, générés dans le vertex shader.", forms: ["quad"], patch: () => (settings.quad.wire = true) },
      { id: "plan-peel", label: "Décollement", text: "La partie proche du coin s'enroule sur un cylindre ; dessous, la plaque offset en négatif.", forms: ["quad"], patch: () => (settings.quad.peel = 0.55) },
      { id: "plan-calques", label: "Calques et fusion", text: "Trois calques et leurs modes de fusion, évalués par le shader.", photo: "none", blocks: ["layers"], forms: ["layers"] },
    ],
  },
  {
    id: "chaine",
    name: "Chaîne de rendu",
    intro: "Les effets après la scène, une par une. « Dans le contexte » les rallume toutes.",
    samples: [
      { id: "chaine-bloom", label: "Bloom", text: "Seules les vraies hautes lumières débordent : l'écume des vagues sous le pont.", photo: "glass", forms: ["light"], patch: () => (settings.chain.bloom = true) },
      {
        id: "chaine-grain",
        label: "Grain et fibre",
        text: "Un bruit animé d'un pas de pixel, et une fibre lente sur le papier. Au dosage réel, on ne le voit pas : il casse les dégradés en marches du rendu 8 bits et ôte au papier son aspect d'aplat numérique. La loupe le grossit ; à gauche du pointeur, la page sans lui.",
        forms: ["grain", "chain"],
        patch: () => {
          Object.assign(settings.chain, { grain: true, split: true });
          settings.grain.amp = 6;
          settings.filter.source = 1;
        },
      },
      { id: "chaine-rvb", label: "Repérage au défilement", text: "L'aberration chromatique du défilement : faites défiler vite, les plaques rouge, verte et bleue glissent comme une feuille qui file sous les rouleaux.", forms: ["chain"], patch: () => (settings.chain.rgb = true) },
      { id: "chaine-trame", label: "Trame CMJN", text: "Quatre grilles de points tournées, une par encre, superposées par soustraction.", stage: "trame", forms: ["trame"], patch: () => (settings.chain.trame = true) },
      {
        id: "chaine-split",
        label: "Brut et composite",
        text: "Ce que la scène a dessiné, à gauche du pointeur, et ce qui sort de la chaîne, à droite. Bougez le pointeur sur la photo : la trame, le bloom, le grain et la vision n'existent qu'à droite. C'est l'outil pour savoir quelle passe fait quoi.",
        stage: "trame",
        forms: ["chain", "trame"],
        patch: () => Object.assign(settings.chain, { rgb: true, bloom: true, grain: true, trame: true, split: true }),
      },
    ],
  },
  {
    id: "papier",
    name: "Papier",
    intro: "Trois idées tirées de Paper Shaders sur Codrops : les shaders ne restent pas dans un fond, ils touchent les éléments de la page, posés par un simple attribut HTML.",
    samples: [
      {
        id: "papier-froisse",
        label: "Page froissée",
        text: "Passez le pointeur vite sur la page : elle se plie autour de lui, texte et images compris, puis se défroisse lentement. Les plis tiennent au papier : ils défilent avec lui.",
        forms: ["crease"],
        patch: () => (settings.crease.on = true),
      },
      {
        id: "papier-dechirure",
        label: "Bords déchirés",
        text: "Chaque planche commence par une déchirure qui ondule. Elle s'ouvre quand on défile vite et se tord vers le pointeur. Faites défiler.",
        forms: ["tear"],
        material: { sel: ".sp-page", name: "dechirure" },
      },
      {
        id: "papier-lentille",
        label: "Loupe au survol",
        text: "Une loupe discrète sur chaque photo : son centre suit le pointeur avec retard et elle ne s'allume qu'au survol. Discrète, elle passe pour du verre ; forte, pour un filtre.",
        forms: ["lens"],
        material: { sel: "[data-sp-stage] .sp-plate, .sp-page-plate", name: "lentille" },
      },
    ],
  },
  {
    id: "aristide",
    name: "Aristide Benoist",
    intro: "Des gestes de ses sites : des lettres qui changent de mot sans quitter la page, des images qui volent d'une mise en page à l'autre, des plaques qui ont du poids.",
    samples: [
      {
        id: "ab-morph",
        label: "Morphing",
        text: "Le titre et le texte changent : chaque lettre commune aux deux textes part de sa place et rejoint la nouvelle en arc ; les autres naissent ou s'effacent à l'encre. La photo vole vers sa nouvelle place (FLIP), le GPU la suit image par image.",
        action: { label: "Changer de mise en page", run: () => morphSpecimen() },
      },
      {
        id: "ab-inertie",
        label: "Inertie au défilement",
        text: "Les plaques se couchent dans le sens du défilement, proportionnellement à sa vitesse, puis se redressent. Faites défiler vite sur les planches.",
        forms: ["inertia"],
        patch: () => (settings.inertia.amount = 1.5),
      },
    ],
  },
  {
    id: "canvas-html",
    name: "HTML dans le canvas",
    intro: "Des idées tirées des démos html-in-canvas.dev, refaites avec ce moteur : le HTML reste la source, le GPU le défait et le refait.",
    samples: [
      {
        id: "hic-poussiere",
        label: "Désintégration",
        text: "La photo se défait en carrés de 5 px qui montent en dérivant, de gauche à droite, puis se recompose. Le texte et la photo restent dans le DOM pendant tout ce temps.",
        material: { sel: "[data-sp-stage] .sp-plate, .sp-page-plate", name: "poussiere" },
        action: {
          label: "Désintégrer / recomposer",
          gpu: true,
          run: () => (settings.dust.target = settings.dust.target > 0.5 ? 0 : 1),
        },
      },
      {
        id: "hic-tri",
        label: "Tri de pixels",
        text: "Une transition de la démo « Morphing Text » : sous le front, chaque colonne coule et étire la ligne du front en traînées inégales.",
        forms: ["transition"],
        patch: () => {
          settings.chain.print = true;
          settings.transition.style = 12;
        },
        action: { label: "Rejouer", run: replay, gpu: true },
      },
      {
        id: "hic-liquide",
        label: "Verre liquide",
        text: "Des photos en verre qui fusionnent quand elles se frôlent, sur une grille qu'on réordonne : une page à part, la mise en page liquide.",
        action: { label: "Ouvrir la page Liquide", run: () => (location.href = "./liquide.html") },
      },
    ],
  },
  {
    id: "canvas-ui",
    name: "Canvas UI",
    intro: "Des idées tirées de canvasui.dev, refaites dans la passe composite : elles agissent sur toute la page, texte et photo compris, puisque le moteur la repeint déjà. Aucun code repris.",
    samples: CUI.map(([id, label, text, act]) => ({
      id: `cui-${id}`,
      label: label!,
      text: text!,
      forms: ["cui"],
      patch: () => {
        settings.cui.effect = CUI_EFFECTS.indexOf(id as (typeof CUI_EFFECTS)[number]);
      },
      action: act ? { label: act, run: rippleHere, gpu: true } : undefined,
    })),
  },
  {
    id: "texte",
    name: "Texte",
    intro: "Le texte est lu sur le DOM et redessiné par le GPU, glyphe par glyphe.",
    samples: [
      { id: "texte-atlas", label: "Atlas SDF", text: "Chaque caractère dessiné une fois dans un atlas de distances signées.", photo: "none", blocks: ["type"], forms: ["glyph"], patch: () => (settings.glyph.atlas = true) },
      { id: "texte-onde", label: "Onde", text: "Les lettres ondulent, chacune avec son décalage.", photo: "none", blocks: ["type"], forms: ["glyph"], patch: () => (settings.glyph.wave = 0.7) },
      { id: "texte-encre", label: "Encre", text: "Le seuil du champ de distance : la lettre engraisse ou maigrit.", photo: "none", blocks: ["type"], forms: ["glyph"], patch: () => (settings.glyph.ink = 0.6) },
      { id: "texte-dispersion", label: "Dispersion", text: "Les glyphes s'écartent et tournent.", photo: "none", blocks: ["type"], forms: ["glyph"], patch: () => (settings.glyph.scatter = 0.5) },
      { id: "texte-ressorts", label: "Lettres à ressorts", text: "Une passe de calcul fait de chaque lettre un ressort amorti : passez le pointeur.", photo: "none", blocks: ["hero"] },
    ],
  },
  {
    id: "calcul",
    name: "Calcul",
    intro: "Des étapes de calcul : le GPU simule, puis dessine.",
    samples: [
      { id: "calcul-encre", label: "Encre en bruit rotationnel", text: "Des dizaines de milliers de gouttes portées par un courant sans divergence.", photo: "none", blocks: ["ink"], forms: ["ink"] },
      { id: "calcul-fluide", label: "Encre fraîche", text: "Des fluides stables (Stam, 1999) : la photo elle-même devient liquide.", photo: "fluid", forms: ["fluid"] },
    ],
  },
  {
    id: "sommaire",
    name: "Sommaire",
    intro: "Les présentations du sommaire en feuilles, et les écrans posés par-dessus.",
    samples: [
      ...MENUS.map(([style, label, text]) => ({
        id: `sommaire-${style}`,
        label: label!,
        text: text!,
        action: { label: "Ouvrir le sommaire", run: () => openSommaire(style!) },
      })),
      { id: "sommaire-crt", label: "Écran CRT", text: "Image bombée, lignes de balayage, masque RVB, sur la présentation Salle.", action: { label: "Ouvrir le sommaire", run: () => openSommaire("salle", "1") } },
      { id: "sommaire-projecteur", label: "Projecteur", text: "Sépia, lampe qui respire, rares poussières et rayures.", action: { label: "Ouvrir le sommaire", run: () => openSommaire("salle", "2") } },
    ],
  },
  {
    id: "a11y",
    name: "Accessibilité",
    intro: "Voir l'image finale comme une autre personne, et faire tomber le contraste exprès.",
    samples: [
      ...VISIONS.map((label, i) => ({
        id: `vision-${i + 1}`,
        label,
        text: "Une matrice 3×3 en lumière linéaire, appliquée à toute l'image (Machado, 2009).",
        forms: ["a11y"],
        patch: () => {
          settings.a11y.vision = i + 1;
          settings.filter.source = 1;
        },
      })),
      { id: "a11y-fade", label: "Encre délavée", text: "L'encre se délave vers le papier : le contraste du texte tombe sous le seuil.", forms: ["a11y"], patch: () => (settings.a11y.fade = 0.65) },
    ],
  },
];
}
