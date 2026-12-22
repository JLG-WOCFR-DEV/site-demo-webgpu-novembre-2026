/**
 * Presse — le récit : une section qui raconte quelque chose pendant qu'on la traverse. Quatre scènes, celles des sites de
 * référence du Créateur (Forma, Chromatic, Abysses, Mémoire).
 *
 *   <section data-recit="plan">       un plan d'architecte dont les murs deviennent une grille éditoriale
 *     <div data-recit-cadre> <ul data-recit-grille> <li data-recit-piece="x y l h">…</li> … </ul> </div>
 *   <section data-recit="teintes">    un rail plein écran ; la palette de la page suit la diapositive
 *     <div data-rail> <ol data-rail-piste> <li data-recit-teinte="#papier #encre #accent">…</li> … </ol> </div>
 *   <section data-recit="descente">   une descente : la lumière baisse, la lampe suit le pointeur (WebGPU)
 *     <div data-recit-fond></div> <article data-recit-palier="200">…</article> …
 *   <section data-recit="fonds">      une carte et une frise fixes qui suivent la notice lue
 *     <a data-recit-lieu="62 40" href="#notice">…</a> … <article id="notice" data-recit-annee="1968">…</article> …
 *
 * Le HTML se lit dans l'ordre sans ce module : grille, rangée qui défile, chapitres, carte et liste. Rien n'est retenu :
 * la page défile toujours à sa vitesse. Mouvement réduit : la grille est posée d'emblée, la palette change sans fondu,
 * l'eau est immobile et la carte ne se recadre pas.
 *
 * API : controleRecit(section) → { detruire() } ; initRecit(racine) arme toutes les [data-recit].
 */

/* ---------------------------------------------------------------- pur */

export const RECITS = ["plan", "teintes", "descente", "fonds"] as const;
export type NomRecit = (typeof RECITS)[number];
export type Cadre = { x: number; y: number; l: number; h: number };
export type Teinte = readonly [papier: string, encre: string, accent: string];

export const borner = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const doux = (t: number) => t * t * (3 - 2 * t);

/** Où l'on en est d'une section plus haute que l'écran : 0 quand son haut touche celui de l'écran, 1 quand son bas touche le bas. */
export const traversee = (haut: number, hauteur: number, ecran: number) => (hauteur > ecran ? borner(-haut / (hauteur - ecran)) : haut <= 0 ? 1 : 0);

/** « x y l h » en pour cent ; null si illisible ou hors du plan. */
export function lirePiece(texte: string | null | undefined): Cadre | null {
  const n = (texte ?? "").trim().split(/[\s,]+/).map(Number);
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v))) return null;
  const [x, y, l, h] = n as [number, number, number, number];
  return x >= 0 && y >= 0 && l > 0 && h > 0 && x + l <= 100.01 && y + h <= 100.01 ? { x, y, l, h } : null;
}
/** Le plan tourné d'un quart de tour, pour un écran en hauteur. */
export const TOURNE: Readonly<Record<string, string>> = { haut: "gauche", gauche: "haut", bas: "droite", droite: "bas" };
export const tourner = (c: Cadre): Cadre => ({ x: c.y, y: c.x, l: c.h, h: c.l });
/** Une pièce en pixels dans un plan de cette taille. */
export const poser = (c: Cadre, l: number, h: number): Cadre => ({ x: (c.x / 100) * l, y: (c.y / 100) * h, l: (c.l / 100) * l, h: (c.h / 100) * h });
export const entre = (a: Cadre, b: Cadre, t: number): Cadre => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, l: a.l + (b.l - a.l) * t, h: a.h + (b.h - a.h) * t });
/** L'avancée de la pièce i sur n : le plan tient, les pièces partent l'une après l'autre, la grille tient. */
export function etape(p: number, i: number, n: number) {
  const depart = 0.14 + (n > 1 ? (i / (n - 1)) * 0.2 : 0);
  return doux(borner((p - depart) / 0.44));
}

const HEXA = /^#[0-9a-f]{6}$/i;
export function lireTeinte(texte: string | null | undefined): Teinte | null {
  const t = (texte ?? "").trim().split(/\s+/);
  return t.length === 3 && t.every((c) => HEXA.test(c)) ? (t as unknown as Teinte) : null;
}
/** Deux couleurs mêlées en lumière linéaire : à mi-chemin, ni gris ni sombre. */
export function meler(a: string, b: string, t: number) {
  const canal = (hexa: string, d: number) => (Number.parseInt(hexa.slice(1 + d, 3 + d), 16) / 255) ** 2.2;
  return `#${[0, 2, 4].map((d) => Math.round(borner((canal(a, d) * (1 - t) + canal(b, d) * t) ** (1 / 2.2)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

/** La profondeur à la ligne de lecture y, entre des paliers posés à des hauteurs croissantes. */
export function profondeur(y: number, paliers: readonly { y: number; metres: number }[]) {
  if (!paliers.length) return 0;
  if (y <= paliers[0]!.y) return paliers[0]!.metres;
  for (let i = 1; i < paliers.length; i++) {
    const a = paliers[i - 1]!, b = paliers[i]!;
    if (y < b.y) return a.metres + ((y - a.y) / Math.max(1, b.y - a.y)) * (b.metres - a.metres);
  }
  return paliers.at(-1)!.metres;
}
/** Ce qu'il reste de lumière du jour (1 en surface, presque rien sous mille mètres). */
export const lumiere = (metres: number) => Math.exp(-Math.max(0, metres) / 260);

/** Le recadrage de la carte (en pour cent de sa taille) qui rapproche un lieu du centre, sans découvrir un bord. */
export function recadrer(x: number, y: number, zoom: number) {
  const marge = (zoom - 1) * 50;
  const decale = (v: number) => borner((50 - v) * zoom, -marge, marge) + 0;
  return { x: decale(x), y: decale(y), zoom };
}

/* ---------------------------------------------------------------- page */

export interface ControleRecit {
  detruire(): void;
}
type Scene = (section: HTMLElement, fin: AbortSignal) => () => void;

const reduit = () => matchMedia("(prefers-reduced-motion: reduce)");
/** « 4 000 » : l'espace insécable ordinaire, que la fonte à chasse fixe possède. */
const nombre = (v: number) => Math.round(v).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0");

/** Appelle `maj` au défilement et au redimensionnement, une fois par image, tant que la section est proche de l'écran. */
function suivre(section: HTMLElement, fin: AbortSignal, maj: () => void) {
  let image = 0, proche = true;
  const demander = () => {
    if (!image && proche) image = requestAnimationFrame(() => ((image = 0), maj()));
  };
  const io = new IntersectionObserver(([e]) => ((proche = !!e?.isIntersecting), demander()), { rootMargin: "50%" });
  io.observe(section);
  addEventListener("scroll", demander, { passive: true, signal: fin });
  fin.addEventListener("abort", () => (io.disconnect(), cancelAnimationFrame(image)));
  return demander;
}

const plan: Scene = (section, fin) => {
  const grille = section.querySelector<HTMLElement>("[data-recit-grille]");
  const pieces = [...(grille?.querySelectorAll<HTMLElement>("[data-recit-piece]") ?? [])];
  const plans = pieces.map((el) => lirePiece(el.dataset.recitPiece));
  if (!grille || !pieces.length || plans.some((c) => !c)) return () => {};
  const portes = [...grille.querySelectorAll<HTMLElement>("[data-cote]")].map((el) => ({ el, cote: el.dataset.cote ?? "" }));
  let grilles: Cadre[] = [], depart: Cadre[] = [];
  const liberer = () => {
    section.classList.remove("est-plan", "est-pose", "est-tourne");
    for (const { el, cote } of portes) el.dataset.cote = cote;
    for (const v of ["--recit-p", "--recit-haut"]) section.style.removeProperty(v);
    for (const el of pieces) for (const v of ["left", "top", "width", "height", "--recit-e", "--recit-photo"]) el.style.removeProperty(v);
  };
  const maj = () => {
    if (!grilles.length) return;
    const p = traversee(section.getBoundingClientRect().top, section.offsetHeight, innerHeight);
    section.style.setProperty("--recit-p", p.toFixed(4));
    pieces.forEach((el, i) => {
      const e = etape(p, i, pieces.length);
      const c = entre(depart[i]!, grilles[i]!, e);
      el.style.left = `${c.x.toFixed(1)}px`;
      el.style.top = `${c.y.toFixed(1)}px`;
      el.style.width = `${c.l.toFixed(1)}px`;
      el.style.height = `${c.h.toFixed(1)}px`;
      el.style.setProperty("--recit-e", e.toFixed(4));
      el.style.setProperty("--recit-photo", borner((e - 0.45) / 0.55).toFixed(4));
    });
    section.classList.toggle("est-pose", p > 0.8);
  };
  const demander = suivre(section, fin, maj);
  const mesurer = () => {
    liberer();
    grilles = [];
    if (reduit().matches) return;
    // La grille telle que la feuille la pose, dans la hauteur de l'écran : l'arrivée. Le plan : le départ.
    section.classList.add("est-plan", "est-mesure");
    grilles = pieces.map((el) => ({ x: el.offsetLeft, y: el.offsetTop, l: el.offsetWidth, h: el.offsetHeight }));
    const l = grille.clientWidth, h = grille.clientHeight;
    section.classList.remove("est-mesure");
    const marge = 28, tourne = h > l;
    section.classList.toggle("est-tourne", tourne);
    for (const { el, cote } of portes) el.dataset.cote = tourne ? (TOURNE[cote] ?? cote) : cote;
    section.style.setProperty("--recit-haut", `${h - marge}px`);
    depart = plans.map((c) => {
      const r = poser(tourne ? tourner(c!) : c!, l - marge, h - marge);
      return { ...r, x: r.x + marge };
    });
    maj();
  };
  let largeur = 0, hauteur = 0;
  const ro = new ResizeObserver(() => {
    if (innerWidth === largeur && Math.abs(innerHeight - hauteur) < 90) return demander(); // la barre d'adresse d'un téléphone
    largeur = innerWidth;
    hauteur = innerHeight;
    mesurer();
  });
  ro.observe(document.documentElement);
  reduit().addEventListener("change", mesurer, { signal: fin });
  void document.fonts.ready.then(() => !fin.aborted && mesurer());
  return () => (ro.disconnect(), liberer());
};

const teintes: Scene = (section, fin) => {
  const racine = document.documentElement;
  const rail = section.querySelector<HTMLElement>("[data-rail]");
  const vues = [...section.querySelectorAll<HTMLElement>("[data-recit-teinte]")];
  const compte = section.querySelector<HTMLElement>("[data-recit-compte]");
  const palettes = vues.map((v) => lireTeinte(v.dataset.recitTeinte));
  if (!rail || !vues.length) return () => {};
  const NOMS = ["--paper", "--ink", "--spot"] as const;
  const lire = () => {
    const s = getComputedStyle(racine);
    return NOMS.map((n) => s.getPropertyValue(n).trim()) as unknown as Teinte;
  };
  const base = lire();
  let index = 0, dedans = false, image = 0, courante = base;
  const ecrire = (t: Teinte) => {
    courante = t;
    NOMS.forEach((n, i) => (t === base ? racine.style.removeProperty(n) : racine.style.setProperty(n, t[i]!)));
    dispatchEvent(new Event("pli:relayout")); // le moteur relit le papier et l'encre
  };
  const viser = () => {
    const but = (dedans && palettes[index]) || base;
    cancelAnimationFrame(image);
    if (but.every((c, i) => c === courante[i])) return;
    if (reduit().matches || !courante.every((c) => HEXA.test(c)) || !but.every((c) => HEXA.test(c))) return ecrire(but);
    const de = courante, t0 = performance.now();
    const pas = () => {
      const t = borner((performance.now() - t0) / 480);
      if (t >= 1) return ecrire(but);
      ecrire(de.map((c, i) => meler(c, but[i]!, doux(t))) as unknown as Teinte);
      image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
  };
  const montrer = (i: number) => {
    index = borner(i, 0, vues.length - 1);
    vues.forEach((v, k) => v.toggleAttribute("data-recit-actif", k === index));
    if (compte) compte.textContent = `${index + 1} / ${vues.length}`;
    viser();
  };
  rail.addEventListener("rail:change", (e) => montrer((e as CustomEvent<{ index: number }>).detail.index), { signal: fin });
  // La palette ne prend la page que lorsque la scène en occupe le milieu.
  const io = new IntersectionObserver(([e]) => ((dedans = !!e?.isIntersecting), viser()), { rootMargin: "-50% 0px -49% 0px" });
  void import("./rail.ts").then((m) => m.initRail(section)).then(() => {
    if (fin.aborted) return;
    section.classList.add("est-rail");
    rail.scrollLeft = 0; // la rangée a pu défiler avant que le rail la prenne
    for (const b of section.querySelectorAll<HTMLElement>("[data-rail-precedent], [data-rail-suivant]")) b.hidden = false;
    montrer(index);
    io.observe(section);
  }, (e) => console.warn("[presse] rail indisponible", e));
  return () => {
    io.disconnect();
    cancelAnimationFrame(image);
    ecrire(base);
  };
};

const descente: Scene = (section, fin) => {
  const fond = section.querySelector<HTMLElement>("[data-recit-fond]");
  const paliers = [...section.querySelectorAll<HTMLElement>("[data-recit-palier]")];
  const jauge = section.querySelector<HTMLElement>("[data-recit-jauge]");
  const liens = [...section.querySelectorAll<HTMLAnchorElement>("[data-recit-ancres] a")];
  if (!fond || !paliers.length) return () => {};
  const metres = paliers.map((el) => Math.max(0, Number(el.dataset.recitPalier) || 0));
  let eau: { avancer(p: number, metres: number, jour: number): void } | null = null;
  let montage: { stop(): void } | null = null;
  let vus = -1;
  const maj = () => {
    const haut = section.getBoundingClientRect().top;
    const p = traversee(haut, section.offsetHeight, innerHeight);
    const lecture = -haut + innerHeight / 2;
    const m = profondeur(lecture, paliers.map((el, i) => ({ y: el.offsetTop + el.offsetHeight / 2, metres: metres[i]! })));
    section.style.setProperty("--recit-p", p.toFixed(4));
    if (jauge) jauge.textContent = `${m < 0.5 ? "" : "−"}${nombre(m)} m · ${nombre(1 + m / 10)} bar`;
    const ici = paliers.filter((el) => el.offsetTop <= lecture).length - 1;
    if (ici !== vus) {
      vus = ici;
      liens.forEach((a, i) => (i === Math.max(0, ici) ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    }
    eau?.avancer(p, m, lumiere(m));
  };
  const demander = suivre(section, fin, maj);
  addEventListener("resize", demander, { signal: fin });
  const monter = () => {
    import("../matieres/abysse.ts").then((m) => {
      if (!fin.aborted) montage = m.abysse(fond, section, (a) => ((eau = a), maj()));
    }, (err) => console.warn("[presse] descente sans WebGPU", err));
  };
  // L'eau n'est demandée qu'à l'approche de la scène ; sans WebGPU, le dégradé de la feuille reste.
  const io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return;
    io.disconnect();
    if ("gpu" in navigator && navigator.gpu) monter();
  }, { rootMargin: "60%" });
  io.observe(section);
  maj();
  return () => {
    io.disconnect();
    montage?.stop();
    section.style.removeProperty("--recit-p");
  };
};

const fonds: Scene = (section, fin) => {
  const carte = section.querySelector<HTMLElement>("[data-recit-carte]");
  const lieux = [...section.querySelectorAll<HTMLAnchorElement>("[data-recit-lieu]")];
  const notices = [...section.querySelectorAll<HTMLElement>("[data-recit-annee]")];
  const compte = section.querySelector<HTMLElement>("[data-recit-compte]");
  const annee = section.querySelector<HTMLElement>("[data-recit-date]");
  if (!carte || !notices.length) return () => {};
  const visibles = () => notices.filter((n) => n.offsetParent !== null);
  let active: HTMLElement | null = null;
  const choisir = (n: HTMLElement | null) => {
    if (n === active) return;
    active?.removeAttribute("data-recit-actif");
    active = n;
    n?.setAttribute("data-recit-actif", "");
    for (const a of lieux) {
      const ici = !!n && a.hash === `#${n.id}`;
      if (ici) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
    if (annee) annee.textContent = n?.dataset.recitAnnee ?? "";
    if (n) section.style.setProperty("--recit-t", n.style.getPropertyValue("--recit-t") || "0");
    const [x, y] = (lieux.find((a) => a.hash === `#${n?.id}`)?.dataset.recitLieu ?? "50 50").split(/\s+/).map(Number) as [number, number];
    const r = recadrer(x, y, n && !reduit().matches ? 1.7 : 1);
    carte.style.setProperty("--recit-x", `${r.x.toFixed(2)}%`);
    carte.style.setProperty("--recit-y", `${r.y.toFixed(2)}%`);
    carte.style.setProperty("--recit-zoom", String(r.zoom));
  };
  const maj = () => {
    const b = section.getBoundingClientRect();
    if (b.top > innerHeight * 0.5 || b.bottom < innerHeight * 0.3) return choisir(null);
    // La notice lue : la dernière dont le haut est passé au-dessus de la ligne de lecture (sous la carte, sur téléphone).
    const ligne = innerWidth <= 860 ? carte.getBoundingClientRect().bottom + innerHeight * 0.25 : innerHeight * 0.5;
    const v = visibles();
    choisir(v.filter((n) => n.getBoundingClientRect().top <= ligne).at(-1) ?? v[0] ?? null);
  };
  const demander = suivre(section, fin, maj);
  section.addEventListener("change", () => {
    const n = visibles().length;
    if (compte) compte.textContent = `${n} notice${n > 1 ? "s" : ""}`;
    demander();
  }, { signal: fin });
  addEventListener("resize", demander, { signal: fin });
  section.classList.add("est-suivi");
  maj();
  return () => {
    choisir(null);
    section.classList.remove("est-suivi");
  };
};

const SCENES: Record<NomRecit, Scene> = { plan, teintes, descente, fonds };
const armees = new WeakMap<HTMLElement, ControleRecit>();
export const controleRecit = (section: HTMLElement) => armees.get(section);

export function armerRecit(section: HTMLElement): ControleRecit | null {
  const deja = armees.get(section);
  if (deja) return deja;
  const nom = section.dataset.recit as NomRecit;
  if (!RECITS.includes(nom)) return null;
  const arret = new AbortController();
  const defaire = SCENES[nom](section, arret.signal);
  const c: ControleRecit = {
    detruire() {
      arret.abort();
      defaire();
      armees.delete(section);
    },
  };
  armees.set(section, c);
  return c;
}

export function initRecit(racine: ParentNode = document) {
  for (const s of racine.querySelectorAll<HTMLElement>("[data-recit]")) armerRecit(s);
}
