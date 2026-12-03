import type { Collection, Core, TextSpan } from "./core.ts";

const sourceKey = (id: string) => `import-source:${id.toLowerCase()}:`;
const parentKey = (id: string) => `import-parent:${id.toLowerCase()}`;
const linkPrefix = "import-links:";
const linkKey = (id: string) => linkPrefix + id.toLowerCase();
const documents = /\.(?:md|markdown|csv|html?)$/i;
const fileKey = (path: string) => "file:" + path.replace(documents, extension => extension.toLowerCase());
const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
export const documentTitle = (path: string) => path.split("/").at(-1)!
  .replace(documents, "").replace(/ [0-9a-f]{32}$/i, "");

function localPath(base: string, ref: string) {
  const parts: string[] = [];
  for (const part of `${base}/${ref}`.split("/")) {
    if (part === "..") {
      if (!parts.length) return "";
      parts.pop();
    } else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/").normalize("NFC");
}

function sourcePath(core: Core, id: string) {
  const key = sourceKey(id);
  let path = "";
  for (let i = 0; ; i++) {
    const piece = core.pref(key + i);
    if (!piece) return path;
    path += piece;
  }
}

function savePath(core: Core, id: string, path: string) {
  const key = sourceKey(id);
  // Une valeur de préférence contient au plus 2 000 caractères.
  for (const [i, piece] of [...path.matchAll(/.{1,1900}/gsu)].entries()) core.setPref(key + i, piece[0]!);
}

type Index = Map<string, Set<string>>;
function rememberId(files: Index, key: string, id: string) {
  let ids = files.get(key);
  if (!ids) files.set(key, ids = new Set());
  ids.add(id);
}

/** Une ambiguïté bloque le repli vers un chemin ou un titre moins précis. */
function only(ids: Set<string> | undefined): string | null | undefined {
  if (!ids) return undefined;
  return ids.size === 1 ? ids.values().next().value! : null;
}

export function importLinks(core: Core, existing: Collection[]) {
  const oldPaths: Index = new Map(), newPaths: Index = new Map(), titles: Index = new Map();
  const paths = new Map<string, string>();
  const parents = new Map(existing.map(page => [page.id, page.parent]));
  const added = new Set<string>();
  const waiting = new Set<string>();

  function remember(path: string, id: string, files: Index) {
    paths.set(id, path);
    const key = localPath("", path);
    rememberId(files, fileKey(key), id);
    const stem = key.replace(documents, "");
    rememberId(files, "stem:" + stem, id);
    rememberId(titles, documentTitle(path), id);
  }

  for (const page of existing) {
    const path = sourcePath(core, page.id);
    if (path) remember(path, page.id, oldPaths);
    rememberId(titles, page.name, page.id);
    if (core.pref(parentKey(page.id))) waiting.add(page.id);
  }

  function matchPath(path: string, preferNew: boolean) {
    const fresh = newPaths.get(path), old = oldPaths.get(path);
    if (preferNew || !fresh || !old) return only(fresh ?? old);
    return only(new Set([...fresh, ...old]));
  }

  function target(dir: string, reference: string, wiki: boolean, preferNew: boolean) {
    let ref = reference.trim().split("#", 1)[0]!;
    try { ref = decodeURIComponent(ref); }
    catch { if (!wiki) return; }
    if (!ref || ref.startsWith("//") || /^[a-z][a-z\d+.-]*:/i.test(ref)) return;
    const asKey = documents.test(ref) ? fileKey : (path: string) => "stem:" + path;
    const relative = matchPath(asKey(localPath(ref.startsWith("/") ? "" : dir, ref)), preferNew);
    if (relative !== undefined || !wiki) return relative;
    const rooted = matchPath(asKey(localPath("", ref)), preferNew);
    if (rooted !== undefined || ref.includes("/")) return rooted;
    return only(titles.get(ref.replace(documents, "")));
  }

  function mark(id: string, sourceId: string, text: string, spans: TextSpan[] = [], documentPath?: string) {
    const path = documentPath ?? paths.get(sourceId) ?? sourcePath(core, sourceId);
    if (!path) return 0;
    const dir = dirOf(path), markdown = /\.(?:md|markdown)$/i.test(path);
    let missing = 0;
    for (const m of text.matchAll(/(?<!!)\[\[([^\]|]+)(?:\|[^\]]+)?\]\]|(?<!!)\[[^\]\n]+\]\(([^()\n]+?\.(?:md|markdown|csv|html?)(?:#[^()\n]*)?)\)/gi)) {
      if (!m[1] && !markdown) continue;
      const start = m.index!, len = m[0].length;
      if (spans.some(span => span.start < start + len && span.start + span.len > start &&
          (span.marks.code || span.marks.link || span.marks.date || span.marks.page))) continue;
      const page = target(dir, m[1] ?? m[2]!, Boolean(m[1]), Boolean(documentPath) || added.has(sourceId));
      if (page) core.formatText(id, start, len, "page", page);
      else missing++;
    }
    if (missing || core.pref(linkKey(id))) core.setPref(linkKey(id), missing ? sourceId : null);
    if (missing && documentPath) savePath(core, sourceId, documentPath);
    return missing;
  }

  return {
    add(id: string, path: string) {
      added.add(id);
      remember(path, id, newPaths);
      savePath(core, id, path);
      if (dirOf(path)) waiting.add(id);
    },
    reconnect() {
      if (!newPaths.size) return;
      for (const id of waiting) {
        const path = paths.get(id);
        if (!path) continue;
        const parent = matchPath("stem:" + localPath("", dirOf(path)), added.has(id));
        let ancestor = parent;
        while (ancestor && ancestor !== id) ancestor = parents.get(ancestor);
        if (!parents.get(id) && parent && ancestor !== id) {
          core.movePage(id, parent, null);
          parents.set(id, parent);
        }
        core.setPref(parentKey(id), parents.get(id) ? null : "1");
      }
      for (const [key, sourceId] of core.prefs()) {
        if (!key.startsWith(linkPrefix)) continue;
        const id = key.slice(linkPrefix.length).toUpperCase();
        const entry = core.get(id);
        if (entry && !entry.deletedAt && entry.block !== "code") mark(id, sourceId, entry.text, entry.spans);
      }
    },
    resolveArchivePage(path: string, href: string) {
      return target(dirOf(path), href, false, true);
    },
    mark,
  };
}
