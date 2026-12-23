import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { DEFAUTS, lireReglages, poser, Tapis, trame } from "./cimaise.ts";
import fiche from "../registre/parametres/cimaise.ts";

test("cimaise : réglages lus et bornés, défauts de la fiche Studio accordés", () => {
  assert.deepEqual(lireReglages({}), DEFAUTS);
  assert.deepEqual(lireReglages({ cimaise: "rideau", cimaiseSens: "oblique", cimaiseDuree: "1,5", cimaiseRangs: "9", cimaiseFlou: "x", cimaiseMenu: "bas" }), {
    ...DEFAUTS, effet: "rideau", duree: 1.5, rangs: 4, menu: "bas",
  });
  for (const p of fiche.parametres) assert.equal(p.defaut, DEFAUTS[p.cle as keyof typeof DEFAUTS], p.cle);
});

test("cimaise : chaque mise en page est une grille valide", () => {
  assert.equal(trame("gauche", "droite", false).zones, '"menu scene texte"');
  assert.equal(trame("bas", "gauche", false).zones, '"texte scene" "menu menu"');
  assert.equal(trame("gauche", "bas", false).zones, '"menu scene" "menu texte"');
  assert.equal(trame("droite", "gauche", true).zones, '"scene" "menu" "texte"');
  assert.equal(trame("haut", "droite", true).zones, '"menu" "scene" "texte"');
});

test("cimaise : posée, une photo est entière et nette ; en chemin, rien ne sort de la scène", async () => {
  const effets = fc.constantFrom("glisse", "rideau", "profondeur", "fondu" as const), signes = fc.constantFrom(1, -1 as const);
  await fc.assert(fc.property(effets, signes, fc.double({ min: -1, max: 1, noNaN: true }), fc.boolean(), (e, s, d, arrive) => {
    const o = poser(e, d, s as 1 | -1, arrive);
    const bord = (u: number) => (u - 0.5) * o.echelle + 0.5 + o.decalage;
    if (o.rogne[0] + o.rogne[1] < 1) assert.ok(bord(o.rogne[0]) > -1e-9 && bord(1 - o.rogne[1]) < 1 + 1e-9);
    const z = poser(e, 0, s as 1 | -1, arrive);
    assert.ok(Math.abs(z.decalage) < 1e-9 && z.echelle === 1 && z.opacite === 1 && z.flou === 0 && z.rogne.every((v) => Math.abs(v) < 1e-9));
  }));
  // De gauche à droite : la suivante entre par la gauche, la précédente sort par la droite.
  assert.ok(poser("glisse", 0.5, 1, true).decalage < 0 && poser("glisse", -0.5, 1, false).decalage > 0);
  // Le rideau : les deux photos se partagent la scène, sans trou ni recouvrement.
  const a = poser("rideau", -0.3, 1, false), b = poser("rideau", 0.7, 1, true);
  assert.ok(Math.abs(a.rogne[0] + a.decalage - (1 - b.rogne[1] + b.decalage)) < 1e-9);
});

test("cimaise : quoi qu'on demande en route, la photo visée est posée une fois et celle qu'on voit ne saute pas", async () => {
  const pas = fc.record({ photo: fc.nat(7), avant: fc.boolean(), part: fc.double({ min: 0, max: 1, noNaN: true }) });
  await fc.assert(fc.property(fc.array(pas, { maxLength: 40 }), (suite) => {
    const t = new Tapis(0);
    let p = 0;
    for (const { photo, avant, part } of suite) {
      const vues = [...t.places].filter(([k]) => Math.abs(k - p) < 1);
      const but = photo === t.photo ? t.but : t.vers(photo, avant ? 1 : -1, p);
      assert.equal(t.places.get(but), photo);
      assert.equal(new Set(t.places.values()).size, t.places.size, "aucune photo à deux places");
      for (const [k, v] of vues) assert.equal(t.places.get(k), v, "une photo en vue garde sa place");
      p += (but - p) * part;
      if (p === but) t.ranger();
    }
  }));
});
