import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("presse/public — import SSR sans DOM ni Studio (Lot 22a)", () => {
  it("s'importe sous Node sans window ni document et permet à un site consommateur de générer ses pages", async () => {
    assert.equal(typeof (globalThis as Record<string, unknown>).window, "undefined");
    assert.equal(typeof (globalThis as Record<string, unknown>).document, "undefined");

    const api = await import("./public.ts");

    // 1. Génération multipage sans DOM
    const { document: doc, collections } = api.fixtureMaison();
    const site = api.rendreSite(doc, { origine: "https://consommateur.exemple.test", base: "/", collections });
    assert.equal(site.manifeste.pages.length, 4);

    // 2. Signal temporel unifié et scène GPU déclarative
    const sig = api.creerSignal({ friction: 4 });
    sig.lancer(800, 0);
    const inst = sig.echantillonner(100);
    assert.ok(inst.position > 0 && inst.vitesseParSeconde < 800);

    const plan = api.sceneMaisonLumiere(1024, 1024, true);
    assert.equal(plan.ordre.length, 4);

    // 3. Typographie, caméra, lentille et lumière
    const css = api.cssEchelleTypo(api.COMPOSITIONS_TYPO.maison);
    assert.ok(css.includes("--presse-role-titre-taille:"));
    const plans = api.evaluerCameraPlans(0.5, { largeurCadre: 1280, hauteurCadre: 720 });
    assert.equal(plans.length, 3);
    const verre = api.resoudreSurfaceVerre({ fondArriere: null, encre: "#1c1a17", gpuDisponible: false });
    assert.ok(verre.contrasteMinimum >= 4.5);

    // 4. Vérifier que le point d'entrée public n'importe aucun module de l'éditeur Studio.
    const source = fs.readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), "public.ts"),
      "utf8",
    );
    assert.doesNotMatch(source, /\.\.\/studio\//);
    assert.doesNotMatch(source, /vitrine\/main\.ts/);
  });
});
