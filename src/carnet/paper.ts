import { apparence, commun } from "./textes.ts";
import { tokens } from "./tokens.generated.ts";
import { el } from "./dom.ts";
import type { Choice } from "./prefs.ts";

type Paper = Choice<"fond">;
type Ink = Choice<"encre">;

export const darkPaper = tokens["paper-dark"];
export const papers = {
  points: { label: apparence.points, color: tokens["paper-light"] },
  lignes: { label: apparence.lignes, color: tokens["paper-light"] },
  carreaux: { label: apparence.carreaux, color: tokens["paper-light"] },
  blanc: { label: apparence.blanc, color: tokens["paper-white"] },
  kraft: { label: apparence.kraft, color: tokens["paper-kraft"] },
} satisfies Record<Paper, { label: string; color: string }>;

export const inks = {
  nuit: { label: apparence.nuit, light: tokens["ink-light"], dark: tokens["ink-dark"] },
  noire: { label: apparence.noire, light: tokens["ink-noire-light"], dark: tokens["ink-noire-dark"] },
  sepia: { label: apparence.sepia, light: tokens["ink-sepia-light"], dark: tokens["ink-sepia-dark"] },
  bouteille: { label: apparence.bouteille, light: tokens["ink-bouteille-light"], dark: tokens["ink-bouteille-dark"] },
  prune: { label: apparence.prune, light: tokens["ink-prune-light"], dark: tokens["ink-prune-dark"] },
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
  buildRow("fond", apparence.fondDePage, Object.entries(papers));
  buildRow("encre", commun.encre, Object.entries(inks));
  const sample = el("p", "cn-paper-preview", apparence.uneIdeeAGarder);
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
