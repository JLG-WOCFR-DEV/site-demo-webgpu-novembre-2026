import { createTreeCollection } from "@ui-sdk/core";
import type { Collection, Core } from "./core.ts";
import { el } from "./dom.ts";
import { pageNav as words } from "./textes.ts";
import { THEMES } from "./themes.ts";

function button(label: string, run: () => void) {
  const node = el("button", "cn-link", label);
  node.type = "button";
  node.onclick = run;
  return node;
}

export function pageTree(
  core: () => Core,
  write: (fn: () => void) => void,
  visit: (id: string) => void,
  create: (parent: string | null) => void,
) {
  const panel = document.querySelector<HTMLElement>("#cn-pages")!;
  const tree = panel.querySelector<HTMLElement>('[role="tree"]')!;
  const empty = el("p", "cn-empty", words.vide);
  tree.after(empty);
  const toggle = document.querySelector<HTMLButtonElement>("#cn-pages-toggle")!;
  const folded = new Set<string>();
  let current: string | null = null;
  let treeStamp = "";
  function close(refocus = true) {
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (refocus) (toggle.offsetWidth ? toggle : document.querySelector<HTMLElement>("#cn-more-open"))?.focus();
  }
  toggle.onclick = () => {
    if (!panel.hidden) return close();
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    refresh(current);
    (tree.querySelector<HTMLElement>('[tabindex="0"]') ?? panel.querySelector("button"))?.focus();
  };
  panel.querySelector<HTMLButtonElement>("#cn-pages-close")!.onclick = () => close();
  panel.querySelector<HTMLButtonElement>("#cn-new-page")!.onclick = () => {
    close(false);
    create(null);
  };
  panel.onkeydown = (ev) => {
    if (ev.key === "Escape") close();
  };

  function refresh(id: string | null) {
    const previous = current;
    current = id;
    if (panel.hidden) return;
    const rows = core().collections();
    const model = createTreeCollection(rows.map((p) => ({ key: p.id, parent: p.parent ?? null })));
    if (id && previous !== id) model.ancestors(id).forEach((key) => folded.delete(key));
    const visible = model.visible(rows.filter((p) => !folded.has(p.id)).map((p) => p.id));
    const stamp = JSON.stringify([id, visible, rows.map((p) => [p.id, p.parent, p.name, p.icon])]);
    if (stamp === treeStamp) return;
    treeStamp = stamp;
    const prior =
      document.activeElement instanceof HTMLElement && tree.contains(document.activeElement)
        ? document.activeElement.dataset.page
        : null;
    const focus = (key?: string | null) => {
      if (key) tree.querySelector<HTMLElement>(`[data-page="${CSS.escape(key)}"]`)?.focus();
    };
    const byId = new Map(rows.map((p) => [p.id, p]));
    tree.replaceChildren();
    empty.hidden = !!visible.length;
    for (const key of visible) {
      const p = byId.get(key)!;
      const branch = model.isBranch(key);
      const node = el("button", "cn-tree-row");
      node.type = "button";
      node.dataset.page = key;
      node.draggable = true;
      node.setAttribute("role", "treeitem");
      node.setAttribute("aria-level", String(model.level(key)));
      node.setAttribute("aria-posinset", String(model.position(key).index));
      node.setAttribute("aria-setsize", String(model.position(key).size));
      node.setAttribute("aria-selected", String(current === key));
      if (branch) node.setAttribute("aria-expanded", String(!folded.has(key)));
      node.tabIndex =
        key === (prior && visible.includes(prior) ? prior : id && visible.includes(id) ? id : visible[0]) ? 0 : -1;
      node.style.paddingInlineStart = `${0.25 + (model.level(key) - 1) * 0.85}rem`;
      const caret = el("span", "cn-tree-caret", branch ? (folded.has(key) ? "▸" : "▾") : "·");
      caret.ariaHidden = "true";
      node.append(caret, [p.icon, p.name].filter(Boolean).join(" "));
      function expand(open: boolean) {
        if (open) folded.delete(key);
        else folded.add(key);
        treeStamp = "";
        refresh(current);
        focus(key);
      }
      node.onclick = (ev) => {
        if (ev.target === caret && branch) return expand(folded.has(key));
        if (matchMedia("(max-width: 760px)").matches) close(false);
        visit(key);
      };
      node.onfocus = () => {
        tree.querySelector<HTMLElement>('[tabindex="0"]')?.setAttribute("tabindex", "-1");
        node.tabIndex = 0;
      };
      node.onkeydown = (ev) => {
        const i = visible.indexOf(key);
        switch (ev.key) {
          case "ArrowDown":
            focus(visible[i + 1]);
            break;
          case "ArrowUp":
            focus(visible[i - 1]);
            break;
          case "Home":
            focus(visible[0]);
            break;
          case "End":
            focus(visible.at(-1));
            break;
          case "ArrowRight":
            if (branch && folded.has(key)) expand(true);
            else focus(model.children(key)[0]);
            break;
          case "ArrowLeft":
            if (branch && !folded.has(key)) expand(false);
            else focus(model.parent(key));
            break;
          default:
            return;
        }
        ev.preventDefault();
      };
      node.ondragstart = (ev) => ev.dataTransfer?.setData("application/x-carnet-page", key);
      node.ondragover = (ev) => {
        if (ev.dataTransfer?.types.includes("application/x-carnet-page")) ev.preventDefault();
      };
      node.ondrop = (ev) => {
        const moved = ev.dataTransfer?.getData("application/x-carnet-page");
        if (!moved || !byId.has(moved) || moved === key || model.ancestors(key).includes(moved)) return;
        ev.preventDefault();
        const before = ev.clientY - node.getBoundingClientRect().top < node.offsetHeight / 3;
        folded.delete(key);
        write(() => core().movePage(moved, before ? (p.parent ?? null) : key, before ? key : null));
      };
      tree.append(node);
    }
    if (prior) focus(prior);
  }
  return refresh;
}

/** Conserver le formulaire pendant la saisie ailleurs sur la page. */
export function pageDetails(
  host: HTMLElement,
  page: Collection,
  rows: Collection[],
  core: Core,
  write: (fn: () => void) => void,
  create: (id: string) => void,
) {
  let details = host.querySelector<HTMLDetailsElement>(".cn-page-details");
  const stamp = JSON.stringify([page, rows.map((p) => [p.id, p.parent, p.name])], (key, value) =>
    key === "count" || key === "open" ? undefined : value,
  );
  if (details?.dataset.stamp === stamp) return;
  const opened = details?.open && details.dataset.page === page.id;
  details?.remove();
  details = el("details", "cn-page-details");
  details.open = !!opened;
  details.dataset.stamp = stamp;
  details.dataset.page = page.id;
  const intro = host.querySelector(".cn-page-intent") ?? el("p", "cn-page-intent");
  intro.textContent = page.intention ?? "";
  (intro as HTMLElement).hidden = !intro.textContent;
  host.append(intro, details);
  details.append(el("summary", "", words.details));
  const form = el("form", "cn-page-fields");
  const icon = el("input");
  icon.value = page.icon ?? "";
  icon.maxLength = 12;
  const intention = el("textarea");
  intention.value = page.intention ?? "";
  intention.maxLength = 500;
  const cover = el("select");
  cover.add(new Option(words.auto, ""));
  THEMES.forEach((t) => cover.add(new Option(t.name, String(t.month))));
  cover.value = page.cover ? String(page.cover) : "";
  const parent = el("select");
  parent.add(new Option(words.racine, ""));
  const tree = createTreeCollection(rows.map((p) => ({ key: p.id, parent: p.parent ?? null })));
  const excluded = new Set([page.id, ...tree.descendants(page.id)]);
  rows.filter((p) => !excluded.has(p.id)).forEach((p) => parent.add(new Option(p.name, p.id)));
  parent.value = page.parent ?? "";
  for (const [label, control] of [
    [words.icone, icon],
    [words.intention, intention],
    [words.motif, cover],
    [words.parent, parent],
  ] as const) {
    const field = el("label", "", label);
    control.ariaLabel = label;
    field.append(control);
    form.append(field);
  }
  const save = el("button", "cn-btn", words.enregistrer);
  form.append(save);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    write(() => {
      if (parent.value !== (page.parent ?? "")) core.movePage(page.id, parent.value || null, null);
      for (const [key, value] of [
        ["icon", icon.value],
        ["cover", cover.value],
        ["intention", intention.value],
      ] as const)
        if (String(page[key] ?? "") !== value) core.setPageDetail(page.id, key, value);
    });
  };
  const siblings = tree.children(page.parent ?? null);
  const at = siblings.indexOf(page.id);
  const reorder = (before: string | null) => write(() => core.movePage(page.id, page.parent ?? null, before));
  const up = button(words.haut, () => reorder(siblings[at - 1]!));
  const down = button(words.bas, () => reorder(siblings[at + 2] ?? null));
  up.disabled = at < 1;
  down.disabled = at >= siblings.length - 1;
  details.append(
    form,
    up,
    down,
    button(words.enfant, () => create(page.id)),
  );
}
