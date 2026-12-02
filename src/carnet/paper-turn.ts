import { solveSpring } from "@ui-sdk/core/gesture";

/** Balayage depuis la tranche ou la marge. Le ressort est échantillonné à partir du temps écoulé. */
export function bindPaperTurn(
  root: HTMLElement,
  enabled: () => boolean,
  paint: (x: number, y: number) => void,
  turn: (dir: number) => void,
  canFold: () => boolean,
  prepareTurn: () => void,
) {
  let drag: { id: number; x: number; y: number; side: number; progress: number } | null = null;
  let raf = 0;
  let folded = false;
  let suppressClick = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const interactive = "button,a,input,select,textarea,[contenteditable],[role=button],.db-host,.cn-sticker";

  function reset() {
    cancelAnimationFrame(raf);
    raf = 0;
    const id = drag?.id;
    drag = null;
    if (id !== undefined && root.hasPointerCapture(id)) root.releasePointerCapture(id);
    if (folded) {
      paint(0, 0.5);
      folded = false;
    }
  }

  root.addEventListener("pointerdown", (e) => {
    suppressClick = false;
    if (!e.isPrimary) {
      reset();
      return;
    }
    if (drag || raf || e.button !== 0 || e.pointerType === "pen" || !enabled() ||
        document.body.matches(".is-drawing,.is-placing,.is-moving-entry")) return;
    const target = e.target as Element;
    const edge = target.closest<HTMLElement>(".cn-page-edge[data-turn]");
    if (!edge && target.closest(interactive)) return;
    const r = root.getBoundingClientRect();
    const side = edge ? Number(edge.dataset.turn) : e.clientX < r.left + 32 ? -1 : e.clientX > r.right - 32 ? 1 : 0;
    if (side) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, side, progress: 0 };
  });

  // Le bouton offre la même navigation sans geste, au toucher et au clavier.
  root.addEventListener("click", e => {
    const button = (e.target as Element).closest("button");
    const edge = button?.closest<HTMLElement>(".cn-page-edge[data-turn]");
    if (edge && enabled() && (!suppressClick || e.detail === 0)) turn(Number(edge.dataset.turn));
  });

  window.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (drag.x - e.clientX) * drag.side;
    if (!suppressClick && Math.abs(e.clientY - drag.y) > Math.max(10, dx)) {
      suppressClick = true;
      reset();
      return;
    }
    if (dx < 6 && !suppressClick) return;
    suppressClick = true;
    if (!root.hasPointerCapture(e.pointerId)) root.setPointerCapture(e.pointerId);
    drag.progress = Math.max(0, Math.min(0.95, dx / Math.min(560, root.clientWidth)));
    if (!reduced.matches && canFold()) {
      folded = true;
      paint(drag.side * drag.progress, drag.y / innerHeight);
    }
  });

  window.addEventListener("pointerup", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { side, progress, y } = drag;
    drag = null;
    const goal = progress >= 0.22 ? 1 : 0;
    if (!folded || !progress) {
      reset();
      if (goal) turn(side);
      return;
    }
    if (goal) prepareTurn();
    const start = performance.now();
    const spring = solveSpring(0.26, 1, 1, 0);
    const settle = (now: number) => {
      const damp = spring.position(Math.max(0, now - start));
      if (damp < 0.007) {
        reset();
        if (goal && enabled()) turn(side);
        return;
      }
      paint(side * (goal + (progress - goal) * damp), y / innerHeight);
      raf = requestAnimationFrame(settle);
    };
    raf = requestAnimationFrame(settle);
  });

  window.addEventListener("pointercancel", e => {
    if (e.pointerId === drag?.id) reset();
  });
  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  reduced.addEventListener("change", reset);
  return reset;
}
