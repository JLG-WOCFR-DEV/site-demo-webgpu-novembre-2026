import "./folio.css";
import { projette, REGLAGES, Ressort, Vitesse } from "./gesture.ts";

type Vue = "bande" | "grille" | "album";
const vues: Vue[] = ["bande", "grille", "album"];
const libelles = { bande: "Bande", grille: "Grille", album: "Album" };
const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim();
const numero = (n: number) => String(n).padStart(2, "0");
const sortie = "cubic-bezier(0.23,1,0.32,1)";
// Album : comme un tirage dans le révélateur. Le tirage précédent s'efface d'un coup ; le cadre du nouveau, à son
// format, paraît d'abord en papier (PAPIER_MS au moins, le temps que l'image soit décodée), puis l'image y monte en
// REVELATEUR_MS. Les vignettes suivent la sélection en vague, à CASCADE_MS d'écart, 8 au plus.
const PAPIER_MS = 90;
const REVELATEUR_MS = 520;
const CASCADE_MS = 30;

// Boîte du bitmap et partie visible. Deux cartes peuvent montrer la même photo avec des
// cadrages différents (cover, contain, centrée ou alignée au bord).
function cadrage(img: HTMLImageElement, fenetre?: DOMRect) {
  const cadre = img.getBoundingClientRect(), style = getComputedStyle(img);
  if (!cadre.width || !cadre.height || !img.naturalWidth || !img.naturalHeight) return;
  const [ax, ay] = style.objectPosition.split(" ");
  if (!ax?.endsWith("%") || !ay?.endsWith("%")) return;
  const x = cadre.width / img.naturalWidth, y = cadre.height / img.naturalHeight;
  const ajustement = style.objectFit;
  if (ajustement !== "cover" && ajustement !== "contain" && !(ajustement === "fill" && Math.abs(x / y - 1) < 0.015)) return;
  const facteur = ajustement === "cover" ? Math.max(x, y) : Math.min(x, y);
  const largeur = img.naturalWidth * facteur, hauteur = img.naturalHeight * facteur;
  const gauche = cadre.left + (cadre.width - largeur) * parseFloat(ax) / 100;
  const haut = cadre.top + (cadre.height - hauteur) * parseFloat(ay) / 100;
  let dessus = 0, droite = 0, dessous = 0, cote = 0;
  if (style.clipPath !== "none") {
    // Une inversion en plein vol reprend aussi le recadrage déjà peint.
    const inset = /^inset\(([^)]+)\)$/.exec(style.clipPath)?.[1]?.split(/\s+/);
    if (!inset?.length || inset.some(v => !v.endsWith("%") && parseFloat(v) !== 0)) return;
    const valeurs = inset.map(v => parseFloat(v) / 100);
    dessus = valeurs[0]!; droite = valeurs[1] ?? dessus;
    dessous = valeurs[2] ?? dessus; cote = valeurs[3] ?? droite;
  }
  const visible = {
    gauche: Math.max(gauche, cadre.left + cote * cadre.width, fenetre?.left ?? -Infinity),
    haut: Math.max(haut, cadre.top + dessus * cadre.height, fenetre?.top ?? -Infinity),
    droite: Math.min(gauche + largeur, cadre.right - droite * cadre.width, fenetre?.right ?? Infinity),
    bas: Math.min(haut + hauteur, cadre.bottom - dessous * cadre.height, fenetre?.bottom ?? Infinity),
  };
  if (visible.droite <= visible.gauche || visible.bas <= visible.haut) return;
  const coupe = [(visible.haut - haut) / hauteur, (gauche + largeur - visible.droite) / largeur,
    (haut + hauteur - visible.bas) / hauteur, (visible.gauche - gauche) / largeur];
  return { gauche, haut, largeur, hauteur, visible, masque: `inset(${coupe.map(v => (100 * v) + "%").join(" ")})` };
}

type Cadrage = NonNullable<ReturnType<typeof cadrage>>;
function posePhoto(photo: Cadrage, cadre: DOMRect): Keyframe {
  return {
    objectFit: "fill", transformOrigin: "0 0", clipPath: photo.masque,
    transform: `translate(${photo.gauche - cadre.left}px, ${photo.haut - cadre.top}px) scale(${photo.largeur / cadre.width}, ${photo.hauteur / cadre.height})`,
  };
}

function titreDe(figure: HTMLElement) {
  const legende = figure.querySelector("figcaption");
  return legende?.querySelector("h1,h2,h3,h4,h5,h6") ?? legende?.querySelector("strong:not(p *)") ?? legende?.firstElementChild;
}

// Les rectangles du texte suivent les retours à la ligne du navigateur, les mots en emphase
// et les liens. Le masque laisse les nœuds de texte, les noms et la sélection intacts.
function finsDeLignes(el: Element) {
  const boite = el.getBoundingClientRect();
  if (!boite.height) return [1];
  const texte = document.createRange();
  texte.selectNodeContents(el);
  const rects = [...texte.getClientRects()].filter(r => r.height && r.width).sort((a, b) => a.top - b.top);
  const lignes: { haut: number; bas: number }[] = [];
  for (const rect of rects) {
    const ligne = lignes.at(-1);
    if (ligne && rect.top < (ligne.haut + ligne.bas) / 2) ligne.bas = Math.max(ligne.bas, rect.bottom);
    else lignes.push({ haut: rect.top, bas: rect.bottom });
  }
  return lignes.length ? lignes.map((ligne, i) => {
    const suite = lignes[i + 1];
    return suite ? Math.min(1, Math.max(0, ((ligne.bas + suite.haut) / 2 - boite.top) / boite.height)) : 1;
  }) : [1];
}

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
  const voiles = new Set<HTMLElement>();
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

  function annuler() {
    libererGeste();
    clearTimeout(finMolette);
    finMolette = 0;
    cancelAnimationFrame(rappel);
    rappel = 0;
    for (const a of mouvements.values()) a.cancel();
    mouvements.clear();
    for (const voile of voiles) voile.remove();
    voiles.clear();
  }

  function jouer(el: Element, images: Keyframe[], duree: number, delai = 0, courbe = sortie) {
    mouvements.get(el)?.cancel();
    const a = el.animate(images, { duration: duree, delay: delai, easing: courbe, fill: "backwards" });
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

  function revelerLegende(f: HTMLElement, titreAvant?: DOMRect, decalage = 0) {
    const titre = titreDe(f);
    if (titre) {
      const fin = titre.getBoundingClientRect();
      if (titreAvant?.height && fin.height && finsDeLignes(titre).length === 1) {
        const depart = `translate(${titreAvant.left - fin.left}px,${titreAvant.top - fin.top}px) scale(${titreAvant.height / fin.height})`;
        jouer(titre, [{ transform: depart, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], 390);
      } else {
        jouer(titre, [{ clipPath: "inset(0 0 100% 0)", transform: "translateY(.28em)" }, { clipPath: "inset(0)", transform: "none" }], 235, decalage + 70);
      }
    }
    const notices = [...f.querySelectorAll("figcaption p")].filter(p => p !== titre && !p.contains(titre ?? null));
    let delai = decalage + 155;
    for (const notice of notices) {
      const lignes = finsDeLignes(notice);
      const images: Keyframe[] = [{ clipPath: "inset(0 0 100% 0)", easing: sortie }];
      for (const fin of lignes) images.push({ clipPath: `inset(0 0 ${100 * (1 - fin)}% 0)`, easing: sortie });
      jouer(notice, images, Math.min(440, 110 + 70 * lignes.length), delai, "linear");
      delai = Math.min(decalage + 260, delai + 55);
    }
  }

  function entrer(anime: boolean, origine?: Cadrage, titreAvant?: DOMRect) {
    if (!anime || courant < 0) return;
    const f = figures[courant]!;
    const img = photos[courant];
    if (reduit.matches) { jouer(f, [{ opacity: 0.8 }, { opacity: 1 }], 100); return; }
    if (img) {
      const fin = origine && cadrage(img, vue === "bande" ? piste!.getBoundingClientRect() : undefined);
      if (origine && fin) {
        const cadre = img.getBoundingClientRect();
        jouer(img, [posePhoto(origine, cadre), posePhoto(fin, cadre)], 420);
      } else jouer(img, [{ opacity: 0.10 }, { opacity: 1 }], 490);
    }
    revelerLegende(f, titreAvant);
  }

  // Le cadre du nouveau tirage, à son format, en papier ; le voile se lève quand l'image est décodée (PAPIER_MS au
  // moins, une seconde au plus) et l'image monte en densité, comme dans le révélateur. Le voile couvre l'image et
  // elle seule : la notice et les commandes gardent leur place.
  function developper(img: HTMLImageElement) {
    const boite = img.getBoundingClientRect(), zone = piste!.getBoundingClientRect();
    if (!boite.width || !boite.height) return;
    const voile = document.createElement("div");
    voile.className = "folio-voile";
    voile.setAttribute("aria-hidden", "true");
    Object.assign(voile.style, { left: boite.left - zone.left + "px", top: boite.top - zone.top + "px", width: boite.width + "px", height: boite.height + "px" });
    piste!.append(voile);
    voiles.add(voile);
    const pose = performance.now();
    const lever = () => {
      if (!voiles.has(voile)) return;
      const a = voile.animate([{ opacity: 1 }, { opacity: 0 }], {
        // Linéaire : la densité monte à vitesse constante, comme dans le bain. Rempli des deux côtés : le voile levé
        // reste transparent jusqu'à son retrait (sinon une image de papier entre la fin et onfinish).
        duration: REVELATEUR_MS, delay: Math.max(0, PAPIER_MS - (performance.now() - pose)), easing: "linear", fill: "both",
      });
      a.onfinish = () => { voile.remove(); voiles.delete(voile); };
    };
    if (img.complete && img.naturalWidth) lever();
    else void Promise.race([img.decode().catch(() => undefined), new Promise(r => setTimeout(r, 1000))]).then(lever);
  }

  // Les vignettes rejoignent leur place en vague : la plus proche de la sélection d'abord, les autres à CASCADE_MS
  // d'écart. Les positions de départ sont celles déjà peintes (une vague interrompue repart d'où elle en est).
  function releverVignettes() {
    return new Map(visibles.map(i => [vignettes[i]!, vignettes[i]!.getBoundingClientRect().top]));
  }
  function vaguer(avant: Map<HTMLElement, number>) {
    const zone = index.getBoundingClientRect(), choisi = visibles.indexOf(courant);
    const arrivees = visibles.map(i => vignettes[i]!.getBoundingClientRect());
    visibles.forEach((i, rang) => {
      const b = vignettes[i]!, depart = avant.get(b), fin = arrivees[rang]!;
      if (depart === undefined || Math.abs(depart - fin.top) < 0.5 || fin.bottom < zone.top || fin.top > zone.bottom) return;
      jouer(b, [{ transform: `translateY(${depart - fin.top}px)` }, { transform: "none" }], 380, CASCADE_MS * Math.min(8, Math.abs(rang - choisi)));
    });
  }

  function choisir(i: number, anime: boolean, vitesse = 0) {
    if (!visibles.includes(i)) return;
    const change = courant !== i;
    const developpe = change && anime && !reduit.matches && vue === "album";
    const avantVignettes = developpe && !index.hidden ? releverVignettes() : undefined;
    annuler();
    courant = i;
    afficher();
    caler(anime, vitesse);
    if (change && vue === "album") {
      const nouvelle = photos[i];
      if (developpe && nouvelle) {
        developper(nouvelle);
        revelerLegende(figures[i]!, undefined, PAPIER_MS);
      } else entrer(anime);
      if (avantVignettes) vaguer(avantVignettes);
    }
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
    const photo = photos[courant];
    const titre = courant >= 0 ? titreDe(figures[courant]!) : null;
    const relier = anime && !entreCollections && !reduit.matches;
    const origine = relier && photo ? cadrage(photo, vue === "bande" ? piste!.getBoundingClientRect() : undefined) : undefined;
    const titreAvant = relier && titre && finsDeLignes(titre).length === 1 ? titre.getBoundingClientRect() : undefined;
    annuler();
    vue = v;
    afficher();
    if (vue !== "bande") piste!.scrollLeft = 0;
    caler(false);
    if (entreCollections) deplacerCartes(avant);
    else entrer(anime, origine, titreAvant);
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
