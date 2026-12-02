import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { devices } from "playwright";

export async function testBook(browser, url) {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    const page = await desktop.newPage();
    await page.goto(url + "?date=2027-01-01");
    await page.waitForFunction(() => window.__carnet?.core);
    const tabs = page.locator("#cn-month-tabs");
    const current = tabs.locator('[aria-current="date"]');
    const before = page.locator(".cn-edge-before button");
    const after = page.locator(".cn-edge-after button");
    const thickness = () => page.locator("#spread").evaluate(el =>
      ["before", "after"].map(side => parseFloat(el.style.getPropertyValue(`--cn-leaves-${side}`))));
    assert.equal(await tabs.getByRole("button").count(), 12);
    assert.equal(await current.getAttribute("data-month-target"), "2026-12");
    const winter = await thickness();
    assert.ok(winter[0] > winter[1]);
    await current.press("Home");
    const january = tabs.getByRole("button", { name: "Ouvrir janvier 2026" });
    assert.equal(await january.evaluate(el => el === document.activeElement), true);
    await january.press("Enter");
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2026-01-01");
    assert.equal(await current.getAttribute("data-month-target"), "2026-01");
    assert.deepEqual(await thickness(), [3, 12]);

    await january.press("ArrowDown");
    const february = tabs.getByRole("button", { name: "Ouvrir février 2026" });
    assert.equal(await february.evaluate(el => el === document.activeElement), true);
    await february.press("Enter");
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2026-02-01");
    assert.equal(await current.getAttribute("data-month-target"), "2026-02");
    const tint = locator => locator.evaluate(el => el.style.getPropertyValue("--tab-tint"));
    assert.notEqual(await tint(january), await tint(february));

    await page.waitForFunction(() => window.__carnet.presse?.fold);
    await page.evaluate(() => {
      const renderer = window.__carnet.presse;
      const paint = renderer.fold;
      window.bookFolds = [];
      renderer.fold = (progress, y) => {
        window.bookFolds.push(progress);
        paint(progress, y);
      };
    });
    const sweep = async (edge, dx) => {
      const r = await edge.boundingBox();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y, { steps: 6 });
      await page.mouse.up();
    };
    await sweep(after, -310);
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2026-03-01");
    const folds = await page.evaluate(() => window.bookFolds);
    assert.ok(folds.some(v => v > 0) && folds.at(-1) === 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await sweep(before, 310);
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2026-02-01");
    assert.equal(await page.evaluate(() => window.bookFolds.length), folds.length);
    await sweep(after, -30);
    assert.equal(await current.getAttribute("data-month-target"), "2026-02", "un glissé court est annulé");
    await after.press("Enter");
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2026-03-01");

    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run({
        include: ["#cn-month-tabs", ".cn-edge-before", ".cn-edge-after"],
      }, { runOnly: ["wcag2a", "wcag2aa", "best-practice"] })).violations.map(v => v.id)), []);
    }
    await page.locator("button[data-view=collections]").first().click();
    assert.equal(await tabs.isHidden(), true);
    assert.equal(await before.isHidden(), true);
  } finally { await desktop.close(); }

  const mobile = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await mobile.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    const page = await mobile.newPage();
    await page.goto(url + "?vue=mois&date=2026-07-01");
    await page.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    const tabs = page.locator("#cn-month-tabs");
    assert.ok(await tabs.evaluate(el => el.scrollWidth > el.clientWidth && el.scrollLeft > 0));
    const september = tabs.getByRole("button", { name: "Ouvrir septembre 2026" });
    await september.tap();
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2026-09-01");
    await mobile.setOffline(true);
    await page.reload();
    await tabs.locator('[aria-current="date"][data-month-target="2026-09"]').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    const r = await page.locator(".cn-edge-after button").boundingBox();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    const cdp = await mobile.newCDPSession(page);
    const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    await touch("touchStart", [{ x, y }]);
    for (const dx of [20, 60, 120, 220]) await touch("touchMove", [{ x: x - dx, y }]);
    await touch("touchEnd", []);
    await page.waitForFunction(() => window.__carnet.ctx.cur === "2026-10-01");
  } finally { await mobile.close(); }
}
