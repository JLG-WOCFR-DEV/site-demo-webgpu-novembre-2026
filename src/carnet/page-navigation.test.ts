import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { collectionPlace, createCore, dayPlace, weekPlace, type Core } from "./core.ts";
import { naturalDay } from "./palette.ts";
import { readRoute } from "./page-route.ts";

const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
const fresh = () => createCore(wasm);
const ids = (entries: { id: string }[]) => entries.map((e) => e.id);
const day = "2034-03-21";
const sync = (to: Core, from: Core) => to.apply([from.diff(to.stateVector())]);

test("index local, distant et restauré, filtres combinés et positions UTF-16", async () => {
  const a = await fresh(),
    b = await fresh();
  try {
    const page = a.createCollection("Voyage");
    const t = a.add(collectionPlace(page), { kind: "task", text: "🌿 Cafe\u0301 au lait" });
    a.add(dayPlace(day), { kind: "note", text: "Un café sans lait" });
    a.formatText(t, 3, 5, "date", day);
    a.setState(t, "done");
    sync(b, a);
    const filter = { kind: "task", page, state: "done" } as const;
    const found = b.searchFiltered('"cafe au" lai', filter, 10);
    assert.deepEqual(ids(found), [t]);
    assert.deepEqual(
      found[0]!.ranges.map(([i, j]) => found[0]!.text.slice(i, j)),
      ["Cafe\u0301 au", "lai"],
    );
    assert.equal(b.searchFiltered("caf", { from: day, to: day }, 10).length, 1);
    assert.deepEqual(ids(b.backlinks(day)), [t]);
    a.breakHistory();
    a.setText(t, "Paris");
    sync(b, a);
    assert.equal(b.searchFiltered("caf", filter, 10).length, 0);
    assert.equal(b.backlinks(day).length, 0);
    assert.equal(a.undoEdit(false), true);
    sync(b, a);
    assert.deepEqual(ids(b.backlinks(day)), [t]);
    a.deleteCollection(page);
    sync(b, a);
    assert.equal(b.backlinks(day).length, 0);
    a.restoreCollection(page);
    a.delete(t);
    sync(b, a);
    assert.equal(b.searchFiltered("", filter, 10).length, 0);
    a.restore(t);
    sync(b, a);
    assert.deepEqual(ids(b.searchFiltered("", filter, 10)), [t]);
    const c = await fresh();
    try {
      c.apply([b.encodeState()]);
      assert.deepEqual(ids(c.backlinks(day)), [t]);
    } finally {
      c.free();
    }
  } finally {
    a.free();
    b.free();
  }
});

test("pages historiques, métadonnées et déplacements concurrents convergent sans cycle", async () => {
  const a = await fresh(),
    b = await fresh();
  try {
    const p = a.createCollection("Maison"),
      q = a.createCollection("Travaux"),
      r = a.createCollection("Atelier");
    a.movePage(r, null, p);
    const ordered = ids(a.collections());
    assert.equal(ordered.indexOf(r) + 1, ordered.indexOf(p));
    sync(b, a);
    a.movePage(p, q, null);
    b.movePage(q, p, null);
    a.setPageDetail(p, "cover", "7");
    b.setPageDetail(p, "intention", "Ranger l’atelier");
    sync(a, b);
    sync(b, a);
    assert.deepEqual(a.collections(), b.collections());
    const rows = a.collections(),
      root = rows.find((x) => [p, q].includes(x.id) && !x.parent)!;
    const child = rows.find((x) => x.parent === root.id)!;
    assert.throws(() => a.movePage(root.id, child.id, null));
    assert.equal(rows.find((x) => x.id === p)!.cover, 7);
    assert.equal(rows.find((x) => x.id === p)!.intention, "Ranger l’atelier");
    a.deleteCollection(root.id);
    assert.ok(!a.collections().find((x) => x.id === child.id)!.parent);
    a.restoreCollection(root.id);
    assert.equal(a.collections().find((x) => x.id === child.id)!.parent, root.id);
  } finally {
    a.free();
    b.free();
  }
});

test("deux préparations de semaine hors ligne donnent un seul modèle modifiable", async () => {
  const a = await fresh(),
    b = await fresh();
  try {
    const place = weekPlace("2034-03-20"),
      lines = [{ text: "Intention" }, { kind: "task" as const, text: "Priorité" }];
    assert.ok(a.applyPeriodTemplate(place, lines));
    assert.ok(b.applyPeriodTemplate(place, lines));
    sync(a, b);
    sync(b, a);
    assert.deepEqual(a.all(), b.all());
    assert.equal(a.all().length, 2);
    a.setText(a.all()[0]!.id, "Ma semaine");
    assert.equal(a.applyPeriodTemplate(place, lines), false);
    assert.ok(a.all().some((e) => e.text === "Ma semaine"));
  } finally {
    a.free();
    b.free();
  }
});

test("liens canoniques et historiques, prochain mardi y compris un mardi", () => {
  assert.equal(naturalDay("mardi prochain", "2034-03-21"), "2034-03-28");
  assert.equal(naturalDay("demain", "2034-12-31"), "2035-01-01");
  assert.equal(naturalDay("2034-02-30"), null);
  const route = (s: string) => readRoute(new URL("https://carnet.local/" + s), day);
  assert.deepEqual(route("?page=abc"), route("?vue=collections&collection=abc"));
  assert.deepEqual(route("?page=day:2034-03-21"), route("?vue=jour&date=2034-03-21"));
});

test("recherche paginée · le repère survit aux suppressions et respecte les dates du journal", async () => {
  const b = await fresh();
  try {
    const term = "carnaval";
    for (const date of ["2034-03-19", day, day, day, "2034-03-22"])
      b.add(dayPlace(date), { text: term });
    b.add(weekPlace("2034-03-20"), { text: term });
    const dates = { from: "2034-03-20", to: day };
    const expected = b.searchFiltered(term, dates, 20);
    assert.equal(expected.length, 4);
    const first = b.searchFiltered(term, dates, 2);
    assert.deepEqual(ids(first), ids(expected.slice(0, 2)));
    const last = first[1]!;
    b.delete(last.id);
    b.add(dayPlace("2034-03-22"), { text: term });
    const rest = b.searchFiltered(term, { ...dates, after: [last.sortTime, last.id] }, 10);
    assert.deepEqual(ids(rest), ids(expected.slice(2)));
    assert.deepEqual(b.searchFiltered(term, { ...dates, after: [0, "absent"] }, 5), []);
  } finally { b.free(); }
});

test("dates françaises de la palette et jours autour du changement d’année", () => {
  for (const [query, expected] of [
    ["Hier", "2024-12-31"], ["avant-hier", "2024-12-30"],
    [" APRÈS DEMAIN ", "2025-01-03"], ["mercredi dernier", "2024-12-25"],
    ["mardi dernier", "2024-12-31"], ["mercredi prochain", "2025-01-08"],
    [" 1/2/2024 ", "2024-02-01"], ["29/02/2024", "2024-02-29"],
    ["29/02/2025", null], ["31/04/2025", null], ["1/2/24", null], ["notes d’hier", null],
  ] as const) assert.equal(naturalDay(query, "2025-01-01"), expected, query);
});

test("priorités sans mot-clé · pages, modifications et pagination", async () => {
  const b = await fresh();
  try {
    const col = b.createCollection("Archives");
    const note = b.add(collectionPlace(col), { kind: "note", text: "Relire", priority: true });
    const event = b.add(dayPlace(day), { kind: "event", text: "Rencontre", priority: true });
    b.add(dayPlace(day), { kind: "task", text: "Course" });
    const filter = { priority: true };
    const [first] = b.searchFiltered("", filter, 1);
    assert.ok(first);
    const rest = b.searchFiltered("", { ...filter, after: [first.sortTime, first.id] }, 1);
    assert.deepEqual(new Set([first.id, ...ids(rest)]), new Set([note, event]));
    b.setMarks(note, false, false);
    assert.deepEqual(ids(b.searchFiltered("", filter, 10)), [event]);
    b.setMarks(note, true, false);
    b.deleteCollection(col);
    assert.deepEqual(ids(b.searchFiltered("", filter, 10)), [event]);
  } finally { b.free(); }
});

test("dates en toutes lettres · libellés de Carnet et dates impossibles", () => {
  const date = new Date(2024, 1, 29);
  for (const options of [
    { dateStyle: "full" },
    { weekday: "short", day: "numeric", month: "short", year: "numeric" },
  ] as const) {
    const label = new Intl.DateTimeFormat("fr-FR", options).format(date);
    assert.equal(naturalDay(label), "2024-02-29", label);
  }
  assert.equal(naturalDay("1er août 2027"), "2027-08-01");
  assert.equal(naturalDay(" 29 FEVRIER 2024 "), "2024-02-29");
  for (const query of ["29 février 2025", "31 avril 2025", "vendredi 29 février 2024", "notes du 4 mai 2008"]) {
    assert.equal(naturalDay(query), null, query);
  }
});
