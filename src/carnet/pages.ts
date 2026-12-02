/**
 * Carnet — les pages graphiques ouvertes (P4b) : un document par bloc, chargé à la première
 * apparition du bloc, enregistré à chaque geste, rafraîchi quand un autre onglet dessine.
 */
import { createPage, type PageCore, type PageItem } from "./core.ts";
import { UnsupportedSchemaError, type Store, type UpdateOrigin } from "./store.ts";
import { stockage } from "./textes.ts";

type Open = { page: PageCore; loaded: boolean; loading: Promise<void>; items?: PageItem[]; unsaved?: Uint8Array[] };

export class Pages {
  private docs = new Map<string, Open>();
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
      const loading = this.store.loadPage(key, page).then(() => {
        fresh.items = undefined;
        fresh.loaded = true;
        if (!page.isEmpty()) this.onChange(key);
      });
      const fresh: Open = { page, loaded: false, loading };
      o = fresh;
      this.docs.set(key, fresh);
      void loading.catch(e => console.warn("[carnet] page illisible", key, e));
    }
    return o;
  }

  items(key: string): PageItem[] {
    const o = this.open(key);
    return o.loaded ? (o.items ??= o.page.items()) : [];
  }

  async ready(key: string) {
    const o = this.open(key);
    if (!o.loaded) await o.loading;
    if (this.docs.get(key) !== o) throw Error(stockage.pageChangee);
    this.store.requireWritable(o.page.schema());
  }

  /** Un geste sur une page : appliqué, enregistré, diffusé. */
  mutate<T>(key: string, fn: (p: PageCore) => T): T {
    return this.mutateTogether([key], fn);
  }

  mutateTogether<T>(keys: readonly string[], fn: (...pages: PageCore[]) => T): T {
    const opened = keys.map(key => {
      const o = this.open(key);
      if (!o.loaded) throw Error(stockage.pageEnChargement);
      this.store.requireWritable(o.page.schema());
      return o;
    });
    const r = fn(...opened.map(o => o.page));
    for (const o of opened) o.items = undefined;
    void this.store.commitPages(opened.map((o, i) => [keys[i]!, o.page])).catch(e => {
      for (const [i, o] of opened.entries()) this.reloadRefused(keys[i]!, o, e);
    });
    return r;
  }

  private reloadRefused(key: string, o: Open, error: unknown) {
    if (!(error instanceof UnsupportedSchemaError) || this.docs.get(key) !== o) return;
    this.docs.delete(key);
    o.page.free();
    const saved = this.open(key);
    void saved.loading.then(() => {
      if (this.docs.get(key) === saved && saved.page.isEmpty()) this.onChange(key);
    }).catch(() => undefined);
  }

  /** Une commande qui doit confirmer l'écriture avant de passer à l'étape suivante. */
  async mutateSaved(key: string, fn: (page: PageCore) => boolean) {
    const o = this.open(key);
    if (!o.loaded) await o.loading;
    if (this.docs.get(key) !== o) return false;
    this.store.requireWritable(o.page.schema());
    if (!fn(o.page)) return false;
    o.items = undefined;
    const updates = [...(o.unsaved ?? []), ...o.page.takeUpdates()];
    o.unsaved = updates;
    try { await this.store.appendPage(key, updates); }
    catch (e) { this.reloadRefused(key, o, e); throw e; }
    o.unsaved = undefined;
    this.onChange(key);
    return true;
  }

  /** Mises à jour d'un autre onglet. Une page pas encore ouverte ici les lira dans le stockage. */
  remote(key: string, updates: Uint8Array[]) {
    const o = this.docs.get(key);
    if (!o) return;
    o.page.apply(updates);
    o.items = undefined;
    if (o.loaded) this.onChange(key);
  }

  /** Toutes les pages enregistrées, chargées (sauvegarde). */
  async all(): Promise<Map<string, PageCore>> {
    const out = new Map<string, PageCore>();
    for (const key of await this.store.pageKeys()) {
      const o = this.open(key);
      if (!o.loaded) {
        await o.loading;
      }
      out.set(key, o.page);
    }
    return out;
  }

  /** Une page restaurée d'une sauvegarde : appliquée et enregistrée telle quelle. */
  restore(key: string, update: Uint8Array, origin: UpdateOrigin = "local") {
    const o = this.open(key);
    o.page.apply([update]);
    o.items = undefined;
    const schema = o.page.schema();
    return (async () => {
      await this.store.observeSchema(schema);
      if (this.docs.get(key) !== o) return;
      await this.store.appendPage(key, [update], origin);
      if (o.loaded) this.onChange(key);
    })();
  }

  /** Carnet vidé : on oublie les pages ouvertes. */
  reset(store: Store) {
    for (const o of this.docs.values()) o.page.free();
    this.docs.clear();
    this.store = store;
  }
}
