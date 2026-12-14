#!/usr/bin/env node
/**
 * Presse — preuve du paquet distribuable dans un projet consommateur vierge (Lot 22a).
 *
 *   npm run essai:sdk
 *
 * 1. Construit `packages/presse-sdk/dist/` via `tools/build-sdk.mjs` ;
 * 2. Exécute `npm pack --dry-run` puis `npm pack` dans un dossier temporaire ;
 * 3. Crée un projet consommateur vierge hors du dépôt, installe l'archive `.tgz` réelle
 *    (`tar -xzf`) dans `node_modules/@presse-webgpu/core`, et exécute un script ESM vierge
 *    sans DOM qui importe `@presse-webgpu/core/signal` et `@presse-webgpu/core`.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOSSIER_SDK = path.join(RACINE, "packages/presse-sdk");
const NPM = process.platform === "win32" ? "npm.cmd" : "npm";

function exec(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    shell: process.platform === "win32" && cmd.endsWith(".cmd"),
    ...opts,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Échec (${res.status}) : ${cmd} ${args.join(" ")}\n${res.stdout}\n${res.stderr}`);
  }
  return (res.stdout ?? "").trim();
}

// 1. Construire le SDK
exec(process.execPath, [path.join(RACINE, "tools/build-sdk.mjs")], { cwd: RACINE });

// 2. Vérifier npm pack --dry-run
const dry = exec(NPM, ["pack", "--dry-run", "--json"], { cwd: DOSSIER_SDK });
const meta = JSON.parse(dry)[0];
assert.equal(meta.name, "@presse-webgpu/core");
assert.ok(meta.files.length <= 20, `trop de fichiers dans le paquet (${meta.files.length})`);
assert.ok(meta.unpackedSize < 600_000, `paquet trop lourd (${meta.unpackedSize} o)`);
assert.ok(meta.files.some((f) => f.path === "dist/index.js"));
assert.ok(meta.files.some((f) => f.path === "dist/signal.js"));
assert.ok(meta.files.some((f) => f.path === "dist/scene.js"));
assert.ok(meta.files.some((f) => f.path === "dist/echelle-typo.js"));

// 3. Empaqueter dans un dossier temporaire et tester dans un projet vierge hors dépôt
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-consommateur-"));
try {
  const tgzNom = exec(NPM, ["pack", "--pack-destination", tmp], { cwd: DOSSIER_SDK })
    .split(/\r?\n/)
    .at(-1)
    .trim();
  const tgzChemin = path.join(tmp, tgzNom);
  assert.ok(fs.existsSync(tgzChemin), `archive introuvable : ${tgzChemin}`);

  const projet = path.join(tmp, "site-vierge");
  const destPkg = path.join(projet, "node_modules/@presse-webgpu/core");
  fs.mkdirSync(destPkg, { recursive: true });
  fs.writeFileSync(
    path.join(projet, "package.json"),
    JSON.stringify({ name: "site-consommateur-test", private: true, type: "module" }, null, 2),
    "utf8",
  );

  // Extraire le .tgz réel (tar est intégré sous Windows 10/11, Linux et macOS)
  exec("tar", ["-xzf", tgzChemin, "--strip-components=1", "-C", destPkg]);

  // Script consommateur SSR pur (aucun accès DOM, hors dépôt)
  const scriptTest = path.join(projet, "verifier.mjs");
  fs.writeFileSync(
    scriptTest,
    `import assert from "node:assert/strict";
import { creerSignal } from "@presse-webgpu/core/signal";
import { sceneMaisonLumiere } from "@presse-webgpu/core/scene";
import { COMPOSITIONS_TYPO, cssEchelleTypo } from "@presse-webgpu/core/typo";
import { fixtureMaison, rendreSite } from "@presse-webgpu/core";

assert.equal(typeof globalThis.window, "undefined");
assert.equal(typeof globalThis.document, "undefined");

// 1. Signal ciblé 60 vs 144 Hz
const s60 = creerSignal({ friction: 4, seuilVitesse: 0 });
const s144 = creerSignal({ friction: 4, seuilVitesse: 0 });
s60.lancer(1000, 0);
s144.lancer(1000, 0);
for (let i = 1; i <= 60; i++) s60.echantillonner((1000 * i) / 60);
for (let i = 1; i <= 144; i++) s144.echantillonner((1000 * i) / 144);
assert.ok(Math.abs(s60.instant().position - s144.instant().position) < 1e-6);

// 2. Scène et typographie ciblées
assert.equal(sceneMaisonLumiere(800, 1000, true).ordre.length, 4);
assert.ok(cssEchelleTypo(COMPOSITIONS_TYPO.maison).includes("--presse-role-titre-taille:"));

// 3. Génération multipage complète
const { document: doc, collections } = fixtureMaison();
const site = rendreSite(doc, { origine: "https://externe.exemple.test", base: "/boutique/", collections });
assert.equal(site.manifeste.pages.length, 4);
assert.ok(site.fichiers["produits/alba/index.html"].includes("https://externe.exemple.test/boutique/produits/alba/"));
console.log("OK consommateur externe : " + site.manifeste.pages.length + " pages générées sans DOM.");
`,
    "utf8",
  );

  const sortie = exec(process.execPath, [scriptTest], { cwd: projet });
  console.log(`Essai SDK réussi (${tgzNom}, ${meta.files.length} fichiers, ${(meta.unpackedSize / 1024).toFixed(1)} ko décompressé) :`);
  console.log(`  ✓ ${sortie}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
