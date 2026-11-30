import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore, dayPlace, collectionPlace, type SearchFilter } from "../src/carnet/core.ts";
const core = await createCore(readFileSync(new URL("../src/carnet/wasm/carnet_bg.wasm", import.meta.url)));
const page = core.createCollection("Lectures");
for (let i = 0; i < 10000; i++) {
  const place = i % 8 ? dayPlace("2034-03-" + String(1 + (i % 28)).padStart(2, "0")) : collectionPlace(page);
  core.add(place, {
    kind: i % 3 ? "task" : "note",
    text: ["Réserver le café du quartier", "Préparer la randonnée", "Reprendre le carnet de voyage"][i % 3] + " — " + i,
  });
}
const queries: [string, SearchFilter, number][] = [
  ["cafe", {}, 50],
  ["quart", {}, 50],
  ['"carnet de voyage"', {}, 50],
  ["randon 9997", {}, 1],
  ["introuvable", {}, 0],
  ["quart", { page, kind: "note" }, 50],
  ["carnet", { from: "2034-03-01", to: "2034-03-10", state: "open" }, 50],
];
core.search("cafe", 1);
const cases = queries.map(([query, filter, expected]) => {
  assert.equal(core.searchFiltered(query, filter, 50).length, expected);
  const times: number[] = [];
  for (let i = 0; i < 120; i++) {
    const t = performance.now();
    core.searchFiltered(query, filter, 50);
    if (i >= 20) times.push(performance.now() - t);
  }
  return { query, filter: Object.keys(filter), p95Ms: +times.sort((a, b) => a - b)[94]!.toFixed(3) };
});
console.log(
  JSON.stringify(
    { entries: 10000, samplesPerQuery: 100, budgetMs: 8, platform: process.platform + " " + process.arch, cases },
    null,
    2,
  ),
);
core.free();
if (cases.some((c) => c.p95Ms >= 8)) process.exitCode = 1;
