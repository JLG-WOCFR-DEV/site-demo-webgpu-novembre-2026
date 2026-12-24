/**
 * Le gouverneur de cadence (feuille de route D2) : une seule mesure par page,
 * partagée par le moteur et tous les composants.
 *
 * Il écoute l'intervalle entre deux images (requestAnimationFrame), en déduit
 * la cadence de l'écran (60, 90, 120 Hz…) et, si la page n'arrive plus à la
 * tenir, baisse l'échelle de rendu des canvas WebGPU par paliers (× 0,85,
 * jusqu'à la moitié de la densité de l'écran). Revenue confortablement sous
 * le budget, la page regagne sa netteté, palier par palier. Un changement par
 * seconde au plus, et jamais pendant que l'onglet dort.
 *
 *   renderScale()  → facteur à appliquer à devicePixelRatio (0,5 … 1)
 *   <html data-presse-quality="fixe"> : pas d'adaptation.
 *
 * Mieux vaut une image un peu plus douce que des images qui sautent : un site
 * qui saccade paraît cassé, un site un peu moins net ne se remarque pas.
 *
 * Sans boucle à lui (zéro coût au repos) : il mesure la cadence des images que
 * les composants dessinent vraiment — chaque appel à renderScale() d'une image
 * est un échantillon. Une page endormie ne mesure rien, et n'en a pas besoin.
 */

import { imageEspacee } from "./rythme.ts";

const MIN = 0.5;
/**
 * Le plancher : jamais moins d'un pixel d'écran par pixel CSS. Sur un écran Retina, on peut descendre à la moitié
 * (le texte reste à la densité d'un écran ordinaire) ; sur un écran à densité 1, on ne descend pas du tout — sous un
 * pixel par pixel CSS, le texte imprimé par le GPU perd ses traits (vu sur un Mac à densité 1, v72).
 */
const floor = () => {
  const d = Math.min((typeof devicePixelRatio === "number" && devicePixelRatio) || 1, 2);
  return Math.min(1, Math.max(MIN, 1 / d));
};
const DOWN = 0.85;
const UP = 1.1;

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
  /** Échelle dédiée aux flous, fluides et halos décoratifs (0,5 … 1). */
  readonly echelleFlou: number;
  /** Facteur d'échantillons décoratifs (0,5 … 1). */
  readonly echantillonsDecor: number;
  /** Échelle globale du canvas WebGPU (protégée par le plancher texte). */
  readonly echelleRendu: number;
  /** Netteté garantie pour les caractères, contours et commandes (toujours 1). */
  readonly netteteTexte: 1;
}

const mins: number[] = [];
let last = -1;
function sample(now: number) {
  if (document.documentElement.dataset.presseQuality === "fixe") return;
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
    // Entre les deux : ni lent ni fluide — la série lente s'interrompt, les secondes fluides acquises restent.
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
 * Facteur d'échelle du rendu (multiplie devicePixelRatio) ; l'appel compte comme une image dessinée.
 * `reprise` : la boucle sort d'une attente voulue (cadence film au repos, src/gpu/cadence.ts) — l'écart avec l'image
 * d'avant n'est pas une image lente, il ne compte pas (sinon 24 images par seconde passeraient pour un écran qui
 * rame, et la page perdrait sa netteté au repos). Une boucle espacée par src/gpu/rythme.ts est reconnue seule.
 */
export function renderScale(reprise = false) {
  // L'horodatage de l'image (le même pour toutes les boucles rAF de cette image), pas l'heure de l'appel : sinon deux
  // composants appelés à 5 ms d'écart dans une image lourde donnent un « intervalle » de 5 ms, le gouverneur croit
  // l'écran à 144 Hz, juge toutes les images en retard et descend à la moitié de la netteté (texte pixellisé, v69–v71).
  const t = typeof document !== "undefined" ? (document.timeline?.currentTime as number | null | undefined) : null;
  const now = typeof t === "number" ? t : performance.now();
  if (reprise || imageEspacee(now)) last = now;
  else sample(now);
  return scale;
}

/** Être prévenu d'un changement d'échelle (le panneau de débogage l'affiche). */
export function onRenderScale(fn: (s: number) => void) {
  subs.add(fn);
  return () => void subs.delete(fn);
}

/** Budget décoratif courant (Lot 14b) : baisse flou puis échantillons avant de toucher au rendu principal. */
export function budgetDecoratif(): BudgetDecoratif {
  if (typeof document !== "undefined" && document.documentElement?.dataset?.presseQuality === "fixe") {
    return { palier: "plein", echelleFlou: 1, echantillonsDecor: 1, echelleRendu: 1, netteteTexte: 1 };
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

/** Pour l'inspection : cadence estimée (Hz), temps moyen par image (ms), échelle et palier décoratif. */
export function governorState() {
  const b = budgetDecoratif();
  return {
    hz: Math.round(1000 / interval),
    ms: Math.round(ema * 10) / 10,
    scale,
    palier: b.palier,
    echelleFlou: b.echelleFlou,
    echantillonsDecor: b.echantillonsDecor,
  };
}
