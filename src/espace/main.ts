/**
 * Espace — page de démo du module espace (espace.html) : une seule liste de peintures, trois façons de la parcourir.
 * L'adresse garde la vue (#flaner, #regarder, #annees) ; chaque vue n'est qu'un jeu d'attributs `data-espace`.
 */
import "@fontsource-variable/bodoni-moda/opsz.css";
import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { mountPagesNav } from "../pages-nav.ts";
import { armerEspace } from "../presse/espace.ts";

const champ = document.querySelector<HTMLElement>("#champ")!;
const consigne = document.querySelector<HTMLElement>("#indice .consigne")!;
const liens = [...document.querySelectorAll<HTMLAnchorElement>("[data-vue]")];
const doigt = matchMedia("(pointer: coarse)").matches;

const VUES = {
  flaner: {
    attributs: { espace: "libre" },
    consigne: doigt ? "Glissez pour vous déplacer, pincez pour avancer." : "Glissez pour vous déplacer, molette pour avancer.",
  },
  regarder: {
    attributs: { espace: "libre", espaceOuvre: "fiche" },
    consigne: doigt ? "Touchez une peinture pour la voir de près." : "Cliquez une peinture pour la voir de près.",
  },
  annees: {
    attributs: { espace: "annees", espaceOuvre: "fiche", espaceProfondeur: "16" },
    consigne: doigt ? "Glissez vers le haut pour avancer dans le temps." : "Molette vers le bas pour avancer dans le temps, vers le haut pour reculer.",
  },
} as const;
type Vue = keyof typeof VUES;

const vueDe = (hash: string): Vue => (hash.slice(1) in VUES ? (hash.slice(1) as Vue) : "flaner");

function poser(vue: Vue) {
  for (const k of ["espaceOuvre", "espaceProfondeur"]) delete champ.dataset[k];
  Object.assign(champ.dataset, VUES[vue].attributs);
  document.documentElement.dataset.vue = vue;
  consigne.textContent = VUES[vue].consigne;
  for (const l of liens) {
    if (l.dataset.vue === vue) l.setAttribute("aria-current", "true");
    else l.removeAttribute("aria-current");
  }
}

poser(vueDe(location.hash));
const espace = armerEspace(champ);
/** Lu par tools/essai-espace.mjs. */
Object.assign(window, { __espace: espace });
mountPagesNav();

addEventListener("hashchange", () => {
  // La vue change sous un fondu : les peintures ne sont pas à la même place.
  champ.classList.add("espace-fondu");
  poser(vueDe(location.hash));
  espace?.regler();
  setTimeout(() => champ.classList.remove("espace-fondu"), 60);
});
