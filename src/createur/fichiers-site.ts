/**
 * Créateur — ce qu'une page exportée charge par son adresse, sans que son HTML ni sa feuille ne le nomment : les atlas de
 * lettres du moteur, les modèles 3D et les photos employés. Lu par l'archive du Créateur (`export.ts`, navigateur) et par
 * l'export sur disque (`src/vitrine/site-disque.ts`).
 */
import type { Site } from "./model.ts";

/** Les atlas précalculés : sans eux, le moteur dessine ses lettres lui-même, un peu moins nettes. */
export const ATLAS_LETTRES: readonly string[] = ["msdf/display.json", ...["900-125", "800-112", "800-100"].flatMap((p) => ["", "-chiffres", "-rares"].map((s) => `msdf/${p}${s}.webp`)), "sdf/text.json", "sdf/text.webp"];
const MODELES_MAILLES = ["dragon", "dragon-xyz", "lapin", "armadillo", "bouddha", "lucy", "nefertiti", "spot"];

/** Les modèles 3D des blocs « objet » visibles. */
export function modelesSite(site: Site): string[] {
  const out = new Set<string>();
  for (const b of site.pages.flatMap((p) => p.blocks)) {
    if (b.hidden || b.type !== "objet") continue;
    const m = String(b.props.model);
    if (MODELES_MAILLES.includes(m)) out.add(`models/${m}.mesh.json`);
    if (m === "vase-glb") out.add("models/vase.glb");
  }
  return [...out];
}
