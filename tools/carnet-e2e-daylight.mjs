import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function testDaylight(browser, url) {
  const context = await browser.newContext({ timezoneId: "Europe/Paris", reducedMotion: "reduce" });
  try {
    await context.addInitScript(() => {
      if (!sessionStorage.getItem("test-daylight")) {
        localStorage.setItem("carnet.meteo", JSON.stringify({ name: "Paris", lat: 48.86, lon: 2.35 }));
        sessionStorage.setItem("test-daylight", "oui");
      }
    });
    await context.route("https://api.open-meteo.com/v1/forecast?*", route => route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { daily: { time: ["2026-03-03"], weather_code: [3], temperature_2m_max: [12], temperature_2m_min: [7] } },
    }));
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-03-03T11:00:00Z"));
    await page.goto(url + "?vue=jour&date=2026-03-03&heure=12");
    const fullMoon = page.getByRole("img", { name: "Pleine lune", exact: true });
    await fullMoon.waitFor();
    await page.waitForFunction(() => window.__carnet?.presse?.settings.paperLight.light[2] < 0.3);
    const readLight = () => page.evaluate(() => window.__carnet.presse.settings.paperLight);
    const covered = await readLight();
    assert.ok(covered.lamp[0] < -0.4);
    await page.waitForFunction(() => window.__carnet.presse.engine.asleep);
    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    assert.deepEqual(await page.evaluate(async () => (await window.axe.run(".cn-moon", {
      runOnly: ["wcag2a", "wcag2aa", "best-practice"],
    })).violations.map(v => v.id)), []);

    await page.locator("#prev").click();
    await page.getByRole("img", { name: "Lune gibbeuse croissante", exact: true }).waitFor();
    assert.deepEqual(await readLight(), covered);
    await page.locator("#today").click();
    await fullMoon.waitFor();

    const lightButton = page.locator("#cn-light");
    await page.locator("#cn-settings-open").click();
    await lightButton.click();
    await fullMoon.waitFor({ state: "hidden" });
    assert.equal(await lightButton.getAttribute("aria-pressed"), "false");
    assert.deepEqual((await readLight()).light, [0, 0, 0, 0]);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.__carnet?.presse?.engine);
    assert.equal(await fullMoon.count(), 0);
    await page.locator("#cn-settings-open").click();
    await lightButton.click();
    await page.locator("#cn-settings-close").click();
    await fullMoon.waitFor();
    assert.deepEqual(await readLight(), covered);

    await page.locator("#cn-settings-open").click();
    await page.locator("#cn-meteo").click();
    await page.getByRole("button", { name: "Désactiver la météo" }).click();
    const neutral = await readLight();
    assert.ok(neutral.light[2] > covered.light[2]);
    assert.ok(neutral.lamp[0] > covered.lamp[0]);
  } finally { await context.close(); }
}
