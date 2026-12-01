import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function testStamps(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    await page.goto(url + "?vue=jour");
    await page.waitForFunction(() => window.__carnet?.decor && navigator.serviceWorker.controller);
    const day = page.locator(".cn-day.is-big");
    const tape = day.locator(".cn-stamp");
    const key = await day.getAttribute("data-block");
    const items = () => page.evaluate(key => window.__carnet.decor.items(key).filter(i => i.type === "stamp"), key);
    await page.click("#cn-stickers");
    await page.getByRole("tab", { name: "Tampons" }).click();
    assert.equal(await page.locator(".cn-tray-grid [data-stamp]").count(), 4);
    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run("#cn-tray", {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), []);
    }
    const dateur = page.getByRole("button", { name: "Poser le tampon « Dateur »" });
    await dateur.click();
    assert.equal(await page.locator("#cn-tray").isHidden(), true);
    await page.keyboard.press("Escape");
    assert.equal(await dateur.evaluate(el => el === document.activeElement), true);
    assert.deepEqual(await items(), []);
    await dateur.press("Enter");
    await tape.waitFor();
    const [initial] = await items();
    assert.equal(initial.model, "dateur");
    assert.equal(initial.value, key.slice(4));
    assert.match(await tape.getAttribute("aria-label"), /Dateur \d{2}\.\d{2}\.\d{4}/);
    const gaps = await tape.locator("mask path").getAttribute("d");
    await tape.press("ArrowRight");
    assert.equal((await items())[0].anchor.x, initial.anchor.x + 4);
    await tape.press("]");
    assert.equal((await items())[0].rot, 10);

    await page.getByRole("button", { name: "Poser le tampon « Fait »" }).click();
    const { x, y } = await day.boundingBox();
    await page.mouse.click(x + 220, y + 85);
    await day.locator('[data-model="fait"]').waitFor();
    const placed = (await items()).find(item => item.model === "fait");
    assert.ok(Math.abs(placed.anchor.x - 220) < 1);
    await page.locator("#cn-toast").getByRole("button", { name: "Annuler" }).click();
    await day.locator('[data-model="fait"]').waitFor({ state: "detached" });
    await page.evaluate(day => {
      const { core, store } = window.__carnet;
      core.setWeather(day, 63, 16, 10, day);
      store.commit();
    }, initial.value);
    await page.getByRole("button", { name: "Poser le tampon « Météo »" }).press("Enter");
    const weather = day.getByRole("button", { name: /^Météo Pluie/ });
    await weather.waitFor();
    assert.equal((await items()).find(item => item.model === "meteo").value, "pluie");
    await page.locator("#cn-toast").getByRole("button", { name: "Annuler" }).click();
    await weather.waitFor({ state: "detached" });

    await page.evaluate(() => window.__carnet.store.flushPages());
    await context.setOffline(true);
    await page.reload();
    await tape.waitFor();
    assert.equal(await tape.locator("mask path").getAttribute("d"), gaps);
    await tape.press("Delete");
    await tape.waitFor({ state: "detached" });
    await page.locator("#cn-toast").getByRole("button", { name: "Annuler" }).click();
    await tape.waitFor();
    assert.equal((await items())[0].id, initial.id);
  } finally { await context.close(); }
}
