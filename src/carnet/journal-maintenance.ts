import type { SnapshotMaintenance, SnapshotPacket, Store } from "./store.ts";
import { appareils } from "./textes.ts";
import type { Journal } from "./vault/vault.js";

type Range = [stream: string, after: string];
type Retirement = { verify: string[]; keep: string[]; remove: string[] };
type Counts = { entries: number; bytes: number };
type Policy = Counts & { delay: number };
type Operation = { since: Range[] } | { keep: string[]; remove: string[] };
type Documents = { schema: number; states: [string, Uint8Array][] };

export type JournalRelay = {
  list(prefix: string): Promise<string[]>;
  get(path: string): Promise<Uint8Array | null>;
  /** null signifie créé, des octets signifient que la place était déjà prise. */
  put(path: string, bytes: Uint8Array): Promise<Uint8Array | null>;
  maintain(operation: Operation): Promise<Response>;
};

export function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

async function verified(relay: JournalRelay, journal: Journal, path: string) {
  const body = await relay.get(path);
  return body !== null && journal.verifySnapshot(path, body);
}

async function truncate(relay: JournalRelay, journal: Journal, listing: string, now: bigint) {
  const possible = JSON.parse(journal.snapshotTruncation(listing, now)) as Retirement;
  if (!possible.remove.length) return;
  const checked: string[] = [];
  for (const path of possible.verify) {
    if (await verified(relay, journal, path)) checked.push(path);
  }
  const { keep, remove } = JSON.parse(journal.snapshotTruncation(listing, now, JSON.stringify(checked))) as Retirement;
  if (keep.length > 1024) return;
  for (let i = 0; i < remove.length; i += 256) {
    const reply = await relay.maintain({ keep, remove: remove.slice(i, i + 256) });
    if (reply.status === 400 || reply.status === 404 || reply.status === 409) return;
    if (reply.status !== 204) throw Error(appareils.journalReponse);
  }
}

async function threshold(relay: JournalRelay, ranges: Range[], policy: Policy) {
  let entries = 0, bytes = 0;
  for (let i = 0; i < ranges.length; i += 1024) {
    const reply = await relay.maintain({ since: ranges.slice(i, i + 1024) });
    if (reply.status === 400 || reply.status === 404) return false;
    if (reply.status !== 200) throw Error(appareils.journalReponse);
    const counts = await reply.json() as Partial<Counts> | null;
    if (!counts || typeof counts.entries !== "number" || typeof counts.bytes !== "number"
      || !Number.isSafeInteger(counts.entries) || !Number.isSafeInteger(counts.bytes)
      || counts.entries < 0 || counts.bytes < 0) throw Error(appareils.journalReponse);
    entries += counts.entries;
    bytes += counts.bytes;
    if (entries >= policy.entries || bytes >= policy.bytes) return true;
  }
  return false;
}

async function publish(store: Store, relay: JournalRelay, revision: string, snapshot: SnapshotMaintenance & { draft: SnapshotPacket }) {
  for (const [path, bytes] of snapshot.draft) {
    const existing = await relay.put(path, bytes);
    if (existing !== null && !sameBytes(existing, bytes)) {
      await store.commitSnapshot(revision, { baseline: snapshot.baseline });
      throw Error(appareils.journalInstantaneConflit);
    }
  }
  await store.commitSnapshot(revision, { baseline: snapshot.draft[0][0] });
}

/** Entretien sous le même verrou que le journal. Aucune preuve n'est supprimée entre sa vérification et le contrôle du relais. */
export async function maintainJournal(
  store: Store, relay: JournalRelay, journal: Journal, revision: string,
  listing: () => Promise<string>, capture: () => Promise<Documents | null>,
) {
  const saved = await store.readSnapshot(revision);
  if (!saved) return;
  const logs = await listing();
  if (!journal.snapshotReady(logs)) return;
  if (saved.draft) {
    await publish(store, relay, revision, { draft: saved.draft, baseline: saved.baseline });
    return;
  }
  const now = Date.now();
  await truncate(relay, journal, logs, BigInt(now));
  if (saved.deadline !== undefined && saved.deadline > now) return;

  let baseline: string | undefined;
  for (const path of JSON.parse(journal.snapshots()) as string[]) {
    if (path === saved.baseline || await verified(relay, journal, path)) {
      baseline = path;
      break;
    }
  }
  const policy = JSON.parse(journal.snapshotPolicy()) as Policy;
  const ranges = JSON.parse(journal.snapshotRanges(logs, baseline)) as Range[];
  if (!(await threshold(relay, ranges, policy))) {
    if (saved.deadline !== undefined || baseline !== saved.baseline) await store.commitSnapshot(revision, { baseline });
    return;
  }
  if (saved.deadline === undefined) {
    const delay = Math.floor(Math.random() * (policy.delay + 1));
    await store.commitSnapshot(revision, { baseline, deadline: now + delay });
    return;
  }

  const docs = await capture();
  if (!docs) return;
  journal.reserveSnapshotAfter((await relay.list(`snap/${journal.stream()}/`)).at(-1));
  const packet = journal.snapshotPacket(docs.states, docs.schema, BigInt(now), crypto.getRandomValues(new Uint8Array(48))) as SnapshotPacket;
  if (packet.some(([, bytes]) => bytes.length > 64 * 1024 * 1024)) throw Error(appareils.journalInstantaneTaille);
  const frozen = { baseline, draft: packet };
  const next = await store.commitSnapshot(revision, frozen, journal.encode());
  if (next) await publish(store, relay, next, frozen);
}
