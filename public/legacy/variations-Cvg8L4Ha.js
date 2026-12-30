import { t as i } from "./look-DnspOvr4.js";
import { n as x, t as ae } from "./tokens-Nj0c2PcI.js";
// src/state.ts
var oe = [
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
var e = [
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
], 
// src/presse/oklch.ts
a = (e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4;
function o([e, t, n]) {
	let r = t * Math.cos(n * Math.PI / 180), i = t * Math.sin(n * Math.PI / 180), a = (e + .3963377774 * r + .2158037573 * i) ** 3, o = (e - .1055613458 * r - .0638541728 * i) ** 3, s = (e - .0894841775 * r - 1.291485548 * i) ** 3;
	return [
		4.0767416621 * a - 3.3077115913 * o + .2309699292 * s,
		-1.2684380046 * a + 2.6097574011 * o - .3413193965 * s,
		-.0041960863 * a - .7034186147 * o + 1.707614701 * s
	];
}
var s = (e, t = 1e-4) => e.every((e) => e >= -t && e <= 1 + t), c = (e) => "#" + e.map((e) => Math.round(Math.min(1, Math.max(0, e)) * 255).toString(16).padStart(2, "0")).join("");
function l(e) {
	let t = /^#?([0-9a-f]{6})$/i.exec(e.trim());
	if (!t) throw Error(`couleur illisible : ${e}`);
	let n = Number.parseInt(t[1], 16);
	return [
		(n >> 16 & 255) / 255,
		(n >> 8 & 255) / 255,
		(n & 255) / 255
	];
}
var u = (e) => c(function(e) {
	let t = Math.min(1, Math.max(0, e[0])), n = o([
		t,
		e[1],
		e[2]
	]);
	if (!s(n)) {
		let r = 0, i = e[1];
		for (let n = 0; n < 24; n++) {
			let n = (r + i) / 2;
			s(o([
				t,
				n,
				e[2]
			])) ? r = n : i = n;
		}
		n = o([
			t,
			r,
			e[2]
		]);
	}
	return n.map((e) => ((e) => e <= .0031308 ? 12.92 * e : 1.055 * e ** (1 / 2.4) - .055)(Math.min(1, Math.max(0, e))));
}(e)), d = ([e, t, n]) => `oklch(${+(e * 100).toFixed(2)}% ${+t.toFixed(4)} ${+n.toFixed(2)})`, f = ([e, t, n]) => .2126 * a(e) + .7152 * a(t) + .0722 * a(n);
function p(e, t) {
	let n = (e) => l(e), [r, i] = [f(n(e)), f(n(t))].sort((e, t) => t - e);
	return (r + .05) / (i + .05);
}
function ee(e, t) {
	let n = i[t];
	if (!n) return e;
	let [r, a, o] = e;
	if (n.saturate !== void 0 && n.saturate !== 1) {
		let e = n.saturate, t = (.213 + .787 * e) * r + (.715 - .715 * e) * a + (.072 - .072 * e) * o, i = (.213 - .213 * e) * r + (.715 + .285 * e) * a + (.072 - .072 * e) * o, s = (.213 - .213 * e) * r + (.715 - .715 * e) * a + (.072 + .928 * e) * o;
		[r, a, o] = [
			t,
			i,
			s
		].map((e) => Math.min(1, Math.max(0, e)));
	}
	if (n.curves) {
		let [e, t, i] = function(e) {
			let t = h.get(e);
			return t || h.set(e, t = [
				m(e[0]),
				m(e[1]),
				m(e[2])
			]), t;
		}(n.curves);
		[r, a, o] = [
			g(e, r),
			g(t, a),
			g(i, o)
		];
	}
	return [
		r,
		a,
		o
	];
}
var m = ([e, t, n]) => Array.from({ length: 33 }, (r, i) => +(e + (n - e) * (i / 32) ** t).toFixed(4)), h = /* @__PURE__ */ new WeakMap();
function g(e, t) {
	let n = e.length - 1, r = Math.min(n - 1, Math.floor(t * n));
	return e[r] + (t * n - r) * (e[r + 1] - e[r]);
}
function te(e, t, n) {
	return p(c(ee(l(e), n)), c(ee(l(t), n)));
}
var _ = (e, t) => Math.round(e * 10 ** t) / 10 ** t + 0, v = ([e, t, n]) => [
	_(Math.min(1, Math.max(0, e)), 4),
	_(Math.max(0, t), 4),
	_((n % 360 + 360) % 360, 2)
];
function y(e, t, n = "neutre") {
	let r = u(e), i = 1e400;
	for (let e of t) {
		let t = u(e);
		i = Math.min(i, p(r, t), te(r, t, n));
	}
	return i;
}
function b(e, t, n, r = "neutre") {
	let i = (e) => y(e, t, r) >= n, a = v(e);
	if (i(a)) return {
		couleur: a,
		ajuste: !1
	};
	let o = t.reduce((e, t) => e + t[0], 0) / Math.max(1, t.length);
	for (let e of o >= .6 ? [0, 1] : [1, 0]) {
		let t = a[0];
		for (let n = 1; n <= 48; n++) {
			let r = a[0] + (e - a[0]) * n / 48;
			if (i(v([
				r,
				a[1],
				a[2]
			]))) {
				let e = t, n = r;
				for (let t = 0; t < 18; t++) {
					let t = (e + n) / 2;
					i(v([
						t,
						a[1],
						a[2]
					])) ? n = t : e = t;
				}
				return {
					couleur: v([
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
		couleur: y(s, t, r) >= y(c, t, r) ? s : c,
		ajuste: !0
	};
}
function ne(e, t, n) {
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
var re = [
	"palette",
	"typo",
	"forme",
	"mouvement",
	"look"
], t = {
	palette: "Palette",
	typo: "Typographie",
	forme: "Forme",
	mouvement: "Mouvement",
	look: "Look"
}, S = [
	"analogue",
	"complementaire",
	"scindee",
	"triade",
	"tetrade",
	"monochrome"
], ie = {
	analogue: "Analogue",
	complementaire: "Complémentaire",
	scindee: "Complémentaire scindée",
	triade: "Triade",
	tetrade: "Tétrade",
	monochrome: "Monochrome"
}, C = {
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
}, w = {
	archivo: {
		nom: "Archivo",
		pile: "\"Archivo Variable\", \"Archivo Repli\", Arial, sans-serif",
		graisses: [100, 900],
		largeur: !0,
		titre: !0,
		texte: !0
	},
	bodoni: {
		nom: "Bodoni Moda",
		pile: "\"Bodoni Moda Variable\", \"Bodoni Repli\", \"Bodoni 72\", Georgia, serif",
		graisses: [400, 900],
		largeur: !1,
		titre: !0,
		texte: !1
	},
	cormorant: {
		nom: "Cormorant Garamond",
		pile: "\"Cormorant Garamond\", \"Cormorant Repli\", Garamond, Georgia, serif",
		graisses: [400, 700],
		largeur: !1,
		titre: !0,
		texte: !0
	},
	plex: {
		nom: "IBM Plex Mono",
		pile: "\"IBM Plex Mono\", \"Plex Repli\", ui-monospace, monospace",
		graisses: [400, 600],
		largeur: !1,
		titre: !0,
		texte: !0
	}
}, T = Object.keys(w), E = [
	1.125,
	1.2,
	1.25,
	1.333,
	1.414,
	1.5,
	1.618
], D = {
	out: x.out,
	inOut: x.inOut,
	ressort: "",
	net: "cubic-bezier(0.2, 0, 0, 1)"
}, n = {
	out: "Sortie douce",
	inOut: "Aller-retour",
	ressort: "Ressort",
	net: "Net"
}, O = [
	"sobre",
	"normal",
	"expressif"
], k = oe.filter((e) => e !== "aucune"), A = e, j = Object.keys(i), M = [
	"loupe",
	"rvb",
	"trame",
	"bloom",
	"grain",
	"courbure"
], N = 4.5, r = 3;
function P(e) {
	let t = e >>> 0;
	return () => {
		t = t + 0x6d2b79f5 >>> 0;
		let e = t;
		return e = Math.imul(e ^ e >>> 15, e | 1), (((e ^= e + Math.imul(e ^ e >>> 7, e | 61)) ^ e >>> 14) >>> 0) / 4294967296;
	};
}
function F(e) {
	let t = 0x811c9dc5;
	for (let n = 0; n < e.length; n++) t = Math.imul(t ^ e.charCodeAt(n), 16777619);
	return t >>> 0;
}
var I = (e, t) => P(F(`${e >>> 0}:${t}`)), L = (e, t, n) => t + (n - t) * e(), R = (e, t) => t[Math.floor(e() * t.length) % t.length], z = (e, t) => {
	let n = t.reduce((e, [, t]) => e + t, 0), r = e() * n;
	for (let [e, n] of t) if ((r -= n) < 0) return e;
	return t[t.length - 1][0];
}, B = (e, t = 3) => Math.round(e * 10 ** t) / 10 ** t + 0, V = (e, t, n) => Math.min(n, Math.max(t, e)), H = (e) => (e % 360 + 360) % 360;
function U(e, t = "neutre", n = N) {
	let r = v(e.papier), i = e.surfaces.map(v), a = [r, ...i], o = [], s = b(e.encre, a, Math.max(n, N), t);
	s.ajuste && o.push("encre");
	let c = e.accents.slice(0, 3).map((e, r) => {
		let i = b(e, a, r === 0 ? Math.max(n, N) : 3, t);
		return i.ajuste && o.push(`accent ${r + 1}`), i.couleur;
	});
	return c.length || c.push(b([
		.5,
		.15,
		e.teinte
	], a, n, t).couleur), {
		palette: {
			harmonie: e.harmonie,
			sombre: e.sombre,
			teinte: B(H(e.teinte), 2),
			papier: r,
			encre: s.couleur,
			accents: c,
			surfaces: i
		},
		retouches: o
	};
}
function se(e, t) {
	let n = R(e, t.looks?.length ? t.looks.filter((e) => i[e]) : j), r = i[n] ?? i.neutre, a = ["loupe", ...M.filter((t) => t !== "loupe" && e() < (t === "bloom" || t === "grain" ? .55 : .22))];
	return {
		nom: n,
		grain: B(V(r.grain + L(e, -.02, .025), 0, .12), 3),
		vignette: B(V(r.vignette + L(e, -.1, .1), 0, .6), 2),
		effets: a
	};
}
var ce = [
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
], le = [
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
], W = (e) => {
	let t = P(F(`nom:${e >>> 0}`));
	return `${R(t, ce)} ${R(t, le)}`;
};
function ue(e, t = {}, n = {}) {
	var r, i;
	e >>>= 0;
	let a = t.contraste ?? 4.5, o = n.look ? G(n.look) : se(I(e, "look"), t), s;
	if (n.palette) {
		if (s = G(n.palette), !n.look) {
			let n = I(e, "look-repli");
			for (let e = 0; e < 12 && !K(s, o.nom, a); e++) o = se(n, t);
			K(s, o.nom, a) || (o = {
				...o,
				nom: "neutre"
			});
		}
	} else s = U(function(e, t) {
		let n = t.sombre ?? e() < .3, r = t.harmonie ?? R(e, S), i = B(H(t.teinte ?? e() * 360), 2), a = t.accents ?? z(e, [
			[1, 2],
			[2, 3],
			[3, 2]
		]), o = C[r], s = H(i + (e() < .5 ? 0 : 180) + L(e, -12, 12)), c = n ? [
			L(e, .14, .23),
			L(e, .006, .035),
			s
		] : [
			L(e, .935, .985),
			L(e, .004, .03),
			s
		], l = n ? [
			L(e, .9, .97),
			L(e, .005, .03),
			i
		] : [
			L(e, .14, .3),
			L(e, .01, .05),
			i
		], u = [];
		for (let t = 0; t < a; t++) {
			let a = H(i + o[t] + L(e, -8, 8));
			r === "monochrome" ? u.push(n ? [
				L(e, .62, .86),
				L(e, .06, .16),
				a
			] : [
				L(e, .38, .62),
				L(e, .06, .16),
				a
			]) : u.push(n ? [
				L(e, .66, .82),
				L(e, .09, .19),
				a
			] : [
				L(e, .45, .62),
				L(e, .1, .21),
				a
			]);
		}
		let d = L(e, .02, .045), f = d + L(e, .025, .05), p = n ? 1 : -1;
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
	}(I(e, "palette"), t).brut, o.nom, a).palette;
	return {
		v: 1,
		nom: W(e),
		graine: e,
		palette: s,
		typo: n.typo ? G(n.typo) : function(e, t) {
			let n = z(e, (t.titres?.length ? t.titres : T.filter((e) => w[e].titre)).map((e) => [e, e === "plex" ? 1 : 3])), r = (t.textes?.length ? t.textes : T.filter((e) => w[e].texte)).filter((e) => w[e].texte), i = z(e, (r.length ? r : ["archivo"]).map((e) => [e, e === "archivo" ? 3 : e === n ? 2 : 1])), [a, o] = w[n].graisses, s = Math.round(L(e, Math.max(a, n === "archivo" ? 500 : a), o) / 50) * 50, c = i === "cormorant" ? 500 : i === "archivo" ? R(e, [
				350,
				400,
				400,
				450
			]) : 400, l = n === "plex" ? e() < .6 : n === "archivo" ? e() < .28 : e() < .06;
			return {
				titre: n,
				texte: i,
				rapport: R(e, E),
				base: Math.round(L(e, 15, 19.99)),
				graisseTitre: s,
				graisseTexte: c,
				largeur: n === "archivo" ? Math.round(L(e, 62, 125)) : 100,
				interlignage: B(L(e, 1.4, 1.7), 2),
				interlignageTitre: B(l ? L(e, .88, 1.02) : L(e, .92, 1.12), 2),
				approche: B(l ? L(e, -.01, .03) : L(e, -.045, .005), 3),
				capitales: l
			};
		}(I(e, "typo"), t),
		forme: n.forme ? G(n.forme) : (r = I(e, "forme"), {
			espace: Math.round(L(r, 4, 10.99)),
			rayon: z(r, [
				[0, 3],
				[2, 2],
				[4, 2],
				[8, 2],
				[12, 2],
				[18, 1],
				[28, 1]
			]),
			filet: z(r, [
				[1, 4],
				[2, 2],
				[0, 1]
			]),
			ombre: B(z(r, [
				[0, 4],
				[.3, 2],
				[.6, 2],
				[1, 1]
			]), 2)
		}),
		mouvement: n.mouvement ? G(n.mouvement) : (i = I(e, "mouvement"), {
			echelle: B(L(i, .7, 1.5), 2),
			courbe: z(i, [
				["out", 4],
				["inOut", 2],
				["ressort", 2],
				["net", 2]
			]),
			transitionPage: R(i, k),
			transitionDiapo: R(i, A),
			intensite: z(i, [
				["sobre", 2],
				["normal", 3],
				["expressif", 2]
			])
		}),
		look: o
	};
}
var G = (e) => structuredClone(e), de = (e, t) => Object.fromEntries([...t].map((t) => [t, G(e[t])]));
function K(e, t, n = N) {
	let r = [e.papier, ...e.surfaces];
	return y(e.encre, r, t) >= Math.max(n, 4.5) && e.accents.every((e, i) => y(e, r, t) >= (i === 0 ? Math.max(n, 4.5) : 3));
}
function et(e, t, n = .3, r = []) {
	let i = V(n, 0, 1), a = new Set(r), o = G(e);
	o.graine = F(`${e.graine}:mut:${t >>> 0}:${i}`), o.nom = W(o.graine);
	let s = (e, t, n, r, a, o = 3) => B(V(t + (e() * 2 - 1) * n * i, r, a), o), c = (e) => e() < i * .6;
	if (!a.has("look")) {
		let e = I(o.graine, "look");
		if (c(e) && (o.look.nom = R(e, j)), o.look.grain = s(e, o.look.grain, .05, 0, .12), o.look.vignette = s(e, o.look.vignette, .3, 0, .6, 2), c(e)) {
			let t = R(e, M.filter((e) => e !== "loupe"));
			o.look.effets = o.look.effets.includes(t) ? o.look.effets.filter((e) => e !== t) : [...o.look.effets, t];
		}
	}
	if (a.has("palette")) K(o.palette, o.look.nom) || (o.look.nom = e.look.nom);
	else {
		let t = I(o.graine, "palette"), n = o.palette, r = (t() * 2 - 1) * 70 * i;
		n.teinte = B(H(n.teinte + r), 2);
		let a = (e, n = 1) => [
			e[0] + (t() * 2 - 1) * .08 * i * n,
			Math.max(0, e[1] * (1 + (t() * 2 - 1) * .5 * i)),
			H(e[2] + r + (t() * 2 - 1) * 15 * i)
		];
		n.papier = a(n.papier, .3), n.papier[0] = n.sombre ? V(n.papier[0], .12, .25) : V(n.papier[0], .92, .99), n.surfaces = n.surfaces.map((t) => {
			let r = t[0] - e.palette.papier[0];
			return [
				n.papier[0] + r,
				t[1],
				n.papier[2]
			];
		}), n.encre = a(n.encre, .5), n.accents = n.accents.map((e) => a(e)), c(t) && t() < .5 && (n.harmonie = R(t, S)), o.palette = U(n, o.look.nom).palette;
	}
	if (!a.has("typo")) {
		let e = I(o.graine, "typo"), t = o.typo;
		c(e) && (t.titre = R(e, T.filter((e) => w[e].titre))), c(e) && e() < .5 && (t.texte = R(e, T.filter((e) => w[e].texte)));
		let n = E.indexOf(t.rapport);
		t.rapport = E[V((n < 0 ? 2 : n) + Math.round((e() * 2 - 1) * 2 * i), 0, E.length - 1)], t.base = Math.round(s(e, t.base, 2.5, 14, 21, 0));
		let [r, a] = w[t.titre].graisses;
		t.graisseTitre = Math.round(V(t.graisseTitre + (e() * 2 - 1) * 300 * i, r, a) / 50) * 50, t.largeur = t.titre === "archivo" ? Math.round(s(e, t.largeur, 40, 62, 125, 0)) : 100, t.interlignage = s(e, t.interlignage, .2, 1.3, 1.8, 2), t.interlignageTitre = s(e, t.interlignageTitre, .12, .85, 1.2, 2), t.approche = s(e, t.approche, .03, -.05, .05, 3), c(e) && e() < .4 && (t.capitales = !t.capitales);
	}
	if (!a.has("forme")) {
		let e = I(o.graine, "forme"), t = o.forme;
		t.espace = Math.round(s(e, t.espace, 4, 3, 12, 0)), t.rayon = Math.round(s(e, t.rayon, 16, 0, 32, 0)), t.filet = Math.round(s(e, t.filet, 1.4, 0, 3, 0)), t.ombre = s(e, t.ombre, .6, 0, 1, 2);
	}
	if (!a.has("mouvement")) {
		let e = I(o.graine, "mouvement"), t = o.mouvement;
		t.echelle = s(e, t.echelle, .5, .6, 1.6, 2), c(e) && (t.courbe = R(e, Object.keys(D))), c(e) && (t.transitionPage = R(e, k)), c(e) && (t.transitionDiapo = R(e, A)), c(e) && e() < .5 && (t.intensite = R(e, O));
	}
	return o;
}
function tt(e, t, n, r = []) {
	let i = new Set(r), a = F(`${e.graine}x${t.graine}:${n >>> 0}`), o = P(a), s = G(e);
	s.graine = a, s.nom = W(a);
	for (let e of re) !i.has(e) && o() < .5 && (s[e] = G(t[e]));
	if (!i.has("forme")) {
		let n = L(o, .3, .7);
		s.forme = {
			espace: Math.round(e.forme.espace + (t.forme.espace - e.forme.espace) * n),
			rayon: Math.round(e.forme.rayon + (t.forme.rayon - e.forme.rayon) * n),
			filet: Math.round(e.forme.filet + (t.forme.filet - e.forme.filet) * n),
			ombre: B(e.forme.ombre + (t.forme.ombre - e.forme.ombre) * n, 2)
		};
	}
	if (!i.has("palette") && o() < .34) {
		let [n, r] = o() < .5 ? [e.palette, t.palette] : [t.palette, e.palette];
		s.palette = {
			...G(n),
			accents: G(r.accents),
			harmonie: r.harmonie
		};
	}
	return i.has("palette") ? K(s.palette, s.look.nom) || (s.look.nom = e.look.nom) : s.palette = U(s.palette, s.look.nom).palette, s;
}
var q = "presse-systeme", nt = ue(1), J = (e, t, n = -1e400, r = 1e400) => typeof e == "number" && Number.isFinite(e) ? V(e, n, r) : t, Y = (e, t, n) => typeof e == "string" && t.includes(e) ? e : n, X = (e, t) => Array.isArray(e) && e.length === 3 && e.every((e) => typeof e == "number" && Number.isFinite(e)) ? v(e) : t;
function rt(e) {
	let t = typeof e == "string" ? JSON.parse(e) : e;
	if (!t || typeof t != "object") throw Error("Système illisible : un objet JSON est attendu.");
	if (t.format !== void 0 && t.format !== "presse-systeme") throw Error(`Ce n'est pas un système Presse (format « ${String(t.format)} »).`);
	if (t.v !== void 0 && t.v !== 1) throw Error(`Version de système inconnue : ${String(t.v)} (attendu : 1).`);
	let n = nt, r = t.palette ?? {}, i = t.typo ?? {}, a = t.forme ?? {}, o = t.mouvement ?? {}, s = t.look ?? {}, c = Array.isArray(r.accents) && r.accents.length ? r.accents.slice(0, 3).map((e, t) => X(e, n.palette.accents[t] ?? n.palette.accents[0])) : n.palette.accents.map((e) => [...e]), l = Array.isArray(r.surfaces) ? r.surfaces : [], u = Y(i.titre, T, n.typo.titre), d = Y(i.texte, T.filter((e) => w[e].texte), n.typo.texte), f = J(t.graine, n.graine, 0, 0xffffffff) >>> 0;
	return {
		v: 1,
		nom: typeof t.nom == "string" && t.nom.trim() ? t.nom.trim().slice(0, 60) : W(f),
		graine: f,
		palette: {
			harmonie: Y(r.harmonie, S, n.palette.harmonie),
			sombre: typeof r.sombre == "boolean" ? r.sombre : n.palette.sombre,
			teinte: B(H(J(r.teinte, n.palette.teinte)), 2),
			papier: X(r.papier, n.palette.papier),
			encre: X(r.encre, n.palette.encre),
			accents: c,
			surfaces: [X(l[0], n.palette.surfaces[0]), X(l[1], n.palette.surfaces[1])]
		},
		typo: {
			titre: u,
			texte: d,
			rapport: J(i.rapport, n.typo.rapport, 1, 2),
			base: J(i.base, n.typo.base, 10, 28),
			graisseTitre: J(i.graisseTitre, n.typo.graisseTitre, 100, 900),
			graisseTexte: J(i.graisseTexte, n.typo.graisseTexte, 100, 900),
			largeur: J(i.largeur, n.typo.largeur, 62, 125),
			interlignage: J(i.interlignage, n.typo.interlignage, 1, 2.2),
			interlignageTitre: J(i.interlignageTitre, n.typo.interlignageTitre, .7, 1.6),
			approche: J(i.approche, n.typo.approche, -.1, .2),
			capitales: typeof i.capitales == "boolean" ? i.capitales : n.typo.capitales
		},
		forme: {
			espace: J(a.espace, n.forme.espace, 2, 16),
			rayon: J(a.rayon, n.forme.rayon, 0, 48),
			filet: J(a.filet, n.forme.filet, 0, 4),
			ombre: J(a.ombre, n.forme.ombre, 0, 1)
		},
		mouvement: {
			echelle: J(o.echelle, n.mouvement.echelle, .3, 3),
			courbe: Y(o.courbe, Object.keys(D), n.mouvement.courbe),
			transitionPage: Y(o.transitionPage, oe, n.mouvement.transitionPage),
			transitionDiapo: Y(o.transitionDiapo, A, n.mouvement.transitionDiapo),
			intensite: Y(o.intensite, O, n.mouvement.intensite)
		},
		look: {
			nom: Y(s.nom, j, n.look.nom),
			grain: J(s.grain, n.look.grain, 0, .3),
			vignette: J(s.vignette, n.look.vignette, 0, 1),
			effets: Array.isArray(s.effets) ? [...new Set(s.effets.filter((e) => typeof e == "string" && M.includes(e)))] : [...n.look.effets]
		}
	};
}
var it = (e, t = 2) => JSON.stringify({
	format: q,
	...e
}, null, t);
function at(e) {
	let t = new TextEncoder().encode(e), n = "";
	for (let e of t) n += String.fromCharCode(e);
	return btoa(n).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function ot(e) {
	let t = atob(e.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((e.length + 3) % 4));
	return new TextDecoder().decode(Uint8Array.from(t, (e) => e.charCodeAt(0)));
}
var st = (e) => at(JSON.stringify({
	format: q,
	...e
}));
function ct(e) {
	let t = e.trim();
	return rt(t.startsWith("{") ? t : ot(t));
}
function Z(e) {
	let t = e.palette, n = [t.papier, ...t.surfaces], r = e.look.nom, i = b(ne(t.encre, t.papier, .28), n, N, r).couleur, a = t.accents.map((e) => b(e, n, N, r).couleur), o = ne(t.encre, t.papier, .82);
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
var Q = (e) => `${+e.toFixed(2)}px`, lt = (e) => e === "ressort" ? x.spring : D[e];
function ut(e) {
	let t = Z(e), n = e.typo, r = {
		"--presse-papier": u(t.papier),
		"--presse-encre": u(t.encre),
		"--presse-encre-douce": u(t.encreDouce),
		"--presse-surface-1": u(t.surfaces[0]),
		"--presse-surface-2": u(t.surfaces[1]),
		"--presse-filet": u(t.filet)
	};
	for (let e = 0; e < 3; e++) {
		let n = t.accents[e] ?? t.accents[0], i = t.accentsTexte[e] ?? t.accentsTexte[0];
		r[`--presse-accent-${e + 1}`] = u(n), r[`--presse-accent-${e + 1}-texte`] = u(i);
	}
	r["--presse-f-titre"] = w[n.titre].pile, r["--presse-f-texte"] = w[n.texte].pile, r["--presse-f-mono"] = w.plex.pile, r["--presse-graisse-titre"] = String(n.graisseTitre), r["--presse-graisse-texte"] = String(n.graisseTexte), r["--presse-largeur-titre"] = String(n.titre === "archivo" ? n.largeur : 100), r["--presse-casse-titre"] = n.capitales ? "uppercase" : "none", r["--presse-approche"] = `${n.approche}em`, r["--presse-interlignage"] = String(n.interlignage), r["--presse-interlignage-titre"] = String(n.interlignageTitre);
	for (let e = 0; e <= 6; e++) r[`--presse-t-${e}`] = Q(n.base * n.rapport ** (e - 1));
	let i = e.forme;
	for (let e = 1; e <= 6; e++) r[`--presse-espace-${e}`] = Q(i.espace * [
		1,
		2,
		3,
		4,
		6,
		10
	][e - 1]);
	r["--presse-rayon"] = Q(i.rayon), r["--presse-rayon-petit"] = Q(Math.round(i.rayon / 2)), r["--presse-filet-epaisseur"] = Q(i.filet);
	let a = +(.06 + .22 * i.ombre).toFixed(3);
	r["--presse-ombre"] = i.ombre <= 0 ? "none" : `0 ${Q(2 + 10 * i.ombre)} ${Q(6 + 30 * i.ombre)} rgb(0 0 0 / ${e.palette.sombre ? Math.min(.6, a * 2) : a})`;
	let o = e.mouvement;
	for (let [e, t] of Object.entries(ae)) r[`--dur-${e}`] = `${Math.round(t * o.echelle)}ms`;
	return r["--presse-courbe"] = lt(o.courbe), r;
}
var dt = {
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
function en(e, t = {}) {
	let n = t.racine ?? ":root", r = t.commentaires ?? !0, i = ut(e), a = (e, t = "  ") => Object.entries(e).map(([e, n]) => `${t}${e}: ${n};`).join("\n"), o = [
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
		for (let t of Object.values(dt)) for (let [n, r] of Object.entries(t)) e[n] = `var(${r})`;
		let t = n === ":root" ? ":root, :root *" : `${n}, ${n} *`;
		s += `${r ? "/* Les noms des pages Presse (kit de sections, boutique), branchés sur le système. */\n" : ""}${t} {
${a(e)}
}
`;
	}
	return s;
}
function $(e) {
	return e.titre === "bodoni" ? "didone" : e.titre === "cormorant" ? "garalde" : e.titre === "plex" || e.texte === "plex" || e.capitales && e.largeur < 90 ? "technique" : "grotesque";
}
function tn(e) {
	let t = {
		"data-presse-look": e.look.nom,
		"data-presse-grain": String(e.look.grain),
		"data-presse-vignette": String(e.look.vignette),
		"data-presse-effects": e.look.effets.join(" "),
		"data-presse-transition": e.mouvement.transitionPage,
		"data-presse-motion": e.mouvement.intensite,
		"data-ps-type": $(e.typo)
	};
	return e.palette.sombre && (t["data-ps-dark"] = ""), t;
}
function nn(e) {
	return `<html lang="fr"
      ${Object.entries(tn(e)).map(([e, t]) => t === "" ? e : `${e}="${t}"`).join("\n      ")}>

<!-- Diaporama : sur chaque diapo -->
<section data-diapo-slide data-transition="${e.mouvement.transitionDiapo}">`;
}
function rn(e) {
	let t = Z(e);
	return {
		palette: "libre",
		paper: u(t.papier),
		ink: u(t.encre),
		spot: u(t.accentsTexte[0]),
		type: $(e.typo),
		look: e.look.nom,
		transition: e.mouvement.transitionPage,
		effects: e.look.effets.filter((e) => e !== "courbure"),
		motion: e.mouvement.intensite,
		radius: Math.round(e.forme.rayon)
	};
}
var an = (e) => `${e.nom} — ${ie[e.palette.harmonie].toLowerCase()}${e.palette.sombre ? ", sombre" : ""}, ${w[e.typo.titre].nom} et ${w[e.typo.texte].nom}, look ${e.look.nom}`, on = (e) => {
	let t = Z(e);
	return {
		papier: d(t.papier),
		encre: d(t.encre),
		accents: t.accents.map(d),
		surfaces: t.surfaces.map(d)
	};
};
export { dt as ALIAS, r as CONTRASTE_GRAND, N as CONTRASTE_TEXTE, D as COURBES, C as DECALAGES, nt as DEFAUT, M as EFFETS, re as FAMILLES, q as FORMAT, S as HARMONIES, O as INTENSITES, j as LOOKS_IDS, n as NOMS_COURBES, t as NOMS_FAMILLES, ie as NOMS_HARMONIES, w as POLICES, T as POLICES_IDS, E as RAPPORTS, A as TRANSITIONS_DIAPO, k as TRANSITIONS_PAGE, tn as attributs, nn as attributsTexte, Z as couleurs, lt as courbeCss, tt as croiserSystemes, en as css, ct as decoderSysteme, ot as depuisBase64url, F as empreinte, st as encoderSysteme, ue as genererSysteme, rt as lireSysteme, et as muterSysteme, W as nomDe, on as paletteOklch, K as paletteTient, P as prng, U as resoudrePalette, an as resume, it as serialiser, $ as typeKit, ut as variables, de as verrousDe, at as versBase64url, rn as versCreateur };
