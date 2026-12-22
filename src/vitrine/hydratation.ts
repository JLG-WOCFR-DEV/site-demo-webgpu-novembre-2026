/**
 * Vitrine — armer une page déjà rendue (site à plusieurs pages) sans reconstruire son HTML : ni le titre, ni la photo, ni
 * le focus ne bougent. Partagé par `page.ts` (monter/hydrater) et par le script des sites exportés (`site-client.ts`) :
 * ce module n'emporte ni les feuilles de style, ni les polices, ni le rendu des sections, déjà dans la page.
 */
import { armer, devisePreferee, type Armement } from "./armer.ts";
import { contexte } from "./contexte.ts";
import { PRODUITS, type ProduitVitrine } from "./donnees.ts";
import type { Jetons } from "./jetons.ts";
import { armerCollection, armerFiche, selectionCollection, type EtatCollection } from "./marchand-collection.ts";
import { poserMatiereBoutique, retirerMatiereBoutique } from "./matiere.ts";
import { armerNavigationMultipage } from "./navigation-multipage.ts";

/** Ce que le script d'un site exporté lit : rien du plan (les sections masquées restent chez le marchand). */
export interface DonneesBoutique {
  marque: string;
  jetons: Jetons;
  catalogue?: readonly ProduitVitrine[];
  /** Route interne (`fiche-<id>`, `collection-<id>`) → chemin depuis la racine du site. */
  routes: Readonly<Record<string, string>>;
}

/**
 * Les comportements propres à la page : les filtres d'une collection, l'achat et le zoom d'une fiche. `memoires` garde les
 * filtres et le tri de chaque collection : revenir d'une fiche les retrouve.
 */
export function armerPagePrerendue(racine: HTMLElement, armement: Armement, catalogue: readonly ProduitVitrine[], memoires = new Map<string, EtatCollection>()): () => void {
  const main = racine.querySelector<HTMLElement>("main");
  const id = racine.dataset.vId ?? "";
  if (!main) return () => {};
  if (racine.dataset.vPage === "collection") {
    if (!memoires.has(id)) memoires.set(id, {});
    armerCollection(main, selectionCollection(catalogue, id), memoires.get(id)!);
  }
  if (racine.dataset.vPage === "produit" && main.querySelector("[data-vm-zoom]")) {
    const p = catalogue.find((x) => x.id === id);
    if (p) {
      const libererAchat = armement.armerAchat(main, "fiche");
      const libererFiche = armerFiche(main, p);
      return () => {
        libererAchat();
        libererFiche();
      };
    }
  }
  return () => {};
}

/** Arme la page une seule fois ; rend de quoi la désarmer. `adresseSite` : l'URL absolue de la racine du site. */
export function hydraterBoutique(racine: HTMLElement, d: DonneesBoutique, adresseSite: string): () => void {
  if (racine.dataset.vPrete !== undefined) return () => {};
  racine.dataset.vPrete = "";
  delete document.documentElement.dataset.vInerte;
  const adresse = (route: string) => {
    const chemin = d.routes[route];
    return chemin === undefined ? null : new URL(chemin, adresseSite).href;
  };
  const adresseCollection = (id: string) => adresse(`collection-${id}`) ?? adresse("collection-tout") ?? Object.keys(d.routes).filter((r) => r.startsWith("collection-")).map(adresse)[0] ?? adresseSite;
  const ctx = contexte(
    { marque: d.marque, sections: [] },
    {
      base: adresseSite,
      catalogue: d.catalogue,
      devise: devisePreferee(),
      lienAccueil: () => adresseSite,
      lienProduit: (p) => adresse(`fiche-${p.id}`) ?? adresseSite,
      lienCollection: adresseCollection,
    },
  );
  const armement = armer(racine, ctx, {
    adresseDe: (hash) => {
      const fiche = /^#(?:fiche|apercu)-(.+)$/.exec(hash);
      if (fiche) return adresse(`fiche-${decodeURIComponent(fiche[1]!)}`);
      // `lienCollection` écrit « categorie-hauts » pour « categorie:hauts » dans les adresses à fragment.
      const col = /^#collection-(.+)$/.exec(hash);
      return col ? adresseCollection(Object.keys(d.routes).find((r) => r.replace(":", "-") === `collection-${col[1]}`)?.slice("collection-".length) ?? "tout") : null;
    },
  });
  const matiere = () => poserMatiereBoutique(racine, d.jetons);
  const memoires = new Map<string, EtatCollection>();
  const navigation = armerNavigationMultipage(racine, {
    adresseSite,
    rehydraterPage: () => armerPagePrerendue(racine, armement, d.catalogue ?? PRODUITS, memoires),
    apresChangement: () => {
      armement.appliquerDevise(ctx.devise);
      armement.magasin.rafraichir();
    },
  });
  racine.addEventListener("vitrine:vue", matiere);
  matiere();
  return () => {
    navigation.detruire();
    racine.removeEventListener("vitrine:vue", matiere);
    retirerMatiereBoutique(racine);
    armement.detruire();
    delete racine.dataset.vPrete;
  };
}
