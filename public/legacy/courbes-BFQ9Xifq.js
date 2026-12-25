import { a as e } from "./tokens-Nj0c2PcI.js";
// src/registre/mouvement/courbes.ts
function t(e, t, n, r) {
	let i = 3 * e, a = 3 * (n - e) - i, o = 1 - i - a, s = 3 * t, c = 3 * (r - t) - s, l = 1 - s - c, u = (e) => ((o * e + a) * e + i) * e, d = (e) => ((l * e + c) * e + s) * e, f = (e) => (3 * o * e + 2 * a) * e + i;
	return (e) => {
		if (e <= 0) return 0;
		if (e >= 1) return 1;
		let t = e;
		for (let n = 0; n < 6; n++) {
			let n = u(t) - e;
			if (Math.abs(n) < 1e-6) return d(t);
			let r = f(t);
			if (Math.abs(r) < 1e-6) break;
			t -= n / r;
		}
		let n = 0, r = 1;
		t = e;
		for (let i = 0; i < 30; i++) {
			let i = u(t);
			if (Math.abs(i - e) < 1e-6) break;
			i < e ? n = t : r = t, t = (n + r) / 2;
		}
		return d(t);
	};
}
var n = [
	"jump-start",
	"jump-end",
	"jump-none",
	"jump-both"
];
function r(e, t = "jump-end") {
	let n = t === "jump-none" ? e - 1 : t === "jump-both" ? e + 1 : e;
	return (r) => {
		let i = Math.floor(r * e);
		return (t === "jump-start" || t === "jump-both") && (i += 1), r >= 0 && i < 0 && (i = 0), r <= 1 && i > n && (i = n), i / n;
	};
}
var i = .002, a = (e, t) => {
	let n = 10 ** t, r = Math.round(e * n) / n;
	return Object.is(r, -0) ? 0 : r;
};
function o(e, t = i, n = 9) {
	let r = [[0, e(0)]], a = (i, o, s, c, l) => {
		let u = (i + s) / 2, d = e(u), f = (e, t) => Math.abs(t - (o + (e - i) / (s - i) * (c - o))), p = i + (s - i) / 4, m = i + (s - i) * 3 / 4;
		(f(u, d) > t || f(p, e(p)) > t || f(m, e(m)) > t) && l < n ? (a(i, o, u, d, l + 1), a(u, d, s, c, l + 1)) : r.push([s, c]);
	};
	for (let t = 0; t < 8; t++) {
		let n = t / 8, i = (t + 1) / 8;
		a(n, r[r.length - 1][1], i, e(i), 0);
	}
	r[r.length - 1] = [1, e(1)];
	let o = [r[0]];
	for (let e = 1; e < r.length - 1; e++) {
		let [n, i] = o[o.length - 1], [a, s] = r[e], [c, l] = r[e + 1];
		Math.abs(s - (i + (a - n) / (c - n) * (l - i))) > t / 4 && o.push(r[e]);
	}
	return o.push(r[r.length - 1]), o;
}
function s(e) {
	return `linear(${e.map(([t, n], r) => {
		let i = String(a(n, 4));
		return r === 0 && t === 0 || r === e.length - 1 && t === 1 ? i : `${i} ${a(t * 100, 2)}%`;
	}).join(", ")})`;
}
function c(e, t = .001) {
	let n = function(e) {
		let t = Math.max(.001, e.masse ?? 1), n = Math.max(.001, e.raideur), r = Math.max(0, e.amortissement), i = e.vitesse ?? 0, a = Math.sqrt(n / t), o = r / (2 * Math.sqrt(n * t));
		if (Math.abs(o - 1) < 1e-6) {
			let e = i - a;
			return (t) => (-1 + e * t) * Math.exp(-a * t);
		}
		if (o < 1) {
			let e = a * Math.sqrt(1 - o * o), t = (i - o * a) / e;
			return (n) => Math.exp(-o * a * n) * (-Math.cos(e * n) + t * Math.sin(e * n));
		}
		let s = Math.sqrt(o * o - 1), c = -a * (o - s), l = -a * (o + s), u = (i + c) / (l - c), d = -1 - u;
		return (e) => d * Math.exp(c * e) + u * Math.exp(l * e);
	}(e), r = Math.max(.001, e.masse ?? 1), i = Math.max(0, e.amortissement) / (2 * Math.sqrt(Math.max(.001, e.raideur) * r)), a = 0;
	for (let e = 0; e <= 2e4; e++) Math.abs(n(e / 1e3)) >= t && (a = e);
	let c = Math.max(50, Math.min(2e4, a + 1)), l = c / 1e3, u = (e) => e <= 0 ? 0 : e >= 1 ? 1 : 1 + n(e * l);
	return {
		f: u,
		dureeMs: c,
		zeta: i,
		css: s(o(u))
	};
}
var l = (e) => {
	let t = 7.5625, n = 2.75;
	return e < 1 / n ? t * e * e : e < 2 / n ? t * (e -= 1.5 / n) * e + .75 : e < 2.5 / n ? t * (e -= 2.25 / n) * e + .9375 : t * (e -= 2.625 / n) * e + .984375;
}, u = 2 * Math.PI / 3, d = 2 * Math.PI / 4.5, f = (e) => (t) => t <= 0 ? 0 : t >= 1 ? 1 : e(t), p = {
	"in-elastique": f((e) => -(2 ** (10 * e - 10)) * Math.sin((e * 10 - 10.75) * u)),
	"out-elastique": f((e) => 2 ** (-10 * e) * Math.sin((e * 10 - .75) * u) + 1),
	"in-out-elastique": f((e) => e < .5 ? -(2 ** (20 * e - 10) * Math.sin((20 * e - 11.125) * d)) / 2 : 2 ** (-20 * e + 10) * Math.sin((20 * e - 11.125) * d) / 2 + 1),
	"in-rebond": f((e) => 1 - l(1 - e)),
	"out-rebond": f(l),
	"in-out-rebond": f((e) => e < .5 ? (1 - l(1 - 2 * e)) / 2 : (1 + l(2 * e - 1)) / 2)
}, m = (e, t, n, r) => ({
	nom: e,
	libelle: t,
	famille: n,
	bezier: r
}), h = (e, t, n, r) => ({
	nom: e,
	libelle: t,
	famille: n,
	f: r
}), g = (e, t, n) => {
	let r = c(n);
	return {
		nom: e,
		libelle: t,
		famille: "ressort",
		f: r.f,
		dureeMs: r.dureeMs,
		ressort: n
	};
}, _ = [
	m("lineaire", "Linéaire", "maison", [
		0,
		0,
		1,
		1
	]),
	m("out", "Sortie maison", "maison", [
		.16,
		1,
		.3,
		1
	]),
	m("in-out", "Aller-retour maison", "maison", [
		.65,
		0,
		.35,
		1
	]),
	m("in", "Départ maison", "maison", [
		.55,
		0,
		1,
		.45
	]),
	m("ui-sortie", "Interface : entrée et sortie", "interface", [
		.23,
		1,
		.32,
		1
	]),
	m("ui-ecran", "Interface : déplacement à l'écran", "interface", [
		.77,
		0,
		.175,
		1
	]),
	m("tiroir", "Tiroir (à la iOS)", "interface", [
		.32,
		.72,
		0,
		1
	]),
	m("ease", "CSS ease", "css", [
		.25,
		.1,
		.25,
		1
	]),
	m("ease-in", "CSS ease-in", "css", [
		.42,
		0,
		1,
		1
	]),
	m("ease-out", "CSS ease-out", "css", [
		0,
		0,
		.58,
		1
	]),
	m("ease-in-out", "CSS ease-in-out", "css", [
		.42,
		0,
		.58,
		1
	]),
	m("in-quad", "Quadratique, départ lent", "quad", [
		.11,
		0,
		.5,
		0
	]),
	m("out-quad", "Quadratique, arrivée douce", "quad", [
		.5,
		1,
		.89,
		1
	]),
	m("in-out-quad", "Quadratique, aller-retour", "quad", [
		.45,
		0,
		.55,
		1
	]),
	m("in-cubic", "Cubique, départ lent", "cubic", [
		.32,
		0,
		.67,
		0
	]),
	m("out-cubic", "Cubique, arrivée douce", "cubic", [
		.33,
		1,
		.68,
		1
	]),
	m("in-out-cubic", "Cubique, aller-retour", "cubic", [
		.65,
		0,
		.35,
		1
	]),
	m("in-quart", "Quartique, départ lent", "quart", [
		.5,
		0,
		.75,
		0
	]),
	m("out-quart", "Quartique, arrivée douce", "quart", [
		.25,
		1,
		.5,
		1
	]),
	m("in-out-quart", "Quartique, aller-retour", "quart", [
		.76,
		0,
		.24,
		1
	]),
	m("in-expo", "Exponentielle, départ lent", "expo", [
		.7,
		0,
		.84,
		0
	]),
	m("out-expo", "Exponentielle, arrivée douce", "expo", [
		.16,
		1,
		.3,
		1
	]),
	m("in-out-expo", "Exponentielle, aller-retour", "expo", [
		.87,
		0,
		.13,
		1
	]),
	m("in-circ", "Circulaire, départ lent", "circ", [
		.55,
		0,
		1,
		.45
	]),
	m("out-circ", "Circulaire, arrivée douce", "circ", [
		0,
		.55,
		.45,
		1
	]),
	m("in-out-circ", "Circulaire, aller-retour", "circ", [
		.85,
		0,
		.15,
		1
	]),
	m("in-recul", "Recul avant le départ", "recul", [
		.36,
		0,
		.66,
		-.56
	]),
	m("out-recul", "Dépasse puis revient", "recul", [
		.34,
		1.56,
		.64,
		1
	]),
	m("in-out-recul", "Recul et dépassement", "recul", [
		.68,
		-.6,
		.32,
		1.6
	]),
	h("in-elastique", "Élastique au départ", "elastique", p["in-elastique"]),
	h("out-elastique", "Élastique à l'arrivée", "elastique", p["out-elastique"]),
	h("in-out-elastique", "Élastique, aller-retour", "elastique", p["in-out-elastique"]),
	h("in-rebond", "Rebonds au départ", "rebond", p["in-rebond"]),
	h("out-rebond", "Rebonds à l'arrivée", "rebond", p["out-rebond"]),
	h("in-out-rebond", "Rebonds, aller-retour", "rebond", p["in-out-rebond"]),
	g("ressort-vif", "Ressort vif", {
		raideur: 300,
		amortissement: 20
	}),
	g("ressort-souple", "Ressort souple", {
		raideur: 120,
		amortissement: 9
	}),
	g("ressort-pose", "Ressort posé", {
		raideur: 170,
		amortissement: 26
	})
], v = {
	lineaire: (e) => e,
	out: t(.16, 1, .3, 1),
	"in-out": t(.65, 0, .35, 1),
	in: t(.55, 0, 1, .45),
	expo: (e) => e >= 1 ? 1 : 1 - 2 ** (-10 * e),
	ressort: (t) => e(t)
}, y = new Map(_.map((e) => [e.nom, e])), b = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i, x = (e) => b.test(e.trim()) ? Number(e.trim()) : null, S = /^([+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?)%$/i, C = (e) => String(a(e, 4)), w = {
	linear: "linear",
	"step-start": "steps(1, jump-start)",
	"step-end": "steps(1, jump-end)"
}, T = /* @__PURE__ */ new Map();
function E(e) {
	let t = e.trim().toLowerCase().replace(/\s+/g, " "), n = T.get(t);
	if (n) return n;
	let r = D(t);
	return T.size > 500 && T.clear(), T.set(t, r), r;
}
function D(e) {
	if (!e) return {
		ok: !1,
		erreur: "courbe vide"
	};
	if (e in v) {
		let t = y.get(e), n = v[e];
		return {
			ok: !0,
			genre: "nom",
			nom: e,
			css: e === "lineaire" ? "linear" : t?.bezier ? O(t.bezier) : s(o(n)),
			f: n,
			...t?.bezier ? { bezier: t.bezier } : {}
		};
	}
	let i = y.get(e);
	if (i) {
		if (i.bezier) return {
			ok: !0,
			genre: "nom",
			nom: i.nom,
			css: O(i.bezier),
			f: t(...i.bezier),
			bezier: i.bezier
		};
		let e = o(i.f);
		return {
			ok: !0,
			genre: "nom",
			nom: i.nom,
			css: s(e),
			f: i.f,
			points: e
		};
	}
	if (e in w) return e === "linear" ? {
		ok: !0,
		genre: "nom",
		nom: e,
		css: "linear",
		f: (e) => e
	} : D(w[e]);
	let a = /^([a-z-]+)\((.*)\)$/.exec(e);
	if (!a) return {
		ok: !1,
		erreur: `« ${e} » : ni un nom connu, ni cubic-bezier(), steps() ou linear()`
	};
	let [, c, l] = a, u = l.split(",").map((e) => e.trim());
	if (c === "cubic-bezier") {
		if (u.length !== 4) return {
			ok: !1,
			erreur: `cubic-bezier() attend quatre nombres, ${u.length} reçu(s)`
		};
		let e = u.map(x);
		if (e.some((e) => e === null || !Number.isFinite(e))) return {
			ok: !1,
			erreur: "cubic-bezier() : un des nombres est illisible"
		};
		let [n, r, i, a] = e;
		if (n < 0 || n > 1 || i < 0 || i > 1) return {
			ok: !1,
			erreur: `cubic-bezier() : x1 et x2 doivent être entre 0 et 1 (reçu ${C(n)} et ${C(i)})`
		};
		let o = [
			n,
			r,
			i,
			a
		];
		return {
			ok: !0,
			genre: "cubic-bezier",
			css: O(o),
			f: t(...o),
			bezier: o
		};
	}
	if (c === "steps") {
		if (u.length < 1 || u.length > 2) return {
			ok: !1,
			erreur: "steps() attend un nombre de marches et, au choix, une position"
		};
		let e = x(u[0]);
		if (e === null || !Number.isInteger(e) || e < 1) return {
			ok: !1,
			erreur: `steps() : « ${u[0]} » n'est pas un entier ≥ 1`
		};
		let t = u[1] ?? "jump-end", i = t === "start" ? "jump-start" : t === "end" ? "jump-end" : t;
		return n.includes(i) ? i === "jump-none" && e < 2 ? {
			ok: !1,
			erreur: "steps() : jump-none demande au moins deux marches"
		} : {
			ok: !0,
			genre: "steps",
			css: `steps(${e}, ${i})`,
			f: r(e, i),
			marches: {
				n: e,
				position: i
			}
		} : {
			ok: !1,
			erreur: `steps() : position « ${t} » inconnue (jump-start, jump-end, jump-none, jump-both, start, end)`
		};
	}
	if (c === "linear") {
		if (u.length < 2) return {
			ok: !1,
			erreur: "linear() attend au moins deux points"
		};
		let e = [];
		for (let t of u) {
			let n = t.split(" ").filter(Boolean), r = null, i = [];
			for (let e of n) {
				let n = S.exec(e);
				if (n) i.push(Number(n[1]) / 100);
				else if (r === null && x(e) !== null) r = x(e);
				else return {
					ok: !1,
					erreur: `linear() : « ${t} » illisible (un nombre et jusqu'à deux pourcentages)`
				};
			}
			if (r === null || i.length > 2) return {
				ok: !1,
				erreur: `linear() : « ${t} » illisible (un nombre et jusqu'à deux pourcentages)`
			};
			e.push({
				sortie: r,
				entrees: i
			});
		}
		let t = function(e) {
			let t = [];
			for (let n of e) if (!n.entrees.length) t.push({
				x: null,
				y: n.sortie
			});
			else for (let e of n.entrees.slice(0, 2)) t.push({
				x: e,
				y: n.sortie
			});
			if (!t.length) return [];
			t[0].x === null && (t[0].x = 0);
			let n = t[t.length - 1];
			n.x === null && (n.x = Math.max(1, ...t.map((e) => e.x ?? -1e400)));
			let r = -1e400;
			for (let e of t) e.x !== null && (e.x < r && (e.x = r), r = e.x);
			for (let e = 0; e < t.length; e++) {
				if (t[e].x !== null) continue;
				let n = e - 1, r = e;
				for (; t[r].x === null;) r++;
				let i = t[n].x, a = t[r].x;
				for (let o = e; o < r; o++) t[o].x = i + (a - i) * (o - n) / (r - n);
				e = r;
			}
			return t.map((e) => [e.x, e.y]);
		}(e);
		return {
			ok: !0,
			genre: "linear",
			css: k(e),
			f: function(e) {
				if (e.length < 2) {
					let t = e[0]?.[1] ?? 0;
					return () => t;
				}
				return (t) => {
					let n = 0;
					for (let r = 0; r < e.length; r++) e[r][0] <= t && (n = r);
					n === e.length - 1 && n--;
					let [r, i] = e[n], [a, o] = e[n + 1];
					return r === a ? o : i + (t - r) / (a - r) * (o - i);
				};
			}(t),
			points: t
		};
	}
	return {
		ok: !1,
		erreur: `« ${c}() » : seulement cubic-bezier(), steps() et linear()`
	};
}
var O = (e) => `cubic-bezier(${e.map(C).join(", ")})`, k = (e) => `linear(${e.map((e) => [C(e.sortie), ...e.entrees.map((e) => `${a(e * 100, 4)}%`)].join(" ")).join(", ")})`;
function A(e, t = v.out) {
	if (!e) return t;
	let n = E(e);
	return n.ok ? n.f : t;
}
function j(e) {
	if (!e) return null;
	let t = E(e);
	return t.ok ? t.css : null;
}
export { E as i, j as n, A as r, v as t };
