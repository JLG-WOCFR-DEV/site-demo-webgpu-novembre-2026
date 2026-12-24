/**
 * Presse — le défilement maîtrisé (feuille de route D1).
 *
 * Deux choses, séparables :
 *
 * 1. L'inertie douce (`<html data-presse-scroll="doux">`). La molette ne fait
 *    plus sauter la page de 100 px : elle déplace une cible, que la position
 *    rejoint en douceur (constante de temps ≈ 110 ms). Le défilement reste le
 *    défilement natif — on appelle scrollTo à chaque image — : ancres,
 *    `position: sticky`, recherche dans la page, barre de défilement, clavier
 *    et écrans tactiles marchent comme avant, et le moteur, qui lit scrollY,
 *    suit sans rien savoir. Une zone qui défile elle-même (code, liste) garde
 *    sa molette ; un composant qui la prend (grille, galerie) l'arrête
 *    (preventDefault). Mouvement réduit, Ctrl + molette (zoom) : natif.
 *
 * 2. La chorégraphie au défilement, en variables CSS, sur tout élément
 *    [data-scroll] (sans JavaScript à écrire) :
 *      --p   0 → 1 pendant que l'élément traverse l'écran (son haut entre en
 *            bas, son bas sort en haut) ;
 *      --in  0 → 1 pendant son entrée (son haut monte du bas de l'écran
 *            jusqu'aux deux tiers) ;
 *    data-scroll="pin" : une section haute dont le premier enfant reste
 *      épinglé (sticky) ; --p va de 0 (son haut touche le haut de l'écran) à
 *      1 (son bas touche le bas) : un défilement « scrubbé » ;
 *    data-scroll="reveal" : reçoit la classe .is-in une fois entré (au 85 %).
 *    Et sur <html> : --v, la vitesse de défilement (−1 … 1), pour pencher,
 *    étirer, flouter ce qui file.
 *
 * Un plan GPU (data-gl-img) suit son rectangle à chaque image : transformer
 * l'élément en CSS avec --p transforme aussi ce que peint le GPU.
 *
 * --p et --in suivent la position et rien d'autre : là où le navigateur sait
 * le faire (`@supports` de VUE_SUPPORTS), le CSS les tient seul, par
 * `animation-timeline: view()` (feuille de route, lot 4c) ; le script ne les
 * calcule plus, ni ne relit le rectangle à chaque image. Mêmes valeurs, même
 * sémantique : --p = la plage `cover` (ou `contain` pour `pin`), --in = les
 * 66 premiers vh de `cover`. Repli, élément par élément (`data-scroll-repli`,
 * posé par ce module) : navigateur sans ces propriétés, animation de la page
 * sur l'élément (elle l'emporte sur la nôtre), ou ancêtre qui défile lui-même
 * (view() le suivrait, et non la fenêtre), ou section épinglée trop courte.
 * Le calcul par image d'avant reprend. La classe .is-in de `reveal` (une entrée, une fois) reste au script.
 */

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Constante de temps de l'inertie (1/s) : plus grand, plus vif. */
const EASE = 9;

/** La condition commune au CSS (`@supports`) et au script (`CSS.supports`) : les propriétés effectivement écrites. */
export const VUE_SUPPORTS = "(animation-timeline: view()) and (animation-range: cover 0% cover 66vh)";

export const CSS = `
html.presse-scroll-doux { scroll-behavior: auto !important; }
[data-scroll="pin"] { position: relative; }
[data-scroll="pin"] > :first-child { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: clip; }
@property --presse-vue-p { syntax: "<number>"; inherits: false; initial-value: 0; }
@property --presse-vue-in { syntax: "<number>"; inherits: false; initial-value: 0; }
@keyframes presse-vue-p { from { --presse-vue-p: 0; } to { --presse-vue-p: 1; } }
@keyframes presse-vue-in { from { --presse-vue-in: 0; } to { --presse-vue-in: 1; } }
@supports ${VUE_SUPPORTS} {
  :where([data-scroll]:not([data-scroll-repli])) {
    --p: var(--presse-vue-p);
    --in: var(--presse-vue-in);
    animation: presse-vue-p linear both, presse-vue-in linear both;
    animation-duration: 1ms, 1ms;
    animation-duration: auto, auto;
    animation-timeline: view(), view();
    animation-range: cover 0% cover 100%, cover 0% cover 66vh;
  }
  :where([data-scroll="pin"]:not([data-scroll-repli])) {
    animation-range: contain 0% contain 100%, cover 0% cover 66vh;
  }
}
`;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/**
 * Les valeurs que le CSS tient par view(), calculées comme avant pour le repli (et pour les tests) : `haut` = haut du
 * rectangle dans l'écran, `h` = sa hauteur, `H` = hauteur de l'écran.
 *   --p   cover   : 0 quand le haut entre en bas, 1 quand le bas sort en haut ;
 *         pin     : contain d'une section plus haute que l'écran, 0 quand son haut touche le haut, 1 quand son bas
 *                   touche le bas ;
 *   --in  cover 0% → cover 66vh : 0 quand le haut entre en bas, 1 quand il atteint le tiers haut.
 */
export function progression(kind: string, haut: number, h: number, H: number) {
  const p = kind === "pin" ? clamp01(-haut / Math.max(1, h - H)) : clamp01((H - haut) / Math.max(1, H + h));
  return { p, in: clamp01((H - haut) / (H * 0.66)) };
}

/** Le navigateur tient-il --p et --in en CSS ? (Hors navigateur : non.) */
export const vueSupportee = () => typeof globalThis.CSS?.supports === "function" && globalThis.CSS.supports(VUE_SUPPORTS);

/** Un débordement qui fait de l'élément un conteneur de défilement (`clip` et `visible` n'en font pas). */
export const defile = (ox: string, oy: string) => !/^(visible|clip)$/.test(ox) || !/^(visible|clip)$/.test(oy);

type Tracked = { el: HTMLElement; kind: string; on: boolean; last: string; css: boolean };
export type ScrollInfo = { y: number; v: number };
const subs = new Set<(s: ScrollInfo) => void>();
/** S'abonner au défilement (position, vitesse en px/s), à chaque image où il bouge. */
export function onScroll(fn: (s: ScrollInfo) => void) {
  subs.add(fn);
  return () => void subs.delete(fn);
}

let started = false;

export function initScroll() {
  if (started || typeof window === "undefined") return;
  started = true;
  const root = document.documentElement;
  const vue = vueSupportee();
  const style = document.createElement("style");
  style.dataset.presseScroll = "";
  style.textContent = CSS;
  document.head.append(style);

  /* ───── Boucle : une seule, active seulement quand quelque chose bouge ───── */

  let raf = 0;
  let lastT = performance.now();
  // Lue à la première image : la lire ici forcerait une mise en page de plus au chargement.
  let lastY: number | undefined;
  let v = 0;
  let wake = 0;
  const tick = (now: number) => {
    raf = 0;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    let moving = smoothStep(dt);
    const y = scrollY;
    const dy = y - (lastY ?? y);
    lastY = y;
    // Un saut (ancre, retour en haut) n'est pas un geste.
    const inst = Math.abs(dy) > innerHeight * 0.9 ? 0 : dy / dt;
    v += (inst - v) * (1 - Math.exp(-dt * 10));
    if (Math.abs(v) < 2) v = 0;
    else moving = true;
    root.style.setProperty("--v", (Math.max(-1, Math.min(1, v / 3000))).toFixed(3));
    update();
    for (const fn of subs) fn({ y, v });
    if (moving || now < wake) raf = requestAnimationFrame(tick);
  };
  const kick = (ms = 120) => {
    wake = Math.max(wake, performance.now() + ms);
    if (!raf) {
      lastT = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };

  /* ───── 1. Inertie douce ───── */

  const doux = () => root.dataset.presseScroll === "doux" && !reduced();
  let target = 0;
  let current = 0;
  let gliding = false;
  const maxY = () => document.documentElement.scrollHeight - innerHeight;
  function smoothStep(dt: number) {
    if (!gliding) return false;
    current += (target - current) * (1 - Math.exp(-dt * EASE));
    if (Math.abs(target - current) < 0.4) {
      current = target;
      gliding = false;
    }
    scrollTo(0, current);
    return gliding;
  }
  /** La molette tombe-t-elle sur une zone qui défile elle-même dans ce sens ? */
  const scrollsItself = (el: Element | null, dy: number, dx: number) => {
    for (let e = el; e && e !== document.body && e !== root; e = e.parentElement) {
      if (e instanceof HTMLElement && e.closest("[data-scroll-native]")) return true;
      const cs = getComputedStyle(e);
      const y = /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1;
      const x = /(auto|scroll)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1;
      if (y && dy && ((dy > 0 && e.scrollTop + e.clientHeight < e.scrollHeight - 1) || (dy < 0 && e.scrollTop > 0))) return true;
      if (x && Math.abs(dx) > Math.abs(dy)) return true;
    }
    return false;
  };
  addEventListener(
    "wheel",
    (e) => {
      if (!doux() || e.defaultPrevented || e.ctrlKey || e.metaKey) return;
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      else if (e.deltaMode === 2) dy *= innerHeight;
      if (!dy || Math.abs(e.deltaX) > Math.abs(dy) || scrollsItself(e.target as Element, dy, e.deltaX)) return;
      e.preventDefault();
      if (!gliding) current = target = scrollY;
      target = Math.max(0, Math.min(maxY(), target + dy));
      gliding = true;
      root.classList.add("presse-scroll-doux");
      kick();
    },
    { passive: false },
  );
  // Tout autre défilement (clavier, barre, ancre, recherche, tactile) reprend la main.
  addEventListener(
    "scroll",
    () => {
      if (gliding && Math.abs(scrollY - Math.round(current)) > 2) gliding = false;
      if (!gliding) current = target = scrollY;
      kick();
    },
    { passive: true },
  );
  if (doux()) root.classList.add("presse-scroll-doux");

  /* ───── 2. Chorégraphie : --p, --in, épinglage, révélation ───── */

  const tracked: Tracked[] = [];
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        const t = tracked.find((x) => x.el === en.target);
        if (t) t.on = en.isIntersecting;
      }
      kick();
    },
    { rootMargin: "25% 0px" },
  );
  /** La plage contain ne correspond au calcul historique que pour une section plus haute que la fenêtre. */
  function verifierHauteur(t: Tracked) {
    if (!t.css || t.kind !== "pin" || t.el.offsetHeight > innerHeight + 1) return;
    t.el.setAttribute("data-scroll-repli", "hauteur");
    t.css = false;
    tailles?.unobserve(t.el);
    io.observe(t.el);
  }
  const tailles = vue && typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const t = tracked.find((x) => x.el === target);
      if (t) verifierHauteur(t);
    }
  }) : null;
  const collect = () => {
    // Retirés de la page (le Créateur remplace un bloc) : on les oublie.
    for (let i = tracked.length; i--; ) {
      if (tracked[i]!.el.isConnected) continue;
      io.unobserve(tracked[i]!.el);
      tailles?.unobserve(tracked[i]!.el);
      tracked.splice(i, 1);
    }
    for (const el of document.querySelectorAll<HTMLElement>("[data-scroll]")) {
      if (tracked.some((t) => t.el === el)) continue;
      const kind = el.dataset.scroll ?? "";
      const css = parCss(el);
      const t = { el, kind, on: false, last: "", css };
      tracked.push(t);
      if (css && kind === "pin") {
        verifierHauteur(t);
        if (t.css) tailles?.observe(el, { box: "border-box" });
      }
      // Tenu par le CSS : le script ne le regarde plus, sauf `reveal` (sa classe, une fois).
      if (!t.css || kind === "reveal") io.observe(el);
    }
  };
  /** Le CSS tient-il cet élément ? Décidé une fois, à son arrivée ; sinon `data-scroll-repli` et le calcul d'avant. */
  function parCss(el: HTMLElement) {
    if (!vue) return false;
    let pourquoi = /\bpresse-vue-p\b/.test(getComputedStyle(el).animationName) ? "" : "animation";
    const body = document.body;
    const racine = getComputedStyle(root);
    const corpsPropage = !defile(racine.overflowX, racine.overflowY);
    for (let e = el.parentElement; !pourquoi && e && e !== root; e = e.parentElement) {
      if (e === body && corpsPropage) continue; // son débordement passe à la fenêtre
      const cs = getComputedStyle(e);
      if (defile(cs.overflowX, cs.overflowY)) pourquoi = "conteneur";
    }
    if (pourquoi) el.setAttribute("data-scroll-repli", pourquoi);
    return !pourquoi;
  }
  function update() {
    const H = innerHeight;
    for (const t of tracked) {
      if (!t.on) continue;
      if (t.css) {
        if (t.kind !== "reveal" || t.el.classList.contains("is-in")) continue;
        if (t.el.getBoundingClientRect().top < H * 0.85) {
          t.el.classList.add("is-in");
          io.unobserve(t.el);
          t.on = false;
        }
        continue;
      }
      const r = t.el.getBoundingClientRect();
      const { p, in: pin } = progression(t.kind, r.top, r.height, H);
      const key = `${p.toFixed(4)}|${pin.toFixed(4)}`;
      if (key === t.last) continue;
      t.last = key;
      t.el.style.setProperty("--p", p.toFixed(4));
      t.el.style.setProperty("--in", pin.toFixed(4));
      if (t.kind === "reveal" && r.top < H * 0.85) t.el.classList.add("is-in");
    }
  }
  const start = () => {
    collect();
    // Le contenu change (composant monté, gabarit relu) : on relève les nouveaux.
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => ((queued = false), collect()));
    }).observe(document.body, { childList: true, subtree: true });
    kick(300);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  addEventListener("resize", () => {
    for (const t of tracked) verifierHauteur(t);
    kick(200);
  });
}
