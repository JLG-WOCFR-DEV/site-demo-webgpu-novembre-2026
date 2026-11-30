import { solveSpring } from "@ui-sdk/core/gesture";

/** Balayage depuis la marge du papier. Le ressort est échantillonné à partir du temps écoulé. */
export function bindPaperTurn(
  root: HTMLElement,
  enabled: () => boolean,
  paint: (x: number, y: number) => void,
  turn: (dir: number) => void,
) {
  let drag: { id: number; x: number; y: number; side: number; progress: number } | null = null,
    raf = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function reset() {
    cancelAnimationFrame(raf);
    raf = 0;
    drag = null;
    paint(0, 0.5);
  }
  root.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) {
      reset();
      return;
    }
    if (
      drag ||
      raf ||
      e.button !== 0 ||
      e.pointerType === "pen" ||
      !enabled() ||
      document.body.matches(".is-drawing,.is-placing")
    )
      return;
    if (
      (e.target as Element).closest(
        "button,a,input,select,textarea,[contenteditable],[role=button],.db-host,.cn-sticker",
      )
    )
      return;
    const r = root.getBoundingClientRect(),
      side = e.clientX < r.left + 32 ? -1 : e.clientX > r.right - 32 ? 1 : 0;
    if (side) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, side, progress: 0 };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (drag.x - e.clientX) * drag.side;
    if (!drag.progress && Math.abs(e.clientY - drag.y) > Math.max(10, dx)) {
      reset();
      return;
    }
    if (dx < 6 && !drag.progress) return;
    if (!root.hasPointerCapture(e.pointerId)) root.setPointerCapture(e.pointerId);
    drag.progress = Math.max(0, Math.min(0.95, dx / Math.min(560, root.clientWidth)));
    if (!reduced.matches) paint(drag.side * drag.progress, drag.y / innerHeight);
  });
  window.addEventListener("pointerup", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { side, progress, y } = drag;
    drag = null;
    const goal = progress >= 0.22 ? 1 : 0;
    if (reduced.matches || !progress) {
      reset();
      if (goal) turn(side);
      return;
    }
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
  window.addEventListener("pointercancel", (e) => {
    if (e.pointerId === drag?.id) reset();
  });
  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  reduced.addEventListener("change", reset);
  return reset;
}
