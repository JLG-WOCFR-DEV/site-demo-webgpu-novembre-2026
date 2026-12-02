import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { chromium, devices } from "playwright";
import { preview } from "vite";

const month = "2031-03";
const where = day => `${month}-${String(day).padStart(2, "0")}`;
const photos = 50;
const entries = 300;
const site = await preview({ configFile: false, preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
const base = `http://127.0.0.1:${site.httpServer.address().port}/carnet.html`;
const url = (view, day = 1) => `${base}?vue=${view}&date=${where(day)}`;
let browser;
try {
  browser = await chromium.launch({
    channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  const context = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  await context.addInitScript(() => {
    const active = new Map(), create = URL.createObjectURL, revoke = URL.revokeObjectURL;
    let peak = 0, created = 0, released = 0, bytes = 0, peakFileBytes = 0;
    URL.createObjectURL = function (file) {
      const url = create.call(this, file);
      if (file instanceof File && /^[a-f0-9]{64}$/.test(file.name)) {
        active.set(url, file.size);
        created++;
        bytes += file.size;
        peak = Math.max(peak, active.size);
        peakFileBytes = Math.max(peakFileBytes, bytes);
      }
      return url;
    };
    URL.revokeObjectURL = function (url) {
      if (active.has(url)) {
        bytes -= active.get(url);
        active.delete(url);
        released++;
      }
      revoke.call(this, url);
    };
    window.photoUrls = () => ({ active: active.size, peak, created, released, peakFileBytes });
  });
  const page = await context.newPage();
  await page.goto(url("jour"));
  await page.waitForFunction(() => window.__carnet?.decor && navigator.serviceWorker.controller);
  await page.click("#cn-reset");
  await page.locator("#cn-toast", { hasText: "Carnet vidé. Page blanche." }).waitFor();
  const fixture = await seed(page);

  // Même document pour vérifier la fin de vie des URL. Les déplacements passent par la navigation.
  await context.setOffline(true);
  await page.reload();
  const images = page.locator(".cn-photo img");
  await waitForPhotos(page, 3);
  assert.equal(await images.evaluateAll(nodes => new Set(nodes.map(img => img.src)).size), 2);
  const pictureBlock = page.locator('.cn-row[data-block-type="image"] .cn-block-detail img[src]');
  await pictureBlock.waitFor();
  const blockUrl = await pictureBlock.getAttribute("src");
  assert.ok(await images.evaluateAll((nodes, source) => nodes.some(img => img.src === source), blockUrl));
  assert.equal(await page.evaluate(() => window.photoUrls().active), 2);
  const ink = ".cn-ink path[data-id]";
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "pjournal") throw new DOMException("Quota simulé", "QuotaExceededError");
      return add.apply(this, args);
    };
    window.restorePageWrites = () => { IDBObjectStore.prototype.add = add; };
  });
  await drawStroke(context, page);
  await page.locator(ink).waitFor({ state: "attached" });
  const retry = page.locator("#cn-save").getByRole("button", { name: "Réessayer" });
  await retry.waitFor();
  await page.evaluate(async () => {
    const { core, store } = window.__carnet;
    const note = core.all().find(entry => entry.text === "Note de référence 2");
    core.setText(note.id, `${note.text} · confirmée pendant l’échec du trait`);
    store.commit();
    await store.flush();
  });
  assert.equal(await retry.count(), 1);
  await page.evaluate(() => window.restorePageWrites());
  await retry.click();
  await page.waitForFunction(() => window.__carnet.store.state === "saved");
  assert.equal(await page.locator(ink).count(), 1);
  let peakOpenedPages = 0;
  for (let day = 2; day <= 25; day++) {
    await page.click("#next");
    await page.waitForFunction(date => window.__carnet.ctx.cur === date, where(day));
    await waitForPhotos(page, 2);
    assert.equal(await page.evaluate(() => window.photoUrls().active), 2);
    await page.waitForFunction(() => window.__carnet.pageCacheSize <= 16);
    peakOpenedPages = Math.max(peakOpenedPages, await page.evaluate(() => window.__carnet.pageCacheSize));
  }
  assert.equal(await page.evaluate(() => window.__carnet.decor.undo()), true);
  await page.click("#prev");
  await waitForPhotos(page, 2);
  // Aller-retour dans la même tâche pendant que les fichiers du jour sont encore en lecture.
  await page.evaluate(() => {
    const next = document.querySelector("#next"), previous = document.querySelector("#prev");
    next.click();
    previous.click();
  });
  await waitForPhotos(page, 2);
  await page.locator('button[data-view="month"]').filter({ visible: true }).first().click();
  await page.waitForFunction(() => window.__carnet.ctx.view === "month" && window.photoUrls().active === 0);
  await page.locator(`.cn-cal [data-open="${where(1)}"]`).click();
  await waitForPhotos(page, 3);
  assert.equal(await page.locator(ink).count(), 0, "Annuler a relu et modifié la page évincée");
  await page.evaluate(() => window.__carnet.store.flushPages());
  await page.locator('button[data-view="month"]').filter({ visible: true }).first().click();
  await page.waitForFunction(() => window.__carnet.ctx.view === "month" && window.photoUrls().active === 0);
  const navigation = await page.evaluate(() => window.photoUrls());
  assert.equal(navigation.created, navigation.released);
  assert.ok(navigation.created >= photos);
  assert.ok(navigation.peak <= 2, `Pointe de ${navigation.peak} URL pour deux photos par jour`);

  await page.locator('.cn-cal [data-cal-view="grille"]').tap();
  await page.evaluate(() => window.__carnet.store.flush());
  const openMonthMs = [];
  for (let i = 0; i < 5; i++) {
    await page.goto(url("mois"), { waitUntil: "commit" });
    await page.waitForFunction(() => window.__carnet?.ctx.view === "month" &&
      document.querySelectorAll(".cn-cal-grid [data-in-month]").length === 31 &&
      document.querySelector(".cn-cal")?.textContent.includes("Note de référence"));
    openMonthMs.push(await page.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round(performance.now() * 10) / 10)));
    })));
  }
  const cached = () => page.evaluate(() => window.__carnet.pageCacheSize);
  const atOpen = await cached();
  const savedPages = await page.evaluate(async () => (await window.__carnet.store.pageKeys()).length);
  assert.equal(savedPages, 25);
  assert.ok(atOpen <= 3);
  await page.waitForFunction(expected => window.__carnetMedia?.files === expected, photos);
  const afterSweep = await cached();
  assert.equal(afterSweep, atOpen);
  assert.equal(await page.evaluate(() => window.__carnetMedia.missing.length), 0);
  await page.evaluate(async () => {
    await navigator.locks.request("carnet:versions", () => {});
    await window.__carnet.autoVersion();
  });
  const afterVersion = await cached();
  assert.equal(afterVersion, atOpen);

  await page.tap("#cn-more-open");
  await page.tap('#cn-more [data-proxy="cn-settings-open"]');
  await page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { value: () => false });
    window.print = () => { window.didPrint = true; };
  });
  const [backup] = await Promise.all([page.waitForEvent("download"), page.click("#cn-backup")]);
  const zip = (await readFile(await backup.path())).toString("latin1");
  assert.equal(new Set(zip.match(/pages\/day%3A2031-03-\d{2}\.yrs/g)).size, savedPages);
  assert.equal(new Set(zip.match(/media\/[a-f0-9]{64}/g)).size, photos);
  const afterExport = await cached();
  assert.equal(afterExport, atOpen);

  await page.fill("#cn-print-period", month);
  await page.click("#cn-print-month");
  await page.waitForFunction(() => window.didPrint);
  assert.equal(await page.locator('.cn-print-month img[src^="data:"]').count(), savedPages);
  assert.equal(await page.locator('.cn-print-month img[src^="blob:"]').evaluate(img => img.naturalWidth), 1600);
  assert.equal(await page.evaluate(() => window.photoUrls().active), 1);
  const afterPrint = await cached();
  assert.equal(afterPrint, atOpen);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.waitForFunction(() => !document.querySelector(".cn-print-month") && window.photoUrls().active === 0);

  await checkMediaIntegrity(page, await backup.path());
  await checkRecovery(browser, context, page);
  const report = {
    format: "carnet-photos/3",
    at: new Date().toISOString(),
    environment: { browser: browser.version(), host: process.platform, arch: process.arch, profile: "Pixel 7 simulé", headless: true, offline: true },
    fixture: { month, entries, photos, prints: photos + 1, dimensions: [1600, 1067], encodedBytes: fixture.bytes },
    navigation: { ...navigation, peakOpenedPages },
    pageCache: { savedPages, atOpen, afterSweep, afterVersion, afterExport, afterPrint },
    openMonthMs,
  };
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(report, null, 2) + "\n");
  console.log(`OK · ${photos} photos, ${navigation.peak} URL en navigation, ${peakOpenedPages} pages au maximum, annulation après éviction, ${atOpen}/${savedPages} pages à l’ouverture du mois.`);
} finally {
  await browser?.close();
  await site.close();
}

async function checkMediaIntegrity(page, completeArchive) {
  await page.goto(url("jour"));
  await waitForPhotos(page, 3);
  const { damaged, absent, lastExport } = await page.evaluate(async () => {
    const [damaged, absent] = [...new Set([...document.querySelectorAll(".cn-photo")].map(node => node.dataset.sha))];
    const root = await navigator.storage.getDirectory();
    const media = await root.getDirectoryHandle("media");
    const host = await media.getFileHandle(damaged);
    const bytes = new Uint8Array(await (await host.getFile()).arrayBuffer());
    bytes.fill(0);
    const sink = await host.createWritable();
    await sink.write(bytes);
    await sink.close();
    await media.removeEntry(absent);
    return { damaged, absent, lastExport: localStorage.getItem("carnet.export") };
  });
  await page.reload();
  const availablePhoto = sha => page.locator(`.cn-photo[data-sha="${sha}"] img[src]`);
  const shown = availablePhoto(damaged).first();
  await shown.waitFor({ state: "attached" });
  const oldUrl = await shown.getAttribute("src");
  await page.evaluate(async () => {
    Object.defineProperty(navigator, "canShare", { value: () => false });
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("copie-automatique", { create: true });
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    const name = `carnet-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.carnet`;
    const sink = await (await dir.getFileHandle(name, { create: true })).createWritable();
    await sink.write("Copie précédente");
    await sink.close();
    window.automaticCopy = async () => (await (await dir.getFileHandle(name)).getFile()).text();
    window.showDirectoryPicker = async () => dir;
  });
  await page.tap("#cn-more-open");
  await page.tap('#cn-more [data-proxy="cn-settings-open"]');
  const [backup] = await Promise.all([page.waitForEvent("download"), page.click("#cn-backup")]);
  const warning = "2 photos manquantes dans cette copie.";
  await page.locator("#cn-toast", { hasText: warning }).waitFor();
  const file = await backup.path();
  const bytes = await readFile(file);
  assert.match(bytes.toString("utf8"), /"missingMedia": 2/);
  assert.ok(!bytes.includes(Buffer.from(`media/${damaged}`)) && !bytes.includes(Buffer.from(`media/${absent}`)));
  assert.equal(await page.evaluate(() => localStorage.getItem("carnet.export")), lastExport);

  await page.click("#cn-versions");
  await page.getByRole("button", { name: /Choisir un dossier de sauvegarde automatique/ }).click();
  await page.locator("#cn-toast", { hasText: /Copie automatique reportée/ }).waitFor();
  assert.equal(await page.evaluate(() => window.automaticCopy()), "Copie précédente");
  await page.click("#cn-versions");
  await page.getByText("Copie automatique reportée. 2 photos indisponibles sur cet appareil.").waitFor();
  await page.keyboard.press("Escape");

  await page.locator("#cn-restore-file").setInputFiles(file);
  await page.locator("#cn-toast", { hasText: /importée/ }).filter({ hasText: warning }).waitFor();
  await page.locator("#cn-restore-file").setInputFiles(completeArchive);
  await page.waitForFunction(({ damaged, oldUrl }) => {
    const img = document.querySelector(`.cn-photo[data-sha="${damaged}"] img`);
    return img?.complete && img.naturalWidth === 1600 && img.src !== oldUrl;
  }, { damaged, oldUrl });
  await availablePhoto(absent).first().waitFor({ state: "attached" });
  await waitForPhotos(page, 3);
  await page.evaluate(async () => {
    await navigator.locks.request("carnet:versions", () => {});
    await window.__carnet.autoVersion();
  });
  assert.ok(await page.evaluate(async () => (await window.automaticCopy()).startsWith("PK")));
  console.log("OK · copie partielle signalée, copie automatique conservée, photos restaurées à la bonne empreinte.");
}

async function checkRecovery(browser, context, page) {
  const date = where(26), destination = url("jour", 26), note = "Une note récupérée après un échec d’écriture";
  await page.goto(destination);
  await page.waitForFunction(day => window.__carnet?.ctx.cur === day, date);
  await page.evaluate(async ({ date, note }) => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (["journal", "pjournal"].includes(this.name)) throw new DOMException("Quota simulé", "QuotaExceededError");
      return add.apply(this, args);
    };
    Object.defineProperty(navigator, "canShare", { value: () => false });
    const { core, store } = window.__carnet;
    core.add({ scope: "day", day: date }, { kind: "note", text: note });
    store.commit();
    // Une photo qui n’existe dans aucune autre page ni dans le contexte de restauration.
    const canvas = new OffscreenCanvas(96, 64);
    const g = canvas.getContext("2d");
    g.fillStyle = "#385853";
    g.fillRect(0, 0, 96, 64);
    const file = new File([await canvas.convertToBlob()], "secours.png", {
      type: "image/png", lastModified: new Date(date + "T12:00:00").getTime(),
    });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const input = document.querySelector("#cn-photo-file");
    input.files = transfer.files;
    input.dispatchEvent(new Event("change"));
  }, { date, note });
  const photo = `[data-block="day:${date}"] .cn-photo img[src]`;
  await page.locator(photo).waitFor();
  await drawStroke(context, page);
  const ink = `[data-block="day:${date}"] .cn-ink path[data-id]`;
  await page.locator(ink).waitFor({ state: "attached" });
  await page.tap("#cn-more-open");
  await page.tap('#cn-more [data-proxy="cn-settings-open"]');
  const [backup] = await Promise.all([page.waitForEvent("download"), page.click("#cn-backup")]);
  assert.equal(await page.evaluate(async key => {
    const { store } = window.__carnet;
    return store.state === "error" && store.hasPendingPage(key) && !(await store.pageKeys()).includes(key);
  }, "day:" + date), true, "la copie réussit pendant que les écritures échouent encore");

  const restored = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const fresh = await restored.newPage();
    await fresh.goto(destination);
    await fresh.waitForFunction(() => window.__carnet?.decor);
    await fresh.click("#cn-reset");
    await fresh.locator("#cn-toast", { hasText: "Carnet vidé. Page blanche." }).waitFor();
    const local = "Note du carnet de destination";
    await fresh.evaluate(async ({ date, local }) => {
      const { core, store } = window.__carnet;
      core.add({ scope: "day", day: date }, { text: local });
      store.commit();
      await store.flush();
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (...args) {
        const request = add.apply(this, args);
        if (this.name === "pjournal" && args[0].doc === "day:" + date)
          throw new DOMException("Quota simulé pendant l’import", "QuotaExceededError");
        return request;
      };
    }, { date, local });
    const file = await backup.path();
    await fresh.locator("#cn-restore-file").setInputFiles(file);
    await fresh.locator("#cn-toast", { hasText: "Quota simulé pendant l’import" }).waitFor();
    const unchanged = async () => {
      assert.deepEqual(await fresh.evaluate(() => window.__carnet.core.all().map(entry => entry.text)), [local]);
      assert.deepEqual(await fresh.evaluate(() => window.__carnet.store.pageKeys()), []);
    };
    await unchanged();
    await fresh.reload();
    await fresh.waitForFunction(() => window.__carnet?.decor);
    await unchanged();
    await fresh.locator("#cn-restore-file").setInputFiles(file);
    await fresh.waitForFunction(text => window.__carnet.core.all().some(entry => entry.text === text), note);
    assert.ok(await fresh.evaluate(text => window.__carnet.core.all().some(entry => entry.text === text), local));
    await fresh.locator(ink).waitFor({ state: "attached" });
    assert.equal(await fresh.locator(photo).evaluate(img => img.decode().then(() => img.naturalWidth)), 96);
  } finally { await restored.close(); }
  console.log("OK · export de secours hors ligne, annulation d’un import en panne puis restauration de la note, du trait et de la photo.");
}

async function waitForPhotos(page, count) {
  await page.waitForFunction(expected => {
    const images = [...document.querySelectorAll(".cn-photo img")];
    return images.length === expected && images.every(img => img.complete && img.naturalWidth === 1600);
  }, count);
}

async function drawStroke(context, page) {
  const start = await page.locator("#spread .cn-day[data-block]").first().evaluate(block => {
    block.scrollIntoView({ block: "start" });
    const r = block.getBoundingClientRect();
    for (let y = Math.min(r.bottom - 20, innerHeight - 80); y > r.top + 35; y -= 12) {
      const x = r.left + 18;
      if ([0, 25, 50].every(dx => {
        const el = document.elementFromPoint(x + dx, y);
        return el && block.contains(el) && !el.closest("button, a, input, [role=button], [contenteditable]");
      })) return { x, y };
    }
    return null;
  });
  assert.ok(start, "papier libre pour le stylet");
  const cdp = await context.newCDPSession(page);
  const base = { pointerType: "pen", button: "left", clickCount: 1 };
  await cdp.send("Input.dispatchMouseEvent", { ...base, ...start, type: "mousePressed", buttons: 1, force: 0.6 });
  for (let i = 1; i <= 10; i++) {
    await cdp.send("Input.dispatchMouseEvent", { ...base, x: start.x + 5 * i, y: start.y, type: "mouseMoved", buttons: 1, force: 0.6 });
  }
  await cdp.send("Input.dispatchMouseEvent", { ...base, x: start.x + 50, y: start.y, type: "mouseReleased", buttons: 0 });
  await cdp.detach();
}

function seed(page) {
  return page.evaluate(async ({ month, entries, photos }) => {
    const { core, store, decor } = window.__carnet;
    const day = index => `${month}-${String(index + 1).padStart(2, "0")}`;
    const first = core.add({ scope: "day", day: day(0) }, { kind: "note", text: "Note de référence 1" });
    for (let i = 1; i < entries; i++) {
      core.add({ scope: "day", day: day(i % 30) }, { kind: "note", text: `Note de référence ${i + 1}` });
    }
    store.commit();
    await store.flush();
    const media = await (await navigator.storage.getDirectory()).getDirectoryHandle("media", { create: true });
    const canvas = new OffscreenCanvas(1600, 1067);
    const g = canvas.getContext("2d");
    let bytes = 0;
    for (let i = 0; i < photos; i++) {
      const gradient = g.createLinearGradient(0, 0, 1600, 1067);
      gradient.addColorStop(0, `hsl(${i * 7} 55% 40%)`);
      gradient.addColorStop(1, "#e5d8a4");
      g.fillStyle = gradient;
      g.fillRect(0, 0, 1600, 1067);
      g.fillStyle = "#fff";
      g.font = "120px sans-serif";
      g.fillText(String(i + 1), 180, 680);
      const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.84 });
      const raw = await blob.arrayBuffer();
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
      const sha = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
      const file = await media.getFileHandle(sha, { create: true });
      const sink = await file.createWritable();
      await sink.write(raw);
      await sink.close();
      bytes += raw.byteLength;
      const date = day(Math.floor(i / 2));
      const photo = { ratio: 1600 / 1067, approx: false, day: date };
      await decor.pastePhoto(`day:${date}`, sha, photo);
      if (i === 0) {
        await decor.pastePhoto(`day:${date}`, sha, photo);
        core.setBlockType(first, "image");
        core.setBlockOption(first, "image", sha);
        store.commit();
        await store.flush();
      }
    }
    await store.flushPages();
    return { bytes };
  }, { month, entries, photos });
}
