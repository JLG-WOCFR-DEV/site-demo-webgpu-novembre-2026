import { t as e } from "./prechauffe-webgl-wSjH2AP2.js";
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
var S = null, C = /* @__PURE__ */ new Map(), w, T = null, E;
function ee() {
	return T ??= import("./couche-n7o6kFJ_.js").then(async (t) => (await e("verre-liquide", t.moteurDisponible), t.moteurDisponible() ? t : null)).catch((e) => (console.warn("[verre] moteur liquide indisponible", e), null)).then((e) => E = e), T;
}
var D = null, O;
function k() {
	return D ??= import("./surface-BQht71nd.js").catch((e) => (console.warn("[verre] moteur optique indisponible", e), null)).then((e) => O = e), D;
}
var A = (e) => e === "refracte" ? "flou" : e, j = 12, M = null, N = 0, P = "http://www.w3.org/2000/svg", F = [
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
function I() {
	M ? M.rafraichir() : L();
}
function L(e = document) {
	M?.detruire();
	let t = e instanceof Document ? e : e.ownerDocument ?? document, n = t.documentElement, r = t.defaultView ?? window, i = b(r.navigator), a = r.matchMedia("(prefers-reduced-transparency: reduce)"), o = r.matchMedia("(prefers-contrast: more), (forced-colors: active)"), s = r.matchMedia("(prefers-reduced-motion: reduce)"), d = typeof CSS < "u" && (CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)")), g = /* @__PURE__ */ new Map(), _ = /* @__PURE__ */ new Map(), S = (e) => {
		_.get(e)?.detruire(), _.delete(e);
	}, T = /* @__PURE__ */ new Map(), D = /* @__PURE__ */ new Map(), I = /* @__PURE__ */ new Map(), L = (e) => {
		T.get(e)?.detruire(), T.delete(e);
	}, z = /* @__PURE__ */ new Map(), B = [
		"--verre-filtre",
		"--verre-flou",
		"--verre-teinte",
		"--verre-ressort",
		"--verre-duree-ressort",
		"--verre-lx",
		"--verre-ly"
	], V = null, H = () => (V?.isConnected || (V = t.createElementNS(P, "svg"), V.setAttribute("width", "0"), V.setAttribute("height", "0"), V.setAttribute("aria-hidden", "true"), V.setAttribute("data-verre-filtres", ""), V.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none", t.body.append(V)), V), U = () => {
		let e = `presse-verre-${++N}`, n = t.createElementNS(P, "filter");
		n.setAttribute("id", e), n.setAttribute("filterUnits", "userSpaceOnUse"), n.setAttribute("x", "0"), n.setAttribute("y", "0"), n.setAttribute("color-interpolation-filters", "sRGB");
		let r = t.createElementNS(P, "feImage");
		r.setAttribute("result", "carte"), r.setAttribute("preserveAspectRatio", "none"), r.setAttribute("x", "0"), r.setAttribute("y", "0");
		let i = t.createElementNS(P, "feDisplacementMap");
		return i.setAttribute("in", "SourceGraphic"), i.setAttribute("in2", "carte"), i.setAttribute("xChannelSelector", "R"), i.setAttribute("yChannelSelector", "G"), n.append(r, i), H().append(n), {
			id: e,
			filtre: n,
			image: r,
			deplacement: i,
			taille: ""
		};
	}, W = (e) => {
		g.get(e)?.filtre.remove(), g.delete(e), e.style.removeProperty("--verre-filtre");
	}, G = 0, K = /* @__PURE__ */ new Set(), q = (e) => {
		let t = e.getBoundingClientRect();
		return t.bottom < 0 || t.top > r.innerHeight;
	}, te = (e) => {
		let n = l(e), p = c(n), b = x(i, d, a.matches, p.refraction);
		if (p.moteur === "liquide" && !a.matches) {
			if (E === void 0) ee().then(Z), b = A(b);
			else if (E) {
				let t = u(n), r = _.get(e);
				r ? r.regler(t) : _.set(e, E.monterCouche(e, t)), b = "liquide";
			}
		}
		if (b !== "liquide" && S(e), p.moteur === "optique" && b !== "plat") {
			if (o.matches) b = "plat";
			else if (O === void 0) k().then(Z), b = A(b);
			else if (O && !T.has(e) && performance.now() - G > j && K.has(e)) Z(), b = A(b);
			else if (O) {
				let { encre: t, ...r } = f(n), a = {
					props: r,
					chromium: i,
					reduit: s.matches
				}, o = T.get(e);
				o ? o.regler(a) : T.set(e, O.monterSurface(e, a)), b = "optique";
			}
		}
		b !== "optique" && L(e), e.setAttribute("data-verre-etat", b), e.setAttribute("data-verre-mat", p.materiau), e.style.setProperty("--verre-flou", `${p.flou}px`), e.style.setProperty("--verre-teinte", p.teinte);
		let w = C.get(p.ressort);
		if (w || C.set(p.ressort, w = [h(p.ressort), `${m(p.ressort).duree}ms`]), e.style.setProperty("--verre-ressort", w[0]), e.style.setProperty("--verre-duree-ressort", w[1]), b !== "refracte") return W(e);
		let D = Math.round(e.offsetWidth), M = Math.round(e.offsetHeight);
		if (D < 2 || M < 2) return;
		let N = g.get(e);
		N || g.set(e, N = U());
		let P = parseFloat(r.getComputedStyle(e).borderTopLeftRadius) || 0, F = `${D}x${M}/${P}/${p.biseau}`;
		if (F !== N.taille) {
			let n = y(D, M), r = Math.max(1, Math.round(D * n)), i = Math.max(1, Math.round(M * n)), a = t.createElement("canvas");
			a.width = r, a.height = i;
			let o = a.getContext("2d", { willReadFrequently: !0 });
			if (!o) return W(e);
			o.putImageData(new ImageData(v(r, i, P * n, p.biseau * n), r, i), 0, 0), N.taille = F, N.image.setAttribute("href", a.toDataURL("image/png")), N.image.setAttribute("width", String(D)), N.image.setAttribute("height", String(M)), N.filtre.setAttribute("width", String(D)), N.filtre.setAttribute("height", String(M));
		}
		N.deplacement.setAttribute("scale", String(p.refraction)), e.style.setProperty("--verre-filtre", `url(#${N.id})`);
	}, ne = (e) => {
		e.setAttribute("data-verre-arme", "");
		let t = null, n = (n) => {
			if (n.button > 0 || e.matches(":disabled, [aria-disabled='true']") || _.has(e)) return;
			if (t?.(), T.has(e)) {
				let t = e.getBoundingClientRect();
				e.style.setProperty("--verre-lx", `${((n.clientX - t.left) / (t.width || 1) * 100).toFixed(1)}%`), e.style.setProperty("--verre-ly", `${((n.clientY - t.top) / (t.height || 1) * 100).toFixed(1)}%`);
			}
			e.setAttribute("data-verre-appui", "");
			let r = () => {
				e.removeAttribute("data-verre-appui"), removeEventListener("pointerup", r, !0), removeEventListener("pointercancel", r, !0), t = null;
			};
			addEventListener("pointerup", r, !0), addEventListener("pointercancel", r, !0), t = r;
		}, r = 0, i = (t) => {
			if (r || _.has(e) || t.pointerType !== "mouse" && t.pointerType !== "pen") return;
			let { clientX: n, clientY: i } = t;
			r = requestAnimationFrame(() => {
				r = 0;
				let t = e.getBoundingClientRect();
				e.style.setProperty("--verre-lx", `${((n - t.left) / (t.width || 1) * 100).toFixed(1)}%`), e.style.setProperty("--verre-ly", `${((i - t.top) / (t.height || 1) * 100).toFixed(1)}%`);
			});
		};
		return e.addEventListener("pointerdown", n), e.addEventListener("pointermove", i), () => {
			e.removeEventListener("pointerdown", n), e.removeEventListener("pointermove", i), r && cancelAnimationFrame(r), t?.(), e.removeAttribute("data-verre-arme"), e.removeAttribute("data-verre-etat"), e.removeAttribute("data-verre-mat");
			for (let t of B) e.style.removeProperty(t);
		};
	}, re = () => {
		let t = /* @__PURE__ */ new Set();
		for (let n of e instanceof HTMLElement && e.matches("[data-verre]") ? [e] : []) t.add(n);
		for (let n of e.querySelectorAll("[data-verre]")) t.add(n);
		return [...t];
	}, ie = () => {
		let t = /* @__PURE__ */ new Set(), n = /* @__PURE__ */ new Set();
		if (O && T.size) {
			let r = O, a = new Set(e.querySelectorAll("[data-verre-fusion]"));
			e instanceof HTMLElement && e.matches("[data-verre-fusion]") && a.add(e);
			for (let e of a) {
				let n = p(e.getAttribute("data-verre-fusion")), a = [...T.keys()].filter((t) => t.parentElement?.closest("[data-verre-fusion]") === e);
				if (n <= 0 || a.length < 2) continue;
				if (!w) {
					w === void 0 && r.chaufferFusion().then(() => (w = !0, Z())), w = !1;
					continue;
				}
				t.add(e);
				let o = D.get(e);
				o || D.set(e, o = r.monterFusion(e)), o.regler(a, n, T.get(a[0]).config, i, s.matches);
			}
			let o = /* @__PURE__ */ new Map();
			for (let e of T.keys()) {
				let t = e.closest("[data-verre-encre]");
				t && (t.getAttribute("data-verre-encre") ?? "").trim().toLowerCase() === "auto" && o.set(t, [...o.get(t) ?? [], e]);
			}
			for (let [e, t] of o) {
				n.add(e);
				let i = I.get(e);
				i || I.set(e, i = r.monterEncre(e)), i.regler(t, T.get(t[0]).config.tintAlpha, c(l(t[0])).vivant);
			}
		}
		for (let [e, n] of D) t.has(e) || (n.detruire(), D.delete(e));
		for (let [e, t] of I) n.has(e) || (t.detruire(), I.delete(e));
	}, J = new ResizeObserver(() => Z()), Y = () => {
		G = performance.now();
		let e = new Set(re());
		K = new Set(O ? [...e].filter((e) => !T.has(e) && q(e)) : []);
		for (let t of e) z.has(t) || (z.set(t, ne(t)), J.observe(t)), te(t);
		for (let [t, n] of [...z]) e.has(t) || (n(), W(t), S(t), L(t), J.unobserve(t), z.delete(t));
		ie();
	}, X = 0;
	function Z() {
		X ||= requestAnimationFrame(() => {
			X = 0, Y();
		});
	}
	let Q = new MutationObserver((e) => e.some((e) => e.type === "attributes" || [...e.addedNodes, ...e.removedNodes].some((e) => e.nodeType === 1)) && Z());
	Q.observe(e instanceof Document ? n : e, {
		subtree: !0,
		childList: !0,
		attributes: !0,
		attributeFilter: F
	});
	for (let e of [
		a,
		o,
		s
	]) e.addEventListener?.("change", Z);
	let $ = {
		elements: () => [...z.keys()],
		rafraichir: Y,
		detruire() {
			Q.disconnect(), J.disconnect(), X && cancelAnimationFrame(X);
			for (let e of [
				a,
				o,
				s
			]) e.removeEventListener?.("change", Z);
			for (let e of D.values()) e.detruire();
			for (let e of I.values()) e.detruire();
			D.clear(), I.clear();
			for (let [e, t] of z) t(), W(e), S(e), L(e);
			z.clear(), V?.remove(), M = null;
		}
	};
	return M = $, R().then(() => {
		M === $ && Y();
	}), $;
}
function R() {
	return S ??= Promise.resolve({          }).catch((e) => console.warn("[verre] feuille introuvable", e)), S;
}
export { a as BORNES, i as DEFAUTS, t as MATERIAUX, n as MOTEURS, r as PROFILS, I as assurerVerre, g as biseauUtile, v as carte, y as echelleCarte, x as etatDe, p as fusionDe, L as initVerre, l as lectureDe, b as moteurRefracte, u as optionsLiquide, f as optionsOptique, _ as rayonNormale, c as reglagesDe, m as ressort, h as ressortCss };
