import { n as m, t as w } from "./device-DzGqF95s.js";
import { n as ee, t as se } from "./governor-BS4z5gmd.js";
import { n as i } from "./rythme-DnO8qMZQ.js";
import { t as a } from "./decoder-BROE5j8B.js";
import { c as o, i as s, n as c, r as l, t as u } from "./gesture-rqiOcv5R.js";
// src/presse/ruban.ts
var d = [
	"torsade",
	"accordeon",
	"barillet",
	"lentille",
	"roue"
], f = (e) => d.includes(e) ? e : "torsade", p = (e) => e === "barillet" || e === "roue", e = 30;
function h(e, t) {
	if (!(t > 0)) return 0;
	let n = e % t;
	return n < 0 ? n + t : n === t ? 0 : n;
}
function g(e, t) {
	let n = [], r = 0;
	for (let i of e) n.push(r), r += i + t;
	return {
		debuts: n,
		longueurs: [...e],
		joint: t,
		total: r
	};
}
function _(e, t) {
	if (!t.longueurs.length || !(t.total > 0)) return null;
	let n = h(e, t.total);
	for (let e = t.longueurs.length - 1; e >= 0; e--) if (n >= t.debuts[e]) {
		let r = n - t.debuts[e];
		return r < t.longueurs[e] ? {
			index: e,
			local: r
		} : null;
	}
	return null;
}
function v(e, t) {
	let n = t.longueurs.length;
	if (!n) return -1;
	let r = h(e, t.total), i = 0, a = 1e400;
	for (let e = 0; e < n; e++) {
		let n = t.debuts[e] + t.longueurs[e] / 2, o = Math.abs(h(r - n + t.total / 2, t.total) - t.total / 2);
		o < a && (a = o, i = e);
	}
	return i;
}
function y(e, t, n) {
	let r = n.debuts[t] + n.longueurs[t] / 2;
	return r + Math.round((e - r) / n.total) * n.total;
}
function b(e, t, n, r) {
	return t * Math.sin(n * e - r);
}
function x(e, t = 1.6) {
	return 1 - Math.exp(-Math.abs(e) / t);
}
var S = 2.7;
function C(e, t, n, r = !1) {
	if (r) return {
		amp: 0,
		kappa: .9
	};
	let i = t * (.78 + .22 * Math.sin(n * .9));
	return {
		amp: i + (S - i) * e,
		kappa: .95 + .4 * e
	};
}
function t(e, t, n, r = 0, i = .5, a = !1) {
	let o = C(x(t), i, n, a);
	return b(e, o.amp, o.kappa, r);
}
function T(e, t, n, r) {
	return e + r * (.32 + .45 * n * t);
}
function E(e, t, n, r = u.normale) {
	if (t === 0 || n <= 0) return [e, t];
	let i = r ** +(n * 1e3), a = e + t * (i - 1) / (1e3 * Math.log(r)), o = t * i;
	return [a, Math.abs(o) < .01 ? 0 : o];
}
function D(e, t, n, r = .07) {
	return n <= 0 ? e : e + (t - e) * (1 - Math.exp(-n / r));
}
function O(e, t, n, r = 9, i = 2.4) {
	let a = t > e ? r : i;
	return t + (e - t) * Math.exp(-a * n);
}
var k = 3.6;
function A(e, t, n, r, i) {
	let a = C(e === "torsade" ? t : 0, e === "torsade" ? r : 0, n, i || e !== "torsade"), o = 1 - .68 * t;
	return {
		amp: a.amp,
		kappa: a.kappa,
		sW: e === "accordeon" ? o * (1 - .32 * t) : 1,
		sH: e === "accordeon" ? o : 1,
		bombe: e === "accordeon" ? .45 * t * (1 - t) : 0,
		beta: e === "barillet" ? .17 * t : 0
	};
}
function n(e, t, n) {
	let r = n.W / 2, i = n.H / 2;
	switch (n.fig) {
		case "torsade": {
			let a = b(e, n.amp, n.kappa, n.phi), o = n.persp * n.h, s = o / (o - t * Math.sin(a) * n.h);
			return [r + e * n.h * s, i + t * Math.cos(a) * n.h * s];
		}
		case "accordeon": {
			let a = r + e * n.h * n.sW, o = Math.max(-1, Math.min(1, (a - r) / r));
			return [a, i + t * n.h * n.sH * (1 + n.bombe * (1 - o * o))];
		}
		case "barillet": {
			let a = i + e * n.h, o = Math.max(-1, Math.min(1, (a - i) / i));
			return [r + t * n.h * (1 + n.beta * (1 - o * o)), a];
		}
		default: return [r + e * n.h, i + t * n.h];
	}
}
function j(e, t, n) {
	let r = n.W / 2, i = n.H / 2, a = 0, o = 0;
	switch (n.fig) {
		case "torsade": {
			let s = n.persp * n.h, c = t - i, l = (e) => {
				let t = b(e, n.amp, n.kappa, n.phi), r = Math.cos(t), i = Math.sin(t), a = n.h * (r * s + c * i);
				if (Math.abs(a) < 1e-9) return null;
				let o = c * s / a, l = s / (s - o * i * n.h);
				return l > 0 ? {
					y: o,
					k: l,
					z: o * i
				} : null;
			}, u = (t) => {
				let i = l(t);
				return i ? r + t * n.h * i.k - e : NaN;
			}, d = (e - r) / n.h, f = s / (s + n.h / 2), p = s / (s - n.h / 2), m = Math.min(d / f, d / p) - .05, h = Math.max(d / f, d / p) + .05, g = null, _ = m, v = u(_);
			for (let e = 1; e <= 64; e++) {
				let t = m + (h - m) * e / 64, n = u(t);
				if (Number.isFinite(v) && Number.isFinite(n) && (v === 0 || v * n < 0)) {
					let e = _, n = t, r = v;
					for (let t = 0; t < 50; t++) {
						let t = (e + n) / 2, i = u(t);
						if (!Number.isFinite(i)) break;
						r * i <= 0 ? n = t : (e = t, r = i);
					}
					let i = (e + n) / 2, a = l(i);
					a && Math.abs(a.y) <= .5 && (!g || a.z > g.z) && (g = {
						X: i,
						y: a.y,
						z: a.z
					});
				}
				_ = t, v = n;
			}
			if (!g) return null;
			a = g.X, o = g.y;
			break;
		}
		case "accordeon": {
			a = (e - r) / (n.h * n.sW);
			let s = Math.max(-1, Math.min(1, (e - r) / r));
			o = (t - i) / (n.h * n.sH * (1 + n.bombe * (1 - s * s)));
			break;
		}
		case "barillet": {
			a = (t - i) / n.h;
			let s = Math.max(-1, Math.min(1, (t - i) / i));
			o = (e - r) / (n.h * (1 + n.beta * (1 - s * s)));
			break;
		}
		default: a = (e - r) / n.h, o = (t - i) / n.h;
	}
	return Math.abs(o) > .5 ? null : {
		b: n.s + a,
		v: o + .5
	};
}
function te(e, t, n, r) {
	let i = j(e, t, n);
	return i ? _(i.b, r)?.index ?? -1 : -1;
}
function M(e, t) {
	let n = Math.max(22, Math.min(56, t * .06)), r = t * .95, i = Math.max(n * 2.2, Math.min(e * .14, 150)), a = Math.max(i + n * 2.4, e * .3);
	return {
		th: n,
		Rw: r,
		dphi: n * 1.32 / r,
		colX: i,
		boite: [
			a,
			t * .08,
			e - Math.max(16, e * .04),
			t * .92
		]
	};
}
function N(e, t, n) {
	let r = e - t;
	return r - Math.round(r / n) * n;
}
function P(e, t, n, r, i, a) {
	let o = N(e, t, n), s = o * i.dphi, c = 1 + .38 * Math.exp(-o * o * 2.5), l = i.th * c;
	return {
		x: i.colX - i.Rw + i.Rw * Math.cos(s),
		y: a / 2 + i.Rw * Math.sin(s),
		w: l * r,
		h: l,
		rot: s * .55,
		alpha: Math.max(0, Math.min(1, (1.25 - Math.abs(s)) / .22)) * Math.max(0, Math.min(1, n / 2 - Math.abs(o) - .5))
	};
}
function F(e, t) {
	let [n, r, i, a] = t.boite, o = i - n, s = a - r, c = o, l = o / e;
	l > s && (l = s, c = s * e);
	let u = n + o / 2, d = r + s / 2;
	return [
		u - c / 2,
		d - l / 2,
		u + c / 2,
		d + l / 2
	];
}
function I(e, t, n, r, i, a, o) {
	let s = i.length;
	if (!s) return -1;
	let c = M(a, o), [l, u, d, f] = F(i[r] ?? 1, c);
	if (e >= l && e <= d && t >= u && t <= f) return r;
	let p = -1, m = 1e400;
	for (let r = 0; r < s; r++) {
		let a = P(r, n, s, i[r], c, o);
		if (a.alpha < .2) continue;
		let l = Math.cos(-a.rot), u = Math.sin(-a.rot), d = (e - a.x) * l - (t - a.y) * u, f = (e - a.x) * u + (t - a.y) * l;
		if (Math.abs(d) <= a.w / 2 + 2 && Math.abs(f) <= a.h / 2 + 2) {
			let e = Math.hypot(d, f);
			e < m && (m = e, p = r);
		}
	}
	return p;
}
var ne = "\n[data-ruban] { position: relative; display: block; box-sizing: border-box; height: var(--ruban-boite, 480px); contain: paint; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }\n[data-ruban] img { -webkit-user-drag: none; }\n[data-ruban] img:focus { outline: none; }\n.ruban-canvas { position: absolute !important; inset: 0; width: 100%; height: 100%; display: block; margin: 0; padding: 0; border: 0; pointer-events: none; }\n.ruban-gpu { overflow: hidden; cursor: grab; touch-action: pan-y; }\n.ruban-gpu.ruban-vertical { touch-action: pan-x; }\n.ruban-gpu.ruban-tenu { cursor: grabbing; }\n.ruban-gpu > img, .ruban-gpu > picture, .ruban-gpu > picture > img { position: absolute !important; left: 0; top: 0; width: 1px !important; height: 1px !important; margin: 0 !important; padding: 0 !important; border: 0 !important; opacity: 0; overflow: hidden; clip-path: inset(50%); pointer-events: none; }\n.ruban-repli { display: flex; align-items: center; gap: var(--ruban-joint, 6px); overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scroll-padding-inline: 16px; padding-inline: 16px; overscroll-behavior-x: contain; scrollbar-width: thin; }\n.ruban-repli > picture { display: contents; }\n.ruban-repli > img, .ruban-repli > picture > img { flex: none; display: block; height: var(--ruban-h, 300px); width: auto; max-width: none; object-fit: cover; scroll-snap-align: center; border-radius: var(--ruban-rayon, 0px); background: rgba(127,127,127,.18); }\n.ruban-repli.ruban-vertical { flex-direction: column; align-items: stretch; overflow-x: hidden; overflow-y: auto; scroll-snap-type: y mandatory; padding: 0; scroll-padding-block: 16px; overscroll-behavior-y: contain; }\n.ruban-repli.ruban-vertical > img, .ruban-repli.ruban-vertical > picture > img { width: 100%; height: auto; }\n.ruban-repli img:focus-visible { outline: 3px solid var(--ruban-accent, #d9472b); outline-offset: -3px; }\n", L = !1, R = "\nstruct U {\n  res: vec4f,     // largeur, hauteur (px appareil), figure (0 torsade, 1 accordéon, 2 barillet, 3 lentille, 4 roue), nombre d'images\n  bande: vec4f,   // épaisseur h (px appareil), étendue du maillage (unités), défilement s, longueur totale L\n  geo: vec4f,     // torsade : amp, κ, φ, perspective | accordéon : sW, sH, bombé | barillet : β\n  lens: vec4f,    // lentille : centre x, y (px appareil), rayon, force\n  style: vec4f,   // joint (unités), rayon des coins (unités), image focalisée (−1 : aucune), éclat du verso\n  accent: vec4f,  // couleur du filet de focus, dpr\n  grille: vec4f,  // NX, NY, marge du maillage en travers (unités), bande verticale (0 / 1)\n  roue: vec4f,    // position, image courante, précédente, fondu (0–1)\n  roue2: vec4f,   // hauteur d'une vignette, rayon de l'arc, pas angulaire, abscisse du sommet de l'arc (px appareil)\n  roue3: vec4f,   // boîte de la grande image : x0, y0, x1, y1 (px appareil)\n  im: array<vec4f, 30>, // début, longueur (unités), rapport largeur/hauteur, chargée (0 / 1)\n};\n@group(0) @binding(0) var<uniform> u: U;\n@group(0) @binding(1) var samp: sampler;\n@group(0) @binding(2) var tex: texture_2d_array<f32>;\n\nstruct VO {\n  @builtin(position) pos: vec4f,\n  @location(0) b: f32,     // abscisse le long de la bande (unités), ou abscisse locale (roue)\n  @location(1) v: f32,     // en travers, 0–1\n  @location(2) lum: f32,   // cos θ : la bande de face (1) ou de chant (0)\n  @location(3) @interpolate(flat) info: vec4f, // mode (0 bande, 1 image donnée), calque, opacité, longueur\n};\n\nfn versClip(p: vec2f, w: f32) -> vec4f {\n  let n = vec2f(p.x / u.res.x * 2.0 - 1.0, 1.0 - p.y / u.res.y * 2.0);\n  return vec4f(n * w, 0.0, w);\n}\nfn tourne(p: vec2f, a: f32) -> vec2f {\n  let c = cos(a);\n  let s = sin(a);\n  return vec2f(p.x * c - p.y * s, p.x * s + p.y * c);\n}\n\nfn sommetRoue(ii: u32, c: vec2f) -> VO {\n  var o: VO;\n  let n = u32(u.res.w);\n  let H = u.res.y;\n  let dpr = u.accent.w;\n  // Le quad déborde d'1,5 px : l'antialiasing des bords se fait dans le fragment.\n  if (ii < n) {\n    let a = u.im[ii].z;\n    let fn_ = f32(n);\n    var d = f32(ii) - u.roue.x;\n    d = d - round(d / fn_) * fn_;\n    let phi = d * u.roue2.z;\n    let h = u.roue2.x * (1.0 + 0.38 * exp(-d * d * 2.5));\n    let w = h * a;\n    let e = vec2f(1.5 * dpr / w, 1.5 * dpr / h);\n    let cc = -e + c * (1.0 + 2.0 * e);\n    let centre = vec2f(u.roue2.w - u.roue2.y + u.roue2.y * cos(phi), H * 0.5 + u.roue2.y * sin(phi));\n    let p = centre + tourne((cc - vec2f(0.5)) * vec2f(w, h), phi * 0.55);\n    o.pos = versClip(p, 1.0);\n    o.b = cc.x * a;\n    o.v = cc.y;\n    o.lum = 1.0;\n    o.info = vec4f(1.0, f32(ii), clamp((1.25 - abs(phi)) / 0.22, 0.0, 1.0) * clamp(fn_ * 0.5 - abs(d) - 0.5, 0.0, 1.0), a);\n    return o;\n  }\n  // Les deux grandes images : la précédente pleine, la courante par-dessus avec le fondu.\n  let k = ii - n;\n  let idx = select(u32(u.roue.y), u32(u.roue.z), k == 0u);\n  let alpha = select(u.roue.w, 1.0, k == 0u);\n  let a = u.im[idx].z;\n  let bx = u.roue3;\n  let bw = bx.z - bx.x;\n  let bh = bx.w - bx.y;\n  var w = bw;\n  var h = bw / a;\n  if (h > bh) { h = bh; w = bh * a; }\n  let e = vec2f(1.5 * dpr / w, 1.5 * dpr / h);\n  let cc = -e + c * (1.0 + 2.0 * e);\n  let p = vec2f(bx.x + bw * 0.5, bx.y + bh * 0.5) + (cc - vec2f(0.5)) * vec2f(w, h);\n  o.pos = versClip(p, 1.0);\n  o.b = cc.x * a;\n  o.v = cc.y;\n  o.lum = 1.0;\n  o.info = vec4f(1.0, f32(idx), alpha, a);\n  return o;\n}\n\n@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {\n  var cxs = array<f32, 6>(0.0, 1.0, 0.0, 0.0, 1.0, 1.0);\n  var cys = array<f32, 6>(0.0, 0.0, 1.0, 1.0, 0.0, 1.0);\n  let q = vi / 6u;\n  let k = vi % 6u;\n  let c = vec2f(cxs[k], cys[k]);\n  let fig = u32(u.res.z);\n  if (fig == 4u) { return sommetRoue(ii, c); }\n  let W = u.res.x;\n  let H = u.res.y;\n  let nx = u32(u.grille.x);\n  let ny = u32(u.grille.y);\n  let col = f32(q % nx) + c.x;\n  let row = f32(q / nx) + c.y;\n  let m = u.grille.z;\n  let X = (col / f32(nx) - 0.5) * u.bande.y;\n  let y = mix(-0.5 - m, 0.5 + m, row / f32(ny));\n  let h = u.bande.x;\n  var p = vec2f(W * 0.5 + X * h, H * 0.5 + y * h);\n  var w = 1.0;\n  var lum = 1.0;\n  if (fig == 0u) {\n    // Le ruban : l'ordonnée locale tourne de θ(X) autour de l'axe de la bande ; perspective par w.\n    let th = u.geo.x * sin(u.geo.y * X - u.geo.z);\n    let D = u.geo.w * h;\n    let kk = D / (D - y * sin(th) * h);\n    p = vec2f(W * 0.5 + X * h * kk, H * 0.5 + y * cos(th) * h * kk);\n    w = 1.0 / kk;\n    lum = cos(th);\n  } else if (fig == 1u) {\n    let xs = W * 0.5 + X * h * u.geo.x;\n    let xn = clamp((xs - W * 0.5) / (W * 0.5), -1.0, 1.0);\n    p = vec2f(xs, H * 0.5 + y * h * u.geo.y * (1.0 + u.geo.z * (1.0 - xn * xn)));\n  } else if (fig == 2u) {\n    let ys = H * 0.5 + X * h;\n    let yn = clamp((ys - H * 0.5) / (H * 0.5), -1.0, 1.0);\n    p = vec2f(W * 0.5 + y * h * (1.0 + u.geo.x * (1.0 - yn * yn)), ys);\n  }\n  var o: VO;\n  o.pos = versClip(p, w);\n  o.b = u.bande.z + X;\n  o.v = y + 0.5;\n  o.lum = lum;\n  o.info = vec4f(0.0, 0.0, 1.0, 0.0);\n  return o;\n}\n\nfn sdrb(p: vec2f, b: vec2f, r: f32) -> f32 {\n  let q = abs(p) - b + vec2f(r);\n  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;\n}\n// La normale de la distance au rectangle arrondi (pour sa pente à l'écran, sans dérivée d'une valeur discontinue).\nfn ndrb(p: vec2f, b: vec2f, r: f32) -> vec2f {\n  let q = abs(p) - b + vec2f(r);\n  let sg = select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0));\n  if (max(q.x, q.y) > 0.0) { return normalize(max(q, vec2f(1e-6))) * sg; }\n  if (q.x > q.y) { return vec2f(sg.x, 0.0); }\n  return vec2f(0.0, sg.y);\n}\n\n@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {\n  let fig = u32(u.res.z);\n  let h = u.bande.x;\n  var b = i.b;\n  var v = i.v;\n  var dch = vec2f(0.0); // décalage chromatique de la lentille (unités de bande, pour le rouge ; opposé pour le bleu)\n  var lensRim = 0.0;\n  if (fig == 3u) {\n    // La lentille : une bosse convexe ; chaque pixel lit plus près du centre (grossissement), le rouge et le bleu\n    // un peu plus et un peu moins (frange colorée vers le bord).\n    let p = i.pos.xy;\n    let c = u.lens.xy;\n    let R = u.lens.z;\n    let dq = (p - c) / vec2f(R * 0.78, R);\n    // Bords « en accolade » : la lentille s'effile en pointe à mi-hauteur.\n    let ay = abs(dq.y);\n    let r = length(vec2f(dq.x * (0.82 + 0.3 * ay), dq.y));\n    let t = max(0.0, 1.0 - r * r);\n    let f = u.lens.w * t * t;\n    let pp = c + (p - c) * (1.0 - f);\n    let pr = c + (p - c) * (1.0 - f * 1.09);\n    b = u.bande.z + (pp.x - u.res.x * 0.5) / h;\n    v = (pp.y - u.res.y * 0.5) / h + 0.5;\n    dch = (pr - pp) / h;\n    lensRim = smoothstep(0.55, 0.95, r) * (1.0 - smoothstep(0.95, 1.02, r)) * step(0.001, u.lens.w);\n  }\n  let gbx = dpdx(b);\n  let gby = dpdy(b);\n  let gvx = dpdx(v);\n  let gvy = dpdy(v);\n\n  var idx = -1;\n  var la = 0.0;\n  var len = 1.0;\n  var alpha = 1.0;\n  if (i.info.x > 0.5) {\n    idx = i32(i.info.y);\n    len = i.info.w;\n    la = b;\n    alpha = i.info.z;\n  } else {\n    let L = u.bande.w;\n    let j = u.style.x;\n    let bb = b - floor(b / L) * L;\n    let n = i32(u.res.w);\n    for (var k = 0; k < n; k++) {\n      let d = u.im[k];\n      if (bb >= d.x && bb < d.x + d.y + j) { idx = k; la = bb - d.x; len = d.y; }\n    }\n  }\n  if (idx < 0) { return vec4f(0.0); }\n\n  // Couverture : distance signée au rectangle (arrondi) de l'image, divisée par sa pente à l'écran.\n  let half = vec2f(len * 0.5, 0.5);\n  let pl = vec2f(la - half.x, v - 0.5);\n  let rr = min(u.style.y, min(half.x, half.y));\n  let dist = sdrb(pl, half, rr);\n  let nn = ndrb(pl, half, rr);\n  let g = vec2f(nn.x * gbx + nn.y * gvx, nn.x * gby + nn.y * gvy);\n  let gl = max(length(g), 1e-6);\n  let dpx = dist / gl; // en px appareil, négatif dedans\n  let cov = clamp(0.5 - dpx, 0.0, 1.0);\n  if (cov <= 0.0) { return vec4f(0.0); }\n\n  let vert = u.grille.w > 0.5;\n  let lu = clamp(la / len, 0.0, 1.0);\n  let lv = clamp(v, 0.0, 1.0);\n  let uv = select(vec2f(lu, lv), vec2f(lv, lu), vert);\n  let ddx = select(vec2f(gbx / len, gvx), vec2f(gvx, gbx / len), vert);\n  let ddy = select(vec2f(gby / len, gvy), vec2f(gvy, gby / len), vert);\n  var col = textureSampleGrad(tex, samp, uv, idx, ddx, ddy).rgb;\n  if (fig == 3u) {\n    let du = vec2f(dch.x / len, dch.y);\n    let cr = textureSampleGrad(tex, samp, clamp(uv + du, vec2f(0.0), vec2f(1.0)), idx, ddx, ddy).r;\n    let cb = textureSampleGrad(tex, samp, clamp(uv - du, vec2f(0.0), vec2f(1.0)), idx, ddx, ddy).b;\n    col = vec3f(cr, col.g, cb);\n    col = col + vec3f(0.05) * lensRim;\n  }\n  if (u.im[idx].w < 0.5) {\n    // Pas encore chargée : un aplat neutre.\n    col = vec3f(0.42, 0.41, 0.39);\n  }\n\n  if (fig == 0u) {\n    // La lumière vient de face : la bande s'assombrit de chant, un reflet glisse quand elle tourne.\n    let face = abs(i.lum);\n    var lit = 0.16 + 0.84 * pow(face, 0.75);\n    if (!ff) { lit = lit * u.style.w; }\n    let sheen = smoothstep(0.86, 0.97, face) * (1.0 - smoothstep(0.97, 1.0, face)) * 0.10;\n    col = col * lit + vec3f(sheen);\n  }\n\n  // Le filet de focus (clavier) sur l'image focalisée.\n  if (f32(idx) == u.style.z) {\n    let dpr = u.accent.w;\n    let ring = clamp(dpx + 4.5 * dpr, 0.0, 1.0) * clamp(-dpx - 1.0 * dpr, 0.0, 1.0);\n    col = mix(col, u.accent.rgb, ring);\n  }\n  let a = cov * alpha;\n  return vec4f(col * a, a);\n}\n", z = "\n@group(0) @binding(0) var samp: sampler;\n@group(0) @binding(1) var src: texture_2d<f32>;\nstruct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };\n@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {\n  let x = f32((i << 1u) & 2u);\n  let y = f32(i & 2u);\n  var o: VO;\n  o.pos = vec4f(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);\n  o.uv = vec2f(x, y);\n  return o;\n}\n@fragment fn fs(i: VO) -> @location(0) vec4f { return textureSampleLevel(src, samp, i.uv, 0.0); }\n", B = null;
function re(e) {
	if (B && B.device === e) return B;
	let t = e.createShaderModule({
		code: R,
		label: "presse-ruban"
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
			texture: { viewDimension: "2d-array" }
		}
	] }), r = e.createSampler({
		magFilter: "linear",
		minFilter: "linear",
		mipmapFilter: "linear",
		maxAnisotropy: 8,
		addressModeU: "clamp-to-edge",
		addressModeV: "clamp-to-edge"
	}), i = e.createShaderModule({
		code: z,
		label: "presse-ruban-mip"
	}), a = e.createRenderPipeline({
		label: "presse-ruban-mip",
		layout: "auto",
		vertex: {
			module: i,
			entryPoint: "vs"
		},
		fragment: {
			module: i,
			entryPoint: "fs",
			targets: [{ format: "rgba8unorm" }]
		},
		primitive: { topology: "triangle-list" }
	});
	return B = {
		device: e,
		layout: n,
		mod: t,
		pipes: /* @__PURE__ */ new Map(),
		samp: r,
		mipPipe: a
	};
}
var V = () => typeof globalThis < "u" && (!!globalThis.__presseBanc || typeof location < "u" && /[?&]presse-banc\b/.test(location.search)), ie = 160, ae = {
	torsade: 0,
	accordeon: 1,
	barillet: 2,
	lentille: 3,
	roue: 4
}, H = {
	torsade: [240, 2],
	accordeon: [96, 8],
	barillet: [120, 2],
	lentille: [8, 2],
	roue: [1, 1]
};
async function U(e, t, n, r, i) {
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
var W = null;
function G(e, t) {
	try {
		if (!(W ??= Object.assign(document.createElement("canvas"), {
			width: 1,
			height: 1
		}).getContext("2d", { willReadFrequently: !0 })) || !e) return t;
		W.clearRect(0, 0, 1, 1), W.fillStyle = "#000", W.fillStyle = e, W.fillRect(0, 0, 1, 1);
		let n = W.getImageData(0, 0, 1, 1).data;
		return [
			n[0] / 255,
			n[1] / 255,
			n[2] / 255
		];
	} catch {
		return t;
	}
}
var K = (e, t) => {
	let n = Number.parseFloat(e ?? "");
	return Number.isFinite(n) ? n : t;
}, q = /* @__PURE__ */ new Map(), J = !1, Y = 0, X = null, oe = class {
	el;
	fig = "torsade";
	imgs = [];
	aspects = [];
	disp = g([], 0);
	hauteur = 300;
	joint = 6;
	rayon = 0;
	repos = .5;
	auto = 0;
	accent = [
		.85,
		.28,
		.17
	];
	W = 0;
	H = 0;
	h = 300;
	dpr = 1;
	s = 0;
	v = 0;
	vs = 0;
	sPrev = 0;
	e = 0;
	phi = 0;
	temps = 0;
	mode = "libre";
	ressort = new l(0, c.doux);
	vit = new s();
	drag = null;
	survol = !1;
	focus = !1;
	focusIdx = -1;
	reduit = typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
	lensX = 0;
	lensSuit = !1;
	lensRessort = new l(0, c.place);
	pos = new l(0, c.lacher);
	courant = 0;
	precedent = 0;
	fondu = new l(1, c.doux, "effet");
	molette = 0;
	gpu = null;
	canvas = null;
	visible = !0;
	raf = null;
	last = 0;
	sale = !0;
	aMesurer = !0;
	fin = !1;
	ro = null;
	mo;
	mq = null;
	constructor(e) {
		this.el = e, function() {
			if (L) return;
			L = !0;
			let e = document.createElement("style");
			e.dataset.presseRuban = "", e.textContent = ne, document.head.append(e);
		}(), e.classList.add("ruban-repli"), e.hasAttribute("role") || e.setAttribute("role", "region"), e.hasAttribute("aria-roledescription") || e.setAttribute("aria-roledescription", "ruban d'images"), this.lireReglages(), this.collecter(), this.mo = new MutationObserver((e) => {
			let t = !1, n = !1;
			for (let r of e) if (r.type === "childList") for (let e of [...r.addedNodes, ...r.removedNodes]) (e instanceof HTMLImageElement || e instanceof HTMLPictureElement) && (t = !0);
			else r.target === this.el ? n = !0 : r.target instanceof HTMLImageElement && r.attributeName === "src" && (t = !0);
			if (n) {
				let e = this.fig;
				this.lireReglages(), e !== this.fig && (t = !0);
			}
			t && (this.collecter(), this.gpu && (this.debrancher(), this.brancher())), this.aMesurer = !0, this.reveiller();
		}), this.mo.observe(e, {
			childList: !0,
			attributes: !0,
			subtree: !0,
			attributeFilter: [
				"data-ruban",
				"data-ruban-hauteur",
				"data-ruban-joint",
				"data-ruban-rayon",
				"data-ruban-repos",
				"data-ruban-auto",
				"src"
			]
		}), typeof ResizeObserver == "function" && (this.ro = new ResizeObserver(() => (this.aMesurer = !0, this.reveiller())), this.ro.observe(e)), X?.observe(e), e.addEventListener("pointerdown", this.onDown), e.addEventListener("pointermove", this.onMove), e.addEventListener("pointerup", this.onUp), e.addEventListener("pointercancel", this.onUp), e.addEventListener("pointerenter", this.onEnter), e.addEventListener("pointerleave", this.onLeave), e.addEventListener("wheel", this.onWheel, { passive: !1 }), e.addEventListener("keydown", this.onKey), e.addEventListener("focusin", this.onFocusIn), e.addEventListener("focusout", this.onFocusOut), e.addEventListener("click", this.onClickRepli), e.addEventListener("dragstart", this.onDragStart), this.mq = typeof matchMedia == "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null, this.mq?.addEventListener?.("change", this.onReduit), this.brancher(), this.reveiller();
	}
	lireReglages() {
		let e = this.el.dataset;
		this.fig = f(e.ruban);
		let t = p(this.fig);
		this.hauteur = Math.max(80, K(e.rubanHauteur, this.fig === "barillet" ? 520 : this.fig === "roue" ? 460 : 300)), this.joint = Math.max(0, K(e.rubanJoint, this.fig === "lentille" ? 14 : 6)), this.rayon = Math.max(0, K(e.rubanRayon, this.fig === "lentille" ? 18 : 0)), this.repos = Math.max(0, Math.min(1.5, K(e.rubanRepos, .5))), this.auto = this.fig === "roue" ? 0 : K(e.rubanAuto, 0);
		let n = t ? this.hauteur : this.hauteur * (this.fig === "torsade" ? 1.75 : this.fig === "accordeon" ? 1.3 : 1.28), r = this.el.style;
		r.setProperty("--ruban-boite", `${Math.round(n)}px`), r.setProperty("--ruban-h", `${this.hauteur}px`), r.setProperty("--ruban-joint", `${this.joint}px`), r.setProperty("--ruban-rayon", `${this.rayon}px`), this.el.classList.toggle("ruban-vertical", this.fig === "barillet");
		let i = getComputedStyle(this.el).getPropertyValue("--ruban-accent").trim();
		this.accent = G(i || "#d9472b", [
			.85,
			.28,
			.17
		]);
	}
	collecter() {
		let e = this.el.querySelectorAll(":scope > img, :scope > picture > img");
		this.imgs = [...e].slice(0, 30), e.length > 30 && console.warn("[presse:ruban] 30 images au plus", this.el), this.aspects = this.imgs.map((e) => this.aspectDe(e)), this.redisposer();
		let t = Math.max(0, this.courantIndex());
		this.imgs.forEach((e, n) => {
			e.tabIndex = n === t ? 0 : -1, e.draggable = !1, e.complete || e.addEventListener("load", () => this.surCharge(e), { once: !0 });
		});
	}
	aspectDe(e) {
		if (e.naturalWidth && e.naturalHeight) return e.naturalWidth / e.naturalHeight;
		let t = Number(e.getAttribute("width")), n = Number(e.getAttribute("height"));
		return t > 0 && n > 0 ? t / n : 1.5;
	}
	surCharge(e) {
		let t = this.imgs.indexOf(e);
		if (t < 0) return;
		let n = this.aspectDe(e);
		Math.abs(n - this.aspects[t]) > .001 && (this.aspects[t] = n, this.redisposer());
	}
	redisposer() {
		let e = this.disp, t = this.aspects.length, n = null;
		if (e.total > 0 && e.longueurs.length === t) {
			let t = v(this.s, e), r = y(this.s, t, e);
			n = {
				index: t,
				f: (this.s - r) / e.longueurs[t]
			};
		}
		let r = p(this.fig), i = this.aspects.map((e) => r ? 1 / e : e), a = this.joint / Math.max(1, this.epaisseur());
		if (this.disp = g(i, a), n && t) {
			let e = y(0, n.index, this.disp) + n.f * this.disp.longueurs[n.index];
			this.decaler(e - this.s);
		} else if (t && e.total === 0) {
			let e = this.disp.debuts[0] + this.disp.longueurs[0] / 2;
			this.decaler(e - this.s);
		}
		this.sale = !0;
	}
	decaler(e) {
		this.s += e, this.sPrev += e, this.ressort.x += e, this.ressort.cible += e, this.drag && (this.drag.s0 += e);
	}
	epaisseur() {
		return this.fig === "barillet" ? Math.max(40, (this.W || this.el.clientWidth || 600) * .84) : (this.fig, this.hauteur);
	}
	mesurer() {
		this.aMesurer = !1;
		let e = this.el.clientWidth, t = this.el.clientHeight, n = Math.abs(this.epaisseur() - this.h) > .5;
		if (this.W = e, this.H = t, this.h = this.epaisseur(), (n || this.disp.joint * this.h !== this.joint) && this.redisposer(), this.dpr = se(), this.canvas) {
			let n = Math.max(1, Math.round(e * this.dpr)), r = Math.max(1, Math.round(t * this.dpr));
			(this.canvas.width !== n || this.canvas.height !== r) && (this.canvas.width = n, this.canvas.height = r);
		}
		this.sale = !0;
	}
	courantIndex() {
		return this.fig === "roue" ? this.courant : v(this.s, this.disp);
	}
	aller(e, t = !1) {
		let n = this.imgs.length;
		if (!n) return;
		let r = (Math.round(e) % n + n) % n;
		if (this.fig === "roue") {
			let e = this.pos.cible + N(r, this.pos.cible, n);
			this.reduit || !this.gpu ? this.pos.pose(e) : this.pos.vers(e), this.majCourant();
		} else {
			let e = y(this.s, r, this.disp);
			this.reduit ? this.decalerVers(e) : (this.ressort.x = this.s, this.ressort.v = this.vs, this.ressort.vers(e), this.mode = "ressort", this.v = 0);
		}
		this.poserTab(r, t), this.gpu || this.imgs[r]?.scrollIntoView({
			block: "nearest",
			inline: "center",
			behavior: this.reduit ? "auto" : "smooth"
		}), this.reveiller();
	}
	decalerVers(e) {
		this.s = e, this.sPrev = e, this.v = 0, this.mode = "libre";
	}
	poserTab(e, t) {
		this.imgs.forEach((t, n) => t.tabIndex = n === e ? 0 : -1);
		let n = document.activeElement instanceof HTMLImageElement && this.imgs.includes(document.activeElement);
		(t || n) && document.activeElement !== this.imgs[e] && this.imgs[e]?.focus({ preventScroll: !0 });
	}
	majCourant() {
		let e = this.imgs.length;
		if (!e) return;
		let t = h(Math.round(this.pos.x), e);
		t !== this.courant && (this.precedent = this.courant, this.courant = t, this.reduit ? this.fondu.pose(1) : (this.fondu.pose(0), this.fondu.vers(1)), this.sale = !0);
	}
	autoActif() {
		return this.auto !== 0 && !this.reduit && !this.survol && !this.focus && !this.drag && this.mode === "libre" && !!this.gpu;
	}
	choisir(e) {
		let t = this.imgs[e];
		t && this.el.dispatchEvent(new CustomEvent("ruban:choix", {
			detail: {
				index: e,
				src: t.currentSrc || t.src,
				alt: t.alt
			},
			bubbles: !0
		}));
	}
	vue() {
		let e = A(this.fig, this.e, this.temps, this.repos, this.reduit);
		return {
			fig: this.fig,
			W: this.W,
			H: this.H,
			h: this.h,
			s: this.s,
			amp: e.amp,
			kappa: e.kappa,
			phi: this.phi,
			persp: k,
			sW: e.sW,
			sH: e.sH,
			bombe: e.bombe,
			beta: e.beta
		};
	}
	indexSous(e, t) {
		let n = this.el.getBoundingClientRect(), r = e - n.left - this.el.clientLeft, i = t - n.top - this.el.clientTop;
		return this.fig === "roue" ? I(r, i, this.pos.x, this.courant, this.aspects, this.W, this.H) : te(r, i, this.vue(), this.disp);
	}
	axe(e) {
		return p(this.fig) ? e.clientY : e.clientX;
	}
	unite() {
		return this.fig === "roue" ? M(this.W || 1, this.H || 1).th * 1.32 : this.h;
	}
	onDown = (e) => {
		this.gpu && e.button === 0 && (this.drag = {
			id: e.pointerId,
			x0: e.clientX,
			y0: e.clientY,
			s0: this.fig === "roue" ? this.pos.x : this.s,
			bouge: !1
		}, this.vit.reset(), this.vit.add(e.timeStamp, this.axe(e)), this.fig === "roue" ? this.pos.tiens(this.pos.x, 0) : (this.mode = "tenu", this.v = 0), this.reveiller());
	};
	onMove = (e) => {
		if (this.fig === "lentille" && e.pointerType !== "touch") {
			let t = this.el.getBoundingClientRect();
			this.lensSuit || this.lensRessort.pose(this.lensX), this.lensSuit = !0, this.lensRessort.vers(e.clientX - t.left), this.reveiller();
		}
		let t = this.drag;
		if (!t || e.pointerId !== t.id) return;
		let n = e.getCoalescedEvents?.() ?? [];
		if (n.length) for (let e of n) this.vit.add(e.timeStamp, this.axe(e));
		else this.vit.add(e.timeStamp, this.axe(e));
		let r = this.axe(e) - (p(this.fig) ? t.y0 : t.x0);
		if (!t.bouge && Math.hypot(e.clientX - t.x0, e.clientY - t.y0) > 6) {
			t.bouge = !0;
			try {
				this.el.setPointerCapture(e.pointerId);
			} catch {}
			this.el.classList.add("ruban-tenu");
		}
		if (!t.bouge) return;
		let i = t.s0 - r / this.unite();
		this.fig === "roue" ? (this.pos.tiens(i, 0), this.majCourant()) : this.s = i, this.sale = !0, this.reveiller();
	};
	onUp = (e) => {
		let t = this.drag;
		if (!t || e.pointerId !== t.id) return;
		if (this.drag = null, this.el.classList.remove("ruban-tenu"), !t.bouge) {
			if (this.fig === "roue" ? this.pos.pose(this.pos.x) : this.mode = "libre", e.type === "pointerup") {
				let t = this.indexSous(e.clientX, e.clientY);
				t >= 0 && (this.aller(t), this.choisir(t));
			}
			return;
		}
		let n = this.reduit ? 0 : -this.vit.get(e.timeStamp) / this.unite();
		if (this.fig === "roue") {
			let e = Math.round(this.reduit ? this.pos.x : o(this.pos.x, n, u.rapide));
			this.reduit ? this.pos.pose(e) : this.pos.lacher(n, e), this.majCourant();
		} else this.mode = "libre", this.v = n;
		this.reveiller();
	};
	onEnter = () => (this.survol = !0, this.reveiller());
	onLeave = () => {
		this.survol = !1, this.lensSuit && (this.lensSuit = !1, this.reveiller());
	};
	onWheel = (e) => {
		if (!this.gpu) return;
		let t = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.unite() * 4 : 1, n = 0;
		if (n = p(this.fig) ? (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * t : (e.deltaX === 0 ? e.shiftKey ? e.deltaY : 0 : e.deltaX) * t) {
			if (e.preventDefault(), this.fig === "roue") for (this.molette += n; Math.abs(this.molette) >= 60;) {
				let e = Math.sign(this.molette);
				this.molette -= e * 60, this.aller(this.courantCible() + e);
			}
			else this.mode !== "libre" && (this.mode = "libre", this.v = 0), this.v = 0, this.s += n / this.unite(), this.sale = !0, this.reveiller();
		}
	};
	courantCible() {
		let e = this.imgs.length;
		return e ? h(Math.round(this.pos.cible), e) : 0;
	}
	onKey = (e) => {
		let t = this.imgs.length;
		if (!t) return;
		let n = p(this.fig), r = e.target, i = r instanceof HTMLImageElement ? this.imgs.indexOf(r) : -1, a = this.fig === "roue" ? this.courantCible() : i >= 0 ? i : this.courantIndex(), o = 0;
		if (e.key === "ArrowRight" || n && e.key === "ArrowDown") o = 1;
		else if (e.key === "ArrowLeft" || n && e.key === "ArrowUp") o = -1;
		else if (e.key === "Home") return e.preventDefault(), this.aller(0, !0);
		else if (e.key === "End") return e.preventDefault(), this.aller(t - 1, !0);
		else if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			let t = i >= 0 ? i : a;
			this.aller(t), this.choisir(t);
			return;
		}
		o && (e.preventDefault(), this.aller(a + o, !0));
	};
	onFocusIn = (e) => {
		this.focus = !0;
		let t = e.target, n = t instanceof HTMLImageElement ? this.imgs.indexOf(t) : -1, r = !1;
		try {
			r = t instanceof HTMLElement && t.matches(":focus-visible");
		} catch {
			r = !0;
		}
		this.focusIdx = r ? n : -1, n >= 0 && r && n !== (this.fig === "roue" ? this.courantCible() : this.courantIndex()) && this.aller(n), this.sale = !0, this.reveiller();
	};
	onFocusOut = (e) => {
		e.relatedTarget instanceof Node && this.el.contains(e.relatedTarget) || (this.focus = !1, this.focusIdx = -1, this.sale = !0, this.reveiller());
	};
	onClickRepli = (e) => {
		if (this.gpu) return;
		let t = e.target, n = t instanceof HTMLImageElement ? this.imgs.indexOf(t) : -1;
		n >= 0 && this.choisir(n);
	};
	onDragStart = (e) => e.preventDefault();
	onReduit = (e) => {
		this.reduit = e.matches, this.reveiller();
	};
	async brancher() {
		if (!(Y >= 3)) try {
			let e = await w();
			if (this.fin || this.gpu) return;
			e.lost.then((t) => {
				t.reason === "destroyed" && this.gpu?.s.device === e && (Y++, this.debrancher());
			});
			let t = re(e);
			(this.aMesurer || !this.W) && this.mesurer();
			let n = Math.max(1, this.imgs.length), r = Math.min(typeof devicePixelRatio == "number" ? devicePixelRatio : 1, 2), i = Math.max(1, ...this.aspects), a = Math.min(1, ...this.aspects), o, s;
			if (this.fig === "barillet") o = this.epaisseur(), s = o / a;
			else if (this.fig === "roue") {
				let e = M(this.W || 800, this.H || this.hauteur);
				o = e.boite[2] - e.boite[0], s = e.boite[3] - e.boite[1];
			} else s = this.hauteur * 1.35, o = s * i;
			let c = Math.min(2048, e.limits.maxTextureDimension2D), l = Math.min(c, Math.max(64, Math.round(o * r))), u = Math.min(c, Math.max(64, Math.round(s * r))), d = 96e6 / (5.36 * n);
			if (l * u > d) {
				let e = Math.sqrt(d / (l * u));
				l = Math.max(32, Math.floor(l * e)), u = Math.max(32, Math.floor(u * e));
			}
			let f = Math.floor(Math.log2(Math.max(l, u))) + 1, p = e.createTexture({
				label: "presse-ruban-images",
				size: [
					l,
					u,
					n
				],
				format: "rgba8unorm",
				mipLevelCount: f,
				usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
			}), m = e.createBuffer({
				size: 640,
				usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
			}), h = e.createBindGroup({
				layout: t.layout,
				entries: [
					{
						binding: 0,
						resource: { buffer: m }
					},
					{
						binding: 1,
						resource: t.samp
					},
					{
						binding: 2,
						resource: p.createView({ dimension: "2d-array" })
					}
				]
			}), g = this.canvas ?? document.createElement("canvas");
			g.className = "ruban-canvas", g.setAttribute("aria-hidden", "true"), g.isConnected || this.el.append(g), this.canvas = g;
			let _ = navigator.gpu.getPreferredCanvasFormat(), v = V() ? null : g.getContext("webgpu");
			v?.configure({
				device: e,
				format: _,
				alphaMode: "premultiplied"
			});
			let y = {
				s: t,
				ctx: v,
				format: _,
				ubuf: m,
				tex: p,
				bind: h,
				data: new Float32Array(ie),
				Tw: l,
				Th: u,
				levels: f,
				charge: this.imgs.map(() => !1),
				pret: Promise.resolve()
			};
			this.gpu = y, this.teinter(y), y.pret = Promise.all(this.imgs.map((e, t) => this.charger(y, e, t))).then(() => void 0), this.el.scrollLeft = 0, this.el.scrollTop = 0, this.el.classList.remove("ruban-repli"), this.el.classList.add("ruban-gpu");
			for (let e of this.imgs) e.loading === "lazy" && (e.loading = "eager");
			this.aMesurer = !0, this.sale = !0, this.reveiller();
		} catch (e) {
			navigator.gpu && console.warn("[presse:ruban] WebGPU indisponible, repli CSS", e);
		}
	}
	teinter(e) {
		let t = e.s.device.createCommandEncoder();
		this.imgs.forEach((n, r) => {
			let i = getComputedStyle(n).backgroundColor;
			if (!i || i === "transparent" || /,\s*0\)$/.test(i)) return;
			let [a, o, s] = G(i, [
				.5,
				.5,
				.5
			]);
			for (let n = 0; n < e.levels; n++) {
				let i = e.tex.createView({
					dimension: "2d",
					baseArrayLayer: r,
					arrayLayerCount: 1,
					baseMipLevel: n,
					mipLevelCount: 1
				});
				t.beginRenderPass({ colorAttachments: [{
					view: i,
					loadOp: "clear",
					storeOp: "store",
					clearValue: [
						a,
						o,
						s,
						1
					]
				}] }).end();
			}
			e.charge[r] = !0;
		}), e.s.device.queue.submit([t.finish()]);
	}
	async charger(e, t, n) {
		try {
			if (t.complete && t.naturalWidth || await t.decode(), this.gpu !== e) return;
			this.surCharge(t);
			let r = await a(t, {
				resizeWidth: e.Tw,
				resizeHeight: e.Th,
				resizeQuality: "high"
			});
			if (this.gpu !== e) return r.close();
			e.s.device.queue.copyExternalImageToTexture({ source: r }, {
				texture: e.tex,
				origin: [
					0,
					0,
					n
				]
			}, [e.Tw, e.Th]), r.close(), this.mips(e, n), e.charge[n] = !0, this.sale = !0, this.reveiller();
		} catch (e) {
			console.warn("[presse:ruban] image illisible", t.currentSrc || t.src, e);
		}
	}
	mips(e, t) {
		let n = e.s.device, r = n.createCommandEncoder();
		for (let i = 1; i < e.levels; i++) {
			let a = n.createBindGroup({
				layout: e.s.mipPipe.getBindGroupLayout(0),
				entries: [{
					binding: 0,
					resource: e.s.samp
				}, {
					binding: 1,
					resource: e.tex.createView({
						dimension: "2d",
						baseArrayLayer: t,
						arrayLayerCount: 1,
						baseMipLevel: i - 1,
						mipLevelCount: 1
					})
				}]
			}), o = r.beginRenderPass({ colorAttachments: [{
				view: e.tex.createView({
					dimension: "2d",
					baseArrayLayer: t,
					arrayLayerCount: 1,
					baseMipLevel: i,
					mipLevelCount: 1
				}),
				loadOp: "clear",
				storeOp: "store",
				clearValue: [
					0,
					0,
					0,
					0
				]
			}] });
			o.setPipeline(e.s.mipPipe), o.setBindGroup(0, a), o.draw(3), o.end();
		}
		n.queue.submit([r.finish()]);
	}
	debrancher() {
		let e = this.gpu;
		if (!e) return;
		this.gpu = null;
		try {
			e.ctx?.unconfigure();
		} catch {}
		e.tex.destroy(), e.ubuf.destroy(), this.canvas?.remove(), this.canvas = null, this.drag = null, this.el.classList.remove("ruban-gpu", "ruban-tenu"), this.el.classList.add("ruban-repli");
		let t = this.courantIndex();
		requestAnimationFrame(() => this.imgs[t]?.scrollIntoView({
			block: "nearest",
			inline: "center"
		}));
	}
	reveiller() {
		!this.raf && !this.fin && (this.last = performance.now(), this.raf = i(this.frame));
	}
	frame = (e) => {
		if (this.raf = null, !this.gpu) return;
		let t = ee();
		(this.aMesurer || Math.abs(t - this.dpr) > .001) && this.mesurer();
		let n = J ? 0 : Math.min(.05, Math.max(0, (e - this.last) / 1e3));
		this.last = e;
		let r = this.pas(n);
		this.rendre(), (r || J) && this.visible && !document.hidden && !this.raf && !this.fin && (this.raf = i(this.frame, r || "plein"));
	};
	pas(e) {
		if (this.temps += e, this.fig === "roue") return this.pasRoue(e);
		if (this.mode === "ressort") {
			let t = this.ressort.pas(e);
			this.s = this.ressort.x, t || (this.mode = "libre", this.v = 0);
		} else this.mode === "libre" && ([this.s, this.v] = E(this.s, this.v, e), this.autoActif() && (this.s += this.auto * (this.W / Math.max(1, this.h)) * e));
		e > 0 && (this.vs = D(this.vs, (this.s - this.sPrev) / e, e), Math.abs(this.vs) < .001 && this.s === this.sPrev && (this.vs = 0)), this.sPrev = this.s;
		let t = this.reduit ? 0 : x(this.vs);
		this.e = O(this.e, t, e), this.e < .001 && t === 0 && (this.e = 0), this.fig === "torsade" && !this.reduit && (this.phi = T(this.phi, this.vs, A("torsade", this.e, this.temps, this.repos, !1).kappa, e));
		let n = this.disp.total;
		n > 0 && (this.s < 0 || this.s >= n) && this.decaler(-Math.floor(this.s / n) * n);
		let r = !1;
		if (this.fig === "lentille") {
			if (this.lensSuit) r = this.lensRessort.pas(e), this.lensX = this.lensRessort.x;
			else {
				let e = this.h * .62, t = Math.max(1, this.W / this.h * .8), n = h(this.s / t + .5, 1);
				this.lensX = -e + n * (this.W + 2 * e);
			}
		}
		this.sale = !0;
		let i = this.fig === "torsade" && !this.reduit && this.repos > 0;
		return this.autoActif() && this.mode === "libre" && !r ? "fluide" : this.mode !== "libre" || this.v !== 0 || this.vs !== 0 || this.e > 0 || r ? "plein" : i && "lent";
	}
	pasRoue(e) {
		let t = this.pos.pas(e), n = this.fondu.pas(e);
		t && this.majCourant();
		let r = this.pos.x;
		return this.vs = e > 0 ? D(this.vs, (r - this.sPrev) / e, e) : this.vs, !t && Math.abs(this.vs) < .001 && (this.vs = 0), this.sPrev = r, this.sale = !0, (t || n || !!this.drag || this.vs !== 0) && "plein";
	}
	rendre() {
		let e = this.gpu;
		if (e && this.sale && e.ctx) {
			this.sale = !1, this.remplir();
			try {
				this.dessinerDans(e.ctx.getCurrentTexture().createView(), e.format);
			} catch (e) {
				console.warn("[presse:ruban] dessin", e);
			}
		}
	}
	remplir() {
		let e = this.gpu, t = e.data, n = this.dpr, r = this.fig, i = Math.min(this.imgs.length, 30), a = A(r, this.e, this.temps, this.repos, this.reduit), o = Math.max(1, this.h);
		t.fill(0), t[0] = Math.max(1, Math.round(this.W * n)), t[1] = Math.max(1, Math.round(this.H * n)), t[2] = ae[r], t[3] = i, t[4] = o * n;
		let s = this.W / o + .5;
		r === "torsade" ? s = this.W / o / .78 + .6 : r === "accordeon" ? s = this.W / (o * a.sW) + .5 : r === "barillet" && (s = this.H / o + .5), t[5] = s, t[6] = this.s, t[7] = Math.max(.001, this.disp.total), r === "torsade" ? t.set([
			a.amp,
			a.kappa,
			this.phi,
			k
		], 8) : r === "accordeon" ? t.set([
			a.sW,
			a.sH,
			a.bombe,
			0
		], 8) : r === "barillet" && t.set([
			a.beta,
			0,
			0,
			0
		], 8);
		let c = o * .62;
		t.set([
			this.lensX * n,
			this.H / 2 * n,
			c * n,
			this.reduit ? 0 : .5 + .12 * this.e
		], 12), t.set([
			this.disp.joint,
			this.rayon / o,
			this.focusIdx,
			.62
		], 16), t.set([
			this.accent[0],
			this.accent[1],
			this.accent[2],
			n
		], 20);
		let [l, u] = H[r];
		if (t.set([
			l,
			u,
			r === "lentille" ? .35 : 2 / o,
			+(r === "barillet")
		], 24), r === "roue") {
			let e = M(this.W, this.H);
			t.set([
				this.pos.x,
				this.courant,
				this.precedent,
				this.reduit ? 1 : Math.min(1, Math.max(0, this.fondu.x))
			], 28), t.set([
				e.th * n,
				e.Rw * n,
				e.dphi,
				e.colX * n
			], 32), t.set(e.boite.map((e) => e * n), 36);
		}
		for (let n = 0; n < i; n++) {
			let r = 40 + n * 4;
			t[r] = this.disp.debuts[n] ?? 0, t[r + 1] = this.disp.longueurs[n] ?? 1, t[r + 2] = this.aspects[n] ?? 1, t[r + 3] = +!!e.charge[n];
		}
	}
	dessinerDans(e, t) {
		let n = this.gpu, r = n.s.device;
		r.queue.writeBuffer(n.ubuf, 0, n.data);
		let i = r.createCommandEncoder(), a = i.beginRenderPass({ colorAttachments: [{
			view: e,
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		a.setPipeline(function(e, t) {
			let n = e.pipes.get(t);
			return n || (n = e.device.createRenderPipeline({
				label: `presse-ruban-${t}`,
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
				primitive: {
					topology: "triangle-list",
					cullMode: "none",
					frontFace: "cw"
				}
			}), e.pipes.set(t, n)), n;
		}(n.s, t)), a.setBindGroup(0, n.bind);
		let o = Math.min(this.imgs.length, 30);
		if (o) {
			if (this.fig === "roue") a.draw(6, o + 2);
			else {
				let [e, t] = H[this.fig];
				a.draw(6 * e * t, 1);
			}
		}
		a.end(), r.queue.submit([i.finish()]);
	}
	detruire() {
		this.fin = !0, this.raf?.(), this.raf = null, this.debrancher(), this.mo.disconnect(), this.ro?.disconnect(), X?.unobserve(this.el), this.mq?.removeEventListener?.("change", this.onReduit);
		let e = this.el;
		e.removeEventListener("pointerdown", this.onDown), e.removeEventListener("pointermove", this.onMove), e.removeEventListener("pointerup", this.onUp), e.removeEventListener("pointercancel", this.onUp), e.removeEventListener("pointerenter", this.onEnter), e.removeEventListener("pointerleave", this.onLeave), e.removeEventListener("wheel", this.onWheel), e.removeEventListener("keydown", this.onKey), e.removeEventListener("focusin", this.onFocusIn), e.removeEventListener("focusout", this.onFocusOut), e.removeEventListener("click", this.onClickRepli), e.removeEventListener("dragstart", this.onDragStart), e.classList.remove("ruban-repli", "ruban-gpu", "ruban-vertical"), q.delete(e);
	}
	api() {
		return {
			aller: (e) => this.aller(e),
			vitesse: () => this.vs,
			detruire: () => this.detruire()
		};
	}
};
function r(e) {
	if (J = e, !e) for (let e of q.values()) e.reveiller();
}
function ce(e) {
	for (let t of q.values()) {
		t.aMesurer && t.mesurer();
		for (let n = 0; n < e - 1e-6; n += 1e3 / 60) t.pas(Math.min(1e3 / 60, e - n) / 1e3);
		t.sale = !0, t.rendre();
	}
}
function le(e, t) {
	let n = q.get(e);
	n && (n.fig === "roue" ? n.pos.lacher(t, Math.round(n.pos.x + t * .5)) : (n.mode = "libre", n.v = t), n.reveiller());
}
function ue(e, t) {
	let n = q.get(e);
	n && (t.s !== void 0 && (n.decalerVers(t.s), n.vs = 0), t.temps !== void 0 && (n.temps = t.temps), t.vitesse !== void 0 && (n.vs = t.vitesse, n.e = n.reduit ? 0 : x(t.vitesse)), t.lentille !== void 0 && (n.lensSuit = t.lentille !== null, t.lentille !== null && (n.lensRessort.pose(t.lentille), n.lensX = t.lentille)), n.sale = !0, n.reveiller());
}
async function de(e) {
	for (let t = 0; t < 200; t++) {
		let t = q.get(e);
		if (t?.gpu) return t.gpu.pret;
		await new Promise((e) => setTimeout(e, 25));
	}
}
async function et(e, t) {
	let n = q.get(e), r = n?.gpu;
	if (!n || !r) return null;
	n.aMesurer && n.mesurer(), n.remplir();
	let i = r.data[0], a = r.data[1], o = r.s.device, s = o.createTexture({
		size: [i, a],
		format: "rgba8unorm",
		usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
	});
	n.dessinerDans(s.createView(), "rgba8unorm");
	let c = await U(o, s, i, a, t);
	if (V() && n.canvas) {
		let e = new Image();
		e.src = t ? await U(o, s, i, a) : c, await e.decode();
		let r = n.canvas.getContext("2d");
		r?.clearRect(0, 0, i, a), r?.drawImage(e, 0, 0);
	}
	return s.destroy(), c;
}
async function tt() {
	let e = await w(), t = [];
	for (let n of [R, z]) {
		let r = await e.createShaderModule({ code: n }).getCompilationInfo();
		for (let e of r.messages) t.push(`${e.type} ${e.lineNum}:${e.linePos} ${e.message}`);
	}
	return t;
}
function Z(e) {
	let t = q.get(e);
	return t || ($(), t = new oe(e), q.set(e, t)), t.api();
}
var Q = !1;
function $() {
	if (!(Q || typeof document > "u")) {
		if (Q = !0, typeof IntersectionObserver == "function") {
			X = new IntersectionObserver((e) => {
				for (let t of e) {
					let e = q.get(t.target);
					e && (e.visible = t.isIntersecting, e.visible && (e.sale = !0, e.reveiller()));
				}
			}, { rootMargin: "120px" });
			for (let e of q.keys()) X.observe(e);
		}
		document.addEventListener("visibilitychange", () => {
			if (!document.hidden) for (let e of q.values()) e.sale = !0, e.reveiller();
		}), m(() => {
			Y++;
			for (let e of q.values()) e.debrancher();
			if (Y >= 3) return console.warn("[presse:ruban] pertes d'appareil répétées : repli CSS");
			setTimeout(() => {
				for (let e of q.values()) e.brancher();
			}, 300);
		});
	}
}
var nt = !1;
function rt(e = document) {
	if (typeof document > "u") return;
	$();
	let t = (e) => void Z(e);
	e instanceof HTMLElement && e.matches("[data-ruban]") && t(e), e.querySelectorAll("[data-ruban]").forEach(t), e === document && !nt && (nt = !0, new MutationObserver((e) => {
		for (let n of e) {
			for (let e of n.addedNodes) e instanceof HTMLElement && (e.matches("[data-ruban]") ? t(e) : e.querySelectorAll("[data-ruban]").forEach(t));
			for (let e of n.removedNodes) if (e instanceof HTMLElement) for (let [t, n] of q) !t.isConnected && (e === t || e.contains(t)) && n.detruire();
		}
	}).observe(document.body, {
		childList: !0,
		subtree: !0
	}));
}
export { S as AMP_MAX, d as FIGURES, e as MAX_IMAGES, k as PERSP, O as approcher, T as avancerPhase, ce as avancerRuban, h as boucler, et as capturerRuban, y as cibleProche, tt as compilerRuban, g as disposer, N as ecartRoue, j as ecranVersBande, p as estVerticale, r as figerRuban, f as figureDe, F as grandeRoue, _ as indexEnB, v as indexProche, te as indexSous, I as indexSousRoue, E as inertie, rt as initRuban, x as intensite, le as lancerRuban, D as lisserVitesse, V as modeBanc, A as parametres, ue as poserRuban, n as projeter, M as roueGeo, Z as ruban, de as rubanPret, t as theta, C as torsadeDe, b as torsion, P as vignetteRoue };
