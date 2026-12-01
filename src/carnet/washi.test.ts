import { test } from "node:test";
import assert from "node:assert/strict";
import { WASHI_PATTERNS, washiSegment, washiSvg } from "./washi.ts";

test("le washi s'aimante aux diagonales et aux axes à six degrés près", () => {
  const start = { x: 15, y: 30 };
  assert.deepEqual(washiSegment(start, { x: 175, y: 30 }), { x: 95, y: 30, length: 160, rot: 0 });
  assert.equal(washiSegment(start, { x: 5, y: 130 }).rot, 90);
  assert.equal(washiSegment(start, { x: 115, y: -59 }).rot, -45);
  assert.equal(washiSegment(start, { x: -145, y: 30 }).rot, 180);
  assert.equal(washiSegment(start, { x: 115, y: 60 }).rot, Math.atan2(30, 100) * 180 / Math.PI);
});

test("dix motifs et déchirures déterministes, indépendantes du motif et de la teinte", () => {
  const svg = (motif: string, seed: string, tint = "hiver") => washiSvg(motif, tint, 160, seed, "papier-1");
  const edge = (markup: string) => markup.match(/<path d="([^"]+)" fill="color-mix/)?.[1];
  assert.equal(new Set(WASHI_PATTERNS.map(p => svg(p, "a").match(/<pattern.*?<\/pattern>/s)?.[0])).size, 10);
  const a = edge(svg("vichy", "a"));
  assert.ok(a);
  assert.equal(a, edge(svg("rayures", "a", "ete")));
  assert.notEqual(a, edge(svg("vichy", "b")));
  assert.equal(svg("motif futur", "a"), svg("kraft", "a"));
});
