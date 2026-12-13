import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TEMPLATES } from "./templates.ts";
import { rendreSiteCreateur } from "./site.ts";
import { ecrireSiteAtomique, trouverBinairePresseCli } from "../vitrine/site-disque.ts";

describe("createur/site — contrat multipage v1 étendu au Créateur (Lot 21)", () => {
  it("rend le portfolio multi-pages (4 pages), génère manifeste/sitemap et passe presse-cli verifier-site", () => {
    const portfolio = TEMPLATES.find((t) => t.id === "portfolio")!.make();
    const rendu = rendreSiteCreateur(portfolio, {
      origine: "https://folio.exemple.test",
      base: "/folio/",
    });

    assert.equal(rendu.manifeste.version, 1);
    assert.equal(rendu.manifeste.pages.length, 4);
    assert.ok("index.html" in rendu.fichiers);
    assert.ok("le-pont.html" in rendu.fichiers);
    assert.ok("yosemite.html" in rendu.fichiers);
    assert.ok("le-jardin.html" in rendu.fichiers);
    assert.ok("manifeste.json" in rendu.fichiers);
    assert.ok("sitemap.xml" in rendu.fichiers);
    assert.ok("404.html" in rendu.fichiers);

    // Déterminisme strict sur deux rendus consécutifs.
    const rendu2 = rendreSiteCreateur(portfolio, {
      origine: "https://folio.exemple.test",
      base: "/folio/",
    });
    assert.deepEqual(rendu, rendu2);

    // Écriture atomique + validation native Rust si presse-cli est compilé.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-createur-site-"));
    try {
      const binaire = trouverBinairePresseCli();
      const res = ecrireSiteAtomique(rendu, path.join(tmp, "folio"), {
        verifierRust: binaire ? "obligatoire" : "auto",
      });
      assert.equal(res.pages, 4);
      if (binaire) {
        assert.equal(res.verificationRust, "valide");
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
