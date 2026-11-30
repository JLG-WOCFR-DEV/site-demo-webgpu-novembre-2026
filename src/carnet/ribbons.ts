import { commun, revue, rubans } from "./textes.ts";
import { papers } from "./paper.ts";
import type { Core } from "./core.ts";
import { el } from "./dom.ts";
import { parseDay, dayKey, weekStart } from "./model.ts";
import { json } from "./prefs.ts";
import { THEMES, accents } from "./themes.ts";
import type { View } from "./view.ts";

export const ribbonColors = ["camelia", "ocean", "muguet"] as const;
type Color = typeof ribbonColors[number];
type Page = { vue: "collections"; collection: string } | { vue: Exclude<View, "collections">; jour: string };
export type Ribbon = Page & { couleur: Color };

export function ribbonPage(view: View, day: string, collection: string | null): Page {
  if (view === "collections") return { vue: view, collection: collection ?? "cle" };
  const first = view === "week" ? weekStart(day) : view === "month" ? day.slice(0, 7) + "-01"
    : view === "year" ? day.slice(0, 4) + "-01-01" : day;
  return { vue: view, jour: first };
}
function samePage(a: Page, b: Page) {
  return a.vue === b.vue && ("jour" in a ? "jour" in b && a.jour === b.jour : "collection" in b && a.collection === b.collection);
}
export function readRibbons(core: Core): Ribbon[] {
  const result: Ribbon[] = [];
  for (const value of json<unknown[]>(core, "rubans", [], Array.isArray)) {
    if (!value || typeof value !== "object" || !("couleur" in value)) continue;
    const color = ribbonColors.find(c => c === value.couleur);
    if (!color || result.some(r => r.couleur === color) || !("vue" in value)) continue;
    let page: Page;
    if (value.vue === "collections" && "collection" in value && typeof value.collection === "string" && value.collection) {
      page = { vue: value.vue, collection: value.collection };
    } else if ((value.vue === "day" || value.vue === "week" || value.vue === "month" || value.vue === "year")
      && "jour" in value && typeof value.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.jour)
      && dayKey(parseDay(value.jour)) === value.jour) {
      page = ribbonPage(value.vue, value.jour, null);
    } else continue;
    if (!result.some(r => samePage(r, page))) result.push({ couleur: color, ...page });
  }
  return result;
}
export function changeRibbon(core: Core, page: Page, remove: boolean) {
  const ribbons = readRibbons(core);
  if (remove) {
    const left = ribbons.filter(r => !samePage(r, page));
    core.setPref("rubans", left.length ? JSON.stringify(left) : null);
  } else if (!ribbons.some(r => samePage(r, page))) {
    const couleur = ribbonColors.find(c => !ribbons.some(r => r.couleur === c));
    if (!couleur) throw new Error(rubans.limiteAtteinte);
    core.setPref("rubans", JSON.stringify([...ribbons, { couleur, ...page }]));
  }
}

export function showRibbons(core: Core, current: Page, visit: (page: Page) => void, change: (page: Page, remove: boolean) => void) {
  const ribbons = readRibbons(core);
  const nav = document.querySelector<HTMLElement>("#cn-ribbons")!;
  const menu = document.querySelector<HTMLDetailsElement>("#cn-page-menu")!;
  const add = menu.querySelector("button")!;
  const summary = menu.querySelector("summary")!;
  const marked = ribbons.some(r => samePage(r, current));
  add.textContent = marked ? rubans.pageDejaMarquee : rubans.marquerCettePage;
  add.disabled = marked || ribbons.length === 3;
  add.onclick = () => change(current, false);
  nav.hidden = !ribbons.length;
  const collections = ribbons.some(r => r.vue === "collections") ? core.collections() : [];
  const list = menu.querySelector("ul")!;
  const rows = ribbons.map(r => {
    const collection = r.vue === "collections" ? collections.find(c => c.id === r.collection) : null;
    const missing = r.vue === "collections" && r.collection !== "cle" && !collection;
    const label = r.vue === "collections" ? collection?.name ?? (missing ? rubans.collectionSupprimee : commun.cle)
      : new Intl.DateTimeFormat("fr-FR", r.vue === "year" ? { year: "numeric" } : r.vue === "month" ? { year: "numeric", month: "long" }
        : { dateStyle: "long" }).format(parseDay(r.jour));
    const name = r.vue === "week" ? revue.semaineDu(label) : label;
    return { r, name, missing, active: samePage(r, current) };
  });
  const signature = JSON.stringify(rows);
  if (nav.dataset.rows === signature) return;
  nav.dataset.rows = signature;
  list.replaceChildren();
  // Garder les boutons existants conserve le focus et évite de rejouer la chute au moindre rendu.
  const old = new Map([...nav.querySelectorAll("button")].map(b => [b.dataset.color, b]));
  for (const { r, name, missing, active } of rows) {
    const n = ribbonColors.indexOf(r.couleur) + 1;
    const b = old.get(r.couleur) ?? el("button", "cn-ribbon", String(n));
    old.delete(r.couleur);
    b.type = "button";
    b.dataset.color = r.couleur;
    const ink = accents(THEMES.find(t => t.id === r.couleur)!, papers.kraft.color);
    b.style.setProperty("--ribbon-light", ink.light);
    b.style.setProperty("--ribbon-dark", ink.dark);
    b.title = rubans.ruban(n, name);
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-current", active ? "page" : "false");
    b.disabled = missing;
    b.onclick = () => { menu.open = false; visit(r); };
    if (!b.parentElement) nav.append(b);
    const row = el("li");
    const remove = el("button", "cn-link", commun.retirer);
    remove.type = "button";
    remove.setAttribute("aria-label", rubans.retirerRuban(n, name));
    remove.onclick = () => { change(r, true); summary.focus(); };
    row.append(el("span", "", b.title), remove);
    list.append(row);
  }
  for (const b of old.values()) b.remove();
}
