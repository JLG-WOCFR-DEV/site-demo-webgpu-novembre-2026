import { n as c, t as l } from "./device-DzGqF95s.js";
import { n as d, t as f } from "./governor-BS4z5gmd.js";
import { n as i } from "./rythme-DnO8qMZQ.js";
// src/presse/metal.ts
var a = {
	chromatique: {
		sombre: [
			.02,
			.025,
			.04
		],
		clair: [
			.97,
			.98,
			1
		],
		dispersion: .045,
		css: [
			"#2a2d33",
			"#9aa1ab",
			"#f7f9fc"
		]
	},
	argent: {
		sombre: [
			.035,
			.035,
			.04
		],
		clair: [
			.95,
			.955,
			.96
		],
		dispersion: .012,
		css: [
			"#2c2d30",
			"#a3a6aa",
			"#f4f5f6"
		]
	},
	or: {
		sombre: [
			.17,
			.085,
			.01
		],
		clair: [
			1,
			.88,
			.52
		],
		dispersion: .012,
		css: [
			"#5a3a0a",
			"#c99a3b",
			"#ffe7a6"
		]
	},
	cuivre: {
		sombre: [
			.14,
			.04,
			.02
		],
		clair: [
			1,
			.72,
			.55
		],
		dispersion: .014,
		css: [
			"#4a1d10",
			"#b8664a",
			"#ffd2bb"
		]
	},
	noir: {
		sombre: [
			0,
			0,
			.006
		],
		clair: [
			.6,
			.61,
			.64
		],
		dispersion: .02,
		css: [
			"#050506",
			"#3a3b3f",
			"#9a9ca2"
		]
	}
}, o = (e) => e && e in a ? e : "chromatique", s = (e) => e === "plein" || e === "cercle" || e === "disque" ? e : "anneau";
function e(e) {
	let t = e - Math.floor(e);
	return t < .36 ? 1 + t / .36 * (.66 - 1) : t < .7 ? .035 + .125 * ((t - .36) / .34) : t < .76 ? .92 : .22 + .28 * ((t - .76) / .24);
}
var t = .27;
function u([e, t, n]) {
	let r = (e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4;
	return .2126 * r(e) + .7152 * r(t) + .0722 * r(n);
}
function n(e, t) {
	let n = u(e), r = u(t);
	return (Math.max(n, r) + .05) / (Math.min(n, r) + .05);
}
var r = [
	.965,
	.965,
	.955
];
function p(e, t, n) {
	return [Math.cos(e) * t * .85, Math.sin(e) * n * .85];
}
var m = (e, t, n) => n ? -2.3 : -2.3 + e * .42 + t * 6.283;
function h(e, t, n, r) {
	let i = Math.min(n.x + n.w, Math.max(n.x, e[0])), a = Math.min(n.y + n.h, Math.max(n.y, e[1])), o = Math.hypot(i - e[0], a - e[1]), s = n.x + n.w / 2, c = n.y + n.h / 2, l = e[0] - t[0], u = e[1] - t[1], d = s - t[0], f = c - t[1], p = Math.max(0, (l * d + u * f) / (Math.hypot(l, u) * Math.hypot(d, f) || 1)), m = Math.max(0, Math.min(1, r * Math.exp(-o / 70) * (.25 + .75 * p)));
	return {
		x: n.w ? (i - n.x) / n.w * 100 : 50,
		y: n.h ? (a - n.y) / n.h * 100 : 50,
		a: m
	};
}
var g = "\n.metal-on { isolation: isolate; }\n.metal-canvas { position: absolute !important; z-index: -1 !important; pointer-events: none; display: block; margin: 0; padding: 0; border: 0; max-width: none !important; }\n.metal-gpu[data-metal-texte] { color: transparent !important; -webkit-text-fill-color: transparent !important; }\n.metal-gpu[data-metal-texte]::selection, .metal-gpu[data-metal-texte] ::selection { background: rgba(120, 150, 255, 0.35); }\n:where([data-metal-badge]) { display: inline-block; padding: 0.28em 0.8em; border-radius: 999px; font-weight: 650; font-size: 0.78em; letter-spacing: 0.04em; line-height: 1.2; }\n[data-metal-badge] { color: rgb(246 246 244) !important; text-shadow: 0 1px 1px rgba(0, 0, 0, 0.55); }\n:where([data-metal-texte]) { display: inline-block; }\n\n/* Repli sans WebGPU : un métal CSS statique, propre, dans les couleurs du préréglage. */\n.metal-repli { --metal-g: conic-gradient(from 215deg, var(--m-c), var(--m-b) 9%, var(--m-a) 17%, var(--m-c) 27%, var(--m-b) 40%, var(--m-a) 52%, var(--m-c) 63%, var(--m-b) 76%, var(--m-a) 88%, var(--m-c)); }\n.metal-repli:not([data-metal-texte])::before { content: \"\"; position: absolute; inset: calc(-1 * var(--m-bord, 0px)); border-radius: inherit; z-index: -1; pointer-events: none; background: var(--metal-g); }\n.metal-repli.metal-anneau::before { padding: var(--m-ep, 3px); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }\n.metal-repli.metal-rond::before { border-radius: 50%; }\n.metal-repli[data-metal-badge] { background: linear-gradient(180deg, #3a3c41, #141518 55%, #24262a); }\n.metal-repli[data-metal-badge]::before { padding: 1.5px; -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }\n.metal-repli[data-metal-texte] { background: linear-gradient(180deg, var(--m-c) 0%, var(--m-b) 44%, var(--m-a) 50%, var(--m-b) 68%, var(--m-c) 100%); -webkit-background-clip: text; background-clip: text; color: transparent !important; -webkit-text-fill-color: transparent; }\n\n/* Le reflet reçu par un voisin. */\n.metal-reflet { isolation: isolate; }\n.metal-reflet::after { content: \"\"; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;\n  background: radial-gradient(circle at var(--metal-reflet-x, 0%) var(--metal-reflet-y, 50%), var(--metal-reflet-c, rgba(255,255,255,.9)), transparent 70%); z-index: -1;\n  opacity: var(--metal-reflet-a, 0); mix-blend-mode: screen; }\n", _ = !1;
function v() {
	if (_) return;
	_ = !0;
	let e = document.createElement("style");
	e.dataset.presseMetal = "", e.textContent = g, document.head.append(e);
}
var y = "\nstruct U {\n  a: vec4f,      // largeur, hauteur du canvas (px appareil), dpr, marge (px appareil)\n  b: vec4f,      // demi-largeur, demi-hauteur de la forme, rayon, épaisseur (px appareil)\n  c: vec4f,      // forme (0 anneau, 1 plein, 2 texte, 3 badge), cercle, ombre intérieure, force\n  d: vec4f,      // temps (s), angle du halo, influence du pointeur (0–1), graine\n  e: vec4f,      // pointeur x, y (px appareil, repère du canvas), dispersion, largeur du biseau du texte (px appareil)\n  sombre: vec4f,\n  clair: vec4f,\n  f: vec4f,\n};\n@group(0) @binding(0) var<uniform> u: U;\n@group(0) @binding(1) var samp: sampler;\n@group(0) @binding(2) var masque: texture_2d<f32>;\n\nstruct VO { @builtin(position) pos: vec4f, @location(0) px: vec2f };\n@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {\n  let c = vec2f(f32((i << 1u) & 2u), f32(i & 2u));\n  var o: VO;\n  o.pos = vec4f(c.x * 2.0 - 1.0, 1.0 - c.y * 2.0, 0.0, 1.0);\n  o.px = c * u.a.xy;\n  return o;\n}\n\nfn sdrb(p: vec2f, b: vec2f, r: f32) -> f32 {\n  let q = abs(p) - b + vec2f(r);\n  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;\n}\nfn hash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }\nfn bruit(p: vec2f) -> f32 {\n  let i = floor(p);\n  let f = fract(p);\n  let w = f * f * (3.0 - 2.0 * f);\n  let a = mix(hash(i), hash(i + vec2f(1.0, 0.0)), w.x);\n  let b = mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), w.x);\n  return mix(a, b, w.y) * 2.0 - 1.0;\n}\n// La rampe chrome : ciel éclatant qui descend vers le gris clair, horizon franc, sol noir profond, un reflet\n// secondaire fin et blanc, un gris moyen qui remonte vers le ciel.\nfn rampe(x: f32) -> f32 {\n  let g = fract(x);\n  if (g < 0.36) { return mix(1.0, 0.66, g / 0.36); }\n  if (g < 0.70) { return mix(0.035, 0.16, (g - 0.36) / 0.34); }\n  if (g < 0.76) { return 0.92; }\n  return mix(0.22, 0.5, (g - 0.76) / 0.24);\n}\n// Filtrage de boîte sur la largeur d'un pixel : bords francs, mais antialiasés.\nfn rampeAA(x: f32, w: f32) -> f32 {\n  return 0.25 * (rampe(x - 1.5 * w) + rampe(x - 0.5 * w) + rampe(x + 0.5 * w) + rampe(x + 1.5 * w));\n}\n\n// La forme en un point : (couverture, hauteur du biseau 0–1, profondeur normalisée, distance signée px appareil).\nfn forme(p: vec2f) -> vec4f {\n  let c = u.a.xy * 0.5;\n  let q = p - c;\n  let hw = u.b.x;\n  let hh = u.b.y;\n  let L = max(min(hw, hh), 1.0);\n  let f = u32(u.c.x + 0.5);\n  let th = max(u.b.w, 0.5);\n  var d = sdrb(q, vec2f(hw, hh), min(u.b.z, L));\n  if (u.c.y > 0.5) { d = length(q) - L; }\n  if (f == 2u) {\n    let mk = textureSampleLevel(masque, samp, p / u.a.xy, 0.0);\n    return vec4f(mk.r, mk.g, 0.9 * mk.g, (0.5 - mk.r) * 2.0);\n  }\n  var cov = clamp(0.5 - d, 0.0, 1.0);\n  if (f == 0u) {\n    cov = cov * clamp(0.5 + d + th, 0.0, 1.0);\n    return vec4f(cov, sin(3.14159 * clamp(-d / th, 0.0, 1.0)), -d / L, d);\n  }\n  let bev = biseau(L, th, f);\n  let t = clamp(-d / bev, 0.0, 1.0);\n  return vec4f(cov, 1.0 - (1.0 - t) * (1.0 - t), -d / L, d);\n}\nfn biseau(L: f32, th: f32, f: u32) -> f32 {\n  if (f == 2u) { return u.e.w; }\n  if (f == 0u) { return th; }\n  return select(max(th * 2.0, L * 0.5), th * 1.6, f == 3u);\n}\n\n@fragment fn fs(i: VO) -> @location(0) vec4f {\n  let dpr = u.a.z;\n  let p = i.px;\n  let c = u.a.xy * 0.5;\n  let q = p - c;\n  let hw = u.b.x;\n  let hh = u.b.y;\n  let L = max(min(hw, hh), 1.0);\n  let fm = u32(u.c.x + 0.5);\n  let th = max(u.b.w, 0.5);\n  let force = u.c.w;\n  let bev = biseau(L, th, fm);\n\n  let F = forme(p);\n  let cov = F.x;\n  let hgt = F.y;\n  // La profondeur, arrondie au sommet (sinon le cône de la distance au centre d'un disque y dessine un point).\n  let pp = clamp(F.z, -1.0, 1.0);\n  let prof = select(pp, pp * (2.0 - pp), pp > 0.0);\n  let d = F.w;\n  // La pente du biseau par différences finies explicites (les dérivées d'écran, calculées par quad de 2 × 2 pixels,\n  // laissaient des blocs), normalisée par sa largeur : de l'ordre de 1 sur le bord, 0 sur un plat.\n  let e = 1.0;\n  let sl = vec2f(forme(p + vec2f(e, 0.0)).y - forme(p - vec2f(e, 0.0)).y, forme(p + vec2f(0.0, e)).y - forme(p - vec2f(0.0, e)).y) * (0.5 * bev / e);\n  var dedans = 0.0; // badge : la zone apaisée sous le texte\n  if (fm == 3u) { dedans = smoothstep(0.7, 1.0, clamp(-d / bev, 0.0, 1.0)); }\n\n  // Le champ des bandes.\n  let t = u.d.x;\n  let s = q / L;\n  let ps = (u.e.xy - c) / L;\n  let pd = s - ps;\n  let pf = exp(-dot(pd, pd) * 1.3) * u.d.z;\n  let s2 = s - pd * pf * 0.5; // le pointeur tire les bandes vers lui\n  let g0 = u.d.w * 17.0;\n  let n = bruit(s2 * 1.2 + vec2f(t * 0.13 + g0, -t * 0.09)) + 0.5 * bruit(s2 * 2.6 + vec2f(-t * 0.07, t * 0.05 - g0));\n  // Un anneau fin : sa pente module la lumière (un tube) plutôt que de décaler les bandes, qui y deviendraient des paillettes.\n  let pente = select(0.42, 0.1, fm == 0u);\n  let calme = select(1.0, 0.55, fm == 2u); // le texte : moins de bruit, sinon les lettres se brouillent\n  var f = s2.y * 0.55 + s2.x * 0.2 + prof * 1.1 + n * (0.14 + 0.26 * force) * calme + dot(sl, vec2f(0.3, 0.9)) * pente + pf * 0.55 + t * 0.05 * force;\n  f = f * 1.25;\n  let w = max(fwidth(f) * 0.7, 1e-4);\n\n  // Dispersion : les trois canaux lisent la rampe à des phases décalées, davantage sur les pentes.\n  let disp = u.e.z * (0.35 + 0.65 * min(length(sl), 1.2)) * (0.4 + 0.6 * force);\n  var v = vec3f(rampeAA(f - disp, w), rampeAA(f, w), rampeAA(f + disp, w));\n  v = mix(v, vec3f(0.05) + v * 0.22, dedans);\n  var col = mix(u.sombre.rgb, u.clair.rgb, v);\n  if (fm == 0u) { col = col * (0.62 + 0.48 * hgt); }\n\n  // Le halo qui fait le tour de la forme.\n  let a = u.d.y;\n  let hp = vec2f(cos(a) * hw * 0.85, sin(a) * hh * 0.85);\n  let hd = length(q - hp) / (L * 0.8 + 8.0 * dpr);\n  let halo = exp(-hd * hd * 2.2) * (0.35 + 0.55 * force);\n  col = col + u.clair.rgb * halo * 0.7 * (1.0 - dedans);\n\n  // Arêtes : un filet sombre au bord extérieur (et intérieur pour l'anneau) détache le métal du fond.\n  if (fm != 2u) {\n    let e1 = smoothstep(0.0, 1.3 * dpr, -d);\n    var e2 = 1.0;\n    if (fm == 0u) { e2 = smoothstep(0.0, 1.3 * dpr, d + th); }\n    col = col * mix(0.5, 1.0, min(e1, e2));\n  }\n  // Le texte : un filet sombre au bord des lettres, qui les détache d'un fond clair.\n  if (fm == 2u) { col = col * mix(0.5, 1.0, smoothstep(0.18, 0.5, hgt)); }\n  col = min(col, vec3f(1.0));\n  var out = vec4f(col * cov, cov);\n\n  // Ombre intérieure : sous l'anneau, sur le fond de l'élément ; ou au bord d'une forme pleine.\n  if (u.c.z > 0.5) {\n    if (fm == 0u) {\n      let di = -(d + th);\n      let sa = 0.38 * (1.0 - smoothstep(0.0, 10.0 * dpr, di)) * clamp(0.5 + di, 0.0, 1.0);\n      out = out + vec4f(0.0, 0.0, 0.0, sa) * (1.0 - out.a);\n    } else if (fm != 2u) {\n      out = vec4f(out.rgb * (1.0 - 0.35 * (1.0 - smoothstep(0.0, 6.0 * dpr, -d))), out.a);\n    }\n  }\n  // Une lueur du halo déborde un peu autour de la forme.\n  if (fm != 2u) {\n    let gl = halo * 0.22 * exp(-max(d, 0.0) / (5.0 * dpr)) * (1.0 - cov);\n    out = out + vec4f(u.clair.rgb * gl, gl);\n  }\n  return out;\n}\n", b = null;
function x(e) {
	if (b && b.device === e) return b;
	let t = e.createShaderModule({
		code: y,
		label: "presse-metal"
	}), n = e.createBindGroupLayout({ entries: [
		{
			binding: 0,
			visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
			buffer: { type: "uniform" }
		},
		{
			binding: 1,
			visibility: GPUShaderStage.FRAGMENT,
			sampler: {}
		},
		{
			binding: 2,
			visibility: GPUShaderStage.FRAGMENT,
			texture: {}
		}
	] }), r = e.createSampler({
		magFilter: "linear",
		minFilter: "linear",
		addressModeU: "clamp-to-edge",
		addressModeV: "clamp-to-edge"
	}), i = e.createTexture({
		size: [1, 1],
		format: "rgba8unorm",
		usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
	});
	return e.queue.writeTexture({ texture: i }, new Uint8Array([
		0,
		0,
		0,
		255
	]), { bytesPerRow: 4 }, [1, 1]), b = {
		device: e,
		layout: n,
		mod: t,
		pipes: /* @__PURE__ */ new Map(),
		samp: r,
		vide: i
	};
}
function S(e, t) {
	let n = e.pipes.get(t);
	return n || (n = e.device.createRenderPipeline({
		label: `presse-metal-${t}`,
		layout: e.device.createPipelineLayout({ bindGroupLayouts: [e.layout] }),
		vertex: {
			module: e.mod,
			entryPoint: "vs"
		},
		fragment: {
			module: e.mod,
			entryPoint: "fs",
			targets: [{
				format: t,
				blend: {
					color: {
						srcFactor: "one",
						dstFactor: "one-minus-src-alpha"
					},
					alpha: {
						srcFactor: "one",
						dstFactor: "one-minus-src-alpha"
					}
				}
			}]
		},
		primitive: { topology: "triangle-list" }
	}), e.pipes.set(t, n)), n;
}
var C = () => typeof globalThis < "u" && (!!globalThis.__presseBanc || typeof location < "u" && /[?&]presse-banc\b/.test(location.search));
async function w(e, t, n, r, i) {
	let a = Math.ceil(n * 4 / 256) * 256, o = e.createBuffer({
		size: a * r,
		usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
	}), s = e.createCommandEncoder();
	s.copyTextureToBuffer({ texture: t }, {
		buffer: o,
		bytesPerRow: a
	}, [n, r]), e.queue.submit([s.finish()]), await o.mapAsync(GPUMapMode.READ);
	let c = new Uint8Array(o.getMappedRange()), l = new ImageData(n, r);
	for (let e = 0; e < r; e++) for (let t = 0; t < n; t++) {
		let r = e * a + t * 4, i = (e * n + t) * 4, o = c[r + 3];
		l.data[i] = o ? Math.min(255, c[r] * 255 / o) : 0, l.data[i + 1] = o ? Math.min(255, c[r + 1] * 255 / o) : 0, l.data[i + 2] = o ? Math.min(255, c[r + 2] * 255 / o) : 0, l.data[i + 3] = o;
	}
	o.unmap(), o.destroy();
	let u = document.createElement("canvas");
	if (u.width = n, u.height = r, u.getContext("2d").putImageData(l, 0, 0), !i) return u.toDataURL("image/png");
	let d = document.createElement("canvas");
	d.width = n, d.height = r;
	let f = d.getContext("2d");
	return f.fillStyle = i, f.fillRect(0, 0, n, r), f.drawImage(u, 0, 0), d.toDataURL("image/png");
}
var ee = 32, T = /* @__PURE__ */ new Map(), E = /* @__PURE__ */ new Set(), D = null, O = "bgra8unorm", k = null, A = 0, j = 0, M = !1, N = !0, P = null, F = !1, I = null, L = null, R = !1, z = "[data-metal], [data-metal-texte], [data-metal-badge]", B = (e, t) => {
	let n = Number.parseFloat(e ?? "");
	return Number.isFinite(n) ? n : t;
};
function V(e) {
	let t = e.el.dataset;
	e.genre = t.metalTexte === void 0 ? t.metalBadge === void 0 ? "bord" : "badge" : "texte", e.preset = o(e.genre === "texte" ? t.metalTexte : e.genre === "badge" ? t.metalBadge : t.metal), e.forme = e.genre === "bord" ? s(t.metalForme) : "plein", e.force = Math.min(1, Math.max(0, B(t.metalForce, 1))), e.ep = Math.max(1, B(t.metalEpaisseur, e.genre === "badge" ? 1.5 : 3)), e.ombre = t.metalOmbre !== void 0, e.nom = t.metalNom ?? "";
	let n = a[e.preset].css, r = e.el.style;
	r.setProperty("--m-a", n[0]), r.setProperty("--m-b", n[1]), r.setProperty("--m-c", n[2]), r.setProperty("--m-ep", `${e.ep}px`), e.el.classList.toggle("metal-anneau", e.forme === "anneau" || e.forme === "cercle"), e.el.classList.toggle("metal-rond", e.forme === "cercle" || e.forme === "disque"), e.aMesurer = !0, e.aMasquer = e.genre === "texte";
}
function H(e) {
	if (T.has(e)) return;
	v();
	let t = getComputedStyle(e);
	t.position === "static" && (e.style.position = "relative"), e.hasAttribute("data-metal-texte") && t.display === "inline" && (e.style.display = "inline-block"), e.classList.add("metal-on", "metal-repli");
	let n = {
		el: e,
		genre: "bord",
		preset: "chromatique",
		forme: "anneau",
		force: 1,
		ep: 3,
		ombre: !1,
		nom: "",
		graine: Math.random(),
		visible: !1,
		rect: {
			x: 0,
			y: 0,
			w: 0,
			h: 0
		},
		rayon: 0,
		marge: 6,
		dpr: 1,
		bordG: 0,
		bordH: 0,
		canvas: null,
		ctx: null,
		ubuf: null,
		bind: null,
		masque: null,
		biseau: 2,
		data: new Float32Array(ee),
		aMesurer: !0,
		aMasquer: !1,
		angle: 0
	};
	V(n), T.set(e, n), I?.observe(e), L?.observe(e), D && W(n), Z();
}
function U(e) {
	E.has(e) || (v(), getComputedStyle(e).position === "static" && (e.style.position = "relative"), e.classList.add("metal-reflet"), E.add(e), Z());
}
function W(e) {
	let t = D, n = e.canvas ?? document.createElement("canvas");
	n.className = "metal-canvas", n.setAttribute("aria-hidden", "true"), n.isConnected || Object.assign(n.style, {
		width: "0px",
		height: "0px"
	}), n.isConnected || e.el.append(n), e.canvas = n, e.ctx = C() ? null : n.getContext("webgpu"), e.ctx?.configure({
		device: t.device,
		format: O,
		alphaMode: "premultiplied"
	}), e.ubuf = t.device.createBuffer({
		size: 128,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	}), e.masque?.destroy(), e.masque = null, G(e), e.el.classList.remove("metal-repli"), e.el.classList.add("metal-gpu"), e.aMesurer = !0, e.aMasquer = e.genre === "texte";
}
function G(e) {
	let t = D;
	e.bind = t.device.createBindGroup({
		layout: t.layout,
		entries: [
			{
				binding: 0,
				resource: { buffer: e.ubuf }
			},
			{
				binding: 1,
				resource: t.samp
			},
			{
				binding: 2,
				resource: (e.masque ?? t.vide).createView()
			}
		]
	});
}
function K(e) {
	try {
		e.ctx?.unconfigure();
	} catch {}
	e.ubuf?.destroy(), e.masque?.destroy(), e.canvas?.remove(), Object.assign(e, {
		canvas: null,
		ctx: null,
		ubuf: null,
		bind: null,
		masque: null
	}), e.el.classList.remove("metal-gpu"), e.el.classList.add("metal-repli");
}
function q(e) {
	e.aMesurer = !1;
	let t = e.el, n = getComputedStyle(t), r = t.getBoundingClientRect();
	e.rect = {
		x: r.left,
		y: r.top,
		w: r.width,
		h: r.height
	}, e.bordG = t.clientLeft, e.bordH = t.clientTop;
	let i = n.borderTopLeftRadius.split(/\s+/)[0] ?? "0", a = Number.parseFloat(i) || 0;
	e.rayon = Math.min(i.endsWith("%") ? a / 100 * Math.min(r.width, r.height) : a, r.width / 2, r.height / 2), e.marge = e.genre === "texte" ? Math.ceil((Number.parseFloat(n.fontSize) || 16) * .35) + 4 : 10, e.dpr = f(), e.el.style.setProperty("--m-bord", `${e.bordG}px`);
	let o = e.canvas;
	if (!o) return;
	Object.assign(o.style, {
		left: `${-e.bordG - e.marge}px`,
		top: `${-e.bordH - e.marge}px`,
		width: `${r.width + 2 * e.marge}px`,
		height: `${r.height + 2 * e.marge}px`
	});
	let s = Math.max(1, Math.round((r.width + 2 * e.marge) * e.dpr)), c = Math.max(1, Math.round((r.height + 2 * e.marge) * e.dpr));
	(o.width !== s || o.height !== c) && (o.width = s, o.height = c, e.genre === "texte" && (e.aMasquer = !0));
}
function J(e) {
	e.aMasquer = !1;
	let t = D, n = e.canvas;
	if (!t || !n) return;
	let r = n.width, i = n.height, a = e.dpr, o = getComputedStyle(e.el), s = Number.parseFloat(o.fontSize) || 16, c = document.createElement("canvas");
	c.width = r, c.height = i;
	let l = c.getContext("2d", { willReadFrequently: !0 });
	l.fillStyle = "#fff", l.textBaseline = "alphabetic", l.font = `${o.fontStyle} ${o.fontWeight} ${s * a}px ${o.fontFamily}`, "letterSpacing" in l && (l.letterSpacing = "0px");
	let u = e.el.getBoundingClientRect(), d = u.left - e.marge, f = u.top - e.marge, p = l.measureText("Hg"), m = p.fontBoundingBoxAscent / a, h = p.fontBoundingBoxDescent / a, g = document.createTreeWalker(e.el, NodeFilter.SHOW_TEXT), _ = document.createRange();
	for (let e = g.nextNode(); e; e = g.nextNode()) {
		let t = e.textContent ?? "";
		for (let n = 0; n < t.length; n++) {
			let r = t[n];
			if (/\s/.test(r)) continue;
			_.setStart(e, n), _.setEnd(e, n + 1);
			let i = _.getBoundingClientRect();
			if (!i.width) continue;
			let o = i.top + (i.height - (m + h)) / 2 + m;
			l.fillText(r, (i.left - d) * a, (o - f) * a);
		}
	}
	let v = Math.max(1.5, s * .09 * a), y = l.getImageData(0, 0, r, i).data, b = new Float32Array(r * i);
	for (let e = 0; e < r * i; e++) b[e] = y[e * 4 + 3] / 255;
	let x = function(e, t, n, r) {
		let i = Float32Array.from(e), a = new Float32Array(t * n), o = (e, i, a) => {
			let o = a ? t : n, s = a ? n : t, c = 1 / (2 * r + 1);
			for (let n = 0; n < s; n++) {
				let s = (e) => a ? n * t + e : e * t + n, l = 0;
				for (let t = -r; t <= r; t++) l += e[s(Math.min(o - 1, Math.max(0, t)))];
				for (let t = 0; t < o; t++) i[s(t)] = l * c, l += e[s(Math.min(o - 1, t + r + 1))] - e[s(Math.max(0, t - r))];
			}
		};
		for (let e = 0; e < 3; e++) o(i, a, !0), o(a, i, !1);
		return i;
	}(b, r, i, Math.max(1, Math.round(v * .9))), S = new Uint16Array(r * i * 4), C = Y(1);
	for (let e = 0; e < r * i; e++) S[e * 4] = Y(b[e]), S[e * 4 + 1] = Y(Math.min(1, x[e] * 1.25)), S[e * 4 + 3] = C;
	e.masque?.destroy(), e.masque = t.device.createTexture({
		size: [r, i],
		format: "rgba16float",
		usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
	}), t.device.queue.writeTexture({ texture: e.masque }, S, { bytesPerRow: r * 8 }, [r, i]), e.biseau = v * 2, G(e);
}
function Y(e) {
	if (e === 0) return 0;
	let t = e < 0 ? 32768 : 0;
	e = Math.abs(e);
	let n = Math.floor(Math.log2(e));
	if (n < -14) return t | Math.round(e / 2 ** -24);
	if (n > 15) return t | 31744;
	let r = Math.round((e / 2 ** n - 1) * 1024);
	return r === 1024 && (r = 0, n++), t | n + 15 << 10 | r;
}
function X(e) {
	let t = e.data, n = e.dpr, r = e.canvas, i = a[e.preset], o = e.rect.w / 2 * n, s = e.rect.h / 2 * n, c = e.forme === "cercle" || e.forme === "disque";
	e.angle = m(j, e.graine, F), t[0] = r.width, t[1] = r.height, t[2] = n, t[3] = e.marge * n, t[4] = o, t[5] = s, t[6] = e.rayon * n, t[7] = e.ep * n, t[8] = e.genre === "texte" ? 2 : e.genre === "badge" ? 3 : +(e.forme === "plein" || e.forme === "disque"), t[9] = +!!c, t[10] = +!!e.ombre, t[11] = e.force, t[12] = F ? 0 : j, t[13] = e.angle;
	let l = 0, u = -1e4, d = -1e4;
	if (P && !F) {
		let t = e.rect, r = Math.max(t.x - P.x, 0, P.x - (t.x + t.w)), i = Math.max(t.y - P.y, 0, P.y - (t.y + t.h));
		l = e.force * Math.exp(-Math.hypot(r, i) / 90), u = (P.x - t.x + e.marge) * n, d = (P.y - t.y + e.marge) * n;
	}
	t[14] = l, t[15] = e.graine, t[16] = u, t[17] = d, t[18] = i.dispersion, t[19] = e.biseau, t.set(i.sombre, 20), t.set(i.clair, 24);
}
function Z() {
	!k && typeof requestAnimationFrame == "function" && (A = performance.now(), k = i(Q));
}
function Q(e) {
	k = null;
	let t = Math.min(.05, Math.max(0, (e - A) / 1e3));
	A = e, !M && !F && (j += t);
	let n = [...T.values()].filter((e) => e.visible && e.el.isConnected), r = d();
	for (let e of n) (e.aMesurer || Math.abs(e.dpr - r) > .001) && q(e);
	if (N) {
		N = !1;
		for (let e of T.values()) {
			if (!e.visible) continue;
			let t = e.el.getBoundingClientRect();
			e.rect = {
				x: t.left,
				y: t.top,
				w: t.width,
				h: t.height
			};
		}
		for (let e of E) e.__r = e.getBoundingClientRect();
	}
	for (let e of T.values()) e.angle = m(j, e.graine, F);
	D && function(e) {
		let t = D, n = t.device.createCommandEncoder(), r = 0;
		for (let i of e) {
			if (!i.ctx || !i.bind || i.rect.w < 1) continue;
			i.aMasquer && J(i), X(i), t.device.queue.writeBuffer(i.ubuf, 0, i.data);
			let e = n.beginRenderPass({ colorAttachments: [{
				view: i.ctx.getCurrentTexture().createView(),
				loadOp: "clear",
				storeOp: "store",
				clearValue: [
					0,
					0,
					0,
					0
				]
			}] });
			e.setPipeline(S(t, O)), e.setBindGroup(0, i.bind), e.draw(3), e.end(), r++;
		}
		if (r) t.device.queue.submit([n.finish()]);
		else if (C()) for (let t of e) t.aMasquer && t.canvas && J(t);
	}(n), $(), (!F && !document.hidden && n.length > 0 || M) && !k && (k = i(Q, M ? "plein" : "lent"));
}
function $() {
	if (!E.size) return;
	let e = /* @__PURE__ */ new Map();
	for (let t of T.values()) t.nom && e.set(t.nom, t);
	for (let t of E) {
		let n = e.get(t.dataset.metalReflet ?? ""), r = t.__r;
		if (!n || !r) continue;
		let i = n.rect, o = [i.x + i.w / 2, i.y + i.h / 2], [s, c] = p(n.angle, i.w / 2, i.h / 2), l = h([o[0] + s, o[1] + c], o, {
			x: r.left,
			y: r.top,
			w: r.width,
			h: r.height
		}, n.force), u = a[n.preset], d = n.preset === "chromatique" ? `hsl(${Math.round(n.angle * 180 / Math.PI % 360)} 90% 78%)` : `rgb(${u.clair.map((e) => Math.round(e * 255)).join(" ")})`, f = t.style;
		f.setProperty("--metal-reflet-x", `${l.x.toFixed(1)}%`), f.setProperty("--metal-reflet-y", `${l.y.toFixed(1)}%`), f.setProperty("--metal-reflet-a", (l.a * .85).toFixed(3)), f.setProperty("--metal-reflet-c", d);
	}
}
function te(e) {
	M = e, Z();
}
function ne(e, t) {
	j = e, t !== void 0 && (P = t), Z();
}
async function re(e, t) {
	let n = T.get(e), r = D;
	if (!n || !r || !n.canvas || !n.bind) return null;
	n.aMesurer && q(n);
	let i = e.getBoundingClientRect();
	n.rect = {
		x: i.left,
		y: i.top,
		w: i.width,
		h: i.height
	}, n.aMasquer && J(n), X(n), r.device.queue.writeBuffer(n.ubuf, 0, n.data);
	let a = n.canvas.width, o = n.canvas.height, s = r.device.createTexture({
		size: [a, o],
		format: "rgba8unorm",
		usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
	}), c = r.device.createCommandEncoder(), l = c.beginRenderPass({ colorAttachments: [{
		view: s.createView(),
		loadOp: "clear",
		storeOp: "store",
		clearValue: [
			0,
			0,
			0,
			0
		]
	}] });
	l.setPipeline(S(r, "rgba8unorm")), l.setBindGroup(0, n.bind), l.draw(3), l.end(), r.device.queue.submit([c.finish()]);
	let u = await w(r.device, s, a, o, t);
	if (C()) {
		let e = new Image();
		e.src = t ? await w(r.device, s, a, o) : u, await e.decode();
		let i = n.canvas.getContext("2d");
		i?.clearRect(0, 0, a, o), i?.drawImage(e, 0, 0);
	}
	return s.destroy(), $(), u;
}
async function ie() {
	return (await (await l()).createShaderModule({ code: y }).getCompilationInfo()).messages.map((e) => `${e.type} ${e.lineNum}:${e.linePos} ${e.message}`);
}
async function ae() {
	try {
		let e = await l();
		e.lost.then((e) => {
			if (e.reason === "destroyed" && D) {
				for (let e of T.values()) K(e);
				D = null;
			}
		}), D = x(e), O = navigator.gpu.getPreferredCanvasFormat();
		for (let e of T.values()) W(e);
		Z();
	} catch {}
}
function oe(e = document) {
	if (typeof document > "u") return;
	let t = (e) => {
		e instanceof HTMLElement && (e.matches(z) && H(e), e.matches("[data-metal-reflet]") && U(e)), e.querySelectorAll(z).forEach(H), e.querySelectorAll("[data-metal-reflet]").forEach(U);
	};
	if (!R) {
		R = !0, F = matchMedia("(prefers-reduced-motion: reduce)").matches, matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", (e) => (F = e.matches, Z())), I = new IntersectionObserver((e) => {
			for (let t of e) {
				let e = T.get(t.target);
				e && (e.visible = t.isIntersecting);
			}
			N = !0, Z();
		}, { rootMargin: "80px" }), L = new ResizeObserver((e) => {
			for (let t of e) {
				let e = T.get(t.target);
				e && (e.aMesurer = !0);
			}
			N = !0, Z();
		});
		let e = () => (N = !0, Z());
		addEventListener("scroll", e, {
			passive: !0,
			capture: !0
		}), addEventListener("resize", e), addEventListener("pointermove", (e) => (P = {
			x: e.clientX,
			y: e.clientY
		}, Z()), { passive: !0 }), document.documentElement.addEventListener("pointerleave", () => P = null), document.addEventListener("visibilitychange", () => Z()), document.fonts?.ready.then(() => {
			for (let e of T.values()) e.aMesurer = !0, e.aMasquer = e.genre === "texte";
			Z();
		}), new MutationObserver((e) => {
			for (let n of e) if (n.type === "childList") {
				for (let e of n.addedNodes) e instanceof HTMLElement && !e.classList.contains("metal-canvas") && t(e);
				let e = (n.target instanceof HTMLElement ? n.target : n.target.parentElement)?.closest("[data-metal-texte]"), r = e && T.get(e);
				r && (r.aMasquer = r.aMesurer = !0);
			} else if (n.type === "characterData") {
				let e = n.target.parentElement?.closest("[data-metal-texte]"), t = e && T.get(e);
				t && (t.aMasquer = t.aMesurer = !0);
			} else if (n.type === "attributes" && n.target instanceof HTMLElement) {
				let e = T.get(n.target);
				e ? V(e) : n.target.matches(z) && H(n.target), n.target.matches("[data-metal-reflet]") && U(n.target);
			}
			Z();
		}).observe(document.body, {
			childList: !0,
			subtree: !0,
			characterData: !0,
			attributes: !0,
			attributeFilter: [
				"data-metal",
				"data-metal-texte",
				"data-metal-badge",
				"data-metal-force",
				"data-metal-forme",
				"data-metal-epaisseur",
				"data-metal-ombre",
				"data-metal-nom",
				"data-metal-reflet"
			]
		}), c(() => {
			for (let e of T.values()) K(e);
			D = null, setTimeout(() => void ae(), 300);
		}), ae();
	}
	t(e);
}
export { t as BADGE_PLAFOND, r as BADGE_TEXTE, a as PRESETS, y as WGSL, m as angleHalo, re as capturerMetal, ie as compilerMetal, n as contraste, te as figerMetal, s as formeDe, oe as initMetal, h as lueurVoisin, u as luminance, C as modeBanc, p as posHalo, ne as poserMetal, o as presetDe, e as rampe };
