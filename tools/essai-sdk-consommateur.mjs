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
 *    sans DOM qui importe `@presse-webgpu/core/signal` et `@presse-webgpu/core` ;
 * 4. Depuis la même archive (Lot 24), type ce projet en mode strict (`NodeNext` puis `bundler`, bibliothèques comprises),
 *    vérifie que deux imports faux sont refusés, construit une application Vite et l'exécute dans Chrome sans fenêtre.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright";
import { build } from "vite";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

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

/** Un consommateur TypeScript strict : les quatre entrées se typent, les imports faux sont refusés. */
async function essaiTypes(projet) {
  fs.writeFileSync(
    path.join(projet, "consommateur.mts"),
    `import { rendreSite, fixtureMaison, type SiteRendu, type OptionsSite } from "@presse-webgpu/core";
import { creerSignal, type Signal } from "@presse-webgpu/core/signal";
import { sceneMaisonLumiere, type PlanScene } from "@presse-webgpu/core/scene";
import { COMPOSITIONS_TYPO, cssEchelleTypo } from "@presse-webgpu/core/typo";

const options: OptionsSite = { origine: "https://a.test", base: "/" };
const { document, collections } = fixtureMaison();
const site: SiteRendu = rendreSite(document, { ...options, collections });
const titre: string | undefined = site.manifeste.pages[0]?.titre;
const prix: number | undefined = document.catalogue?.[0]?.variantes?.[0]?.prix;
const signal: Signal = creerSignal({ friction: 4, seuilVitesse: 0 });
const position: number = signal.instant().position;
const plan: PlanScene = sceneMaisonLumiere(800, 1000, true);
const css: string = cssEchelleTypo(COMPOSITIONS_TYPO.maison);
// Si les types s'étaient dissous en « any », ces lignes passeraient : l'erreur attendue manquerait, donc tsc échouerait.
// @ts-expect-error — une origine est un texte
rendreSite(document, { origine: 3 });
// @ts-expect-error — friction est un nombre
creerSignal({ friction: "forte", seuilVitesse: 0 });
export { titre, prix, position, plan, css };
`,
  );
  const faux = {
    "faux-nom.mts": [`import { nexistePas } from "@presse-webgpu/core/signal";\nexport { nexistePas };\n`, /TS2305/],
    "faux-chemin.mts": [`import * as x from "@presse-webgpu/core/interne";\nexport { x };\n`, /TS2307/],
  };
  for (const [f, [code]] of Object.entries(faux)) fs.writeFileSync(path.join(projet, f), code);
  const tsc = async (module, resolution, fichier) => {
    const base = ["--strict", "--noEmit", "--skipLibCheck", "false", "--target", "ES2022", "--lib", "ES2022,DOM,DOM.Iterable", "--types", "", "--module", module, "--moduleResolution", resolution];
    try {
      await promisify(execFile)(process.execPath, [path.join(RACINE, "node_modules/typescript/bin/tsc"), ...base, fichier], { cwd: projet });
      return "";
    } catch (err) {
      return `${err.stdout}${err.stderr}` || String(err);
    }
  };
  const [nodenext, bundler, ...refus] = await Promise.all([
    tsc("NodeNext", "NodeNext", "consommateur.mts"),
    tsc("ESNext", "bundler", "consommateur.mts"),
    ...Object.keys(faux).map((f) => tsc("NodeNext", "NodeNext", f)),
  ]);
  assert.equal(nodenext, "", "consommateur NodeNext");
  assert.equal(bundler, "", "consommateur bundler");
  Object.values(faux).forEach(([, attendu], i) => assert.match(refus[i], attendu));
  return "TypeScript strict : 4 entrées en NodeNext et bundler, sans skipLibCheck ; imports faux refusés (TS2305, TS2307)";
}

/** Une application Vite bâtie sur l'archive, exécutée dans Chrome ; et ce que coûte l'import du seul signal. */
async function essaiVite(projet) {
  fs.writeFileSync(path.join(projet, "index.html"), `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Essai</title><h1>Titre</h1><script type="module" src="/app.js"></script></html>`);
  fs.writeFileSync(
    path.join(projet, "app.js"),
    `import { COMPOSITIONS_TYPO, cssEchelleTypo } from "@presse-webgpu/core/typo";
import { creerSignal } from "@presse-webgpu/core/signal";
const style = document.head.appendChild(document.createElement("style"));
const regler = (nom) => { style.textContent = cssEchelleTypo(COMPOSITIONS_TYPO[nom]) + "h1 { font-size: var(--presse-role-titre-taille); }"; return getComputedStyle(document.querySelector("h1")).fontSize; };
const s = creerSignal({ friction: 4, seuilVitesse: 0 });
s.lancer(1000, 0); s.echantillonner(500);
window.__test = { noms: Object.keys(COMPOSITIONS_TYPO), tailles: Object.keys(COMPOSITIONS_TYPO).map(regler), position: s.instant().position };
`,
  );
  fs.writeFileSync(path.join(projet, "signal-seul.js"), `export { creerSignal } from "@presse-webgpu/core/signal";\n`);
  const options = { configFile: false, root: projet, logLevel: "silent" };
  const [, seul] = await Promise.all([
    build({ ...options, base: "./", build: { outDir: "dist" } }),
    build({ ...options, build: { write: false, lib: { entry: path.join(projet, "signal-seul.js"), formats: ["es"] } } }),
  ]);
  const { output } = [seul].flat()[0];
  const modules = output.flatMap((c) => Object.keys(c.modules ?? {})).filter((m) => !m.startsWith("\0")).map((m) => path.relative(projet, m).split(path.sep).join("/"));
  const octets = output.reduce((n, c) => n + (c.code?.length ?? 0), 0);
  assert.ok(modules.every((m) => /(?:^signal-seul|dist\/signal|dist\/chunks\/signal-[\w-]+)\.js$/.test(m)), `l'entrée signal tire ${modules.join(", ")}`);
  assert.ok(octets < 15_000, `signal seul : ${octets} o`);

  const serveur = await demarrerServeurStatique(path.join(projet, "dist"), "/");
  const navigateur = await chromium.launch({ channel: "chrome", headless: true }).catch(() => chromium.launch({ headless: true }));
  try {
    const page = await navigateur.newPage();
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(String(e)));
    await page.goto(serveur.url);
    await page.waitForFunction(() => window.__test);
    const t = await page.evaluate(() => window.__test);
    assert.deepEqual(erreurs, []);
    assert.ok(new Set(t.tailles).size > 1, `le réglage ne change rien : ${t.tailles}`);
    assert.ok(t.position > 0);
    return `Vite : application construite et exécutée dans Chrome (titre ${t.noms.map((n, i) => `${n} ${t.tailles[i]}`).join(", ")}) ; signal seul : ${(octets / 1024).toFixed(1)} ko, ${modules.length - 1} module(s) du paquet`;
  } finally {
    await navigateur.close();
    await serveur.fermer();
  }
}

// 1. Construire le SDK
exec(process.execPath, [path.join(RACINE, "tools/build-sdk.mjs")], { cwd: RACINE });

// 2. Vérifier npm pack --dry-run
const dry = exec(NPM, ["pack", "--dry-run", "--json"], { cwd: DOSSIER_SDK });
const meta = JSON.parse(dry)[0];
assert.equal(meta.name, "@presse-webgpu/core");
// 4 entrées et leur morceau commun, 4 déclarations d'entrée, une vingtaine de déclarations dont elles dépendent.
assert.ok(meta.files.length <= 45, `trop de fichiers dans le paquet (${meta.files.length})`);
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
  // Chemins relatifs : le tar de Git Bash prendrait « C: » pour une machine distante.
  exec("tar", ["-xzf", tgzNom, "--strip-components=1", "-C", path.relative(tmp, destPkg).split(path.sep).join("/")], { cwd: tmp });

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

  // Chaque chemin des `exports` existe dans l'archive extraite, et rien n'y renvoie vers les sources du dépôt.
  const pkg = JSON.parse(fs.readFileSync(path.join(destPkg, "package.json"), "utf8"));
  for (const cibles of Object.values(pkg.exports)) for (const c of Object.values(cibles)) assert.ok(fs.existsSync(path.join(destPkg, c)), `exports : ${c} absent`);
  const decls = fs.readdirSync(destPkg, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".d.ts"));
  for (const f of decls) assert.doesNotMatch(fs.readFileSync(path.join(destPkg, f), "utf8"), /from "[^"]*(?:\.ts|\/src\/[^"]*)"/, f);

  const sortie = exec(process.execPath, [scriptTest], { cwd: projet });
  const [types, vite] = await Promise.all([essaiTypes(projet), essaiVite(projet)]);
  console.log(`Essai SDK réussi (${tgzNom}, ${meta.files.length} fichiers, ${(meta.unpackedSize / 1024).toFixed(1)} ko décompressé) :`);
  console.log(`  ✓ ${sortie}`);
  console.log(`  ✓ ${types} (${decls.length} déclarations)`);
  console.log(`  ✓ ${vite}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
