import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, devices } from "playwright";
import { PNG } from "pngjs";

const url = process.argv[2] ?? "http://127.0.0.1:4317/carnet.html";
const output = process.argv[3] ?? join(tmpdir(), "carnet-feuilletage-l41.png");
const launch = {
  headless: true,
  executablePath: process.env.PLI_CHROMIUM,
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
};
const paper = `${url}?date=2026-12-02`;
const desktop = { viewport: { width: 1280, height: 860 }, reducedMotion: "no-preference" };

async function open(page) {
  await page.goto(paper);
  await page.waitForFunction(() => window.__carnet?.presse && !document.querySelector(".cn-opening-cover"));
  await page.evaluate(() => document.fonts.ready);
}

async function measure(browser) {
  const c = await browser.newContext(desktop);
  try {
    const page = await c.newPage();
    await open(page);
    return await page.evaluate(async () => {
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const gpu = Boolean(window.__carnet.presse.engine);
      const delta = [];
      let prev = await frame();
      for (let i = 0; i < 24; i++) {
        const now = await frame();
        delta.push(now - prev);
        prev = now;
      }
      const interval = delta.sort((a, b) => a - b)[12];
      const samples = [];
      for (const selector of ["#next", "#prev", "#next"]) {
        prev = await frame();
        document.querySelector(selector).dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
        let missed = 0, frames = 0;
        while (document.querySelector(".cn-turn")) {
          const now = await frame();
          if (frames > 0) missed += Math.max(0, Math.round((now - prev) / interval) - 1);
          frames++;
          prev = now;
        }
        samples.push({ frames, missed });
      }
      return { gpu, intervalMs: +interval.toFixed(2), samples };
    });
  } finally { await c.close(); }
}

async function capture(browser, settings, times, gpuRequired) {
  const c = await browser.newContext(settings);
  try {
    if (!gpuRequired) await c.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    const page = await c.newPage();
    await page.clock.install();
    await open(page);
    const gpu = await page.evaluate(() => Boolean(window.__carnet.presse.engine));
    if (gpuRequired) assert.ok(gpu, "WebGPU indisponible pour la capture logicielle");
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 80));
    await page.evaluate(() => document.querySelector("#next").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
    const frames = [];
    let time = 0;
    for (const position of times) {
      await page.clock.runFor(position - time);
      time = position;
      const mask = await page.locator(".cn-turn-mask").evaluate(el => getComputedStyle(el).opacity);
      if (frames.length === 1) assert.equal(mask, "1", "le milieu masque l'ancienne encre");
      frames.push(PNG.sync.read(await page.screenshot({ scale: "css" })));
    }
    return frames;
  } finally { await c.close(); }
}

const browser = await chromium.launch(launch);
try { console.log(JSON.stringify(await measure(browser))); }
finally { await browser.close(); }

const software = await chromium.launch({
  ...launch,
  args: [...launch.args, "--use-angle=swiftshader", "--use-webgpu-adapter=swiftshader"],
});
try {
  const large = await capture(software, desktop, [150, 277, 394], true);
  const small = await capture(software, { ...devices["Pixel 7"], reducedMotion: "no-preference" }, [92, 197, 271], false);
  const width = large[0].width;
  const board = new PNG({ width: width * 3, height: large[0].height + small[0].height });
  board.data.fill(255);
  for (const [i, image] of large.entries()) PNG.bitblt(image, board, 0, 0, image.width, image.height, i * width, 0);
  for (const [i, image] of small.entries()) PNG.bitblt(image, board, 0, 0, image.width, image.height,
    i * width + Math.floor((width - image.width) / 2), large[0].height);
  writeFileSync(output, PNG.sync.write(board));
  console.log(output);
} finally { await software.close(); }
