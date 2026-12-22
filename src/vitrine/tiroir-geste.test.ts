import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { Vitesse } from "../presse/gesture.ts";
import { armerGesteTiroir, deciderFermetureTiroir, evaluerDeplacementTiroir } from "./tiroir-geste.ts";

describe("vitrine/tiroir-geste — geste direct et décision au relâchement (Lot 25b)", () => {
  const LARGEUR = 360;

  it("ferme sur un lancer court rapide vers la gauche (projection)", () => {
    const d = deciderFermetureTiroir({ deplacementX: -48, vitesseX: -1200, largeur: LARGEUR });
    assert.equal(d.fermer, true);
    assert.equal(d.raison, "projection");
    assert.ok(d.projection >= LARGEUR * 0.4);
  });

  it("distingue un déplacement lent court (reste ouvert) d'un déplacement lent profond (ferme)", () => {
    const court = deciderFermetureTiroir({ deplacementX: -90, vitesseX: -40, largeur: LARGEUR });
    assert.equal(court.fermer, false);
    assert.equal(court.raison, "retour");

    const profond = deciderFermetureTiroir({ deplacementX: -180, vitesseX: -30, largeur: LARGEUR });
    assert.equal(profond.fermer, true);
    assert.equal(profond.raison, "distance");
  });

  it("annule la vitesse après un arrêt > 40 ms avant de lâcher (décision par distance seule)", () => {
    const v = new Vitesse();
    v.add(0, 300);
    v.add(16, 260);
    v.add(32, 220);
    // Pause de 60 ms avant le lâcher : l'estimateur retourne 0.
    const vx = v.get(92);
    assert.equal(vx, 0);

    const d = deciderFermetureTiroir({ deplacementX: -80, vitesseX: vx, largeur: LARGEUR });
    assert.equal(d.fermer, false);
    assert.equal(d.raison, "retour");
  });

  it("reste ouvert sur un changement de direction vers l'ouverture même au-delà de la moitié", () => {
    const d = deciderFermetureTiroir({ deplacementX: -220, vitesseX: 350, largeur: LARGEUR });
    assert.equal(d.fermer, false);
    assert.equal(d.raison, "direction");
  });

  it("applique l'élastique au-delà du bord ouvert et borne au bord fermé", () => {
    const auDela = evaluerDeplacementTiroir(120, LARGEUR, "gauche");
    assert.ok(auDela > 0 && auDela < 120, `élastique attendu, obtenu ${auDela}`);

    assert.equal(evaluerDeplacementTiroir(-500, LARGEUR, "gauche"), -LARGEUR);
    assert.equal(evaluerDeplacementTiroir(-100, LARGEUR, "gauche"), -100);
  });
});

/** Le strict nécessaire d'un `<dialog>` et d'une horloge d'images, pour rejouer des gestes au hasard. */
function banc() {
  let heure = 0;
  let images: ((t: number) => void)[] = [];
  const g = globalThis as unknown as Record<string, unknown>;
  const avant = { raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame, now: performance.now };
  const numeros = new Map<number, (t: number) => void>();
  let n = 0;
  g.requestAnimationFrame = (fn: (t: number) => void) => (images.push(fn), numeros.set(++n, fn), n);
  g.cancelAnimationFrame = (id: number) => void (images = images.filter((i) => i !== numeros.get(id)));
  performance.now = () => heure;
  const captures = new Set<number>();
  const style: Record<string, string> = { transform: "", animation: "" };
  const tiroir = Object.assign(new EventTarget(), {
    open: true,
    closest: () => null,
    dataset: {} as Record<string, string>,
    style: Object.assign(style, { removeProperty: (p: string) => void (style[p] = "") }),
    getBoundingClientRect: () => ({ width: 360 }),
    setPointerCapture: (id: number) => void captures.add(id),
    releasePointerCapture: (id: number) => void captures.delete(id),
    hasPointerCapture: (id: number) => captures.has(id),
  });
  const fermer = () => {
    tiroir.open = false;
    tiroir.dispatchEvent(new Event("close"));
  };
  const desarmer = armerGesteTiroir(tiroir as unknown as HTMLDialogElement, fermer);
  return {
    tiroir,
    style,
    captures,
    x: () => Number(/translate3d\((-?[\d.e-]+)px/.exec(style.transform!)?.[1] ?? 0),
    avancer(ms: number) {
      for (const fin = heure + ms; heure < fin; ) {
        heure += 8;
        const lot = images;
        images = [];
        for (const i of lot) i(heure);
      }
    },
    pointeur(type: string, x: number, y = 200, pointerId = 1) {
      const ev = Object.assign(new Event(type), { pointerId, button: 0, clientX: x, clientY: y });
      Object.defineProperty(ev, "timeStamp", { value: heure });
      tiroir.dispatchEvent(ev);
    },
    ranger() {
      desarmer();
      Object.assign(g, { requestAnimationFrame: avant.raf, cancelAnimationFrame: avant.caf });
      performance.now = avant.now;
    },
  };
}

describe("vitrine/tiroir-geste — le tiroir finit toujours ouvert ou fermé, jamais entre les deux", () => {
  it("attrapé en plein ressort, il reste sous le doigt puis revient quand on le lâche", () => {
    const b = banc();
    try {
      b.pointeur("pointerdown", 260);
      for (const x of [220, 180, 160]) b.avancer(16), b.pointeur("pointermove", x);
      b.avancer(80);
      b.pointeur("pointerup", 160);
      b.avancer(32);
      const enRoute = b.x();
      assert.ok(enRoute < -5, `le ressort est en route (${enRoute})`);
      b.pointeur("pointerdown", 100);
      b.pointeur("pointermove", 100);
      assert.ok(Math.abs(b.x() - enRoute) < 0.01, "aucun saut à la reprise");
      b.pointeur("pointerup", 100);
      b.avancer(3000);
      assert.equal(b.style.transform, "");
      assert.equal(b.style.animation, "none", "l'animation d'entrée ne se rejoue pas");
      assert.equal(b.tiroir.open, true);
    } finally {
      b.ranger();
    }
  });

  it("quelle que soit la suite de gestes, rien ne reste tenu une fois la main levée", async () => {
    const geste = fc.record({
      id: fc.integer({ min: 1, max: 2 }),
      x: fc.integer({ min: 0, max: 390 }),
      // Souvent aucun mouvement : un simple appui en plein ressort est le cas qui figeait le tiroir.
      mouvements: fc.array(fc.record({ dx: fc.integer({ min: -90, max: 60 }), dy: fc.integer({ min: -12, max: 12 }), ms: fc.integer({ min: 0, max: 60 }) }), { maxLength: 4 }),
      fin: fc.constantFrom("pointerup", "pointerup", "pointerup", "pointercancel", ""),
      ensuite: fc.integer({ min: 0, max: 200 }),
    });
    await fc.assert(
      fc.property(fc.array(geste, { maxLength: 8 }), (suite) => {
        const b = banc();
        try {
          for (const g of suite) {
            let { x } = g;
            let y = 200;
            b.pointeur("pointerdown", x, y, g.id);
            for (const m of g.mouvements) {
              b.avancer(m.ms);
              b.pointeur("pointermove", (x += m.dx), (y += m.dy), g.id);
              assert.ok(Number.isFinite(b.x()) && b.x() >= -360, `position ${b.x()}`);
            }
            if (g.fin) b.pointeur(g.fin, x, y, g.id);
            b.avancer(g.ensuite);
          }
          for (const id of [1, 2]) b.pointeur("pointerup", 200, 200, id);
          b.avancer(4000);
          assert.equal(b.style.transform, "", "aucun décalage résiduel");
          assert.equal(b.tiroir.dataset.vGeste, undefined);
          assert.equal(b.captures.size, 0, "aucun pointeur capturé");
          if (!b.tiroir.open) assert.equal(b.style.animation, "", "l'animation d'entrée est rendue au tiroir fermé");
        } finally {
          b.ranger();
        }
      }),
      { numRuns: 400 },
    );
  });
});
