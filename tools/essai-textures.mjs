#!/usr/bin/env node
/**
 * Presse — essai navigateur des textures (texture.html, build présent). Il regarde les pixels : que le shader compile ou
 * qu'une toile existe ne prouve pas que la bonne matière s'affiche.
 *
 *   node tools/essai-textures.mjs [--captures <dossier>]
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const captures = process.argv.includes("--captures") ? process.argv[process.argv.indexOf("--captures") + 1] : null;
const srv = await demarrerServeurStatique(path.resolve("dist"), "/");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });

/** Ouvre une page qui consigne aussi les erreurs que le GPU ne lève pas en exception. */
async function ouvrir(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1500 }, acceptDownloads: true, ...options });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await page.addInitScript(() => {
    if (!globalThis.GPUAdapter) return;
    const d = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...a) {
      const device = await d.apply(this, a);
      device.addEventListener("uncapturederror", (e) => console.error(`GPU : ${e.error.message}`));
      return device;
    };
  });
  await page.goto(`${srv.url}texture.html`, { waitUntil: "load" });
  return { ctx, page, erreurs };
}

/** Couleur moyenne et grain (écart moyen entre voisins) d'un PNG ; pour une tuile, aussi l'écart entre bords opposés. */
const lirePng = (page, png) =>
  page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext("2d");
    c.drawImage(bmp, 0, 0);
    const { data: d, width: l, height: h } = c.getImageData(0, 0, bmp.width, bmp.height);
    const px = (x, y) => d.subarray((y * l + x) * 4, (y * l + x) * 4 + 4);
    const ecart = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    let opaques = 0, voisinsX = 0, voisinsY = 0, bordX = 0, bordY = 0;
    const m = [0, 0, 0];
    const colonnes = new Float64Array(l), lignes = new Float64Array(h);
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
      const p = px(x, y);
      if (p[3] === 255) opaques++;
      for (let k = 0; k < 3; k++) m[k] += p[k];
      if (x) { const e = ecart(p, px(x - 1, y)); voisinsX += e; colonnes[x] += e / h; }
      if (y) { const e = ecart(p, px(x, y - 1)); voisinsY += e; lignes[y] += e / l; }
    }
    for (let y = 0; y < h; y++) bordX += ecart(px(0, y), px(l - 1, y));
    for (let x = 0; x < l; x++) bordY += ecart(px(x, 0), px(x, h - 1));
    const n = l * h;
    return {
      l, h, opaques: opaques / n, moyenne: m.map((v) => Math.round(v / n)),
      grainX: voisinsX / (n - h), grainY: voisinsY / (n - l), bordX: bordX / h, bordY: bordY / l,
      // Le plus fort écart entre deux colonnes (ou lignes) voisines : un raccord n'a pas à être plus doux qu'un pli du motif.
      pireX: Math.max(...colonnes), pireY: Math.max(...lignes),
    };
  }, png.toString("base64"));

const bilans = [];
try {
  await Promise.all([
    (async () => {
      const { ctx, page, erreurs } = await ouvrir();
      // La première image, sans toucher au pointeur : elle ne doit pas dépendre d'un survol.
      await page.waitForFunction(() => [...document.querySelectorAll("canvas[data-texture-canvas]")].every((c) => c.style.visibility !== "hidden"));
      await page.waitForTimeout(200);
      assert.equal(await page.locator("canvas[data-texture-canvas]").count(), await page.locator("[data-texture]").count(), "une seule toile par surface");
      if (captures) await page.screenshot({ path: path.join(captures, "textures.png") });

      await page.addStyleTag({ content: ".tuile span, .scene-carte { visibility: hidden }" });
      const vues = [];
      for (const t of await page.locator(".tuile").all()) vues.push([await t.getAttribute("data-choisir"), await lirePng(page, await t.screenshot())]);
      const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
      for (const [i, [a, va]] of vues.entries()) {
        assert.ok(va.grainX + va.grainY > 0.8, `${a} : surface unie (grain ${(va.grainX + va.grainY).toFixed(2)})`);
        for (const [b, vb] of vues.slice(i + 1))
          assert.ok(distance(va.moyenne, vb.moyenne) > 6 || Math.abs(va.grainX - vb.grainX) + Math.abs(va.grainY - vb.grainY) > 2, `${a} et ${b} rendent la même image`);
      }
      bilans.push(`8 surfaces distinctes : ${vues.map(([n, v]) => `${n} rgb(${v.moyenne})`).join(", ")}`);

      // Les quatre quarts d'une même matière se ressemblent : le motif ne change pas de l'autre côté du centre.
      await page.locator('[data-choisir="carbone"]').click();
      await page.waitForTimeout(200);
      const b = await page.locator("#scene-principale").boundingBox();
      const quarts = [];
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]])
        quarts.push(await lirePng(page, await page.screenshot({ clip: { x: b.x + 24 + x * (b.width / 2), y: b.y + 24 + y * (b.height / 2), width: b.width / 2 - 48, height: b.height / 2 - 48 } })));
      for (const q of quarts) assert.ok(Math.abs(q.grainX - quarts[0].grainX) < quarts[0].grainX * 0.25, `carbone irrégulier : ${quarts.map((v) => v.grainX.toFixed(1))}`);
      bilans.push(`carbone régulier dans les quatre quarts (${quarts.map((v) => v.grainX.toFixed(1)).join(" / ")})`);

      // Chaque tuile téléchargée est opaque et se raccorde.
      for (const nom of vues.map((v) => v[0])) {
        await page.locator(`[data-choisir="${nom}"]`).click();
        const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#btn-png").click()]);
        const flux = [];
        for await (const m of await dl.createReadStream()) flux.push(m);
        const v = await lirePng(page, Buffer.concat(flux));
        assert.deepEqual([v.l, v.h, v.opaques], [1024, 1024, 1], `${nom} : PNG vide ou de mauvaise taille`);
        assert.ok(v.bordX < v.pireX * 1.15 + 1, `${nom} : raccord vertical visible (${v.bordX.toFixed(1)} contre ${v.pireX.toFixed(1)})`);
        assert.ok(v.bordY < v.pireY * 1.15 + 1, `${nom} : raccord horizontal visible (${v.bordY.toFixed(1)} contre ${v.pireY.toFixed(1)})`);
      }
      bilans.push("8 tuiles PNG 1024 px opaques, raccordées sur leurs quatre bords");

      // Appareil perdu : le rendu revient sans recharger la page.
      await page.evaluate(() => {
        const s = globalThis.__presseDevice;
        const abonnes = [...s.listeners];
        s.session = null;
        for (const f of abonnes) f("essai");
      });
      await page.waitForFunction(() => document.querySelector("#scene-principale canvas").style.visibility !== "hidden");
      await page.waitForTimeout(200);
      assert.ok((await lirePng(page, await page.locator("#scene-principale").screenshot())).grainX > 0.5, "rendu absent après la perte de l'appareil");
      // Retirer l'attribut démonte la surface et rend les styles d'origine.
      const reste = await page.evaluate(async () => {
        const el = document.querySelector("#scene-principale");
        el.removeAttribute("data-texture");
        await new Promise((r) => setTimeout(r, 50));
        const vide = [el.querySelectorAll("canvas").length, el.style.backgroundImage, el.style.position, el.style.isolation];
        el.setAttribute("data-texture", "lin");
        await new Promise((r) => setTimeout(r, 50));
        return [...vide, el.querySelectorAll("canvas").length];
      });
      assert.deepEqual(reste, [0, "", "", "", 1], "démontage incomplet");
      assert.deepEqual(erreurs, []);
      bilans.push("appareil GPU perdu puis repris ; attribut retiré puis remis sans résidu");
      await ctx.close();
    })(),
    (async () => {
      const { ctx, page, erreurs } = await ouvrir({ viewport: { width: 360, height: 800 } });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "texture.html déborde à 360 px");
      assert.deepEqual(erreurs, []);
      await ctx.close();
      const sans = await browser.newContext();
      const p = await sans.newPage();
      await p.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
      await p.goto(`${srv.url}texture.html`, { waitUntil: "load" });
      await p.waitForTimeout(300);
      assert.match(await p.locator("#scene-principale").evaluate((el) => el.style.backgroundImage), /linear-gradient/);
      assert.equal(await p.locator("#btn-png").isDisabled(), true, "l'export PNG doit être désactivé sans WebGPU");
      for (const id of ["#ctl-echelle", "#ctl-rugosite", "#ctl-relief", "#ctl-graine", "#ctl-lumiere"]) {
        assert.equal(await p.locator(id).isDisabled(), true, `${id} doit être désactivé sans WebGPU`);
      }
      assert.equal(await p.locator("#sans-gpu").isVisible(), true, "l'avis sans WebGPU doit s'afficher");
      assert.match(await p.locator("#sans-gpu").textContent(), /WebGPU/);
      await sans.close();
      bilans.push("360 px sans débordement ; sans WebGPU, dégradé en place, export et réglages GPU désactivés avec avis");
    })(),
  ]);
  console.log(`Essai textures réussi :\n${bilans.map((x) => `  ✓ ${x}`).join("\n")}`);
} finally {
  await browser.close();
  await srv.fermer();
}
