/**
 * Vitrine — navigation réversible entre deux vraies pages de la boutique exportée (Lot 25a).
 *
 * La photo d'une carte s'agrandit jusqu'à la fiche, au pointeur seulement (scénarimage : `transition.ts`). Le reste suit
 * le lien natif : clavier, clic modifié, onglet, mouvement réduit, page d'une autre profondeur, erreur réseau.
 *
 * Ce que la page doit toujours vérifier :
 * - l'adresse et le contenu désignent la même page, même hors ligne ou après une interruption ;
 * - les liens de l'en-tête et du pied, qui restent en place, mènent au même endroit : ils sont relatifs, donc l'échange
 *   n'a lieu qu'entre deux pages de même profondeur ;
 * - rien ne survit à la transition (copie, styles, écouteurs, requête) : `creerRegistreObligations`.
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
  /** Adresse absolue de la racine du site exporté. */
  adresseSite: string;
  /** Durée de la transition au pointeur en ms (défaut 420, entre 120 et 900). */
  dureeMs?: number;
  /** Ré-arme le nouveau `<main>` après l'échange ; rend sa fonction de nettoyage. */
  rehydraterPage: () => () => void;
  /** Appelé après un échange réussi (devise, panier). */
  apresChangement?: () => void;
}

interface EtatHistorique {
  presseTransition: true;
  scrollY: number;
}

type RessourceDom = "requete" | "raf" | "copie-volante" | "styles-scene" | "ecouteur-echap";
type Sens = "aller" | "retour";

const DUREE_DEFAUT_MS = 420;
/** Au-delà, le navigateur reprend la main : il montre lui-même que la page charge. */
const ATTENTE_MAX_MS = 2500;
/** La copie attend la photo d'arrivée au plus ce temps après la fin du vol. */
const ATTENTE_PHOTO_MS = 1500;

function imagePrete(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.isConnected && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

/** Le cadre réellement occupé par la photo : en `contain`, la boîte de l'image déborde du sujet. */
export function cadrePhoto(boite: RectCadre, ratio: number, ajustement: string): RectCadre {
  if (ajustement !== "contain" && ajustement !== "scale-down") return boite;
  const largeur = Math.min(boite.largeur, boite.hauteur * ratio);
  const hauteur = Math.min(boite.hauteur, boite.largeur / ratio);
  return { x: boite.x + (boite.largeur - largeur) / 2, y: boite.y + (boite.hauteur - hauteur) / 2, largeur, hauteur };
}

function cadreDe(img: HTMLImageElement, ratio: number): RectCadre {
  const r = img.getBoundingClientRect();
  return cadrePhoto({ x: r.left, y: r.top, largeur: r.width, hauteur: r.height }, ratio, getComputedStyle(img).objectFit);
}

/** Nombre de dossiers entre la racine du site et la page, ou -1 hors du site. */
export function profondeurDans(url: URL, base: URL): number {
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return -1;
  return url.pathname.slice(base.pathname.length).split("/").length - 1;
}

const pageDe = (u: URL | Location) => u.pathname + u.search;

/** La photo de la carte qui mène à cette page. */
function photoDeCarte(racine: HTMLElement, page: string): { lien: HTMLAnchorElement; photo: HTMLImageElement | null } | null {
  for (const lien of racine.querySelectorAll<HTMLAnchorElement>("main .v-carte a[href]"))
    if (pageDe(new URL(lien.href)) === page) return { lien, photo: lien.closest(".v-carte")!.querySelector("img") };
  return null;
}

function creerCopieVolante(source: HTMLImageElement): HTMLDivElement {
  const cadre = document.createElement("div");
  cadre.className = "v-copie-volante";
  cadre.dataset.vCopieVolante = "";
  cadre.setAttribute("aria-hidden", "true");
  const clone = document.createElement("img");
  clone.src = source.currentSrc || source.src;
  clone.alt = "";
  clone.decoding = "sync";
  clone.draggable = false;
  cadre.append(clone);
  document.body.append(cadre);
  return cadre;
}

function poserCopie(copie: HTMLDivElement, depart: RectCadre, arrivee: RectCadre, t: number, ratio: number) {
  const etat = interpolerCadreSansEtirement(depart, arrivee, t, ratio);
  Object.assign(copie.style, { left: `${etat.cadre.x}px`, top: `${etat.cadre.y}px`, width: `${etat.cadre.largeur}px`, height: `${etat.cadre.hauteur}px` });
  Object.assign((copie.firstElementChild as HTMLImageElement).style, {
    width: `${etat.mediaLargeur}px`,
    height: `${etat.mediaHauteur}px`,
    transform: `translate3d(${etat.decalageX}px, ${etat.decalageY}px, 0)`,
  });
}

/** Ce que l'en-tête du document dit de la page : partage, favoris et outils lisent ces balises après l'échange. */
function reprendreEntete(doc: Document) {
  document.title = doc.title || document.title;
  for (const [sel, attribut] of [['link[rel="canonical"]', "href"], ['meta[name="description"]', "content"], ['meta[property="og:type"]', "content"], ['meta[property="og:title"]', "content"], ['meta[property="og:description"]', "content"], ['meta[property="og:url"]', "content"], ['meta[property="og:image"]', "content"]] as const) {
    const valeur = doc.head.querySelector(sel)?.getAttribute(attribut);
    if (valeur) document.head.querySelector(sel)?.setAttribute(attribut, valeur);
  }
  document.head.querySelector('script[type="application/ld+json"]')?.remove();
  const donnees = doc.head.querySelector('script[type="application/ld+json"]');
  if (donnees) document.head.append(document.importNode(donnees, true));
}

export interface NavigationMultipage {
  /** Interrompt la transition en cours et libère tout ce qu'elle tient. */
  interrompre(raison?: string): void;
  /** Désarme la navigation multipage. */
  detruire(): void;
}

/** Arme la navigation multipage réversible sur un site exporté (`.vitrine[data-v-page]`). */
export function armerNavigationMultipage(racine: HTMLElement, options: OptionsNavigationMultipage): NavigationMultipage {
  const base = new URL(options.adresseSite, location.href);
  const dureeMs = Math.max(120, Math.min(900, options.dureeMs ?? DUREE_DEFAUT_MS));
  const controleur = creerControleurTransition();
  const obligations = creerRegistreObligations<RessourceDom>();
  const cycle = new AbortController();
  let libererPage = options.rehydraterPage();
  /** La page affichée. L'adresse la devance pendant le chargement d'un Retour. */
  let affichee = pageDe(location);
  let derniereTouche = -Infinity;
  /** Change à chaque interruption : une réponse tardive reconnaît qu'elle n'est plus attendue. */
  let course = 0;
  let minuterieDefilement = 0;
  let avance: { url: string; html: Promise<string | null> } | undefined;
  /** La page a changé depuis le premier clic d'une série : la fin d'un double clic ne vise rien de la nouvelle. */
  let serieAncienne = false;

  racine.dataset.vTransitionEtat = "repos";

  /* ── Défilement : chaque entrée de l'historique garde le sien ── */
  const memoriserDefilement = () => {
    clearTimeout(minuterieDefilement);
    minuterieDefilement = 0;
    history.replaceState({ ...(history.state as object | null), presseTransition: true, scrollY: Math.round(scrollY) } satisfies EtatHistorique, "");
  };
  const defilementDe = (etat: unknown) => {
    const y = (etat as Partial<EtatHistorique> | null)?.scrollY;
    return typeof y === "number" && y > 0 ? y : 0;
  };
  // Le contenu d'un Retour arrive après l'adresse : le navigateur défilerait l'ancienne page.
  const restauration = history.scrollRestoration;
  history.scrollRestoration = "manual";
  const reprise = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (reprise && reprise.type !== "navigate" && !location.hash) scrollTo({ top: defilementDe(history.state), behavior: "instant" });
  addEventListener("scroll", () => {
    if (!minuterieDefilement && affichee === pageDe(location)) minuterieDefilement = window.setTimeout(memoriserDefilement, 200);
  }, { passive: true, signal: cycle.signal });

  function interrompre(raison = "interruption") {
    course++;
    obligations.toutLiberer(raison);
    controleur.interrompre(raison);
    racine.dataset.vTransitionEtat = "repos";
    delete racine.dataset.vTransitionProgression;
  }

  async function lire(url: string, signal?: AbortSignal, cache?: RequestCache): Promise<string | null> {
    try {
      const rep = await fetch(url, { signal, cache, headers: { Accept: "text/html" } });
      return rep.ok ? await rep.text() : null;
    } catch {
      return null;
    }
  }

  function analyser(html: string | null): Document | null {
    if (!html) return null;
    const doc = new DOMParser().parseFromString(html, "text/html");
    return doc.querySelector(".vitrine[data-v-page] main") ? doc : null;
  }

  /** Un lien survolé ou touché : sa page est souvent là avant la fin du clic. */
  const preparer = (ev: PointerEvent) => {
    const lien = (ev.target as Element | null)?.closest?.<HTMLAnchorElement>("main .v-carte a[href]") ?? (ev.target as Element | null)?.closest?.(".v-carte")?.querySelector<HTMLAnchorElement>("a[href]");
    if (!lien || avance?.url === lien.href || !echangeable(new URL(lien.href)) || mouvementReduit()) return;
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    avance = { url: lien.href, html: lire(lien.href) };
  };

  /** Une fiche, à la même profondeur que la page affichée, et sans vue (panier, recherche) ouverte par-dessus. */
  function echangeable(cible: URL): boolean {
    const profondeur = profondeurDans(cible, base);
    return profondeur > 0 && profondeur === profondeurDans(new URL(location.href), base) && cible.pathname.slice(base.pathname.length).startsWith("produits/")
      && pageDe(cible) !== affichee && !racine.hasAttribute("data-vm-active");
  }

  function echanger(doc: Document, sens: Sens, defilement: number, quittee: string) {
    const nouvelle = doc.querySelector<HTMLElement>(".vitrine[data-v-page]")!;
    libererPage();
    reprendreEntete(doc);
    racine.dataset.vPage = nouvelle.dataset.vPage ?? "";
    racine.dataset.vId = nouvelle.dataset.vId ?? "";
    racine.removeAttribute("data-vm-active");
    racine.querySelector("main")!.replaceWith(document.importNode(nouvelle.querySelector("main")!, true));
    affichee = pageDe(location);
    serieAncienne = true;
    libererPage = options.rehydraterPage();
    options.apresChangement?.();
    racine.dispatchEvent(new CustomEvent("vitrine:vue", { bubbles: true }));

    scrollTo({ top: defilement, behavior: "instant" });
    const carte = sens === "retour" ? photoDeCarte(racine, quittee)?.lien : undefined;
    const cible = carte ?? racine.querySelector<HTMLElement>("main h1") ?? racine.querySelector<HTMLElement>("main");
    if (cible && cible !== carte && !cible.hasAttribute("tabindex")) cible.tabIndex = -1;
    cible?.focus({ preventScroll: true });
  }

  function voler(source: { copie: HTMLDivElement; cadre: RectCadre; ratio: number }, sens: Sens, arrivee: HTMLImageElement) {
    const main = racine.querySelector<HTMLElement>("main")!;
    const titre = main.querySelector<HTMLElement>("h1");
    const details = main.querySelector<HTMLElement>(".vm-fiche-texte, .vm-grille");
    arrivee.style.visibility = "hidden";
    obligations.acquerir("styles-scene", () => {
      arrivee.style.removeProperty("visibility");
      titre?.style.removeProperty("opacity");
      titre?.style.removeProperty("transform");
      details?.style.removeProperty("opacity");
    }, sens);

    let raf = 0;
    let debut = 0;
    obligations.acquerir("raf", () => cancelAnimationFrame(raf), sens);
    const pas = (maintenant: number) => {
      debut ||= maintenant;
      const ecoule = maintenant - debut;
      const t = Math.min(1, ecoule / dureeMs);
      const scene = evaluerScenarioMaison(t);
      controleur.avancer(t);
      racine.dataset.vTransitionProgression = t.toFixed(2);
      if (titre) {
        titre.style.opacity = String(scene.titreProgression);
        titre.style.transform = `translate3d(0, ${(1 - scene.titreProgression) * 10}px, 0)`;
      }
      if (details) details.style.opacity = String(sens === "aller" ? scene.detailsOpacite : 0.35 + 0.65 * scene.cadreProgression);

      // L'image réelle ne prend le relais qu'une fois chargée : sinon la photo s'éteindrait à la fin du vol.
      const relais = !scene.copieActive && (imagePrete(arrivee) || ecoule > dureeMs + ATTENTE_PHOTO_MS);
      if (relais) {
        arrivee.style.removeProperty("visibility");
        obligations.liberer("copie-volante", "relais-image");
      } else if (obligations.estActive("copie-volante")) {
        // Relue à chaque image : la page peut défiler ou changer de largeur pendant le vol.
        poserCopie(source.copie, source.cadre, cadreDe(arrivee, source.ratio), scene.cadreProgression, source.ratio);
      }
      if (t >= 1 && !obligations.estActive("copie-volante")) return interrompre("fin");
      raf = requestAnimationFrame(pas);
    };
    // La copie est posée avant la première image : sans quoi la page d'arrivée apparaîtrait un instant sans photo.
    poserCopie(source.copie, source.cadre, source.cadre, 0, source.ratio);
    if (titre) titre.style.opacity = "0";
    if (details) details.style.opacity = sens === "aller" ? "0" : "0.35";
    raf = requestAnimationFrame(pas);
  }

  /** Charge `url`, échange le contenu, puis fait voler la photo. `historique` : un Retour, dont l'adresse a déjà changé. */
  async function aller(url: URL, historique: { etat: unknown } | null) {
    interrompre("nouvelle-transition");
    const moi = course;
    const abandon = new AbortController();
    const attente = window.setTimeout(() => abandon.abort(), ATTENTE_MAX_MS);
    obligations.acquerir("requete", () => (clearTimeout(attente), abandon.abort()), historique ? "historique" : "clic");
    racine.dataset.vTransitionEtat = "en-cours";
    // Au clavier (Alt + Gauche) comme en mouvement réduit, la page change sans vol.
    let vol = !mouvementReduit() && performance.now() - derniereTouche > 700;
    const surTouche = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      vol = false;
      // L'adresse d'un Retour a déjà changé : on renonce au vol, pas à la page.
      if (!(historique && obligations.estActive("requete"))) interrompre("echap");
    };
    document.addEventListener("keydown", surTouche);
    obligations.acquerir("ecouteur-echap", () => document.removeEventListener("keydown", surTouche), "transition");

    const prete = avance?.url === url.href ? avance.html : null;
    avance = undefined;
    const html = await Promise.race([
      // Un Retour reprend la page du cache, même périmée, comme le ferait le navigateur : il marche hors ligne.
      (async () => (await prete) ?? (await lire(url.href, abandon.signal, historique ? "force-cache" : "default")))(),
      new Promise<null>((ok) => abandon.signal.addEventListener("abort", () => ok(null), { once: true })),
    ]);
    // Une autre navigation, Échap ou le démontage a repris la main.
    if (moi !== course) return;
    if (abandon.signal.aborted && !historique) {
      interrompre("trop-long");
      return location.assign(url.href);
    }
    obligations.liberer("requete", "recue");
    const doc = analyser(html);
    if (!doc) {
      interrompre("destination-indisponible");
      return historique ? location.reload() : location.assign(url.href);
    }

    const quittee = affichee;
    const sens: Sens = doc.querySelector<HTMLElement>(".vitrine[data-v-page]")!.dataset.vPage === "produit" ? "aller" : "retour";
    const photo = sens === "aller" ? photoDeCarte(racine, pageDe(url))?.photo : racine.querySelector<HTMLImageElement>(".vm-photo span:not([hidden]) img");
    let source: { copie: HTMLDivElement; cadre: RectCadre; ratio: number } | undefined;
    if (vol && imagePrete(photo)) {
      const ratio = photo.naturalWidth / photo.naturalHeight;
      const cadre = cadreDe(photo, ratio);
      // Une photo hors de l'écran n'a pas de point de départ visible.
      if (cadre.largeur > 1 && cadre.y < innerHeight && cadre.y + cadre.hauteur > 0) {
        const copie = creerCopieVolante(photo);
        obligations.acquerir("copie-volante", () => copie.remove(), sens);
        source = { copie, cadre, ratio };
      }
    }
    controleur[sens === "aller" ? "demarrer" : "retour"](url.href, {
      declencheur: "pointeur", mouvementReduit: !source, transitionNativeDisponible: false, deuxExtremitesPretes: true, geometrieSure: true, carteVisible: Boolean(source),
    });

    if (!historique) {
      memoriserDefilement();
      history.pushState({ presseTransition: true, scrollY: 0 } satisfies EtatHistorique, "", url.href);
      history.scrollRestoration = "manual";
    }
    echanger(doc, sens, historique ? defilementDe(historique.etat) : 0, quittee);

    const arrivee = sens === "aller" ? racine.querySelector<HTMLImageElement>(".vm-photo img") : photoDeCarte(racine, quittee)?.photo;
    if (!source || !arrivee || arrivee.getBoundingClientRect().width < 1) return interrompre("sans-vol");
    voler(source, sens, arrivee);
  }

  const finDeSerie = (ev: MouseEvent) => {
    if (ev.detail < 2) serieAncienne = false;
    if (!serieAncienne) return;
    ev.preventDefault();
    ev.stopPropagation();
  };

  const surClic = (ev: MouseEvent) => {
    if (ev.defaultPrevented) return;
    const lien = (ev.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
    if (!lien || lien.hasAttribute("download") || (lien.target && lien.target !== "_self")) return;
    const cible = new URL(lien.href, location.href);
    if (!echangeable(cible)) return;
    const photo = lien.closest(".v-carte")?.querySelector("img");
    const proprietaire = choisirProprietaireTransition({
      declencheur: ev.detail > 0 ? "pointeur" : "clavier",
      mouvementReduit: mouvementReduit(),
      transitionNativeDisponible: false,
      deuxExtremitesPretes: imagePrete(photo),
      geometrieSure: imagePrete(photo),
      modificateur: ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey,
      bouton: ev.button,
      memeOrigine: true,
    });
    if (proprietaire === "lien") return;
    ev.preventDefault();
    derniereTouche = -Infinity;
    void aller(cible, null);
  };

  const surHistorique = (ev: PopStateEvent) => {
    clearTimeout(minuterieDefilement);
    minuterieDefilement = 0;
    // Un fragment (lien d'évitement, panier) change l'adresse sans changer de page.
    if (pageDe(location) === affichee) {
      // Revenu sur la page affichée avant l'arrivée d'une autre : celle-ci ne doit plus s'installer.
      if (obligations.estActive("requete")) interrompre("retour-sur-place");
      if (!location.hash) requestAnimationFrame(() => scrollTo({ top: defilementDe(ev.state), behavior: "instant" }));
      return;
    }
    void aller(new URL(location.href), { etat: ev.state });
  };

  const { signal } = cycle;
  racine.addEventListener("click", finDeSerie, { signal, capture: true });
  racine.addEventListener("click", surClic, { signal });
  racine.addEventListener("pointerover", (ev) => ev.pointerType === "mouse" && preparer(ev), { signal, passive: true });
  racine.addEventListener("pointerdown", preparer, { signal, passive: true });
  addEventListener("keydown", () => (derniereTouche = performance.now()), { signal, capture: true });
  addEventListener("popstate", surHistorique, { signal });
  addEventListener("pagehide", () => affichee === pageDe(location) && memoriserDefilement(), { signal });

  return {
    interrompre,
    detruire() {
      if (signal.aborted) return;
      cycle.abort();
      clearTimeout(minuterieDefilement);
      history.scrollRestoration = restauration;
      interrompre("detruire");
      libererPage();
    },
  };
}
