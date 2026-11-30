import { chromium } from "playwright";
import { PNG } from "pngjs";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const base = new URL(process.argv[2] ?? "http://127.0.0.1:4399/carnet.html");
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLI_CHROMIUM || undefined,
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
});
try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 780 }, reducedMotion: "no-preference" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error" || m.text().includes("[presse-rs]")) console.error(m.text().slice(0, 800));
  });
  await p.goto(base.href);
  await p.waitForFunction(() => window.__carnet?.presse?.engine?.stats().paper.pages > 0, null, { timeout: 20000 });
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const stats = () => p.evaluate(() => window.__carnet.presse.engine.stats());
  const initial = await stats();
  assert.ok(initial.paper.triangles > 2);
  await p.evaluate(() => window.__carnet.presse.engine.loseDevice());
  await p.waitForFunction(
    () => {
      const s = window.__carnet.presse.engine.stats();
      return s.rebuilds > 0 && s.paper.pages > 0;
    },
    null,
    { timeout: 12000 },
  );
  const restored = await stats();
  assert.equal(restored.paper.triangles, initial.paper.triangles);
  // Les deux peintres travaillent sur le même document. Isoler la contribution des
  // décors par soustraction du papier vierge évite de comparer les fontes du navigateur.
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.evaluate(() => window.__carnet.presse.relayout());
  const layer = p.locator(".cn-day.is-today .cn-decor").first();
  await layer.scrollIntoViewIfNeeded();
  await p.waitForFunction(() => window.__carnet.presse.engine.asleep);
  const capture = async () => PNG.sync.read(await layer.screenshot({ animations: "disabled" }));
  const gpu = await capture();
  const svgMode = await p.addStyleTag({
    content: ".cn-paper-art{display:none!important}.cn-ink path[data-id],.cn-sticker svg{visibility:visible!important}",
  });
  const svg = await capture();
  const blankMode = await p.addStyleTag({ content: ".cn-decor > *{opacity:0!important}" });
  const blank = await capture();
  await blankMode.evaluate((el) => el.remove());
  await svgMode.evaluate((el) => el.remove());
  let painted = 0,
    reference = 0,
    overlap = 0;
  for (let i = 0; i < blank.data.length; i += 4) {
    const marked = (image) => [0, 1, 2].some((k) => Math.abs(image.data[i + k] - blank.data[i + k]) > 20);
    const a = marked(gpu),
      b = marked(svg);
    painted += a;
    reference += b;
    overlap += a && b;
  }
  assert.ok(
    reference > 100 && overlap / reference > 0.6 && overlap / painted > 0.6,
    JSON.stringify({ painted, reference, overlap }),
  );
  await p.emulateMedia({ reducedMotion: "no-preference" });
  // Un véritable balayage depuis la marge tourne exactement une page.
  await p.goto(new URL("?vue=jour&date=2030-10-10", base).href);
  await p.waitForFunction(() => window.__carnet?.presse?.engine);
  const pos = await p.evaluate(() => {
    const el = document.querySelector("#spread");
    el.scrollIntoView({ block: "start" });
    const b = el.getBoundingClientRect();
    for (let y = Math.max(b.top + 8, 80); y < Math.min(innerHeight - 12, b.bottom); y += 10) {
      const x = b.right - 8,
        n = document.elementFromPoint(x, y);
      if (
        n &&
        el.contains(n) &&
        !n.closest("button,a,input,select,textarea,[contenteditable],[role=button],.db-host,.cn-sticker")
      )
        return { x, y, width: b.width };
    }
    return null;
  });
  assert.ok(pos);
  await p.mouse.move(pos.x, pos.y);
  await p.mouse.down();
  await p.mouse.move(pos.x - Math.min(250, pos.width * 0.4), pos.y, { steps: 10 });
  assert.ok(await p.evaluate(() => window.__carnet.presse.engine.stats().fold > 0.22));
  await p.mouse.up();
  await p.waitForFunction(() => window.__carnet.ctx.cur === "2030-10-11");
  await ctx.setOffline(true);
  await p.goto(base.href);
  await p.waitForFunction(() => window.__carnet?.presse?.engine?.stats().paper.pages > 0);
  await ctx.setOffline(false);
  // Sans adaptateur les cibles et le décor SVG sont visibles.
  const fallback = await browser.newContext();
  await fallback.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  const q = await fallback.newPage();
  await q.goto(base.href);
  await q.locator(".cn-day.is-today .cn-ink path[data-id]").first().waitFor({ state: "visible" });
  assert.equal(await q.locator(".cn-paper-art").count(), 0);
  await fallback.close();
  await p.goto(new URL("carnet-banc.html", base).href);
  await p.waitForFunction(() => window.__banc?.presse?.engine);
  await p.locator("#run-paper").click();
  await p.waitForFunction(
    () =>
      window.__banc.paper ||
      (!document.querySelector("#run-paper").disabled && document.querySelector("#status").textContent),
    null,
    { timeout: 90000 },
  );
  const report = await p.evaluate(() => window.__banc.paper);
  assert.ok(report, await p.locator("#status").textContent());
  console.log(JSON.stringify(report, null, 2));
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(report, null, 2) + "\n");
  assert.ok(report.results.every((r) => r.triangles >= 1000 && r.samples >= 60));
  assert.ok(
    report.results.every((r) => (r.gpuP95Ms ?? r.queueP95Ms) <= r.budgetMs),
    "Budget GPU de 8 ms dépassé",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
