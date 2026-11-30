import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";
import "./manuel.css";
import { el } from "./dom.ts";
import { manuel } from "./textes.ts";

const components = document.querySelector<HTMLElement>("#manuel-composants")!;
const index = el("ul");
document.querySelector("#manuel-index")!.append(index);
for (const [id, title, ...notes] of manuel.components) {
  const link = el("a", "", title);
  link.href = `#${id}`;
  const listItem = el("li");
  listItem.append(link);
  index.append(listItem);
  const article = el("article", "manual-component");
  article.id = id;
  const demo = el("div", "manual-demo");
  demo.innerHTML = notes[5];
  const guide = el("dl", "manual-guide");
  manuel.guide.forEach((label, i) => {
    const row = el("div");
    row.append(el("dt", "", label), el("dd", "", notes[i]));
    guide.append(row);
  });
  const status = el("p", "manual-status");
  status.setAttribute("role", "status");
  article.append(el("h3", "", title), demo, guide, status);
  components.append(article);
}

document.querySelector("#manuel-theme")!.addEventListener("change", ev => {
  if (!(ev.target instanceof HTMLInputElement)) return;
  const root = document.documentElement;
  if (ev.target.value === "auto") delete root.dataset.theme;
  else root.dataset.theme = ev.target.value;
});

function activateTab(tab: HTMLButtonElement) {
  for (const item of tab.parentElement!.querySelectorAll<HTMLButtonElement>('[role="tab"]')) {
    item.setAttribute("aria-selected", String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
    document.getElementById(item.getAttribute("aria-controls")!)!.hidden = item !== tab;
  }
}

components.addEventListener("click", ev => {
  const button = (ev.target as Element).closest<HTMLButtonElement>("button");
  if (!button) return;
  const article = button.closest(".manual-component")!;
  const pressed = button.getAttribute("aria-pressed") === "true";
  const status = article.querySelector(".manual-status")!;
  if (button.hasAttribute("data-toggle")) button.setAttribute("aria-pressed", String(!pressed));
  if (button.hasAttribute("data-bullet")) {
    button.setAttribute("aria-pressed", String(!pressed));
    button.textContent = pressed ? "•" : "×";
  }
  if (button.parentElement!.hasAttribute("data-pick")) {
    for (const item of button.parentElement!.querySelectorAll("button")) item.setAttribute("aria-pressed", String(item === button));
  }
  if (button.dataset.dialog) (document.getElementById(button.dataset.dialog) as HTMLDialogElement).showModal();
  if (button.getAttribute("role") === "tab") activateTab(button);
  if (button.hasAttribute("data-action")) status.textContent = manuel.done;
  if (button.hasAttribute("data-remove")) {
    const toast = article.querySelector<HTMLElement>(".manual-toast")!;
    toast.hidden = false;
    toast.querySelector("[role=status]")!.textContent = manuel.removed;
  }
  if (button.hasAttribute("data-undo")) {
    button.closest<HTMLElement>(".manual-toast")!.hidden = true;
    status.textContent = manuel.restored;
    article.querySelector<HTMLElement>("[data-remove]")!.focus();
  }
});

components.addEventListener("keydown", ev => {
  const target = ev.target as HTMLElement;
  const details = target.closest<HTMLDetailsElement>("[data-menu]");
  if (details?.open && ev.key === "Escape") {
    details.open = false;
    details.querySelector("summary")!.focus();
  }
  const tab = target.closest<HTMLButtonElement>('[role="tab"]');
  if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) return;
  const tabs = [...tab.parentElement!.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const i = tabs.indexOf(tab);
  const next = ev.key === "Home" ? 0 : ev.key === "End" ? tabs.length - 1
    : (i + (ev.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  ev.preventDefault();
  activateTab(tabs[next]!);
  tabs[next]!.focus();
});

components.addEventListener("submit", ev => {
  const form = ev.target as HTMLFormElement;
  if (!form.hasAttribute("data-errors")) return;
  ev.preventDefault();
  const field = form.querySelector("input")!;
  const summary = form.querySelector<HTMLElement>(".manual-errors")!;
  const message = form.querySelector<HTMLElement>(".manual-field-error")!;
  const invalid = !field.value.trim();
  summary.hidden = message.hidden = !invalid;
  field.setAttribute("aria-invalid", String(invalid));
  if (invalid) {
    message.textContent = manuel.error;
    field.setAttribute("aria-describedby", message.id);
    summary.focus();
  } else {
    field.removeAttribute("aria-describedby");
    form.closest(".manual-component")!.querySelector(".manual-status")!.textContent = manuel.saved;
  }
});
