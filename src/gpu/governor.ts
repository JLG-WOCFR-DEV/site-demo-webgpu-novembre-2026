/**
 * Le gouverneur de cadence (feuille de route D2) : une seule mesure par page,
 * partagée par le moteur et tous les composants.
 *
 * Il écoute l'intervalle entre deux images (requestAnimationFrame), en déduit
 * la cadence de l'écran (60, 90, 120 Hz...) et, si la page n'arrive plus à la
 * tenir, baisse d'abord le budget décoratif puis l'échelle de rendu des canvas
 * WebGPU par paliers (x 0,85, jusqu'au plancher). Revenue confortablement sous
 * le budget, la page regagne sa netteté, palier par palier. Un changement par
 * seconde au plus, et jamais pendant que l'onglet dort.
 *
 *   renderScale()  -> facteur à appliquer au DPR plafonné (0,5 ... 1)
 *   renderDpr()    -> densité effective (min(devicePixelRatio, maxDpr()) * renderScale())
 *   <html data-presse-quality="auto|eco|standard|fixe"> ou ?presse-quality=...
 *
 * Sans boucle à lui (zéro coût au repos) : il mesure la cadence des images que
 * les composants dessinent vraiment (chaque appel à renderScale() d'une image
 * est un échantillon). Une page endormie ne mesure rien, et n'en a pas besoin.
 */

import { CLES, ecrire, lire, retirer } from "../registre/stockage.ts";
import { imageEspacee } from "./rythme.ts";

export type ModeQualite = "auto" | "eco" | "standard" | "fixe";

const MIN = 0.5;
/** Plancher en densité 1 (ou mode éco) : permet au gouverneur d'agir aussi sur les écrans DPR 1. */
const FLOOR_DPR1 = 0.65;
const DOWN = 0.85;
const UP = 1.1;

let explicitMode: ModeQualite | null = null;

function parseMode(v: string | null | undefined): ModeQualite | null {
  const s = v?.trim().toLowerCase();
  if (s === "auto" || s === "eco" || s === "standard" || s === "fixe") return s;
  return null;
}

function urlMode(): ModeQualite | null {
  if (typeof location === "undefined" || !location?.search) return null;
  try {
    return parseMode(new URLSearchParams(location.search).get("presse-quality"));
  } catch {
    return null;
  }
}

function datasetMode(): ModeQualite | null {
  if (typeof document === "undefined") return null;
  return parseMode(document.documentElement?.dataset?.presseQuality);
}

function storageMode(): ModeQualite | null {
  return parseMode(lire(CLES.qualiteRendu));
}

/** Mode de qualité actif (ordre : API, paramètre URL, attribut HTML, localStorage, "auto"). */
export function qualityMode(): ModeQualite {
  return explicitMode ?? urlMode() ?? datasetMode() ?? storageMode() ?? "auto";
}

/** Plafond de densité de pixels appliqué aux canvas WebGPU (1 en mode éco, 2 sinon). */
export function maxDpr(): number {
  return qualityMode() === "eco" ? 1 : 2;
}

/**
 * Le plancher d'échelle : sur écran Retina (DPR 2), descente jusqu'à 0,5 (densité 1) ;
 * sur écran à densité 1 (ou en mode éco), descente autorisée jusqu'à 0,65 pour garder
 * la fluidité sur les petites machines.
 */
const floor = () => {
  const d = Math.min((typeof devicePixelRatio === "number" && devicePixelRatio) || 1, maxDpr());
  return Math.min(FLOOR_DPR1, Math.max(MIN, 1 / d));
};

let scale = 1;
let decorLevel: 0 | 1 | 2 = 0;
let interval = 1000 / 60;
let ema = interval;
let over = 0;
let under = 0;
let lastChange = 0;
let lastDecorChange = 0;
/** Temps d'images mesuré (ms) ; on ne baisse pas l'échelle avant WARMUP. */
let warm = 0;
const WARMUP = 2500;
const subs = new Set<(s: number) => void>();

export type PalierDecoratif = "plein" | "flou-reduit" | "sobre";

export interface BudgetDecoratif {
  readonly palier: PalierDecoratif;
  /** Échelle dédiée aux flous, fluides et halos décoratifs (0,5 ... 1). */
  readonly echelleFlou: number;
  /** Facteur d'échantillons décoratifs (0,5 ... 1). */
  readonly echantillonsDecor: number;
  /** Échelle globale du canvas WebGPU. */
  readonly echelleRendu: number;
  /** Netteté garantie pour les caractères, contours et commandes (toujours 1). */
  readonly netteteTexte: 1;
}

export interface BudgetMoteur {
  /** Itérations Jacobi du solveur fluide (toujours pair pour retomber dans pA). */
  readonly jacobiFluide: number;
  /** Niveaux de bloom actifs (de 1 à maxNiveaux). */
  readonly niveauxBloom: number;
  /** Nombre de gouttes d'encre simulées et dessinées. */
  readonly gouttesEncre: number;
}

/** Change le mode de qualité à chaud (et le mémorise dans localStorage si persist est vrai). */
export function setQualityMode(mode: ModeQualite | null, persist = true): void {
  explicitMode = mode;
  if (persist) {
    if (mode === null || mode === "auto") retirer(CLES.qualiteRendu);
    else ecrire(CLES.qualiteRendu, mode);
  }
  const actif = qualityMode();
  if (actif === "fixe" || actif === "standard") {
    scale = 1;
    decorLevel = 0;
  } else if (scale < floor()) {
    scale = floor();
  }
  const s = actif === "fixe" || actif === "standard" ? 1 : scale;
  for (const fn of subs) fn(s);
}

const mins: number[] = [];
let last = -1;
function sample(now: number) {
  const mode = qualityMode();
  if (mode === "fixe" || mode === "standard") return;
  const dt = now - last;
  // Plusieurs composants dans la même image : un seul échantillon (même horodatage d'image).
  if (last >= 0 && dt < 1) return;
  last = now;
  {
    // Pause, onglet en arrière-plan, gros chargement, page endormie : ce n'est pas la cadence.
    // Une série lente ne se prolonge pas d'un réveil à l'autre (`over` repart de zéro) ; les images fluides, elles,
    // s'additionnent : une page qui dort presque tout le temps doit pouvoir regagner sa netteté. (Remettre aussi
    // `under` à zéro la bloquait à l'échelle réduite pour toujours : texte flou au repos, v70.)
    if (document.hidden || dt <= 0 || dt > 250) {
      over = 0;
      return;
    }
    // Les premières secondes (pipelines compilés, images décodées, fontes) ne disent rien de la cadence.
    warm += dt;
    // La cadence de l'écran : le plus court des intervalles récents, arrondi à un écran connu (jusqu'à 165 Hz).
    mins.push(dt);
    if (mins.length > 120) mins.shift();
    const best = Math.min(...mins);
    interval = [1000 / 165, 1000 / 144, 1000 / 120, 1000 / 90, 1000 / 75, 1000 / 60, 1000 / 30].find((x) => best <= x * 1.12) ?? 1000 / 30;
    ema += (dt - ema) * 0.08;
    const secs = dt / 1000;
    if (ema > interval * 1.35) ((over += secs), (under = 0));
    else if (ema < interval * 1.08) ((under += secs), (over = 0));
    // Entre les deux : ni lent ni fluide, la série lente s'interrompt, les secondes fluides acquises restent.
    else over = 0;
    if (warm <= WARMUP) over = 0;
    // Lot 14b : réduire d'abord les éléments décoratifs (flou/fluide puis échantillons) avant le rendu principal.
    if (now - lastDecorChange >= 1000) {
      if (over > 0.35 && decorLevel < 2 && warm > WARMUP) {
        decorLevel = (decorLevel + 1) as 1 | 2;
        lastDecorChange = now;
      } else if (under > 5 && scale >= 1 && decorLevel > 0) {
        decorLevel = (decorLevel - 1) as 0 | 1;
        lastDecorChange = now;
        under = 0;
      }
    }
    if (now - lastChange < 1000) return;
    let next = scale;
    const low = floor();
    if (over > 0.6 && scale > low && warm > WARMUP) next = Math.max(low, scale * DOWN);
    else if (under > 4 && scale < 1) next = Math.min(1, scale * UP);
    if (next !== scale) {
      scale = Math.round(next * 100) / 100;
      lastChange = now;
      over = under = 0;
      for (const fn of subs) fn(scale);
    }
  }
}

/**
 * Facteur d'échelle du rendu (multiplie le DPR plafonné) ; l'appel compte comme une image dessinée.
 * `reprise` : la boucle sort d'une attente voulue (cadence film au repos, src/gpu/cadence.ts) : l'écart avec l'image
 * d'avant n'est pas une image lente, il ne compte pas. Une boucle espacée par src/gpu/rythme.ts est reconnue seule.
 */
export function renderScale(reprise = false) {
  const mode = qualityMode();
  if (mode === "fixe" || mode === "standard") return 1;
  // L'horodatage de l'image (le même pour toutes les boucles rAF de cette image), pas l'heure de l'appel.
  const t = typeof document !== "undefined" ? (document.timeline?.currentTime as number | null | undefined) : null;
  const now = typeof t === "number" ? t : performance.now();
  if (reprise || imageEspacee(now)) last = now;
  else sample(now);
  return scale;
}

/** Densité effective sans enregistrer d'échantillon de cadence (redimensionnement, mesure ponctuelle). */
export function currentDpr(): number {
  const mode = qualityMode();
  const s = mode === "fixe" || mode === "standard" ? 1 : scale;
  const d = (typeof devicePixelRatio === "number" && devicePixelRatio) || 1;
  return Math.min(d, maxDpr()) * s;
}

/** Densité effective du rendu (plafond DPR x échelle du gouverneur) ; compte comme une image dessinée. */
export function renderDpr(reprise = false): number {
  const d = (typeof devicePixelRatio === "number" && devicePixelRatio) || 1;
  return Math.min(d, maxDpr()) * renderScale(reprise);
}

/** Être prévenu d'un changement d'échelle (le panneau de débogage l'affiche). */
export function onRenderScale(fn: (s: number) => void) {
  subs.add(fn);
  return () => void subs.delete(fn);
}

/** Budget décoratif courant (Lot 14b) : baisse flou puis échantillons avant de toucher au rendu principal. */
export function budgetDecoratif(): BudgetDecoratif {
  const mode = qualityMode();
  if (mode === "fixe" || mode === "standard") {
    return { palier: "plein", echelleFlou: 1, echantillonsDecor: 1, echelleRendu: 1, netteteTexte: 1 };
  }
  if (mode === "eco") {
    return { palier: "sobre", echelleFlou: 0.5, echantillonsDecor: 0.5, echelleRendu: scale, netteteTexte: 1 };
  }
  const palier: PalierDecoratif = decorLevel === 0 ? "plein" : decorLevel === 1 ? "flou-reduit" : "sobre";
  return {
    palier,
    echelleFlou: decorLevel === 0 ? 1 : decorLevel === 1 ? 0.65 : 0.5,
    echantillonsDecor: decorLevel < 2 ? 1 : 0.5,
    echelleRendu: scale,
    netteteTexte: 1,
  };
}

/** Traduit le budget décoratif en paramètres concrets du moteur (fluide, bloom, encre). */
export function budgetMoteur(
  maxNiveauxBloom: number,
  maxGouttesEncre: number,
  budget: BudgetDecoratif = budgetDecoratif(),
): BudgetMoteur {
  const jacobiFluide = budget.echantillonsDecor < 1 ? 10 : budget.echelleFlou < 1 ? 12 : 20;
  const cibleBloom = budget.echantillonsDecor < 1 ? 3 : budget.echelleFlou < 1 ? 4 : 5;
  const niveauxBloom = Math.max(1, Math.min(maxNiveauxBloom, cibleBloom));
  const gouttesEncre = Math.max(1, Math.min(maxGouttesEncre, Math.round(maxGouttesEncre * budget.echantillonsDecor)));
  return { jacobiFluide, niveauxBloom, gouttesEncre };
}

/** Pour l'inspection : cadence estimée (Hz), temps moyen par image (ms), échelle, mode et palier décoratif. */
export function governorState() {
  const b = budgetDecoratif();
  const mode = qualityMode();
  return {
    hz: Math.round(1000 / interval),
    ms: Math.round(ema * 10) / 10,
    scale: b.echelleRendu,
    mode,
    maxDpr: maxDpr(),
    palier: b.palier,
    echelleFlou: b.echelleFlou,
    echantillonsDecor: b.echantillonsDecor,
  };
}
