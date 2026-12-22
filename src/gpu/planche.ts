/**
 * Les photos de plusieurs composants dans un seul tableau de textures : chaque photo y a une couche, quel que soit le
 * nombre de composants qui la montrent (liquide, grille, galerie : le même pont).
 *
 * `tenir(photos)` rend les couches, dans l'ordre demandé, une fois les photos arrivées. Une photo déjà là n'est pas
 * rechargée. S'il manque des couches, le tableau est remplacé par un plus grand : `tableau()` donne toujours l'actuel,
 * à relire avant de dessiner. `rendre()` libère les couches que plus personne ne montre, puis le tableau avec la dernière.
 *
 * Pur : la carte graphique est dans `Outils` (src/gpu/photos.ts).
 */
export interface Outils<T, P> {
  cle(photo: P): string;
  creer(couches: number): T;
  /** Un tableau plus grand, avec les couches déjà là ; l'ancien est libéré. */
  agrandir(tableau: T, couches: number): T;
  detruire(tableau: T): void;
  /** Charge une photo. `vers` se relit juste avant chaque écriture : le tableau a pu grandir ; null, la photo n'est plus attendue. */
  charger(photo: P, vers: () => { tableau: T; couche: number } | null): Promise<void>;
  /** Couches au plus dans un tableau. */
  max: number;
}

export interface Tenue<T, P> {
  tableau(): T;
  /** La couche de chaque photo, dans l'ordre donné ; `ajouter` continue la liste. */
  readonly couches: readonly number[];
  /** D'autres photos, plus tard ; `reserve` : couches prises d'avance si le tableau doit grandir. */
  ajouter(photos: readonly P[], reserve?: number): Promise<void>;
  rendre(): void;
}

type Entree = { couche: number; usages: number; prete: Promise<void> };
type Planche<T> = { tableau: T; capacite: number; entrees: Map<string, Entree>; libres: number[] };

export function creerPlanches<T, P>(o: Outils<T, P>) {
  const planches = new Set<Planche<T>>();

  /** La planche qui peut recevoir ces clés : une qui existe, sinon une neuve. */
  function choisir(cles: ReadonlySet<string>): Planche<T> {
    for (const p of planches) {
      let neuves = 0;
      for (const c of cles) if (!p.entrees.has(c)) neuves++;
      if (p.entrees.size + neuves <= o.max) return p;
    }
    const capacite = Math.max(1, cles.size);
    const p: Planche<T> = { tableau: o.creer(capacite), capacite, entrees: new Map(), libres: Array.from({ length: capacite }, (_, i) => capacite - 1 - i) };
    planches.add(p);
    return p;
  }

  function reserver(p: Planche<T>, neuves: number, reserve: number) {
    if (neuves <= p.libres.length) return;
    const capacite = Math.min(o.max, p.capacite + neuves - p.libres.length + reserve);
    p.tableau = o.agrandir(p.tableau, capacite);
    for (let i = capacite - 1; i >= p.capacite; i--) p.libres.unshift(i);
    p.libres.sort((a, b) => b - a);
    p.capacite = capacite;
  }

  async function tenir(photos: readonly P[]): Promise<Tenue<T, P>> {
    const p = choisir(new Set(photos.map(o.cle)));
    const tenues = new Set<string>();
    const couches: number[] = [];
    let rendue = false;

    const rendre = () => {
      if (rendue) return;
      rendue = true;
      for (const cle of tenues) {
        const e = p.entrees.get(cle)!;
        if (--e.usages) continue;
        p.entrees.delete(cle);
        p.libres.push(e.couche);
      }
      p.libres.sort((a, b) => b - a);
      if (p.entrees.size || !planches.delete(p)) return;
      o.detruire(p.tableau);
    };

    const ajouter = async (nouvelles: readonly P[], reserve = 0) => {
      if (rendue) return;
      const cles = new Set(nouvelles.map(o.cle));
      const neuves = [...cles].filter((c) => !p.entrees.has(c)).length;
      if (p.entrees.size + neuves > o.max) throw new Error(`${p.entrees.size + neuves} photos pour ${o.max} couches`);
      reserver(p, neuves, reserve);
      const attentes: Promise<void>[] = [];
      for (const photo of nouvelles) {
        const cle = o.cle(photo);
        let e = p.entrees.get(cle);
        if (!e) {
          const neuve: Entree = { couche: p.libres.pop()!, usages: 0, prete: Promise.resolve() };
          p.entrees.set(cle, (e = neuve));
          neuve.prete = o.charger(photo, () => (p.entrees.get(cle) === neuve ? { tableau: p.tableau, couche: neuve.couche } : null));
        }
        if (!tenues.has(cle)) (tenues.add(cle), e.usages++);
        couches.push(e.couche);
        attentes.push(e.prete);
      }
      await Promise.all(attentes);
    };

    try {
      await ajouter(photos);
    } catch (e) {
      rendre();
      throw e;
    }
    return { tableau: () => p.tableau, couches, ajouter, rendre };
  }

  return {
    tenir,
    /** Couches réservées, toutes planches comprises. */
    get couches() {
      return [...planches].reduce((s, p) => s + p.capacite, 0);
    },
  };
}
