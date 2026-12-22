import type { ArrayBufferTarget, Muxer } from "webm-muxer";
import { clockHeldBy, clockNow, setClockSource } from "./clock.ts";

export type RecordOptions = {
  fps: number;
  seconds: number;
  onProgress?: (done: number, total: number) => void;
  onDone: (video: Blob | null, error?: string) => void;
};

type Slot = { buf: GPUBuffer; busy: boolean };

// L'horloge des animations vit dans clock.ts ; l'enregistrement en cours la tient (son horloge virtuelle remplace
// performance.now()).
export { clockNow };

/**
 * Enregistreur à pas fixe. À chaque image, le moteur copie la texture du
 * canvas dans un tampon (copyTextureToBuffer), puis le recorder la lit et
 * l'encode en VP9, horodatée n / fps. L'horloge du moteur n'avance que si
 * l'image a pu être copiée : la vidéo dure exactement `seconds`, image par
 * image, même si le rendu réel a pris dix fois plus de temps.
 *
 * Pourquoi pas new VideoFrame(canvas) : sur un canvas WebGPU, l'image peut
 * déjà être rendue au compositeur ; selon le pilote, on lit du noir.
 */
export class Recorder {
  now: number;
  done = false;
  private n = 0;
  private queued = 0;
  private total: number;
  private step: number;
  private width: number;
  private height: number;
  private stride: number;
  private slots: Slot[] = [];
  private pending: Slot | null = null;
  private chain: Promise<void> = Promise.resolve();
  private encoder: VideoEncoder | null = null;
  private muxer: Muxer<ArrayBufferTarget> | null = null;
  /** Le fabricant du fichier .webm, chargé à la première capture : les pages qui n'enregistrent pas ne le paient pas. */
  private muxerPret: Promise<void> = Promise.resolve();
  /** Les images encodées avant qu'il arrive, dans l'ordre. */
  private enAttente: [EncodedVideoChunk, EncodedVideoChunkMetadata | undefined][] = [];
  private reported = false;

  constructor(
    private device: GPUDevice,
    canvas: HTMLCanvasElement,
    private format: GPUTextureFormat,
    start: number,
    private o: RecordOptions,
  ) {
    this.now = start;
    setClockSource(this);
    this.total = Math.max(1, Math.round(o.fps * o.seconds));
    this.step = 1000 / o.fps;
    // VP9 exige des dimensions paires ; les lignes copiées sont alignées sur 256 octets.
    this.width = canvas.width & ~1;
    this.height = canvas.height & ~1;
    this.stride = Math.ceil((this.width * 4) / 256) * 256;
    if (typeof VideoEncoder === "undefined") {
      this.fail("WebCodecs absent de ce navigateur");
      return;
    }
    for (let i = 0; i < 4; i++) {
      this.slots.push({ buf: device.createBuffer({ size: this.stride * this.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false });
    }
    this.muxerPret = import("webm-muxer").then(({ ArrayBufferTarget, Muxer }) => {
      this.muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "V_VP9", width: this.width, height: this.height, frameRate: o.fps } });
      for (const [chunk, meta] of this.enAttente.splice(0)) this.muxer.addVideoChunk(chunk, meta);
    });
    this.muxerPret.catch((e) => this.fail(String(e)));
    this.encoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          if (this.muxer) this.muxer.addVideoChunk(chunk, meta);
          else this.enAttente.push([chunk, meta]);
        } catch (e) {
          this.fail(String(e));
        }
      },
      error: (e) => this.fail(String(e)),
    });
    this.encoder.configure({ codec: "vp09.00.10.08", width: this.width, height: this.height, bitrate: 12_000_000, framerate: o.fps });
  }

  /** Avant la fin de l'encodeur de commandes : copie de l'image du canvas, si un tampon est libre. */
  copy(enc: GPUCommandEncoder, tex: GPUTexture) {
    this.pending = null;
    if (this.done || this.queued >= this.total || tex.width < this.width || tex.height < this.height) return;
    const slot = this.slots.find((s) => !s.busy);
    if (!slot) return; // tous les tampons sont en lecture : on rejoue la même image
    slot.busy = true;
    enc.copyTextureToBuffer({ texture: tex }, { buffer: slot.buf, bytesPerRow: this.stride }, [this.width, this.height]);
    this.pending = slot;
  }

  /** Après submit : lecture asynchrone, encodage dans l'ordre, horloge avancée d'un pas. */
  afterSubmit() {
    const slot = this.pending;
    this.pending = null;
    if (!slot) return;
    const i = this.queued++;
    this.now += this.step;
    const read = slot.buf.mapAsync(GPUMapMode.READ);
    this.chain = this.chain.then(async () => {
      try {
        await read;
        if (this.reported) return;
        const data = new Uint8Array(slot.buf.getMappedRange()).slice();
        slot.buf.unmap();
        slot.busy = false;
        const frame = new VideoFrame(data, {
          format: this.format === "bgra8unorm" ? "BGRX" : "RGBX",
          codedWidth: this.width,
          codedHeight: this.height,
          layout: [{ offset: 0, stride: this.stride }],
          timestamp: Math.round((i * 1e6) / this.o.fps),
          duration: Math.round(1e6 / this.o.fps),
        });
        this.encoder?.encode(frame, { keyFrame: i % (this.o.fps * 2) === 0 });
        frame.close();
        this.n++;
        this.o.onProgress?.(this.n, this.total);
        if (this.n >= this.total) await this.finish();
      } catch (e) {
        this.fail(String(e));
      }
    });
    if (this.queued >= this.total) this.release();
  }

  private release() {
    this.done = true;
    if (clockHeldBy(this)) setClockSource(null);
  }

  stop() {
    this.release();
    this.total = this.queued;
    this.chain = this.chain.then(() => this.finish());
  }

  private report(video: Blob | null, error?: string) {
    if (this.reported) return;
    this.reported = true;
    for (const s of this.slots) s.buf.destroy();
    this.o.onDone(video, error);
  }

  private fail(msg: string) {
    console.warn("[pli] capture :", msg);
    this.release();
    this.report(null, msg);
  }

  private async finish() {
    if (this.reported) return;
    try {
      await this.encoder?.flush();
      this.encoder?.close();
      await this.muxerPret;
      this.muxer?.finalize();
      const buf = this.muxer?.target.buffer;
      this.report(buf && this.n ? new Blob([buf], { type: "video/webm" }) : null, buf && this.n ? undefined : "aucune image");
    } catch (e) {
      this.fail(String(e));
    }
  }
}

/**
 * Capture pour une page qui a sa propre boucle WebGPU (pages Kerguéhennec) :
 * copy() juste avant submit, after() juste après. Le canvas doit être
 * configuré avec GPUTextureUsage.COPY_SRC.
 */
export function recordable(device: GPUDevice, canvas: HTMLCanvasElement, format: GPUTextureFormat) {
  let rec: Recorder | null = null;
  const snap = new Snapshot(device, format);
  return {
    copy(enc: GPUCommandEncoder, tex: GPUTexture) {
      rec?.copy(enc, tex);
      snap.copy(enc, tex);
    },
    after() {
      snap.after();
      if (!rec) return;
      rec.afterSubmit();
      if (rec.done) rec = null;
    },
    /** Une capture (vidéo ou instantané) attend des images : la boucle ne doit ni sauter d'image ni s'endormir. */
    get busy() {
      return !!rec || snap.busy;
    },
    caps: {
      snapshot: (cb: (png: Blob | null) => void) => snap.request(cb),
      record: (o: RecordOptions) => {
        if (rec) return false;
        rec = new Recorder(device, canvas, format, performance.now(), o);
        return true;
      },
      stopRecord: () => rec?.stop(),
    },
  };
}

/**
 * Instantané PNG de l'image du canvas : demandé à tout moment, servi à
 * l'image suivante (copie de texture, lecture, conversion). Même raison que
 * pour la vidéo : on lit la texture, pas le canvas.
 */
export class Snapshot {
  private want: ((png: Blob | null) => void) | null = null;
  private pending: { buf: GPUBuffer; w: number; h: number; stride: number; cb: (png: Blob | null) => void } | null = null;
  constructor(
    private device: GPUDevice,
    private format: GPUTextureFormat,
  ) {}
  request(cb: (png: Blob | null) => void) {
    this.want = cb;
  }
  get busy() {
    return !!this.want || !!this.pending;
  }
  copy(enc: GPUCommandEncoder, tex: GPUTexture) {
    if (!this.want) return;
    const w = tex.width;
    const h = tex.height;
    const stride = Math.ceil((w * 4) / 256) * 256;
    const buf = this.device.createBuffer({ size: stride * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: stride }, [w, h]);
    this.pending = { buf, w, h, stride, cb: this.want };
    this.want = null;
  }
  after() {
    const p = this.pending;
    this.pending = null;
    if (!p) return;
    const bgra = this.format === "bgra8unorm";
    p.buf
      .mapAsync(GPUMapMode.READ)
      .then(async () => {
        const src = new Uint8Array(p.buf.getMappedRange());
        const img = new ImageData(p.w, p.h);
        for (let y = 0; y < p.h; y++) {
          for (let x = 0; x < p.w; x++) {
            const i = y * p.stride + x * 4;
            const o = (y * p.w + x) * 4;
            img.data[o] = src[i + (bgra ? 2 : 0)]!;
            img.data[o + 1] = src[i + 1]!;
            img.data[o + 2] = src[i + (bgra ? 0 : 2)]!;
            img.data[o + 3] = 255;
          }
        }
        p.buf.unmap();
        p.buf.destroy();
        const c = new OffscreenCanvas(p.w, p.h);
        c.getContext("2d")!.putImageData(img, 0, 0);
        p.cb(await c.convertToBlob({ type: "image/png" }));
      })
      .catch(() => p.cb(null));
  }
}
