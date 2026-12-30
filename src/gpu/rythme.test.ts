/** Le rythme au repos : espacer, s'arrêter, repartir ; et les pas fixes, qui ne dépendent pas de l'écran. */
import { strict as assert } from "node:assert";
import test, { mock } from "node:test";

let heure = 0;
let images: ((t: number) => void)[] = [];
const g = globalThis as unknown as Record<string, unknown>;
g.requestAnimationFrame = (fn: (t: number) => void) => images.push(fn);
g.cancelAnimationFrame = (n: number) => void (images[n - 1] = () => {});
mock.method(performance, "now", () => heure);
mock.timers.enable({ apis: ["setTimeout"] });
const { demanderImage, GRACE_MS, imageEspacee, pasFixes, reveiller } = await import("./rythme.ts");
const jouer = (t: number) => {
  const l = images;
  images = [];
  for (const f of l) f(t);
};

test("rythme : plein pendant la grâce, espacé ensuite, arrêté au repos jusqu'à l'entrée", () => {
  let n = 0;
  const image = () => void n++;
  heure = 0;
  reveiller();
  demanderImage(image, "lent");
  jouer(1);
  assert.equal(n, 1, "une entrée récente : l'image suivante de l'écran");
  heure = GRACE_MS;
  demanderImage((t) => (n++, assert.ok(imageEspacee(t))), "lent");
  jouer(2);
  assert.equal(n, 1, "au calme : pas tout de suite");
  mock.timers.tick(26);
  jouer(3);
  assert.equal(n, 2);
  demanderImage(image, "repos");
  mock.timers.tick(60_000);
  jouer(4);
  assert.equal(n, 2, "au repos : rien");
  reveiller();
  jouer(5);
  assert.equal(n, 3, "une entrée : la boucle repart");
  heure += GRACE_MS;
  demanderImage(image, "repos")();
  reveiller();
  jouer(6);
  assert.equal(n, 3, "annulée : elle ne repart pas");
  // Annulation pendant un réveil : une boucle annulée ne doit pas être programmée.
  heure += GRACE_MS;
  let annuleeB = () => {};
  demanderImage(() => {
    n++;
    annuleeB();
  }, "repos");
  annuleeB = demanderImage(() => void n++, "repos");
  reveiller();
  jouer(7);
  assert.equal(n, 4, "la boucle annulée pendant le réveil ne s'exécute pas");
});

test("pas fixes : une seconde simulée dure une seconde, de 30 à 165 Hz", () => {
  for (const hz of [30, 60, 90, 120, 144, 165]) {
    const pas = pasFixes(1 / 120, 4);
    let n = 0;
    for (let i = 0; i < hz; i++) n += pas(1 / hz);
    assert.ok(Math.abs(n - 120) <= 1, `${hz} Hz : ${n} pas`);
  }
  assert.equal(pasFixes(1 / 60, 3)(5), 3, "un long trou ne se rattrape pas");
});
