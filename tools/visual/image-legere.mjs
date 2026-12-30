#!/usr/bin/env node
/**
 * Presse — l'image légère ne rate rien (lot 1b, docs/ROADMAP-FRAMEWORK.md).
 *
 *   npm run build && node tools/visual/image-legere.mjs [--canal chrome]
 *
 * Au calme, le moteur ne relit plus le DOM entre deux images complètes (src/gpu/cadence.ts : imageLegere). Ce qui change
 * sans entrée doit le faire repartir. Sur presse.html, une fois les images légères en route, sans aucune entrée :
 *   A. une classe posée par une minuterie décale un paragraphe data-gl-text (une mutation : la vigie) ;
 *   B. une règle CSS insérée par le CSSOM lance une transition sur un autre (aucune mutation : transitionrun) ;
 *   C. une règle CSS insérée par le CSSOM déplace un titre sans transition (ni mutation ni événement : le contrôle).
 * Chaque changement est fait juste après une image complète : sans la vigie ni les événements, il attendrait le
 * contrôle suivant (250 ms). Pour chacun, le temps entre le changement et la première image dont les données ont
 * changé (la scène est alors redessinée) :
 *   A et B : moins de 120 ms (la tranche du film qui suit) ;
 *   C : plus de 150 ms (seul le contrôle le voit : la preuve que A et B ne lui doivent rien) et moins de 300 ms.
 *
 * Mesure : une boucle requestAnimationFrame de la page relève les compteurs du moteur à chaque image de l'écran. Elle
 * passe avant le moteur dans chaque image : un écart de compteurs relevé à l'image n est celui de l'image moteur qui
 * suit le relevé n − 1 ; le délai est compté jusqu'à ce relevé-là.
 */
import "../carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const a = process.argv.slice(2);
const canalVoulu = a.includes("--canal") ? a[a.indexOf("--canal") + 1] : "";
const PLAFOND_MS = 300;
const PROMPT_MS = 120;
const CONTROLE_MIN_MS = 150;

const serveur = await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
const base = serveur.resolvedUrls?.local?.[0];
// Le Chromium de Playwright, sous Windows, n'a pas de WebGPU : Chrome, puis Edge, installés.
const args = ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"];
let b = null;
for (const c of canalVoulu ? [canalVoulu] : ["chrome", "msedge", "chromium"]) {
  b = await chromium.launch({ headless: true, args, ...(c === "chromium" ? {} : { channel: c }) }).catch(() => null);
  if (b) break;
}
if (!b) throw new Error("aucun navigateur avec WebGPU");

try {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(e.message));
  await p.goto(new URL("presse.html", base).href, { waitUntil: "load" });
  await p.waitForFunction(() => document.documentElement.classList.contains("gl-on") && typeof window.__presse?.moteur === "function", null, { timeout: 20000 });

  // Préparatifs, avant le calme : la feuille de style des essais (dans le head, hors de la vigie) et la sonde.
  await p.evaluate(() => {
    const style = document.createElement("style");
    style.id = "essai-legere";
    style.textContent = ".essai-decale { margin-left: 48px !important; } .pd-h2 { transition: margin-left 400ms linear; }";
    document.head.append(style);
    const w = window;
    w.__releves = [];
    const relever = (t) => {
      const c = w.__presse.moteur().cadence;
      w.__releves.push({ t: performance.now(), donnees: c.donnees, legeres: c.legeres, gardees: c.gardees });
      if (w.__releves.length > 4000) w.__releves.splice(0, 2000);
      requestAnimationFrame(relever);
    };
    requestAnimationFrame(relever);
  });

  /** Attendre le régime léger : au calme, et des images légères depuis au moins 500 ms. */
  const attendreLeger = async () => {
    await p.waitForFunction(() => window.__presse.moteur().cadence.calme === true, null, { timeout: 25000, polling: 100 });
    const l0 = await p.evaluate(() => window.__presse.moteur().cadence.legeres);
    await p.waitForFunction((l) => window.__presse.moteur().cadence.legeres > l + 8, l0, { timeout: 10000, polling: 50 });
  };

  /**
   * Lancer `changer` dans la page juste après une image complète (le compteur de scènes gardées vient d'avancer), puis
   * mesurer le délai jusqu'à l'image dont les données changent.
   */
  const essayer = async (nom, changer) => {
    await attendreLeger();
    const tChange = await p.evaluate(
      (src) =>
        new Promise((ok) => {
          const w = window;
          const g0 = w.__presse.moteur().cadence.gardees;
          const guetter = () => {
            if (w.__presse.moteur().cadence.gardees === g0) return void requestAnimationFrame(guetter);
            setTimeout(() => {
              const t = performance.now();
              new Function(src)();
              ok(t);
            }, 0);
          };
          requestAnimationFrame(guetter);
        }),
      changer,
    );
    await p.waitForTimeout(800);
    const r = await p.evaluate(
      ({ tChange }) => {
        const rel = window.__releves;
        const i0 = rel.findLastIndex((x) => x.t <= tChange);
        if (i0 < 0) return null;
        const avant = rel[i0];
        // Juste avant le changement : des images légères en cours ?
        const il = rel.findLastIndex((x) => x.t <= tChange - 300);
        const legeresAvant = il >= 0 ? avant.legeres - rel[il].legeres : 0;
        for (let k = i0 + 1; k < rel.length; k++) {
          if (rel[k].donnees > avant.donnees) return { delai: rel[k - 1].t - tChange, borne: rel[k].t - tChange, legeresAvant };
        }
        return { delai: null, legeresAvant };
      },
      { tChange },
    );
    return { nom, ...r };
  };

  const resultats = [];
  resultats.push(await essayer("A. classe posée par minuterie (mutation)", `document.querySelector(".pd-lede").classList.add("essai-decale")`));
  resultats.push(
    await essayer(
      "B. transition CSS lancée par le CSSOM (transitionrun)",
      `document.getElementById("essai-legere").sheet.insertRule(".pd-h2 { margin-left: 64px; }", 0)`,
    ),
  );
  resultats.push(
    await essayer(
      "C. règle CSS insérée par le CSSOM, sans transition (contrôle)",
      `document.getElementById("essai-legere").sheet.insertRule(".pd-kicker { margin-left: 40px !important; }", 0)`,
    ),
  );
  for (const r of resultats) {
    const d = r.delai === null || r.delai === undefined ? "jamais" : `${r.delai.toFixed(0)} ms (borne ${r.borne.toFixed(0)} ms)`;
    console.log(`${r.nom} : ${d} ; images légères dans les 300 ms d'avant : ${r.legeresAvant}`);
  }
  assert.deepEqual(erreurs, []);
  for (const r of resultats) {
    assert.ok(r.legeresAvant > 0, `${r.nom} : pas d'image légère avant le changement (régime non atteint)`);
    assert.ok(r.delai !== null && r.delai !== undefined && r.delai < PLAFOND_MS, `${r.nom} : ${r.delai} ms`);
  }
  const [A, B, C] = resultats;
  assert.ok(A.delai < PROMPT_MS, `${A.nom} : ${A.delai} ms, la vigie ne l'a pas vu`);
  assert.ok(B.delai < PROMPT_MS, `${B.nom} : ${B.delai} ms, transitionrun ne l'a pas vu`);
  assert.ok(C.delai > CONTROLE_MIN_MS, `${C.nom} : ${C.delai} ms, trop tôt pour le contrôle (essai mal calé)`);
  console.log(`Image légère : la vigie et transitionrun réagissent à la tranche suivante, le contrôle rattrape le reste ; tout est à l'écran en moins de ${PLAFOND_MS} ms.`);
} finally {
  await b.close();
  await serveur.close();
}
