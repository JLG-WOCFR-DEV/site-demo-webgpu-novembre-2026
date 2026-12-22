import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { AtlasTitres, CLE_CASSE, cleTitre, premierePolice, type Lecture, type MsdfMeta } from "./atlas-titres.ts";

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

test("chaque planche de display.json existe, et ses glyphes restent dans sa colonne", () => {
  const colonnes = Object.values(meta.fonts).sort((a, b) => a.planche.x - b.planche.x);
  assert.ok(meta.fonts[CLE_CASSE], "la casse de plomb a sa planche");
  colonnes.forEach((f, i) => {
    assert.ok(fs.existsSync(`public/msdf/${f.planche.fichier}`), f.planche.fichier);
    const fin = colonnes[i + 1]?.planche.x ?? meta.width;
    for (const [c, [x, y, l, h]] of Object.entries(f.chars)) assert.ok(x >= f.planche.x && x + l <= fin && y + h <= meta.height, `${f.planche.fichier} ${c}`);
  });
});

test("AtlasTitres : rien sans titre, une lecture par planche, jamais deux fois", async () => {
  const lus: string[] = [];
  const lire: Lecture = async (chemin) => {
    lus.push(chemin);
    return (chemin.endsWith(".json") ? meta : new Blob([chemin])) as never;
  };
  const a = new AtlasTitres(lire);
  assert.deepEqual(await a.demander([]), []);
  assert.deepEqual(lus, []);
  const [x, y] = await Promise.all([a.demander(["800|100", "700|62"]), a.demander(["800|100"])]);
  assert.deepEqual([...x, ...y].map((p) => p.cle), ["800|100"]);
  assert.deepEqual(await a.demander(["800|100"]), []);
  assert.deepEqual(lus, ["./msdf/display.json", "./msdf/800-100.webp"]);
});

test("AtlasTitres : une planche introuvable laisse les titres au SDF simple", async () => {
  const a = new AtlasTitres((async (c: string) => {
    if (c.endsWith(".json")) return meta;
    throw new Error("404");
  }) as Lecture);
  assert.deepEqual(await a.demander(["900|125"]), []);
});
