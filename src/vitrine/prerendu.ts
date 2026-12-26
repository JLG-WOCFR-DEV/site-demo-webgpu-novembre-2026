/**
 * Vitrine — les pages de démonstration, écrites à la construction (vite.config.ts) : `<div data-vitrine="maison">` reçoit
 * le HTML que `demo.ts` y poserait, et ses jetons dans le `<head>`. La boutique se voit avant son script, qui n'a plus
 * qu'à armer ses commandes. Pur : ni DOM, ni module virtuel de Vite.
 *
 * Sans JavaScript, un `<noscript>` ajoute les vues que le script construit au clic : les collections et les fiches, visées
 * par les mêmes ancres (`#collection-…`, `#apercu-…`).
 */
import { parse } from "node-html-parser";
import { variables } from "../presse/variations.ts";
import { COLLECTIONS, PRODUITS } from "./donnees.ts";
import { cssJetons, systemeDe } from "./jetons.ts";
import { htmlCollection, htmlFiche, selectionCollection } from "./marchand-collection.ts";
import { documentDe } from "./modele.ts";
import { prereglage } from "./prereglages.ts";
import { contexte, htmlPage } from "./rendu.ts";
import { CSS_ENTETE_AVANT_SCRIPT, CSS_SANS_SCRIPT } from "./sans-script.ts";
import type { Contexte } from "./types.ts";

const CSS_VUES = `@media (scripting: none) {
  .v-pages, .vm-vue { display: none; }
  /* Sous l'en-tête collant, qui n'existe que sur un grand écran. */
  @media (min-width: 1024px) { .vm-vue, .vm-vue .v-ancre { scroll-margin-top: 130px; } }
  .vm-vue:is(:target, :has(:target)) { display: block; }
  .vitrine:has(.vm-vue :target, .vm-vue:target) .v-contenu > :not(noscript) { display: none; }
}`;

/** Ce que ces vues n'ont pas : commandes sans effet, seconde photo du survol, suggestions (les collections y suffisent). */
const SANS_EFFET = "button, form [type=submit], .v-achat-message, dialog, .vm-outils, .vm-actifs, .vm-compte, .vm-vues, .vm-photo [hidden], .vm-associes, .vm-achat-collant, .v-carte .v-pastilles, .v-carte-img--2";
/** Ces trois-là ont les mêmes pièces, dans un autre ordre : une seule vue répond à leurs ancres. */
const TOUTES = ["nouveautes", "meilleures-ventes"];

function vuesSansScript(ctx: Contexte): string {
  // Une page qui a une adresse d'accueil est une vraie page : la photo y est un lien, l'achat dit qu'il demande JavaScript.
  const c: Contexte = { ...ctx, lienAccueil: () => "#haut" };
  const ancre = (id: string) => c.lienCollection(id).slice(1);
  const vue = (id: string, html: string, autres: readonly string[] = []) => {
    const v = parse(`<article class="v-conteneur vm-page vm-vue" id="${id}">${autres.map((a) => `<span class="v-ancre" id="${a}"></span>`).join("")}${html}</article>`);
    for (const el of v.querySelectorAll(SANS_EFFET)) {
      const parent = el.parentNode;
      (parent?.rawTagName?.toLowerCase() === "picture" ? parent : el).remove();
    }
    // Une photo cachée se chargerait quand même : elle attend que sa vue s'ouvre.
    for (const im of v.querySelectorAll("img[fetchpriority]")) {
      im.removeAttribute("fetchpriority");
      im.setAttribute("loading", "lazy");
    }
    return v.toString();
  };
  return [
    ...COLLECTIONS.filter((col) => !TOUTES.includes(col.id)).map((col) => vue(ancre(col.id), htmlCollection(c, selectionCollection(PRODUITS, col.id), col.id), col.id === "tout" ? TOUTES.map(ancre) : [])),
    ...PRODUITS.map((p) => vue(c.lienProduit(p).slice(1), htmlFiche(c, p, PRODUITS))),
  ].join("\n");
}

/** Remplit le conteneur `data-vitrine` d'une page ; une autre page revient telle quelle. */
export function remplirVitrine(html: string): string {
  return html.replace(/(<div\b[^>]*\bdata-vitrine="([\w-]+)")([^>]*>)[\s\S]*(<\/div>\s*<\/body>)/, (tout, debut: string, id: string, suite: string, fin: string) => {
    const p = prereglage(id);
    if (!p) return tout;
    const doc = documentDe(p.plan, p.jetons, p.id);
    const ctx = contexte(doc.plan);
    const page = htmlPage(doc.plan, ctx).replace("</main>", () => `<noscript>${vuesSansScript(ctx)}</noscript></main>`);
    return `${debut} data-v-bouton="${doc.jetons.bouton}"${suite}\n${page}\n${fin}`;
  }).replace(/<\/head>/, (tete) => {
    const p = prereglage(/<div\b[^>]*\bdata-vitrine="([\w-]+)"/.exec(html)?.[1] ?? "");
    if (!p) return tete;
    return `<style>\n${cssJetons(p.jetons, ".vitrine")}\n${CSS_ENTETE_AVANT_SCRIPT}\nbody { background: ${variables(systemeDe(p.jetons).systeme)["--presse-papier"]}; }\n${CSS_SANS_SCRIPT}\n${CSS_VUES}\n</style>\n  ${tete}`;
  });
}
