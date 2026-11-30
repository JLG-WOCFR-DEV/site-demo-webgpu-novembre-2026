import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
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
  const native = (args, input = "") =>
    new Promise((res, rej) => {
      const child = execFile(
        resolve("target/debug/carnet-desktop"),
        args,
        {
          env: {
            ...process.env,
            CARNET_DESKTOP_DB: join(dir, "native.sqlite3"),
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
  console.log(
    "OK · deux navigateurs, coupure, récupération sur le bureau, retour vers le web et partage isolé.",
  );
} finally {
  await browser?.close();
  await site.close();
  await new Promise((r) => service.close(r));
  await rm(dir, { recursive: true, force: true });
}
