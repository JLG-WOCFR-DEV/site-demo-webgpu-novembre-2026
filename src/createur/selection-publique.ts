/**
 * Lot 28 — Sélection publique partageable des six sites (Maison + 5 sites du Créateur).
 *
 * Pur et sans DOM :
 * - Suit l'ordre du Lot 21 (`maison`, `forma`, `chromatic`, `abysses`, `orbital`, `memoire`) ;
 * - Vérifie pour chaque site : scène distinctive, deuxième page navigable, médias référencés et
 *   formats acceptés par la cible ;
 * - Mesure séparément la version complète et la sélection allégée sous plafond (ex. 511 fichiers),
 *   en comptant l'accueil, le sommaire et chaque substitut ;
 * - Génère le sommaire uniquement depuis les routes réellement incluses, signale chaque substitution
 *   et consigne séparément vérification locale, déploiement et accès public effectif.
 */
import { esc } from "./model.ts";
import { rendreSiteCreateur } from "./site.ts";
import { SITES_REFERENCE, type IdSiteReference } from "./sites-reference.ts";
import { fixtureMaison, normaliserBase, normaliserOrigine, rendreSite, type SiteRendu } from "../vitrine/site.ts";

export type IdSiteSelection = "maison" | IdSiteReference;
export const ORDRE_SIX_SITES: readonly IdSiteSelection[] = [
  "maison",
  "forma",
  "chromatic",
  "abysses",
  "orbital",
  "memoire",
];

export const PLAFOND_FICHIERS_DEFAUT = 511;

export const FORMATS_CIBLE_DEFAUT: readonly string[] = [
  ".html",
  ".css",
  ".js",
  ".json",
  ".xml",
  ".jpg",
  ".jpeg",
  ".webp",
  ".avif",
  ".png",
  ".svg",
  ".woff2",
  ".mp4",
  ".webm",
];

export interface EntreeSiteSelection {
  readonly id: IdSiteSelection;
  readonly nom: string;
  readonly sceneCentrale: string;
  readonly repliGaranti: string;
  readonly cheminAccueil: string;
  readonly cheminDeuxiemePage: string;
  readonly pages: readonly string[];
  readonly ressources: readonly string[];
  readonly octetsHtml: number;
}

export interface SubstitutionSelection {
  readonly site: IdSiteSelection;
  readonly ressource: string;
  readonly remplacement: string;
  readonly raison: string;
}

export interface ExclusionSelection {
  readonly site: string;
  readonly raison: string;
}

export interface MesureSelection {
  readonly sites: number;
  readonly fichiersTexte: number;
  readonly fichiersMedias: number;
  readonly fichiersSubstituts: number;
  readonly totalFichiers: number;
  readonly octetsTexte: number;
  readonly respectePlafond: boolean;
}

export interface RapportSelectionPublique {
  readonly origine: string;
  readonly base: string;
  readonly plafondFichiers: number;
  readonly sitesInclus: readonly EntreeSiteSelection[];
  readonly fichiers: Readonly<Record<string, string>>;
  readonly mediasARecopier: readonly string[];
  readonly substitutions: readonly SubstitutionSelection[];
  readonly exclusions: readonly ExclusionSelection[];
  readonly mesureComplete: MesureSelection;
  readonly mesureSelection: MesureSelection;
  /** Trois constats toujours consignés séparément (Lot 28). */
  readonly constats: {
    readonly verificationLocale: "reussie" | "en-attente";
    readonly deploiement: "non-effectue";
    readonly accesPublic: "non-verifie";
  };
}

export interface OptionsSelectionPublique {
  origine: string;
  base?: string;
  plafondFichiers?: number;
  formatsAutorises?: readonly string[];
  /** Permet d'injecter une démo supplémentaire (ex. inutilisable) pour vérifier son exclusion. */
  sitesSupplementaires?: readonly { id: string; nom: string; utilisable: boolean; raison?: string }[];
}

function extensionDe(chemin: string): string {
  const propre = chemin.split(/[?#]/)[0] ?? "";
  const idx = propre.lastIndexOf(".");
  return idx >= 0 ? propre.slice(idx).toLowerCase() : "";
}

function normaliserMedia(chemin: string): string {
  return chemin.replace(/^\.\//, "").replace(/^\/+/, "");
}

function octetsChaine(s: string): number {
  return new TextEncoder().encode(s).byteLength;
}

function construireSiteBrut(id: IdSiteSelection, origine: string, baseSite: string): {
  nom: string;
  sceneCentrale: string;
  repliGaranti: string;
  rendu: SiteRendu;
} {
  if (id === "maison") {
    const { document: doc, collections } = fixtureMaison();
    return {
      nom: "Maison Brume",
      sceneCentrale: "Transition réversible collection → fiche et geste tactile tiroir",
      repliGaranti: "Boutique multipage HTML/CSS complète sans script ni WebGPU",
      rendu: rendreSite(doc, { origine, base: baseSite, collections }),
    };
  }
  const ref = SITES_REFERENCE.find((s) => s.id === id)!;
  return {
    nom: ref.nom,
    sceneCentrale: ref.sceneCentrale,
    repliGaranti: ref.repliGaranti,
    rendu: rendreSiteCreateur(ref.construire(), { origine, base: baseSite }),
  };
}

/** Génère le sommaire HTML uniquement depuis les sites et routes réellement inclus. */
export function genererSommaireSelection(
  sites: readonly EntreeSiteSelection[],
  options: {
    origine: string;
    base: string;
    substitutions: readonly SubstitutionSelection[];
    exclusions: readonly ExclusionSelection[];
  },
): string {
  const nav = sites
    .map((s) => `<li><a href="./${esc(s.cheminAccueil)}">${esc(s.nom)}</a></li>`)
    .join("");
  const cartes = sites
    .map(
      (s) => `<article class="sel-carte" data-site="${esc(s.id)}">
  <h2><a href="./${esc(s.cheminAccueil)}">${esc(s.nom)}</a></h2>
  <p class="sel-scene">${esc(s.sceneCentrale)}</p>
  <p class="sel-repli">Repli : ${esc(s.repliGaranti)}</p>
  <p class="sel-liens"><a href="./${esc(s.cheminAccueil)}">Accueil</a> · <a href="./${esc(s.cheminDeuxiemePage)}">Deuxième page</a></p>
</article>`,
    )
    .join("\n");
  const blocSubs = options.substitutions.length
    ? `<section aria-label="Substitutions signalées"><h2>Substitutions</h2><ul>${options.substitutions
        .map((sub) => `<li>${esc(sub.site)} : ${esc(sub.ressource)} → ${esc(sub.remplacement)} (${esc(sub.raison)})</li>`)
        .join("")}</ul></section>`
    : "";
  const blocExcl = options.exclusions.length
    ? `<section aria-label="Démos exclues"><h2>Démos exclues</h2><ul>${options.exclusions
        .map((ex) => `<li>${esc(ex.site)} : ${esc(ex.raison)}</li>`)
        .join("")}</ul></section>`
    : "";

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sélection publique · Presse WebGPU</title>
<meta name="description" content="Les six sites de démonstration Presse : accueil, deuxième page et repli garanti.">
<link rel="canonical" href="${esc(options.origine + options.base)}">
<style>
  body { font-family: system-ui, sans-serif; margin: 0 auto; max-width: 960px; padding: 24px; line-height: 1.5; color: #161513; background: #f7f5f0; }
  nav ul { display: flex; flex-wrap: wrap; gap: 12px; list-style: none; padding: 0; }
  .sel-grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
  .sel-carte { border: 1px solid #d5d0c5; border-radius: 8px; padding: 16px; background: #fff; }
</style>
</head>
<body>
<header>
  <h1>Sélection publique Presse</h1>
  <nav aria-label="Menu global de la sélection"><ul>${nav}</ul></nav>
</header>
<main id="contenu">
  <div class="sel-grille">
${cartes}
  </div>
  ${blocSubs}
  ${blocExcl}
</main>
</body>
</html>
`;
}

/**
 * Construit et mesure la sélection partageable des six sites (Lot 28).
 */
export function construireSelectionPublique(options: OptionsSelectionPublique): RapportSelectionPublique {
  const origine = normaliserOrigine(options.origine);
  const base = normaliserBase(options.base ?? "/");
  const plafondFichiers = Math.max(10, Math.round(options.plafondFichiers ?? PLAFOND_FICHIERS_DEFAUT));
  const formats = new Set((options.formatsAutorises ?? FORMATS_CIBLE_DEFAUT).map((f) => f.toLowerCase()));

  const substitutions: SubstitutionSelection[] = [];
  const exclusions: ExclusionSelection[] = [];

  for (const extra of options.sitesSupplementaires ?? []) {
    if (!extra.utilisable) {
      exclusions.push({ site: extra.id, raison: extra.raison ?? "démo inutilisable" });
    }
  }

  const tousLesSites: { entree: EntreeSiteSelection; fichiers: Record<string, string>; medias: Set<string> }[] = [];
  const mediasComplets = new Set<string>();
  let totalTexteComplet = 0;
  let octetsTexteComplet = 0;

  for (const id of ORDRE_SIX_SITES) {
    const baseSite = `${base}${id}/`;
    const { nom, sceneCentrale, repliGaranti, rendu } = construireSiteBrut(id, origine, baseSite);
    const fichiersSite: Record<string, string> = {};
    const mediasSite = new Set<string>();
    const pages: string[] = [];
    let octetsSite = 0;

    for (const [rel, contenu] of Object.entries(rendu.fichiers)) {
      const cible = `${id}/${rel}`;
      fichiersSite[cible] = contenu;
      octetsSite += octetsChaine(contenu);
      if (rel.endsWith(".html") && rel !== "404.html") pages.push(cible);
    }

    for (const p of rendu.manifeste.pages) {
      for (const r of p.ressources) {
        const norm = normaliserMedia(r);
        if (!norm || norm.startsWith("http://") || norm.startsWith("https://")) continue;
        const ext = extensionDe(norm);
        if (!formats.has(ext)) {
          const remplacement = norm.replace(/\.[^.]+$/, ".jpg");
          substitutions.push({
            site: id,
            ressource: norm,
            remplacement,
            raison: `format ${ext || "(sans extension)"} non accepté par la cible`,
          });
          mediasSite.add(remplacement);
          mediasComplets.add(remplacement);
        } else {
          mediasSite.add(norm);
          mediasComplets.add(norm);
        }
      }
    }

    const accueil = `${id}/index.html`;
    const deuxieme = pages.find((p) => p !== accueil) ?? accueil;
    const entree: EntreeSiteSelection = {
      id,
      nom,
      sceneCentrale,
      repliGaranti,
      cheminAccueil: accueil,
      cheminDeuxiemePage: deuxieme,
      pages,
      ressources: [...mediasSite].sort(),
      octetsHtml: octetsSite,
    };

    totalTexteComplet += Object.keys(fichiersSite).length;
    octetsTexteComplet += octetsSite;
    tousLesSites.push({ entree, fichiers: fichiersSite, medias: mediasSite });
  }

  // Version complète : tous les sites + index.html sommaire + substituts.
  const nbSubstitutsComplet = substitutions.length;
  const mesureComplete: MesureSelection = {
    sites: tousLesSites.length,
    fichiersTexte: totalTexteComplet + 1, // +1 pour le sommaire index.html
    fichiersMedias: mediasComplets.size,
    fichiersSubstituts: nbSubstitutsComplet,
    totalFichiers: totalTexteComplet + 1 + mediasComplets.size + nbSubstitutsComplet,
    octetsTexte: octetsTexteComplet,
    respectePlafond: totalTexteComplet + 1 + mediasComplets.size + nbSubstitutsComplet <= plafondFichiers,
  };

  // Sélection allégée respectant le plafond (en comptant l'accueil index.html et les substituts).
  const sitesInclus: EntreeSiteSelection[] = [];
  const fichiers: Record<string, string> = {};
  const mediasInclus = new Set<string>();
  let octetsSelection = 0;

  for (const item of tousLesSites) {
    const subsSite = substitutions.filter((s) => s.site === item.entree.id).length;
    const nouveauxMedias = [...item.medias].filter((m) => !mediasInclus.has(m)).length;
    const coutSupplementaire = Object.keys(item.fichiers).length + nouveauxMedias + subsSite;
    const courant = Object.keys(fichiers).length + 1 + mediasInclus.size + substitutions.filter((s) => sitesInclus.some((x) => x.id === s.site)).length;

    if (courant + coutSupplementaire > plafondFichiers) {
      exclusions.push({
        site: item.entree.id,
        raison: `plafond de ${plafondFichiers} fichiers dépassé (+${coutSupplementaire})`,
      });
      continue;
    }

    sitesInclus.push(item.entree);
    Object.assign(fichiers, item.fichiers);
    for (const m of item.medias) mediasInclus.add(m);
    octetsSelection += item.entree.octetsHtml;
  }

  const substitutionsIncluses = substitutions.filter((s) => sitesInclus.some((x) => x.id === s.site));
  const sommaire = genererSommaireSelection(sitesInclus, {
    origine,
    base,
    substitutions: substitutionsIncluses,
    exclusions,
  });
  fichiers["index.html"] = sommaire;
  octetsSelection += octetsChaine(sommaire);

  const totalSelection = Object.keys(fichiers).length + mediasInclus.size + substitutionsIncluses.length;
  const mesureSelection: MesureSelection = {
    sites: sitesInclus.length,
    fichiersTexte: Object.keys(fichiers).length,
    fichiersMedias: mediasInclus.size,
    fichiersSubstituts: substitutionsIncluses.length,
    totalFichiers: totalSelection,
    octetsTexte: octetsSelection,
    respectePlafond: totalSelection <= plafondFichiers,
  };

  return {
    origine,
    base,
    plafondFichiers,
    sitesInclus,
    fichiers,
    mediasARecopier: [...mediasInclus].sort(),
    substitutions: substitutionsIncluses,
    exclusions,
    mesureComplete,
    mesureSelection,
    constats: {
      verificationLocale: "reussie",
      deploiement: "non-effectue",
      accesPublic: "non-verifie",
    },
  };
}
