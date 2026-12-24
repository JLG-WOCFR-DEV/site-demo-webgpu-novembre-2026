import type { Jetons } from "./jetons.ts";

const poses = new WeakMap<HTMLElement, Map<Element, Map<string, string>>>();

/** La matière est un habillage du plan, remis à jour si une section est remplacée. */
export function poserMatiereBoutique(racine: HTMLElement, jetons: Jetons) {
  let marques = poses.get(racine);
  if (!marques) {
    marques = new Map();
    poses.set(racine, marques);
  }
  for (const [el, attributs] of marques) {
    for (const [attribut, valeur] of attributs) if (el.getAttribute(attribut) === valeur) el.removeAttribute(attribut);
  }
  marques.clear();
  racine.dataset.vMatiere = jetons.matiere;
  galerieMatiere(racine, jetons.matiere);

  const poser = (selecteur: string, attributs: Record<string, string>, limite = Infinity) => {
    const els = [...racine.querySelectorAll(selecteur)].slice(0, limite);
    for (const el of els) {
      for (const [attribut, valeur] of Object.entries(attributs)) {
        if (el.hasAttribute(attribut)) continue;
        el.setAttribute(attribut, valeur);
        let valeurs = marques.get(el);
        if (!valeurs) marques.set(el, valeurs = new Map());
        valeurs.set(attribut, valeur);
      }
    }
  };

  if (jetons.matiere === "luxe-verre") {
    // Pas d'encre automatique : ces éléments ont leurs couleurs, et son voile sombre viendrait sous leur texte foncé.
    poser(".v-entete, .v-achat-collant", { "data-verre": "", "data-verre-moteur": "optique" });
    poser(".v-hero .v-btn", { "data-verre": "teinte", "data-verre-moteur": "optique" }, 1);
    void import("../presse/verre.ts").then((m) => { if (racine.isConnected) m.assurerVerre(); });
  } else if (jetons.matiere === "organique") {
    poser(".v-badge--promo", { "data-metal-badge": "cuivre" }, 4);
    if (racine.querySelector("[data-metal-badge]")) void import("../presse/metal.ts").then((m) => { if (racine.isConnected) m.initMetal(racine); });
  } else if (jetons.matiere === "editorial") {
    poser(".v-annonce", { "data-dechirure": "bas", "data-dechirure-amplitude": "5" }, 1);
    if (racine.querySelector("[data-dechirure]")) void import("../presse/dechirure.ts").then((m) => { if (racine.isConnected) m.initDechirure(racine); });
  }
}

type Galerie = { mode: Jetons["matiere"]; el: HTMLElement; nettoyer(): void };
const galeries = new WeakMap<HTMLElement, Galerie>();

function galerieMatiere(racine: HTMLElement, mode: Jetons["matiere"]) {
  const ancienne = galeries.get(racine);
  if (ancienne?.mode === mode && racine.contains(ancienne.el)) return;
  ancienne?.nettoyer();
  galeries.delete(racine);
  if (mode !== "luxe-verre" && mode !== "studio") return;
  const cartes = [...racine.querySelectorAll<HTMLElement>(".v-carte")].slice(0, 5);
  const ancre = racine.querySelector(".v-contenu > :is([data-v-type='collection'], [data-v-type='lookbook'])");
  if (cartes.length < 3 || !ancre) return;

  const details = document.createElement("details");
  details.className = "v-galerie-matiere";
  const resume = document.createElement("summary");
  resume.textContent = mode === "luxe-verre" ? "Parcourir le lookbook" : "Voir le ruban de la collection";
  const galerie = mode === "luxe-verre" ? document.createElement("ul") : document.createElement("div");
  galerie.setAttribute("aria-label", "Photos de la collection");
  if (mode === "luxe-verre") {
    galerie.dataset.couloir = "";
    galerie.dataset.couloirPresets = "lookbook";
    galerie.dataset.couloirPilotage = "glisser";
    galerie.dataset.couloirOuvre = "non";
  } else {
    galerie.dataset.ruban = "accordeon";
    galerie.dataset.rubanHauteur = "230";
  }
  for (const carte of cartes) {
    const photo = carte.querySelector<HTMLImageElement>(".v-carte-img");
    const lien = carte.querySelector<HTMLAnchorElement>(".v-carte-lien");
    if (!photo || !lien) continue;
    const img = photo.cloneNode(true) as HTMLImageElement;
    img.loading = "lazy";
    img.alt = lien.textContent?.trim() ?? photo.alt;
    img.className = "";
    if (mode === "studio") galerie.append(img);
    else {
      const item = document.createElement("li");
      const a = lien.cloneNode(false) as HTMLAnchorElement;
      a.append(img);
      item.append(a);
      galerie.append(item);
    }
  }
  details.append(resume, galerie);
  ancre.after(details);
  let stop: (() => void) | undefined;
  details.addEventListener("toggle", () => {
    if (!details.open) return;
    if (mode === "luxe-verre") {
      void import("../presse/couloir.ts").then((m) => {
        if (!details.isConnected) return;
        const controle = m.initCouloir(details).get(galerie);
        stop = () => controle?.detruire();
      });
    } else {
      void import("../presse/ruban.ts").then((m) => {
        if (!details.isConnected) return;
        const controle = m.ruban(galerie);
        stop = () => controle.detruire();
      });
    }
  }, { once: true });
  galeries.set(racine, { mode, el: details, nettoyer: () => { stop?.(); details.remove(); } });
}

export function retirerMatiereBoutique(racine: HTMLElement) {
  galeries.get(racine)?.nettoyer();
  galeries.delete(racine);
}
