/* tslint:disable */
/* eslint-disable */

/**
 * Un carnet ouvert dans cette page. Un identifiant yrs neuf à chaque ouverture : deux onglets ou
 * une page rechargée ne réutilisent jamais le même (yrs l'exige pour converger).
 */
export class Carnet {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `place` : `{ scope: "day" | "week:AAAA-MM-JJ" | "month:AAAA-MM" | "collection:<id>", day: "AAAA-MM-JJ" | null }`.
     * `entry` : `{ kind?: "task" | "event" | "note", text, time?: "HH:MM", priority?, idea? }`. Rend l'identifiant.
     */
    add(place_: any, entry: any): string;
    all(): any;
    applyPeriodTemplate(place_: any, lines: any): boolean;
    /**
     * Applique un lot de mises à jour (lecture du stockage au démarrage, réception d'un autre onglet).
     * Une mise à jour illisible arrête le lot : rien n'est perdu côté stockage, l'erreur dit laquelle.
     */
    apply(updates: Array<any>): void;
    backlinks(target: string): any;
    breakHistory(): void;
    clearHistory(): void;
    /**
     * `null` si la collection n'existe pas (ou est à la corbeille).
     */
    collectionView(id: string): any;
    collections(): any;
    createCollection(name: string): string;
    createTracker(name: string): string;
    /**
     * Ouverte → faite → annulée → ouverte. Rend le nouvel état.
     */
    cycleState(id: string): any;
    dayView(d: string, today: string, limit: number): any;
    dbCell(id: string, row: string, key: string, v: any): void;
    dbField(id: string, f: any): void;
    dbQuery(id: string, q: any, month: string, offset: number, limit: number): any;
    dbRenameRow(id: string, row: string, title: string): void;
    dbSpec(id: string): any;
    dbView(id: string, v: any): void;
    deleteCollection(id: string): void;
    deleteTracker(id: string): void;
    delete(id: string): void;
    devices(book: string): any;
    diff(state_vector: Uint8Array | number[]): Uint8Array;
    dismiss(key: string): void;
    enableDatabase(id: string): void;
    /**
     * Le document entier, en une mise à jour (checkpoint, sauvegarde `.carnet`).
     */
    encodeState(): Uint8Array;
    formatText(id: string, start: number, len: number, key: string, value?: string | null): void;
    get(id: string): any;
    /**
     * Des mises à jour attendent encore celles dont elles dépendent.
     */
    hasPending(): boolean;
    historyState(): any;
    importCalendar(plan: string): any;
    /**
     * Importe le carnet v0 (`localStorage["carnet.v0"]`). Idempotent.
     */
    importV0(json: string): any;
    isDismissed(key: string): boolean;
    /**
     * Garde une suggestion au crayon : elle passe à l'encre ce jour-là. Rend l'identifiant de l'entrée.
     */
    keep(key: string, on: string): string;
    makeTask(id: string): void;
    migrateDatabases(): void;
    migrate(id: string, to: any): void;
    monthActivity(month: string): any;
    monthReview(month: string): any;
    monthView(month: string, today: string): any;
    /**
     * Humeur d'un jour (0 : pas notée).
     */
    mood(d: string): number;
    moveBlock(id: string, parent?: string | null, before?: string | null): void;
    movePage(id: string, parent?: string | null, before?: string | null): void;
    constructor();
    observeSchema(version: number): void;
    /**
     * Une préférence du carnet, si elle est posée.
     */
    pref(key: string): string | undefined;
    /**
     * Toutes les préférences posées : `[[clé, valeur], …]`, triées par clé.
     */
    prefs(): any;
    /**
     * Vide la corbeille des entrées de plus de 30 jours. Rend leur nombre.
     */
    purge(): number;
    readClipboard(source: string, html: boolean): any;
    registerDeviceStream(book: string, device: string, stream: string, version: number): boolean;
    /**
     * Retire une répétition ; les lignes déjà gardées restent.
     */
    removeRepeat(id: string): boolean;
    renameCollection(id: string, name: string): void;
    renameDevice(book: string, device: string, name: string): boolean;
    renameTracker(id: string, name: string): void;
    /**
     * Fait revenir une ligne d'un jour : "day", "weekday", "week", "twoWeeks", "month" ou "year".
     */
    repeatEntry(id: string, every: string): string;
    /**
     * La répétition liée à une ligne (son origine, ou une occurrence gardée), sinon `null`.
     */
    repeatOf(id: string): any;
    /**
     * Les répétitions du carnet, dans l'ordre de leur création.
     */
    repeats(): any;
    restoreCollection(id: string): void;
    restoreTracker(id: string): void;
    restore(id: string): void;
    reviewTask(month: string, id: string, action: string, date?: string | null): void;
    /**
     * Schéma qui a écrit ce carnet, et celui que ce module sait écrire.
     */
    schema(): number;
    searchFiltered(query: string, filter: any, limit: number): any;
    /**
     * Recherche (sans accents ni casse), les plus récentes d'abord.
     */
    search(query: string, limit: number): any;
    setBlockOption(id: string, key: string, value?: string | null): void;
    setBlockType(id: string, kind: any): void;
    setHighlight(id: string, color: number): void;
    setMarks(id: string, priority: boolean, idea: boolean): void;
    /**
     * Humeur d'un jour : 1 … 5, ou 0 pour l'effacer. Vrai si quelque chose a changé.
     */
    setMood(d: string, level: number): boolean;
    setPageDetail(id: string, key: string, value: string): void;
    /**
     * Pose une préférence du carnet (P7), ou la retire (`undefined` / `null`). Vrai si elle a changé.
     */
    setPref(key: string, value?: string | null): boolean;
    setState(id: string, state: string): void;
    /**
     * Remplace le texte par un seul remplacement minimal (préfixe et suffixe communs gardés).
     */
    setText(id: string, text: string): void;
    setTime(id: string, time?: string | null): void;
    /**
     * Note la météo d'un jour passé ou d'aujourd'hui ; rend vrai si quelque chose a été écrit.
     */
    setWeather(on: string, code: number, max: number, min: number, today: string): boolean;
    /**
     * Une modification telle que le navigateur la décrit, en offsets UTF-16.
     */
    spliceText(id: string, start: number, _delete: number, insert: string): void;
    stampSchema(): void;
    stateVector(): Uint8Array;
    supportedSchema(): number;
    /**
     * Mises à jour produites par les commandes locales depuis le dernier appel, dans l'ordre.
     */
    takeUpdates(): Array<any>;
    toggleTracker(id: string, on: string): boolean;
    trackers(month: string): any;
    undoEdit(redo: boolean): boolean;
    undoReview(month: string, id: string, token: string): void;
    weather(from: string, to: string): any;
    weekView(any_day: string, today: string): any;
    writable(): boolean;
    writeClipboard(blocks: any): any;
    /**
     * L'année : page de chaque mois et activité de chaque jour.
     */
    yearView(year: number, today: string): any;
}

/**
 * Une page graphique (autocollants, traits) : un document par bloc du carnet.
 */
export class CarnetPage {
    free(): void;
    [Symbol.dispose](): void;
    addPhoto(sha: string, ratio: number, approx: boolean, x: number, y: number, w: number, rot: number, scale: number, taken_day?: string | null, washi?: boolean | null): string;
    addStamp(model: string, tint: string, value: string, x: number, y: number, w: number, rot: number, scale: number, seed?: string | null): string;
    addSticker(sticker: string, tint: string, x: number, y: number, w: number, rot: number, scale: number): string;
    addStroke(tool: string, color: string, width: number, x: number, y: number, w: number, points: Float32Array | number[]): string;
    addWashi(pattern: string, tint: string, x: number, y: number, w: number, length: number, rot: number, scale: number, tear?: string | null): string;
    apply(updates: Array<any>): void;
    deleteItem(id: string): void;
    encodeState(): Uint8Array;
    hasPending(): boolean;
    isEmpty(): boolean;
    items(): any;
    /**
     * Les SHA-256 des photos référencées (corbeille comprise).
     */
    media(): string[];
    moveItem(id: string, x: number, y: number, w: number): void;
    constructor();
    restoreItem(id: string): void;
    schema(): number;
    sealMonth(month: string, tint: string): boolean;
    setPhotoWashi(id: string, washi: boolean): void;
    takeUpdates(): Array<any>;
    transform(id: string, rot: number, scale: number): void;
}

/**
 * Frontière des formats d'échange. Les blocs Markdown et HTML passent par readClipboard.
 */
export function importRows(source: string, format: string): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_carnet_free: (a: number, b: number) => void;
    readonly __wbg_carnetpage_free: (a: number, b: number) => void;
    readonly carnet_add: (a: number, b: any, c: any) => [number, number, number, number];
    readonly carnet_all: (a: number) => [number, number, number];
    readonly carnet_apply: (a: number, b: any) => [number, number];
    readonly carnet_applyPeriodTemplate: (a: number, b: any, c: any) => [number, number, number];
    readonly carnet_backlinks: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_breakHistory: (a: number) => void;
    readonly carnet_clearHistory: (a: number) => void;
    readonly carnet_collectionView: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_collections: (a: number) => [number, number, number];
    readonly carnet_createCollection: (a: number, b: number, c: number) => [number, number, number, number];
    readonly carnet_createTracker: (a: number, b: number, c: number) => [number, number, number, number];
    readonly carnet_cycleState: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_dayView: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly carnet_dbCell: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: any) => [number, number];
    readonly carnet_dbField: (a: number, b: number, c: number, d: any) => [number, number];
    readonly carnet_dbQuery: (a: number, b: number, c: number, d: any, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly carnet_dbRenameRow: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly carnet_dbSpec: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_dbView: (a: number, b: number, c: number, d: any) => [number, number];
    readonly carnet_delete: (a: number, b: number, c: number) => [number, number];
    readonly carnet_deleteCollection: (a: number, b: number, c: number) => [number, number];
    readonly carnet_deleteTracker: (a: number, b: number, c: number) => [number, number];
    readonly carnet_devices: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_diff: (a: number, b: number, c: number) => [number, number, number, number];
    readonly carnet_dismiss: (a: number, b: number, c: number) => [number, number];
    readonly carnet_enableDatabase: (a: number, b: number, c: number) => [number, number];
    readonly carnet_encodeState: (a: number) => [number, number];
    readonly carnet_formatText: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly carnet_get: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_hasPending: (a: number) => number;
    readonly carnet_historyState: (a: number) => [number, number, number];
    readonly carnet_importCalendar: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_importV0: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_isDismissed: (a: number, b: number, c: number) => number;
    readonly carnet_keep: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly carnet_makeTask: (a: number, b: number, c: number) => [number, number];
    readonly carnet_migrate: (a: number, b: number, c: number, d: any) => [number, number];
    readonly carnet_migrateDatabases: (a: number) => [number, number];
    readonly carnet_monthActivity: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_monthReview: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_monthView: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly carnet_mood: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_moveBlock: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly carnet_movePage: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly carnet_new: () => number;
    readonly carnet_observeSchema: (a: number, b: number) => void;
    readonly carnet_pref: (a: number, b: number, c: number) => [number, number];
    readonly carnet_prefs: (a: number) => [number, number, number];
    readonly carnet_purge: (a: number) => [number, number, number];
    readonly carnet_readClipboard: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly carnet_registerDeviceStream: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly carnet_removeRepeat: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_renameCollection: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly carnet_renameDevice: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly carnet_renameTracker: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly carnet_repeatEntry: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly carnet_repeatOf: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_repeats: (a: number) => [number, number, number];
    readonly carnet_restore: (a: number, b: number, c: number) => [number, number];
    readonly carnet_restoreCollection: (a: number, b: number, c: number) => [number, number];
    readonly carnet_restoreTracker: (a: number, b: number, c: number) => [number, number];
    readonly carnet_reviewTask: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly carnet_schema: (a: number) => number;
    readonly carnet_search: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly carnet_searchFiltered: (a: number, b: number, c: number, d: any, e: number) => [number, number, number];
    readonly carnet_setBlockOption: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly carnet_setBlockType: (a: number, b: number, c: number, d: any) => [number, number];
    readonly carnet_setHighlight: (a: number, b: number, c: number, d: number) => [number, number];
    readonly carnet_setMarks: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly carnet_setMood: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly carnet_setPageDetail: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly carnet_setPref: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly carnet_setState: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly carnet_setText: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly carnet_setTime: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly carnet_setWeather: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly carnet_spliceText: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly carnet_stampSchema: (a: number) => [number, number];
    readonly carnet_stateVector: (a: number) => [number, number];
    readonly carnet_supportedSchema: (a: number) => number;
    readonly carnet_takeUpdates: (a: number) => any;
    readonly carnet_toggleTracker: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly carnet_trackers: (a: number, b: number, c: number) => [number, number, number];
    readonly carnet_undoEdit: (a: number, b: number) => [number, number, number];
    readonly carnet_undoReview: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly carnet_weather: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly carnet_weekView: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly carnet_writable: (a: number) => number;
    readonly carnet_writeClipboard: (a: number, b: any) => [number, number, number];
    readonly carnet_yearView: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly carnetpage_addPhoto: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => [number, number, number, number];
    readonly carnetpage_addStamp: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number, number];
    readonly carnetpage_addSticker: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number, number];
    readonly carnetpage_addStroke: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number, number];
    readonly carnetpage_addWashi: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => [number, number, number, number];
    readonly carnetpage_apply: (a: number, b: any) => [number, number];
    readonly carnetpage_deleteItem: (a: number, b: number, c: number) => [number, number];
    readonly carnetpage_encodeState: (a: number) => [number, number];
    readonly carnetpage_hasPending: (a: number) => number;
    readonly carnetpage_isEmpty: (a: number) => number;
    readonly carnetpage_items: (a: number) => [number, number, number];
    readonly carnetpage_media: (a: number) => [number, number];
    readonly carnetpage_moveItem: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly carnetpage_new: () => number;
    readonly carnetpage_restoreItem: (a: number, b: number, c: number) => [number, number];
    readonly carnetpage_schema: (a: number) => number;
    readonly carnetpage_sealMonth: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly carnetpage_setPhotoWashi: (a: number, b: number, c: number, d: number) => [number, number];
    readonly carnetpage_takeUpdates: (a: number) => any;
    readonly carnetpage_transform: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly importRows: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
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
