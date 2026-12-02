/**
 * Banc Carnet : ce que coûtent les effets sur l'appareil où on l'ouvre.
 *
 * Chaque test tient le moteur éveillé (wake), mesure l'intervalle entre deux
 * images avec sa propre boucle, et lit les temps du moteur (onTimings : temps
 * GPU par passe si le navigateur expose timestamp-query). Verdict rapporté à
 * la cadence de l'écran que le gouverneur a déduite (60, 90, 120 Hz).
 *
 *   Tenu         p95 ≤ 1,25 × budget d'une image
 *   Limite       p95 ≤ 2 × budget
 *   Trop lourd   au-delà
 *
 * Rendu : presse-rs, celui de Carnet (P3b). `?rendu=ts` mesure le moteur TypeScript de Presse, avec
 * en plus ses matières (poussière, tissu, particules), candidates aux effets P1 et non portées.
 */
import { exemples, mesures, nombreFr } from "./textes.ts";
import { paperLight } from "./light.ts";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./style.css";
import { registerPwa } from "./pwa.ts";
import "./banc.css";
import { governorState } from "../gpu/governor.ts";
import { setMotionLevel } from "../motion-scale.ts";
import type { Presse } from "../presse/lib.ts";
import type { PresseRs } from "../presse/rs-host.ts";
import { gpuPasses, summarizeGpuPasses, type GpuPassTimes } from "../presse/rs-timings.ts";
import { measureArgon2id, type Argon2idReport } from "./vault-bench.ts";

let paperReport: Awaited<ReturnType<typeof import("./paper-bench.ts").paperBench>> | undefined;
let argon2id: Argon2idReport | undefined;
let measuringArgon2id = false;
const options = new URLSearchParams(location.search);
const TS = options.get("rendu") === "ts";
const vaultOnly = options.get("banc") === "argon2id";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const status = $("#status");
const tbody = $("#results");

type GpuBreakdown = { statistic: "mean" | "p95"; samples: number; ms: GpuPassTimes };
type Row = { test: string; fps: number; p95: number; jank: number; gpu: number | null; scale: number; verdict: string; note?: string; gpuPasses?: GpuBreakdown };
const rows: Row[] = [];
let timings: { total: number; gpu: boolean; passes?: GpuPassTimes }[] = [];
let p: Presse | PresseRs | null = null;
/** Le moteur TypeScript seulement (matières, Canvas UI). */
let pts: Presse | null = null;

// Images demandées par d'autres que le banc (le moteur, le gouverneur) : pour le test de sommeil.
let foreignRafs = 0;
let ownRaf = false;
const nativeRaf = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (cb: FrameRequestCallback) => {
  if (!ownRaf) foreignRafs++;
  return nativeRaf(cb);
};
const raf = (cb: FrameRequestCallback) => {
  ownRaf = true;
  const id = window.requestAnimationFrame(cb);
  ownRaf = false;
  return id;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Intervalles entre images pendant `ms` millisecondes, moteur tenu éveillé. */
function measure(ms: number, during?: (t: number) => void): Promise<number[]> {
  return new Promise((res) => {
    const out: number[] = [];
    timings = [];
    const stopGpu = p && "sampleGpu" in p ? p.sampleGpu?.(t => timings.push({ ...t, gpu: true })) : undefined;
    p?.wake(ms + 300);
    const t0 = performance.now();
    let last = t0;
    // performance.now() plutôt que l'horodatage de l'image : certains navigateurs le répètent d'un rappel à l'autre.
    const tick = () => {
      const now = performance.now();
      out.push(now - last);
      last = now;
      during?.(now - t0);
      if (now - t0 < ms) raf(tick);
      else {
        stopGpu?.();
        res(out.slice(3)); // les premières images portent le démarrage du test
      }
    };
    raf(tick);
  });
}

function row(test: string, dts: number[], note?: string): Row {
  const sorted = [...dts].sort((a, b) => a - b);
  const q = (x: number) => sorted[Math.min(sorted.length - 1, Math.floor(x * sorted.length))] ?? 0;
  const budget = 1000 / Math.max(30, governorState().hz);
  const p95 = q(0.95);
  const jank = dts.filter((d) => d > budget * 1.5).length / Math.max(1, dts.length);
  const gpuT = timings.filter((t) => t.gpu);
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const gpu = gpuT.length ? mean(gpuT.map(t => t.total)) : null;
  const passes = gpuT.flatMap(t => t.passes ? [t.passes] : []);
  const detail = passes.length ? {
    statistic: "mean" as const, samples: passes.length,
    ms: summarizeGpuPasses(passes, values => +mean(values).toFixed(3)),
  } : undefined;
  // Trop peu d'images pour juger (rendu logiciel, onglet en arrière-plan) : on ne conclut pas.
  if (dts.length < 10) return { test, fps: 0, p95: 0, jank: 0, gpu: null, scale: governorState().scale, verdict: mesures.mesureImpossible, note: mesures.mesureTropCourte(dts.length) };
  const verdict = p95 <= budget * 1.25 ? mesures.tenu : p95 <= budget * 2 ? mesures.limite : mesures.tropLourd;
  return { test, fps: Math.round(1000 / Math.max(1, q(0.5))), p95: Math.round(p95 * 10) / 10, jank: Math.round(jank * 1000) / 10, gpu: gpu === null ? null : Math.round(gpu * 100) / 100, scale: governorState().scale, verdict, note, gpuPasses: detail };
}

const verdictClasses = new Map<string, string>([[mesures.tenu, "ok"], [mesures.limite, "limite"], [mesures.tropLourd, "lent"]]);

function show(r: Row) {
  rows.push(r);
  const tr = document.createElement("tr");
  const cells = [r.test + (r.note ? ` — ${r.note}` : ""), nombreFr(r.fps), nombreFr(r.p95), `${nombreFr(r.jank)} %`, r.gpu === null ? "—" : nombreFr(r.gpu), mesures.echelle(r.scale), r.verdict];
  cells.forEach((c, i) => {
    const td = document.createElement(i === 0 ? "th" : "td");
    if (i === 0) td.setAttribute("scope", "row");
    td.textContent = c;
    if (i === 0 && r.gpuPasses) td.append(passDetails(r.gpuPasses));
    if (i === 6) td.dataset.verdict = verdictClasses.get(r.verdict) ?? "";
    tr.append(td);
  });
  tbody.append(tr);
}

function passDetails({ statistic, ms }: GpuBreakdown) {
  const detail = document.createElement("details");
  detail.className = "bn-gpu-passes";
  const summary = document.createElement("summary");
  summary.textContent = statistic === "p95" ? mesures.gpuPassesP95 : mesures.gpuPassesMoyenne;
  const list = document.createElement("dl");
  for (const key of gpuPasses) {
    const value = ms[key];
    if (value === undefined) continue;
    const label = document.createElement("dt"), duration = document.createElement("dd");
    label.textContent = mesures.gpuPassNames[key];
    duration.textContent = mesures.gpuDuree(value);
    list.append(label, duration);
  }
  detail.append(summary, list);
  return detail;
}

/* ───── Scène ───── */
const WORDS = [exemples.rappelerLePlombier, exemples.acheterDuCafe, exemples.reserverLeTrain, mesures.ecrireACamille, mesures.arroserLesPlantes, mesures.relireLeBrief, mesures.payerLaCantine, mesures.trierLesPhotos, mesures.rendreLesLivres, mesures.changerLesDraps];
function fillSource(n: number) {
  const src = $("#src");
  src.replaceChildren();
  $("#dst").replaceChildren();
  for (let i = 0; i < n; i++) {
    const li = document.createElement("li");
    li.className = "cn-row";
    li.innerHTML = `<span class="cn-mark"></span><span class="cn-bullet">•</span><span class="cn-time"></span><span class="cn-body"><span class="cn-text" data-gl-text data-gl-morph-id="b:${i}">${WORDS[i % WORDS.length]}</span></span>`;
    src.append(li);
  }
}
function migrateAll(n: number, round: number) {
  const dst = $("#dst");
  dst.replaceChildren();
  for (let i = 0; i < n; i++) {
    const li = document.createElement("li");
    li.className = "cn-row";
    li.innerHTML = `<span class="cn-mark"></span><span class="cn-bullet">•</span><span class="cn-time"></span><span class="cn-body"><span class="cn-text" data-gl-text data-gl-morph-from="b:${i}" data-r="${round}">${WORDS[i % WORDS.length]}</span></span>`;
    dst.append(li);
  }
}

/* ───── Tests ───── */
async function testSleep() {
  status.textContent = mesures.testSommeil;
  await sleep(2200); // laisser la fenêtre d'éveil se fermer
  const n0 = foreignRafs;
  let asleepTicks = 0;
  for (let i = 0; i < 50; i++) {
    await sleep(100);
    if (p?.engine?.asleep) asleepTicks++;
  }
  const n = foreignRafs - n0;
  const r: Row = { test: mesures.sommeilDuMoteur, fps: 0, p95: 0, jank: 0, gpu: null, scale: governorState().scale, verdict: n === 0 ? mesures.tenu : n < 30 ? mesures.limite : mesures.tropLourd, note: mesures.mesureSommeil(n, asleepTicks * 2) };
  show(r);
}
async function testMorph() {
  status.textContent = mesures.testMigration;
  fillSource(20);
  p?.relayout();
  await sleep(1800);
  migrateAll(20, 1);
  show(row(mesures.migration20, await measure(2000)));
}
function tsOnly(test: string) {
  show({ test, fps: 0, p95: 0, jank: 0, gpu: null, scale: governorState().scale, verdict: "—", note: mesures.moteurRequis });
}
async function testDust() {
  if (!TS) return tsOnly(mesures.matierePoussiere);
  status.textContent = mesures.poussiere4S;
  $("#dust").dataset.glMaterial = "poussiere";
  p?.relayout();
  await sleep(300);
  show(row(mesures.matierePoussiere, await measure(4000)));
  delete $("#dust").dataset.glMaterial;
  p?.relayout();
}
async function testCui(name: "tissu" | "particules", label: string) {
  if (!TS) return tsOnly(label);
  status.textContent = mesures.mesurePointeur(label);
  if (!pts) return;
  const { CUI_EFFECTS } = await import("../presse/lib.ts");
  pts.settings.cui.effect = CUI_EFFECTS.indexOf(name);
  const w = innerWidth;
  const h = innerHeight;
  const dts = await measure(4000, (t) => {
    // Un pointeur qui balaie l'écran en huit, pour que l'effet travaille.
    const x = w / 2 + Math.sin(t / 420) * w * 0.38;
    const y = h / 2 + Math.sin(t / 210) * h * 0.3;
    dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, pointerType: "mouse", bubbles: true }));
  });
  pts.settings.cui.effect = 0;
  show(row(label, dts));
}
/** P5 : papier éclairé (lampe du soir, le cas le plus cher) et 20 lignes à l'encre fraîche, dont 10 repassées du crayon. */
async function testInk() {
  status.textContent = mesures.testEncre;
  if (!p) return;
  const l = paperLight(new Date(), 22);
  p.settings.paperLight.light = [...l.light];
  p.settings.paperLight.lamp = [...l.lamp];
  fillSource(20);
  const now = String(Date.now());
  $("#src").querySelectorAll<HTMLElement>(".cn-text").forEach((t, i) => {
    if (i % 2) (t.dataset.glMat = "crayon"), (t.dataset.glInk = now);
    else t.dataset.glWet = now;
  });
  p.relayout();
  show(row(mesures.encreFraiche20PapierEclaire, await measure(3000)));
  p.settings.paperLight.light = [0, 0, 0, 0];
  p.settings.paperLight.lamp = [0, 0, 0.3, 0.15];
}
async function runAll() {
  if (!p?.engine) return;
  paperReport=undefined;
  rows.length = 0;
  tbody.replaceChildren();
  for (const b of document.querySelectorAll<HTMLButtonElement>("button")) b.disabled = true;
  await testSleep();
  await testMorph();
  await testDust();
  await testCui("tissu", mesures.tissu);
  await testCui("particules", mesures.particules);
  await testInk();
  for (const b of document.querySelectorAll<HTMLButtonElement>("button")) b.disabled = false;
  status.textContent = mesures.testsTermines;
}

type BatteryLike = { level: number; charging: boolean };
async function runBattery() {
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
  if (!nav.getBattery) {
    status.textContent = mesures.batterieIndisponible;
    return;
  }
  const b = await nav.getBattery();
  if (b.charging) {
    status.textContent = mesures.debrancher;
    return;
  }
  for (const x of document.querySelectorAll<HTMLButtonElement>("button")) x.disabled = true;
  const l0 = b.level;
  fillSource(20);
  p?.relayout();
  const t0 = performance.now();
  let round = 0;
  // Usage soutenu, pire cas réaliste : une migration de 20 tâches toutes les 1,5 s pendant 2 minutes.
  while (performance.now() - t0 < 120_000) {
    migrateAll(20, ++round);
    status.textContent = mesures.mesureBatterie(Math.round((performance.now() - t0) / 1000));
    await sleep(1500);
  }
  const drop = (l0 - b.level) * 100;
  const r: Row = { test: mesures.batterieUsageSoutenu, fps: 0, p95: 0, jank: 0, gpu: null, scale: governorState().scale, verdict: drop * 30 <= 15 ? mesures.tenu : drop * 30 <= 30 ? mesures.limite : mesures.tropLourd, note: mesures.baisseBatterie(drop, Math.round(drop * 30)) };
  show(r);
  for (const x of document.querySelectorAll<HTMLButtonElement>("button")) x.disabled = false;
  status.textContent = mesures.batterieTerminee;
}

async function runArgon2id() {
  if (measuringArgon2id) return;
  measuringArgon2id = true;
  const panel = $("#argon2-results");
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  buttons.forEach(button => { button.disabled = true; });
  panel.hidden = true;
  argon2id = undefined;
  status.textContent = mesures.argon2EnCours;
  try {
    argon2id = await measureArgon2id();
    const { profile, joins, createMs, wasmMemoryBytes } = argon2id;
    const times = joins.map(entry => entry.totalMs).sort((a, b) => a - b);
    const mib = (bytes: number) => Math.round(bytes / (1024 * 1024) * 10) / 10;
    $("#argon2-profile").textContent = mesures.argon2Profil(profile.id, profile.memoryKiB / 1024, profile.passes, profile.lanes);
    $("#argon2-join").textContent = mesures.argon2Resume(times[Math.floor(times.length / 2)]!, times.at(-1)!);
    $("#argon2-create").textContent = mesures.argon2Creation(createMs);
    $("#argon2-memory").textContent = mesures.argon2Memoire(mib(wasmMemoryBytes.initial), mib(wasmMemoryBytes.afterJoins));
    panel.hidden = false;
    status.textContent = mesures.testsTermines;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : mesures.argon2Impossible;
  } finally {
    buttons.forEach(button => {
      if (!button.hasAttribute("data-bench-graphics") || !p || p.engine) button.disabled = false;
    });
    measuringArgon2id = false;
  }
}

function report() {
  return {
    device: $("#device").textContent,
    rendu: vaultOnly ? null : TS ? "ts" : "rs",
    ua: navigator.userAgent,
    dpr: devicePixelRatio,
    screen: [screen.width, screen.height],
    governor: vaultOnly ? undefined : governorState(),
    rows,
    paper: paperReport,
    argon2id,
  };
}

$("#run-all").addEventListener("click", () => void runAll());
$("#run-battery").addEventListener("click", () => void runBattery());
$("#run-argon2").addEventListener("click", () => void runArgon2id());
$("#copy").addEventListener("click", async () => {
  const data = JSON.stringify(report(), null, 2);
  try {
    await navigator.clipboard.writeText(data);
    status.textContent = mesures.resultatsCopies;
  } catch {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    link.href = url;
    link.download = "carnet-banc.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = mesures.resultatsTelecharges;
  }
});

/* ───── Démarrage ───── */
async function describeDevice() {
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  const base = mesures.ecran(screen.width, screen.height, devicePixelRatio);
  if (!gpu) return mesures.sansGpu(base);
  const a = await gpu.requestAdapter();
  const info = a?.info;
  const name = info ? [info.vendor, info.architecture, info.description].filter(Boolean).join(" · ") : mesures.adaptateurInconnu;
  return mesures.descriptionGpu(name || mesures.adaptateurSansNom, a?.features.has("timestamp-query") ? mesures.tempsGpuMesures : mesures.tempsGpuNonExposes, base);
}
(window as unknown as { __banc: object }).__banc = { runAll, rows, report, get presse() { return p; }, get paper() { return paperReport; } };

if (vaultOnly) {
  document.querySelectorAll<HTMLElement>("[data-bench-graphics]").forEach(element => { element.hidden = true; });
  $("#instructions").textContent = mesures.argon2Consignes;
  $("#device").textContent = mesures.appareil(mesures.ecran(screen.width, screen.height, devicePixelRatio));
} else startGraphics();

function startGraphics() {
  void describeDevice().then((d) => ($("#device").textContent = mesures.appareil(d)));
  setMotionLevel("normal");
  const started: Promise<Presse | PresseRs> = TS
    ? import("../presse/lib.ts").then((m) => m.presse({ onDemand: true, effects: ["grain"], motion: "normal", onTimings: (t) => timings.push({ total: t.total, gpu: t.gpu }) }))
    : import("../presse/rs-host.ts").then((m) => m.presseRs({ onDemand: true }));
  $("#rendu").textContent = TS ? mesures.renduMoteurTypescriptDePresseComparaison : mesures.renduPresseRsCeluiDeCarnet;
  void started.then((x) => {
    p = x;
    if (TS) pts = x as Presse;
    if (!x.engine) {
      if (!measuringArgon2id && !argon2id) status.textContent = mesures.renduDeSecours;
      for (const b of document.querySelectorAll<HTMLButtonElement>("#run-all, #run-battery, #run-paper")) b.disabled = true;
      return;
    }
    const button = $<HTMLButtonElement>("#run-paper");
    button.hidden = TS;
    button.onclick = async () => {
      if (!("measurePaper" in x)) return;
      const buttons = [...document.querySelectorAll<HTMLButtonElement>("button")];
      buttons.forEach((b) => (b.disabled = true));
      paperReport = undefined;
      rows.length = 0;
      tbody.replaceChildren();
      status.textContent = mesures.gpuEnCours;
      try {
        const { paperBench } = await import("./paper-bench.ts");
        paperReport = await paperBench(x);
        for (const r of paperReport.results) {
          show({
            test: r.scene,
            fps: r.fps,
            p95: r.frameP95Ms,
            jank: r.jankPercent,
            gpu: r.gpuP95Ms,
            scale: governorState().scale,
            verdict: r.gpuP95Ms === null ? mesures.gpuNonMesure : r.gpuP95Ms <= r.budgetMs ? mesures.tenu : mesures.tropLourd,
            note: mesures.budgetPapier(r.queueP95Ms),
            gpuPasses: r.gpuPassP95Ms ? { statistic: "p95", samples: r.gpuSamples, ms: r.gpuPassP95Ms } : undefined,
          });
        }
        status.textContent = mesures.testsTermines;
      } catch (error) {
        status.textContent = String(error);
      } finally {
        buttons.forEach((b) => (b.disabled = false));
      }
    };
    fillSource(20);
    if (!measuringArgon2id && !argon2id) status.textContent = mesures.pret;
  });
}

registerPwa();
