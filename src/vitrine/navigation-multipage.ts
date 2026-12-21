/**
 * Vitrine — navigation réversible entre deux vraies URL de la boutique exportée (Lot 25a).
 *
 * Applique le scénarimage Maison (`src/vitrine/transition.ts`) au pointeur uniquement, avec suivi
 * linéaire des ressources (`creerRegistreObligations`) :
 * - aucune copie volante ni style résiduel après fin, interruption (20 / 50 / 90 %), double clic,
 *   Retour, Échap ou erreur réseau ;
 * - repli immédiat sur le lien natif (`<a>` / `location.assign`) pour le clavier, les clics modifiés,
 *   le bouton milieu, les onglets (`target`), le mouvement réduit, une destination 404 ou une image absente ;
 * - restitution exacte de la position de défilement et du focus sur la carte d'origine au Retour.
 */
import { mouvementReduit } from "../presse/comportements/commun.ts";
import { creerRegistreObligations } from "./obligation.ts";
import {
  choisirProprietaireTransition,
  creerControleurTransition,
  evaluerScenarioMaison,
  interpolerCadreSansEtirement,
  type RectCadre,
} from "./transition.ts";

export interface OptionsNavigationMultipage {
  /** Base absolue du site exporté (ex. `http://127.0.0.1:4173/maison/`). */
  adresseSite: string;
  /** Durée de la transition au pointeur en ms (défaut : 420 ms, bornée dans le budget vitrine). */
  dureeMs?: number;
  /** Ré-arme le nouveau `<main>` après échange de document ; retourne sa fonction de nettoyage. */
  rehydraterPage: () => () => void;
  /** Appelé après un changement de document réussi (ex. réappliquer la matière ou la devise). */
  apresChangement?: () => void;
}

interface EtatHistorique {
  presseTransition: true;
  scrollY: number;
  produitId?: string;
}

type RessourceDom = "requete" | "raf" | "copie-volante" | "styles-scene" | "ecouteur-echap";

const DUREE_DEFAUT_MS = 420;

function rectDe(el: Element): RectCadre {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, largeur: Math.max(1, r.width), hauteur: Math.max(1, r.height) };
}

function imagePrete(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.isConnected && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function estDansSite(url: URL, base: URL): boolean {
  return url.origin === base.origin && url.pathname.startsWith(base.pathname);
}

function trouverCarteProduit(racine: HTMLElement, produitId: string): HTMLElement | null {
  if (!produitId) return null;
  const echappe = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(produitId) : produitId;
  return (
    racine.querySelector<HTMLElement>(`.v-carte[data-v-produit="${echappe}"]`) ??
    racine.querySelector<HTMLElement>(`.v-carte:has([data-panier-ajouter="${echappe}"])`) ??
    racine.querySelector<HTMLElement>(`.v-carte:has(a[href*="/produits/${echappe}/"])`)
  );
}

function creerCopieVolante(source: HTMLImageElement, depart: RectCadre): HTMLDivElement {
  const cadre = document.createElement("div");
  cadre.className = "v-copie-volante";
  cadre.dataset.vCopieVolante = "";
  cadre.setAttribute("aria-hidden", "true");
  cadre.style.left = `${depart.x}px`;
  cadre.style.top = `${depart.y}px`;
  cadre.style.width = `${depart.largeur}px`;
  cadre.style.height = `${depart.hauteur}px`;

  const clone = document.createElement("img");
  clone.src = source.currentSrc || source.src;
  clone.alt = "";
  clone.decoding = "sync";
  clone.setAttribute("aria-hidden", "true");
  clone.draggable = false;
  cadre.append(clone);
  document.body.append(cadre);
  return cadre;
}

function appliquerCadreCopie(copie: HTMLDivElement, depart: RectCadre, arrivee: RectCadre, t: number, ratio: number) {
  const etat = interpolerCadreSansEtirement(depart, arrivee, t, ratio);
  copie.style.left = `${etat.cadre.x}px`;
  copie.style.top = `${etat.cadre.y}px`;
  copie.style.width = `${etat.cadre.largeur}px`;
  copie.style.height = `${etat.cadre.hauteur}px`;
  const img = copie.firstElementChild as HTMLImageElement | null;
  if (img) {
    img.style.width = `${etat.mediaLargeur}px`;
    img.style.height = `${etat.mediaHauteur}px`;
    img.style.transform = `translate3d(${etat.decalageX}px, ${etat.decalageY}px, 0)`;
  }
}

export interface NavigationMultipage {
  /** Interrompt immédiatement toute transition en cours et libère toutes les ressources. */
  interrompre(raison?: string): void;
  /** Désarme complètement la navigation multipage (nettoyage linéaire garanti). */
  detruire(): void;
}

/**
 * Arme la navigation multipage réversible sur un site exporté (`.vitrine[data-v-page]`).
 */
export function armerNavigationMultipage(racine: HTMLElement, options: OptionsNavigationMultipage): NavigationMultipage {
  const baseUrl = new URL(options.adresseSite, location.href);
  const dureeMs = Math.max(120, Math.min(900, options.dureeMs ?? DUREE_DEFAUT_MS));
  const controleur = creerControleurTransition();
  const obligations = creerRegistreObligations<RessourceDom>();
  let libererPage = options.rehydraterPage();
  let dernierProduitId = racine.dataset.vPage === "produit" ? racine.dataset.vId ?? "" : "";
  let detruit = false;

  racine.dataset.vTransitionEtat = "repos";

  // Mémoriser l'état initial dans l'historique sans écraser un état existant.
  if (!history.state?.presseTransition) {
    history.replaceState({ presseTransition: true, scrollY: window.scrollY, produitId: dernierProduitId } satisfies EtatHistorique, "");
  }

  function interrompre(raison = "interruption") {
    obligations.toutLiberer(raison);
    controleur.interrompre(raison);
    racine.dataset.vTransitionEtat = "repos";
    delete racine.dataset.vTransitionProgression;
  }

  async function chargerDocument(url: string, signal: AbortSignal): Promise<Document | null> {
    try {
      const resp = await fetch(url, { signal, headers: { Accept: "text/html" } });
      if (!resp.ok) return null;
      const html = await resp.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const nouvelleRacine = doc.querySelector<HTMLElement>(".vitrine[data-v-page]");
      const nouveauMain = nouvelleRacine?.querySelector("main");
      if (!nouvelleRacine || !nouveauMain) return null;
      return doc;
    } catch {
      return null;
    }
  }

  function echangerDocument(doc: Document, direction: "aller" | "retour", scrollCible: number, produitOrigine: string) {
    const nouvelleRacine = doc.querySelector<HTMLElement>(".vitrine[data-v-page]")!;
    const nouveauMain = nouvelleRacine.querySelector<HTMLElement>("main")!;
    const ancienMain = racine.querySelector<HTMLElement>("main");
    if (!ancienMain) return;

    // Libérer les comportements de la page sortante avant de remplacer son DOM.
    libererPage();

    document.title = doc.title || document.title;
    racine.dataset.vPage = nouvelleRacine.dataset.vPage ?? "";
    if (nouvelleRacine.dataset.vId) racine.dataset.vId = nouvelleRacine.dataset.vId;
    else delete racine.dataset.vId;

    ancienMain.replaceWith(document.importNode(nouveauMain, true));
    libererPage = options.rehydraterPage();
    options.apresChangement?.();
    racine.dispatchEvent(new CustomEvent("vitrine:vue", { bubbles: true }));

    if (direction === "retour") {
      window.scrollTo({ top: scrollCible, behavior: "instant" });
      const carte = trouverCarteProduit(racine, produitOrigine);
      const lienCarte = carte?.querySelector<HTMLElement>("a[href]");
      if (lienCarte) lienCarte.focus({ preventScroll: true });
      else racine.querySelector<HTMLElement>("main h1, main")?.focus({ preventScroll: true });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
      const h1 = racine.querySelector<HTMLElement>("main h1");
      if (h1) {
        if (!h1.hasAttribute("tabindex")) h1.tabIndex = -1;
        h1.focus({ preventScroll: true });
      }
    }
  }

  function animerScenario(
    copie: HTMLDivElement,
    depart: RectCadre,
    arrivee: RectCadre,
    ratio: number,
    direction: "aller" | "retour",
    cibleImg: HTMLImageElement,
  ): Promise<void> {
    const main = racine.querySelector<HTMLElement>("main");
    const titre = main?.querySelector<HTMLElement>("h1") ?? null;
    const details = main?.querySelector<HTMLElement>(".vm-fiche-texte, .vm-grille") ?? null;

    cibleImg.style.visibility = "hidden";
    obligations.acquerir("styles-scene", () => {
      cibleImg.style.removeProperty("visibility");
      titre?.style.removeProperty("opacity");
      titre?.style.removeProperty("transform");
      details?.style.removeProperty("opacity");
    }, "animer");

    const surEchap = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") interrompre("echap");
    };
    document.addEventListener("keydown", surEchap);
    obligations.acquerir("ecouteur-echap", () => document.removeEventListener("keydown", surEchap), "animer");

    return new Promise((resolve) => {
      let rafId = 0;
      const t0 = performance.now();
      let resolue = false;
      const finir = () => {
        if (resolue) return;
        resolue = true;
        resolve();
      };

      obligations.acquerir("raf", () => {
        cancelAnimationFrame(rafId);
        finir();
      }, "animer");

      const pas = (maintenant: number) => {
        if (detruit || !obligations.estActive("raf")) return;
        const brut = Math.min(1, (maintenant - t0) / dureeMs);
        const scen = evaluerScenarioMaison(brut);
        controleur.avancer(brut);
        racine.dataset.vTransitionProgression = brut.toFixed(2);

        appliquerCadreCopie(copie, depart, arrivee, scen.cadreProgression, ratio);
        if (titre) {
          titre.style.opacity = String(scen.titreProgression);
          titre.style.transform = `translate3d(0, ${(1 - scen.titreProgression) * 10}px, 0)`;
        }
        if (details) {
          details.style.opacity = String(direction === "aller" ? scen.detailsOpacite : 0.35 + 0.65 * scen.cadreProgression);
        }

        if (!scen.copieActive) {
          cibleImg.style.removeProperty("visibility");
          obligations.liberer("copie-volante", "relais-image");
        }

        if (brut >= 1) {
          obligations.toutLiberer("fin-animation");
          racine.dataset.vTransitionEtat = "repos";
          delete racine.dataset.vTransitionProgression;
          finir();
          return;
        }
        rafId = requestAnimationFrame(pas);
      };
      rafId = requestAnimationFrame(pas);
    });
  }

  async function executerTransition(params: {
    url: string;
    direction: "aller" | "retour";
    photoDepart: HTMLImageElement | null;
    produitId: string;
    scrollRetour: number;
    pousserHistorique: boolean;
  }) {
    interrompre("nouvelle-transition");
    if (detruit) return;

    const ac = new AbortController();
    obligations.acquerir("requete", () => ac.abort(), params.direction);
    racine.dataset.vTransitionEtat = "en-cours";

    const departRect = imagePrete(params.photoDepart) ? rectDe(params.photoDepart) : null;
    const ratio = imagePrete(params.photoDepart) ? params.photoDepart.naturalWidth / params.photoDepart.naturalHeight : 1;
    let copie: HTMLDivElement | null = null;
    if (departRect && params.photoDepart) {
      copie = creerCopieVolante(params.photoDepart, departRect);
      obligations.acquerir("copie-volante", () => copie?.remove(), params.direction);
    }

    const doc = await chargerDocument(params.url, ac.signal);
    if (ac.signal.aborted || detruit) {
      obligations.toutLiberer("requete-annulee");
      racine.dataset.vTransitionEtat = "repos";
      return;
    }
    obligations.liberer("requete", "document-recu");

    if (!doc) {
      // Fail-closed : si la destination est indisponible (404 / réseau), laisser le navigateur suivre le lien natif.
      interrompre("destination-indisponible");
      if (params.pousserHistorique) location.assign(params.url);
      return;
    }

    if (params.pousserHistorique) {
      history.replaceState(
        { presseTransition: true, scrollY: window.scrollY, produitId: params.produitId } satisfies EtatHistorique,
        "",
      );
      history.pushState(
        { presseTransition: true, scrollY: 0, produitId: params.produitId } satisfies EtatHistorique,
        "",
        params.url,
      );
    }

    dernierProduitId = params.produitId || doc.querySelector<HTMLElement>(".vitrine")?.dataset.vId || dernierProduitId;
    echangerDocument(doc, params.direction, params.scrollRetour, params.produitId);

    const photoArrivee =
      params.direction === "aller"
        ? racine.querySelector<HTMLImageElement>(".vm-photo img")
        : trouverCarteProduit(racine, params.produitId)?.querySelector<HTMLImageElement>("img") ?? null;

    if (!copie || !departRect || !photoArrivee || !photoArrivee.isConnected) {
      // Carte absente (ex. après filtrage) ou image indisponible : pas de vol, zéro résidu.
      interrompre("cible-absente");
      return;
    }

    const arriveeRect = rectDe(photoArrivee);
    if (arriveeRect.largeur <= 1 || arriveeRect.hauteur <= 1) {
      interrompre("geometrie-nulle");
      return;
    }

    await animerScenario(copie, departRect, arriveeRect, ratio, params.direction, photoArrivee);
  }

  const surClic = (ev: MouseEvent) => {
    if (ev.defaultPrevented) return;
    const t = ev.target;
    if (!(t instanceof Element)) return;
    const ancre = t.closest<HTMLAnchorElement>("a[href]");
    if (!ancre || ancre.hasAttribute("download") || (ancre.target && ancre.target !== "_self")) return;

    const brut = ancre.getAttribute("href") ?? "";
    if (!brut || brut.startsWith("#") || brut.startsWith("mailto:") || brut.startsWith("tel:")) return;

    let cible: URL;
    try {
      cible = new URL(ancre.href, location.href);
    } catch {
      return;
    }
    if (!estDansSite(cible, baseUrl) || cible.href === location.href) return;

    const carte = ancre.closest<HTMLElement>(".v-carte");
    const photoDepart = carte?.querySelector<HTMLImageElement>("img") ?? null;
    const estVersFiche = cible.pathname.includes("/produits/");
    const declencheur = ev.detail > 0 ? "pointeur" : "clavier";

    const proprietaire = choisirProprietaireTransition({
      declencheur,
      mouvementReduit: mouvementReduit(),
      transitionNativeDisponible: false,
      deuxExtremitesPretes: imagePrete(photoDepart),
      geometrieSure: Boolean(estVersFiche && imagePrete(photoDepart)),
      modificateur: ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey,
      bouton: ev.button,
      memeOrigine: cible.origin === location.origin,
    });

    if (proprietaire === "lien") return; // Lien natif intégralement préservé.

    ev.preventDefault();
    const produitId =
      carte?.dataset.vProduit ??
      carte?.querySelector<HTMLElement>("[data-panier-ajouter]")?.dataset.panierAjouter ??
      /\/produits\/([^/]+)\/?$/.exec(cible.pathname)?.[1] ??
      "";
    controleur.demarrer(cible.href, {
      declencheur,
      mouvementReduit: false,
      transitionNativeDisponible: false,
      deuxExtremitesPretes: true,
      geometrieSure: true,
      memeOrigine: true,
    });
    void executerTransition({
      url: cible.href,
      direction: "aller",
      photoDepart,
      produitId,
      scrollRetour: 0,
      pousserHistorique: true,
    });
  };

  const surPopstate = (ev: PopStateEvent) => {
    const etat = ev.state as Partial<EtatHistorique> | null;
    const scrollRetour = typeof etat?.scrollY === "number" ? etat.scrollY : 0;
    const produitId = etat?.produitId ?? dernierProduitId;
    const photoDepart = racine.querySelector<HTMLImageElement>(".vm-photo img");

    if (mouvementReduit()) {
      interrompre("popstate-reduit");
      void chargerDocument(location.href, new AbortController().signal).then((doc) => {
        if (doc && !detruit) echangerDocument(doc, "retour", scrollRetour, produitId);
        else location.reload();
      });
      return;
    }

    controleur.retour(location.href, {
      carteVisible: imagePrete(photoDepart),
      mouvementReduit: false,
      transitionNativeDisponible: false,
    });
    void executerTransition({
      url: location.href,
      direction: "retour",
      photoDepart,
      produitId,
      scrollRetour,
      pousserHistorique: false,
    });
  };

  racine.addEventListener("click", surClic);
  window.addEventListener("popstate", surPopstate);

  return {
    interrompre,
    detruire() {
      detruit = true;
      interrompre("detruire");
      racine.removeEventListener("click", surClic);
      window.removeEventListener("popstate", surPopstate);
      libererPage();
    },
  };
}
