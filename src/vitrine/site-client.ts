/**
 * Vitrine — le script d'un site exporté (`scripts/boutique.js`, Lot 23b). Le HTML est déjà complet : il ne fait qu'armer
 * ses commandes. Les données de la boutique sont un module à côté (`donnees.js`), partagé et mis en cache entre les pages.
 * Si quoi que ce soit échoue, la page le dit (`data-v-inerte`) : les commandes sans effet s'effacent, les liens restent.
 */
import { hydraterBoutique, type DonneesBoutique } from "./hydratation.ts";

// Une variable, et non `new URL("…", import.meta.url)` : Vite prendrait l'adresse pour un fichier à embarquer.
const ICI = import.meta.url;
const racine = document.querySelector<HTMLElement>(".vitrine[data-v-page]");
if (racine) {
  try {
    const { default: donnees } = (await import(/* @vite-ignore */ new URL("donnees.js", ICI).href)) as { default: DonneesBoutique };
    hydraterBoutique(racine, donnees, new URL("../", ICI).href);
  } catch (err) {
    document.documentElement.dataset.vInerte = "";
    console.error("Boutique : les commandes n'ont pas pu être activées.", err);
  }
}
