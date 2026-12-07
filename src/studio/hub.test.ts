import test from "node:test";
import assert from "node:assert/strict";
import { ATELIERS_STUDIO, atelierCourant } from "./hub.ts";
import { PAGES } from "../nav/taxonomie.ts";

test("hub Studio : tous les ateliers pointent vers une page déclarée dans la taxonomie", () => {
  const connues = new Set(PAGES.map((p) => p.href));
  const ids = new Set<string>();
  for (const a of ATELIERS_STUDIO) {
    assert.ok(connues.has(a.href), `page inconnue dans le hub : ${a.href}`);
    assert.ok(!ids.has(a.id), `identifiant d'atelier en double : ${a.id}`);
    ids.add(a.id);
  }
  assert.equal(ATELIERS_STUDIO.length, 8);
});

test("hub Studio : atelierCourant résout les chemins avec requête ou ancre", () => {
  assert.equal(atelierCourant("/studio-effet.html?effet=goo#v=1")?.id, "studio-effet");
  assert.equal(atelierCourant("vitrine.html#v=abc")?.id, "vitrine");
  assert.equal(atelierCourant("/Presse-WebGPU/createur.html")?.id, "createur");
  assert.equal(atelierCourant("/index.html"), undefined);
});
