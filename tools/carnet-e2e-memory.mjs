import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { devices } from "playwright";

export async function testMemories(browser, url) {
  const mobile = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const page = await mobile.newPage();
    const day = "2026-02-28";
    await page.goto(`${url}?vue=jour&date=${day}`);
    await page.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await page.evaluate(async () => {
      const { core, store } = window.__carnet;
      const records = [
        ["2025-02-28", "Randonnée sous la pluie"],
        ["2024-02-29", "Premier semis du printemps"],
        ["2023-02-28", "Grand bol de chocolat"],
        ["2022-02-28", "Souvenir de quatre ans"],
      ];
      for (const [day, text] of records) core.add({ scope: "day", day }, { kind: "note", text });
      core.setMood("2024-02-28", 4);
      core.setWeather("2024-02-28", 63, 12, 4, "2026-02-28");
      store.commit();
      await store.flush();
    });
    await page.reload();
    const memory = page.locator(`[data-block="day:${day}"] .cn-memory`);
    const summary = memory.locator("summary");
    await summary.waitFor();
    assert.match(await summary.textContent(), /Ce jour-là.*4 dates/);
    assert.equal(await memory.evaluate(el => el.open), false);
    assert.equal(await memory.locator(".cn-ghost").count(), 0, "la marge fermée ne crée pas les lignes");
    await summary.press("Enter");
    await memory.getByText("Premier semis du printemps").waitFor();
    assert.equal(await memory.locator("[data-memory-day]").count(), 4);
    assert.equal(await memory.getByText("Souvenir de quatre ans").count(), 0);
    const context = memory.locator('[data-memory-day="2024-02-28"]');
    assert.match(await context.textContent(), /Humeur.*Bien/i);
    assert.match(await context.getByRole("img").getAttribute("aria-label"), /pluie.*12.*4/i);

    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run(".cn-memory", {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), []);
    }
    await summary.press("Enter");
    await memory.locator(".cn-ghost").first().waitFor({ state: "detached" });
    assert.equal(await memory.evaluate(el => el.open), false);
    await summary.press("Enter");
    const leap = memory.locator('[data-memory-day="2024-02-29"]');
    await leap.getByRole("button", { name: "Garder" }).tap();
    const copy = page.getByText("Il y a 2 ans : Premier semis du printemps", { exact: true });
    await copy.waitFor();
    assert.equal(await leap.count(), 0);

    const older = memory.locator('[data-memory-day="2023-02-28"]');
    await older.getByRole("button", { name: "Écarter" }).tap();
    assert.equal(await older.count(), 0);
    await page.evaluate(() => window.__carnet.store.flush());
    await mobile.setOffline(true);
    await page.reload();
    assert.equal(await memory.evaluate(el => el.open), false);
    await summary.tap();
    await memory.locator('[data-memory-day="2024-02-28"]').waitFor();
    assert.equal(await memory.locator("[data-memory-day]").count(), 2);
    assert.equal(await copy.count(), 1);
    await page.tap("#cn-tab [data-view=week]");
    await summary.tap();
    await memory.getByRole("button", { name: "Ouvrir le 28 février 2025" }).tap();
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2025-02-28");
    await page.getByText("Randonnée sous la pluie", { exact: true }).waitFor();
  } finally { await mobile.close(); }
}
