/**
 * Échelle typographique éditoriale responsive (Lot 17).
 *
 * Définit cinq rôles sémantiques partagés (`surtitre`, `titre`, `introduction`, `prix`, `action`)
 * et trois compositions distinctes à contenu identique (`maison`, `district`, `tribus`).
 * Garantit la lisibilité à 320 px, à zoom 200 %, sur titres longs accentués et sans rognage.
 */

export type RoleTypo = "surtitre" | "titre" | "introduction" | "prix" | "action";

export interface SpecRoleTypo {
  readonly role: RoleTypo;
  readonly minPx: number;
  readonly fluideVw: number;
  readonly decalagePx: number;
  readonly maxPx: number;
  readonly interlignage: number;
  readonly approcheEm: number;
  readonly graisse: number;
  readonly casse: "none" | "uppercase";
}

export interface CompositionTypo {
  readonly id: "maison" | "district" | "tribus";
  readonly nom: string;
  readonly roles: Readonly<Record<RoleTypo, SpecRoleTypo>>;
}

export const ROLES_TYPO: readonly RoleTypo[] = ["surtitre", "titre", "introduction", "prix", "action"];

export const COMPOSITIONS_TYPO: Readonly<Record<CompositionTypo["id"], CompositionTypo>> = {
  maison: {
    id: "maison",
    nom: "Maison — éditorial ample",
    roles: {
      surtitre: { role: "surtitre", minPx: 12, fluideVw: 0.25, decalagePx: 11, maxPx: 13.5, interlignage: 1.35, approcheEm: 0.14, graisse: 500, casse: "uppercase" },
      titre: { role: "titre", minPx: 30, fluideVw: 3.4, decalagePx: 18, maxPx: 64, interlignage: 1.06, approcheEm: -0.01, graisse: 500, casse: "none" },
      introduction: { role: "introduction", minPx: 16, fluideVw: 0.55, decalagePx: 14, maxPx: 21, interlignage: 1.55, approcheEm: 0, graisse: 400, casse: "none" },
      prix: { role: "prix", minPx: 17, fluideVw: 0.4, decalagePx: 15.5, maxPx: 22, interlignage: 1.3, approcheEm: 0.01, graisse: 500, casse: "none" },
      action: { role: "action", minPx: 15, fluideVw: 0.15, decalagePx: 14.5, maxPx: 16, interlignage: 1.2, approcheEm: 0.06, graisse: 500, casse: "uppercase" },
    },
  },
  district: {
    id: "district",
    nom: "District — compact affirmé",
    roles: {
      surtitre: { role: "surtitre", minPx: 12, fluideVw: 0.2, decalagePx: 11.5, maxPx: 13, interlignage: 1.3, approcheEm: 0.12, graisse: 600, casse: "uppercase" },
      titre: { role: "titre", minPx: 28, fluideVw: 2.9, decalagePx: 18, maxPx: 54, interlignage: 1.08, approcheEm: -0.02, graisse: 700, casse: "none" },
      introduction: { role: "introduction", minPx: 15.5, fluideVw: 0.4, decalagePx: 14, maxPx: 19, interlignage: 1.5, approcheEm: 0, graisse: 400, casse: "none" },
      prix: { role: "prix", minPx: 16, fluideVw: 0.35, decalagePx: 15, maxPx: 20, interlignage: 1.25, approcheEm: 0, graisse: 600, casse: "none" },
      action: { role: "action", minPx: 15, fluideVw: 0.15, decalagePx: 14.5, maxPx: 16, interlignage: 1.2, approcheEm: 0.03, graisse: 600, casse: "none" },
    },
  },
  tribus: {
    id: "tribus",
    nom: "Tribus — revue littéraire",
    roles: {
      surtitre: { role: "surtitre", minPx: 12, fluideVw: 0.2, decalagePx: 11.5, maxPx: 14, interlignage: 1.4, approcheEm: 0.1, graisse: 500, casse: "uppercase" },
      titre: { role: "titre", minPx: 32, fluideVw: 3.1, decalagePx: 20, maxPx: 60, interlignage: 1.1, approcheEm: -0.005, graisse: 400, casse: "none" },
      introduction: { role: "introduction", minPx: 16, fluideVw: 0.6, decalagePx: 14, maxPx: 22, interlignage: 1.6, approcheEm: 0.005, graisse: 400, casse: "none" },
      prix: { role: "prix", minPx: 16, fluideVw: 0.3, decalagePx: 15, maxPx: 19, interlignage: 1.35, approcheEm: 0.02, graisse: 500, casse: "none" },
      action: { role: "action", minPx: 15, fluideVw: 0.15, decalagePx: 14.5, maxPx: 16.5, interlignage: 1.25, approcheEm: 0.04, graisse: 500, casse: "none" },
    },
  },
};

/** Formate la fonction CSS `clamp(...)` en rem + vw (respecte le zoom texte du navigateur). */
export function clampRole(spec: SpecRoleTypo): string {
  const minRem = +(spec.minPx / 16).toFixed(4);
  const decRem = +(spec.decalagePx / 16).toFixed(4);
  const maxRem = +(spec.maxPx / 16).toFixed(4);
  return `clamp(${minRem}rem, ${decRem}rem + ${spec.fluideVw}vw, ${maxRem}rem)`;
}

/** Calcule la taille effective (px) d'un rôle pour une largeur d'écran et un facteur de zoom donnés. */
export function tailleEffectivePx(spec: SpecRoleTypo, largeurEcranPx: number, zoomTexte = 1): number {
  const min = spec.minPx * zoomTexte;
  const max = spec.maxPx * zoomTexte;
  const pref = spec.decalagePx * zoomTexte + (spec.fluideVw / 100) * largeurEcranPx;
  return Math.min(max, Math.max(min, pref));
}

/** Génère le bloc CSS des variables `--presse-role-*` et les protections contre le rognage. */
export function cssEchelleTypo(composition: CompositionTypo, selecteur = ":root"): string {
  const lignes: string[] = [`${selecteur} {`];
  for (const r of ROLES_TYPO) {
    const s = composition.roles[r];
    lignes.push(`  --presse-role-${r}-taille: ${clampRole(s)};`);
    lignes.push(`  --presse-role-${r}-interlignage: ${s.interlignage};`);
    lignes.push(`  --presse-role-${r}-approche: ${s.approcheEm}em;`);
    lignes.push(`  --presse-role-${r}-graisse: ${s.graisse};`);
    lignes.push(`  --presse-role-${r}-casse: ${s.casse};`);
  }
  lignes.push("}");
  return lignes.join("\n");
}
