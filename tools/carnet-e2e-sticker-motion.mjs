import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

async function observeStickers(context) {
  await context.addInitScript(() => {
    const animate = Element.prototype.animate;
    window.stickerMotions = [];
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      if (this.matches(".cn-sticker-face")) {
        animation.pause();
        window.stickerMotions.push(animation);
      }
      return animation;
    };
  });
}

export async function testStickerMotion(browser, url) {
  const day = "2032-05-04";
  const key = `day:${day}`;
  const path = `${url}?vue=jour&date=${day}`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference" });
  try {
    await observeStickers(context);
    const page = await context.newPage();
    await page.goto(path);
    await page.waitForFunction(() => window.__carnet?.decor);
    const block = page.locator(`[data-block="${key}"]`);
    const sticker = block.locator(".cn-sticker[data-sticker]");
    const readIds = () => page.evaluate(key => window.__carnet.decor.items(key).map(item => item.id), key);
    const choose = page.locator(".cn-tray-sticker[data-sticker]").first();
    const remove = page.getByRole("button", { name: "Retirer l’autocollant" });
    const undo = page.locator("#cn-toast").getByRole("button", { name: "Annuler" });
    const motionCount = () => page.evaluate(() => window.stickerMotions.length);
    const finish = () => page.evaluate(() => window.stickerMotions.at(-1).finish());
    await page.locator("#cn-stickers").click();
    await choose.click();
    const held = page.locator('.cn-drag-ghost[data-kind="sticker"] svg');
    await held.waitFor();
    assert.deepEqual(await held.evaluate(svg => {
      const css = getComputedStyle(svg);
      return [css.animationName, css.animationDuration];
    }), ["cn-sticker-lift", "0.16s"]);
    await block.click({ position: { x: 180, y: 120 } });
    await sticker.waitFor();
    const [id] = await readIds();
    assert.equal(await sticker.getAttribute("data-id"), id);
    assert.deepEqual(await page.evaluate(() => {
      const placement = window.stickerMotions.at(-1);
      placement.currentTime = 0;
      const transform = new DOMMatrix(getComputedStyle(placement.effect.target).transform);
      return [placement.effect.getTiming().duration, transform.m42, transform.m11];
    }), [360, -6, 1.06]);
    await finish();
    await block.locator(".is-sticker-settling").waitFor({ state: "detached" });
    await sticker.hover();
    await page.waitForFunction(() => {
      const face = document.querySelector(".cn-sticker:hover .cn-sticker-face");
      if (!face) return false;
      const css = getComputedStyle(face, "::after");
      return css.opacity === "1" && css.transitionDuration === "0.2s, 0.2s";
    });

    await remove.click();
    await block.locator(".is-sticker-peeling").waitFor();
    assert.deepEqual(await readIds(), [id], "le retrait attend la fin du geste");
    assert.ok(await sticker.evaluate(el => el.inert));
    assert.equal(await sticker.locator("svg").evaluate(svg => getComputedStyle(svg).visibility), "visible");
    const peelDuration = await page.evaluate(() => window.stickerMotions.at(-1).effect.getTiming().duration);
    assert.equal(peelDuration, 220);
    await finish();
    await sticker.waitFor({ state: "detached" });
    assert.deepEqual(await readIds(), []);
    await undo.click();
    await sticker.waitFor();
    assert.deepEqual(await readIds(), [id]);
    assert.equal(await motionCount(), 3);
    await finish();
    await block.locator(".is-sticker-settling").waitFor({ state: "detached" });

    await sticker.click();
    await remove.click();
    await block.locator(".is-sticker-peeling").waitFor();
    await page.locator("#next").click();
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2032-05-05");
    assert.deepEqual(await readIds(), [], "feuilleter termine le retrait");
    await undo.click();
    assert.deepEqual(await readIds(), [id]);
    await page.locator("#prev").click();
    await sticker.waitFor();
    assert.equal(await motionCount(), 4, "relire la page ne rejoue pas la pose");

    await sticker.click();
    await remove.click();
    await block.locator(".is-sticker-peeling").waitFor();
    await page.evaluate(async () => {
      window.dispatchEvent(new PageTransitionEvent("pagehide"));
      await window.__carnet.store.flushAll();
      await navigator.serviceWorker.ready;
    });
    assert.deepEqual(await readIds(), [], "quitter la page termine le retrait");
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.__carnet?.decor);
    assert.equal(await sticker.count(), 0);
    assert.equal(await motionCount(), 0);
  } finally { await context.close(); }

  const phone = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await observeStickers(phone);
    const page = await phone.newPage();
    await page.goto(path);
    await page.locator("#cn-more-open").tap();
    await page.locator('#cn-more [data-proxy="cn-stickers"]').tap();
    await page.locator(".cn-tray-sticker[data-sticker]").first().tap();
    const block = page.locator(`[data-block="${key}"]`);
    await block.tap({ position: { x: 150, y: 90 } });
    const sticker = block.locator(".cn-sticker[data-sticker]");
    await sticker.waitFor();
    await page.getByRole("button", { name: "Retirer l’autocollant" }).tap();
    await sticker.waitFor({ state: "detached" });
    await page.locator("#cn-toast").getByRole("button", { name: "Annuler" }).tap();
    await sticker.waitFor();
    assert.equal(await page.evaluate(() => window.stickerMotions.length), 0);
  } finally { await phone.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-sticker-motion.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testStickerMotion(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Soulèvement, pose, coin relevé, retrait, annulation et réouverture hors ligne.");
  } finally { await browser.close(); }
}
