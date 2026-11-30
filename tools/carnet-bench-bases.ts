// Chaque mesure utilise une requête différente pour inclure filtre, tri et groupe hors cache de résultat.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore, collectionPlace } from "../src/carnet/core.ts";
import { databaseId, type DbField } from "../src/carnet/database-types.ts";
const core = await createCore(readFileSync(new URL("../src/carnet/wasm/carnet_bg.wasm", import.meta.url)));
const base = core.createCollection("Lectures");
core.enableDatabase(base);
const groups = Array.from({ length: 10 }, (_, i) => "Rayon " + i);
const cost: DbField = {
  name: "Prix",
  id: databaseId(),
  kind: "number",
  choices: [],
  operation: "",
  sources: [],
  target: "",
};
const category = { ...cost, name: "Rayon", id: databaseId(), kind: "choice" as const, choices: groups };
const done = { ...cost, name: "Lu", id: databaseId(), kind: "checkbox" as const };
for (const f of [cost, category, done]) core.dbField(base, f);
for (let i = 0; i < 10000; i++) {
  const id = core.add(collectionPlace(base), { text: "Livre " + i });
  core.dbCell(base, id, cost.id, (i * 73) % 1000);
  core.dbCell(base, id, category.id, groups[i % 10]!);
  core.dbCell(base, id, done.id, i % 3 === 0);
}
assert.equal(core.dbQuery(base, {}, "2024-02", 0, 0).total, 10000);
const times: number[] = [];
for (let i = 0; i < 110; i++) {
  const q = {
    filter: {
      all: [
        { field: category.id, op: "eq", value: groups[i % 10]! },
        { field: cost.id, op: "gte", value: 100 + i },
      ],
    },
    sorts: [
      { field: cost.id, desc: true },
      { field: "title", desc: false },
    ],
    group: done.id,
    aggregate: cost.id,
  };
  const start = performance.now();
  const result = core.dbQuery(base, q, "2024-02", 0, 48);
  const ms = performance.now() - start;
  assert.equal(result.groups.length, 2);
  assert.equal(result.rows.length, 48);
  assert.ok(result.total >= 700);
  if (i >= 10) times.push(ms);
}
const p95Ms = +times.sort((a, b) => a - b)[94]!.toFixed(3);
console.log(
  JSON.stringify(
    {
      rows: 10000,
      samples: times.length,
      resultPage: 48,
      p95Ms,
      budgetMs: 10,
      platform: process.platform + " " + process.arch,
    },
    null,
    2,
  ),
);
core.free();
if (p95Ms >= 10) process.exitCode = 1;
