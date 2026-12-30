/**
 * Cimaise — une galerie d'exposition : une réglette de vignettes d'un côté, la photo au milieu, sa légende de l'autre.
 * On choisit une vignette, on glisse la photo, ou on tourne la molette ; les photos passent d'un bord à l'autre.
 *
 *   <section data-cimaise="glisse" aria-label="Portraits">
 *     <ul><li><figure><img src="petite.webp" data-cimaise-grand="grande.webp" alt="…" /><figcaption>…</figcaption></figure></li>…</ul>
 *   </section>
 *
 * La liste n'est ni copiée ni déplacée : chaque `img` et chaque `figcaption` va dans sa case de la grille CSS. Sans
 * JavaScript, elle reste une liste de figures. Tout est en DOM : transform, opacity, filter et clip-path.
 *
 * Le mouvement est un tapis : les photos sont posées sur des places entières et `p` glisse de l'une à l'autre par un
 * ressort, qu'on peut interrompre. Aller de la 2e à la 30e photo ne fait donc passer qu'une photo, pas vingt-huit.
 */
import { projette, DECELERATION, Ressort, Vitesse2 } from "./gesture.ts";

/* ---------------------------------------------------------------- réglages */

const EFFETS = ["glisse", "rideau", "profondeur", "fondu"] as const;
const SENS = ["gauche-droite", "droite-gauche", "haut-bas", "bas-haut"] as const;
const COTES = ["gauche", "droite", "haut", "bas"] as const;
const COTES_TEXTE = ["droite", "gauche", "bas"] as const;
export type EffetCimaise = (typeof EFFETS)[number];
export type SensCimaise = (typeof SENS)[number];
type Cote = (typeof COTES)[number];

export interface ReglagesCimaise {
  effet: EffetCimaise;
  /** Où vont les photos quand on avance. */
  sens: SensCimaise;
  /** Secondes. */
  duree: number;
  /** Flou de la photo qui arrive, en pixels. */
  flou: number;
  menu: Cote;
  vignette: number;
  rangs: number;
  texte: (typeof COTES_TEXTE)[number];
  largeur: number;
  cadre: "contenir" | "couvrir";
  marge: number;
  molette: "auto" | "oui" | "non";
}
export const DEFAUTS: ReglagesCimaise = {
  effet: "glisse", sens: "gauche-droite", duree: 0.9, flou: 14, menu: "gauche", vignette: 56, rangs: 1, texte: "droite", largeur: 360,
  cadre: "contenir", marge: 0, molette: "auto",
};

const borner = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const nombre = (v: string | undefined, defaut: number, a: number, b: number) => {
  const n = Number.parseFloat((v ?? "").replace(",", "."));
  return Number.isFinite(n) ? borner(n, a, b) : defaut;
};
const parmi = <T extends string>(v: string | undefined, choix: readonly T[], defaut: T) => (choix.includes(v as T) ? (v as T) : defaut);

export function lireReglages(d: DOMStringMap | Record<string, string | undefined>): ReglagesCimaise {
  return {
    effet: parmi(d.cimaise, EFFETS, DEFAUTS.effet),
    sens: parmi(d.cimaiseSens, SENS, DEFAUTS.sens),
    duree: nombre(d.cimaiseDuree, DEFAUTS.duree, 0.2, 3),
    flou: nombre(d.cimaiseFlou, DEFAUTS.flou, 0, 40),
    menu: parmi(d.cimaiseMenu, COTES, DEFAUTS.menu),
    vignette: nombre(d.cimaiseVignette, DEFAUTS.vignette, 40, 160),
    rangs: Math.round(nombre(d.cimaiseRangs, DEFAUTS.rangs, 1, 4)),
    texte: parmi(d.cimaiseTexte, COTES_TEXTE, DEFAUTS.texte),
    largeur: nombre(d.cimaiseLargeur, DEFAUTS.largeur, 200, 640),
    cadre: parmi(d.cimaiseCadre, ["contenir", "couvrir"], DEFAUTS.cadre),
    marge: nombre(d.cimaiseMarge, DEFAUTS.marge, 0, 160),
    molette: parmi(d.cimaiseMolette, ["auto", "oui", "non"], DEFAUTS.molette),
  };
}

/* ---------------------------------------------------------------- calculs purs */

/** La grille CSS : la scène, puis la légende et la réglette posées autour. Étroit : tout l'un sous l'autre. */
export function trame(menu: Cote, texte: ReglagesCimaise["texte"], etroit: boolean) {
  let zones = [["scene"]];
  const colonnes = ["minmax(0, 1fr)"], lignes = ["minmax(0, 1fr)"];
  const border = (cote: Cote, nom: string, taille: string) => {
    if (cote === "gauche" || cote === "droite") {
      zones = zones.map((l) => (cote === "gauche" ? [nom, ...l] : [...l, nom]));
      colonnes[cote === "gauche" ? "unshift" : "push"](taille);
    } else {
      zones[cote === "haut" ? "unshift" : "push"](zones[0]!.map(() => nom));
      lignes[cote === "haut" ? "unshift" : "push"](taille);
    }
  };
  if (etroit) {
    border(menu === "haut" ? "haut" : "bas", "menu", "var(--cimaise-menu)");
    border("bas", "texte", "fit-content(42%)");
  } else {
    border(texte, "texte", texte === "bas" ? "fit-content(42%)" : "min(var(--cimaise-largeur), 40%)");
    border(menu, "menu", "var(--cimaise-menu)");
  }
  return { zones: zones.map((l) => `"${l.join(" ")}"`).join(" "), colonnes: colonnes.join(" "), lignes: lignes.join(" ") };
}

export interface PosePhoto {
  /** Décalage le long du mouvement, en largeurs (ou hauteurs) de scène. */
  decalage: number;
  echelle: number;
  opacite: number;
  /** 0 à 1, à multiplier par le réglage. */
  flou: number;
  /** Ce qu'on cache de la photo, au bord de départ et au bord d'arrivée de l'axe, puis sur les deux autres (0 à 1). */
  rogne: readonly [debut: number, fin: number, travers: number];
}

/**
 * Où est une photo à `d` places de l'œil (−1 : la précédente, 0 : posée, 1 : la suivante). `signe` : +1 si les photos vont
 * vers la droite ou le bas. Rognée à la scène : rien ne déborde sur la réglette ni sur la légende.
 */
export function poser(effet: EffetCimaise, d: number, signe: 1 | -1, arrive: boolean): PosePhoto {
  const a = Math.min(1, Math.abs(d));
  let decalage = -signe * borner(d, -1, 1), echelle = 1, opacite = 1;
  let debut = 0, fin = 1;
  if (effet === "glisse") opacite = arrive ? 1 - 0.6 * a : 1;
  else if (effet === "fondu") {
    decalage *= 0.04;
    opacite = 1 - a;
  } else if (effet === "profondeur") {
    decalage *= 0.22;
    echelle = d > 0 ? 1 - 0.3 * a : 1 + 0.35 * a;
    opacite = (1 - a) ** (d > 0 ? 1 : 1.6);
  } else {
    // Un seul bord traverse la scène : d'un côté la photo qui part, de l'autre celle qui vient.
    if (d > 0 === signe > 0) fin = 1 - a;
    else debut = a;
    decalage *= 0.12;
  }
  // La fenêtre [debut, fin] de la scène, vue depuis la photo déplacée et agrandie.
  const local = (u: number, dec: number) => borner((u - 0.5 - dec) / echelle + 0.5, 0, 1);
  return { decalage, echelle, opacite, flou: arrive ? a : 0, rogne: [local(debut, decalage), 1 - local(fin, decalage), local(0, 0)] };
}

/** Le tapis : quelle photo est sur quelle place entière. */
export class Tapis {
  readonly places = new Map<number, number>();
  /** La place visée. */
  but = 0;
  constructor(photo: number) {
    this.places.set(0, photo);
  }
  get photo() {
    return this.places.get(this.but)!;
  }
  private met(place: number, photo: number) {
    for (const [k, v] of this.places) if (v === photo) this.places.delete(k);
    this.places.set(place, photo);
  }
  private vue = (k: number, p: number) => Math.abs(k - p) < 1 && this.places.has(k);
  /** Vise une photo. `p` : où en est le tapis. Une photo déjà en vue garde sa place ; on ne remplace jamais une photo en vue. */
  vers(photo: number, dir: 1 | -1, p: number) {
    for (const [k, v] of this.places) if (v === photo && this.vue(k, p)) return (this.but = k);
    let k = this.but + dir;
    while (this.vue(k, p)) k += dir;
    this.met(k, photo);
    return (this.but = k);
  }
  /** Prépare les deux voisines, pour les tirer à la main. */
  voisines(avant: number, apres: number, p: number) {
    for (const [k, photo] of [[this.but - 1, avant], [this.but + 1, apres]] as const) {
      if (!this.vue(k, p) && ![...this.places].some(([j, v]) => v === photo && (j === this.but || this.vue(j, p)))) this.met(k, photo);
    }
  }
  /** Posé : il ne reste que la photo visée. */
  ranger() {
    const photo = this.photo;
    this.places.clear();
    this.places.set(this.but, photo);
  }
}

/* ---------------------------------------------------------------- page */

const FEUILLE = `
.cimaise-prete { position: relative; isolation: isolate; display: grid; overflow: hidden; --cimaise-menu: calc(var(--cimaise-vignette) * var(--cimaise-rangs) + 3px * (var(--cimaise-rangs) - 1)); }
.cimaise-prete > :is(ul, ol), .cimaise-prete > :is(ul, ol) > li, .cimaise-prete :is(figure, picture) { display: contents; }
.cimaise-scene { grid-area: scene; background: var(--cimaise-fond, transparent); cursor: grab; user-select: none; -webkit-user-select: none; }
.cimaise-scene:active { cursor: grabbing; }
.cimaise-photo { grid-area: scene; z-index: 1; box-sizing: border-box; width: 100%; height: 100%; min-height: 0; max-width: none; margin: 0; padding: var(--cimaise-marge); object-fit: contain; pointer-events: none; visibility: hidden; }
.cimaise-couvre > :is(ul, ol) .cimaise-photo { object-fit: cover; }
.cimaise-panneau { grid-area: texte; z-index: 2; background: var(--cimaise-panneau, transparent); }
.cimaise-legende { grid-area: texte; z-index: 3; box-sizing: border-box; min-height: 0; margin: 0; padding: clamp(16px, 2vw, 32px); overflow-y: auto; overscroll-behavior: contain; color: var(--cimaise-encre, inherit); opacity: 0; visibility: hidden; filter: blur(6px); transition: opacity 140ms ease-out, filter 140ms ease-out, visibility 0s 140ms; }
.cimaise-legende.cimaise-la { opacity: 1; visibility: visible; filter: none; transition: opacity 300ms cubic-bezier(.23,1,.32,1) var(--cimaise-attente), filter 300ms cubic-bezier(.23,1,.32,1) var(--cimaise-attente), visibility 0s var(--cimaise-attente); }
.cimaise-net .cimaise-legende { transition: none; }
.cimaise-menu { grid-area: menu; z-index: 3; display: grid; gap: 3px; grid-template-columns: repeat(var(--cimaise-rangs), var(--cimaise-vignette)); grid-auto-rows: calc(var(--cimaise-vignette) * 1.25); align-content: safe center; min-width: 0; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; background: var(--cimaise-reglette, transparent); }
.cimaise-couche > .cimaise-menu { grid-template-columns: none; grid-template-rows: repeat(var(--cimaise-rangs), var(--cimaise-vignette)); grid-auto-rows: auto; grid-auto-flow: column; grid-auto-columns: max(44px, calc(var(--cimaise-vignette) * .8)); align-content: normal; justify-content: safe center; overflow: auto hidden; }
.cimaise-menu button { display: block; padding: 0; border: 0; background: none; cursor: pointer; }
.cimaise-menu img { display: block; width: 100%; height: 100%; object-fit: cover; opacity: .32; transition: opacity 180ms ease-out; }
.cimaise-menu [aria-current] img { opacity: 1; }
.cimaise-menu button:focus-visible { outline: 3px solid var(--cimaise-accent, currentColor); outline-offset: -3px; }
@media (hover: hover) and (pointer: fine) { .cimaise-menu button:not([aria-current]):hover img { opacity: .75; } }
@media (prefers-reduced-motion: reduce) { .cimaise-legende { filter: none; } }
`;
let feuillePosee = false;

export interface ControleCimaise {
  /** Va à la photo i. `anime` : non par défaut. */
  aller(i: number, anime?: boolean): void;
  /** La photo suivante (1) ou précédente (−1), en boucle. */
  avancer(pas: 1 | -1, anime?: boolean): void;
  /** Relit les attributs. */
  regler(): void;
  etat(): { photo: number; pose: boolean };
  detruire(): void;
}
const armees = new WeakMap<HTMLElement, ControleCimaise>();
export const controleCimaise = (el: HTMLElement) => armees.get(el);

export function armerCimaise(racine: HTMLElement): ControleCimaise | null {
  const deja = armees.get(racine);
  if (deja) return deja;
  const liste = racine.querySelector<HTMLElement>(":scope > ul, :scope > ol");
  const articles = [...(liste?.children ?? [])].flatMap((el) => {
    const img = el.querySelector("img");
    return img ? [{ el: el as HTMLElement, img, src: img.getAttribute("src"), legende: el.querySelector<HTMLElement>("figcaption") }] : [];
  });
  if (!liste || !articles.length) return null;
  if (!feuillePosee) {
    feuillePosee = true;
    const s = document.createElement("style");
    s.dataset.presse = "cimaise";
    s.textContent = FEUILLE;
    document.head.append(s);
  }

  const arret = new AbortController();
  const { signal } = arret;
  const calme = matchMedia("(prefers-reduced-motion: reduce)");
  const n = articles.length;
  let r = lireReglages(racine.dataset);
  const tapis = new Tapis(0);
  /** Où en est le tapis, en places. */
  const p = new Ressort(0, undefined, "espace", 1 / 2000);
  let origine = 0, courante = -1, image = 0, dernier = 0, vue = false;
  /** Lu d'abord ici : posée large puis corrigée par l'observateur, la salle sauterait à l'ouverture d'un téléphone. */
  let etroit = racine.clientWidth > 0 && racine.clientWidth < 760;

  const boite = (classe: string) => Object.assign(document.createElement("div"), { className: classe });
  const scene = boite("cimaise-scene"), panneau = boite("cimaise-panneau"), menu = boite("cimaise-menu");
  menu.setAttribute("role", "toolbar");
  menu.setAttribute("aria-label", "Choisir une photo");
  const boutons = articles.map(({ img, legende, src }, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", legende?.querySelector("h2, h3, h4, strong")?.textContent?.trim() || img.alt || `Photo ${i + 1}`);
    const v = new Image();
    v.alt = "";
    v.loading = "lazy";
    v.decoding = "async";
    v.draggable = false;
    if (src) v.src = src;
    b.append(v);
    b.addEventListener("click", (e) => aller(i, e.detail > 0), { signal });
    return b;
  });
  menu.append(...boutons);
  for (const a of articles) {
    a.img.classList.add("cimaise-photo");
    a.legende?.classList.add("cimaise-legende");
  }

  const vertical = () => r.sens === "haut-bas" || r.sens === "bas-haut";
  const signe = () => (r.sens === "gauche-droite" || r.sens === "haut-bas" ? 1 : -1);
  const capture = () => r.molette === "oui" || (r.molette === "auto" && document.documentElement.scrollHeight <= innerHeight + 4);

  /* ───── Dessiner ───── */

  let montrees = new Set<number>();
  function dessiner() {
    const s = signe(), axe = vertical() ? "Y" : "X";
    const effet = calme.matches ? "fondu" : r.effet;
    const ici = new Set<number>();
    for (const [k, i] of tapis.places) {
      const d = k - p.x;
      if (Math.abs(d) >= 1) continue;
      ici.add(i);
      const { style } = articles[i]!.img;
      const o = poser(effet, d, s, k !== origine);
      const [a, b, t] = o.rogne.map((v) => `${(v * 100).toFixed(3)}%`) as [string, string, string];
      const flou = calme.matches ? 0 : o.flou * r.flou;
      style.visibility = "visible";
      style.zIndex = d < 0 ? "2" : "1";
      style.transform = d === 0 ? "" : `translate${axe}(${calme.matches ? 0 : (o.decalage * 100).toFixed(3)}%) scale(${o.echelle.toFixed(4)})`;
      style.opacity = d === 0 ? "" : o.opacite.toFixed(3);
      style.filter = flou > 0.2 ? `blur(${flou.toFixed(1)}px)` : "";
      style.clipPath = d === 0 ? "" : vertical() ? `inset(${a} ${t} ${b} ${t})` : `inset(${t} ${b} ${t} ${a})`;
    }
    for (const i of montrees) if (!ici.has(i)) articles[i]!.img.removeAttribute("style");
    montrees = ici;
  }
  const tourner = (t: number) => {
    const bouge = p.pas(borner((t - dernier) / 1000, 0, 0.05));
    dernier = t;
    dessiner();
    image = bouge ? requestAnimationFrame(tourner) : 0;
    if (!bouge && p.repos) reposer();
  };
  const lancer = () => {
    if (image) return;
    dernier = performance.now();
    image = requestAnimationFrame(tourner);
  };
  function reposer() {
    origine = tapis.but;
    tapis.ranger();
    dessiner();
    for (const pas of [0, 1, -1]) grandir((courante + pas + n) % n);
  }
  /** Le grand fichier prend la place du petit une fois décodé. */
  const grandes = new Set<number>();
  function grandir(i: number) {
    const { img } = articles[i]!, src = img.dataset.cimaiseGrand;
    if (!vue || !src || grandes.has(i)) return;
    grandes.add(i);
    const g = new Image();
    g.src = src;
    g.decode().then(() => {
      if (!signal.aborted) img.src = src;
    }, () => grandes.delete(i));
  }

  /* ───── Choisir ───── */

  /** La photo choisie change : sa légende, sa vignette. Le tapis, lui, suit. */
  function choisir(i: number, anime: boolean) {
    if (i === courante) return;
    const premiere = courante < 0;
    courante = i;
    racine.classList.toggle("cimaise-net", !anime);
    articles.forEach((a, k) => {
      a.el.inert = k !== i;
      a.legende?.classList.toggle("cimaise-la", k === i);
    });
    boutons.forEach((b, k) => {
      b.tabIndex = k === i ? 0 : -1;
      if (k === i) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    centrer(anime);
    grandir(i);
    if (!premiere) racine.dispatchEvent(new CustomEvent("cimaise:change", { bubbles: true, detail: { index: i } }));
  }
  function centrer(anime: boolean) {
    const b = boutons[courante]!;
    menu.scrollTo({
      top: b.offsetTop - menu.offsetTop - (menu.clientHeight - b.offsetHeight) / 2,
      left: b.offsetLeft - menu.offsetLeft - (menu.clientWidth - b.offsetWidth) / 2,
      behavior: anime && !calme.matches ? "smooth" : "auto",
    });
  }
  function aller(i: number, anime = false, dir: 1 | -1 = i > courante ? 1 : -1) {
    if (!articles[i] || i === courante) return;
    const but = tapis.vers(i, dir, p.x);
    choisir(i, anime);
    if (anime) {
      p.regle({ reponse: calme.matches ? 0.22 : r.duree, rebond: 0 }).vers(but);
      lancer();
    } else {
      cancelAnimationFrame(image);
      image = 0;
      p.pose(but);
      reposer();
    }
  }
  const avancer = (pas: 1 | -1, anime = false) => aller((courante + pas + n) % n, anime, pas);

  menu.addEventListener("keydown", (e) => {
    const saut = r.rangs;
    const cible = { ArrowRight: courante + 1, ArrowLeft: courante - 1, ArrowDown: courante + saut, ArrowUp: courante - saut, Home: 0, End: n - 1 }[e.key];
    if (cible === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    aller(borner(cible, 0, n - 1));
    boutons[courante]!.focus({ preventScroll: true });
  }, { signal });

  /* ───── La main et la molette ───── */

  const vitesse = new Vitesse2();
  let prise: { id: number; x: number; y: number; p: number } | null = null;
  /** De pixels en places : tirer vers où vont les photos avance. */
  const places = (dx: number, dy: number) => (signe() * (vertical() ? dy : dx)) / ((vertical() ? scene.clientHeight : scene.clientWidth) || 1);
  scene.addEventListener("pointerdown", (e) => {
    // Un second doigt : c'est un pincement, la photo revient et la page s'agrandit.
    if (prise && !e.isPrimary) lacher(e);
    if (e.button !== 0 || n < 2 || prise || !e.isPrimary || (e.pointerType === "touch" && scene.style.touchAction === "auto")) return;
    prise = { id: e.pointerId, x: e.clientX, y: e.clientY, p: p.x };
    scene.setPointerCapture(e.pointerId);
    vitesse.reset();
    vitesse.addEvent(e);
    tapis.voisines((courante - 1 + n) % n, (courante + 1) % n, p.x);
    p.tiens(p.x, 0);
  }, { signal });
  scene.addEventListener("pointermove", (e) => {
    if (e.pointerId !== prise?.id) return;
    vitesse.addEvent(e);
    const x = prise.p + places(e.clientX - prise.x, e.clientY - prise.y);
    // Sans voisine de ce côté (deux photos seulement), la photo résiste.
    p.tiens(borner(x, tapis.places.has(tapis.but - 1) ? tapis.but - 1 : tapis.but - 0.08, tapis.places.has(tapis.but + 1) ? tapis.but + 1 : tapis.but + 0.08));
    dessiner();
  }, { signal });
  const lacher = (e: PointerEvent) => {
    const annule = e.type !== "pointerup";
    prise = null;
    const v = annule ? 0 : places(...vitesse.get(e.timeStamp));
    // Un tiers du chemin suffit, élan compris.
    const elan = projette(p.x, v, DECELERATION.rapide) - tapis.but;
    const vise = tapis.but + (Math.abs(elan) > 0.3 ? Math.sign(elan) : 0);
    if (!annule && tapis.places.has(vise)) tapis.but = vise;
    choisir(tapis.photo, true);
    p.regle({ reponse: Math.min(r.duree, 0.6), rebond: 0 }).lacher(v, tapis.but);
    lancer();
  };
  for (const type of ["pointerup", "pointercancel"] as const) {
    scene.addEventListener(type, (e) => {
      if (e.pointerId === prise?.id) lacher(e);
    }, { signal });
  }

  // Safari sélectionne le texte voisin malgré `user-select`, puis emporte cette sélection : le doigt ne se relève jamais.
  for (const type of ["selectstart", "dragstart"]) scene.addEventListener(type, (e) => e.preventDefault(), { signal });

  let cumul = 0, attente = 0;
  racine.addEventListener("wheel", (e) => {
    if (e.ctrlKey || !capture() || prise) return;
    // La réglette et une longue légende défilent d'elles-mêmes.
    const bloc = (e.target as Element).closest<HTMLElement>(".cimaise-menu, .cimaise-legende");
    if (bloc && (bloc.scrollHeight > bloc.clientHeight + 1 || bloc.scrollWidth > bloc.clientWidth + 1)) return;
    e.preventDefault();
    if (e.timeStamp < attente) return;
    cumul += (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 33 : 1);
    if (Math.abs(cumul) < 50) return;
    avancer(cumul > 0 ? 1 : -1, true);
    cumul = 0;
    attente = e.timeStamp + 220;
  }, { passive: false, signal });

  /* ───── Mise en place ───── */

  /** Au doigt, une page qui défile garde son geste. Pincer agrandit toujours ; page agrandie, le doigt la déplace. */
  const toucher = () => {
    const agrandie = (visualViewport?.scale ?? 1) > 1.01;
    scene.style.touchAction = agrandie || (vertical() && !capture()) ? "auto" : capture() ? "pinch-zoom" : "pan-y pinch-zoom";
  };
  visualViewport?.addEventListener("resize", toucher, { signal });

  const regler = () => {
    r = lireReglages(racine.dataset);
    const t = trame(r.menu, r.texte, etroit);
    const { style } = racine;
    style.gridTemplateAreas = t.zones;
    style.gridTemplateColumns = t.colonnes;
    style.gridTemplateRows = t.lignes;
    const rangs = etroit ? 1 : r.rangs;
    for (const [k, v] of [["vignette", `${etroit ? Math.min(r.vignette, 64) : r.vignette}px`], ["rangs", rangs], ["largeur", `${r.largeur}px`], ["marge", `${etroit ? Math.min(r.marge, 16) : r.marge}px`], ["attente", `${Math.round(r.duree * 380)}ms`]] as const) {
      style.setProperty(`--cimaise-${k}`, String(v));
    }
    const couche = etroit || r.menu === "haut" || r.menu === "bas";
    racine.classList.toggle("cimaise-couche", couche);
    racine.classList.toggle("cimaise-couvre", r.cadre === "couvrir");
    menu.setAttribute("aria-orientation", couche ? "horizontal" : "vertical");
    toucher();
    dessiner();
    if (courante >= 0) centrer(false);
  };
  const ro = new ResizeObserver(() => {
    if (!racine.clientWidth) return;
    etroit = racine.clientWidth < 760;
    regler();
  });
  const io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting || vue) return;
    vue = true;
    if (!image) reposer();
  });
  racine.prepend(menu, scene, panneau);
  racine.classList.add("cimaise-prete");
  regler();
  choisir(0, false);
  ro.observe(racine);
  io.observe(racine);

  const c: ControleCimaise = {
    aller: (i, anime) => aller(i, anime),
    avancer,
    regler,
    etat: () => ({ photo: courante, pose: !image && !prise }),
    detruire() {
      arret.abort();
      cancelAnimationFrame(image);
      ro.disconnect();
      io.disconnect();
      for (const el of [menu, scene, panneau]) el.remove();
      for (const a of articles) {
        a.el.inert = false;
        a.img.classList.remove("cimaise-photo");
        a.img.removeAttribute("style");
        a.legende?.classList.remove("cimaise-legende", "cimaise-la");
      }
      racine.classList.remove("cimaise-prete", "cimaise-couche", "cimaise-couvre", "cimaise-net");
      racine.removeAttribute("style");
      armees.delete(racine);
    },
  };
  armees.set(racine, c);
  return c;
}

/** Arme chaque `[data-cimaise]` de la racine. */
export function initCimaise(racine: ParentNode = document): Map<HTMLElement, ControleCimaise> {
  const r = new Map<HTMLElement, ControleCimaise>();
  for (const el of racine.querySelectorAll<HTMLElement>("[data-cimaise]")) {
    const c = armerCimaise(el);
    if (c) r.set(el, c);
  }
  return r;
}
