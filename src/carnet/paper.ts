import { el } from "./dom.ts";
import type { Choice } from "./prefs.ts";

type Paper = Choice<"fond">;
type Ink = Choice<"encre">;

export const darkPaper = "#1d1c1a";
export const papers = {
  points: { label: "Points", color: "#f5f3ee" },
  lignes: { label: "Lignes", color: "#f5f3ee" },
  carreaux: { label: "Carreaux", color: "#f5f3ee" },
  blanc: { label: "Blanc", color: "#fffdf8" },
  kraft: { label: "Kraft", color: "#e9d7b9" },
} satisfies Record<Paper, { label: string; color: string }>;

export const inks = {
  nuit: { label: "Nuit", light: "#1d2840", dark: "#dcd8ce" },
  noire: { label: "Noire", light: "#23211e", dark: "#ebe8e3" },
  sepia: { label: "Sépia", light: "#59391f", dark: "#e7c7a1" },
  bouteille: { label: "Bouteille", light: "#234638", dark: "#abd3bc" },
  prune: { label: "Prune", light: "#50354e", dark: "#dcbedb" },
} satisfies Record<Ink, { label: string; light: string; dark: string }>;

type ChoiceHandler = (key: "fond" | "encre", value: string) => void;

export function buildPaperControls(host: HTMLElement, paper: Paper, ink: Ink, choose: ChoiceHandler) {
  const buildRow = (key: "fond" | "encre", title: string, choices: [string, { label: string }][]) => {
    const group = el("fieldset", "cn-paper-group");
    group.append(el("legend", "cn-set-note", title));
    const row = el("div", "cn-paper-options");
    for (const [value, option] of choices) {
      const label = el("label", "cn-paper-choice");
      const radio = el("input", "sr-only");
      radio.type = "radio";
      radio.name = key;
      radio.value = value;
      radio.checked = value === (key === "fond" ? paper : ink);
      radio.addEventListener("change", () => { if (radio.checked) choose(key, value); });
      const swatch = el("span", "cn-paper-swatch");
      swatch.setAttribute("aria-hidden", "true");
      if (key === "fond") {
        swatch.dataset.papier = value;
        swatch.style.setProperty("--swatch-paper-light", papers[value as Paper].color);
      } else {
        const sampleInk = inks[value as Ink];
        swatch.classList.add("is-ink");
        swatch.style.setProperty("--swatch-ink-light", sampleInk.light);
        swatch.style.setProperty("--swatch-ink-dark", sampleInk.dark);
      }
      label.append(radio, swatch, document.createTextNode(option.label));
      row.append(label);
    }
    group.append(row);
    host.append(group);
  };
  buildRow("fond", "Fond de page", Object.entries(papers));
  buildRow("encre", "Encre", Object.entries(inks));
  const sample = el("p", "cn-paper-preview", "–  Une idée à garder");
  sample.dataset.papier = paper;
  host.append(sample);
}

export function syncPaperControls(host: HTMLElement, paper: Paper, ink: Ink) {
  for (const input of host.querySelectorAll<HTMLInputElement>('input[name="fond"], input[name="encre"]')) {
    input.checked = input.value === (input.name === "fond" ? paper : ink);
  }
  const sample = host.querySelector<HTMLElement>(".cn-paper-preview");
  if (sample) sample.dataset.papier = paper;
}
