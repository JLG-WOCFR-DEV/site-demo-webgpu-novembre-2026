import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("les chaînes des composants du manuel passent par le module de textes", () => {
  const manual = readFileSync(new URL("./manuel.ts", import.meta.url), "utf8");
  assert.doesNotMatch(manual, /\.(?:textContent|innerHTML)\s*=\s*["'`][\p{L}]/u);
  assert.doesNotMatch(manual, /setAttribute\(\s*["'](?:aria-label|title)["']\s*,\s*["'][\p{L}]/u);
  assert.doesNotMatch(manual, /\bel\([^\n,]+,\s*[^\n,]+,\s*["'][\p{L}]/u);
});
