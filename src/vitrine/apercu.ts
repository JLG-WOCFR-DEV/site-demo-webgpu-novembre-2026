/**
 * Vitrine — l'aperçu de l'éditeur (vitrine-apercu.html, dans une iframe de même origine). L'éditeur l'appelle
 * directement (`iframe.contentWindow.vitrineApercu`) ; l'aperçu lui dit quelle section on a touchée (postMessage).
 * Mode édition : pas de pop-up automatique, pas de lecture automatique, vus récemment simulés.
 */
import { definition } from "./bibliotheque.ts";
import { icone } from "./icones.ts";
import { monter, type Montage } from "./page.ts";
import type { DocumentVitrine, Plan, Section } from "./types.ts";
import type { Jetons } from "./jetons.ts";

const racine = document.querySelector<HTMLElement>("#apercu")!;
let m: Montage | null = null;
let selection = "";
let planCourant: Plan | null = null;
let deplacement = "";
let cadreGlissement = 0;
let pointeurGlissement: { x: number; y: number } | null = null;

function marquer() {
  for (const el of racine.querySelectorAll<HTMLElement>("[data-v-section]")) {
    const id = el.dataset.vSection!;
    const actif = id === selection;
    el.toggleAttribute("data-v-selection", actif);
    if (!actif) {
      el.querySelector(":scope > .v-edition-outils")?.remove();
      continue;
    }
    const section = planCourant?.sections.find((s) => s.id === id);
    if (!section || el.querySelector(":scope > .v-edition-outils")) continue;
    const titre = [...el.querySelectorAll<HTMLElement>("h1,h2")].find((t) => t.textContent?.trim() === section.reglages.titre);
    const outils = document.createElement("div");
    outils.className = "v-edition-outils";
    if (titre) {
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.innerHTML = icone("texte", 16);
      bouton.setAttribute("aria-label", "Modifier le titre dans l’aperçu");
      bouton.addEventListener("click", () => modifierTitre(titre, id));
      outils.append(bouton);
    }
    if (!definition(section.type)?.place) {
      const poignee = document.createElement("span");
      poignee.className = "v-edition-poignee";
      poignee.draggable = true;
      poignee.innerHTML = icone("poignee", 16);
      poignee.setAttribute("aria-hidden", "true");
      poignee.title = "Glisser la section";
      poignee.addEventListener("dragstart", (ev) => {
        deplacement = id;
        ev.dataTransfer?.setData("text/plain", id);
      });
      poignee.addEventListener("dragend", terminerGlissement);
      outils.append(poignee);
    }
    if (outils.childElementCount) el.prepend(outils);
  }
}

function modifierTitre(titre: HTMLElement, id: string) {
  if (titre.isContentEditable) return;
  const original = titre.textContent ?? "";
  titre.contentEditable = "plaintext-only";
  titre.focus();
  const controleur = new AbortController();
  const signal = controleur.signal;
  titre.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" && ev.key !== "Escape") return;
    ev.preventDefault();
    if (ev.key === "Escape") titre.textContent = original;
    titre.blur();
  }, { signal });
  titre.addEventListener("blur", () => {
    const texte = titre.textContent?.trim() ?? "";
    titre.removeAttribute("contenteditable");
    controleur.abort();
    if (!texte) titre.textContent = original;
    else if (texte !== original) parent.postMessage({ type: "vitrine:titre", id, titre: texte }, location.origin);
  }, { signal, once: true });
}

function cibleGlissement(x: number, y: number) {
  const cible = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-v-section]");
  const valide = cible?.parentElement?.id === "v-contenu" && cible.dataset.vSection !== deplacement ? cible : null;
  const precedente = racine.querySelector(".v-edition-cible");
  if (precedente !== valide) {
    precedente?.classList.remove("v-edition-cible");
    valide?.classList.add("v-edition-cible");
  }
  return valide;
}

function defilerGlissement() {
  cadreGlissement = 0;
  if (!deplacement || !pointeurGlissement) return;
  const { x, y } = pointeurGlissement;
  const zone = 80;
  const pas = y < zone ? -6 : y > innerHeight - zone ? 6 : 0;
  if (pas) {
    scrollBy({ top: pas, behavior: "instant" });
    cadreGlissement = requestAnimationFrame(defilerGlissement);
  }
  cibleGlissement(x, y);
}

function terminerGlissement() {
  deplacement = "";
  pointeurGlissement = null;
  if (cadreGlissement) cancelAnimationFrame(cadreGlissement);
  cadreGlissement = 0;
  racine.querySelector(".v-edition-cible")?.classList.remove("v-edition-cible");
}

racine.addEventListener("dragover", (ev) => {
  if (!deplacement) return;
  ev.preventDefault();
  pointeurGlissement = { x: ev.clientX, y: ev.clientY };
  if (!cadreGlissement) cadreGlissement = requestAnimationFrame(defilerGlissement);
});
document.addEventListener("dragleave", (ev) => {
  if (ev.relatedTarget || !deplacement) return;
  pointeurGlissement = null;
});
racine.addEventListener("drop", (ev) => {
  if (!deplacement) return;
  ev.preventDefault();
  const cible = cibleGlissement(ev.clientX, ev.clientY);
  if (cible) parent.postMessage({ type: "vitrine:deplacement", id: deplacement, vers: cible.dataset.vSection }, location.origin);
  terminerGlissement();
});

const api = {
  charger(doc: DocumentVitrine) {
    m?.detruire();
    planCourant = doc.plan;
    m = monter(racine, doc, { edition: true });
    marquer();
  },
  majSection(s: Section, plan: Plan) {
    planCourant = plan;
    m?.majSection(s, plan);
    marquer();
  },
  majPlan(plan: Plan) {
    planCourant = plan;
    m?.majPlan(plan);
    marquer();
  },
  majJetons(j: Jetons) {
    m?.majJetons(j);
  },
  selectionner(id: string, defiler = true) {
    selection = id;
    marquer();
    const el = racine.querySelector<HTMLElement>(`[data-v-section="${CSS.escape(id)}"]`);
    if (el && defiler) el.scrollIntoView({ block: el.offsetHeight > innerHeight ? "start" : "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  },
};
(window as unknown as { vitrineApercu: typeof api }).vitrineApercu = api;

// Un appui dans l'aperçu choisit la section dans l'éditeur (le clic garde son effet : menus, carrousels…).
racine.addEventListener("pointerdown", (ev) => {
  const s = (ev.target as Element).closest<HTMLElement>("[data-v-section]");
  if (!s) return;
  selection = s.dataset.vSection!;
  marquer();
  parent.postMessage({ type: "vitrine:selection", id: selection }, location.origin);
});
// Les liens internes (#collection-…) ne font rien d'autre dans l'aperçu.
racine.addEventListener("click", (ev) => {
  const a = (ev.target as Element).closest<HTMLAnchorElement>("a[href^='#']");
  if (a && !a.dataset.vApercu) ev.preventDefault();
});
parent.postMessage({ type: "vitrine:pret" }, location.origin);
