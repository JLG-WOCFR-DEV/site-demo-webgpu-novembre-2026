import { hex, joinPairedDevice, linkedId, pairingOwner, pairingRequest } from "./device-sync.ts";
import type { Store } from "./store.ts";
import { appareils } from "./textes.ts";

const marker = "#appairage-v1=";
const publicKeyPattern = /^[a-f0-9]{64}$/;
const protocol = "carnet-pairing/v1";
const encode = (s: string) => new TextEncoder().encode(s);
const decode = (s: string) => Uint8Array.from(s.match(/../g)!, v => parseInt(v, 16));
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));

type Invite = { id: string; mailbox: string; invite: string; owner: string };
type Generation = { generation: string; version: number };

export function takePairingLink() {
  if (!location.hash.startsWith(marker)) return;
  const link = location.href;
  history.replaceState(history.state, "", location.pathname + location.search);
  return link;
}

function parseInvite(value: string): Invite {
  const url = URL.canParse(value) ? new URL(value) : null;
  const fields = url?.hash.slice(marker.length).match(/^([a-f0-9]{32})\.([a-f0-9]{32})\.([a-f0-9]{64})\.([a-f0-9]{64})$/);
  if (!fields || url?.origin !== location.origin || url.pathname !== location.pathname || !url.hash.startsWith(marker)) {
    throw Error(appareils.appairageInvalide);
  }
  return { id: fields[1]!, mailbox: fields[2]!, invite: fields[3]!, owner: fields[4]! };
}

async function keyPair() {
  try {
    const pair = await crypto.subtle.generateKey("X25519", false, ["deriveBits"]) as CryptoKeyPair;
    return { secret: pair.privateKey, public: hex(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))) };
  } catch { throw Error(appareils.appairageNavigateur); }
}

async function verifier(raw: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", decode(raw))));
}

async function channel(invite: Invite, generation: Generation, peer: string, remote: string, secret: CryptoKey) {
  const info = encode([protocol, invite.id, invite.mailbox, invite.owner, peer, generation.generation, generation.version].join("/"));
  const publicKey = await crypto.subtle.importKey("raw", decode(remote), "X25519", false, []);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "X25519", public: publicKey }, secret, 256));
  try {
    const master = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveBits", "deriveKey"]);
    const salt = await crypto.subtle.digest("SHA-256", info);
    const params = (purpose: string) => ({ name: "HKDF", hash: "SHA-256", salt, info: encode(`${protocol}/${purpose}`) });
    const sas = await crypto.subtle.deriveBits(params("code"), master, 32);
    const digits = (new DataView(sas).getUint32(0) % 100_000_000).toString().padStart(8, "0");
    const key = await crypto.subtle.deriveKey(params("keyring"), master, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return { code: `${digits.slice(0, 4)} ${digits.slice(4)}`, info, key };
  } finally { bits.fill(0); }
}

function deadline(remaining: unknown) {
  if (typeof remaining !== "number" || !Number.isInteger(remaining) || remaining < 1 || remaining > 300_000) {
    throw Error(appareils.journalReponse);
  }
  return performance.now() + remaining;
}

async function poll<T>(read: () => Promise<T | null>, until: number, signal: AbortSignal) {
  while (performance.now() < until) {
    signal.throwIfAborted();
    const reply = await read();
    signal.throwIfAborted();
    if (reply !== null) return reply;
    await new Promise(resolve => setTimeout(resolve, 1200));
  }
  throw Error(appareils.appairageExpire);
}

export async function offerPairing(store: Store) {
  const owner = await pairingOwner(store);
  const pair = await keyPair();
  const { id, token, generation } = owner;
  const mailbox = hex(random(16));
  const invite: Invite = { id, mailbox, invite: hex(random(32)), owner: pair.public };
  const link = new URL(location.pathname, location.origin);
  link.hash = marker + Object.values(invite).join(".");
  const offer = await pairingRequest(id, mailbox, token, "POST", { generation, invite: await verifier(invite.invite) });
  const until = deadline(offer?.remaining);
  return {
    link: link.href,
    cancel: () => pairingRequest(id, mailbox, token, "DELETE"),
    compare: async (signal: AbortSignal) => {
      const peer = await poll(async () => {
        const reply = await pairingRequest(id, mailbox, token);
        if (reply?.peer === null) return null;
        if (typeof reply?.peer !== "string" || !publicKeyPattern.test(reply.peer)) throw Error(appareils.journalReponse);
        return reply.peer;
      }, until, signal);
      const agreed = await channel(invite, owner, peer, peer, pair.secret);
      return {
        code: agreed.code,
        approve: async () => {
          const sealed = await owner.withKeyring(async chain => {
            const iv = random(12);
            const clear = chain.slice();
            try {
              const raw = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: agreed.info }, agreed.key, clear);
              return hex(iv) + hex(new Uint8Array(raw));
            } finally { clear.fill(0); }
          });
          await pairingRequest(id, `${mailbox}/answer`, token, "POST", { peer, sealed });
        },
      };
    },
  };
}

export async function claimPairing(store: Store, link: string) {
  if (linkedId()) throw Error(appareils.appairageDejaRelie);
  const invite = parseInvite(link);
  const { id, mailbox } = invite;
  const pair = await keyPair();
  const pickup = hex(random(32));
  const cancel = () => pairingRequest(id, mailbox, pickup, "DELETE");
  const offer = await pairingRequest(id, `${mailbox}/claim`, invite.invite, "POST", { peer: pair.public, pickup: await verifier(pickup) });
  try {
    const until = deadline(offer?.remaining);
    const generation = offer?.generation, version = offer?.version;
    if (typeof generation !== "string" || !/^[a-f0-9]{16}$/.test(generation)
      || typeof version !== "number" || !Number.isInteger(version) || version < 1 || version > 0xffffffff) throw Error(appareils.journalReponse);
    const agreed = await channel(invite, { generation, version }, pair.public, invite.owner, pair.secret);
    return {
      code: agreed.code,
      cancel,
      receive: async (signal: AbortSignal) => {
        const sealed = await poll(async () => {
          const reply = await pairingRequest(id, mailbox, pickup);
          if (reply?.sealed === null) return null;
          const raw: unknown = reply?.sealed;
          if (typeof raw !== "string" || raw.length !== 2 * (12 + 16 + 32 * version) || !/^[a-f0-9]+$/.test(raw)) {
            throw Error(appareils.journalReponse);
          }
          return decode(raw);
        }, until, signal);
        return async () => {
          const iv = sealed.subarray(0, 12);
          const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: agreed.info }, agreed.key, sealed.subarray(12))
            .catch(() => { throw Error(appareils.appairageClesInvalides); });
          const chain = new Uint8Array(clear);
          try { await joinPairedDevice(id, { generation, version }, chain, store); }
          finally { chain.fill(0); }
          void cancel().catch(() => {});
        };
      },
    };
  } catch (e) {
    void cancel().catch(() => {});
    throw e;
  }
}
