import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { devices } from "playwright";

export async function testWashi(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    await page.goto(url + "?vue=jour");
    await page.waitForFunction(() => window.__carnet?.decor && navigator.serviceWorker.controller);
    const day = page.locator(".cn-day.is-big");
    const tape = day.locator(".cn-washi");
    const key = await day.getAttribute("data-block");
    const open = async () => {
      if (await page.locator("#cn-tray").isHidden()) await page.click("#cn-stickers");
      await page.getByRole("tab", { name: "Washi" }).click();
    };
    await open();
    const samples = page.locator(".cn-tray-grid [data-washi]");
    assert.equal(await samples.count(), 10);
    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    assert.deepEqual(await page.evaluate(async () => (await window.axe.run("#cn-tray", {
      runOnly: ["wcag2a", "wcag2aa", "best-practice"],
    })).violations.map(v => v.id)), []);
    const vichy = page.getByRole("button", { name: "Poser un washi vichy" });
    await vichy.click();
    assert.equal(await page.locator("#cn-tray").isHidden(), true);
    await page.keyboard.press("Escape");
    assert.equal(await vichy.evaluate(el => el === document.activeElement), true);
    assert.equal(await tape.count(), 0);

    await vichy.click();
    const { x, y } = await day.boundingBox();
    await page.mouse.move(x + 185, y + 28);
    await page.mouse.down();
    await page.mouse.move(x + 305, y + 35, { steps: 6 });
    await page.locator(".cn-washi-preview").waitFor();
    await page.mouse.up();
    await tape.waitFor();
    const item = () => page.evaluate(key => window.__carnet.decor.items(key).find(i => i.type === "washi"), key);
    const first = await item();
    assert.equal(first.pattern, "vichy");
    assert.equal(first.rot, 0);
    assert.ok(first.length > 120 && first.length < 121);
    const edge = await tape.locator("svg > path").first().getAttribute("d");
    assert.equal(await tape.locator("svg").evaluate(el => getComputedStyle(el).animationName), "none");
    await tape.press("ArrowRight");
    await tape.press("]");
    assert.equal((await item()).anchor.x, first.anchor.x + 4);
    assert.equal((await item()).rot, 15);
    assert.equal(await tape.locator("svg > path").first().getAttribute("d"), edge);

    await page.evaluate(() => window.__carnet.store.flush());
    await context.setOffline(true);
    await page.reload();
    await tape.waitFor();
    assert.equal(await tape.locator("svg > path").first().getAttribute("d"), edge);
    await tape.press("Delete");
    await tape.waitFor({ state: "detached" });
    await page.locator("#cn-toast").getByRole("button", { name: "Annuler" }).click();
    await tape.waitFor();
    assert.equal((await item()).id, first.id);

    await open();
    await page.getByRole("button", { name: "Poser un washi pois" }).press("Enter");
    const keyboardTape = day.getByRole("button", { name: /^Washi pois/ });
    await keyboardTape.waitFor();
    assert.equal(await keyboardTape.evaluate(el => Math.round(el.getBoundingClientRect().width)), 160);
    await page.locator("#cn-toast").getByRole("button", { name: "Annuler" }).click();
    await keyboardTape.waitFor({ state: "detached" });

    await page.click("button[data-view=week]");
    const origin = page.locator(`[data-block="${key}"]`);
    const adjacent = origin.locator("xpath=following-sibling::*[@data-block][1] | preceding-sibling::*[@data-block][1]").first();
    await origin.scrollIntoViewIfNeeded();
    await adjacent.scrollIntoViewIfNeeded();
    const from = await origin.locator(".cn-washi").boundingBox();
    const to = await adjacent.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 32, { steps: 6 });
    await page.mouse.up();
    const moved = adjacent.locator(".cn-washi");
    await moved.waitFor();
    assert.equal(await origin.locator(".cn-washi").count(), 0);
    assert.equal(await moved.locator("svg > path").first().getAttribute("d"), edge);
  } finally { await context.close(); }

  const mobile = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await mobile.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    const page = await mobile.newPage();
    await page.goto(url + "?vue=jour");
    await page.tap("#cn-more-open");
    await page.tap('#cn-more [data-proxy="cn-stickers"]');
    await page.getByRole("tab", { name: "Washi" }).tap();
    await page.getByRole("button", { name: "Poser un washi kraft" }).tap();
    const day = page.locator(".cn-day.is-big");
    const { x, y } = await day.boundingBox();
    const cdp = await mobile.newCDPSession(page);
    for (const [type, touchPoints] of [
      ["touchStart", [{ x: x + 24, y: y + 35 }]],
      ["touchMove", [{ x: x + 104, y: y + 116 }]],
      ["touchEnd", []],
    ]) await cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    const tape = day.getByRole("button", { name: /^Washi kraft/ });
    await tape.waitFor();
    const key = await day.getAttribute("data-block");
    const item = await page.evaluate(key => window.__carnet.decor.items(key).find(i => i.type === "washi"), key);
    assert.equal(item.rot, 45);
    assert.equal(await page.locator("#cn-tray").isHidden(), true);
    assert.equal(await page.locator(".cn-washi-preview").count(), 0);
    await page.tap("#cn-more-open");
    await page.tap('#cn-more [data-proxy="cn-stickers"]');
    await page.getByRole("button", { name: "Poser un washi rayures" }).tap();
    await day.tap({ position: { x: 180, y: 120 } });
    const tapped = day.getByRole("button", { name: /^Washi rayures/ });
    await tapped.waitFor();
    assert.equal(await tapped.evaluate(el => Math.round(el.getBoundingClientRect().width)), 160);
  } finally { await mobile.close(); }
}
