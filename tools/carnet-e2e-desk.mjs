import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { devices } from "playwright";

export async function testQuietDesk(browser, url) {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  try {
    const page = await desktop.newPage();
    await page.goto(url + "?vue=jour");
    await page.waitForFunction(() => window.__carnet?.core);
    const menu = page.locator("#cn-page-menu summary");
    const exit = page.getByRole("button", { name: "Quitter le bureau dégagé" });
    const input = page.locator("#spread .cn-form input").first();
    await menu.click();
    await page.getByRole("button", { name: "Bureau dégagé", exact: true }).click();
    await exit.waitFor();
    assert.equal(await page.locator("#cn-month-tabs").isHidden(), true);
    assert.equal(await page.locator(".cn-bar").isHidden(), true);
    assert.equal(await input.evaluate(el => el === document.activeElement), true);
    await input.fill("- Une ligne écrite au bureau dégagé");
    await input.press("Enter");
    await page.getByText("Une ligne écrite au bureau dégagé", { exact: true }).waitFor();

    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    assert.deepEqual(await page.evaluate(async () => (await window.axe.run("#cn-desk-exit", {
      runOnly: ["wcag2a", "wcag2aa", "best-practice"],
    })).violations.map(v => v.id)), []);
    await input.press("Escape");
    await menu.waitFor();
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.equal(await page.locator("#cn-month-tabs").isVisible(), true);
    await input.press("Alt+Shift+J");
    await exit.waitFor();
    assert.equal(await input.evaluate(el => el === document.activeElement), true);
    await exit.click();
    await menu.waitFor();
    assert.equal(await input.evaluate(el => el === document.activeElement), true);
  } finally { await desktop.close(); }

  const mobile = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await mobile.addInitScript(() => Object.defineProperty(Document.prototype, "fullscreenEnabled", { value: false }));
    const page = await mobile.newPage();
    await page.goto(url + "?vue=jour");
    await page.waitForFunction(() => window.__carnet?.core);
    await page.locator("#cn-page-menu summary").tap();
    await page.getByRole("button", { name: "Bureau dégagé", exact: true }).tap();
    const exit = page.getByRole("button", { name: "Quitter le bureau dégagé" });
    await exit.waitFor();
    assert.equal(await page.locator("#cn-tab").isHidden(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await exit.tap();
    assert.equal(await page.locator("#cn-tab").isVisible(), true);
  } finally { await mobile.close(); }
}
