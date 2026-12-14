import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse } from "node-html-parser";
import { rendreSiteCreateur } from "./site.ts";
import { SITES_REFERENCE } from "./sites-reference.ts";
import { ecrireSiteAtomique, trouverBinairePresseCli } from "../vitrine/site-disque.ts";

describe("createur/sites-reference — 5 sites vitrines multipages complémentaires à Maison (Lot 21)", () => {
  it("génère, valide avec presse-cli et contrôle l'accessibilité sans JS pour Forma, Chromatic, Abysses, Orbital et Mémoire", () => {
    assert.equal(SITES_REFERENCE.length, 5);
    const binaire = trouverBinairePresseCli();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-6sites-"));

    try {
      for (const modele of SITES_REFERENCE) {
        const site = modele.construire();
        const rendu = rendreSiteCreateur(site, {
          origine: "https://sites.exemple.test",
          base: `/${modele.id}/`,
        });

        assert.equal(rendu.manifeste.pages.length, 3, `${modele.id} doit avoir 3 pages`);
        for (const page of rendu.manifeste.pages) {
          const dom = parse(rendu.fichiers[page.fichier]!);
          assert.equal(dom.querySelector("html")?.getAttribute("lang"), "fr");
          assert.ok(dom.querySelector("main#contenu"), `main manquant sur ${modele.id}/${page.fichier}`);
          assert.ok(dom.querySelectorAll("h1").length >= 1, `h1 manquant sur ${modele.id}/${page.fichier}`);
          assert.equal(
            dom.querySelector('link[rel="canonical"]')?.getAttribute("href"),
            page.canonique,
          );
          for (const img of dom.querySelectorAll("img")) {
            assert.notEqual(img.getAttribute("alt"), undefined, `alt manquant sur ${modele.id}/${page.fichier}`);
          }
        }

        const res = ecrireSiteAtomique(rendu, path.join(tmp, modele.id), {
          verifierRust: binaire ? "obligatoire" : "auto",
        });
        assert.equal(res.pages, 3);
        if (binaire) {
          assert.equal(res.verificationRust, "valide", `presse-cli doit valider ${modele.id}`);
        }
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
