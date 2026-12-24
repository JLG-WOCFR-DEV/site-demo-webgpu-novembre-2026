import { t as e } from "./look-Cmnl7gxK.js";
import { n as t, t as n } from "./tokens-Nj0c2PcI.js";
// src/state.ts
var r = [
	"impression",
	"trame",
	"quadri",
	"buvard",
	"massicot",
	"fondu",
	"rouleau",
	"composition",
	"ligne",
	"revelateur",
	"pli",
	"aucune",
	"tri"
];
typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
var i = [
	"enchaine",
	"feuille",
	"bavure",
	"mosaique",
	"fonte",
	"onde",
	"portes",
	"points",
	"vague",
	"zoom",
	"tranches",
	"parasite",
	"pile",
	"foyer",
	"bascule",
	"prisme",
	"sable",
	"rayons",
	"marbrure",
	"trouee",
	"verre-brise",
	"verre-trempe",
	"verre-feuillete",
	"verre-rebond"
], a = (e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4, o = (e) => e <= .0031308 ? 12.92 * e : 1.055 * e ** (1 / 2.4) - .055;
function s([e, t, n]) {
	let r = t * Math.cos(n * Math.PI / 180), i = t * Math.sin(n * Math.PI / 180), a = (e + .3963377774 * r + .2158037573 * i) ** 3, o = (e - .1055613458 * r - .0638541728 * i) ** 3, s = (e - .0894841775 * r - 1.291485548 * i) ** 3;
	return [
		4.0767416621 * a - 3.3077115913 * o + .2309699292 * s,
		-1.2684380046 * a + 2.6097574011 * o - .3413193965 * s,
		-.0041960863 * a - .7034186147 * o + 1.707614701 * s
	];
}
var c = (e, t = 1e-4) => e.every((e) => e >= -t && e <= 1 + t);
function l(e) {
	let t = Math.min(1, Math.max(0, e[0])), n = s([
		t,
		e[1],
		e[2]
	]);
	if (!c(n)) {
		let r = 0, i = e[1];
		for (let n = 0; n < 24; n++) {
			let n = (r + i) / 2;
			c(s([
				t,
				n,
				e[2]
			])) ? r = n : i = n;
		}
		n = s([
			t,
			r,
			e[2]
		]);
	}
	return n.map((e) => o(Math.min(1, Math.max(0, e))));
}
var u = (e) => "#" + e.map((e) => Math.round(Math.min(1, Math.max(0, e)) * 255).toString(16).padStart(2, "0")).join("");
function d(e) {
	let t = /^#?([0-9a-f]{6})$/i.exec(e.trim());
	if (!t) throw Error(`couleur illisible : ${e}`);
	let n = Number.parseInt(t[1], 16);
	return [
		(n >> 16 & 255) / 255,
		(n >> 8 & 255) / 255,
		(n & 255) / 255
	];
}
var f = (e) => u(l(e)), p = ([e, t, n]) => `oklch(${+(e * 100).toFixed(2)}% ${+t.toFixed(4)} ${+n.toFixed(2)})`, ee = ([e, t, n]) => .2126 * a(e) + .7152 * a(t) + .0722 * a(n);
function te(e, t) {
	let n = (e) => d(e), [r, i] = [ee(n(e)), ee(n(t))].sort((e, t) => t - e);
	return (r + .05) / (i + .05);
}
function ne(t, n) {
	let r = e[n];
	if (!r) return t;
	let [i, a, o] = t;
	if (r.saturate !== void 0 && r.saturate !== 1) {
		let e = r.saturate, t = (.213 + .787 * e) * i + (.715 - .715 * e) * a + (.072 - .072 * e) * o, n = (.213 - .213 * e) * i + (.715 + .285 * e) * a + (.072 - .072 * e) * o, s = (.213 - .213 * e) * i + (.715 - .715 * e) * a + (.072 + .928 * e) * o;
		[i, a, o] = [
			t,
			n,
			s
		].map((e) => Math.min(1, Math.max(0, e)));
	}
	if (r.curves) {
		let [e, t, n] = ie(r.curves);
		[i, a, o] = [
			h(e, i),
			h(t, a),
			h(n, o)
		];
	}
	return [
		i,
		a,
		o
	];
}
var m = ([e, t, n]) => Array.from({ length: 33 }, (r, i) => +(e + (n - e) * (i / 32) ** t).toFixed(4)), re = /* @__PURE__ */ new WeakMap();
function ie(e) {
	let t = re.get(e);
	return t || re.set(e, t = [
		m(e[0]),
		m(e[1]),
		m(e[2])
	]), t;
}
function h(e, t) {
	let n = e.length - 1, r = Math.min(n - 1, Math.floor(t * n));
	return e[r] + (t * n - r) * (e[r + 1] - e[r]);
}
function ae(e, t, n) {
	return te(u(ne(d(e), n)), u(ne(d(t), n)));
}
var g = (e, t) => Math.round(e * 10 ** t) / 10 ** t + 0, _ = ([e, t, n]) => [
	g(Math.min(1, Math.max(0, e)), 4),
	g(Math.max(0, t), 4),
	g((n % 360 + 360) % 360, 2)
];
function v(e, t, n = "neutre") {
	let r = f(e), i = Infinity;
	for (let e of t) {
		let t = f(e);
		i = Math.min(i, te(r, t), ae(r, t, n));
	}
	return i;
}
function y(e, t, n, r = "neutre") {
	let i = (e) => v(e, t, r) >= n, a = _(e);
	if (i(a)) return {
		couleur: a,
		ajuste: !1
	};
	let o = t.reduce((e, t) => e + t[0], 0) / Math.max(1, t.length);
	for (let e of o >= .6 ? [0, 1] : [1, 0]) {
		let t = a[0];
		for (let n = 1; n <= 48; n++) {
			let r = a[0] + (e - a[0]) * n / 48;
			if (i(_([
				r,
				a[1],
				a[2]
			]))) {
				let e = t, n = r;
				for (let t = 0; t < 18; t++) {
					let t = (e + n) / 2;
					i(_([
						t,
						a[1],
						a[2]
					])) ? n = t : e = t;
				}
				return {
					couleur: _([
						n,
						a[1],
						a[2]
					]),
					ajuste: !0
				};
			}
			t = r;
		}
	}
	let s = [
		0,
		0,
		0
	], c = [
		1,
		0,
		0
	];
	return {
		couleur: v(s, t, r) >= v(c, t, r) ? s : c,
		ajuste: !0
	};
}
function b(e, t, n) {
	let r = (e) => [
		e[0],
		e[1] * Math.cos(e[2] * Math.PI / 180),
		e[1] * Math.sin(e[2] * Math.PI / 180)
	], [i, a, o] = r(e), [s, c, l] = r(t), u = i + (s - i) * n, d = a + (c - a) * n, f = o + (l - o) * n, p = Math.atan2(f, d) * 180 / Math.PI;
	return p < 0 && (p += 360), [
		u,
		Math.hypot(d, f),
		p
	];
}
// src/presse/variations.ts
var oe = [
	"palette",
	"typo",
	"forme",
	"mouvement",
	"look"
], se = {
	palette: "Palette",
	typo: "Typographie",
	forme: "Forme",
	mouvement: "Mouvement",
	look: "Look"
}, x = [
	"analogue",
	"complementaire",
	"scindee",
	"triade",
	"tetrade",
	"monochrome"
], ce = {
	analogue: "Analogue",
	complementaire: "Complémentaire",
	scindee: "Complémentaire scindée",
	triade: "Triade",
	tetrade: "Tétrade",
	monochrome: "Monochrome"
}, le = {
	analogue: [
		0,
		32,
		-32
	],
	complementaire: [
		0,
		180,
		20
	],
	scindee: [
		0,
		150,
		210
	],
	triade: [
		0,
		120,
		240
	],
	tetrade: [
		0,
		90,
		180
	],
	monochrome: [
		0,
		0,
		0
	]
}, S = {
	archivo: {
		nom: "Archivo",
		pile: "\"Archivo Variable\", Arial, sans-serif",
		graisses: [100, 900],
		largeur: !0,
		titre: !0,
		texte: !0
	},
	bodoni: {
		nom: "Bodoni Moda",
		pile: "\"Bodoni Moda Variable\", \"Bodoni 72\", Georgia, serif",
		graisses: [400, 900],
		largeur: !1,
		titre: !0,
		texte: !1
	},
	cormorant: {
		nom: "Cormorant Garamond",
		pile: "\"Cormorant Garamond\", Garamond, Georgia, serif",
		graisses: [400, 700],
		largeur: !1,
		titre: !0,
		texte: !0
	},
	plex: {
		nom: "IBM Plex Mono",
		pile: "\"IBM Plex Mono\", ui-monospace, monospace",
		graisses: [400, 600],
		largeur: !1,
		titre: !0,
		texte: !0
	}
}, C = Object.keys(S), w = [
	1.125,
	1.2,
	1.25,
	1.333,
	1.414,
	1.5,
	1.618
], T = {
	out: t.out,
	inOut: t.inOut,
	ressort: "",
	net: "cubic-bezier(0.2, 0, 0, 1)"
}, ue = {
	out: "Sortie douce",
	inOut: "Aller-retour",
	ressort: "Ressort",
	net: "Net"
}, E = [
	"sobre",
	"normal",
	"expressif"
], D = r.filter((e) => e !== "aucune"), O = i, k = Object.keys(e), A = [
	"loupe",
	"rvb",
	"trame",
	"bloom",
	"grain",
	"courbure"
], j = 4.5, de = 3;
function M(e) {
	let t = e >>> 0;
	return () => {
		t = t + 1831565813 >>> 0;
		let e = t;
		return e = Math.imul(e ^ e >>> 15, e | 1), e ^= e + Math.imul(e ^ e >>> 7, e | 61), ((e ^ e >>> 14) >>> 0) / 4294967296;
	};
}
function N(e) {
	let t = 2166136261;
	for (let n = 0; n < e.length; n++) t = Math.imul(t ^ e.charCodeAt(n), 16777619);
	return t >>> 0;
}
var P = (e, t) => M(N(`${e >>> 0}:${t}`)), F = (e, t, n) => t + (n - t) * e(), I = (e, t) => t[Math.floor(e() * t.length) % t.length], L = (e, t) => {
	let n = t.reduce((e, [, t]) => e + t, 0), r = e() * n;
	for (let [e, n] of t) if ((r -= n) < 0) return e;
	return t[t.length - 1][0];
}, R = (e, t = 3) => Math.round(e * 10 ** t) / 10 ** t + 0, z = (e, t, n) => Math.min(n, Math.max(t, e)), B = (e) => (e % 360 + 360) % 360;
function fe(e, t) {
	let n = t.sombre ?? e() < .3, r = t.harmonie ?? I(e, x), i = R(B(t.teinte ?? e() * 360), 2), a = t.accents ?? L(e, [
		[1, 2],
		[2, 3],
		[3, 2]
	]), o = le[r], s = B(i + (e() < .5 ? 0 : 180) + F(e, -12, 12)), c = n ? [
		F(e, .14, .23),
		F(e, .006, .035),
		s
	] : [
		F(e, .935, .985),
		F(e, .004, .03),
		s
	], l = n ? [
		F(e, .9, .97),
		F(e, .005, .03),
		i
	] : [
		F(e, .14, .3),
		F(e, .01, .05),
		i
	], u = [];
	for (let t = 0; t < a; t++) {
		let a = B(i + o[t] + F(e, -8, 8));
		r === "monochrome" ? u.push(n ? [
			F(e, .62, .86),
			F(e, .06, .16),
			a
		] : [
			F(e, .38, .62),
			F(e, .06, .16),
			a
		]) : u.push(n ? [
			F(e, .66, .82),
			F(e, .09, .19),
			a
		] : [
			F(e, .45, .62),
			F(e, .1, .21),
			a
		]);
	}
	let d = F(e, .02, .045), f = d + F(e, .025, .05), p = n ? 1 : -1;
	return {
		harmonie: r,
		sombre: n,
		teinte: i,
		brut: {
			harmonie: r,
			sombre: n,
			teinte: i,
			papier: c,
			encre: l,
			accents: u,
			surfaces: [[
				c[0] + p * d,
				c[1] + .006,
				c[2]
			], [
				c[0] + p * f,
				c[1] + .012,
				c[2]
			]]
		}
	};
}
function V(e, t = "neutre", n = j) {
	let r = _(e.papier), i = e.surfaces.map(_), a = [r, ...i], o = [], s = y(e.encre, a, Math.max(n, j), t);
	s.ajuste && o.push("encre");
	let c = e.accents.slice(0, 3).map((e, r) => {
		let i = y(e, a, r === 0 ? Math.max(n, j) : 3, t);
		return i.ajuste && o.push(`accent ${r + 1}`), i.couleur;
	});
	return c.length || c.push(y([
		.5,
		.15,
		e.teinte
	], a, n, t).couleur), {
		palette: {
			harmonie: e.harmonie,
			sombre: e.sombre,
			teinte: R(B(e.teinte), 2),
			papier: r,
			encre: s.couleur,
			accents: c,
			surfaces: i
		},
		retouches: o
	};
}
function pe(e, t) {
	let n = L(e, (t.titres?.length ? t.titres : C.filter((e) => S[e].titre)).map((e) => [e, e === "plex" ? 1 : 3])), r = (t.textes?.length ? t.textes : C.filter((e) => S[e].texte)).filter((e) => S[e].texte), i = L(e, (r.length ? r : ["archivo"]).map((e) => [e, e === "archivo" ? 3 : e === n ? 2 : 1])), [a, o] = S[n].graisses, s = Math.round(F(e, Math.max(a, n === "archivo" ? 500 : a), o) / 50) * 50, c = i === "cormorant" ? 500 : i === "archivo" ? I(e, [
		350,
		400,
		400,
		450
	]) : 400, l = n === "plex" ? e() < .6 : n === "archivo" ? e() < .28 : e() < .06;
	return {
		titre: n,
		texte: i,
		rapport: I(e, w),
		base: Math.round(F(e, 15, 19.99)),
		graisseTitre: s,
		graisseTexte: c,
		largeur: n === "archivo" ? Math.round(F(e, 62, 125)) : 100,
		interlignage: R(F(e, 1.4, 1.7), 2),
		interlignageTitre: R(l ? F(e, .88, 1.02) : F(e, .92, 1.12), 2),
		approche: R(l ? F(e, -.01, .03) : F(e, -.045, .005), 3),
		capitales: l
	};
}
function me(e) {
	return {
		espace: Math.round(F(e, 4, 10.99)),
		rayon: L(e, [
			[0, 3],
			[2, 2],
			[4, 2],
			[8, 2],
			[12, 2],
			[18, 1],
			[28, 1]
		]),
		filet: L(e, [
			[1, 4],
			[2, 2],
			[0, 1]
		]),
		ombre: R(L(e, [
			[0, 4],
			[.3, 2],
			[.6, 2],
			[1, 1]
		]), 2)
	};
}
function he(e) {
	return {
		echelle: R(F(e, .7, 1.5), 2),
		courbe: L(e, [
			["out", 4],
			["inOut", 2],
			["ressort", 2],
			["net", 2]
		]),
		transitionPage: I(e, D),
		transitionDiapo: I(e, O),
		intensite: L(e, [
			["sobre", 2],
			["normal", 3],
			["expressif", 2]
		])
	};
}
function H(t, n) {
	let r = I(t, n.looks?.length ? n.looks.filter((t) => e[t]) : k), i = e[r] ?? e.neutre, a = ["loupe", ...A.filter((e) => e !== "loupe" && t() < (e === "bloom" || e === "grain" ? .55 : .22))];
	return {
		nom: r,
		grain: R(z(i.grain + F(t, -.02, .025), 0, .12), 3),
		vignette: R(z(i.vignette + F(t, -.1, .1), 0, .6), 2),
		effets: a
	};
}
var ge = [
	"Atlas",
	"Gazette",
	"Rotative",
	"Galerie",
	"Carnet",
	"Revue",
	"Affiche",
	"Manifeste",
	"Herbier",
	"Archive",
	"Fanzine",
	"Chronique"
], _e = [
	"brûlé",
	"salé",
	"nocturne",
	"poudré",
	"minéral",
	"solaire",
	"givré",
	"fauve",
	"lunaire",
	"marin",
	"boréal",
	"cuivré"
], U = (e) => {
	let t = M(N(`nom:${e >>> 0}`));
	return `${I(t, ge)} ${I(t, _e)}`;
};
function ve(e, t = {}, n = {}) {
	e >>>= 0;
	let r = t.contraste ?? 4.5, i = n.look ? W(n.look) : H(P(e, "look"), t), a;
	if (n.palette) {
		if (a = W(n.palette), !n.look) {
			let n = P(e, "look-repli");
			for (let e = 0; e < 12 && !G(a, i.nom, r); e++) i = H(n, t);
			G(a, i.nom, r) || (i = {
				...i,
				nom: "neutre"
			});
		}
	} else a = V(fe(P(e, "palette"), t).brut, i.nom, r).palette;
	return {
		v: 1,
		nom: U(e),
		graine: e,
		palette: a,
		typo: n.typo ? W(n.typo) : pe(P(e, "typo"), t),
		forme: n.forme ? W(n.forme) : me(P(e, "forme")),
		mouvement: n.mouvement ? W(n.mouvement) : he(P(e, "mouvement")),
		look: i
	};
}
var W = (e) => structuredClone(e), ye = (e, t) => Object.fromEntries([...t].map((t) => [t, W(e[t])]));
function G(e, t, n = j) {
	let r = [e.papier, ...e.surfaces];
	return v(e.encre, r, t) >= Math.max(n, 4.5) && e.accents.every((e, i) => v(e, r, t) >= (i === 0 ? Math.max(n, 4.5) : 3));
}
function be(e, t, n = .3, r = []) {
	let i = z(n, 0, 1), a = new Set(r), o = W(e);
	o.graine = N(`${e.graine}:mut:${t >>> 0}:${i}`), o.nom = U(o.graine);
	let s = (e, t, n, r, a, o = 3) => R(z(t + (e() * 2 - 1) * n * i, r, a), o), c = (e) => e() < i * .6;
	if (!a.has("look")) {
		let e = P(o.graine, "look");
		if (c(e) && (o.look.nom = I(e, k)), o.look.grain = s(e, o.look.grain, .05, 0, .12), o.look.vignette = s(e, o.look.vignette, .3, 0, .6, 2), c(e)) {
			let t = I(e, A.filter((e) => e !== "loupe"));
			o.look.effets = o.look.effets.includes(t) ? o.look.effets.filter((e) => e !== t) : [...o.look.effets, t];
		}
	}
	if (a.has("palette")) G(o.palette, o.look.nom) || (o.look.nom = e.look.nom);
	else {
		let t = P(o.graine, "palette"), n = o.palette, r = (t() * 2 - 1) * 70 * i;
		n.teinte = R(B(n.teinte + r), 2);
		let a = (e, n = 1) => [
			e[0] + (t() * 2 - 1) * .08 * i * n,
			Math.max(0, e[1] * (1 + (t() * 2 - 1) * .5 * i)),
			B(e[2] + r + (t() * 2 - 1) * 15 * i)
		];
		n.papier = a(n.papier, .3), n.papier[0] = n.sombre ? z(n.papier[0], .12, .25) : z(n.papier[0], .92, .99), n.surfaces = n.surfaces.map((t) => {
			let r = t[0] - e.palette.papier[0];
			return [
				n.papier[0] + r,
				t[1],
				n.papier[2]
			];
		}), n.encre = a(n.encre, .5), n.accents = n.accents.map((e) => a(e)), c(t) && t() < .5 && (n.harmonie = I(t, x)), o.palette = V(n, o.look.nom).palette;
	}
	if (!a.has("typo")) {
		let e = P(o.graine, "typo"), t = o.typo;
		c(e) && (t.titre = I(e, C.filter((e) => S[e].titre))), c(e) && e() < .5 && (t.texte = I(e, C.filter((e) => S[e].texte)));
		let n = w.indexOf(t.rapport);
		t.rapport = w[z((n < 0 ? 2 : n) + Math.round((e() * 2 - 1) * 2 * i), 0, w.length - 1)], t.base = Math.round(s(e, t.base, 2.5, 14, 21, 0));
		let [r, a] = S[t.titre].graisses;
		t.graisseTitre = Math.round(z(t.graisseTitre + (e() * 2 - 1) * 300 * i, r, a) / 50) * 50, t.largeur = t.titre === "archivo" ? Math.round(s(e, t.largeur, 40, 62, 125, 0)) : 100, t.interlignage = s(e, t.interlignage, .2, 1.3, 1.8, 2), t.interlignageTitre = s(e, t.interlignageTitre, .12, .85, 1.2, 2), t.approche = s(e, t.approche, .03, -.05, .05, 3), c(e) && e() < .4 && (t.capitales = !t.capitales);
	}
	if (!a.has("forme")) {
		let e = P(o.graine, "forme"), t = o.forme;
		t.espace = Math.round(s(e, t.espace, 4, 3, 12, 0)), t.rayon = Math.round(s(e, t.rayon, 16, 0, 32, 0)), t.filet = Math.round(s(e, t.filet, 1.4, 0, 3, 0)), t.ombre = s(e, t.ombre, .6, 0, 1, 2);
	}
	if (!a.has("mouvement")) {
		let e = P(o.graine, "mouvement"), t = o.mouvement;
		t.echelle = s(e, t.echelle, .5, .6, 1.6, 2), c(e) && (t.courbe = I(e, Object.keys(T))), c(e) && (t.transitionPage = I(e, D)), c(e) && (t.transitionDiapo = I(e, O)), c(e) && e() < .5 && (t.intensite = I(e, E));
	}
	return o;
}
function xe(e, t, n, r = []) {
	let i = new Set(r), a = N(`${e.graine}x${t.graine}:${n >>> 0}`), o = M(a), s = W(e);
	s.graine = a, s.nom = U(a);
	for (let e of oe) !i.has(e) && o() < .5 && (s[e] = W(t[e]));
	if (!i.has("forme")) {
		let n = F(o, .3, .7);
		s.forme = {
			espace: Math.round(e.forme.espace + (t.forme.espace - e.forme.espace) * n),
			rayon: Math.round(e.forme.rayon + (t.forme.rayon - e.forme.rayon) * n),
			filet: Math.round(e.forme.filet + (t.forme.filet - e.forme.filet) * n),
			ombre: R(e.forme.ombre + (t.forme.ombre - e.forme.ombre) * n, 2)
		};
	}
	if (!i.has("palette") && o() < .34) {
		let [n, r] = o() < .5 ? [e.palette, t.palette] : [t.palette, e.palette];
		s.palette = {
			...W(n),
			accents: W(r.accents),
			harmonie: r.harmonie
		};
	}
	return i.has("palette") ? G(s.palette, s.look.nom) || (s.look.nom = e.look.nom) : s.palette = V(s.palette, s.look.nom).palette, s;
}
var K = "presse-systeme", Se = ve(1), q = (e, t, n = -Infinity, r = Infinity) => typeof e == "number" && Number.isFinite(e) ? z(e, n, r) : t, J = (e, t, n) => typeof e == "string" && t.includes(e) ? e : n, Y = (e, t) => Array.isArray(e) && e.length === 3 && e.every((e) => typeof e == "number" && Number.isFinite(e)) ? _(e) : t;
function Ce(e) {
	let t = typeof e == "string" ? JSON.parse(e) : e;
	if (!t || typeof t != "object") throw Error("Système illisible : un objet JSON est attendu.");
	if (t.format !== void 0 && t.format !== "presse-systeme") throw Error(`Ce n'est pas un système Presse (format « ${String(t.format)} »).`);
	if (t.v !== void 0 && t.v !== 1) throw Error(`Version de système inconnue : ${String(t.v)} (attendu : 1).`);
	let n = Se, i = t.palette ?? {}, a = t.typo ?? {}, o = t.forme ?? {}, s = t.mouvement ?? {}, c = t.look ?? {}, l = Array.isArray(i.accents) && i.accents.length ? i.accents.slice(0, 3).map((e, t) => Y(e, n.palette.accents[t] ?? n.palette.accents[0])) : n.palette.accents.map((e) => [...e]), u = Array.isArray(i.surfaces) ? i.surfaces : [], d = J(a.titre, C, n.typo.titre), f = J(a.texte, C.filter((e) => S[e].texte), n.typo.texte), p = q(t.graine, n.graine, 0, 4294967295) >>> 0;
	return {
		v: 1,
		nom: typeof t.nom == "string" && t.nom.trim() ? t.nom.trim().slice(0, 60) : U(p),
		graine: p,
		palette: {
			harmonie: J(i.harmonie, x, n.palette.harmonie),
			sombre: typeof i.sombre == "boolean" ? i.sombre : n.palette.sombre,
			teinte: R(B(q(i.teinte, n.palette.teinte)), 2),
			papier: Y(i.papier, n.palette.papier),
			encre: Y(i.encre, n.palette.encre),
			accents: l,
			surfaces: [Y(u[0], n.palette.surfaces[0]), Y(u[1], n.palette.surfaces[1])]
		},
		typo: {
			titre: d,
			texte: f,
			rapport: q(a.rapport, n.typo.rapport, 1, 2),
			base: q(a.base, n.typo.base, 10, 28),
			graisseTitre: q(a.graisseTitre, n.typo.graisseTitre, 100, 900),
			graisseTexte: q(a.graisseTexte, n.typo.graisseTexte, 100, 900),
			largeur: q(a.largeur, n.typo.largeur, 62, 125),
			interlignage: q(a.interlignage, n.typo.interlignage, 1, 2.2),
			interlignageTitre: q(a.interlignageTitre, n.typo.interlignageTitre, .7, 1.6),
			approche: q(a.approche, n.typo.approche, -.1, .2),
			capitales: typeof a.capitales == "boolean" ? a.capitales : n.typo.capitales
		},
		forme: {
			espace: q(o.espace, n.forme.espace, 2, 16),
			rayon: q(o.rayon, n.forme.rayon, 0, 48),
			filet: q(o.filet, n.forme.filet, 0, 4),
			ombre: q(o.ombre, n.forme.ombre, 0, 1)
		},
		mouvement: {
			echelle: q(s.echelle, n.mouvement.echelle, .3, 3),
			courbe: J(s.courbe, Object.keys(T), n.mouvement.courbe),
			transitionPage: J(s.transitionPage, r, n.mouvement.transitionPage),
			transitionDiapo: J(s.transitionDiapo, O, n.mouvement.transitionDiapo),
			intensite: J(s.intensite, E, n.mouvement.intensite)
		},
		look: {
			nom: J(c.nom, k, n.look.nom),
			grain: q(c.grain, n.look.grain, 0, .3),
			vignette: q(c.vignette, n.look.vignette, 0, 1),
			effets: Array.isArray(c.effets) ? [...new Set(c.effets.filter((e) => typeof e == "string" && A.includes(e)))] : [...n.look.effets]
		}
	};
}
var we = (e, t = 2) => JSON.stringify({
	format: K,
	...e
}, null, t);
function Te(e) {
	let t = new TextEncoder().encode(e), n = "";
	for (let e of t) n += String.fromCharCode(e);
	return btoa(n).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function Ee(e) {
	let t = atob(e.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((e.length + 3) % 4));
	return new TextDecoder().decode(Uint8Array.from(t, (e) => e.charCodeAt(0)));
}
var De = (e) => Te(JSON.stringify({
	format: K,
	...e
}));
function Oe(e) {
	let t = e.trim();
	return Ce(t.startsWith("{") ? t : Ee(t));
}
function X(e) {
	let t = e.palette, n = [t.papier, ...t.surfaces], r = e.look.nom, i = y(b(t.encre, t.papier, .28), n, j, r).couleur, a = t.accents.map((e) => y(e, n, j, r).couleur), o = b(t.encre, t.papier, .82);
	return {
		papier: t.papier,
		encre: t.encre,
		encreDouce: i,
		accents: t.accents,
		accentsTexte: a,
		surfaces: t.surfaces,
		filet: o
	};
}
var Z = (e) => `${+e.toFixed(2)}px`, ke = (e) => e === "ressort" ? t.spring : T[e];
function Ae(e) {
	let t = X(e), r = e.typo, i = {
		"--presse-papier": f(t.papier),
		"--presse-encre": f(t.encre),
		"--presse-encre-douce": f(t.encreDouce),
		"--presse-surface-1": f(t.surfaces[0]),
		"--presse-surface-2": f(t.surfaces[1]),
		"--presse-filet": f(t.filet)
	};
	for (let e = 0; e < 3; e++) {
		let n = t.accents[e] ?? t.accents[0], r = t.accentsTexte[e] ?? t.accentsTexte[0];
		i[`--presse-accent-${e + 1}`] = f(n), i[`--presse-accent-${e + 1}-texte`] = f(r);
	}
	i["--presse-f-titre"] = S[r.titre].pile, i["--presse-f-texte"] = S[r.texte].pile, i["--presse-f-mono"] = S.plex.pile, i["--presse-graisse-titre"] = String(r.graisseTitre), i["--presse-graisse-texte"] = String(r.graisseTexte), i["--presse-largeur-titre"] = String(r.titre === "archivo" ? r.largeur : 100), i["--presse-casse-titre"] = r.capitales ? "uppercase" : "none", i["--presse-approche"] = `${r.approche}em`, i["--presse-interlignage"] = String(r.interlignage), i["--presse-interlignage-titre"] = String(r.interlignageTitre);
	for (let e = 0; e <= 6; e++) i[`--presse-t-${e}`] = Z(r.base * r.rapport ** (e - 1));
	let a = e.forme;
	for (let e = 1; e <= 6; e++) i[`--presse-espace-${e}`] = Z(a.espace * [
		1,
		2,
		3,
		4,
		6,
		10
	][e - 1]);
	i["--presse-rayon"] = Z(a.rayon), i["--presse-rayon-petit"] = Z(Math.round(a.rayon / 2)), i["--presse-filet-epaisseur"] = Z(a.filet);
	let o = +(.06 + .22 * a.ombre).toFixed(3);
	i["--presse-ombre"] = a.ombre <= 0 ? "none" : `0 ${Z(2 + 10 * a.ombre)} ${Z(6 + 30 * a.ombre)} rgb(0 0 0 / ${e.palette.sombre ? Math.min(.6, o * 2) : o})`;
	let s = e.mouvement;
	for (let [e, t] of Object.entries(n)) i[`--dur-${e}`] = `${Math.round(t * s.echelle)}ms`;
	return i["--presse-courbe"] = ke(s.courbe), i;
}
var je = {
	kit: {
		"--paper": "--presse-papier",
		"--ink": "--presse-encre",
		"--ink-soft": "--presse-encre-douce",
		"--spot": "--presse-accent-1-texte",
		"--rule": "--presse-filet",
		"--ps-radius": "--presse-rayon",
		"--ps-f-display": "--presse-f-titre",
		"--ps-f-text": "--presse-f-texte",
		"--ps-f-mono": "--presse-f-mono",
		"--ps-display-wght": "--presse-graisse-titre",
		"--ps-display-wdth": "--presse-largeur-titre",
		"--ps-display-track": "--presse-approche",
		"--ps-display-case": "--presse-casse-titre"
	},
	boutique: {
		"--papier": "--presse-papier",
		"--gris": "--presse-surface-1",
		"--gris-froid": "--presse-surface-2",
		"--gris-chaud": "--presse-surface-2",
		"--encre": "--presse-encre",
		"--encre-douce": "--presse-encre-douce",
		"--blanc": "--presse-papier",
		"--rouge": "--presse-accent-1",
		"--rouge-texte": "--presse-accent-1-texte",
		"--rouge-vif": "--presse-accent-1",
		"--pervenche": "--presse-accent-2-texte",
		"--rouille": "--presse-accent-3-texte",
		"--f-titre": "--presse-f-titre",
		"--f-texte": "--presse-f-texte",
		"--f-mono": "--presse-f-mono"
	}
};
function Me(e, t = {}) {
	let n = t.racine ?? ":root", r = t.commentaires ?? !0, i = Ae(e), a = (e, t = "  ") => Object.entries(e).map(([e, n]) => `${t}${e}: ${n};`).join("\n"), o = [
		["Couleurs (contraste AA tenu, étalonnage compris)", (e) => /papier|encre|surface|filet$|accent/.test(e)],
		["Typographie", (e) => /-f-|graisse|largeur|casse|approche|interlignage|-t-/.test(e)],
		["Forme", (e) => /espace|rayon|filet-epaisseur|ombre/.test(e)],
		["Mouvement", (e) => /dur-|courbe/.test(e)]
	], s = r ? `/* Système « ${e.nom} » — Presse Variations, graine ${e.graine}. */\n` : "";
	s += `${n} {\n`;
	let c = /* @__PURE__ */ new Set();
	for (let [e, t] of o) {
		let n = Object.fromEntries(Object.entries(i).filter(([e]) => !c.has(e) && t(e)));
		Object.keys(n).length && (Object.keys(n).forEach((e) => c.add(e)), s += `${r ? `  /* ${e} */\n` : ""}${a(n)}\n`);
	}
	if (s += "}\n", t.alias !== !1) {
		let e = {};
		for (let t of Object.values(je)) for (let [n, r] of Object.entries(t)) e[n] = `var(${r})`;
		let t = n === ":root" ? ":root, :root *" : `${n}, ${n} *`;
		s += `${r ? "/* Les noms des pages Presse (kit de sections, boutique), branchés sur le système. */\n" : ""}${t} {\n${a(e)}\n}\n`;
	}
	return s;
}
function Q(e) {
	return e.titre === "bodoni" ? "didone" : e.titre === "cormorant" ? "garalde" : e.titre === "plex" || e.texte === "plex" || e.capitales && e.largeur < 90 ? "technique" : "grotesque";
}
function $(e) {
	let t = {
		"data-presse-look": e.look.nom,
		"data-presse-grain": String(e.look.grain),
		"data-presse-vignette": String(e.look.vignette),
		"data-presse-effects": e.look.effets.join(" "),
		"data-presse-transition": e.mouvement.transitionPage,
		"data-presse-motion": e.mouvement.intensite,
		"data-ps-type": Q(e.typo)
	};
	return e.palette.sombre && (t["data-ps-dark"] = ""), t;
}
function Ne(e) {
	return `<html lang="fr"\n      ${Object.entries($(e)).map(([e, t]) => t === "" ? e : `${e}="${t}"`).join("\n      ")}>\n\n<!-- Diaporama : sur chaque diapo -->\n<section data-diapo-slide data-transition="${e.mouvement.transitionDiapo}">`;
}
function Pe(e) {
	let t = X(e);
	return {
		palette: "libre",
		paper: f(t.papier),
		ink: f(t.encre),
		spot: f(t.accentsTexte[0]),
		type: Q(e.typo),
		look: e.look.nom,
		transition: e.mouvement.transitionPage,
		effects: e.look.effets.filter((e) => e !== "courbure"),
		motion: e.mouvement.intensite,
		radius: Math.round(e.forme.rayon)
	};
}
var Fe = (e) => `${e.nom} — ${ce[e.palette.harmonie].toLowerCase()}${e.palette.sombre ? ", sombre" : ""}, ${S[e.typo.titre].nom} et ${S[e.typo.texte].nom}, look ${e.look.nom}`, Ie = (e) => {
	let t = X(e);
	return {
		papier: p(t.papier),
		encre: p(t.encre),
		accents: t.accents.map(p),
		surfaces: t.surfaces.map(p)
	};
};
export { je as ALIAS, de as CONTRASTE_GRAND, j as CONTRASTE_TEXTE, T as COURBES, le as DECALAGES, Se as DEFAUT, A as EFFETS, oe as FAMILLES, K as FORMAT, x as HARMONIES, E as INTENSITES, k as LOOKS_IDS, ue as NOMS_COURBES, se as NOMS_FAMILLES, ce as NOMS_HARMONIES, S as POLICES, C as POLICES_IDS, w as RAPPORTS, O as TRANSITIONS_DIAPO, D as TRANSITIONS_PAGE, $ as attributs, Ne as attributsTexte, X as couleurs, ke as courbeCss, xe as croiserSystemes, Me as css, Oe as decoderSysteme, Ee as depuisBase64url, N as empreinte, De as encoderSysteme, ve as genererSysteme, Ce as lireSysteme, be as muterSysteme, U as nomDe, Ie as paletteOklch, G as paletteTient, M as prng, V as resoudrePalette, Fe as resume, we as serialiser, Q as typeKit, Ae as variables, ye as verrousDe, Te as versBase64url, Pe as versCreateur };
