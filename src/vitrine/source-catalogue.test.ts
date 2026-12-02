import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceFichier, sourceShopify, validerCatalogue } from "./source-catalogue.ts";
import { stockVariante } from "./marchand-collection.ts";
import { prixVariante } from "./donnees.ts";

test("catalogue CSV : séparateur, champ cité et variantes simples", async () => {
  const csv = new File(['id;nom;prix;stock;couleurs;tailles\r\ncol;"Coton; écru";21.5;2;Blanc|Noir;S|M'], "produits.csv");
  const [p] = await sourceFichier(csv).charger();
  assert.equal(p!.nom, "Coton; écru");
  assert.equal(p!.prix, 21.5);
  assert.deepEqual(p!.tailles, ["S", "M"]);
  assert.deepEqual(p!.couleurs.map((c) => c.nom), ["Blanc", "Noir"]);
});

test("Shopify importe les pages suivantes de produits et de variantes", async (t) => {
  const controleur = new AbortController();
  const variante = (n: number) => ({
    id: `gid://shopify/ProductVariant/${n}`,
    price: { amount: n === 13 ? "29.95" : "20.50", currencyCode: "EUR" },
    availableForSale: n === 13,
    selectedOptions: [{ name: "Size", value: String(n) }, { name: "Color", value: "Bleu" }],
  });
  const connexion = <T>(nodes: T[], endCursor: string | null = null) => ({
    nodes,
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  });
  const produit = (n: number) => ({
    id: `gid://shopify/Product/${n}`, handle: `produit-${n}`, title: `Produit ${n}`, description: "",
    priceRange: { minVariantPrice: { amount: "20.50", currencyCode: "EUR" } },
    variants: connexion([variante(1)]),
  });
  const premier = { ...produit(1), variants: connexion(Array.from({ length: 12 }, (_, i) => variante(i + 1)), "variantes-1") };
  const requetes: Record<string, string | null>[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://exemple.myshopify.com/api/2026-10/graphql.json");
    assert.equal(init.method, "POST");
    assert.equal(init.signal, controleur.signal);
    assert.equal(new Headers(init.headers).get("X-Shopify-Storefront-Access-Token"), "jeton-public");
    const { query, variables } = JSON.parse(String(init.body));
    assert.match(query, /pageInfo\s*\{\s*hasNextPage\s+endCursor\s*\}/);
    assert.match(query, /price\s*\{\s*amount\s+currencyCode\s*\}/);
    requetes.push(variables);
    if (variables.id) {
      assert.match(query, /product\(id:\s*\$id\)/);
      return Response.json({ data: { product: { variants: connexion([variante(13)]) } } });
    }
    return Response.json({ data: { products: variables.apres
      ? connexion([produit(26)])
      : connexion([premier, ...Array.from({ length: 24 }, (_, i) => produit(i + 2))], "produits-1") } });
  });

  const catalogue = await sourceShopify(" Exemple.MyShopify.com ", "jeton-public").charger(controleur.signal);
  assert.equal(catalogue.length, 26);
  assert.equal(catalogue.at(-1)?.id, "produit-26");
  assert.equal(catalogue[0]?.variantes?.length, 13);
  assert.equal(stockVariante(catalogue[0]!, "1", "Bleu"), 0);
  assert.equal(stockVariante(catalogue[0]!, "13", "Bleu"), 1);
  assert.equal(catalogue[0]?.prix, 20.5);
  assert.equal(catalogue[0]?.variantes?.at(-1)?.prix, 29.95);
  assert.deepEqual(requetes, [
    { apres: null }, { id: premier.id, apres: "variantes-1" }, { apres: "produits-1" },
  ]);
});

test("Shopify refuse un catalogue dont la pagination boucle", async (t) => {
  const produit = {
    handle: "coton", title: "Coton", description: "",
    priceRange: { minVariantPrice: { amount: "20", currencyCode: "EUR" } },
    variants: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } },
  };
  const requete = t.mock.method(globalThis, "fetch", async () => Response.json({
    data: { products: { nodes: [produit], pageInfo: { hasNextPage: true, endCursor: "identique" } } },
  }));
  await assert.rejects(() => sourceShopify("exemple.myshopify.com").charger(), /Pagination Shopify invalide/);
  assert.equal(requete.mock.callCount(), 2);
});

test("Shopify refuse un tarif de variante dans une autre devise", async (t) => {
  const pageInfo = { hasNextPage: false, endCursor: null };
  t.mock.method(globalThis, "fetch", async () => Response.json({
    data: { products: { nodes: [{
      handle: "coton", title: "Coton",
      priceRange: { minVariantPrice: { amount: "20", currencyCode: "EUR" } },
      variants: { nodes: [{
        id: "gid://shopify/ProductVariant/1", price: { amount: "35", currencyCode: "USD" },
      }], pageInfo },
    }], pageInfo } },
  }));
  await assert.rejects(() => sourceShopify("exemple.myshopify.com").charger(), /variante Shopify.*prix en euros/);
});

test("Shopify distingue la troisième option et refuse une collision de libellés", async (t) => {
  const pageInfo = { hasNextPage: false, endCursor: null };
  let matieres = ["Coton", "Lin"];
  t.mock.method(globalThis, "fetch", async () => Response.json({
    data: { products: { nodes: [{
      handle: "chemise", title: "Chemise",
      priceRange: { minVariantPrice: { amount: "20", currencyCode: "EUR" } },
      variants: { nodes: matieres.map((value, i) => ({
        id: `gid://shopify/ProductVariant/${i + 1}`,
        price: { amount: i ? "35" : "20", currencyCode: "EUR" },
        availableForSale: !!i,
        selectedOptions: [{ name: "Color", value: "Bleu" }, { name: "Material", value }, { name: "Size", value: "M" }],
      })), pageInfo },
    }], pageInfo } },
  }));
  const source = sourceShopify("exemple.myshopify.com");
  const [p] = await source.charger();
  assert.deepEqual(p?.tailles, ["M · Coton", "M · Lin"]);
  assert.equal(stockVariante(p!, "M · Coton", "Bleu"), 0);
  assert.equal(stockVariante(p!, "M · Lin", "Bleu"), 1);
  assert.equal(prixVariante(p!, "M · Lin", "Bleu"), 35);
  matieres = ["A".repeat(32) + " coton", "A".repeat(32) + " lin"];
  await assert.rejects(() => source.charger(), /Chemise.*plusieurs variantes/);
});

test("Shopify signale la limite de variantes au lieu d’en écarter", async (t) => {
  const variante = { id: "gid://shopify/ProductVariant/1", availableForSale: true, selectedOptions: [] };
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const { variables } = JSON.parse(String(init.body));
    if (variables.id) {
      return Response.json({ data: { product: { variants: {
        nodes: Array(25).fill(variante), pageInfo: { hasNextPage: true, endCursor: String(Number(variables.apres) + 25) },
      } } } });
    }
    return Response.json({ data: { products: { nodes: [{
      id: "gid://shopify/Product/1", handle: "coton", title: "Coton",
      priceRange: { minVariantPrice: { amount: "20", currencyCode: "EUR" } },
      variants: { nodes: Array(12).fill(variante), pageInfo: { hasNextPage: true, endCursor: "12" } },
    }], pageInfo: { hasNextPage: false, endCursor: null } } } });
  });
  await assert.rejects(() => sourceShopify("exemple.myshopify.com").charger(), /Coton.*limite de 100 variantes/);
});

test("catalogue JSON : stock par variante, adresses HTTPS et ordre préservé", () => {
  const p = validerCatalogue([{ id: "coton", nom: "Coton", prix: 32, photoUrl: "javascript:alert(1)", variantes: [
    { id: "m-bleu", taille: "M", couleur: "Bleu", stock: 5, photoUrl: "https://example.com/coton.webp" },
  ] }])[0]!;
  assert.equal(p.stock, 5);
  assert.equal(p.photoUrl, undefined);
  assert.deepEqual(p.variantes?.map((v) => v.id), ["m-bleu"]);
  assert.equal(p.variantes?.[0]?.photoUrl, "https://example.com/coton.webp");
  assert.equal(p.variantes?.[0]?.prix, undefined);
  const [unTarif] = validerCatalogue([{ ...p, variantes: [{ ...p.variantes![0], prix: "21,30" }] }]);
  assert.equal(unTarif?.variantes?.[0]?.prix, 21.3);
  assert.throws(() => validerCatalogue([{ ...p, variantes: [{ ...p.variantes![0], prix: -1 }] }]), /m-bleu.*prix en euros invalide/);
  assert.throws(() => validerCatalogue([p, p]), /identifiant unique/);
});
