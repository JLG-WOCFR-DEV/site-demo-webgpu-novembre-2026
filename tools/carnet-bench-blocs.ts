import { readFileSync } from "node:fs";
import { createCore, dayPlace } from "../src/carnet/core.ts";

const core = await createCore(readFileSync(new URL("../src/carnet/wasm/carnet_bg.wasm", import.meta.url)));
const place = dayPlace("2034-03-18");
for (let i = 0; i < 9999; i++) core.add(place, { text: String(i) });
const id = core.add(place, { text: "a".repeat(5000) });
core.formatText(id, 2000, 1000, "italic", "1");
core.takeUpdates();
const samples = [];
for (let i = 0; i < 1050; i++) {
  const t = performance.now();
  core.spliceText(id, 2500, 1, i % 2 ? "a" : "b");
  core.takeUpdates();
  if (i >= 50) samples.push(performance.now() - t);
}
samples.sort((a, b) => a - b);
const p95 = samples[Math.ceil(samples.length * 0.95) - 1]!;
console.log(
  JSON.stringify(
    {
      blocks: 10000,
      length: 5000,
      samples: samples.length,
      p95Ms: +p95.toFixed(4),
      budgetMs: 2,
      platform: process.platform + " " + process.arch,
      node: process.version,
    },
    null,
    2,
  ),
);
core.free();
if (p95 >= 2) process.exitCode = 1;
