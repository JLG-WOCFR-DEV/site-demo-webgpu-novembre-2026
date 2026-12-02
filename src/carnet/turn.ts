import { DUR, EASE } from "../presse/tokens.ts";
import { el } from "./dom.ts";
import { tokens } from "./tokens.generated.ts";

const [x1, y1, x2, y2] = EASE.inOut.slice(13, -1).split(",").map(Number) as [number, number, number, number];
const bezier = (t: number, a: number, b: number) => 3 * (1 - t) * t * ((1 - t) * a + t * b) + t ** 3;
function inOut(time: number) {
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    if (bezier(mid, x1, x2) < time) low = mid;
    else high = mid;
  }
  return bezier((low + high) / 2, y1, y2);
}

type Leaf = {
  frame: HTMLElement;
  paper: HTMLElement;
  mask: HTMLElement;
  shade: HTMLElement;
  side: number;
  mobile: boolean;
  progress: number;
  swap?: () => void;
  unlock?: () => void;
};

export function pageTurns(root: HTMLElement, wake: () => void) {
  const narrow = matchMedia("(max-width: 860px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let leaf: Leaf | null = null;
  let raf = 0;
  let fade: { transition: ViewTransition; apply: () => void } | null = null;

  const paint = (current: Leaf, progress: number) => {
    current.progress = progress;
    const angle = -current.side * (current.mobile ? 25 : 180) * progress;
    current.paper.style.transform = current.mobile
      ? `translateX(${-current.side * 100 * progress}%) rotateY(${angle}deg)`
      : `rotateY(${angle}deg)`;
    current.paper.style.opacity = String(Math.min(1, progress / 0.08, (1 - progress) / 0.14));
    current.mask.style.opacity = String(Math.min(1, progress / 0.43, (1 - progress) / 0.43));
    current.shade.style.opacity = String(0.45 * Math.sin(Math.PI * progress));
  };

  function make(side: number) {
    const rect = root.getBoundingClientRect();
    const top = Math.max(0, rect.top);
    if (rect.width < 2 || rect.bottom <= top || top >= innerHeight) return null;
    const frame = el("div", "cn-turn");
    frame.dataset.glIgnore = "";
    frame.dataset.side = side < 0 ? "before" : "after";
    frame.classList.toggle("is-mobile", narrow.matches || root.dataset.view === "day");
    frame.setAttribute("aria-hidden", "true");
    Object.assign(frame.style, { top: `${top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${Math.min(innerHeight, rect.bottom) - top}px` });
    const mask = el("div", "cn-turn-mask");
    const shade = el("div", "cn-turn-shade");
    const paper = el("div", "cn-turn-paper");
    frame.append(mask, shade, paper);
    document.body.append(frame);
    return { frame, mask, shade, paper, side, mobile: frame.classList.contains("is-mobile"), progress: 0 } satisfies Leaf;
  }

  function apply(current: Leaf) {
    const swap = current.swap;
    current.swap = undefined;
    swap?.();
  }

  function end(commit = false) {
    cancelAnimationFrame(raf);
    raf = 0;
    const current = leaf;
    leaf = null;
    if (!current) return;
    try { if (commit) apply(current); }
    finally {
      current.frame.remove();
      current.unlock?.();
      wake();
    }
  }

  function run(current: Leaf, to: number) {
    cancelAnimationFrame(raf);
    const from = current.progress;
    const duration = Math.max(120, (current.mobile ? tokens["dur-turn-mobile"] : DUR[2]) * Math.abs(to - from));
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const time = Math.min(1, (now - start) / duration);
      const progress = from + (to - from) * (time === 1 ? 1 : inOut(time));
      if (current.swap && progress >= 0.5) {
        // Une image opaque sépare les deux mises en page, texte GPU compris.
        paint(current, 0.5);
        try { apply(current); }
        catch (error) { end(); throw error; }
      } else {
        paint(current, progress);
        if (time === 1) return end();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function endFade(commit = false) {
    const current = fade;
    fade = null;
    if (!current) return;
    document.documentElement.classList.remove("cn-view-fade");
    current.transition.skipTransition();
    if (commit) current.apply();
  }

  const finish = () => { endFade(true); end(true); };
  for (const event of ["blur", "resize", "pagehide", "beforeprint"] as const) addEventListener(event, finish);
  addEventListener("scroll", () => { if (leaf) end(true); }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) finish(); });
  reduced.addEventListener("change", finish);

  return {
    finish,
    cancel() { endFade(); end(); },
    get busy() { return Boolean(leaf?.unlock); },
    preview(side: number, progress: number) {
      if (reduced.matches || document.hidden) return;
      if (leaf?.side !== side) end();
      cancelAnimationFrame(raf);
      leaf ??= make(side);
      if (leaf) paint(leaf, Math.min(0.49, progress));
    },
    release() {
      if (leaf && !leaf.unlock) run(leaf, 0);
    },
    turn(side: number, swipe: boolean, update: () => void) {
      if (!swipe || leaf?.side !== side) end();
      if (reduced.matches || document.hidden || !(leaf ??= make(side))) {
        update();
        return;
      }
      const previous = root.inert;
      const focus = document.activeElement;
      root.inert = true;
      leaf.unlock = () => {
        root.inert = previous;
        if (!previous && focus instanceof HTMLElement && root.contains(focus) && document.activeElement === document.body) focus.focus({ preventScroll: true });
      };
      leaf.swap = update;
      paint(leaf, leaf.progress);
      run(leaf, 1);
    },
    fade(update: () => void) {
      if (reduced.matches || document.hidden || !document.startViewTransition) {
        update();
        return Promise.resolve();
      }
      document.documentElement.classList.add("cn-view-fade");
      let pending: (() => void) | undefined = update;
      const apply = () => {
        const change = pending;
        pending = undefined;
        change?.();
      };
      const transition = document.startViewTransition(() => {
        if (fade?.transition === transition) apply();
      });
      fade = { transition, apply };
      void transition.ready.catch(() => undefined);
      void transition.finished.catch(() => undefined).then(() => {
        if (fade?.transition === transition) {
          fade = null;
          document.documentElement.classList.remove("cn-view-fade");
        }
      });
      return transition.updateCallbackDone;
    },
  };
}
