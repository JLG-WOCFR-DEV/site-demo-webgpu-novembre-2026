import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

async function seedTask(page, url) {
  await page.goto(url);
  const field = page.locator(".cn-form input").first();
  await field.fill(". Tester le trait");
  await field.press("Enter");
  const row = page.locator(".cn-row").filter({ has: page.locator(".cn-text", { hasText: "Tester le trait" }) });
  await row.waitFor();
  return row;
}

async function observeInk(context) {
  await context.addInitScript(() => {
    const animate = Element.prototype.animate;
    window.taskInk = [];
    window.taskVibrations = [];
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      if (this.matches(".cn-check path, .cn-strike path")) {
        animation.pause();
        window.taskInk.push(animation);
      }
      return animation;
    };
    Object.defineProperty(navigator, "vibrate", {
      value: duration => {
        window.taskVibrations.push(duration);
        return true;
      },
    });
  });
}

export async function testTaskInk(browser, url) {
  const path = `${url}?vue=jour&date=2032-05-04`;
  const context = await browser.newContext({ reducedMotion: "no-preference" });
  try {
    await observeInk(context);
    const page = await context.newPage();
    const row = await seedTask(page, path);
    const bullet = row.locator("button[data-act='cycle']");
    await bullet.click();
    assert.match(await bullet.getAttribute("aria-label"), /Tâche faite/);
    assert.equal(await row.locator(".cn-check path").count(), 2);
    assert.deepEqual(await page.evaluate(() => window.taskInk.map(({ effect }) => {
      const { duration, delay } = effect.getTiming();
      return [effect.target.parentElement.getAttribute("class"), duration, delay];
    })), [["cn-check", 90, 0], ["cn-check", 90, 90], ["cn-strike", 260, 180]]);
    const [first, second, strike] = await page.evaluate(() => window.taskInk.map(animation => {
      animation.currentTime = 110;
      return parseFloat(getComputedStyle(animation.effect.target).strokeDashoffset);
    }));
    assert.equal(first, 0);
    assert.ok(second > 0 && second < 1);
    assert.equal(strike, 1);
    assert.deepEqual(await page.evaluate(() => window.taskVibrations), []);

    await page.evaluate(() => {
      for (const animation of window.taskInk) animation.currentTime = 60;
    });
    await bullet.press("Space");
    assert.match(await bullet.getAttribute("aria-label"), /Tâche annulée/);
    assert.equal(await row.locator(".cn-check").count(), 0);
    assert.deepEqual(await page.evaluate(() => window.taskInk.map(animation => animation.playState)), ["idle", "idle", "idle"]);
    assert.equal(await row.locator(".cn-strike path").evaluate(path => parseFloat(getComputedStyle(path).strokeDashoffset)), 0);
    await bullet.click();
    assert.match(await bullet.getAttribute("aria-label"), /Tâche ouverte/);
    const erasing = row.locator(".cn-strike.is-erasing");
    await erasing.waitFor();
    const [duration, offset] = await page.evaluate(() => {
      const wipe = window.taskInk.at(-1);
      wipe.currentTime = 80;
      return [wipe.effect.getTiming().duration, parseFloat(getComputedStyle(wipe.effect.target).strokeDashoffset)];
    });
    assert.equal(duration, 160);
    assert.ok(offset > 0 && offset < 1);
    await page.evaluate(() => window.taskInk.at(-1).finish());
    await erasing.waitFor({ state: "detached" });

    await bullet.press("Enter");
    assert.match(await bullet.getAttribute("aria-label"), /Tâche faite/);
    assert.equal(await row.locator(".cn-check path").count(), 2);
    assert.equal(await page.evaluate(() => window.taskInk.length), 4, "la commande clavier est immédiate");
    await page.evaluate(async () => {
      await window.__carnet.store.flush();
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.reload();
    await row.locator(".cn-strike").waitFor();
    assert.equal(await row.locator(".cn-check path").count(), 2);
    assert.equal(await page.evaluate(() => window.taskInk.length), 0, "une tâche relue est déjà tracée");
  } finally { await context.close(); }

  const phone = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await observeInk(phone);
    const page = await phone.newPage();
    const row = await seedTask(page, path);
    const bullet = row.locator("button[data-act='cycle']");
    await bullet.tap();
    assert.match(await bullet.getAttribute("aria-label"), /Tâche faite/);
    assert.equal(await row.locator(".cn-check path").count(), 2);
    assert.equal(await page.evaluate(() => window.taskInk.length), 0);
    assert.deepEqual(await page.evaluate(() => window.taskVibrations), [6]);
    await bullet.tap();
    await bullet.tap();
    assert.match(await bullet.getAttribute("aria-label"), /Tâche ouverte/);
    assert.equal(await row.locator(".cn-strike").count(), 0);
  } finally { await phone.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-task-ink.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testTaskInk(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Croix en deux traits, rature, réouverture, clavier, hors ligne et toucher émulé.");
  } finally { await browser.close(); }
}
