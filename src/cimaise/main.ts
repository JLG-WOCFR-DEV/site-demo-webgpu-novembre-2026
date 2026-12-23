/**
 * Cimaise — page de démo du module cimaise (cimaise.html) : quatre salles, quatre réglages du même effet. L'adresse
 * garde la salle (#figures, #paysages, #lumiere, #modernes). Sans JavaScript, les salles se suivent.
 */
import "@fontsource-variable/bodoni-moda/opsz.css";
import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { mountPagesNav } from "../pages-nav.ts";
import { initCimaise } from "../presse/cimaise.ts";

const salles = [...document.querySelectorAll<HTMLElement>(".salle")];
const liens = [...document.querySelectorAll<HTMLAnchorElement>("[data-salle]")];

function entrer() {
  const id = salles.find((s) => `#${s.id}` === location.hash)?.id ?? salles[0]!.id;
  for (const s of salles) s.hidden = s.id !== id;
  for (const l of liens) {
    if (l.dataset.salle === id) l.setAttribute("aria-current", "true");
    else l.removeAttribute("aria-current");
  }
  document.documentElement.dataset.salle = id;
  scrollTo(0, 0);
}
document.documentElement.classList.add("en-salle");
entrer();
/** Lu par tools/essai-cimaise.mjs. */
Object.assign(window, { __cimaises: new Map([...initCimaise()].map(([el, c]) => [el.id, c])) });
mountPagesNav();
addEventListener("hashchange", entrer);
