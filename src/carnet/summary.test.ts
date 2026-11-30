import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collectionPlace, createCore, dayPlace, monthPlace, weekPlace } from "./core.ts";
import { frequentWords, longestStreak } from "./summary.ts";

const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));

test("bilan vide et limites du mois, même après un déplacement", async () => {
  const core = await createCore(wasm);
  try {
    const month = "2024-02";
    assert.deepEqual(core.monthActivity(month), { done: 0, open: 0, events: 0, writtenDays: 0, moods: [0,0,0,0,0], texts: [] });
    const first = dayPlace("2024-02-01"), leap = dayPlace("2024-02-29");
    const done = core.add(first, { kind: "task", text: "Lue" });
    core.setState(done, "done");
    core.add(first, { text: "Lecture" });
    core.add(monthPlace(month, leap.day), { kind: "event", text: "Concert" });
    core.add(weekPlace("2024-02-26"), { kind: "task", text: "Écrire" });
    core.setState(core.add(monthPlace(month), { kind: "task", text: "Relire" }), "cancelled");
    core.migrate(core.add(leap, { kind: "task", text: "Mars" }), monthPlace("2024-03"));
    core.delete(core.add(dayPlace("2024-02-04"), { kind: "event", text: "Oubli" }));
    core.add(weekPlace("2024-01-29"), { text: "Janvier" });
    core.add(collectionPlace(core.createCollection("Livres")), { text: "Collection" });
    core.setMood("2024-02-12", 1);
    core.setMood("2024-02-29", 5);
    core.setMood("2024-03-01", 4);
    const activity = core.monthActivity(month);
    assert.deepEqual({ ...activity, texts: activity.texts.sort() }, {
      done: 1, open: 1, events: 1, writtenDays: 2, moods: [1,0,0,0,1],
      texts: ["Concert", "Lecture", "Lue", "Relire", "Écrire"],
    });
  } finally {
    core.free();
  }
});

test("mots fréquents français, élisions, accents composés ou décomposés et ex æquo", () => {
  assert.deepEqual(frequentWords(["Je n’ai que 2 ou 3 de ces 4"]), []);
  assert.deepEqual(frequentWords(["L’Été, l’e\u0301te\u0301 et l'été", "du jardin au marché", "marché jardin", "avec mon vélo"]), [
    ["été", 3], ["jardin", 2], ["marché", 2],
  ]);
});

test("séries interrompues et coupées aux limites du mois", async () => {
  const core = await createCore(wasm);
  try {
    const id = core.createTracker("Marche");
    for (const day of ["02-28", "03-01", "03-02", "03-29", "03-30", "03-31", "04-01"]) {
      core.toggleTracker(id, "2025-" + day);
    }
    const [row] = core.trackers("2025-03");
    assert.equal(row!.count, 5);
    assert.equal(longestStreak(row!.days), 3);
    assert.equal(longestStreak(core.trackers("2025-05")[0]!.days), 0);
  } finally {
    core.free();
  }
});
