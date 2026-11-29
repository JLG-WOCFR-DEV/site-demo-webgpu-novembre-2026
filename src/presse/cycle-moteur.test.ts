import { test } from "node:test";
import assert from "node:assert/strict";
import { cycleMoteur } from "./cycle-moteur.ts";

/** Un faux moteur : il sait s'il a été détruit et peut « perdre » son GPU. */
type Faux = { id: number; detruit: boolean; destroy(): void; perdre(raison: string): void };

/** Un cycle dont la création se tient à la main (`livrer`) ; `journal` dit ce que la page a vu. */
function banc() {
  const journal: string[] = [];
  const crees: Faux[] = [];
  const attentes: (() => void)[] = [];
  const minuteries: (() => void)[] = [];
  const c = cycleMoteur<Faux>({
    creer: (perdu) =>
      new Promise((ok) => {
        const m: Faux = {
          id: crees.length + 1,
          detruit: false,
          destroy() {
            this.detruit = true;
            journal.push(`destroy:${this.id}`);
          },
          perdre: perdu,
        };
        crees.push(m);
        attentes.push(() => ok(m));
      }),
    allumer: (m) => journal.push(`allumer:${m.id}`),
    eteindre: () => journal.push("eteindre"),
    signaler: (m) => journal.push(`signaler:${m}`),
    plusTard: (fn) => void minuteries.push(fn),
    masquee: () => false,
  });
  return {
    c,
    journal,
    crees,
    /** Le moteur en cours de création arrive. */
    livrer: async () => {
      attentes.shift()?.();
      await new Promise((r) => setImmediate(r));
    },
    avancer: () => minuteries.splice(0).forEach((fn) => fn()),
  };
}

test("démarrage : le moteur allume la page", async () => {
  const b = banc();
  const p = b.c.demarrer();
  await b.livrer();
  assert.equal((await p)?.id, 1);
  assert.equal(b.c.moteur?.id, 1);
  assert.deepEqual(b.journal, ["allumer:1"]);
});

test("détruire : la page revient au HTML, le moteur est détruit ; un second appel ne fait rien", async () => {
  const b = banc();
  const p = b.c.demarrer();
  await b.livrer();
  await p;
  b.c.detruire();
  b.c.detruire();
  assert.equal(b.c.moteur, null);
  assert.ok(b.crees[0]!.detruit);
  assert.deepEqual(b.journal, ["allumer:1", "eteindre", "destroy:1"]);
});

test("détruit pendant la création : le moteur arrivé après coup est détruit, la page n'est pas rallumée", async () => {
  const b = banc();
  const p = b.c.demarrer();
  b.c.detruire();
  await b.livrer();
  assert.equal(await p, null);
  assert.ok(b.crees[0]!.detruit);
  assert.deepEqual(b.journal, ["eteindre", "destroy:1"]);
});

test("détruit pendant une relance après perte : rien ne se rallume", async () => {
  const b = banc();
  const p = b.c.demarrer();
  await b.livrer();
  await p;
  b.crees[0]!.perdre("pilote");
  b.avancer(); // la relance commence : un second moteur est en création
  b.c.detruire();
  await b.livrer();
  assert.equal(b.c.moteur, null);
  assert.ok(b.crees[1]!.detruit);
  assert.ok(!b.journal.includes("allumer:2"));
});

test("après destruction : demarrer ne crée plus rien", async () => {
  const b = banc();
  b.c.detruire();
  assert.equal(await b.c.demarrer(), null);
  assert.equal(b.crees.length, 0);
});

test("perte puis relance : un moteur neuf reprend la page", async () => {
  const b = banc();
  const p = b.c.demarrer();
  await b.livrer();
  await p;
  b.crees[0]!.perdre("pilote");
  assert.equal(b.c.moteur, null);
  b.avancer();
  await b.livrer();
  assert.equal((b.c.moteur as Faux | null)?.id, 2);
  assert.deepEqual(b.journal, ["allumer:1", "eteindre", "destroy:1", "allumer:2"]);
});

test("perte d'un moteur déjà lâché : ignorée", async () => {
  const b = banc();
  const p = b.c.demarrer();
  await b.livrer();
  await p;
  b.crees[0]!.perdre("a");
  b.avancer();
  await b.livrer();
  b.crees[0]!.perdre("tard");
  assert.equal((b.c.moteur as Faux | null)?.id, 2);
  assert.equal(b.journal.filter((l) => l === "eteindre").length, 1);
});

test("perte pendant la création : traitée dès que le moteur arrive", async () => {
  const b = banc();
  const p = b.c.demarrer();
  b.crees[0]!.perdre("tôt");
  await b.livrer();
  await p;
  assert.equal(b.c.moteur, null);
  assert.deepEqual(b.journal, ["allumer:1", "eteindre", "destroy:1"]);
});
