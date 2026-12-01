import type { Plugin } from "vite";

/**
 * Préchargement des pages liées (feuille de route, lot 4a) : des règles de spéculation (`<script
 * type="speculationrules">`) qui demandent au navigateur de télécharger le HTML d'une page du site quand un lien vers
 * elle est survolé, avant le clic. Essai : désactivé par défaut, activé au build par `PRESSE_PRECHARGER=survol` (ou
 * `appui`) ; sans la variable, le HTML construit ne change pas d'un octet.
 *
 * - `prefetch` seulement, jamais `prerender` : une page prérendue exécuterait ses scripts, donc lancerait son moteur
 *   WebGPU, ses intros et ses notes de session, dans un onglet caché. Le préchargement ne fait que télécharger le
 *   document : rien n'y tourne avant le clic.
 * - Règles « document » : le navigateur lit les liens de la page, y compris ceux posés plus tard par un script (le menu
 *   des pages). Seuls les liens vers une page HTML de la même origine (`/*.html`, ou un dossier `/*\/`) ; jamais un
 *   lien à télécharger, ouvert ailleurs (`target`) ou marqué `rel="nofollow"`.
 * - `survol` = `moderate` (Chrome : survol de 200 ms ou appui ; 2 préchargements gardés au plus, le plus ancien sort) ;
 *   `appui` = `conservative` (au pointeur enfoncé seulement).
 * - Essais dans Chrome. Les navigateurs qui ignorent les règles gardent la navigation normale.
 */
export type ModePrechargement = "survol" | "appui";

const EMPRESSEMENT: Record<ModePrechargement, string> = { survol: "moderate", appui: "conservative" };

/** Les liens exclus : à télécharger, ouverts dans une autre fenêtre, ou que l'auteur demande de ne pas suivre. */
export const LIENS_EXCLUS = 'a[download], a[target]:not([target="_self"]), a[rel~="nofollow"]';

/** La valeur de PRESSE_PRECHARGER lue en mode ; toute autre valeur (absente, vide, « non ») : pas de préchargement. */
export function modePrechargement(valeur: string | undefined): ModePrechargement | null {
  const v = (valeur ?? "").trim().toLowerCase();
  return v === "survol" || v === "appui" ? v : null;
}

/** Le JSON des règles de spéculation pour un mode. */
export function reglesPrechargement(mode: ModePrechargement): string {
  return JSON.stringify({
    prefetch: [
      {
        source: "document",
        where: { and: [{ or: [{ href_matches: "/*.html" }, { href_matches: "/*/" }] }, { not: { selector_matches: LIENS_EXCLUS } }] },
        eagerness: EMPRESSEMENT[mode],
      },
    ],
  });
}

/** Pose les règles dans le <head> d'une page (avant </head>) ; une page qui en a déjà garde les siennes. */
export function poserPrechargement(html: string, mode: ModePrechargement): string {
  if (/<script[^>]+type=["']?speculationrules/i.test(html)) return html;
  return html.replace(/<\/head>/i, `  <script type="speculationrules">${reglesPrechargement(mode)}</script>\n  </head>`);
}

/** Greffon Vite : n'agit qu'au build, et seulement avec un mode. */
export function pressePrechargement(mode: ModePrechargement | null): Plugin {
  return {
    name: "presse-prechargement",
    apply: "build",
    transformIndexHtml: (html) => (mode ? poserPrechargement(html, mode) : html),
  };
}
