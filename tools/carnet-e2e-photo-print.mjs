import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { devices } from "playwright";

const DAY = "2026-02-04";

function withExif(jpeg, date) {
  // APP1 minimal : l'IFD principal pointe sur DateTimeOriginal dans l'IFD EXIF.
  const exif = Buffer.alloc(70);
  exif.write("Exif\0\0II", 0);
  exif.writeUInt16LE(42, 8);
  exif.writeUInt32LE(8, 10);
  exif.writeUInt16LE(1, 14);
  exif.writeUInt16LE(0x8769, 16);
  exif.writeUInt16LE(4, 18);
  exif.writeUInt32LE(1, 20);
  exif.writeUInt32LE(26, 24);
  exif.writeUInt16LE(1, 32);
  exif.writeUInt16LE(0x9003, 34);
  exif.writeUInt16LE(2, 36);
  exif.writeUInt32LE(20, 38);
  exif.writeUInt32LE(44, 42);
  exif.write(date, 50, "ascii");
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif, jpeg.subarray(2)]);
}

export async function uploadPrints(page) {
  const sources = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 180;
    c.height = 120;
    const g = c.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, 120);
    sky.addColorStop(0, "#446b87");
    sky.addColorStop(.64, "#e2b9a2");
    sky.addColorStop(1, "#ad7b66");
    g.fillStyle = sky;
    g.fillRect(0, 0, 180, 120);
    g.fillStyle = "#e9c790";
    g.beginPath();
    g.arc(117, 42, 16, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = "#415853";
    g.beginPath();
    g.moveTo(0, 107);
    g.lineTo(55, 51);
    g.lineTo(108, 91);
    g.lineTo(155, 72);
    g.lineTo(180, 96);
    g.lineTo(180, 120);
    g.lineTo(0, 120);
    g.fill();
    return [c.toDataURL("image/jpeg"), c.toDataURL("image/png")].map(s => s.split(",")[1]);
  });
  const jpeg = withExif(Buffer.from(sources[0], "base64"), "2026:02:04 12:00:00");
  await page.evaluate(({ jpeg, png }) => {
    const files = new DataTransfer();
    const modified = new Date(2026, 1, 4, 12).getTime();
    const bytes = (base64) => Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    files.items.add(new File([bytes(jpeg)], "prise.jpg", { type: "image/jpeg", lastModified: 1 }));
    files.items.add(new File([bytes(png)], "approximation.png", { type: "image/png", lastModified: modified }));
    const input = document.getElementById("cn-photo-file");
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, { jpeg: jpeg.toString("base64"), png: sources[1] });
}

export async function testPhotoPrint(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    await page.goto(`${url}?vue=jour&date=${DAY}`);
    await page.waitForFunction(() => window.__carnet?.decor && navigator.serviceWorker.controller);
    await uploadPrints(page);
    const exact = page.getByRole("button", { name: /Prise de vue le 04.02.2026/ });
    const approximate = page.getByRole("button", { name: /Date approximative, 04.02.2026, d’après le fichier/ });
    await exact.locator("img[src]").waitFor();
    await approximate.locator("img[src]").waitFor();
    assert.equal(await exact.locator("time").getAttribute("datetime"), DAY);
    assert.equal(await approximate.locator("time").textContent(), "≈ 04.02.2026");
    assert.equal(await exact.getAttribute("data-mount"), "coins");
    await exact.press("Enter");
    const group = page.getByRole("group", { name: "Fixation du tirage" });
    const corners = group.getByRole("button", { name: "Coins" });
    assert.equal(await corners.evaluate(el => el === document.activeElement), true);
    await corners.press("Tab");
    const washi = group.getByRole("button", { name: "Washi" });
    assert.equal(await washi.evaluate(el => el === document.activeElement), true);
    await washi.press("Enter");
    assert.equal(await washi.getAttribute("aria-pressed"), "true");
    assert.equal(await exact.getAttribute("data-mount"), "washi");
    await page.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run(".cn-sticker-tools", {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), []);
    }
    await washi.press("Escape");
    await page.locator('.cn-photo[data-mount="washi"]:focus').waitFor();
    assert.equal(await exact.evaluate(el => el === document.activeElement), true);
    await page.evaluate(() => window.__carnet.store.flushPages());
    await context.setOffline(true);
    await page.reload();
    await exact.locator("img[src]").waitFor();
    assert.equal(await exact.getAttribute("data-mount"), "washi");

    await page.locator("button[data-view=week]").first().click();
    const before = page.locator(`[data-block="day:${DAY}"]`);
    const adjacent = before.locator("xpath=following-sibling::*[@data-block][1]");
    await before.scrollIntoViewIfNeeded();
    await adjacent.scrollIntoViewIfNeeded();
    const point = await exact.evaluate(el => {
      const r = el.getBoundingClientRect();
      for (let y = r.top + 6; y < r.bottom - 6; y += 6)
        for (let x = r.left + 6; x < r.right - 6; x += 6)
          if (document.elementFromPoint(x, y)?.closest(".cn-photo") === el) return { x, y };
      return null;
    });
    assert.ok(point, "un point visible du tirage peut être saisi");
    const target = await adjacent.boundingBox();
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(target.x + 185, target.y + 52, { steps: 6 });
    await page.mouse.up();
    const moved = adjacent.getByRole("button", { name: /Prise de vue le 04.02.2026/ });
    await moved.locator("img[src]").waitFor();
    assert.equal(await moved.getAttribute("data-mount"), "washi");
    assert.equal(await before.getByRole("button", { name: /Prise de vue le 04.02.2026/ }).count(), 0);
    await moved.press("Enter");
    await corners.click();
    assert.equal(await moved.getAttribute("data-mount"), "coins");
  } finally { await context.close(); }

  const mobile = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    await mobile.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
    const page = await mobile.newPage();
    await page.goto(`${url}?vue=jour&date=${DAY}`);
    await page.waitForFunction(() => window.__carnet?.decor);
    await uploadPrints(page);
    const print = page.getByRole("button", { name: /Date approximative, 04.02.2026/ });
    await print.locator("img[src]").waitFor();
    await print.tap();
    const washi = page.getByRole("group", { name: "Fixation du tirage" }).getByRole("button", { name: "Washi" });
    await washi.tap();
    assert.equal(await print.getAttribute("data-mount"), "washi");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } finally { await mobile.close(); }
}
