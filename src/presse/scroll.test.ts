// Lot 4c : --p et --in de data-scroll tenus par le CSS (animation-timeline: view()) là où le navigateur le sait,
// le calcul par image d'avant restant le repli (src/presse/scroll.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CSS, VUE_SUPPORTS, defile, progression, vueSupportee } from "./scroll.ts";

test("les plages de view() redonnent les valeurs du calcul d'avant", () => {
  const H = 900;
  // cover : 0 quand le haut entre en bas, 1 quand le bas sort en haut, linéaire entre les deux.
  const h = 600;
  assert.equal(progression("", H, h, H).p, 0);
  assert.equal(progression("", -h, h, H).p, 1);
  assert.equal(progression("", H - (H + h) / 2, h, H).p, 0.5);
  // pin (section plus haute que l'écran) : contain, 0 haut contre haut, 1 bas contre bas.
  const hp = 2520;
  assert.equal(progression("pin", 0, hp, H).p, 0);
  assert.equal(progression("pin", H - hp, hp, H).p, 1);
  assert.equal(progression("pin", (H - hp) / 2, hp, H).p, 0.5);
  assert.equal(progression("pin", 300, hp, H).p, 0, "avant d'être épinglée");
  // --in : cover 0% → cover 66vh, le même pour tous.
  for (const k of ["", "pin", "reveal"]) {
    assert.equal(progression(k, H, hp, H).in, 0);
    assert.ok(Math.abs(progression(k, H * 0.34, hp, H).in - 1) < 1e-9);
    assert.ok(Math.abs(progression(k, H * 0.67, hp, H).in - 0.5) < 1e-9);
  }
});

test("le CSS : sous @supports des propriétés écrites, une animation par variable, repli élément par élément", () => {
  assert.equal(VUE_SUPPORTS, "(animation-timeline: view()) and (animation-range: cover 0% cover 66vh)");
  const bloc = CSS.slice(CSS.indexOf(`@supports ${VUE_SUPPORTS} {`));
  assert.ok(bloc.length < CSS.length, "le bloc @supports existe");
  for (const d of ["animation-timeline: view(), view();", "animation-range: cover 0% cover 100%, cover 0% cover 66vh;", "animation-range: contain 0% contain 100%, cover 0% cover 66vh;", "--p: var(--presse-vue-p);", "--in: var(--presse-vue-in);"])
    assert.ok(bloc.includes(d), d);
  // Le raccourci `animation` remet animation-timeline à son défaut : la ligne doit venir après.
  assert.ok(bloc.indexOf("animation: ") < bloc.indexOf("animation-timeline: view(), view()"));
  // Seules les variables privées sont enregistrées : --p et --in gardent leur sens ailleurs (pas de @property).
  assert.doesNotMatch(CSS, /@property --(p|in)\b/);
  assert.match(CSS, /@property --presse-vue-p \{ syntax: "<number>"; inherits: false; initial-value: 0; \}/);
  assert.match(bloc, /:where\(\[data-scroll\]:not\(\[data-scroll-repli\]\)\)/);
  // Rien d'autre n'est animé : aucune propriété de mise en page, aucune durée en temps hors du repli 1ms.
  assert.doesNotMatch(bloc, /transition/);
});

test("conteneur de défilement et détection hors navigateur", () => {
  assert.equal(defile("visible", "visible"), false);
  assert.equal(defile("clip", "visible"), false);
  assert.equal(defile("hidden", "visible"), true, "overflow: hidden fait un conteneur : view() le suivrait");
  assert.equal(defile("visible", "auto"), true);
  assert.equal(vueSupportee(), false, "Node n'a pas CSS.supports");
});
