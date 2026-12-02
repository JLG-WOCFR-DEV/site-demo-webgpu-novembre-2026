import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const preview = "/carnet.html?sync=journal";
const date = "2021-08-03";

async function personal(browser, origin) {
  const page = await browser.newPage();
  await page.goto(origin + preview);
  await page.waitForFunction(() => window.__carnet?.store);
  await page.click("#cn-reset");
  await page.waitForFunction(() => window.__carnet.core.all().length === 0);
  return page;
}

export async function checkWebSnapshots(browser, origin, backend, provision) {
  const page = await personal(browser, origin);
  try {
    let time = Date.now() - 8 * 86400_000;
    await page.clock.setFixedTime(time);
    const config = await page.evaluate(async provision => {
      const { createDevice } = await import("/src/carnet/device-sync.ts");
      const { loadVault } = await import("/src/carnet/vault-ui.ts");
      let sheet;
      await createDevice(provision, "pierre tulipe glycine saison nuage", value => { sheet = value; return true; });
      const { id, root } = JSON.parse(localStorage.getItem("carnet.sync.v1"));
      const bytes = s => Uint8Array.from(s.match(/../g), n => parseInt(n, 16));
      return { id, recovery: sheet.split("\n")[1], token: (await loadVault()).dataToken(bytes(id), bytes(root)) };
    }, provision);
    const base = `${backend}/sync/${config.id}`;
    const headers = { Authorization: `Bearer ${config.token}` };
    const list = async prefix => (await fetch(`${base}?${new URLSearchParams({ prefix })}`, { headers })).json();
    const paths = async prefix => (await Promise.all((await list(prefix)).map(async stream =>
      (await list(`${prefix}${stream}/`)).map(n => `${prefix}${stream}/${n}`)))).flat();
    const sync = () => page.evaluate(async () => {
      const { exchangeJournal } = await import("/src/carnet/device-sync.ts");
      return exchangeJournal(window.__carnet.store);
    });
    const snapshot = () => page.evaluate(async () => {
      const { store } = window.__carnet;
      const { state } = await store.readSync();
      const saved = await store.readSnapshot(state.revision);
      return { deadline: saved.deadline, baseline: saved.baseline, draft: saved.draft?.map(([path]) => path) };
    });
    const settle = tab => tab.evaluate(() => navigator.locks.request("carnet:sync", () => {}));
    const write = (title, photo) => page.evaluate(async ({ date, title, photo }) => {
      const { createPage, dayPlace } = await import("/src/carnet/core.ts");
      const { core, store } = window.__carnet;
      core.add(dayPlace(date), { text: title });
      // Déclencher le seuil d'octets avec un seul lot et des entrées hors de la page ouverte.
      for (let i = 0; i < 1024; i++) core.add(dayPlace(date), { text: `${i} ${"x".repeat(1024)}` });
      store.commit();
      await store.flush();
      if (!photo) return null;
      const { putMedia } = await import("/src/carnet/media.ts");
      const sha = await putMedia(await (await fetch("/carnet/icon-192.png")).blob());
      const day = createPage();
      try {
        day.addPhoto(sha, 1, true, 10, 10, 400, 0, 1);
        await store.appendPage(`day:${date}`, day.takeUpdates());
      } finally { day.free(); }
      return sha;
    }, { date, title, photo });

    await sync();
    const sha = await write("Première note du carnet web", true);
    await sync();
    assert.deepEqual(await paths("meta/"), []);
    assert.ok((await paths("log/")).length < 256);
    assert.ok((await snapshot()).deadline >= time && (await snapshot()).deadline <= time + 600000);

    const uploads = [];
    let cut = true;
    await page.route("**/sync/*/snap/*/*", async route => {
      const req = route.request();
      if (req.method() !== "PUT") return route.continue();
      const result = await route.fetch();
      uploads.push({ path: new URL(req.url()).pathname, status: result.status(), digest: createHash("sha256").update(req.postDataBuffer()).digest("hex") });
      if (cut) return route.abort();
      await route.fulfill({ response: result });
    });
    time += 600001;
    await page.clock.setFixedTime(time);
    await assert.rejects(sync());
    assert.equal(uploads[0]?.status, 201);
    const frozen = (await snapshot()).draft;
    assert.ok(frozen?.length === 2);
    assert.deepEqual(await paths("meta/"), []);
    cut = false;
    const resumed = page.waitForResponse(response => response.request().method() === "PUT" && response.url().endsWith(frozen[1]) && response.status() === 201);
    await page.reload();
    await resumed;
    await settle(page);
    assert.deepEqual(uploads, [uploads[0], { ...uploads[0], status: 412 }]);
    assert.deepEqual(await snapshot(), { baseline: frozen[0], deadline: undefined, draft: undefined });

    await write("Seconde note du carnet web", false);
    await sync();
    assert.equal((await paths("meta/")).length, 1);
    time += 600001;
    await page.clock.setFixedTime(time);
    await sync();
    const original = await paths("log/");
    assert.equal(original.length, 3);
    const witnesses = await paths("meta/");
    assert.equal(witnesses.length, 2);
    await page.clock.setFixedTime(Date.now());
    // Date.now() est évalué par Node et représente le retour huit jours plus tard.
    await sync();
    assert.deepEqual(await paths("log/"), original.slice(1));
    assert.deepEqual(await paths("meta/"), witnesses);

    const arriving = await personal(browser, origin);
    try {
      await arriving.evaluate(async ({ id, recovery }) => {
        const { joinDevice } = await import("/src/carnet/device-sync.ts");
        await joinDevice(id, recovery, true);
      }, { id: config.id, recovery: config.recovery });
      const body = arriving.waitForResponse(response => response.url().includes("/snap/") && response.status() === 200);
      await arriving.reload();
      await body;
      await settle(arriving);
      const recovered = await arriving.evaluate(async ({ date, sha }) => {
        const { createPage } = await import("/src/carnet/core.ts");
        const { getMedia } = await import("/src/carnet/media.ts");
        const { core, store } = window.__carnet;
        const doc = createPage();
        try {
          await store.loadPage(`day:${date}`, doc);
          return {
            titles: core.all().filter(e => e.text.endsWith("note du carnet web")).map(e => e.text).sort(),
            photo: doc.media().includes(sha) && !!await getMedia(sha),
          };
        } finally { doc.free(); }
      }, { date, sha });
      assert.deepEqual(recovered, { titles: ["Première note du carnet web", "Seconde note du carnet web"], photo: true });
    } finally { await arriving.close(); }
    console.log("OK · entretien P6 web seul, seuil d’octets, reprise après rechargement, troncature et photo restaurée.");
  } finally { await page.close(); }
}
