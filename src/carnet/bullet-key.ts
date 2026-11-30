import { commun, signes } from "./textes.ts";
import { papers } from "./paper.ts";
import type { Core } from "./core.ts";
import { el } from "./dom.ts";
import { json } from "./prefs.ts";
import { accents, THEMES, type ThemeId } from "./themes.ts";

export const KEY_PAGE = "cle";
export type Sign = { glyph: string; name: string; color: ThemeId };
const limit = 6;
const legend = [
  ["•", signes.tacheOuverte], ["×", signes.tacheFaite], [">", signes.tacheReportee],
  ["<", signes.tachePlanifiee], ["○", commun.evenement], ["–", commun.note],
  ["★", signes.priorite], ["!", signes.idee],
] as const;
const reserved = new Set<string>([...legend.map(([g]) => g), ".", "*", "-", "—", "o", "O"]);
const colors = new Map(THEMES.map(theme => [theme.id, accents(theme, papers.kraft.color)]));
const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("fr", { granularity: "grapheme" }) : null;

function validSign(s: Sign) {
  if (!s.glyph || s.glyph.length > 64 || !/[\p{L}\p{N}\p{P}\p{S}]/u.test(s.glyph)
    || /[\s\p{Cc}\p{Bidi_Control}]/u.test(s.glyph) || [...(graphemes?.segment(s.glyph) ?? s.glyph)].length !== 1) {
    return signes.caractereInvalide;
  }
  if (reserved.has(s.glyph) || /^[1-9]$/.test(s.glyph)) return signes.signeReserve;
  if (!s.name.trim() || s.name.length > 64) return signes.nomInvalide;
  if (!colors.has(s.color)) return signes.couleurInvalide;
  return "";
}

export function readSigns(core: Core): Sign[] {
  const signs: Sign[] = [];
  for (const s of json<unknown[]>(core, KEY_PAGE, [], Array.isArray)) {
    if (!s || typeof s !== "object" || !("glyph" in s) || typeof s.glyph !== "string"
      || !("name" in s) || typeof s.name !== "string" || !("color" in s) || typeof s.color !== "string") continue;
    const sign = { glyph: s.glyph.normalize(), name: s.name.trim(), color: s.color as ThemeId };
    if (!validSign(sign) && !signs.some(v => v.glyph === sign.glyph)) signs.push(sign);
    if (signs.length === limit) break;
  }
  return signs;
}

/** Relit les définitions au moment d’écrire, y compris après une modification dans un autre onglet. */
export function changeSign(core: Core, original: Sign | null, replacement: Sign | null) {
  const signs = readSigns(core);
  const index = original ? signs.findIndex(s => s.glyph === original.glyph) : signs.length;
  if (original && (index < 0 || signs[index]!.name !== original.name || signs[index]!.color !== original.color)) {
    throw new Error(signes.signeModifie);
  }
  if (replacement) {
    const next = { ...replacement, glyph: replacement.glyph.normalize(), name: replacement.name.trim() };
    const error = validSign(next);
    if (error) throw new Error(error);
    if (signs.some((s, i) => i !== index && s.glyph === next.glyph)) throw new Error(signes.signeExistant);
    if (!original && signs.length >= limit) throw new Error(signes.limiteAtteinte);
    signs[index] = next;
  } else if (original) signs.splice(index, 1);
  core.setPref(KEY_PAGE, signs.length ? JSON.stringify(signs) : null);
}

export function splitSign(text: string, signs: Sign[]) {
  if (!signs.length) return null;
  const match = /^(\S+)[^\S\r\n]+([\s\S]+)$/u.exec(text);
  if (!match) return null;
  const sign = signs.find(s => s.glyph === match[1]!.normalize());
  return sign ? { sign, text: match[2]! } : null;
}

export function paintSign(node: HTMLElement, sign: Sign) {
  if (node.dataset.color === sign.color && node.textContent === sign.glyph && node.title === sign.name) return;
  node.dataset.color = sign.color;
  const palette = colors.get(sign.color)!;
  node.classList.add("cn-key-glyph");
  node.style.setProperty("--sign-light", palette.light);
  node.style.setProperty("--sign-dark", palette.dark);
  node.textContent = sign.glyph;
  node.title = sign.name;
}

export function clearSignForm(form: HTMLFormElement) {
  form.reset();
  delete form.dataset.original;
  form.querySelector("button[type=submit]")!.textContent = signes.ajouter;
  form.querySelector<HTMLButtonElement>("[data-key-cancel]")!.hidden = true;
}

export function keyPage(host: HTMLElement, signs: Sign[]) {
  let section = host.querySelector<HTMLElement>(".cn-key-page");
  if (!section) {
    section = el("section", "cn-day cn-key-page");
    const title = el("h2", "cn-key-title", commun.cle);
    title.tabIndex = -1;
    const dl = el("dl", "cn-key-legend");
    for (const [glyph, name] of legend) {
      const row = el("div");
      row.append(el("dt", "", glyph), el("dd", "", name));
      dl.append(row);
    }
    const personal = el("h3", "cn-label", signes.signesPersonnels);
    const hint = el("p", "", signes.modeEmploi);
    const list = el("ul", "cn-key-list");
    const form = el("form", "cn-key-form");
    const glyph = el("input"), name = el("input"), color = el("select");
    glyph.name = "glyph";
    name.name = "name";
    color.name = "color";
    for (const theme of THEMES) color.add(new Option(theme.name, theme.id));
    for (const [field, caption] of [[glyph, signes.signe], [name, signes.nom], [color, signes.couleurDeTheme]] as const) {
      const label = el("label", "", caption);
      field.required = true;
      label.append(field);
      form.append(label);
    }
    glyph.maxLength = 64;
    name.maxLength = 64;
    const save = el("button", "cn-btn", signes.ajouter);
    save.type = "submit";
    const cancel = el("button", "cn-link", commun.annuler);
    cancel.type = "button";
    cancel.dataset.keyCancel = "";
    cancel.hidden = true;
    cancel.onclick = () => {
      clearSignForm(form);
      form.hidden = list.childElementCount >= limit;
      if (form.hidden) list.querySelector("button")?.focus();
      else glyph.focus();
    };
    form.append(save, cancel);
    section.append(title, dl, personal, hint, list, form);
    host.append(section);
  }
  const form = section.querySelector("form")!;
  const signature = JSON.stringify(signs);
  if (section.dataset.signs !== signature) {
    const list = section.querySelector("ul")!;
    list.replaceChildren();
    for (const sign of signs) {
      const row = el("li");
      const glyph = el("span");
      paintSign(glyph, sign);
      const edit = el("button", "cn-link", commun.modifier);
      edit.type = "button";
      edit.setAttribute("aria-label", signes.modifierSigne(sign.name));
      edit.onclick = () => {
        form.hidden = false;
        form.dataset.original = JSON.stringify(sign);
        for (const key of ["glyph", "name", "color"] as const) {
          (form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement).value = sign[key];
        }
        form.querySelector("button[type=submit]")!.textContent = commun.enregistrer;
        form.querySelector<HTMLButtonElement>("[data-key-cancel]")!.hidden = false;
        (form.elements.namedItem("glyph") as HTMLInputElement).focus();
      };
      const remove = el("button", "cn-link", commun.retirer);
      remove.type = "button";
      remove.dataset.removeSign = JSON.stringify(sign);
      remove.setAttribute("aria-label", signes.retirerSigne(sign.name));
      row.append(glyph, el("span", "", sign.name), edit, remove);
      list.append(row);
    }
    section.dataset.signs = signature;
  }
  form.hidden = signs.length >= limit && !form.dataset.original;
}
