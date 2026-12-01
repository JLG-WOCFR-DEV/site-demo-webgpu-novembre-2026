/**
 * Déplacer des éléments sans qu'ils se croisent : relever ce qui est peint, poser l'état final, jouer l'écart (la
 * technique de GSAP Flip et de Motion « layout », sans l'animation de taille ni le changement de parent).
 *
 * Deux parties :
 *   - `planVague` (pure, testée sous node) : les retards d'une file d'éléments qui glissent sur un axe, la tête de
 *     file d'abord ;
 *   - `relever` et `jouerEcart` (DOM, minces) : les boîtes peintes, et l'animation de l'écart vers la place finale.
 *
 * La reprise est dans l'usage : relever avant d'interrompre (une animation en cours est peinte où elle en est), puis
 * jouer depuis là. Une vague interrompue repart donc de ce qui est à l'écran.
 */

/** Un élément de la file : sa position de départ (peinte) et d'arrivée sur l'axe, et sa longueur sur cet axe. */
export type Trajet = { depart: number; arrivee: number; longueur: number };

export type OptionsVague = {
  /** Écart entre deux départs successifs (ms). */
  ecart: number;
  /** Au plus tant d'écarts : au-delà, les éléments partent ensemble. */
  plafond: number;
  /**
   * La zone visible sur l'axe. Un élément de tête qui reste à plus d'une zone de marge, avant comme après, est posé
   * d'un coup (on ne le voit pas). Dès qu'un élément glisse, tous ceux qui le suivent glissent aussi : posé d'un coup
   * derrière un voisin encore en route, un élément passerait devant lui, et une vague reprise aussitôt les croiserait
   * dans la zone.
   */
  zone?: { debut: number; fin: number };
  /** En deçà de cet écart (px), l'élément est déjà à sa place. */
  seuil?: number;
};

/**
 * Les retards (ms) d'une file rangée dans l'ordre de l'axe ; `undefined` : l'élément ne glisse pas (absent du départ,
 * déjà en place, ou en tête de file loin de la zone). La tête de file part d'abord, dans le sens du mouvement : si
 * la file remonte, le premier ; si elle descend, le dernier. Chaque élément suit ainsi son voisin de tête sans passer
 * sur lui.
 */
export function planVague(trajets: readonly (Trajet | null | undefined)[], o: OptionsVague): (number | undefined)[] {
  const seuil = o.seuil ?? 0.5;
  const montee = trajets.some((t) => t && t.depart > t.arrivee + seuil);
  const proche = (p: number, l: number) => !o.zone || (p + l > 2 * o.zone.debut - o.zone.fin && p < 2 * o.zone.fin - o.zone.debut);
  const retards: (number | undefined)[] = trajets.map(() => undefined);
  let file = 0;
  let lancee = false;
  for (let k = 0; k < trajets.length; k++) {
    const rang = montee ? k : trajets.length - 1 - k;
    const t = trajets[rang];
    if (!t || Math.abs(t.depart - t.arrivee) < seuil) continue;
    if (!lancee && !proche(t.arrivee, t.longueur) && !proche(t.depart, t.longueur)) continue;
    lancee = true;
    retards[rang] = o.ecart * Math.min(o.plafond, file++);
  }
  return retards;
}

/** Les boîtes peintes des éléments, animations en cours comprises. */
export function relever<T extends Element>(elements: Iterable<T>) {
  const boites = new Map<T, DOMRect>();
  for (const el of elements) boites.set(el, el.getBoundingClientRect());
  return boites;
}

/** Une animation : élément, images clés, durée, retard. */
export type Jouer = (el: Element, images: Keyframe[], duree: number, retard?: number) => void;

/**
 * Jouer l'écart `dx`, `dy` (départ − arrivée, px) jusqu'à la place finale, déjà posée. `opacite` : l'opacité peinte au
 * départ, s'il faut aussi la ramener à 1. `jouer` lance l'animation (et annule la précédente du même élément).
 */
export function jouerEcart(jouer: Jouer, el: Element, dx: number, dy: number, duree: number, o: { retard?: number; opacite?: number } = {}) {
  // Sans écart (mouvement réduit), aucune transformation : l'opacité seule.
  const immobile = dx === 0 && dy === 0;
  const depart: Keyframe = immobile ? {} : { transform: dx === 0 ? `translateY(${dy}px)` : `translate(${dx}px,${dy}px)` };
  const fin: Keyframe = immobile ? {} : { transform: "none" };
  if (o.opacite !== undefined) {
    depart.opacity = o.opacite;
    fin.opacity = 1;
  }
  jouer(el, [depart, fin], duree, o.retard ?? 0);
}
