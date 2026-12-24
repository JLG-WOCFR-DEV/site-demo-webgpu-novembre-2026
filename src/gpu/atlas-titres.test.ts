import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { ATLAS_LETTRES } from "../createur/fichiers-site.ts";
import { AtlasTitres, CLE_CASSE, cleTitre, premierePolice, type Lecture, type LettresVoulues, type MsdfMeta } from "./atlas-titres.ts";

const style = (o: Partial<Parameters<typeof cleTitre>[0]>) => ({ fontFamily: '"Archivo Variable", Arial, sans-serif', fontWeight: "800", fontStretch: "100%", fontVariationSettings: "normal", fontSize: "48px", fontStyle: "normal", ...o });
const meta = JSON.parse(fs.readFileSync("public/msdf/display.json", "utf8")) as MsdfMeta;

test("cleTitre : seulement les grands titres droits en Archivo", () => {
  assert.equal(cleTitre(style({})), "800|100");
  assert.equal(cleTitre(style({ fontWeight: "900", fontVariationSettings: '"wdth" 125' })), "900|125");
  assert.equal(cleTitre(style({ fontFamily: "Archivo, serif" })), "800|100");
  // La même graisse dans une autre police : ses lettres ne sont pas dans l'atlas.
  assert.equal(cleTitre(style({ fontFamily: '"Bodoni Moda Variable", Archivo, serif' })), null);
  assert.equal(cleTitre(style({ fontFamily: "Archivo Black" })), null);
  assert.equal(cleTitre(style({ fontSize: "17px" })), null);
  assert.equal(cleTitre(style({ fontStyle: "italic" })), null);
  assert.equal(premierePolice(" 'IBM Plex Mono' , monospace"), "ibm plex mono");
});

test("chaque planche existe, part avec les exports, et porte chaque lettre une seule fois", () => {
  assert.ok(meta.fonts[CLE_CASSE], "la casse de plomb a sa planche");
  const fichiers = Object.values(meta.fonts).flatMap((f) => f.planches.map((p) => p.fichier));
  assert.deepEqual(ATLAS_LETTRES.filter((f) => /^msdf\/.*webp$/.test(f)).sort(), fichiers.map((f) => `msdf/${f}`).sort());
  for (const f of fichiers) assert.ok(fs.existsSync(`public/msdf/${f}`), f);
  for (const f of Object.values(meta.fonts)) {
    assert.equal(f.planches.map((p) => p.lettres).join("").length, Object.keys(f.chars).length);
    for (const p of f.planches) for (const c of p.lettres) assert.ok(f.chars[c]![0] >= p.x && f.chars[c]![1] >= p.y, `${p.fichier} ${c}`);
  }
});

const voulues = (...paires: [string, string][]): LettresVoulues => new Map(paires.map(([k, t]) => [k, new Set(t)]));

test("AtlasTitres : rien sans titre, seulement les planches des lettres voulues, jamais deux fois", async () => {
  const lus: string[] = [];
  const lire: Lecture = async (chemin) => {
    lus.push(chemin);
    return (chemin.endsWith(".json") ? meta : new Blob([chemin])) as never;
  };
  const a = new AtlasTitres(lire);
  assert.deepEqual(await a.demander(new Map()), []);
  assert.deepEqual(lus, []);
  const [x, y] = await Promise.all([a.demander(voulues(["800|100", "Éclat"], ["700|62", "abc"])), a.demander(voulues(["800|100", "été →"]))]);
  assert.deepEqual([...x, ...y].map((p) => p.planche.fichier), ["800-100.webp"]);
  a.poser(x[0]!);
  assert.ok(a.glyphes("800|100")!["é"] && !a.glyphes("800|100")!["2"]);
  assert.deepEqual((await a.demander(voulues(["800|100", "été 2026"]))).map((p) => p.planche.fichier), ["800-100-chiffres.webp"]);
  assert.deepEqual((await a.demander(voulues(["800|100", "Señor"]))).map((p) => p.planche.fichier), ["800-100-rares.webp"]);
  assert.deepEqual(await a.demander(voulues(["800|100", "été 2026"])), []);
  assert.equal(lus.length, 4);
});

test("AtlasTitres : une planche introuvable laisse les titres au SDF simple", async () => {
  const a = new AtlasTitres((async (c: string) => {
    if (c.endsWith(".json")) return meta;
    throw new Error("404");
  }) as Lecture);
  assert.deepEqual(await a.demander(voulues(["900|125", "Presse"])), []);
});
