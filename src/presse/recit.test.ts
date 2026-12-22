import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { borner, entre, etape, lirePiece, lireTeinte, lumiere, meler, poser, profondeur, recadrer, TOURNE, tourner, traversee } from "./recit.ts";

const pourcent = fc.double({ min: 0, max: 100, noNaN: true });
const part = fc.double({ min: 0, max: 1, noNaN: true });

test("récit : la traversée va de 0 à 1, sans saut, pour toute section et tout écran", async () => {
  assert.equal(traversee(0, 3000, 1000), 0);
  assert.equal(traversee(-1000, 3000, 1000), 0.5);
  assert.equal(traversee(-2000, 3000, 1000), 1);
  assert.equal(traversee(10, 500, 1000), 0, "une section plus basse que l'écran bascule d'un coup");
  await fc.assert(fc.property(fc.integer({ min: -9000, max: 9000 }), fc.integer({ min: 1, max: 9000 }), fc.integer({ min: 200, max: 2000 }), (h, l, e) => {
    const p = traversee(h, l, e);
    assert.ok(p >= 0 && p <= 1 && traversee(h - 50, l, e) >= p);
  }));
});

test("récit : le plan part de ses pièces et arrive exactement sur la grille", async () => {
  assert.deepEqual(lirePiece("0 0 46 62"), { x: 0, y: 0, l: 46, h: 62 });
  for (const faux of ["", "1 2 3", "a b c d", "60 0 50 10", "0 0 0 10", null]) assert.equal(lirePiece(faux), null, String(faux));
  await fc.assert(fc.property(fc.integer({ min: 1, max: 5 }), part, (n, p) => {
    for (let i = 0; i < n; i++) {
      assert.equal(etape(0, i, n), 0);
      assert.equal(etape(1, i, n), 1);
      assert.ok(etape(0.8, i, n) > 0.999, "tout est posé avant la fin de la scène");
      const e = etape(p, i, n);
      assert.ok(e >= 0 && e <= 1);
      if (i) assert.ok(etape(p, i - 1, n) >= e, "les pièces partent dans l'ordre");
    }
  }));
  const a = { x: 0, y: 0, l: 10, h: 20 }, b = { x: 5, y: 8, l: 30, h: 40 };
  assert.deepEqual([entre(a, b, 0), entre(a, b, 1)], [a, b]);
  assert.deepEqual(poser({ x: 50, y: 0, l: 50, h: 100 }, 800, 400), { x: 400, y: 0, l: 400, h: 400 });
  assert.deepEqual(tourner(tourner(b)), b);
  for (const c of Object.keys(TOURNE)) assert.equal(TOURNE[TOURNE[c]!], c);
});

test("récit : une palette illisible est refusée, un mélange reste une couleur", async () => {
  assert.deepEqual(lireTeinte(" #14318c #f5efe0  #ffc266 "), ["#14318c", "#f5efe0", "#ffc266"]);
  for (const faux of ["#14318c #f5efe0", "red #ffffff #000000", "#fff #000 #111", null]) assert.equal(lireTeinte(faux), null);
  const hexa = fc.integer({ min: 0, max: 0xffffff }).map((n) => `#${n.toString(16).padStart(6, "0")}`);
  await fc.assert(fc.property(hexa, hexa, part, (a, b, t) => {
    assert.equal(meler(a, b, 0), a);
    assert.equal(meler(a, b, 1), b);
    assert.match(meler(a, b, t), /^#[0-9a-f]{6}$/);
  }));
});

test("récit : la profondeur passe par chaque palier et ne remonte pas en descendant", async () => {
  const paliers = [{ y: 400, metres: 0 }, { y: 1200, metres: 200 }, { y: 2000, metres: 4000 }];
  for (const p of paliers) assert.equal(profondeur(p.y, paliers), p.metres);
  assert.deepEqual([profondeur(-50, paliers), profondeur(9000, paliers), profondeur(5, [])], [0, 4000, 0]);
  await fc.assert(fc.property(fc.integer({ min: 0, max: 2500 }), (y) => assert.ok(profondeur(y + 10, paliers) >= profondeur(y, paliers))));
  assert.equal(lumiere(0), 1);
  assert.ok(lumiere(1000) < 0.03);
});

test("récit : la carte recadrée ne découvre jamais son bord et rapproche le lieu", async () => {
  assert.deepEqual(recadrer(50, 50, 1.7), { x: 0, y: 0, zoom: 1.7 });
  await fc.assert(fc.property(pourcent, pourcent, fc.double({ min: 1, max: 4, noNaN: true }), (x, y, zoom) => {
    const r = recadrer(x, y, zoom);
    for (const [v, d] of [[x, r.x], [y, r.y]] as const) {
      // Les bords de la carte après translate(d) scale(zoom) depuis son centre.
      assert.ok(50 - 50 * zoom + d <= 1e-6 && 50 + 50 * zoom + d >= 100 - 1e-6);
      const place = 50 + (v - 50) * zoom + d;
      assert.ok(place >= -1e-6 && place <= 100 + 1e-6, "le lieu reste dans le cadre");
      assert.ok(Math.abs(place - 50) <= Math.abs(v - 50) + 1e-6, "et ne s'éloigne pas du centre");
    }
  }));
  assert.equal(borner(5), 1);
});
