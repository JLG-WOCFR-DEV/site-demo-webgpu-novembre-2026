import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { acceptInvitation, invitationFields, openInvitation } from "./check-pairing.mjs";

const code = dialog => dialog.locator(".cn-pair-code");
const confirm = dialog => dialog.getByRole("button", { name: "Les codes correspondent", exact: true });

function nativePairing(command, database) {
  const child = spawn(resolve("target/debug/carnet-desktop"), [command], {
    env: { ...process.env, CARNET_DESKTOP_DB: database },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const input = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let errors = "";
  child.stderr.setEncoding("utf8").on("data", chunk => { errors = (errors + chunk).slice(-2000); });
  child.stdin.on("error", () => {});
  const closed = new Promise(resolve => {
    child.once("close", resolve);
    child.once("error", error => { errors = error.message; resolve(null); });
  });
  const limited = async promise => {
    let timer;
    try {
      return await Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error(`Le bureau ne répond pas à ${command}. ${errors}`)), 30_000);
      })]);
    } finally { clearTimeout(timer); }
  };
  const read = async () => {
    const reply = await limited(input.next());
    assert.ok(!reply.done, `Sortie du bureau interrompue. ${errors}`);
    return reply.value;
  };
  return {
    send: line => child.stdin.write(`${line}\n`),
    read,
    code: async () => {
      const line = await read();
      const match = /^Code de vérification · (\d{4} \d{4})$/.exec(line);
      assert.ok(match, "Le bureau doit afficher son code de vérification.");
      return match[1];
    },
    finish: async (line, expected = 0) => {
      child.stdin.end(`${line}\n`);
      assert.equal(await limited(closed), expected, errors || `${command} a échoué.`);
    },
    close: async () => { child.kill(); await limited(closed); },
  };
}

function localLink(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const row = db.prepare("SELECT state FROM device_link WHERE id=1").get();
    return row && JSON.parse(Buffer.from(row.state).toString());
  } finally { db.close(); }
}

export async function checkDesktopPairing(browser, webOwner, dir, native, version, note, sha) {
  const filename = "appairage-bureau.sqlite3";
  const database = join(dir, filename);
  const invitation = await openInvitation(webOwner);
  const nativeClaim = nativePairing("--sync-pair-join", database);
  try {
    nativeClaim.send(invitation.url);
    const sas = await nativeClaim.code();
    assert.equal(sas, await code(invitation.dialog).innerText());
    assert.equal(localLink(database), undefined);
    await confirm(invitation.dialog).click();
    await nativeClaim.finish(sas);
    await invitation.dialog.waitFor({ state: "hidden" });
    const { book } = invitationFields(invitation.url);
    const link = localLink(database);
    assert.equal(Buffer.from(link.nb).toString("hex"), book);
    assert.deepEqual(link.keyring.map(([n]) => n), Array.from({ length: version }, (_, i) => version - i));
  } finally { await nativeClaim.close(); }

  const archive = join(dir, "appairage-bureau.carnet");
  await native(["--export", archive], "", filename);
  const restored = await webOwner.evaluate(async ({ bytes, note, sha }) => {
    const { createCore } = await import("/src/carnet/core.ts");
    const { restore } = await import("/src/carnet/backup.ts");
    const book = await createCore();
    try {
      const { media } = await restore(book, Uint8Array.from(bytes));
      return { note: book.all().some(e => e.text === note), photo: media.has(sha) };
    } finally { book.free(); }
  }, { bytes: [...await readFile(archive)], note, sha });
  assert.deepEqual(restored, { note: true, photo: true });

  const webReceiver = await browser.newPage();
  const nativeOffer = nativePairing("--sync-pair-offer", database);
  try {
    const incoming = await acceptInvitation(webReceiver, await nativeOffer.read());
    const sas = await nativeOffer.code();
    assert.equal(sas, await code(incoming).innerText());
    await confirm(incoming).click();
    await nativeOffer.finish(sas);
    await incoming.waitFor({ state: "hidden" });
    await webReceiver.waitForFunction(text => window.__carnet.core.all().some(e => e.text === text), note);
    await webReceiver.waitForFunction(async sha => (await import("/src/carnet/media.ts")).getMedia(sha), sha);
  } finally { await Promise.all([nativeOffer.close(), webReceiver.context().close()]); }

  const refused = await browser.newPage();
  const refusedOffer = nativePairing("--sync-pair-offer", database);
  try {
    const incoming = await acceptInvitation(refused, await refusedOffer.read());
    const sas = await refusedOffer.code();
    await refusedOffer.finish(sas === "0000 0000" ? "0000 0001" : "0000 0000", 1);
    await confirm(incoming).click();
    await incoming.getByRole("status").getByText(/expiré ou a été annulée/).waitFor();
    assert.equal(await refused.evaluate(() => localStorage.getItem("carnet.sync.v1")), null);
  } finally { await Promise.all([refusedOffer.close(), refused.context().close()]); }
  console.log("OK · appairage P6 web et bureau dans les deux sens, trousseau courant, note, photo et refus d’un code différent.");
}
