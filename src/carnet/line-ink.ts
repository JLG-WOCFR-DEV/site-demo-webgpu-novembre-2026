import type { State } from "./core.ts";
import { tokens } from "./tokens.generated.ts";

const svgNS = "http://www.w3.org/2000/svg";

function inkMark(kind: string, paths: string[]) {
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", kind);
  svg.setAttribute("viewBox", "0 0 14 14");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const d of paths) {
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", d);
    path.setAttribute("pathLength", "1");
    svg.append(path);
  }
  return svg;
}

export function taskCross() {
  return inkMark("cn-check", ["M3 3 Q7 7 11 11", "M11 3 Q7 8 3 11"]);
}

export function departureArrow(glyph: string) {
  const path = glyph === "<" ? "M10 3 Q7 5 4 7 Q7 9 10 11" : "M4 3 Q7 5 10 7 Q7 9 4 11";
  const svg = inkMark("cn-departure-arrow", [path]);
  svg.setAttribute("data-direction", glyph);
  return svg;
}

export function playDeparture(row: HTMLElement) {
  if (row.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const timing = { duration: tokens["dur-move-trace"], easing: tokens["ease-out"] };
  row.animate([
    { transform: "translateX(calc(0px - var(--cn-departure-offset)))", opacity: 1 },
    { transform: "none", opacity: "var(--cn-departure-opacity)" },
  ], timing);
  row.querySelector(".cn-departure-arrow path")?.animate(
    [{ strokeDashoffset: "1" }, { strokeDashoffset: "0" }], timing,
  );
}

/** Un changement reçu ou une seconde commande reprend l’encre dans son nouvel état. */
export function stopTaskInk(row: HTMLElement) {
  for (const path of row.querySelectorAll(".cn-check path, .cn-strike path")) {
    for (const animation of path.getAnimations()) animation.cancel();
  }
  row.querySelector(".cn-strike.is-erasing")?.remove();
}

export function playTaskInk(row: HTMLElement, state: State, previousStrike: SVGSVGElement | null) {
  if (!row.isConnected || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const text = row.querySelector<HTMLElement>(".cn-text");
  if (!text || text.hidden) return;

  const easing = tokens["ease-out"];
  if (state === "done") {
    const cross = [...row.querySelectorAll(".cn-check path")];
    const duration = tokens["dur-check-stroke"];
    const ink = [{ strokeDashoffset: "1" }, { strokeDashoffset: "0" }];
    cross.forEach((path, i) => path.animate(ink, { duration, delay: i * duration, easing, fill: "backwards" }));
    text.querySelector(".cn-strike path")?.animate(ink, {
      duration: tokens["dur-check-strike"],
      delay: cross.length * duration,
      easing,
      fill: "backwards",
    });
  } else if (state === "open" && previousStrike) {
    previousStrike.classList.add("is-erasing");
    text.append(previousStrike);
    const wipe = previousStrike.querySelector("path")!.animate(
      [{ strokeDashoffset: "0" }, { strokeDashoffset: "1" }],
      { duration: tokens["dur-check-erase"], easing, fill: "forwards" },
    );
    wipe.onfinish = wipe.oncancel = () => previousStrike.remove();
  }
}
