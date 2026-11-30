import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore } from "./core.ts";
import { collectionStarters, createTemplatedCollection, templateOf, templates } from "./templates.ts";

test("les amorces restent propres à chaque collection et leur état suit le carnet", async () => {
  const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
  const core = await createCore(wasm), restored = await createCore(wasm);
  try {
    assert.equal(templates.length, 9);
    const old = core.createCollection("Archives");
    assert.equal(templateOf(core, old).id, "vide");
    const trip = createTemplatedCollection(core, "voyage", " Auvergne ");
    const other = createTemplatedCollection(core, "voyage", "");
    assert.equal(core.collectionView(trip)?.collection.name, "Auvergne");
    assert.equal(core.collectionView(other)?.collection.name, "Voyage");
    assert.equal(core.collectionView(trip)?.lines.length, 0);
    const starters = collectionStarters(core, trip, templateOf(core, trip));
    assert.equal(starters.length, 3);
    core.dismiss(starters[0]!.key);
    restored.apply([core.encodeState()]);
    assert.deepEqual(collectionStarters(restored, trip, templateOf(restored, trip)), starters.slice(1));
    assert.equal(collectionStarters(restored, other, templateOf(restored, other)).length, 3);
  } finally { core.free(); restored.free(); }
});
