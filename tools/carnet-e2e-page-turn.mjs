import assert from "node:assert/strict";
import { chromium, devices } from "playwright";

const week = "2032-05-04";
async function openWeek(page, url) {
  await page.goto(`${url}?date=${week}`);
  await page.waitForFunction(() => window.__carnet?.presse);
}
const current = (page, date) => page.waitForFunction(value => window.__carnet.ctx.cur === value, date);
const sheet = page => page.locator(".cn-turn");
const finished = page => sheet(page).waitFor({ state: "detached" });

export async function testPageTurn(browser, url) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: "no-preference" });
  try {
    const page = await c.newPage();
    await openWeek(page, url);
    const before = await page.evaluate(() => {
      const spread = document.querySelector("#spread");
      window.pageSwaps = [];
      new MutationObserver(() => {
        const paper = document.querySelector(".cn-turn-paper");
        const mask = document.querySelector(".cn-turn-mask");
        window.pageSwaps.push([spread.dataset.page, spread.inert, paper?.style.transform, mask && getComputedStyle(mask).opacity]);
      }).observe(spread, { attributes: true, attributeFilter: ["data-page"] });
      document.querySelector("#next").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      return [window.__carnet.ctx.cur, spread.inert, document.querySelector(".cn-turn-paper").style.transform];
    });
    assert.deepEqual(before, [week, true, "rotateY(0deg)"]);
    await current(page, "2032-05-11");
    await finished(page);
    const [change] = await page.evaluate(() => window.pageSwaps);
    assert.deepEqual(change, ["week:2032-05-10", true, "rotateY(-90deg)", "1"]);
    assert.equal(await page.locator("#spread").evaluate(el => el.inert), false);

    await page.locator("#next").dblclick();
    await current(page, "2032-05-25");
    await finished(page);
    await page.locator("#prev").press("Enter");
    await current(page, "2032-05-18");
    assert.equal(await sheet(page).count(), 0, "le feuilletage clavier est immédiat");

    await page.locator('button[data-view="month"]').first().click();
    await page.waitForFunction(() => window.__carnet.ctx.view === "month");
    await page.waitForFunction(() => document.getAnimations().some(animation =>
      animation instanceof CSSAnimation && /-ua-view-transition-fade/.test(animation.animationName)
      && animation.effect.getTiming().duration === 240));
    assert.equal(await sheet(page).count(), 0, "le changement de vue fond sur place");
    await page.waitForFunction(() => !document.documentElement.classList.contains("cn-view-fade"));

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("#next").click();
    await current(page, "2032-06-01");
    assert.equal(await sheet(page).count(), 0);
    await page.locator('button[data-view="year"]').first().click();
    assert.equal(await page.evaluate(() => window.__carnet.ctx.view), "year");
    assert.equal(await page.locator("html").evaluate(el => el.classList.contains("cn-view-fade")), false);
  } finally { await c.close(); }

  const phone = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "no-preference" });
  try {
    await phone.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    const page = await phone.newPage();
    await openWeek(page, url);
    const cdp = await phone.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y }],
    });
    const block = page.locator(".cn-day[data-day]").first();
    const paper = await block.boundingBox();
    const x = paper.x + paper.width - 45, y = paper.y + 25;
    await touch("touchStart", x, y);
    await touch("touchMove", x - 23, y + 1);
    await touch("touchMove", x - 98, y + 1);
    assert.equal(await sheet(page).count(), 1);
    const transform = await sheet(page).locator(".cn-turn-paper").evaluate(el => el.style.transform);
    assert.match(transform, /^translateX\(-[\d.]+%\) rotateY\(-[\d.]+deg\)$/);
    assert.equal(await page.evaluate(() => window.__carnet.ctx.cur), week);
    await touch("touchMove", x - 210, y + 1);
    await touch("touchEnd");
    await current(page, "2032-05-11");
    await finished(page);

    await touch("touchStart", x, y);
    await touch("touchMove", x - 60, y);
    await sheet(page).waitFor();
    await touch("touchCancel");
    await finished(page);
    assert.equal(await page.evaluate(() => window.__carnet.ctx.cur), "2032-05-11", "le geste annulé rend la feuille");

    const input = block.locator("input");
    await input.scrollIntoViewIfNeeded();
    const box = await input.boundingBox();
    const cursor = { x: box.x + box.width - 20, y: box.y + box.height / 2 };
    await input.evaluate(el => document.addEventListener("pointerdown", ev => {
      window.swipeStartedInInput = ev.target === el;
    }, { capture: true, once: true }));
    await touch("touchStart", cursor.x, cursor.y);
    await touch("touchMove", cursor.x - 115, cursor.y);
    await touch("touchMove", cursor.x - 210, cursor.y);
    await touch("touchEnd");
    assert.equal(await page.evaluate(() => window.swipeStartedInInput), true);
    assert.equal(await sheet(page).count(), 0, "la saisie garde le geste qui commence dans un champ");
    assert.equal(await page.evaluate(() => window.__carnet.ctx.cur), "2032-05-11");

    const after = await block.boundingBox();
    const scrollY = after.y + 25;
    await touch("touchStart", x, scrollY);
    await touch("touchMove", x - 12, scrollY - 64);
    await touch("touchEnd");
    assert.equal(await sheet(page).count(), 0, "le doigt peut défiler dans la page");
    assert.equal(await page.evaluate(() => window.__carnet.ctx.cur), "2032-05-11");
  } finally { await phone.close(); }
}

if (process.argv[1]?.endsWith("/carnet-e2e-page-turn.mjs")) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    await testPageTurn(browser, process.argv[2] ?? "http://127.0.0.1:4317/carnet.html");
    console.log("OK · Tour de page, double clic, fondu, geste au doigt et mouvement réduit.");
  } finally { await browser.close(); }
}
