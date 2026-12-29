import { n as e, t } from "./device-DzGqF95s.js";
import { n } from "./rythme-DczKDj2j.js";
// src/presse/fond.ts
var r = [
	"degrade",
	"grain",
	"rayons"
], i = {
	degrade: "mesh-gradient",
	grain: "grain-gradient",
	rayons: "god-rays"
}, a = [
	"vague",
	"coins",
	"ondes",
	"bulles"
], o = {
	centre: [.5, .5],
	haut: [.5, -.12],
	bas: [.5, 1.12],
	"haut-gauche": [-.06, -.12],
	"haut-droite": [1.06, -.12]
}, s = 5, c = /^#[0-9a-f]{6}$/i, l = (e, t) => e.includes(t) ? t : e[0];
function u(e) {
	let t = (t, n, r) => {
		let i = e(t)?.trim(), a = i ? Number(i) : NaN;
		return Number.isFinite(a) ? Math.min(n, Math.max(0, a)) : r;
	}, n = l(r, e("data-fond")), i = e("data-fond-origine"), s = e("data-fond-base")?.trim() ?? "";
	return {
		style: n,
		forme: l(a, e("data-fond-forme")),
		origine: i && Object.hasOwn(o, i) ? i : "haut",
		couleurs: (e("data-fond-couleurs") ?? "").split(/[\s,]+/).filter((e) => c.test(e)).slice(0, 5),
		base: c.test(s) ? s : null,
		force: t("data-fond-force", 1, .6),
		grain: t("data-fond-grain", 1, n === "grain" ? .3 : 0),
		vitesse: t("data-fond-vitesse", 3, 1),
		instant: t("data-fond-instant", 999, 0)
	};
}
var d = (e) => {
	let t = parseInt(e.slice(1), 16);
	return [
		(t >> 16) / 255,
		(t >> 8 & 255) / 255,
		(t & 255) / 255
	];
}, f = (e) => `rgb(${e.map((e) => Math.round(e * 255)).join(" ")})`, p = (e, t, n) => [
	e[0] + (t[0] - e[0]) * n,
	e[1] + (t[1] - e[1]) * n,
	e[2] + (t[2] - e[2]) * n
], m = (e) => {
	let [t, n, r] = e.map((e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4);
	return .2126 * t + .7152 * n + .0722 * r;
}, h = (e, t) => {
	let [n, r] = [m(e), m(t)];
	return (Math.max(n, r) + .05) / (Math.min(n, r) + .05);
};
function g(e, t, n, r = 7) {
	if (h(e, t) >= r) return e;
	let i = 0, a = 1;
	for (let o = 0; o < 12; o++) {
		let o = (i + a) / 2;
		h(p(e, n, o), t) >= r ? a = o : i = o;
	}
	return p(e, n, a);
}
function _([e, t, n]) {
	let r = Math.max(e, t, n), i = r - Math.min(e, t, n);
	return i < 1e-4 ? 0 : ((r === e ? (t - n) / i : r === t ? (n - e) / i + 2 : (e - t) / i + 4) * 60 + 360) % 360;
}
function v(e, t) {
	let [n, r, i] = e, a = Math.max(n, r, i), o = Math.min(n, r, i), s = a - o;
	if (s < 1e-4) return [
		n,
		r,
		i
	];
	let c = (a + o) / 2, l = s / (1 - Math.abs(2 * c - 1)), u = _(e) + t, d = (e) => {
		let t = ((e + u / 30) % 12 + 12) % 12;
		return c - l * Math.min(c, 1 - c) * Math.max(-1, Math.min(t - 3, 9 - t, 1));
	};
	return [
		d(0),
		d(8),
		d(4)
	];
}
function y(e, t, n) {
	let r = _(n), i = r > 110 && r < 290 ? 1 : -1;
	return {
		base: e,
		couleurs: [
			n,
			v(n, 26 * i),
			p(e, n, .35),
			v(n, 54 * i)
		].map((n) => g(n, t, e))
	};
}
function b(e, t) {
	let n = t.couleurs.map(f), r = (e) => n[e % n.length], i = f(t.base);
	if (e.style === "rayons") {
		let [t, n] = o[e.origine];
		return `radial-gradient(120% 120% at ${t * 100}% ${n * 100}%, ${r(0)} 0%, ${r(1)} 28%, ${i} 72%)`;
	}
	if (e.style === "grain") return `linear-gradient(165deg, ${i} 18%, ${n.join(", ")})`;
	let a = [
		"18% 22%",
		"82% 18%",
		"74% 84%",
		"22% 82%",
		"50% 50%"
	];
	return `${n.map((e, t) => `radial-gradient(62% 72% at ${a[t]}, ${e}, transparent)`).join(", ")}, linear-gradient(${i}, ${i})`;
}
var x = 40;
function S(e, t, n) {
	let r = /* @__PURE__ */ new Float32Array(40);
	return r.set([
		n.largeur,
		n.hauteur,
		n.densite,
		n.temps
	], 0), r.set([
		e.force,
		e.grain,
		a.indexOf(e.forme),
		t.couleurs.length
	], 4), r.set(o[e.origine], 8), r.set([...t.base, 1], 12), t.couleurs.forEach((e, t) => r.set([...e, 1], 16 + t * 4)), r;
}
function C(e, t, n, r) {
	let i = e.style === "grain" || e.grain > 0 ? Math.min(r, 1.5) : e.style === "rayons" ? Math.min(r, 1) : .5;
	return Math.min(i, Math.sqrt(2097152 / Math.max(1, t * n)));
}
var w = "\n// Paper Shaders 0.0.84 (Apache-2.0, © 2026 Paper, shaders.paper.design) : mesh-gradient, grain-gradient, god-rays, portés en WGSL.\nstruct Fond {\n  vue: vec4f,       // largeur et hauteur (px CSS), densité, temps (s)\n  reglages: vec4f,  // force, grain, forme, nombre de couleurs\n  origine: vec4f,   // origine des rayons (fraction de l'élément)\n  base: vec4f,\n  couleurs: array<vec4f, 6>,\n};\n@group(0) @binding(0) var<uniform> u: Fond;\n\nconst TAU: f32 = 6.28318530718;\n\n@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {\n  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, 1.0 - f32(i & 2u) * 2.0, 0.0, 1.0);\n}\n\nfn tourner(p: vec2f, a: f32) -> vec2f { return mat2x2f(cos(a), sin(a), -sin(a), cos(a)) * p; }\nfn hasard1(p0: f32) -> f32 {\n  var p = fract(p0 * 0.3183099) + 0.1;\n  p *= p + 19.19;\n  return fract(p * p);\n}\nfn hasard(p0: vec2f) -> f32 {\n  var p = fract(p0 * vec2f(0.3183099, 0.3678794)) + 0.1;\n  p += dot(p, p + 19.19);\n  return fract(p.x * p.y);\n}\n/** Le hasard de la texture de Paper : un carreau de 100 cases. */\nfn hasard100(p: vec2f) -> f32 { return hasard(p - 100.0 * floor(p / 100.0)); }\nfn bruit(p: vec2f) -> f32 {\n  let i = floor(p);\n  let f = fract(p);\n  let s = f * f * (3.0 - 2.0 * f);\n  return mix(mix(hasard(i), hasard(i + vec2f(1.0, 0.0)), s.x), mix(hasard(i + vec2f(0.0, 1.0)), hasard(i + vec2f(1.0, 1.0)), s.x), s.y);\n}\nfn bruit100(p: vec2f) -> f32 {\n  let i = floor(p);\n  let f = fract(p);\n  let s = f * f * (3.0 - 2.0 * f);\n  return mix(mix(hasard100(i), hasard100(i + vec2f(1.0, 0.0)), s.x), mix(hasard100(i + vec2f(0.0, 1.0)), hasard100(i + vec2f(1.0, 1.0)), s.x), s.y);\n}\nfn permuter(x: vec3f) -> vec3f { let y = (x * 34.0 + 1.0) * x; return y - 289.0 * floor(y / 289.0); }\nfn simplexe(v: vec2f) -> f32 {\n  let C = vec4f(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);\n  var i = floor(v + dot(v, C.yy));\n  let x0 = v - i + dot(i, C.xx);\n  let i1 = select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), x0.x > x0.y);\n  let x1 = x0 + C.xx - i1;\n  let x2 = x0 + C.zz;\n  i = i - 289.0 * floor(i / 289.0);\n  let p = permuter(permuter(i.y + vec3f(0.0, i1.y, 1.0)) + i.x + vec3f(0.0, i1.x, 1.0));\n  var m = max(vec3f(0.5) - vec3f(dot(x0, x0), dot(x1, x1), dot(x2, x2)), vec3f(0.0));\n  m = m * m;\n  m = m * m;\n  let x = 2.0 * fract(p * C.www) - 1.0;\n  let h = abs(x) - 0.5;\n  let a0 = x - floor(x + 0.5);\n  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);\n  return 130.0 * dot(m, vec3f(a0.x * x0.x + h.x * x0.y, a0.y * x1.x + h.y * x1.y, a0.z * x2.x + h.z * x2.y));\n}\n\n/** La sortie commune : le grain posé par-dessus (px CSS), puis un tramage d'un demi-niveau contre les bandes. */\nfn finir(c0: vec3f, px: vec2f, pos: vec2f, grain: f32) -> vec4f {\n  var c = c0;\n  if (grain > 0.0) {\n    let g = pow(mix(bruit(tourner(px, 1.0) + 3.0), bruit(tourner(px, 2.0) - 1.0), 0.5), 1.3) * 2.0 - 1.0;\n    c = mix(c, vec3f(step(0.0, g)), 0.35 * pow(grain * abs(g), 0.8));\n  }\n  c += (fract(sin(dot(0.014 * pos, vec2f(12.9898, 78.233))) * 43758.5453123) - 0.5) / 256.0;\n  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);\n}\n\n/* mesh-gradient : chaque couleur est un point qui se promène, pesé par la distance. La base en est un de plus. */\n@fragment fn degrade(@builtin(position) pos: vec4f) -> @location(0) vec4f {\n  let px = pos.xy / u.vue.z;\n  var uv = (px - 0.5 * u.vue.xy) / max(u.vue.x, u.vue.y) + 0.5;\n  let t = 0.5 * (u.vue.w + 41.5);\n  let rayon = smoothstep(0.0, 1.0, length(uv - 0.5));\n  let centre = 1.0 - rayon;\n  let force = 1.3 * u.reglages.x;\n  for (var k = 1; k <= 2; k++) {\n    let i = f32(k);\n    let y = smoothstep(0.0, 1.0, uv.y);\n    uv.x += force * centre / i * sin(t + i * 0.4 * y) * cos(0.2 * t + i * 2.4 * y);\n    uv.y += force * centre / i * cos(t + i * 2.0 * smoothstep(0.0, 1.0, uv.x));\n  }\n  uv = tourner(uv - 0.5, -0.3 * rayon) + 0.5;\n  var somme = vec3f(0.0);\n  var poids = 0.0;\n  let n = i32(u.reglages.w);\n  for (var k = 0; k <= n; k++) {\n    let i = f32(k);\n    let a = i * 0.37;\n    let lieu = 0.5 + 0.5 * vec2f(sin(t * (0.6 + fract(i / 3.0) * 0.9) + a), cos(t * (0.8 + fract((i + 1.0) / 4.0)) + a * 1.5));\n    let w = 1.0 / (pow(length(uv - lieu), 3.5) + 1e-3);\n    // La base ferme la liste.\n    let c = select(u.base.rgb, u.couleurs[min(k, 5)].rgb, k < n);\n    somme += c * w;\n    poids += w;\n  }\n  return finir(somme / poids, px, pos.xy, u.reglages.y);\n}\n\n/* grain-gradient : une forme lente, cassée par un grain, puis coupée en paliers de couleur. */\nfn nappe(p0: vec2f) -> f32 {\n  var p = p0;\n  var v = 0.0;\n  var a = 0.2;\n  for (var i = 0; i < 3; i++) {\n    p = tourner(p, 0.3);\n    v += bruit100(p) * a;\n    p *= 1.99;\n    a *= 0.6;\n  }\n  return v;\n}\n@fragment fn grain(@builtin(position) pos: vec4f) -> @location(0) vec4f {\n  let px = pos.xy / u.vue.z;\n  let p = px - 0.5 * u.vue.xy;\n  let forme = i32(u.reglages.z + 0.5);\n  var t = 0.1 * (u.vue.w + 7.0);\n  var s = 0.0;\n  if (forme == 0) {\n    // Une onde, à l'échelle de la hauteur ; le haut reste au fond.\n    let q = p * 3.2 / u.vue.y;\n    let onde = cos(0.5 * q.x - 4.0 * t) * sin(1.5 * q.x + 2.0 * t) * (0.75 + 0.25 * cos(6.0 * t));\n    s = smoothstep(-1.0, 1.0, q.y + onde);\n  } else if (forme == 1) {\n    let q = 0.6 * p / u.vue.xy;\n    let marge = vec2f(0.5);\n    let bg = smoothstep(vec2f(0.0), marge, q + vec2f(0.1 + 0.1 * sin(3.0 * t), 0.2 - 0.1 * sin(5.25 * t)));\n    let hd = smoothstep(vec2f(0.0), marge, 1.0 - q);\n    let bg2 = smoothstep(vec2f(0.0), marge, -q + vec2f(0.1 + 0.1 * sin(3.0 * t), 0.2 - 0.1 * cos(5.25 * t)));\n    let hd2 = smoothstep(vec2f(0.0), marge, 1.0 + q);\n    s = 1.0 - smoothstep(0.0, 1.0, 1.0 - bg.x * bg.y * hd.x * hd.y - bg2.x * bg2.y * hd2.x * hd2.y);\n  } else if (forme == 2) {\n    let d = length(0.8 * p / min(u.vue.x, u.vue.y));\n    s = 0.5 + 0.5 * sin(pow(d, 1.2) * 5.0 - 3.0 * t);\n  } else {\n    t *= 2.0;\n    let q = p / (1.35 * u.vue.y) * vec2f(min(1.0, 1.6 * u.vue.y / u.vue.x), 1.0);\n    let c1 = 0.25 * vec2f(1.3 * sin(t), 0.2 + 1.3 * cos(0.6 * t + 4.0));\n    let c2 = 0.2 * vec2f(1.2 * sin(-t), 1.3 * sin(1.6 * t));\n    let c3 = 0.25 * vec2f(1.7 * cos(-0.6 * t), cos(-1.6 * t));\n    let c4 = 0.3 * vec2f(1.4 * cos(0.8 * t), 1.2 * sin(-0.6 * t - 3.0));\n    let l = clamp(vec4f(length(q + c1), length(q + c2), length(q + c3), length(q + c4)), vec4f(0.0), vec4f(1.0));\n    s = smoothstep(0.0, 0.9, 0.5 * dot(pow(1.0 - l, vec4f(5.0)), vec4f(1.0)));\n    s *= smoothstep(0.25, 0.3, s);\n  }\n  let g = p * 1.6;\n  let base = simplexe(g * 0.5);\n  let grainDist = base * simplexe(g * 0.2) - nappe(0.002 * g + 10.0) - nappe(0.003 * g);\n  let sable = clamp(0.75 * base - nappe(0.001 * g) - nappe(tourner(0.4 * g, 2.0)), 0.0, 1.0);\n  let n = u.reglages.w;\n  s += u.reglages.x * 2.0 / n * (grainDist + 0.5);\n  s += u.reglages.y * 10.0 / n * sable;\n  let aa = fwidth(s);\n  s = clamp(s - 0.5 / n, 0.0, 1.0);\n  let douceur = 0.7;\n  let couvre = smoothstep(0.0, douceur + 2.0 * aa, clamp(s * n, 0.0, 1.0));\n  var c = u.couleurs[0].rgb;\n  for (var k = 1; k < i32(n); k++) {\n    let l = clamp(s * (n - 1.0) - f32(k - 1), 0.0, 1.0);\n    c = mix(c, u.couleurs[min(k, 5)].rgb, smoothstep(0.5 - 0.5 * douceur - aa, 0.5 + 0.5 * douceur + aa, l));\n  }\n  return finir(mix(u.base.rgb, c, couvre), px, pos.xy, 0.0);\n}\n\n/* god-rays : pour chaque couleur, deux bruits en angle et en distance qui se multiplient. */\nfn rai(uv: vec2f, r: f32, frequence: f32, durete: f32) -> f32 {\n  let a = atan2(uv.y, uv.x);\n  let gauche = pow(bruit100(vec2f(a * frequence, r)), durete);\n  let droite = pow(bruit100(vec2f(fract(a / TAU) * TAU * frequence, r)), durete);\n  return mix(droite, gauche, smoothstep(-0.15, 0.15, uv.x));\n}\n@fragment fn rayons(@builtin(position) pos: vec4f) -> @location(0) vec4f {\n  let px = pos.xy / u.vue.z;\n  let uv = (px - u.origine.xy * u.vue.xy) / max(u.vue.x, u.vue.y);\n  let t = 0.2 * u.vue.w;\n  let r = length(uv);\n  let durete = 4.0 - 3.0 * u.reglages.x;\n  let coeur = pow(0.76 * (1.0 - smoothstep(0.04, 2.0, 3.0 * r)), 5.0);\n  var c = u.base.rgb;\n  var reste = 1.0;\n  var somme = vec3f(0.0);\n  for (var k = 0; k < i32(u.reglages.w); k++) {\n    let i = f32(k);\n    let q = tourner(uv, i + 1.0);\n    let f = mix(1.0, 3.0 + 0.5 * i, hasard1(i * 15.0)) * 2.4;\n    var x = rai(q, r * (1.0 + 0.4 * i) - 3.0 * t, 5.0 * f, durete) * rai(q, 1.475 * r - 2.0 * t, 4.0 * f, durete);\n    x = clamp(x + (1.0 + 4.0 * x) * coeur, 0.0, 1.0);\n    somme += reste * x * u.couleurs[min(k, 5)].rgb;\n    reste *= 1.0 - x;\n  }\n  c = somme + reste * c;\n  return finir(c, px, pos.xy, u.reglages.y);\n}\n", T = "[data-fond]", E = [
	"data-fond",
	"data-fond-forme",
	"data-fond-origine",
	"data-fond-couleurs",
	"data-fond-base",
	"data-fond-force",
	"data-fond-grain",
	"data-fond-vitesse",
	"data-fond-instant"
], D = ":where([data-fond]) { position: relative; isolation: isolate; }\n[data-fond] > canvas[data-fond-toile] { position: absolute; inset: 0; z-index: -1; display: block; width: 100%; height: 100%; margin: 0; border-radius: inherit; pointer-events: none; }", O = /* @__PURE__ */ new Map(), k = /* @__PURE__ */ new Map(), A, j, M, N = !1, P = 0, F = 0, I = null;
function L(e) {
	if (!e.trim() || !CSS.supports("color", e) || !(I ??= Object.assign(document.createElement("canvas"), {
		width: 1,
		height: 1
	}).getContext("2d", { willReadFrequently: !0 }))) return null;
	I.clearRect(0, 0, 1, 1), I.fillStyle = e, I.fillRect(0, 0, 1, 1);
	let [t, n, r, i] = I.getImageData(0, 0, 1, 1).data;
	return i < 250 ? null : [
		t / 255,
		n / 255,
		r / 255
	];
}
function R(e, t) {
	let n = getComputedStyle(e), r = L(n.color) ?? [
		0,
		0,
		0
	], i = t.base ? d(t.base) : null;
	for (let t = e; t && !i; t = t.parentElement) i = L(getComputedStyle(t).backgroundColor);
	if (i ??= L(n.getPropertyValue("--presse-papier")) ?? L(n.getPropertyValue("--paper")) ?? (m(r) > .4 ? [
		.05,
		.05,
		.06
	] : [
		1,
		1,
		1
	]), t.couleurs.length) return {
		base: i,
		couleurs: t.couleurs.map(d)
	};
	let a = L(n.getPropertyValue("--presse-accent")) ?? L(n.getPropertyValue("--spot")) ?? [
		.18,
		.36,
		.92
	];
	return y(i, r, a);
}
function z(e) {
	e.reglages = u((t) => e.el.getAttribute(t)), e.palette = R(e.el, e.reglages), e.canvas.style.background = b(e.reglages, e.palette), e.sale = !0;
}
function B() {
	for (let e of k.values()) {
		let t = R(e.el, e.reglages);
		JSON.stringify(t) !== JSON.stringify(e.palette) && z(e);
	}
	U();
}
function V(e) {
	if (!j) return null;
	let t = j.pipelines.get(e);
	if (t) return t === "attente" ? null : t;
	let n = j;
	return n.pipelines.set(e, "attente"), n.device.createRenderPipelineAsync({
		label: `fond-${e}`,
		layout: "auto",
		vertex: {
			module: n.module,
			entryPoint: "vs"
		},
		fragment: {
			module: n.module,
			entryPoint: e,
			targets: [{ format: n.format }]
		}
	}).then((t) => (n.pipelines.set(e, t), U()), (t) => j === n && console.warn(`[presse] fond : ${e} indisponible, le dégradé CSS reste en place.`, t)), null;
}
var H = (e) => !N && e.reglages.vitesse > 0;
function U() {
	if (M || !j || document.hidden) return;
	let e = [...k.values()].filter((e) => e.visible);
	e.some((e) => e.sale) ? M = n(W, "plein") : e.some(H) && (M = n(W, "lent"));
}
function W(e) {
	if (M = void 0, !j) return;
	F += Math.min(.1, Math.max(0, (e - P) / 1e3)), P = e;
	let { device: t, format: n } = j, r = t.createCommandEncoder({ label: "fond" }), i = !1, a = !1;
	for (let e of k.values()) {
		if (!e.visible || !(e.sale || H(e))) continue;
		let o = V(e.reglages.style);
		if (!o) {
			a = !0;
			continue;
		}
		let s = e.canvas.clientWidth, c = e.canvas.clientHeight;
		if (s < 1 || c < 1) {
			e.sale = !1;
			continue;
		}
		let l = C(e.reglages, s, c, devicePixelRatio || 1), [u, d] = [Math.max(1, Math.round(s * l)), Math.max(1, Math.round(c * l))];
		if (e.canvas.width !== u && (e.canvas.width = u), e.canvas.height !== d && (e.canvas.height = d), !e.gpu) {
			let r = e.canvas.getContext("webgpu");
			if (!r) continue;
			r.configure({
				device: t,
				format: n,
				alphaMode: "opaque"
			}), e.gpu = {
				ctx: r,
				tampon: t.createBuffer({
					label: "fond-reglages",
					size: 160,
					usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
				}),
				liaisons: /* @__PURE__ */ new Map()
			};
		}
		let f = e.gpu.liaisons.get(e.reglages.style);
		f || e.gpu.liaisons.set(e.reglages.style, f = t.createBindGroup({
			layout: o.getBindGroupLayout(0),
			entries: [{
				binding: 0,
				resource: { buffer: e.gpu.tampon }
			}]
		}));
		let p = e.reglages.instant + (N ? 0 : F * e.reglages.vitesse);
		t.queue.writeBuffer(e.gpu.tampon, 0, S(e.reglages, e.palette, {
			largeur: s,
			hauteur: c,
			densite: l,
			temps: p
		}));
		let m = r.beginRenderPass({
			label: "fond",
			colorAttachments: [{
				view: e.gpu.ctx.getCurrentTexture().createView(),
				loadOp: "clear",
				storeOp: "store"
			}]
		});
		m.setPipeline(o), m.setBindGroup(0, f), m.draw(3), m.end(), e.sale = !1, i = !0;
	}
	i && t.queue.submit([r.finish()]), (i || !a) && U();
}
function G(e) {
	let t = k.get(e);
	if (t) {
		t.canvas.parentNode !== e && e.prepend(t.canvas);
		return;
	}
	let n = document.createElement("canvas");
	n.setAttribute("aria-hidden", "true"), n.dataset.fondToile = "";
	let r = {
		el: e,
		canvas: n,
		reglages: u((t) => e.getAttribute(t)),
		palette: {
			base: [
				1,
				1,
				1
			],
			couleurs: []
		},
		visible: !1,
		sale: !0
	};
	k.set(e, r), z(r), e.prepend(n), A.io.observe(e), A.ro.observe(e);
}
function K(e) {
	k.delete(e.el), A?.io.unobserve(e.el), A?.ro.unobserve(e.el), e.gpu?.tampon.destroy(), e.canvas.remove();
}
function q() {
	let e = /* @__PURE__ */ new Set();
	for (let t of O.values()) {
		t instanceof HTMLElement && t.matches(T) && t.isConnected && e.add(t);
		for (let n of t.querySelectorAll(T)) e.add(n);
	}
	for (let t of [...k.values()]) e.has(t.el) || K(t);
	for (let t of e) G(t);
}
async function J() {
	if (navigator.gpu) try {
		let e = await t();
		if (!A) return;
		j = {
			device: e,
			format: navigator.gpu.getPreferredCanvasFormat(),
			module: e.createShaderModule({
				label: "fond",
				code: w
			}),
			pipelines: /* @__PURE__ */ new Map()
		}, U();
	} catch (e) {
		console.warn("[presse] fond : WebGPU indisponible, le dégradé CSS reste en place.", e);
	}
}
function Y() {
	A?.mo.disconnect();
	for (let e of O.values()) A?.mo.observe(e, {
		subtree: !0,
		childList: !0,
		attributes: !0,
		attributeFilter: E
	});
}
function X(t = document) {
	let n = Symbol("fond");
	return O.set(n, t), A || function() {
		if (!document.querySelector("style[data-presse-fond]")) {
			let e = document.createElement("style");
			e.dataset.presseFond = "", e.textContent = D, document.head.append(e);
		}
		let t = matchMedia("(prefers-reduced-motion: reduce)"), n = matchMedia("(prefers-color-scheme: dark)");
		N = t.matches;
		let r = () => {
			N = t.matches;
			for (let e of k.values()) e.sale = !0;
			U();
		}, i, a = () => void (i ??= setTimeout(() => (i = void 0, B()), 60)), o = new IntersectionObserver((e) => {
			for (let t of e) {
				let e = k.get(t.target);
				e && (e.visible = t.isIntersecting);
			}
			U();
		}, { rootMargin: "80px" }), s = new ResizeObserver((e) => {
			for (let t of e) {
				let e = k.get(t.target);
				e && (e.sale = !0);
			}
			U();
		}), c = new MutationObserver((e) => {
			let t = !1;
			for (let n of e) {
				let e = n.type === "attributes" ? k.get(n.target) : void 0;
				e && e.el.matches(T) ? z(e) : (n.type === "attributes" || [...n.addedNodes, ...n.removedNodes].some((e) => e.nodeType === 1)) && (t = !0);
			}
			t && q(), U();
		}), l = (e) => (e ?? "").replace(/\bgl-\S+/g, "").trim(), u = new MutationObserver((e) => e.some((e) => e.attributeName !== "class" || l(e.oldValue) !== l(e.target.className)) && a());
		for (let e of [document.documentElement, document.body]) u.observe(e, {
			attributes: !0,
			attributeOldValue: !0,
			attributeFilter: [
				"class",
				"style",
				"data-theme",
				"data-systeme-actif"
			]
		});
		t.addEventListener("change", r), n.addEventListener("change", a), document.addEventListener("visibilitychange", U);
		let d = e(() => {
			j = void 0;
			for (let e of k.values()) e.gpu = void 0, e.sale = !0;
			J();
		});
		A = {
			io: o,
			ro: s,
			mo: c,
			arreter() {
				A = void 0, clearTimeout(i);
				for (let e of [
					o,
					s,
					c,
					u
				]) e.disconnect();
				t.removeEventListener("change", r), n.removeEventListener("change", a), document.removeEventListener("visibilitychange", U), d(), M?.(), j = M = void 0;
			}
		}, J();
	}(), Y(), q(), U(), () => {
		O.delete(n) && (q(), O.size ? Y() : A?.arreter());
	};
}
export { x as FLOTTANTS_FOND, w as FOND_WGSL, a as FORMES_FOND, s as MAX_COULEURS, o as ORIGINES_FOND, i as SHADERS_FOND, r as STYLES_FOND, h as contraste, C as densiteFond, X as initFond, u as lireReglagesFond, g as lisible, y as paletteDePage, B as recolorerFonds, b as repliFond, d as rvbDeHex, v as tournerTeinte, S as uniformesFond };
