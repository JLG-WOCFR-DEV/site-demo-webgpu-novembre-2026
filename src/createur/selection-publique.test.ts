import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ecrireSelectionPublique } from "./selection-disque.ts";
import { choisirSites, FICHIERS_RACINE, genererSommaireSelection, type SiteMesure } from "./selection-publique.ts";

const site = (id: string, n: number, ext = ".jpg"): SiteMesure => ({
  id, nom: id, description: `<${id}>`, pages: [{ chemin: "", titre: id }, { chemin: "b.html", titre: "B" }], fichiers: Array.from({ length: n }, (_, i) => `${i}${ext}`), octets: n,
});

describe("createur/selection-publique — le choix sous plafond", () => {
  it("compte chaque dossier en entier et saute un site trop gros sans perdre les suivants", () => {
    const c = choisirSites([site("a", 10), site("b", 50), site("c", 8)], { plafondFichiers: 30 });
    assert.deepEqual(c.inclus.map((s) => s.id), ["a", "c"]);
    assert.equal(c.fichiers, 18 + FICHIERS_RACINE);
    assert.match(c.exclusions[0]!.raison, /50 fichiers/);
  });

  it("exclut un site dont la cible refuse un format, au lieu d'inventer un substitut", () => {
    const c = choisirSites([site("a", 3, ".glb"), site("b", 3)], { formatsRefuses: [".GLB"] });
    assert.deepEqual(c.inclus.map((s) => s.id), ["b"]);
    assert.match(c.exclusions[0]!.raison, /\.glb/);
  });

  it("le sommaire ne lie que les sites inclus et échappe leurs textes", () => {
    const html = genererSommaireSelection([site("a", 1)], { origine: "https://x.test", base: "/" });
    assert.match(html, /href="\.\/a\/b\.html"/);
    assert.ok(html.includes("&lt;a&gt;") && !html.includes("<a>"));
  });
});

describe("createur/selection-disque — l'écriture", () => {
  it("écrit un site complet, compte les fichiers réels, se remplace elle-même et refuse un dossier étranger", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-selection-"));
    try {
      const sortie = path.join(tmp, "s");
      const options = { origine: "https://selection.exemple.test", sites: ["orbital"] as const, verifierRust: "desactive" as const };
      const r = await ecrireSelectionPublique(sortie, options);
      const presents = fs.readdirSync(sortie, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length;
      assert.equal(r.fichiers, presents, "le rapport compte ce qui est sur le disque");
      const accueil = fs.readFileSync(path.join(sortie, "orbital/index.html"), "utf8");
      assert.match(accueil, /<link rel="stylesheet" href="\.\/scripts\/site-/, "la page a sa feuille");
      assert.match(accueil, /<script type="module" src="\.\/scripts\/site\.js"/, "la page a ses effets");
      assert.doesNotMatch(accueil, /<x-/, "les composants sont déroulés");
      for (const f of ["models/vase.glb", "msdf/display.json", "sdf/text.webp"]) assert.ok(fs.existsSync(path.join(sortie, "orbital", f)), f);

      await ecrireSelectionPublique(sortie, options);
      fs.writeFileSync(path.join(sortie, "notes.txt"), "à garder");
      await assert.rejects(ecrireSelectionPublique(sortie, options), /notes\.txt/);
      assert.equal(fs.readFileSync(path.join(sortie, "notes.txt"), "utf8"), "à garder");
      assert.deepEqual(fs.readdirSync(tmp), ["s"], "aucun dossier temporaire oublié");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
