// La sélection est locale à l’appareil. Les décisions et les compteurs viennent du carnet.
import { commun, revue } from "./textes.ts";
import type { Day, MonthReview, ReviewAction } from "./core.ts";
import { parseDay, weekStart } from "./model.ts";

type Hooks = {
  read(): MonthReview;
  decide(id: string, action: ReviewAction, day?: Day): boolean;
  undo(id: string, token: string): boolean;
  remember(id: string): void;
  finish(): Promise<boolean>;
  close(finished: boolean): void;
};

const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const dayName = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

export function showReview(month: string, cursor: string, h: Hooks) {
  const dialog = document.createElement("dialog");
  dialog.className = "cn-review";
  dialog.dataset.glIgnore = "";
  dialog.setAttribute("aria-labelledby", "review-title");
  dialog.innerHTML = `<header><h2 id="review-title"></h2>
    <button class="cn-link" data-close>${revue.fermer}</button></header>
    <p role="status" id="review-count"></p>
    <div class="review-pages">
      <select aria-labelledby="review-count"></select>
      <section class="review-task" aria-labelledby="review-text">
        <h3 id="review-text"></h3>
        <div class="review-actions">
          <button data-action="carry" aria-keyshortcuts="r">${revue.reporterAuMoisSuivant}</button>
          <button data-action="schedule" aria-keyshortcuts="p">${revue.planifier}</button>
          <button data-action="done" aria-keyshortcuts="f">${revue.faite}</button>
          <button data-action="cancel" aria-keyshortcuts="x">${revue.barrer}</button>
        </div>
        <form hidden><label>${revue.jourPrevu} <input type="date" required></label>
          <button>${revue.confirmerLaDate}</button></form>
      </section>
    </div>
    <p class="review-totals"></p>
    <p role="alert"></p>
    <footer><button data-undo></button><button data-finish>${revue.moisRangeOuvrirLeMoisSuivant}</button></footer>`;
  const get = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;
  const select = get<HTMLSelectElement>("select");
  const form = get<HTMLFormElement>("form");
  const date = get<HTMLInputElement>("input");
  const undo = get<HTMLButtonElement>("[data-undo]");
  const finish = get<HTMLButtonElement>("[data-finish]");
  get("h2").textContent = revue.titre(monthName.format(parseDay(month + "-01")));
  let current: MonthReview;
  let selected = cursor;
  let finished = false;
  let sealing = false;
  function selectTask(id: string) {
    if (selected !== id) {
      form.hidden = true;
      date.value = "";
    }
    selected = id;
    select.value = id;
    get("h3").textContent = current.tasks.find(t => t.id === id)?.text ?? "";
    h.remember(id);
  }
  function refresh() {
    current = h.read();
    const groups = new Map<string, HTMLOptGroupElement>();
    for (const t of current.tasks) {
      const { scope, day } = t.place;
      const monday = scope.startsWith("week:") ? scope.slice(5) : day ? weekStart(day) : "";
      let group = groups.get(monday);
      if (!group) {
        group = document.createElement("optgroup");
        group.label = monday ? revue.semaineDu(dayName.format(parseDay(monday))) : commun.pageDuMois;
        groups.set(monday, group);
      }
      group.append(new Option(t.text, t.id));
    }
    const index = Math.max(0, select.selectedIndex);
    select.replaceChildren(...[...groups.keys()].sort().map(key => groups.get(key)!));
    const count = current.tasks.length;
    get("#review-count").textContent = count ? revue.tachesATraiter(count) : revue.moisRangeAucuneTacheATraiter;
    get(".review-pages").hidden = count === 0;
    const totals = [revue.reportees(current.carried), revue.planifiees(current.scheduled), revue.faites(current.done), revue.barrees(current.cancelled)];
    get(".review-totals").replaceChildren(...totals.map(text => {
      const item = document.createElement("span");
      item.textContent = text;
      return item;
    }));
    undo.hidden = !current.undo;
    undo.textContent = current.undo ? revue.annulerDecision(current.undo.text) : "";
    finish.hidden = count > 0;
    get("footer").hidden = undo.hidden && finish.hidden;
    selectTask(current.tasks.some(t => t.id === selected) ? selected : select.options[Math.min(index, count - 1)]?.value ?? "");
  }
  function decide(action: ReviewAction, target?: Day) {
    if (!selected) return;
    if (action === "schedule" && !target) {
      form.hidden = false;
      date.focus();
      return;
    }
    get('[role="alert"]').textContent = "";
    if (!h.decide(selected, action, target)) {
      refresh();
      get('[role="alert"]').textContent = revue.decisionImpossible;
      return;
    }
    (current.tasks.length ? select : finish).focus();
  }
  select.addEventListener("change", () => selectTask(select.value));
  for (const button of dialog.querySelectorAll<HTMLButtonElement>("[data-action]")) {
    button.addEventListener("click", () => decide(button.dataset.action as ReviewAction));
  }
  form.addEventListener("submit", ev => {
    ev.preventDefault();
    if (form.reportValidity()) decide("schedule", date.value);
  });
  undo.addEventListener("click", () => {
    const r = current.undo;
    if (!r) return;
    if (h.undo(r.id, r.token)) {
      selectTask(r.id);
      select.focus();
      get('[role="alert"]').textContent = "";
    } else {
      refresh();
      get('[role="alert"]').textContent = revue.decisionModifiee;
    }
  });
  const close = get<HTMLButtonElement>("[data-close]");
  close.onclick = () => dialog.close();
  finish.onclick = async () => {
    if (sealing || current.tasks.length) return;
    sealing = finish.disabled = undo.disabled = close.disabled = true;
    const error = get('[role="alert"]');
    error.textContent = "";
    try {
      finished = await h.finish();
      if (finished) dialog.close();
      else refresh();
    } catch (e) {
      console.warn("[carnet] sceau", e);
      error.textContent = revue.sceauImpossible;
    } finally {
      sealing = finish.disabled = undo.disabled = close.disabled = false;
      if (!finished) (finish.hidden ? select : finish).focus();
    }
  };
  dialog.addEventListener("cancel", e => { if (sealing) e.preventDefault(); });
  dialog.addEventListener("close", () => { dialog.remove(); h.close(finished); });
  dialog.addEventListener("keydown", ev => {
    ev.stopPropagation();
    if (sealing || ev.altKey || ev.ctrlKey || ev.metaKey || ev.target === date || !current.tasks.length) return;
    const key = ev.key.toLowerCase();
    const shortcuts: Record<string, ReviewAction> = { r: "carry", p: "schedule", f: "done", x: "cancel" };
    if (Object.hasOwn(shortcuts, key)) {
      ev.preventDefault();
      decide(shortcuts[key]!);
    }
  });
  document.body.append(dialog);
  refresh();
  dialog.showModal();
  (finish.hidden ? select : finish).focus();
  return { refresh };
}
