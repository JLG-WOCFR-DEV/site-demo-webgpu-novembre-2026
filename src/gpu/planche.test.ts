import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { creerPlanches, type Outils } from "./planche.ts";

type Tableau = { contenu: string[]; libre: boolean };
const souffle = () => new Promise<void>((r) => setImmediate(r));

/** Un tableau de textures de papier : le contenu de chaque couche, et l'interdiction d'écrire dans un tableau libéré. */
function atelier(max = 256, attendre: () => Promise<void> = async () => {}, charges: string[] = []) {
  const tous: Tableau[] = [];
  const creer = (n: number): Tableau => { const t = { contenu: Array<string>(n).fill(""), libre: false }; tous.push(t); return t; };
  const detruire = (t: Tableau) => { assert.equal(t.libre, false, "libéré deux fois"); t.libre = true; };
  const outils: Outils<Tableau, string> = {
    max,
    cle: (p) => p,
    creer,
    detruire,
    agrandir(t, n) { const g = creer(n); t.contenu.forEach((c, i) => (g.contenu[i] = c)); detruire(t); return g; },
    async charger(p, vers) {
      charges.push(p);
      // Deux écritures, comme deux niveaux de réduction : le tableau peut grandir entre elles.
      for (const mot of ["½", ""]) {
        await attendre();
        const v = vers();
        if (!v) return;
        assert.equal(v.tableau.libre, false, "écriture dans un tableau libéré");
        v.tableau.contenu[v.couche] = p + mot;
      }
    },
  };
  return { planches: creerPlanches(outils), tous, charges };
}

test("planche : trois composants, cinq photos, cinq couches ; chacun retrouve les siennes après agrandissement", async () => {
  const { planches, tous, charges } = atelier();
  const [a, b, c] = await Promise.all([planches.tenir(["pont", "lac"]), planches.tenir(["lac", "cerf", "pont"]), planches.tenir(["dunes", "acier", "dunes"])]);
  assert.deepEqual([...charges].sort(), ["acier", "cerf", "dunes", "lac", "pont"]);
  assert.equal(planches.couches, 5);
  for (const [t, noms] of [[a, ["pont", "lac"]], [b, ["lac", "cerf", "pont"]], [c, ["dunes", "acier", "dunes"]]] as const) assert.deepEqual(t.couches.map((k) => t.tableau().contenu[k]), noms);
  a.rendre(); b.rendre(); a.rendre();
  assert.equal(tous.filter((t) => !t.libre).length, 1, "la troisième s'en sert encore");
  c.rendre();
  assert.ok(tous.every((t) => t.libre));
  assert.equal(planches.couches, 0);
});

test("planche : seule, les couches suivent l'ordre des photos ; trop de photos, une autre planche", async () => {
  const { planches } = atelier(4);
  const a = await planches.tenir(["a", "b", "c"]);
  assert.deepEqual(a.couches, [0, 1, 2]);
  const b = await planches.tenir(["d", "e"]);
  assert.notEqual(a.tableau(), b.tableau());
  await assert.rejects(planches.tenir(["1", "2", "3", "4", "5"]));
});

test("planche : une photo qui échoue fait échouer son composant, et ne garde rien", async () => {
  let n = 0;
  const p = creerPlanches<object, string>({ max: 9, cle: (x) => x, creer: () => (n++, {}), agrandir: (t) => t, detruire: () => n--, charger: async (x) => { if (x === "casse") throw new Error("décodage"); } });
  await assert.rejects(p.tenir(["bon", "casse"]), /décodage/);
  assert.equal(n, 0);
  assert.equal(p.couches, 0);
});

test("planche : montages, ajouts et démontages au hasard — la bonne photo dans chaque couche, rien d'écrit après coup, rien d'oublié", async () => {
  const photos = fc.array(fc.constantFrom("a", "b", "c", "d", "e", "f"), { minLength: 1, maxLength: 5 });
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), fc.array(fc.record({ base: photos, plus: photos, reserve: fc.nat(4), presse: fc.boolean() }), { minLength: 1, maxLength: 7 }), fc.integer({ min: 6, max: 9 }), async (s, composants, max) => {
      const { planches, tous } = atelier(max, () => s.schedule(Promise.resolve(), "charger"));
      const verifier = (t: Awaited<ReturnType<typeof planches.tenir>>, noms: string[]) => {
        assert.equal(t.tableau().libre, false);
        assert.deepEqual(t.couches.map((k) => t.tableau().contenu[k]), noms);
      };
      const vies = composants.map(async ({ base, plus, reserve, presse }) => {
        await s.schedule(Promise.resolve(), "monter");
        const t = await planches.tenir(base);
        verifier(t, base);
        const ajout = t.ajouter(plus, reserve);
        // Démonté pendant l'ajout, ou après s'en être servi.
        if (!presse) {
          await ajout;
          verifier(t, [...base, ...plus]);
          await s.schedule(Promise.resolve(), "servir");
          verifier(t, [...base, ...plus]);
        }
        t.rendre();
        await ajout;
      });
      await s.waitFor(Promise.all(vies));
      await souffle();
      assert.equal(planches.couches, 0);
      assert.ok(tous.every((t) => t.libre), "un tableau oublié");
    }),
    { numRuns: 400 },
  );
});
