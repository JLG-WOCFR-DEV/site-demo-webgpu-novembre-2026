import { test } from "node:test";
import assert from "node:assert/strict";
import { repeatChoices, rhythmLabel } from "./repeat.ts";

test("un rythme se dit avec le jour d'origine", () => {
  // Le 1er décembre 2026 est un mardi.
  assert.equal(rhythmLabel("day", "2026-12-01"), "Chaque jour");
  assert.equal(rhythmLabel("weekday", "2026-12-01"), "Du lundi au vendredi");
  assert.equal(rhythmLabel("week", "2026-12-01"), "Chaque mardi");
  assert.equal(rhythmLabel("twoWeeks", "2026-12-01"), "Un mardi sur deux");
  assert.equal(rhythmLabel("month", "2026-12-01"), "Le 1er de chaque mois");
  assert.equal(rhythmLabel("month", "2026-12-15"), "Le 15 de chaque mois");
  assert.equal(rhythmLabel("year", "2026-12-01"), "Chaque 1er décembre");
  assert.equal(rhythmLabel("year", "2026-07-14"), "Chaque 14 juillet");
});

test("le jour ne dépend pas du fuseau de l'appareil", () => {
  assert.equal(rhythmLabel("week", "2026-01-01"), "Chaque jeudi");
  assert.equal(rhythmLabel("week", "2026-12-31"), "Chaque jeudi");
});

test("un samedi ne propose pas les jours ouvrés", () => {
  assert.deepEqual(repeatChoices("2026-12-01").map(c => c[0]), ["day", "weekday", "week", "twoWeeks", "month", "year"]);
  assert.deepEqual(repeatChoices("2026-12-05").map(c => c[0]), ["day", "week", "twoWeeks", "month", "year"]);
  assert.deepEqual(repeatChoices("2026-12-06").map(c => c[0]), ["day", "week", "twoWeeks", "month", "year"]);
});
