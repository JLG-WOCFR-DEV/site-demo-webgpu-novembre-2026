import { chiffrement } from "./textes.ts";

type VaultMethods = Pick<typeof import("./vault/vault.js"),
  "createLink" | "joinToken" | "openBackup" | "rotateKeybox" | "sealBackup" | "unlockKeyring">;
type Result = string | Uint8Array;
export type VaultTask = {
  [K in keyof VaultMethods]: [method: K, args: Parameters<VaultMethods[K]>];
}[keyof VaultMethods];
export type VaultReply<T extends Result = Result> = { value: T } | { error: string };

// Une seule dérivation à la fois dans cet onglet. Terminer son worker libère la
// mémoire linéaire agrandie par Argon2id, que WebAssembly ne peut pas réduire.
let pending = Promise.resolve();

export function computeVault<T extends VaultTask>(task: T, transfer: Transferable[] = []): Promise<ReturnType<VaultMethods[T[0]]>> {
  const result = pending.then(() => runTask<ReturnType<VaultMethods[T[0]]>>(task, transfer));
  pending = result.then(() => undefined, () => undefined);
  return result;
}

function runTask<T extends Result>(task: VaultTask, transfer: Transferable[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./vault-work.worker.ts", import.meta.url), { type: "module" });
    const stop = () => {
      clearTimeout(timeout);
      worker.terminate();
    };
    const unavailable = () => {
      stop();
      reject(new Error(chiffrement.calculIndisponible));
    };
    const timeout = setTimeout(unavailable, 120_000);
    worker.onmessage = ({ data }: MessageEvent<VaultReply<T>>) => {
      stop();
      if ("value" in data) resolve(data.value);
      else reject(new Error(data.error));
    };
    worker.onerror = event => {
      event.preventDefault();
      unavailable();
    };
    worker.onmessageerror = unavailable;
    try { worker.postMessage(task, transfer); }
    catch { unavailable(); }
  });
}
