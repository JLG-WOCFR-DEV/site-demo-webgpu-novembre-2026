import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, devices } from "playwright";

export async function testYearPixels(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1240, height: 900 }, reducedMotion: "no-preference" });
  const path = `${url}?vue=annee&date=2032-02-01`;
  try {
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(2033, 5, 1, 12));
    await page.goto(path);
    await page.waitForFunction(() => window.__carnet?.core);
    await page.evaluate(async () => {
      const { core, store } = window.__carnet;
      for (let i = 1; i <= 6; i++) core.setMood(`2032-01-0${i}`, i % 5 + 1);
      for (const day of ["2032-01-15", "2032-02-29"]) {
        for (let i = 1; i <= 4; i++) core.add({ scope: "day", day }, { text: `Écriture ${i}` });
      }
      core.add({ scope: "month:2032-01", day: null }, { text: "Lire plus souvent" });
      core.setPref("theme:2032-02", "ocean");
      core.setPref("theme:2032-04", "aucun");
      store.commit();
      await store.flush();
    });
    await page.reload();
    const month = n => page.locator(`.cn-ymonth[data-month="2032-${n}"]`);
    const legend = mode => page.getByRole("list", { name: `Légende ${mode}` });
    const cell = day => page.locator(`.cn-heat-day[data-open="${day}"]`);
    await legend("activité").waitFor();
    assert.equal(await legend("activité").getByRole("listitem").count(), 4);
    assert.equal(await page.locator(".cn-ymonth").count(), 12);
    assert.equal(await month("02").locator(".cn-heat-day").count(), 29);
    assert.equal(await month("02").getAttribute("data-theme"), "ocean");
    assert.ok(await month("02").locator(".cn-year-motif svg").count());
    assert.equal(await month("04").locator(".cn-year-motif svg").count(), 0);
    assert.equal(await month("04").locator(".cn-year-empty").textContent(), "Rien encore");
    assert.ok(await month("04").locator(".cn-year-empty").isVisible());
    const pigment = d => cell(d).evaluate(button => getComputedStyle(button, "::after").backgroundColor);
    assert.notEqual(await pigment("2032-01-15"), await pigment("2032-02-29"));
    const aligned = await page.evaluate(() => {
      const bounds = n => document.querySelector(`.cn-ymonth[data-month="2032-${n}"]`).getBoundingClientRect();
      return Math.abs(bounds("01").height - bounds("07").height) < 1;
    });
    assert.ok(aligned, "les rangées de la double page sont alignées");
    assert.ok(await page.locator(".cn-heat").last().evaluate(grid => {
      const css = getComputedStyle(grid);
      return css.animationName === "cn-year-fill" && parseFloat(css.animationDelay) + parseFloat(css.animationDuration) <= 0.6;
    }));
    await month("12").locator(".cn-heat-day").first().focus();
    assert.deepEqual(await month("12").locator(".cn-heat").evaluate(grid => {
      const css = getComputedStyle(grid);
      return [css.animationName, css.opacity];
    }), ["cn-year-fill", "1"]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await page.locator(".cn-heat").last().evaluate(grid => getComputedStyle(grid).animationName), "none");

    await cell("2032-02-29").hover();
    const tip = month("02").locator(".cn-year-tip");
    assert.match(await tip.textContent(), /dimanche 29 février.*4 entrées/i);
    await tip.hover();
    assert.ok(await tip.isVisible());
    await cell("2032-02-28").focus();
    await page.keyboard.press("ArrowRight");
    assert.ok(await cell("2032-02-29").evaluate(button => button === document.activeElement));
    assert.equal(await month("02").locator('.cn-heat-day[tabindex="0"]').count(), 1);
    await page.keyboard.press("Escape");
    assert.ok(await tip.isHidden());
    await page.keyboard.press("Enter");
    await page.locator(".cn-day.is-big[data-day='2032-02-29']").waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), "cn-title");
    await page.locator(".cn-mood[data-mood='2032-02-29']").click();
    await page.getByRole("button", { name: "Bien", exact: true }).click();
    await page.locator('button[data-view="year"]').filter({ visible: true }).first().click();
    await legend("humeur").waitFor();
    assert.equal(await legend("humeur").getByRole("listitem").count(), 6);
    assert.match(await cell("2032-02-29").getAttribute("aria-label"), /4 entrées.*Humeur Bien/i);

    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run("#spread", {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], colorScheme);
    }

    await page.evaluate(async () => {
      localStorage.setItem("carnet.annee", "activite");
      await window.__carnet.store.flush();
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.goto(path);
    await legend("activité").waitFor();
    assert.equal(await page.locator('[data-ymode="activite"]').getAttribute("aria-pressed"), "true");
    await page.locator('[data-ymode="auto"]').click();
    await legend("humeur").waitFor();
    await page.locator('[data-ymode="activite"]').click();
    await page.evaluate(() => window.__carnet.store.flush());
    await page.reload();
    await legend("activité").waitFor();
    assert.equal(await page.locator('[data-ymode="activite"]').getAttribute("aria-pressed"), "true");
  } finally { await context.close(); }

  const phone = await browser.newContext({ ...devices["Pixel 7"], viewport: { width: 320, height: 780 }, screen: { width: 320, height: 780 }, reducedMotion: "reduce" });
  try {
    const page = await phone.newPage();
    await page.goto(path);
    await page.locator(".cn-year-key").waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= screen.width));
    await page.locator('.cn-heat-day[data-open="2032-02-29"]').tap();
    await page.locator(".cn-day.is-big[data-day='2032-02-29']").waitFor();
  } finally { await phone.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-year-pixels.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testYearPixels(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Année en couleur, mode automatique, clavier, axe, mouvement réduit et reprise hors ligne.");
  } finally { await browser.close(); }
}
