/**
 * Carnet — les pages graphiques ouvertes (P4b) : un document par bloc, chargé à la première
 * apparition du bloc, enregistré à chaque geste, rafraîchi quand un autre onglet dessine.
 */
import { createPage, type PageCore, type PageItem } from "./core.ts";
import type { Store } from "./store.ts";
import { stockage } from "./textes.ts";

const CACHE_LIMIT = 16;
type Open = {
  page: PageCore;
  status: "loading" | "ready" | "failed";
  loading: Promise<void>;
  last: number;
  inUse: number;
  items?: PageItem[];
};

export class Pages {
  private docs = new Map<string, Open>();
  private visible = new Set<string>();
  private pruneTimer: ReturnType<typeof setTimeout> | undefined;
  private epoch = 0;
  private store: Store;
  private onChange: (key: string) => void;

  constructor(store: Store, onChange: (key: string) => void) {
    this.store = store;
    this.onChange = onChange;
  }

  /** La page d'un bloc ; son chargement part au premier appel, puis `onChange(key)`. */
  private open(key: string): Open {
    let o = this.docs.get(key);
    if (!o) {
      const page = createPage();
      const store = this.store;
      const loading = store.readPageChanges([[key]]).then(async ([saved]) => {
        if (this.docs.get(key) !== fresh) return;
        if (saved) {
          if (saved.updates.length) page.apply(saved.updates);
          fresh.last = saved.last;
          await store.observeSchema(page.schema());
        }
        if (this.docs.get(key) !== fresh) return;
        fresh.items = undefined;
        fresh.status = "ready";
        if (!page.isEmpty()) this.onChange(key);
      });
      const fresh: Open = { page, status: "loading", loading, last: 0, inUse: 0 };
      o = fresh;
      void loading.then(() => this.schedulePrune(), e => {
        fresh.status = "failed";
        this.schedulePrune();
        console.warn("[carnet] page illisible", key, e);
      });
    }
    this.docs.delete(key);
    this.docs.set(key, o);
    this.schedulePrune();
    return o;
  }

  items(key: string): PageItem[] {
    this.open(key);
    return this.cachedItems(key);
  }

  /** Aperçu d'une page déjà ouverte, sans lecture disque ni modification de l'ordre du cache. */
  cachedItems(key: string): PageItem[] {
    const o = this.docs.get(key);
    return o?.status === "ready" ? (o.items ??= o.page.items()) : [];
  }

  isReady(key: string): boolean {
    return this.docs.get(key)?.status === "ready";
  }

  setVisible(keys: Iterable<string>) {
    this.visible = new Set(keys);
    this.schedulePrune();
  }

  schedulePrune() {
    if (this.docs.size <= CACHE_LIMIT || this.pruneTimer !== undefined) return;
    // Laisser les continuations de lecture et les gestes déjà engagés démarrer avant d'évincer.
    this.pruneTimer = setTimeout(() => {
      this.pruneTimer = undefined;
      for (const [key, item] of this.docs) {
        if (this.docs.size <= CACHE_LIMIT) break;
        if (this.visible.has(key) || item.status === "loading" || item.inUse || this.store.hasPendingPage(key)) continue;
        this.docs.delete(key);
        item.page.free();
      }
    }, 0);
  }

  private async whileInUse<T>(items: readonly Open[], work: () => Promise<T>): Promise<T> {
    for (const item of items) item.inUse++;
    try { return await work(); }
    finally {
      for (const item of items) item.inUse--;
      this.schedulePrune();
    }
  }

  async ready(key: string) {
    const o = this.open(key);
    if (o.status !== "ready") await o.loading;
    if (this.docs.get(key) !== o) throw Error(stockage.pageChangee);
    this.store.requireWritable(o.page.schema());
  }

  async readyTogether(keys: readonly string[]) {
    const opened = keys.map(key => this.open(key));
    await this.whileInUse(opened, () => Promise.all(keys.map(key => this.ready(key))));
    if (keys.some((key, index) => this.docs.get(key) !== opened[index])) throw Error(stockage.pageChangee);
  }

  /** Un geste sur une page : appliqué, enregistré, diffusé. */
  mutate<T>(key: string, fn: (p: PageCore) => T): T {
    return this.mutateTogether([key], fn);
  }

  mutateTogether<T>(keys: readonly string[], fn: (...pages: PageCore[]) => T): T {
    const opened = keys.map(key => {
      const o = this.open(key);
      if (o.status !== "ready") throw Error(stockage.pageEnChargement);
      this.store.requireWritable(o.page.schema());
      return o;
    });
    const r = fn(...opened.map(o => o.page));
    for (const o of opened) o.items = undefined;
    void this.whileInUse(opened, () => this.store.commitPages(opened.map((o, i) => [keys[i]!, o.page]))).catch(() => undefined);
    return r;
  }

  reloadRefused(keys: ReadonlySet<string>) {
    for (const key of keys) {
      const o = this.docs.get(key);
      if (!o) continue;
      this.docs.delete(key);
      const free = () => o.page.free();
      if (o.status === "loading") void o.loading.then(free, free);
      else free();
      const saved = this.open(key);
      void saved.loading.then(() => {
        if (this.docs.get(key) === saved && saved.page.isEmpty()) this.onChange(key);
      }).catch(() => undefined);
    }
  }

  /** Une commande qui doit confirmer l'écriture avant de passer à l'étape suivante. */
  async mutateSaved(key: string, fn: (page: PageCore) => boolean) {
    const o = this.open(key);
    if (o.status !== "ready") await o.loading;
    if (this.docs.get(key) !== o) return false;
    this.store.requireWritable(o.page.schema());
    if (!fn(o.page)) return false;
    o.items = undefined;
    await this.whileInUse([o], async () => {
      await this.store.commitPage(key, o.page);
      if (this.store.hasPendingPage(key)) await this.store.flushPages();
      if (this.docs.get(key) !== o) throw Error(stockage.pageChangee);
    });
    this.onChange(key);
    return true;
  }

  /** Mises à jour d'un autre onglet. Une page pas encore ouverte ici les lira dans le stockage. */
  remote(key: string, updates: Uint8Array[]) {
    const o = this.docs.get(key);
    if (!o) return;
    o.page.apply(updates);
    o.items = undefined;
    if (o.status === "ready") this.onChange(key);
  }

  /** Rattrape les notifications perdues pour les pages en cache, sans en ouvrir d'autres. */
  async refreshOpened() {
    const epoch = this.epoch, store = this.store;
    const opened = new Map([...this.docs].filter(([, doc]) => doc.status === "ready"));
    const changed = await store.readPageChanges([...opened].map(([key, doc]) => [key, doc.last]));
    this.requireCurrent(epoch);
    let schema = 0;
    for (const { key, last, updates } of changed) {
      const doc = opened.get(key);
      if (!doc || this.docs.get(key) !== doc || last <= doc.last) continue;
      if (!updates.length) continue;
      doc.page.apply(updates);
      doc.last = last;
      doc.items = undefined;
      schema = Math.max(schema, doc.page.schema());
      this.onChange(key);
    }
    await store.observeSchema(schema);
  }

  get cacheSize() { return this.docs.size; }
  get generation() { return this.epoch; }

  private requireCurrent(epoch: number) {
    if (this.epoch !== epoch) throw Error(stockage.pageChangee);
  }

  /** Les opérations de lecture n'ouvrent pas la page dans le cache d'édition. */
  private async read<T>(key: string, epoch: number, select: (page: PageCore) => T): Promise<T> {
    this.requireCurrent(epoch);
    const opened = this.docs.get(key);
    if (opened) {
      if (opened.status !== "ready") await opened.loading;
      this.requireCurrent(epoch);
      if (this.docs.get(key) === opened) return select(opened.page);
    }
    const temp = createPage();
    try {
      await this.store.loadPage(key, temp);
      this.requireCurrent(epoch);
      const current = this.docs.get(key);
      return select(current?.status === "ready" ? current.page : temp);
    } finally { temp.free(); }
  }

  readItems(key: string): Promise<PageItem[]> {
    return this.read(key, this.epoch, page => page.items());
  }

  private async scanSaved(visit: (page: PageCore, key: string) => void) {
    const epoch = this.epoch;
    const keys = await this.store.pageKeys();
    this.requireCurrent(epoch);
    for (const key of keys) await this.read(key, epoch, page => visit(page, key));
    this.requireCurrent(epoch);
  }

  async savedMedia(): Promise<Set<string>> {
    const media = new Set<string>();
    await this.scanSaved(page => {
      for (const sha of page.media()) media.add(sha);
    });
    return media;
  }

  async snapshot(withMedia: boolean, recoverPending = false) {
    const pages = new Map<string, Uint8Array>();
    const media = new Set<string>();
    const collect = (page: PageCore, key: string) => {
      if (withMedia) for (const sha of page.media()) media.add(sha);
      if (!page.isEmpty()) pages.set(key, page.encodeState());
    };
    if (recoverPending) {
      const epoch = this.epoch;
      await this.store.scanRecoveryPages((key, updates) => {
        this.requireCurrent(epoch);
        const page = createPage();
        try {
          page.apply(updates);
          collect(page, key);
        } finally { page.free(); }
      });
      this.requireCurrent(epoch);
    } else await this.scanSaved(collect);
    return { pages, media };
  }

  /** Carnet vidé : on oublie les pages ouvertes. */
  reset(store: Store) {
    ++this.epoch;
    clearTimeout(this.pruneTimer);
    this.pruneTimer = undefined;
    this.visible.clear();
    for (const o of this.docs.values()) {
      const free = () => o.page.free();
      if (o.status === "loading") void o.loading.then(free, free);
      else free();
    }
    this.docs.clear();
    this.store = store;
  }
}
