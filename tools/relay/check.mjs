import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer as httpServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";
import { createServer } from "vite";
import { relay } from "./server.mjs";
import { checkWebSnapshots } from "./check-web-snapshots.mjs";
import { checkRotation } from "./check-rotation.mjs";
import { checkPairing } from "./check-pairing.mjs";

const dir = await mkdtemp(join(tmpdir(), "carnet-p13-")),
  secret = randomBytes(32).toString("hex");
const service = relay(join(dir, "relay.sqlite3"), secret);
await new Promise((r) => service.listen(0, "127.0.0.1", r));
const backend = "http://127.0.0.1:" + service.address().port;
const site = await createServer({
  server: { port: 0, host: "127.0.0.1", proxy: { "/sync/": backend } },
  logLevel: "error",
  plugins: [
    {
      name: "sync-test",
      configureServer(s) {
        s.middlewares.use("/p13", (_, r) => {
          r.setHeader("Content-Type", "text/html");
          r.end("<!doctype html><title>Carnet</title>");
        });
      },
    },
  ],
});
await site.listen();
const origin = "http://127.0.0.1:" + site.httpServer.address().port;
let browser;
let interruption;
try {
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  await checkPairing(browser, origin, backend, secret, join(dir, "relay.sqlite3"));
  async function device() {
    const page = await browser.newPage();
    await page.goto(origin + "/p13");
    await page.evaluate(async () => {
      const { createCore, createPage, dayPlace } = await import(
        "/src/carnet/core.ts"
      );
      const { backup, restore } = await import("/src/carnet/backup.ts");
      const d = await import("/src/carnet/device-sync.ts"),
        core = await createCore();
      const drawings = new Map(),
        media = new Map(),
        key = "day:2026-11-30";
      const draw = async () => {
        const photo = new Uint8Array(
          await (await fetch("/carnet/icon-192.png")).arrayBuffer(),
        );
        const sha = d.hex(
          new Uint8Array(await crypto.subtle.digest("SHA-256", photo)),
        );
        const page = createPage();
        page.addStroke(
          "encre",
          "#123456",
          2,
          0,
          0,
          500,
          new Float32Array([0, 0, 0.2, 4, 10, 0.8]),
        );
        page.addPhoto(sha, 1, true, 10, 10, 500, 0, 1);
        drawings.set(key, page);
        media.set(sha, photo);
        const base = core.createCollection("À lire");
        core.enableDatabase(base);
        core.dbView(base, {
          ...core.dbSpec(base).views[0],
          id: "0000000000000000000000000C",
          name: "Lectures en galerie",
          layout: "gallery",
        });
        core.add(
          { scope: "collection:" + base, day: null },
          { text: "Un livre" },
        );
      };
      window.test = {
        d,
        core,
        draw,
        art: () => [drawings.get(key)?.items().length, media.size],
        add: (text) => core.add(dayPlace("2026-11-30"), { text }),
        sync: () =>
          d.exchange(
            () => backup(core, drawings, media),
            async (b) => {
              const r = await restore(core, b);
              for (const [k, u] of r.pages) {
                const p = drawings.get(k) || createPage();
                p.apply([u]);
                drawings.set(k, p);
              }
              for (const [k, u] of r.media) media.set(k, u);
            },
          ),
        titles: () => core.all().map((x) => x.text),
      };
    });
    return page;
  }
  const a = await device(),
    b = await device(),
    phrase = "carnet étoile rivière chêne lune plume matin";
  const sheet = await a.evaluate(
    async ([s, p]) => {
      let sheet;
      await test.d.createDevice(s, p, (v) => {
        sheet = v;
        return true;
      });
      test.add("Depuis A");
      await test.draw();
      await test.sync();
      return sheet;
    },
    [secret, phrase],
  );
  const [id, recovery] = sheet.split("\n");
  assert.equal(
    (await fetch(backend + "/sync/" + id + "?prefix=archive/")).status,
    403,
  );
  await b.evaluate(
    async ([id, p]) => {
      await test.d.joinDevice(id, p, false);
      await test.sync();
    },
    [id, phrase],
  );
  await a.context().setOffline(true);
  await a.evaluate(() => test.add("Hors ligne"));
  await assert.rejects(a.evaluate(() => test.sync()));
  await b.evaluate(async () => {
    test.add("Depuis B");
    await test.sync();
  });
  await a.context().setOffline(false);
  await a.evaluate(() => test.sync());
  await b.evaluate(() => test.sync());
  assert.deepEqual((await b.evaluate(() => test.titles())).sort(), [
    "Depuis A",
    "Depuis B",
    "Hors ligne",
    "Un livre",
  ]);
  assert.deepEqual(await b.evaluate(() => test.art()), [2, 1]);
  assert.ok(
    await b.evaluate(() => {
      const base = test.core.collections().find((x) => x.name === "À lire");
      return test.core
        .dbSpec(base.id)
        .views.some(
          (v) => v.name === "Lectures en galerie" && v.layout === "gallery",
        );
    }),
  );
  const native = (args, input = "", database = "native.sqlite3") =>
    new Promise((res, rej) => {
      const child = execFile(
        resolve("target/debug/carnet-desktop"),
        args,
        {
          env: {
            ...process.env,
            CARNET_DESKTOP_DB: join(dir, database),
          },
        },
        (e, s) => (e ? rej(e) : res(s)),
      );
      child.stdin.on("error", error => { if (error.code !== "EPIPE") rej(error); });
      child.stdin.end(input);
    });
  await native(["--sync-recover", backend, id], recovery + "\n");
  const file = join(dir, "note.md");
  await writeFile(file, "Écrit au bureau");
  await native(["--import", file]);
  await native(["--sync"]);
  await b.evaluate(() => test.sync());
  assert.ok(
    (await b.evaluate(() => test.titles())).includes("Écrit au bureau"),
  );
  const link = await b.evaluate(() =>
    test.d.sharePage("Lecture", ["Une seule entrée"]),
  );
  const reader = await browser.newPage();
  await reader.goto(link);
  await reader.getByText("Une seule entrée").waitFor();
  assert.ok(!(await reader.locator("body").innerText()).includes("Hors ligne"));
  const app = await browser.newPage();
  await app.goto(origin + "/carnet.html");
  await app.waitForFunction(() => window.__carnet?.core);
  await app.click("#cn-reset");
  await app.waitForFunction(() => window.__carnet.core.all().length === 0);
  if (await app.locator("#cn-settings").isHidden())
    await app.click("#cn-settings-open");
  await app.click("#cn-versions");
  app.once("dialog", (dialog) => dialog.accept(id));
  await app
    .getByRole("button", { name: "Rejoindre un carnet", exact: true })
    .click();
  const panel = app.getByRole("dialog", { name: "Relier cet appareil" });
  await panel.locator("input").fill(phrase);
  await panel.getByRole("button", { name: "Relier", exact: true }).click();
  await app.waitForFunction(() =>
    window.__carnet.core.all().some((e) => e.text === "Écrit au bureau"),
  );
  await app.reload();
  await app.waitForFunction(() =>
    window.__carnet?.core.all().some((e) => e.text === "Depuis B"),
  );

  let loseAnswer = false;
  const uploaded = Promise.withResolvers();
  const release = Promise.withResolvers();
  let rejectMedia = false;
  let loseSnapshotAnswer = false;
  const snapshotAttempts = [];
  const journalAttempts = [];
  interruption = httpServer((incoming, outgoing) => {
    if (rejectMedia && incoming.method === "PUT" && incoming.url.includes("/media/")) {
      incoming.resume();
      outgoing.writeHead(503).end();
      return;
    }
    const watch = incoming.method === "PUT" && incoming.url.includes("/log/");
    const snapshot = incoming.method === "PUT" && incoming.url.includes("/snap/");
    const digest = watch || snapshot ? createHash("sha256") : null;
    if (digest) incoming.on("data", chunk => digest.update(chunk));
    const upstream = request(new URL(incoming.url, backend), {
      method: incoming.method,
      headers: incoming.headers,
    }, response => {
      if (digest) (snapshot ? snapshotAttempts : journalAttempts).push({
        path: incoming.url, digest: digest.digest("hex"), status: response.statusCode,
      });
      if (snapshot && loseSnapshotAnswer) {
        response.resume();
        outgoing.destroy();
        return;
      }
      if (watch && loseAnswer) {
        response.resume();
        uploaded.resolve();
        void release.promise.then(() => outgoing.destroy()); // Le relais a déjà terminé sa transaction.
        return;
      }
      outgoing.writeHead(response.statusCode, response.headers);
      response.pipe(outgoing);
    });
    upstream.on("error", () => outgoing.destroy());
    incoming.pipe(upstream);
  });
  await new Promise(resolve => interruption.listen(0, "127.0.0.1", resolve));
  const interruptedOrigin = "http://127.0.0.1:" + interruption.address().port;
  const sender = (args, input) => native(args, input, "journal-a.sqlite3");
  const receiver = (args, input) => native(args, input, "journal-b.sqlite3");
  await sender(["--sync-recover", interruptedOrigin, id], recovery + "\n");
  await receiver(["--sync-recover", backend, id], recovery + "\n");
  await sender(["--sync-journal"]);
  await receiver(["--sync-journal"]);

  const journalNote = join(dir, "nouvelle-note.md");
  await writeFile(journalNote, "Une note transmise par le journal");
  await sender(["--import", journalNote]);
  journalAttempts.length = 0;
  loseAnswer = true;
  const failed = assert.rejects(sender(["--sync-journal"]));
  try {
    await Promise.race([uploaded.promise, failed.then(() => { throw Error("Le lot n'a pas atteint le relais"); })]);
    await assert.rejects(sender(["--sync-journal"]), /Synchronisation déjà en cours/);
  } finally { release.resolve(); }
  await failed;
  assert.equal(journalAttempts[0]?.status, 201);
  loseAnswer = false;
  assert.match(await sender(["--sync-journal"]), /^1 lot\(s\) envoyé\(s\)/);
  assert.ok(journalAttempts.length >= 2);
  assert.deepEqual(journalAttempts.at(-1), { ...journalAttempts[0], status: 412 });
  assert.match(await receiver(["--sync-journal"]), /^0 lot\(s\) envoyé\(s\), 1 lot\(s\) reçu\(s\)/);
  assert.match(await receiver(["--sync-journal"]), /^0 lot\(s\) envoyé\(s\), 0 lot\(s\) reçu\(s\)/);
  const photo = resolve("public/carnet/icon-512.png");
  const photoSha = createHash("sha256").update(await readFile(photo)).digest("hex");
  await sender(["--import", photo]);
  rejectMedia = true;
  await assert.rejects(sender(["--sync-journal"]), /médias locaux/);
  assert.match(await receiver(["--sync-journal"]), /^0 lot\(s\) envoyé\(s\), 1 lot\(s\) reçu\(s\)/);
  rejectMedia = false;
  assert.match(await sender(["--sync-journal"]), /^0 lot\(s\) envoyé\(s\), 0 lot\(s\) reçu\(s\)/);
  assert.match(await receiver(["--sync-journal"]), /^0 lot\(s\) envoyé\(s\), 0 lot\(s\) reçu\(s\)/);
  const receivingDb = new DatabaseSync(join(dir, "journal-b.sqlite3"));
  const photoBytes = await readFile(photo);
  assert.equal(receivingDb.prepare("UPDATE media SET bytes=? WHERE sha=?")
    .run(Buffer.alloc(photoBytes.length), photoSha).changes, 1);
  receivingDb.close();
  assert.match(await receiver(["--sync-journal"]), /^0 lot\(s\) envoyé\(s\), 0 lot\(s\) reçu\(s\)/);
  const recoveredFile = join(dir, "journal-retabli.carnet");
  await receiver(["--export", recoveredFile]);
  const verified = await app.evaluate(async ({ bytes, photoSha }) => {
    const { createCore } = await import("/src/carnet/core.ts");
    const { restore } = await import("/src/carnet/backup.ts");
    const book = await createCore();
    try {
      const { pages, media } = await restore(book, Uint8Array.from(bytes));
      const { createPage } = await import("/src/carnet/core.ts");
      const page = createPage();
      try {
        page.apply([...pages.values()]);
        return {
          notes: book.all().filter(entry => entry.text === "Une note transmise par le journal").length,
          photo: media.has(photoSha) && page.media().includes(photoSha),
        };
      } finally { page.free(); }
    } finally { book.free(); }
  }, { bytes: [...await readFile(recoveredFile)], photoSha });
  assert.deepEqual(verified, { notes: 1, photo: true });
  console.log("OK · journal P6 natif, accusé perdu, mêmes octets renvoyés, note reçue une seule fois et média réessayé.");

  const mediaRoute = "**/sync/*/media/*";
  await app.route(mediaRoute, route => route.request().method() === "GET"
    ? route.fulfill({ status: 404 }) : route.continue());
  await app.goto(origin + "/carnet.html?sync=journal");
  await app.waitForFunction(() => window.__carnet?.core.all().some(e => e.text === "Une note transmise par le journal"));
  const settleWeb = () => app.evaluate(() => navigator.locks.request("carnet:sync", () => {}));
  await settleWeb();
  const missingPhoto = await app.locator(".cn-photo.is-missing").first().elementHandle();
  await missingPhoto.focus();
  await app.unroute(mediaRoute);
  const syncWeb = () => app.evaluate(async () => {
    const { exchangeJournal } = await import("/src/carnet/device-sync.ts");
    return exchangeJournal(window.__carnet.store);
  });
  await app.evaluate(() => window.dispatchEvent(new Event("online")));
  await app.waitForFunction(async sha => {
    const { getMedia } = await import("/src/carnet/media.ts");
    return !!await getMedia(sha);
  }, photoSha);
  await app.waitForFunction(photo => {
    const img = photo.querySelector("img");
    return document.activeElement === photo && !photo.classList.contains("is-missing") && img?.naturalWidth > 0;
  }, missingPhoto, { timeout: 5000 });
  await settleWeb();
  await app.evaluate(async sha => {
    const root = await navigator.storage.getDirectory();
    const media = await root.getDirectoryHandle("media");
    const file = await media.getFileHandle(sha);
    const size = (await file.getFile()).size;
    const writer = await file.createWritable();
    await writer.write(new Uint8Array(size));
    await writer.close();
  }, photoSha);
  const photoIsValid = () => app.evaluate(async sha => {
    const { getMedia } = await import("/src/carnet/media.ts");
    return !!await getMedia(sha);
  }, photoSha);
  assert.equal(await photoIsValid(), false);
  await syncWeb();
  assert.equal(await photoIsValid(), true);
  await receiver(["--sync-journal"]);
  const photoFromWeb = resolve("public/carnet/icon-maskable-512.png");
  const webPhoto = await app.evaluate(async bytes => {
    const { prepare } = await import("/src/carnet/media.ts");
    const { blob } = await prepare(new File([Uint8Array.from(bytes)], "photo.png", { type: "image/png" }));
    const sha = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    return Array.from(new Uint8Array(sha), n => n.toString(16).padStart(2, "0")).join("");
  }, [...await readFile(photoFromWeb)]);
  await app.locator("#cn-photo-file").setInputFiles(photoFromWeb);
  await app.waitForFunction(async sha => {
    const { createPage } = await import("/src/carnet/core.ts");
    const docs = new Map();
    try {
      for (const { doc, bytes } of await window.__carnet.store.syncDocuments()) {
        if (doc === "notebook") continue;
        if (!docs.has(doc)) docs.set(doc, createPage());
        docs.get(doc).apply([bytes]);
      }
      return [...docs.values()].some(page => page.media().includes(sha));
    } finally { for (const page of docs.values()) page.free(); }
  }, webPhoto);
  await app.evaluate(async () => {
    const { core, ctx, store } = window.__carnet;
    core.add({ scope: "day", day: ctx.now }, { text: "Web vers le bureau par le journal" });
    store.commit();
    await store.flush();
  });
  let loseWebAnswer = true;
  const webAttempts = [];
  const rollbackWeb = Promise.withResolvers();
  await app.route("**/sync/*/log/**", async route => {
    if (route.request().method() !== "PUT") return route.continue();
    const response = await route.fetch();
    const digest = createHash("sha256").update(route.request().postDataBuffer()).digest("hex");
    webAttempts.push({ path: new URL(route.request().url()).pathname, status: response.status(), digest });
    if (loseWebAnswer) await route.abort();
    else {
      await route.fulfill({ response });
      rollbackWeb.resolve();
    }
  });
  await assert.rejects(syncWeb());
  assert.equal(webAttempts[0]?.status, 201);
  loseWebAnswer = false;
  await app.reload();
  await app.waitForFunction(() => window.__carnet?.store);
  await Promise.race([
    rollbackWeb.promise,
    settleWeb().then(() => { if (webAttempts.length < 2) throw Error("Le lot web doit repartir au rechargement"); }),
  ]);
  await settleWeb();
  const original = webAttempts[0];
  assert.deepEqual(webAttempts.filter(attempt => attempt.path === original.path), [original, { ...original, status: 412 }]);
  const created = new Set(webAttempts.filter(attempt => attempt.status === 201).map(attempt => attempt.path)).size;
  assert.ok((await receiver(["--sync-journal"])).startsWith(`0 lot(s) envoyé(s), ${created} lot(s) reçu(s)`));
  assert.ok((await receiver(["--sync-journal"])).startsWith("0 lot(s) envoyé(s), 0 lot(s) reçu(s)"));
  const webRecoveredFile = join(dir, "journal-web-vers-bureau.carnet");
  await receiver(["--export", webRecoveredFile]);
  const roundTrip = await app.evaluate(async ({ bytes, sha }) => {
    const { restore } = await import("/src/carnet/backup.ts");
    const { createCore, createPage } = await import("/src/carnet/core.ts");
    const core = await createCore();
    try {
      const { pages, media } = await restore(core, Uint8Array.from(bytes));
      const references = [];
      for (const update of pages.values()) {
        const page = createPage();
        try {
          page.apply([update]);
          references.push(...page.media());
        } finally { page.free(); }
      }
      return {
        notes: core.all().filter(e => e.text === "Web vers le bureau par le journal").length,
        photo: media.has(sha) && references.includes(sha),
        media: [...media.keys()],
        references,
      };
    } finally { core.free(); }
  }, { bytes: [...await readFile(webRecoveredFile)], sha: webPhoto });
  assert.equal(roundTrip.notes, 1);
  assert.ok(roundTrip.photo, JSON.stringify({ webPhoto, media: roundTrip.media, references: roundTrip.references }));
  console.log("OK · journal P6 web et bureau, notes et photos dans les deux sens, lot web réémis à l’identique après rechargement.");

  const legacy = (args, input) => native(args, input, "avant-bascule.sqlite3");
  await legacy(["--sync-recover", backend, id], recovery + "\n");
  const lastArchive = join(dir, "derniere-archive.md");
  const offlineNote = join(dir, "hors-ligne-bascule.md");
  await writeFile(lastArchive, "Note publiée dans la dernière archive P13");
  await writeFile(offlineNote, "Note locale pendant la bascule");
  await legacy(["--import", lastArchive]);
  // Le fichier brut diffère du tirage WebP déjà envoyé par le navigateur.
  await legacy(["--import", photoFromWeb]);
  await legacy(["--sync"]);
  await legacy(["--import", offlineNote]);

  const relayToken = await a.evaluate(async () => {
    const { loadVault } = await import("/src/carnet/vault-ui.ts");
    const link = JSON.parse(localStorage.getItem("carnet.sync.v1"));
    const bytes = s => Uint8Array.from(s.match(/../g), b => parseInt(b, 16));
    return (await loadVault()).dataToken(bytes(link.id), bytes(link.root));
  });
  const relayPath = `${backend}/sync/${id}`;
  const auth = { Authorization: `Bearer ${relayToken}` };
  assert.equal((await fetch(relayPath + "/transport", { headers: auth })).status, 404);
  assert.equal((await fetch(relayPath + "/transport", { method: "POST", headers: auth, body: "" })).status, 403);
  const racePath = `/archive/${randomBytes(16).toString("hex")}/0000000000000001`;
  const cut = Promise.withResolvers();
  const latePut = request(relayPath + racePath, { method: "PUT", headers: { ...auth, "If-None-Match": "*", "Content-Length": 2 } }, response => {
    response.resume();
    cut.resolve(response.statusCode);
  });
  latePut.on("error", cut.reject);
  latePut.write("A");
  try {
    assert.match(await legacy(["--sync-migrate"], recovery + "\n"), /Archives figées/);
  } finally { latePut.end("B"); }
  assert.equal(await cut.promise, 409);
  assert.match(await legacy(["--sync-migrate"], recovery + "\n"), /Archives figées/);
  assert.equal((await fetch(relayPath + "/transport", { headers: auth })).status, 204);
  assert.equal((await fetch(relayPath + racePath, { headers: auth })).status, 404);
  await assert.rejects(a.evaluate(async () => {
    test.add("Saisie d’un client P13 ancien");
    await test.sync();
  }), /409/);

  const archivePattern = "**/sync/*/archive/*/*";
  const archiveReads = [];
  const interruptedArchive = Promise.withResolvers();
  let failSecondArchive = true;
  await app.unrouteAll({ behavior: "wait" });
  await app.route(archivePattern, async route => {
    assert.equal(route.request().method(), "GET");
    const path = new URL(route.request().url()).pathname.split("/").slice(-3).join("/");
    archiveReads.push(path);
    if (failSecondArchive && archiveReads.length > 1) {
      await route.fulfill({ status: 503 });
      interruptedArchive.resolve();
    } else await route.continue();
  });
  await app.goto(origin + "/carnet.html");
  await Promise.race([
    interruptedArchive.promise,
    app.waitForFunction(() => window.__carnet?.store).then(settleWeb).then(() => {
      if (archiveReads.length < 2) throw Error("Le rattrapage P13 n’a pas atteint la deuxième archive");
    }),
  ]);
  await settleWeb();
  const readReceipts = () => app.evaluate(async () => [...await window.__carnet.store.migrationReceipts()]);
  const partial = await readReceipts();
  assert.deepEqual(partial.filter(key => key.startsWith("archive/")), [archiveReads[0]]);
  assert.ok(!partial.includes("transport"));
  assert.equal((await fetch(`${relayPath}/${archiveReads[0]}`, { method: "DELETE", headers: auth })).status, 409);

  assert.match(await legacy(["--sync"]), /version\(s\) distante\(s\) reçue\(s\)/);
  failSecondArchive = false;
  const first = archiveReads[0];
  await app.reload();
  const legacyPhoto = createHash("sha256").update(await readFile(photoFromWeb)).digest("hex");
  await app.waitForFunction(async sha => {
    const { getMedia } = await import("/src/carnet/media.ts");
    const store = window.__carnet?.store;
    if (!store || !(await store.migrationReceipts()).has("transport")) return false;
    const entries = window.__carnet.core.all();
    return entries.filter(e => e.text === "Note publiée dans la dernière archive P13").length === 1
      && entries.filter(e => e.text === "Note locale pendant la bascule").length === 1
      && !!await getMedia(sha);
  }, legacyPhoto);
  await settleWeb();
  assert.equal(archiveReads.filter(path => path === first).length, 1);
  assert.ok((await readReceipts()).includes("transport"));
  await receiver(["--sync"]);
  const migratedExport = join(dir, "apres-bascule.carnet");
  await receiver(["--export", migratedExport]);
  assert.equal(await app.evaluate(async bytes => {
    const { createCore } = await import("/src/carnet/core.ts");
    const { restore } = await import("/src/carnet/backup.ts");
    const core = await createCore();
    try {
      await restore(core, Uint8Array.from(bytes));
      return core.all().filter(e => e.text === "Note locale pendant la bascule").length;
    } finally { core.free(); }
  }, [...await readFile(migratedExport)]), 1);
  await app.route("**/sync/*/transport", route => route.fulfill({ status: 404 }));
  await assert.rejects(syncWeb(), /bascule vers le journal a disparu/);
  console.log("OK · bascule P13 vers P6, écriture concurrente refusée, archives reprises après rechargement et saisie hors ligne conservée.");

  const listRemote = async prefix => (await fetch(`${relayPath}?${new URLSearchParams({ prefix })}`, { headers: auth })).json();
  const getObject = path => fetch(`${relayPath}/${path}`, { headers: auth });
  const putObject = (path, body) => fetch(`${relayPath}/${path}`, { method: "PUT", headers: { ...auth, "If-None-Match": "*" }, body });
  const maintenance = operation => fetch(`${relayPath}/maintenance`, { method: "POST", headers: auth, body: JSON.stringify(operation) });
  const allLogs = async () => (await Promise.all((await listRemote("log/")).map(async stream =>
    (await listRemote(`log/${stream}/`)).map(n => `log/${stream}/${n}`)))).flat();
  await sender(["--sync-journal"]);
  await receiver(["--sync"]);
  const journalBefore = await allLogs();
  loseSnapshotAnswer = true;
  try { await assert.rejects(sender(["--sync-snapshot"])); }
  finally { loseSnapshotAnswer = false; }
  const draft = snapshotAttempts.at(-1);
  assert.equal(draft.status, 201);
  assert.equal((await getObject(draft.path.split("/").slice(-3).join("/").replace("snap/", "meta/"))).status, 404);
  await sender(["--sync-journal"]);
  assert.deepEqual(snapshotAttempts.at(-1), { ...draft, status: 412 });
  await sender(["--sync-snapshot"]);
  assert.deepEqual(await allLogs(), journalBefore, "Deux corps récents ne suffisent pas à retirer le journal");

  await receiver(["--sync"]);
  const complete = join(dir, "instantane-complet.carnet");
  await receiver(["--export", complete]);
  const dbPath = join(dir, "journal-b.sqlite3");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  let state;
  try { state = [...db.prepare("SELECT bytes FROM sync_state WHERE id=1").get().bytes]; }
  finally { db.close(); }
  const packets = await app.evaluate(async ({ state, archive }) => {
    const { loadVault } = await import("/src/carnet/vault-ui.ts");
    const { createCore } = await import("/src/carnet/core.ts");
    const { restore } = await import("/src/carnet/backup.ts");
    const link = JSON.parse(localStorage.getItem("carnet.sync.v1"));
    const fromHex = s => Uint8Array.from(s.match(/../g), b => parseInt(b, 16));
    const v = await loadVault();
    const engine = new v.Journal(fromHex(link.id), fromHex(link.root), Uint8Array.from(state), crypto.getRandomValues(new Uint8Array(32)));
    const core = await createCore();
    try {
      const { pages } = await restore(core, Uint8Array.from(archive));
      const docs = [["notebook", core.encodeState()], ...pages];
      const older = BigInt(Date.now() - 8 * 86400_000);
      return Array.from({ length: 3 }, (_, i) => engine.snapshotPacket(docs, core.schema(), older + BigInt(i), crypto.getRandomValues(new Uint8Array(48)))
        .map(([path, bytes]) => [path, [...bytes]]));
    } finally { core.free(); engine.free(); }
  }, { state, archive: [...await readFile(complete)] });
  for (const packet of packets) {
    for (const [path, bytes] of packet) assert.equal((await putObject(path, Uint8Array.from(bytes))).status, 201);
  }
  const oldest = packets[0][1][0];
  const witnesses = packets.slice(1).map(packet => packet[1][0]);
  await receiver(["--sync"]);
  const remaining = await allLogs();
  assert.ok(remaining.length < journalBefore.length);
  assert.equal((await getObject(oldest)).status, 404);
  assert.equal((await getObject(packets[0][0][0])).status, 404);
  for (const path of witnesses) assert.equal((await getObject(path)).status, 200);
  const retired = journalBefore.find(path => !remaining.includes(path));
  assert.equal((await putObject(retired, new Uint8Array([0]))).status, 412, "Le numéro retiré reste réservé");
  assert.equal((await maintenance({ keep: [oldest, witnesses[0]], remove: [remaining[0]] })).status, 409);
  const last = remaining.filter(path => path.startsWith(remaining[0].slice(0, -16))).at(-1);
  assert.equal((await maintenance({ keep: witnesses, remove: [last] })).status, 409, "Le relais garde la dernière borne");
  assert.equal((await fetch(`${relayPath}/${last}`, { method: "DELETE", headers: auth })).status, 403);

  const newcomer = await browser.newPage();
  await newcomer.goto(origin + "/carnet.html");
  await newcomer.waitForFunction(() => window.__carnet?.store);
  await newcomer.click("#cn-reset");
  await newcomer.waitForFunction(() => window.__carnet.core.all().length === 0);
  await newcomer.evaluate(link => localStorage.setItem("carnet.sync.v1", link), await app.evaluate(() => localStorage.getItem("carnet.sync.v1")));
  const actualSnapshot = newcomer.waitForResponse(response => response.status() === 200 && response.url().includes("/snap/"), { timeout: 15000 });
  await newcomer.reload();
  await Promise.all([actualSnapshot, newcomer.waitForFunction(() => window.__carnet?.store).then(() => newcomer.evaluate(async () => {
    const { exchangeJournal } = await import("/src/carnet/device-sync.ts");
    return exchangeJournal(window.__carnet.store);
  }))]);
  await newcomer.evaluate(() => navigator.locks.request("carnet:sync", () => {}));
  assert.deepEqual(await newcomer.evaluate(async sha => {
    const { getMedia } = await import("/src/carnet/media.ts");
    return {
      notes: window.__carnet.core.all().filter(e => e.text === "Web vers le bureau par le journal").length,
      photo: !!await getMedia(sha),
    };
  }, webPhoto), { notes: 1, photo: true });
  await newcomer.close();
  const many = await app.evaluate(async () => {
    const { loadVault } = await import("/src/carnet/vault-ui.ts");
    const { createCore, dayPlace } = await import("/src/carnet/core.ts");
    const link = JSON.parse(localStorage.getItem("carnet.sync.v1"));
    const fromHex = s => Uint8Array.from(s.match(/../g), b => parseInt(b, 16));
    const random = () => crypto.getRandomValues(new Uint8Array(32));
    const v = await loadVault();
    const engine = new v.Journal(fromHex(link.id), fromHex(link.root), new Uint8Array(), random());
    const core = await createCore();
    try {
      return Array.from({ length: 256 }, (_, i) => {
        core.add(dayPlace("2026-11-30"), { text: `Lot incrémental ${i}` });
        for (const raw of core.takeUpdates()) engine.queue("notebook", raw);
        const [path, bytes] = engine.prepare(random());
        engine.acknowledge(true, new Uint8Array(), random());
        return [path, [...bytes]];
      });
    } finally { core.free(); engine.free(); }
  });
  for (const [path, bytes] of many) assert.equal((await putObject(path, Uint8Array.from(bytes))).status, 201);
  const stream = many[0][0].split("/")[1];
  const stats = await (await maintenance({ since: [[stream, "0000000000000000"]] })).json();
  assert.equal(stats.entries, 256);
  const metasCount = async () => (await Promise.all((await listRemote("meta/")).map(async stream => (await listRemote(`meta/${stream}/`)).length))).reduce((a, b) => a + b, 0);
  const beforeThreshold = await metasCount();
  await receiver(["--sync"]);
  assert.equal(await metasCount(), beforeThreshold);
  const clock = new DatabaseSync(dbPath);
  try {
    const { deadline } = clock.prepare("SELECT deadline FROM sync_snapshot WHERE id=1").get();
    assert.ok(deadline >= Date.now() - 15000 && deadline <= Date.now() + 600000);
    clock.exec("UPDATE sync_snapshot SET deadline=0 WHERE id=1");
  } finally { clock.close(); }
  await receiver(["--sync"]);
  assert.equal(await metasCount(), beforeThreshold + 1);
  console.log("OK · instantanés P6, seuil automatique, corps réémis à l’identique, troncature à deux preuves, reprise web avec note et photo.");
  await checkWebSnapshots(browser, origin, backend, secret);
  await checkRotation(browser, origin, backend, secret, dir, native);
  console.log(
    "OK · deux navigateurs, coupure, récupération sur le bureau, retour vers le web et partage isolé.",
  );
} finally {
  await browser?.close();
  if (interruption) {
    interruption.closeAllConnections();
    await new Promise(resolve => interruption.close(resolve));
  }
  await site.close();
  await new Promise((r) => service.close(r));
  await rm(dir, { recursive: true, force: true });
}
