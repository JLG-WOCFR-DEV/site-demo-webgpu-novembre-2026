/**
 * Signal temporel unifié (Lot 13a) : un seul calcul par image active, partagé
 * entre les variables CSS et les uniformes GPU/WGSL, à partir de `clockNow()`.
 *
 * Toutes les lois de mouvement (freinage libre et rappel vers une cible) utilisent
 * une intégration analytique exacte : le même geste ou la même cible au même instant
 * donne la même position et la même vitesse à 60, 90, 120, 144, 165 Hz comme en
 * cadence irrégulière.
 */
import { clockNow } from "./clock.ts";

export interface Instant {
  /** Horodatage de l'échantillon sur l'horloge commune (ms). */
  readonly tempsMs: number;
  /** Intervalle écoulé depuis l'image active précédente (s), borné et nul en reprise de pause. */
  readonly deltaS: number;
  /** Position courante (px ou unité logique). */
  readonly position: number;
  /** Cible courante en mode suivi (égale à `position` en lancer libre). */
  readonly cible: number;
  /** Progression normalisée dans `[0, 1]` si `plage` est définie, sinon `position`. */
  readonly progression: number;
  /** Vitesse algébrique courante (unités par seconde, signe conservé). */
  readonly vitesseParSeconde: number;
  /** Vrai si le mouvement réduit est actif pour ce signal. */
  readonly mouvementReduit: boolean;
}

export interface EtatFreinage {
  readonly deplacement: number;
  readonly vitesse: number;
}

export interface EtatRessort {
  readonly position: number;
  readonly vitesse: number;
}

/**
 * Intégration analytique exacte d'un freinage exponentiel (`dv/dt = -friction * v`).
 * Rigoureusement indépendante du découpage en images (`deltaS`).
 */
export function integrerFreinage(
  vitesseInitiale: number,
  friction: number,
  deltaS: number,
): EtatFreinage {
  if (!(deltaS > 0) || !Number.isFinite(vitesseInitiale)) {
    return { deplacement: 0, vitesse: Number.isFinite(vitesseInitiale) ? vitesseInitiale : 0 };
  }
  if (!(friction > 0)) {
    return { deplacement: vitesseInitiale * deltaS, vitesse: vitesseInitiale };
  }
  const facteur = Math.exp(-friction * deltaS);
  return {
    deplacement: (vitesseInitiale * (1 - facteur)) / friction,
    vitesse: vitesseInitiale * facteur,
  };
}

/**
 * Intégration analytique exacte d'un ressort à amortissement critique vers `cible`.
 * Conserve la position et la vitesse lors d'un changement de cible à mi-course,
 * et reste invariante vis-à-vis de la fréquence d'image.
 */
export function integrerRessortCritique(
  position: number,
  cible: number,
  vitesse: number,
  frequence: number,
  deltaS: number,
): EtatRessort {
  if (!(deltaS > 0)) return { position, vitesse };
  if (!(frequence > 0)) return { position: cible, vitesse: 0 };
  const x0 = position - cible;
  const e = Math.exp(-frequence * deltaS);
  const a = vitesse + frequence * x0;
  return {
    position: cible + (x0 + a * deltaS) * e,
    vitesse: (vitesse - frequence * a * deltaS) * e,
  };
}

export interface CibleStyle {
  setProperty(nom: string, valeur: string): void;
  removeProperty?(nom: string): void;
}

export interface OptionsSignal {
  /** Position de départ (défaut `0`). */
  positionInitiale?: number;
  /** Coefficient de friction du lancer libre en `s^-1` (défaut `4.5`). */
  friction?: number;
  /** Fréquence propre du rappel amorti critique en `rad/s` (défaut `14`). */
  frequenceRappel?: number;
  /** Plage `[min, max]` servant à calculer `progression` dans `[0, 1]`. */
  plage?: readonly [number, number];
  /** Seuil de vitesse sous lequel le signal passe au repos (défaut `0.25` unités/s). */
  seuilVitesse?: number;
  /** Seuil d'écart sous lequel une cible est considérée atteinte (défaut `0.05` unités). */
  seuilPosition?: number;
  /** Écart (ms) au-delà duquel un retard est traité comme une pause d'onglet sans saut (défaut `500`). */
  seuilPauseMs?: number;
  /** Activer le mouvement réduit (fonction dynamique ou booléen). */
  mouvementReduit?: boolean | (() => boolean);
  /** Préfixe des variables CSS écrites (`--<prefixe>-p`, `--<prefixe>-v`, `--<prefixe>-pos`). Défaut `"signal"`. */
  prefixeCss?: string;
  /** Cible CSS (ex. `element.style`) mise à jour à chaque image active. */
  cibleCss?: CibleStyle;
  /** Rappel GPU/WGSL recevant exactement le même `Instant` que CSS. */
  surGpu?: (instant: Instant) => void;
}

export interface Signal {
  /** Déclenche un lancer libre à la vitesse algébrique donnée (unités/s). */
  lancer(vitesseParSeconde: number, tempsMs?: number): void;
  /** Oriente le signal vers une cible en conservant position et vitesse courantes. */
  viser(cible: number, tempsMs?: number): void;
  /** Cale directement le signal à une position donnée (vitesse nulle). */
  fixer(position: number, tempsMs?: number): Instant;
  /** Signale une mise en veille d'onglet : la reprise repart sans saut. */
  notifierPause(): void;
  /** Avance d'une image jusqu'à `tempsMs` (défaut `clockNow()`), puis propage CSS + GPU. */
  echantillonner(tempsMs?: number): Instant;
  /** Dernier instant calculé sans avancer l'état. */
  instant(): Instant;
  /** Vrai lorsque le signal est totalement au repos (plus aucun travail nécessaire). */
  auRepos(): boolean;
  /** Nettoie les variables CSS posées et empêche toute nouvelle écriture. */
  detruire(): void;
}

function borner01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

export function creerSignal(options: OptionsSignal = {}): Signal {
  const friction = options.friction ?? 4.5;
  const frequenceRappel = options.frequenceRappel ?? 14;
  const seuilVitesse = options.seuilVitesse ?? 0.25;
  const seuilPosition = options.seuilPosition ?? 0.05;
  const seuilPauseMs = options.seuilPauseMs ?? 500;
  const prefixe = options.prefixeCss ?? "signal";
  const varP = `--${prefixe}-p`;
  const varV = `--${prefixe}-v`;
  const varPos = `--${prefixe}-pos`;

  const lireReduit = (): boolean =>
    typeof options.mouvementReduit === "function"
      ? options.mouvementReduit()
      : Boolean(options.mouvementReduit);

  let mode: "repos" | "libre" | "cible" = "repos";
  let position = options.positionInitiale ?? 0;
  let cible = position;
  let vitesse = 0;
  let dernierTempsMs: number | null = null;
  let detruit = false;

  const progressionDe = (pos: number): number => {
    if (!options.plage) return pos;
    const [min, max] = options.plage;
    const etendue = max - min;
    if (etendue === 0) return 0;
    return borner01((pos - min) / etendue);
  };

  let courant: Instant = Object.freeze({
    tempsMs: 0,
    deltaS: 0,
    position,
    cible,
    progression: progressionDe(position),
    vitesseParSeconde: 0,
    mouvementReduit: lireReduit(),
  });

  function propager(inst: Instant): void {
    if (detruit) return;
    if (options.cibleCss) {
      options.cibleCss.setProperty(varP, String(inst.progression));
      options.cibleCss.setProperty(varV, String(inst.vitesseParSeconde));
      options.cibleCss.setProperty(varPos, String(inst.position));
    }
    options.surGpu?.(inst);
  }

  function construireInstant(tempsMs: number, deltaS: number, reduit: boolean): Instant {
    return Object.freeze({
      tempsMs,
      deltaS,
      position,
      cible,
      progression: progressionDe(position),
      vitesseParSeconde: vitesse,
      mouvementReduit: reduit,
    });
  }

  return {
    lancer(vitesseParSeconde: number, tempsMs = clockNow()) {
      if (detruit) return;
      const reduit = lireReduit();
      dernierTempsMs = tempsMs;
      // En mouvement réduit, la vitesse initiale reste de même signe mais amortie plus vite.
      vitesse = reduit ? vitesseParSeconde * 0.25 : vitesseParSeconde;
      cible = position;
      mode = Math.abs(vitesse) > seuilVitesse ? "libre" : "repos";
      if (mode === "repos") vitesse = 0;
      courant = construireInstant(tempsMs, 0, reduit);
    },

    viser(nouvelleCible: number, tempsMs = clockNow()) {
      if (detruit) return;
      const reduit = lireReduit();
      // Si une course est déjà en cours jusqu'à `tempsMs`, on la met à jour d'abord pour garder la vitesse exacte.
      if (dernierTempsMs !== null && tempsMs > dernierTempsMs && mode !== "repos") {
        this.echantillonner(tempsMs);
      } else {
        dernierTempsMs = tempsMs;
      }
      cible = nouvelleCible;
      if (reduit) {
        position = nouvelleCible;
        vitesse = 0;
        mode = "repos";
        courant = construireInstant(tempsMs, 0, true);
        propager(courant);
        return;
      }
      mode =
        Math.abs(cible - position) > seuilPosition || Math.abs(vitesse) > seuilVitesse
          ? "cible"
          : "repos";
      if (mode === "repos") {
        position = cible;
        vitesse = 0;
      }
      courant = construireInstant(tempsMs, 0, false);
    },

    fixer(nouvellePosition: number, tempsMs = clockNow()): Instant {
      position = nouvellePosition;
      cible = nouvellePosition;
      vitesse = 0;
      mode = "repos";
      dernierTempsMs = tempsMs;
      courant = construireInstant(tempsMs, 0, lireReduit());
      propager(courant);
      return courant;
    },

    notifierPause() {
      dernierTempsMs = null;
    },

    echantillonner(tempsMs = clockNow()): Instant {
      if (detruit) return courant;
      const reduit = lireReduit();

      if (dernierTempsMs === null) {
        dernierTempsMs = tempsMs;
        courant = construireInstant(tempsMs, 0, reduit);
        if (mode !== "repos") propager(courant);
        return courant;
      }

      const brutMs = tempsMs - dernierTempsMs;
      dernierTempsMs = tempsMs;

      // Pause d'onglet ou retour arrière d'horloge : on recale sans saut de position.
      if (!(brutMs > 0) || brutMs > seuilPauseMs) {
        courant = construireInstant(tempsMs, 0, reduit);
        return courant;
      }

      const deltaS = brutMs / 1000;
      if (mode === "libre") {
        const effFriction = reduit ? friction * 2.5 : friction;
        const etat = integrerFreinage(vitesse, effFriction, deltaS);
        position += etat.deplacement;
        vitesse = etat.vitesse;
        cible = position;
        if (Math.abs(vitesse) <= seuilVitesse) {
          vitesse = 0;
          mode = "repos";
        }
        courant = construireInstant(tempsMs, deltaS, reduit);
        propager(courant);
      } else if (mode === "cible") {
        if (reduit) {
          position = cible;
          vitesse = 0;
          mode = "repos";
        } else {
          const etat = integrerRessortCritique(position, cible, vitesse, frequenceRappel, deltaS);
          position = etat.position;
          vitesse = etat.vitesse;
          if (Math.abs(cible - position) <= seuilPosition && Math.abs(vitesse) <= seuilVitesse) {
            position = cible;
            vitesse = 0;
            mode = "repos";
          }
        }
        courant = construireInstant(tempsMs, deltaS, reduit);
        propager(courant);
      } else {
        courant = construireInstant(tempsMs, 0, reduit);
      }

      return courant;
    },

    instant(): Instant {
      return courant;
    },

    auRepos(): boolean {
      return mode === "repos";
    },

    detruire() {
      if (detruit) return;
      detruit = true;
      mode = "repos";
      vitesse = 0;
      options.cibleCss?.removeProperty?.(varP);
      options.cibleCss?.removeProperty?.(varV);
      options.cibleCss?.removeProperty?.(varPos);
    },
  };
}
