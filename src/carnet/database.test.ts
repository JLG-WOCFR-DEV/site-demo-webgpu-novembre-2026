import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collectionPlace, createCore, dayPlace } from "./core.ts";
import { TRACKERS_DB, MOODS_DB, databaseId, type DbField } from "./database-types.ts";
const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
const field = (name: string, kind: DbField["kind"], extra: Partial<DbField> = {}): DbField => ({
  id: databaseId(),
  name,
  kind,
  choices: [],
  target: "",
  operation: "",
  sources: [],
  ...extra,
});
const month = "2024-02";
test("la migration du checkpoint P9 garde les identités, le 29 février et les deux sens d’édition", async () => {
  const c = await createCore(wasm);
  try {
    c.apply([readFileSync(new URL("../../crates/carnet-core/tests/fixtures/bases-v2.bin", import.meta.url))]);
    assert.equal(c.schema(), 2);
    const { id: base } = c.collections()[0]!,
      old = c.collectionView(base)!.lines[0]!,
      tracker = c.trackers(month)[0]!;
    c.migrateDatabases();
    assert.equal(c.schema(), 3);
    c.takeUpdates();
    const defaultView = c.dbSpec(TRACKERS_DB)!.views[0]!;
    const trackerView = {
      ...defaultView,
      id: databaseId(),
      query: { filter: { field: tracker.id, op: "eq", value: true } },
    };
    c.dbView(TRACKERS_DB, trackerView);
    const savedQuery = () => c.dbSpec(TRACKERS_DB)!.views.find((v) => v.id === trackerView.id)!.query;
    c.deleteTracker(tracker.id);
    assert.equal(c.dbQuery(TRACKERS_DB, savedQuery(), month, 0, 0).total, 29);
    c.restoreTracker(tracker.id);
    assert.deepEqual(savedQuery().filter, trackerView.query.filter);
    c.takeUpdates();
    c.migrateDatabases();
    assert.equal(c.takeUpdates().length, 0);
    const days = () => c.dbQuery(TRACKERS_DB, {}, month, 0, 31).rows;
    assert.equal(days().length, 29);
    assert.equal(days()[28]!.values[tracker.id], true);
    c.dbCell(TRACKERS_DB, "2024-02-29", tracker.id, false);
    assert.equal(c.trackers(month)[0]!.count, 0);
    c.toggleTracker(tracker.id, "2024-02-02");
    assert.equal(days()[1]!.values[tracker.id], true);
    c.dbCell(MOODS_DB, "2024-02-29", "mood", 2);
    assert.equal(c.yearView(2024, "2024-02-29").months[1]!.moods[28], 2);
    c.setMood("2024-02-29", 0);
    assert.equal(c.dbQuery(MOODS_DB, {}, month, 28, 1).rows[0]!.values.mood, undefined);
    c.enableDatabase(base);
    assert.equal(c.dbQuery(base, {}, month, 0, 1).rows[0]!.id, old.id);
    c.setBlockOption(old.id, "icon", "x");
    assert.equal(c.schema(), 3);
  } finally {
    c.free();
  }
});
test("cellules et schéma convergent par propriété, formules et index suivent les écritures distantes", async () => {
  const a = await createCore(wasm),
    b = await createCore(wasm);
  try {
    const id = a.createCollection("Budget");
    a.enableDatabase(id);
    const row = a.add(collectionPlace(id), { text: "Pain" });
    const n = field("Coût", "number"),
      check = field("Payé", "checkbox"),
      sum = field("Total", "formula", { sources: [n.id], operation: "sum" }),
      pct = field("Fait", "formula", { sources: [check.id], operation: "percent" });
    for (const f of [n, check, sum, pct]) a.dbField(id, f);
    b.apply([a.encodeState()]);
    a.dbCell(id, row, n.id, 18);
    b.dbCell(id, row, check.id, true);
    a.apply([b.diff(a.stateVector())]);
    b.apply([a.diff(b.stateVector())]);
    const query = {
      filter: { all: [{ field: sum.id, op: "gt", value: 15 }, { any: [{ field: check.id, op: "eq", value: true }] }] },
      sorts: [
        { field: n.id, desc: true },
        { field: "title", desc: false },
      ],
      group: check.id,
      aggregate: n.id,
    };
    const result = a.dbQuery(id, query, month, 0, 2);
    assert.deepEqual(result, b.dbQuery(id, query, month, 0, 2));
    assert.equal(result.groups[0]!.sum, 18);
    assert.equal(result.rows[0]!.values[pct.id], 100);
    assert.throws(() => a.dbCell(id, row, n.id, "18"));
    assert.throws(() => a.dbCell(id, row, sum.id, 4));
    a.dbCell(id, row, n.id, null);
    assert.equal(a.dbQuery(id, query, month, 0, 10).total, 0);
    a.migrate(row, dayPlace("2024-02-29"));
    assert.equal(a.dbQuery(id, {}, month, 0, 10).total, 0);
    a.migrate(row, collectionPlace(id));
    assert.equal(a.dbQuery(id, {}, month, 0, 10).rows[0]!.values[check.id], true);
    a.delete(row);
    assert.equal(a.dbQuery(id, {}, month, 0, 10).total, 0);
    a.restore(row);
    assert.equal(a.dbQuery(id, {}, month, 0, 10).total, 1);
  } finally {
    a.free();
    b.free();
  }
});
test("dates avec heures et plage, relations et choix valident leurs valeurs et survivent à la sauvegarde", async () => {
  const c = await createCore(wasm),
    restored = await createCore(wasm);
  try {
    const id = c.createCollection("Livres");
    c.enableDatabase(id);
    const row = c.add(collectionPlace(id), { text: "Atlas" });
    const target = c.createCollection("Auteurs");
    c.enableDatabase(target);
    const author = c.add(collectionPlace(target), { text: "Lou" });
    for (const [f, v, bad] of [
      [field("Lecture", "date"), { start: "2024-02-29T10:00", end: "2024-03-01T11:00" }, { start: "2024-02-30" }],
      [field("Auteur", "relation", { target }), author, row],
      [field("Page", "page"), id, "absente"],
      [field("Genres", "multiChoice", { choices: ["Roman", "Essai"] }), ["Essai"], ["Autre"]],
    ] as const) {
      c.dbField(id, f);
      c.dbCell(id, row, f.id, v as never);
      assert.throws(() => c.dbCell(id, row, f.id, bad as never));
    }
    const v = c.dbSpec(id)!.views[0]!;
    c.dbView(id, { ...v, id: databaseId(), name: "Bibliothèque", layout: "gallery", visible: ["title"] });
    restored.apply([c.encodeState()]);
    assert.deepEqual(restored.dbSpec(id), c.dbSpec(id));
    assert.deepEqual(restored.dbQuery(id, {}, month, 0, 10), c.dbQuery(id, {}, month, 0, 10));
  } finally {
    c.free();
    restored.free();
  }
});
