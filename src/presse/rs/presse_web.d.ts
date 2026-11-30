/* tslint:disable */
/* eslint-disable */

export class PaperPage {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    draw(p: PresseWeb, reraster: boolean, animate: boolean): boolean;
    dry(): boolean;
}

export class PresseWeb {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Ouvre WebGPU sur `canvas`. Échoue (sans rien casser) si le navigateur n'a pas d'adaptateur.
     */
    static create(canvas: HTMLCanvasElement): Promise<PresseWeb>;
    endTiming(): Promise<number>;
    frames(): number;
    glyphCount(): number;
    info(): string;
    /**
     * Provoque la perte de l'appareil (test de reconstruction).
     */
    loseDevice(): void;
    /**
     * L'appareil a été perdu : recréer un `PresseWeb` et lui rendre atlas et glyphes.
     */
    lost(): boolean;
    paperPage(canvas: HTMLCanvasElement, vertices: Float32Array | number[], split: number): PaperPage;
    /**
     * Peint une image. `false` : image sautée (surface pas prête), à redemander.
     */
    render(css_w: number, css_h: number, dpr: number, time: number, reduced: boolean, motion: number, paper_r: number, paper_g: number, paper_b: number, grain: number): boolean;
    /**
     * Taille du canvas en pixels physiques.
     */
    resize(w: number, h: number): void;
    setElems(data: Float32Array | number[]): void;
    setGlyphs(data: Uint8Array | number[]): void;
    /**
     * Carnet, papier éclairé : direction (x, y), relief, 0 ; chaleur, flaque, centre (u, v).
     */
    setLight(lx: number, ly: number, relief: number, l3: number, warm: number, pool: number, pu: number, pv: number): void;
    setMsdf(w: number, h: number, rgba: Uint8Array | number[]): void;
    setPaperEffects(fold: number, season: number, progress: number, anchor: number): void;
    setStickerAtlas(w: number, h: number, rgba: Uint8Array | number[]): void;
    startTiming(): boolean;
    /**
     * Attend la fin du travail soumis sur cette file (mesure borne supérieure au GPU).
     */
    workDone(): Promise<void>;
    writeAtlas(x: number, y: number, w: number, h: number, data: Uint8Array | number[]): void;
}

/**
 * Coordonnées des triangles dans le repère du trait. La page conserve sa pression et son ancre.
 */
export function strokeMesh(points: Float32Array | number[], width: number, tool: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_paperpage_free: (a: number, b: number) => void;
    readonly __wbg_presseweb_free: (a: number, b: number) => void;
    readonly paperpage_draw: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly paperpage_dry: (a: number) => number;
    readonly presseweb_create: (a: any) => any;
    readonly presseweb_endTiming: (a: number) => any;
    readonly presseweb_frames: (a: number) => number;
    readonly presseweb_glyphCount: (a: number) => number;
    readonly presseweb_info: (a: number) => [number, number];
    readonly presseweb_loseDevice: (a: number) => void;
    readonly presseweb_lost: (a: number) => number;
    readonly presseweb_paperPage: (a: number, b: any, c: number, d: number, e: number) => [number, number, number];
    readonly presseweb_render: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number];
    readonly presseweb_resize: (a: number, b: number, c: number) => void;
    readonly presseweb_setElems: (a: number, b: number, c: number) => void;
    readonly presseweb_setGlyphs: (a: number, b: number, c: number) => void;
    readonly presseweb_setLight: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly presseweb_setMsdf: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly presseweb_setPaperEffects: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly presseweb_setStickerAtlas: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly presseweb_startTiming: (a: number) => number;
    readonly presseweb_workDone: (a: number) => any;
    readonly presseweb_writeAtlas: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly strokeMesh: (a: number, b: number, c: number, d: number) => [number, number];
    readonly wasm_bindgen_53aa9c2f7f0f9f26___convert__closures_____invoke___js_sys_af9d0844f2d7ac26___Function_fn_wasm_bindgen_53aa9c2f7f0f9f26___JsValue_____wasm_bindgen_53aa9c2f7f0f9f26___sys__Undefined___js_sys_af9d0844f2d7ac26___Function_fn_wasm_bindgen_53aa9c2f7f0f9f26___JsValue_____wasm_bindgen_53aa9c2f7f0f9f26___sys__Undefined_______true_: (a: number, b: number, c: any, d: any) => void;
    readonly wasm_bindgen_53aa9c2f7f0f9f26___convert__closures_____invoke___wasm_bindgen_53aa9c2f7f0f9f26___JsValue__core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_53aa9c2f7f0f9f26___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_53aa9c2f7f0f9f26___convert__closures_____invoke___wasm_bindgen_53aa9c2f7f0f9f26___sys__JsNullable_wgpu_8e9fa62fa893d6e8___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_53aa9c2f7f0f9f26___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_53aa9c2f7f0f9f26___convert__closures_____invoke___wasm_bindgen_53aa9c2f7f0f9f26___sys__JsNullable_wgpu_8e9fa62fa893d6e8___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_53aa9c2f7f0f9f26___JsError___true__26: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_53aa9c2f7f0f9f26___convert__closures_____invoke___wasm_bindgen_53aa9c2f7f0f9f26___sys__JsNullable_wgpu_8e9fa62fa893d6e8___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_9b3796e30d99ddb7___result__Result_____wasm_bindgen_53aa9c2f7f0f9f26___JsError___true__27: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_53aa9c2f7f0f9f26___convert__closures_____invoke___wgpu_8e9fa62fa893d6e8___backend__webgpu__webgpu_sys__gen_GpuDeviceLostInfo__GpuDeviceLostInfo______true_: (a: number, b: number, c: any) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_destroy_closure: (a: number, b: number) => void;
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
