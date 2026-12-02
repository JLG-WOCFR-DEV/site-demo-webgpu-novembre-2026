import type { Choice } from "./prefs.ts";

type Style = Choice<"titres">;
type WideStyle = Exclude<Style, "sobre" | "pastille">;
type WideMark = { svg: SVGSVGElement; path: SVGPathElement; style: WideStyle; bend: number; width?: number };

const ns = "http://www.w3.org/2000/svg";
const wideMarks = new Map<HTMLElement, WideMark>();
let resize: ResizeObserver | undefined;

function outline(style: WideStyle, width: number, bend: number) {
  const end = width - 1;
  const middle = width / 2;
  switch (style) {
    case "banniere":
      return `M1 3 Q${middle} ${bend} ${end} 2 L${end - 5} 12 L${end} 22 Q${middle} ${25 - bend} 1 22 L6 12 Z`;
    case "cadre":
      return `M6 3 Q${middle} ${bend - 2} ${end - 5} 3 Q${end} 3 ${end - 1} 8 V18 Q${end - 1} 22 ${end - 6} 22 Q${middle} ${25 - bend} 6 22 Q2 22 2 17 V8 Q2 3 6 3 Z`;
    case "souligne":
      return `M2 19 Q${width * 0.32} ${14 + bend} ${width * 0.63} 19 T${end - 1} 18 M8 22 Q${middle} ${19 + bend} ${end - 10} 21`;
    case "etiquette":
      return `M2 12 L12 3 Q${middle} ${bend} ${end} 3 V22 H12 Z M7.2 12 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 Z`;
  }
}

function fit(mark: WideMark, width: number) {
  const space = Math.max(28, Math.round(width * 64) / 64);
  if (space === mark.width) return;
  mark.width = space;
  mark.svg.setAttribute("viewBox", `0 0 ${space} 24`);
  mark.path.setAttribute("d", outline(mark.style, space, mark.bend));
}

/** Redessine le corps si la police ou la largeur change, en gardant les pointes et l'œillet en place. */
export function titleMarks(root: HTMLElement, style: Style, page: string, seed: (key: string) => number) {
  const labels = new Set(root.querySelectorAll<HTMLElement>(".cn-day[data-day] .cn-dname, .cn-dhead > .cn-label"));
  for (const label of wideMarks.keys()) {
    if (labels.has(label)) continue;
    resize?.unobserve(label);
    wideMarks.delete(label);
  }
  const added: [HTMLElement, WideMark][] = [];
  for (const label of labels) {
    const key = label.closest<HTMLElement>("[data-day]")?.dataset.day ?? page;
    const signature = style + key;
    if (label.dataset.titleMark === signature) continue;
    if (wideMarks.delete(label)) resize?.unobserve(label);
    label.querySelector(".cn-title-mark")?.remove();
    delete label.dataset.titleMark;
    if (style === "sobre") continue;

    label.dataset.titleMark = signature;
    const bend = 2 + (seed(key) % 31) / 10;
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "cn-title-mark");
    svg.setAttribute("aria-hidden", "true");
    svg.dataset.glIgnore = "";
    const path = document.createElementNS(ns, "path");
    path.setAttribute("vector-effect", "non-scaling-stroke");
    svg.append(path);

    if (style === "pastille") {
      svg.setAttribute("viewBox", "0 0 24 24");
      path.setAttribute("d", `M12 1.8 C${17 + bend} 1 23.6 7 22.4 12.5 C22 19 17 23 11.6 22.6 C5 22.5 0.8 17.4 1.6 11.5 C1.5 6 6.4 1.8 12 1.8 Z`);
      (label.querySelector("b") ?? label).prepend(svg);
    } else {
      svg.setAttribute("preserveAspectRatio", "none");
      if (style === "etiquette") path.setAttribute("fill-rule", "evenodd");
      label.prepend(svg);
      added.push([label, { svg, path, style, bend }]);
    }
  }

  if (added.length && typeof ResizeObserver === "function") resize ??= new ResizeObserver(entries => {
    for (const entry of entries) {
      const mark = wideMarks.get(entry.target as HTMLElement);
      if (mark) fit(mark, entry.borderBoxSize?.[0]?.inlineSize ?? (entry.target as HTMLElement).offsetWidth);
    }
  });
  // Mesure tous les nouveaux en-têtes ensemble avant de dessiner leurs chemins.
  const widths = added.map(([label]) => label.getBoundingClientRect().width);
  for (const [index, [label, mark]] of added.entries()) {
    fit(mark, widths[index]!);
    wideMarks.set(label, mark);
    resize?.observe(label, { box: "border-box" });
  }
}
