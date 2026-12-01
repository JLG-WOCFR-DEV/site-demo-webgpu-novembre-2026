// Essai du lot 4b : le vol de la photo par les transitions natives entre documents (src/presse/vol-natif.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { FLIGHT_INLINE, FLIGHT_NATIF_INLINE, VOL_NATIF_INLINE, presseFlight } from "../../presse/build/flight.ts";

const lire = (f: string) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

test("le script en ligne reste du JavaScript valide ; l'essai n'est posé que sur les pages qui sont une photo entière", () => {
  assert.doesNotThrow(() => new Function(FLIGHT_INLINE));
  assert.doesNotThrow(() => new Function(FLIGHT_NATIF_INLINE));
  assert.ok(!FLIGHT_INLINE.includes("presse-vol"), "les autres pages gardent le script d'avant");
  assert.ok(FLIGHT_NATIF_INLINE.includes(VOL_NATIF_INLINE));
  // L'essai passe avant la pose du vol JavaScript, qui reste le chemin ordinaire.
  assert.ok(FLIGHT_NATIF_INLINE.indexOf(VOL_NATIF_INLINE) < FLIGHT_NATIF_INLINE.lastIndexOf("pose()"));
  // La pose elle-même ne change pas : le même code, mis dans une fonction.
  const pose = FLIGHT_NATIF_INLINE.slice(FLIGHT_NATIF_INLINE.indexOf("pose=function(){") + 16, FLIGHT_NATIF_INLINE.indexOf("};" + VOL_NATIF_INLINE));
  assert.ok(FLIGHT_INLINE.includes(pose) && pose.length > 400);
  const t = presseFlight({ transition: "ascii" }).transformIndexHtml as unknown as (h: string) => { children?: string }[];
  const script = (h: string) => t(h).find((x) => x.children?.includes("presse:flight"))?.children;
  assert.equal(script('<html lang="fr" data-flight-fill="liquide"><head></head></html>'), FLIGHT_NATIF_INLINE);
  assert.equal(script('<html lang="fr"><head></head><body data-flight-fill="x"></body></html>'), FLIGHT_INLINE);
});

test("l'essai ne s'ouvre que sur demande du départ, avec l'API, sans mouvement réduit, sur la page de la photo", () => {
  const garde = VOL_NATIF_INLINE.slice(0, VOL_NATIF_INLINE.indexOf("{"));
  for (const c of ["f.n", "window.CSSViewTransitionRule", '"onpagereveal"in window', "prefers-reduced-motion: reduce", "flightFill"]) assert.ok(garde.includes(c), c);
  assert.match(VOL_NATIF_INLINE, /split\(\/\\s\+\/\)/, "les valeurs de data-flight-fill séparées par des blancs");
});

test("une seule animation : sans transition ou sans image prête, la transition est sautée et le vol JS posé", () => {
  assert.match(VOL_NATIF_INLINE, /if\(v&&i\.complete&&i\.naturalWidth\)/);
  assert.match(VOL_NATIF_INLINE, /else\{if\(v\)v\.skipTransition\(\);s\.remove\(\);pose\(\)\}/);
  // Le vol natif consomme la note : le module ne refait pas le vol.
  assert.ok(VOL_NATIF_INLINE.includes('sessionStorage.removeItem("presse:flight")'));
  const flight = lire("src/presse/flight.ts");
  assert.ok(flight.includes('addEventListener("presse:vol-natif", arriver, { once: true })'));
});

test("durée et courbe : celles du vol JavaScript", () => {
  const flight = lire("src/presse/flight.ts");
  assert.ok(flight.includes("Math.min(950, 560 + Math.hypot(to.x - from.left, to.y - from.top) * 0.35)"));
  assert.ok(flight.includes('easing: "cubic-bezier(0.65, 0, 0.15, 1)"'));
  assert.ok(VOL_NATIF_INLINE.includes("Math.min(950,560+Math.hypot(f.x,f.y)*.35)"));
  assert.ok(VOL_NATIF_INLINE.includes("animation-timing-function:cubic-bezier(0.65,0,0.15,1)"));
});

test("départ : la règle @view-transition n'est posée qu'au clic d'un lien de la portée ; le balayage s'écarte", () => {
  const v = lire("src/presse/vol-natif.ts");
  assert.ok(v.includes('"@view-transition{navigation:auto}"'));
  assert.ok(v.includes('closest("[data-flight-natif]")'));
  // Toute transition qui n'est pas la nôtre est sautée.
  assert.ok(v.includes("vt.skipTransition()"));
  assert.ok(lire("src/presse/sweep.ts").includes("if (sansBalayage(a)) return;"));
  // Aucune feuille de style ni page ne pose la règle d'office.
  for (const f of ["orbite.html", "liquide.html"]) assert.ok(!lire(f).includes("@view-transition"), f);
});

test("essai posé sur un seul trajet : l'orbite", () => {
  assert.ok(lire("orbite.html").includes("<main data-flight-natif>"));
});
