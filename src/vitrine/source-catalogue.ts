import { CATEGORIES, PHOTOS, nomCategorie, type IdCategorie } from "../boutique/catalogue.ts";
import { cleLigne } from "../presse/panier.ts";
import { idMatiere, LIBELLES_BADGES, PRODUITS, type ProduitVitrine, type VarianteVitrine } from "./donnees.ts";

export interface SourceCatalogue {
  charger(signal?: AbortSignal): Promise<readonly ProduitVitrine[]>;
}

export const sourceLocale: SourceCatalogue = { charger: async () => PRODUITS };

const MAX_PRODUITS = 500;
const MAX_VARIANTES = 100;

const objet = (v: unknown): Record<string, unknown> => v && typeof v === "object" ? v as Record<string, unknown> : {};
const texte = (v: unknown, n = 120): string => typeof v === "string" ? v.trim().slice(0, n) : "";
const liste = (v: unknown): string[] => Array.isArray(v) ? v.map((x) => texte(x, 32)).filter(Boolean) : texte(v).split("|").filter(Boolean);
const entier = (v: unknown) => Math.min(1_000_000, Math.max(0, Math.floor(Number(v) || 0)));
const lirePrix = (v: unknown) => {
  const prix = typeof v === "number" ? v : /^\d+(?:[.,]\d+)?$/.test(texte(v)) ? Number(texte(v).replace(",", ".")) : NaN;
  return Number.isFinite(prix) && prix >= 0 && prix <= 1_000_000 ? prix : undefined;
};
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
  if (!Array.isArray(tableau) || !tableau.length || tableau.length > MAX_PRODUITS) throw new Error(`Le catalogue doit contenir de 1 à ${MAX_PRODUITS} produits.`);
  const ids = new Set<string>();
  return tableau.map((valeur, i) => {
    const p = objet(valeur);
    const id = texte(p.id, 80);
    const nom = texte(p.nom);
    const prix = lirePrix(p.prix);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || ids.has(id) || !nom || prix === undefined) {
      throw new Error(`Produit ${i + 1} : identifiant unique, nom et prix en euros requis.`);
    }
    ids.add(id);
    const categorie = CATEGORIES.find((c) => c.id === p.categorie)?.id ?? "hauts" satisfies IdCategorie;
    const matiere = texte(p.matiere) || "Non précisée";
    const photo = Object.values(PHOTOS).find((ph) => ph.fichier === objet(p.photo).fichier) ?? PHOTOS.campagne;
    const variantes: VarianteVitrine[] = Array.isArray(p.variantes) ? p.variantes.slice(0, MAX_VARIANTES).flatMap((brut) => {
      const v = objet(brut);
      const id = texte(v.id, 90);
      if (!id) return [];
      const prix = lirePrix(v.prix);
      if (v.prix !== undefined && prix === undefined) throw new Error(`Produit ${i + 1}, variante « ${id} » : prix en euros invalide.`);
      return [{ id, taille: texte(v.taille, 32) || "Unique", couleur: texte(v.couleur, 32) || "Original",
        stock: entier(v.stock), photoUrl: urlPhoto(v.photoUrl), ...(prix === undefined ? {} : { prix }) }];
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
type PrixShopify = { amount: string; currencyCode: string };
type ConnexionShopify<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
type VarianteShopify = { id: string; price: PrixShopify; availableForSale: boolean; image?: ImageShopify; selectedOptions: { name: string; value: string }[] };
type ProduitShopify = {
  id: string; handle: string; title: string; description: string; featuredImage?: ImageShopify;
  priceRange: { minVariantPrice: PrixShopify };
  variants: ConnexionShopify<VarianteShopify>;
};

function choixVarianteShopify(options: VarianteShopify["selectedOptions"]) {
  const couleur = options.find(o => /^(color|colour|couleur)$/i.test(o.name));
  const tailles = options.filter(o => o !== couleur);
  const taille = tailles.find(o => /^(size|taille)$/i.test(o.name)) ?? tailles[0];
  const libelle = taille ? [taille, ...tailles.filter(o => o !== taille)].map(o => o.value).join(" · ") : "";
  return { taille: texte(libelle, 32) || "Unique", couleur: texte(couleur?.value, 32) || "Original" };
}

const PAGINATION_SHOPIFY = "pageInfo { hasNextPage endCursor }";
const CHAMPS_VARIANTES_SHOPIFY = `${PAGINATION_SHOPIFY} nodes { id price { amount currencyCode } availableForSale image { url } selectedOptions { name value } }`;
const REQUETE_PRODUITS_SHOPIFY = `query Produits($apres: String) {
  products(first: 25, after: $apres) {
    ${PAGINATION_SHOPIFY}
    nodes {
      id handle title description featuredImage { url }
      priceRange { minVariantPrice { amount currencyCode } }
      variants(first: 12) { ${CHAMPS_VARIANTES_SHOPIFY} }
    }
  }
}`;
const REQUETE_VARIANTES_SHOPIFY = `query Variantes($id: ID!, $apres: String) {
  product(id: $id) { variants(first: 25, after: $apres) { ${CHAMPS_VARIANTES_SHOPIFY} } }
}`;

async function* pagesShopify<T>(
  lire: (apres: string) => Promise<ConnexionShopify<T>>,
  page: ConnexionShopify<T>,
  maximum: number,
  limite: string,
) {
  const curseurs = new Set<string>();
  let total = 0;
  while (true) {
    if (!Array.isArray(page?.nodes) || typeof page.pageInfo?.hasNextPage !== "boolean") {
      throw new Error("Pagination Shopify invalide.");
    }
    const { nodes, pageInfo: { hasNextPage, endCursor } } = page;
    total += nodes.length;
    if (total > maximum || (total === maximum && hasNextPage)) throw new Error(limite);
    if (hasNextPage && (!nodes.length || !endCursor || curseurs.has(endCursor))) throw new Error("Pagination Shopify invalide.");
    yield nodes;
    if (!hasNextPage || !endCursor) return;
    curseurs.add(endCursor);
    page = await lire(endCursor);
  }
}

export function sourceShopify(boutique: string, jetonPublic = ""): SourceCatalogue {
  const domaine = boutique.trim().toLowerCase();
  if (!/^[a-z0-9-]+\.myshopify\.com$/.test(domaine)) throw new Error("Indiquez le domaine de la boutique au format nom.myshopify.com.");
  return { async charger(signal) {
    async function requete<T>(query: string, variables: Record<string, string | null>): Promise<T> {
      signal?.throwIfAborted();
      const reponse = await fetch(`https://${domaine}/api/2026-10/graphql.json`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(jetonPublic ? { "X-Shopify-Storefront-Access-Token": jetonPublic } : {}) },
        body: JSON.stringify({ query, variables }),
        signal,
      });
      if (!reponse.ok) throw new Error(`Catalogue Shopify indisponible (HTTP ${reponse.status}).`);
      const corps = await reponse.json() as { data?: T; errors?: unknown[] };
      if (corps.errors?.length || !corps.data) throw new Error("La boutique ne donne pas accès à son catalogue public.");
      return corps.data;
    }

    const lireProduits = async (apres: string | null) => {
      const data = await requete<{ products: ConnexionShopify<ProduitShopify> }>(REQUETE_PRODUITS_SHOPIFY, { apres });
      return data.products;
    };
    const catalogue = [];
    for await (const produits of pagesShopify(lireProduits, await lireProduits(null), MAX_PRODUITS, `Le catalogue Shopify dépasse la limite de ${MAX_PRODUITS} produits.`)) {
      for (const p of produits) {
        const prix = p.priceRange.minVariantPrice;
        if (prix.currencyCode !== "EUR") throw new Error("Vitrine attend un catalogue dont la devise de référence est l’euro.");
        const lireVariantes = async (apres: string) => {
          const data = await requete<{ product: Pick<ProduitShopify, "variants"> | null }>(REQUETE_VARIANTES_SHOPIFY, { id: p.id, apres });
          if (!data.product) throw new Error(`Le produit Shopify « ${p.title} » n’est plus disponible.`);
          return data.product.variants;
        };
        const variantes: VarianteShopify[] = [];
        for await (const page of pagesShopify(lireVariantes, p.variants, MAX_VARIANTES, `Le produit Shopify « ${p.title} » dépasse la limite de ${MAX_VARIANTES} variantes.`)) {
          variantes.push(...page);
        }
        const choixConnus = new Set<string>();
        catalogue.push({
          id: p.handle, nom: p.title, description: p.description, prix: prix.amount, photoUrl: p.featuredImage?.url,
          variantes: variantes.map((v) => {
            if (v.price?.currencyCode !== "EUR") throw new Error(`La variante Shopify « ${v.id} » doit avoir un prix en euros.`);
            const choix = choixVarianteShopify(v.selectedOptions);
            const cle = cleLigne({ id: p.handle, ...choix });
            if (choixConnus.has(cle)) throw new Error(`Le produit Shopify « ${p.title} » contient plusieurs variantes pour « ${choix.taille} · ${choix.couleur} ».`);
            choixConnus.add(cle);
            return {
              id: v.id, prix: v.price.amount, ...choix,
              stock: v.availableForSale ? 1 : 0,
              photoUrl: v.image?.url,
            };
          }),
        });
      }
    }
    return validerCatalogue(catalogue);
  } };
}
