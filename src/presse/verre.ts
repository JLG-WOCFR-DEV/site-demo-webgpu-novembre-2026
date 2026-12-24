/**
 * Presse — Verre : des surfaces de verre qui réfractent ce qui passe derrière elles (bouton, onglets, carte, badge).
 * D'après Liquid Glass UI (onemorethink.dev, MIT) : réfraction sur le bord, ressort à l'appui, lumière de bord qui
 * suit le pointeur, repli quand le moteur ne sait pas. Ici, aucun canvas ni WebGL : le fond est celui du DOM, déformé
 * par `backdrop-filter: url(#filtre)` (SVG `feDisplacementMap` alimentée par une carte de déplacement calculée une fois
 * par taille). Le moteur qui accepte un filtre SVG dans `backdrop-filter` (Chromium) réfracte ; les autres gardent le
 * flou, la teinte et le reflet (« flou ») ; « plat » quand l'utilisateur demande moins de transparence.
 *
 *   <button data-verre>Acheter</button>                      verre clair
 *   <nav data-verre="teinte" data-verre-teinte="#7aa8ff">…  verre teinté
 *   <section data-verre-groupe="teinte" data-verre-flou="10">…</section>   un groupe règle tous ses verres
 *   <div data-verre data-verre-refraction="60" data-verre-ressort="0.3">…</div>
 *
 * Réglages (`reglagesDe`, pure) : `-refraction` (px de déplacement au bord, 0 à 80 : 44), `-flou` (px, 0 à 24 : 6),
 * `-biseau` (px : largeur de la bande qui réfracte, 6 à 48 : 18), `-ressort` (ζ, amortissement du retour d'appui,
 * 0,2 à 1 : 0,42), `-teinte` (couleur du verre teinté). Le rayon est celui de l'élément (`border-radius` calculé).
 * États posés (ne pas les écrire) : `data-verre-etat` (`refracte`, `flou`, `plat`, `liquide`), `data-verre-mat`
 * (matériau résolu : l'élément ou son groupe), `data-verre-appui` ;
 * moteur liquide : `data-glass-host`, `data-glass-ready`, `data-glass-tone` (posés par la couche reprise).
 *
 * Moteur Liquid Glass, EN OPTION : `data-verre-moteur="liquide"` (sur le verre ou son groupe) pose la couche WebGL2 de
 * Liquid Glass UI (src/vendor/liquid-glass/, MIT, reprise telle quelle) : lentille, dispersion, reflets du voisinage,
 * gonflement au survol, ressorts et étirement à l'appui, le tout dessiné par un seul contexte WebGL2 partagé, arrêté au
 * repos. Chargée à la demande (un morceau à part) ; sans WebGL2, avant sa première image ou si l'utilisateur demande
 * moins de transparence, le verre CSS reste. `data-verre-vivant` : le fond bouge (vidéo, canvas) et se repeint à
 * chaque image ; `data-verre-voile` (0 à 1) : couvrance du voile du verre clair. Correspondance des réglages :
 * `optionsLiquide` (pure, testée).
 *
 * Moteur optique, EN OPTION : `data-verre-moteur="optique"` pose le verre de liquid-glass-web (Pavlo Nekrasov, MIT ;
 * son cœur de calcul est repris tel quel dans src/vendor/liquid-glass-web/, l'adaptateur Presse y est `surface.ts`) :
 * une optique physique (loi de Snell, indice de réfraction, épaisseur, profil du bord, Fresnel, lumière à deux lobes),
 * cuite en cartes et en masques une fois par taille ; dans Chromium le fond est déplacé par un filtre SVG
 * (`data-verre-optique="refracte"`), ailleurs le verre garde son éclairage, sa teinte et son flou (« eclaire »).
 * Aucun canvas pour un verre seul. `data-verre-fusion` (px) sur un groupe : ses deux verres les plus proches fusionnent
 * en un seul (minimum lissé, un canvas WebGL2 pour la surface commune). `data-verre-encre="auto"` (sur le verre ou son
 * groupe) : l'encre passe au clair ou au sombre selon ce qui est derrière, avec un voile juste suffisant pour un
 * contraste de 4,5:1 (`data-verre-encre-etat`). Réglages : `-indice`, `-epaisseur`, `-profil`, `-lumiere`.
 * Correspondance : `optionsOptique` et `fusionDe` (pures, testées).
 *
 * Accessibilité : le module ne change ni rôle ni nom ni ordre de focus ; il n'écoute que le pointeur (jamais
 * d'animation après une action au clavier, comme la douceur). Mouvement réduit : plus d'échelle ni de ressort.
 * Moins de transparence (`prefers-reduced-transparency`) : fond plein, ni flou ni réfraction. Le contraste du texte
 * posé sur du verre reste à la page : verre teinté ou `--verre-encre`.
 *
 * Importable par Node (verre.test.ts) : `carte`, `ressort`, `reglagesDe`, `moteurRefracte` sont purs ; la feuille
 * (verre.css) est importée par `initVerre`.
 */
import { prechauffer } from "../gpu/prechauffe-webgl.ts";

/* ───────────────────────── Données (lues par la fiche et les tests) ───────────────────────── */

export const MATERIAUX = ["clair", "teinte"] as const;
export type Materiau = (typeof MATERIAUX)[number];
/**
 * `css` : backdrop-filter + SVG (défaut, aucun canvas) ; `liquide` : la couche WebGL2 de Liquid Glass UI (option) ;
 * `optique` : l'optique physique de liquid-glass-web, en filtres SVG et masques cuits (option).
 */
export const MOTEURS = ["css", "liquide", "optique", "webgpu"] as const;
export type Moteur = (typeof MOTEURS)[number];
/** Profil du bord (moteur optique) : `cercle` (quart de cercle), `c2` (courbure continue), `superellipse`. */
export const PROFILS = ["cercle", "c2", "superellipse"] as const;
export type Profil = (typeof PROFILS)[number];

export const DEFAUTS = {
  refraction: 44,
  flou: 6,
  biseau: 18,
  ressort: 0.42,
  teinte: "#7aa8ff",
  /** Échelle de l'appui (celle de la feuille). */
  echelleAppui: 0.96,
  /** Fréquence propre du ressort (Hz) : raideur fixe, l'amortissement se règle. */
  frequence: 4,
  /** Moteur optique : indice de réfraction (verre crown N-BK7, raie d), épaisseur du plateau (px), lumière (°). */
  indice: 1.5168,
  epaisseur: 22,
  lumiere: -125,
  /** Rayon de fusion d'un groupe (px) : celui de la bibliothèque. */
  fusion: 22,
} as const;

export const BORNES = {
  refraction: [0, 80],
  flou: [0, 24],
  biseau: [6, 48],
  ressort: [0.2, 1],
  indice: [1.15, 1.85],
  epaisseur: [8, 40],
  lumiere: [-180, 180],
  fusion: [0, 60],
} as const;

export type Reglages = { materiau: Materiau; moteur: Moteur; vivant: boolean; refraction: number; flou: number; biseau: number; ressort: number; teinte: string };

const borne = (n: number, [a, b]: readonly [number, number]): number => Math.min(b, Math.max(a, n));
const nombre = (brut: string | null | undefined, repli: number, b: readonly [number, number]): number => {
  const n = brut == null || brut.trim() === "" ? NaN : Number(brut.replace(",", "."));
  return Number.isFinite(n) ? borne(n, b) : repli;
};

/** Les réglages d'un élément, depuis ses attributs (valeurs inconnues ou hors bornes : le défaut ou la borne). */
export function reglagesDe(lire: (attribut: string) => string | null | undefined): Reglages {
  const m = (lire("data-verre") ?? "").trim().toLowerCase();
  const teinte = (lire("data-verre-teinte") ?? "").trim();
  const mo = (lire("data-verre-moteur") ?? "").trim().toLowerCase();
  const vivant = lire("data-verre-vivant");
  return {
    materiau: (MATERIAUX as readonly string[]).includes(m) ? (m as Materiau) : "clair",
    moteur: (MOTEURS as readonly string[]).includes(mo) ? (mo as Moteur) : "css",
    vivant: vivant != null && vivant.trim().toLowerCase() !== "non",
    refraction: nombre(lire("data-verre-refraction"), DEFAUTS.refraction, BORNES.refraction),
    flou: nombre(lire("data-verre-flou"), DEFAUTS.flou, BORNES.flou),
    biseau: nombre(lire("data-verre-biseau"), DEFAUTS.biseau, BORNES.biseau),
    ressort: nombre(lire("data-verre-ressort"), DEFAUTS.ressort, BORNES.ressort),
    teinte: /^#[0-9a-f]{6}$/i.test(teinte) ? teinte : DEFAUTS.teinte,
  };
}

/** Ce qu'il faut d'un élément pour lire ses réglages : `getAttribute` et `closest` (DOM, ou node-html-parser en test). */
export type Lisible = { getAttribute(a: string): string | null; closest(s: string): Lisible | null };

/**
 * Lecture d'un réglage : l'élément d'abord, puis ses ancêtres (un groupe `data-verre-groupe` règle tous ses verres).
 * Le matériau : `data-verre` de l'élément s'il a une valeur, sinon la valeur du groupe le plus proche qui en a une.
 */
export function lectureDe(el: Lisible): (attribut: string) => string | null {
  return (a) => {
    if (a === "data-verre") {
      const propre = el.getAttribute(a);
      return propre ? propre : (el.closest('[data-verre-groupe]:not([data-verre-groupe=""])')?.getAttribute("data-verre-groupe") ?? null);
    }
    return el.closest(`[${a}]`)?.getAttribute(a) ?? null;
  };
}

/* ───────────────────────── Moteur Liquid Glass : correspondance (pure) ───────────────────────── */

/** Ce que reçoit la couche reprise (le sous-ensemble des options de GlassLayer que Presse règle). */
export type OptionsLiquide = {
  material: "clear" | "tinted";
  live: boolean;
  blur: number;
  /** Couvrance du voile du verre clair (0 invisible, 1 plein) ; absente : celle de la bibliothèque (0,6). */
  tint?: number;
  optics: { refraction?: number; bendDepth?: number; tintColor?: string };
};

/**
 * Réglages Presse → options de la couche Liquid Glass. Un réglage laissé à son défaut garde l'allure de la bibliothèque
 * (son verre est net : flou 0 ; sa réfraction de bord vaut 44 px, comme notre défaut) ; écrit, il la règle :
 * `-refraction` en px → multiplicateur (÷ 44), `-biseau` → profondeur de la courbure (÷ 18), `-flou` → `blur` (px),
 * `-teinte` → couleur du voile du verre clair, `-voile` (0 à 1) → sa couvrance (`tint` ; la bibliothèque voile en blanc
 * sur une page claire, en noir sur une page sombre, à 0,6). Le verre teinté prend la couleur de fond de l'hôte (celle que la
 * feuille pose d'après `--verre-teinte`). Le ressort (ζ) ne passe pas : les ressorts de la bibliothèque sont les siens.
 */
export function optionsLiquide(lire: (attribut: string) => string | null | undefined): OptionsLiquide {
  const r = reglagesDe(lire);
  const ecrit = (a: string): boolean => (lire(a) ?? "").trim() !== "";
  const optics: OptionsLiquide["optics"] = {};
  if (ecrit("data-verre-refraction")) optics.refraction = r.refraction / DEFAUTS.refraction;
  if (ecrit("data-verre-biseau")) optics.bendDepth = r.biseau / DEFAUTS.biseau;
  if (ecrit("data-verre-teinte") && r.materiau === "clair") optics.tintColor = r.teinte;
  const voile = nombre(lire("data-verre-voile"), NaN, [0, 1]);
  return {
    material: r.materiau === "teinte" ? "tinted" : "clear",
    live: r.vivant,
    blur: ecrit("data-verre-flou") ? r.flou : 0,
    ...(Number.isFinite(voile) ? { tint: voile } : {}),
    optics,
  };
}

/* ───────────────────────── Moteur optique : correspondance (pure) ───────────────────────── */

/**
 * Ce que reçoit l'adaptateur de liquid-glass-web : le sous-ensemble de ses `GlassMaterialProps` que Presse règle (noms
 * de la bibliothèque, pour qu'il passe tel quel à son `resolveGlassConfig`), plus l'encre adaptative.
 */
export type OptionsOptique = {
  variant: "regular" | "tinted";
  refraction?: number;
  frost?: number;
  shapeProfile?: "circle" | "c2squircle" | "squircle";
  optics: { bezel?: number; thickness?: number; ior?: number; tintColor?: string; bodyOpacity?: number; lightAngle?: number };
  /** `data-verre-encre="auto"` : encre et voile suivent le fond. */
  encre: boolean;
};

const PROFIL_BIBLIOTHEQUE = { cercle: "circle", c2: "c2squircle", superellipse: "squircle" } as const;

/**
 * Réglages Presse → options de liquid-glass-web. Comme pour le moteur liquide, un réglage laissé à son défaut garde
 * l'allure de la bibliothèque (variante « regular » : verre presque net, flou 1,4 px, voile sombre à 18 %) ; écrit, il
 * la règle : `-refraction` en px → force (÷ 44, bornée à 1,3 comme la bibliothèque), `-biseau` → largeur du bord
 * courbe (6 à 28 px, ses bornes), `-flou` → givre (16 px au plus), `-voile` → opacité du corps (0,85 au plus),
 * `-indice`, `-epaisseur`, `-profil`, `-lumiere` (angle d'où vient la lumière, ° : −90 en haut). Le verre teinté prend
 * la variante « tinted » (plus de givre, voile plus couvrant) dans la couleur de `-teinte` ; le verre clair ne prend
 * cette couleur que si `-teinte` est écrit. Le ressort (ζ) reste celui de Presse (appui en CSS).
 */
export function optionsOptique(lire: (attribut: string) => string | null | undefined): OptionsOptique {
  const r = reglagesDe(lire);
  const ecrit = (a: string): boolean => (lire(a) ?? "").trim() !== "";
  const optics: OptionsOptique["optics"] = {};
  if (ecrit("data-verre-biseau")) optics.bezel = borne(r.biseau, [6, 28]);
  if (ecrit("data-verre-epaisseur")) optics.thickness = nombre(lire("data-verre-epaisseur"), DEFAUTS.epaisseur, BORNES.epaisseur);
  if (ecrit("data-verre-indice")) optics.ior = nombre(lire("data-verre-indice"), DEFAUTS.indice, BORNES.indice);
  if (ecrit("data-verre-lumiere")) optics.lightAngle = nombre(lire("data-verre-lumiere"), DEFAUTS.lumiere, BORNES.lumiere);
  if (r.materiau === "teinte" || ecrit("data-verre-teinte")) optics.tintColor = r.teinte;
  const voile = nombre(lire("data-verre-voile"), NaN, [0, 0.85]);
  if (Number.isFinite(voile)) optics.bodyOpacity = voile;
  const profil = (lire("data-verre-profil") ?? "").trim().toLowerCase();
  return {
    variant: r.materiau === "teinte" ? "tinted" : "regular",
    ...(ecrit("data-verre-refraction") ? { refraction: Math.min(1.3, r.refraction / DEFAUTS.refraction) } : {}),
    ...(ecrit("data-verre-flou") ? { frost: Math.min(16, r.flou) } : {}),
    ...((PROFILS as readonly string[]).includes(profil) ? { shapeProfile: PROFIL_BIBLIOTHEQUE[profil as Profil] } : {}),
    optics,
    encre: (lire("data-verre-encre") ?? "").trim().toLowerCase() === "auto",
  };
}

/**
 * Le rayon de fusion d'un groupe (`data-verre-fusion` sur l'élément `data-verre-groupe`) : sans valeur, 22 px (celui
 * de la bibliothèque) ; un nombre, borné à 0–60 ; `non` ou 0 : pas de fusion. Absent : 0.
 */
export function fusionDe(brut: string | null | undefined): number {
  if (brut == null) return 0;
  const t = brut.trim().toLowerCase();
  if (t === "" || t === "oui") return DEFAUTS.fusion;
  if (t === "non") return 0;
  return nombre(t, DEFAUTS.fusion, BORNES.fusion);
}

/* ───────────────────────── Ressort (pur) ───────────────────────── */

/**
 * Réponse d'un ressort amorti à un échelon, ζ = amortissement, `frequence` en Hz : 0 → 1 en dépassant 1 quand ζ < 1.
 * Rendue en points réguliers jusqu'au repos (écart < 0,1 %) et en durée : de quoi écrire un `linear()` CSS, que la
 * feuille applique au retour d'appui (le ressort ne coûte aucune image JS).
 */
export function ressort(zeta: number, frequence: number = DEFAUTS.frequence, points = 40): { points: number[]; duree: number } {
  const z = borne(zeta, [0.05, 2]);
  const w = 2 * Math.PI * frequence;
  const x = (t: number): number => {
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w * t) * (1 + w * t);
  };
  // Repos : on balaie par pas de 5 ms et on garde le dernier instant où l'écart dépasse 0,1 %.
  let fin = 0.05;
  for (let t = 0.005; t < 4; t += 0.005) if (Math.abs(x(t) - 1) > 0.001) fin = t;
  fin = Math.min(4, fin + 0.005);
  const p: number[] = [];
  for (let i = 0; i < points; i++) p.push(x((fin * i) / (points - 1)));
  p[points - 1] = 1;
  return { points: p, duree: Math.round(fin * 1000) };
}

/** `linear(0, 0.12, …, 1)` : le ressort comme fonction d'accélération CSS. */
export const ressortCss = (zeta: number, frequence?: number): string => `linear(${ressort(zeta, frequence).points.map((v) => Number(v.toFixed(3))).join(", ")})`;

/* ───────────────────────── Carte de déplacement (pure) ───────────────────────── */

/**
 * Le biseau ne dépasse pas la demi-taille : sur une pilule plus fine que deux biseaux, le déplacement s'éteint sur la
 * ligne médiane, là où la direction s'inverse (sinon le fond y saute d'un bord à l'autre).
 */
export const biseauUtile = (biseau: number, demiLargeur: number, demiHauteur: number): number =>
  Math.max(0.5, Math.min(biseau, demiLargeur, demiHauteur));

/**
 * Rayon du contour qui donne la direction de la réfraction : celui de l'élément, mais jamais moins que le biseau
 * (dans la limite de la demi-taille). Un coin plus vif que le biseau garde sa forme ; seule la direction s'arrondit.
 */
export const rayonNormale = (rayon: number, biseau: number, demiLargeur: number, demiHauteur: number): number =>
  Math.min(Math.max(rayon, biseau), demiLargeur, demiHauteur);

/**
 * Carte de déplacement d'un rectangle arrondi, RGBA 8 bits : R et G = déplacement (128 = nul), B = 128, A = 255.
 * Au bord, sur `biseau` px vers l'intérieur, le fond est repris plus à l'intérieur (la lentille bombée grossit) ; le
 * profil est quadratique : fort sur le bord, nul au bout du biseau. Au centre : neutre, le fond passe sans bouger.
 * `feDisplacementMap` multiplie par `scale` (la réfraction, en px) : (R − 128) / 255 × scale.
 */
export function carte(largeur: number, hauteur: number, rayon: number, biseau: number): Uint8ClampedArray {
  const w = Math.max(1, Math.round(largeur));
  const h = Math.max(1, Math.round(hauteur));
  const hx = w / 2;
  const hy = h / 2;
  const r = Math.max(0, Math.min(rayon, hx, hy));
  const b = biseauUtile(biseau, hx, hy);
  // La direction se lit sur un contour au moins aussi rond que le biseau est large (`rayonNormale`) : elle tourne
  // alors sans à-coup dans les coins, et ne bascule d'un axe à l'autre que là où le biseau est déjà éteint.
  const rn = rayonNormale(r, b, hx, hy);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const px = i + 0.5 - hx;
      const py = j + 0.5 - hy;
      // Distance signée au rectangle arrondi réel (négative dedans) : la profondeur sous le bord.
      const qx = Math.abs(px) - (hx - r);
      const qy = Math.abs(py) - (hy - r);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
      const e = -d;
      let rouge = 128;
      let vert = 128;
      if (e >= 0 && e < b) {
        // Normale sortante du contour arrondi à `rn`.
        const nqx = Math.abs(px) - (hx - rn);
        const nqy = Math.abs(py) - (hy - rn);
        const ox = Math.max(nqx, 0);
        const oy = Math.max(nqy, 0);
        const long = Math.hypot(ox, oy);
        let nx: number;
        let ny: number;
        if (long > 1e-6) {
          nx = (ox / long) * Math.sign(px || 1);
          ny = (oy / long) * Math.sign(py || 1);
        } else if (nqx > nqy) {
          nx = Math.sign(px || 1);
          ny = 0;
        } else {
          nx = 0;
          ny = Math.sign(py || 1);
        }
        const t = 1 - e / b;
        const m = t * t;
        // Vers l'intérieur : − normale sortante.
        rouge = 128 - nx * m * 127;
        vert = 128 - ny * m * 127;
      }
      const k = (j * w + i) * 4;
      out[k] = rouge;
      out[k + 1] = vert;
      out[k + 2] = 128;
      out[k + 3] = 255;
    }
  }
  return out;
}

/** La carte est calculée à demi-résolution au-delà de 160 000 px (le filtre la tend, elle est lisse). */
export const echelleCarte = (largeur: number, hauteur: number): number => (largeur * hauteur > 160_000 ? 0.5 : 1);

/* ───────────────────────── Moteur (pur) ───────────────────────── */

/** Chromium accepte `backdrop-filter: url(#…)` ; Firefox et Safari l'ignorent (le flou seul reste). */
export function moteurRefracte(nav: { userAgent?: string; userAgentData?: { brands?: readonly { brand: string }[] } }): boolean {
  if (nav.userAgentData?.brands?.some((x) => /chromium/i.test(x.brand))) return true;
  const ua = nav.userAgent ?? "";
  return /\bChrome\//.test(ua) && !/\bFirefox\//.test(ua);
}

export type EtatVerre = "refracte" | "flou" | "plat" | "liquide" | "optique";
export function etatDe(moteur: boolean, peuFlouter: boolean, moinsTransparent: boolean, refraction: number): EtatVerre {
  if (moinsTransparent || !peuFlouter) return "plat";
  return moteur && refraction > 0 ? "refracte" : "flou";
}

/* ───────────────────────── DOM ───────────────────────── */

export type CtrlVerre = {
  /** Les éléments armés. */
  elements(): Element[];
  /** Recalcule filtres et états (après un changement d'attribut dans le Studio). */
  rafraichir(): void;
  detruire(): void;
};

let feuille: Promise<unknown> | null = null;
/** Courbe et durée par amortissement : les verres d'une page ont presque tous le même. */
const ressorts = new Map<number, [courbe: string, duree: string]>();
/** Le programme de la fusion est prêt : avant, les verres d'un groupe restent séparés. */
let fusionChaude: boolean | undefined;
type ModuleLiquide = typeof import("../vendor/liquid-glass/couche.ts");
/** La couche Liquid Glass, chargée à la première demande (un morceau à part) ; `null` : pas de WebGL2. */
let liquide: Promise<ModuleLiquide | null> | null = null;
let liquideCharge: ModuleLiquide | null | undefined;
function chargerLiquide(): Promise<ModuleLiquide | null> {
  liquide ??= import("../vendor/liquid-glass/couche.ts")
    .then(async (m) => {
      await prechauffer("verre-liquide", m.moteurDisponible);
      return m.moteurDisponible() ? m : null;
    })
    .catch((e: unknown) => {
      console.warn("[verre] moteur liquide indisponible", e);
      return null;
    })
    .then((m) => (liquideCharge = m));
  return liquide;
}
type ModuleOptique = typeof import("../vendor/liquid-glass-web/surface.ts");
/** L'adaptateur de liquid-glass-web, chargé à la première demande (un morceau à part, avec sa feuille). */
let optique: Promise<ModuleOptique | null> | null = null;
let optiqueCharge: ModuleOptique | null | undefined;
function chargerOptique(): Promise<ModuleOptique | null> {
  optique ??= import("../vendor/liquid-glass-web/surface.ts")
    .catch((e: unknown) => {
      console.warn("[verre] moteur optique indisponible", e);
      return null;
    })
    .then((m) => (optiqueCharge = m));
  return optique;
}
/** Un verre qui attend son moteur est flou : la lentille CSS, longue à calculer, serait jetée aussitôt. */
const enAttente = (etat: EtatVerre): EtatVerre => (etat === "refracte" ? "flou" : etat);
/** Millisecondes données, à chaque image, aux nouveaux verres optiques hors de l'écran. */
const BUDGET = 12;

let instance: CtrlVerre | null = null;
let compteur = 0;

const SVG = "http://www.w3.org/2000/svg";
const ATTRS = [
  "data-verre", "data-verre-groupe", "data-verre-moteur", "data-verre-vivant", "data-verre-voile", "data-verre-refraction", "data-verre-flou", "data-verre-biseau",
  "data-verre-ressort", "data-verre-teinte", "data-verre-indice", "data-verre-epaisseur", "data-verre-profil", "data-verre-lumiere", "data-verre-encre", "data-verre-fusion",
];

/** Réarme les surfaces ajoutées sans remonter le contrôleur du document. */
export function assurerVerre() {
  if (instance) instance.rafraichir();
  else initVerre();
}

export function initVerre(racine: ParentNode = document): CtrlVerre {
  instance?.detruire();
  const doc = racine instanceof Document ? racine : ((racine as Node).ownerDocument ?? document);
  const html = doc.documentElement;
  const vue = doc.defaultView ?? window;
  const moteur = moteurRefracte(vue.navigator as never);
  const mqPlat = vue.matchMedia("(prefers-reduced-transparency: reduce)");
  // Moteur optique : plus de contraste ou couleurs forcées → verre plein (le palier « frost » de la bibliothèque) ;
  // mouvement réduit → lentille à moitié de sa force (comme la bibliothèque).
  const mqContraste = vue.matchMedia("(prefers-contrast: more), (forced-colors: active)");
  const mqReduit = vue.matchMedia("(prefers-reduced-motion: reduce)");
  const peuFlouter = typeof CSS !== "undefined" && (CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)"));

  type Filtre = { id: string; filtre: SVGFilterElement; image: SVGFEImageElement; deplacement: SVGFEDisplacementMapElement; taille: string };
  /** Un filtre par élément qui réfracte ; une écoute par élément armé. */
  const filtres = new Map<HTMLElement, Filtre>();
  /** Une couche Liquid Glass par élément en moteur liquide. */
  const couches = new Map<HTMLElement, ReturnType<ModuleLiquide["monterCouche"]>>();
  const retirerCouche = (el: HTMLElement): void => {
    couches.get(el)?.detruire();
    couches.delete(el);
  };
  /** Moteur optique : une surface par verre, une fusion par groupe `data-verre-fusion`, une encre par porteur. */
  const surfaces = new Map<HTMLElement, ReturnType<ModuleOptique["monterSurface"]>>();
  const fusions = new Map<HTMLElement, ReturnType<ModuleOptique["monterFusion"]>>();
  const encres = new Map<HTMLElement, ReturnType<ModuleOptique["monterEncre"]>>();
  const retirerSurface = (el: HTMLElement): void => {
    surfaces.get(el)?.detruire();
    surfaces.delete(el);
  };
  const armes = new Map<HTMLElement, () => void>();
  const PROPRIETES = ["--verre-filtre", "--verre-flou", "--verre-teinte", "--verre-ressort", "--verre-duree-ressort", "--verre-lx", "--verre-ly"];
  let hote: SVGSVGElement | null = null;

  const hoteSvg = (): SVGSVGElement => {
    if (hote?.isConnected) return hote;
    hote = doc.createElementNS(SVG, "svg");
    hote.setAttribute("width", "0");
    hote.setAttribute("height", "0");
    hote.setAttribute("aria-hidden", "true");
    hote.setAttribute("data-verre-filtres", "");
    hote.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
    doc.body.append(hote);
    return hote;
  };

  const creerFiltre = (): Filtre => {
    const id = `presse-verre-${++compteur}`;
    const filtre = doc.createElementNS(SVG, "filter");
    filtre.setAttribute("id", id);
    filtre.setAttribute("filterUnits", "userSpaceOnUse");
    filtre.setAttribute("x", "0");
    filtre.setAttribute("y", "0");
    filtre.setAttribute("color-interpolation-filters", "sRGB");
    const image = doc.createElementNS(SVG, "feImage");
    image.setAttribute("result", "carte");
    image.setAttribute("preserveAspectRatio", "none");
    image.setAttribute("x", "0");
    image.setAttribute("y", "0");
    const deplacement = doc.createElementNS(SVG, "feDisplacementMap");
    deplacement.setAttribute("in", "SourceGraphic");
    deplacement.setAttribute("in2", "carte");
    deplacement.setAttribute("xChannelSelector", "R");
    deplacement.setAttribute("yChannelSelector", "G");
    filtre.append(image, deplacement);
    hoteSvg().append(filtre);
    return { id, filtre, image, deplacement, taille: "" };
  };

  const retirerFiltre = (el: HTMLElement): void => {
    filtres.get(el)?.filtre.remove();
    filtres.delete(el);
    el.style.removeProperty("--verre-filtre");
  };

  /** Le début du balayage en cours : au-delà de `BUDGET` ms, les verres optiques hors de l'écran attendent l'image suivante. */
  let debut = 0;
  let loin = new Set<HTMLElement>();
  const horsEcran = (el: HTMLElement): boolean => {
    const b = el.getBoundingClientRect();
    return b.bottom < 0 || b.top > vue.innerHeight;
  };

  /** Réglages, état, carte de déplacement (recalculée seulement quand la taille, le rayon ou le biseau changent). */
  const poser = (el: HTMLElement): void => {
    const lire = lectureDe(el);
    const r = reglagesDe(lire);
    let etat = etatDe(moteur, peuFlouter, mqPlat.matches, r.refraction);
    // Moteur liquide (option) : chargé à la demande ; tant qu'il ne l'est pas, ou sans WebGL2, le verre CSS reste.
    if (r.moteur === "liquide" && !mqPlat.matches) {
      if (liquideCharge === undefined) {
        void chargerLiquide().then(planifier);
        etat = enAttente(etat);
      } else if (liquideCharge) {
        const options = optionsLiquide(lire);
        const c = couches.get(el);
        if (c) c.regler(options);
        else couches.set(el, liquideCharge.monterCouche(el, options));
        etat = "liquide";
      }
    }
    if (etat !== "liquide") retirerCouche(el);
    // Moteur optique (option) : idem, chargé à la demande ; avant, le verre CSS reste.
    if (r.moteur === "optique" && etat !== "plat") {
      if (mqContraste.matches) etat = "plat";
      else if (optiqueCharge === undefined) {
        void chargerOptique().then(planifier);
        etat = enAttente(etat);
      } else if (optiqueCharge && !surfaces.has(el) && performance.now() - debut > BUDGET && loin.has(el)) {
        planifier();
        etat = enAttente(etat);
      } else if (optiqueCharge) {
        const { encre: _encre, ...props } = optionsOptique(lire);
        const o = { props, chromium: moteur, reduit: mqReduit.matches };
        const s = surfaces.get(el);
        if (s) s.regler(o);
        else surfaces.set(el, optiqueCharge.monterSurface(el, o));
        etat = "optique";
      }
    }
    if (etat !== "optique") retirerSurface(el);
    el.setAttribute("data-verre-etat", etat);
    el.setAttribute("data-verre-mat", r.materiau);
    el.style.setProperty("--verre-flou", `${r.flou}px`);
    el.style.setProperty("--verre-teinte", r.teinte);
    let retour = ressorts.get(r.ressort);
    if (!retour) ressorts.set(r.ressort, (retour = [ressortCss(r.ressort), `${ressort(r.ressort).duree}ms`]));
    el.style.setProperty("--verre-ressort", retour[0]);
    el.style.setProperty("--verre-duree-ressort", retour[1]);
    if (etat !== "refracte") return retirerFiltre(el);
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (w < 2 || h < 2) return;
    let f = filtres.get(el);
    if (!f) filtres.set(el, (f = creerFiltre()));
    const rayon = parseFloat(vue.getComputedStyle(el).borderTopLeftRadius) || 0;
    const cle = `${w}x${h}/${rayon}/${r.biseau}`;
    if (cle !== f.taille) {
      const k = echelleCarte(w, h);
      const cw = Math.max(1, Math.round(w * k));
      const ch = Math.max(1, Math.round(h * k));
      const toile = doc.createElement("canvas");
      toile.width = cw;
      toile.height = ch;
      // Une toile relue (`toDataURL`) : au processeur, sinon elle attend la carte graphique.
      const ctx = toile.getContext("2d", { willReadFrequently: true });
      if (!ctx) return retirerFiltre(el);
      ctx.putImageData(new ImageData(carte(cw, ch, rayon * k, r.biseau * k) as never, cw, ch), 0, 0);
      f.taille = cle;
      f.image.setAttribute("href", toile.toDataURL("image/png"));
      f.image.setAttribute("width", String(w));
      f.image.setAttribute("height", String(h));
      f.filtre.setAttribute("width", String(w));
      f.filtre.setAttribute("height", String(h));
    }
    f.deplacement.setAttribute("scale", String(r.refraction));
    el.style.setProperty("--verre-filtre", `url(#${f.id})`);
  };

  /** Les écoutes : l'appui au pointeur (le clavier n'anime pas) et la lumière de bord qui suit le pointeur fin. */
  const armer = (el: HTMLElement): (() => void) => {
    el.setAttribute("data-verre-arme", "");
    let lacher: (() => void) | null = null;
    const bas = (e: PointerEvent): void => {
      // Moteur liquide : la couche reprise gère l'appui (elle écrit l'échelle de l'hôte).
      if (e.button > 0 || el.matches(":disabled, [aria-disabled='true']") || couches.has(el)) return;
      lacher?.();
      // Moteur optique : la lueur d'appui naît sous le doigt (au toucher, aucun survol ne l'a placée).
      if (surfaces.has(el)) {
        const b = el.getBoundingClientRect();
        el.style.setProperty("--verre-lx", `${(((e.clientX - b.left) / (b.width || 1)) * 100).toFixed(1)}%`);
        el.style.setProperty("--verre-ly", `${(((e.clientY - b.top) / (b.height || 1)) * 100).toFixed(1)}%`);
      }
      el.setAttribute("data-verre-appui", "");
      const fin = (): void => {
        el.removeAttribute("data-verre-appui");
        removeEventListener("pointerup", fin, true);
        removeEventListener("pointercancel", fin, true);
        lacher = null;
      };
      addEventListener("pointerup", fin, true);
      addEventListener("pointercancel", fin, true);
      lacher = fin;
    };
    let image = 0;
    const bouge = (e: PointerEvent): void => {
      if (image || couches.has(el) || (e.pointerType !== "mouse" && e.pointerType !== "pen")) return;
      const { clientX, clientY } = e;
      image = requestAnimationFrame(() => {
        image = 0;
        const b = el.getBoundingClientRect();
        el.style.setProperty("--verre-lx", `${(((clientX - b.left) / (b.width || 1)) * 100).toFixed(1)}%`);
        el.style.setProperty("--verre-ly", `${(((clientY - b.top) / (b.height || 1)) * 100).toFixed(1)}%`);
      });
    };
    el.addEventListener("pointerdown", bas);
    el.addEventListener("pointermove", bouge);
    return () => {
      el.removeEventListener("pointerdown", bas);
      el.removeEventListener("pointermove", bouge);
      if (image) cancelAnimationFrame(image);
      lacher?.();
      el.removeAttribute("data-verre-arme");
      el.removeAttribute("data-verre-etat");
      el.removeAttribute("data-verre-mat");
      for (const p of PROPRIETES) el.style.removeProperty(p);
    };
  };

  const presents = (): HTMLElement[] => {
    const liste = new Set<HTMLElement>();
    for (const el of racine instanceof HTMLElement && racine.matches("[data-verre]") ? [racine] : []) liste.add(el);
    for (const el of racine.querySelectorAll<HTMLElement>("[data-verre]")) liste.add(el);
    return [...liste];
  };

  /**
   * Moteur optique, à l'échelle des groupes : fusion (`data-verre-fusion` sur un groupe, ses verres optiques dont il
   * est le groupe à fusion le plus proche) et encre (le porteur `data-verre-encre="auto"` le plus proche de chaque
   * verre optique : le verre lui-même ou son groupe, qui décide alors pour tous).
   */
  const poserGroupes = (): void => {
    const vusF = new Set<HTMLElement>();
    const vusE = new Set<HTMLElement>();
    if (optiqueCharge && surfaces.size) {
      const m = optiqueCharge;
      const groupes = new Set<HTMLElement>(racine.querySelectorAll<HTMLElement>("[data-verre-fusion]"));
      if (racine instanceof HTMLElement && racine.matches("[data-verre-fusion]")) groupes.add(racine);
      for (const g of groupes) {
        const k = fusionDe(g.getAttribute("data-verre-fusion"));
        const membres = [...surfaces.keys()].filter((el) => el.parentElement?.closest("[data-verre-fusion]") === g);
        if (k <= 0 || membres.length < 2) continue;
        if (!fusionChaude) {
          if (fusionChaude === undefined) void m.chaufferFusion().then(() => ((fusionChaude = true), planifier()));
          fusionChaude = false;
          continue;
        }
        vusF.add(g);
        let f = fusions.get(g);
        if (!f) fusions.set(g, (f = m.monterFusion(g)));
        f.regler(membres, k, surfaces.get(membres[0]!)!.config, moteur, mqReduit.matches);
      }
      const parPorteur = new Map<HTMLElement, HTMLElement[]>();
      for (const el of surfaces.keys()) {
        const p = el.closest<HTMLElement>("[data-verre-encre]");
        if (p && (p.getAttribute("data-verre-encre") ?? "").trim().toLowerCase() === "auto") parPorteur.set(p, [...(parPorteur.get(p) ?? []), el]);
      }
      for (const [p, cibles] of parPorteur) {
        vusE.add(p);
        let e = encres.get(p);
        if (!e) encres.set(p, (e = m.monterEncre(p)));
        e.regler(cibles, surfaces.get(cibles[0]!)!.config.tintAlpha, reglagesDe(lectureDe(cibles[0]!)).vivant);
      }
    }
    for (const [g, f] of fusions) if (!vusF.has(g)) (f.detruire(), fusions.delete(g));
    for (const [p, e] of encres) if (!vusE.has(p)) (e.detruire(), encres.delete(p));
  };

  const ro = new ResizeObserver(() => planifier());
  const balayer = (): void => {
    debut = performance.now();
    const vus = new Set(presents());
    // Lu avant toute écriture : la mise en page n'est pas refaite à chaque verre.
    loin = new Set(optiqueCharge ? [...vus].filter((el) => !surfaces.has(el) && horsEcran(el)) : []);
    for (const el of vus) {
      if (!armes.has(el)) {
        armes.set(el, armer(el));
        ro.observe(el);
      }
      poser(el);
    }
    for (const [el, nettoyer] of [...armes]) {
      if (vus.has(el)) continue;
      nettoyer();
      retirerFiltre(el);
      retirerCouche(el);
      retirerSurface(el);
      ro.unobserve(el);
      armes.delete(el);
    }
    poserGroupes();
  };

  let cadre = 0;
  function planifier(): void {
    if (cadre) return;
    cadre = requestAnimationFrame(() => {
      cadre = 0;
      balayer();
    });
  }
  // Un texte qui change ne touche à aucun verre. (Et un script qui écrit l'état du verre dans la page le relançait sans fin.)
  const mo = new MutationObserver((l) => l.some((m) => m.type === "attributes" || [...m.addedNodes, ...m.removedNodes].some((n) => n.nodeType === 1)) && planifier());
  mo.observe(racine instanceof Document ? html : (racine as Node), { subtree: true, childList: true, attributes: true, attributeFilter: ATTRS });
  for (const mq of [mqPlat, mqContraste, mqReduit]) mq.addEventListener?.("change", planifier);

  const ctrl: CtrlVerre = {
    elements: () => [...armes.keys()],
    rafraichir: balayer,
    detruire() {
      mo.disconnect();
      ro.disconnect();
      if (cadre) cancelAnimationFrame(cadre);
      for (const mq of [mqPlat, mqContraste, mqReduit]) mq.removeEventListener?.("change", planifier);
      for (const f of fusions.values()) f.detruire();
      for (const e of encres.values()) e.detruire();
      fusions.clear();
      encres.clear();
      for (const [el, nettoyer] of armes) {
        nettoyer();
        retirerFiltre(el);
        retirerCouche(el);
        retirerSurface(el);
      }
      armes.clear();
      hote?.remove();
      instance = null;
    },
  };
  instance = ctrl;
  void pret().then(() => {
    if (instance === ctrl) balayer();
  });
  return ctrl;
}

/** La feuille, chargée une fois (Vite en fait un morceau CSS à part). */
function pret(): Promise<unknown> {
  feuille ??= import("./verre.css").catch((e: unknown) => console.warn("[verre] feuille introuvable", e));
  return feuille;
}
