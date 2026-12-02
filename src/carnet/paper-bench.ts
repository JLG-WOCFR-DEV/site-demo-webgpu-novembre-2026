import type { PresseRs } from "../presse/rs-host.ts";
import { summarizeGpuPasses, type GpuTiming } from "../presse/rs-timings.ts";
import type { PageItem } from "./core.ts";
import { publishPaper } from "./paper-scene.ts";
import { mesures } from "./textes.ts";
export async function paperBench(p: PresseRs) {
  if (!p.engine || !p.measurePaper) throw new Error(mesures.renduDeSecours);
  const items: PageItem[] = Array.from({ length: 1000 }, (_, i) => ({
    type: "stroke",
    id: String(i),
    createdAt: 0,
    z: i,
    tool: i % 3 === 0 ? "crayon" : "encre",
    width: 1.6,
    color: "#385e4c",
    anchor: { x: (i * 17) % 380, y: (i * 7) % 216, w: 420 },
    points: [0, 0, 0.2, 6, -3, 0.4, 14, 4, 0.8, 20, 2, 0.6, 28, 5, 0.3],
  }));
  items.push({
    type: "sticker",
    id: "s",
    sticker: "saison/feuille",
    tint: "automne",
    createdAt: 0,
    z: 1000,
    anchor: { x: 50, y: 55, w: 420 },
    rot: -9,
    scale: 1,
  });
  const layer = document.createElement("div");
  layer.className = "cn-decor bn-paper";
  layer.dataset.glIgnore = "";
  document.body.append(layer);
  publishPaper(layer, items);
  const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
  const results = [];
  try {
    for (const [scene, fold, season] of [
      [mesures.traitsGpu, 0, 0],
      [mesures.pliGpu, 0.4, 0],
      [mesures.saisonGpu, 0, 4],
    ] as const) {
      if ((fold || season) && matchMedia("(prefers-reduced-motion: reduce)").matches) continue;
      const samples: number[] = [],
        gpu: GpuTiming[] = [],
        intervals: number[] = [];
      for (let i = 0; i < 78; i++) {
        await frame();
        const ms = await p.measurePaper([fold, season, 0.1 + (0.8 * i) / 78, 0.5], true);
        if (i >= 6 && ms.rendered) {
          samples.push(ms.queueMs);
          if (ms.gpu) gpu.push(ms.gpu);
        }
      }
      let last = await frame();
      for (let i = 0; i < 78; i++) {
        const now = await frame();
        await p.measurePaper([fold, season, 0.1 + (0.8 * i) / 78, 0.5], true, false);
        if (i >= 6) intervals.push(now - last);
        last = now;
      }
      const art = p.engine.stats().paper;
      if (!art.pages || art.triangles < 1000 || !samples.length) throw new Error(mesures.renduDeSecours);
      const q = (values: number[]) => +values.sort((a, b) => a - b)[Math.ceil(0.95 * values.length) - 1]!.toFixed(3);
      results.push({
        scene,
        strokes: 1000,
        triangles: art.triangles,
        samples: samples.length,
        gpuSamples: gpu.length,
        gpuP95Ms: gpu.length ? q(gpu.map(t => t.total)) : null,
        gpuPassP95Ms: gpu.length ? summarizeGpuPasses(gpu.map(t => t.passes), q) : null,
        queueP95Ms: q(samples),
        frameP95Ms: q(intervals),
        jankPercent: +((100 * intervals.filter((t) => t > 25).length) / intervals.length).toFixed(1),
        fps: +((1000 * intervals.length) / intervals.reduce((a, b) => a + b, 0)).toFixed(1),
        budgetMs: 8,
      });
    }
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "low-power" });
    return {
      format: "carnet-papier/2",
      at: new Date().toISOString(),
      userAgent: navigator.userAgent,
      backend: p.engine.stats().info,
      adapter: adapter?.info.description || adapter?.info.architecture,
      viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      results,
    };
  } finally {
    layer.remove();
    p.wake();
  }
}
