import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore } from "./core.ts";
import { changeRibbon, readRibbons, ribbonPage } from "./ribbons.ts";

test("trois rubans distincts, semaine frontière, remplacement et restauration", async () => {
  const bytes = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
  const core = await createCore(bytes), restored = await createCore(bytes);
  try {
    const day = "2034-01-01";
    const week = ribbonPage("week", day, null);
    assert.deepEqual(week, { vue: "week", jour: "2033-12-26" });
    core.setPref("rubans", JSON.stringify([null, { couleur: "ocean", vue: "day", jour: "2034-02-31" }]));
    assert.deepEqual(readRibbons(core), []);
    changeRibbon(core, week, false);
    changeRibbon(core, ribbonPage("week", "2033-12-31", null), false);
    const month = ribbonPage("month", "2034-01-23", null);
    changeRibbon(core, month, false);
    const collection = ribbonPage("collections", day, core.createCollection("Voyages"));
    changeRibbon(core, collection, false);
    assert.equal(readRibbons(core).length, 3);
    assert.throws(() => changeRibbon(core, ribbonPage("day", day, null), false), /Retire/);
    restored.apply([core.encodeState()]);
    assert.deepEqual(readRibbons(restored), readRibbons(core));
    changeRibbon(restored, month, true);
    changeRibbon(restored, ribbonPage("year", day, null), false);
    assert.deepEqual(readRibbons(restored).map(r => r.vue), ["week","collections","year"]);
  } finally { core.free(); restored.free(); }
});
