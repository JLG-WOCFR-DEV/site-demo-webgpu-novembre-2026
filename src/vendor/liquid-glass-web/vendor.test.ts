/**
 * liquid-glass-web repris (src/vendor/liquid-glass-web/) : chaque fichier repris est l'original (fins de ligne en LF),
 * plus une ligne d'en-tête ; la licence est là ; aucun ne dépend de React ni de Motion ; le module verre ne charge
 * l'adaptateur qu'à la demande (import dynamique seulement), et aucun autre module de Presse ne l'importe.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ICI = import.meta.dirname;
const RACINE = path.resolve(ICI, "../../..");
const EMPREINTES = JSON.parse(fs.readFileSync(path.join(ICI, "EMPREINTES.json"), "utf8")) as { depot: string; version: string; commit: string; sha256: Record<string, string> };
const ENTETE = "// @ts-nocheck — repris tel quel de pavlonekrasov/liquid-glass-web (voir README.md) ; seule cette ligne est ajoutée.\n";
const lf = (f: string): string => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

test("liquid-glass-web : les fichiers repris sont l'original, plus une ligne d'en-tête", () => {
  assert.equal(EMPREINTES.depot, "https://github.com/pavlonekrasov/liquid-glass-web");
  assert.match(EMPREINTES.commit, /^[0-9a-f]{40} /);
  assert.match(EMPREINTES.version, /^\d+\.\d+\.\d+$/);
  const noms = Object.keys(EMPREINTES.sha256);
  assert.ok(noms.length >= 15 && noms.includes("core/optics.ts") && noms.includes("engines/unionWebgl.ts"));
  for (const nom of noms) {
    const texte = lf(path.join(ICI, nom));
    assert.ok(texte.startsWith(ENTETE), `${nom} : en-tête`);
    const original = texte.slice(ENTETE.length);
    assert.equal(crypto.createHash("sha256").update(original).digest("hex"), EMPREINTES.sha256[nom], `${nom} modifié : le reprendre avec tools/vendor-liquid-glass-web.py`);
    assert.doesNotMatch(original, /from ["'](react|motion)/, `${nom} : ni React ni Motion`);
  }
  // Rien d'autre dans core/ et engines/ que ce qui est repris (un fichier écrit à la main va à la racine du dossier).
  for (const dossier of ["core", "engines"])
    for (const f of fs.readdirSync(path.join(ICI, dossier))) assert.ok(noms.includes(`${dossier}/${f}`), `${dossier}/${f} : pas dans EMPREINTES.json`);
});

test("liquid-glass-web : licence MIT présente, citée dans le README", () => {
  const licence = fs.readFileSync(path.join(ICI, "LICENSE"), "utf8");
  assert.match(licence, /^MIT License/);
  assert.match(licence, /Pavlo Nekrasov/);
  assert.match(fs.readFileSync(path.join(ICI, "README.md"), "utf8"), /licence MIT/);
});

test("liquid-glass-web : le module verre ne charge l'adaptateur qu'à la demande", () => {
  const src = fs.readFileSync(path.join(RACINE, "src/presse/verre.ts"), "utf8");
  assert.doesNotMatch(src, /^import [^;]*vendor\/liquid-glass-web/m, "aucun import statique");
  assert.match(src, /import\("\.\.\/vendor\/liquid-glass-web\/surface\.ts"\)/, "import dynamique au chemin littéral (un morceau Vite à part)");
  const autres = fs.readdirSync(path.join(RACINE, "src/presse")).filter((f) => f.endsWith(".ts") && f !== "verre.ts" && !f.endsWith(".test.ts"));
  for (const f of autres) assert.doesNotMatch(fs.readFileSync(path.join(RACINE, "src/presse", f), "utf8"), /vendor\/liquid-glass-web/, f);
});
