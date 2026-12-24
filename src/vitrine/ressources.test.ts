import assert from "node:assert/strict";
import { test } from "node:test";
import { adressesCss, adressesHtml, adressesSrcset, resoudreRessource, ressourcesPage } from "./ressources.ts";
import { fixtureMaison, rendreSite } from "./site.ts";

const SITE = { origine: "https://a.test", base: "/maison/" };

test("srcset et feuilles CSS : virgules dans une adresse, guillemets, commentaires, @import", () => {
  assert.deepEqual(adressesSrcset("a.jpg 600w, b.jpg 1200w"), ["a.jpg", "b.jpg"]);
  assert.deepEqual(adressesSrcset("data:image/gif;base64,R0 1x,b.jpg 2x"), ["data:image/gif;base64,R0", "b.jpg"]);
  assert.deepEqual(adressesSrcset("a.jpg, b.jpg"), ["a.jpg", "b.jpg"]);
  assert.deepEqual(adressesCss(`/* url(non.png) */ @import 'b.css'; a { background: URL( "c d.png" ), url(e.png) }`), ["b.css", "c d.png", "e.png"]);
});

test("HTML : les liens, les commentaires et le code des scripts ne sont pas des ressources", () => {
  const html = `<a href="x/">x</a><!-- <img src="non.jpg"> --><script>const s = '<img src="non.jpg">';</script>
<p style="background:url(f.png)">1 < 2</p><link rel="canonical" href="https://a.test/"><link rel="preload" href="g.woff2">
<img src=sans.jpg alt="a > b"><video poster='h.jpg' src="i.webm"></video><div data-son="j.mp3" data-nom="k mp3"></div>
<meta property="og:image" content="https://a.test/maison/l.jpg"><script type="application/ld+json">{"image":["m.jpg"],"url":"n/"}</script>`;
  assert.deepEqual(adressesHtml(html).sort(), ["f.png", "g.woff2", "h.jpg", "https://a.test/maison/l.jpg", "i.webm", "j.mp3", "m.jpg", "sans.jpg"]);
});

test("chaque adresse se résout depuis le document ou la feuille qui la demande", () => {
  const depuis = (f: string, u: string) => {
    const r = resoudreRessource(f, u, SITE);
    return r?.genre === "locale" ? r.chemin : r?.genre === "distante" ? r.url : (r?.motif ?? null);
  };
  assert.equal(depuis("produits/alba/index.html", "../../img/a%20b.jpg?v=2#x"), "img/a b.jpg");
  assert.equal(depuis("produits/alba/index.html", "/maison/img/a.jpg"), "img/a.jpg");
  assert.equal(depuis("produits/alba/index.html", "https://a.test/maison/img/a.jpg"), "img/a.jpg");
  assert.equal(depuis("index.html", "//cdn.test/a.jpg"), "//cdn.test/a.jpg");
  assert.equal(depuis("index.html", "data:image/png;base64,xx"), null);
  assert.match(depuis("index.html", "/autre/a.jpg")!, /hors de la base/);
  assert.match(depuis("index.html", "../a.jpg")!, /au-dessus de la racine/);
  const r = ressourcesPage("p/index.html", `<link rel="stylesheet" href="../css/a.css"><img src="https://cdn.test/z.jpg">`, SITE, (f) => (f === "css/a.css" ? "a{src:url(x.woff2)}" : undefined));
  assert.deepEqual([r.locales, r.distantes], [["css/a.css", "css/x.woff2"], ["https://cdn.test/z.jpg"]]);
});

test("le manifeste déclare ce que chaque page charge, image de partage en tête, distantes à part", () => {
  const { document: doc, collections } = fixtureMaison();
  doc.catalogue = [{ ...doc.catalogue![0]!, photoUrl: "https://cdn.exemple.test/alba.webp" }, doc.catalogue![1]!];
  const { manifeste } = rendreSite(doc, { ...SITE, collections });
  const [accueil, , alba, nacre] = manifeste.pages;
  for (const film of ["vitrine/campagne.mp4", "vitrine/campagne.webm"]) assert.ok(accueil!.ressources.includes(film), film);
  assert.equal(alba!.ressources[0], "https://cdn.exemple.test/alba.webp");
  assert.equal(nacre!.ressources[0], "boutique/rouille.jpg");
  assert.ok(nacre!.ressources.includes("boutique/rouille-d-600.webp"));
});
