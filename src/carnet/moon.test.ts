import { test } from "node:test";
import assert from "node:assert/strict";
import { moonIcon, moonPhase } from "./moon.ts";

test("les quatre phases principales tombent le jour de l'almanach en UTC", () => {
  // https://aa.usno.navy.mil/calculated/moon/phases?date=2026-01-01&format=p&nump=60&submit=Get+Data
  for (const [day, phase] of [
    ["2026-02-17", 0], ["2026-02-24", 2], ["2026-03-03", 4], ["2026-03-11", 6],
    ["2026-09-11", 0], ["2026-09-18", 2], ["2026-09-26", 4], ["2026-10-03", 6],
  ] as const) {
    assert.equal(moonPhase(day).phase, phase, day);
  }
  assert.equal(moonPhase("2026-02-20").phase, 1);
  assert.equal(moonPhase("2026-02-26").phase, 3);
  assert.equal(moonPhase("2026-03-05").phase, 5);
  assert.equal(moonPhase("2026-03-15").phase, 7);
});

test("l'icône garde un contour et trace différemment les deux quartiers", () => {
  const first = moonIcon(90);
  const last = moonIcon(270);
  assert.match(first, /A6 6 0 0 1 8 14 L8 2/);
  assert.match(last, /A6 6 0 0 0 8 14 L8 2/);
  assert.match(first, /aria-hidden="true"/);
});
