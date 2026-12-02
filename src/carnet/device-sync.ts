import { loadVault } from "./vault-ui.ts";
import { computeVault } from "./vault-work.ts";
import type { Manifest } from "./backup.ts";
import type { Store } from "./store.ts";
import { appareils } from "./textes.ts";

const storageKey = "carnet.sync.v1";
const firstGeneration = "0000000000000001";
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
  device?: string;
  seen: Record<string, string>;
  fingerprint: string;
  journal?: true;
};
type Rotation = { generation: string; version: number; phase: "pending" | "ready"; snapshot: string | null };
type Vault = Awaited<ReturnType<typeof loadVault>>;

export class JournalUnlockRequired extends Error {
  constructor(readonly pending: boolean) {
    super(pending ? appareils.rotationEnCours : appareils.rotationRouvrirInfo);
    this.name = "JournalUnlockRequired";
  }
}
function current(): Link | null {
  return JSON.parse(localStorage.getItem(storageKey) || "null");
}
function save(state: Link) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}
export const linkedId = () => current()?.id;
export function linkedDevice() {
  const link = current();
  return link && { book: link.id, id: link.device ?? link.stream };
}
export type LinkedDevice = NonNullable<ReturnType<typeof linkedDevice>>;

function matchesDevice(link: Link | null, identity: LinkedDevice): link is Link {
  return link?.id === identity.book && (link.device ?? link.stream) === identity.id;
}

export async function renameLinkedDevice(store: Store, identity: LinkedDevice, name: string) {
  return lock(async () => {
    if (!matchesDevice(current(), identity)) throw Error(appareils.rotationLienModifie);
    store.renameDevice(identity.book, identity.id, name);
    await store.flush();
  });
}
export type RotationAction = "rotate" | "resume" | "reopen";
export type RotationControl = { action: RotationAction; identity: LinkedDevice; generation: string };
const lock = <T>(fn: () => Promise<T>) =>
  navigator.locks.request("carnet:sync", fn);
async function request(
  id: string,
  path: string,
  token?: string,
  method = "GET",
  body?: Uint8Array | string,
  allowedStatuses: readonly number[] = [],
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
  if (!r.ok && !allowedStatuses.includes(r.status))
    throw Error(
      r.status === 403
        ? appareils.relaisRefuse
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
    const nb = random(16), id = hex(nb);
    const key = JSON.parse(await computeVault(["createLink", [nb, phrase, random(256)]]));
    if (!confirm(id + "\n" + key.recovery)) return false;
    const v = await loadVault();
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
async function rotationStatus(id: string): Promise<Rotation> {
  const reply = await request(id, "rotation", undefined, "GET", undefined, [400, 404]);
  if (reply.status === 400 || reply.status === 404) return { generation: firstGeneration, version: 1, phase: "ready", snapshot: null };
  const state = await reply.json() as Partial<Rotation> | null;
  if (!state || typeof state.generation !== "string" || !/^[a-f0-9]{16}$/.test(state.generation)
    || typeof state.version !== "number" || !Number.isInteger(state.version) || state.version < 1 || state.version > 0xffffffff
    || BigInt("0x" + state.generation) < BigInt(state.version)) throw Error(appareils.journalReponse);
  if (state.version === 1 && state.phase === "ready" && state.snapshot === null) return state as Rotation;
  if (state.version > 1 && state.phase === "pending" && state.snapshot === null) return state as Rotation;
  if (state.version > 1 && state.phase === "ready" && typeof state.snapshot === "string"
    && /^[a-f0-9]{32}\/[a-f0-9]{16}$/.test(state.snapshot)) return state as Rotation;
  throw Error(appareils.journalReponse);
}

async function openKeyring(v: Vault, id: string, rotation: Rotation, secret: string, recover: boolean) {
  if (rotation.phase === "pending") throw new JournalUnlockRequired(true);
  const nb = bytes(id);
  let token: string;
  if (recover) token = v.recoveryToken(nb, secret);
  else {
    const params = await request(id, `keyparams/${rotation.generation}`);
    token = await computeVault(["joinToken", [new Uint8Array(await params.arrayBuffer()), secret]]);
  }
  const raw = await request(id, `keybox/${rotation.generation}`, token, "GET", undefined, [403]);
  if (raw.status === 403) throw Error(rotation.version > 1 ? appareils.rotationAutorisation : appareils.relaisRefuse);
  const keybox = new Uint8Array(await raw.arrayBuffer());
  return recover
    ? v.unlockKeyring(nb, keybox, secret, true, rotation.generation, rotation.version)
    : computeVault(["unlockKeyring", [nb, keybox, secret, false, rotation.generation, rotation.version]]);
}

async function installKeyring(store: Store, link: Link, rotation: Rotation, vault: Vault, chain: Uint8Array, joining = false) {
  const previous = await store.rotationKeys(link.id) ?? bytes(link.root);
  const start = chain.length - previous.length;
  if (!sameChain(previous, chain)) throw Error(appareils.rotationAutreCoffre);
  if (!start) {
    if (joining) save({ ...link, journal: true });
    return;
  }
  const { installJournalRotation } = await import("./journal-sync.ts");
  const nb = bytes(link.id), token = vault.dataToken(nb, chain);
  const journal = new vault.Journal(nb, chain, new Uint8Array(), random(32));
  try {
    const path = rotation.snapshot;
    if (!path) throw Error(appareils.journalReponse);
    const read = async (prefix: "meta" | "snap") =>
      new Uint8Array(await (await request(link.id, `${prefix}/${path}`, token)).arrayBuffer());
    const [meta, body] = await Promise.all([read("meta"), read("snap")]);
    const docs = journal.rotationBase(path, meta, body) as [string, Uint8Array][];
    if (joining) save({ ...link, journal: true });
    try { await installJournalRotation(store, link.id, chain, journal, docs); }
    catch (e) {
      if (joining && !(await store.rotationKeys(link.id))) localStorage.removeItem(storageKey);
      throw e;
    }
  } finally { journal.free(); }
}

export async function joinDevice(id: string, secret: string, recover: boolean, store?: Store) {
  return lock(async () => {
    if (current()) throw Error("Cet appareil est déjà relié.");
    const v = await loadVault(), rotation = await rotationStatus(id);
    const chain = await openKeyring(v, id, rotation, secret, recover);
    await joinWithKeyring(id, rotation, v, chain, store);
  });
}

async function joinWithKeyring(id: string, rotation: Rotation, vault: Vault, chain: Uint8Array, store?: Store) {
  const link: Link = {
    id,
    root: hex(chain.slice(-32)),
    stream: hex(random(16)),
    seen: {},
    fingerprint: "",
  };
  if (rotation.version === 1) save(link);
  else {
    if (!store) throw Error(appareils.journalReponse);
    await installKeyring(store, link, rotation, vault, chain, true);
  }
}

type PairingVersion = Pick<Rotation, "generation" | "version">;

export async function pairingRequest(id: string, path: string, token: string, method = "GET", body?: object): Promise<Record<string, unknown> | null> {
  const reply = await request(id, `pair/${path}`, token, method, body && JSON.stringify(body), [400, 403, 404, 409, 429]);
  if (reply.status === 404) throw Error(appareils.appairageExpire);
  if (reply.status === 409) throw Error(appareils.appairageIndisponible);
  if (reply.status === 429) throw Error(appareils.appairageLimite);
  if (!reply.ok) throw Error(appareils.appairageRefuse);
  if (reply.status === 204) return null;
  const parsed: unknown = await reply.json();
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error(appareils.journalReponse);
  return parsed as Record<string, unknown>;
}

export async function pairingOwner(store: Store) {
  const link = current();
  if (!link) throw Error(appareils.relierDabord);
  const status = await rotationStatus(link.id);
  const { chain, token, version } = await session(link, store);
  chain.fill(0);
  if (status.phase !== "ready" || status.version > version) throw new JournalUnlockRequired(status.phase === "pending");
  if (status.version !== version) throw Error(appareils.journalReponse);
  return {
    id: link.id, generation: status.generation, version, token,
    withKeyring: (seal: (chain: Uint8Array) => Promise<string>) => lock(async () => {
      const active = current();
      if (active?.id !== link.id || active.stream !== link.stream) throw Error(appareils.rotationLienModifie);
      const fresh = await store.rotationKeys(link.id) ?? bytes(link.root);
      try {
        if (fresh.length !== version * 32) throw Error(appareils.appairageIndisponible);
        return await seal(fresh);
      } finally { fresh.fill(0); }
    }),
  };
}

export async function joinPairedDevice(id: string, offered: PairingVersion, chain: Uint8Array, store: Store) {
  return lock(async () => {
    if (current()) throw Error(appareils.appairageDejaRelie);
    const rotation = await rotationStatus(id);
    if (rotation.phase !== "ready" || rotation.generation !== offered.generation || rotation.version !== offered.version
      || chain.length !== rotation.version * 32) throw Error(appareils.appairageIndisponible);
    const vault = await loadVault();
    // Vérifie aussi le jeton du trousseau avant de marquer le carnet lié, y compris en v1.
    const token = vault.dataToken(bytes(id), chain);
    await request(id, "?prefix=log%2F", token);
    await joinWithKeyring(id, rotation, vault, chain, store);
  });
}

export async function reopenDevice(store: Store, control: RotationControl, secret: string, recover: boolean) {
  return lock(async () => {
    const link = current();
    if (!matchesDevice(link, control.identity)) throw Error(appareils.rotationLienModifie);
    const rotation = await rotationStatus(link.id);
    requireRotationControl(control, "reopen", link, rotation, await localKeyVersion(store, link.id));
    const v = await loadVault();
    const chain = await openKeyring(v, link.id, rotation, secret, recover);
    await installKeyring(store, link, rotation, v, chain);
  });
}
export const disconnect = (store: Store) => lock(async () => {
  await store.clearSync();
  localStorage.removeItem(storageKey);
});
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
async function session(link: Link, store?: Store) {
  const vault = await loadVault();
  const nb = bytes(link.id), root = bytes(link.root);
  const chain = await store?.rotationKeys(link.id) ?? root;
  return { link, vault, nb, root, chain, version: chain.length / 32, token: vault.dataToken(nb, chain) };
}
type Session = Awaited<ReturnType<typeof session>>;
type JournalOptions = { store: Store; preview?: boolean; onMedia?: (sha: string) => void };

/** Donne la main à P6 après avoir importé toutes les archives figées. */
async function prepareJournal(ctx: Session, options: JournalOptions): Promise<number | null> {
  const { link, token, version } = ctx;
  const status = (await request(link.id, "transport", token, "GET", undefined, [400, 403, 404])).status;
  if (status === 403) {
    const rotation = await rotationStatus(link.id);
    if (rotation.version > version) throw new JournalUnlockRequired(rotation.phase === "pending");
    throw Error(appareils.relaisRefuse);
  }
  if (status !== 204) {
    if (status !== 400 && status !== 404) throw Error(appareils.journalReponse);
    if (link.journal || version > 1) throw Error(appareils.journalMigrationAbsente);
    return null;
  }
  if (!link.journal) {
    link.journal = true;
    save(link);
  }
  const receipts = await options.store.migrationReceipts();
  if (receipts.has("transport")) return 0;
  const { importJournalArchive } = await import("./journal-sync.ts");
  const count = await pullArchives(ctx, (raw, path) => importJournalArchive(options.store, path, raw, options.onMedia), receipts);
  await options.store.importSyncArchive("transport", []);
  return count;
}

async function exchangeJournalLocked({ link, vault, nb, chain, token }: Session, { store, onMedia }: JournalOptions) {
  const { runJournal } = await import("./journal-sync.ts");
  return runJournal(store, {
    ...journalReader(link.id, token),
    put: async (path, body) => {
      const reply = await request(link.id, path, token, "PUT", body, [412]);
      if (reply.status === 201) return null;
      if (reply.status !== 412) throw Error(appareils.journalReponse);
      return new Uint8Array(await reply.arrayBuffer());
    },
    maintain: operation => request(link.id, "maintenance", token, "POST", JSON.stringify(operation), [400, 404, 409]),
  }, state => new vault.Journal(nb, chain, state, random(32)), onMedia,
    link.journal ? { book: link.id, id: link.device ?? link.stream, version: chain.length / 32 } : undefined);
}

export async function deviceActivity(store: Store, book: string) {
  const link = current();
  if (link?.id !== book) return null;
  const { token } = await session(link, store);
  const result = new Map<string, number>();
  let after = "";
  for (;;) {
    const reply = await request(book, `activity?after=${after}`, token, "GET", undefined, [400, 403, 404]);
    if (!reply.ok) return null;
    const rows: unknown = await reply.json();
    if (!Array.isArray(rows) || rows.length > 256) throw Error(appareils.journalReponse);
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" || !/^[a-f0-9]{32}$/.test(row[0])
        || row[0] <= after || !Number.isSafeInteger(row[1]) || row[1] < 0 || row[1] > 8.64e15) throw Error(appareils.journalReponse);
      after = row[0];
      result.set(after, row[1]);
    }
    if (rows.length < 256) return result;
  }
}

function journalReader(id: string, token: string) {
  return {
    list: (prefix: string) => list(id, prefix, token),
    get: async (path: string) => {
      const reply = await request(id, path, token, "GET", undefined, [404]);
      return reply.status === 404 ? null : new Uint8Array(await reply.arrayBuffer());
    },
  };
}

const localKeyVersion = async (store: Store, book: string) => ((await store.rotationKeys(book))?.length ?? 32) / 32;

function rotationAction(link: Link, state: Rotation, version: number): RotationAction | null {
  if (state.version > version) return state.phase === "pending" ? "resume" : "reopen";
  return link.journal && state.phase === "ready" && state.version === version ? "rotate" : null;
}

export async function rotationControl(store: Store, identity: LinkedDevice): Promise<RotationControl | null> {
  const link = current();
  if (!matchesDevice(link, identity)) throw Error(appareils.rotationLienModifie);
  const state = await rotationStatus(link.id);
  const action = rotationAction(link, state, await localKeyVersion(store, link.id));
  if (!matchesDevice(current(), identity)) throw Error(appareils.rotationLienModifie);
  return action ? { action, identity, generation: state.generation } : null;
}

function requireRotationControl(control: RotationControl, action: RotationAction, link: Link, state: Rotation, version: number) {
  if (control.action !== action || control.generation !== state.generation || rotationAction(link, state, version) !== action)
    throw Error(appareils.rotationEtatModifie);
}

type RotationProposal = { generation: string; version: number; keybox: string; expected: string; data: string; box: string; params: string };

async function rotationPacket({ link, nb, vault }: Session, admin: string, chain: Uint8Array, generation: string) {
  const { prepareRotationPacket } = await import("./journal-sync.ts");
  const old = new vault.Journal(nb, chain.subarray(32), new Uint8Array(), random(32));
  try { return await prepareRotationPacket(journalReader(link.id, admin), old, chain, generation); }
  finally { old.free(); }
}

async function rotationRequest(id: string, admin: string, method: "POST" | "PUT", payload: string | Uint8Array) {
  try { return await request(id, "rotation", admin, method, payload, [400, 403, 404, 409, 507]); }
  catch (error) { throw Error(appareils.rotationReessayer, { cause: error }); }
}

async function completeRotation(store: Store, ctx: Session, state: Rotation, admin: string, recovery: string) {
  const { link, vault, nb } = ctx;
  const raw = await journalReader(link.id, admin).get(`keybox/${state.generation}`);
  if (!raw) throw Error(appareils.journalReponse);
  const chain = vault.unlockKeyring(nb, raw, recovery, true, state.generation, state.version);
  if (!sameChain(ctx.chain, chain)) throw Error(appareils.rotationAutreCoffre);
  if (state.phase === "pending") {
    store.requireWritable();
    const { payload } = await rotationPacket(ctx, admin, chain, state.generation);
    const reply = await rotationRequest(link.id, admin, "PUT", payload);
    if (reply.status !== 204 && reply.status !== 409) throw Error(appareils.rotationReessayer);
    const published = await rotationStatus(link.id);
    if (published.phase !== "ready" || published.generation !== state.generation) throw Error(appareils.rotationReessayer);
    state = published;
  }
  await installKeyring(store, link, state, vault, chain);
}

function sameChain(previous: Uint8Array, chain: Uint8Array) {
  const start = chain.length - previous.length;
  return start >= 0 && previous.every((value, i) => value === chain[start + i]);
}

export async function manageRotation(store: Store, control: RotationControl, recovery: string, phrase?: string) {
  return lock(async () => {
    const link = current();
    if (!matchesDevice(link, control.identity)) throw Error(appareils.rotationLienModifie);
    const book = link.id;
    const ctx = await session(link, store);
    const { nb, vault, version } = ctx;
    const state = await rotationStatus(book);
    requireRotationControl(control, phrase === undefined ? "resume" : "rotate", link, state, version);
    store.requireWritable();
    const admin = vault.recoveryToken(nb, recovery);
    if (phrase === undefined) {
      await completeRotation(store, ctx, state, admin, recovery);
      return;
    }
    const raw = await journalReader(book, admin).get(`keybox/${state.generation}`);
    if (!raw) throw Error(appareils.journalReponse);
    const proposal = JSON.parse(await computeVault(["rotateKeybox",
      [nb, raw, state.generation, version, recovery, phrase, random(128)]])) as RotationProposal;
    const chain = vault.unlockKeyring(nb, bytes(proposal.keybox), recovery, true, proposal.generation, proposal.version);
    if (!sameChain(ctx.chain, chain)) throw Error(appareils.rotationAutreCoffre);
    if (await prepareJournal(ctx, { store }) === null) throw Error(appareils.rotationJournalRequis);
    await exchangeJournalLocked(ctx, { store });
    store.requireWritable();
    const { cutoff, reserve } = await rotationPacket(ctx, admin, chain, proposal.generation)
      .then(({ cutoff, payload }) => ({ cutoff, reserve: payload.length }));
    const reply = await rotationRequest(book, admin, "POST", JSON.stringify({ ...proposal, cutoff, reserve }));
    if (reply.status === 409) throw Error(appareils.rotationJournalAvance);
    if (reply.status === 507) throw Error(appareils.rotationEspace);
    if (reply.status !== 204) throw Error(appareils.rotationReessayer);
    const opened = await rotationStatus(book);
    if (opened.generation !== proposal.generation) throw Error(appareils.rotationReessayer);
    await completeRotation(store, ctx, opened, admin, recovery);
  });
}

export async function exchangeJournal(store: Store, onMedia?: (sha: string) => void) {
  return lock(async () => {
    const config = current();
    if (!config) return 0;
    const ctx = await session(config, store), options = { store, onMedia };
    const archives = await prepareJournal(ctx, options);
    return (archives ?? 0) + await exchangeJournalLocked(ctx, options);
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
async function pullArchives(
  { link: s, vault: v, nb, root, token }: Session,
  merge: (raw: Uint8Array, path: string) => Promise<void>,
  receipts?: ReadonlySet<string>,
) {
  const streams = await list(s.id, "archive/", token);
  let received = 0;
  for (const stream of Object.keys(s.seen))
    if (!streams.includes(stream)) throw Error("Un appareil manque sur le relais.");
  for (const stream of streams) {
    const prefix = "archive/" + stream + "/";
    const head = (await list(s.id, prefix, token)).at(-1);
    const known = s.seen[stream];
    if (known && (!head || head < known))
      throw Error("Version distante antérieure à celle déjà reçue.");
    if (!head) throw Error(appareils.journalArchiveInvalide);
    const path = prefix + head;
    if (receipts ? receipts.has(path) : head === known && appliedHere.get(s.id + stream) === head) continue;
    const env = new Uint8Array(await (await request(s.id, path, token)).arrayBuffer());
    await merge(v.syncArchive(nb, root, path, env, new Uint8Array(), false), path);
    if (receipts) received++;
    else {
      s.seen[stream] = head;
      appliedHere.set(s.id + stream, head);
      if (stream === s.stream && head !== known) {
        s.device ??= s.stream;
        s.stream = hex(random(16));
      }
      save(s);
      if (head !== known) received++;
    }
  }
  return received;
}

export async function exchange(
  capture: Capture,
  merge: (b: Uint8Array) => Promise<void>,
  journal?: JournalOptions,
) {
  return lock(async () => {
    const s = current();
    if (!s) return 0;
    const ctx = await session(s, journal?.store);
    const { vault: v, nb, root, token } = ctx;
    if (journal) {
      const archives = await prepareJournal(ctx, journal);
      if (archives !== null || journal.preview) return (archives ?? 0) + await exchangeJournalLocked(ctx, journal);
    }
    const received = await pullArchives(ctx, merge);
    if (journal && !journal.store.writable()) return received;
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
export async function sharePage(title: string, lines: string[], art = "", store?: Store) {
  const s = current();
  if (!s) throw Error(appareils.relierDabord);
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
    (await session(s, store)).token,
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
