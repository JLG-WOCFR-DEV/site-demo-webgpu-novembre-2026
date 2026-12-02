import { test } from "node:test";
import assert from "node:assert/strict";
import { bookProgress } from "./book.ts";

test("la tranche répartit les feuillets selon le nombre de jours de l’année", () => {
  assert.equal(bookProgress("2026-01-01"), 0);
  assert.equal(bookProgress("2026-12-31"), 1);
  assert.equal(bookProgress("2024-02-29"), 59 / 365);
  assert.equal(bookProgress("2024-03-01"), 60 / 365);
  assert.equal(bookProgress("2026-03-01"), 59 / 364);
});
