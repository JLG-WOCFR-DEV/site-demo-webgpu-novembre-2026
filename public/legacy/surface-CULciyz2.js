import { t as d } from "./decoder-BROE5j8B.js";
import { n as ri } from "./prechauffe-webgl-B8UJfsYm.js";
// src/vendor/liquid-glass-web/core/motion.ts
var ai = {
	snappy: {
		response: .36,
		bounce: .14,
		elasticity: 1
	},
	smooth: {
		response: .44,
		bounce: 0,
		elasticity: .6
	},
	bouncy: {
		response: .42,
		bounce: .28,
		elasticity: 1.35
	}
}, oi = (e) => Number.isFinite(e) ? Math.min(1, Math.max(0, e)) : 0;
function i(e, t = 0) {
	let n = Number.isFinite(e) ? e : .36, r = Number.isFinite(t) ? t : 0, i = Math.max(.08, Math.min(1.5, n)), a = Math.max(-.35, Math.min(.45, r)), o = 2 * Math.PI / i, s = a >= 0 ? 1 - a : 1 / (1 + a), c = o * o, l = 2 * s * o;
	return {
		type: "spring",
		stiffness: Number(c.toFixed(2)),
		damping: Number(l.toFixed(2)),
		mass: 1
	};
}
i(.22, 0), i(.36, 0), i(.42, .14), i(.34, .18), i(.38, .08), i(.48, .1);
var a = {
	rubberbandCoeff: .36,
	tabRubberbandDim: 10,
	controlRubberbandDim: 10,
	flickDeceleration: .985,
	maxReleaseVelocity: 1800,
	pressOpticalGain: 1.12,
	sminMergeRadiusPx: 22
};
function o(e, t, n = !0) {
	let r = Math.sqrt(Math.max(1, e) * Math.max(1, t)), i = function(e, t, n) {
		if (!Number.isFinite(e) || !Number.isFinite(t) || !Number.isFinite(n)) return 0;
		let r = oi(n - e);
		return r * r * (3 - 2 * r);
	}(0, 1, oi((r - 28) / 152));
	return {
		pressScale: Number((.945 + i * (.988 - .945)).toFixed(4)),
		maxVelocityStretch: Number((.085 - i * .07).toFixed(4)),
		crossAxisRatio: .48,
		pressOpticalGain: n ? a.pressOpticalGain : 1,
		touchGlowRadius: Number(Math.max(34, Math.min(92, r * 1.15)).toFixed(1))
	};
}
var s = (e, t, n, r) => Number.isFinite(e) ? Math.min(n, Math.max(t, e)) : r, c = 64, l = /* @__PURE__ */ new Map();
function u(e, t) {
	if (!e && t) return t;
	let n = e?.preset ?? t?.preset ?? "snappy", r = n === "snappy" || n === "smooth" || n === "bouncy" ? n : "snappy", a = e?.preset !== void 0 && e.preset !== t?.preset ? ai[r] : t ?? ai[r], o = s(e?.response ?? a.response, .2, .7, a.response), u = s(e?.bounce ?? a.bounce, 0, .45, a.bounce), d = s(e?.elasticity ?? a.elasticity, 0, 1.5, a.elasticity);
	if (t && t.preset === r && t.response === o && t.bounce === u && t.elasticity === d) return t;
	let f = `${r}|${o}|${u}|${d}`, p = l.get(f);
	if (p) return p;
	let m = o / ai.snappy.response, h = {
		preset: r,
		response: o,
		bounce: u,
		elasticity: d,
		springs: {
			micro: i(.22 * m, 0),
			snappy: i(o, 0),
			interactive: i(.42 * m, u),
			loupeLift: i(.34 * m, Math.min(.45, .18 / .14 * u)),
			loupeSettle: i(.38 * m, Math.min(.45, .08 / .14 * u)),
			morph: i(.48 * m, Math.min(.45, .1 / .14 * u))
		}
	};
	if (l.size >= c) {
		let e = l.keys().next().value;
		e !== void 0 && l.delete(e);
	}
	return l.set(f, h), h;
}
var e = u(), 
// src/vendor/liquid-glass-web/core/overlay.ts
f = [
	"top",
	"bottom",
	"left",
	"right",
	"tl",
	"tr",
	"bl",
	"br"
];
function p(e, t = 1, n = 0) {
	let { size: r, slice: i, radius: a } = e, o = a / i, s = function(e) {
		return "alpha" in e ? (t, n) => {
			let r = e.alpha[n * e.size + t];
			return {
				r,
				g: r,
				b: r
			};
		} : (t, n) => {
			let r = (n * e.size + t) * 3;
			return {
				r: e.rgb[r],
				g: e.rgb[r + 1],
				b: e.rgb[r + 2]
			};
		};
	}(e), c = !("alpha" in e), l = (e, t) => Math.max(Math.abs(e.r - t.r), Math.abs(e.g - t.g), Math.abs(e.b - t.b)), u = Math.max(0, Math.min(i, Math.floor((a - t) / o + 1e-9))), d = s(i, i), f = 0;
	for (let e = u; e < i; e++) f = Math.max(f, l(s(e, i), d), l(s(r - 1 - e, i), d));
	let p = Math.ceil(n / o - 1e-9) + 1, m = function(e) {
		return "alpha" in e ? (t, n, r, i) => {
			let a = e.alpha[n * e.size + t];
			r[i] = a, r[i + 1] = a, r[i + 2] = a;
		} : (t, n, r, i) => {
			let a = (n * e.size + t) * 3;
			r[i] = e.rgb[a], r[i + 1] = e.rgb[a + 1], r[i + 2] = e.rgb[a + 2];
		};
	}(e), h = (e, t, n, r, i) => function(e, t, n, r, i, a, o) {
		let { top: s = 0, right: c = 0, bottom: l = 0, left: u = 0 } = a, d = u + r + c, f = s + i + l, p = new Uint8ClampedArray(d * f * 4);
		for (let a = 0; a < f; a++) for (let c = 0; c < d; c++) {
			let l = c - u, f = a - s, m = (a * d + c) * 4;
			(o || l >= 0 && l < r && f >= 0 && f < i) && e(t + Math.min(r - 1, Math.max(0, l)), n + Math.min(i - 1, Math.max(0, f)), p, m), p[m + 3] = 255;
		}
		return {
			width: d,
			height: f,
			data: p
		};
	}(m, e, t, n, r, i, c);
	return {
		radius: a,
		band: u * o,
		face: d,
		cut: f,
		inset: n,
		pad: p * o,
		tiles: {
			top: h(i, 0, 1, i, { top: p }),
			bottom: h(i, i + 1, 1, i, { bottom: p }),
			left: u > 0 ? h(0, i, u, 1, { left: p }) : null,
			right: u > 0 ? h(r - u, i, u, 1, { right: p }) : null,
			tl: h(0, 0, i, i, {
				top: p,
				left: p
			}),
			tr: h(i + 1, 0, i, i, {
				top: p,
				right: p
			}),
			bl: h(0, i + 1, i, i, {
				bottom: p,
				left: p
			}),
			br: h(i + 1, i + 1, i, i, {
				bottom: p,
				right: p
			})
		}
	};
}
var m = (e) => String(+e.toFixed(4)), h = "x=\"-50%\" y=\"-50%\" width=\"200%\" height=\"200%\"";
function g(e, { radius: t, band: n, inset: r, pad: i }) {
	let a = m(t + i), o = m(n + i), s = m(r - i), c = m(t + r), l = m(n + r);
	switch (e) {
		case "top": return `x="-50%" y="${s}" width="200%" height="${a}"`;
		case "bottom": return `x="-50%" y="100%" width="200%" height="${a}" transform="translate(0 -${c})"`;
		case "left": return `x="${s}" y="-50%" width="${o}" height="200%"`;
		case "right": return `x="100%" y="-50%" width="${o}" height="200%" transform="translate(-${l} 0)"`;
		case "tl": return `x="${s}" y="${s}" width="${a}" height="${a}"`;
		case "tr": return `x="100%" y="${s}" width="${a}" height="${a}" transform="translate(-${c} 0)"`;
		case "bl": return `x="${s}" y="100%" width="${a}" height="${a}" transform="translate(0 -${c})"`;
		case "br": return `x="100%" y="100%" width="${a}" height="${a}" transform="translate(-${c} -${c})"`;
	}
}
function _(e, t, n = !1) {
	let { r, g: i, b: a } = e.face, o = `<rect ${h} fill="rgb(${r},${i},${a})"/>${f.filter((n) => t[n] && (e.band > 0 || n !== "left" && n !== "right")).map((n) => `<image preserveAspectRatio="none" ${g(n, e)} href="${t[n]}"/>`).join("")}`;
	return `<svg xmlns="http://www.w3.org/2000/svg">${n ? `<mask id="f" maskUnits="userSpaceOnUse" ${h}>${o}</mask><rect ${h} mask="url(#f)"/>` : o}</svg>`;
}
// src/vendor/liquid-glass-web/core/sdf.ts
function v(e, t, n, r, i) {
	let a = Math.min(i, n, r), o = Math.abs(e) - (n - a), s = Math.abs(t) - (r - a), c = e < 0 ? -1 : 1, l = t < 0 ? -1 : 1;
	if (o > 0 && s > 0) {
		let e = Math.hypot(o, s);
		return {
			distance: e - a,
			nx: c * o / e,
			ny: l * s / e
		};
	}
	return o > s ? {
		distance: o - a,
		nx: c,
		ny: 0
	} : {
		distance: s - a,
		nx: 0,
		ny: l
	};
}
// src/vendor/liquid-glass-web/core/optics.ts
var y = [
	{
		id: "r",
		offset: -1,
		r: .5,
		g: 0,
		b: 0
	},
	{
		id: "y",
		offset: -.45,
		r: .5,
		g: .33,
		b: 0
	},
	{
		id: "g",
		offset: 0,
		r: 0,
		g: .34,
		b: 0
	},
	{
		id: "c",
		offset: .5,
		r: 0,
		g: .33,
		b: .5
	},
	{
		id: "b",
		offset: 1.1,
		r: 0,
		g: 0,
		b: .5
	}
], b = .14, x = .55, S = 1e-4, C = 1200, w = .2, T = .55, E = (e) => Math.min(1, Math.max(0, e));
function D(e) {
	return ((e - 1) / (e + 1)) ** 2;
}
function O(e, t) {
	let n = D(t);
	return n + (1 - n) * (1 - E(e)) ** 5;
}
function k(e, t) {
	return -Math.log(1 - Math.min(E(e), .999)) / Math.max(.001, t);
}
function A(e, t) {
	let n = E(t);
	if (e === "circle") return Math.sqrt(1 - (1 - n) ** 2);
	if (e === "squircle") return (1 - (1 - n) ** 4) ** .25;
	let r = n * n * (3 - 2 * n);
	return (1 - (1 - (.44999999999999996 * n + x * r)) ** 4) ** .25;
}
function ee(e, t) {
	return e.thickness * A(e.profile, t / e.bezel);
}
function j(e, t) {
	let n = E(t / e.bezel), r = Math.min(1, n + S), i = Math.max(0, n - S), a = (A(e.profile, r) - A(e.profile, i)) / (r - i);
	return e.thickness / e.bezel * a;
}
function M(e, t) {
	if (t <= 0 || t >= e.bezel) return 0;
	let n = Math.atan(j(e, t)), r = Math.asin(Math.sin(n) / e.ior);
	return ee(e, t) * Math.tan(n - r);
}
function N(e) {
	let t = e.bezel / C, n = /* @__PURE__ */ new Float64Array(1201);
	for (let r = 0; r <= C; r++) n[r] = M(e, r * t);
	let r = Math.max(1, e.maxMultiplier ?? 1), i = 1e400;
	for (let e = 1; e <= C; e++) i = Math.min(i, 1 + r * (n[e] - n[e - 1]) / t);
	let a = Math.max(w, Math.min(T, e.minJacobian)), o = i < a, s = /* @__PURE__ */ new Float64Array(1201);
	if (o) {
		let e = (1 - a) / r * t;
		s[C] = n[C];
		for (let t = 1199; t >= 0; t--) s[t] = Math.min(n[t], s[t + 1] + e);
	} else s.set(n);
	let c = 0, l = 1e400;
	for (let e = 0; e <= C; e++) s[e] > c && (c = s[e]), e > 0 && (l = Math.min(l, 1 + r * (s[e] - s[e - 1]) / t));
	return {
		raw: n,
		clamped: s,
		folded: o,
		rawMinJacobian: i,
		clampedMinJacobian: l,
		dMax: c
	};
}
function P(e, t, n) {
	if (n <= 0 || n >= t) return 0;
	let r = n / t * C, i = Math.min(1199, Math.floor(r)), a = r - i;
	return e[i] * (1 - a) + e[i + 1] * a;
}
function F(e) {
	return 128 + Math.round(127 * Math.max(-1, Math.min(1, e)));
}
var te = (e) => Math.min(3, Math.max(1, e || 1)), I = (e) => Math.min(2, Math.max(1, e || 1));
function L(e, t) {
	return {
		width: e,
		height: t,
		data: new Uint8ClampedArray(e * t * 4)
	};
}
function R(e, t, n, r) {
	e.data[t] = F(n), e.data[t + 1] = F(r), e.data[t + 2] = 128, e.data[t + 3] = 255;
}
function z(e, t, n) {
	let r = L(e.width, e.height);
	for (let i = 0; i < e.height; i++) for (let a = 0; a < e.width; a++) {
		let o = t ? e.width - 1 - a : a, s = ((n ? e.height - 1 - i : i) * e.width + o) * 4, c = (i * e.width + a) * 4;
		r.data[c] = t ? 256 - e.data[s] : e.data[s], r.data[c + 1] = n ? 256 - e.data[s + 1] : e.data[s + 1], r.data[c + 2] = e.data[s + 2], r.data[c + 3] = e.data[s + 3];
	}
	return r;
}
var ne = 2, re = [
	"neutral",
	"top",
	"bottom",
	"left",
	"right",
	"tl",
	"tr",
	"bl",
	"br"
], ie = 1e-6, ae = (e) => Math.round(255 * E(e));
function B(e, t, n, r = !1) {
	let i = Math.max(1, Math.round(e * t)), a = e / i, o = 2 * i + 1, s = 2 * e + 2, c = (t) => t < i ? (t + .5) * a : t === i ? e + 1 : e + 2 + (t - i - 1 + .5) * a;
	for (let t = 0; t < o; t++) for (let i = 0; i < o; i++) {
		let { distance: l, nx: u, ny: d } = v(c(i) - s / 2, c(t) - s / 2, s / 2, s / 2, e), f = E(.5 - l / a);
		f <= 0 && !r || n(t * o + i, {
			s: -l,
			nx: u,
			ny: d,
			coverage: f,
			pixel: a
		});
	}
	return {
		size: o,
		slice: i
	};
}
var oe = 1 / 256, V = 32, se = 4, ce = 2, le = .001, ue = .7, de = .4;
function et(e, t) {
	if (e <= 0 || t.length === 0) return 0;
	let n = t.reduce((e, t) => e + t, 0) / t.length;
	if (n <= 0) return 0;
	let r = e / n;
	if (r * Math.max(...t) <= 1) return r;
	let i = Math.max(1e-9, Math.min(...t));
	if (e >= 1) return 1 / i;
	let a = r, o = 1 / i;
	for (let n = 0; n < 32; n++) {
		let n = .5 * (a + o), r = 0;
		for (let e of t) r += Math.min(1, n * e);
		r / t.length < e ? a = n : o = n;
	}
	return .5 * (a + o);
}
function tt(e, t, n) {
	let r = t.angleDeg * Math.PI / 180, i = Math.cos(r), a = Math.sin(r), o = Math.hypot(i, a, t.lift), s = i / o, c = a / o, l = t.lift / o, u = t.lift * ue, d = Math.hypot(-i, -a, u), f = -i / d, p = -a / d, m = u / d, h = D(e.ior), g = Math.ceil(e.bezel / oe) + 1, _ = new Float64Array(g + 1), v = new Float64Array(g + 1), y = new Float64Array(g + 1).fill(1);
	for (let t = 0; t < g; t++) {
		let n = j(e, Math.max(t * oe, le)), r = 1 / Math.sqrt(n * n + 1);
		_[t] = (O(r, e.ior) - h) / (1 - h), v[t] = n * r, y[t] = r;
	}
	let b = t.exponent + de, x = (n, r, i, a) => {
		let o = Math.max(0, n), u = Math.min(e.bezel, r);
		if (u <= o) return {
			highlight: 0,
			shade: 0
		};
		let d = i * s + a * c, h = i * f + a * p, x = o < ce ? V : se, S = 0, C = 0;
		for (let e = 0; e < x; e++) {
			let n = (o + (u - o) * (e + .5) / x) / oe, r = Math.min(g - 1, Math.floor(n)), i = n - r, a = _[r] + (_[r + 1] - _[r]) * i, s = v[r] + (v[r + 1] - v[r]) * i, c = y[r] + (y[r + 1] - y[r]) * i, f = Math.max(0, s * d + c * l), p = Math.max(0, s * h + c * m), w = f ** t.exponent, T = t.backBounce * p ** b;
			S += a * Math.min(1, w + T), C += a * Math.max(0, 1 - f - T);
		}
		let w = (u - o) / (r - n) / x;
		return {
			highlight: S * w,
			shade: C * w
		};
	}, S = Math.hypot(s, c), C = S > 1e-9 ? s / S : 0, w = S > 1e-9 ? c / S : -1, T = Math.max(1, Math.round(1 / n)), E = [], k = [];
	for (let e = 0; e < T; e++) E.push(x(e * n, (e + 1) * n, C, w).highlight), k.push(x(e * n, (e + 1) * n, -C, -w).shade);
	return {
		box: x,
		highlightGain: et(t.highlight.a, E),
		shadeGain: et(t.shade.a, k)
	};
}
function nt(e, t, n, r = 1) {
	let i = t.bezel <= e ? t : {
		...t,
		bezel: e
	}, a = Math.max(1, Math.round(e * r)), o = tt(i, n, e / a), s = 2 * a + 1, c = new Uint8ClampedArray(s * s), l = new Uint8ClampedArray(s * s * 3), u = (e, t, n, r) => {
		if (e - r / 2 >= i.bezel) return {
			hA: 0,
			sA: 0
		};
		let a = o.box(e - r / 2, e + r / 2, t, n);
		return {
			hA: Math.min(1, o.highlightGain * a.highlight),
			sA: Math.min(1, o.shadeGain * a.shade)
		};
	};
	return B(e, r, (e, t) => {
		let { hA: r, sA: i } = u(t.s, t.nx, t.ny, t.pixel);
		c[e] = ae(t.coverage * (r + i * (1 - r))), r + i * (1 - r) <= 0 && t.s < t.pixel / 2 && ({hA: r, sA: i} = u(t.pixel / 2, t.nx, t.ny, t.pixel));
		let a = r, o = i * (1 - r), s = (e, t) => a + o > 0 ? Math.round((e * a + t * o) / (a + o)) : e;
		l[e * 3] = s(n.highlight.r, n.shade.r), l[e * 3 + 1] = s(n.highlight.g, n.shade.g), l[e * 3 + 2] = s(n.highlight.b, n.shade.b);
	}, !0), {
		alpha: {
			size: s,
			slice: a,
			radius: e,
			dpr: r,
			alpha: c
		},
		color: {
			size: s,
			slice: a,
			radius: e,
			dpr: r,
			rgb: l
		}
	};
}
function rt(e, t, n, r, i = 1, a = 0) {
	let o = t.bezel <= e ? t : {
		...t,
		bezel: e
	}, s = Math.max(1, Math.round(e * i)), c = 2 * s + 1, l = new Uint8ClampedArray(c * c), u = k(n, o.thickness);
	return B(e, i, (e, t) => {
		let i = Math.min(Math.max(t.s, 0) + a, o.bezel), s = ee(o, i), c = Math.max(Math.min(r, n), 1 - Math.exp(-u * s));
		l[e] = ae(t.coverage * c);
	}), {
		size: c,
		slice: s,
		radius: e,
		dpr: i,
		alpha: l
	};
}
function it(e, t, n, r) {
	let i = p(e, 1, t), a = {};
	for (let e of f) {
		let t = i.tiles[e];
		if (!t) continue;
		let n = r(t);
		if (!n) return null;
		a[e] = n;
	}
	return function(e) {
		return `data:image/svg+xml,${encodeURIComponent(e)}`;
	}(_(i, a, n));
}
// src/vendor/liquid-glass-web/core/cssColor.ts
var H = (e, [t, n, r]) => [
	e[0][0] * t + e[0][1] * n + e[0][2] * r,
	e[1][0] * t + e[1][1] * n + e[1][2] * r,
	e[2][0] * t + e[2][1] * n + e[2][2] * r
], at = [
	[
		3.2409699419045226,
		-1.537383177570094,
		-.4986107602930034
	],
	[
		-.9692436362808796,
		1.8759675015077202,
		.04155505740717559
	],
	[
		.05563007969699366,
		-.20397695888897652,
		1.0569715142428786
	]
], ot = [
	[
		.4865709486482162,
		.26566769316909306,
		.1982172852343625
	],
	[
		.2289745640697488,
		.6917385218365064,
		.079286914093745
	],
	[
		0,
		.04511338185890264,
		1.043944368900976
	]
], st = [
	[
		.5766690429101305,
		.1855582379065463,
		.1882286462349947
	],
	[
		.29734497525053605,
		.6273635662554661,
		.07529145849399788
	],
	[
		.02703136138641234,
		.07068885253582723,
		.9913375368376388
	]
], ct = [
	[
		.7977666449006423,
		.13518129740053308,
		.0313477341283922
	],
	[
		.2880748288194013,
		.711835234241873,
		8993693872564e-17
	],
	[
		0,
		0,
		.8251046025104602
	]
], lt = [
	[
		.6369580483012914,
		.14461690358620832,
		.1688809751641721
	],
	[
		.2627002120112671,
		.6779980715188708,
		.05930171646986196
	],
	[
		0,
		.028072693049087428,
		1.060985057710791
	]
], ut = [
	[
		.955473421488075,
		-.02309845494876471,
		.06325924320057072
	],
	[
		-.0283697093338637,
		1.0099953980813041,
		.021041441191917323
	],
	[
		.012314014864481998,
		-.020507649298898964,
		1.330365926242124
	]
], dt = [
	.3457 / .3585,
	1,
	.2958 / .3585
], en = (e, t) => Math.sign(e) * t(Math.abs(e)), U = (e) => en(e, (e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4), tn = (e) => en(e, (e) => e <= .0031308 ? e * 12.92 : 1.055 * e ** (1 / 2.4) - .055), nn = (e) => en(e, (e) => e ** (563 / 256)), rn = (e) => en(e, (e) => e <= .03125 ? e / 16 : e ** 1.8), an = 1.09929682680944, on = .018053968510807, sn = (e) => en(e, (e) => e < on * 4.5 ? e / 4.5 : ((e + an - 1) / an) ** (1 / .45));
function cn([e, t, n]) {
	let r = (e + .3963377774 * t + .2158037573 * n) ** 3, i = (e - .1055613458 * t - .0638541728 * n) ** 3, a = (e - .0894841775 * t - 1.291485548 * n) ** 3;
	return [
		4.0767416621 * r - 3.3077115913 * i + .2309699292 * a,
		-1.2684380046 * r + 2.6097574011 * i - .3413193965 * a,
		-.0041960863 * r - .7034186147 * i + 1.707614701 * a
	];
}
function ln([e, t, n]) {
	let r = Math.cbrt(.4122214708 * e + .5363325363 * t + .0514459929 * n), i = Math.cbrt(.2119034982 * e + .6806995451 * t + .1073969566 * n), a = Math.cbrt(.0883024619 * e + .2817188376 * t + .6299787005 * n);
	return [
		.2104542553 * r + .793617785 * i - .0040720468 * a,
		1.9779984951 * r - 2.428592205 * i + .4505937099 * a,
		.0259040371 * r + .7827717662 * i - .808675766 * a
	];
}
function un([e, t, n]) {
	let r = 24389 / 27, i = 216 / 24389, a = (e + 16) / 116, o = t / 500 + a, s = a - n / 200, c = o ** 3 > i ? o ** 3 : (116 * o - 16) / r, l = e > r * i ? ((e + 16) / 116) ** 3 : e / r, u = s ** 3 > i ? s ** 3 : (116 * s - 16) / r;
	return [
		c * dt[0],
		l * dt[1],
		u * dt[2]
	];
}
var dn = (e, t, n) => {
	let r = n * Math.PI / 180;
	return [
		e,
		t * Math.cos(r),
		t * Math.sin(r)
	];
}, er = ([e, t, n]) => {
	let r = (Math.atan2(n, t) * 180 / Math.PI + 360) % 360;
	return [
		e,
		Math.hypot(t, n),
		r
	];
};
function tr(e, t, n) {
	e = (e % 360 + 360) % 360;
	let r = (r) => {
		let i = (r + e / 30) % 12;
		return n - t * Math.min(n, 1 - n) * Math.max(-1, Math.min(i - 3, 9 - i, 1));
	};
	return [
		r(0),
		r(8),
		r(4)
	];
}
function nr(e, t, n) {
	if (t + n >= 1) {
		let e = t / (t + n);
		return [
			e,
			e,
			e
		];
	}
	return tr(e, 1, .5).map((e) => e * (1 - t - n) + t);
}
var rr = (e) => e >= -1e-4 && e <= 1.0001, ir = (e) => Math.min(1, Math.max(0, e)), ar = (e, t) => Math.hypot(e[0] - t[0], e[1] - t[1], e[2] - t[2]);
function or(e, t, n) {
	return cn(dn(e, t, n)).map(tn);
}
function sr(e) {
	return ln(e.map(U));
}
var cr = Object.fromEntries("aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:663399,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32".split(",").map((e) => e.split(":")));
function W(e, t) {
	if (e === void 0) return null;
	if (e === "none") return 0;
	let n = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/.exec(e);
	if (!n) return null;
	let r = parseFloat(n[1]);
	return n[2] ? r / 100 * t : r;
}
function lr(e) {
	if (e === void 0) return null;
	if (e === "none") return 0;
	let t = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/.exec(e);
	if (!t) return null;
	let n = parseFloat(t[1]);
	switch (t[2]) {
		case "rad": return n * 180 / Math.PI;
		case "grad": return n * .9;
		case "turn": return n * 360;
		default: return n;
	}
}
function ur(e) {
	let t = e.trim().toLowerCase();
	if (t === "transparent") return {
		lin: [
			0,
			0,
			0
		],
		alpha: 0
	};
	if (t.startsWith("#")) {
		let e = function(e) {
			if (!/^[0-9a-f]+$/.test(e)) return null;
			let t = e.length;
			if (t === 3 || t === 4) {
				let n = [...e].map((e) => parseInt(e + e, 16));
				return [
					n[0],
					n[1],
					n[2],
					t === 4 ? n[3] / 255 : 1
				];
			}
			if (t === 6 || t === 8) {
				let n = e.match(/../g).map((e) => parseInt(e, 16));
				return [
					n[0],
					n[1],
					n[2],
					t === 8 ? n[3] / 255 : 1
				];
			}
			return null;
		}(t.slice(1));
		return e ? {
			lin: [
				e[0],
				e[1],
				e[2]
			].map((e) => U(e / 255)),
			alpha: e[3]
		} : null;
	}
	let n = cr[t];
	if (n) return ur(`#${n}`);
	let r = /^([a-z-]+)\((.*)\)$/.exec(t);
	if (!r) return null;
	let i = r[1], a = function(e) {
		let t = e.trim();
		if (t.includes(",")) {
			let e = t.split(",").map((e) => e.trim());
			return e.some((e) => e === "" || /\s/.test(e)) ? null : {
				parts: e.slice(0, 3),
				alpha: e[3]
			};
		}
		let [n, r, i] = t.split("/");
		return i === void 0 ? {
			parts: n.trim().split(/\s+/),
			alpha: r?.trim()
		} : null;
	}(r[2]);
	if (!a) return null;
	let { parts: o, alpha: s } = a, c = s === void 0 ? 1 : W(s, 1);
	if (c === null) return null;
	let l = Math.min(1, Math.max(0, c));
	if (i === "color") {
		let [e, ...t] = o;
		if (t.length !== 3) return null;
		let n = t.map((e) => W(e, 1)), r;
		if (n.some((e) => e === null)) return null;
		switch (e) {
			case "srgb": return {
				lin: n.map(U),
				alpha: l
			};
			case "srgb-linear": return {
				lin: n,
				alpha: l
			};
			case "display-p3":
				r = H(ot, n.map(U));
				break;
			case "a98-rgb":
				r = H(st, n.map(nn));
				break;
			case "prophoto-rgb":
				r = H(ut, H(ct, n.map(rn)));
				break;
			case "rec2020":
				r = H(lt, n.map(sn));
				break;
			case "xyz":
			case "xyz-d65":
				r = n;
				break;
			case "xyz-d50":
				r = H(ut, n);
				break;
			default: return null;
		}
		return {
			lin: H(at, r),
			alpha: l
		};
	}
	if (o.length !== 3) return null;
	let [u, d, f] = o;
	switch (i) {
		case "rgb":
		case "rgba": {
			let e = [
				W(u, 255),
				W(d, 255),
				W(f, 255)
			];
			return e.some((e) => e === null) ? null : {
				lin: e.map((e) => U(e / 255)),
				alpha: l
			};
		}
		case "hsl":
		case "hsla":
		case "hwb": {
			let e = lr(u), t = W(d.endsWith("%") ? d : `${d}%`, 1), n = W(f.endsWith("%") ? f : `${f}%`, 1);
			return e === null || t === null || n === null ? null : {
				lin: (i === "hwb" ? nr(e, t, n) : tr(e, t, n)).map(U),
				alpha: l
			};
		}
		case "lab":
		case "lch": {
			let e = W(u, 100), t;
			if (e === null) return null;
			if (i === "lab") {
				let n = W(d, 125), r = W(f, 125);
				if (n === null || r === null) return null;
				t = [
					e,
					n,
					r
				];
			} else {
				let n = W(d, 150), r = lr(f);
				if (n === null || r === null) return null;
				t = dn(e, Math.max(0, n), r);
			}
			return {
				lin: H(at, H(ut, un(t))),
				alpha: l
			};
		}
		case "oklab":
		case "oklch": {
			let e = W(u, 1), t;
			if (e === null) return null;
			if (i === "oklab") {
				let n = W(d, .4), r = W(f, .4);
				if (n === null || r === null) return null;
				t = [
					e,
					n,
					r
				];
			} else {
				let n = W(d, .4), r = lr(f);
				if (n === null || r === null) return null;
				t = dn(e, Math.max(0, n), r);
			}
			return {
				lin: cn(t),
				alpha: l
			};
		}
		default: return null;
	}
}
var dr = /* @__PURE__ */ new Map();
function ei(e) {
	let t = e.trim().toLowerCase(), n = dr.get(t);
	if (n !== void 0) return n;
	let r = ur(t), i = null;
	if (r) {
		let [e, t, n] = function(e) {
			let t = e.map(tn);
			if (t.every(rr)) return t.map(ir);
			let [n, r, i] = er(ln(e));
			if (n >= 1) return [
				1,
				1,
				1
			];
			if (n <= 0) return [
				0,
				0,
				0
			];
			let a = 0, o = r, s = or(n, r, i), c = s.map(ir);
			if (ar(sr(c), sr(s)) < .02) return c;
			for (; o - a > 1e-4;) {
				let e = (a + o) / 2;
				if ((s = or(n, e, i)).every(rr)) {
					a = e;
					continue;
				}
				c = s.map(ir);
				let t = ar(sr(c), sr(s));
				if (t < .02) {
					if (.02 - t < 1e-4) return c;
					a = e;
				} else o = e;
			}
			return c;
		}(r.lin), a = (e) => Math.round(e * 255 * 1e6) / 1e6;
		i = {
			r: a(e),
			g: a(t),
			b: a(n),
			alpha: r.alpha
		};
	}
	return dr.size > 256 && dr.clear(), dr.set(t, i), i;
}
// src/vendor/liquid-glass-web/core/presets.ts
var G = (e, t, n, r) => Number.isFinite(e) ? Math.min(n, Math.max(t, e)) : r, ti = {
	regular: {
		variant: "regular",
		profile: "circle",
		bezel: 16,
		thickness: 22,
		ior: 1.5168,
		minJacobian: .22,
		strength: 1,
		dispersion: 0,
		loupeBezel: 16,
		loupeThickness: 22,
		loupeStrength: 1,
		loupeDispersion: .62,
		blur: 1.4,
		saturate: 1.28,
		brightness: 1.02,
		contrast: 1.02,
		tintColor: {
			r: 14,
			g: 18,
			b: 28
		},
		tintAlpha: .18,
		rimAlphaMin: .02,
		lightAngleDeg: -125,
		lightLift: .55,
		lightExponent: 2.2,
		backBounce: .55,
		highlightColor: {
			r: 255,
			g: 255,
			b: 255,
			a: .82
		},
		shadeColor: {
			r: 10,
			g: 14,
			b: 24,
			a: .14
		},
		edgeRingAlpha: .14,
		edgeRingLight: !0,
		shadowAlpha: .13,
		foreground: "light",
		activePill: "refracting-loupe",
		interactive: !0,
		pressCompression: !0,
		adaptiveContrast: !0,
		engine: "auto",
		motion: e
	},
	clear: {
		variant: "clear",
		profile: "circle",
		bezel: 16,
		thickness: 22,
		ior: 1.5168,
		minJacobian: .22,
		strength: 1,
		dispersion: 0,
		loupeBezel: 16,
		loupeThickness: 22,
		loupeStrength: 1,
		loupeDispersion: .62,
		blur: .8,
		saturate: 1.32,
		brightness: 1.04,
		contrast: 1.02,
		tintColor: {
			r: 14,
			g: 18,
			b: 28
		},
		tintAlpha: .06,
		rimAlphaMin: .015,
		lightAngleDeg: -120,
		lightLift: .55,
		lightExponent: 2.2,
		backBounce: .58,
		highlightColor: {
			r: 255,
			g: 255,
			b: 255,
			a: .84
		},
		shadeColor: {
			r: 10,
			g: 12,
			b: 24,
			a: .12
		},
		edgeRingAlpha: .14,
		edgeRingLight: !0,
		shadowAlpha: .12,
		foreground: "light",
		activePill: "refracting-loupe",
		interactive: !0,
		pressCompression: !0,
		adaptiveContrast: !0,
		engine: "auto",
		motion: e
	},
	tinted: {
		variant: "tinted",
		profile: "circle",
		bezel: 16,
		thickness: 22,
		ior: 1.5168,
		minJacobian: .22,
		strength: 1,
		dispersion: 0,
		loupeBezel: 16,
		loupeThickness: 22,
		loupeStrength: 1,
		loupeDispersion: .46,
		blur: 6,
		saturate: 1.38,
		brightness: 1.02,
		contrast: 1.02,
		tintColor: {
			r: 250,
			g: 251,
			b: 254
		},
		tintAlpha: .45,
		rimAlphaMin: .04,
		lightAngleDeg: -95,
		lightLift: .55,
		lightExponent: 2.2,
		backBounce: .48,
		highlightColor: {
			r: 255,
			g: 255,
			b: 255,
			a: .86
		},
		shadeColor: {
			r: 15,
			g: 18,
			b: 26,
			a: .14
		},
		edgeRingAlpha: .16,
		edgeRingLight: !1,
		shadowAlpha: .09,
		foreground: "dark",
		activePill: "refracting-loupe",
		interactive: !0,
		pressCompression: !0,
		adaptiveContrast: !0,
		engine: "auto",
		motion: e
	}
};
ti.regular;
function ni(e, t) {
	let n = e?.variant ?? t?.variant ?? "regular", r = e?.variant && e.variant !== t?.variant ? ti[n] : t ?? ti[n], i = e?.optics, a = typeof i?.tintColor == "string" ? function(e) {
		let t = ei(e);
		if (t || typeof document > "u" || !document.body) return t;
		let n = document.createElement("span");
		if (n.style.color = e, !n.style.color) return null;
		n.style.display = "none", document.body.appendChild(n);
		let r = getComputedStyle(n).color;
		return n.remove(), ei(r);
	}(i.tintColor) : null, o = a ? {
		r: a.r,
		g: a.g,
		b: a.b
	} : typeof i?.tintColor == "object" ? i.tintColor : r.tintColor, s = a?.alpha ?? 1, c = e?.refraction === void 0 ? r.strength : G(e.refraction, 0, 1.3, r.strength), l = e?.interactive ?? r.interactive, d = i?.bezel === void 0 ? r.bezel : G(i.bezel, 6, 28, r.bezel), f = i?.thickness === void 0 ? r.thickness : G(i.thickness, 8, 40, r.thickness);
	return {
		variant: n,
		profile: e?.shapeProfile ?? r.profile,
		bezel: d,
		thickness: f,
		ior: i?.ior === void 0 ? r.ior : G(i.ior, 1.15, 1.85, r.ior),
		minJacobian: i?.minJacobian === void 0 ? r.minJacobian : G(i.minJacobian, .2, .55, r.minJacobian),
		strength: c,
		dispersion: i?.barDispersion === void 0 ? r.dispersion : G(i.barDispersion, 0, 1, r.dispersion),
		loupeBezel: i?.loupeBezel === void 0 ? d : G(i.loupeBezel, 6, 28, d),
		loupeThickness: i?.loupeThickness === void 0 ? f : G(i.loupeThickness, 8, 40, f),
		loupeStrength: i?.loupeStrength === void 0 ? c : G(i.loupeStrength, 0, 1.3, c),
		loupeDispersion: e?.dispersion === void 0 ? r.loupeDispersion : G(e.dispersion, 0, 1, r.loupeDispersion),
		blur: e?.frost === void 0 ? r.blur : G(e.frost, 0, 16, r.blur),
		saturate: i?.saturate === void 0 ? r.saturate : G(i.saturate, .5, 2, r.saturate),
		brightness: i?.brightness === void 0 ? r.brightness : G(i.brightness, .6, 1.4, r.brightness),
		contrast: i?.contrast === void 0 ? r.contrast : G(i.contrast, .6, 1.4, r.contrast),
		tintColor: o,
		tintAlpha: (i?.bodyOpacity === void 0 ? r.tintAlpha : G(i.bodyOpacity, 0, .85, r.tintAlpha)) * s,
		rimAlphaMin: i?.rimAlphaMin === void 0 ? r.rimAlphaMin : G(i.rimAlphaMin, 0, .5, r.rimAlphaMin),
		lightAngleDeg: i?.lightAngle !== void 0 && Number.isFinite(i.lightAngle) ? i.lightAngle : r.lightAngleDeg,
		lightLift: i?.lightLift === void 0 ? r.lightLift : G(i.lightLift, .15, 1.5, r.lightLift),
		lightExponent: i?.lightExponent === void 0 ? r.lightExponent : G(i.lightExponent, 1, 6, r.lightExponent),
		backBounce: i?.backBounce === void 0 ? r.backBounce : G(i.backBounce, 0, 1, r.backBounce),
		highlightColor: i?.specular === void 0 ? r.highlightColor : {
			...r.highlightColor,
			a: G(i.specular, 0, 1, r.highlightColor.a)
		},
		shadeColor: i?.shadeAlpha === void 0 ? r.shadeColor : {
			...r.shadeColor,
			a: G(i.shadeAlpha, 0, .5, r.shadeColor.a)
		},
		edgeRingAlpha: i?.edgeRingAlpha === void 0 ? r.edgeRingAlpha : G(i.edgeRingAlpha, 0, .4, r.edgeRingAlpha),
		edgeRingLight: i?.edgeRingLight ?? r.edgeRingLight,
		shadowAlpha: i?.shadowStrength === void 0 ? r.shadowAlpha : G(i.shadowStrength, 0, .25, r.shadowAlpha),
		foreground: i?.foreground ?? r.foreground,
		activePill: i?.activePill ?? r.activePill,
		interactive: l,
		pressCompression: i?.pressCompression ?? (l ? r.pressCompression : !1),
		adaptiveContrast: e?.adaptiveContrast ?? r.adaptiveContrast,
		engine: e?.engine ?? r.engine,
		motion: u(e?.motion, t?.motion ?? r.motion)
	};
}
var t = [
	{
		nm: 656,
		um: .6563,
		r: .19,
		g: 0,
		b: 0
	},
	{
		nm: 632,
		um: .632,
		r: .27,
		g: .03,
		b: 0
	},
	{
		nm: 608,
		um: .608,
		r: .26,
		g: .09,
		b: 0
	},
	{
		nm: 588,
		um: .5876,
		r: .19,
		g: .16,
		b: 0
	},
	{
		nm: 568,
		um: .568,
		r: .09,
		g: .21,
		b: 0
	},
	{
		nm: 546,
		um: .5461,
		r: 0,
		g: .22,
		b: .02
	},
	{
		nm: 522,
		um: .522,
		r: 0,
		g: .17,
		b: .09
	},
	{
		nm: 498,
		um: .498,
		r: 0,
		g: .09,
		b: .19
	},
	{
		nm: 476,
		um: .476,
		r: 0,
		g: .03,
		b: .26
	},
	{
		nm: 456,
		um: .456,
		r: 0,
		g: 0,
		b: .25
	},
	{
		nm: 435,
		um: .4358,
		r: 0,
		g: 0,
		b: .19
	}
], ii = "#version 300 es\nvoid main() {\n  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));\n  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);\n}", n = t.map((e) => (1 / (e.um * e.um)).toFixed(5)).join(", "), r = t.map((e) => `vec3(${e.r.toFixed(2)}, ${e.g.toFixed(2)}, ${e.b.toFixed(2)})`).join(",\n  "), si = `
const float CAUCHY_INV_D2 = ${(1 / (.5876 * .5876)).toFixed(5)};
const float MAX_CAUCHY_B = ${.06.toFixed(4)};
const float BAND_INV_L2[11] = float[11](${n});
const vec3 BAND_WEIGHTS[11] = vec3[11](
  ${r}
);

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sminPoly(float a, float b, float k) {
  if (k <= 0.001) return min(a, b);
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

vec2 sdGrad(vec2 p, vec2 b, float r) {
  vec2 e = vec2(0.15, 0.0);
  float gx = sdRoundedBox(p + e.xy, b, r) - sdRoundedBox(p - e.xy, b, r);
  float gy = sdRoundedBox(p + e.yx, b, r) - sdRoundedBox(p - e.yx, b, r);
  float len = length(vec2(gx, gy));
  return len > 1e-5 ? vec2(gx, gy) / len : vec2(0.0, -1.0);
}

// Height profile f(x) strictly enforcing h(0) = 0, h(1) = 1, h'(1) = 0
// mode: 0 = circle, 1 = c2squircle, 2 = squircle
float profileH(int mode, float x) {
  float t = clamp(x, 0.0, 1.0);
  if (mode == 0) {
    return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
  }
  if (mode == 1) {
    float sm = t * t * (3.0 - 2.0 * t);
    t = mix(t, sm, 0.55);
  }
  float om = 1.0 - t;
  return pow(max(0.0, 1.0 - om * om * om * om), 0.25);
}

float profileSlope(int mode, float s, float bezel, float thickness) {
  float x = clamp(s / max(0.001, bezel), 0.0, 1.0);
  float dx = 0.0005;
  float a = min(1.0, x + dx);
  float b = max(0.0, x - dx);
  float df = (profileH(mode, a) - profileH(mode, b)) / max(1e-5, a - b);
  return (thickness / max(0.001, bezel)) * df;
}

// Single-interface Float32 Snell refraction with fold-free Jacobian guard
float snellDisplacement(
  int mode,
  float s,
  float bezel,
  float thickness,
  float ior,
  float strength,
  float minJacobian
) {
  if (s <= 0.0 || s >= bezel || strength <= 0.0001) return 0.0;
  float h = thickness * profileH(mode, s / bezel);
  float m = profileSlope(mode, s, bezel, thickness);
  float t1 = atan(m);
  float sinT2 = clamp(sin(t1) / max(1.01, ior), -0.9995, 0.9995);
  float t2 = asin(sinT2);
  float d = h * tan(t1 - t2) * strength;
  float maxSafe = (1.0 - clamp(minJacobian, 0.20, 0.55)) * (bezel - s);
  return min(d, maxSafe);
}

float fresnelSchlick(float cosTheta, float ior) {
  float r0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  return r0 + (1.0 - r0) * pow(1.0 - clamp(cosTheta, 0.0, 1.0), 5.0);
}

// 4-sub-sample box-filtered 3D bezel-normal dual-bounce Schlick Fresnel (DPR-invariant 1x-3x)
vec2 bezelDualFresnel(
  int mode,
  float s,
  vec2 grad,
  float bezel,
  float thickness,
  float ior,
  float angleRad,
  float lift,
  float exponent,
  float backBounce,
  float pixelCss
) {
  if (s - pixelCss * 0.5 >= bezel || bezel <= 0.01) return vec2(0.0);
  vec2 dir = vec2(cos(angleRad), sin(angleRad));
  vec3 L1 = normalize(vec3(dir.x, dir.y, lift));
  vec3 L2 = normalize(vec3(-dir.x, -dir.y, lift * 0.7));
  float r0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  float bounceExp = exponent + 0.4;

  float hiAcc = 0.0;
  float shAcc = 0.0;
  float s0 = max(0.001, s - pixelCss * 0.5);
  float s1 = min(bezel, s + pixelCss * 0.5);
  float span = max(0.0001, s1 - s0);

  for (int k = 0; k < 4; k++) {
    float sk = s0 + span * ((float(k) + 0.5) * 0.25);
    float m = profileSlope(mode, max(sk, 0.02), bezel, thickness);
    float q = 1.0 / sqrt(m * m + 1.0);
    float p = m * q;
    float F = (fresnelSchlick(q, ior) - r0) / max(1e-5, 1.0 - r0);
    vec3 N = vec3(p * grad.x, p * grad.y, q);
    float f1 = max(0.0, dot(N, L1));
    float f2 = max(0.0, dot(N, L2));
    float primary = pow(f1, exponent);
    float bounce = backBounce * pow(f2, bounceExp);
    hiAcc += F * min(1.0, primary + bounce);
    shAcc += F * max(0.0, 1.0 - f1 - bounce);
  }
  float norm = (span / max(0.001, pixelCss)) * 0.25;
  return vec2(clamp(hiAcc * norm * 2.25, 0.0, 1.0), clamp(shAcc * norm * 1.45, 0.0, 1.0));
}

// Chroma-preserving tucked Gaussian elevation shadow driven by two SDF offsets
vec3 applyGlassShadowFromDistances(
  vec3 bgColor,
  float dContactRaw,
  float dAmbientRaw,
  float strength,
  float spreadSigma
) {
  if (strength <= 0.002) return bgColor;
  float dContact = max(0.0, dContactRaw + 2.0);
  float contact = exp(-(dContact * dContact) / (2.0 * 2.8 * 2.8));
  float dAmbient = max(0.0, dAmbientRaw + 6.0);
  float ambient = exp(-(dAmbient * dAmbient) / (2.0 * spreadSigma * spreadSigma));

  float s = clamp(contact * (strength * 0.42) + ambient * (strength * 0.92), 0.0, 0.28);
  vec3 safeBg = max(bgColor, vec3(0.0001));
  return pow(safeBg, vec3(1.0 + s * 0.32)) * (1.0 - s * 0.88);
}

vec3 applyGlassElevationShadow(
  vec3 bgColor,
  vec2 lp,
  vec2 halfSize,
  float radius,
  float strength,
  float yOffset,
  float spreadSigma
) {
  if (strength <= 0.002) return bgColor;
  float dContactRaw = sdRoundedBox(lp - vec2(0.0, 1.5), halfSize, radius);
  float dAmbientRaw = sdRoundedBox(lp - vec2(0.0, yOffset), halfSize, radius);
  return applyGlassShadowFromDistances(bgColor, dContactRaw, dAmbientRaw, strength, spreadSigma);
}

// .interactive() whisper-subtle interior crystal sheen + radiant Fresnel rim catch
vec3 applyTouchIllumination(
  vec3 glassCol,
  vec2 px,
  vec2 touchPos,
  float touchGlow,
  float touchRadius,
  float fresnelSpec,
  int fgDark
) {
  if (touchGlow <= 0.003 || touchRadius <= 1.0) return glassCol;
  vec2 d = px - touchPos;
  float r = max(24.0, touchRadius);
  float core = exp(-dot(d, d) / (2.0 * r * r));
  float innerSheen = (fgDark == 1 ? 0.045 : 0.07) * core;
  float rimSheen = (fgDark == 1 ? 0.16 : 0.22) * core * fresnelSpec;
  float gain = touchGlow * (innerSheen + rimSheen);
  return mix(glassCol, vec3(1.0), clamp(gain, 0.0, 0.28));
}

// 13-tap golden-angle Poisson/Gaussian optical frost tap
vec3 sampleOpticalFrost(sampler2D tex, vec2 px, vec2 viewportCss, float radiusCss) {
  vec2 baseUv = clamp(vec2(px.x / viewportCss.x, 1.0 - px.y / viewportCss.y), vec2(0.0005), vec2(0.9995));
  if (radiusCss <= 0.08) return texture(tex, baseUv).rgb;

  vec3 acc = texture(tex, baseUv).rgb * 0.22;
  float wSum = 0.22;
  const float GOLDEN = 2.39996323;
  for (int i = 1; i <= 12; i++) {
    float fi = float(i);
    float frac = sqrt(fi / 12.0);
    float ang = fi * GOLDEN;
    vec2 offs = vec2(cos(ang), sin(ang)) * (radiusCss * frac * 1.45);
    vec2 sp = px + offs;
    vec2 suv = clamp(vec2(sp.x / viewportCss.x, 1.0 - sp.y / viewportCss.y), vec2(0.0005), vec2(0.9995));
    float w = exp(-2.2 * frac * frac);
    acc += texture(tex, suv).rgb * w;
    wSum += w;
  }
  return acc / wSum;
}

// 11-tap continuous Float32 Cauchy-Snell spectral refraction
vec3 sampleCauchyRefraction(
  sampler2D tex,
  vec2 px,
  vec2 viewportCss,
  vec2 grad,
  int profileMode,
  float s,
  float bezel,
  float thickness,
  float iorD,
  float strength,
  float minJacobian,
  float dispersion,
  float blurRadiusCss
) {
  if (s <= 0.0 || s >= bezel || strength <= 0.0001) {
    return sampleOpticalFrost(tex, px, viewportCss, blurRadiusCss);
  }
  if (dispersion <= 0.005) {
    float d = snellDisplacement(profileMode, s, bezel, thickness, iorD, strength, minJacobian);
    return sampleOpticalFrost(tex, px - grad * d, viewportCss, blurRadiusCss);
  }

  float B = clamp(dispersion, 0.0, 1.0) * MAX_CAUCHY_B;
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 11; k++) {
    float nLambda = max(1.02, iorD + B * (BAND_INV_L2[k] - CAUCHY_INV_D2));
    float d = snellDisplacement(profileMode, s, bezel, thickness, nLambda, strength, minJacobian);
    vec2 sp = px - grad * d;
    vec3 tap = sampleOpticalFrost(tex, sp, viewportCss, blurRadiusCss);
    acc += tap * BAND_WEIGHTS[k];
  }
  return acc;
}
`;
`${si}`, `${si}`;
// src/vendor/liquid-glass-web/core/union.ts
var K = (e) => String(Math.round(e * 100) / 100), q = (e) => Math.min(1, Math.max(0, e));
function ci(e, t, n, r, i) {
	let a = v(e - n.cx, t - n.cy, n.hw, n.hh, n.r), o = v(e - r.cx, t - r.cy, r.hw, r.hh, r.r), s = a.distance, c = o.distance;
	if (i <= .001) return s <= c ? {
		dist: s,
		gx: a.nx,
		gy: a.ny
	} : {
		dist: c,
		gx: o.nx,
		gy: o.ny
	};
	let l = Math.abs(s - c), u = Math.max(i - l, 0) / i, d = Math.min(s, c) - u * u * i * .25, f = s <= c ? 1 - .5 * u : .5 * u, p = 1 - f;
	return {
		dist: d,
		gx: f * a.nx + p * o.nx,
		gy: f * a.ny + p * o.ny
	};
}
function J(e, t, n, r, i) {
	return function(e, t, n) {
		if (n <= .001) return Math.min(e, t);
		let r = Math.max(n - Math.abs(e - t), 0) / n;
		return Math.min(e, t) - r * r * n * .25;
	}(v(e - n.cx, t - n.cy, n.hw, n.hh, n.r).distance, v(e - r.cx, t - r.cy, r.hw, r.hh, r.r).distance, i);
}
function li(e, t, n, r = 48) {
	if (n <= .001 || e.hw <= 1 || e.hh <= 1 || t.hw <= 1 || t.hh <= 1) return null;
	let i = e.cx <= t.cx ? {
		...e,
		r: Math.min(e.r, e.hw, e.hh)
	} : {
		...t,
		r: Math.min(t.r, t.hw, t.hh)
	}, a = e.cx <= t.cx ? {
		...t,
		r: Math.min(t.r, t.hw, t.hh)
	} : {
		...e,
		r: Math.min(e.r, e.hw, e.hh)
	}, o = i.cx + i.hw, s = a.cx - a.hw, c = s - o, l = J((o + s) * .5, (i.cy + a.cy) * .5, i, a, n);
	if (l >= -.04) return null;
	let u = i.r, d = a.r, f = i.cx - i.hw + u, p = i.cx + i.hw - u, m = a.cx - a.hw + d, h = a.cx + a.hw - d, g = Math.max(0, n - u * .75), _ = Math.max(0, n - d * .75), v = Math.max(f, Math.min(p, p - g)), y = Math.min(h, Math.max(m, m + _));
	if (y <= v + .5) return null;
	let b = Math.min(i.cy - i.hh, a.cy - a.hh) - Math.max(4, n * .35), x = Math.max(i.cy + i.hh, a.cy + a.hh) + Math.max(4, n * .35), S = Math.max(16, Math.round(r)), C = [], w = [];
	for (let e = 0; e <= S; e++) {
		let t = e / S, r = .5 - .5 * Math.cos(Math.PI * t), o = .35 * t + .65 * r, s = v + (y - v) * o, c = i.cy + (a.cy - i.cy) * q(o), l = b, u = c;
		for (let e = 0; e < 16; e++) {
			let e = (l + u) * .5;
			J(s, e, i, a, n) > 0 ? l = e : u = e;
		}
		C.push({
			x: s,
			y: (l + u) * .5
		});
		let d = c, f = x;
		for (let e = 0; e < 16; e++) {
			let e = (d + f) * .5;
			J(s, e, i, a, n) < 0 ? d = e : f = e;
		}
		w.push({
			x: s,
			y: (d + f) * .5
		});
	}
	let T = [], E = i.cx - i.hw, D = a.cx + a.hw;
	T.push(`M ${K(f)} ${K(i.cy + i.hh)}`), u < i.hh - .05 && (T.push(`A ${K(u)} ${K(u)} 0 0 1 ${K(E)} ${K(i.cy + i.hh - u)}`), T.push(`L ${K(E)} ${K(i.cy - i.hh + u)}`)), T.push(`A ${K(u)} ${K(u)} 0 0 1 ${K(f)} ${K(i.cy - i.hh)}`), v > f + .05 && T.push(`L ${K(v)} ${K(C[0].y)}`);
	for (let e = 1; e < C.length; e++) T.push(`L ${K(C[e].x)} ${K(C[e].y)}`);
	h > y + .05 && T.push(`L ${K(h)} ${K(a.cy - a.hh)}`), d < a.hh - .05 && (T.push(`A ${K(d)} ${K(d)} 0 0 1 ${K(D)} ${K(a.cy - a.hh + d)}`), T.push(`L ${K(D)} ${K(a.cy + a.hh - d)}`)), T.push(`A ${K(d)} ${K(d)} 0 0 1 ${K(h)} ${K(a.cy + a.hh)}`), h > y + .05 && T.push(`L ${K(y)} ${K(w[w.length - 1].y)}`);
	for (let e = w.length - 2; e >= 0; e--) T.push(`L ${K(w[e].x)} ${K(w[e].y)}`);
	return T.push("Z"), {
		path: T.join(" "),
		gap: c,
		saddleDepth: -l
	};
}
function ui(e, t, n, r, i = 1) {
	let a = e * .5, o = t * .5, s = Math.min(n, a, o), c = Math.max(2, Math.min(r.bezel, s)), { dMax: l, clamped: u } = N({
		...r,
		bezel: c
	}), d = l > 0 ? 1 / l : 0, f = u.length - 1, p = Math.max(2, Math.round(e * i)), m = Math.max(2, Math.round(t * i)), h = e / p, g = t / m, _ = new Uint8ClampedArray(p * m * 4);
	for (let e = 0; e < m; e++) {
		let t = (e + .5) * g - o;
		for (let n = 0; n < p; n++) {
			let r = (n + .5) * h - a, i = (e * p + n) * 4, l = v(r, t, a, o, s), m = -l.distance;
			if (m <= 0) {
				_[i] = 128, _[i + 1] = 128, _[i + 2] = 128, _[i + 3] = 0;
				continue;
			}
			if (m >= c || d === 0) {
				_[i] = 128, _[i + 1] = 128, _[i + 2] = 128, _[i + 3] = 255;
				continue;
			}
			let g = m / c * f, y = Math.min(f - 1, Math.floor(g)), b = g - y, x = (u[y] * (1 - b) + u[y + 1] * b) * d;
			_[i] = F(-l.nx * x), _[i + 1] = F(-l.ny * x), _[i + 2] = 128, _[i + 3] = 255;
		}
	}
	return {
		tile: {
			width: p,
			height: m,
			data: _
		},
		dMax: l
	};
}
function di(e, t, n, r, i, a, o = 1) {
	let s = Math.min(n.r, n.hw, n.hh, r.r, r.hw, r.hh), c = Math.max(2, Math.min(a.bezel, s)), { dMax: l, clamped: u } = N({
		...a,
		bezel: c
	}), d = l > 0 ? 1 / l : 0, f = u.length - 1, p = Math.max(2, Math.round(e * o)), m = Math.max(2, Math.round(t * o)), h = e / p, g = t / m, _ = new Uint8ClampedArray(p * m * 4), v = {
		...n,
		r: Math.min(n.r, n.hw, n.hh)
	}, y = {
		...r,
		r: Math.min(r.r, r.hw, r.hh)
	};
	for (let e = 0; e < m; e++) {
		let t = (e + .5) * g;
		for (let n = 0; n < p; n++) {
			let r = (n + .5) * h, a = (e * p + n) * 4, { dist: o, gx: s, gy: l } = ci(r, t, v, y, i), m = -o;
			if (m <= 0 || m >= c || d === 0) {
				_[a] = 128, _[a + 1] = 128, _[a + 2] = 128, _[a + 3] = 255;
				continue;
			}
			let g = Math.hypot(s, l), b = Math.min(1, g), x = g > 1e-4 ? s / g * b : 0, S = g > 1e-4 ? l / g * b : 0, C = m / c * f, w = Math.min(f - 1, Math.floor(C)), T = C - w, E = (u[w] * (1 - T) + u[w + 1] * T) * d;
			_[a] = F(-x * E), _[a + 1] = F(-S * E), _[a + 2] = 128, _[a + 3] = 255;
		}
	}
	return {
		tile: {
			width: p,
			height: m,
			data: _
		},
		dMax: l
	};
}
var ea = 64, ta = 64, na = /* @__PURE__ */ new Map(), ra = 12;
function ia(e, t, n) {
	let r = [
		e.profile,
		e.bezel.toFixed(2),
		e.thickness.toFixed(2),
		e.ior.toFixed(4),
		t.angleDeg.toFixed(1),
		t.lift.toFixed(2),
		t.exponent.toFixed(2),
		t.backBounce.toFixed(2),
		t.highlight.a.toFixed(3),
		t.shade.a.toFixed(3),
		n.toFixed(3)
	].join("|"), i = na.get(r);
	if (i) return i;
	let a = tt(e, t, n), o = t.angleDeg * Math.PI / 180, s = Math.cos(o), c = Math.sin(o), l = n * .5, u = /* @__PURE__ */ new Float32Array(4225), d = /* @__PURE__ */ new Float32Array(4225);
	for (let t = 0; t <= ta; t++) {
		let n = -1 + 2 * t / ta, r = Math.sqrt(Math.max(0, 1 - n * n)), i = n * s - r * c, o = n * c + r * s;
		for (let n = 0; n <= ea; n++) {
			let r = n / ea * e.bezel, s = a.box(r - l, r + l, i, o), c = n * 65 + t;
			u[c] = Math.min(1, a.highlightGain * s.highlight), d[c] = Math.min(1, a.shadeGain * s.shade);
		}
	}
	let f = {
		key: r,
		bins: ea,
		cosA: s,
		sinA: c,
		bezel: e.bezel,
		hA: u,
		sA: d
	};
	if (na.size >= ra) {
		let e = na.keys().next().value;
		e !== void 0 && na.delete(e);
	}
	return na.set(r, f), f;
}
function aa(e, t) {
	let n = Math.max(-6, Math.min(6, e / t));
	return .5 - .5 * Math.tanh(.79788456 * n * (1 + .044715 * n * n));
}
function oa(e) {
	return (
	// src/vendor/liquid-glass-web/core/color.ts
	function(e) {
		let t = e / 255;
		return t <= .04045 ? t / 12.92 : ((t + .055) / 1.055) ** 2.4;
	})(Math.min(255, Math.max(0, e)));
}
function sa([e, t, n]) {
	return .2126 * oa(e) + .7152 * oa(t) + .0722 * oa(n);
}
function ca(e, t) {
	return (Math.max(e, t) + .05) / (Math.min(e, t) + .05);
}
// src/vendor/liquid-glass-web/core/legibility.ts
var la = [
	255,
	255,
	255
], ua = [
	10,
	12,
	18
], da = [
	12,
	16,
	26
], eo = [
	250,
	251,
	254
], to = 5, no = .78, ro = .38, io = (e) => Math.min(1, Math.max(0, e));
function ao(e, t, n) {
	let r = io(n), i = 1 - r;
	return [
		e[0] * r + t[0] * i,
		e[1] * r + t[1] * i,
		e[2] * r + t[2] * i
	];
}
function oo(e, t, n, r, i, a) {
	let o = 1e400, s = 0;
	for (let c of a) {
		let a = ca(e, sa(ao(t, ao(r, c, i), n)));
		a < o && (o = a), s += a;
	}
	return {
		worst: o,
		mean: s / a.length
	};
}
function so(e, t, n, r = 220) {
	return e.committed === null ? {
		state: {
			committed: t,
			candidate: null,
			candidateSince: null
		},
		committed: t
	} : t === e.committed ? {
		state: {
			committed: e.committed,
			candidate: null,
			candidateSince: null
		},
		committed: null
	} : e.candidate !== t || e.candidateSince === null ? {
		state: {
			committed: e.committed,
			candidate: t,
			candidateSince: n
		},
		committed: null
	} : n - e.candidateSince < r ? {
		state: { ...e },
		committed: null
	} : {
		state: {
			committed: t,
			candidate: null,
			candidateSince: null
		},
		committed: t
	};
}
function co(e, t, n) {
	let { p: r, shaders: i } = (
	// src/vendor/liquid-glass-web/engines/webgl.ts
	function(e, t, n) {
		let r = [], i = (t, n) => {
			let i = e.createShader(t);
			if (!i) throw Error("Failed to allocate WebGL2 shader");
			if (e.shaderSource(i, n), e.compileShader(i), !e.getShaderParameter(i, e.COMPILE_STATUS)) {
				let t = e.getShaderInfoLog(i) ?? "shader compile error";
				throw e.deleteShader(i), Error(t);
			}
			return r.push(i), i;
		}, a = e.createProgram();
		if (!a) throw Error("Failed to allocate WebGL2 program");
		return e.attachShader(a, i(e.VERTEX_SHADER, t)), e.attachShader(a, i(e.FRAGMENT_SHADER, n)), e.linkProgram(a), {
			p: a,
			shaders: r
		};
	})(e, t, n);
	return function(e, t, n) {
		if (!e.getProgramParameter(t, e.LINK_STATUS)) {
			let r = n.find((t) => !e.getShaderParameter(t, e.COMPILE_STATUS)), i = (r ? e.getShaderInfoLog(r) : e.getProgramInfoLog(t)) ?? "link error";
			for (let t of n) e.deleteShader(t);
			throw e.deleteProgram(t), Error(i);
		}
		for (let t of n) e.deleteShader(t);
		let r = /* @__PURE__ */ new Map();
		return {
			p: t,
			u(n) {
				return r.has(n) || r.set(n, e.getUniformLocation(t, n)), r.get(n) ?? null;
			}
		};
	}(e, r, i);
}
// src/vendor/liquid-glass-web/engines/unionWebgl.ts
var lo = "#version 300 es\nprecision highp float;\n\nout vec4 fragColor;\n\nuniform vec2 uCanvasPx;\nuniform float uScale;\nuniform float uPad;\nuniform vec4 uCapA;       // cx, cy, hw, hh\nuniform vec4 uCapB;       // cx, cy, hw, hh\nuniform vec4 uGeom;       // rA, rB, mergeK, effBezel\nuniform vec4 uProfileCfg; // profileId, thickness, sigma, rimFloor\nuniform vec4 uBody;       // r, g, b, borderWidth\nuniform vec4 uScrim;      // r, g, b, alpha\nuniform vec4 uHiColor;    // r, g, b, 0\nuniform vec4 uShColor;    // r, g, b, 0\nuniform vec4 uEdge;       // r, g, b, edgeAlpha\nuniform vec4 uLutMeta;    // cosA, sinA, bins, shadowAlpha\n\nuniform sampler2D uRimLut;\n\nvec3 sdRoundedBoxGrad(vec2 p, vec2 b, float r) {\n  float cr = min(r, min(b.x, b.y));\n  vec2 q = abs(p) - (b - cr);\n  vec2 s = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);\n  if (q.x > 0.0 && q.y > 0.0) {\n    float len = length(q);\n    return vec3(len - cr, s * (q / max(len, 1e-6)));\n  }\n  if (q.x > q.y) return vec3(q.x - cr, s.x, 0.0);\n  return vec3(q.y - cr, 0.0, s.y);\n}\n\nfloat sdRoundedBoxDist(vec2 p, vec2 b, float r) {\n  float cr = min(r, min(b.x, b.y));\n  vec2 q = abs(p) - (b - cr);\n  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - cr;\n}\n\nfloat sminPolyDist(vec2 pos) {\n  float dA = sdRoundedBoxDist(pos - uCapA.xy, uCapA.zw, uGeom.x);\n  float dB = sdRoundedBoxDist(pos - uCapB.xy, uCapB.zw, uGeom.y);\n  float k = uGeom.z;\n  if (k <= 0.001) return min(dA, dB);\n  float h = max(k - abs(dA - dB), 0.0) / k;\n  return min(dA, dB) - h * h * k * 0.25;\n}\n\nvec3 sminPolyGrad(vec2 pos) {\n  vec3 a = sdRoundedBoxGrad(pos - uCapA.xy, uCapA.zw, uGeom.x);\n  vec3 b = sdRoundedBoxGrad(pos - uCapB.xy, uCapB.zw, uGeom.y);\n  float k = uGeom.z;\n  if (k <= 0.001) return a.x <= b.x ? a : b;\n  float h = max(k - abs(a.x - b.x), 0.0) / k;\n  float dist = min(a.x, b.x) - h * h * k * 0.25;\n  float wA = a.x <= b.x ? (1.0 - 0.5 * h) : (0.5 * h);\n  vec2 g = wA * a.yz + (1.0 - wA) * b.yz;\n  return vec3(dist, g);\n}\n\nfloat profileHeight(int pid, float x) {\n  float t = clamp(x, 0.0, 1.0);\n  if (pid == 0) return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));\n  if (pid == 2) return pow(max(0.0, 1.0 - pow(1.0 - t, 4.0)), 0.25);\n  float smoothT = t * t * (3.0 - 2.0 * t);\n  float u = 0.45 * t + 0.55 * smoothT;\n  return pow(max(0.0, 1.0 - pow(1.0 - u, 4.0)), 0.25);\n}\n\nfloat gaussHalfPlane(float d, float sigma) {\n  float x = clamp(d / sigma, -6.0, 6.0);\n  float t = tanh(0.79788456 * x * (1.0 + 0.044715 * x * x));\n  return 0.5 - 0.5 * t;\n}\n\nvoid main() {\n  vec2 cssPos = vec2(\n    gl_FragCoord.x / uScale - uPad,\n    (uCanvasPx.y - gl_FragCoord.y) / uScale - uPad\n  );\n  float pixel = 1.0 / uScale;\n  float halfPx = pixel * 0.5;\n\n  vec3 sg = sminPolyGrad(cssPos);\n  float dist = sg.x;\n  float coverage = clamp(0.5 - dist / pixel, 0.0, 1.0);\n\n  // Pure analytical Gaussian half-plane convolution for CSS box-shadow parity\n  // (0 1px 3px + 0 6px 18px) strictly on the (1 - coverage) exterior area.\n  float shAlpha = uLutMeta.w;\n  float outerShadowA = 0.0;\n  if (shAlpha > 0.001 && coverage < 0.999 && dist < 30.0) {\n    float dNear = sminPolyDist(cssPos - vec2(0.0, 1.0));\n    float dFar = sminPolyDist(cssPos - vec2(0.0, 6.0));\n    float shNear = gaussHalfPlane(dNear, 1.5) * (shAlpha * 0.52);\n    float shFar = gaussHalfPlane(dFar, 9.0) * (shAlpha * 0.72);\n    float rawShadow = clamp(shNear + shFar * (1.0 - shNear), 0.0, 1.0);\n    outerShadowA = rawShadow * (1.0 - coverage);\n  }\n\n  vec3 shadowRgb = vec3(15.0 / 255.0, 20.0 / 255.0, 32.0 / 255.0);\n  if (coverage <= 0.0) {\n    fragColor = vec4(shadowRgb * outerShadowA, outerShadowA);\n    return;\n  }\n\n  float s = -dist;\n  float effBezel = uGeom.w;\n  float borderW = uBody.w;\n\n  // Match the exact W3C CSS stacking order inside .lgw-glass-surface (isolation: isolate):\n  //   1. element 1px border (bottom) -> 2. ::before body tint -> 3. .lgw-scrim -> 4. ::after 3D Fresnel (top)\n  vec3 col = vec3(0.0);\n  float alpha = 0.0;\n\n  // 1. Subtle 1px optical outer border (bottom layer, matches .lgw-glass-surface border)\n  if (borderW > 0.0 && uEdge.a > 0.005 && s - halfPx < borderW) {\n    float overlap = max(0.0, min(borderW, s + halfPx) - max(0.0, s - halfPx)) / pixel;\n    float eA = uEdge.a * overlap;\n    if (eA > 1e-5) {\n      col = uEdge.rgb;\n      alpha = eA;\n    }\n  }\n\n  // 2. Beer–Lambert volumetric body absorption (::before, painted over border)\n  float sBody = min(max(s, 0.0) + borderW, effBezel);\n  int pid = int(uProfileCfg.x + 0.5);\n  float h = uProfileCfg.y * profileHeight(pid, sBody / effBezel);\n  float bodyA = max(uProfileCfg.w, 1.0 - exp(-uProfileCfg.z * h));\n  if (bodyA > 1e-5) {\n    float outA = bodyA + alpha * (1.0 - bodyA);\n    if (outA > 1e-6) {\n      col = (uBody.rgb * bodyA + col * alpha * (1.0 - bodyA)) / outA;\n    }\n    alpha = outA;\n  }\n\n  // 3. Adaptive WCAG AA scrim (.lgw-scrim, painted over ::before)\n  if (uScrim.a > 0.005) {\n    float outA = uScrim.a + alpha * (1.0 - uScrim.a);\n    if (outA > 1e-6) {\n      col = (uScrim.rgb * uScrim.a + col * alpha * (1.0 - uScrim.a)) / outA;\n    }\n    alpha = outA;\n  }\n\n  // 4. 3D bezel-normal dual-bounce Schlick Fresnel (::after, painted ON TOP of border + body + scrim)\n  if (s < effBezel) {\n    float gLen = length(sg.yz);\n    if (gLen > 1e-4) {\n      vec2 n = sg.yz / gLen;\n      float saddleDamp = clamp((gLen - 0.15) / 0.6, 0.0, 1.0);\n      float dotNL = clamp(n.x * uLutMeta.x + n.y * uLutMeta.y, -1.0, 1.0);\n      float bins = uLutMeta.z;\n      float texSize = bins + 1.0;\n      float u = ((dotNL * 0.5 + 0.5) * bins + 0.5) / texSize;\n      float v = (clamp(max(s, 0.0) / effBezel, 0.0, 1.0) * bins + 0.5) / texSize;\n      vec2 lutSample = texture(uRimLut, vec2(u, v)).rg;\n      float hA = lutSample.r * saddleDamp;\n      float sA = lutSample.g * saddleDamp;\n      float rimA = hA + sA * (1.0 - hA);\n      if (rimA > 1e-5) {\n        float wh = hA;\n        float ws = sA * (1.0 - hA);\n        vec3 litCol = (uHiColor.rgb * wh + uShColor.rgb * ws) / max(wh + ws, 1e-6);\n        float outA = rimA + alpha * (1.0 - rimA);\n        col = (litCol * rimA + col * alpha * (1.0 - rimA)) / outA;\n        alpha = outA;\n      }\n    }\n  }\n\n  float gA = clamp(alpha * coverage, 0.0, 1.0);\n  vec3 premul = col * gA + shadowRgb * outerShadowA;\n  float outA = clamp(gA + outerShadowA, 0.0, 1.0);\n  fragColor = vec4(premul, outA);\n}\n";
function uo(e) {
	let t = e.getContext("webgl2", {
		alpha: !0,
		antialias: !1,
		depth: !1,
		stencil: !1,
		premultipliedAlpha: !0,
		preserveDrawingBuffer: !0,
		powerPreference: "high-performance"
	});
	if (!t) return null;
	let n = null, r = null, i = null;
	try {
		if (n = co(t, ii, lo), r = t.createVertexArray(), i = t.createTexture(), !r || !i) throw Error("Failed to allocate WebGL2 union resources");
		t.bindTexture(t.TEXTURE_2D, i), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, t.LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE);
	} catch {
		return i && t.deleteTexture(i), r && t.deleteVertexArray(r), n && t.deleteProgram(n.p), null;
	}
	let a = "", o = null;
	return {
		render(s, c, l, u, d, f) {
			if (!n || !r || !i || t.isContextLost()) return !1;
			let p = Math.max(0, f.padCss ?? 0), m = s + p * 2, h = c + p * 2, g = Math.max(2, Math.round(m * f.scale)), _ = Math.max(2, Math.round(h * f.scale)), v = g / m;
			(e.width !== g || e.height !== _) && (e.width = g, e.height = _);
			let y = Math.min(l.r, l.hw, l.hh), b = Math.min(u.r, u.hw, u.hh), x = Math.max(2, Math.min(f.optics.bezel, Math.min(y, b))), S = {
				...f.optics,
				bezel: x
			}, C = 1 / v, w = ia(S, f.lighting, C);
			if (a !== w.key) {
				let e = w.bins + 1, n = e * e;
				o && o.length === n * 4 || (o = new Uint8Array(n * 4));
				for (let e = 0; e < n; e++) {
					let t = e * 4;
					o[t] = Math.round(255 * Math.min(1, Math.max(0, w.hA[e]))), o[t + 1] = Math.round(255 * Math.min(1, Math.max(0, w.sA[e]))), o[t + 2] = 0, o[t + 3] = 255;
				}
				t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, i), t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL, 0), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0), t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, e, e, 0, t.RGBA, t.UNSIGNED_BYTE, o), a = w.key;
			}
			let T = k(f.bodyAlpha, S.thickness), E = Math.min(f.rimAlphaMin, f.bodyAlpha), D = S.profile === "circle" ? 0 : S.profile === "c2squircle" ? 1 : 2;
			return t.viewport(0, 0, g, _), t.clearColor(0, 0, 0, 0), t.clear(t.COLOR_BUFFER_BIT), t.useProgram(n.p), t.bindVertexArray(r), t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, i), t.uniform1i(n.u("uRimLut"), 0), t.uniform2f(n.u("uCanvasPx"), g, _), t.uniform1f(n.u("uScale"), v), t.uniform1f(n.u("uPad"), p), t.uniform4f(n.u("uCapA"), l.cx, l.cy, l.hw, l.hh), t.uniform4f(n.u("uCapB"), u.cx, u.cy, u.hw, u.hh), t.uniform4f(n.u("uGeom"), y, b, d, x), t.uniform4f(n.u("uProfileCfg"), D, S.thickness, T, E), t.uniform4f(n.u("uBody"), f.bodyRgb.r / 255, f.bodyRgb.g / 255, f.bodyRgb.b / 255, f.borderWidth), t.uniform4f(n.u("uScrim"), f.scrimRgb.r / 255, f.scrimRgb.g / 255, f.scrimRgb.b / 255, f.scrimAlpha), t.uniform4f(n.u("uHiColor"), f.lighting.highlight.r / 255, f.lighting.highlight.g / 255, f.lighting.highlight.b / 255, 0), t.uniform4f(n.u("uShColor"), f.lighting.shade.r / 255, f.lighting.shade.g / 255, f.lighting.shade.b / 255, 0), t.uniform4f(n.u("uEdge"), f.edgeRgb.r / 255, f.edgeRgb.g / 255, f.edgeRgb.b / 255, f.edgeAlpha), t.uniform4f(n.u("uLutMeta"), w.cosA, w.sinA, w.bins, f.shadowAlpha ?? 0), t.drawArrays(t.TRIANGLES, 0, 3), !0;
		},
		destroy() {
			i && t.deleteTexture(i), r && t.deleteVertexArray(r), n && t.deleteProgram(n.p), i = null, r = null, n = null;
		}
	};
}
// src/gpu/lire-image.ts
function es() {
	let e = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: !0 });
	onmessage = ({ data: t }) => {
		let n = null;
		try {
			e && (e.canvas.width = t.l, e.canvas.height = t.h, e.drawImage(t.image, 0, 0, t.l, t.h), n = e.getImageData(0, 0, t.l, t.h));
		} catch {}
		t.image.close(), postMessage({
			n: t.n,
			pixels: n
		});
	};
}
var Y, ts = 0, ns = /* @__PURE__ */ new Map(), 
// src/vendor/liquid-glass-web/surface.ts
X = "http://www.w3.org/2000/svg", rs = .5, is = 28, as = null, os = null;
function Z(e) {
	return as ??= document.createElement("canvas"), (os ??= as.getContext("2d", { willReadFrequently: !0 })) ? (as.width = e.width, as.height = e.height, os.putImageData(new ImageData(new Uint8ClampedArray(e.data), e.width, e.height), 0, 0), as.toDataURL("image/png")) : null;
}
var Q = null;
function ss() {
	return Q?.isConnected || ((Q = document.createElementNS(X, "svg")).setAttribute("aria-hidden", "true"), Q.setAttribute("focusable", "false"), Q.setAttribute("data-verre-optique-filtres", ""), Q.style.cssText = "position:fixed;width:0;height:0;overflow:hidden;pointer-events:none", document.body.append(Q)), Q;
}
var $ = (e, t) => {
	for (let [n, r] of Object.entries(t)) e.setAttribute(n, String(r));
}, cs = (e, t) => {
	let n = t ?? {
		x: 0,
		y: 0,
		width: 0,
		height: 0
	};
	$(e, {
		x: n.x,
		y: n.y,
		width: n.width,
		height: n.height
	});
}, ls = (e) => String(Math.round(e * 1e3) / 1e3);
function us(e, t) {
	let n = getComputedStyle(e).borderTopLeftRadius.trim().split(/\s+/)[0] ?? "0", r = Number.parseFloat(n);
	return Number.isFinite(r) ? n.endsWith("%") ? r / 100 * t : r : 0;
}
var ds = (e, t) => t ? e.strength * rs : e.strength;
function ec(e, t, n) {
	let r = ds(e, n), i = e.dispersion > .01 ? function(e) {
		return 1 + y[y.length - 1].offset * function(e) {
			return E(e) * b;
		}(e);
	}(e.dispersion) : 1;
	return {
		bezel: Math.min(e.bezel, t),
		thickness: e.thickness,
		ior: e.ior,
		profile: e.profile,
		minJacobian: e.minJacobian,
		maxMultiplier: Math.max(1, r) * (e.pressCompression && !n ? a.pressOpticalGain : 1) * i
	};
}
var tc = (e) => ({
	angleDeg: e.lightAngleDeg,
	lift: e.lightLift,
	exponent: e.lightExponent,
	backBounce: e.backBounce,
	highlight: e.highlightColor,
	shade: e.shadeColor
});
function nc(e, t) {
	return [
		e.blur > .05 ? `blur(${e.blur.toFixed(2)}px)` : "",
		t ? `url(#${t})` : "",
		Math.abs(e.saturate - 1) > .005 ? `saturate(${e.saturate.toFixed(2)})` : "",
		Math.abs(e.brightness - 1) > .005 ? `brightness(${e.brightness.toFixed(2)})` : "",
		Math.abs(e.contrast - 1) > .005 ? `contrast(${e.contrast.toFixed(2)})` : ""
	].filter(Boolean).join(" ") || "none";
}
var rc = /* @__PURE__ */ new Map(), ic = 16, ac = [
	"--optique-fond",
	"--optique-ombre",
	"--optique-arete",
	"--optique-lumiere-masque",
	"--optique-lumiere-couleur",
	"--optique-corps-masque",
	"--optique-corps-couleur",
	"--optique-lueur-r"
], oc = 0;
function sc(e, t) {
	let n = `presse-verre-optique-${++oc}`, r = t, i = ni(r.props), a = null, s = "", c = /^(input|img|textarea|select|br|hr|video|canvas|iframe)$/i.test(e.tagName) ? null : document.createElement("span");
	c && (c.setAttribute("aria-hidden", "true"), c.setAttribute("data-verre-lueur", ""), e.append(c));
	let l = () => {
		let t = e.offsetWidth, c = e.offsetHeight;
		if (t <= 0 || c <= 0) return;
		let l = window.devicePixelRatio || 1, u = Math.min(us(e, t), t / 2, c / 2), d = i, f = [
			t.toFixed(1),
			c.toFixed(1),
			u.toFixed(1),
			l,
			r.chromium,
			r.reduit,
			JSON.stringify(r.props)
		].join("|");
		if (f === s) return;
		s = f;
		let p = r.chromium ? "refracte" : "eclaire";
		if (e.setAttribute("data-verre-optique", p), e.style.setProperty("--optique-arete", `rgb(${d.edgeRingLight ? "255 255 255" : "15 18 26"} / ${d.edgeRingAlpha.toFixed(2)})`), e.style.setProperty("--optique-ombre", `0 1px 3px rgb(15 20 32 / ${(d.shadowAlpha * .55).toFixed(3)}), 0 8px 22px -6px rgb(15 20 32 / ${d.shadowAlpha.toFixed(3)})`), e.style.setProperty("--optique-lueur-r", `${o(t, c, d.pressCompression).touchGlowRadius}px`), u < 2) {
			e.style.setProperty("--optique-fond", nc(d, null)), e.removeAttribute("data-verre-optique-cuit"), a?.filtre.remove(), a = null;
			return;
		}
		let m = ec(d, u, r.reduit), { lumiere: h, corps: g, lentille: _ } = function(e, t, n, r, i) {
			let a = tc(t), o = JSON.stringify([
				e,
				n,
				a,
				t.tintAlpha,
				t.rimAlphaMin,
				r,
				i
			]), s = rc.get(o);
			if (s) rc.delete(o);
			else if (s = {
				lumiere: function(e, t, n, r, i, a, o) {
					let { alpha: s, color: c } = nt(e, n, r, i), l = it(s, t, a, o), u = it(c, t, !1, o);
					return !l || !u ? null : {
						mask: l,
						color: u
					};
				}(e, 0, n, a, te(r), i, Z),
				corps: function(e, t, n, r, i, a, o, s) {
					return it(rt(e, n, r, i, a, t), t, o, s);
				}(e, 0, n, t.tintAlpha, t.rimAlphaMin, te(r), i, Z),
				lentille: null
			}, i) {
				let t = function(e, t, n) {
					let r = t.bezel <= e ? t : {
						...t,
						bezel: e
					}, i = N(r), { dMax: a, clamped: o } = i, s = a > 0 ? 1 / a : 0, c = Math.max(1, Math.round(e * n)), l = e / c, u = L(c, c);
					for (let t = 0; t < c; t++) for (let n = 0; n < c; n++) {
						let i = (n + .5) * l, a = (t + .5) * l, { distance: d, nx: f, ny: p } = v(i - e, a - e, e, e, e), m = -d, h = m > 0 && m < r.bezel ? P(o, r.bezel, m) : 0;
						R(u, (t * c + n) * 4, -f * h * s, -p * h * s);
					}
					let d = Math.max(1, Math.round(r.bezel * n)), f = r.bezel / d, p = L(ne, d), m = L(d, ne);
					for (let e = 0; e < d; e++) {
						let t = P(o, r.bezel, (e + .5) * f) * s;
						for (let n = 0; n < ne; n++) R(p, (e * ne + n) * 4, 0, t), R(m, (n * d + e) * 4, t, 0);
					}
					let h = L(1, 1);
					return R(h, 0, 0, 0), {
						dMax: a,
						rawMinJacobian: i.rawMinJacobian,
						clampedMinJacobian: i.clampedMinJacobian,
						folded: i.folded,
						corners: {
							tl: u,
							tr: z(u, !0, !1),
							bl: z(u, !1, !0),
							br: z(u, !0, !0)
						},
						edges: {
							top: p,
							bottom: z(p, !1, !0),
							left: m,
							right: z(m, !0, !1)
						},
						neutral: h
					};
				}(e, n, I(r)), i = {
					neutral: t.neutral,
					...t.edges,
					...t.corners
				};
				s.lentille = {
					dMax: t.dMax,
					urls: re.flatMap((e) => {
						let t = Z(i[e]);
						return t ? [[e, t]] : [];
					})
				};
			}
			return rc.set(o, s), rc.size > ic && rc.delete(rc.keys().next().value), s;
		}(u, d, m, l, r.chromium);
		if (h && g && (e.style.setProperty("--optique-lumiere-masque", `url("${h.mask}")`), e.style.setProperty("--optique-lumiere-couleur", `url("${h.color}")`), e.style.setProperty("--optique-corps-masque", `url("${g}")`), e.style.setProperty("--optique-corps-couleur", `rgb(${d.tintColor.r} ${d.tintColor.g} ${d.tintColor.b})`), e.setAttribute("data-verre-optique-cuit", "")), !_) {
			a?.filtre.remove(), a = null, e.style.setProperty("--optique-fond", nc(d, null));
			return;
		}
		(a ??= function(e) {
			let t = document.createElementNS(X, "filter");
			$(t, {
				id: e,
				filterUnits: "userSpaceOnUse",
				primitiveUnits: "userSpaceOnUse",
				"color-interpolation-filters": "sRGB",
				x: 0,
				y: 0,
				width: 0,
				height: 0
			});
			let n = {}, r = document.createElementNS(X, "feMerge");
			r.setAttribute("result", "carte");
			for (let e of re) {
				let i = document.createElementNS(X, "feImage");
				$(i, {
					preserveAspectRatio: "none",
					result: e
				}), t.append(i), n[e] = i;
				let a = document.createElementNS(X, "feMergeNode");
				a.setAttribute("in", e), r.append(a);
			}
			t.append(r);
			let i = document.createElementNS(X, "feDisplacementMap");
			return $(i, {
				in: "SourceGraphic",
				in2: "carte",
				scale: 0,
				xChannelSelector: "R",
				yChannelSelector: "G"
			}), t.append(i), ss().append(t), {
				filtre: t,
				parties: n,
				deplacement: i
			};
		}(n)).filtre.isConnected || ss().append(a.filtre);
		for (let [e, t] of _.urls) a.parties[e].setAttribute("href", t);
		let y = function(e, t, n, r) {
			if (r > n + 1e-6) throw RangeError(`bezel ${r}px exceeds corner radius ${n}px (b <= R)`);
			if (n > Math.min(e, t) / 2 + 1e-6) throw RangeError(`radius ${n}px exceeds half the short side of ${e}x${t}`);
			let i = {
				x: 0,
				y: 0,
				width: e,
				height: t
			}, a = e - 2 * n > ie, o = t - 2 * n > ie;
			return {
				region: i,
				neutral: { ...i },
				edges: {
					top: a ? {
						x: 0,
						y: 0,
						width: e,
						height: r
					} : null,
					bottom: a ? {
						x: 0,
						y: t - r,
						width: e,
						height: r
					} : null,
					left: o ? {
						x: 0,
						y: 0,
						width: r,
						height: t
					} : null,
					right: o ? {
						x: e - r,
						y: 0,
						width: r,
						height: t
					} : null
				},
				corners: {
					tl: {
						x: 0,
						y: 0,
						width: n,
						height: n
					},
					tr: {
						x: e - n,
						y: 0,
						width: n,
						height: n
					},
					bl: {
						x: 0,
						y: t - n,
						width: n,
						height: n
					},
					br: {
						x: e - n,
						y: t - n,
						width: n,
						height: n
					}
				}
			};
		}(t, c, u, m.bezel);
		cs(a.filtre, y.region), cs(a.parties.neutral, y.neutral);
		for (let [e, t] of Object.entries(y.edges)) cs(a.parties[e], t);
		for (let [e, t] of Object.entries(y.corners)) cs(a.parties[e], t);
		a.deplacement.setAttribute("scale", ls(2 * _.dMax * Math.max(0, ds(d, r.reduit)))), e.style.setProperty("--optique-fond", nc(d, n));
	}, u = new ResizeObserver(l);
	return u.observe(e, { box: "border-box" }), l(), {
		regler(e) {
			r = e, i = ni(e.props), l();
		},
		get config() {
			return i;
		},
		detruire() {
			u.disconnect(), a?.filtre.remove(), c?.remove();
			for (let t of ac) e.style.removeProperty(t);
			e.removeAttribute("data-verre-optique"), e.removeAttribute("data-verre-optique-cuit");
		}
	};
}
var cc = () => ri("verre-fusion", () => uo(document.createElement("canvas"))), lc = /* @__PURE__ */ new Set();
function uc(e) {
	let t = ++oc, n = `presse-verre-fusion-${t}`, r = `presse-verre-masque-${t}`, i = [], a = 0, o = ni(), s = !1, c = !1, l = document.createElement("div");
	l.setAttribute("aria-hidden", "true"), l.setAttribute("data-verre-union", ""), l.hidden = !0;
	let u = document.createElement("div");
	u.setAttribute("data-verre-union-fond", "");
	let d = document.createElement("canvas");
	d.setAttribute("data-verre-union-surface", ""), l.append(u, d), e.append(l);
	let f = document.createElementNS(X, "mask");
	$(f, {
		id: r,
		maskUnits: "userSpaceOnUse",
		maskContentUnits: "userSpaceOnUse",
		x: 0,
		y: 0,
		width: 0,
		height: 0
	});
	let p = document.createElementNS(X, "path");
	p.setAttribute("fill", "#fff"), f.append(p), ss().append(f);
	let m = null, h = () => {
		if (m) return m;
		let e = document.createElementNS(X, "filter");
		$(e, {
			id: n,
			filterUnits: "userSpaceOnUse",
			primitiveUnits: "userSpaceOnUse",
			"color-interpolation-filters": "sRGB"
		});
		let t = document.createElementNS(X, "feFlood");
		$(t, {
			"flood-color": "rgb(128,128,128)",
			"flood-opacity": 1,
			result: "neutre"
		});
		let r = document.createElementNS(X, "feImage");
		$(r, {
			preserveAspectRatio: "none",
			result: "barre"
		});
		let i = document.createElementNS(X, "feImage");
		$(i, {
			preserveAspectRatio: "none",
			result: "orbe"
		});
		let a = document.createElementNS(X, "feMerge");
		a.setAttribute("result", "carte");
		for (let e of [
			"neutre",
			"barre",
			"orbe"
		]) {
			let t = document.createElementNS(X, "feMergeNode");
			t.setAttribute("in", e), a.append(t);
		}
		let o = document.createElementNS(X, "feDisplacementMap");
		return $(o, {
			in: "SourceGraphic",
			in2: "carte",
			xChannelSelector: "R",
			yChannelSelector: "G"
		}), e.append(t, r, i, a, o), ss().append(e), m = {
			filtre: e,
			barre: r,
			orbe: i,
			deplacement: o
		};
	}, g, _ = null, v = "aucun", y = null, b = 0, x = [], S = (e) => {
		u.style.setProperty("--optique-fond", nc(o, e ? n : null));
	}, C = () => e.closest("[data-verre-encre-etat]")?.getAttribute("data-verre-encre-etat") ?? "", w = (e, t) => {
		let n = Math.min(e.r, e.hw, e.hh, t.r, t.hw, t.hh);
		return {
			optique: ec(o, n, c),
			force: ds(o, c)
		};
	}, T = (e, t, n, r) => {
		let i = window.devicePixelRatio || 1, { optique: s } = w(n, r), c = o, l = C(), u = l === "clair" ? {
			r: 12,
			g: 16,
			b: 26
		} : l === "sombre" ? {
			r: 250,
			g: 251,
			b: 254
		} : c.tintColor, f = {
			optics: s,
			lighting: tc(c),
			bodyRgb: u,
			bodyAlpha: c.tintAlpha,
			rimAlphaMin: c.rimAlphaMin,
			scrimRgb: {
				r: 0,
				g: 0,
				b: 0
			},
			scrimAlpha: 0,
			edgeRgb: c.edgeRingLight ? {
				r: 255,
				g: 255,
				b: 255
			} : {
				r: 15,
				g: 18,
				b: 26
			},
			edgeAlpha: c.edgeRingAlpha,
			borderWidth: +(c.edgeRingAlpha > .005),
			shadowAlpha: c.shadowAlpha,
			padCss: is,
			scale: te(i)
		};
		if (g === void 0 && (g = uo(d)), g?.render(e, t, n, r, a, f)) return;
		let p = function(e, t, n, r, i, a) {
			let o = Math.max(0, a.padCss ?? 0), s = e + o * 2, c = t + o * 2, l = Math.max(2, Math.round(s * a.scale)), u = Math.max(2, Math.round(c * a.scale)), d = s / l, f = c / u, p = .5 * (d + f), m = new Uint8ClampedArray(l * u * 4), h = {
				...n,
				r: Math.min(n.r, n.hw, n.hh)
			}, g = {
				...r,
				r: Math.min(r.r, r.hw, r.hh)
			}, _ = Math.min(h.r, g.r), v = Math.max(2, Math.min(a.optics.bezel, _)), y = {
				...a.optics,
				bezel: v
			}, b = ia(y, a.lighting, p), x = ea / v, S = ta * .5, C = k(a.bodyAlpha, y.thickness), w = Math.min(a.rimAlphaMin, a.bodyAlpha), { bodyRgb: T, scrimRgb: E, scrimAlpha: D, edgeRgb: O, edgeAlpha: A, borderWidth: j, lighting: M, shadowAlpha: N = 0 } = a, P = M.highlight, F = M.shade, te = N > .001, I = T.r, L = T.g, R = T.b, z = Math.max(w, 1 - Math.exp(-C * y.thickness));
			if (D > .005) {
				let e = D + z * (1 - D);
				e > 1e-6 && (I = (E.r * D + I * z * (1 - D)) / e, L = (E.g * D + L * z * (1 - D)) / e, R = (E.b * D + R * z * (1 - D)) / e), z = e;
			}
			let ne = Math.round(I), re = Math.round(L), ie = Math.round(R), ae = Math.round(255 * q(z)), B = p * .5, oe = v + B;
			for (let e = 0; e < u; e++) {
				let t = (e + .5) * f - o;
				for (let n = 0; n < l; n++) {
					let r = (n + .5) * d - o, { dist: a, gx: s, gy: c } = ci(r, t, h, g, i), u = q(.5 - a / p);
					if (u <= 0) {
						if (!te || a > 30) continue;
						let o = J(r, t - 1, h, g, i), s = J(r, t - 6, h, g, i), c = aa(o, 1.5) * (N * .52), u = q(c + aa(s, 9) * (N * .72) * (1 - c));
						if (u <= 1 / 510) continue;
						let d = (e * l + n) * 4;
						m[d] = 15, m[d + 1] = 20, m[d + 2] = 32, m[d + 3] = Math.round(255 * u);
						continue;
					}
					let f = (e * l + n) * 4, _ = -a;
					if (_ >= oe && u >= .999) {
						m[f] = ne, m[f + 1] = re, m[f + 2] = ie, m[f + 3] = ae;
						continue;
					}
					let k = 0, M = 0, I = 0, L = 0;
					if (j > 0 && A > .005 && _ - B < j) {
						let e = A * (Math.max(0, Math.min(j, _ + B) - Math.max(0, _ - B)) / p);
						e > 1e-5 && (k = O.r, M = O.g, I = O.b, L = e);
					}
					let R = ee(y, Math.min(Math.max(_, 0) + j, v)), z = Math.max(w, 1 - Math.exp(-C * R));
					if (z > 1e-5) {
						let e = z + L * (1 - z);
						e > 1e-6 && (k = (T.r * z + k * L * (1 - z)) / e, M = (T.g * z + M * L * (1 - z)) / e, I = (T.b * z + I * L * (1 - z)) / e), L = e;
					}
					if (D > .005) {
						let e = D + L * (1 - D);
						e > 1e-6 && (k = (E.r * D + k * L * (1 - D)) / e, M = (E.g * D + M * L * (1 - D)) / e, I = (E.b * D + I * L * (1 - D)) / e), L = e;
					}
					if (_ < v) {
						let e = Math.hypot(s, c);
						if (e > 1e-4) {
							let t = s / e, n = c / e, r = e >= .75 ? 1 : e <= .15 ? 0 : (e - .15) / .6, i = Math.max(-1, Math.min(1, t * b.cosA + n * b.sinA)), a = Math.max(0, Math.min(63.9999, Math.max(0, _) * x)), o = Math.max(0, Math.min(63.9999, (i + 1) * S)), l = a | 0, u = o | 0, d = a - l, f = o - u, p = l * 65 + u, m = p + 65, h = b.hA[p] + (b.hA[p + 1] - b.hA[p]) * f, g = b.hA[m] + (b.hA[m + 1] - b.hA[m]) * f, v = b.sA[p] + (b.sA[p + 1] - b.sA[p]) * f, y = b.sA[m] + (b.sA[m + 1] - b.sA[m]) * f, C = (h + (g - h) * d) * r, w = (v + (y - v) * d) * r, T = C + w * (1 - C);
							if (T > 1e-5) {
								let e = w * (1 - C), t = C + e, n = (P.r * C + F.r * e) / t, r = (P.g * C + F.g * e) / t, i = (P.b * C + F.b * e) / t, a = T + L * (1 - T);
								k = (n * T + k * L * (1 - T)) / a, M = (r * T + M * L * (1 - T)) / a, I = (i * T + I * L * (1 - T)) / a, L = a;
							}
						}
					}
					let V = q(L * u);
					if (te && u < .999) {
						let e = J(r, t - 1, h, g, i), n = J(r, t - 6, h, g, i), a = aa(e, 1.5) * (N * .52), o = q(a + aa(n, 9) * (N * .72) * (1 - a)) * (1 - u), s = q(V + o);
						s > 1e-6 && (m[f] = Math.round((k * V + 15 * o) / s), m[f + 1] = Math.round((M * V + 20 * o) / s), m[f + 2] = Math.round((I * V + 32 * o) / s), m[f + 3] = Math.round(255 * s));
					} else m[f] = Math.round(k), m[f + 1] = Math.round(M), m[f + 2] = Math.round(I), m[f + 3] = Math.round(255 * V);
				}
			}
			return {
				width: l,
				height: u,
				data: m
			};
		}(e, t, n, r, a, f);
		(d.width !== p.width || d.height !== p.height) && (d.width = p.width, d.height = p.height), d.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
	}, E = (e, t, n, r) => {
		let { optique: i, force: a } = w(n, r);
		if (!s || a <= .01) {
			S(!1), v = "aucun";
			return;
		}
		let o = h(), c = window.devicePixelRatio || 1, [l, u] = n.cx <= r.cx ? [n, r] : [r, n], d = [
			l.hw,
			l.hh,
			u.hw,
			u.hh,
			i.profile,
			i.bezel,
			i.thickness,
			i.ior,
			i.minJacobian,
			i.maxMultiplier ?? 1,
			I(c)
		].map((e) => typeof e == "number" ? e.toFixed(3) : e).join("|");
		if (!y || y.cle !== d) {
			let e = I(c), t = ui(l.hw * 2, l.hh * 2, l.r, i, e), n = ui(u.hw * 2, u.hh * 2, u.r, i, e), r = Z(t.tile), a = Z(n.tile);
			if (!r || !a) return;
			y = {
				cle: d,
				barre: r,
				orbe: a,
				dMax: Math.max(t.dMax, n.dMax)
			};
		}
		$(o.filtre, {
			x: 0,
			y: 0,
			width: e.toFixed(2),
			height: t.toFixed(2)
		}), (v !== "mouvement" || o.barre.getAttribute("href") !== y.barre) && (o.barre.setAttribute("href", y.barre), o.orbe.setAttribute("href", y.orbe)), $(o.barre, {
			x: (l.cx - l.hw).toFixed(2),
			y: (l.cy - l.hh).toFixed(2),
			width: (l.hw * 2).toFixed(2),
			height: (l.hh * 2).toFixed(2)
		}), $(o.orbe, {
			x: (u.cx - u.hw).toFixed(2),
			y: (u.cy - u.hh).toFixed(2),
			width: (u.hw * 2).toFixed(2),
			height: (u.hh * 2).toFixed(2)
		});
		let f = 2 * y.dMax * Math.max(0, a);
		o.deplacement.setAttribute("scale", ls(f)), S(f > .05), v = "mouvement";
	}, D = () => {
		let e = _;
		if (!e) return;
		T(e.w, e.h, e.a, e.b);
		let { optique: t, force: n } = w(e.a, e.b);
		if (!s || n <= .01) {
			S(!1), v = "aucun";
			return;
		}
		let r = h(), { tile: i, dMax: o } = di(e.w, e.h, e.a, e.b, a, t, I(window.devicePixelRatio || 1)), c = Z(i);
		if (!c) return;
		let l = e.w.toFixed(2), u = e.h.toFixed(2);
		$(r.filtre, {
			x: 0,
			y: 0,
			width: l,
			height: u
		}), $(r.barre, {
			x: 0,
			y: 0,
			width: l,
			height: u,
			href: c
		}), $(r.orbe, {
			x: 0,
			y: 0,
			width: 0,
			height: 0
		});
		let d = 2 * o * Math.max(0, n);
		r.deplacement.setAttribute("scale", ls(d)), S(d > .05), v = "repos";
	}, O = () => {
		for (let e of x) e.removeAttribute("data-verre-fondu");
		x = [];
	}, A = () => {
		e.removeAttribute("data-verre-fusion-etat"), l.hidden = !0, O(), _ = null, v = "aucun", b && clearTimeout(b), b = 0;
	}, j = () => {
		if (a <= 0 || i.length < 2) return A();
		let t = e.clientWidth, n = e.clientHeight;
		if (t <= 4 || n <= 4) return A();
		let o = e.getBoundingClientRect(), s = o.left + e.clientLeft, c = o.top + e.clientTop, d = [];
		for (let e of i) {
			let t = e.getBoundingClientRect();
			if (t.width <= 4 || t.height <= 4) continue;
			let n = t.width / 2, r = t.height / 2;
			d.push({
				el: e,
				c: {
					cx: t.left - s + n,
					cy: t.top - c + r,
					hw: n,
					hh: r,
					r: Math.max(2, Math.min(us(e, t.width), n, r))
				}
			});
		}
		if (d.length < 2) return A();
		let m = [d[0], d[1]], h = 1e400;
		for (let e = 0; e < d.length; e++) for (let t = e + 1; t < d.length; t++) {
			let [n, r] = d[e].c.cx <= d[t].c.cx ? [d[e], d[t]] : [d[t], d[e]], i = r.c.cx - r.c.hw - (n.c.cx + n.c.hw);
			i < h && (h = i, m = [n, r]);
		}
		let [g, v] = m, y = li(g.c, v.c, a);
		if (!y) return A();
		if (e.setAttribute("data-verre-fusion-etat", "fondu"), l.hidden = !1, !x.includes(g.el) || !x.includes(v.el)) {
			O(), x = [g.el, v.el];
			for (let e of x) e.setAttribute("data-verre-fondu", "");
		}
		let S = window.devicePixelRatio || 1, w = C(), k = _;
		if (!(!k || k.encre !== w || Math.abs(k.dpr - S) > .01 || Math.abs(k.k - a) > .05 || Math.abs(k.w - t) > .05 || Math.abs(k.h - n) > .05 || Math.abs(k.a.cx - g.c.cx) > .02 || Math.abs(k.a.cy - g.c.cy) > .02 || Math.abs(k.b.cx - v.c.cx) > .02 || Math.abs(k.b.cy - v.c.cy) > .02 || Math.abs(k.a.hw - g.c.hw) > .05 || Math.abs(k.b.hw - v.c.hw) > .05 || Math.abs(k.a.r - g.c.r) > .1 || Math.abs(k.b.r - v.c.r) > .1)) return;
		_ = {
			w: t,
			h: n,
			dpr: S,
			k: a,
			encre: w,
			a: g.c,
			b: v.c
		}, f.setAttribute("width", t.toFixed(2)), f.setAttribute("height", n.toFixed(2)), p.setAttribute("d", y.path);
		let ee = `url(#${r})`;
		u.style.setProperty("-webkit-mask-image", ee), u.style.setProperty("mask-image", ee), T(t, n, g.c, v.c), E(t, n, g.c, v.c), b && clearTimeout(b), b = window.setTimeout(() => {
			b = 0, D();
		}, 65);
	}, M = 0, N = 0, P = () => {
		N = 0, j(), M > 0 && (N = requestAnimationFrame(P));
	}, F = (e) => {
		i.includes(e.target) && (M++, N ||= requestAnimationFrame(P));
	}, L = (e) => {
		i.includes(e.target) && (M = Math.max(0, M - 1), N ||= requestAnimationFrame(P));
	};
	e.addEventListener("transitionrun", F), e.addEventListener("transitionend", L), e.addEventListener("transitioncancel", L);
	let R = new ResizeObserver(() => j());
	return R.observe(e), addEventListener("resize", j), lc.add(j), {
		regler(e, t, n, r, l) {
			let u = JSON.stringify(n) !== JSON.stringify(o) || r !== s || l !== c || t !== a;
			for (let t of i) e.includes(t) || R.unobserve(t);
			for (let t of e) i.includes(t) || R.observe(t);
			i = e, a = t, o = n, s = r, c = l, u && (y = null, _ = null), j();
		},
		suivre: j,
		detruire() {
			A(), R.disconnect(), lc.delete(j), removeEventListener("resize", j), e.removeEventListener("transitionrun", F), e.removeEventListener("transitionend", L), e.removeEventListener("transitioncancel", L), N && cancelAnimationFrame(N), g?.destroy(), l.remove(), f.remove(), m?.filtre.remove();
		}
	};
}
var dc = 64, el = /* @__PURE__ */ new WeakMap(), tl = /* @__PURE__ */ new WeakMap(), nl = 250, rl = /* @__PURE__ */ new Set(), il = null;
function al(e, t, n) {
	if (!(il ??= document.createElement("canvas").getContext("2d", { willReadFrequently: !0 }))) return null;
	Object.assign(il.canvas, {
		width: t,
		height: n
	});
	try {
		return il.drawImage(e, 0, 0, t, n), il.getImageData(0, 0, t, n);
	} catch {
		return il = null, null;
	}
}
function ol(e, t, n) {
	let r = e.getBoundingClientRect(), i = e instanceof HTMLImageElement ? e.naturalWidth : e instanceof HTMLVideoElement ? e.videoWidth : e.width, a = e instanceof HTMLImageElement ? e.naturalHeight : e instanceof HTMLVideoElement ? e.videoHeight : e.height;
	if (r.width <= 0 || r.height <= 0 || i <= 0 || a <= 0) return null;
	let o = e instanceof HTMLCanvasElement ? "fill" : getComputedStyle(e).objectFit, s = i / r.width, c = a / r.height, l = 0, u = 0;
	if (o === "cover" || o === "contain") {
		let e = o === "cover" ? Math.max(r.width / i, r.height / a) : Math.min(r.width / i, r.height / a);
		s = c = 1 / e, l = (r.width - i * e) / 2, u = (r.height - a * e) / 2;
	}
	let f = (t - r.left - l) * s, p = (n - r.top - u) * c;
	if (f < 0 || p < 0 || f >= i || p >= a) return null;
	let m = function(e, t, n) {
		let r = Math.min(1, dc / Math.max(t, n)), i = Math.max(1, Math.round(t * r)), a = Math.max(1, Math.round(n * r));
		if (!(e instanceof HTMLImageElement)) {
			let t = tl.get(e);
			if (t || tl.set(e, t = {
				image: void 0,
				lue: -1e400,
				attendue: !1,
				neuve: !1
			}), t.neuve && (t.neuve = !1, t.lue = performance.now()), t.attendue || performance.now() - t.lue < nl) return t.image;
			let n = t, r = function(e, t, n) {
				let r = function() {
					if (Y !== void 0) return Y;
					if (typeof Worker > "u" || typeof OffscreenCanvas > "u" || typeof VideoFrame > "u") return Y = null;
					try {
						let e = URL.createObjectURL(new Blob([`(${es})()`], { type: "text/javascript" }));
						Y = new Worker(e), URL.revokeObjectURL(e);
					} catch {
						return Y = null;
					}
					return Y.onmessage = ({ data: e }) => {
						ns.get(e.n)?.(e.pixels), ns.delete(e.n);
					}, Y.onerror = () => {
						Y = null;
						for (let e of ns.values()) e(null);
						ns.clear();
					}, Y;
				}();
				if (!r) return null;
				let i;
				try {
					i = e instanceof HTMLVideoElement ? new VideoFrame(e) : new VideoFrame(e, { timestamp: 0 });
				} catch {
					return Promise.resolve(null);
				}
				return new Promise((e) => {
					let a = ++ts;
					ns.set(a, e), r.postMessage({
						n: a,
						image: i,
						l: t,
						h: n
					}, [i]);
				});
			}(e, i, a);
			return r ? (t.attendue = !0, r.then((e) => {
				Object.assign(n, {
					image: e,
					attendue: !1,
					neuve: !0
				}), rl.forEach((e) => e());
			}), t.image) : (t.lue = performance.now(), t.image = al(e, i, a));
		}
		let o = e.currentSrc || e.src, s = el.get(e);
		if (s?.src === o) return s.image;
		let c = {
			src: o,
			image: void 0
		};
		el.set(e, c), d(e, {
			resizeWidth: i,
			resizeHeight: a
		}).then((e) => {
			c.image = al(e, i, a), e.close();
		}).catch(() => c.image = null).then(() => rl.forEach((e) => e()));
	}(e, i, a);
	if (!m) return m;
	let h = 4 * (Math.floor(p / a * m.height) * m.width + Math.floor(f / i * m.width)), g = m.data;
	return g[h + 3] > 20 ? [
		g[h],
		g[h + 1],
		g[h + 2]
	] : null;
}
var sl = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/;
function cl(e) {
	let t = sl.exec(getComputedStyle(e).backgroundColor);
	return t && (t[4] === void 0 ? 1 : t[4].endsWith("%") ? Number.parseFloat(t[4]) / 100 : Number(t[4])) >= .9 ? [
		Number(t[1]),
		Number(t[2]),
		Number(t[3])
	] : null;
}
function ll(e) {
	let t = [], n = .18, r = {
		committed: null,
		candidate: null,
		candidateSince: null
	}, i = 0, a = 0, o = 0, s = 0, c = -1e400, l = () => {
		if (a = 0, c = performance.now(), !t.length) return;
		let o = function(e, t) {
			let n = (n) => e.some((e) => e.contains(n)) || n.closest("[data-verre-union], [data-verre-lueur]") != null || t.contains(n) && n !== t && n.closest("[data-verre]") != null, r = [], i = !1;
			for (let t of e) {
				let e = t.getBoundingClientRect();
				if (!(e.width < 10 || e.height < 10)) for (let t of [.28, .72]) for (let a = 0; a < 5; a++) {
					let o = e.left + (a + .5) / 5 * e.width, s = e.top + e.height * t;
					if (o < 0 || s < 0 || o >= innerWidth || s >= innerHeight) continue;
					let c = null;
					for (let e of document.elementsFromPoint(o, s)) if (!n(e)) {
						if (e instanceof HTMLImageElement || e instanceof HTMLVideoElement || e instanceof HTMLCanvasElement) {
							let t = ol(e, o, s);
							if (t === void 0) {
								i = !0;
								break;
							}
							c = t;
						}
						if (c ??= cl(e)) break;
					}
					r.push(c ?? cl(document.body) ?? cl(document.documentElement) ?? [
						255,
						255,
						255
					]);
				}
			}
			return i ? null : r;
		}(t, e);
		if (!o?.length) return;
		let s = r.committed ?? void 0, l = function(e, t) {
			let n = e.length > 0 ? e : [[
				14,
				18,
				28
			]], r = t?.polaritySamples && t.polaritySamples.length > 0 ? t.polaritySamples : n, i = io(t?.baseTintAlpha ?? .18), a = t?.targetContrast ?? to, o = n.map(sa), s = Math.max(...o) - Math.min(...o), c = r.reduce((e, t) => e + sa(t), 0) / r.length, l;
			l = t?.forcedPolarity ? t.forcedPolarity : t?.previousPolarity === "light" ? c > .56 ? "dark" : "light" : t?.previousPolarity === "dark" ? c < .24 ? "light" : "dark" : c >= ro ? "dark" : "light";
			let u = t?.forcedPolarity ? t?.baseTintRgb ?? (l === "light" ? da : eo) : l === "light" ? da : eo, d = function(e, t, n, r, i) {
				let a = e === "light" ? la : ua, o = e === "light" ? da : eo, s = sa(a), c = oo(s, o, 0, n, r, t);
				if (c.worst >= i) return {
					polarity: e,
					fgRgb: a,
					scrimRgb: o,
					scrimAlpha: 0,
					totalPlateauAlpha: r,
					worstContrast: c.worst,
					meanContrast: c.mean
				};
				let l = io((no - r) / Math.max(.05, 1 - r)), u = 0, d = l;
				for (let e = 0; e < 24; e++) {
					let e = .5 * (u + d), { worst: a } = oo(s, o, e, n, r, t);
					a >= i ? d = e : u = e;
				}
				let f = +d.toFixed(3), p = oo(s, o, f, n, r, t);
				return {
					polarity: e,
					fgRgb: a,
					scrimRgb: o,
					scrimAlpha: f,
					totalPlateauAlpha: io(r + f * (1 - r)),
					worstContrast: p.worst,
					meanContrast: p.mean
				};
			}(l, n, u, i, a), f = d.scrimAlpha < .01 ? 0 : Math.ceil(d.scrimAlpha * 50) / 50, p = +(.22 + .44 * io((s - .18) / .55)).toFixed(2);
			return {
				polarity: d.polarity,
				foregroundRgb: d.fgRgb,
				scrimRgb: d.scrimRgb,
				totalPlateauAlpha: +d.totalPlateauAlpha.toFixed(3),
				scrimAlpha: +f.toFixed(2),
				guardAlpha: p,
				worstContrast: +d.worstContrast.toFixed(2),
				meanContrast: +d.meanContrast.toFixed(2),
				luminanceSpread: +s.toFixed(3)
			};
		}(o, {
			baseTintAlpha: n,
			previousPolarity: s
		});
		r = so(r, l.polarity, performance.now()).state;
		let d = r.committed;
		if (d) {
			let t = d === "light" ? "clair" : "sombre";
			e.getAttribute("data-verre-encre-etat") !== t && (e.setAttribute("data-verre-encre-etat", t), lc.forEach((e) => e())), d === l.polarity && (e.style.setProperty("--optique-voile", l.scrimRgb.join(" ")), e.style.setProperty("--optique-voile-alpha", String(l.scrimAlpha)));
		}
		r.candidate && !i && (i = window.setTimeout(() => {
			i = 0, u();
		}, 230));
	}, u = () => {
		if (a || s) return;
		let e = 100 - (performance.now() - c);
		e <= 0 ? a = requestAnimationFrame(l) : s = window.setTimeout(() => {
			s = 0, a = requestAnimationFrame(l);
		}, e);
	}, d = (e) => {
		(e.target instanceof HTMLImageElement || e.target instanceof HTMLVideoElement) && u();
	};
	return addEventListener("scroll", u, {
		capture: !0,
		passive: !0
	}), addEventListener("resize", u), document.addEventListener("load", d, !0), rl.add(u), {
		regler(e, r, i) {
			t = e, n = r, i && !o && (o = window.setInterval(u, 300)), !i && o && (clearInterval(o), o = 0), u();
		},
		detruire() {
			removeEventListener("scroll", u, { capture: !0 }), removeEventListener("resize", u), document.removeEventListener("load", d, !0), rl.delete(u), a && cancelAnimationFrame(a), i && clearTimeout(i), s && clearTimeout(s), o && clearInterval(o), e.removeAttribute("data-verre-encre-etat"), e.style.removeProperty("--optique-voile"), e.style.removeProperty("--optique-voile-alpha");
		}
	};
}
export { cc as chaufferFusion, ll as monterEncre, uc as monterFusion, sc as monterSurface };
