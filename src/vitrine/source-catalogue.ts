import { CATEGORIES, PHOTOS, nomCategorie, type IdCategorie } from "../boutique/catalogue.ts";
import { idMatiere, LIBELLES_BADGES, PRODUITS, type ProduitVitrine, type VarianteVitrine } from "./donnees.ts";

export interface SourceCatalogue {
  charger(signal?: AbortSignal): Promise<readonly ProduitVitrine[]>;
}

export const sourceLocale: SourceCatalogue = { charger: async () => PRODUITS };

const objet = (v: unknown): Record<string, unknown> => v && typeof v === "object" ? v as Record<string, unknown> : {};
const texte = (v: unknown, n = 120): string => typeof v === "string" ? v.trim().slice(0, n) : "";
const liste = (v: unknown): string[] => Array.isArray(v) ? v.map((x) => texte(x, 32)).filter(Boolean) : texte(v).split("|").filter(Boolean);
const entier = (v: unknown) => Math.min(1_000_000, Math.max(0, Math.floor(Number(v) || 0)));
const urlPhoto = (v: unknown) => {
  try {
    const url = new URL(texte(v, 2048));
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
};

/** Un même format valide les fichiers, les produits du document et la réponse du connecteur. */
export function validerCatalogue(brut: unknown): ProduitVitrine[] {
  const tableau = Array.isArray(brut) ? brut : objet(brut).produits;
  if (!Array.isArray(tableau) || !tableau.length || tableau.length > 500) throw new Error("Le catalogue doit contenir de 1 à 500 produits.");
  const ids = new Set<string>();
  return tableau.map((valeur, i) => {
    const p = objet(valeur);
    const id = texte(p.id, 80);
    const nom = texte(p.nom);
    const prix = typeof p.prix === "number" ? p.prix : /^\d+(?:[.,]\d+)?$/.test(texte(p.prix)) ? Number(texte(p.prix).replace(",", ".")) : NaN;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || ids.has(id) || !nom || p.prix === "" || p.prix === null || !Number.isFinite(prix) || prix < 0 || prix > 1_000_000) {
      throw new Error(`Produit ${i + 1} : identifiant unique, nom et prix en euros requis.`);
    }
    ids.add(id);
    const categorie = CATEGORIES.find((c) => c.id === p.categorie)?.id ?? "hauts" satisfies IdCategorie;
    const matiere = texte(p.matiere) || "Non précisée";
    const photo = Object.values(PHOTOS).find((ph) => ph.fichier === objet(p.photo).fichier) ?? PHOTOS.campagne;
    const variantes: VarianteVitrine[] = Array.isArray(p.variantes) ? p.variantes.slice(0, 100).flatMap((brut) => {
      const v = objet(brut);
      const id = texte(v.id, 90);
      return id ? [{ id, taille: texte(v.taille, 32) || "Unique", couleur: texte(v.couleur, 32) || "Original", stock: entier(v.stock), photoUrl: urlPhoto(v.photoUrl) }] : [];
    }) : [];
    const tailles = [...new Set([...liste(p.tailles), ...variantes.map((v) => v.taille)])];
    const couleurs = Array.isArray(p.couleurs) ? p.couleurs.slice(0, 24).flatMap((brut) => {
      const c = objet(brut);
      const nom = texte(c.nom, 32);
      const hex = texte(c.hex, 7);
      return nom ? [{ nom, hex: /^#[\da-f]{6}$/i.test(hex) ? hex : "#817569" }] : [];
    }) : liste(p.couleurs).map((nom) => ({ nom, hex: "#817569" }));
    for (const nom of new Set(variantes.map((v) => v.couleur))) if (!couleurs.some((c) => c.nom === nom)) couleurs.push({ nom, hex: "#817569" });
    return {
      id, nom, prix, categorie, nomCategorie: nomCategorie(categorie), matiere, idMatiere: idMatiere(matiere),
      photo, photoUrl: urlPhoto(p.photoUrl), description: texte(p.description, 2500),
      tailles: tailles.length ? tailles : ["Unique"], couleurs: couleurs.length ? couleurs : [{ nom: "Original", hex: "#817569" }],
      stock: variantes.length ? variantes.reduce((s, v) => s + v.stock, 0) : entier(p.stock),
      variantes: variantes.length ? variantes : undefined,
      badges: Array.isArray(p.badges) ? p.badges.filter((b): b is keyof typeof LIBELLES_BADGES => typeof b === "string" && Object.hasOwn(LIBELLES_BADGES, b)) : [],
      note: Math.max(0, Math.min(5, Number(p.note) || 0)), avis: entier(p.avis),
      prixAvant: Number(p.prixAvant) > prix && Number(p.prixAvant) <= 1_000_000 ? Number(p.prixAvant) : undefined,
    };
  });
}

/** CSV avec en-tête, séparateur virgule ou point-virgule et guillemets doublés. */
function lignesCsv(source: string) {
  const entete = source.split(/\r?\n/, 1)[0]!;
  const separateur = entete.includes(";") ? ";" : ",";
  const lignes: string[][] = [[]];
  let champ = "";
  let cite = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (c === '"') {
      if (cite && source[i + 1] === '"') {
        champ += c;
        i++;
      } else cite = !cite;
    } else if (!cite && (c === separateur || c === "\n")) {
      lignes.at(-1)!.push(champ.trim());
      champ = "";
      if (c === "\n") lignes.push([]);
    } else champ += c;
  }
  if (cite) throw new Error("Un champ CSV contient des guillemets non fermés.");
  lignes.at(-1)!.push(champ.trim());
  const cles = lignes.shift()!;
  return lignes.filter((l) => l.some(Boolean)).map((l) => Object.fromEntries(cles.map((c, i) => [c, l[i] ?? ""])));
}

export function sourceFichier(fichier: Blob & { name: string }): SourceCatalogue {
  return { async charger() {
    if (fichier.size > 2_000_000) throw new Error("Le catalogue dépasse 2 Mo.");
    const source = (await fichier.text()).replace(/^\uFEFF/, "");
    return validerCatalogue(/\.csv$/i.test(fichier.name) ? lignesCsv(source) : JSON.parse(source));
  } };
}

type ImageShopify = { url: string };
type VarianteShopify = { id: string; availableForSale: boolean; image?: ImageShopify; selectedOptions: { name: string; value: string }[] };
type ProduitShopify = { handle: string; title: string; description: string; featuredImage?: ImageShopify; priceRange: { minVariantPrice: { amount: string; currencyCode: string } }; variants: { nodes: VarianteShopify[] } };

export function sourceShopify(boutique: string, jetonPublic = ""): SourceCatalogue {
  const domaine = boutique.trim().toLowerCase();
  if (!/^[a-z0-9-]+\.myshopify\.com$/.test(domaine)) throw new Error("Indiquez le domaine de la boutique au format nom.myshopify.com.");
  return { async charger(signal) {
    const reponse = await fetch(`https://${domaine}/api/2026-10/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(jetonPublic ? { "X-Shopify-Storefront-Access-Token": jetonPublic } : {}) },
      body: JSON.stringify({ query: `{ products(first: 25) { nodes { handle title description featuredImage { url }
        priceRange { minVariantPrice { amount currencyCode } }
        variants(first: 12) { nodes { id availableForSale image { url } selectedOptions { name value } } }
      } } }` }),
      signal,
    });
    if (!reponse.ok) throw new Error(`Catalogue Shopify indisponible (HTTP ${reponse.status}).`);
    const corpo = await reponse.json() as { data?: { products: { nodes: ProduitShopify[] } }; errors?: unknown[] };
    if (corpo.errors?.length || !corpo.data?.products) throw new Error("La boutique ne donne pas accès à son catalogue public.");
    return validerCatalogue(corpo.data.products.nodes.map((p) => {
      const prix = p.priceRange.minVariantPrice;
      if (prix.currencyCode !== "EUR") throw new Error("Vitrine attend un catalogue dont la devise de référence est l’euro.");
      return {
        id: p.handle, nom: p.title, description: p.description, prix: prix.amount, photoUrl: p.featuredImage?.url,
        variantes: p.variants.nodes.map((v) => ({
          id: v.id, taille: v.selectedOptions.find((o) => /^(size|taille)$/i.test(o.name))?.value ?? v.selectedOptions.find((o) => !/^(color|colour|couleur)$/i.test(o.name))?.value,
          couleur: v.selectedOptions.find((o) => /^(color|colour|couleur)$/i.test(o.name))?.value,
          stock: v.availableForSale ? 1 : 0,
          photoUrl: v.image?.url,
        })),
      };
    }));
  } };
}
