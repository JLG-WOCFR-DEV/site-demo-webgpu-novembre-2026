/**
 * Transition partagée Maison — collection → fiche produit et retour (Lot 15).
 *
 * Pur et testable sans DOM :
 * - Choisit un seul propriétaire par navigation (`"natif"`, `"vol-js"` ou `"lien"`).
 * - Réserve strictement l'effet au pointeur ; le clavier, les clics modifiés et le
 *   mouvement réduit suivent toujours directement le lien.
 * - Interpole cadre et recadrage sans jamais déformer le ratio du sujet.
 * - Évalue le scénarimage en quatre phases (0–20 %, 15–70 %, 55–90 %, 90–100 %)
 *   et garantit l'absence de voile résiduel en cas d'interruption, double clic ou
 *   disparition d'une carte après filtrage.
 */
import { COURBES_MAISON } from "../registre/mouvement/courbes.ts";
import { JOURNAL_MAX, creerRegistreObligations, type EvenementObligation } from "./obligation.ts";

export type ProprietaireTransition = "natif" | "vol-js" | "lien";
export type DeclencheurNavigation = "pointeur" | "clavier" | "programme";
export type RessourceTransition = "copie-volante" | "voile";

/** Cinq instants de référence du scénarimage Maison (Lot 25a). */
export const INSTANTS_SCENARIO_MAISON = [0, 0.2, 0.5, 0.75, 1] as const;

export interface ContexteDecisionTransition {
  readonly declencheur: DeclencheurNavigation;
  readonly mouvementReduit: boolean;
  readonly transitionNativeDisponible: boolean;
  readonly deuxExtremitesPretes: boolean;
  readonly geometrieSure: boolean;
  readonly modificateur?: boolean;
  readonly bouton?: number;
  readonly memeOrigine?: boolean;
}

export interface RectCadre {
  readonly x: number;
  readonly y: number;
  readonly largeur: number;
  readonly hauteur: number;
}

export interface PointInteret {
  /** Position horizontale normalisée dans `[0, 1]` (défaut `0.5`). */
  readonly x: number;
  /** Position verticale normalisée dans `[0, 1]` (défaut `0.5`). */
  readonly y: number;
}

export interface EtatCadreInterpole {
  readonly cadre: RectCadre;
  /** Dimensions rendues du média à l'intérieur du cadre, au ratio naturel strictement conservé. */
  readonly mediaLargeur: number;
  readonly mediaHauteur: number;
  /** Ratio largeur / hauteur effectif du média (égal à `ratioNaturel`). */
  readonly ratioEffectif: number;
  /** Décalage du média dans le cadre pour centrer le point d'intérêt sans bord vide. */
  readonly decalageX: number;
  readonly decalageY: number;
}

export interface EtatScenarioMaison {
  readonly progression: number;
  /** 0–20 % : disparition des légendes voisines (`1 → 0`). */
  readonly opaciteVoisines: number;
  /** 15–70 % : agrandissement du cadre et interpolation du recadrage (`0 → 1`). */
  readonly cadreProgression: number;
  /** 15–70 % : révélation du titre de la pièce (`0 → 1`). */
  readonly titreProgression: number;
  /** 55–90 % : amplitude de lumière latérale (`0 → 1`, puis stabilisée au repos). */
  readonly lumiereLaterale: number;
  /** 55–90 % : installation du prix, de la description et des variantes (`0 → 1`). */
  readonly detailsOpacite: number;
  /** 90–100 % : la copie volante disparaît dès que l'image réelle reprend la main. */
  readonly copieActive: boolean;
}

export interface EtatNavigation {
  readonly id: number;
  readonly cibleUrl: string;
  readonly proprietaire: ProprietaireTransition;
  readonly statut: "en-cours" | "terminee" | "interrompue";
  readonly direction: "aller" | "retour";
  readonly progression: number;
  readonly copieActive: boolean;
  readonly voileActif: boolean;
}

function borner01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

function fenetre(t: number, debut: number, fin: number): number {
  if (fin <= debut) return t >= fin ? 1 : 0;
  return borner01((t - debut) / (fin - debut));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Décide d'un seul propriétaire pour une navigation donnée.
 * Ne bloque jamais sur WebGPU, police ou image : si les conditions ne sont pas réunies,
 * le lien natif prend immédiatement la main.
 */
export function choisirProprietaireTransition(c: ContexteDecisionTransition): ProprietaireTransition {
  if (c.declencheur !== "pointeur") return "lien";
  if (c.mouvementReduit) return "lien";
  if (c.modificateur) return "lien";
  if (c.bouton !== undefined && c.bouton !== 0) return "lien";
  if (c.memeOrigine === false) return "lien";

  if (c.transitionNativeDisponible && c.deuxExtremitesPretes) return "natif";
  if (c.geometrieSure) return "vol-js";
  return "lien";
}

/**
 * Interpole le cadre entre `depart` et `arrivee` tout en conservant strictement le ratio
 * naturel du sujet (mode `cover` isotrope centré sur `pointInteret`, sans bord découvert).
 */
export function interpolerCadreSansEtirement(
  depart: RectCadre,
  arrivee: RectCadre,
  progression: number,
  ratioNaturel: number,
  pointInteret: PointInteret = { x: 0.5, y: 0.5 },
): EtatCadreInterpole {
  const t = COURBES_MAISON.out(borner01(progression));
  const ratio = ratioNaturel > 0 && Number.isFinite(ratioNaturel) ? ratioNaturel : 1;
  const cadre: RectCadre = {
    x: lerp(depart.x, arrivee.x, t),
    y: lerp(depart.y, arrivee.y, t),
    largeur: Math.max(1, lerp(depart.largeur, arrivee.largeur, t)),
    hauteur: Math.max(1, lerp(depart.hauteur, arrivee.hauteur, t)),
  };

  // Couverture isotrope (`object-fit: cover`) : le média remplit le cadre sans jamais s'étirer.
  const ratioCadre = cadre.largeur / cadre.hauteur;
  let mediaLargeur: number;
  let mediaHauteur: number;
  if (ratio >= ratioCadre) {
    mediaHauteur = cadre.hauteur;
    mediaLargeur = mediaHauteur * ratio;
  } else {
    mediaLargeur = cadre.largeur;
    mediaHauteur = mediaLargeur / ratio;
  }

  const px = borner01(pointInteret.x);
  const py = borner01(pointInteret.y);
  const decalageX = (cadre.largeur - mediaLargeur) * px;
  const decalageY = (cadre.hauteur - mediaHauteur) * py;

  return {
    cadre,
    mediaLargeur,
    mediaHauteur,
    ratioEffectif: mediaLargeur / mediaHauteur,
    decalageX,
    decalageY,
  };
}

/** Évalue le scénarimage Maison (Lot 15b) à une progression normalisée `t ∈ [0, 1]`. */
export function evaluerScenarioMaison(progression: number): EtatScenarioMaison {
  const t = borner01(progression);
  const out = COURBES_MAISON.out;
  return {
    progression: t,
    opaciteVoisines: 1 - out(fenetre(t, 0, 0.2)),
    cadreProgression: out(fenetre(t, 0.15, 0.7)),
    titreProgression: out(fenetre(t, 0.15, 0.7)),
    lumiereLaterale: out(fenetre(t, 0.55, 0.9)),
    detailsOpacite: out(fenetre(t, 0.55, 0.9)),
    copieActive: t < 0.95,
  };
}

/**
 * Évalue le scénarimage Maison aux cinq instants de référence (0, 20, 50, 75 et 100 %),
 * en sens `aller` (collection → fiche) ou `retour` (fiche → collection, réversible).
 */
export function evaluerCinqInstants(direction: "aller" | "retour" = "aller"): readonly EtatScenarioMaison[] {
  return INSTANTS_SCENARIO_MAISON.map((t) => {
    const brut = evaluerScenarioMaison(direction === "aller" ? t : 1 - t);
    return {
      ...brut,
      progression: t,
      copieActive: t < 0.95,
    };
  });
}

/**
 * Contrôleur d'état d'une navigation partagée (un seul propriétaire actif, interruption propre
 * sur double clic ou Retour à 20 / 50 / 90 %, gestion d'une carte disparue après filtrage,
 * et suivi linéaire des ressources pour garantir l'absence de copie ou voile résiduel).
 */
export function creerControleurTransition() {
  let compteur = 0;
  let courante: EtatNavigation | null = null;
  const historique: EtatNavigation[] = [];
  const obligations = creerRegistreObligations<RessourceTransition>();

  function archiver(etat: EtatNavigation) {
    historique.push(etat);
    if (historique.length > JOURNAL_MAX) historique.shift();
  }

  function acquerirRessources(raison: string) {
    obligations.acquerir("copie-volante", () => {}, raison);
    obligations.acquerir("voile", () => {}, raison);
  }

  function interrompreCourante(raison = "interruption") {
    obligations.toutLiberer(raison);
    if (!courante || courante.statut !== "en-cours") return;
    const stoppee: EtatNavigation = {
      ...courante,
      statut: "interrompue",
      copieActive: false,
      voileActif: false,
    };
    courante = stoppee;
    archiver(stoppee);
  }

  return {
    /** Démarre une nouvelle navigation ; interrompt proprement toute transition déjà en cours. */
    demarrer(cibleUrl: string, decision: ContexteDecisionTransition): EtatNavigation {
      interrompreCourante("nouvelle-navigation");
      const proprietaire = choisirProprietaireTransition(decision);
      const id = ++compteur;
      if (proprietaire === "lien") {
        const immediate: EtatNavigation = {
          id,
          cibleUrl,
          proprietaire,
          statut: "terminee",
          direction: "aller",
          progression: 1,
          copieActive: false,
          voileActif: false,
        };
        courante = immediate;
        archiver(immediate);
        return immediate;
      }
      acquerirRessources(`aller:${id}`);
      const active: EtatNavigation = {
        id,
        cibleUrl,
        proprietaire,
        statut: "en-cours",
        direction: "aller",
        progression: 0,
        copieActive: true,
        voileActif: true,
      };
      courante = active;
      return active;
    },

    /** Avance la transition courante jusqu'à `progression` (et libère copie + voile à `>= 1`). */
    avancer(progression: number): EtatNavigation | null {
      if (!courante || courante.statut !== "en-cours") return courante;
      const t = borner01(progression);
      const scen = evaluerScenarioMaison(t);
      if (!scen.copieActive) obligations.liberer("copie-volante", "relais-image");
      if (t >= 1) {
        obligations.toutLiberer("fin-transition");
        const finie: EtatNavigation = {
          ...courante,
          statut: "terminee",
          progression: 1,
          copieActive: false,
          voileActif: false,
        };
        courante = finie;
        archiver(finie);
        return finie;
      }
      courante = {
        ...courante,
        progression: t,
        copieActive: scen.copieActive,
        voileActif: t < 1,
      };
      return courante;
    },

    /** Interrompt explicitement la transition en cours (ex. Échap, perte de focus, erreur réseau). */
    interrompre(raison = "interruption"): EtatNavigation | null {
      interrompreCourante(raison);
      return courante;
    },

    /**
     * Déclenche un Retour (même en pleine transition à 20, 50 ou 90 %).
     * Si la carte cible a disparu après filtrage, bascule immédiatement en `"lien"` sans voile résiduel.
     */
    retour(
      urlRetour: string,
      options: { carteVisible: boolean; mouvementReduit?: boolean; transitionNativeDisponible?: boolean },
    ): EtatNavigation {
      interrompreCourante("retour");
      const id = ++compteur;
      if (!options.carteVisible || options.mouvementReduit) {
        const immediate: EtatNavigation = {
          id,
          cibleUrl: urlRetour,
          proprietaire: "lien",
          statut: "terminee",
          direction: "retour",
          progression: 1,
          copieActive: false,
          voileActif: false,
        };
        courante = immediate;
        archiver(immediate);
        return immediate;
      }
      const proprietaire: ProprietaireTransition = options.transitionNativeDisponible ? "natif" : "vol-js";
      acquerirRessources(`retour:${id}`);
      const active: EtatNavigation = {
        id,
        cibleUrl: urlRetour,
        proprietaire,
        statut: "en-cours",
        direction: "retour",
        progression: 0,
        copieActive: true,
        voileActif: true,
      };
      courante = active;
      return active;
    },

    etat(): EtatNavigation | null {
      return courante;
    },

    historique(): readonly EtatNavigation[] {
      return historique;
    },

    /** Obligations linéaires encore actives (doit toujours être vide une fois au repos). */
    obligationsActives(): readonly RessourceTransition[] {
      return obligations.actives();
    },

    /** Trace complète des acquisitions et libérations (vérification de l'absence de fuite). */
    traceObligations(): readonly EvenementObligation<RessourceTransition>[] {
      return obligations.trace();
    },
  };
}
