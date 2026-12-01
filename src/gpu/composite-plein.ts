/**
 * Lot 7b : quelles pipelines de composition une image demande. Le module `COMPOSITE` (wgsl.ts) a quatre groupes
 * d'effets coûteux à compiler (`COMPOSITE_GROUPES`), chacun derrière une constante surchargeable. Une pipeline se
 * désigne par un masque de groupes (bit i = `COMPOSITE_GROUPES[i]`) : 0, la légère, sert la première image en
 * quelques centaines de ms ; les autres ne se compilent que si une plaque proche de l'écran, ou un effet Canvas UI
 * choisi, en a besoin. La légère rend chaque pixel comme la complète tant que l'image n'en demande aucun : ce sont les
 * seuls appels que les constantes écartent.
 *
 * Module sans DOM ni GPU : lu par le moteur à chaque image, et par les tests.
 */
import { CUI_AT } from "./tampons.ts";
import { COMPOSITE_GROUPES, MAX_STAGES } from "./wgsl.ts";

export const FILTRES = 1;
export const PAPER = 2;
export const MATIERES = 4;
export const CUI = 8;
export const TOUS = FILTRES | PAPER | MATIERES | CUI;

/** Décalages (flottants) des plaques dans `Post` : rectangles, puis types (type + 16 × couche de traces). */
export const STAGES_AT = 28;
export const KINDS_AT = STAGES_AT + MAX_STAGES * 4;

/** Le groupe qu'un type de plaque demande (`STAGE_KIND` d'engine.ts), 0 si la pipeline légère suffit. */
export function groupeDuType(k: number): number {
  if (k > 2.5 && k < 3.5) return FILTRES;
  if (k > 3.5 && k < 9.5) return MATIERES;
  if (k > 11.5 && k < 12.5) return PAPER;
  return 0;
}

/** Le masque de groupes qu'une image décrite par ces uniformes `Post` demande. */
export function masqueComposition(post: Float32Array): number {
  let m = post[CUI_AT]! > 0.5 ? CUI : 0;
  for (let i = 0; i < MAX_STAGES; i++) {
    if (!(post[STAGES_AT + i * 4 + 2]! > 0)) continue;
    const raw = post[KINDS_AT + i]!;
    m |= groupeDuType(raw - Math.floor(raw / 16) * 16);
  }
  return m;
}

/** Les constantes de pipeline d'un masque : 1 pour les groupes compris, 0 pour les autres. */
export function constantesComposition(masque: number): Record<string, number> {
  return Object.fromEntries(COMPOSITE_GROUPES.map((nom, i) => [nom, masque & (1 << i) ? 1 : 0]));
}

const bits = (m: number) => {
  let n = 0;
  for (let x = m; x; x &= x - 1) n++;
  return n;
};

/**
 * Parmi les pipelines prêtes (masques), celle qui sert le mieux le masque demandé : une qui le couvre, la plus
 * petite ; sinon celle qui en couvre le plus (les groupes absents manquent à l'image, le contenu reste). Jamais vide :
 * la légère (0) est toujours prête.
 */
export function meilleureComposition(pretes: Iterable<number>, voulu: number): number {
  let choix = 0;
  let couvre = false;
  for (const m of pretes) {
    const c = (m & voulu) === voulu;
    if (c && (!couvre || bits(m) < bits(choix))) [choix, couvre] = [m, true];
    else if (!couvre && bits(m & voulu) > bits(choix & voulu)) choix = m;
  }
  return choix;
}
