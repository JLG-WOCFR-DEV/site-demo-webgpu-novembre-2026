import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore } from "./core.ts";
import { addGratitude, dailyQuestions, nextQuestionBoundary, promptFor, promptKey } from "./prompts.ts";

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

test("une question par jour, stable, jamais la même deux jours de suite", () => {
  assert.equal(promptFor("2026-11-09"), promptFor("2026-11-09"));
  const seen = new Set<string>();
  let prev = "";
  const d = new Date(2026, 0, 1);
  for (let i = 0; i < 365; i++) {
    const q = promptFor(day(d));
    assert.ok(q.endsWith("?"), q);
    assert.notEqual(q, prev, `même question deux jours de suite : ${day(d)}`);
    seen.add(q);
    prev = q;
    d.setDate(d.getDate() + 1);
  }
  assert.ok(seen.size >= 25, `${seen.size} questions différentes sur l'année`);
  assert.equal(promptKey("2026-11-09"), "prompt:2026-11-09");
});

test("gratitude à 18 h locale, puis changement de jour à minuit", () => {
  for (const [now, boundary] of [
    [new Date(2034, 2, 15, 17, 59, 59), new Date(2034, 2, 15, 18)],
    [new Date(2034, 2, 15, 18), new Date(2034, 2, 16)],
    [new Date(2034, 11, 31, 23, 59), new Date(2035, 0, 1)],
  ] as const) {
    assert.equal(nextQuestionBoundary(now).getTime(), boundary.getTime());
  }
});

test("gratitude à la demande, question indépendante, collection renommée et carnet restauré", async () => {
  const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
  const core = await createCore(wasm), restored = await createCore(wasm);
  try {
    const day = "2034-03-15";
    assert.deepEqual(dailyQuestions(core, day, 17).map(s => s.kind), ["prompt"]);
    const [question, gratitude] = dailyQuestions(core, day, 18);
    assert.equal(gratitude?.kind, "gratitude");
    assert.equal(core.collections().length, 0);
    core.dismiss(gratitude!.key);
    assert.deepEqual(dailyQuestions(core, day, 23), [question]);
    assert.equal(addGratitude(core, day), null);
    assert.equal(core.collections().length, 0);
    const existing = core.createCollection("Gratitude");
    const first = addGratitude(core, "2034-03-16")!;
    assert.equal(first.col, existing);
    assert.equal(core.get(first.id)?.text, "16 mars 2034");
    core.renameCollection(existing, "Mes bons moments");
    restored.apply([core.encodeState()]);
    assert.equal(addGratitude(restored, "2034-03-16"), null);
    restored.dismiss(promptKey("2034-03-17"));
    assert.deepEqual(dailyQuestions(restored, "2034-03-17", 18).map(s => s.kind), ["gratitude"]);
    assert.equal(addGratitude(restored, "2034-03-17")?.col, existing);
    assert.equal(restored.collectionView(existing)?.lines.length, 2);
    restored.deleteCollection(existing);
    const next = addGratitude(restored, "2034-03-18")!;
    assert.notEqual(next.col, existing);
    assert.equal(restored.collectionView(next.col)?.collection.name, "Gratitude");
  } finally {
    core.free();
    restored.free();
  }
});
