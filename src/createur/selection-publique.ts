/**
 * Créateur — la sélection publique des six sites (Maison et les cinq sites de référence) : le choix sous un plafond de
 * fichiers et la page de sommaire. Pur, sans disque ni DOM.
 *
 * Les mesures ne se devinent pas ici : `selection-disque.ts` écrit chaque site, compte ses fichiers, puis appelle ce
 * module. Un média servi par deux sites compte deux fois : chaque dossier se suffit.
 */
import { esc } from "./model.ts";
import type { IdSiteReference } from "./sites-reference.ts";

export type IdSiteSelection = "maison" | IdSiteReference;
export const ORDRE_SIX_SITES: readonly IdSiteSelection[] = ["maison", "forma", "chromatic", "abysses", "orbital", "memoire"];

/** Plafond courant des hébergeurs de pages statiques par envoi. */
export const PLAFOND_FICHIERS_DEFAUT = 511;

/** Un site écrit et mesuré. Les chemins sont relatifs à son dossier. */
export interface SiteMesure {
  readonly id: string;
  readonly nom: string;
  readonly description: string;
  readonly pages: readonly { readonly chemin: string; readonly titre: string }[];
  /** La photo de sa carte : un fichier du site. */
  readonly vignette?: string;
  /** Tous ses fichiers. */
  readonly fichiers: readonly string[];
  readonly octets: number;
}

export interface ExclusionSelection {
  readonly site: string;
  readonly raison: string;
}

export interface ChoixSelection {
  readonly inclus: readonly SiteMesure[];
  readonly exclusions: readonly ExclusionSelection[];
  /** Sommaire et rapport compris. */
  readonly fichiers: number;
  readonly octets: number;
}

/** `index.html` et `selection.json`, écrits à la racine. */
export const FICHIERS_RACINE = 2;

const extension = (f: string) => /\.[^./]+$/.exec(f)?.[0].toLowerCase() ?? "";

/** Garde les sites dans l'ordre donné, tant que le plafond tient. Un format refusé par la cible exclut le site entier. */
export function choisirSites(
  sites: readonly SiteMesure[],
  options: { plafondFichiers?: number; formatsRefuses?: readonly string[] } = {},
): ChoixSelection {
  const plafond = options.plafondFichiers ?? PLAFOND_FICHIERS_DEFAUT;
  const refuses = new Set((options.formatsRefuses ?? []).map((f) => f.toLowerCase()));
  const inclus: SiteMesure[] = [];
  const exclusions: ExclusionSelection[] = [];
  let fichiers = FICHIERS_RACINE;
  let octets = 0;
  for (const s of sites) {
    const bloques = [...new Set(s.fichiers.map(extension).filter((x) => refuses.has(x)))];
    if (bloques.length) exclusions.push({ site: s.id, raison: `format refusé par la cible : ${bloques.join(", ")}` });
    else if (fichiers + s.fichiers.length > plafond) exclusions.push({ site: s.id, raison: `${s.fichiers.length} fichiers de plus dépasseraient le plafond de ${plafond}` });
    else {
      inclus.push(s);
      fichiers += s.fichiers.length;
      octets += s.octets;
    }
  }
  return { inclus, exclusions, fichiers, octets };
}

/** La page d'accueil de la sélection : une carte par site inclus, avec ses vraies pages. */
export function genererSommaireSelection(sites: readonly SiteMesure[], adresse: { origine: string; base: string }): string {
  const cartes = sites
    .map((s) => {
      const lien = (chemin: string) => esc(`./${s.id}/${chemin}`);
      const suite = s.pages.slice(1, 4).map((p) => `<li><a href="${lien(p.chemin)}">${esc(p.titre)}</a></li>`).join("");
      return `<li class="carte">
  <a class="carte-lien" href="${lien("")}">${s.vignette ? `<img src="${lien(s.vignette)}" alt="" loading="lazy" decoding="async">` : ""}<h2>${esc(s.nom)}</h2></a>
  <p>${esc(s.description)}</p>
  ${suite ? `<ul>${suite}</ul>` : ""}
</li>`;
    })
    .join("\n");
  const description = `${sites.length} site${sites.length > 1 ? "s" : ""} faits avec Presse, à parcourir page par page.`;
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sites de démonstration · Presse</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${esc(adresse.origine + adresse.base)}">
<link rel="icon" href="data:,">
<style>
:root { color-scheme: light dark; --papier: #f4f1ea; --encre: #171512; --doux: #5e594f; --filet: #d9d3c6; }
@media (prefers-color-scheme: dark) { :root { --papier: #171512; --encre: #f1ede4; --doux: #aca596; --filet: #38342d; } }
* { box-sizing: border-box; }
body { margin: 0 auto; max-width: 1200px; padding: clamp(24px, 6vw, 72px) clamp(16px, 4vw, 40px); background: var(--papier); color: var(--encre); font: 16px/1.5 system-ui, sans-serif; }
h1 { margin: 0; font-size: clamp(32px, 6vw, 64px); line-height: 1.02; letter-spacing: -0.03em; text-wrap: balance; }
header p { max-width: 52ch; margin: 16px 0 clamp(32px, 6vw, 64px); color: var(--doux); }
.grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: clamp(28px, 4vw, 48px) clamp(16px, 2.5vw, 32px); margin: 0; padding: 0; list-style: none; }
.carte h2 { margin: 12px 0 0; font-size: 20px; line-height: 1.2; }
.carte p { margin: 4px 0 0; color: var(--doux); }
.carte img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 8px; background: var(--filet); }
.carte ul { display: flex; flex-wrap: wrap; gap: 0 16px; margin: 4px 0 0; padding: 0; list-style: none; }
.carte li a { display: inline-block; padding: 8px 0; font-size: 14px; }
a { color: inherit; text-underline-offset: 0.2em; }
.carte-lien { display: block; text-decoration: none; }
@media (hover: hover) and (pointer: fine) { .carte-lien:hover h2 { text-decoration: underline; } }
a:focus-visible { outline: 2px solid currentColor; outline-offset: 4px; border-radius: 4px; }
</style>
</head>
<body>
<header>
<h1>Sites de démonstration</h1>
<p>${description} Le HTML se lit partout ; avec WebGPU, les photos et les titres prennent leur matière.</p>
</header>
<main id="contenu">
<ul class="grille">
${cartes}
</ul>
</main>
</body>
</html>
`;
}
