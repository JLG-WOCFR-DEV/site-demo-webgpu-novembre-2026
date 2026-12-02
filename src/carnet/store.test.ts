/**
 * Persistance de Carnet, dans Node : le vrai core (wasm) et IndexedDB simulé (fake-indexeddb).
 * Ce qui compte : rien de ce qui a été enregistré ne se perd, ni à la réouverture, ni à la
 * compaction, ni quand deux onglets écrivent le même journal.
 */
import "fake-indexeddb/auto";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore, createPage, dayPlace, type Core } from "./core.ts";
import { openDb, Store, UnsupportedSchemaError, type SnapshotPacket } from "./store.ts";
import { Pages } from "./pages.ts";

const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
const core = () => createCore(wasm);
let n = 0;
const fresh = () => `carnet-test-${n++}`;
const texts = (c: Core) => c.all().map((e) => e.text).sort();

async function countRows(name: string, table: string) {
  const db = await openDb(name);
  try {
    const request = db.transaction(table).objectStore(table).count();
    return await new Promise<number>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

describe("store", () => {
  test("l’éviction protège les pages affichées et les écritures jusqu’à leur confirmation", async t => {
    const book = await core();
    const { store } = await Store.open(book, { name: fresh(), broadcast: false });
    const pages = new Pages(store, () => undefined);
    const key = (n: number) => `day:2031-03-${String(n).padStart(2, "0")}`;
    const turn = () => new Promise(resolve => setTimeout(resolve, 0));
    const add = IDBObjectStore.prototype.add;
    const fault = t.mock.method(IDBObjectStore.prototype, "add", function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
      if (this.name === "pjournal" && args[0].doc === key(3)) throw Error("quota");
      return add.apply(this, args);
    });
    try {
      pages.setVisible([key(1)]);
      await pages.readyTogether([key(1), key(2), key(3)]);
      pages.mutate(key(2), p => p.addSticker("pomme", "", 1, 1, 200, 0, 1));
      pages.mutate(key(3), p => p.addSticker("pomme", "", 1, 1, 200, 0, 1));
      assert.ok(store.hasPendingPage(key(2)) && store.hasPendingPage(key(3)));
      await assert.rejects(store.flushPages(), /quota/);
      assert.equal(pages.items(key(3)).length, 1);
      for (let i = 4; i <= 25; i++) await pages.ready(key(i));
      await turn();
      assert.equal(pages.cacheSize, 16);
      assert.ok(pages.isReady(key(1)) && pages.isReady(key(3)));
      assert.equal(pages.isReady(key(2)), false);
      assert.equal(pages.isReady(key(4)), false);
      fault.mock.restore();
      await store.flushPages();
      await pages.ready(key(26));
      await turn();
      assert.equal(pages.isReady(key(3)), false);
      await pages.readyTogether([key(2), key(3)]);
      for (const k of [key(2), key(3)]) assert.equal(pages.items(k).length, 1);
    } finally { pages.reset(store); store.close(); book.free(); }
  });

  test("la reprise garde un déplacement atomique et envoie chaque geste une seule fois", async t => {
    const name = fresh(), book = await core();
    const { store } = await Store.open(book, { name, broadcast: false });
    const source = createPage(), destination = createPage(), next = createPage(), read = createPage();
    const pages = new Pages(store, () => undefined), photo = "a".repeat(64);
    const from = "day:2031-02-01", to = "day:2031-02-02", later = "day:2031-02-03";
    try {
      const sticker = source.addSticker("pomme", "", 1, 1, 200, 0, 1);
      await store.commitPage(from, source);
      source.deleteItem(sticker);
      destination.addPhoto(photo, 1, false, 2, 1, 200, 0, 1);
      next.addSticker("pomme", "", 3, 1, 200, 0, 1);
      const add = IDBObjectStore.prototype.add;
      const fault = t.mock.method(IDBObjectStore.prototype, "add", function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
        const request = add.apply(this, args);
        if (this.name === "pjournal" && args[0].doc === to) throw Error("quota");
        return request;
      });
      const move = store.commitPages([[from, source], [to, destination]]);
      const another = store.commitPage(later, next);
      await Promise.all([assert.rejects(move, /quota/), assert.rejects(another, /quota/)]);
      assert.deepEqual(await store.pageKeys(), [from]);
      assert.equal(await countRows(name, "pjournal"), 1);
      assert.equal(await countRows(name, "sync_outbox"), 1);
      await store.loadPage(from, read);
      assert.equal(read.items().length, 1);

      const recovery = await pages.snapshot(true, true);
      assert.deepEqual([...recovery.pages.keys()], [from, to, later]);
      assert.deepEqual([...recovery.media], [photo]);
      read.apply([recovery.pages.get(from)!]);
      assert.equal(read.items().length, 0, "la suppression sur la page source fait partie de la copie");
      read.apply([recovery.pages.get(to)!]);
      assert.equal(read.items()[0]?.type, "photo");
      assert.equal(pages.cacheSize, 0);
      assert.equal(await countRows(name, "pjournal"), 1);
      assert.equal(await countRows(name, "sync_outbox"), 1);

      book.add(dayPlace("2031-02-01"), { kind: "note", text: "Une note écrite entre deux tentatives" });
      store.commit();
      await store.flush();
      assert.equal(store.state, "error");
      assert.match(String(store.lastError), /quota/);

      fault.mock.restore();
      await Promise.all([store.flushAll(), store.flushAll()]);
      assert.equal(store.state, "saved");
      assert.deepEqual(await store.pageKeys(), [from, to, later]);
      assert.equal(await countRows(name, "pjournal"), 4);
      assert.equal(await countRows(name, "sync_outbox"), 5);
      const persisted = createPage();
      try {
        await store.loadPage(from, persisted);
        assert.equal(persisted.items().length, 0);
        await store.loadPage(to, persisted);
        assert.equal(persisted.items().length, 1);
      } finally { persisted.free(); }
    } finally { for (const doc of [source, destination, next, read, book]) doc.free(); store.close(); }
  });

  test("les lectures de fond gardent seulement les pages ouvertes dans le cache", async () => {
    const book = await core();
    const { store } = await Store.open(book, { name: fresh(), broadcast: false });
    const pages = new Pages(store, () => undefined);
    const days = ["day:2031-03-01", "day:2031-03-02"];
    const source = createPage(), photo = "a".repeat(64);
    try {
      source.addPhoto(photo, 1, false, 1, 1, 200, 0, 1);
      const state = source.encodeState();
      for (const key of days) await store.appendPage(key, [state, state]);
      assert.deepEqual(await store.pageKeys(), days);
      assert.equal((await pages.readItems(days[0]!)).length, 1);
      assert.deepEqual([...await pages.savedMedia()], [photo]);
      assert.equal(pages.cacheSize, 0);

      await pages.ready(days[0]!);
      const snapshot = await pages.snapshot(true);
      assert.deepEqual([...snapshot.pages.keys()], days);
      assert.deepEqual([...snapshot.media], [photo]);
      assert.equal(pages.cacheSize, 1);
      assert.deepEqual([...await pages.savedMedia()], [photo]);

      const reading = pages.readItems(days[1]!);
      const opening = pages.ready(days[1]!);
      pages.reset(store);
      await Promise.all([assert.rejects(reading, /page a changé/), assert.rejects(opening, /page a changé/)]);
      assert.equal(pages.cacheSize, 0);
    } finally { pages.reset(store); source.free(); store.close(); book.free(); }
  });

  test("une archive fusionne les notes, les pages et la file de synchronisation à la même écriture", async t => {
    const name = fresh(), original = await core(), incoming = await core(), reopened = await core();
    const changed: string[] = [];
    const { store } = await Store.open(original, { name, broadcast: false, onRemotePage: key => changed.push(key) });
    const page = createPage(), day = "2031-02-01", first = "day:2031-02-01", last = "day:2031-02-02";
    try {
      await store.commitSync({ expected: null, bytes: Uint8Array.of(1) });
      original.add(dayPlace(day), { text: "Note locale" });
      store.commit();
      await store.flush();
      incoming.add(dayPlace(day), { text: "Note importée" });
      page.addSticker("pomme", "", 1, 1, 200, 0, 1);
      const state = page.encodeState();
      const archive = { update: incoming.encodeState(), pages: new Map([[first, state], [last, state]]) };
      const add = IDBObjectStore.prototype.add;
      const fault = t.mock.method(IDBObjectStore.prototype, "add", function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
        const request = add.apply(this, args);
        if (this.name === "pjournal" && args[0].doc === last) throw Error("quota");
        return request;
      });
      await assert.rejects(store.mergeArchive(archive, incoming.schema(), "local", original), /quota/);
      assert.deepEqual(texts(original), ["Note locale"]);
      assert.deepEqual(changed, []);
      assert.deepEqual(await store.pageKeys(), []);
      assert.deepEqual((await store.readSync()).outgoing.map(u => u.doc), ["notebook"]);
      const onDisk = (await Store.open(reopened, { name, broadcast: false })).store;
      onDisk.close();
      assert.deepEqual(texts(reopened), ["Note locale"]);

      fault.mock.restore();
      await store.mergeArchive(archive, incoming.schema(), "local", original);
      assert.deepEqual(texts(original), ["Note importée", "Note locale"]);
      assert.deepEqual(changed, [first, last]);
      assert.deepEqual(await store.pageKeys(), [first, last]);
      const outgoing = ["notebook", "notebook", first, last];
      assert.deepEqual((await store.readSync()).outgoing.map(u => u.doc), outgoing);
      await store.mergeArchive(archive, incoming.schema(), "remote", original);
      assert.deepEqual(texts(original), ["Note importée", "Note locale"]);
      assert.deepEqual((await store.readSync()).outgoing.map(u => u.doc), outgoing);
    } finally { store.close(); page.free(); original.free(); incoming.free(); reopened.free(); }
  });

  test("un import local refuse un schéma plus récent écrit après la préparation", async () => {
    const name = fresh(), original = await core(), peer = await core(), incoming = await core();
    const { store } = await Store.open(original, { name, broadcast: false });
    const { store: other } = await Store.open(peer, { name, broadcast: false });
    try {
      incoming.add(dayPlace("2031-02-01"), { text: "Note à importer" });
      const archive = { update: incoming.encodeState(), pages: new Map() };
      await other.observeSchema(original.supportedSchema() + 1);
      assert.equal(original.writable(), true, "l'onglet n'a pas encore reçu le nouveau schéma");
      await assert.rejects(store.mergeArchive(archive, incoming.schema(), "local", original, { writable: true }), UnsupportedSchemaError);
      assert.deepEqual(texts(original), []);
      assert.equal(await countRows(name, "journal"), 0);
      assert.equal(await countRows(name, "sync_outbox"), 0);
    } finally { store.close(); other.close(); original.free(); peer.free(); incoming.free(); }
  });

  test("un retour à une version conserve le carnet et son lien si la transaction échoue", async t => {
    const name = fresh(), original = await core(), next = await core(), reopened = await core();
    const { store } = await Store.open(original, { name, broadcast: false });
    const page = createPage(), previousKey = "day:2031-02-01", nextKey = "day:2031-02-02";
    const keys = { book: "carnet-versions", chain: new Uint8Array(64).fill(11) };
    try {
      await store.installRotation(keys, [], () => ({ bytes: Uint8Array.of(7), schema: 0 }));
      original.add(dayPlace("2031-02-01"), { text: "Note d’avant" });
      store.commit();
      page.addSticker("pomme", "", 1, 1, 200, 0, 1);
      await store.commitPage(previousKey, page);
      await store.flushAll();
      const linked = await store.readSync();
      next.add(dayPlace("2031-02-02"), { text: "Note de la version" });
      const archive = { update: next.encodeState(), pages: new Map([[nextKey, page.encodeState()]]) };
      const add = IDBObjectStore.prototype.add;
      const fault = t.mock.method(IDBObjectStore.prototype, "add", function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
        if (this.name === "pjournal" && args[0].doc === nextKey) throw Error("quota");
        return add.apply(this, args);
      });
      await assert.rejects(store.replaceArchive(next, archive, original), /quota/);
      assert.deepEqual(texts(original), ["Note d’avant"]);
      assert.deepEqual(await store.pageKeys(), [previousKey]);
      assert.deepEqual(await store.readSync(), linked);
      assert.deepEqual(await store.rotationKeys(keys.book), keys.chain);

      fault.mock.restore();
      await store.replaceArchive(next, archive, original);
      assert.deepEqual(await store.pageKeys(), [nextKey]);
      assert.deepEqual(await store.rotationKeys(keys.book), keys.chain);
      assert.ok((await store.migrationReceipts()).has("transport"));
      const onDisk = (await Store.open(reopened, { name, broadcast: false })).store;
      onDisk.close();
      assert.deepEqual(texts(reopened), ["Note de la version"]);
    } finally { store.close(); page.free(); original.free(); next.free(); reopened.free(); }
  });

  test("un nouveau schéma refuse les écritures locales en attente sans bloquer la réception", async t => {
    const name = fresh(), one = await core(), two = await core();
    const a = (await Store.open(one, { name, broadcast: false })).store;
    const b = (await Store.open(two, { name, broadcast: false, onPagesRefused: keys => pages.reloadRefused(keys) })).store;
    const pages = new Pages(b, () => undefined), key = "day:2026-12-01";
    const source = createPage();
    try {
      assert.throws(() => pages.mutate(key, () => assert.fail("page pas encore chargée")), /se charge/);
      await pages.ready(key);
      const add = IDBObjectStore.prototype.add;
      const fault = t.mock.method(IDBObjectStore.prototype, "add", function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
        if (this.name === "pjournal") throw Error("quota");
        return add.apply(this, args);
      });
      pages.mutate(key, p => p.addSticker("pomme", "", 1, 1, 200, 0, 1));
      await assert.rejects(b.flushPages(), /quota/);
      assert.equal(pages.items(key).length, 1);
      fault.mock.restore();
      source.addSticker("pomme", "", 1, 1, 200, 0, 1);
      const version = one.supportedSchema() + 1;
      const revision = await a.commitSync({ expected: null, bytes: Uint8Array.of(1), schema: version });
      assert.ok(revision);
      assert.equal(two.writable(), true, "le second onglet n’a reçu aucun message");
      await b.flushPages();
      assert.equal(two.schema(), version);
      assert.equal(b.hasPendingPage(key), false);
      assert.deepEqual(await pages.readItems(key), []);
      assert.equal(await countRows(name, "pjournal"), 0);

      await a.commitSync({ expected: revision, bytes: Uint8Array.of(2), received: [{ id: "photo", updates: [{ doc: key, bytes: source.encodeState() }] }] });
      const read = createPage();
      try {
        await b.loadPage(key, read);
        assert.equal(read.items().length, 1);
      } finally { read.free(); }
      assert.throws(() => pages.mutate(key, () => assert.fail("carnet trop récent")), /schéma/);
      const reopened = await core();
      const locked = (await Store.open(reopened, { name, broadcast: false })).store;
      try { assert.equal(reopened.schema(), version); }
      finally { locked.close(); reopened.free(); }
    } finally { pages.reset(b); source.free(); a.close(); b.close(); one.free(); two.free(); }
  });

  test("un onglet qui manque le remplacement ne peut plus lire ni écrire le nouveau carnet", async () => {
    const name = fresh(), original = await core(), next = await core(), empty = await core();
    const { store } = await Store.open(original, { name, broadcast: false });
    const old: { book: Core; store: Store }[] = [];
    const page = createPage(), day = "2031-02-01", key = "day:" + day;
    let warned = 0;
    const openPeer = async () => {
      const book = await core();
      const opened = await Store.open(book, { name, broadcast: false, onBookReplaced: () => warned++ });
      const peer = { book, store: opened.store };
      old.push(peer);
      return peer;
    };
    try {
      original.add(dayPlace(day), { text: "Ancien carnet" });
      store.commit();
      await store.flush();
      const [writer, drawing, relay, reader, resetter] = await Promise.all(Array.from({ length: 5 }, () => openPeer()));
      next.add(dayPlace(day), { text: "Version restaurée" });
      await store.replaceArchive(next, { update: next.encodeState(), pages: new Map() }, original);

      writer!.book.add(dayPlace(day), { text: "Saisie de l’ancien onglet" });
      writer!.store.commit();
      await assert.rejects(writer!.store.flush(), /remplacé dans un autre onglet/);
      assert.equal(writer!.store.state, "idle");
      assert.equal(writer!.store.writable(), false);
      assert.deepEqual(texts(writer!.book), ["Ancien carnet", "Saisie de l’ancien onglet"]);

      page.addSticker("pomme", "", 1, 1, 200, 0, 1);
      await assert.rejects(drawing!.store.commitPage(key, page), /remplacé dans un autre onglet/);
      await assert.rejects(relay!.store.commitSync({ expected: null, bytes: Uint8Array.of(1) }), /remplacé dans un autre onglet/);
      await assert.rejects(reader!.store.load(), /remplacé dans un autre onglet/);
      await assert.rejects(resetter!.store.clear(resetter!.book), /remplacé dans un autre onglet/);
      assert.equal(warned, 5);
      assert.deepEqual(texts(reader!.book), ["Ancien carnet"]);
      assert.deepEqual(await store.pageKeys(), []);
      assert.equal((await store.readSync()).state, null);
      const reopened = await openPeer();
      assert.deepEqual(texts(reopened.book), ["Version restaurée"]);

      await store.clear(empty);
      reopened.book.add(dayPlace(day), { text: "Saisie après effacement" });
      reopened.store.commit();
      await assert.rejects(reopened.store.flush(), /remplacé dans un autre onglet/);
      assert.equal(await store.load(), true);
    } finally {
      for (const peer of old) { peer.store.close(); peer.book.free(); }
      store.close(); page.free(); original.free(); next.free(); empty.free();
    }
  });

  test("un message retardé ne mélange pas deux carnets", { timeout: 5000 }, async () => {
    const name = fresh(), original = await core(), next = await core(), reopened = await core();
    const { store } = await Store.open(original, { name, broadcast: false });
    const notes = new BroadcastChannel(`${name}:updates`);
    const pages = new BroadcastChannel(`${name}:pages`);
    const readId = async () => {
      const db = await openDb(name);
      try {
        const request = db.transaction("checkpoint").objectStore("checkpoint").get("book-id");
        return await new Promise<string>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      } finally { db.close(); }
    };
    let receiver: Store | undefined;
    try {
      original.add(dayPlace("2031-02-01"), { text: "Ancienne note" });
      const previous = await readId();
      await store.replaceArchive(next, { update: next.encodeState(), pages: new Map() }, original);
      const current = await readId();
      assert.notEqual(current, previous);

      let noteAccepted!: () => void, pageAccepted!: () => void;
      const noteDelivered = new Promise<void>(resolve => { noteAccepted = resolve; });
      const pageDelivered = new Promise<void>(resolve => { pageAccepted = resolve; });
      const received: string[] = [];
      receiver = (await Store.open(reopened, { name, onRemote: noteAccepted, onRemotePage: key => {
        received.push(key);
        if (key === "day:2031-02-02") pageAccepted();
      } })).store;
      notes.postMessage({ bookId: previous, value: [original.encodeState()] });
      notes.postMessage({ bookId: previous, value: original.supportedSchema() + 1 });
      notes.postMessage({ bookId: current, value: next.schema() });
      pages.postMessage({ bookId: previous, key: "day:2031-02-01", updates: [] });
      pages.postMessage({ bookId: current, key: "day:2031-02-02", updates: [] });
      await Promise.all([noteDelivered, pageDelivered]);
      assert.deepEqual(texts(reopened), []);
      assert.equal(reopened.writable(), true);
      assert.deepEqual(received, ["day:2031-02-02"]);
    } finally { notes.close(); pages.close(); receiver?.close(); store.close(); original.free(); next.free(); reopened.free(); }
  });
  test("ce qui est enregistré revient à la réouverture", async () => {
    const name = fresh();
    const a = await core();
    const { store, empty } = await Store.open(a, { name });
    assert.equal(empty, true);
    const id = a.add(dayPlace("2026-11-07"), { kind: "task", text: "Appeler Marc" });
    a.setText(id, "Appeler Marc et Léa 👩‍🍳");
    a.migrate(id, dayPlace("2026-11-08"));
    store.commit();
    await store.flush();
    assert.equal(store.state, "saved");
    store.close();

    const b = await core();
    const r = await Store.open(b, { name });
    assert.equal(r.empty, false);
    const e = b.get(id)!;
    assert.equal(e.text, "Appeler Marc et Léa 👩‍🍳");
    assert.equal(e.place.day, "2026-11-08");
    assert.deepEqual(e.trail.map((t) => t.from.day), ["2026-11-07"]);
    r.store.close();
  });

  test("seuls les lots confirmés sont diffusés, dans l’ordre des gestes en attente", { timeout: 5000 }, async t => {
    const name = fresh(), book = await core(), peer = await core();
    let receive!: () => void;
    const delivered = new Promise<void>(resolve => { receive = resolve; });
    const { store } = await Store.open(book, { name });
    const { store: other } = await Store.open(peer, { name, onRemote: receive });
    const send = BroadcastChannel.prototype.postMessage;
    const sent: Uint8Array[][] = [];
    t.mock.method(BroadcastChannel.prototype, "postMessage", function (this: BroadcastChannel, message: unknown) {
      if (this.name === `${name}:updates` && message && typeof message === "object" &&
        "value" in message && Array.isArray(message.value)) sent.push(message.value);
      send.call(this, message);
    });
    const add = IDBObjectStore.prototype.add;
    const fault = t.mock.method(IDBObjectStore.prototype, "add", function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
      const request = add.apply(this, args);
      if (this.name === "sync_outbox") throw Error("quota");
      return request;
    });
    try {
      const id = book.add(dayPlace("2031-02-01"), { text: "Note en attente" });
      store.commit();
      await assert.rejects(store.flush(), /quota/);
      book.setText(id, "Note en attente, complétée");
      store.commit();
      await assert.rejects(store.flush(), /quota/);
      assert.equal(store.state, "error");
      assert.deepEqual(texts(book), ["Note en attente, complétée"]);
      assert.deepEqual(texts(peer), []);
      assert.equal(sent.length, 0);
      assert.equal(await countRows(name, "journal"), 0);
      assert.equal(await countRows(name, "sync_outbox"), 0);

      fault.mock.restore();
      await store.flushAll();
      await delivered;
      assert.equal(store.state, "saved");
      assert.deepEqual(texts(peer), texts(book));
      assert.equal(peer.hasPending(), false);
      assert.equal(sent.length, 1);
      assert.equal(await countRows(name, "journal"), sent[0]!.length);
      assert.equal(await countRows(name, "sync_outbox"), sent[0]!.length);
    } finally { store.close(); other.close(); book.free(); peer.free(); }
  });

  test("la compaction garde tout, y compris ce qu'un autre onglet a écrit sans qu'on le reçoive", async () => {
    const name = fresh();
    const a = await core();
    const sa = (await Store.open(a, { name })).store;
    const b = await core();
    const sb = (await Store.open(b, { name, broadcast: false })).store;
    for (let i = 0; i < 30; i++) a.add(dayPlace("2026-11-07"), { text: `a${i}` });
    sa.commit();
    await sa.flush();
    // b écrit au journal sans rien diffuser : a ne reçoit pas ces lignes avant de compacter.
    for (let i = 0; i < 5; i++) b.add(dayPlace("2026-11-08"), { text: `b${i}` });
    sb.commit();
    await sb.flush();
    sb.close();
    assert.equal(a.all().length, 30);
    await sa.compact();
    sa.close();

    const c = await core();
    const sc = (await Store.open(c, { name })).store;
    assert.equal(c.all().length, 35);
    assert.ok(texts(c).includes("b4"));
    sc.close();
  });

  test("une écriture après la compaction s'ajoute au checkpoint", async () => {
    const name = fresh();
    const a = await core();
    const sa = (await Store.open(a, { name })).store;
    a.add(dayPlace("2026-11-07"), { text: "avant" });
    sa.commit();
    await sa.flush();
    await sa.compact();
    a.add(dayPlace("2026-11-07"), { text: "après" });
    sa.commit();
    await sa.flush();
    sa.close();
    const c = await core();
    const sc = (await Store.open(c, { name })).store;
    assert.deepEqual(texts(c), ["après", "avant"]);
    sc.close();
  });

  test("la reprise relit le journal, le checkpoint et les pages déjà en cache", async () => {
    const name = fresh(), original = await core(), peer = await core();
    const opts = { name, broadcast: false };
    const { store } = await Store.open(original, opts);
    const day = "2031-02-01", key = "day:" + day, anotherKey = "day:2031-02-02";
    const page = createPage();
    let remote = 0;
    const changed: string[] = [];
    const { store: other } = await Store.open(peer, { ...opts, onRemote: () => remote++ });
    const views = new Pages(other, key => changed.push(key));
    try {
      await views.ready(key);
      const local = peer.add(dayPlace(day), { text: "Brouillon de cet onglet" });
      const note = original.add(dayPlace(day), { text: "Nouvelle note dans le journal" });
      store.commit();
      await store.flush();
      await other.refreshNotebook();
      assert.equal(peer.get(note)?.text, "Nouvelle note dans le journal");
      assert.equal(remote, 1);
      await other.refreshNotebook();
      assert.equal(remote, 1);

      original.delete(note);
      store.commit();
      await store.flush();
      await store.compact();
      const after = original.add(dayPlace(day), { text: "Après la compaction" });
      store.commit();
      await store.flush();
      await other.refreshNotebook();
      assert.ok(peer.get(note)?.deletedAt);
      assert.equal(peer.get(after)?.text, "Après la compaction");
      assert.equal(peer.get(local)?.text, "Brouillon de cet onglet");
      assert.equal(remote, 2);

      const sticker = page.addSticker("pomme", "", 1, 1, 200, 0, 1);
      await store.commitPage(key, page);
      await store.appendPage(anotherKey, [page.encodeState()]);
      assert.deepEqual(views.items(key), []);
      await views.refreshOpened();
      assert.equal(views.items(key)[0]?.id, sticker);
      assert.deepEqual(changed, [key]);
      assert.equal(views.cacheSize, 1);
      await views.refreshOpened();
      assert.deepEqual(changed, [key]);
      page.deleteItem(sticker);
      await store.commitPage(key, page);
      await views.refreshOpened();
      assert.deepEqual(views.items(key), []);
    } finally { views.reset(other); other.close(); store.close(); page.free(); peer.free(); original.free(); }
  });

  test("vider le carnet efface le stockage", async () => {
    const name = fresh();
    const a = await core();
    const sa = (await Store.open(a, { name })).store;
    a.add(dayPlace("2026-11-07"), { text: "x" });
    sa.commit();
    await sa.flush();
    const a2 = await core();
    await sa.clear(a2);
    sa.close();
    const c = await core();
    const r = await Store.open(c, { name });
    assert.equal(r.empty, true);
    r.store.close();
  });

  test("P6 retrouve les curseurs, les lots non confirmés et la file après compaction et redémarrage", async () => {
    const name = fresh();
    const book = await core();
    const { store } = await Store.open(book, { name, broadcast: false });
    const start = await store.commitSync({ expected: null, bytes: Uint8Array.of(1) });
    assert.ok(start);
    book.add(dayPlace("2026-11-07"), { text: "Locale" });
    store.commit();
    await store.flush();
    const localPage = createPage();
    localPage.addSticker("lune", "automne", 10, 10, 320, 0, 1);
    await store.commitPage("day:2026-11-07", localPage);
    const before = await store.readSync();
    assert.deepEqual([...new Set(before.outgoing.map(u => u.doc))], ["notebook", "day:2026-11-07"]);

    const remote = await core();
    const id = remote.add(dayPlace("2026-11-07"), { text: "À corriger" });
    const base = remote.takeUpdates();
    remote.setText(id, "Corrigée à distance");
    const remotePage = createPage();
    remotePage.addSticker("feuille", "automne", 20, 20, 320, 0, 1);
    const batch = { id: "flux:2", updates: [
      ...remote.takeUpdates().map(bytes => ({ doc: "notebook", bytes })),
      ...remotePage.takeUpdates().map(bytes => ({ doc: "day:2026-11-08", bytes })),
    ] };
    const parked = await store.commitSync({ expected: start, bytes: Uint8Array.of(2), received: [batch] });
    assert.ok(parked);
    assert.ok(book.hasPending());
    const count = await countRows(name, "journal");
    const countPages = await countRows(name, "pjournal");
    const again = await store.commitSync({ expected: parked, bytes: Uint8Array.of(2), received: [batch] });
    assert.ok(again);
    await store.compact();
    assert.equal(await countRows(name, "journal"), count);
    assert.equal(await countRows(name, "pjournal"), countPages);
    store.close();

    const restored = await core();
    const saved = (await Store.open(restored, { name, broadcast: false })).store;
    assert.ok(restored.hasPending());
    const reopened = await saved.readSync();
    assert.deepEqual(reopened.state, { revision: again, bytes: Uint8Array.of(2) });
    assert.deepEqual(reopened.pending, ["flux:2"]);
    assert.deepEqual(reopened.outgoing, before.outgoing);
    const page = createPage();
    await saved.loadPage("day:2026-11-08", page);
    assert.equal(page.items().length, 1);
    restored.add(dayPlace("2026-11-07"), { text: "Envoi suivant" });
    saved.commit();
    await saved.flush();
    const resumed = await saved.commitSync({
      expected: again, bytes: Uint8Array.of(3), confirmed: ["flux:1", "flux:2"],
      received: [{ id: "flux:1", updates: base.map(bytes => ({ doc: "notebook", bytes })) }],
      sent: before.outgoing.map(u => u.id),
    });
    assert.ok(resumed);
    assert.equal(restored.hasPending(), false);
    assert.deepEqual(texts(restored), ["Corrigée à distance", "Envoi suivant", "Locale"]);
    await saved.compact();
    assert.equal(await countRows(name, "journal"), 0);
    const synced = await saved.readSync();
    assert.deepEqual(synced.pending, []);
    assert.equal(synced.state?.revision, resumed);
    assert.ok(synced.outgoing.length > 0);
    assert.ok(synced.outgoing.every(u => u.id > before.outgoing.at(-1)!.id));
    saved.close();
  });

  test("P6 annule le journal reçu et l’accusé d’envoi si l’état ne peut pas être écrit", async () => {
    const name = fresh();
    const a = await core();
    const b = await core();
    const one = (await Store.open(a, { name, broadcast: false })).store;
    const two = (await Store.open(b, { name, broadcast: false })).store;
    const revision = await one.commitSync({ expected: null, bytes: Uint8Array.of(1) });
    assert.ok(revision);
    a.add(dayPlace("2026-11-07"), { text: "Locale" });
    one.commit();
    await one.flush();
    const before = await two.readSync();
    const remote = await core();
    remote.add(dayPlace("2026-11-07"), { text: "Distante" });
    const received = [{ id: "flux:1", updates: remote.takeUpdates().map(bytes => ({ doc: "notebook", bytes })) }];
    const change = { expected: revision, received, sent: before.outgoing.map(u => u.id) };
    // L'écriture du nouvel état échoue après les demandes d'ajout et de suppression.
    await assert.rejects(two.commitSync({ ...change, bytes: (() => undefined) as unknown as Uint8Array }));
    assert.deepEqual(await one.readSync(), before);
    await two.load();
    assert.deepEqual(texts(b), ["Locale"]);
    const next = await two.commitSync({ ...change, bytes: Uint8Array.of(2) });
    assert.ok(next);
    assert.equal(await one.commitSync({ ...change, bytes: Uint8Array.of(3) }), null);
    assert.equal((await one.readSync()).state?.revision, next);
    await one.clear(a);
    assert.deepEqual(await one.readSync(), { state: null, pending: [], outgoing: [] });
    await assert.rejects(two.commitSync({ ...change, expected: next, bytes: Uint8Array.of(4) }), /remplacé dans un autre onglet/);
    one.close();
    two.close();
  });

  test("P6 fige le numéro et l’instantané ensemble après vidage de la file", async () => {
    const name = fresh();
    const a = await core(), b = await core();
    const one = (await Store.open(a, { name, broadcast: false })).store;
    const two = (await Store.open(b, { name, broadcast: false })).store;
    try {
      const expected = await one.commitSync({ expected: null, bytes: Uint8Array.of(1) });
      assert.ok(expected);
      assert.equal(await one.commitSnapshot(expected, { deadline: 100 }), expected);
      b.add(dayPlace("2026-11-07"), { text: "Saisie de l’autre onglet" });
      two.commit();
      await two.flush();
      const draft: SnapshotPacket = [["snap/flux/1", Uint8Array.of(2)], ["meta/flux/1", Uint8Array.of(3)]];
      assert.equal(await one.commitSnapshot(expected, { draft }, Uint8Array.of(2)), null);
      const { outgoing } = await one.readSync();
      const ready = await one.commitSync({ expected, bytes: Uint8Array.of(1), sent: outgoing.map(u => u.id) });
      assert.ok(ready);
      assert.deepEqual(await one.readSnapshot(ready), { deadline: 100 });
      await assert.rejects(one.commitSnapshot(ready, { draft: (() => undefined) as unknown as SnapshotPacket }, Uint8Array.of(2)));
      assert.deepEqual((await two.readSync()).state, { revision: ready, bytes: Uint8Array.of(1) });
      const frozen = await one.commitSnapshot(ready, { draft }, Uint8Array.of(2));
      assert.ok(frozen);
      assert.deepEqual(await two.readSnapshot(frozen), { draft });
      assert.deepEqual((await two.readSync()).state, { revision: frozen, bytes: Uint8Array.of(2) });
      assert.equal(await two.commitSnapshot(ready, {}), null);
    } finally { one.close(); two.close(); }
  });

  test("P6 valide la nouvelle clé et la base dans la même transaction", async () => {
    const name = fresh(), original = await core(), remote = await core(), reset = await core();
    const { store } = await Store.open(original, { name, broadcast: false });
    try {
      await store.commitSync({ expected: null, bytes: Uint8Array.of(1) });
      original.add(dayPlace("2026-11-07"), { text: "Saisie hors ligne" });
      store.commit();
      await store.flush();
      const before = await store.readSync();
      remote.add(dayPlace("2026-11-07"), { text: "Note de l’instantané" });
      const base = [{ doc: "notebook", bytes: remote.encodeState() }];
      const keys = { book: "carnet-rotation", chain: new Uint8Array(64).fill(11) };
      await assert.rejects(store.installRotation(keys, base, () => { throw Error("base invalide"); }), /base invalide/);
      assert.deepEqual(await store.readSync(), before);
      assert.equal(await store.rotationKeys(keys.book), undefined);
      assert.deepEqual(texts(original), ["Saisie hors ligne"]);
      await store.installRotation(keys, base, docs => {
        assert.ok(docs.length > base.length);
        return { bytes: Uint8Array.of(2), schema: 0 };
      });
      assert.deepEqual(await store.rotationKeys(keys.book), keys.chain);
      assert.deepEqual(texts(original), ["Note de l’instantané", "Saisie hors ligne"]);
      assert.deepEqual((await store.readSync()).outgoing, []);
      await store.clear(reset, true);
      assert.deepEqual(await store.rotationKeys(keys.book), keys.chain);
      assert.ok((await store.migrationReceipts()).has("transport"));
      await store.clearSync();
      assert.equal(await store.rotationKeys(keys.book), undefined);
    } finally { store.close(); original.free(); remote.free(); reset.free(); }
  });

  test("l’ouverture P6 reprend le carnet d’une base IndexedDB v2", async () => {
    const name = fresh();
    const original = await core();
    original.add(dayPlace("2026-11-07"), { text: "Carnet déjà enregistré" });
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open(name, 2);
      open.onupgradeneeded = () => {
        const db = open.result;
        const journal = db.createObjectStore("journal", { autoIncrement: true });
        db.createObjectStore("checkpoint");
        db.createObjectStore("pjournal", { autoIncrement: true }).createIndex("doc", "doc");
        db.createObjectStore("pcheckpoint");
        for (const update of original.takeUpdates()) journal.add(update);
      };
      open.onsuccess = () => { open.result.close(); resolve(); };
      open.onerror = () => reject(open.error);
    });
    const restored = await core();
    const { store, empty } = await Store.open(restored, { name, broadcast: false });
    assert.equal(empty, false);
    assert.deepEqual(texts(restored), ["Carnet déjà enregistré"]);
    assert.deepEqual(await store.readSync(), { state: null, outgoing: [], pending: [] });
    store.close();
  });
});
