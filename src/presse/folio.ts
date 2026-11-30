import "./folio.css";
import { projette, REGLAGES, Ressort, Vitesse } from "./gesture.ts";

type Vue = "bande" | "grille" | "album";
const vues: Vue[] = ["bande", "grille", "album"];
const libelles = { bande: "Bande", grille: "Grille", album: "Album" };
const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim();
const numero = (n: number) => String(n).padStart(2, "0");
const sortie = "cubic-bezier(0.23,1,0.32,1)";

function bouton(texte: string, action: (animer: boolean) => void, nom?: string) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texte;
  if (nom) b.setAttribute("aria-label", nom);
  b.addEventListener("click", e => action(e.detail > 0));
  return b;
}

function monter(racine: HTMLElement) {
  if (racine.classList.contains("folio-pret")) return;
  const piste = racine.querySelector<HTMLElement>(":scope > [data-folio-piste]");
  if (!piste) return;
  const figures = [...piste.querySelectorAll<HTMLElement>(":scope > figure")];
  if (!figures.length) return;
  const photos = figures.map(f => f.querySelector("img"));
  const titres = figures.map((f, i) => f.querySelector("h2,h3,h4,strong")?.textContent?.trim() || photos[i]?.alt || numero(i + 1));
  const categories = figures.map(f => f.dataset.folioFamille?.trim() ?? "");
  const textes = figures.map((f, i) => normaliser([titres[i], f.textContent, photos[i]?.alt, categories[i]].join(" ")));
  let vue: Vue = vues.find(v => v === racine.dataset.folio) ?? "bande";
  let famille = "", courant = 0;
  let visibles = figures.map((_, i) => i);
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");
  const mouvements = new Map<Element, Animation>();
  const ressort = new Ressort(0, REGLAGES.doux);
  let rappel = 0, finMolette = 0;
  const sortantes = new Set<HTMLImageElement>();
  let geste: { id: number; x: number; y: number; depart: number; tenu: boolean; frein: boolean } | null = null;
  let bloquerClic = false;

  const barre = document.createElement("div");
  barre.className = "folio-barre";
  const recherche = document.createElement("input");
  recherche.type = "search";
  recherche.placeholder = "Rechercher";
  recherche.setAttribute("aria-label", "Rechercher dans les images");
  const filtres = document.createElement("div");
  filtres.className = "folio-filtres";
  const choixFamilles = ["", ...new Set(categories.filter(Boolean))].map(valeur => {
    const b = bouton(valeur || "Tout", anime => {
      if (famille === valeur) return;
      famille = valeur;
      filtrer(anime);
    });
    filtres.append(b);
    return { valeur, b };
  });
  const modes = document.createElement("div");
  modes.className = "folio-modes";
  const boutonsVue = vues.map(v => {
    const b = bouton(libelles[v], anime => montrerVue(v, anime));
    modes.append(b);
    return b;
  });
  if (racine.hasAttribute("data-folio-filtres") && racine.dataset.folioFiltres !== "non") barre.append(recherche, filtres);
  barre.append(modes);
  const index = document.createElement("div");
  index.className = "folio-index";
  const vignettes = figures.map((_, i) => {
    const b = bouton("", anime => choisir(i, anime), titres[i]);
    const photo = photos[i];
    if (photo) {
      const miniature = document.createElement("img");
      miniature.src = photo.currentSrc || photo.src;
      miniature.alt = "";
      miniature.loading = "lazy";
      b.append(miniature);
    } else b.textContent = numero(i + 1);
    index.append(b);
    return b;
  });
  const navigation = document.createElement("div");
  navigation.className = "folio-navigation";
  const compteur = document.createElement("output");
  compteur.setAttribute("aria-label", "Image affichée");
  const precedent = bouton("←", anime => avancer(-1, anime), "Image précédente");
  const suivant = bouton("→", anime => avancer(1, anime), "Image suivante");
  navigation.append(compteur, precedent, suivant);
  racine.prepend(barre);
  racine.append(index, navigation);
  racine.classList.add("folio-pret");

  function libererGeste() {
    if (!geste) return;
    const { id, tenu, frein } = geste;
    geste = null;
    if (tenu || frein) bloquerClic = true;
    figures[courant]?.style.removeProperty("translate");
    if (piste!.hasPointerCapture(id)) piste!.releasePointerCapture(id);
  }

  function annuler(garderFondu = false) {
    libererGeste();
    clearTimeout(finMolette);
    finMolette = 0;
    cancelAnimationFrame(rappel);
    rappel = 0;
    for (const a of mouvements.values()) a.cancel();
    mouvements.clear();
    if (!garderFondu) {
      for (const copie of sortantes) copie.remove();
      sortantes.clear();
    }
  }

  function jouer(el: Element, images: Keyframe[], duree: number, delai = 0) {
    mouvements.get(el)?.cancel();
    const a = el.animate(images, { duration: duree, delay: delai, easing: sortie, fill: "backwards" });
    mouvements.set(el, a);
    a.onfinish = () => { if (mouvements.get(el) === a) mouvements.delete(el); };
  }

  function afficher() {
    racine.dataset.folio = vue;
    for (const [i, f] of figures.entries()) {
      const admis = visibles.includes(i);
      f.classList.toggle("folio-selection", i === courant);
      f.hidden = !admis || (vue === "album" && i !== courant);
      vignettes[i]!.hidden = !admis;
      vignettes[i]!.setAttribute("aria-pressed", String(i === courant));
    }
    index.hidden = vue !== "album" || !visibles.length;
    const rang = visibles.indexOf(courant);
    compteur.textContent = rang < 0 ? "Aucune image" : `${numero(rang + 1)} / ${numero(visibles.length)}`;
    const focus = document.activeElement;
    precedent.disabled = rang <= 0;
    suivant.disabled = rang < 0 || rang === visibles.length - 1;
    if (focus === suivant && suivant.disabled && !precedent.disabled) precedent.focus({ preventScroll: true });
    if (focus === precedent && precedent.disabled && !suivant.disabled) suivant.focus({ preventScroll: true });
    boutonsVue.forEach((b, i) => b.setAttribute("aria-pressed", String(vues[i] === vue)));
    choixFamilles.forEach(({ b, valeur }) => b.setAttribute("aria-pressed", String(valeur === famille)));
    const vignette = vignettes[courant];
    if (vignette && !index.hidden) index.scrollTop += vignette.getBoundingClientRect().top - index.getBoundingClientRect().top - (index.clientHeight - vignette.offsetHeight) / 2;
  }

  function signaler() {
    racine.dispatchEvent(new CustomEvent("folio:change", { bubbles: true, detail: { index: courant, vue, famille, total: visibles.length } }));
  }

  function ancre(i: number) {
    const f = figures[i]!;
    return Math.max(0, Math.min(piste!.scrollWidth - piste!.clientWidth, f.offsetLeft + (f.offsetWidth - piste!.clientWidth) / 2));
  }

  function caler(anime: boolean, vitesse = 0) {
    if (vue !== "bande" || courant < 0) return;
    const cible = ancre(courant);
    if (!anime || reduit.matches) { piste!.scrollLeft = cible; return; }
    ressort.pose(piste!.scrollLeft);
    ressort.lacher(vitesse, cible);
    let date = performance.now();
    const avancerRessort = (t: number) => {
      const enCours = ressort.pas(Math.max(0, (t - date) / 1000));
      date = t;
      piste!.scrollLeft = ressort.x;
      rappel = enCours ? requestAnimationFrame(avancerRessort) : 0;
    };
    rappel = requestAnimationFrame(avancerRessort);
  }

  function entrer(anime: boolean, origine?: DOMRect) {
    if (!anime || courant < 0) return;
    const f = figures[courant]!;
    const img = photos[courant];
    if (reduit.matches) { jouer(f, [{ opacity: 0.8 }, { opacity: 1 }], 100); return; }
    if (img) {
      const fin = img.getBoundingClientRect();
      if (origine?.width && origine.height && fin.width && fin.height) {
        const depart = `translate(${origine.left - fin.left}px,${origine.top - fin.top}px) scale(${origine.width / fin.width},${origine.height / fin.height})`;
        jouer(img, [{ transform: depart, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], 420);
      } else jouer(img, [{ opacity: 0.15 }, { opacity: 1 }], 280);
    }
    const titre = f.querySelector("figcaption > :first-child");
    const notice = f.querySelector("figcaption > p");
    if (titre) jouer(titre, [{ clipPath: "inset(0 0 100% 0)", transform: "translateY(.18em)" }, { clipPath: "inset(0)", transform: "none" }], 250, 35);
    if (notice && notice !== titre) jouer(notice, [{ opacity: 0, transform: "translateY(.3em)" }, { opacity: 1, transform: "none" }], 230, 85);
  }

  function choisir(i: number, anime: boolean, vitesse = 0) {
    if (!visibles.includes(i)) return;
    const change = courant !== i;
    const ancienne = photos[courant];
    const fondre = change && anime && !reduit.matches && vue === "album";
    // Le tirage peut encore entrer quand on choisit le suivant. Relever son opacité et sa pose
    // avant d'interrompre ses animations, et laisser finir la couche déjà en train de sortir.
    if (fondre && ancienne?.complete && ancienne.naturalWidth) {
      // Uniquement les pixels du tirage précédent. La notice et les commandes gardent leur place.
      const boite = ancienne.getBoundingClientRect(), zone = piste!.getBoundingClientRect();
      const copie = new Image();
      copie.alt = "";
      copie.setAttribute("aria-hidden", "true");
      copie.className = "folio-sortante";
      copie.src = ancienne.currentSrc || ancienne.src;
      Object.assign(copie.style, { left: boite.left - zone.left + "px", top: boite.top - zone.top + "px", width: boite.width + "px", height: boite.height + "px" });
      const opacite = getComputedStyle(ancienne).opacity;
      piste!.insertBefore(copie, piste!.querySelector(":scope > .folio-sortante"));
      sortantes.add(copie);
      const retrait = copie.animate([{ opacity: opacite }, { opacity: 0 }], { duration: 180, easing: sortie });
      retrait.onfinish = () => { copie.remove(); sortantes.delete(copie); };
    }
    annuler(fondre);
    courant = i;
    afficher();
    caler(anime, vitesse);
    if (change && vue === "album") entrer(anime);
    if (change) signaler();
  }
  function avancer(sens: number, anime: boolean) {
    const i = visibles[visibles.indexOf(courant) + sens];
    if (i !== undefined) choisir(i, anime);
  }
  // Relever les positions peintes avant d'interrompre le mouvement. Une deuxième demande peut
  // arriver pendant le déplacement ou pendant l'apparition d'une nouvelle carte.
  function releverCartes(anime: boolean) {
    return anime ? figures.map(f => f.hidden ? null : {
      boite: f.getBoundingClientRect(),
      opacite: Number(getComputedStyle(f).opacity),
    }) : [];
  }

  function deplacerCartes(avant: ReturnType<typeof releverCartes>) {
    if (!avant.length) return;
    // Toutes les mesures précèdent la première animation.
    const arrivees = visibles.map(i => figures[i]!.getBoundingClientRect());
    visibles.forEach((i, rang) => {
      const origine = avant[i], fin = arrivees[rang]!;
      const dx = origine ? origine.boite.left - fin.left : 0;
      const dy = origine ? origine.boite.top - fin.top : 6;
      const opacite = origine?.opacite ?? 0;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && opacite === 1) return;
      if (reduit.matches && opacite === 1) return;
      const depart = reduit.matches ? "none" : `translate(${dx}px,${dy}px)`;
      jouer(figures[i]!, [{ transform: depart, opacity: opacite }, { transform: "none", opacity: 1 }], reduit.matches ? 100 : 250);
    });
  }

  function montrerVue(v: Vue, anime: boolean) {
    if (vue === v) return;
    const entreCollections = vue !== "album" && v !== "album";
    const avant = releverCartes(anime && entreCollections);
    const origine = photos[courant]?.getBoundingClientRect();
    annuler();
    vue = v;
    afficher();
    if (vue !== "bande") piste!.scrollLeft = 0;
    caler(false);
    if (entreCollections) deplacerCartes(avant);
    else entrer(anime, origine);
    signaler();
  }
  function filtrer(anime: boolean) {
    const requete = normaliser(recherche.value);
    const avant = releverCartes(anime && vue !== "album");
    visibles = figures.flatMap((_, i) => (!famille || categories[i] === famille) && textes[i]!.includes(requete) ? [i] : []);
    if (!visibles.includes(courant)) {
      // Garder le voisin dans le sens de lecture, y compris si le filtre élimine la dernière photo.
      const voisin = visibles.find(i => i >= courant) ?? visibles.at(-1) ?? -1;
      if (vue === "album" && voisin >= 0) { choisir(voisin, anime); return; }
      libererGeste();
      courant = voisin;
    }
    annuler();
    afficher();
    caler(false);
    deplacerCartes(avant);
    signaler();
  }
  recherche.addEventListener("input", () => filtrer(false));
  racine.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) return;
    const surVignette = index.contains(e.target as Node);
    if (surVignette && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      const rang = visibles.indexOf(vignettes.indexOf(e.target as HTMLButtonElement));
      const sens = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1;
      const cible = e.key === "Home" ? 0 : e.key === "End" ? visibles.length - 1 : Math.max(0, Math.min(visibles.length - 1, rang + sens));
      const i = visibles[cible];
      if (i !== undefined) {
        choisir(i, false);
        vignettes[i]!.focus({ preventScroll: true });
      }
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      avancer(e.key === "ArrowRight" ? 1 : -1, false);
    } else if (visibles.length && (e.key === "Home" || e.key === "End")) {
      e.preventDefault();
      choisir((e.key === "Home" ? visibles[0] : visibles.at(-1))!, false);
    }
  });

  // Le déplacement suit la main. Au lâcher, le même échantillonnage temporel sert au rail et à l'album.
  const vitesse = new Vitesse();
  piste.addEventListener("dragstart", e => e.preventDefault());
  piste.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    bloquerClic = false;
    if (vue === "grille" || !visibles.length || (e.target as Element).closest("a,button,input")) return;
    const frein = vue === "bande" && (finMolette !== 0 || (rappel !== 0 && Math.abs(ressort.cible - piste.scrollLeft) > 1));
    if (vue === "bande") annuler();
    geste = { id: e.pointerId, x: e.clientX, y: e.clientY, depart: piste.scrollLeft, tenu: false, frein };
    vitesse.reset();
    vitesse.add(e.timeStamp, e.clientX);
  });
  piste.addEventListener("pointermove", e => {
    if (geste?.id !== e.pointerId) return;
    const dx = e.clientX - geste.x, dy = e.clientY - geste.y;
    if (!geste.tenu) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) { geste = null; return; }
      geste.tenu = true;
      piste.setPointerCapture(e.pointerId);
    }
    for (const point of e.getCoalescedEvents?.() ?? []) vitesse.add(point.timeStamp, point.clientX);
    vitesse.add(e.timeStamp, e.clientX);
    if (vue === "bande") piste.scrollLeft = geste.depart - dx;
    else if (!reduit.matches) figures[courant]!.style.translate = `${Math.tanh(dx / 180) * 28}px 0`;
  });
  function proche(position: number) {
    const largeur = piste!.clientWidth, limite = piste!.scrollWidth - largeur;
    if (limite <= 0) return courant;
    if (position <= 0) return visibles[0]!;
    if (position >= limite) return visibles[visibles.length - 1]!;
    const centre = position + largeur / 2;
    let choix = courant, ecart = Infinity;
    for (const i of visibles) {
      const f = figures[i]!;
      const distance = Math.abs(f.offsetLeft + f.offsetWidth / 2 - centre);
      if (distance < ecart) { choix = i; ecart = distance; }
    }
    return choix;
  }
  function terminer(e: PointerEvent) {
    if (!geste || geste.id !== e.pointerId) return;
    const { tenu, x, frein } = geste;
    libererGeste();
    if (!tenu) {
      if (frein) {
        const i = proche(piste!.scrollLeft);
        if (i !== courant) {
          courant = i;
          afficher();
          signaler();
        }
      }
      return;
    }
    if (e.type !== "pointerup") { caler(false); return; }
    const v = -vitesse.get(e.timeStamp);
    if (vue === "bande") choisir(proche(projette(piste!.scrollLeft, v)), true, v);
    else {
      const distance = projette(x - e.clientX, v);
      if (Math.abs(distance) > 24) avancer(Math.sign(distance), true);
    }
  }
  piste.addEventListener("pointerup", terminer);
  piste.addEventListener("pointercancel", terminer);
  piste.addEventListener("lostpointercapture", terminer);
  piste.addEventListener("click", e => {
    if (bloquerClic && e.detail) { e.preventDefault(); bloquerClic = false; return; }
    if (vue === "album" || (e.target as Element).closest("a,button")) return;
    const f = (e.target as Element).closest("figure");
    const i = figures.indexOf(f as HTMLElement);
    if (i < 0) return;
    courant = i;
    montrerVue("album", e.detail > 0);
  });
  piste.addEventListener("wheel", e => {
    const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
    if (vue === "grille" || !dx || e.ctrlKey || (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(dx)) || !visibles.length) return;
    e.preventDefault();
    const nouvelle = !finMolette;
    clearTimeout(finMolette);
    if (vue === "bande") {
      annuler();
      piste.scrollLeft += dx * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? piste.clientWidth : 1);
    } else if (nouvelle) avancer(Math.sign(dx), true);
    finMolette = window.setTimeout(() => {
      finMolette = 0;
      if (vue === "bande" && visibles.length) choisir(proche(piste.scrollLeft), true);
    }, 140);
  }, { passive: false });
  afficher();
  caler(false);
  let largeur = piste.clientWidth;
  new ResizeObserver(() => {
    if (piste.clientWidth === largeur) return;
    largeur = piste.clientWidth;
    annuler();
    caler(false);
  }).observe(piste);
}

export function initFolio(racine: ParentNode = document) {
  for (const el of racine.querySelectorAll<HTMLElement>("[data-folio]")) monter(el);
}
