import { mesures } from "./textes.ts";

export type Argon2idReport = {
  profile: { id: number; memoryKiB: number; passes: number; lanes: number };
  wasmInitMs: number;
  createMs: number;
  joins: { tokenMs: number; unlockMs: number; totalMs: number }[];
  wasmMemoryBytes: { initial: number; afterCreate: number; afterJoins: number };
};

type Result = { report: Argon2idReport } | { failed: true };

/** Chaque mesure démarre avec une instance wasm qui n'a jamais ouvert de coffre. */
export function measureArgon2id(): Promise<Argon2idReport> {
  return new Promise((resolve, reject) => {
    if (document.hidden) return reject(new Error(mesures.argon2OngletMasque));
    const worker = new Worker(new URL("./vault-bench.worker.ts", import.meta.url), { type: "module" });
    const finish = (error?: Error, report?: Argon2idReport) => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", checkVisibility);
      worker.terminate();
      if (error) reject(error);
      else if (report) resolve(report);
    };
    const checkVisibility = () => { if (document.hidden) finish(new Error(mesures.argon2OngletMasque)); };
    const timeout = setTimeout(() => finish(new Error(mesures.argon2TempsDepasse)), 120_000);
    document.addEventListener("visibilitychange", checkVisibility);
    worker.onmessage = ({ data }: MessageEvent<Result>) => {
      if ("report" in data) finish(undefined, data.report);
      else finish(new Error(mesures.argon2Impossible));
    };
    const failed = () => finish(new Error(mesures.argon2Impossible));
    worker.onerror = failed;
    worker.onmessageerror = failed;
  });
}
