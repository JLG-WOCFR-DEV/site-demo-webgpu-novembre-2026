import { t as e } from "./prechauffe-webgl-DI-SlP2y.js";
// src/presse/verre.ts
var t = ["clair", "teinte"], n = [
	"css",
	"liquide",
	"optique",
	"webgpu"
], r = [
	"cercle",
	"c2",
	"superellipse"
], i = {
	refraction: 44,
	flou: 6,
	biseau: 18,
	ressort: .42,
	teinte: "#7aa8ff",
	echelleAppui: .96,
	frequence: 4,
	indice: 1.5168,
	epaisseur: 22,
	lumiere: -125,
	fusion: 22
}, a = {
	refraction: [0, 80],
	flou: [0, 24],
	biseau: [6, 48],
	ressort: [.2, 1],
	indice: [1.15, 1.85],
	epaisseur: [8, 40],
	lumiere: [-180, 180],
	fusion: [0, 60]
}, o = (e, [t, n]) => Math.min(n, Math.max(t, e)), s = (e, t, n) => {
	let r = e == null || e.trim() === "" ? NaN : Number(e.replace(",", "."));
	return Number.isFinite(r) ? o(r, n) : t;
};
function c(e) {
	let r = (e("data-verre") ?? "").trim().toLowerCase(), o = (e("data-verre-teinte") ?? "").trim(), c = (e("data-verre-moteur") ?? "").trim().toLowerCase(), l = e("data-verre-vivant");
	return {
		materiau: t.includes(r) ? r : "clair",
		moteur: n.includes(c) ? c : "css",
		vivant: l != null && l.trim().toLowerCase() !== "non",
		refraction: s(e("data-verre-refraction"), i.refraction, a.refraction),
		flou: s(e("data-verre-flou"), i.flou, a.flou),
		biseau: s(e("data-verre-biseau"), i.biseau, a.biseau),
		ressort: s(e("data-verre-ressort"), i.ressort, a.ressort),
		teinte: /^#[0-9a-f]{6}$/i.test(o) ? o : i.teinte
	};
}
function l(e) {
	return (t) => t === "data-verre" ? e.getAttribute(t) || (e.closest("[data-verre-groupe]:not([data-verre-groupe=\"\"])")?.getAttribute("data-verre-groupe") ?? null) : e.closest(`[${t}]`)?.getAttribute(t) ?? null;
}
function u(e) {
	let t = c(e), n = (t) => (e(t) ?? "").trim() !== "", r = {};
	n("data-verre-refraction") && (r.refraction = t.refraction / i.refraction), n("data-verre-biseau") && (r.bendDepth = t.biseau / i.biseau), n("data-verre-teinte") && t.materiau === "clair" && (r.tintColor = t.teinte);
	let a = s(e("data-verre-voile"), NaN, [0, 1]);
	return {
		material: t.materiau === "teinte" ? "tinted" : "clear",
		live: t.vivant,
		blur: n("data-verre-flou") ? t.flou : 0,
		...Number.isFinite(a) ? { tint: a } : {},
		optics: r
	};
}
var d = {
	cercle: "circle",
	c2: "c2squircle",
	superellipse: "squircle"
};
function f(e) {
	let t = c(e), n = (t) => (e(t) ?? "").trim() !== "", l = {};
	n("data-verre-biseau") && (l.bezel = o(t.biseau, [6, 28])), n("data-verre-epaisseur") && (l.thickness = s(e("data-verre-epaisseur"), i.epaisseur, a.epaisseur)), n("data-verre-indice") && (l.ior = s(e("data-verre-indice"), i.indice, a.indice)), n("data-verre-lumiere") && (l.lightAngle = s(e("data-verre-lumiere"), i.lumiere, a.lumiere)), (t.materiau === "teinte" || n("data-verre-teinte")) && (l.tintColor = t.teinte);
	let u = s(e("data-verre-voile"), NaN, [0, .85]);
	Number.isFinite(u) && (l.bodyOpacity = u);
	let f = (e("data-verre-profil") ?? "").trim().toLowerCase();
	return {
		variant: t.materiau === "teinte" ? "tinted" : "regular",
		...n("data-verre-refraction") ? { refraction: Math.min(1.3, t.refraction / i.refraction) } : {},
		...n("data-verre-flou") ? { frost: Math.min(16, t.flou) } : {},
		...r.includes(f) ? { shapeProfile: d[f] } : {},
		optics: l,
		encre: (e("data-verre-encre") ?? "").trim().toLowerCase() === "auto"
	};
}
function p(e) {
	if (e == null) return 0;
	let t = e.trim().toLowerCase();
	return t === "" || t === "oui" ? i.fusion : t === "non" ? 0 : s(t, i.fusion, a.fusion);
}
function m(e, t = i.frequence, n = 40) {
	let r = o(e, [.05, 2]), a = 2 * Math.PI * t, s = (e) => {
		if (r < 1) {
			let t = a * Math.sqrt(1 - r * r);
			return 1 - Math.exp(-r * a * e) * (Math.cos(t * e) + r * a / t * Math.sin(t * e));
		}
		return 1 - Math.exp(-a * e) * (1 + a * e);
	}, c = .05;
	for (let e = .005; e < 4; e += .005) Math.abs(s(e) - 1) > .001 && (c = e);
	c = Math.min(4, c + .005);
	let l = [];
	for (let e = 0; e < n; e++) l.push(s(c * e / (n - 1)));
	return l[n - 1] = 1, {
		points: l,
		duree: Math.round(c * 1e3)
	};
}
var h = (e, t) => `linear(${m(e, t).points.map((e) => Number(e.toFixed(3))).join(", ")})`, g = (e, t, n) => Math.max(.5, Math.min(e, t, n)), _ = (e, t, n, r) => Math.min(Math.max(e, t), n, r);
function v(e, t, n, r) {
	let i = Math.max(1, Math.round(e)), a = Math.max(1, Math.round(t)), o = i / 2, s = a / 2, c = Math.max(0, Math.min(n, o, s)), l = g(r, o, s), u = _(c, l, o, s), d = new Uint8ClampedArray(i * a * 4);
	for (let e = 0; e < a; e++) for (let t = 0; t < i; t++) {
		let n = t + .5 - o, r = e + .5 - s, a = Math.abs(n) - (o - c), f = Math.abs(r) - (s - c), p = -(Math.hypot(Math.max(a, 0), Math.max(f, 0)) + Math.min(Math.max(a, f), 0) - c), m = 128, h = 128;
		if (p >= 0 && p < l) {
			let e = Math.abs(n) - (o - u), t = Math.abs(r) - (s - u), i = Math.max(e, 0), a = Math.max(t, 0), c = Math.hypot(i, a), d, f;
			c > 1e-6 ? (d = i / c * Math.sign(n || 1), f = a / c * Math.sign(r || 1)) : e > t ? (d = Math.sign(n || 1), f = 0) : (d = 0, f = Math.sign(r || 1));
			let g = 1 - p / l, _ = g * g;
			m = 128 - d * _ * 127, h = 128 - f * _ * 127;
		}
		let g = (e * i + t) * 4;
		d[g] = m, d[g + 1] = h, d[g + 2] = 128, d[g + 3] = 255;
	}
	return d;
}
var y = (e, t) => e * t > 16e4 ? .5 : 1;
function b(e) {
	if (e.userAgentData?.brands?.some((e) => /chromium/i.test(e.brand))) return !0;
	let t = e.userAgent ?? "";
	return /\bChrome\//.test(t) && !/\bFirefox\//.test(t);
}
function x(e, t, n, r) {
	return n || !t ? "plat" : e && r > 0 ? "refracte" : "flou";
}
var S = null, C = /* @__PURE__ */ new Map(), w, ee = null, T, E = null, D, O = (e) => e === "refracte" ? "flou" : e, te = 12, k = null, A = 0, j = "http://www.w3.org/2000/svg", M = [
	"data-verre",
	"data-verre-groupe",
	"data-verre-moteur",
	"data-verre-vivant",
	"data-verre-voile",
	"data-verre-refraction",
	"data-verre-flou",
	"data-verre-biseau",
	"data-verre-ressort",
	"data-verre-teinte",
	"data-verre-indice",
	"data-verre-epaisseur",
	"data-verre-profil",
	"data-verre-lumiere",
	"data-verre-encre",
	"data-verre-fusion"
];
function N() {
	k ? k.rafraichir() : P();
}
function P(t = document) {
	k?.detruire();
	let n = t instanceof Document ? t : t.ownerDocument ?? document, r = n.documentElement, i = n.defaultView ?? window, a = b(i.navigator), o = i.matchMedia("(prefers-reduced-transparency: reduce)"), s = i.matchMedia("(prefers-contrast: more), (forced-colors: active)"), d = i.matchMedia("(prefers-reduced-motion: reduce)"), g = typeof CSS < "u" && (CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)")), _ = /* @__PURE__ */ new Map(), N = /* @__PURE__ */ new Map(), P = (e) => {
		N.get(e)?.detruire(), N.delete(e);
	}, F = /* @__PURE__ */ new Map(), I = /* @__PURE__ */ new Map(), L = /* @__PURE__ */ new Map(), R = (e) => {
		F.get(e)?.detruire(), F.delete(e);
	}, z = /* @__PURE__ */ new Map(), ne = [
		"--verre-filtre",
		"--verre-flou",
		"--verre-teinte",
		"--verre-ressort",
		"--verre-duree-ressort",
		"--verre-lx",
		"--verre-ly"
	], B = null, V = () => (B?.isConnected || (B = n.createElementNS(j, "svg"), B.setAttribute("width", "0"), B.setAttribute("height", "0"), B.setAttribute("aria-hidden", "true"), B.setAttribute("data-verre-filtres", ""), B.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none", n.body.append(B)), B), H = () => {
		let e = `presse-verre-${++A}`, t = n.createElementNS(j, "filter");
		t.setAttribute("id", e), t.setAttribute("filterUnits", "userSpaceOnUse"), t.setAttribute("x", "0"), t.setAttribute("y", "0"), t.setAttribute("color-interpolation-filters", "sRGB");
		let r = n.createElementNS(j, "feImage");
		r.setAttribute("result", "carte"), r.setAttribute("preserveAspectRatio", "none"), r.setAttribute("x", "0"), r.setAttribute("y", "0");
		let i = n.createElementNS(j, "feDisplacementMap");
		return i.setAttribute("in", "SourceGraphic"), i.setAttribute("in2", "carte"), i.setAttribute("xChannelSelector", "R"), i.setAttribute("yChannelSelector", "G"), t.append(r, i), V().append(t), {
			id: e,
			filtre: t,
			image: r,
			deplacement: i,
			taille: ""
		};
	}, U = (e) => {
		_.get(e)?.filtre.remove(), _.delete(e), e.style.removeProperty("--verre-filtre");
	}, W = 0, G = /* @__PURE__ */ new Set(), K = (e) => {
		let t = e.getBoundingClientRect();
		return t.bottom < 0 || t.top > i.innerHeight;
	}, q = (t) => {
		let r = l(t), p = c(r), b = x(a, g, o.matches, p.refraction);
		if (p.moteur === "liquide" && !o.matches) {
			if (T === void 0) (ee ??= import("./couche-CJGD1hJ9.js").then(async (t) => await e("verre-liquide", t.moteurDisponible) ? t : null).catch((e) => (console.warn("[verre] moteur liquide indisponible", e), null)).then((e) => T = e)).then(Z), b = O(b);
			else if (T) {
				let e = u(r), n = N.get(t);
				n ? n.regler(e) : N.set(t, T.monterCouche(t, e)), b = "liquide";
			}
		}
		if (b !== "liquide" && P(t), p.moteur === "optique" && b !== "plat") {
			if (s.matches) b = "plat";
			else if (D === void 0) (E ??= import("./surface-BN_CyRR1.js").catch((e) => (console.warn("[verre] moteur optique indisponible", e), null)).then((e) => D = e)).then(Z), b = O(b);
			else if (D && !F.has(t) && performance.now() - W > te && G.has(t)) Z(), b = O(b);
			else if (D) {
				let { encre: e, ...n } = f(r), i = {
					props: n,
					chromium: a,
					reduit: d.matches
				}, o = F.get(t);
				o ? o.regler(i) : F.set(t, D.monterSurface(t, i)), b = "optique";
			}
		}
		b !== "optique" && R(t), t.setAttribute("data-verre-etat", b), t.setAttribute("data-verre-mat", p.materiau), t.style.setProperty("--verre-flou", `${p.flou}px`), t.style.setProperty("--verre-teinte", p.teinte);
		let S = C.get(p.ressort);
		if (S || C.set(p.ressort, S = [h(p.ressort), `${m(p.ressort).duree}ms`]), t.style.setProperty("--verre-ressort", S[0]), t.style.setProperty("--verre-duree-ressort", S[1]), b !== "refracte") return U(t);
		let w = Math.round(t.offsetWidth), k = Math.round(t.offsetHeight);
		if (w < 2 || k < 2) return;
		let A = _.get(t);
		A || _.set(t, A = H());
		let j = parseFloat(i.getComputedStyle(t).borderTopLeftRadius) || 0, M = `${w}x${k}/${j}/${p.biseau}`;
		if (M !== A.taille) {
			let e = y(w, k), r = Math.max(1, Math.round(w * e)), i = Math.max(1, Math.round(k * e)), a = n.createElement("canvas");
			a.width = r, a.height = i;
			let o = a.getContext("2d", { willReadFrequently: !0 });
			if (!o) return U(t);
			o.putImageData(new ImageData(v(r, i, j * e, p.biseau * e), r, i), 0, 0), A.taille = M, A.image.setAttribute("href", a.toDataURL("image/png")), A.image.setAttribute("width", String(w)), A.image.setAttribute("height", String(k)), A.filtre.setAttribute("width", String(w)), A.filtre.setAttribute("height", String(k));
		}
		A.deplacement.setAttribute("scale", String(p.refraction)), t.style.setProperty("--verre-filtre", `url(#${A.id})`);
	}, re = (e) => {
		e.setAttribute("data-verre-arme", "");
		let t = null, n = (n) => {
			if (n.button > 0 || e.matches(":disabled, [aria-disabled='true']") || N.has(e)) return;
			if (t?.(), F.has(e)) {
				let t = e.getBoundingClientRect();
				e.style.setProperty("--verre-lx", `${((n.clientX - t.left) / (t.width || 1) * 100).toFixed(1)}%`), e.style.setProperty("--verre-ly", `${((n.clientY - t.top) / (t.height || 1) * 100).toFixed(1)}%`);
			}
			e.setAttribute("data-verre-appui", "");
			let r = () => {
				e.removeAttribute("data-verre-appui"), removeEventListener("pointerup", r, !0), removeEventListener("pointercancel", r, !0), t = null;
			};
			addEventListener("pointerup", r, !0), addEventListener("pointercancel", r, !0), t = r;
		}, r = 0, i = (t) => {
			if (r || N.has(e) || t.pointerType !== "mouse" && t.pointerType !== "pen") return;
			let { clientX: n, clientY: i } = t;
			r = requestAnimationFrame(() => {
				r = 0;
				let t = e.getBoundingClientRect();
				e.style.setProperty("--verre-lx", `${((n - t.left) / (t.width || 1) * 100).toFixed(1)}%`), e.style.setProperty("--verre-ly", `${((i - t.top) / (t.height || 1) * 100).toFixed(1)}%`);
			});
		};
		return e.addEventListener("pointerdown", n), e.addEventListener("pointermove", i), () => {
			e.removeEventListener("pointerdown", n), e.removeEventListener("pointermove", i), r && cancelAnimationFrame(r), t?.(), e.removeAttribute("data-verre-arme"), e.removeAttribute("data-verre-etat"), e.removeAttribute("data-verre-mat");
			for (let t of ne) e.style.removeProperty(t);
		};
	}, ie = () => {
		let e = /* @__PURE__ */ new Set();
		for (let n of t instanceof HTMLElement && t.matches("[data-verre]") ? [t] : []) e.add(n);
		for (let n of t.querySelectorAll("[data-verre]")) e.add(n);
		return [...e];
	}, ae = () => {
		let e = /* @__PURE__ */ new Set(), n = /* @__PURE__ */ new Set();
		if (D && F.size) {
			let r = D, i = new Set(t.querySelectorAll("[data-verre-fusion]"));
			t instanceof HTMLElement && t.matches("[data-verre-fusion]") && i.add(t);
			for (let t of i) {
				let n = p(t.getAttribute("data-verre-fusion")), i = [...F.keys()].filter((e) => e.parentElement?.closest("[data-verre-fusion]") === t);
				if (n <= 0 || i.length < 2) continue;
				if (!w) {
					w === void 0 && r.chaufferFusion().then(() => (w = !0, Z())), w = !1;
					continue;
				}
				e.add(t);
				let o = I.get(t);
				o || I.set(t, o = r.monterFusion(t)), o.regler(i, n, F.get(i[0]).config, a, d.matches);
			}
			let o = /* @__PURE__ */ new Map();
			for (let e of F.keys()) {
				let t = e.closest("[data-verre-encre]");
				t && (t.getAttribute("data-verre-encre") ?? "").trim().toLowerCase() === "auto" && o.set(t, [...o.get(t) ?? [], e]);
			}
			for (let [e, t] of o) {
				n.add(e);
				let i = L.get(e);
				i || L.set(e, i = r.monterEncre(e)), i.regler(t, F.get(t[0]).config.tintAlpha, c(l(t[0])).vivant);
			}
		}
		for (let [t, n] of I) e.has(t) || (n.detruire(), I.delete(t));
		for (let [e, t] of L) n.has(e) || (t.detruire(), L.delete(e));
	}, J = new ResizeObserver(() => Z()), Y = () => {
		W = performance.now();
		let e = new Set(ie());
		G = new Set(D ? [...e].filter((e) => !F.has(e) && K(e)) : []);
		for (let t of e) z.has(t) || (z.set(t, re(t)), J.observe(t)), q(t);
		for (let [t, n] of [...z]) e.has(t) || (n(), U(t), P(t), R(t), J.unobserve(t), z.delete(t));
		ae();
	}, X = 0;
	function Z() {
		X ||= requestAnimationFrame(() => {
			X = 0, Y();
		});
	}
	let Q = new MutationObserver((e) => e.some((e) => e.type === "attributes" || [...e.addedNodes, ...e.removedNodes].some((e) => e.nodeType === 1)) && Z());
	Q.observe(t instanceof Document ? r : t, {
		subtree: !0,
		childList: !0,
		attributes: !0,
		attributeFilter: M
	});
	for (let e of [
		o,
		s,
		d
	]) e.addEventListener?.("change", Z);
	let $ = {
		elements: () => [...z.keys()],
		rafraichir: Y,
		detruire() {
			Q.disconnect(), J.disconnect(), X && cancelAnimationFrame(X);
			for (let e of [
				o,
				s,
				d
			]) e.removeEventListener?.("change", Z);
			for (let e of I.values()) e.detruire();
			for (let e of L.values()) e.detruire();
			I.clear(), L.clear();
			for (let [e, t] of z) t(), U(e), P(e), R(e);
			z.clear(), B?.remove(), k = null;
		}
	};
	return k = $, (S ??= Promise.resolve({          }).catch((e) => console.warn("[verre] feuille introuvable", e))).then(() => {
		k === $ && Y();
	}), $;
}
export { a as BORNES, i as DEFAUTS, t as MATERIAUX, n as MOTEURS, r as PROFILS, N as assurerVerre, g as biseauUtile, v as carte, y as echelleCarte, x as etatDe, p as fusionDe, P as initVerre, l as lectureDe, b as moteurRefracte, u as optionsLiquide, f as optionsOptique, _ as rayonNormale, c as reglagesDe, m as ressort, h as ressortCss };
