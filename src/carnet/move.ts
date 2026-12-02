/**
 * Carnet — « Déplacer vers… » (roadmap P4a) : la migration sans glisser-déposer.
 *
 * Un menu ancré au bouton › de la ligne : aujourd'hui, demain, lundi prochain, la page du mois
 * suivant, une collection, ou un jour choisi et confirmé au calendrier natif.
 */
import { commun, deplacement } from "./textes.ts";
import type { Collection, Place } from "./core.ts";
import { el } from "./dom.ts";
import { addDays, parseDay, weekStart, type Day } from "./model.ts";

export type MoveChoice = { label: string; place: Place; hint?: string };

const fDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const fMonth = new Intl.DateTimeFormat("fr-FR", { month: "long" });

/** Les destinations proposées pour une entrée qui est en `from` (jour, mois ou collection). */
export function moveChoices(from: Place, now: Day, cols: Collection[]): MoveChoice[] {
  const out: MoveChoice[] = [];
  const day = (d: Day, label: string) => out.push({ label, hint: fDay.format(parseDay(d)), place: { scope: "day", day: d } });
  if (!(from.scope === "day" && from.day === now)) day(now, commun.aujourdhui);
  const tomorrow = addDays(from.scope === "day" && from.day && from.day > now ? from.day : now, 1);
  day(tomorrow, from.scope === "day" && from.day && from.day > now ? deplacement.leLendemain : deplacement.demain);
  const nextMonday = addDays(weekStart(now), 7);
  if (nextMonday !== tomorrow) day(nextMonday, deplacement.lundiProchain);
  const [y, m] = now.split("-").map(Number);
  const nm = new Date(y!, m!, 1);
  const month = `${nm.getFullYear()}-${String(nm.getMonth() + 1).padStart(2, "0")}`;
  if (from.scope !== `month:${month}`) out.push({ label: deplacement.moisProchain, hint: deplacement.pageDuMois(fMonth.format(nm)), place: { scope: `month:${month}`, day: null } });
  for (const c of cols.slice(0, 6)) {
    if (from.scope !== `collection:${c.id}`) out.push({ label: c.name, hint: deplacement.collection, place: { scope: `collection:${c.id}`, day: null } });
  }
  return out;
}

let open: { close: () => void } | null = null;
type PickMove = (place: Place, pointer: boolean) => void;

function chooseDay(anchor: HTMLElement, pick: PickMove) {
  const dialog = el("dialog", "cn-move-dialog");
  dialog.dataset.glIgnore = "";
  dialog.setAttribute("aria-labelledby", "cn-move-day-title");
  const title = el("h2", "", deplacement.choisirUnJour);
  title.id = "cn-move-day-title";
  const form = el("form");
  const label = el("label", "", deplacement.jourDeDestination);
  const date = el("input");
  date.type = "date";
  date.required = true;
  date.autofocus = true;
  label.append(date);
  const actions = el("footer");
  const cancel = el("button", "cn-btn", commun.annuler);
  cancel.type = "button";
  cancel.onclick = () => dialog.close();
  const move = el("button", "cn-btn", deplacement.deplacer);
  move.type = "submit";
  let pointer = false;
  move.onclick = ev => { pointer = ev.detail > 0; };
  actions.append(cancel, move);
  form.append(label, actions);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    dialog.close();
    pick({ scope: "day", day: date.value }, pointer);
  };
  dialog.onclose = () => {
    dialog.remove();
    if (anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  dialog.append(title, form);
  document.body.append(dialog);
  dialog.showModal();
}

/** Ouvre le menu sous `anchor` ; `pick` reçoit la place choisie. */
export function openMoveMenu(anchor: HTMLElement, choices: MoveChoice[], pick: PickMove) {
  open?.close();
  const menu = document.createElement("div");
  menu.className = "cn-move";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", deplacement.deplacerVers);
  menu.dataset.glIgnore = "";
  const items: HTMLElement[] = [];
  const add = (label: string, hint: string | undefined, run: (event: MouseEvent) => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cn-move-item";
    b.setAttribute("role", "menuitem");
    b.tabIndex = -1;
    b.append(document.createTextNode(label));
    if (hint) {
      const h = document.createElement("span");
      h.className = "cn-move-hint";
      h.textContent = hint;
      b.append(h);
    }
    b.addEventListener("click", run);
    menu.append(b);
    items.push(b);
    return b;
  };
  for (const c of choices) {
    add(c.label, c.hint, ev => {
      close();
      pick(c.place, ev.detail > 0);
    });
  }
  const pickDay = add(deplacement.choisirDate, undefined, () => {
    close();
    chooseDay(anchor, pick);
  });
  pickDay.setAttribute("aria-haspopup", "dialog");

  const r = anchor.getBoundingClientRect();
  document.body.append(menu);
  const w = menu.offsetWidth;
  const h = menu.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w));
  const below = r.bottom + 4 + h < innerHeight;
  menu.style.left = `${left + scrollX}px`;
  menu.style.top = `${(below ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + scrollY}px`;

  const focusAt = (i: number) => items[(i + items.length) % items.length]?.focus();
  const onKey = (ev: KeyboardEvent) => {
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (ev.key === "Escape") {
      ev.preventDefault();
      close();
      anchor.focus();
    } else if (ev.key === "ArrowDown") {
      ev.preventDefault();
      focusAt(i + 1);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      focusAt(i - 1);
    } else if (ev.key === "Home" || ev.key === "End") {
      ev.preventDefault();
      focusAt(ev.key === "Home" ? 0 : items.length - 1);
    } else if (ev.key === "Tab") {
      close();
    }
  };
  const onDown = (ev: PointerEvent) => {
    if (!menu.contains(ev.target as Node) && ev.target !== anchor) close();
  };
  function close() {
    menu.remove();
    removeEventListener("keydown", onKey, true);
    removeEventListener("pointerdown", onDown, true);
    anchor.setAttribute("aria-expanded", "false");
    open = null;
  }
  addEventListener("keydown", onKey, true);
  addEventListener("pointerdown", onDown, true);
  anchor.setAttribute("aria-expanded", "true");
  open = { close };
  focusAt(0);
}
