import { test } from "node:test";
import assert from "node:assert/strict";
import { STAMP_MODELS, stampDate, stampSvg } from "./stamp.ts";

test("le manque d’encre est stable pour un même tampon", () => {
  const pattern = (seed: string, model = "dateur", tint = "hiver") =>
    stampSvg(model, tint, "2026-12-02", seed, "sample").match(/<mask[^>]*>.*?<path d="([^"]+)"/s)?.[1];
  assert.ok(pattern("id-a"));
  assert.equal(pattern("id-a"), pattern("id-a", "meteo", "ete"));
  assert.notEqual(pattern("id-a"), pattern("id-b"));
  assert.equal(new Set(STAMP_MODELS.map(model => stampSvg(model, "hiver", "", "a", "sample"))).size, 4);
  assert.equal(stampDate("2026-12-02"), "02.12.2026");
  assert.equal(stampDate("<path>"), "");
});
