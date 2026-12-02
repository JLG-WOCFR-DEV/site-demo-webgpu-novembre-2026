// Exécuter avec Node et le binaire Rust compilé sur cet OS.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import initVault, {
  openBackup,
  sealBackup,
} from "../../src/carnet/vault/vault.js";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createCore, createPage, dayPlace } from "../../src/carnet/core.ts";
import { backup, backupFromState, restore, unzip, zip } from "../../src/carnet/backup.ts";

const binary = resolve(process.argv[2] ?? "target/debug/carnet-desktop");
const dir = mkdtempSync(join(tmpdir(), "carnet-bureau-"));
const command = (db, args, input) =>
  execFileSync(binary, args, {
    env: { ...process.env, CARNET_DESKTOP_DB: join(dir, db) },
    stdio: "pipe",
    input,
  });
const run = (...args) => command("journal.sqlite3", args);

try {
  const wasm = readFileSync(
    new URL("../../src/carnet/wasm/carnet_bg.wasm", import.meta.url),
  );
  const web = await createCore(wasm);
  const id = web.add(dayPlace("2026-11-30"), {
    text: "Tâche écrite sur le Web",
  });
  web.setHighlight(id, 4);
  const page = createPage();
  const key = "day:2026-11-30";
  page.addStroke(
    "encre",
    "#123456",
    2,
    0,
    0,
    500,
    new Float32Array([0, 0, 0.2, 4, 10, 0.8]),
  );
  const photo = readFileSync(
    new URL("../../public/carnet/icon-192.png", import.meta.url),
  );
  const sha = createHash("sha256").update(photo).digest("hex");
  page.addPhoto(sha, 1, true, 10, 10, 500, 0, 1);
  const src = join(dir, "web.carnet"),
    dest = join(dir, "bureau.carnet");
  const { bytes } = await backup(
    web,
    new Map([[key, page]]),
    new Map([[sha, photo]]),
  );
  writeFileSync(src, bytes);
  run("--import", src);
  run("--import", src);
  const memo = join(dir, "mémo.md");
  writeFileSync(memo, "Note du bureau · été");
  run("--import", memo);
  const calendar = join(dir, "rdv.ics");
  writeFileSync(
    calendar,
    "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:atelier\r\nDTSTART;VALUE=DATE:20261128\r\nSUMMARY:Visiter l’atelier\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
  );
  run("--import", calendar);
  run("--import", calendar);
  const corrupt = await unzip(bytes);
  corrupt.get("media/" + sha)[0] ^= 1;
  writeFileSync(src, zip([...corrupt].map(([name, data]) => ({ name, data }))));
  assert.throws(() => run("--import", src));
  run("--export", dest);
  const restored = await createCore(wasm);
  const result = await restore(restored, readFileSync(dest));
  assert.equal(restored.all().length, 3);
  assert.equal(restored.get(id).hl, 4);
  assert.ok(restored.all().some((e) => e.text === "Note du bureau · été"));
  assert.ok(
    restored
      .all()
      .some(
        (e) => e.text === "Visiter l’atelier" && e.place.day === "2026-11-28",
      ),
  );
  const restoredPage = createPage();
  restoredPage.apply([result.pages.get(key)]);
  assert.deepEqual(restoredPage.items(), page.items());
  assert.deepEqual(Buffer.from(result.media.get(sha)), photo);
  await initVault({
    module_or_path: readFileSync(
      new URL("../../src/carnet/vault/vault_bg.wasm", import.meta.url),
    ),
  });
  const phrase = "carnet étang plume érable fenêtre coton lune";
  const encrypted = join(dir, "secret.chiffree.carnet");
  const wrapped = join(dir, "secret.zip");
  const partial = join(dir, "partiel.carnet");
  const partialDb = "partiel.sqlite3";
  writeFileSync(partial, (await backupFromState(
    web.encodeState(), 1, new Map([[key, page.encodeState()]]), new Map(), { missingMedia: 1 },
  )).bytes);
  assert.match(command(partialDb, ["--import", partial]).toString(), /1 photo manquante dans cette copie/);
  command(partialDb, ["--export", partial]);
  const readManifest = async path =>
    JSON.parse(new TextDecoder().decode((await unzip(readFileSync(path))).get("manifest.json")));
  assert.equal((await readManifest(partial)).missingMedia, 1);
  command(partialDb, ["--import", dest]);
  const local = new DatabaseSync(join(dir, partialDb));
  local.prepare("UPDATE media SET bytes=? WHERE sha=?").run(Buffer.alloc(photo.length), sha);
  local.close();
  command(partialDb, ["--export", encrypted, "--phrase-stdin"], phrase);
  const partialBook = await createCore(wasm);
  const partialCopy = await restore(partialBook, openBackup(readFileSync(encrypted), phrase));
  try {
    assert.equal(partialBook.get(id).text, web.get(id).text);
    assert.equal(partialCopy.manifest.missingMedia, 1);
    assert.equal(partialCopy.media.has(sha), false);
  } finally { partialBook.free(); }
  command(partialDb, ["--import", dest]);
  command(partialDb, ["--export", partial]);
  assert.equal((await readManifest(partial)).missingMedia, undefined);
  assert.deepEqual(Buffer.from((await unzip(readFileSync(partial))).get(`media/${sha}`)), photo);
  const checkDb = "autre.sqlite3";
  const sealed = sealBackup(bytes, phrase, randomBytes(40));
  writeFileSync(
    wrapped,
    zip([{ name: "secret.chiffree.carnet", data: sealed }]),
  );
  assert.throws(() =>
    command(checkDb, ["--import", wrapped, "--phrase-stdin"], "incorrect"),
  );
  command(checkDb, ["--import", wrapped, "--phrase-stdin"], phrase);
  command(checkDb, ["--export", encrypted, "--phrase-stdin"], phrase);
  const reopened = await createCore(wasm);
  const decrypted = await restore(
    reopened,
    openBackup(readFileSync(encrypted), phrase),
  );
  assert.equal(reopened.get(id).text, web.get(id).text);
  assert.deepEqual(Buffer.from(decrypted.media.get(sha)), photo);
  reopened.free();
  console.log(
    "OK · Web → bureau → Web, doublons, agenda, pression, sauvegardes chiffrées, copie partielle et réparation d’une photo.",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
