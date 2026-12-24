/**
 * L'eau de la descente (src/presse/recit.ts, scène « descente ») : un shader plein cadre, sans texture.
 *
 * La surface ondule puis sort par le haut ; les rayons du jour s'éteignent avec la profondeur ; deux parois de roche
 * se resserrent, éclairées par une lampe qui suit le pointeur ; la neige marine tombe sur trois plans ; un geste ou un
 * appui lance une onde, qui plie l'image près de la surface et allume le plancton dans le noir.
 *
 * Ne dessine que lorsque la scène est à l'écran. Mouvement réduit : le temps est figé, sans onde ; une image par
 * changement de profondeur ou de lampe.
 */
import { getDevice, recoverable } from "../components/device.ts";
import { demanderImage } from "../gpu/rythme.ts";
import { clockNow } from "../gpu/clock.ts";

const ONDES = 8;
const VIE = 3.2;
/** Hauteurs d'écran que le décor parcourt pendant la descente. */
const COURSE = 3.4;

export const ABYSSE_WGSL = /* wgsl */ `
struct U {
  taille: vec2f,
  temps: f32,
  course: f32,
  jour: f32,
  fin: f32,
  profond: f32,
  graine: f32,
  lampe: vec4f,
  papier: vec4f,
  ondes: array<vec4f, ${ONDES}>,
}
@group(0) @binding(0) var<uniform> u: U;

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}

fn hash(p: vec2f) -> f32 {
  var q = fract(vec3f(p.x, p.y, p.x) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
fn hash2(p: vec2f) -> vec2f { return vec2f(hash(p), hash(p + 71.7)); }
fn bruit(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), w.x), mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), w.x), w.y);
}
fn relief(p0: vec2f) -> f32 {
  var p = p0;
  var a = 0.5;
  var s = 0.0;
  for (var k = 0; k < 5; k++) {
    s += a * abs(bruit(p) * 2.0 - 1.0);
    p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return s;
}
/** Distance au bord d'une paroi : négative dans la roche. */
fn paroi(q: vec2f, asp: f32, y: f32, g: f32, large: f32) -> f32 {
  let gauche = large * (0.45 + 0.9 * bruit(vec2f(y * 1.1, g))) + 0.05 * bruit(vec2f(y * 6.0, g + 4.0)) + 0.016 * bruit(vec2f(y * 23.0, g));
  let droite = large * (0.45 + 0.9 * bruit(vec2f(y * 0.9, g + 9.0))) + 0.05 * bruit(vec2f(y * 5.0, g + 14.0)) + 0.016 * bruit(vec2f(y * 21.0, g));
  return min(q.x - gauche, asp - q.x - droite);
}
/** Une méduse : cloche qui bat, filaments. Rend (lueur, liseré). */
fn meduse(p0: vec2f, t: f32) -> vec2f {
  let bat = 0.5 + 0.5 * sin(t * 1.7);
  var p = p0 / vec2f(1.0 + 0.10 * bat, 1.0 - 0.10 * bat);
  let r = length(p * vec2f(1.0, 1.25));
  let cloche = smoothstep(1.0, 0.9, r) * smoothstep(0.24, 0.10, p.y + 0.06 * cos(p.x * 14.0));
  let bord = cloche * smoothstep(0.55, 1.0, r) + cloche * 0.35 * pow(abs(cos(atan2(p.x, 0.9 - p.y) * 9.0)), 12.0);
  var fils = 0.0;
  for (var k = 0; k < 6; k++) {
    let fk = f32(k);
    let x = (fk - 2.5) * 0.24 + 0.09 * sin(p.y * 3.2 - t * 1.4 + fk * 1.7) * p.y;
    let long = 1.7 + 0.9 * hash(vec2f(fk, 3.0));
    fils += smoothstep(0.035, 0.0, abs(p.x - x)) * smoothstep(0.08, 0.3, p.y) * smoothstep(long, 0.5, p.y);
  }
  return vec2f(cloche * 0.22 + fils * 0.3, bord);
}

@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let asp = u.taille.x / u.taille.y;
  var q = pos.xy / u.taille.y;
  let t = u.temps;
  let chaud = vec3f(1.0, 0.86, 0.62);

  // Les ondes : un front qui s'éloigne, plie l'image, et laisse une lueur.
  var front = 0.0;
  var pli = vec2f(0.0);
  for (var k = 0; k < ${ONDES}; k++) {
    let o = u.ondes[k];
    if (o.w <= 0.0) { continue; }
    let d = q - o.xy;
    let r = length(d);
    let e = (r - 0.04 - o.z * 0.34) / (0.03 + o.z * 0.03);
    let bande = exp(-e * e) * o.w * exp(-o.z * 1.1);
    front += bande;
    pli += d / max(r, 0.001) * bande * e;
  }
  q += pli * 0.016;

  // La surface, vue par la tranche : au-dessus, la page.
  let houle = 0.012 * sin(q.x * 9.0 + t * 1.1) + 0.007 * sin(q.x * 21.0 - t * 1.7) + 0.004 * sin(q.x * 43.0 + t * 2.3);
  let surface = 0.13 - u.course + houle + pli.y * 0.02;
  let sous = smoothstep(0.0, 1.5 / u.taille.y, q.y - surface);
  if (sous <= 0.0) { return vec4f(0.0); }

  let jour = u.jour * exp(-(q.y - 0.5) * 0.9);
  let clair = clamp(jour, 0.0, 1.4);
  var col = mix(vec3f(0.006, 0.016, 0.036), vec3f(0.012, 0.115, 0.215), smoothstep(0.0, 0.45, clair));
  col = mix(col, vec3f(0.035, 0.300, 0.410), smoothstep(0.35, 1.3, clair));

  // Rayons du jour, depuis un soleil hors champ.
  let s = q - vec2f(asp * 0.68, surface - 0.55);
  let a = atan2(s.x, s.y);
  let rais = bruit(vec2f(a * 13.0 + t * 0.09, 2.0)) * bruit(vec2f(a * 31.0 - t * 0.13, 7.0));
  col += vec3f(0.30, 0.62, 0.62) * rais * clair * 0.42 * exp(-max(q.y - surface, 0.0) * 0.9);
  col += vec3f(0.55, 0.85, 0.85) * exp(-max(q.y - surface, 0.0) * 55.0) * 0.5;

  // La lampe : faible au soleil, seule lumière au fond.
  let dl = q - u.lampe.xy;
  let halo = exp(-dot(dl, dl) * 7.5) * u.lampe.z;
  col += chaud * halo * 0.12;

  // Méduses, derrière les parois.
  for (var k = 0; k < 2; k++) {
    let fk = f32(k);
    let c = vec2f(asp * (0.81 - 0.06 * fk) + 0.05 * sin(t * 0.13 + fk * 2.0), 1.72 + 1.05 * fk - u.course * 0.85 + 0.03 * sin(t * 0.4 + fk));
    let m = meduse((q - c) / (0.105 - 0.03 * fk), t + fk * 2.4);
    let teinte = mix(vec3f(0.36, 0.72, 0.95), vec3f(0.95, 0.52, 0.72), fk);
    col += teinte * (m.x * 0.55 + m.y * 0.6) * (0.5 + 0.5 * u.profond + 1.4 * front + halo);
  }

  // Deux plans de roche : le lointain se fond dans l'eau, le proche prend la lampe.
  for (var k = 0; k < 2; k++) {
    let fk = f32(k);
    let y = q.y + u.course * (0.62 + 0.38 * fk);
    let large = (0.07 + 0.11 * fk) * min(asp, 1.7) * smoothstep(0.35, 1.9, y) + (0.10 - 0.10 * fk) * smoothstep(0.7, 2.2, y);
    let bord = paroi(q, asp, y, 3.0 + 20.0 * fk, large) + 0.02 * (1.0 - smoothstep(0.35, 0.8, y));
    let roche = smoothstep(0.003, -0.003, bord);
    if (roche > 0.0) {
      let p = vec2f(q.x, y) * (5.5 - 1.5 * fk);
      let h = relief(p);
      let pente = vec2f(relief(p + vec2f(0.03, 0.0)) - h, relief(p + vec2f(0.0, 0.03)) - h) / 0.03;
      let n = normalize(vec3f(-pente * 0.9, 1.0));
      let versLampe = normalize(vec3f(-dl, 0.22));
      let eclat = max(dot(n, versLampe), 0.0) * exp(-dot(dl, dl) * 5.0) * u.lampe.z;
      let ciel = max(dot(n, normalize(vec3f(0.2, -0.9, 0.4))), 0.0) * clair;
      var pierre = vec3f(0.30, 0.27, 0.24) * (0.45 + 0.8 * h) * (chaud * eclat * 0.95 + vec3f(0.10, 0.42, 0.50) * ciel * 0.7);
      pierre += vec3f(0.10, 0.85, 0.95) * front * (0.05 + 0.25 * h * h) * u.profond;
      pierre *= 0.55 + 0.45 * smoothstep(0.0, -0.07, bord);
      col = mix(col, mix(pierre + col * 0.10, col * 0.55, 0.75 * (1.0 - fk)), roche);
    }
  }

  // Neige marine et plancton.
  for (var k = 0; k < 3; k++) {
    let fk = f32(k);
    let ech = 26.0 - 7.0 * fk;
    let p = (q + vec2f(0.03 * sin(t * 0.11 + fk), u.course * (0.7 + 0.35 * fk) - t * (0.006 + 0.004 * fk))) * ech + fk * 17.0;
    let c = floor(p);
    let g = hash2(c + u.graine);
    let d = length(fract(p) - 0.15 - 0.7 * g);
    let grain = smoothstep(0.075, 0.015, d) * step(0.35, hash(c + 5.0));
    let vie = 0.6 + 0.4 * sin(t * 0.9 + g.x * 40.0);
    col += grain * (chaud * halo * 0.55 + vec3f(0.5, 0.8, 0.85) * clair * 0.10 + vec3f(0.12, 0.9, 1.0) * u.profond * (0.10 * vie * g.y + front * 1.3));
  }
  col += vec3f(0.05, 0.45, 0.55) * front * (0.10 + 0.12 * clair);

  // Le fond rejoint le papier de la page suivante.
  col = mix(col, u.papier.rgb, u.fin * smoothstep(0.45, 1.0, q.y));
  col += (hash(pos.xy + fract(t) * 91.0) - 0.5) / 170.0;
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)) * sous, sous);
}
`;

export interface Abysse {
  /** p : avancée dans la scène (0 à 1) ; metres : la profondeur lue ; jour : ce qu'il reste de lumière (0 à 1). */
  avancer(p: number, metres: number, jour: number): void;
  stop(): void;
}

const lireHexa = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16) / 255) : [0.05, 0.05, 0.063]);

/** Monte l'eau et la remonte après une perte de l'appareil (trois fois par minute au plus) ; `recue` reçoit chaque instance. */
export const abysse = (fond: HTMLElement, section: HTMLElement, recue: (eau: Abysse) => void) =>
  recoverable(() => monter(fond, section), recue, (e) => console.warn("[presse] descente sans WebGPU", e));

async function monter(fond: HTMLElement, section: HTMLElement): Promise<Abysse> {
  const device = await getDevice();
  const module = device.createShaderModule({ label: "abysse", code: ABYSSE_WGSL });
  const format = navigator.gpu.getPreferredCanvasFormat();
  const trace = await device.createRenderPipelineAsync({
    label: "abysse",
    layout: "auto",
    vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [{ format }] },
  });
  const donnees = new Float32Array(16 + ONDES * 4);
  const tampon = device.createBuffer({ size: donnees.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const groupe = device.createBindGroup({ layout: trace.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: tampon } }] });
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("webgpu")!;
  ctx.configure({ device, format, alphaMode: "premultiplied" });

  const arret = new AbortController();
  const { signal } = arret;
  const calme = matchMedia("(prefers-reduced-motion: reduce)");
  const t0 = clockNow();
  const ondes: { x: number; y: number; t: number; f: number }[] = [];
  const lampe = { x: 0, y: 0, visee: null as { x: number; y: number } | null, pret: false };
  let image: (() => void) | null = null;
  let p = 0, metres = 0, jour = 1, visible = false, dernier = 0, precedent = { x: 0, y: 0, t: 0 };

  const dessiner = () => {
    image = null;
    if (!visible || !canvas.width) return;
    const now = clockNow();
    const dt = Math.min(0.1, (now - dernier) / 1000);
    dernier = now;
    const t = calme.matches ? 12 : (now - t0) / 1000;
    const asp = canvas.width / canvas.height;
    const but = lampe.visee ?? { x: asp * (0.62 + 0.10 * Math.sin(t * 0.21)), y: 0.46 + 0.08 * Math.sin(t * 0.33) };
    const k = lampe.pret && !calme.matches ? 1 - Math.exp(-dt * 7) : 1;
    lampe.pret = true;
    lampe.x += (but.x - lampe.x) * k;
    lampe.y += (but.y - lampe.y) * k;
    donnees.fill(0);
    donnees.set([canvas.width, canvas.height, t, p * COURSE, jour, Math.max(0, (p - 0.86) / 0.14), Math.min(1, metres / 900), 3]);
    donnees.set([lampe.x, lampe.y, 0.25 + 0.95 * (1 - jour), 0], 8);
    donnees.set(lireHexa(getComputedStyle(document.documentElement).getPropertyValue("--paper").trim()), 12);
    while (ondes.length && (now - ondes[0]!.t) / 1000 > VIE) ondes.shift();
    ondes.forEach((o, i) => donnees.set([o.x, o.y, (now - o.t) / 1000, o.f], 16 + i * 4));
    device.queue.writeBuffer(tampon, 0, donnees);
    const enc = device.createCommandEncoder();
    const rendu = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 0] }] });
    rendu.setPipeline(trace);
    rendu.setBindGroup(0, groupe);
    rendu.draw(3);
    rendu.end();
    device.queue.submit([enc.finish()]);
    if (!calme.matches && !image && visible) image = demanderImage(dessiner, "lent");
  };
  const demander = () => {
    if (!image && visible) image = demanderImage(dessiner);
  };
  const lancer = (x: number, y: number, f: number) => {
    if (calme.matches) return;
    if (ondes.length === ONDES) ondes.shift();
    ondes.push({ x, y, t: clockNow(), f });
  };
  const lieu = (e: PointerEvent) => {
    const r = fond.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.height, y: (e.clientY - r.top) / r.height };
  };
  section.addEventListener("pointermove", (e) => {
    const l = lieu(e);
    if (e.pointerType === "mouse") lampe.visee = l;
    const now = clockNow();
    // Une onde par geste franc, pas une par pixel.
    if (now - precedent.t > 260 && Math.hypot(l.x - precedent.x, l.y - precedent.y) > 0.12) {
      precedent = { ...l, t: now };
      lancer(l.x, l.y, 0.45);
    }
    demander();
  }, { passive: true, signal });
  section.addEventListener("pointerdown", (e) => {
    const l = lieu(e);
    lampe.visee = l;
    lancer(l.x, l.y, 1);
    demander();
  }, { passive: true, signal });
  section.addEventListener("pointerleave", () => ((lampe.visee = null), demander()), { signal });
  calme.addEventListener("change", demander, { signal });

  const ro = new ResizeObserver(() => {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.min(device.limits.maxTextureDimension2D, Math.round(fond.clientWidth * d));
    canvas.height = Math.min(device.limits.maxTextureDimension2D, Math.round(fond.clientHeight * d));
    demander();
  });
  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting;
    dernier = clockNow();
    demander();
  });
  fond.append(canvas);
  section.classList.add("est-gpu");
  ro.observe(fond);
  io.observe(fond);

  const stop = () => {
    arret.abort();
    ro.disconnect();
    io.disconnect();
    image?.();
    visible = false;
    canvas.remove();
    section.classList.remove("est-gpu");
    tampon.destroy();
  };
  return {
    avancer(np, nm, nj) {
      p = np;
      metres = nm;
      jour = nj;
      demander();
    },
    stop,
  };
}
