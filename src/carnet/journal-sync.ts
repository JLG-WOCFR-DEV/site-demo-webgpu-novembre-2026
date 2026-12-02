import { createCore, createPage, type Core, type PageCore } from "./core.ts";
import { restore } from "./backup.ts";
import { getMedia, mediaAvailable, restoreMedia } from "./media.ts";
import { maintainJournal, sameBytes, type JournalRelay } from "./journal-maintenance.ts";
import type { JournalUpdate, SnapshotPacket, Store } from "./store.ts";
import { appareils } from "./textes.ts";
import type { Journal } from "./vault/vault.js";

type Plan = { paths: string[]; gaps: boolean; snapshots: boolean };
type Batch = { id: string; updates: JournalUpdate[] };
const BOOK = "notebook";
const LIMIT = 16 * 1024 * 1024;
const random = () => crypto.getRandomValues(new Uint8Array(32));

export async function importJournalArchive(store: Store, path: string, bytes: Uint8Array, onMedia?: (sha: string) => void) {
  const core = await createCore();
  try {
    const { manifest, update, pages, media } = await restore(core, bytes);
    if (!Object.hasOwn(manifest.files, "notebook.yrs") || core.hasPending()) {
      throw Error(appareils.journalArchiveInvalide);
    }
    for (const raw of pages.values()) {
      const page = createPage();
      try {
        page.apply([raw]);
        if (page.hasPending()) throw Error(appareils.journalArchiveInvalide);
      } finally { page.free(); }
    }
    for (const [sha, raw] of media) {
      if (!(await restoreMedia(sha, raw))) throw Error(appareils.journalMediaInvalide);
    }
    await store.importSyncArchive(path, [{ doc: BOOK, bytes: update }, ...updates([...pages])], core.schema());
    for (const sha of media.keys()) onMedia?.(sha);
  } finally { core.free(); }
}

class StagedBook {
  private pages = new Map<string, PageCore>();
  constructor(readonly core: Core) {}

  apply(updates: JournalUpdate[]) {
    for (const { doc, bytes } of updates) {
      if (doc === BOOK) this.core.apply([bytes]);
      else {
        let page = this.pages.get(doc);
        if (!page) {
          page = createPage();
          this.pages.set(doc, page);
        }
        page.apply([bytes]);
      }
    }
  }

  pending() {
    const docs = this.core.hasPending() ? [BOOK] : [];
    for (const [doc, page] of this.pages) if (page.hasPending()) docs.push(doc);
    return docs;
  }

  seed(journal: Journal) {
    if (this.pending().length) throw Error(appareils.journalCarnetIncomplet);
    for (const [doc, bytes] of this.states()) journal.queue(doc, bytes);
    return journal.encode();
  }

  schema() {
    let version = this.core.schema();
    for (const page of this.pages.values()) version = Math.max(version, page.schema());
    return version;
  }

  states(): [string, Uint8Array][] {
    const docs: [string, Uint8Array][] = [[BOOK, this.core.encodeState()]];
    for (const [doc, page] of this.pages) docs.push([doc, page.encodeState()]);
    return docs;
  }

  references() {
    const hashes = new Set<string>();
    for (const page of this.pages.values()) for (const sha of page.media()) hashes.add(sha);
    for (const entry of this.core.all()) if (entry.options?.image) hashes.add(entry.options.image);
    return [...hashes].filter(sha => /^[0-9a-f]{64}$/.test(sha));
  }

  free() {
    for (const page of this.pages.values()) page.free();
    this.core.free();
  }
}

export async function installJournalRotation(store: Store, book: string, chain: Uint8Array, journal: Journal, base: [string, Uint8Array][]) {
  const stage = new StagedBook(await createCore());
  try {
    await store.installRotation({ book, chain }, updates(base), docs => {
      stage.apply(docs);
      if (stage.pending().length) throw Error(appareils.journalCarnetIncomplet);
      journal.queueRotationDelta(base, stage.states());
      return { bytes: journal.encode(), schema: Math.max(stage.schema(), journal.observedSchema()) };
    });
  } finally { stage.free(); }
}

async function media(relay: JournalRelay, journal: Journal, hashes: string[], upload: boolean, onMedia?: (sha: string) => void) {
  if (!hashes.length || !mediaAvailable()) return;
  const available = new Set(await relay.list("media/"));
  let firstError: unknown;
  for (const hash of hashes) {
    const sha = Uint8Array.from(hash.match(/../g)!, bytes => parseInt(bytes, 16));
    const path = journal.mediaPath(sha);
    const remote = available.has(path.slice(6));
    if (upload ? remote : !remote) continue;
    const local = await getMedia(hash);
    try {
      if (upload && local) {
        if (local.length > LIMIT) throw Error(appareils.journalMediaInvalide);
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", local.slice().buffer));
        if (!sameBytes(digest, sha)) throw Error(appareils.journalMediaInvalide);
        const existing = await relay.put(path, journal.sealMedia(sha, local, random()));
        if (existing) {
          const bytes = journal.openMedia(sha, existing);
          if (bytes.length > LIMIT || !sameBytes(bytes, local)) throw Error(appareils.journalMediaInvalide);
        }
      } else if (!upload && !local) {
        const sealed = await relay.get(path);
        if (!sealed) throw Error(appareils.journalMediaInvalide);
        const bytes = journal.openMedia(sha, sealed);
        if (bytes.length > LIMIT || !(await restoreMedia(hash, bytes))) throw Error(appareils.journalMediaInvalide);
        onMedia?.(hash);
      }
    } catch (error) {
      firstError ??= error;
    }
  }
  if (firstError) throw firstError;
}

function updates(pairs: [string, Uint8Array][]): JournalUpdate[] {
  return pairs.map(([doc, bytes]) => ({ doc, bytes }));
}

type JournalReader = Pick<JournalRelay, "get" | "list">;

async function groups(relay: JournalReader, prefix: string) {
  const listing: Record<string, string[]> = {};
  for (const stream of await relay.list(prefix)) listing[stream] = await relay.list(prefix + stream + "/");
  return listing;
}

async function readMetas(relay: JournalReader, journal: Journal) {
  for (const [stream, ns] of Object.entries(await groups(relay, "meta/"))) {
    for (const seq of ns) {
      const path = `meta/${stream}/${seq}`;
      const bytes = await relay.get(path);
      if (bytes) journal.meta(path, bytes);
    }
  }
}

/** Relit le relais dans un carnet vierge, indépendamment des écritures locales de l’opérateur. */
export async function prepareRotationPacket(relay: JournalReader, journal: Journal, chain: Uint8Array, generation: string) {
  const stage = new StagedBook(await createCore());
  try {
    const listing = JSON.stringify(await groups(relay, "log/"));
    await readMetas(relay, journal);
    journal.plan(listing);
    for (const path of JSON.parse(journal.snapshots()) as string[]) {
      if (!journal.needsFrozenSnapshot(path)) continue;
      const bytes = await relay.get(path);
      const docs = bytes && journal.frozenSnapshot(path, bytes);
      if (docs) stage.apply(updates(docs));
    }
    const plan = JSON.parse(journal.plan(listing)) as Plan;
    if (plan.gaps) throw Error(appareils.journalTrou);
    for (const path of plan.paths) {
      const bytes = await relay.get(path);
      if (!bytes) throw Error(appareils.journalEntreeAbsente);
      stage.apply(updates(journal.read(path, bytes)));
    }
    const pending = stage.pending();
    journal.confirm(JSON.stringify(pending));
    const schema = Math.max(stage.schema(), journal.observedSchema());
    if (pending.length || schema > stage.core.supportedSchema()) {
      throw Error(appareils.journalCarnetIncomplet);
    }
    const [cutoff, [[path, body], [, meta]]] = journal.rotationPacket(
      chain, stage.states(), schema, BigInt(Date.now()), crypto.getRandomValues(new Uint8Array(96)),
    ) as [string, SnapshotPacket];
    if (body.length > 64 * 1024 * 1024 || meta.length > 1024 * 1024) throw Error(appareils.journalInstantaneTaille);
    const header = new TextEncoder().encode(`${generation}\n${path.slice(5)}\n${meta.length}\n\n`);
    const payload = new Uint8Array(header.length + meta.length + body.length);
    payload.set(header);
    payload.set(meta, header.length);
    payload.set(body, header.length + meta.length);
    return { cutoff: JSON.parse(cutoff) as [string, string][], payload };
  } finally { stage.free(); }
}

/** Un tour complet sur un carnet lié. L'appelant tient le verrou d'envoyeur. */
export async function runJournal(
  store: Store, relay: JournalRelay, open: (bytes: Uint8Array) => Journal, onMedia?: (sha: string) => void,
  device?: { book: string; id: string; version: number },
): Promise<number> {
  await store.flush();
  await store.flushPages();
  let saved = await store.readSync();
  const stage = new StagedBook(await createCore());
  let engine: Journal | undefined;
  try {
    stage.core.observeSchema(store.schema());
    const journal = engine = open(saved.state?.bytes ?? new Uint8Array());
    if (!saved.state) {
      const revision = await store.commitSync({
        expected: null,
        bootstrap: docs => {
          stage.apply(docs);
          return stage.seed(journal);
        },
      });
      if (!revision) throw Error(appareils.journalConflitLocal);
      saved = await store.readSync();
    } else {
      stage.apply(await store.syncDocuments());
    }
    const state = saved.state;
    if (!state) throw Error(appareils.journalConflitLocal);
    let revision = state.revision;
    let durable = state.bytes;
    const persist = async (sent: number[] = [], received: Batch[] = [], confirmed: string[] = []) => {
      const bytes = journal.encode();
      const next = await store.commitSync({ expected: revision, bytes, sent, received, confirmed, schema: stage.schema() });
      if (!next) throw Error(appareils.journalConflitLocal);
      revision = next;
      durable = bytes;
    };

    await readMetas(relay, journal);
    stage.core.observeSchema(journal.observedSchema());
    await store.observeSchema(stage.schema());
    const writable = stage.schema() <= stage.core.supportedSchema();
    const register = async () => {
      if (!device || !store.registerDeviceStream(device.book, device.id, journal.stream(), device.version)) return false;
      await store.flush();
      saved = await store.readSync();
      if (saved.state?.revision !== revision) throw Error(appareils.journalConflitLocal);
      stage.apply(await store.syncDocuments());
      return true;
    };
    let problem: unknown;
    if (writable) {
      await register();
      try { await media(relay, journal, stage.references(), true); } catch (error) { problem = error; }
      if (journal.hasOutgoing() || saved.outgoing.length) {
        const stream = journal.stream();
        journal.reconcile(JSON.stringify(await relay.list(`log/${journal.stream()}/`)), random());
        if (journal.stream() !== stream) await register();
        const queue = () => saved.outgoing.map(({ id, doc, bytes }) => { journal.queue(doc, bytes); return id; });
        let transferred = queue();
        for (;;) {
          const next = journal.prepare(random()) as [] | [string, Uint8Array];
          if (!next.length) break;
          const [path, bytes] = next;
          await persist(transferred);
          transferred = [];
          const exists = await relay.put(path, bytes);
          const streamBeforeAck = journal.stream();
          journal.acknowledge(exists === null, exists ?? new Uint8Array(), random());
          await persist();
          if (device && journal.stream() !== streamBeforeAck && await register()) transferred = queue();
        }
      }
    }

    const logs = async () => JSON.stringify(await groups(relay, "log/"));
    const listing = await logs();
    let plan = JSON.parse(journal.plan(listing)) as Plan;
    const accepted: Batch[] = [];
    const confirmed: string[] = [];
    if (plan.snapshots) {
      for (const path of JSON.parse(journal.snapshots()) as string[]) {
        const bytes = await relay.get(path);
        const snapshot = bytes && journal.snapshot(path, bytes);
        if (!snapshot) continue;
        const docs = updates(snapshot);
        stage.apply(docs);
        accepted.push({ id: path, updates: docs });
        confirmed.push(path);
      }
      confirmed.push(...saved.pending.filter(receipt => journal.covered(receipt)));
      plan = JSON.parse(journal.plan(listing)) as Plan;
    }
    if (plan.gaps) problem ??= Error(appareils.journalTrou);
    const stopped = new Set<string>();
    for (const path of plan.paths) {
      const stream = path.slice(4, 36);
      if (stopped.has(stream)) continue;
      const bytes = await relay.get(path);
      if (!bytes) {
        stopped.add(stream);
        problem ??= Error(appareils.journalEntreeAbsente);
        continue;
      }
      let docs: JournalUpdate[];
      try {
        docs = updates(journal.read(path, bytes));
      } catch (error) {
        stopped.add(stream);
        problem ??= error;
        continue;
      }
      stage.apply(docs);
      accepted.push({ id: path.slice(4), updates: docs });
    }
    confirmed.push(...JSON.parse(journal.confirm(JSON.stringify(stage.pending()))) as string[]);
    if (accepted.length || !sameBytes(durable, journal.encode())) await persist([], accepted, confirmed);
    try { await media(relay, journal, stage.references(), false, onMedia); } catch (error) { problem ??= error; }
    if (journal.withheld()) problem ??= Error(appareils.journalHistoriqueIncomplet);
    if (problem) throw problem;
    if (writable && stage.schema() <= stage.core.supportedSchema() && !stage.pending().length) {
      await maintainJournal(store, relay, journal, revision, logs, async () => {
        const fresh = new StagedBook(await createCore());
        try {
          fresh.apply(await store.syncDocuments());
          if (fresh.schema() > fresh.core.supportedSchema() || fresh.pending().length) return null;
          return { schema: fresh.schema(), states: fresh.states() };
        } finally { fresh.free(); }
      });
    }
    const previous = new Set(saved.pending);
    return accepted.filter(batch => !previous.has(batch.id)).length;
  } finally {
    stage.free();
    engine?.free();
  }
}
