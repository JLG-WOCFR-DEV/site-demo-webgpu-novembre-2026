import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

async function observeOpening(context) {
  await context.addInitScript(() => {
    const animate = Element.prototype.animate;
    window.spreadOpening = [];
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      if (this.matches("#spread > .cn-page > *")) {
        animation.pause();
        window.spreadOpening.push(animation);
      }
      return animation;
    };
  });
}

const count = page => page.evaluate(() => window.spreadOpening.length);

export async function testFirstSpread(browser, url) {
  const path = `${url}?vue=semaine&date=2032-05-04`;
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference" });
  try {
    await observeOpening(desktop);
    const page = await desktop.newPage();
    await page.goto(path);
    await page.waitForFunction(() => window.__carnet?.core);
    const timing = await page.evaluate(() => window.spreadOpening.map(({ effect }) => {
      const { delay, duration, fill } = effect.getTiming();
      const [first, last] = effect.getKeyframes();
      return [delay, duration, fill, first.translate, last.opacity];
    }));
    assert.deepEqual(timing, [0, 30, 60, 90, 120, 150, 180, 180].map(delay => [delay, 240, "backwards", "0px 8px", "1"]));
    const before = await page.evaluate(() => {
      const first = window.spreadOpening[0];
      first.currentTime = 0;
      const block = first.effect.target;
      const input = block.querySelector(".cn-form input");
      return {
        opacity: getComputedStyle(block).opacity,
        translate: getComputedStyle(block).translate,
        gpu: document.documentElement.classList.contains("gl-on"),
        inert: Boolean(input.closest("[inert]")) || input.disabled,
        cover: Boolean(document.querySelector(".cn-opening-cover")),
      };
    });
    assert.deepEqual(before, { opacity: "0.35", translate: "0px 8px", gpu: false, inert: false, cover: false });

    await page.evaluate(() => window.spreadOpening.forEach(animation => animation.finish()));
    // L'interface de rendu existe aussi si WebGPU est indisponible sur l'hôte.
    await page.waitForFunction(() => window.__carnet.presse);
    const painted = await page.evaluate(() => {
      const block = window.spreadOpening[0].effect.target;
      return { translate: getComputedStyle(block).translate, opacity: getComputedStyle(block).opacity };
    });
    assert.deepEqual(painted, { translate: "none", opacity: "1" });
    assert.equal(await count(page), 8);

    await page.reload();
    await page.waitForFunction(() => window.__carnet?.core);
    assert.equal(await count(page), 8, "nouvelle ouverture du document");
    const focus = page.locator(".cn-dname").first();
    await focus.focus();
    assert.ok(await focus.evaluate(el => el === document.activeElement));
    assert.ok(await page.evaluate(() => window.spreadOpening.every(a => a.playState === "idle")));
    const input = page.locator(".cn-form input").first();
    await input.fill(". Écrire dès l’ouverture");
    await input.press("Enter");
    await page.locator(".cn-text", { hasText: "Écrire dès l’ouverture" }).waitFor();
    assert.equal(await count(page), 8, "la saisie ordinaire ne rejoue pas l’ouverture");
    await page.locator("#next").click();
    await page.waitForFunction(() => document.querySelector("#spread").dataset.page === "week:2032-05-10");
    assert.equal(await count(page), 8, "feuilleter ne rejoue pas l’ouverture");
  } finally { await desktop.close(); }

  const phone = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await observeOpening(phone);
    await phone.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    const page = await phone.newPage();
    await page.goto(path);
    await page.waitForFunction(() => window.__carnet?.core);
    assert.equal(await count(page), 0);
    const input = page.locator(".cn-form input").first();
    await input.tap();
    await input.fill(". Écrire en mouvement réduit");
    await input.press("Enter");
    await page.locator(".cn-text", { hasText: "Écrire en mouvement réduit" }).waitFor();
    assert.equal(await count(page), 0);
  } finally { await phone.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-first-spread.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testFirstSpread(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Premier rendu, relais graphique, focus, saisie, navigation et mouvement réduit.");
  } finally { await browser.close(); }
}
