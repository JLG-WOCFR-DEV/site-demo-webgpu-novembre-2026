import initVault, { createLink, joinToken, openBackup, rotateKeybox, sealBackup, unlockKeyring } from "./vault/vault.js";
import type { VaultReply, VaultTask } from "./vault-work.ts";

function run([method, args]: VaultTask) {
  switch (method) {
    case "createLink": return createLink(...args);
    case "joinToken": return joinToken(...args);
    case "openBackup": return openBackup(...args);
    case "rotateKeybox": return rotateKeybox(...args);
    case "sealBackup": return sealBackup(...args);
    case "unlockKeyring": return unlockKeyring(...args);
  }
}

self.addEventListener("message", async ({ data }: MessageEvent<VaultTask>) => {
  try {
    await initVault();
    const value = run(data);
    self.postMessage({ value } satisfies VaultReply, { transfer: value instanceof Uint8Array ? [value.buffer] : [] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies VaultReply);
  }
}, { once: true });
