import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

const month = (url, period) => `${url}?vue=mois&date=${period}-15`;
const day = (url, date) => `${url}?vue=jour&date=${date}`;

async function observeMotion(context) {
  await context.addInitScript(() => {
    const animate = Element.prototype.animate;
    window.habitMotions = [];
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      if (this.matches(".cn-trk-mark, .cn-trk-cell, .cn-trk-wrap svg ellipse, .cn-mood-spot")) {
        animation.pause();
        window.habitMotions.push(animation);
      }
      return animation;
    };
  });
}

function motions(page) {
  return page.evaluate(() => window.habitMotions.map(animation => {
    const { target } = animation.effect;
    const { duration, delay } = animation.effect.getTiming();
    const [first, ...rest] = animation.effect.getKeyframes();
    return { day: target.closest("[data-day]")?.dataset.day, duration, delay, first, last: rest.at(-1), tag: target.localName };
  }));
}

function cell(page, name, date) {
  return page.locator(".cn-trk-card", { hasText: name }).locator(`.cn-trk-cell[data-day="${date}"]`);
}

async function addHabit(page, name) {
  const field = page.getByRole("textbox", { name: "Nouveau suivi" });
  await field.fill(name);
  await field.press("Enter");
}

export async function testTrackerMotion(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference" });
  try {
    await observeMotion(context);
    const page = await context.newPage();
    const may = month(url, "2032-05");
    await page.goto(may);
    await addHabit(page, "Marcher au parc");
    await addHabit(page, "Lire au jardin");
    const march = date => cell(page, "Marcher au parc", date);
    const read = date => cell(page, "Lire au jardin", date);
    const dates = Array.from({ length: 7 }, (_, i) => `2032-05-0${i + 3}`);
    await march(dates[0]).click({ position: { x: 7, y: 9 } });
    assert.equal(await march(dates[0]).getAttribute("aria-pressed"), "true");
    assert.ok(await march(dates[0]).evaluate(button => document.activeElement === button));
    const [stroke] = await motions(page);
    assert.equal(stroke.duration, 220);
    const origin = /at ([\d.]+)% ([\d.]+)%/.exec(stroke.first.clipPath);
    assert.ok(origin && Number(origin[1]) < 40 && Number(origin[2]) < 45, "le feutre part près du point de contact");
    assert.match(stroke.last.clipPath, /^circle\(142%/);
    for (const date of dates.slice(1, -1)) await march(date).press("Space");
    assert.equal((await motions(page)).length, 1, "le clavier coche sans animation");
    await march(dates.at(-1)).click();
    const wave = (await motions(page)).filter(motion => motion.first.translate);
    assert.deepEqual(wave.map(step => [step.day, step.delay]), dates.map((date, index) => [date, index * 25]));
    await march(dates[0]).click();
    await march(dates[0]).click();
    assert.equal((await motions(page)).filter(motion => motion.first.translate).length, 7);

    for (const date of dates.slice(0, -1)) await read(date).press("Enter");
    await read(dates.at(-1)).click();
    assert.equal((await motions(page)).filter(motion => motion.first.translate).length, 14, "la mémoire distingue les suivis");
    await page.evaluate(() => window.__carnet.store.flushAll());
    await page.reload();
    assert.equal(await march(dates.at(-1)).getAttribute("aria-pressed"), "true");
    assert.deepEqual(await motions(page), []);
    await march(dates[0]).click();
    await march(dates[0]).click();
    assert.ok((await motions(page)).every(motion => !motion.first.translate), "la semaine reste célébrée après rechargement");

    const card = page.locator(".cn-trk-card", { hasText: "Marcher au parc" });
    await card.locator("summary").click();
    await card.locator('[data-field="forme"]').selectOption("cercle");
    await march("2032-05-31").click();
    const petal = (await motions(page)).at(-1);
    assert.equal(petal.tag, "ellipse");
    assert.match(petal.first.clipPath, /fill-box/);
    await page.evaluate(() => window.__carnet.store.flushAll());
    await page.goto(month(url, "2032-06"));
    for (let i = 1; i < 6; i++) await march(`2032-06-0${i}`).press("Space");
    await march("2032-06-06").click();
    const acrossMonths = (await motions(page)).filter(motion => motion.tag === "button" && motion.first.translate);
    assert.deepEqual(acrossMonths.map(step => [step.day, step.delay]), Array.from({ length: 6 }, (_, index) => [`2032-06-0${index + 1}`, (index + 1) * 25]));

    const date = "2026-01-03";
    await page.goto(day(url, date));
    const mood = page.locator(`.cn-mood[data-mood="${date}"]`);
    const choose = level => page.locator(`.cn-mood-choice[data-level="${level}"]`);
    await mood.click();
    await choose(5).click();
    const [color] = await motions(page);
    assert.deepEqual([color.duration, color.first.transform, color.last.transform], [300, "scale(0)", "scale(1)"]);
    assert.equal(await mood.getAttribute("data-level"), "5");
    assert.ok(await mood.evaluate(button => document.activeElement === button));
    await mood.press("Enter");
    await choose(2).press("Enter");
    assert.equal(await mood.getAttribute("data-level"), "2");
    assert.equal(await mood.locator(".cn-mood-spot").evaluate(spot => spot.getAnimations().length), 0);
    assert.equal((await motions(page)).length, 1);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.evaluate(() => window.__carnet.store.flushAll());
    await context.setOffline(true);
    await page.reload();
    assert.equal(await mood.getAttribute("data-level"), "2");
    assert.deepEqual(await motions(page), []);
    await page.goto(may);
    assert.equal(await march(dates[0]).getAttribute("aria-pressed"), "true");
    assert.deepEqual(await motions(page), []);
  } finally { await context.close(); }

  const phone = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await observeMotion(phone);
    const page = await phone.newPage();
    await page.goto(month(url, "2032-05"));
    await addHabit(page, "Boire du thé");
    const habit = cell(page, "Boire du thé", "2032-05-03");
    await habit.tap();
    assert.equal(await habit.getAttribute("aria-pressed"), "true");
    assert.deepEqual(await motions(page), []);
    const date = "2026-01-03";
    await page.goto(day(url, date));
    const mood = page.locator(`.cn-mood[data-mood="${date}"]`);
    await mood.tap();
    await page.locator('.cn-mood-choice[data-level="4"]').tap();
    assert.equal(await mood.getAttribute("data-level"), "4");
    assert.deepEqual(await motions(page), []);
  } finally { await phone.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-tracker-motion.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testTrackerMotion(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Feutre, semaine complète, humeur, clavier, mouvement réduit et réouverture hors ligne.");
  } finally { await browser.close(); }
}
