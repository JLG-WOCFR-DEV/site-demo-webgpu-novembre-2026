import { n as _ } from "./timeline-DLzRspwt.js";
import { i as y } from "./courbes-BFQ9Xifq.js";
import { n as x } from "./rythme-DnO8qMZQ.js";
import { t as L } from "./schema-XrZ2PM64.js";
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
	let t = (e.couloirPresets ?? "").trim().toLowerCase(), n = a.includes(t) ? t : null, r = {
		...o,
		pilotage: [...o.pilotage],
		...n ? s[n] : {},
		preset: n
	};
	n && s[n].pilotage && (r.pilotage = [...s[n].pilotage]);
	for (let t of u) {
		let n = e[h(t)];
		if (n == null || n.trim() === "") continue;
		let i = Number(n.replace(",", "."));
		Number.isFinite(i) && (r[t] = c(i, l[t][0], l[t][1]));
	}
	let i = e.couloirCote?.trim();
	(i === "droite" || i === "gauche") && (r.cote = i);
	let g = e.couloirMur?.trim();
	g === "un" || g === "deux" || g === "trois" ? r.mur = g : (g === "1" || g === "2" || g === "3") && (r.mur = [
		"un",
		"deux",
		"trois"
	][Number(g) - 1]);
	let _ = e.couloirMode?.trim();
	(_ === "mur" || _ === "plafond") && (r.mode = _);
	let v = e.couloirOuvre?.trim();
	v === "non" || v === "visionneuse" ? r.ouvre = v : (v === "" || v === "oui") && (r.ouvre = "visionneuse"), e.couloirPilotage != null && (r.pilotage = m(e.couloirPilotage));
	let b = e.couloirSens?.trim();
	if (b === "arriere" || b === "-1" ? r.sens = -1 : (b === "avant" || b === "1") && (r.sens = 1), e.couloirSansfin != null) {
		let t = e.couloirSansfin.trim().toLowerCase();
		p(t) ? r.sansfin = !1 : f(t) && (r.sansfin = !0);
	}
	let x = d(e.couloirFilet);
	x && (r.filet = x);
	let S = d(e.couloirFond);
	if (S != null && (r.fond = S), e.couloirDuree != null) {
		let t = L(e.couloirDuree, "s");
		t !== null && t > 0 && (r.duree = c(t, .05, 10));
	}
	if (e.couloirCourbe != null) {
		let t = y(e.couloirCourbe);
		t.ok && (r.courbe = t.genre === "nom" ? t.nom : t.css);
	}
	return r;
}
var e = .6, v = (e) => String(Math.round(e * 1e3) / 1e3);
function t(e) {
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
var b = 1.1, n = 26;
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
var C = (e, t) => e >= 0 ? t / (t + e) : Math.exp(-e / t), w = (e, t) => t.uf - (t.uf - t.u0) * C(e, t.P) + t.b * ((e, t) => e / t > 30 ? e : t * Math.log1p(Math.exp(e / t)))(e - t.dc, b), T = (e, t) => (t.uf - t.u0) * ((e, t) => e >= 0 ? t / (t + e) ** 2 : Math.exp(-e / t) / t)(e, t.P) + t.b * ((e, t) => 1 / (1 + Math.exp(-e / t)))(e - t.dc, b), E = (e, t) => ((t.H0 * C(e, t.P)) ** 4 + t.hb ** 4) ** .25;
function ee(e, t) {
	let n = -8, r = 4e3;
	for (let i = 0; i < 64; i++) {
		let i = (n + r) / 2;
		w(i, t) < e ? n = i : r = i;
	}
	return (n + r) / 2;
}
var D = (e, t) => t.ecart > 0 ? Math.max(.5, t.ecart * E(e, t) / t.H0) : 0;
function O(e, t, n = E(e, t)) {
	let r = t.c0 + t.pente * (w(e, t) - t.uf);
	if (t.murs === 1) return [r];
	let i = Math.max(t.ouverture * E(e, t) / t.H0, D(e, t));
	return t.murs === 2 ? [r - (n + i) / 2, r + (n + i) / 2] : [
		r - n - i,
		r,
		r + n + i
	];
}
function te(e, t = 400) {
	for (let n = 1; n <= t; n++) if (w(n, e) > e.L + 8) return n + 1;
	return t;
}
function k(e, t, n, r) {
	let i = e - t;
	return !r || n <= 0 ? i : ((i + 2) % n + n) % n - 2;
}
function ne(e, t, n) {
	if (!(n > 0)) return t - e;
	let r = (t - e) % n;
	return r > n / 2 && (r -= n), r < -n / 2 && (r += n), r;
}
function A(e, t = 0) {
	let n = (Math.imul(e + 1, 0x9e3779b1) ^ Math.imul(t + 7, 0x85ebca6b)) >>> 0;
	return n = Math.imul(n ^ n >>> 16, 0x7feb352d) >>> 0, (((n = Math.imul(n ^ n >>> 15, 0x846ca68b) >>> 0) ^ n >>> 16) >>> 0) / 4294967296;
}
function j(e, t, n = 0) {
	let r = [];
	for (let i = 0, a = 0; i < e; a++) r.length > 0 && r[r.length - 1] !== -1 && t > 0 && A(a, n) < t ? r.push(-1) : r.push(i++);
	return r;
}
function re(e, t, n, r, i = 0) {
	if (e <= 0) return [];
	let a = j(e, t, i);
	if (!r) return a;
	let o = [...a];
	for (; o.length < n;) o.push(...a);
	return o;
}
function M(e, t, n, r) {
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
function N(e, t, n) {
	let r = e[6] * t + e[7] * n + e[8];
	return [(e[0] * t + e[1] * n + e[2]) / r, (e[3] * t + e[4] * n + e[5]) / r];
}
function P(e) {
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
function ie(e, t, n) {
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
function F(e, t, n) {
	return n.mode === "plafond" ? n.cote === "droite" ? [t, n.L - e] : [t, e] : n.cote === "droite" ? [e, t] : [n.L - e, t];
}
function ae(e, t, n) {
	return n.mode === "plafond" ? n.cote === "droite" ? [n.L - t, e] : [t, e] : n.cote === "droite" ? [e, t] : [n.L - e, t];
}
function oe(e, t, n, r = 1) {
	let i = e + 1, a = w(e, n), o = w(i, n), s = E(e, n) * r, l = E(i, n) * r, u = O(e, n, s)[t] ?? 0, d = O(i, n, l)[t] ?? 0, f = F(a, u - s / 2, n), p = F(a, u + s / 2, n), m = F(o, d - l / 2, n), h = F(o, d + l / 2, n), g;
	g = n.mode === "plafond" ? n.cote === "droite" ? [
		m,
		h,
		p,
		f
	] : [
		f,
		p,
		h,
		m
	] : n.cote === "droite" ? [
		f,
		m,
		h,
		p
	] : [
		m,
		f,
		p,
		h
	];
	let _ = 1, v = D(i, n);
	if (v > 0) {
		let t = (w(Math.max(e + .05, i - v / T(i, n)), n) - a) / (o - a || 1), r = F(a + t * (o - a), u - s / 2 + t * (d - l / 2 - (u - s / 2)), n), [f, p] = N(P(M(...g)), r[0], r[1]);
		_ = c(n.mode === "plafond" ? n.cote === "droite" ? 1 - p : p : n.cote === "droite" ? f : 1 - f, .05, 1);
	}
	return {
		quad: g,
		part: _,
		uProche: a,
		uLoin: o
	};
}
var se = (e, t) => t * (.12 + 1.88 * c(e, 0, 1) ** 2), ce = .35, le = (e) => .06 + c(e, 0, 1) * 1.1, I = (e, t, n, r) => t + (e - t) * Math.exp(-Math.max(0, n) / Math.max(.001, r)), ue = (e, t, n = 10) => t > 0 ? Math.min(n, Math.abs(e) * t * 4) : 0, de = (e, t, n = 10) => t > 0 ? Math.min(n, Math.abs(e) * t * 3) : 0, et = (e, t) => c((t - e) / 2, 0, 1), r = 44, tt = "http://www.w3.org/2000/svg", R = 560, z = "\n.couloir { position: relative; overflow: hidden; display: block; margin: 0; padding: 0; list-style: none;\n  contain: layout paint style; background: var(--couloir-fond, transparent); touch-action: pan-y;\n  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }\n.couloir.couloir-plafond { touch-action: pan-x; }\n.couloir.couloir-glisse { cursor: grabbing; }\n.couloir > .couloir-panneau { position: absolute; left: 0; top: 0; margin: 0; padding: 0; box-sizing: border-box;\n  width: var(--couloir-w); height: var(--couloir-h); transform-origin: 0 0; overflow: hidden; visibility: hidden;\n  background: var(--couloir-filet, #fff); backface-visibility: hidden; list-style: none; }\n.couloir-contenu { display: block; width: 100%; height: 100%; margin: 0; padding: 0; transform-origin: var(--couloir-origine, 0 0);\n  color: inherit; text-decoration: none; border: 0; background: none; font: inherit; cursor: inherit; }\n.couloir-contenu img, img.couloir-contenu { display: block; width: 100%; height: 100%; object-fit: cover; -webkit-user-drag: none; }\n.couloir-contenu > figure, .couloir-contenu > a, .couloir-contenu > button { display: block; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; }\n.couloir-panneau figcaption, .couloir-panneau .couloir-cache { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;\n  overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }\n.couloir > .couloir-vide { background: var(--couloir-vide, color-mix(in srgb, var(--couloir-filet, #fff) 55%, #c9ccc6)); }\n.couloir-ouvrable .couloir-panneau:not(.couloir-vide) { cursor: zoom-in; }\n.couloir .couloir-cible:focus { outline: none; }\n.couloir .couloir-cible:focus-visible { outline: 4px solid var(--couloir-focus, #1d4ed8); outline-offset: -4px; }\n.couloir-commandes { position: relative; z-index: 3; display: flex; gap: 8px; width: max-content; height: 0;\n  margin: 0 0 0 max(16px, env(safe-area-inset-left)); transform: translateY(calc(-100% - 16px)); align-items: end; }\n.couloir-commandes button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border-radius: 50%;\n  border: 1px solid color-mix(in srgb, currentColor 35%, transparent); color: inherit; cursor: pointer;\n  background: color-mix(in srgb, var(--couloir-fond-commandes, #fff) 82%, transparent); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }\n@media (hover: hover) and (pointer: fine) { .couloir-commandes button:hover { background: color-mix(in srgb, var(--couloir-fond-commandes, #fff) 96%, transparent); } }\n.couloir-commandes button:focus-visible { outline: 3px solid var(--couloir-focus, #1d4ed8); outline-offset: 2px; }\n.couloir-commandes svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n.couloir-commandes [hidden] { display: none !important; }\n.couloir-dialogue { max-width: min(92vw, 1100px); max-height: 92vh; padding: 0; border: 0; background: #111; color: #f2f2f2; }\n.couloir-dialogue::backdrop { background: rgba(10, 10, 12, 0.82); }\n.couloir-dialogue img { display: block; max-width: 100%; max-height: calc(92vh - 56px); object-fit: contain; }\n.couloir-dialogue p { margin: 0; padding: 10px 56px 12px 14px; font-size: 14px; }\n.couloir-dialogue button { position: absolute; top: 6px; right: 6px; width: 44px; height: 44px; border: 0; border-radius: 50%; background: rgba(0,0,0,.5); color: inherit; font-size: 20px; cursor: pointer; }\n", B = {
	precedent: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M15 5l-7 7 7 7\"/></svg>",
	suivant: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 5l7 7-7 7\"/></svg>",
	pause: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 6v12M15 6v12\"/></svg>",
	lecture: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M8 5.5v13l10-6.5z\"/></svg>"
}, V = !1, nt = 0, rt = () => typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").matches, it = "a[href], button, [tabindex]:not([tabindex='-1']), input, select, textarea", H = /* @__PURE__ */ new WeakMap(), U = (e) => H.get(e) ?? null;
function W(e) {
	let t = [...e.children].filter((e) => !e.classList.contains("couloir-commandes"));
	if (!t.length) return null;
	let n = `couloir-${++nt}`, r = e.tagName === "UL" || e.tagName === "OL";
	e.classList.add("couloir"), e.setAttribute("role", "list"), e.hasAttribute("aria-roledescription") || e.setAttribute("aria-roledescription", "couloir d'images");
	let i = t.map((t) => {
		let n, i;
		r && t.tagName === "LI" ? (n = t, t.children.length === 1 && t.firstElementChild instanceof HTMLElement ? i = t.firstElementChild : ((i = document.createElement("div")).append(...t.childNodes), t.append(i))) : (n = document.createElement("div"), e.insertBefore(n, t), n.append(t), i = t), n.classList.add("couloir-panneau"), n.tagName !== "LI" && n.setAttribute("role", "listitem"), i.classList.add("couloir-contenu");
		for (let e of n.querySelectorAll("img")) e.decoding = "async", e.draggable = !1;
		let a = (i.matches(it) ? i : n.querySelector(it)) ?? n;
		return a.classList.add("couloir-cible"), {
			el: n,
			contenu: i,
			cible: a
		};
	}), a = i.length, o = document.createElementNS(tt, "svg");
	o.setAttribute("aria-hidden", "true"), o.setAttribute("width", "0"), o.setAttribute("height", "0"), o.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
	let s = (e) => {
		let t = document.createElementNS(tt, "filter");
		t.id = `${n}-${e}`, t.setAttribute("x", "-6%"), t.setAttribute("y", "-6%"), t.setAttribute("width", "112%"), t.setAttribute("height", "112%"), t.setAttribute("color-interpolation-filters", "sRGB"), t.innerHTML = "<feGaussianBlur in=\"SourceGraphic\" stdDeviation=\"0 0\" result=\"f\"/>\n      <feColorMatrix in=\"f\" type=\"matrix\" values=\"1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0\" result=\"r\"/>\n      <feOffset in=\"r\" dx=\"0\" dy=\"0\" result=\"r2\"/>\n      <feColorMatrix in=\"f\" type=\"matrix\" values=\"0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0\" result=\"g\"/>\n      <feColorMatrix in=\"f\" type=\"matrix\" values=\"0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0\" result=\"b\"/>\n      <feOffset in=\"b\" dx=\"0\" dy=\"0\" result=\"b2\"/>\n      <feBlend in=\"r2\" in2=\"g\" mode=\"screen\" result=\"rg\"/>\n      <feBlend in=\"rg\" in2=\"b2\" mode=\"screen\"/>", o.append(t);
		let [r, , i, , , a] = [...t.children];
		return {
			flou: r,
			r: i,
			b: a,
			ecrit: ""
		};
	}, l = [s("a"), s("b")];
	document.body.append(o);
	let u = null, d = document.createElement("button"), f = document.createElement("button"), p = document.createElement("button");
	for (let [e, t, n] of [
		[
			d,
			"Image précédente",
			B.precedent
		],
		[
			f,
			"Image suivante",
			B.suivant
		],
		[
			p,
			"Mettre en pause le défilement",
			B.pause
		]
	]) e.type = "button", e.setAttribute("aria-label", t), e.title = t, e.innerHTML = n;
	p.setAttribute("aria-pressed", "false");
	let m = e.dataset.couloirCommandes?.trim();
	if (m !== "non") {
		u = document.createElement("div"), u.className = "couloir-commandes", u.setAttribute("role", "group"), u.setAttribute("aria-label", `Commandes : ${e.getAttribute("aria-label") ?? "couloir d'images"}`), u.append(d, f, p);
		let t = m && m.startsWith("#") ? document.querySelector(m) : null;
		t ? (u.style.transform = "none", u.style.height = "auto", u.style.margin = "0", t.append(u)) : e.after(u);
	}
	let h = g(e.dataset), v = S(h, e.clientWidth, e.clientHeight), y = rt(), b = [], C = [], w = 0, E = 1e400, D = 0, O = 0, A = null, j = null, N = null, P = !1, F = !0, L = null, z = 0, V = -1, U = null, W = /* @__PURE__ */ new Map(), G = null, K = !1, ot = 0, st = 0, q = (e) => h.pilotage.includes(e) && (!y || e !== "pointeur" && e !== "auto"), ct = (e) => e < 1.15, lt = () => {
		for (let e of b) (e.el.classList.contains("couloir-copie") || e.el.classList.contains("couloir-vide")) && e.el.remove();
		for (let e of i) e.el.style.transform = "", e.el.style.visibility = "", e.el.style.opacity = "", e.el.style.filter = "";
		ot = e.clientWidth, st = e.clientHeight, v = S(h, ot, st);
		let t = te(v, 400), n = Math.min(44, t + 2);
		E = t + 2 > 44 ? 41.5 : 1e400, C = re(a, h.vide, n, h.sansfin, a), w = C.length;
		let o = h.mode === "plafond";
		e.classList.toggle("couloir-plafond", o), e.classList.toggle("couloir-ouvrable", h.ouvre === "visionneuse"), e.style.setProperty("--couloir-w", `${o ? R : Math.round(R * h.largeur)}px`), e.style.setProperty("--couloir-h", `${o ? Math.round(R * h.largeur) : R}px`), e.style.setProperty("--couloir-filet", h.filet), h.fond ? e.style.setProperty("--couloir-fond", h.fond) : e.style.removeProperty("--couloir-fond"), e.style.setProperty("--couloir-origine", o ? h.cote === "droite" ? "50% 100%" : "50% 0" : h.cote === "droite" ? "0 50%" : "100% 50%");
		let s = /* @__PURE__ */ new Set();
		b = [];
		for (let t = 0; t < v.murs; t++) C.forEach((n, a) => {
			let o, c = null;
			if (n < 0) o = document.createElement(r ? "li" : "div"), o.className = "couloir-panneau couloir-vide", o.setAttribute("aria-hidden", "true"), o.setAttribute("role", "presentation");
			else if (t === 0 && !s.has(n)) s.add(n), o = i[n].el, c = i[n].contenu;
			else {
				(o = i[n].el.cloneNode(!0)).classList.add("couloir-copie"), o.setAttribute("aria-hidden", "true"), o.setAttribute("role", "presentation"), o.removeAttribute("id");
				for (let e of o.querySelectorAll("[id]")) e.removeAttribute("id");
				for (let e of o.querySelectorAll(".couloir-cible, a[href], button, [tabindex]")) e.tabIndex = -1, e.classList.remove("couloir-cible");
				o.classList.remove("couloir-cible"), o.hasAttribute("tabindex") && (o.tabIndex = -1), c = o.querySelector(".couloir-contenu");
			}
			(o.classList.contains("couloir-copie") || n < 0) && e.append(o), b.push({
				el: o,
				contenu: c,
				rang: n,
				mur: t,
				j: a,
				tf: "",
				ct: "",
				vu: !1,
				op: "",
				fi: ""
			});
		});
		for (let e of b) e.el.style.visibility = "hidden";
		h.sansfin || (D = c(D, 0, Math.max(0, w - 1))), on(), J(), Y();
	}, ut = () => {
		let e = -1, t = 1e400;
		for (let n = 0; n < w; n++) {
			if (C[n] < 0) continue;
			let r = k(n, D, w, h.sansfin), i = Math.abs(+r) + (r < -.5 ? .6 : 0);
			i < t && (t = i, e = n);
		}
		return e;
	}, J = () => {
		let t = y ? 0 : ue(O, h.aberration), r = y ? 0 : de(O, h.flou), i = t > .35 || r > .35;
		l.forEach((e, n) => {
			let i = (e) => Math.round(e * (n === 0 ? 1 : .45) * 4) / 4, a = i(t), o = i(r), s = h.mode === "plafond", c = h.sens * (h.cote === "droite" ? 1 : -1) * (s ? -1 : 1), l = `${a}|${o}|${s}|${c}`;
			if (l !== e.ecrit) {
				e.ecrit = l, e.flou.setAttribute("stdDeviation", s ? `0 ${o}` : `${o} 0`);
				for (let [t, n] of [[e.r, 1], [e.b, -1]]) t.setAttribute(s ? "dy" : "dx", String(a * n * c)), t.setAttribute(s ? "dx" : "dy", "0");
			}
		});
		let a = h.mode === "plafond" ? R : R * h.largeur, o = h.mode === "plafond" ? R * h.largeur : R;
		for (let e of b) {
			let t = k(e.mur === 0 || !h.sansfin ? e.j : e.j + Math.round(w * e.mur / v.murs) + 1, D, w, h.sansfin), r = E === 1e400 ? 1 : et(t, E), s = 1 + (W.get(e.el) ?? 0) * h.survol, c = oe(t, e.mur, v, s), l = r > .01 && c.uLoin > -1 && c.uProche < v.L + 1 && t > -2.2;
			if (l !== e.vu && (e.vu = l, e.el.style.visibility = l ? "visible" : "hidden"), !l) {
				e.fi && (e.el.style.filter = e.fi = "");
				continue;
			}
			let u = `matrix3d(${ie(M(...c.quad), a, o).map((e) => Math.abs(e) < 1e-12 ? 0 : +e.toPrecision(7)).join(",")})`;
			if (u !== e.tf && (e.tf = u, e.el.style.transform = u), e.contenu) {
				let t = Math.round(c.part * 2e3) / 2e3, n = t >= .9995 ? "" : h.mode === "plafond" ? `scale(1,${t})` : `scale(${t},1)`;
				n !== e.ct && (e.ct = n, e.contenu.style.transform = n);
			}
			let d = r >= .999 ? "" : r.toFixed(3);
			d !== e.op && (e.op = d, e.el.style.opacity = d);
			let f = i && e.rang >= 0 ? ct(t) ? `url(#${n}-a)` : t < 3 ? `url(#${n}-b)` : "" : "";
			f !== e.fi && (e.fi = f, e.el.style.filter = f);
			let p = U === e.el ? "5" : "";
			e.el.style.zIndex !== p && (e.el.style.zIndex = p);
		}
		let s = ut(), c = s >= 0 ? C[s] : -1;
		c !== V && c >= 0 && (V = c, e.dispatchEvent(new CustomEvent("couloir:change", { detail: { index: c } })));
	}, dt = () => P || G?.parti ? 0 : q("pointeur") && N != null ? se(N, h.vitesse) : q("auto") && F ? h.vitesse * ce : 0, en = () => {
		if (!F || document.hidden) return !1;
		if (A != null || G?.parti || Math.abs(O) > .002 || Math.abs(dt()) > .002) return !0;
		for (let [e, t] of W) if (Math.abs(t - +(e === U)) > .002) return !0;
		return !1;
	}, tn = (t) => {
		L = null;
		let n = z ? Math.min(.05, (t - z) / 1e3) : 1 / 60;
		if (z = t, A != null && j && j.vers === A) {
			j.t0 ??= t - n * 1e3;
			let e = (t - j.t0) / j.dur;
			O = 0, e >= 1 ? (D = A, A = null, j = null) : D = j.de + (j.vers - j.de) * j.f(Math.max(0, e));
		} else A == null ? G?.parti || (O = I(O, dt(), n, P ? Math.min(.25, le(h.inertie)) : le(h.inertie)), Math.abs(O) < .002 && Math.abs(dt()) < .002 && (O = 0), D += O * h.sens * n) : (D = I(D, A, n, y ? .001 : .16), O = 0, Math.abs(D - A) < .0015 && (D = A, A = null));
		if (h.sansfin) Math.abs(D) > w * 1e3 && (D = (D % w + w) % w);
		else {
			let e = c(D, 0, Math.max(0, w - 1));
			e !== D && (D = e, O = 0);
		}
		for (let [e, t] of W) {
			let r = +(e === U), i = I(t, r, n, .14);
			Math.abs(i - r) < .002 && r === 0 ? W.delete(e) : W.set(e, Math.abs(i - r) < .002 ? r : i);
		}
		J();
		let r = en();
		e.classList.toggle("couloir-bouge", r), r ? L = x(tn, A != null || G ? "plein" : "fluide") : (z = 0, O === 0 && J());
	}, Y = () => {
		!L && en() && (z = 0, e.classList.add("couloir-bouge"), L = x(tn));
	}, X = (t, n = !1) => {
		if (!w) return;
		let r = (t % a + a) % a, i = D, o = 1e400;
		for (let e = 0; e < w; e++) {
			if (C[e] !== r) continue;
			let t = h.sansfin ? ne(D, e, w) : e - D;
			Math.abs(t) < Math.abs(o) && (o = t, i = D + t);
		}
		O = 0, n || y ? (y && !n && typeof e.animate == "function" && e.animate([
			{ opacity: 1 },
			{
				opacity: .35,
				offset: .4
			},
			{ opacity: 1 }
		], {
			duration: 220,
			easing: "ease-out"
		}), A = null, D = i, J()) : (A = i, j = h.duree !== null || h.courbe !== null ? {
			de: D,
			vers: i,
			t0: null,
			dur: (h.duree ?? .6) * 1e3,
			f: _(h.courbe ?? "out")
		} : null, Y());
	}, nn = () => X(V + 1), rn = () => X(V - 1), an = (e) => {
		P = e ?? !P, p.setAttribute("aria-pressed", String(P));
		let t = P ? "Reprendre le défilement" : "Mettre en pause le défilement";
		return p.setAttribute("aria-label", t), p.title = t, p.innerHTML = P ? B.lecture : B.pause, Y(), P;
	}, on = () => {
		p.hidden = y || !(h.pilotage.includes("auto") || h.pilotage.includes("pointeur"));
	};
	d.addEventListener("click", rn), f.addEventListener("click", nn), p.addEventListener("click", () => an());
	let sn = (t) => {
		let n = e.getBoundingClientRect();
		return ae(t.clientX - n.left, t.clientY - n.top, v);
	}, Z = (e) => e instanceof Element ? e.closest(".couloir-panneau") : null, cn = (t) => {
		let [n] = sn(t);
		if (t.pointerType === "mouse") {
			let e = N;
			N = c(n / v.L, 0, 1), e != null && q("pointeur") && !G?.parti && (O += (N - e) * h.vitesse * 3);
		}
		let r = Z(t.target), i = h.survol > 0 && r && !r.classList.contains("couloir-vide") && !G?.parti ? r : null;
		if (i !== U && (U = i, i && !W.has(i) && W.set(i, 0)), G && t.pointerId === G.id) {
			let r = t.clientX - G.x, i = t.clientY - G.y, a = h.mode === "plafond" ? Math.abs(i) : Math.abs(r), o = h.mode === "plafond" ? Math.abs(r) : Math.abs(i);
			if (!G.parti && a > 6 && a > o) {
				G.parti = !0, K = !0, e.classList.add("couloir-glisse");
				try {
					e.setPointerCapture(t.pointerId);
				} catch {}
				A = null;
			}
			if (G.parti) {
				let e = n - G.u, t = T(c(ee(n, v), -1, 60), v), r = -e / t;
				D += r;
				let i = performance.now(), a = Math.max(1, i - G.t) / 1e3;
				G.vit = .7 * G.vit + r / a * .3, G.t = i, G.u = n, h.sansfin || (D = c(D, 0, Math.max(0, w - 1))), J();
			}
		}
		Y();
	}, ln = (e) => {
		e.pointerType === "mouse" && !G?.parti && (N = null), U = null, Y();
	}, un = (e) => {
		if (!q("glisser") || e.button !== 0) return;
		let [t] = sn(e);
		G = {
			id: e.pointerId,
			u: t,
			t: performance.now(),
			d: D,
			vit: 0,
			parti: !1,
			x: e.clientX,
			y: e.clientY
		}, K = !1;
	}, Q = (t) => {
		if (G && t.pointerId === G.id) {
			if (G.parti) {
				O = c(G.vit, -8, 8) * h.sens, e.classList.remove("couloir-glisse");
				try {
					e.releasePointerCapture(t.pointerId);
				} catch {}
			}
			G = null, t.pointerType !== "mouse" && (N = null), Y();
		}
	}, dn = (e) => {
		if (!q("molette")) return;
		let t = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
		if (!t) return;
		e.preventDefault();
		let n = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? v.C : 1;
		O = c(O + t * n * .006 * h.sens, -10, 10), A = null, Y();
	}, er = typeof scrollY == "number" ? scrollY : 0, tr = () => {
		let e = scrollY, t = e - er;
		er = e, q("defilement") && F && t && (O = c(O + t / Math.max(200, v.C) * 4 * h.sens, -10, 10), A = null, Y());
	}, nr = (e) => {
		if (K) {
			K = !1, e.preventDefault(), e.stopPropagation();
			return;
		}
		if (h.ouvre !== "visionneuse") return;
		let t = Z(e.target);
		if (!t || t.classList.contains("couloir-vide")) return;
		let n = b.find((e) => e.el === t);
		!n || n.rang < 0 || (e.preventDefault(), e.stopPropagation(), rr(n.rang));
	}, rr = async (t) => {
		try {
			await (await import("./lightbox-dUoI78OG.js")).openLightbox(e, t, ":scope > .couloir-panneau:not(.couloir-copie):not(.couloir-vide) img");
		} catch {
			at(i[t].el.querySelector("img"));
		}
	}, ir = (e) => {
		if (e.key !== "Enter" && e.key !== " ") return;
		let t = Z(e.target);
		if (!t || h.ouvre !== "visionneuse" || e.target.matches("a[href], button")) return;
		let n = i.findIndex((e) => e.el === t);
		n < 0 || (e.preventDefault(), rr(n));
	}, ar = (t) => {
		let n = Z(t.target), r = i.findIndex((e) => e.el === n);
		r < 0 || ((r !== V || Math.abs(k(b.find((e) => e.el === n).j, D, w, h.sansfin)) > .6) && X(r), e.scrollLeft = 0, e.scrollTop = 0);
	};
	e.addEventListener("pointermove", cn, { passive: !0 }), e.addEventListener("pointerleave", ln, { passive: !0 }), e.addEventListener("pointerdown", un, { passive: !0 }), e.addEventListener("pointerup", Q, { passive: !0 }), e.addEventListener("pointercancel", Q, { passive: !0 }), e.addEventListener("wheel", dn, { passive: !1 }), e.addEventListener("click", nr, !0), e.addEventListener("keydown", ir), e.addEventListener("focusin", ar), e.addEventListener("dragstart", (e) => e.preventDefault()), addEventListener("scroll", tr, { passive: !0 });
	let $ = null;
	import("./focus-itinerant-B6Kj240y.js").then(({ creerFocusItinerant: t }) => {
		dr || ($ = t(e, {
			elements: ":scope > .couloir-panneau:not(.couloir-copie) .couloir-cible, :scope > .couloir-panneau.couloir-cible:not(.couloir-copie)",
			orientation: h.mode === "plafond" ? "les-deux" : "horizontal",
			boucle: h.sansfin,
			cle: (e) => String(i.findIndex((t) => t.cible === e)),
			surDeplacement: (e, t) => X(t)
		}));
	});
	let or = new ResizeObserver(() => {
		(e.clientWidth !== ot || e.clientHeight !== st) && lt();
	});
	or.observe(e);
	let sr = new IntersectionObserver((e) => {
		(F = e[e.length - 1].isIntersecting) && Y();
	});
	sr.observe(e);
	let cr = () => {
		document.hidden || Y();
	};
	document.addEventListener("visibilitychange", cr);
	let lr = typeof matchMedia == "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null, ur = () => {
		y = rt(), on(), J(), Y();
	};
	lr?.addEventListener("change", ur);
	let dr = !1, ei = {
		aller: X,
		suivant: nn,
		precedent: rn,
		pause: an,
		regler: () => {
			let t = h.mode + h.sansfin;
			h = g(e.dataset), lt(), t !== h.mode + h.sansfin && ($?.detruire(), $ = null, import("./focus-itinerant-B6Kj240y.js").then(({ creerFocusItinerant: t }) => {
				dr || ($ = t(e, {
					elements: ":scope > .couloir-panneau:not(.couloir-copie) .couloir-cible, :scope > .couloir-panneau.couloir-cible:not(.couloir-copie)",
					orientation: h.mode === "plafond" ? "les-deux" : "horizontal",
					boucle: h.sansfin,
					cle: (e) => String(i.findIndex((t) => t.cible === e)),
					surDeplacement: (e, t) => X(t)
				}));
			}));
		},
		reglages: () => ({
			...h,
			pilotage: [...h.pilotage]
		}),
		index: () => V,
		etat: () => ({
			decalage: D,
			vitesse: O,
			actif: L !== null,
			panneaux: b.length
		}),
		detruire: () => {
			dr = !0, L?.(), or.disconnect(), sr.disconnect(), $?.detruire(), lr?.removeEventListener("change", ur), document.removeEventListener("visibilitychange", cr), removeEventListener("scroll", tr), e.removeEventListener("pointermove", cn), e.removeEventListener("pointerleave", ln), e.removeEventListener("pointerdown", un), e.removeEventListener("pointerup", Q), e.removeEventListener("pointercancel", Q), e.removeEventListener("wheel", dn), e.removeEventListener("click", nr, !0), e.removeEventListener("keydown", ir), e.removeEventListener("focusin", ar);
			for (let e of b) (e.el.classList.contains("couloir-copie") || e.el.classList.contains("couloir-vide")) && e.el.remove();
			o.remove(), u?.remove(), H.delete(e);
		}
	};
	return H.set(e, ei), lt(), ei;
}
function at(e) {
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
function G(e = document) {
	let t = /* @__PURE__ */ new Map();
	if (typeof document > "u") return t;
	if (!V) {
		let e = document.createElement("style");
		e.dataset.presse = "couloir", e.textContent = z, document.head.prepend(e), V = !0;
	}
	for (let n of e.querySelectorAll("[data-couloir]")) {
		let e = H.get(n);
		if (e) {
			t.set(n, e);
			continue;
		}
		let r = W(n);
		r && t.set(n, r);
	}
	return t;
}
export { l as BORNES, n as COUDE_MAX, o as DEFAUTS, e as DUREE_TRAJET, r as PANNEAUX_MAX, ce as PART_AUTO, i as PILOTAGES, s as PRESETS, a as PRESETS_NOMS, ue as aberrationPx, I as amortir, N as appliquer, t as attributsDe, c as borner, M as carreVersQuad, O as centres, U as controleCouloir, d as couleurSure, W as couloir, j as cycle, ee as dDeU, ne as ecartBoucle, C as echelle, D as filetDe, de as flouPx, et as fonduFond, S as geometrie, E as hDe, A as hasard, G as initCouloir, P as inverser, m as lirePilotage, g as lireReglages, ie as matrice3d, te as panneauxUtiles, T as pasDe, oe as poser, k as profondeurDe, re as sequence, le as tauDe, w as uDe, F as versEcran, ae as versLocal, se as vitessePointeur };
