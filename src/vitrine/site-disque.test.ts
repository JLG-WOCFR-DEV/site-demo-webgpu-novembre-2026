import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fixtureMaison, rendreSite } from "./site.ts";
import { documentDe } from "./modele.ts";
import { PREREGLAGES } from "./prereglages.ts";
import {
  construireSiteVitrine,
  demarrerServeurStatique,
  ecrireSiteAtomique,
  trouverBinairePresseCli,
  verifierCheminsSite,
} from "./site-disque.ts";

function dossierTemporaire(prefixe: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `presse-${prefixe}-`));
}

describe("vitrine/site-disque — écriture atomique, Rust verifier-site et serveur HTTP (Lot 11b)", () => {
  it("refuse les chemins dangereux (traversée .., chemin absolu, collision de casse)", () => {
    assert.throws(() => verifierCheminsSite({ "../hors.html": "x" }), /interdit/);
    assert.throws(() => verifierCheminsSite({ "/absolu.html": "x" }), /non sûr/);
    assert.throws(
      () => verifierCheminsSite({ "produits/Alba/index.html": "a", "produits/alba/index.html": "b" }),
      /Collision de casse/,
    );
  });

  it("écrit le site Maison de manière atomique, passe presse-cli verifier-site et répond en HTTP 200/404", async () => {
    const racine = dossierTemporaire("maison");
    const dossierSite = path.join(racine, "sortie");
    const { document: doc, collections } = fixtureMaison();

    try {
      const binaire = trouverBinairePresseCli();
      const { site, ecriture } = construireSiteVitrine(doc, dossierSite, {
        origine: "https://maison.exemple.test",
        base: "/maison/",
        collections,
        verifierRust: binaire ? "obligatoire" : "auto",
      });

      assert.equal(ecriture.pages, 4);
      assert.equal(ecriture.fichiers, 7);
      if (binaire) {
        assert.equal(ecriture.verificationRust, "valide");
        assert.match(ecriture.messageRust ?? "", /Site valide/);
      }

      // Servir le site sous /maison/ sans aucune redirection globale vers index.html.
      const serveur = await demarrerServeurStatique(dossierSite, "/maison/");
      try {
        for (const page of site.manifeste.pages) {
          const url = `${serveur.url}${page.chemin}`;
          const res = await fetch(url);
          assert.equal(res.status, 200, `attendu 200 pour ${url}`);
          const html = await res.text();
          assert.ok(html.includes(page.canonique), `canonique absente sur ${url}`);
          if (page.produit) {
            assert.ok(html.includes(page.produit.nom), `nom produit absent sur ${url}`);
          }
        }

        // Route inconnue → vrai HTTP 404.
        const res404 = await fetch(`${serveur.url}produits/inexistant/`);
        assert.equal(res404.status, 404);
        const body404 = await res404.text();
        assert.ok(body404.includes("Page introuvable"));
      } finally {
        await serveur.fermer();
      }
    } finally {
      fs.rmSync(racine, { recursive: true, force: true });
    }
  });

  it("préserve l'ancien dossier de sortie si la vérification Rust échoue", () => {
    const binaire = trouverBinairePresseCli();
    if (!binaire) return;

    const racine = dossierTemporaire("rollback");
    const dossierSite = path.join(racine, "sortie");
    try {
      fs.mkdirSync(dossierSite, { recursive: true });
      fs.writeFileSync(path.join(dossierSite, "temoin.txt"), "ancien-site-intact", "utf8");

      const { document: doc, collections } = fixtureMaison();
      const site = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });
      // Injecter un lien mort dans index.html pour forcer le refus de presse-cli.
      site.fichiers["index.html"] = site.fichiers["index.html"]!.replace(
        "</body>",
        '<a href="produits/lien-mort/">Lien cassé</a></body>',
      );

      assert.throws(
        () => ecrireSiteAtomique(site, dossierSite, { verifierRust: "obligatoire", binaireRust: binaire }),
        /lien interne mort/,
      );

      // L'ancien dossier doit rester strictement intact et aucun dossier temporaire ne doit traîner.
      assert.equal(fs.readFileSync(path.join(dossierSite, "temoin.txt"), "utf8"), "ancien-site-intact");
      const restants = fs.readdirSync(racine).filter((n) => n.startsWith(".presse-site-tmp-"));
      assert.deepEqual(restants, []);
    } finally {
      fs.rmSync(racine, { recursive: true, force: true });
    }
  });

  it("génère et valide avec presse-cli les 4 boutiques préréglées (Maison, District, Tribus, Atelier)", () => {
    const binaire = trouverBinairePresseCli();
    const racine = dossierTemporaire("toutes-boutiques");
    try {
      for (const pr of PREREGLAGES) {
        const doc = documentDe(pr.plan, pr.jetons, pr.id);
        const dossierSite = path.join(racine, pr.id);
        const { site, ecriture } = construireSiteVitrine(doc, dossierSite, {
          origine: "https://vitrine.exemple.test",
          base: `/${pr.id}/`,
          verifierRust: binaire ? "obligatoire" : "auto",
        });
        assert.ok(site.manifeste.pages.length >= 10, `${pr.id} doit générer accueil + collections + fiches`);
        assert.equal(ecriture.pages, site.manifeste.pages.length);
        if (binaire) {
          assert.equal(ecriture.verificationRust, "valide", `presse-cli doit valider ${pr.id}`);
        }
      }
    } finally {
      fs.rmSync(racine, { recursive: true, force: true });
    }
  });
});
