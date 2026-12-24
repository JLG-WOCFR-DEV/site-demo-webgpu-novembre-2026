// src/vendor/liquid-glass-web/core/motion.ts
var e = {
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
}, t = (e) => Number.isFinite(e) ? Math.min(1, Math.max(0, e)) : 0;
function n(e, n, r) {
	if (!Number.isFinite(e) || !Number.isFinite(n) || !Number.isFinite(r)) return 0;
	if (n === e) return r < e ? 0 : 1;
	let i = t((r - e) / (n - e));
	return i * i * (3 - 2 * i);
}
function r(e, t = 0) {
	let n = Number.isFinite(e) ? e : .36, r = Number.isFinite(t) ? t : 0, i = Math.max(.08, Math.min(1.5, n)), a = Math.max(-.35, Math.min(.45, r)), o = 2 * Math.PI / i, s = a >= 0 ? 1 - a : 1 / (1 + a), c = o * o, l = 2 * s * o;
	return {
		type: "spring",
		stiffness: Number(c.toFixed(2)),
		damping: Number(l.toFixed(2)),
		mass: 1
	};
}
r(.22, 0), r(.36, 0), r(.42, .14), r(.34, .18), r(.38, .08), r(.48, .1);
var i = {
	rubberbandCoeff: .36,
	tabRubberbandDim: 10,
	controlRubberbandDim: 10,
	flickDeceleration: .985,
	maxReleaseVelocity: 1800,
	pressOpticalGain: 1.12,
	sminMergeRadiusPx: 22
};
function a(e, r, a = !0) {
	let o = Math.sqrt(Math.max(1, e) * Math.max(1, r)), s = n(0, 1, t((o - 28) / 152));
	return {
		pressScale: Number((.945 + s * (.988 - .945)).toFixed(4)),
		maxVelocityStretch: Number((.085 - s * .07).toFixed(4)),
		crossAxisRatio: .48,
		pressOpticalGain: a ? i.pressOpticalGain : 1,
		touchGlowRadius: Number(Math.max(34, Math.min(92, o * 1.15)).toFixed(1))
	};
}
var o = (e, t, n, r) => Number.isFinite(e) ? Math.min(n, Math.max(t, e)) : r, s = 64, c = /* @__PURE__ */ new Map();
function l(t, n) {
	if (!t && n) return n;
	let i = t?.preset ?? n?.preset ?? "snappy", a = i === "snappy" || i === "smooth" || i === "bouncy" ? i : "snappy", l = t?.preset !== void 0 && t.preset !== n?.preset ? e[a] : n ?? e[a], u = o(t?.response ?? l.response, .2, .7, l.response), d = o(t?.bounce ?? l.bounce, 0, .45, l.bounce), f = o(t?.elasticity ?? l.elasticity, 0, 1.5, l.elasticity);
	if (n && n.preset === a && n.response === u && n.bounce === d && n.elasticity === f) return n;
	let p = `${a}|${u}|${d}|${f}`, m = c.get(p);
	if (m) return m;
	let h = u / e.snappy.response, g = {
		preset: a,
		response: u,
		bounce: d,
		elasticity: f,
		springs: {
			micro: r(.22 * h, 0),
			snappy: r(u, 0),
			interactive: r(.42 * h, d),
			loupeLift: r(.34 * h, Math.min(.45, .18 / .14 * d)),
			loupeSettle: r(.38 * h, Math.min(.45, .08 / .14 * d)),
			morph: r(.48 * h, Math.min(.45, .1 / .14 * d))
		}
	};
	if (c.size >= s) {
		let e = c.keys().next().value;
		e !== void 0 && c.delete(e);
	}
	return c.set(p, g), g;
}
var u = l(), d = [
	"top",
	"bottom",
	"left",
	"right",
	"tl",
	"tr",
	"bl",
	"br"
];
function f(e) {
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
}
function p(e) {
	return "alpha" in e ? (t, n, r, i) => {
		let a = e.alpha[n * e.size + t];
		r[i] = a, r[i + 1] = a, r[i + 2] = a;
	} : (t, n, r, i) => {
		let a = (n * e.size + t) * 3;
		r[i] = e.rgb[a], r[i + 1] = e.rgb[a + 1], r[i + 2] = e.rgb[a + 2];
	};
}
function m(e, t, n, r, i, a, o) {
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
}
function h(e, t = 1, n = 0) {
	let { size: r, slice: i, radius: a } = e, o = a / i, s = f(e), c = !("alpha" in e), l = (e, t) => Math.max(Math.abs(e.r - t.r), Math.abs(e.g - t.g), Math.abs(e.b - t.b)), u = Math.max(0, Math.min(i, Math.floor((a - t) / o + 1e-9))), d = s(i, i), h = 0;
	for (let e = u; e < i; e++) h = Math.max(h, l(s(e, i), d), l(s(r - 1 - e, i), d));
	let g = Math.ceil(n / o - 1e-9) + 1, _ = p(e), v = (e, t, n, r, i) => m(_, e, t, n, r, i, c);
	return {
		radius: a,
		band: u * o,
		face: d,
		cut: h,
		inset: n,
		pad: g * o,
		tiles: {
			top: v(i, 0, 1, i, { top: g }),
			bottom: v(i, i + 1, 1, i, { bottom: g }),
			left: u > 0 ? v(0, i, u, 1, { left: g }) : null,
			right: u > 0 ? v(r - u, i, u, 1, { right: g }) : null,
			tl: v(0, 0, i, i, {
				top: g,
				left: g
			}),
			tr: v(i + 1, 0, i, i, {
				top: g,
				right: g
			}),
			bl: v(0, i + 1, i, i, {
				bottom: g,
				left: g
			}),
			br: v(i + 1, i + 1, i, i, {
				bottom: g,
				right: g
			})
		}
	};
}
var g = (e) => String(+e.toFixed(4)), _ = "x=\"-50%\" y=\"-50%\" width=\"200%\" height=\"200%\"";
function v(e, { radius: t, band: n, inset: r, pad: i }) {
	let a = g(t + i), o = g(n + i), s = g(r - i), c = g(t + r), l = g(n + r);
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
function y(e, t, n = !1) {
	let { r, g: i, b: a } = e.face, o = `<rect ${_} fill="rgb(${r},${i},${a})"/>${d.filter((n) => t[n] && (e.band > 0 || n !== "left" && n !== "right")).map((n) => `<image preserveAspectRatio="none" ${v(n, e)} href="${t[n]}"/>`).join("")}`;
	return `<svg xmlns="http://www.w3.org/2000/svg">${n ? `<mask id="f" maskUnits="userSpaceOnUse" ${_}>${o}</mask><rect ${_} mask="url(#f)"/>` : o}</svg>`;
}
function b(e) {
	return `data:image/svg+xml,${encodeURIComponent(e)}`;
}
// src/vendor/liquid-glass-web/core/sdf.ts
function x(e, t, n, r, i) {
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
var S = {
	nC: 1.5143,
	nd: 1.5168,
	nF: 1.5224
}, C = [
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
], w = .14, T = .55, E = 1e-4, D = 1200, O = .2, k = .55, A = (e) => Math.min(1, Math.max(0, e));
function j(e) {
	return A(e) * w;
}
function M(e) {
	return 1 + C[C.length - 1].offset * j(e);
}
function N(e) {
	return ((e - 1) / (e + 1)) ** 2;
}
function P(e, t) {
	let n = N(t);
	return n + (1 - n) * (1 - A(e)) ** 5;
}
function F(e, t) {
	return -Math.log(1 - Math.min(A(e), .999)) / Math.max(.001, t);
}
function ee(e, t) {
	let n = A(t);
	if (e === "circle") return Math.sqrt(1 - (1 - n) ** 2);
	if (e === "squircle") return (1 - (1 - n) ** 4) ** .25;
	let r = n * n * (3 - 2 * n);
	return (1 - (1 - (.44999999999999996 * n + T * r)) ** 4) ** .25;
}
function te(e, t) {
	return e.thickness * ee(e.profile, t / e.bezel);
}
function I(e, t) {
	let n = A(t / e.bezel), r = Math.min(1, n + E), i = Math.max(0, n - E), a = (ee(e.profile, r) - ee(e.profile, i)) / (r - i);
	return e.thickness / e.bezel * a;
}
function L(e, t) {
	if (t <= 0 || t >= e.bezel) return 0;
	let n = Math.atan(I(e, t)), r = Math.asin(Math.sin(n) / e.ior);
	return te(e, t) * Math.tan(n - r);
}
function R(e) {
	let t = e.bezel / D, n = /* @__PURE__ */ new Float64Array(1201);
	for (let r = 0; r <= D; r++) n[r] = L(e, r * t);
	let r = Math.max(1, e.maxMultiplier ?? 1), i = Infinity;
	for (let e = 1; e <= D; e++) i = Math.min(i, 1 + r * (n[e] - n[e - 1]) / t);
	let a = Math.max(O, Math.min(k, e.minJacobian)), o = i < a, s = /* @__PURE__ */ new Float64Array(1201);
	if (o) {
		let e = (1 - a) / r * t;
		s[D] = n[D];
		for (let t = 1199; t >= 0; t--) s[t] = Math.min(n[t], s[t + 1] + e);
	} else s.set(n);
	let c = 0, l = Infinity;
	for (let e = 0; e <= D; e++) s[e] > c && (c = s[e]), e > 0 && (l = Math.min(l, 1 + r * (s[e] - s[e - 1]) / t));
	return {
		raw: n,
		clamped: s,
		folded: o,
		rawMinJacobian: i,
		clampedMinJacobian: l,
		dMax: c
	};
}
function z(e, t, n) {
	if (n <= 0 || n >= t) return 0;
	let r = n / t * D, i = Math.min(1199, Math.floor(r)), a = r - i;
	return e[i] * (1 - a) + e[i + 1] * a;
}
function B(e) {
	return 128 + Math.round(127 * Math.max(-1, Math.min(1, e)));
}
var ne = (e) => Math.min(3, Math.max(1, e || 1)), re = (e) => Math.min(2, Math.max(1, e || 1));
function V(e, t) {
	return {
		width: e,
		height: t,
		data: new Uint8ClampedArray(e * t * 4)
	};
}
function H(e, t, n, r) {
	e.data[t] = B(n), e.data[t + 1] = B(r), e.data[t + 2] = 128, e.data[t + 3] = 255;
}
function U(e, t, n) {
	let r = V(e.width, e.height);
	for (let i = 0; i < e.height; i++) for (let a = 0; a < e.width; a++) {
		let o = t ? e.width - 1 - a : a, s = ((n ? e.height - 1 - i : i) * e.width + o) * 4, c = (i * e.width + a) * 4;
		r.data[c] = t ? 256 - e.data[s] : e.data[s], r.data[c + 1] = n ? 256 - e.data[s + 1] : e.data[s + 1], r.data[c + 2] = e.data[s + 2], r.data[c + 3] = e.data[s + 3];
	}
	return r;
}
var W = 2;
function ie(e, t, n) {
	let r = t.bezel <= e ? t : {
		...t,
		bezel: e
	}, i = R(r), { dMax: a, clamped: o } = i, s = a > 0 ? 1 / a : 0, c = Math.max(1, Math.round(e * n)), l = e / c, u = V(c, c);
	for (let t = 0; t < c; t++) for (let n = 0; n < c; n++) {
		let i = (n + .5) * l, a = (t + .5) * l, { distance: d, nx: f, ny: p } = x(i - e, a - e, e, e, e), m = -d, h = m > 0 && m < r.bezel ? z(o, r.bezel, m) : 0;
		H(u, (t * c + n) * 4, -f * h * s, -p * h * s);
	}
	let d = Math.max(1, Math.round(r.bezel * n)), f = r.bezel / d, p = V(W, d), m = V(d, W);
	for (let e = 0; e < d; e++) {
		let t = z(o, r.bezel, (e + .5) * f) * s;
		for (let n = 0; n < W; n++) H(p, (e * W + n) * 4, 0, t), H(m, (n * d + e) * 4, t, 0);
	}
	let h = V(1, 1);
	return H(h, 0, 0, 0), {
		dMax: a,
		rawMinJacobian: i.rawMinJacobian,
		clampedMinJacobian: i.clampedMinJacobian,
		folded: i.folded,
		corners: {
			tl: u,
			tr: U(u, !0, !1),
			bl: U(u, !1, !0),
			br: U(u, !0, !0)
		},
		edges: {
			top: p,
			bottom: U(p, !1, !0),
			left: m,
			right: U(m, !0, !1)
		},
		neutral: h
	};
}
var ae = [
	"neutral",
	"top",
	"bottom",
	"left",
	"right",
	"tl",
	"tr",
	"bl",
	"br"
], oe = 1e-6;
function se(e, t, n, r) {
	if (r > n + 1e-6) throw RangeError(`bezel ${r}px exceeds corner radius ${n}px (b <= R)`);
	if (n > Math.min(e, t) / 2 + 1e-6) throw RangeError(`radius ${n}px exceeds half the short side of ${e}x${t}`);
	let i = {
		x: 0,
		y: 0,
		width: e,
		height: t
	}, a = e - 2 * n > oe, o = t - 2 * n > oe;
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
}
var ce = (e) => Math.round(255 * A(e));
function le(e, t, n, r = !1) {
	let i = Math.max(1, Math.round(e * t)), a = e / i, o = 2 * i + 1, s = 2 * e + 2, c = (t) => t < i ? (t + .5) * a : t === i ? e + 1 : e + 2 + (t - i - 1 + .5) * a;
	for (let t = 0; t < o; t++) for (let i = 0; i < o; i++) {
		let { distance: l, nx: u, ny: d } = x(c(i) - s / 2, c(t) - s / 2, s / 2, s / 2, e), f = A(.5 - l / a);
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
var ue = 1 / 256, de = 32, fe = 4, pe = 2, me = .001, he = .7, ge = .4;
function _e(e, t) {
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
function ve(e, t, n) {
	let r = t.angleDeg * Math.PI / 180, i = Math.cos(r), a = Math.sin(r), o = Math.hypot(i, a, t.lift), s = i / o, c = a / o, l = t.lift / o, u = t.lift * he, d = Math.hypot(-i, -a, u), f = -i / d, p = -a / d, m = u / d, h = N(e.ior), g = Math.ceil(e.bezel / ue) + 1, _ = new Float64Array(g + 1), v = new Float64Array(g + 1), y = new Float64Array(g + 1).fill(1);
	for (let t = 0; t < g; t++) {
		let n = I(e, Math.max(t * ue, me)), r = 1 / Math.sqrt(n * n + 1);
		_[t] = (P(r, e.ior) - h) / (1 - h), v[t] = n * r, y[t] = r;
	}
	let b = t.exponent + ge, x = (n, r, i, a) => {
		let o = Math.max(0, n), u = Math.min(e.bezel, r);
		if (u <= o) return {
			highlight: 0,
			shade: 0
		};
		let d = i * s + a * c, h = i * f + a * p, x = o < pe ? de : fe, S = 0, C = 0;
		for (let e = 0; e < x; e++) {
			let n = (o + (u - o) * (e + .5) / x) / ue, r = Math.min(g - 1, Math.floor(n)), i = n - r, a = _[r] + (_[r + 1] - _[r]) * i, s = v[r] + (v[r + 1] - v[r]) * i, c = y[r] + (y[r + 1] - y[r]) * i, f = Math.max(0, s * d + c * l), p = Math.max(0, s * h + c * m), w = f ** t.exponent, T = t.backBounce * p ** b;
			S += a * Math.min(1, w + T), C += a * Math.max(0, 1 - f - T);
		}
		let w = (u - o) / (r - n) / x;
		return {
			highlight: S * w,
			shade: C * w
		};
	}, S = Math.hypot(s, c), C = S > 1e-9 ? s / S : 0, w = S > 1e-9 ? c / S : -1, T = Math.max(1, Math.round(1 / n)), E = [], D = [];
	for (let e = 0; e < T; e++) E.push(x(e * n, (e + 1) * n, C, w).highlight), D.push(x(e * n, (e + 1) * n, -C, -w).shade);
	return {
		box: x,
		highlightGain: _e(t.highlight.a, E),
		shadeGain: _e(t.shade.a, D)
	};
}
function ye(e, t, n, r = 1) {
	let i = t.bezel <= e ? t : {
		...t,
		bezel: e
	}, a = Math.max(1, Math.round(e * r)), o = ve(i, n, e / a), s = 2 * a + 1, c = new Uint8ClampedArray(s * s), l = new Uint8ClampedArray(s * s * 3), u = (e, t, n, r) => {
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
	return le(e, r, (e, t) => {
		let { hA: r, sA: i } = u(t.s, t.nx, t.ny, t.pixel);
		c[e] = ce(t.coverage * (r + i * (1 - r))), r + i * (1 - r) <= 0 && t.s < t.pixel / 2 && ({hA: r, sA: i} = u(t.pixel / 2, t.nx, t.ny, t.pixel));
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
function be(e, t, n, r, i = 1, a = 0) {
	let o = t.bezel <= e ? t : {
		...t,
		bezel: e
	}, s = Math.max(1, Math.round(e * i)), c = 2 * s + 1, l = new Uint8ClampedArray(c * c), u = F(n, o.thickness);
	return le(e, i, (e, t) => {
		let i = Math.min(Math.max(t.s, 0) + a, o.bezel), s = te(o, i), c = Math.max(Math.min(r, n), 1 - Math.exp(-u * s));
		l[e] = ce(t.coverage * c);
	}), {
		size: c,
		slice: s,
		radius: e,
		dpr: i,
		alpha: l
	};
}
function xe(e, t, n, r) {
	let i = h(e, 1, t), a = {};
	for (let e of d) {
		let t = i.tiles[e];
		if (!t) continue;
		let n = r(t);
		if (!n) return null;
		a[e] = n;
	}
	return b(y(i, a, n));
}
function Se(e, t, n, r, i, a, o) {
	let { alpha: s, color: c } = ye(e, n, r, i), l = xe(s, t, a, o), u = xe(c, t, !1, o);
	return !l || !u ? null : {
		mask: l,
		color: u
	};
}
function Ce(e, t, n, r, i, a, o, s) {
	return xe(be(e, n, r, i, a, t), t, o, s);
}
// src/vendor/liquid-glass-web/core/cssColor.ts
var G = (e, [t, n, r]) => [
	e[0][0] * t + e[0][1] * n + e[0][2] * r,
	e[1][0] * t + e[1][1] * n + e[1][2] * r,
	e[2][0] * t + e[2][1] * n + e[2][2] * r
], we = [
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
], Te = [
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
], Ee = [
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
], De = [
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
], Oe = [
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
], ke = [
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
], Ae = [
	.3457 / .3585,
	1,
	.2958 / .3585
], je = (e, t) => Math.sign(e) * t(Math.abs(e)), Me = (e) => je(e, (e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4), Ne = (e) => je(e, (e) => e <= .0031308 ? e * 12.92 : 1.055 * e ** (1 / 2.4) - .055), Pe = (e) => je(e, (e) => e ** (563 / 256)), Fe = (e) => je(e, (e) => e <= 16 / 512 ? e / 16 : e ** 1.8), Ie = 1.09929682680944, Le = .018053968510807, Re = (e) => je(e, (e) => e < Le * 4.5 ? e / 4.5 : ((e + Ie - 1) / Ie) ** (1 / .45));
function ze([e, t, n]) {
	let r = (e + .3963377774 * t + .2158037573 * n) ** 3, i = (e - .1055613458 * t - .0638541728 * n) ** 3, a = (e - .0894841775 * t - 1.291485548 * n) ** 3;
	return [
		4.0767416621 * r - 3.3077115913 * i + .2309699292 * a,
		-1.2684380046 * r + 2.6097574011 * i - .3413193965 * a,
		-.0041960863 * r - .7034186147 * i + 1.707614701 * a
	];
}
function Be([e, t, n]) {
	let r = Math.cbrt(.4122214708 * e + .5363325363 * t + .0514459929 * n), i = Math.cbrt(.2119034982 * e + .6806995451 * t + .1073969566 * n), a = Math.cbrt(.0883024619 * e + .2817188376 * t + .6299787005 * n);
	return [
		.2104542553 * r + .793617785 * i - .0040720468 * a,
		1.9779984951 * r - 2.428592205 * i + .4505937099 * a,
		.0259040371 * r + .7827717662 * i - .808675766 * a
	];
}
function Ve([e, t, n]) {
	let r = 24389 / 27, i = 216 / 24389, a = (e + 16) / 116, o = t / 500 + a, s = a - n / 200, c = o ** 3 > i ? o ** 3 : (116 * o - 16) / r, l = e > r * i ? ((e + 16) / 116) ** 3 : e / r, u = s ** 3 > i ? s ** 3 : (116 * s - 16) / r;
	return [
		c * Ae[0],
		l * Ae[1],
		u * Ae[2]
	];
}
var He = (e, t, n) => {
	let r = n * Math.PI / 180;
	return [
		e,
		t * Math.cos(r),
		t * Math.sin(r)
	];
}, Ue = ([e, t, n]) => {
	let r = (Math.atan2(n, t) * 180 / Math.PI + 360) % 360;
	return [
		e,
		Math.hypot(t, n),
		r
	];
};
function We(e, t, n) {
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
function Ge(e, t, n) {
	if (t + n >= 1) {
		let e = t / (t + n);
		return [
			e,
			e,
			e
		];
	}
	return We(e, 1, .5).map((e) => e * (1 - t - n) + t);
}
var Ke = (e) => e >= -1e-4 && e <= 1.0001, qe = (e) => Math.min(1, Math.max(0, e)), Je = (e, t) => Math.hypot(e[0] - t[0], e[1] - t[1], e[2] - t[2]);
function Ye(e, t, n) {
	return ze(He(e, t, n)).map(Ne);
}
function Xe(e) {
	return Be(e.map(Me));
}
function Ze(e) {
	let t = e.map(Ne);
	if (t.every(Ke)) return t.map(qe);
	let [n, r, i] = Ue(Be(e));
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
	let a = .02, o = 0, s = r, c = Ye(n, r, i), l = c.map(qe);
	if (Je(Xe(l), Xe(c)) < a) return l;
	for (; s - o > 1e-4;) {
		let e = (o + s) / 2;
		if (c = Ye(n, e, i), c.every(Ke)) {
			o = e;
			continue;
		}
		l = c.map(qe);
		let t = Je(Xe(l), Xe(c));
		if (t < a) {
			if (a - t < 1e-4) return l;
			o = e;
		} else s = e;
	}
	return l;
}
var Qe = Object.fromEntries("aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:663399,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32".split(",").map((e) => e.split(":")));
function K(e, t) {
	if (e === void 0) return null;
	if (e === "none") return 0;
	let n = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/.exec(e);
	if (!n) return null;
	let r = parseFloat(n[1]);
	return n[2] ? r / 100 * t : r;
}
function $e(e) {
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
function et(e) {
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
}
function tt(e) {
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
}
function nt(e) {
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
		let e = tt(t.slice(1));
		return e ? {
			lin: [
				e[0],
				e[1],
				e[2]
			].map((e) => Me(e / 255)),
			alpha: e[3]
		} : null;
	}
	let n = Qe[t];
	if (n) return nt(`#${n}`);
	let r = /^([a-z-]+)\((.*)\)$/.exec(t);
	if (!r) return null;
	let i = r[1], a = et(r[2]);
	if (!a) return null;
	let { parts: o, alpha: s } = a, c = s === void 0 ? 1 : K(s, 1);
	if (c === null) return null;
	let l = Math.min(1, Math.max(0, c));
	if (i === "color") {
		let [e, ...t] = o;
		if (t.length !== 3) return null;
		let n = t.map((e) => K(e, 1));
		if (n.some((e) => e === null)) return null;
		let r = n, i;
		switch (e) {
			case "srgb": return {
				lin: r.map(Me),
				alpha: l
			};
			case "srgb-linear": return {
				lin: r,
				alpha: l
			};
			case "display-p3":
				i = G(Te, r.map(Me));
				break;
			case "a98-rgb":
				i = G(Ee, r.map(Pe));
				break;
			case "prophoto-rgb":
				i = G(ke, G(De, r.map(Fe)));
				break;
			case "rec2020":
				i = G(Oe, r.map(Re));
				break;
			case "xyz":
			case "xyz-d65":
				i = r;
				break;
			case "xyz-d50":
				i = G(ke, r);
				break;
			default: return null;
		}
		return {
			lin: G(we, i),
			alpha: l
		};
	}
	if (o.length !== 3) return null;
	let [u, d, f] = o;
	switch (i) {
		case "rgb":
		case "rgba": {
			let e = [
				K(u, 255),
				K(d, 255),
				K(f, 255)
			];
			return e.some((e) => e === null) ? null : {
				lin: e.map((e) => Me(e / 255)),
				alpha: l
			};
		}
		case "hsl":
		case "hsla":
		case "hwb": {
			let e = $e(u), t = K(d.endsWith("%") ? d : `${d}%`, 1), n = K(f.endsWith("%") ? f : `${f}%`, 1);
			return e === null || t === null || n === null ? null : {
				lin: (i === "hwb" ? Ge(e, t, n) : We(e, t, n)).map(Me),
				alpha: l
			};
		}
		case "lab":
		case "lch": {
			let e = K(u, 100);
			if (e === null) return null;
			let t;
			if (i === "lab") {
				let n = K(d, 125), r = K(f, 125);
				if (n === null || r === null) return null;
				t = [
					e,
					n,
					r
				];
			} else {
				let n = K(d, 150), r = $e(f);
				if (n === null || r === null) return null;
				t = He(e, Math.max(0, n), r);
			}
			return {
				lin: G(we, G(ke, Ve(t))),
				alpha: l
			};
		}
		case "oklab":
		case "oklch": {
			let e = K(u, 1);
			if (e === null) return null;
			let t;
			if (i === "oklab") {
				let n = K(d, .4), r = K(f, .4);
				if (n === null || r === null) return null;
				t = [
					e,
					n,
					r
				];
			} else {
				let n = K(d, .4), r = $e(f);
				if (n === null || r === null) return null;
				t = He(e, Math.max(0, n), r);
			}
			return {
				lin: ze(t),
				alpha: l
			};
		}
		default: return null;
	}
}
var rt = /* @__PURE__ */ new Map();
function it(e) {
	let t = e.trim().toLowerCase(), n = rt.get(t);
	if (n !== void 0) return n;
	let r = nt(t), i = null;
	if (r) {
		let [e, t, n] = Ze(r.lin), a = (e) => Math.round(e * 255 * 1e6) / 1e6;
		i = {
			r: a(e),
			g: a(t),
			b: a(n),
			alpha: r.alpha
		};
	}
	return rt.size > 256 && rt.clear(), rt.set(t, i), i;
}
function at(e) {
	let t = it(e);
	if (t || typeof document > "u" || !document.body) return t;
	let n = document.createElement("span");
	if (n.style.color = e, !n.style.color) return null;
	n.style.display = "none", document.body.appendChild(n);
	let r = getComputedStyle(n).color;
	return n.remove(), it(r);
}
// src/vendor/liquid-glass-web/core/presets.ts
var q = (e, t, n, r) => Number.isFinite(e) ? Math.min(n, Math.max(t, e)) : r, ot = {
	regular: {
		variant: "regular",
		profile: "circle",
		bezel: 16,
		thickness: 22,
		ior: S.nd,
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
		motion: u
	},
	clear: {
		variant: "clear",
		profile: "circle",
		bezel: 16,
		thickness: 22,
		ior: S.nd,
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
		motion: u
	},
	tinted: {
		variant: "tinted",
		profile: "circle",
		bezel: 16,
		thickness: 22,
		ior: S.nd,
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
		motion: u
	}
};
ot.regular;
function st(e, t) {
	let n = e?.variant ?? t?.variant ?? "regular", r = e?.variant && e.variant !== t?.variant ? ot[n] : t ?? ot[n], i = e?.optics, a = typeof i?.tintColor == "string" ? at(i.tintColor) : null, o = a ? {
		r: a.r,
		g: a.g,
		b: a.b
	} : typeof i?.tintColor == "object" ? i.tintColor : r.tintColor, s = a?.alpha ?? 1, c = e?.refraction === void 0 ? r.strength : q(e.refraction, 0, 1.3, r.strength), u = e?.interactive ?? r.interactive, d = i?.bezel === void 0 ? r.bezel : q(i.bezel, 6, 28, r.bezel), f = i?.thickness === void 0 ? r.thickness : q(i.thickness, 8, 40, r.thickness);
	return {
		variant: n,
		profile: e?.shapeProfile ?? r.profile,
		bezel: d,
		thickness: f,
		ior: i?.ior === void 0 ? r.ior : q(i.ior, 1.15, 1.85, r.ior),
		minJacobian: i?.minJacobian === void 0 ? r.minJacobian : q(i.minJacobian, .2, .55, r.minJacobian),
		strength: c,
		dispersion: i?.barDispersion === void 0 ? r.dispersion : q(i.barDispersion, 0, 1, r.dispersion),
		loupeBezel: i?.loupeBezel === void 0 ? d : q(i.loupeBezel, 6, 28, d),
		loupeThickness: i?.loupeThickness === void 0 ? f : q(i.loupeThickness, 8, 40, f),
		loupeStrength: i?.loupeStrength === void 0 ? c : q(i.loupeStrength, 0, 1.3, c),
		loupeDispersion: e?.dispersion === void 0 ? r.loupeDispersion : q(e.dispersion, 0, 1, r.loupeDispersion),
		blur: e?.frost === void 0 ? r.blur : q(e.frost, 0, 16, r.blur),
		saturate: i?.saturate === void 0 ? r.saturate : q(i.saturate, .5, 2, r.saturate),
		brightness: i?.brightness === void 0 ? r.brightness : q(i.brightness, .6, 1.4, r.brightness),
		contrast: i?.contrast === void 0 ? r.contrast : q(i.contrast, .6, 1.4, r.contrast),
		tintColor: o,
		tintAlpha: (i?.bodyOpacity === void 0 ? r.tintAlpha : q(i.bodyOpacity, 0, .85, r.tintAlpha)) * s,
		rimAlphaMin: i?.rimAlphaMin === void 0 ? r.rimAlphaMin : q(i.rimAlphaMin, 0, .5, r.rimAlphaMin),
		lightAngleDeg: i?.lightAngle !== void 0 && Number.isFinite(i.lightAngle) ? i.lightAngle : r.lightAngleDeg,
		lightLift: i?.lightLift === void 0 ? r.lightLift : q(i.lightLift, .15, 1.5, r.lightLift),
		lightExponent: i?.lightExponent === void 0 ? r.lightExponent : q(i.lightExponent, 1, 6, r.lightExponent),
		backBounce: i?.backBounce === void 0 ? r.backBounce : q(i.backBounce, 0, 1, r.backBounce),
		highlightColor: i?.specular === void 0 ? r.highlightColor : {
			...r.highlightColor,
			a: q(i.specular, 0, 1, r.highlightColor.a)
		},
		shadeColor: i?.shadeAlpha === void 0 ? r.shadeColor : {
			...r.shadeColor,
			a: q(i.shadeAlpha, 0, .5, r.shadeColor.a)
		},
		edgeRingAlpha: i?.edgeRingAlpha === void 0 ? r.edgeRingAlpha : q(i.edgeRingAlpha, 0, .4, r.edgeRingAlpha),
		edgeRingLight: i?.edgeRingLight ?? r.edgeRingLight,
		shadowAlpha: i?.shadowStrength === void 0 ? r.shadowAlpha : q(i.shadowStrength, 0, .25, r.shadowAlpha),
		foreground: i?.foreground ?? r.foreground,
		activePill: i?.activePill ?? r.activePill,
		interactive: u,
		pressCompression: i?.pressCompression ?? (u ? r.pressCompression : !1),
		adaptiveContrast: e?.adaptiveContrast ?? r.adaptiveContrast,
		engine: e?.engine ?? r.engine,
		motion: l(e?.motion, t?.motion ?? r.motion)
	};
}
var ct = .5876, lt = [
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
], ut = .06;
function dt(e, t, n) {
	if (n <= .001) return Math.min(e, t);
	let r = Math.max(n - Math.abs(e - t), 0) / n;
	return Math.min(e, t) - r * r * n * .25;
}
var ft = "#version 300 es\nvoid main() {\n  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));\n  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);\n}", pt = lt.map((e) => (1 / (e.um * e.um)).toFixed(5)).join(", "), mt = lt.map((e) => `vec3(${e.r.toFixed(2)}, ${e.g.toFixed(2)}, ${e.b.toFixed(2)})`).join(",\n  "), ht = `
const float CAUCHY_INV_D2 = ${(1 / (ct * ct)).toFixed(5)};
const float MAX_CAUCHY_B = ${ut.toFixed(4)};
const float BAND_INV_L2[11] = float[11](${pt});
const vec3 BAND_WEIGHTS[11] = vec3[11](
  ${mt}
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
`${ht}`, `${ht}`;
// src/vendor/liquid-glass-web/core/union.ts
var J = (e) => String(Math.round(e * 100) / 100), Y = (e) => Math.min(1, Math.max(0, e));
function gt(e, t, n, r, i) {
	let a = x(e - n.cx, t - n.cy, n.hw, n.hh, n.r), o = x(e - r.cx, t - r.cy, r.hw, r.hh, r.r), s = a.distance, c = o.distance;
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
function X(e, t, n, r, i) {
	let a = x(e - n.cx, t - n.cy, n.hw, n.hh, n.r).distance, o = x(e - r.cx, t - r.cy, r.hw, r.hh, r.r).distance;
	return dt(a, o, i);
}
function _t(e, t, n, r = 48) {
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
	}, o = i.cx + i.hw, s = a.cx - a.hw, c = s - o, l = X((o + s) * .5, (i.cy + a.cy) * .5, i, a, n);
	if (l >= -.04) return null;
	let u = i.r, d = a.r, f = i.cx - i.hw + u, p = i.cx + i.hw - u, m = a.cx - a.hw + d, h = a.cx + a.hw - d, g = Math.max(0, n - u * .75), _ = Math.max(0, n - d * .75), v = Math.max(f, Math.min(p, p - g)), y = Math.min(h, Math.max(m, m + _));
	if (y <= v + .5) return null;
	let b = Math.min(i.cy - i.hh, a.cy - a.hh) - Math.max(4, n * .35), x = Math.max(i.cy + i.hh, a.cy + a.hh) + Math.max(4, n * .35), S = Math.max(16, Math.round(r)), C = [], w = [];
	for (let e = 0; e <= S; e++) {
		let t = e / S, r = .5 - .5 * Math.cos(Math.PI * t), o = .35 * t + .65 * r, s = v + (y - v) * o, c = i.cy + (a.cy - i.cy) * Y(o), l = b, u = c;
		for (let e = 0; e < 16; e++) {
			let e = (l + u) * .5;
			X(s, e, i, a, n) > 0 ? l = e : u = e;
		}
		C.push({
			x: s,
			y: (l + u) * .5
		});
		let d = c, f = x;
		for (let e = 0; e < 16; e++) {
			let e = (d + f) * .5;
			X(s, e, i, a, n) < 0 ? d = e : f = e;
		}
		w.push({
			x: s,
			y: (d + f) * .5
		});
	}
	let T = [], E = i.cx - i.hw, D = a.cx + a.hw;
	T.push(`M ${J(f)} ${J(i.cy + i.hh)}`), u < i.hh - .05 && (T.push(`A ${J(u)} ${J(u)} 0 0 1 ${J(E)} ${J(i.cy + i.hh - u)}`), T.push(`L ${J(E)} ${J(i.cy - i.hh + u)}`)), T.push(`A ${J(u)} ${J(u)} 0 0 1 ${J(f)} ${J(i.cy - i.hh)}`), v > f + .05 && T.push(`L ${J(v)} ${J(C[0].y)}`);
	for (let e = 1; e < C.length; e++) T.push(`L ${J(C[e].x)} ${J(C[e].y)}`);
	h > y + .05 && T.push(`L ${J(h)} ${J(a.cy - a.hh)}`), d < a.hh - .05 && (T.push(`A ${J(d)} ${J(d)} 0 0 1 ${J(D)} ${J(a.cy - a.hh + d)}`), T.push(`L ${J(D)} ${J(a.cy + a.hh - d)}`)), T.push(`A ${J(d)} ${J(d)} 0 0 1 ${J(h)} ${J(a.cy + a.hh)}`), h > y + .05 && T.push(`L ${J(y)} ${J(w[w.length - 1].y)}`);
	for (let e = w.length - 2; e >= 0; e--) T.push(`L ${J(w[e].x)} ${J(w[e].y)}`);
	return T.push("Z"), {
		path: T.join(" "),
		gap: c,
		saddleDepth: -l
	};
}
function vt(e, t, n, r, i = 1) {
	let a = e * .5, o = t * .5, s = Math.min(n, a, o), c = Math.max(2, Math.min(r.bezel, s)), { dMax: l, clamped: u } = R({
		...r,
		bezel: c
	}), d = l > 0 ? 1 / l : 0, f = u.length - 1, p = Math.max(2, Math.round(e * i)), m = Math.max(2, Math.round(t * i)), h = e / p, g = t / m, _ = new Uint8ClampedArray(p * m * 4);
	for (let e = 0; e < m; e++) {
		let t = (e + .5) * g - o;
		for (let n = 0; n < p; n++) {
			let r = (n + .5) * h - a, i = (e * p + n) * 4, l = x(r, t, a, o, s), m = -l.distance;
			if (m <= 0) {
				_[i] = 128, _[i + 1] = 128, _[i + 2] = 128, _[i + 3] = 0;
				continue;
			}
			if (m >= c || d === 0) {
				_[i] = 128, _[i + 1] = 128, _[i + 2] = 128, _[i + 3] = 255;
				continue;
			}
			let g = m / c * f, v = Math.min(f - 1, Math.floor(g)), y = g - v, b = (u[v] * (1 - y) + u[v + 1] * y) * d;
			_[i] = B(-l.nx * b), _[i + 1] = B(-l.ny * b), _[i + 2] = 128, _[i + 3] = 255;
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
function yt(e, t, n, r, i, a, o = 1) {
	let s = Math.min(n.r, n.hw, n.hh, r.r, r.hw, r.hh), c = Math.max(2, Math.min(a.bezel, s)), { dMax: l, clamped: u } = R({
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
			let r = (n + .5) * h, a = (e * p + n) * 4, { dist: o, gx: s, gy: l } = gt(r, t, v, y, i), m = -o;
			if (m <= 0 || m >= c || d === 0) {
				_[a] = 128, _[a + 1] = 128, _[a + 2] = 128, _[a + 3] = 255;
				continue;
			}
			let g = Math.hypot(s, l), b = Math.min(1, g), x = g > 1e-4 ? s / g * b : 0, S = g > 1e-4 ? l / g * b : 0, C = m / c * f, w = Math.min(f - 1, Math.floor(C)), T = C - w, E = (u[w] * (1 - T) + u[w + 1] * T) * d;
			_[a] = B(-x * E), _[a + 1] = B(-S * E), _[a + 2] = 128, _[a + 3] = 255;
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
var bt = 64, xt = 64, St = /* @__PURE__ */ new Map(), Ct = 12;
function wt(e, t, n) {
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
	].join("|"), i = St.get(r);
	if (i) return i;
	let a = ve(e, t, n), o = t.angleDeg * Math.PI / 180, s = Math.cos(o), c = Math.sin(o), l = n * .5, u = /* @__PURE__ */ new Float32Array(4225), d = /* @__PURE__ */ new Float32Array(4225);
	for (let t = 0; t <= xt; t++) {
		let n = -1 + 2 * t / xt, r = Math.sqrt(Math.max(0, 1 - n * n)), i = n * s - r * c, o = n * c + r * s;
		for (let n = 0; n <= bt; n++) {
			let r = n / bt * e.bezel, s = a.box(r - l, r + l, i, o), c = n * 65 + t;
			u[c] = Math.min(1, a.highlightGain * s.highlight), d[c] = Math.min(1, a.shadeGain * s.shade);
		}
	}
	let f = {
		key: r,
		bins: bt,
		cosA: s,
		sinA: c,
		bezel: e.bezel,
		hA: u,
		sA: d
	};
	if (St.size >= Ct) {
		let e = St.keys().next().value;
		e !== void 0 && St.delete(e);
	}
	return St.set(r, f), f;
}
function Tt(e, t) {
	let n = Math.max(-6, Math.min(6, e / t));
	return .5 - .5 * Math.tanh(.79788456 * n * (1 + .044715 * n * n));
}
function Et(e, t, n, r, i, a) {
	let o = Math.max(0, a.padCss ?? 0), s = e + o * 2, c = t + o * 2, l = Math.max(2, Math.round(s * a.scale)), u = Math.max(2, Math.round(c * a.scale)), d = s / l, f = c / u, p = .5 * (d + f), m = new Uint8ClampedArray(l * u * 4), h = {
		...n,
		r: Math.min(n.r, n.hw, n.hh)
	}, g = {
		...r,
		r: Math.min(r.r, r.hw, r.hh)
	}, _ = Math.min(h.r, g.r), v = Math.max(2, Math.min(a.optics.bezel, _)), y = {
		...a.optics,
		bezel: v
	}, b = wt(y, a.lighting, p), x = bt / v, S = xt * .5, C = F(a.bodyAlpha, y.thickness), w = Math.min(a.rimAlphaMin, a.bodyAlpha), { bodyRgb: T, scrimRgb: E, scrimAlpha: D, edgeRgb: O, edgeAlpha: k, borderWidth: A, lighting: j, shadowAlpha: M = 0 } = a, N = j.highlight, P = j.shade, ee = M > .001, I = T.r, L = T.g, R = T.b, z = Math.max(w, 1 - Math.exp(-C * y.thickness));
	if (D > .005) {
		let e = D + z * (1 - D);
		e > 1e-6 && (I = (E.r * D + I * z * (1 - D)) / e, L = (E.g * D + L * z * (1 - D)) / e, R = (E.b * D + R * z * (1 - D)) / e), z = e;
	}
	let B = Math.round(I), ne = Math.round(L), re = Math.round(R), V = Math.round(255 * Y(z)), H = p * .5, U = v + H;
	for (let e = 0; e < u; e++) {
		let t = (e + .5) * f - o;
		for (let n = 0; n < l; n++) {
			let r = (n + .5) * d - o, { dist: a, gx: s, gy: c } = gt(r, t, h, g, i), u = Y(.5 - a / p);
			if (u <= 0) {
				if (!ee || a > 30) continue;
				let o = X(r, t - 1, h, g, i), s = X(r, t - 6, h, g, i), c = Tt(o, 1.5) * (M * .52), u = Y(c + Tt(s, 9) * (M * .72) * (1 - c));
				if (u <= 1 / 510) continue;
				let d = (e * l + n) * 4;
				m[d] = 15, m[d + 1] = 20, m[d + 2] = 32, m[d + 3] = Math.round(255 * u);
				continue;
			}
			let f = (e * l + n) * 4, _ = -a;
			if (_ >= U && u >= .999) {
				m[f] = B, m[f + 1] = ne, m[f + 2] = re, m[f + 3] = V;
				continue;
			}
			let j = 0, F = 0, I = 0, L = 0;
			if (A > 0 && k > .005 && _ - H < A) {
				let e = k * (Math.max(0, Math.min(A, _ + H) - Math.max(0, _ - H)) / p);
				e > 1e-5 && (j = O.r, F = O.g, I = O.b, L = e);
			}
			let R = te(y, Math.min(Math.max(_, 0) + A, v)), z = Math.max(w, 1 - Math.exp(-C * R));
			if (z > 1e-5) {
				let e = z + L * (1 - z);
				e > 1e-6 && (j = (T.r * z + j * L * (1 - z)) / e, F = (T.g * z + F * L * (1 - z)) / e, I = (T.b * z + I * L * (1 - z)) / e), L = e;
			}
			if (D > .005) {
				let e = D + L * (1 - D);
				e > 1e-6 && (j = (E.r * D + j * L * (1 - D)) / e, F = (E.g * D + F * L * (1 - D)) / e, I = (E.b * D + I * L * (1 - D)) / e), L = e;
			}
			if (_ < v) {
				let e = Math.hypot(s, c);
				if (e > 1e-4) {
					let t = s / e, n = c / e, r = e >= .75 ? 1 : e <= .15 ? 0 : (e - .15) / .6, i = Math.max(-1, Math.min(1, t * b.cosA + n * b.sinA)), a = Math.max(0, Math.min(63.9999, Math.max(0, _) * x)), o = Math.max(0, Math.min(63.9999, (i + 1) * S)), l = a | 0, u = o | 0, d = a - l, f = o - u, p = l * 65 + u, m = p + 65, h = b.hA[p] + (b.hA[p + 1] - b.hA[p]) * f, g = b.hA[m] + (b.hA[m + 1] - b.hA[m]) * f, v = b.sA[p] + (b.sA[p + 1] - b.sA[p]) * f, y = b.sA[m] + (b.sA[m + 1] - b.sA[m]) * f, C = (h + (g - h) * d) * r, w = (v + (y - v) * d) * r, T = C + w * (1 - C);
					if (T > 1e-5) {
						let e = C, t = w * (1 - C), n = e + t, r = (N.r * e + P.r * t) / n, i = (N.g * e + P.g * t) / n, a = (N.b * e + P.b * t) / n, o = T + L * (1 - T);
						j = (r * T + j * L * (1 - T)) / o, F = (i * T + F * L * (1 - T)) / o, I = (a * T + I * L * (1 - T)) / o, L = o;
					}
				}
			}
			let W = Y(L * u);
			if (ee && u < .999) {
				let e = X(r, t - 1, h, g, i), n = X(r, t - 6, h, g, i), a = Tt(e, 1.5) * (M * .52), o = Y(a + Tt(n, 9) * (M * .72) * (1 - a)) * (1 - u), s = Y(W + o);
				s > 1e-6 && (m[f] = Math.round((j * W + 15 * o) / s), m[f + 1] = Math.round((F * W + 20 * o) / s), m[f + 2] = Math.round((I * W + 32 * o) / s), m[f + 3] = Math.round(255 * s));
			} else m[f] = Math.round(j), m[f + 1] = Math.round(F), m[f + 2] = Math.round(I), m[f + 3] = Math.round(255 * W);
		}
	}
	return {
		width: l,
		height: u,
		data: m
	};
}
// src/vendor/liquid-glass-web/core/color.ts
function Dt(e) {
	let t = e / 255;
	return t <= .04045 ? t / 12.92 : ((t + .055) / 1.055) ** 2.4;
}
function Ot(e) {
	return Dt(Math.min(255, Math.max(0, e)));
}
function kt([e, t, n]) {
	return .2126 * Ot(e) + .7152 * Ot(t) + .0722 * Ot(n);
}
function At(e, t) {
	return (Math.max(e, t) + .05) / (Math.min(e, t) + .05);
}
// src/vendor/liquid-glass-web/core/legibility.ts
var jt = [
	255,
	255,
	255
], Mt = [
	10,
	12,
	18
], Nt = [
	12,
	16,
	26
], Pt = [
	250,
	251,
	254
], Ft = 5, It = .78, Lt = .38, Rt = (e) => Math.min(1, Math.max(0, e));
function zt(e, t, n) {
	let r = Rt(n), i = 1 - r;
	return [
		e[0] * r + t[0] * i,
		e[1] * r + t[1] * i,
		e[2] * r + t[2] * i
	];
}
function Bt(e, t, n, r, i, a) {
	let o = Infinity, s = 0;
	for (let c of a) {
		let a = At(e, kt(zt(t, zt(r, c, i), n)));
		a < o && (o = a), s += a;
	}
	return {
		worst: o,
		mean: s / a.length
	};
}
function Vt(e, t, n, r, i) {
	let a = e === "light" ? jt : Mt, o = e === "light" ? Nt : Pt, s = kt(a), c = Bt(s, o, 0, n, r, t);
	if (c.worst >= i) return {
		polarity: e,
		fgRgb: a,
		scrimRgb: o,
		scrimAlpha: 0,
		totalPlateauAlpha: r,
		worstContrast: c.worst,
		meanContrast: c.mean
	};
	let l = Rt((It - r) / Math.max(.05, 1 - r)), u = 0, d = l;
	for (let e = 0; e < 24; e++) {
		let e = .5 * (u + d), { worst: a } = Bt(s, o, e, n, r, t);
		a >= i ? d = e : u = e;
	}
	let f = +d.toFixed(3), p = Bt(s, o, f, n, r, t);
	return {
		polarity: e,
		fgRgb: a,
		scrimRgb: o,
		scrimAlpha: f,
		totalPlateauAlpha: Rt(r + f * (1 - r)),
		worstContrast: p.worst,
		meanContrast: p.mean
	};
}
function Ht(e, t, n, r = 220) {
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
function Ut(e, t) {
	let n = e.length > 0 ? e : [[
		14,
		18,
		28
	]], r = t?.polaritySamples && t.polaritySamples.length > 0 ? t.polaritySamples : n, i = Rt(t?.baseTintAlpha ?? .18), a = t?.targetContrast ?? Ft, o = n.map(kt), s = Math.max(...o) - Math.min(...o), c = r.reduce((e, t) => e + kt(t), 0) / r.length, l;
	l = t?.forcedPolarity ? t.forcedPolarity : t?.previousPolarity === "light" ? c > .56 ? "dark" : "light" : t?.previousPolarity === "dark" ? c < .24 ? "light" : "dark" : c >= Lt ? "dark" : "light";
	let u = t?.forcedPolarity ? t?.baseTintRgb ?? (l === "light" ? Nt : Pt) : l === "light" ? Nt : Pt, d = Vt(l, n, u, i, a), f = d.scrimAlpha < .01 ? 0 : Math.ceil(d.scrimAlpha * 50) / 50, p = +(.22 + .44 * Rt((s - .18) / .55)).toFixed(2);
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
}
// src/vendor/liquid-glass-web/engines/webgl.ts
function Wt(e, t, n) {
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
}
function Gt(e, t, n) {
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
}
function Kt(e, t, n) {
	let { p: r, shaders: i } = Wt(e, t, n);
	return Gt(e, r, i);
}
// src/vendor/liquid-glass-web/engines/unionWebgl.ts
var qt = "#version 300 es\nprecision highp float;\n\nout vec4 fragColor;\n\nuniform vec2 uCanvasPx;\nuniform float uScale;\nuniform float uPad;\nuniform vec4 uCapA;       // cx, cy, hw, hh\nuniform vec4 uCapB;       // cx, cy, hw, hh\nuniform vec4 uGeom;       // rA, rB, mergeK, effBezel\nuniform vec4 uProfileCfg; // profileId, thickness, sigma, rimFloor\nuniform vec4 uBody;       // r, g, b, borderWidth\nuniform vec4 uScrim;      // r, g, b, alpha\nuniform vec4 uHiColor;    // r, g, b, 0\nuniform vec4 uShColor;    // r, g, b, 0\nuniform vec4 uEdge;       // r, g, b, edgeAlpha\nuniform vec4 uLutMeta;    // cosA, sinA, bins, shadowAlpha\n\nuniform sampler2D uRimLut;\n\nvec3 sdRoundedBoxGrad(vec2 p, vec2 b, float r) {\n  float cr = min(r, min(b.x, b.y));\n  vec2 q = abs(p) - (b - cr);\n  vec2 s = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);\n  if (q.x > 0.0 && q.y > 0.0) {\n    float len = length(q);\n    return vec3(len - cr, s * (q / max(len, 1e-6)));\n  }\n  if (q.x > q.y) return vec3(q.x - cr, s.x, 0.0);\n  return vec3(q.y - cr, 0.0, s.y);\n}\n\nfloat sdRoundedBoxDist(vec2 p, vec2 b, float r) {\n  float cr = min(r, min(b.x, b.y));\n  vec2 q = abs(p) - (b - cr);\n  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - cr;\n}\n\nfloat sminPolyDist(vec2 pos) {\n  float dA = sdRoundedBoxDist(pos - uCapA.xy, uCapA.zw, uGeom.x);\n  float dB = sdRoundedBoxDist(pos - uCapB.xy, uCapB.zw, uGeom.y);\n  float k = uGeom.z;\n  if (k <= 0.001) return min(dA, dB);\n  float h = max(k - abs(dA - dB), 0.0) / k;\n  return min(dA, dB) - h * h * k * 0.25;\n}\n\nvec3 sminPolyGrad(vec2 pos) {\n  vec3 a = sdRoundedBoxGrad(pos - uCapA.xy, uCapA.zw, uGeom.x);\n  vec3 b = sdRoundedBoxGrad(pos - uCapB.xy, uCapB.zw, uGeom.y);\n  float k = uGeom.z;\n  if (k <= 0.001) return a.x <= b.x ? a : b;\n  float h = max(k - abs(a.x - b.x), 0.0) / k;\n  float dist = min(a.x, b.x) - h * h * k * 0.25;\n  float wA = a.x <= b.x ? (1.0 - 0.5 * h) : (0.5 * h);\n  vec2 g = wA * a.yz + (1.0 - wA) * b.yz;\n  return vec3(dist, g);\n}\n\nfloat profileHeight(int pid, float x) {\n  float t = clamp(x, 0.0, 1.0);\n  if (pid == 0) return sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));\n  if (pid == 2) return pow(max(0.0, 1.0 - pow(1.0 - t, 4.0)), 0.25);\n  float smoothT = t * t * (3.0 - 2.0 * t);\n  float u = 0.45 * t + 0.55 * smoothT;\n  return pow(max(0.0, 1.0 - pow(1.0 - u, 4.0)), 0.25);\n}\n\nfloat gaussHalfPlane(float d, float sigma) {\n  float x = clamp(d / sigma, -6.0, 6.0);\n  float t = tanh(0.79788456 * x * (1.0 + 0.044715 * x * x));\n  return 0.5 - 0.5 * t;\n}\n\nvoid main() {\n  vec2 cssPos = vec2(\n    gl_FragCoord.x / uScale - uPad,\n    (uCanvasPx.y - gl_FragCoord.y) / uScale - uPad\n  );\n  float pixel = 1.0 / uScale;\n  float halfPx = pixel * 0.5;\n\n  vec3 sg = sminPolyGrad(cssPos);\n  float dist = sg.x;\n  float coverage = clamp(0.5 - dist / pixel, 0.0, 1.0);\n\n  // Pure analytical Gaussian half-plane convolution for CSS box-shadow parity\n  // (0 1px 3px + 0 6px 18px) strictly on the (1 - coverage) exterior area.\n  float shAlpha = uLutMeta.w;\n  float outerShadowA = 0.0;\n  if (shAlpha > 0.001 && coverage < 0.999 && dist < 30.0) {\n    float dNear = sminPolyDist(cssPos - vec2(0.0, 1.0));\n    float dFar = sminPolyDist(cssPos - vec2(0.0, 6.0));\n    float shNear = gaussHalfPlane(dNear, 1.5) * (shAlpha * 0.52);\n    float shFar = gaussHalfPlane(dFar, 9.0) * (shAlpha * 0.72);\n    float rawShadow = clamp(shNear + shFar * (1.0 - shNear), 0.0, 1.0);\n    outerShadowA = rawShadow * (1.0 - coverage);\n  }\n\n  vec3 shadowRgb = vec3(15.0 / 255.0, 20.0 / 255.0, 32.0 / 255.0);\n  if (coverage <= 0.0) {\n    fragColor = vec4(shadowRgb * outerShadowA, outerShadowA);\n    return;\n  }\n\n  float s = -dist;\n  float effBezel = uGeom.w;\n  float borderW = uBody.w;\n\n  // Match the exact W3C CSS stacking order inside .lgw-glass-surface (isolation: isolate):\n  //   1. element 1px border (bottom) -> 2. ::before body tint -> 3. .lgw-scrim -> 4. ::after 3D Fresnel (top)\n  vec3 col = vec3(0.0);\n  float alpha = 0.0;\n\n  // 1. Subtle 1px optical outer border (bottom layer, matches .lgw-glass-surface border)\n  if (borderW > 0.0 && uEdge.a > 0.005 && s - halfPx < borderW) {\n    float overlap = max(0.0, min(borderW, s + halfPx) - max(0.0, s - halfPx)) / pixel;\n    float eA = uEdge.a * overlap;\n    if (eA > 1e-5) {\n      col = uEdge.rgb;\n      alpha = eA;\n    }\n  }\n\n  // 2. Beer–Lambert volumetric body absorption (::before, painted over border)\n  float sBody = min(max(s, 0.0) + borderW, effBezel);\n  int pid = int(uProfileCfg.x + 0.5);\n  float h = uProfileCfg.y * profileHeight(pid, sBody / effBezel);\n  float bodyA = max(uProfileCfg.w, 1.0 - exp(-uProfileCfg.z * h));\n  if (bodyA > 1e-5) {\n    float outA = bodyA + alpha * (1.0 - bodyA);\n    if (outA > 1e-6) {\n      col = (uBody.rgb * bodyA + col * alpha * (1.0 - bodyA)) / outA;\n    }\n    alpha = outA;\n  }\n\n  // 3. Adaptive WCAG AA scrim (.lgw-scrim, painted over ::before)\n  if (uScrim.a > 0.005) {\n    float outA = uScrim.a + alpha * (1.0 - uScrim.a);\n    if (outA > 1e-6) {\n      col = (uScrim.rgb * uScrim.a + col * alpha * (1.0 - uScrim.a)) / outA;\n    }\n    alpha = outA;\n  }\n\n  // 4. 3D bezel-normal dual-bounce Schlick Fresnel (::after, painted ON TOP of border + body + scrim)\n  if (s < effBezel) {\n    float gLen = length(sg.yz);\n    if (gLen > 1e-4) {\n      vec2 n = sg.yz / gLen;\n      float saddleDamp = clamp((gLen - 0.15) / 0.6, 0.0, 1.0);\n      float dotNL = clamp(n.x * uLutMeta.x + n.y * uLutMeta.y, -1.0, 1.0);\n      float bins = uLutMeta.z;\n      float texSize = bins + 1.0;\n      float u = ((dotNL * 0.5 + 0.5) * bins + 0.5) / texSize;\n      float v = (clamp(max(s, 0.0) / effBezel, 0.0, 1.0) * bins + 0.5) / texSize;\n      vec2 lutSample = texture(uRimLut, vec2(u, v)).rg;\n      float hA = lutSample.r * saddleDamp;\n      float sA = lutSample.g * saddleDamp;\n      float rimA = hA + sA * (1.0 - hA);\n      if (rimA > 1e-5) {\n        float wh = hA;\n        float ws = sA * (1.0 - hA);\n        vec3 litCol = (uHiColor.rgb * wh + uShColor.rgb * ws) / max(wh + ws, 1e-6);\n        float outA = rimA + alpha * (1.0 - rimA);\n        col = (litCol * rimA + col * alpha * (1.0 - rimA)) / outA;\n        alpha = outA;\n      }\n    }\n  }\n\n  float gA = clamp(alpha * coverage, 0.0, 1.0);\n  vec3 premul = col * gA + shadowRgb * outerShadowA;\n  float outA = clamp(gA + outerShadowA, 0.0, 1.0);\n  fragColor = vec4(premul, outA);\n}\n";
function Jt(e) {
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
		if (n = Kt(t, ft, qt), r = t.createVertexArray(), i = t.createTexture(), !r || !i) throw Error("Failed to allocate WebGL2 union resources");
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
			}, C = 1 / v, w = wt(S, f.lighting, C);
			if (a !== w.key) {
				let e = w.bins + 1, n = e * e;
				o && o.length === n * 4 || (o = new Uint8Array(n * 4));
				for (let e = 0; e < n; e++) {
					let t = e * 4;
					o[t] = Math.round(255 * Math.min(1, Math.max(0, w.hA[e]))), o[t + 1] = Math.round(255 * Math.min(1, Math.max(0, w.sA[e]))), o[t + 2] = 0, o[t + 3] = 255;
				}
				t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, i), t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL, 0), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0), t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, e, e, 0, t.RGBA, t.UNSIGNED_BYTE, o), a = w.key;
			}
			let T = F(f.bodyAlpha, S.thickness), E = Math.min(f.rimAlphaMin, f.bodyAlpha), D = S.profile === "circle" ? 0 : S.profile === "c2squircle" ? 1 : 2;
			return t.viewport(0, 0, g, _), t.clearColor(0, 0, 0, 0), t.clear(t.COLOR_BUFFER_BIT), t.useProgram(n.p), t.bindVertexArray(r), t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, i), t.uniform1i(n.u("uRimLut"), 0), t.uniform2f(n.u("uCanvasPx"), g, _), t.uniform1f(n.u("uScale"), v), t.uniform1f(n.u("uPad"), p), t.uniform4f(n.u("uCapA"), l.cx, l.cy, l.hw, l.hh), t.uniform4f(n.u("uCapB"), u.cx, u.cy, u.hw, u.hh), t.uniform4f(n.u("uGeom"), y, b, d, x), t.uniform4f(n.u("uProfileCfg"), D, S.thickness, T, E), t.uniform4f(n.u("uBody"), f.bodyRgb.r / 255, f.bodyRgb.g / 255, f.bodyRgb.b / 255, f.borderWidth), t.uniform4f(n.u("uScrim"), f.scrimRgb.r / 255, f.scrimRgb.g / 255, f.scrimRgb.b / 255, f.scrimAlpha), t.uniform4f(n.u("uHiColor"), f.lighting.highlight.r / 255, f.lighting.highlight.g / 255, f.lighting.highlight.b / 255, 0), t.uniform4f(n.u("uShColor"), f.lighting.shade.r / 255, f.lighting.shade.g / 255, f.lighting.shade.b / 255, 0), t.uniform4f(n.u("uEdge"), f.edgeRgb.r / 255, f.edgeRgb.g / 255, f.edgeRgb.b / 255, f.edgeAlpha), t.uniform4f(n.u("uLutMeta"), w.cosA, w.sinA, w.bins, f.shadowAlpha ?? 0), t.drawArrays(t.TRIANGLES, 0, 3), !0;
		},
		destroy() {
			i && t.deleteTexture(i), r && t.deleteVertexArray(r), n && t.deleteProgram(n.p), i = null, r = null, n = null;
		}
	};
}
// src/vendor/liquid-glass-web/surface.ts
var Z = "http://www.w3.org/2000/svg", Yt = .5, Xt = 28, Zt = null, Qt = null;
function $t(e) {
	return Zt ??= document.createElement("canvas"), Qt ??= Zt.getContext("2d", { willReadFrequently: !0 }), Qt ? (Zt.width = e.width, Zt.height = e.height, Qt.putImageData(new ImageData(new Uint8ClampedArray(e.data), e.width, e.height), 0, 0), Zt.toDataURL("image/png")) : null;
}
var Q = null;
function en() {
	return Q?.isConnected || (Q = document.createElementNS(Z, "svg"), Q.setAttribute("aria-hidden", "true"), Q.setAttribute("focusable", "false"), Q.setAttribute("data-verre-optique-filtres", ""), Q.style.cssText = "position:fixed;width:0;height:0;overflow:hidden;pointer-events:none", document.body.append(Q)), Q;
}
var $ = (e, t) => {
	for (let [n, r] of Object.entries(t)) e.setAttribute(n, String(r));
}, tn = (e, t) => {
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
}, nn = (e) => String(Math.round(e * 1e3) / 1e3);
function rn(e, t) {
	let n = getComputedStyle(e).borderTopLeftRadius.trim().split(/\s+/)[0] ?? "0", r = Number.parseFloat(n);
	return Number.isFinite(r) ? n.endsWith("%") ? r / 100 * t : r : 0;
}
var an = (e, t) => t ? e.strength * Yt : e.strength;
function on(e, t, n) {
	let r = an(e, n), a = e.dispersion > .01 ? M(e.dispersion) : 1;
	return {
		bezel: Math.min(e.bezel, t),
		thickness: e.thickness,
		ior: e.ior,
		profile: e.profile,
		minJacobian: e.minJacobian,
		maxMultiplier: Math.max(1, r) * (e.pressCompression && !n ? i.pressOpticalGain : 1) * a
	};
}
var sn = (e) => ({
	angleDeg: e.lightAngleDeg,
	lift: e.lightLift,
	exponent: e.lightExponent,
	backBounce: e.backBounce,
	highlight: e.highlightColor,
	shade: e.shadeColor
});
function cn(e, t) {
	return [
		e.blur > .05 ? `blur(${e.blur.toFixed(2)}px)` : "",
		t ? `url(#${t})` : "",
		Math.abs(e.saturate - 1) > .005 ? `saturate(${e.saturate.toFixed(2)})` : "",
		Math.abs(e.brightness - 1) > .005 ? `brightness(${e.brightness.toFixed(2)})` : "",
		Math.abs(e.contrast - 1) > .005 ? `contrast(${e.contrast.toFixed(2)})` : ""
	].filter(Boolean).join(" ") || "none";
}
function ln(e) {
	let t = document.createElementNS(Z, "filter");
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
	let n = {}, r = document.createElementNS(Z, "feMerge");
	r.setAttribute("result", "carte");
	for (let e of ae) {
		let i = document.createElementNS(Z, "feImage");
		$(i, {
			preserveAspectRatio: "none",
			result: e
		}), t.append(i), n[e] = i;
		let a = document.createElementNS(Z, "feMergeNode");
		a.setAttribute("in", e), r.append(a);
	}
	t.append(r);
	let i = document.createElementNS(Z, "feDisplacementMap");
	return $(i, {
		in: "SourceGraphic",
		in2: "carte",
		scale: 0,
		xChannelSelector: "R",
		yChannelSelector: "G"
	}), t.append(i), en().append(t), {
		filtre: t,
		parties: n,
		deplacement: i
	};
}
var un = [
	"--optique-fond",
	"--optique-ombre",
	"--optique-arete",
	"--optique-lumiere-masque",
	"--optique-lumiere-couleur",
	"--optique-corps-masque",
	"--optique-corps-couleur",
	"--optique-lueur-r"
], dn = 0;
function fn(e, t) {
	let n = `presse-verre-optique-${++dn}`, r = t, i = st(r.props), o = null, s = "", c = /^(input|img|textarea|select|br|hr|video|canvas|iframe)$/i.test(e.tagName) ? null : document.createElement("span");
	c && (c.setAttribute("aria-hidden", "true"), c.setAttribute("data-verre-lueur", ""), e.append(c));
	let l = () => {
		let t = e.offsetWidth, c = e.offsetHeight;
		if (t <= 0 || c <= 0) return;
		let l = window.devicePixelRatio || 1, u = Math.min(rn(e, t), t / 2, c / 2), d = i, f = [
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
		if (e.setAttribute("data-verre-optique", p), e.style.setProperty("--optique-arete", `rgb(${d.edgeRingLight ? "255 255 255" : "15 18 26"} / ${d.edgeRingAlpha.toFixed(2)})`), e.style.setProperty("--optique-ombre", `0 1px 3px rgb(15 20 32 / ${(d.shadowAlpha * .55).toFixed(3)}), 0 8px 22px -6px rgb(15 20 32 / ${d.shadowAlpha.toFixed(3)})`), e.style.setProperty("--optique-lueur-r", `${a(t, c, d.pressCompression).touchGlowRadius}px`), u < 2) {
			e.style.setProperty("--optique-fond", cn(d, null)), e.removeAttribute("data-verre-optique-cuit"), o?.filtre.remove(), o = null;
			return;
		}
		let m = on(d, u, r.reduit), h = r.chromium, g = Se(u, 0, m, sn(d), ne(l), h, $t), _ = Ce(u, 0, m, d.tintAlpha, d.rimAlphaMin, ne(l), h, $t);
		if (g && _ && (e.style.setProperty("--optique-lumiere-masque", `url("${g.mask}")`), e.style.setProperty("--optique-lumiere-couleur", `url("${g.color}")`), e.style.setProperty("--optique-corps-masque", `url("${_}")`), e.style.setProperty("--optique-corps-couleur", `rgb(${d.tintColor.r} ${d.tintColor.g} ${d.tintColor.b})`), e.setAttribute("data-verre-optique-cuit", "")), !r.chromium) {
			o?.filtre.remove(), o = null, e.style.setProperty("--optique-fond", cn(d, null));
			return;
		}
		o ??= ln(n), o.filtre.isConnected || en().append(o.filtre);
		let v = ie(u, m, re(l)), y = {
			neutral: v.neutral,
			...v.edges,
			...v.corners
		};
		for (let e of ae) {
			let t = $t(y[e]);
			t && o.parties[e].setAttribute("href", t);
		}
		let b = se(t, c, u, m.bezel);
		tn(o.filtre, b.region), tn(o.parties.neutral, b.neutral);
		for (let [e, t] of Object.entries(b.edges)) tn(o.parties[e], t);
		for (let [e, t] of Object.entries(b.corners)) tn(o.parties[e], t);
		o.deplacement.setAttribute("scale", nn(2 * v.dMax * Math.max(0, an(d, r.reduit)))), e.style.setProperty("--optique-fond", cn(d, n));
	}, u = new ResizeObserver(l);
	return u.observe(e, { box: "border-box" }), l(), {
		regler(e) {
			r = e, i = st(e.props), l();
		},
		get config() {
			return i;
		},
		detruire() {
			u.disconnect(), o?.filtre.remove(), c?.remove();
			for (let t of un) e.style.removeProperty(t);
			e.removeAttribute("data-verre-optique"), e.removeAttribute("data-verre-optique-cuit");
		}
	};
}
function pn(e) {
	let t = ++dn, n = `presse-verre-fusion-${t}`, r = `presse-verre-masque-${t}`, i = [], a = 0, o = st(), s = !1, c = !1, l = document.createElement("div");
	l.setAttribute("aria-hidden", "true"), l.setAttribute("data-verre-union", ""), l.hidden = !0;
	let u = document.createElement("div");
	u.setAttribute("data-verre-union-fond", "");
	let d = document.createElement("canvas");
	d.setAttribute("data-verre-union-surface", ""), l.append(u, d), e.append(l);
	let f = document.createElementNS(Z, "mask");
	$(f, {
		id: r,
		maskUnits: "userSpaceOnUse",
		maskContentUnits: "userSpaceOnUse",
		x: 0,
		y: 0,
		width: 0,
		height: 0
	});
	let p = document.createElementNS(Z, "path");
	p.setAttribute("fill", "#fff"), f.append(p), en().append(f);
	let m = null, h = () => {
		if (m) return m;
		let e = document.createElementNS(Z, "filter");
		$(e, {
			id: n,
			filterUnits: "userSpaceOnUse",
			primitiveUnits: "userSpaceOnUse",
			"color-interpolation-filters": "sRGB"
		});
		let t = document.createElementNS(Z, "feFlood");
		$(t, {
			"flood-color": "rgb(128,128,128)",
			"flood-opacity": 1,
			result: "neutre"
		});
		let r = document.createElementNS(Z, "feImage");
		$(r, {
			preserveAspectRatio: "none",
			result: "barre"
		});
		let i = document.createElementNS(Z, "feImage");
		$(i, {
			preserveAspectRatio: "none",
			result: "orbe"
		});
		let a = document.createElementNS(Z, "feMerge");
		a.setAttribute("result", "carte");
		for (let e of [
			"neutre",
			"barre",
			"orbe"
		]) {
			let t = document.createElementNS(Z, "feMergeNode");
			t.setAttribute("in", e), a.append(t);
		}
		let o = document.createElementNS(Z, "feDisplacementMap");
		return $(o, {
			in: "SourceGraphic",
			in2: "carte",
			xChannelSelector: "R",
			yChannelSelector: "G"
		}), e.append(t, r, i, a, o), en().append(e), m = {
			filtre: e,
			barre: r,
			orbe: i,
			deplacement: o
		};
	}, g, _ = null, v = "aucun", y = null, b = 0, x = [], S = (e) => {
		u.style.setProperty("--optique-fond", cn(o, e ? n : null));
	}, C = (e, t) => {
		let n = Math.min(e.r, e.hw, e.hh, t.r, t.hw, t.hh);
		return {
			optique: on(o, n, c),
			force: an(o, c)
		};
	}, w = (t, n, r, i) => {
		let s = window.devicePixelRatio || 1, { optique: c } = C(r, i), l = o, u = e.closest("[data-verre-encre-etat=\"clair\"]") != null, f = e.closest("[data-verre-encre-etat=\"sombre\"]") != null, p = u ? {
			r: 12,
			g: 16,
			b: 26
		} : f ? {
			r: 250,
			g: 251,
			b: 254
		} : l.tintColor, m = {
			optics: c,
			lighting: sn(l),
			bodyRgb: p,
			bodyAlpha: l.tintAlpha,
			rimAlphaMin: l.rimAlphaMin,
			scrimRgb: {
				r: 0,
				g: 0,
				b: 0
			},
			scrimAlpha: 0,
			edgeRgb: l.edgeRingLight ? {
				r: 255,
				g: 255,
				b: 255
			} : {
				r: 15,
				g: 18,
				b: 26
			},
			edgeAlpha: l.edgeRingAlpha,
			borderWidth: +(l.edgeRingAlpha > .005),
			shadowAlpha: l.shadowAlpha,
			padCss: Xt,
			scale: ne(s)
		};
		if (g === void 0 && (g = Jt(d)), g?.render(t, n, r, i, a, m)) return;
		let h = Et(t, n, r, i, a, m);
		(d.width !== h.width || d.height !== h.height) && (d.width = h.width, d.height = h.height), d.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(h.data), h.width, h.height), 0, 0);
	}, T = (e, t, n, r) => {
		let { optique: i, force: a } = C(n, r);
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
			re(c)
		].map((e) => typeof e == "number" ? e.toFixed(3) : e).join("|");
		if (!y || y.cle !== d) {
			let e = re(c), t = vt(l.hw * 2, l.hh * 2, l.r, i, e), n = vt(u.hw * 2, u.hh * 2, u.r, i, e), r = $t(t.tile), a = $t(n.tile);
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
		o.deplacement.setAttribute("scale", nn(f)), S(f > .05), v = "mouvement";
	}, E = () => {
		let e = _;
		if (!e) return;
		w(e.w, e.h, e.a, e.b);
		let { optique: t, force: n } = C(e.a, e.b);
		if (!s || n <= .01) {
			S(!1), v = "aucun";
			return;
		}
		let r = h(), { tile: i, dMax: o } = yt(e.w, e.h, e.a, e.b, a, t, re(window.devicePixelRatio || 1)), c = $t(i);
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
		r.deplacement.setAttribute("scale", nn(d)), S(d > .05), v = "repos";
	}, D = () => {
		for (let e of x) e.removeAttribute("data-verre-fondu");
		x = [];
	}, O = () => {
		e.removeAttribute("data-verre-fusion-etat"), l.hidden = !0, D(), _ = null, v = "aucun", b && clearTimeout(b), b = 0;
	}, k = () => {
		if (a <= 0 || i.length < 2) return O();
		let t = e.clientWidth, n = e.clientHeight;
		if (t <= 4 || n <= 4) return O();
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
					r: Math.max(2, Math.min(rn(e, t.width), n, r))
				}
			});
		}
		if (d.length < 2) return O();
		let m = [d[0], d[1]], h = Infinity;
		for (let e = 0; e < d.length; e++) for (let t = e + 1; t < d.length; t++) {
			let [n, r] = d[e].c.cx <= d[t].c.cx ? [d[e], d[t]] : [d[t], d[e]], i = r.c.cx - r.c.hw - (n.c.cx + n.c.hw);
			i < h && (h = i, m = [n, r]);
		}
		let [g, v] = m, y = _t(g.c, v.c, a);
		if (!y) return O();
		if (e.setAttribute("data-verre-fusion-etat", "fondu"), l.hidden = !1, !x.includes(g.el) || !x.includes(v.el)) {
			D(), x = [g.el, v.el];
			for (let e of x) e.setAttribute("data-verre-fondu", "");
		}
		let S = window.devicePixelRatio || 1, C = _;
		if (!(!C || Math.abs(C.dpr - S) > .01 || Math.abs(C.k - a) > .05 || Math.abs(C.w - t) > .05 || Math.abs(C.h - n) > .05 || Math.abs(C.a.cx - g.c.cx) > .02 || Math.abs(C.a.cy - g.c.cy) > .02 || Math.abs(C.b.cx - v.c.cx) > .02 || Math.abs(C.b.cy - v.c.cy) > .02 || Math.abs(C.a.hw - g.c.hw) > .05 || Math.abs(C.b.hw - v.c.hw) > .05 || Math.abs(C.a.r - g.c.r) > .1 || Math.abs(C.b.r - v.c.r) > .1)) return;
		_ = {
			w: t,
			h: n,
			dpr: S,
			k: a,
			a: g.c,
			b: v.c
		}, f.setAttribute("width", t.toFixed(2)), f.setAttribute("height", n.toFixed(2)), p.setAttribute("d", y.path);
		let k = `url(#${r})`;
		u.style.setProperty("-webkit-mask-image", k), u.style.setProperty("mask-image", k), w(t, n, g.c, v.c), T(t, n, g.c, v.c), b && clearTimeout(b), b = window.setTimeout(() => {
			b = 0, E();
		}, 65);
	}, A = 0, j = 0, M = () => {
		j = 0, k(), A > 0 && (j = requestAnimationFrame(M));
	}, N = (e) => {
		i.includes(e.target) && (A++, j ||= requestAnimationFrame(M));
	}, P = (e) => {
		i.includes(e.target) && (A = Math.max(0, A - 1), j ||= requestAnimationFrame(M));
	};
	e.addEventListener("transitionrun", N), e.addEventListener("transitionend", P), e.addEventListener("transitioncancel", P);
	let F = new ResizeObserver(() => k());
	return F.observe(e), addEventListener("resize", k), {
		regler(e, t, n, r, l) {
			let u = JSON.stringify(n) !== JSON.stringify(o) || r !== s || l !== c || t !== a;
			for (let t of i) e.includes(t) || F.unobserve(t);
			for (let t of e) i.includes(t) || F.observe(t);
			i = e, a = t, o = n, s = r, c = l, u && (y = null, _ = null), k();
		},
		suivre: k,
		detruire() {
			O(), F.disconnect(), removeEventListener("resize", k), e.removeEventListener("transitionrun", N), e.removeEventListener("transitionend", P), e.removeEventListener("transitioncancel", P), j && cancelAnimationFrame(j), g?.destroy(), l.remove(), f.remove(), m?.filtre.remove();
		}
	};
}
var mn = null, hn = null;
function gn(e, t, n) {
	let r = e.getBoundingClientRect(), i = e instanceof HTMLImageElement ? e.naturalWidth : e instanceof HTMLVideoElement ? e.videoWidth : e.width, a = e instanceof HTMLImageElement ? e.naturalHeight : e instanceof HTMLVideoElement ? e.videoHeight : e.height;
	if (r.width <= 0 || r.height <= 0 || i <= 0 || a <= 0) return null;
	let o = e instanceof HTMLCanvasElement ? "fill" : getComputedStyle(e).objectFit, s = i / r.width, c = a / r.height, l = 0, u = 0;
	if (o === "cover" || o === "contain") {
		let e = o === "cover" ? Math.max(r.width / i, r.height / a) : Math.min(r.width / i, r.height / a);
		s = c = 1 / e, l = (r.width - i * e) / 2, u = (r.height - a * e) / 2;
	}
	let d = (t - r.left - l) * s, f = (n - r.top - u) * c;
	if (d < 0 || f < 0 || d >= i || f >= a || (mn ??= document.createElement("canvas"), mn.width = mn.height = 1, hn ??= mn.getContext("2d", { willReadFrequently: !0 }), !hn)) return null;
	try {
		hn.clearRect(0, 0, 1, 1), hn.drawImage(e, d, f, 1, 1, 0, 0, 1, 1);
		let t = hn.getImageData(0, 0, 1, 1).data;
		return t[3] > 20 ? [
			t[0],
			t[1],
			t[2]
		] : null;
	} catch {
		return null;
	}
}
var _n = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/;
function vn(e) {
	let t = _n.exec(getComputedStyle(e).backgroundColor);
	return t && (t[4] === void 0 ? 1 : t[4].endsWith("%") ? Number.parseFloat(t[4]) / 100 : Number(t[4])) >= .9 ? [
		Number(t[1]),
		Number(t[2]),
		Number(t[3])
	] : null;
}
function yn(e, t) {
	let n = (n) => e.some((e) => e.contains(n)) || n.closest("[data-verre-union], [data-verre-lueur]") != null || t.contains(n) && n !== t && n.closest("[data-verre]") != null, r = [];
	for (let t of e) {
		let e = t.getBoundingClientRect();
		if (!(e.width < 10 || e.height < 10)) for (let t of [.28, .72]) for (let i = 0; i < 5; i++) {
			let a = e.left + (i + .5) / 5 * e.width, o = e.top + e.height * t;
			if (a < 0 || o < 0 || a >= innerWidth || o >= innerHeight) continue;
			let s = null;
			for (let e of document.elementsFromPoint(a, o)) if (!n(e) && ((e instanceof HTMLImageElement || e instanceof HTMLVideoElement || e instanceof HTMLCanvasElement) && (s = gn(e, a, o)), s ??= vn(e), s)) break;
			r.push(s ?? vn(document.body) ?? vn(document.documentElement) ?? [
				255,
				255,
				255
			]);
		}
	}
	return r;
}
function bn(e) {
	let t = [], n = .18, r = {
		committed: null,
		candidate: null,
		candidateSince: null
	}, i = 0, a = 0, o = 0, s = 0, c = -Infinity, l = () => {
		if (a = 0, c = performance.now(), !t.length) return;
		let o = yn(t, e);
		if (!o.length) return;
		let s = r.committed ?? void 0, l = Ut(o, {
			baseTintAlpha: n,
			previousPolarity: s
		});
		r = Ht(r, l.polarity, performance.now()).state;
		let d = r.committed;
		d && (e.setAttribute("data-verre-encre-etat", d === "light" ? "clair" : "sombre"), d === l.polarity && (e.style.setProperty("--optique-voile", l.scrimRgb.join(" ")), e.style.setProperty("--optique-voile-alpha", String(l.scrimAlpha)))), r.candidate && !i && (i = window.setTimeout(() => {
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
	}), addEventListener("resize", u), document.addEventListener("load", d, !0), {
		regler(e, r, i) {
			t = e, n = r, i && !o && (o = window.setInterval(u, 300)), !i && o && (clearInterval(o), o = 0), u();
		},
		detruire() {
			removeEventListener("scroll", u, { capture: !0 }), removeEventListener("resize", u), document.removeEventListener("load", d, !0), a && cancelAnimationFrame(a), i && clearTimeout(i), s && clearTimeout(s), o && clearInterval(o), e.removeAttribute("data-verre-encre-etat"), e.style.removeProperty("--optique-voile"), e.style.removeProperty("--optique-voile-alpha");
		}
	};
}
export { bn as monterEncre, pn as monterFusion, fn as monterSurface };
