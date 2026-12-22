/**
 * Studio — le panneau « Composition » de la page d'effet : la paire photo + titre réglable et partageable, et les quatre
 * exemples 16 à 19. Les calculs sont dans `composition.ts` (purs, testés) ; ici, le panneau, son aperçu et ses gestes.
 *
 * L'aperçu est rendu par la même fonction que l'export (`htmlCompositionPartagee`). Le délai d'entrée du titre n'a pas de
 * réglage ici : c'est la piste « titre » du panneau Séquence, qui le joue.
 */
import { courbeCss } from "../registre/mouvement/courbes.ts";
import {
  diagnostiquerComposition,
  EXEMPLES_COMPOSITION_16_19,
  evaluerExemple16_19,
  htmlCompositionPartagee,
  htmlExemple16_19,
  modifierParametreComposition,
  reinitialiserGroupeComposition,
  type CauseRepliComposition,
  type EtatCompositionPartagee,
  type ModeVueComposition,
} from "./composition.ts";
import { ic } from "./icones.ts";
import type { SequenceTroisPistes } from "./intentions.ts";

const MODES: readonly (readonly [ModeVueComposition, string])[] = [["original", "Original"], ["effet-seul", "Effet seul"], ["composition", "Composition"]];

const curseur = (champ: string, libelle: string, min: number, max: number, pas: number) =>
  `<label class="st-comp-curseur"><span>${libelle}</span><input type="range" data-comp-champ="${champ}" min="${min}" max="${max}" step="${pas}" /><output></output></label>`;
const raz = (attribut: string, libelle: string) => `<button type="button" class="st-bouton" ${attribut} aria-label="${libelle}" title="${libelle}">${ic("reinitialiser", 14)}</button>`;

export function htmlPanneauComposition(): string {
  return `<details class="st-composition">
    <summary>Composition · Photo et titre</summary>
    <div class="st-comp-apercu" data-comp-apercu></div>
    <div class="st-comp-modes" role="group" aria-label="Comparer">
      ${MODES.map(([id, nom]) => `<button type="button" data-comp-mode="${id}" aria-pressed="false">${nom}</button>`).join("")}
    </div>
    <fieldset class="st-comp-groupe">
      <legend>Photo</legend>${raz('data-comp-raz="photo"', "Réinitialiser la photo")}
      ${curseur("photo.lumiere", "Lumière", 0, 1, 0.05)}
      ${curseur("photo.contraste", "Contraste", 0.5, 1.5, 0.05)}
    </fieldset>
    <fieldset class="st-comp-groupe">
      <legend>Titre</legend>${raz('data-comp-raz="titre"', "Réinitialiser le titre")}
      ${curseur("titre.taillePx", "Taille", 24, 72, 2)}
      ${curseur("titre.approcheEm", "Approche", -0.04, 0.12, 0.005)}
    </fieldset>
    <p class="st-comp-diag" data-comp-diag></p>
    <div class="st-seq-actions">
      <button type="button" class="st-bouton" data-comp-copier aria-label="Copier le lien de composition" title="Copier le lien de composition">${ic("lien", 16)}</button>
    </div>
    <fieldset class="st-comp-groupe">
      <legend>Exemples</legend>${raz("data-ex16-raz", "Réinitialiser l’exemple")}
      <label class="st-comp-choix"><span>Exemple</span><select data-ex16-id>${EXEMPLES_COMPOSITION_16_19.map((x) => `<option value="${x.id}">${x.titre}</option>`).join("")}</select></label>
      <div class="st-comp-apercu" data-ex16-apercu></div>
      <div data-ex16-reglage></div>
      <label class="st-comp-case"><input type="checkbox" data-ex16-repli /> Montrer le repli</label>
      <p class="st-comp-diag" data-ex16-res aria-live="polite"></p>
    </fieldset>
  </details>`;
}

/** La cause de repli de cet appareil : dite à l'écran, jamais inscrite dans le lien (elle ne regarde pas son lecteur). */
function repliLocal(): CauseRepliComposition {
  if (!navigator.gpu) return "sans-webgpu";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return "mouvement-reduit";
  return matchMedia("(forced-colors: active)").matches ? "couleurs-forcees" : "aucun";
}

/** Joue les trois pistes sur la figure de l'aperçu ; `immediat` (clavier, mouvement réduit) montre l'état final. */
export function jouerSequence(apercu: HTMLElement, sequence: SequenceTroisPistes, immediat: boolean): void {
  for (const piste of sequence.pistes) {
    const el = apercu.querySelector<HTMLElement>(`[data-comp-piste="${piste.id}"]`);
    if (!el) continue;
    for (const a of el.getAnimations()) a.cancel();
    if (immediat) continue;
    const depart = piste.id === "photo" ? "scale(1.04)" : "translateY(12px)";
    el.animate([{ opacity: 0, transform: depart }, { opacity: 1, transform: "none" }], { delay: piste.debutMs, duration: piste.dureeMs, easing: courbeCss(piste.courbe) ?? "linear", fill: "backwards" });
  }
}

export interface OptionsPanneauComposition {
  initiale: EtatCompositionPartagee;
  /** Appelé après chaque changement : l'aperçu de la séquence montre la même composition. */
  surChangement(html: string): void;
  copierLien(etat: EtatCompositionPartagee): void;
  dire(message: string): void;
}

export function armerPanneauComposition(panneau: HTMLElement, o: OptionsPanneauComposition): void {
  const q = <T extends HTMLElement = HTMLElement>(s: string) => panneau.querySelector<T>(s)!;
  let etat = o.initiale;
  const local = repliLocal();
  const apercu = q("[data-comp-apercu]");
  const curseurs = [...panneau.querySelectorAll<HTMLInputElement>("[data-comp-champ]")];
  const cleDe = (c: HTMLInputElement) => c.dataset.compChamp!.split(".") as ["photo" | "titre", string];
  const UNITES: Record<string, string> = { taillePx: " px", approcheEm: " em" };

  const dessiner = () => {
    for (const b of panneau.querySelectorAll<HTMLElement>("[data-comp-mode]")) if (b.matches("button")) b.setAttribute("aria-pressed", String(b.dataset.compMode === etat.mode));
    for (const c of curseurs) {
      const [groupe, cle] = cleDe(c);
      c.value = String((etat[groupe] as unknown as Record<string, number>)[cle]);
      c.nextElementSibling!.textContent = `${Number(c.value).toLocaleString("fr")}${UNITES[cle] ?? ""}`;
      // Un réglage sans effet dans la vue choisie ne se laisse pas tourner dans le vide.
      c.disabled = etat.mode === "original" || (etat.mode === "effet-seul" && groupe === "titre");
    }
    const html = htmlCompositionPartagee(etat);
    apercu.innerHTML = html;
    const cause = etat.causeRepli === "aucun" ? local : etat.causeRepli;
    q("[data-comp-diag]").textContent = cause === "aucun" ? "" : diagnostiquerComposition({ ...etat, causeRepli: cause }).libelleRepli;
    o.surChangement(html);
  };

  panneau.addEventListener("click", (ev) => {
    const t = ev.target as Element;
    const mode = t.closest<HTMLElement>("button[data-comp-mode]");
    const groupe = t.closest<HTMLElement>("[data-comp-raz]")?.dataset.compRaz as "photo" | "titre" | undefined;
    if (mode) etat = { ...etat, mode: mode.dataset.compMode as ModeVueComposition };
    else if (groupe) {
      etat = reinitialiserGroupeComposition(etat, groupe);
      o.dire(groupe === "photo" ? "Photo réinitialisée." : "Titre réinitialisé.");
    } else if (t.closest("[data-comp-copier]")) return o.copierLien(etat);
    else return;
    dessiner();
  });
  for (const c of curseurs) c.addEventListener("input", () => {
    const [groupe, cle] = cleDe(c);
    etat = modifierParametreComposition(etat, groupe, cle as never, Number(c.value) as never);
    dessiner();
  });
  dessiner();

  /* ── Exemples 16 à 19 ── */
  const choix = q<HTMLSelectElement>("[data-ex16-id]");
  const repli = q<HTMLInputElement>("[data-ex16-repli]");
  const reglage = q("[data-ex16-reglage]");
  const spec = () => EXEMPLES_COMPOSITION_16_19.find((x) => x.id === choix.value)!;
  const lireValeur = () => {
    const champ = reglage.querySelector<HTMLInputElement | HTMLSelectElement>("[data-ex16-valeur]")!;
    return champ instanceof HTMLSelectElement ? champ.value : Number(champ.value);
  };
  const montrer = () => {
    const valeur = lireValeur();
    q("[data-ex16-apercu]").innerHTML = htmlExemple16_19(spec().id, valeur, { repli: repli.checked });
    q("[data-ex16-res]").textContent = `${evaluerExemple16_19(spec().id, valeur, { repli: repli.checked }).resume}${repli.checked ? `. ${spec().libelleRepli}.` : ""}`;
    const sortie = reglage.querySelector("output");
    if (sortie) sortie.textContent = valeur.toLocaleString("fr");
  };
  const poserReglage = () => {
    const s = spec();
    const r = s.reglage;
    reglage.innerHTML = "choix" in r
      ? `<label class="st-comp-choix"><span>${s.nomReglage}</span><select data-ex16-valeur>${r.choix.map((c) => `<option${c === s.valeurDefaut ? " selected" : ""}>${c}</option>`).join("")}</select></label>`
      : `<label class="st-comp-curseur"><span>${s.nomReglage}</span><input type="range" data-ex16-valeur min="${r.min}" max="${r.max}" step="${r.pas}" value="${s.valeurDefaut}" /><output></output></label>`;
    montrer();
  };
  choix.addEventListener("change", poserReglage);
  repli.addEventListener("change", montrer);
  reglage.addEventListener("input", montrer);
  q("[data-ex16-raz]").addEventListener("click", () => {
    repli.checked = false;
    poserReglage();
    o.dire("Exemple réinitialisé.");
  });
  poserReglage();
}
