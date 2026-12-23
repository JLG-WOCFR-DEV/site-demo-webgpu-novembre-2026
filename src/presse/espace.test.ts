import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import {
  anneeA, contenir, cote, DEFAUTS, LECTURE, lireAnnee, lireReglages, pasDes, poseDe, poseDuTemps, posesVisibles, presence, profondeurDe,
  projeter, reperes, stationProche, stations, TAN,
} from "./espace.ts";
import fiche from "../registre/parametres/espace.ts";

test("espace : réglages lus et bornés, défauts de la fiche Studio accordés", async () => {
  assert.deepEqual(lireReglages({}), DEFAUTS);
  const r = lireReglages({ espace: "annees", espaceOuvre: "fiche", espaceDensite: "1,5", espaceProfondeur: "99", espaceVitesse: "x", espaceCapture: "oui" });
  assert.deepEqual(r, { mode: "annees", ouvre: true, densite: 1.5, profondeur: 24, vitesse: 1, inertie: 0.5, capture: "oui" });
  const d = Object.fromEntries(fiche.parametres.map((p) => [p.cle, "defaut" in p ? p.defaut : null]));
  assert.deepEqual(d, { mode: DEFAUTS.mode, ouvre: "non", densite: DEFAUTS.densite, profondeur: DEFAUTS.profondeur, vitesse: DEFAUTS.vitesse, inertie: DEFAUTS.inertie });
});

test("espace : une case donne toujours la même photo, dans ses murs", async () => {
  const c = fc.integer({ min: -5000, max: 5000 });
  await fc.assert(fc.property(c, c, c, fc.integer({ min: 1, max: 200 }), (x, y, z, n) => {
    const p = poseDe(x, y, z, n, 1);
    assert.deepEqual(p, poseDe(x, y, z, n, 1));
    if (!p) return;
    const k = cote(1);
    assert.ok(p.photo >= 0 && p.photo < n && Number.isInteger(p.photo));
    assert.ok(p.x >= x * k && p.x <= (x + 1) * k && p.y >= y * k && p.y <= (y + 1) * k && p.z >= z * k && p.z <= (z + 1) * k);
  }));
});

test("espace : avec quarante photos, la même ne revient pas à moins de trois cases", async () => {
  const [a, b, c] = pasDes(40);
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
    if ((x || y || z) && x * x + y * y + z * z < 9) assert.notEqual((((x * a + y * b + z * c) % 40) + 40) % 40, 0, `${x} ${y} ${z}`);
  }
  assert.deepEqual(pasDes(1), [1, 1, 1]);
});

test("espace : partout, le champ montre des photos, triées, et au plus le nombre permis", async () => {
  const v = fc.double({ min: -4000, max: 4000, noNaN: true });
  await fc.assert(fc.property(v, v, v, fc.double({ min: 0.4, max: 3.6, noNaN: true }), fc.double({ min: 0.4, max: 2, noNaN: true }), (x, y, z, aspect, densite) => {
    const p = posesVisibles({ x, y, z }, aspect, 40, { densite, profondeur: 14 }, 400);
    assert.ok(p.length > 5 && p.length <= 400, String(p.length));
    for (let i = 1; i < p.length; i++) assert.ok(p[i - 1]!.z >= p[i]!.z);
    assert.ok(p.every((q) => q.z > z));
  }), { numRuns: 60 });
});

test("espace : une photo naît au loin et s'efface avant l'œil", async () => {
  assert.equal(presence(0.3, 14), 0);
  assert.equal(presence(LECTURE, 14), 1);
  assert.equal(presence(14, 14), 0);
});

test("espace : les années s'écrivent en chiffres ou en date", async () => {
  assert.deepEqual(["1889", " 1889-05-12 ", "-480", "vers 1918", "", null].map(lireAnnee), [1889, 1889, -480, null, null, null]);
});

test("espace : le temps avance toujours avec la profondeur, et l'année revient d'où elle vient", async () => {
  await fc.assert(fc.property(fc.array(fc.option(fc.integer({ min: -3000, max: 2026 })), { minLength: 1, maxLength: 60 }), (annees) => {
    const s = stations(annees);
    assert.equal(s.length, annees.filter((a) => a !== null).length);
    s.forEach((x, i) => {
      assert.equal(annees[x.photo], x.annee);
      assert.equal(anneeA(x.z, s), x.annee);
      assert.equal(stationProche(x.z, s), i);
      if (i) assert.ok(x.z - s[i - 1]!.z > 1.699 && x.annee >= s[i - 1]!.annee);
    });
    if (!s.length) return;
    for (let a = s[0]!.annee; a <= s.at(-1)!.annee; a += 37) assert.equal(anneeA(profondeurDe(a, s), s), a);
  }));
});

test("espace : à la distance de lecture, une photo du temps tient dans l'écran, sur un téléphone comme sur un écran large", async () => {
  await fc.assert(fc.property(fc.integer({ min: 0, max: 500 }), fc.double({ min: 0.4, max: 2.5, noNaN: true }), fc.double({ min: 0.45, max: 3, noNaN: true }), (rang, ratio, aspect) => {
    const h = 900, l = h * aspect;
    const c = projeter(poseDuTemps({ annee: 1900, z: LECTURE, photo: 0 }, rang, ratio, aspect), ratio, { x: 0, y: 0, z: 0 }, l, h);
    assert.ok(c.x >= -1 && c.y >= -1 && c.x + c.l <= l + 1 && c.y + c.h <= h + 1, JSON.stringify(c));
    assert.ok(Math.abs(c.l / c.h - ratio) < 1e-6);
  }));
});

test("espace : la réglette a des repères ronds, la fiche une photo entière", async () => {
  assert.deepEqual(reperes(1800, 1927, 8), [1800, 1820, 1840, 1860, 1880, 1900, 1920]);
  assert.deepEqual(reperes(1900, 1900), [1900]);
  assert.deepEqual(contenir(2, { x: 10, y: 10, l: 100, h: 100 }), { x: 10, y: 35, l: 100, h: 50 });
  assert.ok(TAN > 0.46 && TAN < 0.47);
});
