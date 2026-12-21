import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parse } from "node-html-parser";
import { contexte, htmlPage } from "./rendu.ts";
import { fixtureMaison, normaliserBase, normaliserSlug, planifierSite, rendreSite } from "./site.ts";

function resoudreFichier(depuisFichier: string, href: string): string | null {
  if (!href || href.startsWith("#") || /^(?:https?:|mailto:|tel:)/i.test(href)) return null;
  const sansAncre = href.split("#")[0]!.split("?")[0]!;
  if (!sansAncre) return null;
  const baseUrl = new URL(depuisFichier, "https://site.local/");
  const cible = new URL(sansAncre, baseUrl);
  let chemin = cible.pathname.replace(/^\/+/, "");
  if (!chemin || chemin.endsWith("/")) chemin += "index.html";
  return chemin;
}

describe("vitrine/site — génération multipage (Lots 11a et 11d)", () => {
  it("témoin négatif : le contexte mono-page par défaut reste en fragments #apercu- et #collection-", () => {
    const { document: doc } = fixtureMaison();
    const html = htmlPage(doc.plan, contexte(doc.plan, { catalogue: doc.catalogue }));
    assert.match(html, /href="#apercu-/);
    assert.match(html, /href="#collection-/);
  });

  it("génère la boutique Maison en 4 pages reliées sans fragment de produit ni de collection", () => {
    const { document: doc, collections } = fixtureMaison();
    const site = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });

    assert.equal(site.manifeste.version, 1);
    assert.equal(site.manifeste.origine, "https://maison.exemple.test");
    assert.equal(site.manifeste.base, "/");
    assert.equal(site.manifeste.langue, "fr");
    assert.equal(site.manifeste.pages.length, 4);

    const fichiersAttendus = [
      "index.html",
      "collections/hauts/index.html",
      "produits/alba/index.html",
      "produits/nacre/index.html",
      "manifeste.json",
      "sitemap.xml",
      "404.html",
    ];
    for (const f of fichiersAttendus) {
      assert.ok(f in site.fichiers, `fichier manquant : ${f}`);
    }

    // Aucun lien produit/collection ne doit rester un fragment sur les 4 pages.
    for (const page of site.manifeste.pages) {
      const html = site.fichiers[page.fichier]!;
      assert.doesNotMatch(html, /href="#(?:apercu-|collection-|fiche-|haut")/, `fragment résiduel dans ${page.fichier}`);
      const dom = parse(html);
      const canon = dom.querySelector('link[rel="canonical"]');
      assert.equal(canon?.getAttribute("href"), page.canonique);
      assert.equal(dom.querySelector('meta[property="og:url"]')?.getAttribute("content"), page.canonique);
      assert.equal(dom.querySelector('meta[property="og:title"]')?.getAttribute("content"), page.titre);
      assert.equal(dom.querySelector("h1") !== null, true, `h1 manquant dans ${page.fichier}`);

      // Tous les liens internes relatifs résolvent vers un fichier existant.
      for (const a of dom.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href") ?? "";
        const cible = resoudreFichier(page.fichier, href);
        if (cible) {
          // Une photo en grand est un média du site : elle est inscrite au manifeste, pas rendue ici.
          assert.ok(cible in site.fichiers || page.ressources.includes(cible), `lien mort « ${href} » (→ ${cible}) depuis ${page.fichier}`);
        }
      }
    }

    // Parcours complet : accueil → collection → 2 fiches produits.
    const domAccueil = parse(site.fichiers["index.html"]!);
    const lienCollection = domAccueil
      .querySelectorAll("a[href]")
      .map((a) => resoudreFichier("index.html", a.getAttribute("href") ?? ""))
      .find((c) => c === "collections/hauts/index.html");
    assert.equal(lienCollection, "collections/hauts/index.html");

    const domCollection = parse(site.fichiers["collections/hauts/index.html"]!);
    const ciblesCollection = new Set(
      domCollection.querySelectorAll("a[href]").map((a) => resoudreFichier("collections/hauts/index.html", a.getAttribute("href") ?? "")),
    );
    assert.ok(ciblesCollection.has("produits/alba/index.html"));
    assert.ok(ciblesCollection.has("produits/nacre/index.html"));

    // Vérification du contenu et du JSON-LD des deux fiches produit.
    for (const slug of ["alba", "nacre"] as const) {
      const fichier = `produits/${slug}/index.html`;
      const page = site.manifeste.pages.find((p) => p.fichier === fichier)!;
      assert.ok(page.produit, `offre produit absente du manifeste pour ${fichier}`);
      const dom = parse(site.fichiers[fichier]!);
      const h1 = dom.querySelector("h1")?.text.trim() ?? "";
      assert.ok(h1.includes(page.produit.nom), `h1 « ${h1} » ne contient pas ${page.produit.nom}`);
      const img = dom.querySelector("main img");
      assert.ok(img, `image principale absente sur ${fichier}`);
      assert.ok(Number(img.getAttribute("width")) > 0, `width manquant sur ${fichier}`);
      assert.ok(Number(img.getAttribute("height")) > 0, `height manquant sur ${fichier}`);
      assert.ok((img.getAttribute("alt") ?? "").length > 0, `alt vide sur ${fichier}`);

      // Fil d'Ariane vers l'accueil et la collection.
      const filLiens = dom
        .querySelectorAll(".vm-fil a[href]")
        .map((a) => resoudreFichier(fichier, a.getAttribute("href") ?? ""));
      assert.deepEqual(filLiens, ["index.html", "collections/hauts/index.html"]);

      // JSON-LD Product cohérent avec le manifeste et le HTML.
      const scriptLd = dom.querySelector('script[type="application/ld+json"]');
      assert.ok(scriptLd, `JSON-LD manquant sur ${fichier}`);
      const ld = JSON.parse(scriptLd.text);
      assert.equal(ld["@type"], "Product");
      assert.equal(ld.name, page.produit.nom);
      assert.equal(ld.offers.url, page.canonique);
      assert.equal(ld.offers.priceCurrency, page.produit.devise);
      assert.equal(ld.offers.price, String(page.produit.prix));
      assert.equal(ld.offers.availability, "https://schema.org/InStock");
    }

    // Sitemap contient les 4 canoniques et jamais 404.html.
    const sitemap = site.fichiers["sitemap.xml"]!;
    for (const page of site.manifeste.pages) {
      assert.ok(sitemap.includes(`<loc>${page.canonique}</loc>`), `sitemap sans ${page.canonique}`);
    }
    assert.ok(!sitemap.includes("404.html"), "404.html ne doit jamais figurer dans sitemap.xml");
    assert.ok(site.fichiers["404.html"]!.includes('name="robots" content="noindex"'));
    assert.ok(!site.fichiers["404.html"]!.includes('rel="canonical"'));
  });

  it("marque un produit épuisé comme OutOfStock dans le manifeste et le JSON-LD", () => {
    const { document: doc, collections } = fixtureMaison();
    doc.catalogue = doc.catalogue!.map((p) =>
      p.id === "p02" ? { ...p, stock: 0, variantes: p.variantes?.map((v) => ({ ...v, stock: 0 })) } : p,
    );
    const site = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });
    const pageNacre = site.manifeste.pages.find((p) => p.id === "p02")!;
    assert.equal(pageNacre.produit?.enStock, false);
    const dom = parse(site.fichiers[pageNacre.fichier]!);
    const ld = JSON.parse(dom.querySelector('script[type="application/ld+json"]')!.text);
    assert.equal(ld.offers.availability, "https://schema.org/OutOfStock");
  });

  it("est strictement déterministe sur deux rendus consécutifs", () => {
    const { document: doc, collections } = fixtureMaison();
    const a = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });
    const b = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });
    assert.deepEqual(a.manifeste, b.manifeste);
    assert.deepEqual(a.fichiers, b.fichiers);
  });

  it("gère un sous-chemin /maison/ sans jamais doubler le préfixe dans les liens ni canoniques", () => {
    const { document: doc, collections } = fixtureMaison();
    const site = rendreSite(doc, { origine: "https://exemple.test", base: "/maison/", collections });
    assert.equal(site.manifeste.base, "/maison/");
    for (const page of site.manifeste.pages) {
      assert.ok(page.canonique.startsWith("https://exemple.test/maison/"));
      assert.ok(!page.canonique.includes("/maison/maison/"), `double préfixe : ${page.canonique}`);
      assert.ok(!site.fichiers[page.fichier]!.includes("/maison/maison/"));
    }
    assert.equal(normaliserBase("maison"), "/maison/");
    assert.equal(normaliserBase("/"), "/");
    assert.equal(normaliserBase(""), "/");
  });

  it("normalise les slugs avec accents, espaces, noms réservés Windows, homonymes et redirections", () => {
    assert.equal(normaliserSlug("Été — Lin & Soie !"), "ete-lin-soie");
    assert.equal(normaliserSlug("CON"), "con-page");
    assert.equal(normaliserSlug("lpt1"), "lpt1-page");

    const { document: doc, collections } = fixtureMaison();
    doc.catalogue = [
      { ...doc.catalogue![0]!, id: "h1", nom: "Écharpe d'été" },
      { ...doc.catalogue![0]!, id: "h2", nom: "Écharpe d'été" },
      { ...doc.catalogue![1]!, id: "h3", nom: "CON" },
    ];
    const manifeste = planifierSite(doc, {
      origine: "https://exemple.test",
      base: "/",
      collections,
      anciensSlugs: { h1: "ancienne-echarpe" },
    });
    const produits = manifeste.pages.filter((p) => p.type === "produit");
    assert.deepEqual(
      produits.map((p) => p.chemin),
      ["produits/echarpe-d-ete/", "produits/echarpe-d-ete-2/", "produits/con-page/"],
    );
    assert.deepEqual(manifeste.redirections, [
      { de: "produits/ancienne-echarpe/", vers: "produits/echarpe-d-ete/" },
    ]);
  });

  it("tolère un catalogue vide sans erreur", () => {
    const { document: doc, collections } = fixtureMaison();
    doc.catalogue = [];
    const site = rendreSite(doc, { origine: "https://exemple.test", base: "/", collections });
    assert.equal(site.manifeste.pages.length, 2); // accueil + collection hauts
    assert.ok("index.html" in site.fichiers);
    assert.ok("sitemap.xml" in site.fichiers);
  });
});
