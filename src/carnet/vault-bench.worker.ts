import initVault, { createLink, joinToken, kdfProfile, unlockKeyring } from "./vault/vault.js";
import type { Argon2idReport } from "./vault-bench.ts";

const sampleCount = 5;
const milliseconds = (value: number) => Math.round(value * 10) / 10;
const decodeHex = (value: string) => Uint8Array.from(value.match(/../g)!, pair => parseInt(pair, 16));

async function measure(): Promise<Argon2idReport> {
  const start = performance.now();
  const { memory } = await initVault();
  const wasmInitMs = milliseconds(performance.now() - start);
  const [id, memoryKiB, passes, lanes] = kdfProfile();
  const initial = memory.buffer.byteLength;
  const book = crypto.getRandomValues(new Uint8Array(16));
  const random = crypto.getRandomValues(new Uint8Array(256));
  // Phrase de mesure publique. Aucun accès au carnet, au relais ou au presse-papiers.
  const phrase = "cahier pinson aubépine branche tilleul fontaine";
  const beforeCreate = performance.now();
  const raw = createLink(book, phrase, random);
  const createMs = milliseconds(performance.now() - beforeCreate);
  const afterCreate = memory.buffer.byteLength;
  const vault = JSON.parse(raw) as { params: string; box: string; boxToken: string; root: string };
  const params = decodeHex(vault.params);
  const box = decodeHex(vault.box);
  const root = decodeHex(vault.root);
  if (params[4] !== id) throw new Error();

  const joins: Argon2idReport["joins"] = [];
  for (let i = 0; i < sampleCount; i++) {
    const before = performance.now();
    const token = joinToken(params, phrase);
    const between = performance.now();
    const keys = unlockKeyring(book, box, phrase, false, "0000000000000001", 1);
    const after = performance.now();
    if (token !== vault.boxToken || keys.length !== root.length || !keys.every((byte, j) => byte === root[j])) throw new Error();
    joins.push({ tokenMs: milliseconds(between - before), unlockMs: milliseconds(after - between), totalMs: milliseconds(after - before) });
  }
  return {
    profile: { id: id!, memoryKiB: memoryKiB!, passes: passes!, lanes: lanes! },
    wasmInitMs, createMs, joins,
    wasmMemoryBytes: { initial, afterCreate, afterJoins: memory.buffer.byteLength },
  };
}

void measure().then(report => self.postMessage({ report }), () => self.postMessage({ failed: true }));
