import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

export async function testDeparture(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "no-preference" });
  try {
    await context.addInitScript(() => {
      const animate = Element.prototype.animate;
      window.departureMotions = [];
      window.departureFlights = [];
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        if (this.matches(".state-migrated, .cn-departure-arrow path")) {
          animation.pause();
          window.departureMotions.push(animation);
          if (this.matches(".state-migrated")) {
            const key = `e:${this.dataset.id}`;
            const destination = document.querySelector(`[data-key="${CSS.escape(key)}"] .cn-text`);
            window.departureFlights.push(destination?.dataset.glMorphFrom);
          }
        }
        return animation;
      };
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(2032, 4, 3, 12));
    const path = `${url}?vue=semaine&date=2032-05-03`;
    await page.goto(path);
    const day = n => page.locator(`[data-block="day:2032-05-0${n}"]`);
    const input = day(3).locator(".cn-form input");
    const label = "Préparer le voyage du Carnet";
    await input.fill(`. ${label}`);
    await input.press("Enter");
    const moving = n => day(n).locator(".cn-row.kind-task:not(.state-migrated)", { hasText: label });
    const trace = n => day(n).locator(".cn-row.state-migrated", { hasText: label });
    const btn = () => page.getByRole("menu", { name: "Déplacer vers" }).getByRole("menuitem", { name: /Demain|Le lendemain/ });
    const id = await moving(3).getAttribute("data-id");

    await moving(3).getByRole("button", { name: "Migrer la tâche" }).click();
    await page.getByRole("menuitem", { name: "Choisir un jour…" }).click();
    const chooser = page.getByRole("dialog", { name: "Choisir un jour" });
    await chooser.getByLabel("Jour de destination").fill("2032-05-04");
    await chooser.getByRole("button", { name: "Déplacer", exact: true }).click();
    await moving(4).waitFor();
    const arrow = trace(3).locator(".cn-departure-arrow");
    assert.equal(await arrow.getAttribute("data-direction"), ">");
    assert.equal(await trace(3).locator(".cn-text").getAttribute("data-gl-text"), null);
    assert.deepEqual(await page.evaluate(() => window.departureFlights), [`e:${id}`]);
    const frame = await page.evaluate(() => {
      const [row, arrow] = window.departureMotions;
      row.currentTime = arrow.currentTime = 0;
      const start = new DOMMatrix(getComputedStyle(row.effect.target).transform).m41;
      const startArrow = parseFloat(getComputedStyle(arrow.effect.target).strokeDashoffset);
      row.currentTime = arrow.currentTime = 70;
      const css = getComputedStyle(row.effect.target);
      return {
        start, startArrow, midway: new DOMMatrix(css.transform).m41, opacity: Number(css.opacity),
        durations: [row, arrow].map(animation => animation.effect.getTiming().duration),
      };
    });
    assert.equal(frame.start, -12);
    assert.equal(frame.startArrow, 1);
    assert.ok(frame.midway > -12 && frame.midway < 0);
    assert.ok(frame.opacity > .82 && frame.opacity < 1);
    assert.deepEqual(frame.durations, [140, 140]);
    await page.evaluate(() => window.departureMotions.forEach(animation => animation.finish()));

    const line = moving(4).locator(".cn-text");
    await line.scrollIntoViewIfNeeded();
    const origin = await line.boundingBox();
    const target = await day(5).locator(".cn-dhead").boundingBox();
    await page.mouse.move(origin.x + 12, origin.y + origin.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + 100, target.y + target.height / 2, { steps: 14 });
    await day(5).and(page.locator(".is-drop-target")).waitFor();
    await page.mouse.up();
    await moving(5).waitFor();
    assert.equal(await trace(4).locator(".cn-departure-arrow").count(), 1);
    assert.deepEqual(await page.evaluate(() => window.departureFlights), [`e:${id}`, `e:${id}`]);
    await page.evaluate(() => window.departureMotions.forEach(animation => animation.finish()));

    await page.emulateMedia({ reducedMotion: "reduce" });
    const otherLabel = "Prendre un crayon";
    await day(5).locator(".cn-form input").fill(`. ${otherLabel}`);
    await day(5).locator(".cn-form input").press("Enter");
    const other = day(5).locator(".cn-row.kind-task", { hasText: otherLabel });
    for (const row of [moving(5), other]) {
      await row.getByRole("button", { name: "Actions du bloc" }).click({ modifiers: ["Shift"] });
    }
    await moving(5).getByRole("button", { name: "Actions du bloc" }).click();
    await moving(5).getByRole("button", { name: "Déplacer les blocs" }).click();
    await btn().click();
    await moving(6).waitFor();
    assert.equal(await trace(5).locator(".cn-departure-arrow").count(), 1);
    await day(6).locator(".cn-row.kind-task:not(.state-migrated)", { hasText: otherLabel }).waitFor();
    assert.equal(await page.evaluate(() => window.departureMotions.length), 4);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await moving(6).getByRole("button", { name: "Migrer la tâche" }).press("Enter");
    await btn().press("Enter");
    await moving(7).waitFor();
    const follow = trace(6).getByRole("button", { name: `Retrouver « ${label} »` });
    assert.ok(await follow.evaluate(button => button === document.activeElement));
    assert.equal(await page.evaluate(() => window.departureMotions.length), 4);

    await page.evaluate(async () => {
      await window.__carnet.store.flush();
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.reload();
    await follow.waitFor();
    assert.equal(await page.evaluate(() => window.departureMotions.length), 0);
    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await trace(6).evaluate(async node => (await window.axe.run(node, {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], colorScheme);
    }
    await follow.press("Enter");
    await page.locator(".cn-day.is-big[data-day='2032-05-07']").waitFor();
    assert.equal(await moving(7).getAttribute("data-id"), id);
  } finally { await context.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-departure.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testDeparture(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Départ, lettres Presse, glisser, blocs, clavier et reprise hors ligne.");
  } finally { await browser.close(); }
}
