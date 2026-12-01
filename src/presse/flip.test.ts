import { test } from "node:test";
import assert from "node:assert/strict";
import { planVague, type Trajet } from "./flip.ts";

/* La vague de Folio : 380 ms sur la courbe de sortie, 30 ms d'écart, 8 au plus. */
const DUREE = 380;
const ECART = 30;
const PLAFOND = 8;
const ZONE = { debut: 0, fin: 600 };

/** cubic-bezier(x1, y1, x2, y2) échantillonnée comme le navigateur : x(s) = t résolu par dichotomie, puis y(s). */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const b = (a: number, c: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * c * s * s * (1 - s) + s ** 3;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (b(x1, x2, m) < t) lo = m;
      else hi = m;
    }
    return b(y1, y2, (lo + hi) / 2);
  };
}
const sortie = bezier(0.23, 1, 0.32, 1);

type File = { depart: number[]; arrivee: number[]; longueur: number[] };

/** Une colonne de `n` éléments de hauteur `h` séparés de `g`, en haut à `y0`. */
const colonne = (n: number, y0: number, h = 88, g = 16) => Array.from({ length: n }, (_, i) => y0 + i * (h + g));

/** Les positions peintes à l'instant `t` (ms) : chaque élément animé glisse de son départ à son arrivée. */
function peint(f: File, retards: (number | undefined)[], t: number) {
  return f.arrivee.map((a, i) => {
    const r = retards[i];
    if (r === undefined) return a;
    return a + (f.depart[i]! - a) * (1 - sortie((t - r) / DUREE));
  });
}

/** Le premier chevauchement visible entre deux voisins pendant la vague, ou null. */
function chevauchement(f: File, retards: (number | undefined)[], jusqua = DUREE + ECART * PLAFOND) {
  for (let t = 0; t <= jusqua; t += 2) {
    const p = peint(f, retards, t);
    for (let k = 1; k < p.length; k++) {
      // La partie commune des deux boîtes, si elle existe et touche la zone.
      const haut = Math.max(p[k - 1]!, p[k]!, ZONE.debut);
      const bas = Math.min(p[k - 1]! + f.longueur[k - 1]!, p[k]! + f.longueur[k]!, ZONE.fin);
      if (bas - haut > 0.5) return { t, k, precedent: p[k - 1], courant: p[k] };
    }
  }
  return null;
}

const trajets = (f: File): Trajet[] => f.depart.map((d, i) => ({ depart: d, arrivee: f.arrivee[i]!, longueur: f.longueur[i]! }));
const plan = (f: File) => planVague(trajets(f), { ecart: ECART, plafond: PLAFOND, zone: ZONE });

test("vague : la tête de file d'abord, dans le sens du mouvement, 8 écarts au plus", () => {
  const n = 12;
  const arrivee = colonne(n, 0);
  const longueur = arrivee.map(() => 88);
  const monte = plan({ depart: arrivee.map((a) => a + 300), arrivee, longueur });
  assert.deepEqual(monte, [0, 30, 60, 90, 120, 150, 180, 210, 240, 240, 240, 240]);
  const descend = plan({ depart: arrivee.map((a) => a - 300), arrivee, longueur });
  assert.equal(descend[n - 1], 0);
  assert.equal(descend[n - 2], 30);
  assert.equal(descend[0], 240);
});

test("vague : déjà en place, absent du départ ou en tête loin de la zone, l'élément ne glisse pas", () => {
  const r = planVague(
    [
      { depart: -3000, arrivee: -4000, longueur: 50 },
      { depart: 10, arrivee: 10.2, longueur: 50 },
      null,
      { depart: 400, arrivee: 100, longueur: 50 },
      { depart: 5000, arrivee: 4000, longueur: 50 },
    ],
    { ecart: 30, plafond: 8, zone: ZONE },
  );
  // En montée, la tête est en haut : le premier, loin au-dessus, est posé d'un coup ; le dernier, loin en dessous
  // mais derrière un élément qui glisse, glisse aussi.
  assert.deepEqual(r, [undefined, undefined, undefined, 0, 30]);
});

test("vague : aucun élément ne passe sur son voisin (files montantes et descendantes, hors champ compris)", () => {
  for (const n of [3, 8, 20, 40]) {
    for (const delta of [-2400, -700, -260, -104, -40, 40, 104, 260, 700, 2400]) {
      for (const y0 of [-1500, -300, 0, 250]) {
        const arrivee = colonne(n, y0);
        const f = { depart: arrivee.map((a) => a + delta), arrivee, longueur: arrivee.map(() => 88) };
        const c = chevauchement(f, plan(f));
        assert.equal(c, null, `n ${n}, écart ${delta}, haut ${y0} : ${JSON.stringify(c)}`);
      }
    }
  }
});

test("vague : des éléments immobiles au milieu de la file ne la font pas se croiser", () => {
  // Un trou se referme au-dessus d'éléments qui ne bougent pas : seuls ceux d'au-dessus descendent ; un autre
  // s'ouvre en dessous : ceux d'en dessous descendent aussi.
  const n = 16;
  const arrivee = colonne(n, 0);
  for (const trou of [104, 312]) {
    const depart = arrivee.map((a, i) => (i < 5 ? a - trou : i < 9 ? a : a - trou));
    // Départ valide : les cinq premiers remontés, les suivants en place, puis les derniers remontés aussi.
    const f = { depart, arrivee, longueur: arrivee.map(() => 88) };
    assert.equal(chevauchement(f, plan(f)), null, `trou ${trou}`);
    const fm = { depart: arrivee.map((a, i) => (i < 5 || i >= 9 ? a + trou : a)), arrivee, longueur: f.longueur };
    // En montée, la tête de chaque groupe part d'abord ; les immobiles ne consomment pas d'écart.
    const r = plan(fm);
    assert.deepEqual(r.slice(4, 10), [120, undefined, undefined, undefined, undefined, 150]);
  }
});

test("vague : reprise — repartir des positions peintes d'une vague interrompue, sans croisement", () => {
  const n = 24;
  const longueur = Array.from({ length: n }, () => 88);
  for (const [d1, d2] of [
    [520, 520],
    [520, -520],
    [208, 1040],
    [-312, -104],
    [-312, 624],
  ] as const) {
    for (const coupe of [20, 60, 120, 200, 300]) {
      const e1 = colonne(n, -400);
      const f1 = { depart: e1.map((a) => a + d1), arrivee: e1, longueur };
      const p = peint(f1, plan(f1), coupe);
      // La sélection change encore : la nouvelle arrivée est décalée de d2, le départ est ce qui est peint.
      const f2 = { depart: p, arrivee: e1.map((a) => a - d2), longueur };
      const c = chevauchement(f2, plan(f2));
      assert.equal(c, null, `écarts ${d1} puis ${d2}, coupe à ${coupe} ms : ${JSON.stringify(c)}`);
    }
  }
});
