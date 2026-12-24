/**
 * Lot 7b : quelles pipelines de composition une image demande. Le module `composite(masque)` (wgsl.ts) n'écrit que les
 * groupes d'effets du masque (`GROUPES`). Celle de la première image n'a que ce que la page montre en arrivant ; les
 * autres petits groupes se compilent ensuite, les gros (`LOURDS`) seulement si une plaque proche de l'écran, ou un
 * effet Canvas UI choisi, en a besoin. Une pipeline rend chaque pixel comme la complète tant que l'image ne demande
 * aucun groupe qui lui manque.
 *
 * Module sans DOM ni GPU : lu par le moteur à chaque image, et par les tests.
 */
import { A11Y_AT, CREASE_AT, CUI_AT, GRID_AT, MATTER_AT, PRINT_AT, TEAR_AT } from "./tampons.ts";
import { GROUPES, MAX_STAGES, TOUS } from "./wgsl.ts";

export { TOUS };
export const { FILTRES, PAPER, MATIERES, CUI, IMPRESSION, TRAME, RARES } = GROUPES;
/** Longs à compiler (une à trois secondes ensemble) : jamais sans besoin. */
export const LOURDS = FILTRES | PAPER | MATIERES | CUI;
/** Courts (un quart de seconde ensemble) : compilés d'office après la première image. */
export const PETITS = IMPRESSION | TRAME | RARES;

/** Décalages (flottants) dans `Post` : trame allumée ; plaques, rectangles puis types (type + 16 × couche de traces). */
export const TRAME_AT = 10;
export const STAGES_AT = 28;
export const KINDS_AT = STAGES_AT + MAX_STAGES * 4;

/** Le groupe qu'un type de plaque demande (`STAGE_KIND` d'engine.ts), 0 si aucun. */
export function groupeDuType(k: number): number {
  if (k > 0.5 && k < 2.5) return TRAME;
  if (k > 2.5 && k < 3.5) return FILTRES;
  if (k > 3.5 && k < 9.5) return MATIERES;
  if (k > 10.5 && k < 11.5) return RARES;
  if (k > 11.5 && k < 12.5) return PAPER;
  return 0;
}

/** Le masque de groupes qu'une image décrite par ces uniformes `Post` demande : les conditions mêmes du shader. */
export function masqueComposition(post: Float32Array): number {
  let m = post[CUI_AT]! > 0.5 ? CUI : 0;
  for (let i = 0; i < MAX_STAGES; i++) {
    if (!(post[STAGES_AT + i * 4 + 2]! > 0)) continue;
    const raw = post[KINDS_AT + i]!;
    const g = groupeDuType(raw - Math.floor(raw / 16) * 16);
    if (g === TRAME && !(post[TRAME_AT]! > 0.5)) continue;
    // Poussière : rien à dessiner tant que la désintégration n'a pas commencé.
    if (g === RARES && !(post[MATTER_AT + 3]! > 0.001)) continue;
    m |= g;
  }
  // Une impression sans chapitre à l'écran laisse tout imprimé.
  if (post[PRINT_AT + 2]! > 0.5 && post[PRINT_AT]! > 0.5) m |= IMPRESSION;
  if (post[MATTER_AT + 2]! > 0.5 || post[CREASE_AT]! > 0.5 || post[TEAR_AT]! > 0.5 || post[A11Y_AT]! >= 0.5 || post[GRID_AT]! > 0.5) m |= RARES;
  return m;
}

const bits = (m: number) => {
  let n = 0;
  for (let x = m; x; x &= x - 1) n++;
  return n;
};

/**
 * Parmi les pipelines prêtes (masques), celle qui sert le mieux le masque demandé : une qui le couvre, la plus
 * petite ; sinon celle qui en couvre le plus (les groupes absents manquent à l'image, le contenu reste). Jamais vide :
 * celle de la première image est toujours prête.
 */
export function meilleureComposition(pretes: Iterable<number>, voulu: number): number {
  let choix = -1;
  let couvre = false;
  for (const m of pretes) {
    const c = (m & voulu) === voulu;
    if (choix < 0) [choix, couvre] = [m, c];
    else if (c && (!couvre || bits(m) < bits(choix))) [choix, couvre] = [m, true];
    else if (!couvre && bits(m & voulu) > bits(choix & voulu)) choix = m;
  }
  return choix;
}
