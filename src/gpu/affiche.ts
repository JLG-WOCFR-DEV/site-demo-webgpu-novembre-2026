/**
 * L'affiche d'une scène : une image fixe posée sur la toile (tools/affiches.mjs), qui tient la place de la scène pendant
 * que les shaders se compilent, et la remplace sans WebGPU. La toile la fait disparaître à son premier dessin.
 *
 *   <canvas …></canvas><img class="affiche" src="./affiches/….webp" alt="">
 *   canvas[data-peinte] ~ .affiche { display: none; }
 */
export const peindre = (toile: HTMLCanvasElement) => {
  if (estPeinte(toile)) return;
  toile.dataset.peinte = "";
  // Dans l'image même du dessin : c'est le seul moment où la toile peut être copiée (l'export du Créateur).
  toile.dispatchEvent(new Event("presse:peinte"));
};
export const estPeinte = (toile: HTMLCanvasElement) => toile.dataset.peinte !== undefined;
