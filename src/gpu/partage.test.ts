import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { creerPartage } from "./partage.ts";

const souffle = () => new Promise<void>((r) => setImmediate(r));

test("partage : deux usages, une création ; libérée au dernier rendu, recréée ensuite", async () => {
  const crees: string[] = [], liberees: string[] = [];
  const p = creerPartage(async (cle) => (crees.push(cle), `${cle}#${crees.length}`), (v) => liberees.push(v));
  const [a, b] = await Promise.all([p.prendre("pont"), p.prendre("pont")]);
  assert.equal(a, b);
  assert.deepEqual(crees, ["pont"]);
  p.rendre("pont");
  await souffle();
  assert.deepEqual(liberees, [], "encore un usage");
  p.rendre("pont");
  await souffle();
  assert.deepEqual(liberees, ["pont#1"]);
  assert.equal(await p.prendre("pont"), "pont#2");
});

test("partage : un échec n'est pas retenu", async () => {
  let essais = 0;
  const p = creerPartage<string>(async () => { if (++essais === 1) throw new Error("réseau"); return essais === 2 ? null : "ok"; }, () => assert.fail("rien à libérer"));
  assert.equal(await p.prendre("x"), null);
  assert.equal(await p.prendre("x"), null);
  assert.equal(p.taille, 0);
  assert.equal(await p.prendre("x"), "ok");
});

test("partage : prises et rendus au hasard — jamais deux valeurs vivantes tenues pour une clé, jamais libérée en usage, rien d'oublié", async () => {
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), fc.array(fc.record({ cle: fc.constantFrom("a", "b", "c"), echec: fc.boolean() }), { minLength: 1, maxLength: 24 }), async (s, usages) => {
      type V = { cle: string; tenue: number; libre: boolean };
      const toutes: V[] = [];
      let k = 0;
      const p = creerPartage<V>(
        (cle) => { const echec = usages[k++ % usages.length]!.echec; return s.schedule(Promise.resolve(), `créer ${cle}`).then(() => { if (echec) return null; const v = { cle, tenue: 0, libre: false }; toutes.push(v); return v; }); },
        (v) => { assert.equal(v.tenue, 0, "libérée alors qu'un cadre s'en sert"); assert.equal(v.libre, false, "libérée deux fois"); v.libre = true; },
      );
      const vies = usages.map(async ({ cle }) => {
        await s.schedule(Promise.resolve(), "arriver");
        const v = await p.prendre(cle);
        if (!v) return;
        assert.equal(v.cle, cle);
        assert.equal(v.libre, false, "rendue déjà libérée");
        v.tenue++;
        assert.ok(toutes.filter((x) => x.cle === cle && x.tenue > 0).length === 1, "deux valeurs tenues pour une clé");
        await s.schedule(Promise.resolve(), "servir");
        assert.equal(v.libre, false);
        v.tenue--;
        p.rendre(cle);
      });
      await s.waitFor(Promise.all(vies));
      await souffle();
      assert.equal(p.taille, 0);
      assert.ok(toutes.every((v) => v.libre), "une valeur oubliée");
    }),
    { numRuns: 400 },
  );
});
