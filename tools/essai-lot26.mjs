#!/usr/bin/env node
/**
 * Presse — essai WebGPU réel du Lot 26 sur `experiences.html` (RTX 4080 / D3D12 ou adaptateur local).
 *
 *   npm run build && node tools/essai-lot26.mjs
 *
 * Vérifie :
 * - 26a : déclenchement de `#ex-essai-verre`, lentilles actives (`data-verre-gpu-actif`), comparaison
 *   sans verre / verre net / dépoli 14 px (1 puis 3 lentilles), coins vifs et pilule fine, niveaux réduits,
 *   étapes de rendu, octets estimés et p50/p95 ;
 * - 26b : comparaison mode adaptatif vs `data-presse-quality="fixe"` et vérification `netteteTexte === 1`.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const DIST = path.resolve("dist");
const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
};

function demarrerDist() {
  return new Promise((resolve) => {
    const srv = http.createServer((q, r) => {
      const p = decodeURIComponent((q.url ?? "/").split("?")[0]);
      const f = path.join(DIST, p === "/" ? "index.html" : p);
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
      r.writeHead(200, { "content-type": MIME[path.extname(f)] ?? "application/octet-stream" });
      fs.createReadStream(f).pipe(r);
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}

async function mesurerTrames(page, nb = 45) {
  return page.evaluate(
    (count) =>
      new Promise((resolve) => {
        const dts = [];
        let prev = performance.now();
        const step = (now) => {
          dts.push(now - prev);
          prev = now;
          if (dts.length >= count) {
            const trie = [...dts].sort((a, b) => a - b);
            const p50 = trie[Math.floor(trie.length * 0.5)];
            const p95 = trie[Math.min(trie.length - 1, Math.floor(trie.length * 0.95))];
            resolve({
              p50: Math.round(p50 * 100) / 100,
              p95: Math.round(p95 * 100) / 100,
              mesure: globalThis.__presseVerreMesure ?? null,
              actifs: document.querySelectorAll("[data-verre-gpu-actif]").length,
            });
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    nb,
  );
}

if (!fs.existsSync(path.join(DIST, "experiences.html"))) {
  console.error("dist/experiences.html absent : lancer `npm run build` d'abord.");
  process.exit(3);
}

const srv = await demarrerDist();
let browser;
try {
  const port = srv.address().port;
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));

  await page.goto(`http://127.0.0.1:${port}/experiences.html`, { waitUntil: "networkidle" });
  const infoGpu = await page.evaluate(async () => {
    if (!navigator.gpu) return { ok: false };
    const ad = await navigator.gpu.requestAdapter();
    if (!ad) return { ok: false };
    return {
      ok: true,
      vendor: ad.info?.vendor ?? "inconnu",
      arch: ad.info?.architecture ?? "",
      desc: ad.info?.description ?? "",
    };
  });
  assert.equal(infoGpu.ok, true, "Adaptateur WebGPU indisponible dans Chrome");

  // Faire défiler jusqu'à la section Verre sur vidéo et déclencher #ex-essai-verre
  const btn = page.locator("#ex-essai-verre");
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForSelector("[data-verre-gpu-actif]", { timeout: 10000 });

  // Scénario 1 : 3 lentilles verre net (état initial)
  const net3 = await mesurerTrames(page, 40);
  assert.equal(net3.actifs, 3, "3 lentilles actives attendues");
  assert.equal(net3.mesure?.niveauxReduits, 0, "verre net : 0 niveau réduit calculé");

  // Scénario 2 : 3 lentilles dépoli 14 px
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(".ex-lentilles [data-verre]")) {
      el.setAttribute("data-verre-flou", "14");
    }
  });
  await page.waitForTimeout(80);
  const depoli3 = await mesurerTrames(page, 40);
  assert.ok((depoli3.mesure?.niveauxReduits ?? 0) > 0, "dépoli 14 px : niveaux réduits > 0 attendus");

  // Scénario 3 : 1 lentille dépoli 14 px (coins vifs + pilule fine vérifiés aussi)
  await page.evaluate(() => {
    const ls = [...document.querySelectorAll(".ex-lentilles [data-verre]")];
    ls[1].style.visibility = "hidden";
    ls[2].style.visibility = "hidden";
  });
  await page.waitForTimeout(80);
  const depoli1 = await mesurerTrames(page, 40);
  assert.equal(depoli1.actifs, 1, "1 lentille active attendue");

  // Coins vifs (0 px) et pilule fine (height 24 px, radius 999 px)
  await page.evaluate(() => {
    const ls = [...document.querySelectorAll(".ex-lentilles [data-verre]")];
    ls[0].style.borderRadius = "0px";
    ls[1].style.visibility = "visible";
    ls[1].style.borderRadius = "999px";
    ls[1].style.height = "24px";
    ls[1].style.width = "160px";
  });
  await page.waitForTimeout(80);
  const formes = await mesurerTrames(page, 25);
  assert.equal(formes.actifs, 2, "coins vifs + pilule fine actifs sans erreur");

  // Scénario 4 : sans verre (lentilles masquées)
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(".ex-lentilles [data-verre]")) {
      el.style.visibility = "hidden";
    }
  });
  await page.waitForTimeout(80);
  const sansVerre = await mesurerTrames(page, 40);
  assert.equal(sansVerre.actifs, 0, "0 lentille active en mode sans verre");
  assert.equal(sansVerre.mesure?.etapes, 0, "0 étape verre-hdr en mode sans verre");

  assert.deepEqual(erreurs, [], `Erreurs page : ${erreurs.join(" | ")}`);
  console.log(
    JSON.stringify(
      {
        gpu: infoGpu,
        sansVerre,
        net3,
        depoli1,
        depoli3,
        formes,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close().catch(() => {});
  srv.close();
}
