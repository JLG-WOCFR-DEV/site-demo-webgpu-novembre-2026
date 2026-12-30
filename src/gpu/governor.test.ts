import { test } from "node:test";
import assert from "node:assert/strict";

// Le gouverneur lit l'heure et le document : on les simule (pas de DOM sous Node).
let T = 0;
const g = globalThis as unknown as Record<string, unknown>;
g.document = { hidden: false, documentElement: { dataset: {} } };
g.devicePixelRatio = 2;
Object.defineProperty(globalThis, "performance", { value: { now: () => T }, configurable: true });
const {
  budgetDecoratif,
  budgetMoteur,
  currentDpr,
  governorState,
  maxDpr,
  qualityMode,
  renderDpr,
  renderScale,
  setQualityMode,
} = await import("./governor.ts");

/** n images de dt ms ; rend l'échelle finale. */
const frames = (n: number, dt: number) => {
  let s = 1;
  for (let i = 0; i < n; i++) ((T += dt), (s = renderScale()));
  return s;
};

test("gouverneur : un chargement lent ne dégrade pas ; une page qui dort regagne sa netteté", () => {
  // Chargement : deux secondes d'images lentes (compilation, décodage), on ne touche pas à l'échelle.
  assert.equal(frames(1, 16.67), 1);
  assert.equal(frames(50, 40), 1);
  // Une vraie animation trop lourde, après le chargement : l'échelle baisse.
  frames(60, 16.67);
  const low = frames(150, 40);
  assert.ok(low < 1, `échelle ${low}`);
  // Puis la page dort presque tout le temps : de courts réveils fluides (une seconde d'images), séparés de 3 s
  // de sommeil : les secondes fluides s'additionnent d'un réveil à l'autre.
  let s = low;
  for (let k = 0; k < 60 && s < 1; k++) {
    T += 3000;
    s = frames(60, 16.67);
  }
  assert.equal(s, 1, "l'échelle doit revenir à 1 au fil des réveils");
});

test("gouverneur : l'heure de l'appel varie dans l'image, la cadence reste celle de l'écran", () => {
  // 60 Hz tenu, mais la boucle qui appelle renderScale() démarre plus ou moins tard dans l'image (d'autres rappels
  // rAF passent avant elle) : de 0 à 6 ms. Mesurées à l'horodatage de l'image (document.timeline), elles sont à
  // 16,7 ms : rien à baisser.
  const doc = g.document as { timeline?: { currentTime: number } };
  let F = T;
  doc.timeline = { currentTime: F };
  let s = 1;
  for (let i = 0; i < 900; i++) {
    F += 16.67;
    doc.timeline.currentTime = F;
    T = F + (i % 2 ? 6 : 0);
    s = renderScale();
  }
  delete doc.timeline;
  assert.equal(s, 1, "60 Hz tenu : aucune raison de baisser l'échelle");
});

test("gouverneur : sur un écran à densité 1, descend sous 1.0 jusqu'au plancher 0.65 puis remonte", () => {
  g.devicePixelRatio = 1;
  T += 5000;
  frames(200, 16.67);
  const s = frames(400, 45);
  assert.ok(s < 1, `en DPR 1 sous charge, l'échelle doit baisser sous 1.0 (obtenu ${s})`);
  assert.ok(s >= 0.65, `en DPR 1, le plancher doit rester >= 0.65 (obtenu ${s})`);
  // Remontée à 1.0 quand la cadence redevient fluide.
  let up = s;
  for (let k = 0; k < 60 && up < 1; k++) {
    T += 3000;
    up = frames(60, 16.67);
  }
  g.devicePixelRatio = 2;
  assert.equal(up, 1, "l'échelle doit remonter à 1 une fois la cadence retrouvée");
});

test("gouverneur : la cadence film au repos (une image par 24e de seconde, après attente) ne baisse pas la netteté", () => {
  // Un écran à 60 Hz, tenu.
  frames(200, 16.67);
  assert.equal(renderScale(), 1);
  // Puis le repos : une image toutes les 41,7 ms, chacune au sortir d'une attente voulue.
  let s = 1;
  for (let i = 0; i < 300; i++) ((T += 1000 / 24), (s = renderScale(true)));
  assert.equal(s, 1);
  // Les mêmes images, prises pour des images lentes : la netteté baisserait.
  for (let i = 0; i < 300; i++) ((T += 1000 / 24), (s = renderScale()));
  assert.ok(s < 1, `échelle ${s}`);
});

test("gouverneur (Lot 14b) : palier 165 Hz, budget décoratif réduit d'abord, mode fixe fidèle", () => {
  // Remonter d'abord à plein sur un écran 165 Hz tenu (6,06 ms).
  const dt165 = 1000 / 165;
  for (let k = 0; k < 25 && (renderScale() < 1 || budgetDecoratif().palier !== "plein"); k++) {
    T += 3000;
    frames(400, dt165);
  }
  const etat165 = governorState();
  assert.equal(etat165.hz, 165, `fréquence 165 Hz attendue, obtenu ${etat165.hz}`);
  assert.equal(budgetDecoratif().palier, "plein");
  assert.equal(budgetDecoratif().echelleFlou, 1);
  assert.equal(budgetDecoratif().netteteTexte, 1);

  // Intervalles aberrants (> 250 ms) : ne doivent jamais dégrader.
  T += 800;
  renderScale();
  assert.equal(budgetDecoratif().palier, "plein");

  // Retard soutenu (12 ms sur écran 165 Hz) : le flou décoratif baisse en premier.
  frames(45, 12);
  const apresFlou = budgetDecoratif();
  assert.ok(apresFlou.echelleFlou < 1, `echelleFlou devrait baisser (${apresFlou.echelleFlou})`);
  assert.equal(apresFlou.netteteTexte, 1);

  // Mode fixe : témoin strictement figé à plein.
  const doc = g.document as { documentElement: { dataset: Record<string, string> } };
  doc.documentElement.dataset.presseQuality = "fixe";
  const fixe = budgetDecoratif();
  assert.equal(fixe.palier, "plein");
  assert.equal(fixe.echelleFlou, 1);
  assert.equal(fixe.echantillonsDecor, 1);
  assert.equal(fixe.echelleRendu, 1);
  delete doc.documentElement.dataset.presseQuality;
});

test("gouverneur : modes de qualité (auto / eco / standard) et budget moteur", () => {
  g.devicePixelRatio = 2;
  setQualityMode("eco", false);
  assert.equal(qualityMode(), "eco");
  assert.equal(maxDpr(), 1);
  assert.ok(currentDpr() <= 1, `currentDpr en mode éco devrait être <= 1 (obtenu ${currentDpr()})`);
  assert.ok(renderDpr(true) <= 1, "renderDpr en mode éco plafonne à 1");
  const bEco = budgetDecoratif();
  assert.equal(bEco.palier, "sobre");
  assert.equal(bEco.echelleFlou, 0.5);
  assert.equal(bEco.echantillonsDecor, 0.5);
  assert.deepEqual(budgetMoteur(5, 65536, bEco), { jacobiFluide: 10, niveauxBloom: 3, gouttesEncre: 32768 });

  setQualityMode("standard", false);
  assert.equal(qualityMode(), "standard");
  assert.equal(maxDpr(), 2);
  assert.equal(currentDpr(), 2);
  const bStd = budgetDecoratif();
  assert.equal(bStd.palier, "plein");
  assert.equal(bStd.echelleFlou, 1);
  assert.equal(bStd.echantillonsDecor, 1);
  assert.deepEqual(budgetMoteur(5, 65536, bStd), { jacobiFluide: 20, niveauxBloom: 5, gouttesEncre: 65536 });

  assert.deepEqual(
    budgetMoteur(5, 65536, { palier: "flou-reduit", echelleFlou: 0.65, echantillonsDecor: 1, echelleRendu: 1, netteteTexte: 1 }),
    { jacobiFluide: 12, niveauxBloom: 4, gouttesEncre: 65536 },
  );

  // Paramètre URL ?presse-quality=eco
  setQualityMode(null, false);
  g.location = { search: "?presse-quality=eco" };
  assert.equal(qualityMode(), "eco");
  assert.equal(maxDpr(), 1);
  delete g.location;
  assert.equal(qualityMode(), "auto");
});
