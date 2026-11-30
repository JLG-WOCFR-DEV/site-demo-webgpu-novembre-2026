import {
  createLasso,
  createTreeReorder,
  createListbox,
  type LassoDraft,
  type TreeReorderDraft,
  type TreePlace,
} from "@ui-sdk/core";
import { blocs } from "./textes.ts";

// La version épinglée du SDK exporte le type Store à la racine. Son constructeur
// sans composant vit dans le noyau. Les trois comportements partagent ce seul point d’entrée.
import { createStore } from "../../node_modules/@ui-sdk/core/dist/foundation/kernel/store.js";

export function commandList() {
  const store = createStore({ highlighted: null as string | null }, []);
  const list = createListbox({ id: "cn-slash", store }, { key: "highlighted", focus: "virtual" });
  return { get: store.get, list };
}

export function blockGestures(
  surface: HTMLElement,
  rows: HTMLElement[],
  drop: (id: string, place: TreePlace) => boolean,
) {
  const byId = new Map(rows.map((row) => [row.dataset.id!, row]));
  const store = createStore(
    {
      rows: rows.map((r) => ({ key: r.dataset.id!, depth: Number(r.dataset.depth ?? 0) })),
      draft: null as TreeReorderDraft | null,
      rectangle: null as LassoDraft | null,
    },
    [],
  );
  const cleanups: (() => void)[] = [];
  const parts = rows.map((el) => ({
    slot: "row",
    key: el.dataset.id!,
    id: "cn-block-gesture",
    el,
    api: {},
    store,
    props: {},
  }));
  const context = {
    store,
    onDestroy: (fn: () => void) => {
      cleanups.push(fn);
    },
    parts: () => parts,
  };
  const lasso = createLasso(context, {
    slot: "row",
    draft: "rectangle",
    selected: () => rows.filter((r) => r.classList.contains("is-block-selected")).map((r) => r.dataset.id!),
    set: (ids) => {
      const keys = new Set(ids);
      for (const [id, r] of byId) r.classList.toggle("is-block-selected", keys.has(id));
      return true;
    },
    message: blocs.selectionCount,
  });
  const tree = createTreeReorder(context, {
    key: "rows",
    draft: "draft",
    preview: true,
    label: (id) => byId.get(id)?.querySelector(".cn-text")?.textContent ?? id,
    message: (m) => blocs.treeMessage(m.label, m.level, m.position, m.total),
    set: (_rows, p) => drop(p.key, p),
  });
  for (const [id, row] of byId) cleanups.push(tree.bind(row, id));
  const rectangle = document.createElement("span");
  rectangle.className = "cn-block-lasso";
  rectangle.style.display = "none";
  surface.append(rectangle);
  function update() {
    const s = store.get();
    rectangle.style.cssText = lasso.style(s);
    for (const r of rows) r.classList.remove("cn-drop-before", "cn-drop-inside");
    if (s.draft) {
      const draft = tree.rows(s);
      const last = draft.map((r) => s.draft!.keys.includes(r.key)).lastIndexOf(true);
      const after = draft[last + 1];
      if (after) byId.get(after.key)?.classList.add("cn-drop-before");
    }
  }
  cleanups.push(store.subscribe(update));
  return {
    api: { lasso, tree },
    destroy() {
      for (const fn of cleanups) fn();
      rectangle.remove();
      for (const r of rows) r.classList.remove("cn-drop-before", "cn-drop-inside");
    },
  };
}
