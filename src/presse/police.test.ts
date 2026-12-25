import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { plageUtile, signesUtiles } from "./police.ts";

/** Les fichiers qu'une feuille Fontsource installée fournit pour ce texte. */
const fichiers = (feuille: string, texte: string) =>
  [...fs.readFileSync(`node_modules/${feuille}`, "utf8").matchAll(/@font-face\s*\{[^}]*\}/g)]
    .filter(([r]) => plageUtile(/unicode-range:([^;}]*)/.exec(r)?.[1] ?? "", texte))
    .map(([r]) => /files\/([\w-]+)\.woff2/.exec(r)![1]!);

describe("les fichiers de police", () => {
  it("un texte français ne prend que le fichier latin, une flèche ajoute celui des signes", () => {
    for (const [feuille, nom] of [
      ["@fontsource-variable/archivo/wdth.css", "archivo-%-wdth-normal"],
      ["@fontsource/cormorant-garamond/500.css", "cormorant-garamond-%-500-normal"],
      ["@fontsource/ibm-plex-mono/400.css", "ibm-plex-mono-%-400-normal"],
    ] as const) {
      const de = (...l: string[]) => l.map((s) => nom.replace("%", s));
      assert.deepEqual(fichiers(feuille, "Le cœur à l’été, « 12 € »"), de("latin"));
      assert.deepEqual(fichiers(feuille, "Voir →"), de("latin", "extra"));
    }
  });
  it("les espaces ne demandent rien", () => {
    assert.equal(signesUtiles(" \u00a0\u202f"), "a");
    assert.equal(signesUtiles("un mot"), "unmot");
    assert.equal(plageUtile("U+20, U+400-45F", "un mot"), false);
    assert.equal(plageUtile("", "un mot"), true);
  });
});
