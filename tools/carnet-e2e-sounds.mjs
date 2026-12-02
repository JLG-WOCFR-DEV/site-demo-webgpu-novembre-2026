import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function testSounds(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await context.addInitScript(() => {
      const probe = window.soundProbe = { opened: 0, closed: 0, durations: [], ended: 0 };
      window.AudioContext = class extends window.AudioContext {
        constructor(options) {
          super({ ...options, sinkId: { type: "none" } });
          probe.opened++;
        }
        createBufferSource() {
          const source = super.createBufferSource();
          const start = source.start.bind(source);
          source.start = (time, offset, duration) => {
            start(time, offset, duration);
            probe.durations.push(duration);
          };
          source.addEventListener("ended", () => probe.ended++);
          return source;
        }
        async close() {
          await super.close();
          probe.closed++;
        }
      };
    });
    const page = await context.newPage();
    const dayURL = url + "?vue=jour&date=2026-03-19";
    await page.goto(dayURL);
    await page.waitForFunction(() => window.__carnet?.presse?.fold && navigator.serviceWorker.controller);
    const settings = p => p.locator("#cn-settings-open").click();
    const sound = p => p.getByRole("button", { name: "Sons du carnet", exact: true });
    const close = () => page.locator("#cn-settings-close").click();
    const probe = () => page.evaluate(() => window.soundProbe);
    const day = expected => page.waitForFunction(expected => window.__carnet?.ctx.cur === expected, expected);
    const cue = async (count, duration) => {
      await page.waitForFunction(count => window.soundProbe.ended >= count, count);
      const { opened, durations } = await probe();
      assert.equal(opened, 1, "un seul contexte audio");
      assert.equal(durations.length, count);
      assert.equal(durations.at(-1), duration);
    };

    await settings(page);
    assert.equal(await sound(page).getAttribute("aria-pressed"), "false");
    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run("#cn-set-device", {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), []);
    }
    await close();
    await page.locator("#prev").click();
    await day("2026-03-18");
    assert.equal((await probe()).opened, 0);

    await settings(page);
    await sound(page).press("Space");
    assert.equal(await sound(page).getAttribute("aria-pressed"), "true");
    await close();
    const edge = page.locator(".cn-edge-after button");
    const sweep = async distance => {
      const r = await edge.boundingBox();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - distance, y, { steps: 6 });
      await page.mouse.up();
    };
    await sweep(30);
    await page.waitForFunction(() => window.__carnet.presse.engine.stats().fold === 0);
    assert.equal((await probe()).opened, 0, "un glissé annulé ne déclenche aucun son");
    await sweep(310);
    await day("2026-03-19");
    await cue(1, 0.19);
    await page.locator(".cn-turn").waitFor({ state: "detached" });

    const input = page.locator("#spread .cn-day.is-big .cn-form input");
    await input.fill(". Entendre le trait de crayon");
    await input.press("Enter");
    const check = page.locator(".cn-row").filter({ hasText: "Entendre le trait de crayon" }).locator("[data-act=cycle]");
    await check.press("Enter");
    await cue(2, 0.055);
    await check.press("Enter");
    await check.press("Enter");
    assert.equal((await probe()).durations.length, 2, "annuler ou rouvrir est silencieux");

    await page.locator("#cn-stickers").click();
    await page.getByRole("tab", { name: "Tampons" }).click();
    const stamp = page.getByRole("button", { name: "Poser le tampon « Dateur »" });
    await stamp.click();
    await page.keyboard.press("Escape");
    assert.equal((await probe()).durations.length, 2);
    await stamp.press("Enter");
    await page.locator(".cn-day.is-big .cn-stamp").waitFor();
    await cue(3, 0.105);

    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.__carnet?.core);
    assert.equal((await probe()).opened, 0, "l'ouverture du carnet reste silencieuse après activation");
    await settings(page);
    assert.equal(await sound(page).getAttribute("aria-pressed"), "true");
    await close();
    await page.locator("#next").click();
    await cue(1, 0.19);

    const other = await context.newPage();
    await other.goto(dayURL);
    await other.waitForFunction(() => window.__carnet?.core);
    await settings(other);
    await sound(other).click();
    await page.waitForFunction(() => window.soundProbe.closed === 1);
    await other.close();
    await page.locator("#prev").click();
    assert.equal((await probe()).durations.length, 1);
    await settings(page);
    assert.equal(await sound(page).getAttribute("aria-pressed"), "false");
  } finally { await context.close(); }
}
