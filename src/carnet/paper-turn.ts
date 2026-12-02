/** Balayage sur le papier au doigt, ou depuis la tranche à la souris. */
export function bindPaperTurn(
  root: HTMLElement,
  enabled: () => boolean,
  paint: (side: number, progress: number, y: number) => void,
  release: () => void,
  turn: (side: number, animate: boolean, swipe: boolean) => void,
) {
  type Sample = { x: number; time: number };
  let drag: { id: number; x: number; y: number; width: number; side: number; samples: Sample[] } | null = null;
  let suppressClick = false;
  const interactive = "button,a,input,select,textarea,[contenteditable],[role=button],.db-host,.cn-sticker";
  const busy = ".is-drawing,.is-placing,.is-moving-entry";

  function reset() {
    const current = drag;
    drag = null;
    if (current && root.hasPointerCapture(current.id)) root.releasePointerCapture(current.id);
  }
  function cancel() {
    const wasDragging = drag !== null;
    reset();
    if (wasDragging) release();
  }

  root.addEventListener("pointerdown", e => {
    if (!e.isPrimary) return cancel();
    suppressClick = false;
    if (drag || e.button !== 0 || e.pointerType === "pen" || !enabled() || document.body.matches(busy)) return;
    const target = e.target as Element;
    const edge = target.closest<HTMLElement>(".cn-page-edge[data-turn]");
    if (!edge && target.closest(interactive)) return;
    const r = root.getBoundingClientRect();
    const side = edge ? Number(edge.dataset.turn) : e.clientX < r.left + 32 ? -1 : e.clientX > r.right - 32 ? 1 : 0;
    if (side || e.pointerType === "touch") {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, width: Math.min(560, r.width), side,
        samples: [{ x: e.clientX, time: e.timeStamp }] };
    }
  });

  root.addEventListener("click", e => {
    const edge = (e.target as Element).closest("button")?.closest<HTMLElement>(".cn-page-edge[data-turn]");
    if (edge && enabled() && (!suppressClick || e.detail === 0)) turn(Number(edge.dataset.turn), e.detail > 0, false);
  });

  window.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = drag.x - e.clientX;
    const dy = drag.y - e.clientY;
    if (!suppressClick) {
      if (Math.hypot(dx, dy) < 10) return;
      suppressClick = true;
      if (Math.abs(dy) > Math.abs(dx) * Math.tan(Math.PI / 6) || (drag.side && dx * drag.side < 0)) return cancel();
      drag.side ||= Math.sign(dx);
      root.setPointerCapture(e.pointerId);
    }
    drag.samples = drag.samples.filter(sample => e.timeStamp - sample.time <= 100);
    drag.samples.push({ x: e.clientX, time: e.timeStamp });
    const progress = Math.max(0, Math.min(1, dx * drag.side / drag.width));
    paint(drag.side, progress, drag.y / innerHeight);
  });

  window.addEventListener("pointerup", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { side, x, width, samples } = drag;
    const recent = samples.find(sample => e.timeStamp - sample.time <= 100);
    const speed = recent ? (recent.x - e.clientX) * side / Math.max(1, e.timeStamp - recent.time) : 0;
    const distance = (x - e.clientX) * side;
    if (suppressClick && enabled() && distance >= 48 && (distance / width >= 0.5 || speed > 0.4)) {
      reset();
      turn(side, true, true);
    } else cancel();
  });

  root.addEventListener("lostpointercapture", e => {
    // Au toucher, la cible initiale cède sa capture implicite à la feuille.
    if (e.target === root && e.pointerId === drag?.id) cancel();
  });
  window.addEventListener("pointercancel", e => { if (e.pointerId === drag?.id) cancel(); });
  window.addEventListener("blur", cancel);
  window.addEventListener("keydown", e => { if (e.key === "Escape") cancel(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", cancel);
  return cancel;
}
