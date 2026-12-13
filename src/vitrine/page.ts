/**
 * Vitrine — monter une boutique dans un conteneur `.vitrine` : jetons (CSS), polices, rendu du plan, comportements.
 * Sert aux pages de démonstration (`<div class="vitrine" data-vitrine="maison">`), à l'aperçu de l'éditeur et à l'export.
 */
import "./vitrine.css";
import "./marchand.css";
import { poserMatiereBoutique, retirerMatiereBoutique } from "./matiere.ts";
import { chargerPolices } from "../presse/systeme.ts";
import { cssJetons, systemeDe, type Jetons } from "./jetons.ts";
import { PRODUITS } from "./donnees.ts";
import { armerCollection, armerFiche, selectionCollection } from "./marchand-collection.ts";
import { contexte, htmlPage, rendreSection } from "./rendu.ts";
import { armer, devisePreferee, lireRecents, type Armement, type OptionsArmer } from "./armer.ts";
import type { Contexte, DocumentVitrine, Plan, Section } from "./types.ts";

export interface Montage {
  racine: HTMLElement;
  ctx: Contexte;
  armement: Armement;
  /** Remplace une section (même id) par son nouveau rendu, et la réarme. */
  majSection(s: Section, plan: Plan): void;
  /** Rend toute la page (ordre changé, section ajoutée ou retirée). */
  majPlan(plan: Plan): void;
  majJetons(j: Jetons): void;
  detruire(): void;
}

/** Le `<style>` des jetons, propre à la racine (`[data-v-racine="…"]`), posé dans le `<head>`. */
function poserJetons(racine: HTMLElement, j: Jetons) {
  const id = (racine.dataset.vRacine ??= Math.random().toString(36).slice(2, 8));
  let st = document.head.querySelector<HTMLStyleElement>(`style[data-v-jetons="${id}"]`);
  if (!st) {
    st = document.createElement("style");
    st.dataset.vJetons = id;
    document.head.append(st);
  }
  st.textContent = cssJetons(j, `.vitrine[data-v-racine="${id}"]`);
  racine.dataset.vBouton = j.bouton;
  void chargerPolices(systemeDe(j).systeme);
}

/** Indique si le conteneur porte déjà une page multipage pré-rendue côté build/serveur. */
export function estPrerendu(racine: HTMLElement): boolean {
  return Boolean(racine.dataset.vPage && racine.querySelector("main"));
}

export function monter(
  racine: HTMLElement,
  doc: DocumentVitrine,
  o: OptionsArmer & { edition?: boolean; prerendu?: boolean; ctx?: Partial<Contexte> } = {},
): Montage {
  const prerendu = o.prerendu ?? estPrerendu(racine);
  racine.classList.add("vitrine");
  poserJetons(racine, doc.jetons);
  let jetons = doc.jetons;
  const matiere = () => poserMatiereBoutique(racine, jetons);
  const catalogue = doc.catalogue ?? PRODUITS;
  const ids = doc.catalogue ? new Set(doc.catalogue.map(p => p.id)) : undefined;
  const ctx = contexte(doc.plan, { catalogue: doc.catalogue, edition: !!o.edition, recents: o.edition ? [] : lireRecents(ids), devise: o.edition ? "EUR" : devisePreferee(), ...o.ctx });
  // Lot 11c : sur une page déjà rendue statiquement, on n'écrase pas le DOM existant.
  if (!prerendu) {
    racine.innerHTML = htmlPage(doc.plan, ctx);
  }
  const armement = armer(racine, ctx, o);
  let libererPage: (() => void) | undefined;
  if (prerendu) {
    const main = racine.querySelector<HTMLElement>("main");
    const typePage = racine.dataset.vPage;
    const idPage = racine.dataset.vId ?? "";
    if (main && typePage === "collection" && main.querySelector("[data-vm-facettes]")) {
      armerCollection(main, selectionCollection(catalogue, idPage), {});
    } else if (main && typePage === "produit" && main.querySelector("[data-vm-zoom]")) {
      const p = catalogue.find((x) => x.id === idPage);
      if (p) libererPage = armerFiche(main, p);
    }
  }
  racine.addEventListener("vitrine:vue", matiere);
  matiere();
  return {
    racine,
    ctx,
    armement,
    majSection(s, plan) {
      ctx.plan = plan;
      const ancien = racine.querySelector<HTMLElement>(`[data-v-section="${CSS.escape(s.id)}"]`);
      if (!ancien) return this.majPlan(plan);
      armement.desarmerSection(s.id);
      const neuf = rendreSection(s, ctx);
      ancien.replaceWith(neuf);
      armement.armerSection(neuf);
      matiere();
    },
    majPlan(plan) {
      ctx.plan = plan;
      ctx.marque = plan.marque;
      for (const el of racine.querySelectorAll<HTMLElement>("[data-v-section]")) armement.desarmerSection(el.dataset.vSection!);
      const garde = [...racine.querySelectorAll(":scope > .v-panneau, :scope > .v-rapide, :scope > [role=status]")];
      racine.innerHTML = htmlPage(plan, ctx);
      racine.removeAttribute("data-vm-active");
      racine.append(...garde);
      for (const el of racine.querySelectorAll<HTMLElement>("[data-v-section]")) armement.armerSection(el);
      matiere();
    },
    majJetons(j) {
      jetons = j;
      poserJetons(racine, j);
      matiere();
    },
    detruire() {
      libererPage?.();
      retirerMatiereBoutique(racine);
      racine.removeEventListener("vitrine:vue", matiere);
      racine.removeAttribute("data-vm-active");
      armement.detruire();
      document.head.querySelector(`style[data-v-jetons="${racine.dataset.vRacine}"]`)?.remove();
      if (!prerendu) racine.replaceChildren();
    },
  };
}

/** Hydrate une page multipage déjà rendue sans reconstruire son HTML ni déplacer le focus. */
export function hydrater(
  racine: HTMLElement,
  doc: DocumentVitrine,
  o: OptionsArmer & { ctx?: Partial<Contexte> } = {},
): Montage {
  return monter(racine, doc, { ...o, prerendu: true });
}
