// src/presse/verre.ts
var e = ["clair", "teinte"], t = [
	"css",
	"liquide",
	"optique",
	"webgpu"
], n = [
	"cercle",
	"c2",
	"superellipse"
], r = {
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
}, i = {
	refraction: [0, 80],
	flou: [0, 24],
	biseau: [6, 48],
	ressort: [.2, 1],
	indice: [1.15, 1.85],
	epaisseur: [8, 40],
	lumiere: [-180, 180],
	fusion: [0, 60]
}, a = (e, [t, n]) => Math.min(n, Math.max(t, e)), o = (e, t, n) => {
	let r = e == null || e.trim() === "" ? NaN : Number(e.replace(",", "."));
	return Number.isFinite(r) ? a(r, n) : t;
};
function s(n) {
	let a = (n("data-verre") ?? "").trim().toLowerCase(), s = (n("data-verre-teinte") ?? "").trim(), c = (n("data-verre-moteur") ?? "").trim().toLowerCase(), l = n("data-verre-vivant");
	return {
		materiau: e.includes(a) ? a : "clair",
		moteur: t.includes(c) ? c : "css",
		vivant: l != null && l.trim().toLowerCase() !== "non",
		refraction: o(n("data-verre-refraction"), r.refraction, i.refraction),
		flou: o(n("data-verre-flou"), r.flou, i.flou),
		biseau: o(n("data-verre-biseau"), r.biseau, i.biseau),
		ressort: o(n("data-verre-ressort"), r.ressort, i.ressort),
		teinte: /^#[0-9a-f]{6}$/i.test(s) ? s : r.teinte
	};
}
function c(e) {
	return (t) => t === "data-verre" ? e.getAttribute(t) || (e.closest("[data-verre-groupe]:not([data-verre-groupe=\"\"])")?.getAttribute("data-verre-groupe") ?? null) : e.closest(`[${t}]`)?.getAttribute(t) ?? null;
}
function l(e) {
	let t = s(e), n = (t) => (e(t) ?? "").trim() !== "", i = {};
	n("data-verre-refraction") && (i.refraction = t.refraction / r.refraction), n("data-verre-biseau") && (i.bendDepth = t.biseau / r.biseau), n("data-verre-teinte") && t.materiau === "clair" && (i.tintColor = t.teinte);
	let a = o(e("data-verre-voile"), NaN, [0, 1]);
	return {
		material: t.materiau === "teinte" ? "tinted" : "clear",
		live: t.vivant,
		blur: n("data-verre-flou") ? t.flou : 0,
		...Number.isFinite(a) ? { tint: a } : {},
		optics: i
	};
}
var u = {
	cercle: "circle",
	c2: "c2squircle",
	superellipse: "squircle"
};
function d(e) {
	let t = s(e), c = (t) => (e(t) ?? "").trim() !== "", l = {};
	c("data-verre-biseau") && (l.bezel = a(t.biseau, [6, 28])), c("data-verre-epaisseur") && (l.thickness = o(e("data-verre-epaisseur"), r.epaisseur, i.epaisseur)), c("data-verre-indice") && (l.ior = o(e("data-verre-indice"), r.indice, i.indice)), c("data-verre-lumiere") && (l.lightAngle = o(e("data-verre-lumiere"), r.lumiere, i.lumiere)), (t.materiau === "teinte" || c("data-verre-teinte")) && (l.tintColor = t.teinte);
	let d = o(e("data-verre-voile"), NaN, [0, .85]);
	Number.isFinite(d) && (l.bodyOpacity = d);
	let f = (e("data-verre-profil") ?? "").trim().toLowerCase();
	return {
		variant: t.materiau === "teinte" ? "tinted" : "regular",
		...c("data-verre-refraction") ? { refraction: Math.min(1.3, t.refraction / r.refraction) } : {},
		...c("data-verre-flou") ? { frost: Math.min(16, t.flou) } : {},
		...n.includes(f) ? { shapeProfile: u[f] } : {},
		optics: l,
		encre: (e("data-verre-encre") ?? "").trim().toLowerCase() === "auto"
	};
}
function f(e) {
	if (e == null) return 0;
	let t = e.trim().toLowerCase();
	return t === "" || t === "oui" ? r.fusion : t === "non" ? 0 : o(t, r.fusion, i.fusion);
}
function p(e, t = r.frequence, n = 40) {
	let i = a(e, [.05, 2]), o = 2 * Math.PI * t, s = (e) => {
		if (i < 1) {
			let t = o * Math.sqrt(1 - i * i);
			return 1 - Math.exp(-i * o * e) * (Math.cos(t * e) + i * o / t * Math.sin(t * e));
		}
		return 1 - Math.exp(-o * e) * (1 + o * e);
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
var m = (e, t) => `linear(${p(e, t).points.map((e) => Number(e.toFixed(3))).join(", ")})`;
function h(e, t, n, r) {
	let i = Math.max(1, Math.round(e)), a = Math.max(1, Math.round(t)), o = Math.max(0, Math.min(n, i / 2, a / 2)), s = Math.max(1, r), c = new Uint8ClampedArray(i * a * 4), l = i / 2, u = a / 2;
	for (let e = 0; e < a; e++) for (let t = 0; t < i; t++) {
		let n = t + .5 - l, r = e + .5 - u, a = Math.abs(n) - (l - o), d = Math.abs(r) - (u - o), f = Math.max(a, 0), p = Math.max(d, 0), m = Math.hypot(f, p), h = -(m + Math.min(Math.max(a, d), 0) - o), g = 128, _ = 128;
		if (h >= 0 && h < s) {
			let e, t;
			m > 1e-6 ? (e = f / m * Math.sign(n || 1), t = p / m * Math.sign(r || 1)) : a > d ? (e = Math.sign(n || 1), t = 0) : (e = 0, t = Math.sign(r || 1));
			let i = 1 - h / s, o = i * i;
			g = 128 - e * o * 127, _ = 128 - t * o * 127;
		}
		let v = (e * i + t) * 4;
		c[v] = g, c[v + 1] = _, c[v + 2] = 128, c[v + 3] = 255;
	}
	return c;
}
var g = (e, t) => e * t > 16e4 ? .5 : 1;
function _(e) {
	if (e.userAgentData?.brands?.some((e) => /chromium/i.test(e.brand))) return !0;
	let t = e.userAgent ?? "";
	return /\bChrome\//.test(t) && !/\bFirefox\//.test(t);
}
function v(e, t, n, r) {
	return n || !t ? "plat" : e && r > 0 ? "refracte" : "flou";
}
var y = null, b = null, x;
function S() {
	return b ??= import("./couche-n7o6kFJ_.js").then((e) => e.moteurDisponible() ? e : null).catch((e) => (console.warn("[verre] moteur liquide indisponible", e), null)).then((e) => x = e), b;
}
var C = null, w;
function T() {
	return C ??= import("./surface-BrW_XTaT.js").catch((e) => (console.warn("[verre] moteur optique indisponible", e), null)).then((e) => w = e), C;
}
var E = null, D = 0, O = "http://www.w3.org/2000/svg", k = [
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
function A() {
	E ? E.rafraichir() : j();
}
function j(e = document) {
	E?.detruire();
	let t = e instanceof Document ? e : e.ownerDocument ?? document, n = t.documentElement, r = t.defaultView ?? window, i = _(r.navigator), a = r.matchMedia("(prefers-reduced-transparency: reduce)"), o = r.matchMedia("(prefers-contrast: more), (forced-colors: active)"), u = r.matchMedia("(prefers-reduced-motion: reduce)"), y = typeof CSS < "u" && (CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)")), b = /* @__PURE__ */ new Map(), C = /* @__PURE__ */ new Map(), A = (e) => {
		C.get(e)?.detruire(), C.delete(e);
	}, j = /* @__PURE__ */ new Map(), N = /* @__PURE__ */ new Map(), P = /* @__PURE__ */ new Map(), F = (e) => {
		j.get(e)?.detruire(), j.delete(e);
	}, I = /* @__PURE__ */ new Map(), L = [
		"--verre-filtre",
		"--verre-flou",
		"--verre-teinte",
		"--verre-ressort",
		"--verre-duree-ressort",
		"--verre-lx",
		"--verre-ly"
	], R = null, z = () => (R?.isConnected || (R = t.createElementNS(O, "svg"), R.setAttribute("width", "0"), R.setAttribute("height", "0"), R.setAttribute("aria-hidden", "true"), R.setAttribute("data-verre-filtres", ""), R.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none", t.body.append(R)), R), B = () => {
		let e = `presse-verre-${++D}`, n = t.createElementNS(O, "filter");
		n.setAttribute("id", e), n.setAttribute("filterUnits", "userSpaceOnUse"), n.setAttribute("x", "0"), n.setAttribute("y", "0"), n.setAttribute("color-interpolation-filters", "sRGB");
		let r = t.createElementNS(O, "feImage");
		r.setAttribute("result", "carte"), r.setAttribute("preserveAspectRatio", "none"), r.setAttribute("x", "0"), r.setAttribute("y", "0");
		let i = t.createElementNS(O, "feDisplacementMap");
		return i.setAttribute("in", "SourceGraphic"), i.setAttribute("in2", "carte"), i.setAttribute("xChannelSelector", "R"), i.setAttribute("yChannelSelector", "G"), n.append(r, i), z().append(n), {
			id: e,
			filtre: n,
			image: r,
			deplacement: i,
			taille: ""
		};
	}, V = (e) => {
		b.get(e)?.filtre.remove(), b.delete(e), e.style.removeProperty("--verre-filtre");
	}, H = (e) => {
		let n = c(e), f = s(n), _ = v(i, y, a.matches, f.refraction);
		if (f.moteur === "liquide" && !a.matches) {
			if (x === void 0) S().then(Y);
			else if (x) {
				let t = l(n), r = C.get(e);
				r ? r.regler(t) : C.set(e, x.monterCouche(e, t)), _ = "liquide";
			}
		}
		if (_ !== "liquide" && A(e), f.moteur === "optique" && _ !== "plat") {
			if (o.matches) _ = "plat";
			else if (w === void 0) T().then(Y);
			else if (w) {
				let { encre: t, ...r } = d(n), a = {
					props: r,
					chromium: i,
					reduit: u.matches
				}, o = j.get(e);
				o ? o.regler(a) : j.set(e, w.monterSurface(e, a)), _ = "optique";
			}
		}
		if (_ !== "optique" && F(e), e.setAttribute("data-verre-etat", _), e.setAttribute("data-verre-mat", f.materiau), e.style.setProperty("--verre-flou", `${f.flou}px`), e.style.setProperty("--verre-teinte", f.teinte), e.style.setProperty("--verre-ressort", m(f.ressort)), e.style.setProperty("--verre-duree-ressort", `${p(f.ressort).duree}ms`), _ !== "refracte") return V(e);
		let E = Math.round(e.offsetWidth), D = Math.round(e.offsetHeight);
		if (E < 2 || D < 2) return;
		let O = b.get(e);
		O || b.set(e, O = B());
		let k = parseFloat(r.getComputedStyle(e).borderTopLeftRadius) || 0, M = `${E}x${D}/${k}/${f.biseau}`;
		if (M !== O.taille) {
			let n = g(E, D), r = Math.max(1, Math.round(E * n)), i = Math.max(1, Math.round(D * n)), a = t.createElement("canvas");
			a.width = r, a.height = i;
			let o = a.getContext("2d");
			if (!o) return V(e);
			o.putImageData(new ImageData(h(r, i, k * n, f.biseau * n), r, i), 0, 0), O.taille = M, O.image.setAttribute("href", a.toDataURL("image/png")), O.image.setAttribute("width", String(E)), O.image.setAttribute("height", String(D)), O.filtre.setAttribute("width", String(E)), O.filtre.setAttribute("height", String(D));
		}
		O.deplacement.setAttribute("scale", String(f.refraction)), e.style.setProperty("--verre-filtre", `url(#${O.id})`);
	}, U = (e) => {
		e.setAttribute("data-verre-arme", "");
		let t = null, n = (n) => {
			if (n.button > 0 || e.matches(":disabled, [aria-disabled='true']") || C.has(e)) return;
			if (t?.(), j.has(e)) {
				let t = e.getBoundingClientRect();
				e.style.setProperty("--verre-lx", `${((n.clientX - t.left) / (t.width || 1) * 100).toFixed(1)}%`), e.style.setProperty("--verre-ly", `${((n.clientY - t.top) / (t.height || 1) * 100).toFixed(1)}%`);
			}
			e.setAttribute("data-verre-appui", "");
			let r = () => {
				e.removeAttribute("data-verre-appui"), removeEventListener("pointerup", r, !0), removeEventListener("pointercancel", r, !0), t = null;
			};
			addEventListener("pointerup", r, !0), addEventListener("pointercancel", r, !0), t = r;
		}, r = 0, i = (t) => {
			if (r || C.has(e) || t.pointerType !== "mouse" && t.pointerType !== "pen") return;
			let { clientX: n, clientY: i } = t;
			r = requestAnimationFrame(() => {
				r = 0;
				let t = e.getBoundingClientRect();
				e.style.setProperty("--verre-lx", `${((n - t.left) / (t.width || 1) * 100).toFixed(1)}%`), e.style.setProperty("--verre-ly", `${((i - t.top) / (t.height || 1) * 100).toFixed(1)}%`);
			});
		};
		return e.addEventListener("pointerdown", n), e.addEventListener("pointermove", i), () => {
			e.removeEventListener("pointerdown", n), e.removeEventListener("pointermove", i), r && cancelAnimationFrame(r), t?.(), e.removeAttribute("data-verre-arme"), e.removeAttribute("data-verre-etat"), e.removeAttribute("data-verre-mat");
			for (let t of L) e.style.removeProperty(t);
		};
	}, W = () => {
		let t = /* @__PURE__ */ new Set();
		for (let n of e instanceof HTMLElement && e.matches("[data-verre]") ? [e] : []) t.add(n);
		for (let n of e.querySelectorAll("[data-verre]")) t.add(n);
		return [...t];
	}, G = () => {
		let t = /* @__PURE__ */ new Set(), n = /* @__PURE__ */ new Set();
		if (w && j.size) {
			let r = w, a = new Set(e.querySelectorAll("[data-verre-fusion]"));
			e instanceof HTMLElement && e.matches("[data-verre-fusion]") && a.add(e);
			for (let e of a) {
				let n = f(e.getAttribute("data-verre-fusion")), a = [...j.keys()].filter((t) => t.parentElement?.closest("[data-verre-fusion]") === e);
				if (n <= 0 || a.length < 2) continue;
				t.add(e);
				let o = N.get(e);
				o || N.set(e, o = r.monterFusion(e)), o.regler(a, n, j.get(a[0]).config, i, u.matches);
			}
			let o = /* @__PURE__ */ new Map();
			for (let e of j.keys()) {
				let t = e.closest("[data-verre-encre]");
				t && (t.getAttribute("data-verre-encre") ?? "").trim().toLowerCase() === "auto" && o.set(t, [...o.get(t) ?? [], e]);
			}
			for (let [e, t] of o) {
				n.add(e);
				let i = P.get(e);
				i || P.set(e, i = r.monterEncre(e)), i.regler(t, j.get(t[0]).config.tintAlpha, s(c(t[0])).vivant);
			}
		}
		for (let [e, n] of N) t.has(e) || (n.detruire(), N.delete(e));
		for (let [e, t] of P) n.has(e) || (t.detruire(), P.delete(e));
	}, K = new ResizeObserver(() => Y()), q = () => {
		let e = new Set(W());
		for (let t of e) I.has(t) || (I.set(t, U(t)), K.observe(t)), H(t);
		for (let [t, n] of [...I]) e.has(t) || (n(), V(t), A(t), F(t), K.unobserve(t), I.delete(t));
		G();
	}, J = 0;
	function Y() {
		J ||= requestAnimationFrame(() => {
			J = 0, q();
		});
	}
	let X = new MutationObserver(Y);
	X.observe(e instanceof Document ? n : e, {
		subtree: !0,
		childList: !0,
		attributes: !0,
		attributeFilter: k
	});
	for (let e of [
		a,
		o,
		u
	]) e.addEventListener?.("change", Y);
	let Z = {
		elements: () => [...I.keys()],
		rafraichir: q,
		detruire() {
			X.disconnect(), K.disconnect(), J && cancelAnimationFrame(J);
			for (let e of [
				a,
				o,
				u
			]) e.removeEventListener?.("change", Y);
			for (let e of N.values()) e.detruire();
			for (let e of P.values()) e.detruire();
			N.clear(), P.clear();
			for (let [e, t] of I) t(), V(e), A(e), F(e);
			I.clear(), R?.remove(), E = null;
		}
	};
	return E = Z, M().then(() => {
		E === Z && q();
	}), Z;
}
function M() {
	return y ??= Promise.resolve({          }).catch((e) => console.warn("[verre] feuille introuvable", e)), y;
}
export { i as BORNES, r as DEFAUTS, e as MATERIAUX, t as MOTEURS, n as PROFILS, A as assurerVerre, h as carte, g as echelleCarte, v as etatDe, f as fusionDe, j as initVerre, c as lectureDe, _ as moteurRefracte, l as optionsLiquide, d as optionsOptique, s as reglagesDe, p as ressort, m as ressortCss };
