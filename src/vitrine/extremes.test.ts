/**
 * Vitrine avec les données extrêmes (src/vitrine/extremes.ts, d'après le skill break-ui) : le site multipage se
 * construit, rien ne s'affiche en « NaN » ni « undefined », une balise tapée dans un nom reste du texte, les prix
 * gardent leurs centimes, les adresses gardent leurs lettres et une collection vide le dit.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parse } from "node-html-parser";
import { formaterMontant, sansAccents } from "./donnees.ts";
import { fixtureExtremes, produitsExtremes } from "./extremes.ts";
import { normaliserSlug, rendreSite, SLUG_MAX } from "./site.ts";

describe("vitrine/extremes — le site multipage tient avec des données extrêmes", () => {
  const { document: doc, collections } = fixtureExtremes();
  const site = rendreSite(doc, { origine: "https://maison.exemple.test", base: "/", collections });
  const pages = site.manifeste.pages.map((p) => ({ ...p, dom: parse(site.fichiers[p.fichier]!), html: site.fichiers[p.fichier]! }));

  it("construit toutes les pages, sans valeur brute de JavaScript à l'écran, un seul h1 chacune", () => {
    assert.equal(pages.filter((p) => p.type === "produit").length, produitsExtremes().length);
    for (const p of pages) {
      const texte = p.dom.querySelector("body")!.text.replace(/\s+/g, " ");
      assert.doesNotMatch(texte, /\bNaN\b|\bundefined\b|\bnull\b|\[object /, `${p.fichier} : valeur brute à l'écran`);
      assert.equal(p.dom.querySelectorAll("h1").length, 1, `${p.fichier} : un h1`);
    }
  });

  it("échappe une balise tapée dans un nom : elle s'affiche, elle ne s'exécute pas", () => {
    for (const p of pages) assert.ok(!p.html.includes("<script>alert(1)"), `${p.fichier} : balise non échappée`);
    const fiche = pages.find((p) => p.fichier.includes("script-alert"))!;
    assert.equal(fiche.dom.querySelector("h1")!.text.trim(), `<script>alert(1)</script> & « guillemets » "doubles"`);
  });

  it("montre les centimes en entier et les grands nombres groupés", () => {
    assert.equal(formaterMontant(12_345_678.9).replace(/\s/g, " "), "12 345 678,90 €");
    assert.equal(formaterMontant(9.99).replace(/\s/g, " "), "9,99 €");
    assert.equal(formaterMontant(180).replace(/\s/g, " "), "180 €");
    assert.equal(formaterMontant(0).replace(/\s/g, " "), "0 €");
    const accueil = pages.find((p) => p.type === "accueil")!;
    assert.match(accueil.dom.text.replace(/\s/g, " "), /12 345 678,90 €/);
  });

  it("garde toutes les lettres dans les adresses et coupe un nom de trois lignes entre deux mots", () => {
    assert.equal(sansAccents("Đặng Ærø Œuvre Straße Łódź"), "dang aero oeuvre strasse lodz");
    assert.equal(normaliserSlug("Đặng Thị Ngọc — Ölçü Ærøskøbing"), "dang-thi-ngoc-olcu-aeroskobing");
    for (const p of pages.filter((x) => x.type === "produit")) {
      const segment = p.fichier.split("/")[1]!;
      assert.ok(segment.length <= SLUG_MAX && !segment.endsWith("-"), `adresse trop longue ou mal coupée : ${segment}`);
    }
  });

  it("dit qu'une collection est vide, sans filtres ni tri sur du vide", () => {
    const vide = pages.find((p) => p.fichier === "collections/bijoux/index.html")!;
    const main = vide.dom.querySelector("main")!;
    assert.match(main.querySelector(".vm-vide")!.text, /pas encore de pièce/);
    assert.equal(main.querySelector("[data-vm-facettes]"), null);
    assert.ok(main.querySelector(".vm-vide a[href]"), "un chemin pour repartir");
  });
});
