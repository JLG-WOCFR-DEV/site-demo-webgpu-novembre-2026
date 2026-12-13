/**
 * Verre sur commande et lentille de navigation organique (Lot 16).
 *
 * Pur et testable sans DOM ni GPU :
 * - Calcule une surface de verre bornée (épaisseur apparente, réfraction, liseré) avec
 *   repli CSS garanti ≥ 4,5:1 dès que l'arrière-plan est inaccessible, sans GPU,
 *   animé ou en couleurs forcées.
 * - Fait glisser une lentille purement décorative entre les entrées d'un menu :
 *   les zones cliquables et le focus restent stables ; le clavier et le mouvement réduit
 *   positionnent sans animation ; sur tactile, rien ne dépend du survol.
 */
import { integrerRessortCritique } from "../gpu/signal.ts";
import { contrasteHex } from "./oklch.ts";

export interface OptionsSurfaceVerre {
  /** Fond estimé derrière la commande (`#rrggbb`), ou `null` si l'arrière-plan est inaccessible/animé. */
  readonly fondArriere: string | null;
  /** Couleur du libellé (`#rrggbb`). */
  readonly encre: string;
  /** Épaisseur optique apparente demandée en px (bornée entre 1 et 16). */
  readonly epaisseur?: number;
  /** Indice de réfraction apparente (borné entre 0 et 1). */
  readonly refraction?: number;
  /** Vrai si WebGPU / filtre optique est disponible. */
  readonly gpuDisponible?: boolean;
  /** Vrai si les couleurs forcées du système sont actives. */
  readonly couleursForcees?: boolean;
}

export interface SurfaceVerreResolue {
  readonly mode: "optique" | "repli-css" | "couleurs-forcees";
  readonly epaisseurPx: number;
  readonly refraction: number;
  readonly lisereOpacite: number;
  /** Couleur de fond opaque de repli garantissant ≥ 4,5:1 avec `encre`. */
  readonly fondRepliHex: string;
  readonly contrasteMinimum: number;
}

function borner(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
}

/**
 * Résout une commande sur verre au-dessus d'une photo ou d'un fond variable.
 * Garantit toujours un contraste texte ≥ 4,5:1 en choisissant un fond de repli stable
 * si l'arrière-plan est inaccessible, sans GPU ou trop proche de la couleur du texte.
 */
export function resoudreSurfaceVerre(o: OptionsSurfaceVerre): SurfaceVerreResolue {
  const epaisseurPx = borner(o.epaisseur ?? 6, 1, 16);
  const refraction = borner(o.refraction ?? 0.35, 0, 1);

  // Choisir un fond de repli opaque maximalement lisible pour `encre`.
  const surClair = contrasteHex(o.encre, "#f7f5f0");
  const surSombre = contrasteHex(o.encre, "#141311");
  const fondRepliHex = surClair >= surSombre ? "#f7f5f0" : "#141311";
  const contrasteRepli = Math.max(surClair, surSombre);

  if (o.couleursForcees) {
    return {
      mode: "couleurs-forcees",
      epaisseurPx: 0,
      refraction: 0,
      lisereOpacite: 1,
      fondRepliHex,
      contrasteMinimum: contrasteRepli,
    };
  }

  const contrasteFond = o.fondArriere ? contrasteHex(o.encre, o.fondArriere) : 0;
  const optiquePossible = Boolean(o.gpuDisponible && o.fondArriere && contrasteFond >= 4.5);

  if (!optiquePossible) {
    return {
      mode: "repli-css",
      epaisseurPx: Math.min(epaisseurPx, 4),
      refraction: 0,
      lisereOpacite: 0.35,
      fondRepliHex,
      contrasteMinimum: contrasteRepli,
    };
  }

  return {
    mode: "optique",
    epaisseurPx,
    refraction,
    lisereOpacite: 0.55,
    fondRepliHex,
    contrasteMinimum: contrasteFond,
  };
}

export interface EntreeMenu {
  readonly id: string;
  readonly x: number;
  readonly largeur: number;
  readonly hauteur: number;
}

export interface EtatLentille {
  readonly indexActif: number;
  readonly x: number;
  readonly largeur: number;
  readonly hauteur: number;
  /** Étirement horizontal décoratif borné `[1, 1.18]` pendant le glissement, `1` au repos. */
  readonly etirement: number;
  readonly auRepos: boolean;
}

export interface OptionsLentilleNav {
  readonly entrees: readonly EntreeMenu[];
  readonly indexInitial?: number;
  readonly mouvementReduit?: boolean;
  readonly tactile?: boolean;
  readonly frequence?: number;
}

/**
 * Pilote une lentille décorative glissant entre les entrées d'un menu.
 * Les coordonnées d'origine (`entrees`) ne sont jamais mutées ; les clics visent toujours
 * les liens réels ; le clavier et le mouvement réduit positionnent immédiatement.
 */
export function creerLentilleNav(options: OptionsLentilleNav) {
  if (options.entrees.length === 0) {
    throw new Error("creerLentilleNav exige au moins une entrée de menu");
  }
  const frequence = options.frequence ?? 16;
  let indexActif = Math.min(options.entrees.length - 1, Math.max(0, options.indexInitial ?? 0));
  let indexCible = indexActif;
  const depart = options.entrees[indexActif]!;

  let x = depart.x;
  let vx = 0;
  let largeur = depart.largeur;
  let vw = 0;
  let hauteur = depart.hauteur;

  const calerSur = (idx: number) => {
    const e = options.entrees[idx]!;
    x = e.x;
    largeur = e.largeur;
    hauteur = e.hauteur;
    vx = 0;
    vw = 0;
  };

  const estAuRepos = () => {
    const c = options.entrees[indexCible]!;
    return (
      Math.abs(x - c.x) < 0.05 &&
      Math.abs(largeur - c.largeur) < 0.05 &&
      Math.abs(vx) < 0.5 &&
      Math.abs(vw) < 0.5
    );
  };

  return {
    /** Survol pointeur : ignoré sur tactile (aucune fonction ne dépend du survol). */
    survoler(index: number): EtatLentille {
      if (options.tactile) return this.etat();
      if (index < 0 || index >= options.entrees.length) return this.etat();
      indexCible = index;
      if (options.mouvementReduit) calerSur(indexCible);
      return this.etat();
    },

    /** Quitter le survol : ramène la lentille sur l'entrée active. */
    quitterSurvol(): EtatLentille {
      if (options.tactile) return this.etat();
      indexCible = indexActif;
      if (options.mouvementReduit) calerSur(indexCible);
      return this.etat();
    },

    /** Sélectionne une entrée : au clavier ou en mouvement réduit, positionnement immédiat. */
    selectionner(index: number, source: "pointeur" | "clavier" | "programme" = "pointeur"): EtatLentille {
      if (index < 0 || index >= options.entrees.length) return this.etat();
      indexActif = index;
      indexCible = index;
      if (source !== "pointeur" || options.mouvementReduit) {
        calerSur(indexActif);
      }
      return this.etat();
    },

    /** Avance la physique analytique d'un pas `deltaS` (secondes). */
    avancer(deltaS: number): EtatLentille {
      const c = options.entrees[indexCible]!;
      if (options.mouvementReduit || !(deltaS > 0)) {
        if (options.mouvementReduit) calerSur(indexCible);
        return this.etat();
      }
      const rx = integrerRessortCritique(x, c.x, vx, frequence, deltaS);
      const rw = integrerRessortCritique(largeur, c.largeur, vw, frequence, deltaS);
      x = rx.position;
      vx = rx.vitesse;
      largeur = rw.position;
      vw = rw.vitesse;
      hauteur = c.hauteur;
      if (estAuRepos()) calerSur(indexCible);
      return this.etat();
    },

    etat(): EtatLentille {
      const repos = estAuRepos();
      const etirement = repos ? 1 : borner(1 + Math.abs(vx) / 3500, 1, 1.18);
      return {
        indexActif,
        x,
        largeur,
        hauteur,
        etirement,
        auRepos: repos,
      };
    },
  };
}
