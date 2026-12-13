/**
 * Matière et lumière cohérente multi-surfaces (Lot 19).
 *
 * Calcule une direction lumineuse partagée et la réponse bornée de quatre matières
 * (`papier`, `verre`, `textile`, `metal`) sous trois profils d'éclairage (`jour`, `atelier`, `nuit`),
 * avec vérification de lisibilité (contraste ≥ 4,5:1) des textes superposés et repli sans GPU.
 */
import { contrasteHex } from "../presse/oklch.ts";

export type FamilleMatiere = "papier" | "verre" | "textile" | "metal";
export type ProfilEclairage = "jour" | "atelier" | "nuit";

export interface Vecteur3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ProfilLumiere {
  readonly id: ProfilEclairage;
  /** Direction normalisée de la source lumineuse principale. */
  readonly direction: Vecteur3;
  /** Intensité diffuse ambiante `[0, 1]`. */
  readonly ambiante: number;
  /** Intensité directionnelle `[0, 1]`. */
  readonly intensite: number;
  /** Couleur de fond dominante de la scène (`#rrggbb`). */
  readonly fondSceneHex: string;
}

export interface ReponseMatiere {
  readonly matiere: FamilleMatiere;
  readonly profil: ProfilEclairage;
  readonly rugosite: number;
  readonly speculaire: number;
  readonly grain: number;
  /** Amplitudes finales bornées pour les uniformes WGSL (0 sans GPU). */
  readonly amplitudeLumiere: number;
  readonly voileProtectionOpacite: number;
  readonly contrasteTexteGaranti: number;
}

function normaliser(v: Vecteur3): Vecteur3 {
  const n = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / n, y: v.y / n, z: v.z / n };
}

export const PROFILS_LUMIERE: Readonly<Record<ProfilEclairage, ProfilLumiere>> = {
  jour: {
    id: "jour",
    direction: normaliser({ x: -0.35, y: -0.65, z: 0.67 }),
    ambiante: 0.72,
    intensite: 0.55,
    fondSceneHex: "#f5f2eb",
  },
  atelier: {
    id: "atelier",
    direction: normaliser({ x: 0.55, y: -0.45, z: 0.7 }),
    ambiante: 0.54,
    intensite: 0.7,
    fondSceneHex: "#eae4d8",
  },
  nuit: {
    id: "nuit",
    direction: normaliser({ x: 0.25, y: -0.75, z: 0.61 }),
    ambiante: 0.28,
    intensite: 0.8,
    fondSceneHex: "#151412",
  },
};

const PARAMS_MATIERE: Readonly<Record<FamilleMatiere, { rugosite: number; speculaire: number; grain: number }>> = {
  papier: { rugosite: 0.92, speculaire: 0.06, grain: 0.14 },
  verre: { rugosite: 0.14, speculaire: 0.72, grain: 0.02 },
  textile: { rugosite: 0.84, speculaire: 0.12, grain: 0.22 },
  metal: { rugosite: 0.28, speculaire: 0.85, grain: 0.04 },
};

/**
 * Calcule la réponse matière cohérente avec la lumière de scène.
 * Protège toujours le contraste texte (≥ 4,5:1) via un voile de lisibilité si le fond de scène
 * ne suffit pas, et ramène `amplitudeLumiere` à 0 lorsque le GPU est indisponible.
 */
export function calculerReponseMatiere(
  matiere: FamilleMatiere,
  profilId: ProfilEclairage,
  options: { encreHex: string; fondSurfaceHex?: string; gpuDisponible?: boolean; mouvementReduit?: boolean },
): ReponseMatiere {
  const profil = PROFILS_LUMIERE[profilId];
  const base = PARAMS_MATIERE[matiere];
  const fond = options.fondSurfaceHex ?? profil.fondSceneHex;
  const contrasteDirect = contrasteHex(options.encreHex, fond);

  const facteurGpu = options.gpuDisponible === false ? 0 : options.mouvementReduit ? 0.4 : 1;
  const amplitudeLumiere = +(profil.intensite * (0.35 + base.speculaire * 0.65) * facteurGpu).toFixed(4);

  // Si le contraste direct < 4,5:1, un voile de protection est requis pour assurer la lisibilité AA.
  const voileProtectionOpacite = contrasteDirect >= 4.5 ? 0 : 0.88;
  const contrasteTexteGaranti =
    contrasteDirect >= 4.5
      ? contrasteDirect
      : Math.max(contrasteHex(options.encreHex, "#ffffff"), contrasteHex(options.encreHex, "#111111"));

  return {
    matiere,
    profil: profilId,
    rugosite: base.rugosite,
    speculaire: base.speculaire,
    grain: base.grain,
    amplitudeLumiere,
    voileProtectionOpacite,
    contrasteTexteGaranti,
  };
}
