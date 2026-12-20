import assert from "node:assert/strict";
import { test } from "node:test";
import { fracturer } from "./bris.ts";
import { BRIS, SLIDE_TRANSITION_DUREES } from "./slide-transition.ts";

test("les quatre verres ont une durée et un ordre correspondant aux variantes du shader", () => {
  assert.deepEqual(BRIS.map(nom => SLIDE_TRANSITION_DUREES[nom]), [1.05, 1.1, 1.25, 1.35]);
});

for (const trempe of [false, true]) {
  test(`la vitre ${trempe ? "trempée" : "étoilée"} couvre la photo entière en paysage et en portrait`, () => {
    for (const rapport of [16 / 9, 390 / 844, 1]) {
      const { sommets: s, x, y } = fracturer(rapport, 0.37, trempe, false);
      const retour = fracturer(rapport, 0.37, trempe, true);
      assert.ok(x > 0.5 && Math.abs(1 - retour.x - x) < 1e-6);
      assert.equal(y, retour.y);
      assert.equal(s.length % 18, 0);
      assert.ok(s.length / 18 < 7000);
      let aire = 0;
      for (let i = 0; i < s.length; i += 18) {
        const [ax, ay, px, py, da, graine, bx, by, qx, qy, db, g, cx, cy, rx, ry, dc, h] = s.subarray(i, i + 18);
        for (const v of [ax, ay, bx, by, cx, cy]) assert.ok(v! >= -1e-6 && v! <= 1.000001);
        assert.ok(px === qx && qx === rx && rx === cx && py === qy && qy === ry && ry === cy);
        assert.ok(graine === g && g === h && da === 0 && db === 0 && dc! > 0);
        aire += Math.abs((bx! - ax!) * (cy! - ay!) - (by! - ay!) * (cx! - ax!)) / 2;
      }
      assert.ok(Math.abs(aire - 1) < 1e-6, `aire totale : ${aire}`);
    }
  });
}
