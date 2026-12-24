import { n as e } from "./timeline-CRrgxaai.js";
import { i as t } from "./courbes-hHSWNH1-.js";
import { n } from "./rythme-DczKDj2j.js";
import { t as r } from "./schema-BDuHVhSz.js";
// src/presse/couloir.ts
var i = [
	"pointeur",
	"defilement",
	"glisser",
	"auto",
	"molette"
], a = [
	"micro",
	"tunnel",
	"lookbook",
	"doux",
	"rapide"
], o = Object.freeze({
	duree: null,
	courbe: null,
	profondeur: 1.6,
	angle: 0,
	horizon: 50,
	cote: "droite",
	hauteur: 1.2,
	largeur: .8,
	bande: .06,
	ecart: 6,
	filet: "#ffffff",
	vitesse: .8,
	inertie: .6,
	pilotage: ["pointeur", "glisser"],
	sens: 1,
	sansfin: !0,
	aberration: .5,
	flou: .3,
	vide: 0,
	survol: 0,
	ouvre: "non",
	fond: "",
	mur: "un",
	ouverture: .35,
	mode: "mur",
	preset: null
}), s = {
	micro: {
		profondeur: 1.4,
		hauteur: 1.25,
		largeur: .8,
		bande: .055,
		ecart: 6,
		filet: "#ffffff",
		vitesse: .9,
		inertie: .55,
		pilotage: [
			"pointeur",
			"auto",
			"glisser"
		],
		aberration: .75,
		flou: .45,
		vide: .14,
		fond: "#f2f3ef"
	},
	tunnel: {
		mur: "deux",
		ouverture: .42,
		hauteur: .62,
		profondeur: 1.05,
		bande: .035,
		largeur: .9,
		ecart: 4,
		filet: "#1c1d20",
		vitesse: 1.1,
		inertie: .55,
		pilotage: [
			"pointeur",
			"auto",
			"glisser"
		],
		aberration: .9,
		flou: .55,
		vide: .1,
		fond: "#0e0f11"
	},
	lookbook: {
		profondeur: 2.2,
		hauteur: .98,
		largeur: .75,
		bande: .085,
		ecart: 10,
		vitesse: .45,
		inertie: .75,
		pilotage: ["pointeur", "glisser"],
		aberration: .12,
		flou: 0,
		vide: 0,
		survol: .08
	},
	doux: {
		profondeur: 2.8,
		hauteur: 1.1,
		vitesse: .32,
		inertie: .85,
		pilotage: [
			"auto",
			"pointeur",
			"glisser"
		],
		aberration: .12,
		flou: .08,
		vide: .06
	},
	rapide: {
		profondeur: 1.1,
		hauteur: 1.3,
		vitesse: 2.2,
		inertie: .3,
		pilotage: [
			"pointeur",
			"auto",
			"glisser",
			"molette"
		],
		aberration: 1.2,
		flou: .9,
		vide: .1
	}
}, c = (e, t, n) => Math.max(t, Math.min(n, e)), l = {
	profondeur: [.4, 8],
	angle: [-30, 30],
	horizon: [5, 95],
	hauteur: [.15, 2.5],
	largeur: [.25, 3],
	bande: [.01, .3],
	ecart: [0, 40],
	vitesse: [0, 6],
	inertie: [0, 1],
	aberration: [0, 2],
	flou: [0, 2],
	vide: [0, .6],
	survol: [0, .5],
	ouverture: [0, 1.5]
}, u = Object.keys(l);
function d(e) {
	if (e == null) return null;
	let t = e.trim();
	return t ? t.length <= 64 && /^[#a-z0-9(),.%\s/-]+$/i.test(t) && !/url|expression/i.test(t) ? t : null : "";
}
var f = (e) => e === "" || e === "oui" || e === "1" || e === "true", p = (e) => e === "non" || e === "0" || e === "false";
function m(e) {
	let t = /* @__PURE__ */ new Set();
	for (let n of e.toLowerCase().split(/[\s,+|]+/)) i.includes(n) && t.add(n);
	return [...t];
}
var h = (e) => "couloir" + e[0].toUpperCase() + e.slice(1);
function g(e) {
	let n = (e.couloirPresets ?? "").trim().toLowerCase(), i = a.includes(n) ? n : null, g = {
		...o,
		pilotage: [...o.pilotage],
		...i ? s[i] : {},
		preset: i
	};
	i && s[i].pilotage && (g.pilotage = [...s[i].pilotage]);
	for (let t of u) {
		let n = e[h(t)];
		if (n == null || n.trim() === "") continue;
		let r = Number(n.replace(",", "."));
		Number.isFinite(r) && (g[t] = c(r, l[t][0], l[t][1]));
	}
	let _ = e.couloirCote?.trim();
	(_ === "droite" || _ === "gauche") && (g.cote = _);
	let v = e.couloirMur?.trim();
	v === "un" || v === "deux" || v === "trois" ? g.mur = v : (v === "1" || v === "2" || v === "3") && (g.mur = [
		"un",
		"deux",
		"trois"
	][Number(v) - 1]);
	let y = e.couloirMode?.trim();
	(y === "mur" || y === "plafond") && (g.mode = y);
	let b = e.couloirOuvre?.trim();
	b === "non" || b === "visionneuse" ? g.ouvre = b : (b === "" || b === "oui") && (g.ouvre = "visionneuse"), e.couloirPilotage != null && (g.pilotage = m(e.couloirPilotage));
	let x = e.couloirSens?.trim();
	if (x === "arriere" || x === "-1" ? g.sens = -1 : (x === "avant" || x === "1") && (g.sens = 1), e.couloirSansfin != null) {
		let t = e.couloirSansfin.trim().toLowerCase();
		p(t) ? g.sansfin = !1 : f(t) && (g.sansfin = !0);
	}
	let S = d(e.couloirFilet);
	S && (g.filet = S);
	let C = d(e.couloirFond);
	if (C != null && (g.fond = C), e.couloirDuree != null) {
		let t = r(e.couloirDuree, "s");
		t !== null && t > 0 && (g.duree = c(t, .05, 10));
	}
	if (e.couloirCourbe != null) {
		let n = t(e.couloirCourbe);
		n.ok && (g.courbe = n.genre === "nom" ? n.nom : n.css);
	}
	return g;
}
var _ = .6, v = (e) => String(Math.round(e * 1e3) / 1e3);
function y(e) {
	let t = g(e.preset ? { couloirPresets: e.preset } : {}), n = ["data-couloir"];
	e.preset && n.push(`data-couloir-presets="${e.preset}"`);
	let r = (e, t) => n.push(`data-couloir-${e}="${t}"`);
	for (let n of [
		"mode",
		"mur",
		"cote"
	]) e[n] !== t[n] && r(n, e[n]);
	for (let n of u) Math.abs(e[n] - t[n]) > 1e-6 && r(n, v(e[n]));
	return e.pilotage.join(" ") !== t.pilotage.join(" ") && r("pilotage", e.pilotage.join(" ")), e.sens !== t.sens && r("sens", e.sens === 1 ? "avant" : "arriere"), e.sansfin !== t.sansfin && r("sansfin", e.sansfin ? "oui" : "non"), e.ouvre !== t.ouvre && r("ouvre", e.ouvre), e.filet !== t.filet && r("filet", e.filet), e.fond !== t.fond && r("fond", e.fond), e.duree !== t.duree && e.duree !== null && r("duree", v(e.duree)), e.courbe !== t.courbe && e.courbe !== null && r("courbe", e.courbe), n.join(" ");
}
var b = 1.1, x = 26;
function S(e, t, n) {
	let r = e.mode === "plafond", i = Math.max(1, r ? n : t), a = Math.max(1, r ? t : n), o = Math.min(i, a), s = e.profondeur, l = Math.max(2, e.hauteur * o), u = Math.min(l / 1.01, Math.max(1, e.bande * o, l * s / (s + 26)));
	return {
		L: i,
		C: a,
		R: o,
		u0: .03 * i,
		uf: (r ? c(1 - e.horizon / 100, .2, .95) : .78) * i,
		P: s,
		b: u * e.largeur,
		H0: l,
		hb: u,
		dc: s * (l / u - 1),
		c0: r ? a / 2 : a * e.horizon / 100,
		pente: Math.tan(e.angle * Math.PI / 180),
		ecart: e.ecart,
		ouverture: e.ouverture * o,
		murs: e.mur === "trois" ? 3 : e.mur === "deux" ? 2 : 1,
		mode: e.mode,
		cote: e.cote
	};
}
var C = (e, t) => e >= 0 ? t / (t + e) : Math.exp(-e / t), w = (e, t) => e >= 0 ? t / (t + e) ** 2 : Math.exp(-e / t) / t, T = (e, t) => e / t > 30 ? e : t * Math.log1p(Math.exp(e / t)), E = (e, t) => 1 / (1 + Math.exp(-e / t)), D = (e, t) => t.uf - (t.uf - t.u0) * C(e, t.P) + t.b * T(e - t.dc, b), ee = (e, t) => (t.uf - t.u0) * w(e, t.P) + t.b * E(e - t.dc, b), O = (e, t) => ((t.H0 * C(e, t.P)) ** 4 + t.hb ** 4) ** .25;
function te(e, t) {
	let n = -8, r = 4e3;
	for (let i = 0; i < 64; i++) {
		let i = (n + r) / 2;
		D(i, t) < e ? n = i : r = i;
	}
	return (n + r) / 2;
}
var k = (e, t) => t.ecart > 0 ? Math.max(.5, t.ecart * O(e, t) / t.H0) : 0;
function A(e, t, n = O(e, t)) {
	let r = t.c0 + t.pente * (D(e, t) - t.uf);
	if (t.murs === 1) return [r];
	let i = Math.max(t.ouverture * O(e, t) / t.H0, k(e, t));
	return t.murs === 2 ? [r - (n + i) / 2, r + (n + i) / 2] : [
		r - n - i,
		r,
		r + n + i
	];
}
function ne(e, t = 400) {
	for (let n = 1; n <= t; n++) if (D(n, e) > e.L + 8) return n + 1;
	return t;
}
function j(e, t, n, r) {
	let i = e - t;
	return !r || n <= 0 ? i : ((i + 2) % n + n) % n - 2;
}
function re(e, t, n) {
	if (!(n > 0)) return t - e;
	let r = (t - e) % n;
	return r > n / 2 && (r -= n), r < -n / 2 && (r += n), r;
}
function M(e, t = 0) {
	let n = (Math.imul(e + 1, 2654435761) ^ Math.imul(t + 7, 2246822507)) >>> 0;
	return n = Math.imul(n ^ n >>> 16, 2146121005) >>> 0, n = Math.imul(n ^ n >>> 15, 2221713035) >>> 0, ((n ^ n >>> 16) >>> 0) / 4294967296;
}
function N(e, t, n = 0) {
	let r = [];
	for (let i = 0, a = 0; i < e; a++) r.length > 0 && r[r.length - 1] !== -1 && t > 0 && M(a, n) < t ? r.push(-1) : r.push(i++);
	return r;
}
function ie(e, t, n, r, i = 0) {
	if (e <= 0) return [];
	let a = N(e, t, i);
	if (!r) return a;
	let o = [...a];
	for (; o.length < n;) o.push(...a);
	return o;
}
function ae(e, t, n, r) {
	let [i, a] = e, [o, s] = t, [c, l] = n, [u, d] = r, f = o - c, p = u - c, m = i - o + c - u, h = s - l, g = d - l, _ = a - s + l - d, v = 0, y = 0;
	if (Math.abs(m) > 1e-9 || Math.abs(_) > 1e-9) {
		let e = f * g - p * h;
		Math.abs(e) > 1e-12 && (v = (m * g - p * _) / e, y = (f * _ - m * h) / e);
	}
	return [
		o - i + v * o,
		u - i + y * u,
		i,
		s - a + v * s,
		d - a + y * d,
		a,
		v,
		y,
		1
	];
}
function P(e, t, n) {
	let r = e[6] * t + e[7] * n + e[8];
	return [(e[0] * t + e[1] * n + e[2]) / r, (e[3] * t + e[4] * n + e[5]) / r];
}
function F(e) {
	let [t, n, r, i, a, o, s, c, l] = e, u = a * l - o * c, d = -(i * l - o * s), f = i * c - a * s, p = t * u + n * d + r * f || 1e-12;
	return [
		u / p,
		-(n * l - r * c) / p,
		(n * o - r * a) / p,
		d / p,
		(t * l - r * s) / p,
		-(t * o - r * i) / p,
		f / p,
		-(t * c - n * s) / p,
		(t * a - n * i) / p
	];
}
function oe(e, t, n) {
	let [r, i, a, o, s, c, l, u, d] = e;
	return [
		r / t,
		o / t,
		0,
		l / t,
		i / n,
		s / n,
		0,
		u / n,
		0,
		0,
		1,
		0,
		a,
		c,
		0,
		d
	];
}
function I(e, t, n) {
	return n.mode === "plafond" ? n.cote === "droite" ? [t, n.L - e] : [t, e] : n.cote === "droite" ? [e, t] : [n.L - e, t];
}
function se(e, t, n) {
	return n.mode === "plafond" ? n.cote === "droite" ? [n.L - t, e] : [t, e] : n.cote === "droite" ? [e, t] : [n.L - e, t];
}
function ce(e, t, n, r = 1) {
	let i = e, a = e + 1, o = D(i, n), s = D(a, n), l = O(i, n) * r, u = O(a, n) * r, d = A(i, n, l)[t] ?? 0, f = A(a, n, u)[t] ?? 0, p = I(o, d - l / 2, n), m = I(o, d + l / 2, n), h = I(s, f - u / 2, n), g = I(s, f + u / 2, n), _;
	_ = n.mode === "plafond" ? n.cote === "droite" ? [
		h,
		g,
		m,
		p
	] : [
		p,
		m,
		g,
		h
	] : n.cote === "droite" ? [
		p,
		h,
		g,
		m
	] : [
		h,
		p,
		m,
		g
	];
	let v = 1, y = k(a, n);
	if (y > 0) {
		let e = (D(Math.max(i + .05, a - y / ee(a, n)), n) - o) / (s - o || 1), t = I(o + e * (s - o), d - l / 2 + e * (f - u / 2 - (d - l / 2)), n), [r, p] = P(F(ae(..._)), t[0], t[1]);
		v = c(n.mode === "plafond" ? n.cote === "droite" ? 1 - p : p : n.cote === "droite" ? r : 1 - r, .05, 1);
	}
	return {
		quad: _,
		part: v,
		uProche: o,
		uLoin: s
	};
}
var le = (e, t) => t * (.12 + 1.88 * c(e, 0, 1) ** 2), ue = .35, de = (e) => .06 + c(e, 0, 1) * 1.1, L = (e, t, n, r) => t + (e - t) * Math.exp(-Math.max(0, n) / Math.max(.001, r)), fe = (e, t, n = 10) => t > 0 ? Math.min(n, Math.abs(e) * t * 4) : 0, pe = (e, t, n = 10) => t > 0 ? Math.min(n, Math.abs(e) * t * 3) : 0, me = (e, t) => c((t - e) / 2, 0, 1), R = 44, he = "http://www.w3.org/2000/svg", z = 560, B = "\n.couloir { position: relative; overflow: hidden; display: block; margin: 0; padding: 0; list-style: none;\n  contain: layout paint style; background: var(--couloir-fond, transparent); touch-action: pan-y;\n  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }\n.couloir.couloir-plafond { touch-action: pan-x; }\n.couloir.couloir-glisse { cursor: grabbing; }\n.couloir > .couloir-panneau { position: absolute; left: 0; top: 0; margin: 0; padding: 0; box-sizing: border-box;\n  width: var(--couloir-w); height: var(--couloir-h); transform-origin: 0 0; overflow: hidden; visibility: hidden;\n  background: var(--couloir-filet, #fff); backface-visibility: hidden; list-style: none; }\n.couloir-contenu { display: block; width: 100%; height: 100%; margin: 0; padding: 0; transform-origin: var(--couloir-origine, 0 0);\n  color: inherit; text-decoration: none; border: 0; background: none; font: inherit; cursor: inherit; }\n.couloir-contenu img, img.couloir-contenu { display: block; width: 100%; height: 100%; object-fit: cover; -webkit-user-drag: none; }\n.couloir-contenu > figure, .couloir-contenu > a, .couloir-contenu > button { display: block; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; }\n.couloir-panneau figcaption, .couloir-panneau .couloir-cache { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;\n  overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }\n.couloir > .couloir-vide { background: var(--couloir-vide, color-mix(in srgb, var(--couloir-filet, #fff) 55%, #c9ccc6)); }\n.couloir-ouvrable .couloir-panneau:not(.couloir-vide) { cursor: zoom-in; }\n.couloir .couloir-cible:focus { outline: none; }\n.couloir .couloir-cible:focus-visible { outline: 4px solid var(--couloir-focus, #1d4ed8); outline-offset: -4px; }\n.couloir-commandes { position: relative; z-index: 3; display: flex; gap: 8px; width: max-content; height: 0;\n  margin: 0 0 0 max(16px, env(safe-area-inset-left)); transform: translateY(calc(-100% - 16px)); align-items: end; }\n.couloir-commandes button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border-radius: 50%;\n  border: 1px solid color-mix(in srgb, currentColor 35%, transparent); color: inherit; cursor: pointer;\n  background: color-mix(in srgb, var(--couloir-fond-commandes, #fff) 82%, transparent); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }\n.couloir-commandes button:hover { background: color-mix(in srgb, var(--couloir-fond-commandes, #fff) 96%, transparent); }\n.couloir-commandes button:focus-visible { outline: 3px solid var(--couloir-focus, #1d4ed8); outline-offset: 2px; }\n.couloir-commandes svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n.couloir-commandes [hidden] { display: none !important; }\n.couloir-dialogue { max-width: min(92vw, 1100px); max-height: 92vh; padding: 0; border: 0; background: #111; color: #f2f2f2; }\n.couloir-dialogue::backdrop { background: rgba(10, 10, 12, 0.82); }\n.couloir-dialogue img { display: block; max-width: 100%; max-height: calc(92vh - 56px); object-fit: contain; }\n.couloir-dialogue p { margin: 0; padding: 10px 56px 12px 14px; font-size: 14px; }\n.couloir-dialogue button { position: absolute; top: 6px; right: 6px; width: 44px; height: 44px; border: 0; border-radius: 50%; background: rgba(0,0,0,.5); color: inherit; font-size: 20px; cursor: pointer; }\n", V = {
	precedent: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M15 5l-7 7 7 7\"/></svg>",
	suivant: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 5l7 7-7 7\"/></svg>",
	pause: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 6v12M15 6v12\"/></svg>",
	lecture: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M8 5.5v13l10-6.5z\"/></svg>"
}, H = !1, ge = 0, _e = () => typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").matches, ve = "a[href], button, [tabindex]:not([tabindex='-1']), input, select, textarea", U = /* @__PURE__ */ new WeakMap(), W = (e) => U.get(e) ?? null;
function G(t) {
	let r = [...t.children].filter((e) => !e.classList.contains("couloir-commandes"));
	if (!r.length) return null;
	let i = `couloir-${++ge}`, a = t.tagName === "UL" || t.tagName === "OL";
	t.classList.add("couloir"), t.setAttribute("role", "list"), t.hasAttribute("aria-roledescription") || t.setAttribute("aria-roledescription", "couloir d'images");
	let o = r.map((e) => {
		let n, r;
		a && e.tagName === "LI" ? (n = e, e.children.length === 1 && e.firstElementChild instanceof HTMLElement ? r = e.firstElementChild : (r = document.createElement("div"), r.append(...e.childNodes), e.append(r))) : (n = document.createElement("div"), t.insertBefore(n, e), n.append(e), r = e), n.classList.add("couloir-panneau"), n.tagName !== "LI" && n.setAttribute("role", "listitem"), r.classList.add("couloir-contenu");
		for (let e of n.querySelectorAll("img")) e.decoding = "async", e.draggable = !1;
		let i = (r.matches(ve) ? r : n.querySelector(ve)) ?? n;
		return i.classList.add("couloir-cible"), {
			el: n,
			contenu: r,
			cible: i
		};
	}), s = o.length, l = document.createElementNS(he, "svg");
	l.setAttribute("aria-hidden", "true"), l.setAttribute("width", "0"), l.setAttribute("height", "0"), l.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
	let u = (e) => {
		let t = document.createElementNS(he, "filter");
		t.id = `${i}-${e}`, t.setAttribute("x", "-6%"), t.setAttribute("y", "-6%"), t.setAttribute("width", "112%"), t.setAttribute("height", "112%"), t.setAttribute("color-interpolation-filters", "sRGB"), t.innerHTML = "<feGaussianBlur in=\"SourceGraphic\" stdDeviation=\"0 0\" result=\"f\"/>\n      <feColorMatrix in=\"f\" type=\"matrix\" values=\"1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0\" result=\"r\"/>\n      <feOffset in=\"r\" dx=\"0\" dy=\"0\" result=\"r2\"/>\n      <feColorMatrix in=\"f\" type=\"matrix\" values=\"0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0\" result=\"g\"/>\n      <feColorMatrix in=\"f\" type=\"matrix\" values=\"0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0\" result=\"b\"/>\n      <feOffset in=\"b\" dx=\"0\" dy=\"0\" result=\"b2\"/>\n      <feBlend in=\"r2\" in2=\"g\" mode=\"screen\" result=\"rg\"/>\n      <feBlend in=\"rg\" in2=\"b2\" mode=\"screen\"/>", l.append(t);
		let [n, , r, , , a] = [...t.children];
		return {
			flou: n,
			r,
			b: a,
			ecrit: ""
		};
	}, d = [u("a"), u("b")];
	document.body.append(l);
	let f = null, p = document.createElement("button"), m = document.createElement("button"), h = document.createElement("button");
	for (let [e, t, n] of [
		[
			p,
			"Image précédente",
			V.precedent
		],
		[
			m,
			"Image suivante",
			V.suivant
		],
		[
			h,
			"Mettre en pause le défilement",
			V.pause
		]
	]) e.type = "button", e.setAttribute("aria-label", t), e.title = t, e.innerHTML = n;
	h.setAttribute("aria-pressed", "false");
	let _ = t.dataset.couloirCommandes?.trim();
	if (_ !== "non") {
		f = document.createElement("div"), f.className = "couloir-commandes", f.setAttribute("role", "group"), f.setAttribute("aria-label", `Commandes : ${t.getAttribute("aria-label") ?? "couloir d'images"}`), f.append(p, m, h);
		let e = _ && _.startsWith("#") ? document.querySelector(_) : null;
		e ? (f.style.transform = "none", f.style.height = "auto", f.style.margin = "0", e.append(f)) : t.after(f);
	}
	let v = g(t.dataset), y = S(v, t.clientWidth, t.clientHeight), b = _e(), x = [], C = [], w = 0, T = Infinity, E = 0, D = 0, O = null, k = null, A = null, M = !1, N = !0, P = null, F = 0, I = -1, R = null, B = /* @__PURE__ */ new Map(), H = null, W = !1, G = 0, K = 0, q = (e) => v.pilotage.includes(e) && (!b || e !== "pointeur" && e !== "auto"), be = (e) => e < 1.15, xe = () => {
		for (let e of x) (e.el.classList.contains("couloir-copie") || e.el.classList.contains("couloir-vide")) && e.el.remove();
		for (let e of o) e.el.style.transform = "", e.el.style.visibility = "", e.el.style.opacity = "", e.el.style.filter = "";
		G = t.clientWidth, K = t.clientHeight, y = S(v, G, K);
		let e = ne(y, 400), n = Math.min(44, e + 2);
		T = e + 2 > 44 ? 41.5 : Infinity, C = ie(s, v.vide, n, v.sansfin, s), w = C.length;
		let r = v.mode === "plafond";
		t.classList.toggle("couloir-plafond", r), t.classList.toggle("couloir-ouvrable", v.ouvre === "visionneuse"), t.style.setProperty("--couloir-w", `${r ? z : Math.round(z * v.largeur)}px`), t.style.setProperty("--couloir-h", `${r ? Math.round(z * v.largeur) : z}px`), t.style.setProperty("--couloir-filet", v.filet), v.fond ? t.style.setProperty("--couloir-fond", v.fond) : t.style.removeProperty("--couloir-fond"), t.style.setProperty("--couloir-origine", r ? v.cote === "droite" ? "50% 100%" : "50% 0" : v.cote === "droite" ? "0 50%" : "100% 50%");
		let i = /* @__PURE__ */ new Set();
		x = [];
		for (let e = 0; e < y.murs; e++) C.forEach((n, r) => {
			let s, c = null;
			if (n < 0) s = document.createElement(a ? "li" : "div"), s.className = "couloir-panneau couloir-vide", s.setAttribute("aria-hidden", "true"), s.setAttribute("role", "presentation");
			else if (e === 0 && !i.has(n)) i.add(n), s = o[n].el, c = o[n].contenu;
			else {
				s = o[n].el.cloneNode(!0), s.classList.add("couloir-copie"), s.setAttribute("aria-hidden", "true"), s.setAttribute("role", "presentation"), s.removeAttribute("id");
				for (let e of s.querySelectorAll("[id]")) e.removeAttribute("id");
				for (let e of s.querySelectorAll(".couloir-cible, a[href], button, [tabindex]")) e.tabIndex = -1, e.classList.remove("couloir-cible");
				s.classList.remove("couloir-cible"), s.hasAttribute("tabindex") && (s.tabIndex = -1), c = s.querySelector(".couloir-contenu");
			}
			(s.classList.contains("couloir-copie") || n < 0) && t.append(s), x.push({
				el: s,
				contenu: c,
				rang: n,
				mur: e,
				j: r,
				tf: "",
				ct: "",
				vu: !1,
				op: "",
				fi: ""
			});
		});
		for (let e of x) e.el.style.visibility = "hidden";
		v.sansfin || (E = c(E, 0, Math.max(0, w - 1))), ke(), J(), Y();
	}, Se = () => {
		let e = -1, t = Infinity;
		for (let n = 0; n < w; n++) {
			if (C[n] < 0) continue;
			let r = j(n, E, w, v.sansfin), i = Math.abs(r - 0) + (r < -.5 ? .6 : 0);
			i < t && (t = i, e = n);
		}
		return e;
	}, J = () => {
		let e = b ? 0 : fe(D, v.aberration), n = b ? 0 : pe(D, v.flou), r = e > .35 || n > .35;
		d.forEach((t, r) => {
			let i = (e) => Math.round(e * (r === 0 ? 1 : .45) * 4) / 4, a = i(e), o = i(n), s = v.mode === "plafond", c = v.sens * (v.cote === "droite" ? 1 : -1) * (s ? -1 : 1), l = `${a}|${o}|${s}|${c}`;
			if (l !== t.ecrit) {
				t.ecrit = l, t.flou.setAttribute("stdDeviation", s ? `0 ${o}` : `${o} 0`);
				for (let [e, n] of [[t.r, 1], [t.b, -1]]) e.setAttribute(s ? "dy" : "dx", String(a * n * c)), e.setAttribute(s ? "dx" : "dy", "0");
			}
		});
		let a = v.mode === "plafond" ? z : z * v.largeur, o = v.mode === "plafond" ? z * v.largeur : z;
		for (let e of x) {
			let t = j(e.mur === 0 || !v.sansfin ? e.j : e.j + Math.round(w * e.mur / y.murs) + 1, E, w, v.sansfin), n = T === Infinity ? 1 : me(t, T), s = 1 + (B.get(e.el) ?? 0) * v.survol, c = ce(t, e.mur, y, s), l = n > .01 && c.uLoin > -1 && c.uProche < y.L + 1 && t > -2.2;
			if (l !== e.vu && (e.vu = l, e.el.style.visibility = l ? "visible" : "hidden"), !l) {
				e.fi && (e.el.style.filter = e.fi = "");
				continue;
			}
			let u = `matrix3d(${oe(ae(...c.quad), a, o).map((e) => Math.abs(e) < 1e-12 ? 0 : +e.toPrecision(7)).join(",")})`;
			if (u !== e.tf && (e.tf = u, e.el.style.transform = u), e.contenu) {
				let t = Math.round(c.part * 2e3) / 2e3, n = t >= .9995 ? "" : v.mode === "plafond" ? `scale(1,${t})` : `scale(${t},1)`;
				n !== e.ct && (e.ct = n, e.contenu.style.transform = n);
			}
			let d = n >= .999 ? "" : n.toFixed(3);
			d !== e.op && (e.op = d, e.el.style.opacity = d);
			let f = r && e.rang >= 0 ? be(t) ? `url(#${i}-a)` : t < 3 ? `url(#${i}-b)` : "" : "";
			f !== e.fi && (e.fi = f, e.el.style.filter = f);
			let p = R === e.el ? "5" : "";
			e.el.style.zIndex !== p && (e.el.style.zIndex = p);
		}
		let s = Se(), c = s >= 0 ? C[s] : -1;
		c !== I && c >= 0 && (I = c, t.dispatchEvent(new CustomEvent("couloir:change", { detail: { index: c } })));
	}, Ce = () => M || H?.parti ? 0 : q("pointeur") && A != null ? le(A, v.vitesse) : q("auto") && N ? v.vitesse * ue : 0, we = () => {
		if (!N || document.hidden) return !1;
		if (O != null || H?.parti || Math.abs(D) > .002 || Math.abs(Ce()) > .002) return !0;
		for (let [e, t] of B) if (Math.abs(t - +(e === R)) > .002) return !0;
		return !1;
	}, Te = (e) => {
		P = null;
		let r = F ? Math.min(.05, (e - F) / 1e3) : 1 / 60;
		if (F = e, O != null && k && k.vers === O) {
			k.t0 ??= e - r * 1e3;
			let t = (e - k.t0) / k.dur;
			D = 0, t >= 1 ? (E = O, O = null, k = null) : E = k.de + (k.vers - k.de) * k.f(Math.max(0, t));
		} else O == null ? H?.parti || (D = L(D, Ce(), r, M ? Math.min(.25, de(v.inertie)) : de(v.inertie)), Math.abs(D) < .002 && Math.abs(Ce()) < .002 && (D = 0), E += D * v.sens * r) : (E = L(E, O, r, b ? .001 : .16), D = 0, Math.abs(E - O) < .0015 && (E = O, O = null));
		if (v.sansfin) Math.abs(E) > w * 1e3 && (E = (E % w + w) % w);
		else {
			let e = c(E, 0, Math.max(0, w - 1));
			e !== E && (E = e, D = 0);
		}
		for (let [e, t] of B) {
			let n = +(e === R), i = L(t, n, r, .14);
			Math.abs(i - n) < .002 && n === 0 ? B.delete(e) : B.set(e, Math.abs(i - n) < .002 ? n : i);
		}
		J();
		let i = we();
		t.classList.toggle("couloir-bouge", i), i ? P = n(Te, O != null || H ? "plein" : "fluide") : (F = 0, D === 0 && J());
	}, Y = () => {
		!P && we() && (F = 0, t.classList.add("couloir-bouge"), P = n(Te));
	}, X = (n, r = !1) => {
		if (!w) return;
		let i = (n % s + s) % s, a = E, o = Infinity;
		for (let e = 0; e < w; e++) {
			if (C[e] !== i) continue;
			let t = v.sansfin ? re(E, e, w) : e - E;
			Math.abs(t) < Math.abs(o) && (o = t, a = E + t);
		}
		D = 0, r || b ? (b && !r && typeof t.animate == "function" && t.animate([
			{ opacity: 1 },
			{
				opacity: .35,
				offset: .4
			},
			{ opacity: 1 }
		], {
			duration: 220,
			easing: "ease-out"
		}), O = null, E = a, J()) : (O = a, k = v.duree !== null || v.courbe !== null ? {
			de: E,
			vers: a,
			t0: null,
			dur: (v.duree ?? .6) * 1e3,
			f: e(v.courbe ?? "out")
		} : null, Y());
	}, Ee = () => X(I + 1), De = () => X(I - 1), Oe = (e) => {
		M = e ?? !M, h.setAttribute("aria-pressed", String(M));
		let t = M ? "Reprendre le défilement" : "Mettre en pause le défilement";
		return h.setAttribute("aria-label", t), h.title = t, h.innerHTML = M ? V.lecture : V.pause, Y(), M;
	}, ke = () => {
		h.hidden = b || !(v.pilotage.includes("auto") || v.pilotage.includes("pointeur"));
	};
	p.addEventListener("click", De), m.addEventListener("click", Ee), h.addEventListener("click", () => Oe());
	let Ae = (e) => {
		let n = t.getBoundingClientRect();
		return se(e.clientX - n.left, e.clientY - n.top, y);
	}, Z = (e) => e instanceof Element ? e.closest(".couloir-panneau") : null, je = (e) => {
		let [n] = Ae(e);
		if (e.pointerType === "mouse") {
			let e = A;
			A = c(n / y.L, 0, 1), e != null && q("pointeur") && !H?.parti && (D += (A - e) * v.vitesse * 3);
		}
		let r = Z(e.target), i = v.survol > 0 && r && !r.classList.contains("couloir-vide") && !H?.parti ? r : null;
		if (i !== R && (R = i, i && !B.has(i) && B.set(i, 0)), H && e.pointerId === H.id) {
			let r = e.clientX - H.x, i = e.clientY - H.y, a = v.mode === "plafond" ? Math.abs(i) : Math.abs(r), o = v.mode === "plafond" ? Math.abs(r) : Math.abs(i);
			if (!H.parti && a > 6 && a > o) {
				H.parti = !0, W = !0, t.classList.add("couloir-glisse");
				try {
					t.setPointerCapture(e.pointerId);
				} catch {}
				O = null;
			}
			if (H.parti) {
				let e = n - H.u, t = ee(c(te(n, y), -1, 60), y), r = -e / t;
				E += r;
				let i = performance.now(), a = Math.max(1, i - H.t) / 1e3;
				H.vit = .7 * H.vit + r / a * .3, H.t = i, H.u = n, v.sansfin || (E = c(E, 0, Math.max(0, w - 1))), J();
			}
		}
		Y();
	}, Me = (e) => {
		e.pointerType === "mouse" && !H?.parti && (A = null), R = null, Y();
	}, Ne = (e) => {
		if (!q("glisser") || e.button !== 0) return;
		let [t] = Ae(e);
		H = {
			id: e.pointerId,
			u: t,
			t: performance.now(),
			d: E,
			vit: 0,
			parti: !1,
			x: e.clientX,
			y: e.clientY
		}, W = !1;
	}, Q = (e) => {
		if (H && e.pointerId === H.id) {
			if (H.parti) {
				D = c(H.vit, -8, 8) * v.sens, t.classList.remove("couloir-glisse");
				try {
					t.releasePointerCapture(e.pointerId);
				} catch {}
			}
			H = null, e.pointerType !== "mouse" && (A = null), Y();
		}
	}, Pe = (e) => {
		if (!q("molette")) return;
		let t = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
		if (!t) return;
		e.preventDefault();
		let n = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? y.C : 1;
		D = c(D + t * n * .006 * v.sens, -10, 10), O = null, Y();
	}, Fe = typeof scrollY == "number" ? scrollY : 0, Ie = () => {
		let e = scrollY, t = e - Fe;
		Fe = e, q("defilement") && N && t && (D = c(D + t / Math.max(200, y.C) * 4 * v.sens, -10, 10), O = null, Y());
	}, Le = (e) => {
		if (W) {
			W = !1, e.preventDefault(), e.stopPropagation();
			return;
		}
		if (v.ouvre !== "visionneuse") return;
		let t = Z(e.target);
		if (!t || t.classList.contains("couloir-vide")) return;
		let n = x.find((e) => e.el === t);
		!n || n.rang < 0 || (e.preventDefault(), e.stopPropagation(), Re(n.rang));
	}, Re = async (e) => {
		try {
			await (await import("./lightbox-CM1ynWus.js")).openLightbox(t, e, ":scope > .couloir-panneau:not(.couloir-copie):not(.couloir-vide) img");
		} catch {
			ye(o[e].el.querySelector("img"));
		}
	}, ze = (e) => {
		if (e.key !== "Enter" && e.key !== " ") return;
		let t = Z(e.target);
		if (!t || v.ouvre !== "visionneuse" || e.target.matches("a[href], button")) return;
		let n = o.findIndex((e) => e.el === t);
		n < 0 || (e.preventDefault(), Re(n));
	}, Be = (e) => {
		let n = Z(e.target), r = o.findIndex((e) => e.el === n);
		r < 0 || ((r !== I || Math.abs(j(x.find((e) => e.el === n).j, E, w, v.sansfin)) > .6) && X(r), t.scrollLeft = 0, t.scrollTop = 0);
	};
	t.addEventListener("pointermove", je, { passive: !0 }), t.addEventListener("pointerleave", Me, { passive: !0 }), t.addEventListener("pointerdown", Ne, { passive: !0 }), t.addEventListener("pointerup", Q, { passive: !0 }), t.addEventListener("pointercancel", Q, { passive: !0 }), t.addEventListener("wheel", Pe, { passive: !1 }), t.addEventListener("click", Le, !0), t.addEventListener("keydown", ze), t.addEventListener("focusin", Be), t.addEventListener("dragstart", (e) => e.preventDefault()), addEventListener("scroll", Ie, { passive: !0 });
	let $ = null;
	import("./focus-itinerant-D8W65vyv.js").then(({ creerFocusItinerant: e }) => {
		Ke || ($ = e(t, {
			elements: ":scope > .couloir-panneau:not(.couloir-copie) .couloir-cible, :scope > .couloir-panneau.couloir-cible:not(.couloir-copie)",
			orientation: v.mode === "plafond" ? "les-deux" : "horizontal",
			boucle: v.sansfin,
			cle: (e) => String(o.findIndex((t) => t.cible === e)),
			surDeplacement: (e, t) => X(t)
		}));
	});
	let Ve = new ResizeObserver(() => {
		(t.clientWidth !== G || t.clientHeight !== K) && xe();
	});
	Ve.observe(t);
	let He = new IntersectionObserver((e) => {
		N = e[e.length - 1].isIntersecting, N && Y();
	});
	He.observe(t);
	let Ue = () => {
		document.hidden || Y();
	};
	document.addEventListener("visibilitychange", Ue);
	let We = typeof matchMedia == "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null, Ge = () => {
		b = _e(), ke(), J(), Y();
	};
	We?.addEventListener("change", Ge);
	let Ke = !1, qe = {
		aller: X,
		suivant: Ee,
		precedent: De,
		pause: Oe,
		regler: () => {
			let e = v.mode + v.sansfin;
			v = g(t.dataset), xe(), e !== v.mode + v.sansfin && ($?.detruire(), $ = null, import("./focus-itinerant-D8W65vyv.js").then(({ creerFocusItinerant: e }) => {
				Ke || ($ = e(t, {
					elements: ":scope > .couloir-panneau:not(.couloir-copie) .couloir-cible, :scope > .couloir-panneau.couloir-cible:not(.couloir-copie)",
					orientation: v.mode === "plafond" ? "les-deux" : "horizontal",
					boucle: v.sansfin,
					cle: (e) => String(o.findIndex((t) => t.cible === e)),
					surDeplacement: (e, t) => X(t)
				}));
			}));
		},
		reglages: () => ({
			...v,
			pilotage: [...v.pilotage]
		}),
		index: () => I,
		etat: () => ({
			decalage: E,
			vitesse: D,
			actif: P !== null,
			panneaux: x.length
		}),
		detruire: () => {
			Ke = !0, P?.(), Ve.disconnect(), He.disconnect(), $?.detruire(), We?.removeEventListener("change", Ge), document.removeEventListener("visibilitychange", Ue), removeEventListener("scroll", Ie), t.removeEventListener("pointermove", je), t.removeEventListener("pointerleave", Me), t.removeEventListener("pointerdown", Ne), t.removeEventListener("pointerup", Q), t.removeEventListener("pointercancel", Q), t.removeEventListener("wheel", Pe), t.removeEventListener("click", Le, !0), t.removeEventListener("keydown", ze), t.removeEventListener("focusin", Be);
			for (let e of x) (e.el.classList.contains("couloir-copie") || e.el.classList.contains("couloir-vide")) && e.el.remove();
			l.remove(), f?.remove(), U.delete(t);
		}
	};
	return U.set(t, qe), xe(), qe;
}
function ye(e) {
	if (!e) return;
	let t = document.createElement("dialog");
	t.className = "couloir-dialogue", t.setAttribute("aria-label", e.alt || "Image");
	let n = document.createElement("img");
	n.src = e.currentSrc || e.src, n.alt = e.alt;
	let r = document.createElement("p");
	r.textContent = e.alt;
	let i = document.createElement("button");
	i.type = "button", i.setAttribute("aria-label", "Fermer"), i.textContent = "✕", i.addEventListener("click", () => t.close()), t.append(n, r, i), t.addEventListener("close", () => t.remove()), t.setAttribute("closedby", "any"), "closedBy" in HTMLDialogElement.prototype || t.addEventListener("click", (e) => {
		e.target === t && t.close();
	}), document.body.append(t), t.showModal();
}
function K(e = document) {
	let t = /* @__PURE__ */ new Map();
	if (typeof document > "u") return t;
	if (!H) {
		let e = document.createElement("style");
		e.dataset.presse = "couloir", e.textContent = B, document.head.prepend(e), H = !0;
	}
	for (let n of e.querySelectorAll("[data-couloir]")) {
		let e = U.get(n);
		if (e) {
			t.set(n, e);
			continue;
		}
		let r = G(n);
		r && t.set(n, r);
	}
	return t;
}
export { l as BORNES, x as COUDE_MAX, o as DEFAUTS, _ as DUREE_TRAJET, R as PANNEAUX_MAX, ue as PART_AUTO, i as PILOTAGES, s as PRESETS, a as PRESETS_NOMS, fe as aberrationPx, L as amortir, P as appliquer, y as attributsDe, c as borner, ae as carreVersQuad, A as centres, W as controleCouloir, d as couleurSure, G as couloir, N as cycle, te as dDeU, re as ecartBoucle, C as echelle, k as filetDe, pe as flouPx, me as fonduFond, S as geometrie, O as hDe, M as hasard, K as initCouloir, F as inverser, m as lirePilotage, g as lireReglages, oe as matrice3d, ne as panneauxUtiles, ee as pasDe, ce as poser, j as profondeurDe, ie as sequence, de as tauDe, D as uDe, I as versEcran, se as versLocal, le as vitessePointeur };
