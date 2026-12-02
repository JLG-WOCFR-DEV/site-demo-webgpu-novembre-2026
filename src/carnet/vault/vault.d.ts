/* tslint:disable */
/* eslint-disable */

export class Journal {
    free(): void;
    [Symbol.dispose](): void;
    acknowledge(created: boolean, bytes: Uint8Array | number[], random: Uint8Array | number[]): boolean;
    confirm(pending: string): string;
    covered(receipt: string): boolean;
    encode(): Uint8Array;
    frozenSnapshot(path: string, bytes: Uint8Array | number[]): Array<any> | undefined;
    hasOutgoing(): boolean;
    mediaPath(sha: Uint8Array | number[]): string;
    meta(path: string, bytes: Uint8Array | number[]): void;
    needsFrozenSnapshot(path: string): boolean;
    constructor(nb: Uint8Array | number[], root: Uint8Array | number[], saved: Uint8Array | number[], random: Uint8Array | number[]);
    newerSchema(schema: number): boolean;
    observedSchema(): number;
    openMedia(sha: Uint8Array | number[], bytes: Uint8Array | number[]): Uint8Array;
    plan(listing: string): string;
    prepare(random: Uint8Array | number[]): Array<any>;
    queueRotationDelta(base: Array<any>, merged: Array<any>): void;
    queue(doc: string, bytes: Uint8Array | number[]): void;
    read(path: string, bytes: Uint8Array | number[]): Array<any>;
    reconcile(own: string, random: Uint8Array | number[]): void;
    reserveSnapshotAfter(last?: string | null): void;
    rotationBase(path: string, meta: Uint8Array | number[], body: Uint8Array | number[]): Array<any>;
    rotationPacket(roots: Uint8Array | number[], states: Array<any>, schema: number, now: bigint, random: Uint8Array | number[]): Array<any>;
    sealMedia(sha: Uint8Array | number[], bytes: Uint8Array | number[], random: Uint8Array | number[]): Uint8Array;
    snapshotPacket(states: Array<any>, schema: number, now: bigint, random: Uint8Array | number[]): Array<any>;
    snapshotPolicy(): string;
    snapshotRanges(listing: string, baseline?: string | null): string;
    snapshotReady(listing: string): boolean;
    snapshotTruncation(listing: string, now: bigint, verified?: string | null): string;
    snapshot(path: string, bytes: Uint8Array | number[]): Array<any> | undefined;
    snapshots(): string;
    stream(): string;
    verifySnapshot(path: string, bytes: Uint8Array | number[]): boolean;
    withheld(): boolean;
}

export function createLink(nb: Uint8Array | number[], phrase: string, random: Uint8Array | number[]): string;

export function dataToken(nb: Uint8Array | number[], root: Uint8Array | number[]): string;

export function isSealed(bytes: Uint8Array | number[]): boolean;

export function joinToken(params: Uint8Array | number[], phrase: string): string;

/**
 * Identifiant, mémoire en Kio, passes et parallélisme du profil en production.
 */
export function kdfProfile(): Uint32Array;

/**
 * Déchiffre ; erreur « phrase secrète … incorrecte » si la phrase est fausse ou le fichier abîmé.
 */
export function openBackup(bytes: Uint8Array | number[], phrase: string): Uint8Array;

/**
 * Force estimée d'une phrase, en bits (garde-fou : Carnet refuse sous 60).
 */
export function phraseBits(p: string): number;

export function recoveryToken(nb: Uint8Array | number[], secret: string): string;

export function rotateKeybox(nb: Uint8Array | number[], raw: Uint8Array | number[], generation: string, version: number, recovery: string, phrase: string, random: Uint8Array | number[]): string;

/**
 * Chiffre une sauvegarde `.carnet` (zip) avec une phrase. `random` : au moins 40 octets aléatoires.
 */
export function sealBackup(zip: Uint8Array | number[], phrase: string, random: Uint8Array | number[]): Uint8Array;

export function syncArchive(nb: Uint8Array | number[], root: Uint8Array | number[], path: string, bytes: Uint8Array | number[], nonce: Uint8Array | number[], encrypt: boolean): Uint8Array;

export function unlockKeyring(nb: Uint8Array | number[], bytes: Uint8Array | number[], secret: string, recover: boolean, generation: string, version: number): Uint8Array;

export function unlockLink(nb: Uint8Array | number[], bytes: Uint8Array | number[], secret: string, recover: boolean): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_journal_free: (a: number, b: number) => void;
    readonly createLink: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly dataToken: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly isSealed: (a: number, b: number) => number;
    readonly joinToken: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly journal_acknowledge: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly journal_confirm: (a: number, b: number, c: number) => [number, number, number, number];
    readonly journal_covered: (a: number, b: number, c: number) => number;
    readonly journal_encode: (a: number) => [number, number];
    readonly journal_frozenSnapshot: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly journal_hasOutgoing: (a: number) => number;
    readonly journal_mediaPath: (a: number, b: number, c: number) => [number, number, number, number];
    readonly journal_meta: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly journal_needsFrozenSnapshot: (a: number, b: number, c: number) => number;
    readonly journal_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly journal_newerSchema: (a: number, b: number) => number;
    readonly journal_observedSchema: (a: number) => number;
    readonly journal_openMedia: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly journal_plan: (a: number, b: number, c: number) => [number, number, number, number];
    readonly journal_prepare: (a: number, b: number, c: number) => [number, number, number];
    readonly journal_queue: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly journal_queueRotationDelta: (a: number, b: any, c: any) => [number, number];
    readonly journal_read: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly journal_reconcile: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly journal_reserveSnapshotAfter: (a: number, b: number, c: number) => [number, number];
    readonly journal_rotationBase: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly journal_rotationPacket: (a: number, b: number, c: number, d: any, e: number, f: bigint, g: number, h: number) => [number, number, number];
    readonly journal_sealMedia: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly journal_snapshot: (a: number, b: number, c: number, d: number, e: number) => any;
    readonly journal_snapshotPacket: (a: number, b: any, c: number, d: bigint, e: number, f: number) => [number, number, number];
    readonly journal_snapshotPolicy: (a: number) => [number, number];
    readonly journal_snapshotRanges: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly journal_snapshotReady: (a: number, b: number, c: number) => [number, number, number];
    readonly journal_snapshotTruncation: (a: number, b: number, c: number, d: bigint, e: number, f: number) => [number, number, number, number];
    readonly journal_snapshots: (a: number) => [number, number];
    readonly journal_stream: (a: number) => [number, number];
    readonly journal_verifySnapshot: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly journal_withheld: (a: number) => number;
    readonly kdfProfile: () => [number, number];
    readonly openBackup: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly phraseBits: (a: number, b: number) => number;
    readonly recoveryToken: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly rotateKeybox: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => [number, number, number, number];
    readonly sealBackup: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly syncArchive: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number, number];
    readonly unlockKeyring: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number, number];
    readonly unlockLink: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
