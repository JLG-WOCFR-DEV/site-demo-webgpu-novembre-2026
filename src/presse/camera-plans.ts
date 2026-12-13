/**
 * Profondeur et caméra à trois plans (Lot 18).
 *
 * Relie horizon, sujet et premier plan à une progression commune `p ∈ [0, 1]` et
 * calcule automatiquement la marge (échelle minimale de couverture) de chaque plan
 * aux deux extrêmes afin qu'aucun bord ne se découvre jamais, même sur écran étroit
 * ou large. En mouvement réduit, l'amplitude est atténuée sans supprimer le cadrage.
 */

export type NomPlanCamera = "horizon" | "sujet" | "premierPlan";

export interface SpecPlanCamera {
  readonly nom: NomPlanCamera;
  /** Déplacement horizontal maximal de bout en bout (px) autour du point d'intérêt. */
  readonly amplitudeXPx: number;
  /** Déplacement vertical maximal de bout en bout (px) autour du point d'intérêt. */
  readonly amplitudeYPx: number;
  /** Zoom maximal additionnel autour de 1 (ex. `0.04`). */
  readonly zoomMax?: number;
}

export interface TransformationPlan {
  readonly nom: NomPlanCamera;
  readonly translationXPx: number;
  readonly translationYPx: number;
  /** Échelle garantissant la couverture complète du cadre aux extrêmes `p=0` et `p=1`. */
  readonly echelle: number;
  /** Marge de débord de chaque côté (px) après mise à l'échelle. */
  readonly margeXPx: number;
  readonly margeYPx: number;
  /** Coordonnées du point d'intérêt (`0..1`). */
  readonly origineX: number;
  readonly origineY: number;
}

export interface OptionsCameraPlans {
  readonly largeurCadre: number;
  readonly hauteurCadre: number;
  readonly pointInteret?: { readonly x: number; readonly y: number };
  readonly mouvementReduit?: boolean;
  readonly plans?: readonly SpecPlanCamera[];
}

export const PLANS_DEFAUT: readonly SpecPlanCamera[] = [
  { nom: "horizon", amplitudeXPx: 16, amplitudeYPx: 32, zoomMax: 0.02 },
  { nom: "sujet", amplitudeXPx: 0, amplitudeYPx: 56, zoomMax: 0.04 },
  { nom: "premierPlan", amplitudeXPx: -24, amplitudeYPx: 96, zoomMax: 0.06 },
];

function borner01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/**
 * Calcule la transformation des trois plans à la progression `p ∈ [0, 1]`.
 * Garantit mathématiquement que `|translationX| <= margeX` et `|translationY| <= margeY`
 * sur tout l'intervalle `[0, 1]` : aucun bord du cadre ne peut jamais être découvert.
 */
export function evaluerCameraPlans(
  progression: number,
  options: OptionsCameraPlans,
): readonly TransformationPlan[] {
  const p = borner01(progression);
  const centre = p * 2 - 1; // [-1, +1]
  const facteurReduit = options.mouvementReduit ? 0.25 : 1;
  const w = Math.max(1, options.largeurCadre);
  const h = Math.max(1, options.hauteurCadre);
  const ox = borner01(options.pointInteret?.x ?? 0.5);
  const oy = borner01(options.pointInteret?.y ?? 0.5);
  const plans = options.plans ?? PLANS_DEFAUT;

  return plans.map((plan) => {
    const demiX = Math.abs(plan.amplitudeXPx * facteurReduit) * 0.5;
    const demiY = Math.abs(plan.amplitudeYPx * facteurReduit) * 0.5;
    const tx = (plan.amplitudeXPx * facteurReduit) * 0.5 * centre;
    const ty = (plan.amplitudeYPx * facteurReduit) * 0.5 * centre;

    // Échelle minimale qui assure qu'à l'extrême gauche/droite/haut/bas, la marge >= demi-amplitude.
    const echelleX = 1 + (2 * demiX) / w;
    const echelleY = 1 + (2 * demiY) / h;
    const zoom = (plan.zoomMax ?? 0) * facteurReduit * p;
    const echelle = Math.max(echelleX, echelleY) + zoom;

    const margeXPx = ((echelle - 1) * w) / 2;
    const margeYPx = ((echelle - 1) * h) / 2;

    return {
      nom: plan.nom,
      translationXPx: tx,
      translationYPx: ty,
      echelle,
      margeXPx,
      margeYPx,
      origineX: ox,
      origineY: oy,
    };
  });
}
