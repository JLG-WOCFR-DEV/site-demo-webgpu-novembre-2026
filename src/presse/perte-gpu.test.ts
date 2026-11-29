import { test } from "node:test";
import assert from "node:assert/strict";
import { repriseApresPerte, type ReglesReprise } from "./perte-gpu.ts";

/** Une reprise dont l'horloge et la visibilité sont tenues à la main ; `journal` dit ce qui a été appelé. */
function banc(o: Partial<ReglesReprise> = {}) {
  const journal: string[] = [];
  const minuteries: (() => void)[] = [];
  const visibles: (() => void)[] = [];
  let masquee = false;
  const r = repriseApresPerte({
    replier: () => journal.push("replier"),
    relancer: () => journal.push("relancer"),
    abandonner: (raison) => journal.push(`abandonner:${raison}`),
    plusTard: (fn) => void minuteries.push(fn),
    masquee: () => masquee,
    quandVisible: (fn) => void visibles.push(fn),
    ...o,
  });
  return {
    r,
    journal,
    avancer: () => minuteries.splice(0).forEach((fn) => fn()),
    masquer: (m: boolean) => (masquee = m),
    montrer: () => {
      masquee = false;
      visibles.splice(0).forEach((fn) => fn());
    },
  };
}

test("perte : la page revient au HTML tout de suite, la relance attend", () => {
  const b = banc();
  b.r.perdu("pilote");
  assert.deepEqual(b.journal, ["replier"]);
  b.avancer();
  assert.deepEqual(b.journal, ["replier", "relancer"]);
});

test("seconde perte : la page reste au HTML", () => {
  const b = banc();
  b.r.perdu("a");
  b.avancer();
  b.r.perdu("b");
  b.avancer();
  assert.deepEqual(b.journal, ["replier", "relancer", "replier", "abandonner:b"]);
});

test("page masquée : la relance attend qu'elle redevienne visible", () => {
  const b = banc();
  b.masquer(true);
  b.r.perdu("arrière-plan");
  b.avancer();
  assert.deepEqual(b.journal, ["replier"]);
  b.montrer();
  assert.deepEqual(b.journal, ["replier", "relancer"]);
});

test("arrêtée : ni repli ni relance", () => {
  const b = banc();
  b.r.perdu("a");
  b.r.arreter();
  b.avancer();
  b.r.perdu("b");
  assert.deepEqual(b.journal, ["replier"]);
});

test("tentatives : le nombre de relances se règle", () => {
  const b = banc({ tentatives: 0 });
  b.r.perdu("x");
  assert.deepEqual(b.journal, ["replier", "abandonner:x"]);
});
