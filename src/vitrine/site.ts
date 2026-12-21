/**
 * Vitrine — génération multipage statique (Lots 11a, 11b et 11d).
 *
 * Pur : aucun accès à `window`, `document`, `fs` ni aux modules virtuels Vite.
 * Produit depuis un `DocumentVitrine` :
 *   - un manifeste de publication versionné (`manifeste.json`), vérifiable par Rust (`presse-schema` + `presse-cli`) ;
 *   - les pages HTML complètes (accueil, collections, fiches produits, 404) avec de vraies URL relatives,
 *     zéro lien limité à un fragment `#apercu-` / `#collection-` / `#fiche-`, URL canoniques, Open Graph
 *     et données structurées Schema.org dérivées du même produit que le HTML ;
 *   - `sitemap.xml` contenant uniquement les pages publiques canoniques.
 */
import { cheminPhoto, collection, prixCatalogue, PRODUITS, sansAccents, type Devise, type ProduitVitrine } from "./donnees.ts";
import { e, remettreUid } from "./html.ts";
import { variables } from "../presse/variations.ts";
import { cssJetons, systemeDe } from "./jetons.ts";
import { htmlCollection, htmlFiche, selectionCollection } from "./marchand-collection.ts";
import { documentDe } from "./modele.ts";
import { prereglage } from "./prereglages.ts";
import { contexte, groupes, htmlPage, htmlSection } from "./rendu.ts";
import { inscrireRessources } from "./ressources.ts";
import type { DonneesBoutique } from "./hydratation.ts";
import { CSS_SANS_SCRIPT } from "./sans-script.ts";
import type { Contexte, DocumentVitrine } from "./types.ts";

export type TypePagePubliee = "accueil" | "collection" | "produit";

export interface OffreProduitPubliee {
  nom: string;
  prix: number;
  devise: Devise;
  enStock: boolean;
}

export interface PagePubliee {
  type: TypePagePubliee;
  id: string;
  /** Chemin URL relatif à `base` (ex. `""`, `"collections/assises/"`, `"produits/alba/"`). */
  chemin: string;
  /** Chemin disque relatif au dossier de sortie (ex. `"index.html"`, `"produits/alba/index.html"`). */
  fichier: string;
  titre: string;
  description: string;
  canonique: string;
  /** Ce que la page charge : fichiers du site (chemins depuis sa racine) puis adresses distantes. La première sert au partage. */
  ressources: string[];
  produit?: OffreProduitPubliee;
}

export interface RedirectionPubliee {
  de: string;
  vers: string;
}

export interface ManifestePublication {
  version: 1;
  origine: string;
  base: string;
  langue: string;
  pages: PagePubliee[];
  redirections: RedirectionPubliee[];
}

export interface OptionsSite {
  /** Origine publique sans chemin, ex. `"https://exemple.test"`. */
  origine: string;
  /** Préfixe de déploiement, ex. `"/"` ou `"/maison/"`. */
  base?: string;
  langue?: string;
  devise?: Devise;
  /** Identifiants de collections à publier (sinon déduits des produits et sections du plan). */
  collections?: readonly string[];
  /** Slugs existants (id → slug) pour préserver les adresses stables lors d'un renommage. */
  slugsExistants?: Readonly<Record<string, string>>;
  /** Anciens slugs connus (id → ancien slug) pour déclarer les redirections. */
  anciensSlugs?: Readonly<Record<string, string>>;
  /** Feuille CSS supplémentaire (inline) pour le rendu autonome des pages. */
  cssExtra?: string;
  /** Feuilles CSS du site (chemins depuis sa racine), liées par chaque page : le contenu est à joindre au dossier. */
  feuilles?: Readonly<Record<string, string>>;
  /**
   * Le script compilé qui active les commandes (`src/vitrine/site-client.ts`) : ses fichiers, et celui que les pages
   * chargent. Sans lui, les pages se lisent et se parcourent, et ne montrent aucune commande sans effet.
   */
  script?: { entree: string; fichiers: Readonly<Record<string, string>> };
}

export interface SiteRendu {
  manifeste: ManifestePublication;
  /** Carte chemin disque relatif → contenu UTF-8 (HTML, manifeste.json, sitemap.xml). */
  fichiers: Record<string, string>;
}

const NOMS_RESERVES = new Set([
  "con", "prn", "aux", "nul",
  "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
  "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
]);

/** Normalise une base de déploiement : commence et finit par `/`, jamais de `//`. */
export function normaliserBase(brut = "/"): string {
  const propre = brut.trim().replace(/^\/+|\/+$/g, "");
  if (/[\s:\\?#]/.test(propre)) throw new Error(`Base de déploiement invalide : « ${brut} » (attendu un chemin d'URL, ex. « /maison/ »)`);
  return propre ? `/${propre}/` : "/";
}

/** Normalise une origine publique (schéma + hôte, sans `/` final). */
export function normaliserOrigine(brut: string): string {
  const u = new URL(brut.trim());
  return `${u.protocol}//${u.host}`;
}

/** Longueur au-delà de laquelle un segment d'URL est coupé entre deux mots (un nom de produit de trois lignes). */
export const SLUG_MAX = 60;

/** Convertit un libellé en segment d'URL ASCII sûr, en évitant les noms réservés Windows. */
export function normaliserSlug(brut: string, repli = "element"): string {
  let s = sansAccents(brut)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (s.length > SLUG_MAX) {
    const coupe = s.lastIndexOf("-", SLUG_MAX);
    s = s.slice(0, coupe > SLUG_MAX / 2 ? coupe : SLUG_MAX).replace(/-+$/, "");
  }
  const base = s || repli;
  return NOMS_RESERVES.has(base) ? `${base}-page` : base;
}

/** Calcule le préfixe relatif (`""`, `"../"`, `"../../"`) depuis un fichier du site vers sa racine. */
export function prefixeVersRacine(fichier: string): string {
  const profondeur = fichier.split("/").length - 1;
  return profondeur <= 0 ? "" : "../".repeat(profondeur);
}

/** Chemin relatif entre un fichier source (`produits/alba/index.html`) et une cible (`collections/assises/`). */
function lienRelatif(depuisFichier: string, versChemin: string): string {
  const pref = prefixeVersRacine(depuisFichier);
  if (!versChemin) return pref ? `${pref}index.html` : "./";
  return `${pref}${versChemin}`;
}

function estEnStock(p: ProduitVitrine): boolean {
  if (p.variantes?.length) return p.variantes.some((v) => v.stock > 0);
  return p.stock > 0;
}

function catalogueDe(doc: DocumentVitrine): readonly ProduitVitrine[] {
  return doc.catalogue ?? PRODUITS;
}

function titreCollection(id: string): string {
  return collection(id).nom;
}

function collectionsDuDocument(doc: DocumentVitrine, ps: readonly ProduitVitrine[], explicites?: readonly string[]): string[] {
  if (explicites?.length) return [...new Set(explicites)];
  const vus = new Set<string>(["tout"]);
  for (const p of ps) vus.add(`categorie:${p.categorie}`);
  for (const s of doc.plan.sections) {
    const col = s.reglages.collection;
    if (typeof col === "string" && col) vus.add(col);
  }
  return [...vus];
}

function allouerSlug(
  id: string,
  libelle: string,
  pris: Set<string>,
  existants?: Readonly<Record<string, string>>,
): string {
  const prefere = existants?.[id] ? normaliserSlug(existants[id]!, "item") : normaliserSlug(libelle, normaliserSlug(id, "item"));
  if (!pris.has(prefere)) {
    pris.add(prefere);
    return prefere;
  }
  let k = 2;
  while (pris.has(`${prefere}-${k}`)) k++;
  const unique = `${prefere}-${k}`;
  pris.add(unique);
  return unique;
}

/**
 * Planifie toutes les routes publiques d'un document Vitrine (accueil, collections, produits)
 * sans toucher au disque ni au DOM. Déterministe : deux appels identiques rendent le même manifeste.
 */
export function planifierSite(doc: DocumentVitrine, options: OptionsSite): ManifestePublication {
  const origine = normaliserOrigine(options.origine);
  const base = normaliserBase(options.base ?? "/");
  const langue = options.langue ?? "fr";
  const devise: Devise = options.devise ?? "EUR";
  const ps = catalogueDe(doc);
  const cols = collectionsDuDocument(doc, ps, options.collections);

  const pages: PagePubliee[] = [];
  const redirections: RedirectionPubliee[] = [];
  const cheminsPris = new Set<string>();

  // 1. Accueil
  const marque = doc.plan.marque;
  pages.push({
    type: "accueil",
    id: "accueil",
    chemin: "",
    fichier: "index.html",
    titre: `${marque} · boutique`,
    description: `${marque} : découvrez les collections et les pièces disponibles.`,
    canonique: `${origine}${base}`,
    ressources: [],
  });
  cheminsPris.add("index.html");

  // 2. Collections
  const slugsCol = new Set<string>();
  for (const colId of cols) {
    const nomCol = titreCollection(colId);
    const slug = allouerSlug(colId, colId.startsWith("categorie:") ? colId.slice("categorie:".length) : nomCol, slugsCol, options.slugsExistants);
    const chemin = `collections/${slug}/`;
    const fichier = `${chemin}index.html`;
    const pieces = selectionCollection(ps, colId);
    const ressources = [...new Set(pieces.map((p) => p.photoUrl ?? cheminPhoto(p.photo, p.photo.petit)))];
    pages.push({
      type: "collection",
      id: colId,
      chemin,
      fichier,
      titre: `${nomCol} · ${marque}`,
      description: `${nomCol} chez ${marque} : ${pieces.length} pièce${pieces.length > 1 ? "s" : ""}.`,
      canonique: `${origine}${base}${chemin}`,
      ressources,
    });
    cheminsPris.add(fichier.toLowerCase());
  }

  // 3. Fiches produits
  const slugsProd = new Set<string>();
  for (const p of ps) {
    const slug = allouerSlug(p.id, p.nom, slugsProd, options.slugsExistants);
    const chemin = `produits/${slug}/`;
    const fichier = `${chemin}index.html`;
    if (cheminsPris.has(fichier.toLowerCase())) {
      throw new Error(`collision de chemin sur ${fichier}`);
    }
    cheminsPris.add(fichier.toLowerCase());
    const imagePrincipale = p.photoUrl ?? cheminPhoto(p.photo, p.photo.grand);
    const ressources = [imagePrincipale];
    for (const v of p.variantes ?? []) {
      if (v.photoUrl && !ressources.includes(v.photoUrl)) ressources.push(v.photoUrl);
    }
    pages.push({
      type: "produit",
      id: p.id,
      chemin,
      fichier,
      titre: `${p.nom} · ${marque}`,
      description: p.description,
      canonique: `${origine}${base}${chemin}`,
      ressources,
      produit: {
        nom: p.nom,
        prix: prixCatalogue(p),
        devise,
        enStock: estEnStock(p),
      },
    });
    const ancien = options.anciensSlugs?.[p.id];
    if (ancien && normaliserSlug(ancien) !== slug) {
      redirections.push({
        de: `produits/${normaliserSlug(ancien)}/`,
        vers: chemin,
      });
    }
  }

  return { version: 1, origine, base, langue, pages, redirections };
}

function jsonLdProduit(page: PagePubliee, p: ProduitVitrine, origine: string, base: string): string {
  const image = page.ressources[0] ? new URL(page.ressources[0], `${origine}${base}`).href : undefined;
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.nom,
    description: p.description,
    sku: p.id,
    ...(image ? { image: [image] } : {}),
    offers: {
      "@type": "Offer",
      url: page.canonique,
      priceCurrency: page.produit!.devise,
      price: String(page.produit!.prix),
      availability: page.produit!.enStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

const FICHIER_DONNEES = "scripts/donnees.js";

/** Le module des données que lit le script des pages. Le plan n'y est pas : ses sections masquées ne se publient pas. */
function moduleDonnees(doc: DocumentVitrine, manifeste: ManifestePublication): string {
  const routes: Record<string, string> = {};
  for (const p of manifeste.pages) {
    if (p.type === "produit") routes[`fiche-${p.id}`] = p.chemin;
    if (p.type === "collection") routes[`collection-${p.id}`] = p.chemin;
  }
  const donnees: DonneesBoutique = { marque: doc.plan.marque, jetons: doc.jetons, catalogue: doc.catalogue, routes };
  return `export default ${JSON.stringify(donnees)};\n`;
}

function enveloppeHtml(
  page: PagePubliee,
  corps: string,
  doc: DocumentVitrine,
  manifeste: ManifestePublication,
  extraHead = "",
  avecCanonique = true,
  options: Pick<OptionsSite, "cssExtra" | "feuilles" | "script"> = {},
): string {
  const css = cssJetons(doc.jetons, ".vitrine");
  const ogImage = page.ressources[0]
    ? `\n<meta property="og:image" content="${e(new URL(page.ressources[0], `${manifeste.origine}${manifeste.base}`).href)}">`
    : "";
  const ligneCanonique = avecCanonique ? `\n<link rel="canonical" href="${e(page.canonique)}">` : "";
  const blocCssExtra = options.cssExtra ? `\n${options.cssExtra}` : "";
  // La 404 répond à n'importe quelle adresse, à n'importe quelle profondeur : ses feuilles partent de la base.
  const racine = avecCanonique ? prefixeVersRacine(page.fichier) : manifeste.base;
  const liensFeuilles = Object.keys(options.feuilles ?? {}).map((f) => `\n<link rel="stylesheet" href="${e(racine + f)}">`).join("");
  // Les données se préchargent : le script les importe dès qu'il s'exécute.
  const scripts = options.script
    ? `<link rel="modulepreload" href="${e(racine + FICHIER_DONNEES)}">\n<script type="module" src="${e(racine + options.script.entree)}" onerror="document.documentElement.dataset.vInerte=''"></script>\n`
    : "";
  return `<!doctype html>
<html lang="${e(manifeste.langue)}"${options.script ? "" : " data-v-inerte"}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(page.titre)}</title>
<meta name="description" content="${e(page.description)}">${ligneCanonique}
<meta property="og:type" content="${page.type === "produit" ? "product" : "website"}">
<meta property="og:title" content="${e(page.titre)}">
<meta property="og:description" content="${e(page.description)}">
<meta property="og:url" content="${e(page.canonique)}">${ogImage}${liensFeuilles}
<style>
${css}
/* La hauteur de l'en-tête avant que le script ne la mesure : le hero posé dessous ne bouge pas au montage. */
.vitrine { --v-entete-hauteur: 77px; }
@media (max-width: 1023px) { .vitrine { --v-entete-hauteur: 61px; } }
html, body { margin: 0; background: ${variables(systemeDe(doc.jetons).systeme)["--presse-papier"]}; }
.v-cache { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }${blocCssExtra}
${CSS_SANS_SCRIPT}
</style>
${scripts}${extraHead}</head>
<body>
<div class="vitrine" data-v-bouton="${e(doc.jetons.bouton)}" data-v-page="${e(page.type)}" data-v-id="${e(page.id)}">
${corps}
</div>
</body>
</html>
`;
}

function construireContextePage(
  doc: DocumentVitrine,
  page: PagePubliee,
  manifeste: ManifestePublication,
  options: OptionsSite,
): Contexte {
  const routesProduit = new Map(manifeste.pages.filter((p) => p.type === "produit").map((p) => [p.id, p.chemin]));
  const routesCollection = new Map(manifeste.pages.filter((p) => p.type === "collection").map((p) => [p.id, p.chemin]));
  const premiereCollection = manifeste.pages.find((p) => p.type === "collection")?.chemin ?? "";
  const baseRessources = prefixeVersRacine(page.fichier);
  // Hors de l'accueil, pas de hero sous l'en-tête : il ne doit être ni transparent, ni posé sur le contenu.
  const { haut, bas } = groupes(doc.plan);
  const plan = page.type === "accueil" ? doc.plan : { ...doc.plan, sections: [...haut, ...bas] };
  return contexte(plan, {
    devise: options.devise ?? "EUR",
    base: baseRessources,
    catalogue: doc.catalogue,
    lienAccueil: () => lienRelatif(page.fichier, ""),
    lienProduit: (p) => {
      const cible = routesProduit.get(p.id);
      return cible !== undefined ? lienRelatif(page.fichier, cible) : lienRelatif(page.fichier, "");
    },
    lienCollection: (id) => {
      const cible = routesCollection.get(id) ?? routesCollection.get("tout") ?? premiereCollection;
      return lienRelatif(page.fichier, cible);
    },
  });
}

function rendreSitemap(manifeste: ManifestePublication): string {
  const urls = manifeste.pages
    .map((p) => `  <url><loc>${e(p.canonique)}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function rendre404(doc: DocumentVitrine, manifeste: ManifestePublication, options: OptionsSite): string {
  const faussePage: PagePubliee = {
    type: "accueil",
    id: "404",
    chemin: "404.html",
    fichier: "404.html",
    titre: `Page introuvable · ${doc.plan.marque}`,
    description: "La page demandée n'existe pas.",
    canonique: `${manifeste.origine}${manifeste.base}`,
    ressources: [],
  };
  const corps = `<main id="v-contenu" class="v-contenu"><div class="v-conteneur vm-page"><h1>Page introuvable</h1><p>Cette adresse ne correspond à aucune page de ${e(doc.plan.marque)}.</p><p><a href="${e(manifeste.base)}">Retour à l'accueil</a></p></div></main>`;
  return enveloppeHtml(faussePage, corps, doc, manifeste, `<meta name="robots" content="noindex">\n`, false, options);
}

/**
 * Rend toutes les pages HTML du site, `manifeste.json`, `sitemap.xml` et `404.html` en mémoire.
 * Réutilise `htmlPage`, `htmlCollection` et `htmlFiche` sans aucune dépendance DOM.
 */
export function rendreSite(doc: DocumentVitrine, options: OptionsSite): SiteRendu {
  const manifeste = planifierSite(doc, options);
  const fichiers: Record<string, string> = {};
  const ps = catalogueDe(doc);
  const parId = new Map(ps.map((p) => [p.id, p]));
  const g = groupes(doc.plan);

  for (const page of manifeste.pages) {
    const ctx = construireContextePage(doc, page, manifeste, options);
    let corps = "";
    let extraHead = "";
    if (page.type === "accueil") {
      corps = htmlPage(doc.plan, ctx);
    } else if (page.type === "collection") {
      remettreUid();
      const pieces = selectionCollection(ps, page.id);
      const haut = g.haut.map((s) => htmlSection(s, ctx)).join("\n");
      const bas = g.bas.map((s) => htmlSection(s, ctx)).join("\n");
      corps = `<a class="v-evitement" href="#v-contenu">Aller au contenu</a>\n${haut}\n<main id="v-contenu" class="v-contenu" tabindex="-1"><div class="v-conteneur vm-page">${htmlCollection(ctx, pieces, page.id)}</div></main>\n${bas}`;
    } else {
      remettreUid();
      const p = parId.get(page.id)!;
      const haut = g.haut.map((s) => htmlSection(s, ctx)).join("\n");
      const bas = g.bas.map((s) => htmlSection(s, ctx)).join("\n");
      corps = `<a class="v-evitement" href="#v-contenu">Aller au contenu</a>\n${haut}\n<main id="v-contenu" class="v-contenu" tabindex="-1"><div class="v-conteneur vm-page">${htmlFiche(ctx, p, ps)}</div></main>\n${bas}`;
      extraHead = `${jsonLdProduit(page, p, manifeste.origine, manifeste.base)}\n`;
    }
    fichiers[page.fichier] = enveloppeHtml(page, corps, doc, manifeste, extraHead, true, options);
  }

  Object.assign(fichiers, options.feuilles);
  if (options.script) Object.assign(fichiers, options.script.fichiers, { [FICHIER_DONNEES]: moduleDonnees(doc, manifeste) });
  inscrireRessources(manifeste, fichiers);
  // Les morceaux que le script charge à la demande ne se lisent pas dans le HTML : chaque page peut en avoir besoin.
  const morceaux = Object.keys(options.script?.fichiers ?? {});
  for (const page of manifeste.pages) page.ressources = [...new Set([...page.ressources, ...morceaux])];

  fichiers["manifeste.json"] = `${JSON.stringify(manifeste, null, 2)}\n`;
  fichiers["sitemap.xml"] = rendreSitemap(manifeste);
  fichiers["404.html"] = rendre404(doc, manifeste, options);

  return { manifeste, fichiers };
}

/**
 * Fixture locale déterministe du Lot 11a (dérivée de Maison) :
 * 1 collection (« hauts ») et 2 produits locaux (dont une variante épuisée), 4 pages HTML au total.
 */
export function fixtureMaison(): { document: DocumentVitrine; collections: readonly string[] } {
  const base = prereglage("maison")!;
  const alba: ProduitVitrine = {
    id: "p01",
    nom: "Alba",
    categorie: "hauts",
    nomCategorie: "Hauts",
    prix: 180,
    couleurs: [{ nom: "Écru", hex: "#efebe1" }, { nom: "Encre", hex: "#1c1a17" }],
    tailles: ["S", "M", "L"],
    photo: PRODUITS[0]!.photo,
    badges: ["nouveau"],
    stock: 9,
    matiere: "100 % lin lavé",
    idMatiere: "lin",
    description: "Chemise droite en lin lavé, col souple et boutons de nacre.",
    note: 4.8,
    avis: 12,
    variantes: [
      { id: "p01-s-ecru", taille: "S", couleur: "Écru", stock: 4, prix: 180 },
      { id: "p01-m-ecru", taille: "M", couleur: "Écru", stock: 5, prix: 180 },
      { id: "p01-l-encre", taille: "L", couleur: "Encre", stock: 0, prix: 180 },
    ],
  };
  const nacre: ProduitVitrine = {
    id: "p02",
    nom: "Nacre",
    categorie: "hauts",
    nomCategorie: "Hauts",
    prix: 240,
    couleurs: [{ nom: "Sable", hex: "#d8ccb8" }],
    tailles: ["S", "M"],
    photo: PRODUITS[1]!.photo,
    badges: [],
    stock: 3,
    matiere: "100 % laine mérinos",
    idMatiere: "laine",
    description: "Maille fine en laine mérinos, bord-côte resserré aux poignets.",
    note: 4.9,
    avis: 7,
    variantes: [
      { id: "p02-s-sable", taille: "S", couleur: "Sable", stock: 3, prix: 240 },
      { id: "p02-m-sable", taille: "M", couleur: "Sable", stock: 0, prix: 240 },
    ],
  };
  const doc = documentDe(base.plan, base.jetons, "maison");
  doc.catalogue = [alba, nacre];
  return { document: doc, collections: ["categorie:hauts"] };
}
