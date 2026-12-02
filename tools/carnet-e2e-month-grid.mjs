import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, devices } from "playwright";

export async function testMonthGrid(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 920 }, reducedMotion: "reduce" });
  const day = "2032-02-10";
  const monthURL = `${url}?vue=mois&date=${day}`;
  let phase = "préparer le carnet";
  try {
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(2032, 1, 10, 12));
    await page.goto(`${url}?vue=jour&date=${day}`);
    await page.waitForFunction(() => window.__carnet?.core);
    await page.locator("#cn-reset").click();
    await page.locator("#cn-toast", { hasText: "Carnet vidé. Page blanche." }).waitFor();
    await page.evaluate(async day => {
      const { core, store } = window.__carnet;
      const place = { scope: "day", day };
      core.add(place, { text: "Réserver le train", priority: true });
      core.add(place, { text: "Rendez-vous atelier", time: "09:15", kind: "event" });
      core.add(place, { text: "Dîner chez Camille", time: "18:30", kind: "event" });
      core.add(place, { text: "Lire le carnet" });
      core.setMood(day, 4);
      core.setWeather(day, 63, 12, 8, day);
      localStorage.setItem("carnet.meteo", JSON.stringify({ name: "Paris", lat: 48, lon: 2, at: Date.now() }));
      store.commit();
      await store.flush();
    }, day);
    await page.locator("#cn-stickers").click();
    await page.locator(".cn-tray-sticker").first().press("Enter");
    await page.locator(`[data-block="day:${day}"] .cn-sticker`).waitFor();
    phase = "ouvrir la grille";
    await page.locator('button[data-view="month"]').filter({ visible: true }).first().click();

    const grid = page.getByRole("grid", { name: "février 2032" });
    const cell = grid.locator(`button[data-open="${day}"]`);
    await grid.waitFor();
    assert.equal(await grid.getByRole("columnheader").count(), 7);
    assert.equal(await grid.locator("thead th").first().getAttribute("aria-label"), "lundi");
    assert.equal(await grid.locator("[data-in-month]").count(), 29);
    assert.equal(await cell.getAttribute("aria-current"), "date");
    assert.deepEqual(await cell.locator(".cn-cal-preview-text").allTextContents(),
      ["Réserver le train", "Rendez-vous atelier", "Dîner chez Camille"]);
    assert.equal(await cell.locator(".cn-cal-preview-time").first().textContent(), "09:15");
    assert.equal(await cell.locator(".cn-cal-grid-more").textContent(), "+1");
    assert.match(await cell.getAttribute("aria-label"), /Bien.*Pluie.*09:15/i);
    assert.ok(await cell.locator(".cn-cal-grid-sticker svg").count());
    assert.ok(await page.evaluate(() => window.__carnet.pageCacheSize <= 4));

    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run(".cn-cal", {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], colorScheme);
    }

    phase = "garder la date au changement de largeur";
    await cell.focus();
    await page.setViewportSize({ width: 600, height: 920 });
    const listDay = page.locator(`ol.cn-cal-log button[data-open="${day}"]`);
    await listDay.waitFor();
    assert.ok(await listDay.evaluate(button => button === document.activeElement));
    await page.setViewportSize({ width: 601, height: 920 });
    await cell.waitFor();
    assert.ok(await cell.evaluate(button => button === document.activeElement));
    await page.setViewportSize({ width: 1200, height: 920 });

    phase = "déposer une ligne sur une date";
    const note = page.locator("#in-month");
    await note.fill(". Préparer les graines");
    await note.press("Enter");
    const source = page.locator(".cn-mpage .cn-text", { hasText: "Préparer les graines" });
    await source.scrollIntoViewIfNeeded();
    const from = await source.boundingBox();
    const to = await cell.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 14 });
    await cell.locator("..").and(page.locator(".is-drop-target")).waitFor();
    await page.mouse.up();
    await page.waitForFunction(day => window.__carnet.core.all().some(e => e.text === "Préparer les graines" && e.place.day === day), day);

    phase = "ouvrir un jour au clavier";
    assert.equal(await grid.locator('button[tabindex="0"]').count(), 1);
    await cell.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    const focusDay = () => page.evaluate(() => document.activeElement.dataset.open);
    assert.equal(await focusDay(), "2032-02-18");
    await page.keyboard.press("Home");
    assert.equal(await focusDay(), "2032-02-16");
    await page.keyboard.press("End");
    assert.equal(await focusDay(), "2032-02-22");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__carnet.ctx.view === "day" && window.__carnet.ctx.cur === "2032-02-22");
    assert.equal(await page.evaluate(() => document.activeElement.id), "cn-title");
    await page.locator('button[data-view="month"]').filter({ visible: true }).first().click();
    const list = page.getByRole("button", { name: "Liste", exact: true });
    phase = "retrouver la préférence hors ligne";
    await list.click();
    assert.equal(await list.getAttribute("aria-pressed"), "true");
    await page.evaluate(async () => {
      await window.__carnet.store.flush();
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.goto(monthURL);
    await page.locator("ol.cn-cal-log").waitFor();
    assert.equal(await list.getAttribute("aria-pressed"), "true");
  } catch (error) {
    throw new Error(`${phase} · ${error.message}`, { cause: error });
  } finally { await context.close(); }

  const phone = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const page = await phone.newPage();
    await page.goto(`${url}?vue=mois&date=2021-02-01`);
    const list = page.getByRole("button", { name: "Liste", exact: true });
    await list.waitFor();
    assert.equal(await list.getAttribute("aria-pressed"), "true");
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= screen.width);
    assert.ok(await fits(), "la liste tient dans la largeur du téléphone");
    await page.getByRole("button", { name: "Grille", exact: true }).tap();
    const grid = page.getByRole("grid", { name: "février 2021" });
    await grid.waitFor();
    assert.equal(await grid.locator("[data-in-month]").count(), 28);
    assert.equal(await grid.locator("tbody tr").count(), 4);
    assert.ok(await fits(), "la grille tient dans la largeur du téléphone");
    await grid.locator('[data-open="2021-02-19"]').tap();
    await page.waitForFunction(() => window.__carnet.ctx.view === "day" && window.__carnet.ctx.cur === "2021-02-19");
  } finally { await phone.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-month-grid.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testMonthGrid(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Calendrier en grille, raccourcis, glisser, hors ligne et Pixel 7 émulé.");
  } finally { await browser.close(); }
}
