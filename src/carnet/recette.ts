/**
 * Recette P1 (roadmap § 4.1) : ce qu'on ne peut savoir que sur le téléphone.
 *
 * Mesures automatiques : installation, stockage, WebGPU (cœur et mode compatibilité), écriture
 * IndexedDB (latence, durabilité, reprise après interruption), EXIF des photos.
 * Points manuels : saisie, TalkBack, interruptions, chacun OK / KO / sans objet + note.
 * Résultat : un JSON à copier, à déposer dans docs/carnet/terrain-android.json.
 */
import { carnet, commun, sauvegardes, verification } from "./textes.ts";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./style.css";
import "./recette.css";
import exifr from "exifr";
import { registerPwa } from "./pwa.ts";

type Status = "ok" | "ko" | "na" | "";
type Manual = Record<string, { status: Status; note: string }>;
const KEY = "carnet.recette.v1";
const auto: Record<string, unknown> = {};
let manual: Manual = {};
try {
  manual = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Manual;
} catch {
  /* première visite ou stockage bloqué */
}
const saveManual = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(manual));
  } catch {
    /* rien */
  }
};

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const status = (m: string) => ($("#status").textContent = m);

/* ───── Construction des sections ───── */
type Section = { id: string; title: string; lede: string; auto?: boolean; checks: [string, string][]; extra?: (host: HTMLElement) => void };

function autoBlock(host: HTMLElement, id: string) {
  const dl = el("dl", "rc-auto");
  dl.id = `auto-${id}`;
  dl.append(el("dt", "", verification.mesure), el("dd", "", verification.enCours));
  host.append(dl);
}
function showAuto(id: string, rows: [string, string][]) {
  const dl = $(`#auto-${id}`);
  dl.replaceChildren();
  for (const [k, v] of rows) dl.append(el("dt", "", k), el("dd", "", v));
}

function checkRow(id: string, label: string) {
  const li = el("li", "rc-check");
  const cur = manual[id] ?? { status: "", note: "" };
  const name = `chk-${id}`;
  const lab = el("p", "rc-label", label);
  lab.id = `${name}-label`;
  const group = el("div", "rc-choices");
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-labelledby", lab.id);
  for (const [v, t] of [["ok", verification.ok], ["ko", verification.ko], ["na", verification.sansObjet]] as const) {
    const b = el("button", `rc-choice rc-${v}`, t);
    b.type = "button";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(cur.status === v));
    b.addEventListener("click", () => {
      manual[id] = { ...(manual[id] ?? { note: "" }), status: manual[id]?.status === v ? "" : v };
      for (const x of group.querySelectorAll("button")) x.setAttribute("aria-checked", String(x === b && manual[id]!.status === v));
      saveManual();
    });
    group.append(b);
  }
  const note = el("input", "rc-note");
  note.type = "text";
  note.id = `${name}-note`;
  note.placeholder = verification.noteFacultative;
  note.setAttribute("aria-label", verification.noteDuTest(label));
  note.value = cur.note;
  note.addEventListener("input", () => {
    manual[id] = { ...(manual[id] ?? { status: "" }), note: note.value };
    saveManual();
  });
  li.append(lab, group, note);
  return li;
}

const SECTIONS: Section[] = [
  {
    id: "install",
    title: verification.installation,
    lede: verification.aideInstallation,
    auto: true,
    extra: (host) => {
      const label = el("label", "rc-label", verification.modeleDuTelephoneTeste);
      const model = el("input", "rc-note");
      model.id = "device-model";
      model.maxLength = 100;
      try {
        model.value = localStorage.getItem("carnet.recette.modele") ?? "";
      } catch { /* stockage indisponible */ }
      model.addEventListener("input", () => {
        try { localStorage.setItem("carnet.recette.modele", model.value); }
        catch { /* le modèle reste disponible pour l’export de cette session */ }
      });
      label.append(model);
      host.append(label);
    },
    checks: [
      ["install-icon", verification.iconeInstallee],
      ["install-offline", verification.ouvertureHorsLigne],
    ],
  },
  {
    id: "webgpu",
    title: verification.rendu,
    lede: verification.aideRendu,
    auto: true,
    checks: [],
  },
  {
    id: "saisie",
    title: verification.clavier,
    lede: verification.aideSaisie,
    checks: [
      ["in-accents", verification.accents],
      ["in-predict", verification.prediction],
      ["in-correct", verification.correction],
      ["in-dictate", verification.dictee],
      ["in-enter", verification.retourLigne],
      ["in-paste", verification.coller],
      ["in-select", verification.selection],
      ["in-emoji", verification.emoji],
      ["in-app", verification.editionDansCarnet],
    ],
    extra: (host) => {
      const ta = el("textarea", "rc-text");
      ta.id = "rc-text";
      ta.rows = 4;
      ta.placeholder = verification.exempleSaisie;
      ta.setAttribute("aria-label", verification.zoneDeSaisieDeLaRecette);
      const log = el("ol", "rc-log");
      log.setAttribute("aria-label", verification.evenementsDeSaisie);
      const push = (s: string) => {
        log.prepend(el("li", "", s));
        while (log.children.length > 14) log.lastElementChild!.remove();
      };
      ta.addEventListener("beforeinput", (e) => push(verification.saisie(e.inputType, e.data ? ` « ${e.data} »` : "", e.isComposing ? verification.composition : "")));
      ta.addEventListener("compositionstart", () => push(verification.debutComposition));
      ta.addEventListener("compositionend", (e) => push(verification.finComposition(e.data)));
      host.append(ta, log);
    },
  },
  {
    id: "talkback",
    title: verification.accessibilite,
    lede: verification.aideAccessibilite,
    checks: [
      ["tb-explore", verification.explorationTactile],
      ["tb-state", verification.etatAnnonce],
      ["tb-migrate", verification.migrationClavier],
      ["tb-review", verification.revueVocale],
      ["tb-input", verification.editionVocale],
      ["tb-keyboard", verification.focus],
      ["tb-zoom", verification.texteAgrandi],
      ["tb-nogpu", verification.renduDeSecours],
    ],
  },
  {
    id: "interrupt",
    title: verification.interruptions,
    lede: verification.aideInterruptions,
    auto: true,
    checks: [
      ["int-background", verification.arrierePlan],
      ["int-kill", verification.fermeture],
      ["int-review", verification.repriseRevue],
      ["int-reboot", verification.redemarrage],
    ],
    extra: (host) => {
      const bar = el("div", "rc-row");
      const start = el("button", "cn-btn rc-primary", verification.demarrerLEcriture);
      start.type = "button";
      start.id = "beat-start";
      const strict = el("label", "rc-toggle");
      const cb = el("input");
      cb.type = "checkbox";
      cb.id = "beat-strict";
      strict.append(cb, document.createTextNode(verification.durabiliteStricte));
      bar.append(start, strict);
      const big = el("p", "rc-big", "—");
      big.id = "beat-shown";
      big.setAttribute("aria-live", "off");
      host.append(bar, big);
    },
  },
  {
    id: "photos",
    title: verification.photos,
    lede: verification.aidePhotos,
    auto: true,
    checks: [["ph-picker", verification.galerie]],
    extra: (host) => {
      const input = el("input");
      input.type = "file";
      input.accept = "image/*";
      input.multiple = true;
      input.id = "ph-input";
      input.setAttribute("aria-label", verification.choisirDesPhotos);
      host.append(input);
    },
  },
];

function build() {
  const main = $("#sections");
  for (const s of SECTIONS) {
    const sec = el("section", "rc-sec");
    sec.setAttribute("aria-labelledby", `h-${s.id}`);
    const h = el("h2", "rc-h2", s.title);
    h.id = `h-${s.id}`;
    sec.append(h, el("p", "rc-p", s.lede));
    s.extra?.(sec);
    if (s.auto) autoBlock(sec, s.id);
    if (s.checks.length) {
      const ul = el("ul", "rc-checks");
      for (const [id, label] of s.checks) ul.append(checkRow(id, label));
      sec.append(ul);
    }
    main.append(sec);
  }
}

/* ───── 1. Installation et stockage ───── */
async function probeInstall() {
  const standalone = matchMedia("(display-mode: standalone)").matches;
  let persisted: boolean | null = null;
  try {
    persisted = (await navigator.storage?.persist?.()) ?? null;
  } catch {
    persisted = null;
  }
  const est = await navigator.storage?.estimate?.().catch(() => undefined);
  const mb = (n?: number) => (n == null ? "?" : sauvegardes.megaOctets(n / 1048576));
  auto.install = { standalone, controlled: !!navigator.serviceWorker?.controller, secure: isSecureContext, persisted, quota: est?.quota, usage: est?.usage };
  showAuto("install", [
    [verification.lanceeCommeApplication, standalone ? commun.oui : verification.nonOuverteDansUnOnglet],
    [verification.serviceWorkerActif, navigator.serviceWorker?.controller ? commun.oui : verification.pasEncoreRechargeUneFois],
    [verification.stockageProtege, persisted == null ? verification.apiAbsente : persisted ? commun.oui : verification.refuse],
    [verification.quotaUtilise, `${mb(est?.quota)}, ${mb(est?.usage)}`],
  ]);
}

/* ───── 2. WebGPU ───── */
async function probeWebGpu() {
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (!gpu) {
    auto.webgpu = { available: false };
    showAuto("webgpu", [[verification.webgpu, verification.absentDeCeNavigateur]]);
    return;
  }
  const describe = (a: GPUAdapter | null) => {
    if (!a) return null;
    const l = a.limits;
    return {
      info: { vendor: a.info?.vendor, architecture: a.info?.architecture, description: a.info?.description },
      fallback: (a as GPUAdapter & { isFallbackAdapter?: boolean }).isFallbackAdapter ?? a.info?.isFallbackAdapter ?? null,
      features: [...a.features].sort(),
      limits: {
        maxTextureDimension2D: l.maxTextureDimension2D,
        maxStorageBuffersPerShaderStage: l.maxStorageBuffersPerShaderStage,
        maxStorageTexturesPerShaderStage: l.maxStorageTexturesPerShaderStage,
        maxComputeWorkgroupStorageSize: l.maxComputeWorkgroupStorageSize,
        maxComputeInvocationsPerWorkgroup: l.maxComputeInvocationsPerWorkgroup,
        maxBufferSize: l.maxBufferSize,
      },
    };
  };
  const core = await gpu.requestAdapter().catch(() => null);
  const compat = await gpu.requestAdapter({ featureLevel: "compatibility" } as GPURequestAdapterOptions).catch(() => null);
  auto.webgpu = { available: true, core: describe(core), compat: describe(compat), preferredFormat: gpu.getPreferredCanvasFormat() };
  const c = describe(core) ?? describe(compat);
  showAuto("webgpu", [
    [verification.adaptateurComplet, core ? commun.oui : commun.non],
    [verification.modeCompatibilite, compat ? commun.oui : commun.non],
    [carnet.gpu, c ? [c.info.vendor, c.info.architecture, c.info.description].filter(Boolean).join(" · ") || verification.sansNom : "—"],
    [verification.tempsGpuMesurables, c?.features.includes("timestamp-query") ? commun.oui : commun.non],
    [verification.stockageEnCompute, c ? verification.limitesStockage(c.limits.maxStorageBuffersPerShaderStage, c.limits.maxStorageTexturesPerShaderStage) : "—"],
  ]);
}

/* ───── 5. Interruptions ───── */
function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("carnet-recette", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("beats", { keyPath: "seq" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function probeInterrupt() {
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch (e) {
    auto.interrupt = { error: String(e) };
    showAuto("interrupt", [[verification.indexeddb, verification.indisponible(String(e))]]);
    return;
  }
  // Ce qui a survécu à la session précédente.
  const found = await new Promise<{ max: number; at: number; gaps: number; count: number }>((res) => {
    const t = db.transaction("beats", "readonly");
    const req = t.objectStore("beats").getAll();
    req.onsuccess = () => {
      const all = (req.result as { seq: number; t: number }[]).sort((a, b) => a.seq - b.seq);
      let gaps = 0;
      for (let i = 1; i < all.length; i++) if (all[i]!.seq !== all[i - 1]!.seq + 1) gaps++;
      const last = all.at(-1);
      res({ max: last?.seq ?? 0, at: last?.t ?? 0, gaps, count: all.length });
    };
    req.onerror = () => res({ max: 0, at: 0, gaps: -1, count: 0 });
  });
  const lat: Record<"relaxed" | "strict", number[]> = { relaxed: [], strict: [] };
  const q = (v: number[], p: number) => (v.length ? [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(p * v.length))]!.toFixed(1) : "—");
  const render = () => {
    auto.interrupt = {
      foundAtStart: found,
      latencyMs: Object.fromEntries((["relaxed", "strict"] as const).map((k) => [k, { n: lat[k].length, p50: q(lat[k], 0.5), p95: q(lat[k], 0.95) }])),
    };
    showAuto("interrupt", [
      [verification.retrouveAuDemarrage, found.count ? verification.ecritureRetrouvee(found.max, new Date(found.at).toLocaleTimeString("fr-FR")) : verification.rienPremierLancement],
      [verification.trousDansLaSequence, found.gaps < 0 ? verification.lectureImpossible : String(found.gaps)],
      [verification.ecritureRelacheeP50P95, verification.latence(q(lat.relaxed, 0.5), q(lat.relaxed, 0.95), lat.relaxed.length)],
      [verification.ecritureStricteP50P95, verification.latence(q(lat.strict, 0.5), q(lat.strict, 0.95), lat.strict.length)],
    ]);
  };
  render();
  let seq = found.max;
  let running = false;
  let timer = 0;
  const shown = $("#beat-shown");
  const strict = $<HTMLInputElement>("#beat-strict");
  const write = () => {
    const n = ++seq;
    const mode = strict.checked ? "strict" : "relaxed";
    const t0 = performance.now();
    const tx = db.transaction("beats", "readwrite", { durability: mode });
    tx.objectStore("beats").put({ seq: n, t: Date.now() });
    tx.oncomplete = () => {
      lat[mode].push(performance.now() - t0);
      shown.textContent = verification.dernierEnregistrement(n);
      if (n % 10 === 0) render();
    };
    tx.onerror = () => (shown.textContent = verification.echecEcriture(n, String(tx.error)));
  };
  $("#beat-start").addEventListener("click", (ev) => {
    running = !running;
    (ev.currentTarget as HTMLButtonElement).textContent = running ? verification.arreterLEcriture : verification.demarrerLEcriture;
    clearInterval(timer);
    if (running) timer = window.setInterval(write, 100);
    else render();
  });
}

/* ───── 6. Photos ───── */
function probePhotos() {
  showAuto("photos", [[commun.photos, verification.aucuneChoisie]]);
  $<HTMLInputElement>("#ph-input").addEventListener("change", async (ev) => {
    const files = [...((ev.target as HTMLInputElement).files ?? [])];
    status(verification.lecturePhotos(files.length));
    const rows: { name: string; type: string; size: number; date: boolean; gps: boolean }[] = [];
    for (const f of files) {
      let date = false;
      let gps = false;
      try {
        const ex = (await exifr.parse(f, ["DateTimeOriginal", "CreateDate"])) as Record<string, unknown> | undefined;
        date = !!(ex?.DateTimeOriginal || ex?.CreateDate);
        const g = await exifr.gps(f).catch(() => undefined);
        gps = !!(g && Number.isFinite(g.latitude) && Number.isFinite(g.longitude));
      } catch {
        /* image sans EXIF lisible */
      }
      rows.push({ name: f.name.replace(/^.*[\\/]/, ""), type: f.type, size: f.size, date, gps });
    }
    const n = rows.length;
    const withDate = rows.filter((r) => r.date).length;
    const withGps = rows.filter((r) => r.gps).length;
    auto.photos = { n, withDate, withGps, types: [...new Set(rows.map((r) => r.type))] };
    showAuto("photos", [
      [verification.photosLues, String(n)],
      [verification.avecDateExif, `${withDate} / ${n}`],
      [verification.avecGps, `${withGps} / ${n}`],
      [verification.formats, [...new Set(rows.map((r) => r.type || "?"))].join(", ")],
    ]);
    status(verification.photosLocales);
  });
}

/* ───── Résultats ───── */
$("#copy").addEventListener("click", () => {
  const out = {
    format: "carnet-terrain/1",
    at: new Date().toISOString(),
    device: { model: $<HTMLInputElement>("#device-model").value.trim() || null, ua: navigator.userAgent, screen: [screen.width, screen.height], dpr: devicePixelRatio, lang: navigator.language },
    auto,
    manual,
  };
  const text = JSON.stringify(out, null, 2);
  navigator.clipboard.writeText(text).then(
    () => status(verification.resultatsCopies),
    () => {
      const ta = el("textarea", "rc-text");
      ta.value = text;
      ta.readOnly = true;
      ta.rows = 10;
      $("#sections").prepend(ta);
      ta.select();
      status(verification.copieManuelle);
    },
  );
});

build();
registerPwa((activate) => {
  $("#update").hidden = false;
  $("#update-go").addEventListener("click", activate, { once: true });
});
void probeInstall();
void probeWebGpu();
void probeInterrupt();
probePhotos();
