/**
 * Vitrine — geste direct sur le tiroir de navigation (Lot 25b).
 *
 * Combine `src/presse/gesture.ts` (suivi 1:1, estimateur de vitesse à impulsion, projection iOS,
 * ressort exact) et un suivi linéaire des ressources (`creerRegistreObligations`) pour garantir :
 * - la préservation du défilement vertical (verrouillage d'axe avant capture) ;
 * - une décision cohérente au relâchement (lancer court, déplacement lent, arrêt puis lâcher,
 *   changement de direction) ;
 * - un nettoyage sans résidu sur `pointercancel`, Échap, fermeture par bouton ou démontage.
 */
import { mouvementReduit } from "../presse/comportements/commun.ts";
import { DECELERATION, elastique, projette, REGLAGES, Ressort, Vitesse2 } from "../presse/gesture.ts";
import { creerRegistreObligations } from "./obligation.ts";

export type CoteTiroir = "gauche" | "droite";
export type RaisonDecisionTiroir = "projection" | "distance" | "direction" | "retour";

export interface DecisionTiroir {
  readonly fermer: boolean;
  readonly raison: RaisonDecisionTiroir;
  /** Position projetée dans le sens de fermeture, en pixels CSS. */
  readonly projection: number;
}

const SEUIL_AXE_PX = 8;
const VITESSE_INVERSION_PX_S = 120;
const VITESSE_LANCER_PX_S = 180;
const RATIO_PROJECTION = 0.4;
const RATIO_DISTANCE = 0.45;

/**
 * Décide s'il faut fermer le tiroir au relâchement en combinant projection, distance et sens du geste.
 * Pur et testable sans DOM.
 */
export function deciderFermetureTiroir(entree: {
  deplacementX: number;
  vitesseX: number;
  largeur: number;
  cote?: CoteTiroir;
}): DecisionTiroir {
  const largeur = Math.max(1, entree.largeur);
  const signe = (entree.cote ?? "gauche") === "gauche" ? -1 : 1;
  const fermeture = Math.max(0, entree.deplacementX * signe);
  const vitesseFermeture = entree.vitesseX * signe;
  const projection = projette(fermeture, vitesseFermeture, DECELERATION.rapide);

  // Changement de direction vers l'ouverture : toujours rouvrir, même loin du bord.
  if (vitesseFermeture < -VITESSE_INVERSION_PX_S) {
    return { fermer: false, raison: "direction", projection };
  }
  // Lancer court dans le sens de fermeture : la projection franchit le seuil.
  if (vitesseFermeture >= VITESSE_LANCER_PX_S && projection >= largeur * RATIO_PROJECTION) {
    return { fermer: true, raison: "projection", projection };
  }
  // Déplacement lent ou arrêt puis lâcher (vitesse nulle après 40 ms) : la distance décide.
  if (fermeture >= largeur * RATIO_DISTANCE) {
    return { fermer: true, raison: "distance", projection };
  }
  return { fermer: false, raison: "retour", projection };
}

/** Calcule la translation suivie 1:1 (avec élastique si on tire au-delà du bord ouvert). */
export function evaluerDeplacementTiroir(dx: number, largeur: number, cote: CoteTiroir = "gauche"): number {
  const l = Math.max(1, largeur);
  if (cote === "gauche") {
    if (dx > 0) return elastique(dx, l, 0.25);
    return Math.max(-l, dx);
  }
  if (dx < 0) return elastique(dx, l, 0.25);
  return Math.min(l, dx);
}

type RessourceGeste = "capture" | "style" | "raf";

/**
 * Arme le geste tactile/pointeur sur le tiroir de navigation (`dialog[data-v-tiroir]`).
 * Ne remplace ni Échap, ni le bouton de fermeture, ni la restitution du focus gérés par `creerPopup`.
 */
export function armerGesteTiroir(tiroir: HTMLDialogElement, fermer: () => void, cote: CoteTiroir = "gauche"): () => void {
  const vitesse = new Vitesse2();
  const obligations = creerRegistreObligations<RessourceGeste>();

  let pointerId: number | null = null;
  let departX = 0;
  let departY = 0;
  let courantX = 0;
  /** Où était le tiroir quand la main l'a repris : le glisser repart de là, sans saut. */
  let origineX = 0;
  let axe: "indecis" | "horizontal" | "vertical" = "indecis";

  function reinitialiserGeste(raison: string) {
    pointerId = null;
    axe = "indecis";
    courantX = 0;
    origineX = 0;
    vitesse.reset();
    obligations.toutLiberer(raison);
  }

  function capturer(id: number) {
    try {
      tiroir.setPointerCapture(id);
      obligations.acquerir("capture", () => {
        if (tiroir.hasPointerCapture(id)) tiroir.releasePointerCapture(id);
      }, "geste");
    } catch {
      /* un pointeur déjà levé ne se capture pas : le geste reste suivi tant qu'il survole le tiroir */
    }
  }

  function poserStyle() {
    if (obligations.estActive("style")) return;
    tiroir.style.animation = "none";
    tiroir.dataset.vGeste = "actif";
    obligations.acquerir("style", () => {
      tiroir.style.removeProperty("transform");
      delete tiroir.dataset.vGeste;
    }, "geste");
  }

  function animerVers(cibleX: number, vInitiale: number, doitFermer: boolean) {
    if (mouvementReduit()) {
      reinitialiserGeste("reduit");
      if (doitFermer) fermer();
      return;
    }
    const ressort = new Ressort(courantX, REGLAGES.lacher, "espace");
    ressort.lacher(vInitiale, cibleX);
    let rafId = 0;
    let dernier = performance.now();

    obligations.liberer("raf", "remplacement");
    obligations.acquerir("raf", () => cancelAnimationFrame(rafId), "ressort");

    const pas = (maintenant: number) => {
      if (!obligations.estActive("raf") || !tiroir.open) return;
      const dt = Math.min(0.05, Math.max(0, (maintenant - dernier) / 1000));
      dernier = maintenant;
      const pose = !ressort.pas(dt);
      courantX = ressort.x;
      // Arrivé au bord, il est hors de l'écran : attendre la fin du rebond garderait le voile pour rien.
      const actif = !pose && !(doitFermer && Math.abs(courantX) >= Math.abs(cibleX));
      if (!actif) courantX = cibleX;
      tiroir.style.transform = `translate3d(${courantX}px, 0, 0)`;
      if (!actif) {
        obligations.toutLiberer(doitFermer ? "ferme" : "rouvert");
        if (doitFermer && tiroir.open) fermer();
        return;
      }
      rafId = requestAnimationFrame(pas);
    };
    rafId = requestAnimationFrame(pas);
  }

  const surDown = (ev: PointerEvent) => {
    if (!tiroir.open || ev.button !== 0 || pointerId !== null) return;
    const cible = ev.target as Element | null;
    if (cible?.closest("select, input[type='range']")) return;
    const enRoute = obligations.liberer("raf", "reprise-main");
    pointerId = ev.pointerId;
    departX = ev.clientX;
    departY = ev.clientY;
    // Attrapé en plein ressort, il est déjà dans la main : un simple appui doit décider de sa fin, pas le figer.
    axe = enRoute ? "horizontal" : "indecis";
    origineX = enRoute ? courantX : 0;
    courantX = origineX;
    vitesse.reset();
    vitesse.addEvent(ev);
    if (enRoute) capturer(ev.pointerId);
  };

  const surMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId || !tiroir.open) return;
    vitesse.addEvent(ev);
    const dx = ev.clientX - departX;
    const dy = ev.clientY - departY;

    if (axe === "indecis") {
      if (Math.abs(dy) >= SEUIL_AXE_PX && Math.abs(dy) >= Math.abs(dx)) {
        axe = "vertical";
        return;
      }
      if (Math.abs(dx) >= SEUIL_AXE_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
        axe = "horizontal";
        poserStyle();
        capturer(ev.pointerId);
      } else {
        return;
      }
    }

    if (axe !== "horizontal") return;
    const largeur = tiroir.getBoundingClientRect().width || 320;
    courantX = evaluerDeplacementTiroir(origineX + dx, largeur, cote);
    tiroir.style.transform = `translate3d(${courantX}px, 0, 0)`;
  };

  const surUp = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    const etaitHorizontal = axe === "horizontal";
    const largeur = tiroir.getBoundingClientRect().width || 320;
    const [vx] = vitesse.get(ev.timeStamp);
    pointerId = null;
    axe = "indecis";
    obligations.liberer("capture", "relachement");

    if (!etaitHorizontal) {
      vitesse.reset();
      return;
    }

    const decision = deciderFermetureTiroir({ deplacementX: courantX, vitesseX: vx, largeur, cote });
    const cibleX = decision.fermer ? (cote === "gauche" ? -largeur : largeur) : 0;
    animerVers(cibleX, vx, decision.fermer);
  };

  const surCancel = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    reinitialiserGeste("pointercancel");
  };

  const surClose = () => {
    reinitialiserGeste("fermeture");
    // Rendue seulement ici : la rendre au tiroir encore ouvert rejouerait son animation d'entrée.
    tiroir.style.removeProperty("animation");
  };

  tiroir.addEventListener("pointerdown", surDown);
  tiroir.addEventListener("pointermove", surMove);
  tiroir.addEventListener("pointerup", surUp);
  tiroir.addEventListener("pointercancel", surCancel);
  tiroir.addEventListener("close", surClose);

  return () => {
    reinitialiserGeste("detruire");
    tiroir.style.removeProperty("animation");
    tiroir.removeEventListener("pointerdown", surDown);
    tiroir.removeEventListener("pointermove", surMove);
    tiroir.removeEventListener("pointerup", surUp);
    tiroir.removeEventListener("pointercancel", surCancel);
    tiroir.removeEventListener("close", surClose);
  };
}
