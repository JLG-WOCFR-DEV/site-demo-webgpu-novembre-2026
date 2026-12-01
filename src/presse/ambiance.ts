import type { Contraintes } from "./variations.ts";

type Recette = { graine: number; style: Contraintes; look: string; douceur: string; transition: string; mouvement: string };
const AMBIANCES: Readonly<Record<string, Recette>> = {
  "luxe-verre": { graine: 714, style: { teinte: 66, titres: ["cormorant"], textes: ["archivo"] }, look: "neutre", douceur: "subtil", transition: "fondu", mouvement: "sobre" },
  organique: { graine: 408, style: { teinte: 150, titres: ["archivo"], textes: ["archivo"] }, look: "argentique", douceur: "expressif", transition: "buvard", mouvement: "normal" },
  editorial: { graine: 593, style: { teinte: 42, titres: ["bodoni"], textes: ["archivo"] }, look: "papier", douceur: "subtil", transition: "composition", mouvement: "sobre" },
  studio: { graine: 971, style: { teinte: 285, titres: ["archivo"], textes: ["plex"] }, look: "neutre", douceur: "subtil", transition: "fondu", mouvement: "normal" },
};

/** Recettes de page. Les attributs et systèmes explicites de l'auteur ont priorité. */
export function initAmbiance(racine: HTMLElement = document.documentElement) {
  const nom = racine.getAttribute("data-presse-ambiance");
  const recette = nom && Object.hasOwn(AMBIANCES, nom) ? AMBIANCES[nom] : undefined;
  if (!nom || !recette) return;
  const attributs = {
    "data-presse-look": recette.look,
    "data-douceur": recette.douceur,
    "data-presse-transition": recette.transition,
    "data-presse-motion": recette.mouvement,
  };
  for (const [attribut, valeur] of Object.entries(attributs)) {
    if (!racine.hasAttribute(attribut)) racine.setAttribute(attribut, valeur);
  }

  if (!racine.hasAttribute("data-systeme") && !new URLSearchParams(location.search).has("systeme")) {
    void Promise.all([import("./variations.ts"), import("./systeme.ts")]).then(([v, s]) => {
      if (!racine.isConnected || racine.getAttribute("data-presse-ambiance") !== nom) return;
      const systeme = v.genererSysteme(recette.graine, { ...recette.style, sombre: false, looks: [recette.look] });
      const style = document.createElement("style");
      style.textContent = `@layer presse-ambiance { ${v.css(systeme, { racine: "html[data-presse-ambiance]:not([data-systeme-actif])", commentaires: false })} }`;
      document.head.prepend(style);
      return s.chargerPolices(systeme);
    }).catch(() => undefined);
  }

  if (nom !== "luxe-verre" && nom !== "organique") return;
  for (const el of racine.querySelectorAll("[data-verre-groupe], [data-verre]:not([data-verre-groupe] [data-verre])")) {
    if (!el.hasAttribute("data-verre-moteur")) el.setAttribute("data-verre-moteur", "optique");
    if (!el.hasAttribute("data-verre-encre")) el.setAttribute("data-verre-encre", "auto");
  }
}
