import { r as e, t } from "./device-DzGqF95s.js";
import { n } from "./rythme-DczKDj2j.js";
import { n as r } from "./clock-CPGGxM5S.js";
// src/matieres/abysse.ts
var i = 8, a = 3.2, o = 3.4, s = `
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
  ondes: array<vec4f, ${i}>,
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
  for (var k = 0; k < ${i}; k++) {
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
`, c = (e) => /^#[0-9a-f]{6}$/i.test(e) ? [
	1,
	3,
	5
].map((t) => Number.parseInt(e.slice(t, t + 2), 16) / 255) : [
	.05,
	.05,
	.063
], l = (t, n, r) => e(() => u(t, n), r, (e) => console.warn("[presse] descente sans WebGPU", e));
async function u(e, l) {
	let u = await t(), d = u.createShaderModule({
		label: "abysse",
		code: s
	}), f = navigator.gpu.getPreferredCanvasFormat(), p = await u.createRenderPipelineAsync({
		label: "abysse",
		layout: "auto",
		vertex: {
			module: d,
			entryPoint: "vs"
		},
		fragment: {
			module: d,
			entryPoint: "fs",
			targets: [{ format: f }]
		}
	}), m = /* @__PURE__ */ new Float32Array(48), h = u.createBuffer({
		size: m.byteLength,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	}), g = u.createBindGroup({
		layout: p.getBindGroupLayout(0),
		entries: [{
			binding: 0,
			resource: { buffer: h }
		}]
	}), _ = document.createElement("canvas");
	_.setAttribute("aria-hidden", "true");
	let v = _.getContext("webgpu");
	v.configure({
		device: u,
		format: f,
		alphaMode: "premultiplied"
	});
	let y = new AbortController(), { signal: b } = y, x = matchMedia("(prefers-reduced-motion: reduce)"), S = r(), C = [], w = {
		x: 0,
		y: 0,
		visee: null,
		pret: !1
	}, T = null, E = 0, D = 0, O = 1, k = !1, A = 0, j = {
		x: 0,
		y: 0,
		t: 0
	}, M = () => {
		if (T = null, !k || !_.width) return;
		let e = r(), t = Math.min(.1, (e - A) / 1e3);
		A = e;
		let i = x.matches ? 12 : (e - S) / 1e3, s = _.width / _.height, l = w.visee ?? {
			x: s * (.62 + .1 * Math.sin(i * .21)),
			y: .46 + .08 * Math.sin(i * .33)
		}, d = w.pret && !x.matches ? 1 - Math.exp(-t * 7) : 1;
		for (w.pret = !0, w.x += (l.x - w.x) * d, w.y += (l.y - w.y) * d, m.fill(0), m.set([
			_.width,
			_.height,
			i,
			E * o,
			O,
			Math.max(0, (E - .86) / .14),
			Math.min(1, D / 900),
			3
		]), m.set([
			w.x,
			w.y,
			.25 + .95 * (1 - O),
			0
		], 8), m.set(c(getComputedStyle(document.documentElement).getPropertyValue("--paper").trim()), 12); C.length && (e - C[0].t) / 1e3 > a;) C.shift();
		C.forEach((t, n) => m.set([
			t.x,
			t.y,
			(e - t.t) / 1e3,
			t.f
		], 16 + n * 4)), u.queue.writeBuffer(h, 0, m);
		let f = u.createCommandEncoder(), y = f.beginRenderPass({ colorAttachments: [{
			view: v.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		y.setPipeline(p), y.setBindGroup(0, g), y.draw(3), y.end(), u.queue.submit([f.finish()]), !x.matches && !T && k && (T = n(M, "lent"));
	}, N = () => {
		!T && k && (T = n(M));
	}, P = (e, t, n) => {
		x.matches || (C.length === i && C.shift(), C.push({
			x: e,
			y: t,
			t: r(),
			f: n
		}));
	}, F = (t) => {
		let n = e.getBoundingClientRect();
		return {
			x: (t.clientX - n.left) / n.height,
			y: (t.clientY - n.top) / n.height
		};
	};
	l.addEventListener("pointermove", (e) => {
		let t = F(e);
		e.pointerType === "mouse" && (w.visee = t);
		let n = r();
		n - j.t > 260 && Math.hypot(t.x - j.x, t.y - j.y) > .12 && (j = {
			...t,
			t: n
		}, P(t.x, t.y, .45)), N();
	}, {
		passive: !0,
		signal: b
	}), l.addEventListener("pointerdown", (e) => {
		let t = F(e);
		w.visee = t, P(t.x, t.y, 1), N();
	}, {
		passive: !0,
		signal: b
	}), l.addEventListener("pointerleave", () => (w.visee = null, N()), { signal: b }), x.addEventListener("change", N, { signal: b });
	let I = new ResizeObserver(() => {
		let t = Math.min(devicePixelRatio || 1, 1.5);
		_.width = Math.min(u.limits.maxTextureDimension2D, Math.round(e.clientWidth * t)), _.height = Math.min(u.limits.maxTextureDimension2D, Math.round(e.clientHeight * t)), N();
	}), L = new IntersectionObserver(([e]) => {
		k = !!e?.isIntersecting, A = r(), N();
	});
	return e.append(_), l.classList.add("est-gpu"), I.observe(e), L.observe(e), {
		avancer(e, t, n) {
			E = e, D = t, O = n, N();
		},
		stop: () => {
			y.abort(), I.disconnect(), L.disconnect(), T?.(), k = !1, _.remove(), l.classList.remove("est-gpu"), h.destroy();
		}
	};
}
export { l as abysse };
