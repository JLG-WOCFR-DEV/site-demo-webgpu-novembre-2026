/**
 * Le seuil du halo (« bloom ») : ce qui, dans la scène, est assez clair pour rayonner.
 *
 * Le papier ne rayonne jamais : le seuil est au-dessus de sa composante la plus forte (l'extraction de `BLOOM`
 * compare `max(r, g, b)`). Sur un papier sombre, « juste au-dessus du papier » laisserait passer toute la page : la
 * photo s'ajoute alors à elle-même et vire au blanc. Le seuil ne descend donc jamais sous `PLANCHER_HALO` : la nuit,
 * seules les hautes lumières rayonnent (le texte clair, un ciel, une braise).
 */
export const PLANCHER_HALO = 0.82;
/** Demi-largeur du genou : l'extraction commence en douceur `GENOU_HALO` sous le seuil. */
export const GENOU_HALO = 0.02;

/** `[seuil, genou]` pour un papier donné (composantes 0–1, telles que la scène les écrit). */
export function seuilHalo(papier: ArrayLike<number>, marge: number): [seuil: number, genou: number] {
  return [Math.max(papier[0]!, papier[1]!, papier[2]!, PLANCHER_HALO) + marge, GENOU_HALO];
}

/** Part d'une couleur qui passe dans le halo : la même formule que `fs_prefilter` (wgsl.ts), pour les tests. */
export function partHalo(couleur: ArrayLike<number>, seuil: number, genou: number): number {
  const b = Math.max(couleur[0]!, couleur[1]!, couleur[2]!);
  const k = Math.max(genou, 1e-4);
  const doux = Math.min(Math.max(b - seuil + k, 0), 2 * k) ** 2 / (4 * k);
  return Math.max(doux, b - seuil) / Math.max(b, 1e-4);
}
