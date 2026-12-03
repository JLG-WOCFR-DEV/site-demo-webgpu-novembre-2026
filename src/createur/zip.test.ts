import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, zipBytes } from "./zip.ts";

test("crc32 : valeur de référence", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("l'archive s'ouvre avec les noms UTF-8 et les contenus intacts", (t) => {
  // Sous Windows, libarchive est livré avec le système et lit les noms ZIP en UTF-8.
  const windows = process.platform === "win32";
  const extracteur = windows ? join(process.env.SystemRoot!, "System32", "tar.exe") : "unzip";
  try {
    execFileSync(extracteur, [windows ? "--version" : "-v"], { stdio: "ignore" });
  } catch {
    return t.skip(`extracteur absent (${extracteur})`);
  }
  const dir = mkdtempSync(join(tmpdir(), "zip-"));
  const bin = new Uint8Array(300).map((_, i) => (i * 37) & 255);
  writeFileSync(join(dir, "a.zip"), zipBytes([
    { name: "index.html", data: new TextEncoder().encode("<p>Été</p>") },
    { name: "assets/données.bin", data: bin },
  ]));
  execFileSync(extracteur, windows ? ["-xf", "a.zip"] : ["-q", "a.zip"], { cwd: dir });
  assert.equal(readFileSync(join(dir, "index.html"), "utf8"), "<p>Été</p>");
  assert.deepEqual(new Uint8Array(readFileSync(join(dir, "assets/données.bin"))), bin);
});
