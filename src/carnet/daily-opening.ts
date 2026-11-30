import { commun } from "./textes.ts";
import { el } from "./dom.ts";
import { paletteStyle, stickerSvg } from "./stickers.ts";
import type { Theme } from "./themes.ts";

const motifs = {
  hiver: "saison/flocon",
  printemps: "saison/fleur",
  ete: "saison/soleil",
  automne: "saison/feuille",
} as const;

export function dailyOpening() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const active = new Set<HTMLElement>();
  let interaction = 0;
  const stop = () => {
    interaction++;
    for (const node of active) node.remove();
    active.clear();
  };
  for (const event of ["pointerdown", "keydown", "wheel", "pagehide"]) {
    window.addEventListener(event, stop, { capture: true, passive: true });
  }
  document.addEventListener("focusin", ev => {
    if (ev.target instanceof Element && ev.target.matches("input, textarea, [contenteditable='true']")) stop();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  reduced.addEventListener("change", stop);

  function once(kind: "couverture" | "saison", day: string, make: () => HTMLElement) {
    const requested = interaction;
    const show = () => {
      if (requested !== interaction || reduced.matches || document.hidden
        || document.activeElement?.matches("input, textarea, [contenteditable='true']")) return;
      const key = `carnet.ouverture.${kind}`;
      try {
        if (localStorage.getItem(key) === day) return;
        localStorage.setItem(key, day);
      } catch {
        return;
      }
      const node = make();
      node.setAttribute("aria-hidden", "true");
      node.dataset.glIgnore = "";
      node.addEventListener("animationend", () => {
        active.delete(node);
        node.remove();
      }, { once: true });
      active.add(node);
      document.body.append(node);
      if(kind==="saison"){
        node.dataset.started=String(performance.now());
        node.dataset.duration=String(Number(node.firstElementChild?.getAnimations()[0]?.effect?.getTiming().duration)||2000);
        node.dispatchEvent(new Event("carnet-paper",{bubbles:true}));
      }
    };
    // Deux fenêtres qui ouvrent le carnet ensemble partagent le même passage du jour.
    if (navigator.locks) {
      void navigator.locks.request(`carnet:${kind}`, show).catch(() => undefined);
    } else show();
  }

  return {
    stop,
    cover(day: string) {
      once("couverture", day, () => {
        const page = el("div", "cn-opening-cover");
        const face = el("div", "cn-opening-face");
        face.append(el("span", "cn-opening-name", commun.carnet), el("span", "cn-opening-year", day.slice(0, 4)));
        page.append(face);
        return page;
      });
    },
    season(day: string, theme: Theme) {
      once("saison", day, () => {
        const margin = el("div", "cn-season-opening");
        margin.dataset.season=theme.season;
        margin.style.cssText = paletteStyle(theme.season);
        for (let i = 0; i < 6; i++) {
          const mark = el("span");
          mark.style.setProperty("--i", String(i));
          mark.style.setProperty("--x", `${(i % 3) * 8}px`);
          mark.innerHTML = stickerSvg(motifs[theme.season]);
          margin.append(mark);
        }
        return margin;
      });
    },
  };
}
