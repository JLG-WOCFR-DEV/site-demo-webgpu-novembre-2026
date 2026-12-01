import { test } from "node:test";
import assert from "node:assert/strict";
import { cadence, Empreinte, CALME, CONTROLE_FILM_MS, FILM, GRACE_MS, garderScene, imageLegere, LEGERES_MAX, jusquALaTranche, type EtatLeger, type EtatScene } from "./cadence.ts";

const IMAGE = 1000 / 165;

/** Fait tourner la cadence `n` rappels à 165 Hz ; renvoie les décisions. `sig` donne l'empreinte de chaque image. */
function tourner(c: ReturnType<typeof cadence>, depart: number, n: number, o: { temps?: boolean; sig?: (i: number) => number; agite?: boolean } = {}) {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const now = depart + i * IMAGE;
    const t = now / 1000;
    const d = c.debut(now, { force: false, temps: o.temps ?? true, t });
    out.push(d);
    if (d === "rendre") c.fin(o.sig?.(i) ?? 42, { agite: o.agite ?? false, t });
  }
  return out;
}
const compter = (l: string[], d: string) => l.filter((x) => x === d).length;

test("en mouvement : chaque image est rendue", () => {
  const c = cadence();
  c.reveiller(0);
  const l = tourner(c, 0, 100);
  assert.equal(compter(l, "rendre"), 100);
});

test("des données qui changent : chaque image, même après la grâce", () => {
  const c = cadence();
  const l = tourner(c, 5000, 400, { sig: (i) => i });
  assert.equal(compter(l, "rendre"), 400);
});

test("une simulation (agite) : chaque image, même aux données identiques", () => {
  const c = cadence();
  const l = tourner(c, 5000, 400, { agite: true });
  assert.equal(compter(l, "rendre"), 400);
});

test("au calme, l'heure comptant : cadence film, une image par tranche du grain", () => {
  const c = cadence();
  c.reveiller(0);
  // Après la grâce et CALME images identiques, deux secondes de calme.
  tourner(c, 0, Math.ceil(GRACE_MS / IMAGE) + CALME + 5);
  const l = tourner(c, 2000, 330);
  const rendues = compter(l, "rendre");
  assert.ok(Math.abs(rendues - 2 * FILM) <= 2, `${rendues} images pour 2 s`);
  assert.equal(compter(l, "dormir"), 0);
});

test("au calme, sans l'heure (mouvement réduit) : le moteur dort", () => {
  const c = cadence();
  c.reveiller(0);
  const l = tourner(c, 0, 400, { temps: false });
  assert.equal(l.at(-1), "dormir");
  assert.ok(c.calme);
});

test("réveil : retour à chaque image pendant la grâce", () => {
  const c = cadence();
  tourner(c, 0, 400, { temps: false });
  c.reveiller(10_000);
  const l = tourner(c, 10_000, Math.floor(GRACE_MS / IMAGE) - 1, { temps: false });
  assert.equal(compter(l, "rendre"), l.length);
});

test("contrôle : une image, puis de nouveau le sommeil si rien n'a changé", () => {
  const c = cadence();
  tourner(c, 0, 400, { temps: false });
  c.controler();
  const l = tourner(c, 20_000, 2, { temps: false });
  assert.deepEqual(l, ["rendre", "dormir"]);
});

test("contrôle qui trouve un changement : retour à chaque image", () => {
  const c = cadence();
  tourner(c, 0, 400, { temps: false });
  c.controler();
  const l = tourner(c, 20_000, 10, { temps: false, sig: (i) => 1000 + i });
  assert.equal(compter(l, "rendre"), 10);
});

test("forcé : rendu même au calme", () => {
  const c = cadence();
  tourner(c, 0, 400, { temps: false });
  assert.equal(c.debut(30_000, { force: true, temps: false, t: 30 }), "rendre");
});

test("empreinte : quantifiée au 1/256, l'heure masquée, les entiers au bit près", () => {
  const e = new Empreinte();
  const h = (f: (e: Empreinte) => void) => {
    e.debut();
    f(e);
    return e.valeur;
  };
  const a = new Float32Array([1, 2, 3, 4]);
  const b = new Float32Array([1, 2, 3, 4.0001]);
  assert.equal(h((x) => x.ajouter(1, 0, a)), h((x) => x.ajouter(1, 0, b)));
  assert.notEqual(h((x) => x.ajouter(1, 0, a)), h((x) => x.ajouter(1, 0, new Float32Array([1, 2, 3, 5]))));
  // L'heure (indice 3) masquée : deux heures différentes, même empreinte.
  assert.equal(h((x) => x.ajouter(1, 0, new Float32Array([1, 2, 3, 10]), 0, undefined, 3)), h((x) => x.ajouter(1, 0, new Float32Array([1, 2, 3, 99]), 0, undefined, 3)));
  // Même données, autre tampon : autre empreinte.
  assert.notEqual(h((x) => x.ajouter(1, 0, a)), h((x) => x.ajouter(2, 0, a)));
  // Couleurs tassées en Uint32 (des NaN si on les lisait en flottants) : chaque bit compte.
  assert.notEqual(h((x) => x.ajouter(1, 0, new Uint32Array([0xff121212]))), h((x) => x.ajouter(1, 0, new Uint32Array([0xff121213]))));
  // Plage : seuls les éléments envoyés comptent.
  assert.equal(h((x) => x.ajouter(1, 0, new Float32Array([1, 2, 7, 7]), 0, 2)), h((x) => x.ajouter(1, 0, new Float32Array([1, 2, 9, 9]), 0, 2)));
});

test("jusquALaTranche : le temps qui reste avant l'image suivante du film", () => {
  // 24 images par seconde : tranches de 41,67 ms, plus 2 ms de marge.
  assert.ok(Math.abs(jusquALaTranche(0) - (1000 / 24 + 2)) < 1e-9);
  assert.ok(Math.abs(jusquALaTranche(0.01) - (1000 / 24 - 10 + 2)) < 1e-9);
  // Juste avant la limite : la marge seule.
  const t = 5 / 24 - 1e-6;
  assert.ok(jusquALaTranche(t) >= 2 && jusquALaTranche(t) < 2.01);
  // L'heure atteinte, la tranche est bien la suivante.
  const u = 3.333;
  assert.equal(Math.floor((u + jusquALaTranche(u) / 1000 + 1e-9) * 24), Math.floor(u * 24) + 1);
});

test("scène gardée : au calme, même taille, même empreinte, rien d'animé", () => {
  const prec = { w: 1440, h: 900, dpr: 1, empreinte: 1234 };
  const calme: EtatScene = {
    ...prec,
    animee: false,
    simule: false,
    traces: false,
    televerse: false,
    miseEnPage: false,
    capture: false,
    sommaire: false,
    calme: true,
    forcee: false,
  };
  assert.equal(garderScene(prec, calme), true);
  // Aucune scène rendue avant : il faut la rendre.
  assert.equal(garderScene(null, calme), false);
  // Chaque condition, seule, fait repasser à « rendre ».
  const contraires: Partial<EtatScene>[] = [
    { w: 1441 },
    { h: 901 },
    { dpr: 2 },
    { empreinte: 1235 },
    { animee: true },
    { simule: true },
    { traces: true },
    { televerse: true },
    { miseEnPage: true },
    { capture: true },
    { sommaire: true },
    { calme: false },
    { forcee: true },
  ];
  for (const c of contraires) assert.equal(garderScene(prec, { ...calme, ...c }), false, JSON.stringify(c));
});

test("scène gardée : une entrée fait sortir du calme, l'image qui suit redessine la scène", () => {
  // Toute entrée (pointeur, molette, clavier, redimensionnement…) passe par reveiller() : le calme tombe aussitôt,
  // donc garderScene refuse dès l'image suivante.
  const c = cadence();
  for (let i = 0; i <= CALME; i++) c.fin(7, { agite: false, t: i / 100 });
  assert.equal(c.calme, true);
  c.reveiller(5000);
  assert.equal(c.calme, false);
});

test("attendre : après une image au calme, la suivante attend la tranche ; pas pendant la grâce ni en mouvement réduit", () => {
  const c = cadence();
  c.reveiller(0);
  // Pendant la grâce, ou tant que les données n'ont pas été identiques CALME fois : chaque image.
  for (let i = 0; i <= CALME; i++) c.fin(7, { agite: false, t: i / 100 });
  assert.equal(c.attendre(GRACE_MS - 1, true), false);
  assert.equal(c.attendre(GRACE_MS, true), true);
  // Mouvement réduit : pas de film (le moteur dort, `debut` le décide).
  assert.equal(c.attendre(GRACE_MS, false), false);
  // Un passage de contrôle demandé : l'image suivante est rendue, sans attente.
  c.controler();
  assert.equal(c.attendre(GRACE_MS, true), false);
  assert.equal(c.debut(GRACE_MS, { force: false, temps: true, t: 1 }), "rendre");
  // Des données qui changent : retour à chaque image.
  c.fin(8, { agite: false, t: 1 });
  assert.equal(c.attendre(GRACE_MS, true), false);
});

test("image légère : au calme après une scène gardée, jusqu'au contrôle ; chaque condition seule la rend complète", () => {
  const ok: EtatLeger = {
    permis: true,
    depuisComplete: 100,
    legeresDepuis: 0,
    miseEnPage: false,
    capture: false,
    reduit: false,
    transition: false,
    sommaire: false,
    calme: true,
    forcee: false,
  };
  assert.equal(imageLegere(ok), true);
  assert.equal(imageLegere({ ...ok, depuisComplete: CONTROLE_FILM_MS - 1 }), true);
  // Cinq images légères, puis la sixième tranche du film est complète.
  assert.equal(LEGERES_MAX, 5);
  assert.equal(imageLegere({ ...ok, legeresDepuis: LEGERES_MAX - 1 }), true);
  const contraires: Partial<EtatLeger>[] = [
    { permis: false },
    { depuisComplete: CONTROLE_FILM_MS },
    { legeresDepuis: LEGERES_MAX },
    { miseEnPage: true },
    { capture: true },
    { reduit: true },
    { transition: true },
    { sommaire: true },
    { calme: false },
    { forcee: true },
  ];
  for (const c of contraires) assert.equal(imageLegere({ ...ok, ...c }), false, JSON.stringify(c));
});
