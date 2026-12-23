/**
 * Presse — l'espace : des photos posées dans un volume qu'on traverse. Trois usages, un seul module.
 *
 *   <div data-espace="libre" tabindex="0" role="group" aria-label="…">
 *     <ul>
 *       <li data-espace-annee="1889"><figure>
 *         <img src="…" width="900" height="718" alt="…" data-espace-grand="…" />
 *         <figcaption><h2>Les Grands Platanes</h2><p>…</p></figcaption>
 *       </figure></li> …
 *     </ul>
 *   </div>
 *
 *   data-espace="libre"          un champ de photos sans fin, dans les trois sens : glisser déplace, la molette ou le
 *                                pincement avance et recule, les flèches et Page préc. / suiv. aussi.
 *   data-espace="annees"         les photos rangées dans la profondeur par année : la molette avance ou recule dans le
 *                                temps, une réglette va droit à une année.
 *   data-espace-ouvre="fiche"    toucher une photo l'amène devant, avec sa légende (`figcaption`) ; Entrée ouvre la photo
 *                                la plus proche du centre ; précédente, suivante, Échap.
 *
 * Réglages (défauts entre parenthèses) :
 *   -densite      photos par volume, de 0,4 à 2 (1), en mode libre.
 *   -profondeur   jusqu'où l'on voit, de 6 à 24 (14) ; au loin, les photos se fondent dans la page.
 *   -vitesse      ce que donne un cran de molette, de 0,3 à 3 (1).
 *   -inertie      0 (sec) à 1 (glisse longtemps) (0.5).
 *   -capture      `auto` (défaut : la molette est à l'espace si la page ne défile pas ; sinon Ctrl + molette, et le
 *                 doigt garde le défilement vertical), `oui` ou `non`.
 *   -annee        sur un élément de la liste : son année ; à défaut, celle de son `<time datetime>`.
 *   -grand        sur une image : le fichier montré dans la fiche.
 *
 * Le HTML est la vérité : sans WebGPU, la liste reste une liste d'images et de légendes. Avec, elle quitte l'écran mais
 * pas les lecteurs d'écran. Mouvement réduit : ni inertie, ni parallaxe, ni vol ; les années se suivent en fondu.
 * Au clavier, rien ne s'anime : on y est tout de suite.
 *
 * Coût : un quadrilatère par photo visible, une planche de textures de 512 px ; aucune image dessinée au repos.
 *
 * API : `initEspace(racine)` ; `controleEspace(el)` → { regler(), ouvrir(i), fermer(), aller(i), etat(), detruire() }.
 * Événement `espace:change` (detail : { index, annee }) quand la photo ouverte ou l'année lue change.
 */

/* ---------------------------------------------------------------- pur (testé sous Node) */

export type Mode = "libre" | "annees";
export type Capture = "auto" | "oui" | "non";
export interface Reglages {
  mode: Mode;
  ouvre: boolean;
  densite: number;
  profondeur: number;
  vitesse: number;
  inertie: number;
  capture: Capture;
}
export const DEFAUTS: Readonly<Reglages> = Object.freeze({ mode: "libre", ouvre: false, densite: 1, profondeur: 14, vitesse: 1, inertie: 0.5, capture: "auto" });

export const borner = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
export const doux = (a: number, b: number, v: number) => {
  const t = borner((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function lireReglages(d: Readonly<Record<string, string | undefined>>): Reglages {
  const nombre = (v: string | undefined, defaut: number, min: number, max: number) => {
    const n = Number.parseFloat((v ?? "").replace(",", "."));
    return Number.isFinite(n) ? borner(n, min, max) : defaut;
  };
  return {
    mode: d.espace === "annees" ? "annees" : "libre",
    ouvre: d.espaceOuvre === "fiche",
    densite: nombre(d.espaceDensite, DEFAUTS.densite, 0.4, 2),
    profondeur: nombre(d.espaceProfondeur, DEFAUTS.profondeur, 6, 24),
    vitesse: nombre(d.espaceVitesse, DEFAUTS.vitesse, 0.3, 3),
    inertie: nombre(d.espaceInertie, DEFAUTS.inertie, 0, 1),
    capture: d.espaceCapture === "oui" || d.espaceCapture === "non" ? d.espaceCapture : "auto",
  };
}

/** Une photo dans le volume : son centre, sa taille (racine de sa surface) et son rang dans la liste. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  taille: number;
  photo: number;
}

/** Un tirage stable, de 0 à 1 exclu, pour une case et un tirage `k`. */
export function tirage(x: number, y: number, z: number, k: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(k + 1, 1597334677);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Le côté d'une case du champ sans fin. */
export const cote = (densite: number) => 2.15 / Math.cbrt(densite);

const pasGardes = new Map<number, readonly [number, number, number]>();
/**
 * De combien le rang avance d'une case à la suivante, dans les trois sens : parmi quelques centaines de pas tirés, ceux
 * qui éloignent le plus deux cases montrant la même photo.
 */
export function pasDes(photos: number): readonly [number, number, number] {
  const deja = pasGardes.get(photos);
  if (deja) return deja;
  let mieux: readonly [number, number, number] = [1, 1, 1], record = -1;
  for (let k = 0; k < 240 && photos > 1; k++) {
    const p = [0, 1, 2].map((i) => 1 + Math.floor(tirage(k, i, photos, 7) * (photos - 1))) as unknown as readonly [number, number, number];
    let proche = Infinity;
    for (let x = 0; x <= 3; x++) for (let y = -3; y <= 3; y++) for (let z = -3; z <= 3; z++) {
      const d = x * x + y * y + z * z;
      if (d && d < proche && (x * p[0] + y * p[1] + z * p[2]) % photos === 0) proche = d;
    }
    if (proche > record) (record = proche), (mieux = p);
  }
  pasGardes.set(photos, mieux);
  return mieux;
}

/**
 * La photo d'une case, ou null (une case sur huit reste vide : le regard respire). Rien n'est gardé en mémoire : revenir
 * au même endroit retrouve les mêmes photos.
 */
export function poseDe(cx: number, cy: number, cz: number, photos: number, densite: number): Pose | null {
  if (photos < 1 || tirage(cx, cy, cz, 0) < 0.125) return null;
  const c = cote(densite);
  const [px, py, pz] = pasDes(photos);
  const rang = cx * px + cy * py + cz * pz;
  return {
    x: (cx + 0.18 + 0.64 * tirage(cx, cy, cz, 1)) * c,
    y: (cy + 0.18 + 0.64 * tirage(cx, cy, cz, 2)) * c,
    z: (cz + 0.1 + 0.8 * tirage(cx, cy, cz, 3)) * c,
    taille: 0.8 + 0.55 * tirage(cx, cy, cz, 4),
    photo: ((rang % photos) + photos) % photos,
  };
}

/** La demi-hauteur du champ de vision à une unité de distance (50° d'ouverture). */
export const TAN = Math.tan((25 * Math.PI) / 180);

export interface Camera {
  x: number;
  y: number;
  z: number;
}

/** Les photos à portée de vue, de la plus lointaine à la plus proche. */
export function posesVisibles(cam: Camera, aspect: number, photos: number, r: Pick<Reglages, "densite" | "profondeur">, max: number): Pose[] {
  const c = cote(r.densite);
  const poses: Pose[] = [];
  const marge = 1.4;
  for (let cz = Math.floor(cam.z / c); cz * c < cam.z + r.profondeur; cz++) {
    const loin = Math.max(0, (cz + 1) * c - cam.z);
    const dy = loin * TAN + marge, dx = loin * TAN * aspect + marge;
    for (let cy = Math.floor((cam.y - dy) / c); cy * c < cam.y + dy; cy++) {
      for (let cx = Math.floor((cam.x - dx) / c); cx * c < cam.x + dx; cx++) {
        const p = poseDe(cx, cy, cz, photos, r.densite);
        if (p && p.z > cam.z && p.z < cam.z + r.profondeur) poses.push(p);
      }
    }
  }
  poses.sort((a, b) => b.z - a.z);
  // Trop de photos (écran très large, densité forte) : on renonce aux plus lointaines, presque effacées.
  return poses.length > max ? poses.slice(-max) : poses;
}

/** L'opacité d'une photo à cette distance : elle naît dans la brume et s'efface avant de heurter l'œil. */
export const presence = (distance: number, profondeur: number) => doux(0.4, 1.25, distance) * (1 - doux(profondeur * 0.55, profondeur, distance));

/* ───── Les années ───── */

/** La distance à laquelle on lit une photo du temps. */
export const LECTURE = 2.7;

export interface Station {
  annee: number;
  z: number;
  photo: number;
}

/** L'année écrite dans une chaîne (« 1889 », « 1889-05-12 », « -480 ») ; null sinon. */
export function lireAnnee(texte: string | null | undefined): number | null {
  const m = /^\s*(-?\d{1,4})(?:-\d{2}){0,2}\s*$/.exec(texte ?? "");
  return m ? Number(m[1]) : null;
}

/**
 * Les photos datées, dans l'ordre du temps, posées dans la profondeur. Un siècle vide se traverse plus vite qu'un siècle
 * plein : l'écart grandit comme le logarithme des années, jamais moins que la place d'une photo.
 */
export function stations(annees: readonly (number | null)[]): Station[] {
  const datees = annees.flatMap((annee, photo) => (annee === null ? [] : [{ annee, photo }])).sort((a, b) => a.annee - b.annee || a.photo - b.photo);
  let z = 0;
  return datees.map((d, i) => {
    if (i) z += 1.7 + 0.75 * Math.log1p(d.annee - datees[i - 1]!.annee);
    return { ...d, z };
  });
}

/** L'année à cette profondeur, entre deux photos comprises. */
export function anneeA(z: number, s: readonly Station[]): number {
  if (!s.length) return 0;
  const i = s.findIndex((x) => x.z >= z);
  if (i === 0) return s[0]!.annee;
  if (i < 0) return s.at(-1)!.annee;
  const a = s[i - 1]!, b = s[i]!;
  return Math.round(a.annee + ((z - a.z) / (b.z - a.z)) * (b.annee - a.annee)) + 0; // jamais -0
}

/** La profondeur d'une année ; plusieurs photos la même année : la première. */
export function profondeurDe(annee: number, s: readonly Station[]): number {
  if (!s.length) return 0;
  const i = s.findIndex((x) => x.annee >= annee);
  if (i < 0) return s.at(-1)!.z;
  const b = s[i]!;
  if (i === 0 || b.annee === annee) return b.z;
  const a = s[i - 1]!;
  return a.z + ((annee - a.annee) / (b.annee - a.annee)) * (b.z - a.z);
}

/** Le rang de la station la plus proche de cette profondeur. */
export function stationProche(z: number, s: readonly Station[]): number {
  let meilleur = 0;
  s.forEach((x, i) => {
    if (Math.abs(x.z - z) < Math.abs(s[meilleur]!.z - z)) meilleur = i;
  });
  return meilleur;
}

/** Une photo du temps : d'un côté puis de l'autre du chemin, entière à l'écran à la distance de lecture. */
export function poseDuTemps(s: Station, rang: number, ratio: number, aspect: number): Pose {
  const demiH = LECTURE * TAN, demiL = demiH * aspect;
  const racine = Math.sqrt(ratio);
  const taille = Math.min(1.25, (demiL * 1.5) / racine, demiH * 1.3 * racine);
  const jeuX = Math.max(0, demiL * 0.94 - (taille * racine) / 2), jeuY = Math.max(0, demiH * 0.8 - taille / racine / 2);
  const cote = rang % 2 ? 1 : -1;
  return {
    x: cote * jeuX * (0.5 + 0.35 * tirage(rang, 3, 1, 5)),
    y: jeuY * (2 * tirage(rang, 5, 2, 6) - 1),
    z: s.z,
    taille,
    photo: s.photo,
  };
}

/** Les repères ronds de la réglette : au plus `max`. */
export function reperes(debut: number, fin: number, max = 7): number[] {
  const pas = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((p) => (fin - debut) / p <= max - 1) ?? 2000;
  const r: number[] = [];
  for (let a = Math.ceil(debut / pas) * pas; a <= fin; a += pas) r.push(a);
  return r;
}

/* ───── L'écran ───── */

export interface Cadre {
  x: number;
  y: number;
  l: number;
  h: number;
}

/** Où tombe une photo à l'écran (px CSS, coin haut gauche), vue par la caméra. */
export function projeter(p: Pose, ratio: number, cam: Camera, l: number, h: number): Cadre {
  const e = h / 2 / TAN / Math.max(0.05, p.z - cam.z);
  const racine = Math.sqrt(ratio);
  const pl = p.taille * racine * e, ph = (p.taille / racine) * e;
  return { x: l / 2 + (p.x - cam.x) * e - pl / 2, y: h / 2 + (p.y - cam.y) * e - ph / 2, l: pl, h: ph };
}

export const entre = (a: Cadre, b: Cadre, t: number): Cadre => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, l: a.l + (b.l - a.l) * t, h: a.h + (b.h - a.h) * t });

/** La photo entière, centrée dans une boîte. */
export function contenir(ratio: number, b: Cadre): Cadre {
  const l = Math.min(b.l, b.h * ratio), h = l / ratio;
  return { x: b.x + (b.l - l) / 2, y: b.y + (b.h - h) / 2, l, h };
}

/* ---------------------------------------------------------------- page */

export interface ControleEspace {
  /** Relit les attributs. */
  regler(): void;
  /** Ouvre la fiche de la photo i (si `data-espace-ouvre="fiche"`). */
  ouvrir(i: number): void;
  fermer(): void;
  /** En mode années : va à la photo i, tout de suite. */
  aller(i: number): void;
  /** Où est la caméra, et ce qu'elle voit, de la plus lointaine à la plus proche ; null sans carte graphique. */
  etat(): EtatEspace | null;
  detruire(): void;
}
export interface EtatEspace {
  camera: Camera;
  /** La caméra a rejoint son but et aucune course n'attend. */
  posee: boolean;
  vues: { photo: number; cadre: Cadre; opacite: number }[];
}

const FEUILLE = `
.espace-pret { position: relative; isolation: isolate; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; }
.espace-pret.espace-glisse { cursor: grabbing; }
.espace-pret.espace-vise:not(.espace-glisse) { cursor: pointer; }
.espace-pret.espace-page { touch-action: pan-y; }
.espace-fiche-photo { touch-action: pan-y pinch-zoom; }
.espace-pret.espace-agrandie, .espace-agrandie > .espace-fiche-photo { touch-action: auto; }
.espace-pret > .espace-liste { position: absolute; width: 1px; height: 1px; margin: 0; padding: 0; overflow: hidden; clip-path: inset(50%); }
.espace-pret > .espace-liste:focus-within { inset: auto auto 16px 16px; width: min(360px, 80%); height: auto; clip-path: none; z-index: 3; }
.espace-pret > .espace-liste:focus-within > :not(:focus-within) { display: none; }
.espace-toile { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; transition: opacity 180ms ease-out; }
.espace-fondu > .espace-toile { opacity: 0; transition-duration: 0s; }
.espace-an { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; pointer-events: none; font-variant-numeric: lining-nums tabular-nums; }
.espace-temps { position: absolute; z-index: 2; inset: auto max(24px, 5vw) max(20px, env(safe-area-inset-bottom)); height: 56px; cursor: auto; touch-action: none; }
.espace-temps i { position: absolute; bottom: 20px; width: 1px; height: 10px; background: currentColor; opacity: .55; }
.espace-temps small { position: absolute; bottom: 0; translate: -50% 0; font: inherit; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }
.espace-temps small:first-of-type { translate: 0 0; }
.espace-temps input { position: absolute; inset: auto -22px 3px; width: calc(100% + 44px); height: 44px; margin: 0; opacity: 0; cursor: pointer; }
.espace-temps b { position: absolute; bottom: 14px; left: calc(var(--espace-t, 0) * 100%); width: 2px; height: 28px; margin-left: -1px; border-radius: 1px; background: var(--espace-accent, currentColor); }
.espace-temps b span { position: absolute; bottom: 32px; left: 50%; translate: -50% 0; font-size: 14px; line-height: 1; font-weight: 600; font-variant-numeric: tabular-nums; }
.espace-temps:has(input:focus-visible) { outline: 2px solid; outline-offset: 6px; border-radius: 4px; }
.espace-fiche { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: clamp(16px, 4vw, 56px); box-sizing: border-box; border: 0; background: none; color: inherit; overflow: hidden; }
.espace-fiche[open] { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); gap: clamp(24px, 4vw, 64px); }
.espace-fiche::backdrop { background: none; }
.espace-fiche-photo { position: relative; margin: 0; min-width: 0; min-height: 0; }
.espace-fiche-photo img { position: absolute; display: block; max-width: none; height: auto; opacity: 0; }
.espace-fiche-photo img.espace-la { opacity: 1; }
.espace-fiche-cote { display: flex; flex-direction: column; justify-content: center; gap: 24px; min-height: 0; }
.espace-fiche-texte { min-height: 0; overflow-y: auto; overscroll-behavior: contain; outline-offset: 4px; }
.espace-fiche-outils { display: flex; gap: 8px; }
.espace-fiche-outils button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 1px solid color-mix(in srgb, currentColor 35%, transparent); border-radius: 50%; background: none; color: inherit; cursor: pointer; }
.espace-fiche-outils button:active { scale: .96; }
.espace-fiche-outils svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.espace-fiche-outils button:last-child { margin-left: auto; }
.espace-fiche.espace-anime .espace-fiche-cote { transition: opacity 260ms cubic-bezier(.23,1,.32,1) 120ms, translate 320ms cubic-bezier(.23,1,.32,1) 120ms; }
.espace-fiche.espace-anime .espace-fiche-photo img { transition: opacity 160ms ease-out; }
@starting-style { .espace-fiche.espace-anime[open] .espace-fiche-cote { opacity: 0; translate: 0 12px; } }
@media (max-width: 760px), (orientation: portrait) {
  .espace-fiche[open] { grid-template-columns: none; grid-template-rows: minmax(0, 1.15fr) minmax(0, 1fr); gap: 20px; }
  .espace-fiche-cote { justify-content: flex-start; gap: 12px; }
  .espace-fiche-outils { order: -1; }
}
@media (hover: hover) and (pointer: fine) { .espace-fiche-outils button:hover { border-color: currentColor; } }
@media (prefers-reduced-motion: reduce) { .espace-fiche.espace-anime .espace-fiche-cote { transition: opacity 160ms ease-out; translate: none; } @starting-style { .espace-fiche.espace-anime[open] .espace-fiche-cote { translate: none; } } }
`;
let feuillePosee = false;

const armes = new WeakMap<HTMLElement, ControleEspace>();
export const controleEspace = (el: HTMLElement) => armes.get(el);

/** Ce que rend la scène (src/matieres/espace.ts) une fois montée. */
export interface SceneEspace {
  regler(): void;
  ouvrir(i: number): void;
  fermer(): void;
  aller(i: number): void;
  etat(): EtatEspace;
  stop(): void;
}

export function armerEspace(racine: HTMLElement): ControleEspace | null {
  const deja = armes.get(racine);
  if (deja) return deja;
  const liste = racine.querySelector<HTMLElement>(":scope > ul, :scope > ol");
  if (!liste?.querySelector("img")) return null;
  if (!feuillePosee) {
    feuillePosee = true;
    const s = document.createElement("style");
    s.dataset.presse = "espace";
    s.textContent = FEUILLE;
    document.head.append(s);
  }
  liste.classList.add("espace-liste");

  let scene: SceneEspace | null = null;
  let montage: { stop(): void } | null = null;
  let fini = false;
  const renoncer = (e?: unknown) => {
    if (e) console.warn("[presse] espace sans WebGPU", e);
    racine.classList.add("espace-sans");
  };
  if (!navigator.gpu) renoncer();
  else {
    import("../matieres/espace.ts").then((m) => {
      if (!fini) montage = m.espace(racine, liste, (s) => (scene = s), renoncer);
    }, renoncer);
  }
  const c: ControleEspace = {
    regler: () => scene?.regler(),
    ouvrir: (i) => scene?.ouvrir(i),
    fermer: () => scene?.fermer(),
    aller: (i) => scene?.aller(i),
    etat: () => scene?.etat() ?? null,
    detruire() {
      fini = true;
      montage?.stop();
      scene = null;
      liste.classList.remove("espace-liste");
      racine.classList.remove("espace-sans");
      armes.delete(racine);
    },
  };
  armes.set(racine, c);
  return c;
}

/** Arme chaque `[data-espace]` de la racine. */
export function initEspace(racine: ParentNode = document): Map<HTMLElement, ControleEspace> {
  const r = new Map<HTMLElement, ControleEspace>();
  for (const el of racine.querySelectorAll<HTMLElement>("[data-espace]")) {
    const c = armerEspace(el);
    if (c) r.set(el, c);
  }
  return r;
}
