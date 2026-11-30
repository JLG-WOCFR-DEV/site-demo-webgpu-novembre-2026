import { test } from "node:test";
import assert from "node:assert/strict";
import { chainCell, petal } from "./trackers.ts";

test("un pétale par date, espacé et contenu dans 160 px, pour les quatre longueurs de mois", () => {
  for (const days of [28, 29, 30, 31]) {
    const petals = Array.from({ length: days }, (_, i) => petal(i, days));
    assert.deepEqual(petals[0], { x: 80, y: 12, angle: 0 });
    for (const [i, { x, y, angle }] of petals.entries()) {
      const next = petals[(i + 1) % days]!;
      assert.ok(x >= 9 && x <= 151 && y >= 9 && y <= 151 && angle >= 0 && angle < 360);
      assert.ok(Math.hypot(x - next.x, y - next.y) >= 13);
    }
  }
});

test("les jours restent adjacents, même au passage d'une ligne à l'autre", () => {
  for (let i = 0; i < 30; i++) {
    const a = chainCell(i), b = chainCell(i + 1);
    const offset = a.next === "down" ? [1, 0] : [0, a.next === "right" ? 1 : -1];
    assert.deepEqual([b.row - a.row, b.col - a.col], offset);
  }
});
