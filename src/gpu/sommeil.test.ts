import { test } from "node:test";
import assert from "node:assert/strict";

// Un navigateur réduit au strict nécessaire : une file de requestAnimationFrame qu'on déroule à la main.
const g = globalThis as unknown as Record<string, unknown>;
let file: ((t: number) => void)[] = [];
let suivant = 1;
g.requestAnimationFrame = (fn: (t: number) => void) => (file.push(fn), suivant++);
g.cancelAnimationFrame = () => {};
g.addEventListener = () => {};
g.removeEventListener = () => {};
g.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
const { sommeil } = await import("./sommeil.ts");

/** Une image : chaque rappel en attente est appelé une fois ; renvoie combien il y en avait. */
const image = (t: number) => {
  const l = file;
  file = [];
  for (const fn of l) fn(t);
  return l.length;
};

test("wake() pendant l'image ne double pas la boucle (une capture, un fond animé)", () => {
  file = [];
  const s = sommeil(() => s.wake());
  const comptes = Array.from({ length: 20 }, (_, i) => image(i * 16));
  s.stop();
  // Avant la correction : 1, 2, 4, 8… rappels par image, jusqu'à faire tomber la page.
  assert.deepEqual(new Set(comptes), new Set([1]));
});

test("sans changement, la boucle s'endort ; wake() la relance", () => {
  file = [];
  const data = new Float32Array([1, 2, 3]);
  const s = sommeil(() => void s.idem(data));
  let n = 0;
  while (image(n * 16) > 0 && n < 100) n++;
  assert.ok(n < 100, "la boucle ne s'est pas endormie");
  assert.ok(s.asleep);
  s.wake();
  assert.equal(file.length, 1);
  assert.ok(!s.asleep);
  s.stop();
});
