/**
 * Carnet — persistance (roadmap § 3.3) : journal de mises à jour yrs + checkpoint, dans IndexedDB.
 *
 *   - Chaque commande produit des mises à jour ; elles partent au journal tout de suite, une
 *     transaction à la fois ; ce qui arrive pendant une écriture forme le lot suivant. Pendant
 *     l'usage, jamais « à la fermeture » : une page gelée ou tuée en arrière-plan n'a pas de
 *     traitement final garanti.
 *   - Compaction : dans UNE transaction, on relit tout le journal, on l'applique au document (il peut
 *     contenir des lignes écrites par un autre onglet que celui-ci n'a pas encore reçues), on écrit le
 *     checkpoint, puis on supprime le préfixe relu. Les lignes ajoutées après restent.
 *   - Plusieurs onglets écrivent chacun leurs propres mises à jour (les ajouts IndexedDB sont
 *     atomiques et ordonnés) et diffusent les mises à jour confirmées par BroadcastChannel.
 *     La compaction se fait sous un verrou Web Locks, par un seul onglet à la fois.
 *
 * Contrat affiché (§ 3.3) : « modifié » (rien), « en cours » (rien sous 300 ms), « enregistré »
 * (transaction terminée), « échec » (visible, avec action).
 */
import { stockage } from "./textes.ts";
import { createCore, type Core } from "./core.ts";

export type SaveState = "idle" | "saving" | "saved" | "error";
type Checkpoint = { state: Uint8Array; upTo: number; at: number };
export type UpdateOrigin = "local" | "remote";
export const LOCAL_UPDATE: UpdateOrigin = "local";
export const REMOTE_UPDATE: UpdateOrigin = "remote";
export type JournalUpdate = { doc: string; bytes: Uint8Array };
type Update = JournalUpdate;
type ArchiveDocuments = { update: Uint8Array; pages: ReadonlyMap<string, Uint8Array> };
type BookMessage = { bookId: string; value: Uint8Array[] | number };
type PageMessage = { bookId: string; key: string; updates: Uint8Array[] };
type PageWrite = {
  groups: [string, Uint8Array[]][];
  origin: UpdateOrigin;
  attempt?: { resolve: () => void; reject: (error: unknown) => void };
};
type SyncState = { revision: string; bytes: Uint8Array };
type RotationKeys = { book: string; chain: Uint8Array };
export type SnapshotPacket = [[string, Uint8Array], [string, Uint8Array]];
export type SnapshotMaintenance = { deadline?: number; baseline?: string; draft?: SnapshotPacket };
type SyncCommit = {
  received?: readonly { id: string; updates: readonly Update[] }[];
  confirmed?: readonly string[];
  sent?: readonly number[];
  schema?: number;
} & (
  | { expected: string | null; bytes: Uint8Array; bootstrap?: never }
  | { expected: null; bootstrap: (documents: Update[]) => Uint8Array; bytes?: never }
);

const DB = "carnet";
// 2 : pages graphiques (autocollants, traits), un document par bloc — P4b.
// 3 : état, file locale et reçus non confirmés du protocole incrémental — P6.
// 4 : identité locale renouvelée au remplacement. Une connexion v3 ne peut plus écrire.
// 5 : borne du checkpoint lisible sans décoder le carnet.
const VERSION = 5;
const BOOK = "notebook";
const SCHEMA = "observed-schema";
const BOOK_ID = "book-id";
const COMPACTED_UP_TO = "compacted-up-to";
const PAGE_TABLES = ["checkpoint", "pcheckpoint", "pjournal"];
const DOC_TABLES = ["journal", "checkpoint", "pjournal", "pcheckpoint"];
const SYNC_TABLES = ["sync_state", "sync_outbox", "sync_received"];
const SYNC_BOOK_TABLES = ["checkpoint", ...SYNC_TABLES];
const COMPACT_AFTER = 400; // lignes de journal

function archiveUpdates({ update, pages }: ArchiveDocuments): Update[] {
  return [{ doc: BOOK, bytes: update }, ...Array.from(pages, ([doc, bytes]) => ({ doc, bytes }))];
}

const pendingReceipt = (id: string) => id !== "transport" && !id.startsWith("archive/");
const syncRevision = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error ?? new Error(stockage.transactionAnnulee));
  });
}

async function snapshotClean(tx: IDBTransaction) {
  const [outgoing, receipts] = await Promise.all([
    req(tx.objectStore("sync_outbox").count()),
    req(tx.objectStore("sync_received").getAllKeys()) as Promise<string[]>,
  ]);
  return outgoing === 0 && !receipts.some(pendingReceipt);
}

/** La base a été ouverte par une version plus récente de Carnet (autre onglet déjà mis à jour). */
export class NewerVersionError extends Error {}
export class UnsupportedSchemaError extends Error {
  readonly schema: number;
  constructor(schema: number) {
    super(stockage.schemaPlusRecent(schema));
    this.schema = schema;
  }
}

export function openDb(name = DB, onVersionChange?: () => void): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(name, VERSION);
    r.onupgradeneeded = event => {
      const db = r.result;
      if (!db.objectStoreNames.contains("journal")) db.createObjectStore("journal", { autoIncrement: true });
      if (!db.objectStoreNames.contains("checkpoint")) db.createObjectStore("checkpoint");
      if (!db.objectStoreNames.contains("pjournal")) db.createObjectStore("pjournal", { autoIncrement: true }).createIndex("doc", "doc");
      if (!db.objectStoreNames.contains("pcheckpoint")) db.createObjectStore("pcheckpoint");
      if (!db.objectStoreNames.contains("sync_state")) {
        db.createObjectStore("sync_state");
        db.createObjectStore("sync_outbox", { keyPath: "id", autoIncrement: true });
        db.createObjectStore("sync_received");
      }
      const checkpoints = r.transaction!.objectStore("checkpoint");
      if (event.oldVersion < 4) checkpoints.put(crypto.randomUUID(), BOOK_ID);
      if (event.oldVersion < 5) {
        const previous = checkpoints.get("main");
        previous.onsuccess = () => {
          const checkpoint = previous.result as Checkpoint | undefined;
          if (checkpoint) checkpoints.put(checkpoint.upTo, COMPACTED_UP_TO);
        };
      }
    };
    r.onsuccess = () => {
      // Une version plus récente demande la base (mise à jour dans un autre onglet) : on la lui
      // laisse, après avoir prévenu la page, qui cesse d'écrire et propose de recharger.
      r.result.onversionchange = () => {
        r.result.close();
        onVersionChange?.();
      };
      res(r.result);
    };
    r.onerror = () => rej(r.error?.name === "VersionError" ? new NewerVersionError(stockage.autreOnglet) : r.error);
    r.onblocked = () => rej(new Error(stockage.stockageBloque));
  });
}

export type StoreOptions = {
  name?: string;
  /** Appelé quand un autre onglet a écrit : la vue se redessine. */
  onRemote?: () => void;
  onState?: (s: SaveState, error?: unknown) => void;
  /** Une version plus récente de Carnet a pris la base : la page ne peut plus écrire. */
  onVersionChange?: () => void;
  /** Le carnet a changé depuis l'ouverture de cet onglet. */
  onBookReplaced?: () => void;
  /** Diffuser ses mises à jour aux autres onglets (par défaut oui). */
  broadcast?: boolean;
  /** Une page graphique a changé dans un autre onglet (mises à jour à lui appliquer). */
  onRemotePage?: (key: string, updates: Uint8Array[]) => void;
  /** Recharger les pages dont les modifications sont refusées par un schéma plus récent. */
  onPagesRefused?: (keys: ReadonlySet<string>) => void;
  onPageWritesSettled?: () => void;
};

/** Ce que le stockage demande à une page graphique (CarnetPage du module wasm). */
export interface PageDoc {
  schema(): number;
  apply(updates: Uint8Array[]): void;
  takeUpdates(): Uint8Array[];
  encodeState(): Uint8Array;
}

export class Store {
  private pending: { bytes: Uint8Array; origin: UpdateOrigin }[] = [];
  private flushing: Promise<void> | null = null;
  private channel: BroadcastChannel | null = null;
  private pageChannel: BroadcastChannel | null = null;
  private pageWrites: PageWrite[] = [];
  private pageFlushing: Promise<void> | null = null;
  private bookError?: { cause: unknown };
  private pageError?: { cause: unknown };
  private journalSize = 0;
  private readThrough = 0;
  private outboxWrites = 0;
  private generation = 0;
  private bookId?: string;
  private stale = false;
  private replacing = false;
  state: SaveState = "idle";
  lastError: unknown = null;

  private db: IDBDatabase;
  private core: Core;
  private o: StoreOptions;

  private constructor(db: IDBDatabase, core: Core, o: StoreOptions) {
    this.db = db;
    this.core = core;
    this.o = o;
    if (typeof BroadcastChannel !== "undefined" && o.broadcast !== false) {
      this.channel = new BroadcastChannel(`${o.name ?? DB}:updates`);
      this.channel.onmessage = (ev: MessageEvent<BookMessage>) => {
        if (!this.accepts(ev.data?.bookId)) return;
        try {
          const value = ev.data.value;
          if (typeof value === "number") this.core.observeSchema(value);
          else this.core.apply(value);
          this.o.onRemote?.();
        } catch (e) {
          console.warn("[carnet] mise à jour d'un autre onglet illisible", e);
        }
      };
      this.pageChannel = new BroadcastChannel(`${o.name ?? DB}:pages`);
      this.pageChannel.onmessage = (ev: MessageEvent<PageMessage>) => {
        if (this.accepts(ev.data?.bookId)) this.o.onRemotePage?.(ev.data.key, ev.data.updates);
      };
    }
  }

  /** Ouvre le stockage et charge le carnet dans `core` : checkpoint, puis journal. */
  static async open(core: Core, o: StoreOptions = {}): Promise<{ store: Store; empty: boolean }> {
    const db = await openDb(o.name, o.onVersionChange);
    const store = new Store(db, core, o);
    try {
      const empty = await store.load();
      void store.pruneInactiveOutbox().catch(() => undefined);
      return { store, empty };
    } catch (e) {
      store.close();
      throw e;
    }
  }

  /** Relit checkpoint et journal et les applique (idempotent). Rend vrai si le stockage est vide. */
  async load(): Promise<boolean> {
    return (await this.readNotebook()).empty;
  }

  async refreshNotebook() {
    if ((await this.readNotebook(this.readThrough)).changed) this.o.onRemote?.();
  }

  private async readNotebook(after?: number) {
    this.requireCurrent();
    const target = this.core;
    const tx = this.db.transaction(["checkpoint", "journal"], "readonly");
    const checkpoints = tx.objectStore("checkpoint");
    const [compactedUpTo, schema] = await Promise.all([
      req<number | undefined>(checkpoints.get(COMPACTED_UP_TO)),
      req<number | undefined>(checkpoints.get(SCHEMA)),
      this.requireBook(tx),
    ]);
    const checkpoint = after === undefined || (compactedUpTo ?? 0) > after
      ? await req<Checkpoint | undefined>(checkpoints.get("main"))
      : undefined;
    const through = Math.max(after ?? 0, checkpoint?.upTo ?? 0);
    const range = IDBKeyRange.lowerBound(through, true);
    const journal = tx.objectStore("journal");
    const [lines, last] = await Promise.all([
      req<Uint8Array[]>(journal.getAll(range)),
      req(journal.openKeyCursor(range, "prev")),
    ]);
    this.requireCurrent(target);
    const newerSchema = (schema ?? 0) > target.schema();
    if (checkpoint) target.apply([checkpoint.state]);
    if (lines.length) target.apply(lines);
    if (schema) target.observeSchema(schema);
    this.readThrough = Math.max(this.readThrough, Number(last?.primaryKey ?? through));
    if (after === undefined) this.journalSize = lines.length;
    return { empty: !checkpoint && !lines.length, changed: !!checkpoint || !!lines.length || newerSchema };
  }

  schema() { return this.core.schema(); }
  writable() { return !this.stale && this.core.writable(); }

  private requireCurrent(expected = this.core) {
    if (this.stale) throw Error(stockage.carnetRemplace);
    if (expected !== this.core || this.replacing) throw Error(stockage.pageChangee);
  }

  /** Le contrôle partage la transaction des données afin qu'un remplacement ne puisse s'intercaler. */
  private async requireBook(tx: IDBTransaction) {
    const expected = this.bookId;
    const actual = await req<string>(tx.objectStore("checkpoint").get(BOOK_ID));
    if (this.bookId !== expected) throw Error(stockage.pageChangee);
    if (actual && expected === undefined) {
      this.bookId = actual;
      return;
    }
    if (this.stale || !actual || expected !== actual) {
      if (!this.stale) {
        this.stale = true;
        this.setState("idle");
        this.o.onBookReplaced?.();
      }
      throw Error(stockage.carnetRemplace);
    }
  }

  async checkCurrentBook() {
    this.requireCurrent();
    await this.requireBook(this.db.transaction("checkpoint"));
  }

  private accepts(bookId: string | undefined) {
    return !this.stale && !!bookId && bookId === this.bookId;
  }

  private broadcastBook(value: BookMessage["value"]) {
    this.channel?.postMessage({ bookId: this.bookId, value });
  }

  private broadcastPage(key: string, updates: Uint8Array[]) {
    this.pageChannel?.postMessage({ bookId: this.bookId, key, updates });
  }

  requireWritable(schema = 0) {
    this.requireCurrent();
    const version = Math.max(this.core.schema(), schema);
    if (version > this.core.supportedSchema()) throw new UnsupportedSchemaError(version);
  }

  private async rememberSchema(tx: IDBTransaction, version: number) {
    if (version <= this.core.supportedSchema()) return 0;
    const checkpoint = tx.objectStore("checkpoint");
    const previous = await req<number | undefined>(checkpoint.get(SCHEMA)) ?? 0;
    if (version > previous) checkpoint.put(version, SCHEMA);
    return Math.max(version, previous);
  }

  private notifySchema(version: number, target: Core = this.core) {
    if (version <= target.schema()) return;
    target.observeSchema(version);
    this.broadcastBook(version);
    this.o.onRemote?.();
  }

  async observeSchema(version: number) {
    if (version <= this.core.supportedSchema()) return;
    this.requireCurrent();
    const target = this.core, generation = this.generation;
    const tx = this.db.transaction("checkpoint", "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    await this.requireBook(tx);
    const observed = await this.rememberSchema(tx, version);
    await finished;
    if (generation === this.generation) this.notifySchema(observed, target);
  }

  /**
   * Premier lancement : `init` remplit le carnet (exemple, import v0) une seule fois, même si deux
   * onglets s'ouvrent ensemble. Sous verrou, on relit le stockage ; s'il est encore vide, on remplit
   * et on écrit avant de rendre la main.
   */
  async initOnce(init: () => void | Promise<void>): Promise<boolean> {
    const run = async () => {
      if (!(await this.load())) return false;
      await init();
      this.commit();
      await this.flush();
      return true;
    };
    const locks = (navigator as Navigator & { locks?: LockManager }).locks;
    return locks ? locks.request(`${this.o.name ?? DB}:init`, run) : run();
  }

  /** Prend les mises à jour produites par le core et programme leur écriture. À appeler après chaque commande. */
  commit() {
    this.requireCurrent();
    this.append(this.core.takeUpdates());
  }

  registerDeviceStream(book: string, device: string, stream: string, version: number) {
    if (!this.core.writable() || !this.core.registerDeviceStream(book, device, stream, version)) return false;
    this.commit();
    return true;
  }

  renameDevice(book: string, device: string, name: string) {
    if (this.core.renameDevice(book, device, name)) this.commit();
  }

  /** Met en file les mises à jour déjà appliquées au core. */
  append(updates: Uint8Array[], origin: UpdateOrigin = "local") {
    if (!updates.length) return;
    this.requireCurrent();
    this.pending.push(...updates.map(bytes => ({ bytes, origin })));
    this.updateSaveState();
    // Écriture immédiate : une transaction part tout de suite ; ce qui arrive pendant qu'elle
    // s'écrit forme le lot suivant (pendant la frappe, les lots se font d'eux-mêmes). Attendre 250 ms
    // perdait l'entrée qu'on venait de taper si la page était rechargée aussitôt.
    if (!this.flushing) void this.flush().catch(() => undefined);
  }

  /** Écrit tout ce qui attend, maintenant (avant de quitter, avant une sauvegarde). */
  async flush(): Promise<void> {
    while (this.flushing) await this.flushing;
    this.requireCurrent();
    if (!this.pending.length) return;
    const batch = this.pending;
    const updates = batch.map(u => u.bytes);
    const local = batch.filter(u => u.origin === "local").map(u => u.bytes);
    const generation = this.generation;
    this.pending = [];
    this.flushing = (async () => {
      let tx: IDBTransaction | undefined;
      try {
        tx = this.db.transaction(["checkpoint", "journal", "sync_outbox"], "readwrite", { durability: "strict" });
        await this.requireBook(tx);
        const st = tx.objectStore("journal");
        for (const bytes of updates) st.add(bytes);
        this.queueLocal(tx, BOOK, local);
        tx.commit?.();
        await done(tx);
      } catch (e) {
        try { tx?.abort(); } catch { /* transaction déjà terminée */ }
        // Rien n'est perdu : le lot repart en tête de file, et l'interface propose de réessayer.
        if (generation === this.generation) {
          this.pending = [...batch, ...this.pending];
          this.bookError = { cause: e };
        }
        throw e;
      }
      if (generation !== this.generation) return;
      this.maintainOutbox(local.length);
      this.journalSize += batch.length;
      this.bookError = undefined;
      this.broadcastBook(updates);
    })();
    try {
      await this.flushing;
    } finally {
      this.flushing = null;
      if (generation === this.generation) this.updateSaveState();
    }
    if (this.pending.length) return this.flush();
    if (this.journalSize >= COMPACT_AFTER) void this.compact().catch(() => undefined);
  }

  /** Remplace le préfixe du journal par un checkpoint. Sûr avec plusieurs onglets (voir l'en-tête). */
  async compact(): Promise<void> {
    const run = async () => {
      const generation = this.generation;
      const persisted = await createCore();
      try {
        if (generation !== this.generation || this.replacing || this.stale) return;
        const tx = this.db.transaction(["journal", "checkpoint"], "readwrite", { durability: "strict" });
        await this.requireBook(tx);
        const journal = tx.objectStore("journal");
        const keys = await req(journal.getAllKeys());
        if (!keys.length) return;
        const last = keys[keys.length - 1] as number;
        const lines = await req(journal.getAll(IDBKeyRange.upperBound(last)) as IDBRequest<Uint8Array[]>);
        const cp = await req(tx.objectStore("checkpoint").get("main") as IDBRequest<Checkpoint | undefined>);
        if (generation !== this.generation) return;
        const saved = cp ? [cp.state, ...lines] : lines;
        persisted.apply(saved);
        this.core.apply(saved);
        if (persisted.hasPending()) return; // Garder les mises à jour brutes et leurs dépendances.
        const checkpoints = tx.objectStore("checkpoint");
        checkpoints.put({ state: persisted.encodeState(), upTo: last, at: Date.now() }, "main");
        checkpoints.put(last, COMPACTED_UP_TO);
        journal.delete(IDBKeyRange.upperBound(last));
        await done(tx);
        this.journalSize = 0;
      } finally {
        persisted.free();
      }
    };
    const locks = (navigator as Navigator & { locks?: LockManager }).locks;
    if (locks) await locks.request(`${this.o.name ?? DB}:compact`, { ifAvailable: true }, (l) => (l ? run() : undefined));
    else await run();
  }

  /* ───── Pages graphiques : un document par bloc, journal partagé, indexé par document ───── */

  /** Charge une page : son checkpoint puis ses lignes de journal. */
  async loadPage(key: string, page: PageDoc): Promise<void> {
    this.requireCurrent();
    const generation = this.generation;
    const tx = this.db.transaction(PAGE_TABLES);
    await this.requireBook(tx);
    const updates = await this.readPageUpdates(tx, key);
    if (generation !== this.generation) return;
    if (updates.length) page.apply(updates);
    if (generation === this.generation) await this.observeSchema(page.schema());
  }

  private async readPageUpdates(tx: IDBTransaction, key: string): Promise<Uint8Array[]> {
    const [checkpoint, lines] = await Promise.all([
      req<Uint8Array | undefined>(tx.objectStore("pcheckpoint").get(key)),
      req<{ doc: string; u: Uint8Array }[]>(tx.objectStore("pjournal").index("doc").getAll(key)),
    ]);
    const updates = lines.map(line => line.u);
    if (checkpoint) updates.unshift(checkpoint);
    return updates;
  }

  /** Les pages graphiques ne sont pas compactées. La dernière clé suffit à repérer un changement. */
  async readPageChanges(keys: readonly [key: string, last?: number][]) {
    this.requireCurrent();
    if (!keys.length) return [];
    const target = this.core;
    const tx = this.db.transaction(PAGE_TABLES);
    await this.requireBook(tx);
    const index = tx.objectStore("pjournal").index("doc");
    const pages = await Promise.all(keys.map(async ([key, previous]) => {
      const cursor = await req(index.openKeyCursor(IDBKeyRange.only(key), "prev"));
      const last = Number(cursor?.primaryKey ?? 0);
      const updates = last === previous ? [] : await this.readPageUpdates(tx, key);
      return { key, last, updates };
    }));
    this.requireCurrent(target);
    return pages;
  }

  /** Enregistre les mises à jour d'une page (tout de suite, une transaction à la fois) et les diffuse. */
  commitPage(key: string, page: PageDoc): Promise<void> {
    return this.commitPages([[key, page]]);
  }

  /** Un déplacement entre deux pages valide et persiste les deux deltas ensemble. */
  commitPages(pages: readonly [string, PageDoc][]): Promise<void> {
    for (const [, page] of pages) this.requireWritable(page.schema());
    return this.appendPages(pages.map(([key, page]) => [key, page.takeUpdates()]), LOCAL_UPDATE);
  }

  /** Enregistre des mises à jour de page déjà appliquées. */
  appendPage(key: string, ups: Uint8Array[], origin: UpdateOrigin = "local"): Promise<void> {
    return this.appendPages([[key, ups]], origin);
  }

  private appendPages(groups: readonly [string, Uint8Array[]][], origin: UpdateOrigin): Promise<void> {
    const changed = groups.filter(([, updates]) => updates.length);
    if (!changed.length) return Promise.resolve();
    this.requireCurrent();
    if (origin === "local") this.requireWritable();
    const write = new Promise<void>((resolve, reject) => {
      this.pageWrites.push({ groups: changed, origin, attempt: { resolve, reject } });
    });
    void this.flushPages().catch(() => undefined);
    return write;
  }

  hasPendingPage(key: string) {
    return this.pageWrites.some(write => write.groups.some(([doc]) => doc === key));
  }

  private async persistPages({ groups, origin }: PageWrite) {
    const tx = this.db.transaction(["checkpoint", "pjournal", "sync_outbox"], "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    try {
      await this.requireBook(tx);
      if (origin === "local") {
        const schema = await req<number | undefined>(tx.objectStore("checkpoint").get(SCHEMA));
        this.requireWritable(schema);
      }
      const st = tx.objectStore("pjournal");
      for (const [key, updates] of groups) {
        for (const u of updates) st.add({ doc: key, u });
        if (origin === "local") this.queueLocal(tx, key, updates);
      }
      tx.commit?.();
      await finished;
    } catch (e) {
      try { tx.abort(); } catch { /* transaction déjà terminée */ }
      await finished.catch(() => undefined);
      throw e;
    }
  }

  private refuseLocalPages(error: UnsupportedSchemaError) {
    const refused = new Set<string>();
    this.pageWrites = this.pageWrites.filter(write => {
      if (write.origin === "remote") return true;
      write.attempt?.reject(error);
      for (const [key] of write.groups) refused.add(key);
      return false;
    });
    this.notifySchema(error.schema);
    this.o.onPagesRefused?.(refused);
  }

  private async persistPendingPages(generation: number) {
    try {
      while (generation === this.generation && this.pageWrites.length) {
        const write = this.pageWrites[0]!;
        try {
          await this.persistPages(write);
        } catch (e) {
          if (generation !== this.generation) return;
          if (e instanceof UnsupportedSchemaError) {
            this.refuseLocalPages(e);
            continue;
          }
          // Garder les lots, avec leurs frontières et leur ordre. Les commandes déjà en
          // attente reçoivent l'erreur pour que leurs interfaces puissent proposer une reprise.
          this.pageError = { cause: e };
          for (const pending of this.pageWrites) {
            pending.attempt?.reject(e);
            pending.attempt = undefined;
          }
          throw e;
        }
        if (generation !== this.generation) return;
        this.pageWrites.shift();
        for (const [key, updates] of write.groups) this.broadcastPage(key, updates);
        if (write.origin === "local") this.maintainOutbox(write.groups.reduce((total, [, updates]) => total + updates.length, 0));
        write.attempt?.resolve();
      }
      if (generation === this.generation) this.pageError = undefined;
    } finally {
      this.pageFlushing = null;
      if (generation === this.generation) {
        this.updateSaveState();
        this.o.onPageWritesSettled?.();
      }
    }
  }

  private queueLocal(tx: IDBTransaction, doc: string, updates: Uint8Array[]) {
    const queue = tx.objectStore("sync_outbox");
    for (const bytes of updates) queue.add({ doc, bytes });
  }

  private writeDocuments(tx: IDBTransaction, updates: readonly Update[], enqueue = false) {
    for (const { doc, bytes } of updates) {
      if (doc === BOOK) tx.objectStore("journal").add(bytes);
      else tx.objectStore("pjournal").add({ doc, u: bytes });
      if (enqueue) this.queueLocal(tx, doc, [bytes]);
    }
  }

  /** Une fusion n'apparaît dans aucune vue tant que toutes ses écritures ne sont pas confirmées. */
  async mergeArchive(archive: ArchiveDocuments, schema: number, origin: UpdateOrigin, expected: Core, { writable = false } = {}) {
    this.requireCurrent(expected);
    const generation = this.generation, updates = archiveUpdates(archive);
    const tx = this.db.transaction(["journal", "checkpoint", "pjournal", "sync_outbox"], "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    let observed: number, enqueue: boolean;
    try {
      await this.requireBook(tx);
      await this.rememberSchema(tx, schema);
      observed = await req<number | undefined>(tx.objectStore("checkpoint").get(SCHEMA)) ?? 0;
      if (writable) this.requireWritable(Math.max(schema, observed));
      enqueue = origin === "local" && Math.max(schema, observed, expected.schema()) <= expected.supportedSchema();
      this.writeDocuments(tx, updates, enqueue);
      tx.commit?.();
      await finished;
    } catch (e) {
      try { tx.abort(); } catch { /* transaction déjà terminée */ }
      await finished.catch(() => undefined);
      throw e;
    }
    if (generation !== this.generation) throw Error(stockage.pageChangee);
    this.applyRemote(expected, updates);
    this.notifySchema(observed, expected);
    if (enqueue) this.maintainOutbox(updates.length);
    this.updateSaveState();
  }

  private maintainOutbox(written: number) {
    this.outboxWrites += written;
    if (this.outboxWrites < 128) return;
    this.outboxWrites = 0;
    void this.pruneInactiveOutbox().catch(() => undefined);
  }

  private async pruneInactiveOutbox() {
    this.requireCurrent();
    const tx = this.db.transaction(["checkpoint", "sync_state", "sync_outbox"], "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    await this.requireBook(tx);
    if (!(await req(tx.objectStore("sync_state").get("main")))) {
      tx.objectStore("sync_outbox").clear();
    }
    await finished;
  }

  async readSync(): Promise<{ state: SyncState | null; outgoing: (Update & { id: number })[]; pending: string[] }> {
    this.requireCurrent();
    const tx = this.db.transaction(SYNC_BOOK_TABLES, "readonly");
    const [state, outgoing, pending] = await Promise.all([
      req(tx.objectStore("sync_state").get("main")) as Promise<SyncState | undefined>,
      req(tx.objectStore("sync_outbox").getAll()) as Promise<(Update & { id: number })[]>,
      req(tx.objectStore("sync_received").getAllKeys()) as Promise<string[]>,
      this.requireBook(tx),
    ]);
    return { state: state ?? null, outgoing: state ? outgoing : [], pending: pending.filter(pendingReceipt) };
  }

  async readSnapshot(expected: string): Promise<SnapshotMaintenance | null> {
    this.requireCurrent();
    const tx = this.db.transaction(SYNC_BOOK_TABLES);
    const state = tx.objectStore("sync_state");
    const [journal, snapshot, clean] = await Promise.all([
      req<SyncState | undefined>(state.get("main")),
      req<SnapshotMaintenance | undefined>(state.get("snapshot")),
      snapshotClean(tx),
      this.requireBook(tx),
    ]);
    return journal?.revision === expected && clean ? snapshot ?? {} : null;
  }

  /** Une réservation écrit les deux enveloppes et le numéro du prochain instantané ensemble. */
  async commitSnapshot(expected: string, snapshot: SnapshotMaintenance, bytes?: Uint8Array): Promise<string | null> {
    this.requireCurrent();
    const tx = this.db.transaction(SYNC_BOOK_TABLES, "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    try {
      await this.requireBook(tx);
      const state = tx.objectStore("sync_state");
      const current = await req<SyncState | undefined>(state.get("main"));
      if (current?.revision !== expected || (bytes && !(await snapshotClean(tx)))) {
        await finished;
        return null;
      }
      const revision = bytes ? syncRevision() : expected;
      if (bytes) state.put({ revision, bytes }, "main");
      state.put(snapshot, "snapshot");
      tx.commit?.();
      await finished;
      return revision;
    } catch (e) {
      try { tx.abort(); } catch { /* transaction déjà terminée */ }
      await finished.catch(() => undefined);
      throw e;
    }
  }

  async migrationReceipts(): Promise<Set<string>> {
    this.requireCurrent();
    const tx = this.db.transaction(["checkpoint", "sync_received"]);
    await this.requireBook(tx);
    return new Set<string>(await req(tx.objectStore("sync_received").getAllKeys()) as string[]);
  }

  async rotationKeys(book: string): Promise<Uint8Array | undefined> {
    this.requireCurrent();
    const tx = this.db.transaction(["checkpoint", "sync_state"]);
    await this.requireBook(tx);
    const saved = await req<RotationKeys | undefined>(tx.objectStore("sync_state").get("keys"));
    return saved?.book === book ? saved.chain : undefined;
  }

  /** Le nouveau coffre, la base et la différence à envoyer changent dans la même transaction. */
  async installRotation(keys: RotationKeys, base: Update[], rebase: (merged: Update[]) => { bytes: Uint8Array; schema: number }) {
    const target = this.core;
    await this.flush();
    await this.flushPages();
    this.requireCurrent(target);
    const generation = this.generation;
    const tx = this.db.transaction([...DOC_TABLES, ...SYNC_TABLES], "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    let observed = 0;
    try {
      await this.requireBook(tx);
      const state = tx.objectStore("sync_state");
      const previous = await req<RotationKeys | undefined>(state.get("keys"));
      if (previous && (previous.book !== keys.book || previous.chain.length >= keys.chain.length)) {
        throw Error(stockage.etatRotationModifie);
      }
      const { bytes, schema } = rebase([...await this.readDocuments(tx), ...base]);
      observed = await this.rememberSchema(tx, schema);
      this.writeDocuments(tx, base);
      state.put({ revision: syncRevision(), bytes }, "main");
      state.put(keys, "keys");
      state.delete("snapshot");
      tx.objectStore("sync_outbox").clear();
      const receipts = tx.objectStore("sync_received");
      receipts.clear();
      receipts.add(true, "transport");
      tx.commit?.();
      await finished;
    } catch (e) {
      try { tx.abort(); } catch { /* transaction déjà terminée */ }
      await finished.catch(() => undefined);
      throw e;
    }
    if (generation === this.generation) {
      this.applyRemote(target, base);
      this.notifySchema(observed, target);
    }
  }

  /** Une tête P13 est importée et mise en file une seule fois, même après un rechargement. */
  async importSyncArchive(id: string, updates: readonly Update[], schema = 0): Promise<void> {
    this.requireCurrent();
    const target = this.core, generation = this.generation;
    const tx = this.db.transaction(["journal", "checkpoint", "pjournal", "sync_outbox", "sync_received"], "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    let observed = 0;
    try {
      await this.requireBook(tx);
      const receipts = tx.objectStore("sync_received");
      if (await req(receipts.get(id))) {
        await finished;
        return;
      }
      observed = await this.rememberSchema(tx, schema);
      const persisted = await req<number | undefined>(tx.objectStore("checkpoint").get(SCHEMA)) ?? 0;
      this.writeDocuments(tx, updates, target.writable() && persisted <= target.supportedSchema());
      receipts.add(true, id);
      tx.commit?.();
      await finished;
    } catch (e) {
      try { tx.abort(); } catch { /* transaction déjà terminée */ }
      await finished.catch(() => undefined);
      throw e;
    }
    if (generation === this.generation) {
      this.applyRemote(target, updates);
      this.notifySchema(observed, target);
    }
  }

  async clearSync() {
    this.requireCurrent();
    const tx = this.db.transaction(SYNC_BOOK_TABLES, "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    await this.requireBook(tx);
    for (const table of SYNC_TABLES) tx.objectStore(table).clear();
    await finished;
  }

  /** État et mises à jour brutes, dans l'ordre de reprise du carnet. */
  async syncDocuments(): Promise<Update[]> {
    this.requireCurrent();
    const tx = this.db.transaction(DOC_TABLES);
    await this.requireBook(tx);
    return this.readDocuments(tx);
  }

  private async readDocuments(tx: IDBTransaction): Promise<Update[]> {
    const pages = tx.objectStore("pcheckpoint");
    const [book, journal, pageKeys, checkpoints, pageJournal] = await Promise.all([
      req<Checkpoint | undefined>(tx.objectStore("checkpoint").get("main")),
      req<Uint8Array[]>(tx.objectStore("journal").getAll()),
      req<IDBValidKey[]>(pages.getAllKeys()),
      req<Uint8Array[]>(pages.getAll()),
      req<{ doc: string; u: Uint8Array }[]>(tx.objectStore("pjournal").getAll()),
    ]);
    return [
      ...(book ? [{ doc: BOOK, bytes: book.state }] : []),
      ...journal.map(bytes => ({ doc: BOOK, bytes })),
      ...checkpoints.map((bytes, i) => ({ doc: String(pageKeys[i]), bytes })),
      ...pageJournal.map(({ doc, u }) => ({ doc, bytes: u })),
    ];
  }

  /** Persiste un tour P6 vérifié. Renvoie null si le stockage a changé depuis readSync. */
  async commitSync(change: SyncCommit): Promise<string | null> {
    this.requireCurrent();
    const target = this.core;
    const generation = this.generation;
    const tx = this.db.transaction([...DOC_TABLES, ...SYNC_TABLES], "readwrite", { durability: "strict" });
    const finished = done(tx);
    void finished.catch(() => undefined);
    const state = tx.objectStore("sync_state");
    const receipts = tx.objectStore("sync_received");
    const accepted: Update[] = [];
    let schema = 0;
    let revision: string;
    try {
      await this.requireBook(tx);
      const current = await req<SyncState | undefined>(state.get("main"));
      if ((current?.revision ?? null) !== change.expected) {
        await finished;
        return null;
      }
      const bytes = change.bootstrap ? change.bootstrap(await this.readDocuments(tx)) : change.bytes;
      if (!current) tx.objectStore("sync_outbox").clear(); // Le premier échange part de l'état local complet.
      for (const batch of change.received ?? []) {
        if (await req(receipts.get(batch.id))) continue;
        this.writeDocuments(tx, batch.updates);
        for (const update of batch.updates) accepted.push(update);
        receipts.add(true, batch.id);
      }
      for (const id of change.confirmed ?? []) receipts.delete(id);
      for (const id of change.sent ?? []) tx.objectStore("sync_outbox").delete(id);
      schema = await this.rememberSchema(tx, change.schema ?? 0);
      revision = syncRevision();
      state.put({ revision, bytes }, "main");
      tx.commit?.();
      await finished;
    } catch (e) {
      try { tx.abort(); } catch { /* transaction déjà terminée */ }
      await finished.catch(() => undefined);
      throw e;
    }
    if (generation === this.generation) {
      this.applyRemote(target, accepted);
      this.notifySchema(schema, target);
    }
    return revision;
  }

  private applyRemote(target: Core, accepted: readonly Update[]) {
    const notes = accepted.filter(u => u.doc === BOOK).map(u => u.bytes);
    if (notes.length) {
      target.apply(notes);
      this.journalSize += notes.length;
      this.broadcastBook(notes);
      this.o.onRemote?.();
    }
    const pages = new Map<string, Uint8Array[]>();
    for (const { doc, bytes } of accepted) {
      if (doc !== BOOK) {
        const group = pages.get(doc);
        if (group) group.push(bytes);
        else pages.set(doc, [bytes]);
      }
    }
    for (const [key, updates] of pages) {
      this.broadcastPage(key, updates);
      this.o.onRemotePage?.(key, updates);
    }
  }

  /** Toutes les pages qui ont quelque chose d'enregistré. */
  async pageKeys(tx?: IDBTransaction): Promise<string[]> {
    this.requireCurrent();
    tx ??= this.db.transaction(PAGE_TABLES);
    await this.requireBook(tx);
    const keys = new Set((await req(tx.objectStore("pcheckpoint").getAllKeys())) as string[]);
    // L'index fournit la clé de document sans cloner les mises à jour du journal.
    const scan = tx.objectStore("pjournal").index("doc").openKeyCursor(null, "nextunique");
    for (let cursor = await req(scan); cursor; cursor = await req(scan)) {
      keys.add(String(cursor.key));
      cursor.continue();
    }
    return [...keys].sort();
  }

  /** Récupère le journal et les gestes en attente à une même frontière d'écriture. */
  async scanRecoveryPages(visit: (key: string, updates: Uint8Array[]) => void) {
    this.requireCurrent();
    const generation = this.generation;
    const tx = this.db.transaction(PAGE_TABLES);
    const pending = new Map<string, Uint8Array[]>();
    for (const { groups } of this.pageWrites) {
      for (const [key, updates] of groups) {
        const batch = pending.get(key);
        if (batch) {
          for (const update of updates) batch.push(update);
        } else pending.set(key, updates.slice());
      }
    }
    const keys = new Set([...await this.pageKeys(tx), ...pending.keys()]);
    for (const key of keys) {
      const saved = await this.readPageUpdates(tx, key);
      if (generation !== this.generation) throw Error(stockage.pageChangee);
      visit(key, saved.concat(pending.get(key) ?? []));
    }
    if (generation !== this.generation) throw Error(stockage.pageChangee);
  }

  flushPages(): Promise<void> {
    if (this.stale) return Promise.reject(Error(stockage.carnetRemplace));
    if (this.pageFlushing) return this.pageFlushing;
    if (!this.pageWrites.length) return Promise.resolve();
    const generation = this.generation;
    this.pageFlushing = Promise.resolve().then(() => this.persistPendingPages(generation));
    this.updateSaveState();
    return this.pageFlushing;
  }

  async flushAll(): Promise<void> {
    await Promise.all([this.flush(), this.flushPages()]);
  }

  /** Échange le carnet sur disque en une fois. Le carnet ouvert reste valide si l'écriture échoue. */
  async replaceArchive(core: Core, archive: ArchiveDocuments, expected: Core) {
    this.requireCurrent(expected);
    await this.flushAll();
    this.requireCurrent(expected);
    if (this.flushing || this.pageFlushing || this.pending.length || this.pageWrites.length) {
      throw Error(stockage.pageChangee);
    }

    this.replacing = true;
    const bookId = crypto.randomUUID();
    try {
      const tx = this.db.transaction([...DOC_TABLES, ...SYNC_TABLES], "readwrite", { durability: "strict" });
      const finished = done(tx);
      void finished.catch(() => undefined);
      try {
        await this.requireBook(tx);
        const saved = await req<number | undefined>(tx.objectStore("checkpoint").get(SCHEMA)) ?? 0;
        const version = Math.max(expected.schema(), saved);
        if (version > expected.supportedSchema()) throw new UnsupportedSchemaError(version);
        await this.clearTables(tx, true, bookId);
        await this.rememberSchema(tx, core.schema());
        this.writeDocuments(tx, archiveUpdates(archive));
        if (core.writable()) this.queueLocal(tx, BOOK, [archive.update]);
        tx.commit?.();
        await finished;
      } catch (e) {
        try { tx.abort(); } catch { /* transaction déjà terminée */ }
        await finished.catch(() => undefined);
        if (e instanceof UnsupportedSchemaError) this.notifySchema(e.schema, expected);
        throw e;
      }

      this.generation++;
      this.core = core;
      this.bookId = bookId;
      this.journalSize = 1;
      this.readThrough = 0;
      this.outboxWrites = 0;
      this.setState("idle");
    } finally { this.replacing = false; }
  }

  private async clearTables(tx: IDBTransaction, keepLink: boolean, bookId: string) {
    const keys = keepLink ? await req<RotationKeys | undefined>(tx.objectStore("sync_state").get("keys")) : undefined;
    for (const n of [...DOC_TABLES, ...SYNC_TABLES]) tx.objectStore(n).clear();
    tx.objectStore("checkpoint").put(bookId, BOOK_ID);
    if (keys) {
      tx.objectStore("sync_state").put(keys, "keys");
      tx.objectStore("sync_received").add(true, "transport");
    }
  }

  /** Efface le carnet stocké (« Vider le carnet »). Le core doit être remplacé par un neuf. */
  async clear(core: Core, keepLink = false): Promise<void> {
    this.requireCurrent();
    this.generation++;
    this.pending = [];
    for (const write of this.pageWrites) write.attempt?.reject(Error(stockage.pageChangee));
    this.pageWrites = [];
    this.bookError = this.pageError = undefined;
    this.lastError = null;
    this.replacing = true;
    const bookId = crypto.randomUUID();
    try {
      const tx = this.db.transaction([...DOC_TABLES, ...SYNC_TABLES], "readwrite", { durability: "strict" });
      const finished = done(tx);
      void finished.catch(() => undefined);
      try {
        await this.requireBook(tx);
        await this.clearTables(tx, keepLink, bookId);
        tx.commit?.();
        await finished;
      } catch (e) {
        try { tx.abort(); } catch { /* transaction déjà terminée */ }
        await finished.catch(() => undefined);
        throw e;
      }
      this.core = core;
      this.bookId = bookId;
      this.journalSize = 0;
      this.readThrough = 0;
      this.setState("idle");
    } finally { this.replacing = false; }
  }

  get waiting() {
    return this.pending.length;
  }

  close() {
    this.channel?.close();
    this.pageChannel?.close();
    this.channel = this.pageChannel = null;
    this.db.close();
  }

  private updateSaveState() {
    if (this.stale) return;
    const error = this.bookError ?? this.pageError;
    this.lastError = error ? error.cause : null;
    if (error) this.setState("error", error.cause);
    else if (this.pending.length || this.flushing || this.pageWrites.length || this.pageFlushing) this.setState("saving");
    else this.setState(this.writable() ? "saved" : "idle");
  }

  private setState(s: SaveState, e?: unknown) {
    if (s === this.state) return;
    this.state = s;
    this.o.onState?.(s, e);
  }
}
