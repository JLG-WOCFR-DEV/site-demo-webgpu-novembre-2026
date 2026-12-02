import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer, request } from "node:http";
import { join, resolve } from "node:path";
import { acceptInvitation, finishPairing, invitationFields, openInvitation } from "./check-pairing.mjs";
import { checkDesktopPairing } from "./check-desktop-pairing.mjs";

async function personal(browser, origin) {
  const page = await browser.newPage();
  await page.goto(`${origin}/carnet.html`);
  await page.waitForFunction(() => window.__carnet?.store);
  await page.click("#cn-reset");
  await page.waitForFunction(() => window.__carnet.core.all().length === 0);
  return page;
}

const syncWeb = page => page.evaluate(async () => {
  const { exchangeJournal } = await import("/src/carnet/device-sync.ts");
  return exchangeJournal(window.__carnet.store);
});

async function openBackups(page) {
  if (await page.locator("#cn-settings").isHidden()) await page.click("#cn-settings-open");
  await page.click("#cn-versions");
}

async function openDevices(page) {
  await openBackups(page);
  await page.getByRole("button", { name: "Appareils reliés", exact: true }).click();
  return page.getByRole("dialog", { name: "Appareils reliés", exact: true });
}

export async function checkRotation(browser, origin, backend, provision, dir, native) {
  const page = await browser.newPage();
  let web, freshWeb, pairedWeb;
  let fault = "";
  let beforeBarrier;
  const proxy = createServer((incoming, outgoing) => {
    const url = new URL(incoming.url, backend);
    const method = incoming.method;
    if (fault === "lot" && method === "PUT" && url.pathname.includes("/log/")) {
      incoming.resume();
      outgoing.writeHead(503).end();
      return;
    }
    const forward = () => {
      const upstream = request(url, { method, headers: incoming.headers }, response => {
        if (url.pathname.endsWith("/rotation") && fault === method && response.statusCode === 204) {
          response.resume();
          outgoing.destroy();
          return;
        }
        outgoing.writeHead(response.statusCode, response.headers);
        response.pipe(outgoing);
      });
      upstream.on("error", () => outgoing.destroy());
      incoming.pipe(upstream);
    };
    if (beforeBarrier && url.pathname.endsWith("/rotation") && method === "POST") {
      const action = beforeBarrier;
      beforeBarrier = undefined;
      void action().then(forward, () => outgoing.destroy());
    } else forward();
  });
  await new Promise(resolve => proxy.listen(0, "127.0.0.1", resolve));
  try {
    await page.goto(`${origin}/p13`);
    const phrase = "aviron couronne cigogne prune chemin saphir";
    const nextPhrase = "fontaine primevère banquise azur aurore tilleul";
    const lastPhrase = "cerisier baladin horizon pomme dragon lande";
    const { id, recovery, oldToken, oldBoxToken } = await page.evaluate(async ({ provision, phrase }) => {
      const { createDevice } = await import("/src/carnet/device-sync.ts");
      const { loadVault } = await import("/src/carnet/vault-ui.ts");
      let sheet;
      await createDevice(provision, phrase, value => { sheet = value; return true; });
      const { id, root } = JSON.parse(localStorage.getItem("carnet.sync.v1"));
      const vault = await loadVault();
      const bytes = s => Uint8Array.from(s.match(/../g), n => parseInt(n, 16));
      const params = new Uint8Array(await (await fetch(`/sync/${id}/keyparams/0000000000000001`)).arrayBuffer());
      return { id, recovery: sheet.split("\n")[1], oldToken: vault.dataToken(bytes(id), bytes(root)), oldBoxToken: vault.joinToken(params, phrase) };
    }, { provision, phrase });
    const publicBase = `${backend}/sync/${id}`;
    const proxyOrigin = `http://127.0.0.1:${proxy.address().port}`;
    const admin = (args, input) => native(args, input, "rotation-admin.sqlite3");
    const late = (args, input) => native(args, input, "rotation-retard.sqlite3");
    const retired = (args, input) => native(args, input, "rotation-retire.sqlite3");
    await admin(["--sync-recover", proxyOrigin, id], `${recovery}\n`);
    await late(["--sync-recover", proxyOrigin, id], `${recovery}\n`);
    await retired(["--sync-recover", backend, id], `${recovery}\n`);
    const note = join(dir, "avant-rotation.md");
    const frozen = join(dir, "en-vol-rotation.md");
    const pending = join(dir, "apres-coupure-rotation.md");
    const photo = resolve("public/carnet/icon-192.png");
    await writeFile(note, "Note publiée avant la rotation");
    await writeFile(frozen, "Lot local figé pendant la rotation");
    await writeFile(pending, "Note locale ajoutée après la coupure");
    await admin(["--import", note]);
    await admin(["--import", photo]);
    await admin(["--sync"]);
    await admin(["--sync-migrate"], `${recovery}\n`);
    await admin(["--sync"]);
    web = await personal(browser, origin);
    await web.evaluate(async ({ id, phrase }) => {
      const { joinDevice } = await import("/src/carnet/device-sync.ts");
      await joinDevice(id, phrase, false, window.__carnet.store);
    }, { id, phrase });
    await syncWeb(web);
    await web.route("**/sync/*/log/*/*", route => route.request().method() === "PUT" ? route.fulfill({ status: 503 }) : route.continue());
    await web.evaluate(async () => {
      const { core, ctx, store } = window.__carnet;
      core.add({ scope: "day", day: ctx.now }, { text: "Note web restée dans le lot figé" });
      store.commit();
      await store.flush();
    });
    await assert.rejects(syncWeb(web), /503/);
    const webPhoto = await web.evaluate(async () => {
      const { core, ctx, store } = window.__carnet;
      const { createPage } = await import("/src/carnet/core.ts");
      const { putMedia } = await import("/src/carnet/media.ts");
      core.add({ scope: "day", day: ctx.now }, { text: "Note web restée dans la file" });
      store.commit();
      await store.flush();
      const sha = await putMedia(await (await fetch("/carnet/icon-maskable-512.png")).blob());
      const doc = createPage();
      try {
        doc.addPhoto(sha, 1, true, 10, 10, 400, 0, 1);
        await store.appendPage(`day:${ctx.now}`, doc.takeUpdates());
      } finally { doc.free(); }
      return sha;
    });
    await late(["--sync"]);
    await late(["--import", frozen]);
    fault = "lot";
    await assert.rejects(late(["--sync"]), /503/);
    fault = "";

    const status = async () => (await fetch(`${publicBase}/rotation`)).json();
    const old = { Authorization: `Bearer ${oldToken}` };
    assert.deepEqual(await status(), { version: 1, generation: "0000000000000001", phase: "ready", snapshot: null });
    assert.equal((await fetch(`${publicBase}/rotation`, { method: "POST", headers: old, body: "{}" })).status, 403);
    const concurrent = join(dir, "concurrence-rotation.md");
    await writeFile(concurrent, "Note arrivée pendant la préparation");
    await retired(["--sync"]);
    await retired(["--import", concurrent]);
    beforeBarrier = () => retired(["--sync"]);
    await assert.rejects(admin(["--sync-rotate"], `${recovery}\n${nextPhrase}\n`), /Barrière de rotation refusée \(409/);
    assert.equal((await status()).version, 1);
    assert.equal((await fetch(`${publicBase}?prefix=log%2F`, { headers: old })).status, 200);
    const latePath = `log/${randomBytes(16).toString("hex")}/0000000000000001`;
    const cut = Promise.withResolvers();
    const write = request(`${publicBase}/${latePath}`, { method: "PUT", headers: { ...old, "If-None-Match": "*", "Content-Length": 2 } }, response => {
      response.resume();
      cut.resolve(response.statusCode);
    });
    write.on("error", cut.reject);
    write.write("A");
    fault = "POST";
    try { await assert.rejects(admin(["--sync-rotate"], `${recovery}\n${nextPhrase}\n`)); }
    finally { write.end("B"); }
    assert.equal(await cut.promise, 403);
    const barrier = await status();
    assert.deepEqual(barrier, { version: 2, generation: "0000000000000002", phase: "pending", snapshot: null });
    assert.equal((await fetch(`${publicBase}?prefix=log%2F`, { headers: old })).status, 403);
    assert.equal((await fetch(`${publicBase}/keybox/0000000000000001`, { headers: { Authorization: `Bearer ${oldBoxToken}` } })).status, 403);
    await assert.rejects(late(["--sync-unlock"], `${nextPhrase}\n`), /rotation est en cours/);
    await late(["--import", pending]);

    fault = "PUT";
    await assert.rejects(admin(["--sync-resume-rotation"], `${recovery}\n`));
    const written = await status();
    assert.equal(written.phase, "ready");
    assert.match(written.snapshot, /^[0-9a-f]{32}\/[0-9a-f]{16}$/);
    fault = "";
    await admin(["--sync-resume-rotation"], `${recovery}\n`);
    assert.deepEqual(await status(), written);
    await assert.rejects(retired(["--sync"]), /clé du carnet a changé/);
    await assert.rejects(retired(["--sync-unlock"], `${phrase}\n`));
    await late(["--sync-unlock"], `${nextPhrase}\n`);
    await late(["--sync"]);
    await admin(["--sync"]);

    await admin(["--sync-rotate"], `${recovery}\n${lastPhrase}\n`);
    const third = await status();
    assert.equal(third.version, 3);
    assert.equal(third.phase, "ready");
    const fresh = (args, input) => native(args, input, "rotation-nouveau.sqlite3");
    await fresh(["--sync-join", backend, id], `${lastPhrase}\n`);
    await fresh(["--sync-name"], "Poste d’écriture\n");
    await fresh(["--sync"]);
    const file = join(dir, "carnet-apres-rotation.carnet");
    await fresh(["--export", file]);
    const sha = createHash("sha256").update(await readFile(photo)).digest("hex");
    const recovered = await page.evaluate(async ({ bytes, sha }) => {
      const { createCore, createPage } = await import("/src/carnet/core.ts");
      const { restore } = await import("/src/carnet/backup.ts");
      const notebook = await createCore();
      try {
        const { pages, media } = await restore(notebook, Uint8Array.from(bytes));
        let photo = false;
        for (const raw of pages.values()) {
          const doc = createPage();
          try {
            doc.apply([raw]);
            photo ||= doc.media().includes(sha);
          } finally { doc.free(); }
        }
        return { notes: notebook.all().map(e => e.text).sort(), photo: photo && media.has(sha) };
      } finally { notebook.free(); }
    }, { bytes: [...await readFile(file)], sha });
    assert.deepEqual(recovered, { notes: ["Lot local figé pendant la rotation", "Note arrivée pendant la préparation", "Note locale ajoutée après la coupure", "Note publiée avant la rotation"], photo: true });
    console.log("OK · deux rotations P6 au bureau, ancien accès refusé, accusés perdus repris et écritures hors ligne conservées.");

    await web.unrouteAll({ behavior: "wait" });
    await openBackups(web);
    await web.getByRole("button", { name: "Synchroniser maintenant", exact: true }).click();
    await openBackups(web);
    await web.locator("#cn-reopen-vault").click();
    let dialog = web.getByRole("dialog", { name: "Rouvrir le coffre", exact: true });
    let field = dialog.getByLabel("Nouvelle phrase du carnet");
    await field.waitFor();
    assert.ok(await field.evaluate(node => document.activeElement === node));
    await field.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await web.waitForFunction(() => document.activeElement?.id === "cn-versions" && !document.querySelector("#cn-settings").hidden);

    const lockedDevices = await openDevices(web);
    await lockedDevices.getByRole("button", { name: "Rouvrir le coffre", exact: true }).click();
    dialog = web.getByRole("dialog", { name: "Rouvrir le coffre", exact: true });
    field = dialog.getByLabel("Nouvelle phrase du carnet");
    await field.fill(phrase);
    await field.press("Enter");
    await dialog.getByRole("status").getByText(/Le coffre refuse ce secret/).waitFor();
    assert.equal(await field.getAttribute("aria-invalid"), "true");
    assert.ok(await field.evaluate(node => document.activeElement === node));
    const original = await web.evaluate(async () => (await window.__carnet.store.readSync()).state.revision);
    const broken = `**/sync/${id}/snap/${third.snapshot}`;
    await web.route(broken, route => route.fulfill({ status: 200, body: "enveloppe inutilisable" }));
    await field.fill(lastPhrase);
    await field.press("Enter");
    await dialog.getByRole("status").getByText(/échoue|déchiffre|mal formées/).waitFor();
    assert.deepEqual(await web.evaluate(async id => {
      const { store, core } = window.__carnet;
      return { revision: (await store.readSync()).state.revision, keys: (await store.rotationKeys(id))?.length ?? 0,
        pending: core.all().filter(e => e.text.startsWith("Note web restée")).length };
    }, id), { revision: original, keys: 0, pending: 2 });
    await web.unroute(broken);
    const desktopSize = web.viewportSize();
    await web.setViewportSize({ width: 320, height: 640 });
    assert.ok(await dialog.evaluate(node => node.getBoundingClientRect().width <= innerWidth && node.scrollWidth <= node.clientWidth));
    await web.setViewportSize(desktopSize);
    await dialog.getByRole("button", { name: "Utiliser la clé de récupération" }).click();
    await dialog.getByLabel("Clé de récupération", { exact: true }).fill(recovery);
    await dialog.getByRole("button", { name: "Rouvrir le coffre", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await lockedDevices.getByText("Le coffre du carnet est ouvert.", { exact: true }).waitFor();
    await lockedDevices.getByRole("button", { name: "Fermer", exact: true }).click();
    await syncWeb(web);
    assert.equal(await web.evaluate(async id => (await window.__carnet.store.rotationKeys(id)).length, id), 96);
    // Le trousseau et la différence restent disponibles après un redémarrage du navigateur.
    await web.reload();
    await web.waitForFunction(() => window.__carnet?.store);
    await syncWeb(web);

    freshWeb = await personal(browser, origin);
    await openBackups(freshWeb);
    freshWeb.once("dialog", question => question.accept(id));
    await freshWeb.getByRole("button", { name: "Rejoindre un carnet", exact: true }).click();
    const joining = freshWeb.getByRole("dialog", { name: "Relier cet appareil" });
    await joining.getByLabel("Phrase secrète", { exact: true }).fill(lastPhrase);
    await joining.getByRole("button", { name: "Relier", exact: true }).click();
    await joining.waitFor({ state: "hidden" });
    await syncWeb(freshWeb);
    const verifiedWeb = await freshWeb.evaluate(async ({ sha, webPhoto }) => {
      const { core } = window.__carnet;
      const { getMedia } = await import("/src/carnet/media.ts");
      return { titles: core.all().filter(e => e.text.startsWith("Note web restée")).map(e => e.text).sort(),
        photos: !!await getMedia(sha) && !!await getMedia(webPhoto) };
    }, { sha, webPhoto });
    assert.deepEqual(verifiedWeb, { titles: ["Note web restée dans la file", "Note web restée dans le lot figé"], photos: true });
    console.log("OK · coffre P6 rouvert dans le navigateur, rejet d’un corps altéré, notes et photos conservées après deux rotations.");

    const devices = await openDevices(freshWeb);
    const nameField = devices.getByLabel("Nom de cet appareil");
    assert.ok(await nameField.evaluate(node => document.activeElement === node));
    const desktop = devices.getByRole("listitem").filter({ hasText: "Poste d’écriture" });
    await desktop.locator("time").waitFor();
    await nameField.fill("é".repeat(49));
    await nameField.press("Enter");
    await devices.getByRole("status").getByText(/48 caractères/).waitFor();
    assert.equal(await nameField.getAttribute("aria-invalid"), "true");
    await nameField.fill("Carnet du canapé");
    await nameField.press("Enter");
    await devices.getByRole("status").getByText("Nom enregistré.", { exact: true }).waitFor();
    await devices.getByRole("listitem").filter({ hasText: "Carnet du canapé" }).locator("time").waitFor();
    await nameField.press("Escape");
    await devices.waitFor({ state: "hidden" });
    await freshWeb.waitForFunction(() => document.activeElement?.id === "cn-versions");
    const namedBefore = await freshWeb.evaluate(id => window.__carnet.core.devices(id).find(device => device.name === "Carnet du canapé"), id);
    assert.deepEqual(namedBefore.streams.map(s => s.version), [3]);

    const retiredWebToken = await freshWeb.evaluate(async id => {
      const { loadVault } = await import("/src/carnet/vault-ui.ts");
      const bytes = Uint8Array.from(id.match(/../g), n => parseInt(n, 16));
      const chain = await window.__carnet.store.rotationKeys(id);
      return (await loadVault()).dataToken(bytes, chain);
    }, id);
    const webPhrase = "corail figuier rossignol poudre averse bruyère";
    const obsoleteLink = await freshWeb.evaluate(async () => {
      const { offerPairing } = await import("/src/carnet/pairing.ts");
      return (await offerPairing(window.__carnet.store)).link;
    });
    const obsolete = invitationFields(obsoleteLink);
    const obsoleteClaim = () => fetch(`${backend}${obsolete.path}/claim`, {
      method: "POST", headers: { Authorization: `Bearer ${obsolete.capability}` },
      body: JSON.stringify({ peer: randomBytes(32).toString("hex"), pickup: randomBytes(32).toString("hex") }),
    });
    const action = `**/sync/${id}/rotation`;
    const unreachable = route => route.abort();
    await freshWeb.route(action, unreachable);
    const access = await openDevices(freshWeb);
    const retry = access.getByRole("button", { name: "Vérifier l’état du coffre", exact: true });
    await retry.waitFor();
    await freshWeb.unroute(action, unreachable);
    await retry.click();
    const remove = access.getByRole("button", { name: "Retirer un appareil…", exact: true });
    await access.getByText("Le renouvellement coupe les anciens accès de tous les appareils.", { exact: true }).waitFor();
    await remove.click();
    const rotate = freshWeb.getByRole("dialog", { name: "Renouveler la clé", exact: true });
    await rotate.getByLabel("Clé de récupération", { exact: true }).press("Escape");
    await rotate.waitFor({ state: "hidden" });
    await freshWeb.waitForFunction(() => document.activeElement?.textContent === "Retirer un appareil…");
    await remove.press("Enter");
    await rotate.getByLabel("Clé de récupération", { exact: true }).fill(recovery);
    await rotate.getByLabel("Nouvelle phrase du carnet", { exact: true }).fill(webPhrase);
    const confirmField = rotate.getByLabel("Confirme ta phrase secrète", { exact: true });
    await confirmField.fill("phrase différente");
    const revoke = rotate.getByRole("button", { name: "Couper les anciens accès", exact: true });
    await revoke.click();
    assert.equal(await confirmField.getAttribute("aria-invalid"), "true");
    assert.equal((await status()).version, 3);
    await confirmField.fill(webPhrase);

    const checkStale = route => {
      assert.equal(route.request().method(), "GET", "un formulaire périmé ne peut pas écrire");
      return route.fulfill({ json: { version: 4, generation: "0000000000000004", phase: "pending", snapshot: null } });
    };
    await freshWeb.route(action, checkStale);
    await revoke.click();
    await rotate.getByRole("status").getByText(/L’état du coffre a changé/).waitFor();
    assert.equal((await status()).version, 3);
    await freshWeb.unroute(action, checkStale);

    await freshWeb.route(action, async route => {
      if (route.request().method() !== "POST") return route.continue();
      const accepted = await route.fetch();
      assert.equal(accepted.status(), 204);
      await route.abort();
    });
    await revoke.click();
    await rotate.getByRole("status").getByText(/vérifier l’état de la rotation/).waitFor();
    assert.deepEqual(await status(), { version: 4, generation: "0000000000000004", phase: "pending", snapshot: null });
    assert.equal((await obsoleteClaim()).status, 409);
    assert.equal((await fetch(`${publicBase}?prefix=log%2F`, { headers: { Authorization: `Bearer ${retiredWebToken}` } })).status, 403);
    await freshWeb.unroute(action);

    await freshWeb.reload();
    await freshWeb.waitForFunction(() => window.__carnet?.store);
    const interrupted = await openDevices(freshWeb);
    await interrupted.getByRole("button", { name: "Reprendre la rotation", exact: true }).click();
    const resume = freshWeb.getByRole("dialog", { name: "Reprendre la rotation", exact: true });
    await resume.getByLabel("Clé de récupération", { exact: true }).fill(recovery);
    await resume.getByRole("button", { name: "Reprendre la rotation", exact: true }).click();
    await resume.waitFor({ state: "hidden" });
    await interrupted.getByText("La clé du carnet a été renouvelée.", { exact: true }).waitFor();
    await interrupted.getByRole("button", { name: "Fermer", exact: true }).click();
    const fourth = await status();
    assert.equal(fourth.version, 4);
    assert.equal(fourth.phase, "ready");
    assert.ok(fourth.snapshot);
    await syncWeb(freshWeb);
    const directory = async () => freshWeb.evaluate(async id => {
      const { deviceActivity } = await import("/src/carnet/device-sync.ts");
      const { core, store } = window.__carnet;
      return { names: core.devices(id), activity: [...await deviceActivity(store, id)] };
    }, id);
    const afterRotation = await directory();
    const named = afterRotation.names.filter(device => device.name === "Carnet du canapé");
    assert.equal(named.length, 1);
    assert.equal(named[0].id, namedBefore.id);
    assert.deepEqual(named[0].streams.map(s => s.version).sort(), [3, 4]);
    const currentStream = named[0].streams.find(s => s.version === 4).id;
    assert.ok(new Map(afterRotation.activity).get(currentStream) > 0);
    await syncWeb(freshWeb);
    assert.deepEqual((await directory()).activity, afterRotation.activity);
    assert.equal((await fetch(`${publicBase}/activity`)).status, 403);
    assert.equal((await obsoleteClaim()).status, 404);
    const freshOffer = await openInvitation(freshWeb);
    pairedWeb = await personal(browser, origin);
    await pairedWeb.waitForFunction(() => !localStorage.getItem("carnet.sample"));
    const samePage = new URL(pairedWeb.url());
    samePage.hash = new URL(freshOffer.url).hash;
    await finishPairing(freshOffer.dialog, await acceptInvitation(pairedWeb, samePage.href));
    assert.equal(await pairedWeb.evaluate(async id => (await window.__carnet.store.rotationKeys(id)).length, id), 128);
    await pairedWeb.waitForFunction(() => window.__carnet.core.all().some(e => e.text === "Note web restée dans la file"));
    console.log("OK · invitation invalidée par la rotation, nouvel appareil appairé avec le trousseau v4 et son instantané.");
    // Le bureau installe et vérifie le corps de rotation produit par le navigateur.
    await fresh(["--sync-unlock"], `${webPhrase}\n`);
    await fresh(["--sync"]);
    await fresh(["--export", file]);
    const notes = await page.evaluate(async ({ bytes, id }) => {
      const { createCore } = await import("/src/carnet/core.ts");
      const { restore } = await import("/src/carnet/backup.ts");
      const notebook = await createCore();
      try {
        const { media } = await restore(notebook, Uint8Array.from(bytes));
        return { count: notebook.all().length, images: [...media.keys()].sort(), directory: notebook.devices(id) };
      } finally { notebook.free(); }
    }, { bytes: [...await readFile(file)], id });
    assert.equal(notes.count, 6);
    assert.deepEqual(notes.images, [sha, webPhoto].sort());
    assert.deepEqual(notes.directory.find(device => device.name === "Poste d’écriture").streams.map(s => s.version).sort(), [3, 4]);
    assert.deepEqual(notes.directory.find(device => device.id === namedBefore.id), named[0]);
    console.log("OK · noms web et bureau synchronisés, dates privées, nom conservé après rotation et aucun envoi à vide.");
    console.log("OK · Appareils reliés, retour du focus, formulaire périmé refusé, accès coupés et reprise après coupure.");
    await checkDesktopPairing(browser, freshWeb, dir, native, fourth.version, "Note web restée dans la file", webPhoto);
  } finally {
    await web?.close();
    await freshWeb?.close();
    await pairedWeb?.close();
    await page.close();
    proxy.closeAllConnections();
    await new Promise(resolve => proxy.close(resolve));
  }
}
