import { test } from "node:test";
import assert from "node:assert/strict";

// Un navigateur réduit au strict nécessaire : une file de requestAnimationFrame qu'on déroule à la main.
const g = globalThis as unknown as Record<string, unknown>;
let file: ((t: number) => void)[] = [];
let suivant = 1;
g.requestAnimationFrame = (fn: (t: number) => void) => (file.push(fn), suivant++);
g.cancelAnimationFrame = () => {};
// Les minuteries aussi, déroulées à la main.
let minuteries: { fn: () => void; ms: number; id: number }[] = [];
g.setTimeout = (fn: () => void, ms: number) => (minuteries.push({ fn, ms, id: suivant }), suivant++);
g.clearTimeout = (id: number) => void (minuteries = minuteries.filter((m) => m.id !== id));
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

test("un démontage pendant le rendu annule aussi la prochaine image différée", () => {
  file = [];
  minuteries = [];
  const boucle = sommeil(() => {
    boucle.plusTard(3000);
    boucle.stop();
  });
  image(0);
  assert.equal(minuteries.length, 0);
  assert.equal(file.length, 0);
  assert.ok(boucle.asleep);
});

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

test("plusTard() : la boucle reste éveillée sans rappel entre deux images ; wake() l'avance", () => {
  file = [];
  minuteries = [];
  const data = new Float32Array([1, 2, 3]);
  const vus: boolean[] = [];
  const s = sommeil(() => {
    vus.push(s.woke);
    if (s.idem(data)) s.plusTard(40);
  });
  image(0);
  image(16);
  // Deuxième image identique : aucune image demandée, une minuterie de 40 ms à la place.
  assert.equal(file.length, 0);
  assert.equal(minuteries.length, 1);
  assert.equal(minuteries[0]!.ms, 40);
  assert.ok(!s.asleep);
  // La minuterie échue : une image, marquée comme une reprise (l'écart n'est pas un pas d'image).
  minuteries.shift()!.fn();
  assert.equal(file.length, 1);
  image(60);
  assert.equal(vus.at(-1), true);
  // Des centaines de tranches : la boucle ne s'endort jamais (le fond bouge toujours).
  for (let i = 0; i < 200; i++) {
    assert.equal(minuteries.length, 1);
    minuteries.shift()!.fn();
    image(100 + i * 40);
  }
  assert.ok(!s.asleep);
  // Une entrée pendant l'attente : la minuterie tombe, l'image vient aussitôt.
  s.wake();
  assert.equal(minuteries.length, 0);
  assert.equal(file.length, 1);
  s.stop();
});
