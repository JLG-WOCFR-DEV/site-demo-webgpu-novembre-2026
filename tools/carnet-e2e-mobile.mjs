import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, devices } from "playwright";
import { preview } from "vite";
import { zip } from "../src/carnet/backup.ts";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  const origin = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    permissions: ["notifications"],
  });
  const page = await context.newPage();
  await page.goto(origin + "/carnet.html?vue=jour");
  await page.waitForFunction(
    () => window.__carnet?.core && navigator.serviceWorker.controller,
    null,
    { timeout: 90000 },
  );
  await page.locator("#cn-reset").click();
  await page.waitForFunction(() => window.__carnet.core.all().length === 0);
  await page.tap("#cn-more-open");
  await page.tap('#cn-more [data-proxy="cn-settings-open"]');
  await context.setOffline(true);
  const day=await page.evaluate(()=>window.__carnet.ctx.now);
  const ics=["BEGIN:VCALENDAR","VERSION:2.0","BEGIN:VEVENT","UID:agenda-mobile",
    "DTSTART;VALUE=DATE:"+day.replaceAll("-",""),"RRULE:FREQ=WEEKLY;COUNT=3",
    "SUMMARY:Agenda hors ligne","END:VEVENT","END:VCALENDAR"].join("\r\n");
  await page.locator("#cn-ics-file").setInputFiles({name:"agenda.ics",mimeType:"text/calendar",buffer:Buffer.from(ics)});
  await page.waitForFunction(()=>window.__carnet.core.repeats().some(r=>r.text==="Agenda hors ligne"));
  assert.equal(await page.evaluate(()=>window.__carnet.core.all().some(e=>e.text==="Agenda hors ligne")),false);
  await checkImportWrites(page, context, origin);
  await page.evaluate(async () => {
    const { core, store } = window.__carnet;
    const parent = core.createCollection("L’atelier (été)");
    const child = core.createCollection(".Plans du soir");
    core.movePage(child, parent, null);
    const entry = core.add({ scope: "collection:" + child, day: null }, { kind: "note", text: "Revenir à l’atelier" });
    core.formatText(entry, 0, "Revenir à l’atelier".length, "page", parent);
    core.add({ scope: "collection:" + parent, day: null }, { kind: "note", text: "Bienvenue dans l’archive" });
    const task = core.add({ scope: "day", day: "2026-03-19" }, { kind: "task", time: "09:45", text: "Publier le carnet" });
    core.setState(task, "done");
    await store.commit();
    Object.defineProperty(navigator, "canShare", {
      value: () => false,
      configurable: true,
    });
  });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#cn-export-md"),
  ]);
  assert.match(download.suggestedFilename(), /^carnet-pages-.*\.zip$/);
  const archive = await readFile(await download.path());
  assert.ok(archive.includes(Buffer.from("Journal/2026-03-19.md")));
  await checkArchiveRoundTrip(browser, origin, download.suggestedFilename(), archive);
  await page.evaluate(
    () =>
      (window.print = () => {
        window.printed = true;
      }),
  );
  await page.fill("#cn-print-period", "2026-03");
  await page.click("#cn-print-month");
  await page.waitForFunction(() => window.printed);
  assert.match(
    await page.locator(".cn-print-month").textContent(),
    /Mon mois imprimé/,
  );
  await page.emulateMedia({ media: "print" });
  assert.ok(await page.locator(".cn-print-month").isVisible());
  assert.equal((await page.pdf()).subarray(0, 4).toString(), "%PDF");
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.evaluate(() => {
    const { core, ctx, store } = window.__carnet;
    const d = new Date();
    const time = [d.getHours(), d.getMinutes()]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    core.add(
      { scope: "day", day: ctx.now },
      { kind: "task", text: "Rappel P14", time },
    );
    store.commit();
    window.notifications = [];
    ServiceWorkerRegistration.prototype.showNotification = async function (
      _,
      opts,
    ) {
      window.notifications.push(opts);
    };
  });
  await page.click("#cn-reminders");
  await page.waitForFunction(() =>
    window.notifications.some((o) => o.body === "Rappel P14"),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await page.click("#cn-reminders");
  assert.equal(
    await page.evaluate(
      () => window.notifications.filter((o) => o.body === "Rappel P14").length,
    ),
    1,
  );
  await page.evaluate(() => {
    const form = document.createElement("form");
    form.method = "post";
    form.enctype = "multipart/form-data";
    form.action = "./carnet-recevoir";
    for (const [name, value] of [
      ["text", "Partage mobile P14"],
      ["url", "https://example.org/carnet"],
    ]) {
      const input = document.createElement("input");
      input.name = name;
      input.value = value;
      form.append(input);
    }
    const photo = document.createElement("input");
    photo.type = "file";
    photo.name = "photos";
    form.append(photo);
    form.id = "p14-share";
    document.body.append(form);
  });
  await page.locator("#p14-share input[type=file]").setInputFiles({
    name: "carnet.png",
    mimeType: "image/png",
    buffer: await readFile(
      new URL("../dist/carnet/icon-192.png", import.meta.url),
    ),
  });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("p14-test-share-fault") || !new URL(location.href).searchParams.has("partage")) return;
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const request = add.apply(this, args);
      if (this.name === "sync_outbox") throw new DOMException("Quota de partage simulé", "QuotaExceededError");
      return request;
    };
  });
  await page.evaluate(() => sessionStorage.setItem("p14-test-share-fault", "1"));
  await Promise.all([
    page.waitForNavigation(),
    page.evaluate(() => document.querySelector("#p14-share").submit()),
  ]);
  const shared = () =>
    window.__carnet?.core
      .all()
      .some((e) => e.text.includes("Partage mobile P14")) &&
    window.__carnet.core
      .all()
      .some((e) => e.block === "image" && e.text === "Photo");
  await page.locator("#cn-toast", { hasText: "Quota de partage simulé" }).waitFor();
  assert.equal(await page.evaluate(shared), false, "le partage attend sa confirmation");
  assert.equal(await page.evaluate(async () => {
    const id = new URL(location.href).searchParams.get("partage");
    return Boolean(id && await (await caches.open("partages-carnet-v1")).match(new URL("./partages/" + id, location.href)));
  }), true, "le partage reçu reste disponible pour la relance");
  await page.evaluate(() => sessionStorage.removeItem("p14-test-share-fault"));
  await page.reload();
  await page.waitForFunction(shared);
  await page.reload();
  await page.waitForFunction(shared);
  assert.equal(
    await page.evaluate(
      () =>
        window.__carnet.core
          .all()
          .filter((e) => e.text.includes("Partage mobile P14")).length,
    ),
    1,
  );
  assert.ok(
    await page.evaluate(async () => {
      const entries = window.__carnet.core.all();
      const text = entries.find((e) => e.text.includes("Partage mobile P14"));
      if (
        text.place.day !== window.__carnet.ctx.now ||
        !text.text.includes("https://example.org/carnet")
      )
        return false;
      const image = entries.find(
        (e) => e.block === "image" && e.text === "Photo",
      );
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("media");
      return (
        (await (await dir.getFileHandle(image.options.image)).getFile()).size >
        0
      );
    }),
  );
  console.log(
    "ok   mobile hors ligne · import, PDF, rappel, partage texte/lien/photo et rechargement",
  );
  await checkEncryptedBackup(page);
  console.log("ok   coffre hors ligne · secours après échec d’écriture, refus de la mauvaise phrase, restauration et rendu pendant Argon2id");
  await checkSplitImport(page, origin);
} finally {
  await browser?.close();
  await server.close();
}

async function checkArchiveRoundTrip(browser, origin, name, buffer) {
  const context = await browser.newContext(devices["Pixel 7"]);
  try {
    const page = await context.newPage();
    await page.goto(origin + "/carnet.html?vue=jour&date=2026-03-19");
    await page.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.locator("#cn-doc-files").setInputFiles({ name, mimeType: "application/zip", buffer });
    await page.waitForFunction(() => document.querySelector("#cn-import-report").textContent.includes("Plans du soir"));
    const pages = await page.evaluate(() => window.__carnet.core.collections());
    const parent = pages.find(p => p.name === "L’atelier (été)");
    const child = pages.find(p => p.name === ".Plans du soir");
    assert.equal(child.parent, parent.id);
    await page.reload();
    const note = page.locator(".cn-row.kind-note", { hasText: "Mon mois imprimé" });
    const task = page.locator(".cn-row.kind-task.state-done", { hasText: "Publier le carnet" });
    await note.waitFor({ state: "visible" });
    await task.waitFor({ state: "visible" });
    assert.equal(await task.locator(".cn-time").textContent(), "09:45");
    await page.goto(origin + "/carnet.html?page=" + child.id);
    const link = page.locator(".cn-colpage .cn-text a[data-block-page]");
    assert.equal(await link.getAttribute("data-block-page"), parent.id);
    await link.click();
    await page.locator(".cn-colpage .cn-text", { hasText: "Bienvenue dans l’archive" }).waitFor();
    console.log("ok   aller-retour du ZIP hors ligne · journal daté, tâche terminée, sous-page et lien");
  } finally { await context.close(); }
}

async function checkSplitImport(page, origin) {
  const importFile = async (name, body) => {
    await page.locator("#cn-doc-files").setInputFiles({
      name: "Dossier.zip", mimeType: "application/zip",
      buffer: Buffer.from(zip([{ name, data: Buffer.from(body) }])),
    });
    await page.waitForFunction(path => document.querySelector("#cn-import-report").textContent.includes(path + " · 1 ligne"), name);
  };
  const parentPath = "Atelier de reprise.md";
  const childPath = "Atelier de reprise/Lecture du soir.md";
  await importFile(childPath, "[Retour à l’atelier](../Atelier%20de%20reprise.md)");
  assert.match(await page.locator("#cn-import-report").textContent(), /1 lien en attente/);
  await page.reload();
  await page.waitForFunction(() => window.__carnet?.core);
  await importFile(parentPath, "Bienvenue à l’atelier");
  const { child, parent } = await page.evaluate(() => {
    const pages = window.__carnet.core.collections();
    return { child: pages.find(p => p.name === "Lecture du soir"), parent: pages.find(p => p.name === "Atelier de reprise") };
  });
  assert.equal(child.parent, parent.id);
  await page.goto(origin + "/carnet.html?page=" + child.id);
  const link = page.locator(".cn-colpage .cn-text a[data-block-page]");
  assert.equal(await link.getAttribute("data-block-page"), parent.id);
  await link.click();
  await page.locator(".cn-colpage .cn-text", { hasText: "Bienvenue à l’atelier" }).waitFor();
  console.log("ok   dossier hors ligne par lots · parent et lien retrouvés après réouverture");
}

async function checkImportWrites(page, context, origin) {
  const file = {
    name: "Journal.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ entries: [{ date: "2026-03-19", text: "Mon mois imprimé" }] })),
  };
  const imported = tab => tab.evaluate(() => window.__carnet.core.all().filter(e => e.text === "Mon mois imprimé").length);
  const select = tab => tab.locator("#cn-doc-files").setInputFiles(file);
  const report = (tab, text) => tab.waitForFunction(text => document.querySelector("#cn-import-report").textContent.includes(text), text);
  const stale = await context.newPage();
  try {
    await stale.addInitScript(() => {
      // Reproduit un onglet qui n'a reçu ni la diffusion ni le signal de reprise.
      Object.defineProperty(window, "BroadcastChannel", { value: undefined });
      window.addEventListener("focus", event => event.stopImmediatePropagation(), true);
      document.addEventListener("visibilitychange", event => event.stopImmediatePropagation(), true);
    });
    await stale.goto(origin + "/carnet.html?vue=jour");
    await stale.waitForFunction(() => window.__carnet?.core);
    await page.evaluate(async () => {
      await window.__carnet.store.flush();
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (...args) {
        const request = add.apply(this, args);
        if (this.name === "sync_outbox") throw new DOMException("Quota d’import simulé", "QuotaExceededError");
        return request;
      };
      window.restoreImportWrites = () => { IDBObjectStore.prototype.add = add; };
    });
    try {
      await select(page);
      await report(page, "Quota d’import simulé");
      assert.equal(await imported(page), 0, "une transaction refusée ne publie pas la note");
    } finally { await page.evaluate(() => window.restoreImportWrites()); }

    await select(page);
    await report(page, "1 ligne");
    assert.equal(await imported(page), 1);
    assert.equal(await imported(stale), 0, "le deuxième onglet est bien en retard");
    await select(stale);
    await report(stale, "déjà importé");
    assert.equal(await imported(stale), 1, "le deuxième import relit la note sans la dupliquer");
    await stale.reload();
    await stale.waitForFunction(() => window.__carnet?.core);
    assert.equal(await imported(stale), 1);
    console.log("ok   import hors ligne · transaction refusée, relance et déduplication entre deux onglets");
  } finally { await stale.close(); }
}

async function checkEncryptedBackup(page) {
  const [confirmed, pending] = await page.locator("#cn-save-label").evaluate(async label => {
    await window.__carnet.store.flush();
    const footer = label.closest("footer"), previous = label.textContent;
    label.textContent = "Enregistré sur cet appareil";
    const confirmed = footer.getBoundingClientRect().height;
    label.textContent = "";
    const pending = footer.getBoundingClientRect().height;
    label.textContent = previous;
    return [confirmed, pending];
  });
  assert.equal(pending, confirmed, "le pied de page garde sa hauteur pendant une écriture courte");
  const day = await page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { value: () => false });
    const { core, ctx, store } = window.__carnet;
    const missing = core.add({ scope: "day", day: ctx.now }, { text: "Photo absente de ce téléphone" });
    core.setBlockType(missing, "image");
    core.setBlockOption(missing, "image", "f".repeat(64));
    store.commit();
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "pjournal") throw new DOMException("Quota simulé", "QuotaExceededError");
      return add.apply(this, args);
    };
    window.restorePageWrites = () => { IDBObjectStore.prototype.add = add; };
    window.vaultJobs = [];
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...options) {
      if (Array.isArray(message) && ["sealBackup", "openBackup"].includes(message[0])) {
        const job = {
          method: message[0], done: false, frameWhilePending: false,
          transferred: options[0]?.[0] === message[1][0].buffer,
        };
        window.vaultJobs.push(job);
        this.addEventListener("message", () => { job.done = true; }, { capture: true, once: true });
        requestAnimationFrame(() => { job.frameWhilePending = !job.done; });
      }
      return send.call(this, message, ...options);
    };
    return window.__carnet.ctx.now;
  });
  const photo = page.locator(`[data-block="day:${day}"] .cn-photo img[src]`);
  await page.locator("#cn-photo-file").setInputFiles({
    name: "photo-secours.png", mimeType: "image/png",
    buffer: await readFile(new URL("../dist/carnet/icon-192.png", import.meta.url)),
  });
  await photo.waitFor();
  await page.locator("#cn-save").getByRole("button", { name: "Réessayer" }).waitFor();
  assert.ok(await page.locator("#cn-save-actions").evaluate(actions => actions.getBoundingClientRect().right <= innerWidth));
  await page.tap("#cn-more-open");
  await page.tap('#cn-more [data-proxy="cn-settings-open"]');
  await page.click("#cn-versions");
  await page.getByRole("button", { name: "Exporter une sauvegarde chiffrée…" }).click();
  await page.getByRole("button", { name: "Générer une phrase" }).click();
  const phrase = await page.getByRole("textbox", { name: "Phrase secrète", exact: true }).inputValue();
  const [backup] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Chiffrer et exporter", exact: true }).click(),
  ]);
  const buffer = await readFile(await backup.path());
  assert.equal(buffer.subarray(0, 3).toString(), "CNS");
  await page.locator("#cn-toast", { hasText: "1 photo manquante dans cette copie." }).waitFor();
  assert.ok(!buffer.includes(Buffer.from("Mon mois imprimé")));
  assert.equal(await page.evaluate(async key => {
    const { store } = window.__carnet;
    return store.state === "error" && store.hasPendingPage(key) && !(await store.pageKeys()).includes(key);
  }, "day:" + day), true);

  // Nouveau carnet local pour vérifier que l’entrée est réellement récupérée du fichier.
  await page.evaluate(() => window.restorePageWrites());
  await page.locator("#cn-reset").dispatchEvent("click");
  await page.waitForFunction(() => window.__carnet.core.all().length === 0);
  async function restoreWith(secret) {
    await page.locator("#cn-restore-file").setInputFiles({
      name: backup.suggestedFilename(), mimeType: "application/zip", buffer,
    });
    const panel = page.locator(".cn-phrasepanel");
    await panel.getByLabel("Phrase secrète", { exact: true }).fill(secret);
    await panel.getByRole("button", { name: "Ouvrir", exact: true }).click();
  }
  await restoreWith("Phrase incorrecte");
  await page.locator("#cn-toast", { hasText: "Impossible d’ouvrir cette sauvegarde." }).waitFor();
  assert.equal(await page.evaluate(() => window.__carnet.core.all().length), 0);
  await restoreWith(phrase);
  await page.waitForFunction(() => window.__carnet.core.all().some(e => e.text === "Mon mois imprimé"));
  await page.locator("#cn-toast", { hasText: /importée/ }).filter({ hasText: "1 photo manquante dans cette copie." }).waitFor();
  await photo.waitFor();
  assert.equal(await photo.evaluate(img => img.decode().then(() => img.naturalWidth)), 192);
  const jobs = await page.evaluate(() => window.vaultJobs);
  assert.deepEqual(jobs.map(job => job.method), ["sealBackup", "openBackup", "openBackup"]);
  assert.ok(jobs.every(job => job.done && job.transferred));
  assert.ok(jobs.some(job => job.frameWhilePending), "aucune frame rendue pendant un calcul");
}
