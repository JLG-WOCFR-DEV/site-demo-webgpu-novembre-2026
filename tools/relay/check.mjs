import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer as httpServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";
import { relay } from "./server.mjs";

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
  const journalAttempts = [];
  interruption = httpServer((incoming, outgoing) => {
    if (rejectMedia && incoming.method === "PUT" && incoming.url.includes("/media/")) {
      incoming.resume();
      outgoing.writeHead(503).end();
      return;
    }
    const watch = incoming.method === "PUT" && incoming.url.includes("/log/");
    const digest = watch ? createHash("sha256") : null;
    if (digest) incoming.on("data", chunk => digest.update(chunk));
    const upstream = request(new URL(incoming.url, backend), {
      method: incoming.method,
      headers: incoming.headers,
    }, response => {
      if (digest) journalAttempts.push({
        path: incoming.url, digest: digest.digest("hex"), status: response.statusCode,
      });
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
