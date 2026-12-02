import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer, request } from "node:http";
import { join, resolve } from "node:path";

export async function checkRotation(browser, origin, backend, provision, dir, native) {
  const page = await browser.newPage();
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
  } finally {
    await page.close();
    proxy.closeAllConnections();
    await new Promise(resolve => proxy.close(resolve));
  }
}
