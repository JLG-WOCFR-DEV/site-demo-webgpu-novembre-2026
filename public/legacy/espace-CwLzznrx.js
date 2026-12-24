// src/presse/espace.ts
var e = Object.freeze({
	mode: "libre",
	ouvre: !1,
	densite: 1,
	profondeur: 14,
	vitesse: 1,
	inertie: .5,
	capture: "auto"
}), t = (e, t = 0, n = 1) => Math.max(t, Math.min(n, e)), n = (e, n, r) => {
	let i = t((r - e) / (n - e));
	return i * i * (3 - 2 * i);
};
function r(n) {
	let r = (e, n, r, i) => {
		let a = Number.parseFloat((e ?? "").replace(",", "."));
		return Number.isFinite(a) ? t(a, r, i) : n;
	};
	return {
		mode: n.espace === "annees" ? "annees" : "libre",
		ouvre: n.espaceOuvre === "fiche",
		densite: r(n.espaceDensite, e.densite, .4, 2),
		profondeur: r(n.espaceProfondeur, e.profondeur, 6, 24),
		vitesse: r(n.espaceVitesse, e.vitesse, .3, 3),
		inertie: r(n.espaceInertie, e.inertie, 0, 1),
		capture: n.espaceCapture === "oui" || n.espaceCapture === "non" ? n.espaceCapture : "auto"
	};
}
function i(e, t, n, r) {
	let i = Math.imul(e, 374761393) ^ Math.imul(t, 668265263) ^ Math.imul(n, 1274126177) ^ Math.imul(r + 1, 1597334677);
	return i = Math.imul(i ^ i >>> 15, 2246822519), i = Math.imul(i ^ i >>> 13, 3266489917), ((i ^ i >>> 16) >>> 0) / 4294967296;
}
var a = (e) => 2.15 / Math.cbrt(e), o = /* @__PURE__ */ new Map();
function s(e) {
	let t = o.get(e);
	if (t) return t;
	let n = [
		1,
		1,
		1
	], r = -1;
	for (let t = 0; t < 240 && e > 1; t++) {
		let a = [
			0,
			1,
			2
		].map((n) => 1 + Math.floor(i(t, n, e, 7) * (e - 1))), o = Infinity;
		for (let t = 0; t <= 3; t++) for (let n = -3; n <= 3; n++) for (let r = -3; r <= 3; r++) {
			let i = t * t + n * n + r * r;
			i && i < o && (t * a[0] + n * a[1] + r * a[2]) % e === 0 && (o = i);
		}
		o > r && (r = o, n = a);
	}
	return o.set(e, n), n;
}
function c(e, t, n, r, o) {
	if (r < 1 || i(e, t, n, 0) < .125) return null;
	let c = a(o), [l, u, d] = s(r), f = e * l + t * u + n * d;
	return {
		x: (e + .18 + .64 * i(e, t, n, 1)) * c,
		y: (t + .18 + .64 * i(e, t, n, 2)) * c,
		z: (n + .1 + .8 * i(e, t, n, 3)) * c,
		taille: .8 + .55 * i(e, t, n, 4),
		photo: (f % r + r) % r
	};
}
var l = Math.tan(25 * Math.PI / 180);
function u(e, t, n, r, i) {
	let o = a(r.densite), s = [], u = 1.4;
	for (let i = Math.floor(e.z / o); i * o < e.z + r.profondeur; i++) {
		let a = Math.max(0, (i + 1) * o - e.z), d = a * l + u, f = a * l * t + u;
		for (let t = Math.floor((e.y - d) / o); t * o < e.y + d; t++) for (let a = Math.floor((e.x - f) / o); a * o < e.x + f; a++) {
			let o = c(a, t, i, n, r.densite);
			o && o.z > e.z && o.z < e.z + r.profondeur && s.push(o);
		}
	}
	return s.sort((e, t) => t.z - e.z), s.length > i ? s.slice(-i) : s;
}
var d = (e, t) => n(.4, 1.25, e) * (1 - n(t * .55, t, e)), f = 2.7;
function p(e) {
	let t = /^\s*(-?\d{1,4})(?:-\d{2}){0,2}\s*$/.exec(e ?? "");
	return t ? Number(t[1]) : null;
}
function m(e) {
	let t = e.flatMap((e, t) => e === null ? [] : [{
		annee: e,
		photo: t
	}]).sort((e, t) => e.annee - t.annee || e.photo - t.photo), n = 0;
	return t.map((e, r) => (r && (n += 1.7 + .75 * Math.log1p(e.annee - t[r - 1].annee)), {
		...e,
		z: n
	}));
}
function h(e, t) {
	if (!t.length) return 0;
	let n = t.findIndex((t) => t.z >= e);
	if (n === 0) return t[0].annee;
	if (n < 0) return t.at(-1).annee;
	let r = t[n - 1], i = t[n];
	return Math.round(r.annee + (e - r.z) / (i.z - r.z) * (i.annee - r.annee)) + 0;
}
function g(e, t) {
	if (!t.length) return 0;
	let n = t.findIndex((t) => t.annee >= e);
	if (n < 0) return t.at(-1).z;
	let r = t[n];
	if (n === 0 || r.annee === e) return r.z;
	let i = t[n - 1];
	return i.z + (e - i.annee) / (r.annee - i.annee) * (r.z - i.z);
}
function _(e, t) {
	let n = 0;
	return t.forEach((r, i) => {
		Math.abs(r.z - e) < Math.abs(t[n].z - e) && (n = i);
	}), n;
}
function v(e, t, n, r) {
	let a = f * l, o = a * r, s = Math.sqrt(n), c = Math.min(1.25, o * 1.5 / s, a * 1.3 * s), u = Math.max(0, o * .94 - c * s / 2), d = Math.max(0, a * .8 - c / s / 2);
	return {
		x: (t % 2 ? 1 : -1) * u * (.5 + .35 * i(t, 3, 1, 5)),
		y: d * (2 * i(t, 5, 2, 6) - 1),
		z: e.z,
		taille: c,
		photo: e.photo
	};
}
function y(e, t, n = 7) {
	let r = [
		1,
		2,
		5,
		10,
		20,
		25,
		50,
		100,
		200,
		250,
		500,
		1e3
	].find((r) => (t - e) / r <= n - 1) ?? 2e3, i = [];
	for (let n = Math.ceil(e / r) * r; n <= t; n += r) i.push(n);
	return i;
}
function b(e, t, n, r, i) {
	let a = i / 2 / l / Math.max(.05, e.z - n.z), o = Math.sqrt(t), s = e.taille * o * a, c = e.taille / o * a;
	return {
		x: r / 2 + (e.x - n.x) * a - s / 2,
		y: i / 2 + (e.y - n.y) * a - c / 2,
		l: s,
		h: c
	};
}
var x = (e, t, n) => ({
	x: e.x + (t.x - e.x) * n,
	y: e.y + (t.y - e.y) * n,
	l: e.l + (t.l - e.l) * n,
	h: e.h + (t.h - e.h) * n
});
function S(e, t) {
	let n = Math.min(t.l, t.h * e), r = n / e;
	return {
		x: t.x + (t.l - n) / 2,
		y: t.y + (t.h - r) / 2,
		l: n,
		h: r
	};
}
var C = "\n.espace-pret { position: relative; isolation: isolate; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; }\n.espace-pret.espace-glisse { cursor: grabbing; }\n.espace-pret.espace-vise:not(.espace-glisse) { cursor: pointer; }\n.espace-pret.espace-page { touch-action: pan-y; }\n.espace-fiche-photo { touch-action: pan-y pinch-zoom; }\n.espace-pret.espace-agrandie, .espace-agrandie > .espace-fiche-photo { touch-action: auto; }\n.espace-pret > .espace-liste { position: absolute; width: 1px; height: 1px; margin: 0; padding: 0; overflow: hidden; clip-path: inset(50%); }\n.espace-pret > .espace-liste:focus-within { inset: auto auto 16px 16px; width: min(360px, 80%); height: auto; clip-path: none; z-index: 3; }\n.espace-pret > .espace-liste:focus-within > :not(:focus-within) { display: none; }\n.espace-toile { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; pointer-events: none; transition: opacity 180ms ease-out; }\n.espace-fondu > .espace-toile { opacity: 0; transition-duration: 0s; }\n.espace-an { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; pointer-events: none; font-variant-numeric: lining-nums tabular-nums; }\n.espace-temps { position: absolute; z-index: 2; inset: auto max(24px, 5vw) max(20px, env(safe-area-inset-bottom)); height: 56px; cursor: auto; touch-action: none; }\n.espace-temps i { position: absolute; bottom: 20px; width: 1px; height: 10px; background: currentColor; opacity: .55; }\n.espace-temps small { position: absolute; bottom: 0; translate: -50% 0; font: inherit; font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }\n.espace-temps small:first-of-type { translate: 0 0; }\n.espace-temps input { position: absolute; inset: auto -22px 3px; width: calc(100% + 44px); height: 44px; margin: 0; opacity: 0; cursor: pointer; }\n.espace-temps b { position: absolute; bottom: 14px; left: calc(var(--espace-t, 0) * 100%); width: 2px; height: 28px; margin-left: -1px; border-radius: 1px; background: var(--espace-accent, currentColor); }\n.espace-temps b span { position: absolute; bottom: 32px; left: 50%; translate: -50% 0; font-size: 14px; line-height: 1; font-weight: 600; font-variant-numeric: tabular-nums; }\n.espace-temps:has(input:focus-visible) { outline: 2px solid; outline-offset: 6px; border-radius: 4px; }\n.espace-fiche { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: clamp(16px, 4vw, 56px); box-sizing: border-box; border: 0; background: none; color: inherit; overflow: hidden; }\n.espace-fiche[open] { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); gap: clamp(24px, 4vw, 64px); }\n.espace-fiche::backdrop { background: none; }\n.espace-fiche-photo { position: relative; margin: 0; min-width: 0; min-height: 0; }\n.espace-fiche-photo img { position: absolute; display: block; max-width: none; height: auto; opacity: 0; }\n.espace-fiche-photo img.espace-la { opacity: 1; }\n.espace-fiche-cote { display: flex; flex-direction: column; justify-content: center; gap: 24px; min-height: 0; }\n.espace-fiche-texte { min-height: 0; overflow-y: auto; overscroll-behavior: contain; outline-offset: 4px; }\n.espace-fiche-outils { display: flex; gap: 8px; }\n.espace-fiche-outils button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 1px solid color-mix(in srgb, currentColor 35%, transparent); border-radius: 50%; background: none; color: inherit; cursor: pointer; }\n.espace-fiche-outils button:active { scale: .96; }\n.espace-fiche-outils svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }\n.espace-fiche-outils button:last-child { margin-left: auto; }\n.espace-fiche.espace-anime .espace-fiche-cote { transition: opacity 260ms cubic-bezier(.23,1,.32,1) 120ms, translate 320ms cubic-bezier(.23,1,.32,1) 120ms; }\n.espace-fiche.espace-anime .espace-fiche-photo img { transition: opacity 160ms ease-out; }\n@starting-style { .espace-fiche.espace-anime[open] .espace-fiche-cote { opacity: 0; translate: 0 12px; } }\n@media (max-width: 760px), (orientation: portrait) {\n  .espace-fiche[open] { grid-template-columns: none; grid-template-rows: minmax(0, 1.15fr) minmax(0, 1fr); gap: 20px; }\n  .espace-fiche-cote { justify-content: flex-start; gap: 12px; }\n  .espace-fiche-outils { order: -1; }\n}\n@media (hover: hover) and (pointer: fine) { .espace-fiche-outils button:hover { border-color: currentColor; } }\n@media (prefers-reduced-motion: reduce) { .espace-fiche.espace-anime .espace-fiche-cote { transition: opacity 160ms ease-out; translate: none; } @starting-style { .espace-fiche.espace-anime[open] .espace-fiche-cote { translate: none; } } }\n", w = !1, T = /* @__PURE__ */ new WeakMap(), E = (e) => T.get(e);
function D(e) {
	let t = T.get(e);
	if (t) return t;
	let n = e.querySelector(":scope > ul, :scope > ol");
	if (!n?.querySelector("img")) return null;
	if (!w) {
		w = !0;
		let e = document.createElement("style");
		e.dataset.presse = "espace", e.textContent = C, document.head.append(e);
	}
	n.classList.add("espace-liste");
	let r = null, i = null, a = !1, o = (t) => {
		t && console.warn("[presse] espace sans WebGPU", t), e.classList.add("espace-sans");
	};
	navigator.gpu ? import("./espace-BHsQ7yG5.js").then((t) => {
		a || (i = t.espace(e, n, (e) => r = e, o));
	}, o) : o();
	let s = {
		regler: () => r?.regler(),
		ouvrir: (e) => r?.ouvrir(e),
		fermer: () => r?.fermer(),
		aller: (e) => r?.aller(e),
		etat: () => r?.etat() ?? null,
		detruire() {
			a = !0, i?.stop(), r = null, n.classList.remove("espace-liste"), e.classList.remove("espace-sans"), T.delete(e);
		}
	};
	return T.set(e, s), s;
}
function O(e = document) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e.querySelectorAll("[data-espace]")) {
		let e = D(n);
		e && t.set(n, e);
	}
	return t;
}
export { e as DEFAUTS, f as LECTURE, l as TAN, h as anneeA, D as armerEspace, t as borner, S as contenir, E as controleEspace, a as cote, n as doux, x as entre, O as initEspace, p as lireAnnee, r as lireReglages, s as pasDes, c as poseDe, v as poseDuTemps, u as posesVisibles, d as presence, g as profondeurDe, b as projeter, y as reperes, _ as stationProche, m as stations, i as tirage };
