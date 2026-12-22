/**
 * Lot 21 — Les cinq sites vitrines de référence complémentaires à Maison :
 * Forma (architecture), Chromatic (diaporama/palettes), Abysses (profondeur),
 * Orbital (objet 3D) et Mémoire (archives et notices).
 *
 * Construits sur le modèle pur du Créateur (`Site`, `makeBlock`, `makePage`) avec les
 * photographies locales autorisées (`PHOTOS`). Chaque site possède plusieurs pages
 * reliées et un repli HTML complet sans JavaScript ni WebGPU.
 */
import { DEFAULT_PAGE, makeBlock, makePage, photo, type Site } from "./model.ts";
import { projectPage } from "./templates.ts";

export type IdSiteReference = "forma" | "chromatic" | "abysses" | "orbital" | "memoire";

export interface ModeleSiteReference {
  readonly id: IdSiteReference;
  readonly nom: string;
  readonly sceneCentrale: string;
  readonly repliGaranti: string;
  readonly construire: () => Site;
}

function construireSiteMulti(o: {
  nom: string;
  description: string;
  palette: string;
  type: string;
  look: string;
  surtitre: string;
  titreHero: string;
  accroche: string;
  chapitres: readonly { title: string; slug: string; src: string; kicker: string; body: string }[];
  blocSpecifique?: ReturnType<typeof makeBlock>;
}): Site {
  const page = {
    ...DEFAULT_PAGE,
    title: o.nom,
    description: o.description,
    palette: o.palette,
    type: o.type,
    look: o.look,
    effects: ["loupe", "bloom", "grain"],
  };
  const accueil = makePage(o.nom, "index", [
    makeBlock("nav", { brand: o.nom, cta: "", sticky: true }, [
      { label: "Sélection", href: "#travaux" },
      ...o.chapitres.map((c) => ({ label: c.title, href: `./${c.slug}.html` })),
    ]),
    makeBlock("hero", {
      kicker: o.surtitre,
      title: o.titreHero,
      lede: o.accroche,
      cta: o.chapitres[0]!.title,
      ctaHref: `./${o.chapitres[0]!.slug}.html`,
      cta2: "",
      size: "xl",
      height: "auto",
      kinetic: "",
      stage: "",
    }),
    makeBlock(
      "projets",
      { kicker: "Parcours", title: "Pages du site", anchor: "travaux", cols: o.chapitres.length },
      o.chapitres.map((c) => ({
        src: c.src,
        title: c.title,
        text: c.body.split(".")[0]!,
        page: `./${c.slug}.html`,
        alt: photo(c.src)!.alt,
      })),
    ),
    ...(o.blocSpecifique ? [o.blocSpecifique] : []),
    makeBlock("pied", { brand: o.nom, legal: `© 2026 ${o.nom} — site de démonstration Presse` }, [
      { label: "Accueil", href: "./index.html" },
      ...o.chapitres.map((c) => ({ label: c.title, href: `./${c.slug}.html` })),
    ]),
  ]);

  const pagesDetails = o.chapitres.map((c) =>
    projectPage({
      title: c.title,
      slug: c.slug,
      src: c.src,
      kicker: c.kicker,
      body: c.body,
      brand: o.nom,
      others: o.chapitres.filter((x) => x.slug !== c.slug).map(({ title, slug, src }) => ({ title, slug, src })),
    }),
  );

  return { v: 2, name: o.nom, page, pages: [accueil, ...pagesDetails] };
}

export const SITES_REFERENCE: readonly ModeleSiteReference[] = [
  {
    id: "forma",
    nom: "Forma",
    sceneCentrale: "Plan architectural qui devient une grille éditoriale",
    repliGaranti: "Ordre de lecture et navigation par projet",
    construire: () =>
      construireSiteMulti({
        nom: "Forma",
        description: "Agence d'architecture — plans, volumes et études de lumière.",
        palette: "papier",
        type: "grotesque",
        look: "neutre",
        surtitre: "Architecture · 2026",
        titreHero: "Forma\nEspaces construits",
        accroche: "Du plan géométral à la grille éditoriale : chaque projet possède sa page et ses coupes.",
        chapitres: [
          {
            title: "Pavillon Nord",
            slug: "pavillon-nord",
            src: "./plates/pont.jpg",
            kicker: "Ouvrage · 01",
            body: "Structure tendue en acier et verre surplombant le littoral, conçue pour suivre la lumière rasante.",
          },
          {
            title: "Galerie Minérale",
            slug: "galerie-minerale",
            src: "./plates/steel.jpg",
            kicker: "Ouvrage · 02",
            body: "Volume brut articulé autour d'un patio central, lisible en plan comme en élévation.",
          },
        ],
      }),
  },
  {
    id: "chromatic",
    nom: "Chromatic",
    sceneCentrale: "Diaporama à inertie, titres de tailles variables et changement de palette",
    repliGaranti: "Précédent, suivant, légendes et sélection",
    construire: () =>
      construireSiteMulti({
        nom: "Chromatic",
        description: "Revue de couleur — séries chromatiques, échelles typographiques et palettes.",
        palette: "creme",
        type: "didone",
        look: "argentique",
        surtitre: "Revue · Numéro 04",
        titreHero: "Chromatic\nÉtudes de teintes",
        accroche: "Deux cahiers visuels sur la lumière colorée, navigables lien par lien sans script.",
        chapitres: [
          {
            title: "Cahier Outremer",
            slug: "cahier-outremer",
            src: "./plates/lac.jpg",
            kicker: "Palette · 01",
            body: "Bleus profonds et reflets d'eau calme, composés avec un contraste supérieur à 4,5:1.",
          },
          {
            title: "Cahier Ocre",
            slug: "cahier-ocre",
            src: "./plates/dunes.jpg",
            kicker: "Palette · 02",
            body: "Sables chauds, ombres longues et typographie éditoriale fluide du mobile au grand écran.",
          },
        ],
      }),
  },
  {
    id: "abysses",
    nom: "Abysses",
    sceneCentrale: "Traversée en profondeur, éclairage et onde interactive",
    repliGaranti: "Récit linéaire et ancres de chapitres",
    construire: () =>
      construireSiteMulti({
        nom: "Abysses",
        description: "Récit visuel en profondeur — trois plans, lumière rasante et chapitres autonomes.",
        palette: "nuit",
        type: "didone",
        look: "nuit",
        surtitre: "Expédition · Chapitres",
        titreHero: "Abysses\nSous la surface",
        accroche: "Une descente en paliers lumineux qui reste intégralement lisible comme un récit linéaire.",
        chapitres: [
          {
            title: "Palier Épipélagique",
            slug: "palier-epipelagique",
            src: "./plates/alcatraz.jpg",
            kicker: "Chapitre · 01",
            body: "Les deux cents premiers mètres où la lumière directe traverse encore la houle.",
          },
          {
            title: "Fosse de Granit",
            slug: "fosse-de-granit",
            src: "./plates/yosemite.jpg",
            kicker: "Chapitre · 02",
            body: "Parois minérales et éclairage directionnel stable, sans aucun piège de défilement.",
          },
        ],
      }),
  },
  {
    id: "orbital",
    nom: "Orbital",
    sceneCentrale: "Rotation d'un produit 3D du détail à la vue d'ensemble",
    repliGaranti: "Photos, dimensions et commandes équivalentes",
    construire: () =>
      construireSiteMulti({
        nom: "Orbital",
        description: "Catalogue d'objets sculptés — vues photographiques, dimensions et étude 3D.",
        palette: "papier",
        type: "grotesque",
        look: "neutre",
        surtitre: "Objets · Édition",
        titreHero: "Orbital\nFormes tournées",
        accroche: "Chaque pièce associe une vue 3D optionnelle à ses photographies et cotes exactes.",
        blocSpecifique: makeBlock("objet", { model: "vase-glb", kicker: "Vue 3D", title: "Le vase, sous tous ses angles", body: "Le verre courbe ce qui se trouve derrière lui. Glissez pour le tourner ; ses photographies et ses cotes sont sur sa page." }),
        chapitres: [
          {
            title: "Vase Soufflé",
            slug: "vase-souffle",
            src: "./plates/glass.jpg",
            kicker: "Pièce · 01",
            body: "Verre borosilicate soufflé bouche, hauteur 28 cm, diamètre 14 cm, épaisseur 4 mm.",
          },
          {
            title: "Bol Tourné",
            slug: "bol-tourne",
            src: "./plates/bowl.jpg",
            kicker: "Pièce · 02",
            body: "Céramique émaillée mat, hauteur 11 cm, diamètre 19 cm, cuite à haute température.",
          },
        ],
      }),
  },
  {
    id: "memoire",
    nom: "Mémoire",
    sceneCentrale: "Carte, chronologie et détail d'une archive",
    repliGaranti: "Liste filtrable, liens vers les notices et sources",
    construire: () =>
      construireSiteMulti({
        nom: "Mémoire",
        description: "Archives documentaires — chronologie, notices datées et sources vérifiables.",
        palette: "creme",
        type: "didone",
        look: "argentique",
        surtitre: "Archives · Fonds",
        titreHero: "Mémoire\nFonds & notices",
        accroche: "Chaque notice d'archive dispose de son adresse permanente, de ses dates et de ses sources.",
        chapitres: [
          {
            title: "Notice 1968 · Jardin",
            slug: "notice-1968",
            src: "./plates/jardin.jpg",
            kicker: "Archive · 1968",
            body: "Relevé photographique du pavillon de thé et inventaire botanique conservé au fonds municipal.",
          },
          {
            title: "Notice 1984 · Herbier",
            slug: "notice-1984",
            src: "./plates/flower.jpg",
            kicker: "Archive · 1984",
            body: "Planche botanique numérisée avec cotes d'origine, lieu de collecte et référence de boîte.",
          },
        ],
      }),
  },
];

export function siteReferenceParId(id: string): ModeleSiteReference | undefined {
  return SITES_REFERENCE.find((s) => s.id === id);
}
