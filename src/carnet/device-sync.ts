import { loadVault } from "./vault-ui.ts";
import type { Manifest } from "./backup.ts";
import type { Store } from "./store.ts";
import { appareils } from "./textes.ts";

const storageKey = "carnet.sync.v1";
const generation = "0000000000000001";
export const hex = (b: Uint8Array) =>
  Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
const bytes = (s: string) => {
  if (!/^(?:[0-9a-f]{2})+$/.test(s)) throw Error("Code incorrect.");
  return Uint8Array.from(s.match(/../g)!, (n) => parseInt(n, 16));
};
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const digest = async (s: string) =>
  hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(s))));
type Link = {
  id: string;
  root: string;
  stream: string;
  seen: Record<string, string>;
  fingerprint: string;
};
function current(): Link | null {
  return JSON.parse(localStorage.getItem(storageKey) || "null");
}
function save(state: Link) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}
export const linkedId = () => current()?.id;
const lock = <T>(fn: () => Promise<T>) =>
  navigator.locks.request("carnet:sync", fn);
async function request(
  id: string,
  path: string,
  token?: string,
  method = "GET",
  body?: Uint8Array | string,
  allowedStatus?: number,
) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error("Code du carnet incorrect.");
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (method === "PUT") headers["If-None-Match"] = "*";
  const r = await fetch(
    "/sync/" + id + (path.startsWith("?") ? path : path ? "/" + path : ""),
    {
      method,
      headers,
      body: typeof body === "string" ? body : body?.slice().buffer,
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!r.ok && r.status !== allowedStatus)
    throw Error(
      r.status === 403
        ? "Accès au relais refusé."
        : "Relais indisponible (" + r.status + ").",
    );
  return r;
}
export async function createDevice(
  provision: string,
  phrase: string,
  confirm: (sheet: string) => boolean,
) {
  return lock(async () => {
    if (current()) throw Error("Cet appareil est déjà relié.");
    const v = await loadVault(),
      nb = random(16),
      id = hex(nb);
    const key = JSON.parse(v.createLink(nb, phrase, random(256)));
    if (!confirm(id + "\n" + key.recovery)) return false;
    const token = v.dataToken(nb, bytes(key.root));
    await request(
      id,
      "",
      provision,
      "POST",
      JSON.stringify({
        data: await digest(token),
        box: await digest(key.boxToken),
        admin: await digest(key.admin),
        params: key.params,
        keybox: key.box,
      }),
    );
    save({
      id,
      root: key.root,
      stream: hex(random(16)),
      seen: {},
      fingerprint: "",
    });
    return true;
  });
}
export async function joinDevice(id: string, secret: string, recover: boolean) {
  return lock(async () => {
    if (current()) throw Error("Cet appareil est déjà relié.");
    const v = await loadVault(),
      nb = bytes(id);
    const token = recover
      ? v.recoveryToken(nb, secret)
      : v.joinToken(
          new Uint8Array(
            await (await request(id, "keyparams/" + generation)).arrayBuffer(),
          ),
          secret,
        );
    const box = new Uint8Array(
      await (await request(id, "keybox/" + generation, token)).arrayBuffer(),
    );
    const root = v.unlockLink(nb, box, secret, recover);
    save({
      id,
      root: hex(root),
      stream: hex(random(16)),
      seen: {},
      fingerprint: "",
    });
  });
}
export const disconnect = () =>
  lock(async () => localStorage.removeItem(storageKey));
async function list(id: string, prefix: string, token: string) {
  const names: string[] = [];
  for (;;) {
    const params = new URLSearchParams({ prefix, after: names.at(-1) || "" });
    const page = await (await request(id, "?" + params, token)).json();
    if (!Array.isArray(page) || page.length > 256)
      throw Error("Réponse du relais invalide.");
    for (const n of page) {
      if (
        typeof n !== "string" ||
        !new RegExp(
          ["archive/", "log/", "meta/", "media/"].includes(prefix) ? "^[a-f0-9]{32}$" : "^[a-f0-9]{16}$",
        ).test(n) ||
        n <= (names.at(-1) || "")
      )
        throw Error("Liste du relais invalide.");
      names.push(n);
    }
    if (page.length < 256) return names;
  }
}
export async function exchangeJournal(store: Store, onMedia?: (sha: string) => void) {
  return lock(async () => {
    const config = current();
    if (!config) return 0;
    const { runJournal } = await import("./journal-sync.ts");
    const v = await loadVault();
    const nb = bytes(config.id), root = bytes(config.root);
    const token = v.dataToken(nb, root);
    return runJournal(store, {
      list: prefix => list(config.id, prefix, token),
      get: async path => {
        const reply = await request(config.id, path, token, "GET", undefined, 404);
        return reply.status === 404 ? null : new Uint8Array(await reply.arrayBuffer());
      },
      put: async (path, body) => {
        const reply = await request(config.id, path, token, "PUT", body, 412);
        if (reply.status === 201) return null;
        if (reply.status !== 412) throw Error(appareils.journalReponse);
        return new Uint8Array(await reply.arrayBuffer());
      },
    }, state => new v.Journal(nb, root, state, random(32)), onMedia);
  });
}
type Capture = () => Promise<{ bytes: Uint8Array; manifest: Manifest }>;
const fingerprint = (m: Manifest) =>
  JSON.stringify(
    Object.entries(m.files)
      .map(([k, v]) => [k, v.sha256])
      .sort(),
  );
// Chaque onglet doit avoir fusionné lui-même une tête avant de pouvoir la remplacer.
const appliedHere = new Map<string, string>();
export async function exchange(
  capture: Capture,
  merge: (b: Uint8Array) => Promise<void>,
) {
  return lock(async () => {
    const s = current();
    if (!s) return 0;
    const v = await loadVault(),
      nb = bytes(s.id),
      root = bytes(s.root),
      token = v.dataToken(nb, root);
    const streams = await list(s.id, "archive/", token);
    let received = 0;
    for (const stream of Object.keys(s.seen))
      if (!streams.includes(stream))
        throw Error("Un appareil manque sur le relais.");
    for (const stream of streams) {
      const prefix = "archive/" + stream + "/";
      const head = (await list(s.id, prefix, token)).at(-1);
      const known = s.seen[stream];
      if (known && (!head || head < known))
        throw Error("Version distante antérieure à celle déjà reçue.");
      if (!head || (head === known && appliedHere.get(s.id + stream) === head))
        continue;
      const path = prefix + head;
      const env = new Uint8Array(
        await (await request(s.id, path, token)).arrayBuffer(),
      );
      await merge(v.syncArchive(nb, root, path, env, new Uint8Array(), false));
      s.seen[stream] = head;
      appliedHere.set(s.id + stream, head);
      if (stream === s.stream && head !== known) s.stream = hex(random(16));
      save(s);
      if (head !== known) received++;
    }
    const snap = await capture(),
      fp = fingerprint(snap.manifest);
    if (fp !== s.fingerprint) {
      const next = (BigInt("0x" + (s.seen[s.stream] || "0")) + 1n)
        .toString(16)
        .padStart(16, "0");
      const path = "archive/" + s.stream + "/" + next;
      await request(
        s.id,
        path,
        token,
        "PUT",
        v.syncArchive(nb, root, path, snap.bytes, random(24), true),
      );
      s.seen[s.stream] = next;
      appliedHere.set(s.id + s.stream, next);
      s.fingerprint = fp;
      save(s);
    }
    return received;
  });
}
export async function sharePage(title: string, lines: string[], art = "") {
  const s = current();
  if (!s) throw Error("Relie d’abord ce carnet.");
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt"],
  );
  const iv = random(12),
    path = "share/" + hex(random(16));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify({ title, lines, art })),
    ),
  );
  const content = new Uint8Array(12 + cipher.length);
  content.set(iv);
  content.set(cipher, 12);
  await request(
    s.id,
    path,
    (await loadVault()).dataToken(bytes(s.id), bytes(s.root)),
    "PUT",
    content,
  );
  const url = new URL("carnet/lecture.html", location.href);
  url.hash = [
    s.id,
    path.slice(6),
    hex(new Uint8Array(await crypto.subtle.exportKey("raw", key))),
  ].join(".");
  return url.href;
}
