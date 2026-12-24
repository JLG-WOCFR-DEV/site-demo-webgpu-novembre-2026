import { t as e } from "./look-BM5vF7ir.js";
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
		let [e, t, n] = function(e) {
			let t = re.get(e);
			return t || re.set(e, t = [
				m(e[0]),
				m(e[1]),
				m(e[2])
			]), t;
		}(r.curves);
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
function h(e, t) {
	let n = e.length - 1, r = Math.min(n - 1, Math.floor(t * n));
	return e[r] + (t * n - r) * (e[r + 1] - e[r]);
}
function ie(e, t, n) {
	return te(u(ne(d(e), n)), u(ne(d(t), n)));
}
var g = (e, t) => Math.round(e * 10 ** t) / 10 ** t + 0, _ = ([e, t, n]) => [
	g(Math.min(1, Math.max(0, e)), 4),
	g(Math.max(0, t), 4),
	g((n % 360 + 360) % 360, 2)
];
function v(e, t, n = "neutre") {
	let r = f(e), i = 1e400;
	for (let e of t) {
		let t = f(e);
		i = Math.min(i, te(r, t), ie(r, t, n));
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
function ae(e, t, n) {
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
}, b = [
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
}, x = {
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
}, S = Object.keys(x), C = [
	1.125,
	1.2,
	1.25,
	1.333,
	1.414,
	1.5,
	1.618
], w = {
	out: t.out,
	inOut: t.inOut,
	ressort: "",
	net: "cubic-bezier(0.2, 0, 0, 1)"
}, ue = {
	out: "Sortie douce",
	inOut: "Aller-retour",
	ressort: "Ressort",
	net: "Net"
}, T = [
	"sobre",
	"normal",
	"expressif"
], E = r.filter((e) => e !== "aucune"), D = i, O = Object.keys(e), k = [
	"loupe",
	"rvb",
	"trame",
	"bloom",
	"grain",
	"courbure"
], A = 4.5, de = 3;
function j(e) {
	let t = e >>> 0;
	return () => {
		t = t + 0x6d2b79f5 >>> 0;
		let e = t;
		return e = Math.imul(e ^ e >>> 15, e | 1), (((e ^= e + Math.imul(e ^ e >>> 7, e | 61)) ^ e >>> 14) >>> 0) / 4294967296;
	};
}
function M(e) {
	let t = 0x811c9dc5;
	for (let n = 0; n < e.length; n++) t = Math.imul(t ^ e.charCodeAt(n), 16777619);
	return t >>> 0;
}
var N = (e, t) => j(M(`${e >>> 0}:${t}`)), P = (e, t, n) => t + (n - t) * e(), F = (e, t) => t[Math.floor(e() * t.length) % t.length], I = (e, t) => {
	let n = t.reduce((e, [, t]) => e + t, 0), r = e() * n;
	for (let [e, n] of t) if ((r -= n) < 0) return e;
	return t[t.length - 1][0];
}, L = (e, t = 3) => Math.round(e * 10 ** t) / 10 ** t + 0, R = (e, t, n) => Math.min(n, Math.max(t, e)), z = (e) => (e % 360 + 360) % 360;
function et(e, t) {
	let n = t.sombre ?? e() < .3, r = t.harmonie ?? F(e, b), i = L(z(t.teinte ?? e() * 360), 2), a = t.accents ?? I(e, [
		[1, 2],
		[2, 3],
		[3, 2]
	]), o = le[r], s = z(i + (e() < .5 ? 0 : 180) + P(e, -12, 12)), c = n ? [
		P(e, .14, .23),
		P(e, .006, .035),
		s
	] : [
		P(e, .935, .985),
		P(e, .004, .03),
		s
	], l = n ? [
		P(e, .9, .97),
		P(e, .005, .03),
		i
	] : [
		P(e, .14, .3),
		P(e, .01, .05),
		i
	], u = [];
	for (let t = 0; t < a; t++) {
		let a = z(i + o[t] + P(e, -8, 8));
		r === "monochrome" ? u.push(n ? [
			P(e, .62, .86),
			P(e, .06, .16),
			a
		] : [
			P(e, .38, .62),
			P(e, .06, .16),
			a
		]) : u.push(n ? [
			P(e, .66, .82),
			P(e, .09, .19),
			a
		] : [
			P(e, .45, .62),
			P(e, .1, .21),
			a
		]);
	}
	let d = P(e, .02, .045), f = d + P(e, .025, .05), p = n ? 1 : -1;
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
function B(e, t = "neutre", n = A) {
	let r = _(e.papier), i = e.surfaces.map(_), a = [r, ...i], o = [], s = y(e.encre, a, Math.max(n, A), t);
	s.ajuste && o.push("encre");
	let c = e.accents.slice(0, 3).map((e, r) => {
		let i = y(e, a, r === 0 ? Math.max(n, A) : 3, t);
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
			teinte: L(z(e.teinte), 2),
			papier: r,
			encre: s.couleur,
			accents: c,
			surfaces: i
		},
		retouches: o
	};
}
function tt(e, t) {
	let n = I(e, (t.titres?.length ? t.titres : S.filter((e) => x[e].titre)).map((e) => [e, e === "plex" ? 1 : 3])), r = (t.textes?.length ? t.textes : S.filter((e) => x[e].texte)).filter((e) => x[e].texte), i = I(e, (r.length ? r : ["archivo"]).map((e) => [e, e === "archivo" ? 3 : e === n ? 2 : 1])), [a, o] = x[n].graisses, s = Math.round(P(e, Math.max(a, n === "archivo" ? 500 : a), o) / 50) * 50, c = i === "cormorant" ? 500 : i === "archivo" ? F(e, [
		350,
		400,
		400,
		450
	]) : 400, l = n === "plex" ? e() < .6 : n === "archivo" ? e() < .28 : e() < .06;
	return {
		titre: n,
		texte: i,
		rapport: F(e, C),
		base: Math.round(P(e, 15, 19.99)),
		graisseTitre: s,
		graisseTexte: c,
		largeur: n === "archivo" ? Math.round(P(e, 62, 125)) : 100,
		interlignage: L(P(e, 1.4, 1.7), 2),
		interlignageTitre: L(l ? P(e, .88, 1.02) : P(e, .92, 1.12), 2),
		approche: L(l ? P(e, -.01, .03) : P(e, -.045, .005), 3),
		capitales: l
	};
}
function nt(e) {
	return {
		espace: Math.round(P(e, 4, 10.99)),
		rayon: I(e, [
			[0, 3],
			[2, 2],
			[4, 2],
			[8, 2],
			[12, 2],
			[18, 1],
			[28, 1]
		]),
		filet: I(e, [
			[1, 4],
			[2, 2],
			[0, 1]
		]),
		ombre: L(I(e, [
			[0, 4],
			[.3, 2],
			[.6, 2],
			[1, 1]
		]), 2)
	};
}
function rt(e) {
	return {
		echelle: L(P(e, .7, 1.5), 2),
		courbe: I(e, [
			["out", 4],
			["inOut", 2],
			["ressort", 2],
			["net", 2]
		]),
		transitionPage: F(e, E),
		transitionDiapo: F(e, D),
		intensite: I(e, [
			["sobre", 2],
			["normal", 3],
			["expressif", 2]
		])
	};
}
function V(t, n) {
	let r = F(t, n.looks?.length ? n.looks.filter((t) => e[t]) : O), i = e[r] ?? e.neutre, a = ["loupe", ...k.filter((e) => e !== "loupe" && t() < (e === "bloom" || e === "grain" ? .55 : .22))];
	return {
		nom: r,
		grain: L(R(i.grain + P(t, -.02, .025), 0, .12), 3),
		vignette: L(R(i.vignette + P(t, -.1, .1), 0, .6), 2),
		effets: a
	};
}
var it = [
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
], at = [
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
], H = (e) => {
	let t = j(M(`nom:${e >>> 0}`));
	return `${F(t, it)} ${F(t, at)}`;
};
function ot(e, t = {}, n = {}) {
	e >>>= 0;
	let r = t.contraste ?? 4.5, i = n.look ? U(n.look) : V(N(e, "look"), t), a;
	if (n.palette) {
		if (a = U(n.palette), !n.look) {
			let n = N(e, "look-repli");
			for (let e = 0; e < 12 && !W(a, i.nom, r); e++) i = V(n, t);
			W(a, i.nom, r) || (i = {
				...i,
				nom: "neutre"
			});
		}
	} else a = B(et(N(e, "palette"), t).brut, i.nom, r).palette;
	return {
		v: 1,
		nom: H(e),
		graine: e,
		palette: a,
		typo: n.typo ? U(n.typo) : tt(N(e, "typo"), t),
		forme: n.forme ? U(n.forme) : nt(N(e, "forme")),
		mouvement: n.mouvement ? U(n.mouvement) : rt(N(e, "mouvement")),
		look: i
	};
}
var U = (e) => structuredClone(e), st = (e, t) => Object.fromEntries([...t].map((t) => [t, U(e[t])]));
function W(e, t, n = A) {
	let r = [e.papier, ...e.surfaces];
	return v(e.encre, r, t) >= Math.max(n, 4.5) && e.accents.every((e, i) => v(e, r, t) >= (i === 0 ? Math.max(n, 4.5) : 3));
}
function ct(e, t, n = .3, r = []) {
	let i = R(n, 0, 1), a = new Set(r), o = U(e);
	o.graine = M(`${e.graine}:mut:${t >>> 0}:${i}`), o.nom = H(o.graine);
	let s = (e, t, n, r, a, o = 3) => L(R(t + (e() * 2 - 1) * n * i, r, a), o), c = (e) => e() < i * .6;
	if (!a.has("look")) {
		let e = N(o.graine, "look");
		if (c(e) && (o.look.nom = F(e, O)), o.look.grain = s(e, o.look.grain, .05, 0, .12), o.look.vignette = s(e, o.look.vignette, .3, 0, .6, 2), c(e)) {
			let t = F(e, k.filter((e) => e !== "loupe"));
			o.look.effets = o.look.effets.includes(t) ? o.look.effets.filter((e) => e !== t) : [...o.look.effets, t];
		}
	}
	if (a.has("palette")) W(o.palette, o.look.nom) || (o.look.nom = e.look.nom);
	else {
		let t = N(o.graine, "palette"), n = o.palette, r = (t() * 2 - 1) * 70 * i;
		n.teinte = L(z(n.teinte + r), 2);
		let a = (e, n = 1) => [
			e[0] + (t() * 2 - 1) * .08 * i * n,
			Math.max(0, e[1] * (1 + (t() * 2 - 1) * .5 * i)),
			z(e[2] + r + (t() * 2 - 1) * 15 * i)
		];
		n.papier = a(n.papier, .3), n.papier[0] = n.sombre ? R(n.papier[0], .12, .25) : R(n.papier[0], .92, .99), n.surfaces = n.surfaces.map((t) => {
			let r = t[0] - e.palette.papier[0];
			return [
				n.papier[0] + r,
				t[1],
				n.papier[2]
			];
		}), n.encre = a(n.encre, .5), n.accents = n.accents.map((e) => a(e)), c(t) && t() < .5 && (n.harmonie = F(t, b)), o.palette = B(n, o.look.nom).palette;
	}
	if (!a.has("typo")) {
		let e = N(o.graine, "typo"), t = o.typo;
		c(e) && (t.titre = F(e, S.filter((e) => x[e].titre))), c(e) && e() < .5 && (t.texte = F(e, S.filter((e) => x[e].texte)));
		let n = C.indexOf(t.rapport);
		t.rapport = C[R((n < 0 ? 2 : n) + Math.round((e() * 2 - 1) * 2 * i), 0, C.length - 1)], t.base = Math.round(s(e, t.base, 2.5, 14, 21, 0));
		let [r, a] = x[t.titre].graisses;
		t.graisseTitre = Math.round(R(t.graisseTitre + (e() * 2 - 1) * 300 * i, r, a) / 50) * 50, t.largeur = t.titre === "archivo" ? Math.round(s(e, t.largeur, 40, 62, 125, 0)) : 100, t.interlignage = s(e, t.interlignage, .2, 1.3, 1.8, 2), t.interlignageTitre = s(e, t.interlignageTitre, .12, .85, 1.2, 2), t.approche = s(e, t.approche, .03, -.05, .05, 3), c(e) && e() < .4 && (t.capitales = !t.capitales);
	}
	if (!a.has("forme")) {
		let e = N(o.graine, "forme"), t = o.forme;
		t.espace = Math.round(s(e, t.espace, 4, 3, 12, 0)), t.rayon = Math.round(s(e, t.rayon, 16, 0, 32, 0)), t.filet = Math.round(s(e, t.filet, 1.4, 0, 3, 0)), t.ombre = s(e, t.ombre, .6, 0, 1, 2);
	}
	if (!a.has("mouvement")) {
		let e = N(o.graine, "mouvement"), t = o.mouvement;
		t.echelle = s(e, t.echelle, .5, .6, 1.6, 2), c(e) && (t.courbe = F(e, Object.keys(w))), c(e) && (t.transitionPage = F(e, E)), c(e) && (t.transitionDiapo = F(e, D)), c(e) && e() < .5 && (t.intensite = F(e, T));
	}
	return o;
}
function lt(e, t, n, r = []) {
	let i = new Set(r), a = M(`${e.graine}x${t.graine}:${n >>> 0}`), o = j(a), s = U(e);
	s.graine = a, s.nom = H(a);
	for (let e of oe) !i.has(e) && o() < .5 && (s[e] = U(t[e]));
	if (!i.has("forme")) {
		let n = P(o, .3, .7);
		s.forme = {
			espace: Math.round(e.forme.espace + (t.forme.espace - e.forme.espace) * n),
			rayon: Math.round(e.forme.rayon + (t.forme.rayon - e.forme.rayon) * n),
			filet: Math.round(e.forme.filet + (t.forme.filet - e.forme.filet) * n),
			ombre: L(e.forme.ombre + (t.forme.ombre - e.forme.ombre) * n, 2)
		};
	}
	if (!i.has("palette") && o() < .34) {
		let [n, r] = o() < .5 ? [e.palette, t.palette] : [t.palette, e.palette];
		s.palette = {
			...U(n),
			accents: U(r.accents),
			harmonie: r.harmonie
		};
	}
	return i.has("palette") ? W(s.palette, s.look.nom) || (s.look.nom = e.look.nom) : s.palette = B(s.palette, s.look.nom).palette, s;
}
var G = "presse-systeme", ut = ot(1), K = (e, t, n = -1e400, r = 1e400) => typeof e == "number" && Number.isFinite(e) ? R(e, n, r) : t, q = (e, t, n) => typeof e == "string" && t.includes(e) ? e : n, J = (e, t) => Array.isArray(e) && e.length === 3 && e.every((e) => typeof e == "number" && Number.isFinite(e)) ? _(e) : t;
function dt(e) {
	let t = typeof e == "string" ? JSON.parse(e) : e;
	if (!t || typeof t != "object") throw Error("Système illisible : un objet JSON est attendu.");
	if (t.format !== void 0 && t.format !== "presse-systeme") throw Error(`Ce n'est pas un système Presse (format « ${String(t.format)} »).`);
	if (t.v !== void 0 && t.v !== 1) throw Error(`Version de système inconnue : ${String(t.v)} (attendu : 1).`);
	let n = ut, i = t.palette ?? {}, a = t.typo ?? {}, o = t.forme ?? {}, s = t.mouvement ?? {}, c = t.look ?? {}, l = Array.isArray(i.accents) && i.accents.length ? i.accents.slice(0, 3).map((e, t) => J(e, n.palette.accents[t] ?? n.palette.accents[0])) : n.palette.accents.map((e) => [...e]), u = Array.isArray(i.surfaces) ? i.surfaces : [], d = q(a.titre, S, n.typo.titre), f = q(a.texte, S.filter((e) => x[e].texte), n.typo.texte), p = K(t.graine, n.graine, 0, 0xffffffff) >>> 0;
	return {
		v: 1,
		nom: typeof t.nom == "string" && t.nom.trim() ? t.nom.trim().slice(0, 60) : H(p),
		graine: p,
		palette: {
			harmonie: q(i.harmonie, b, n.palette.harmonie),
			sombre: typeof i.sombre == "boolean" ? i.sombre : n.palette.sombre,
			teinte: L(z(K(i.teinte, n.palette.teinte)), 2),
			papier: J(i.papier, n.palette.papier),
			encre: J(i.encre, n.palette.encre),
			accents: l,
			surfaces: [J(u[0], n.palette.surfaces[0]), J(u[1], n.palette.surfaces[1])]
		},
		typo: {
			titre: d,
			texte: f,
			rapport: K(a.rapport, n.typo.rapport, 1, 2),
			base: K(a.base, n.typo.base, 10, 28),
			graisseTitre: K(a.graisseTitre, n.typo.graisseTitre, 100, 900),
			graisseTexte: K(a.graisseTexte, n.typo.graisseTexte, 100, 900),
			largeur: K(a.largeur, n.typo.largeur, 62, 125),
			interlignage: K(a.interlignage, n.typo.interlignage, 1, 2.2),
			interlignageTitre: K(a.interlignageTitre, n.typo.interlignageTitre, .7, 1.6),
			approche: K(a.approche, n.typo.approche, -.1, .2),
			capitales: typeof a.capitales == "boolean" ? a.capitales : n.typo.capitales
		},
		forme: {
			espace: K(o.espace, n.forme.espace, 2, 16),
			rayon: K(o.rayon, n.forme.rayon, 0, 48),
			filet: K(o.filet, n.forme.filet, 0, 4),
			ombre: K(o.ombre, n.forme.ombre, 0, 1)
		},
		mouvement: {
			echelle: K(s.echelle, n.mouvement.echelle, .3, 3),
			courbe: q(s.courbe, Object.keys(w), n.mouvement.courbe),
			transitionPage: q(s.transitionPage, r, n.mouvement.transitionPage),
			transitionDiapo: q(s.transitionDiapo, D, n.mouvement.transitionDiapo),
			intensite: q(s.intensite, T, n.mouvement.intensite)
		},
		look: {
			nom: q(c.nom, O, n.look.nom),
			grain: K(c.grain, n.look.grain, 0, .3),
			vignette: K(c.vignette, n.look.vignette, 0, 1),
			effets: Array.isArray(c.effets) ? [...new Set(c.effets.filter((e) => typeof e == "string" && k.includes(e)))] : [...n.look.effets]
		}
	};
}
var en = (e, t = 2) => JSON.stringify({
	format: G,
	...e
}, null, t);
function tn(e) {
	let t = new TextEncoder().encode(e), n = "";
	for (let e of t) n += String.fromCharCode(e);
	return btoa(n).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function nn(e) {
	let t = atob(e.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((e.length + 3) % 4));
	return new TextDecoder().decode(Uint8Array.from(t, (e) => e.charCodeAt(0)));
}
var rn = (e) => tn(JSON.stringify({
	format: G,
	...e
}));
function an(e) {
	let t = e.trim();
	return dt(t.startsWith("{") ? t : nn(t));
}
function Y(e) {
	let t = e.palette, n = [t.papier, ...t.surfaces], r = e.look.nom, i = y(ae(t.encre, t.papier, .28), n, A, r).couleur, a = t.accents.map((e) => y(e, n, A, r).couleur), o = ae(t.encre, t.papier, .82);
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
var X = (e) => `${+e.toFixed(2)}px`, Z = (e) => e === "ressort" ? t.spring : w[e];
function on(e) {
	let t = Y(e), r = e.typo, i = {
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
	i["--presse-f-titre"] = x[r.titre].pile, i["--presse-f-texte"] = x[r.texte].pile, i["--presse-f-mono"] = x.plex.pile, i["--presse-graisse-titre"] = String(r.graisseTitre), i["--presse-graisse-texte"] = String(r.graisseTexte), i["--presse-largeur-titre"] = String(r.titre === "archivo" ? r.largeur : 100), i["--presse-casse-titre"] = r.capitales ? "uppercase" : "none", i["--presse-approche"] = `${r.approche}em`, i["--presse-interlignage"] = String(r.interlignage), i["--presse-interlignage-titre"] = String(r.interlignageTitre);
	for (let e = 0; e <= 6; e++) i[`--presse-t-${e}`] = X(r.base * r.rapport ** (e - 1));
	let a = e.forme;
	for (let e = 1; e <= 6; e++) i[`--presse-espace-${e}`] = X(a.espace * [
		1,
		2,
		3,
		4,
		6,
		10
	][e - 1]);
	i["--presse-rayon"] = X(a.rayon), i["--presse-rayon-petit"] = X(Math.round(a.rayon / 2)), i["--presse-filet-epaisseur"] = X(a.filet);
	let o = +(.06 + .22 * a.ombre).toFixed(3);
	i["--presse-ombre"] = a.ombre <= 0 ? "none" : `0 ${X(2 + 10 * a.ombre)} ${X(6 + 30 * a.ombre)} rgb(0 0 0 / ${e.palette.sombre ? Math.min(.6, o * 2) : o})`;
	let s = e.mouvement;
	for (let [e, t] of Object.entries(n)) i[`--dur-${e}`] = `${Math.round(t * s.echelle)}ms`;
	return i["--presse-courbe"] = Z(s.courbe), i;
}
var sn = {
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
function cn(e, t = {}) {
	let n = t.racine ?? ":root", r = t.commentaires ?? !0, i = on(e), a = (e, t = "  ") => Object.entries(e).map(([e, n]) => `${t}${e}: ${n};`).join("\n"), o = [
		["Couleurs (contraste AA tenu, étalonnage compris)", (e) => /papier|encre|surface|filet$|accent/.test(e)],
		["Typographie", (e) => /-f-|graisse|largeur|casse|approche|interlignage|-t-/.test(e)],
		["Forme", (e) => /espace|rayon|filet-epaisseur|ombre/.test(e)],
		["Mouvement", (e) => /dur-|courbe/.test(e)]
	], s = r ? `/* Système « ${e.nom} » — Presse Variations, graine ${e.graine}. */
` : "";
	s += `${n} {
`;
	let c = /* @__PURE__ */ new Set();
	for (let [e, t] of o) {
		let n = Object.fromEntries(Object.entries(i).filter(([e]) => !c.has(e) && t(e)));
		Object.keys(n).length && (Object.keys(n).forEach((e) => c.add(e)), s += `${r ? `  /* ${e} */
` : ""}${a(n)}
`);
	}
	if (s += "}\n", t.alias !== !1) {
		let e = {};
		for (let t of Object.values(sn)) for (let [n, r] of Object.entries(t)) e[n] = `var(${r})`;
		let t = n === ":root" ? ":root, :root *" : `${n}, ${n} *`;
		s += `${r ? "/* Les noms des pages Presse (kit de sections, boutique), branchés sur le système. */\n" : ""}${t} {
${a(e)}
}
`;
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
function ln(e) {
	return `<html lang="fr"
      ${Object.entries($(e)).map(([e, t]) => t === "" ? e : `${e}="${t}"`).join("\n      ")}>

<!-- Diaporama : sur chaque diapo -->
<section data-diapo-slide data-transition="${e.mouvement.transitionDiapo}">`;
}
function un(e) {
	let t = Y(e);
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
var dn = (e) => `${e.nom} — ${ce[e.palette.harmonie].toLowerCase()}${e.palette.sombre ? ", sombre" : ""}, ${x[e.typo.titre].nom} et ${x[e.typo.texte].nom}, look ${e.look.nom}`, er = (e) => {
	let t = Y(e);
	return {
		papier: p(t.papier),
		encre: p(t.encre),
		accents: t.accents.map(p),
		surfaces: t.surfaces.map(p)
	};
};
export { sn as ALIAS, de as CONTRASTE_GRAND, A as CONTRASTE_TEXTE, w as COURBES, le as DECALAGES, ut as DEFAUT, k as EFFETS, oe as FAMILLES, G as FORMAT, b as HARMONIES, T as INTENSITES, O as LOOKS_IDS, ue as NOMS_COURBES, se as NOMS_FAMILLES, ce as NOMS_HARMONIES, x as POLICES, S as POLICES_IDS, C as RAPPORTS, D as TRANSITIONS_DIAPO, E as TRANSITIONS_PAGE, $ as attributs, ln as attributsTexte, Y as couleurs, Z as courbeCss, lt as croiserSystemes, cn as css, an as decoderSysteme, nn as depuisBase64url, M as empreinte, rn as encoderSysteme, ot as genererSysteme, dt as lireSysteme, ct as muterSysteme, H as nomDe, er as paletteOklch, W as paletteTient, j as prng, B as resoudrePalette, dn as resume, en as serialiser, Q as typeKit, on as variables, st as verrousDe, tn as versBase64url, un as versCreateur };
