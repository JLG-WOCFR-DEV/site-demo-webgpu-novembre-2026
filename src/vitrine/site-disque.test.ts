import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fixtureMaison, rendreSite } from "./site.ts";
import { documentDe } from "./modele.ts";
import { PREREGLAGES } from "./prereglages.ts";
import { estLocale } from "./ressources.ts";
import {
  accepteGzip,
  construireSiteVitrine,
  demarrerServeurStatique,
  ecrireSiteAtomique,
  preparerCorpsHttp,
  trouverBinairePresseCli,
  verifierCheminsSite,
  verifierDestination,
  verifierRessourcesDossier,
  verifierSiteAvecRust,
} from "./site-disque.ts";

function dossierTemporaire(prefixe: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `presse-${prefixe}-`));
}

/** Le SHA-256 de chaque fichier d'un dossier. */
const empreintes = (dossier: string) =>
  Object.fromEntries(
    fs
      .readdirSync(dossier, { recursive: true, encoding: "utf8" })
      .filter((f) => fs.statSync(path.join(dossier, f)).isFile())
      .sort()
      .map((f) => [f, createHash("sha256").update(fs.readFileSync(path.join(dossier, f))).digest("hex")]),
  );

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
      // 5 HTML, manifeste, sitemap, feuille des polices ; le reste est binaire et se retrouve tel quel dans le dossier.
      assert.equal(Object.keys(site.fichiers).length, 8);
      assert.equal(ecriture.fichiers, 8 + ecriture.medias);
      assert.ok(ecriture.octets > 1_000_000);
      const locales = new Set(site.manifeste.pages.flatMap((p) => p.ressources.filter(estLocale)));
      assert.ok(locales.size >= 38, `${locales.size} ressources`);
      for (const f of ["boutique/bordeaux.jpg", "vitrine/campagne.webm", "vitrine/campagne-affiche.jpg", "polices/polices.css"]) assert.ok(locales.has(f), f);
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
      const { document: doc, collections } = fixtureMaison();
      const site = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });
      ecrireSiteAtomique(site, dossierSite, { verifierRust: "obligatoire", binaireRust: binaire });
      const avant = empreintes(dossierSite);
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
      assert.deepEqual(empreintes(dossierSite), avant);
      const restants = fs.readdirSync(racine).filter((n) => n.startsWith(".presse-site-tmp-"));
      assert.deepEqual(restants, []);
    } finally {
      fs.rmSync(racine, { recursive: true, force: true });
    }
  });

  it("refuse une destination étrangère, et remplace un export identifié", () => {
    const racine = dossierTemporaire("destination");
    const { document: doc, collections } = fixtureMaison();
    const o = { origine: "https://maison.exemple.test", base: "/", collections, verifierRust: "desactive" } as const;
    const sortie = path.join(racine, "sortie");
    try {
      // Un dossier de travail quelconque : rien n'y bouge.
      const etranger = path.join(racine, "photos");
      fs.mkdirSync(path.join(etranger, "2026"), { recursive: true });
      fs.writeFileSync(path.join(etranger, "2026/temoin.txt"), "à garder");
      assert.throws(() => construireSiteVitrine(doc, etranger, o), /n'est pas un export de Presse/);
      assert.equal(fs.readFileSync(path.join(etranger, "2026/temoin.txt"), "utf8"), "à garder");
      assert.throws(() => verifierDestination(path.join(etranger, "2026/temoin.txt")), /est un fichier/);

      // Un export se remplace ; un fichier ajouté à la main dedans le protège, en le nommant.
      fs.mkdirSync(sortie);
      construireSiteVitrine(doc, sortie, o);
      fs.writeFileSync(path.join(sortie, ".DS_Store"), "x");
      construireSiteVitrine({ ...doc, catalogue: doc.catalogue!.slice(0, 1) }, sortie, o);
      assert.ok(!fs.existsSync(path.join(sortie, "produits/nacre")));
      fs.writeFileSync(path.join(sortie, "CNAME"), "boutique.exemple.test");
      assert.throws(() => construireSiteVitrine(doc, sortie, o), /étranger.*CNAME/);
      assert.deepEqual(fs.readdirSync(racine).sort(), ["photos", "sortie"]);
    } finally {
      fs.rmSync(racine, { recursive: true, force: true });
    }
  });

  it("refuse un export incomplet en nommant la page et la ressource, avec et sans Rust", () => {
    const racine = dossierTemporaire("incomplet");
    const { document: doc, collections } = fixtureMaison();
    const sortie = path.join(racine, "sortie");
    try {
      const o = { origine: "https://maison.exemple.test", base: "/", collections, verifierRust: "desactive" } as const;
      // Aucune racine de médias : la première image manque, rien n'est écrit.
      assert.throws(() => construireSiteVitrine(doc, sortie, { ...o, racinesMedias: [racine] }), /« index\.html » : « boutique\/[\w-]+\.jpg » absent/);
      // Une page d'erreur enregistrée sous un nom d'image.
      fs.mkdirSync(path.join(racine, "faux/boutique"), { recursive: true });
      fs.writeFileSync(path.join(racine, "faux/boutique/bordeaux.jpg"), "<!doctype html>");
      assert.throws(() => construireSiteVitrine(doc, sortie, { ...o, racinesMedias: [path.join(racine, "faux"), path.resolve("public")] }), /bordeaux\.jpg » illisible/);
      assert.ok(!fs.existsSync(sortie));

      construireSiteVitrine(doc, sortie, o);
      assert.deepEqual(verifierRessourcesDossier(sortie), []);
      // Un candidat de srcset que Chrome ne choisit pas, puis une police que seule la feuille connaît.
      for (const absent of ["boutique/rouille-d.webp", "polices/archivo-latin-wdth-normal.woff2"]) {
        const contenu = fs.readFileSync(path.join(sortie, absent));
        fs.rmSync(path.join(sortie, absent));
        assert.ok(verifierRessourcesDossier(sortie).some((f) => f.includes("produits/nacre/index.html") && f.includes(absent)), absent);
        const binaire = trouverBinairePresseCli();
        if (binaire) assert.throws(() => verifierSiteAvecRust(sortie, binaire), (e: Error) => e.message.includes("produits/nacre/index.html") && e.message.includes(absent));
        fs.writeFileSync(path.join(sortie, absent), contenu);
      }
    } finally {
      fs.rmSync(racine, { recursive: true, force: true });
    }
  });

  it("compresse en gzip les types texte et structurés sans toucher aux binaires ni aux requêtes Range", async () => {
    assert.equal(accepteGzip("gzip, deflate, br"), true);
    assert.equal(accepteGzip("br, gzip;q=0.5"), true);
    assert.equal(accepteGzip("gzip;q=0"), false);
    assert.equal(accepteGzip("br, deflate"), false);
    assert.equal(accepteGzip(undefined), false);

    const court = preparerCorpsHttp(".html", Buffer.from("ok"), "gzip");
    assert.equal(court.compresse, false);
    assert.equal(court.entetes.Vary, "Accept-Encoding");
    assert.equal(court.entetes["Content-Encoding"], undefined);

    const racine = dossierTemporaire("gzip");
    const html = Buffer.from(`<!doctype html><html lang="fr"><title>Essai</title><body>${"<p>Texte compressible de démonstration.</p>".repeat(40)}</body></html>`);
    const css = Buffer.from(`${".bloc{display:grid;gap:12px;color:#111;background:#fff;}\n".repeat(40)}`);
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array.from({ length: 60 }, (_, i) => i % 256)]);
    fs.writeFileSync(path.join(racine, "index.html"), html);
    fs.writeFileSync(path.join(racine, "style.css"), css);
    fs.writeFileSync(path.join(racine, "photo.jpg"), jpg);

    const lireBrut = (url: string, headers: Record<string, string>) =>
      new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
        http.get(url, { headers }, (res) => {
          const morceaux: Buffer[] = [];
          res.on("data", (chunk: Buffer) => morceaux.push(chunk));
          res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(morceaux) }));
          res.on("error", reject);
        }).on("error", reject);
      });

    const serveur = await demarrerServeurStatique(racine, "/");
    try {
      for (const [nom, attendu] of [["index.html", html], ["style.css", css]] as const) {
        const rep = await lireBrut(`${serveur.url}${nom}`, { "Accept-Encoding": "gzip" });
        assert.equal(rep.status, 200);
        assert.equal(rep.headers["content-encoding"], "gzip");
        assert.equal(rep.headers.vary, "Accept-Encoding");
        assert.ok(Number(rep.headers["content-length"]) < attendu.length, `${nom} doit être plus petit compressé`);
        assert.deepEqual(zlib.gunzipSync(rep.body), attendu);
      }

      const brutHtml = await lireBrut(`${serveur.url}index.html`, { "Accept-Encoding": "identity" });
      assert.equal(brutHtml.status, 200);
      assert.equal(brutHtml.headers["content-encoding"], undefined);
      assert.equal(brutHtml.headers.vary, "Accept-Encoding");
      assert.deepEqual(brutHtml.body, html);

      const repJpg = await lireBrut(`${serveur.url}photo.jpg`, { "Accept-Encoding": "gzip" });
      assert.equal(repJpg.status, 200);
      assert.equal(repJpg.headers["content-encoding"], undefined);
      assert.deepEqual(repJpg.body, jpg);

      const repRange = await lireBrut(`${serveur.url}index.html`, { "Accept-Encoding": "gzip", Range: "bytes=0-15" });
      assert.equal(repRange.status, 206);
      assert.equal(repRange.headers["content-encoding"], undefined);
      assert.equal(repRange.headers["content-range"], `bytes 0-15/${html.length}`);
      assert.deepEqual(repRange.body, html.subarray(0, 16));
    } finally {
      await serveur.fermer();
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
