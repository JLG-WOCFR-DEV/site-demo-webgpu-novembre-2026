#!/usr/bin/env node
/**
 * Parité TS / Rust (roadmap § 3.5, P3a) : la même page Carnet, mêmes données, peinte par Presse en
 * TypeScript puis par presse-rs, dans un environnement figé (SwiftShader, mouvement réduit : grain
 * immobile, apparitions terminées). Écart mesuré pixel à pixel, aux densités 1 et 2.
 *   npm run build && npm run preview   puis   node tools/carnet-parity.mjs [url] [--out docs/carnet/parity.json]
 * Seuil calibré en P3a : 0 (images identiques). Entre appareils réels, on ne promet que l'alignement.
 */
import { chromium } from "playwright";
import { existsSync, readdirSync, writeFileSync } from "node:fs";

const url = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/carnet.html";
const outIdx = process.argv.indexOf("--out");
const blocks = process.argv.includes("--blocs");
const pw = "/opt/pw-browsers";
const exe = [process.env.PLI_CHROMIUM, ...(existsSync(pw) ? readdirSync(pw).filter((d) => /^chromium-\d+$/.test(d)).map((d) => `${pw}/${d}/chrome-linux64/chrome`) : [])].find((x) => x && existsSync(x));
const b = await chromium.launch({
  headless: true,
  executablePath: exe,
  args: [
    "--ignore-gpu-blocklist", "--enable-unsafe-webgpu",
    "--enable-features=Vulkan", "--use-angle=swiftshader", "--use-vulkan=swiftshader", "--use-webgpu-adapter=swiftshader",
  ],
});

/** Compare deux captures PNG dans la page (décodage par le navigateur, rien de lourd côté Node). */
const compare = (page, a, b) =>
  page.evaluate(
    async ([a, b]) => {
      const load = async (b64) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const g = c.getContext("2d");
        g.drawImage(bmp, 0, 0);
        return g.getImageData(0, 0, bmp.width, bmp.height);
      };
      const [x, y] = await Promise.all([load(a), load(b)]);
      let max = 0;
      let over8 = 0;
      for (let i = 0; i < x.data.length; i += 4) {
        const d = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2]));
        if (d > max) max = d;
        if (d > 8) over8++;
      }
      return { w: x.width, h: x.height, max, over8 };
    },
    [a, b],
  );

const results = [];
for (const dpr of [1, 2]) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 860 }, deviceScaleFactor: dpr, reducedMotion: "reduce" });
  await ctx.addInitScript(() => {
    if (!new URL(location.href).searchParams.has("rendu")) Object.defineProperty(navigator, "gpu", { value: undefined });
  });
  const page = await ctx.newPage();
  // Initialiser une seule fois les décors et les préférences du premier lancement.
  // Les deux moteurs relisent ensuite le même carnet enregistré.
  await page.goto(url);
  await page.locator(".cn-day.is-today .cn-ink path[data-id]").first().waitFor({ state: "attached", timeout: 120000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await window.__carnet.store.flushPages();
    await window.__carnet.store.flush();
  });
  const shots = {};
  for (const r of ["ts", "rs"]) {
    await page.goto(`${url}?rendu=${r}&lumiere=non${blocks ? "&vue=jour&date=2034-03-18" : ""}`);
    if (blocks) {
      await page.waitForFunction(() => window.__carnet?.core);
      if (r === "ts") {
        await page.evaluate(async () => {
          const {core,store} = window.__carnet;
          const place = {scope:"day", day:"2034-03-18"};
          const id = core.add(place,{text:"Carnet gras italique couleur lien"});
          core.setBlockType(id,"heading2");
          core.formatText(id,7,4,"bold","1");
          core.formatText(id,12,8,"italic","1");
          core.formatText(id,21,7,"highlight","green");
          core.formatText(id,29,4,"link","https://example.org");
          const code = core.add(place,{text:"let papier = 2"});
          core.setBlockType(code,"code");
          store.commit(); await store.flush();
        });
        await page.reload();
      }
      await page.locator('[data-block-type="heading2"] [data-highlight]').waitFor();
    }
    // Les décors ont leur comparaison maillage/SDF contre SVG dans carnet-gpu-papier.
    // Garder le même décor pour isoler la parité du texte et du papier, après le dernier chargement.
    await page.addStyleTag({
      content: ".cn-paper-art{display:none!important}.cn-ink path[data-id],.cn-sticker svg{visibility:visible!important}",
    });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const region = blocks ? page.locator('.cn-day[data-day="2034-03-18"] .cn-row[data-block-type="heading2"]').first() : null;
    if (region) await region.evaluate((el) => el.scrollIntoView({ block: "nearest", behavior: "instant" }));
    await page.waitForFunction(() => /endormi/.test(document.querySelector("#cn-gpu")?.textContent ?? ""), null, { timeout: 120000 });
    await page.waitForTimeout(500);
    // Une capture d’élément peut refaire défiler la page et réveiller le peintre après la mesure.
    const clip = region ? await region.boundingBox() : undefined;
    if (region && !clip) throw new Error("Bloc absent à la capture");
    const capture = await page.screenshot({ clip: clip ?? undefined, timeout: 120000 });
    shots[r] = capture.toString("base64");
    if (blocks && outIdx > 0 && dpr === 2) writeFileSync(process.argv[outIdx+1].replace(/\.json$/, "-" + r + ".png"), capture);
  }
  const d = await compare(page, shots.ts, shots.rs);
  results.push({ dpr, size: [d.w, d.h], maxDiff: d.max, over8: d.over8 / (d.w * d.h) });
  console.log(`densité ${dpr} : écart max ${d.max}, pixels > 8 : ${d.over8}`);
  await ctx.close();
}
await b.close();
const res = { format: "carnet-parity/1", at: new Date().toISOString(), env: "SwiftShader, mouvement réduit", ...(blocks ? {scene:"blocs"} : {}), pass: results.every((r) => r.maxDiff === 0), results };
if (outIdx > 0) writeFileSync(process.argv[outIdx + 1], `${JSON.stringify(res, null, 2)}\n`);
process.exit(res.pass ? 0 : 1);
