import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore, dayPlace, monthPlace, weekPlace, collectionPlace } from "./core.ts";

const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
const month = "2026-11";

test("revue exhaustive, même mois, semaine frontière, annulation après restauration", async () => {
  const a = await createCore(wasm);
  const add = (place: ReturnType<typeof dayPlace>) => a.add(place, { kind: "task", text: "Tâche" });
  const daily = add(dayPlace("2026-11-03"));
  const week = add(weekPlace("2026-11-30"));
  const monthly = add(monthPlace(month, "2026-11-17"));
  for (let i = 0; i < 5; i++) add(monthPlace(month));
  add(weekPlace("2026-10-26"));
  add(collectionPlace(a.createCollection("Lectures")));
  a.setState(add(dayPlace("2026-11-16")), "done");
  a.delete(add(monthPlace(month)));
  a.add(monthPlace(month), { text: "Note" });
  assert.equal(a.monthReview(month).tasks.length, 8);
  a.reviewTask(month, daily, "schedule", "2026-11-06");
  assert.equal(a.monthReview(month).tasks.length, 7);
  assert.throws(() => a.reviewTask(month, daily, "carry"));
  a.reviewTask(month, week, "carry");
  assert.deepEqual(a.get(week)?.place, monthPlace("2026-12"));
  a.reviewTask(month, monthly, "cancel");
  const b = await createCore(wasm);
  b.apply([a.encodeState()]);
  assert.deepEqual(b.monthReview(month), a.monthReview(month));
  // Un nouveau report conserve la destination et le signe du premier geste.
  b.setText(daily, "Texte corrigé");
  b.migrate(daily, dayPlace("2026-11-09"));
  const first = b.dayView("2026-11-03", "2026-11-09", 0).departed[0]!;
  assert.equal(first.scheduled, true);
  assert.deepEqual(first.departedTo, dayPlace("2026-11-06"));
  assert.equal(b.dayView("2026-11-06", "2026-11-09", 0).departed[0]?.scheduled, false);
  assert.ok(b.monthReview(month).tasks.some(t => t.id === daily));
  const c = await createCore(wasm);
  c.apply([a.encodeState()]);
  c.setText(week, "Correction de la tâche");
  while (c.monthReview(month).undo) {
    const { id, token } = c.monthReview(month).undo!;
    c.undoReview(month, id, token);
    assert.throws(() => c.undoReview(month, id, token));
  }
  assert.equal(c.monthReview(month).tasks.length, 8);
  assert.deepEqual(c.get(daily)?.trail, []);
  assert.equal(c.get(week)?.text, "Correction de la tâche");
  assert.deepEqual(c.get(week)?.place, weekPlace("2026-11-30"));
  for (const core of [a,b,c]) core.free();
});

test("deux onglets traitent des tâches distinctes, une annulation périmée conserve la nouvelle place", async () => {
  const a = await createCore(wasm), b = await createCore(wasm);
  const x = a.add(monthPlace(month), { kind: "task", text: "A" });
  const y = a.add(monthPlace(month), { kind: "task", text: "B" });
  b.apply(a.takeUpdates());
  a.reviewTask(month, x, "done");
  b.reviewTask(month, y, "schedule", "2026-12-01");
  const undo = b.monthReview(month).undo!;
  const ua = a.takeUpdates(), ub = b.takeUpdates();
  a.apply(ub); b.apply(ua);
  assert.deepEqual(a.monthReview(month), b.monthReview(month));
  assert.equal(a.monthReview(month).tasks.length, 0);
  a.migrate(y, dayPlace("2026-12-02"));
  b.apply(a.takeUpdates());
  assert.throws(() => b.undoReview(month, y, undo.token));
  assert.deepEqual(b.get(y)?.place, dayPlace("2026-12-02"));
  a.free(); b.free();
});
