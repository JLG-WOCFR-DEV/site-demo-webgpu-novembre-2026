import { S, b as t, c as n, g as r, h as i, i as a, l as v, m, n as c, o as l, p, r as d, t as f, u, y } from "./theme-6wzytgOM.js";
import { a as h, i as g, n as _, o, r as s, t as b } from "./stockage-DYCEqC5_.js";
// src/nav/recherche.ts
var x = {
	œ: "oe",
	Œ: "oe",
	æ: "ae",
	Æ: "ae",
	ß: "ss",
	"’": "'",
	"‘": "'"
};
function Z(e) {
	let t = "", n = [];
	for (let r = 0; r < e.length; r++) {
		let i = e[r], a = x[i] ?? i.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
		for (let e of a) t += e, n.push(r);
	}
	return {
		texte: t,
		origine: n
	};
}
var C = (e) => Z(e).texte, w = /[\s\-_·.,:;/'()«»"]+/, T = (e, t) => t === 0 || w.test(e[t - 1]);
function E(e, t) {
	if (Math.abs(e.length - t.length) > 1) return 2;
	let n = Array.from({ length: e.length + 1 }, (e, n) => [n, ...Array(t.length).fill(0)]);
	for (let e = 1; e <= t.length; e++) n[0][e] = e;
	for (let r = 1; r <= e.length; r++) for (let i = 1; i <= t.length; i++) {
		let a = e[r - 1] === t[i - 1] ? 0 : 1;
		n[r][i] = Math.min(n[r - 1][i] + 1, n[r][i - 1] + 1, n[r - 1][i - 1] + a), r > 1 && i > 1 && e[r - 1] === t[i - 2] && e[r - 2] === t[i - 1] && (n[r][i] = Math.min(n[r][i], n[r - 2][i - 2] + 1));
	}
	return Math.min(2, n[e.length][t.length]);
}
function D(e, t) {
	let n = [], r = 0;
	for (let i = 0; i < e.length && r < t.length; i++) e[i] === t[r] && (n.push(i), r++);
	if (r < t.length) return null;
	let i = 0;
	for (let e = 1; e < n.length; e++) n[e] !== n[e - 1] + 1 && i++;
	return {
		positions: n,
		trous: i
	};
}
function O(e, t, n, r = 1e400) {
	let i = [];
	return t.forEach((t, r) => {
		let a = function(e, t) {
			let n = C(e).split(w).filter(Boolean);
			if (!n.length) return {
				score: 0,
				positions: []
			};
			let { texte: r, origine: i } = Z(t.titre), a = r.split(w).filter(Boolean), v = (t.mots ?? []).map(C), m = C(t.texte ?? ""), c = /* @__PURE__ */ new Set(), l = 0;
			for (let e of n) {
				let t = 0, n = [], p = (t) => n = Array.from({ length: e.length }, (e, n) => t + n);
				if (r === e) t = 1e3, p(0);
				else if (r.startsWith(e)) t = 800, p(0);
				else {
					let i = r.indexOf(e), c = -1;
					for (; i >= 0;) {
						if (T(r, i)) {
							c = i;
							break;
						}
						i = r.indexOf(e, i + 1);
					}
					if (c >= 0) t = 600 - c, p(c);
					else if ((i = r.indexOf(e)) >= 0) t = 400 - i, p(i);
					else if (v.some((t) => t.split(w).some((t) => t.startsWith(e)))) t = 350;
					else if (v.some((t) => t.includes(e))) t = 260;
					else {
						let i = e.length >= 2 ? D(r, e) : null;
						i && i.trous <= Math.max(1, Math.floor(e.length / 2)) ? (t = 220 - i.trous * 20, n = i.positions) : e.length >= 4 && a.some((t) => E(t.slice(0, e.length + 1), e) <= 1 || E(t, e) <= 1) ? t = 180 : e.length >= 4 && v.some((t) => t.split(w).some((t) => E(t, e) <= 1)) ? t = 140 : m.split(w).some((t) => t.startsWith(e)) ? t = 120 : e.length >= 3 && m.includes(e) && (t = 80);
					}
				}
				if (!t) return null;
				l += t;
				for (let e of n) c.add(i[e]);
			}
			return {
				score: l - Math.min(40, t.titre.length) / 10,
				positions: [...c].sort((e, t) => e - t)
			};
		}(e, n(t));
		a && i.push({
			item: t,
			score: a.score,
			positions: a.positions,
			rang: r
		});
	}), i.sort((e, t) => t.score - e.score || e.rang - t.rang), i.slice(0, r).map(({ item: e, score: t, positions: n }) => ({
		item: e,
		score: t,
		positions: n
	}));
}
var k = (e) => typeof e.texte == "function" ? e.texte() : e.texte ?? "", A = (e) => Array.isArray(e) && e.every((e) => typeof e == "string");
function j(e) {
	return h(b.navRecents, [], A, e).slice(0, 8);
}
var M = [
	"aucune",
	"subtil",
	"expressif"
], N = {
	aucune: "aucune",
	subtil: "subtile",
	expressif: "expressive"
};
function P(e) {
	let t = g(b.douceurNiveau, e);
	return M.includes(t ?? "") ? t : null;
}
function F(e, t = typeof document > "u" ? null : document.documentElement, n) {
	let r = e === null ? (o(b.douceurNiveau, n), !0) : _(b.douceurNiveau, e, n);
	return t && (e === null ? t.removeAttribute("data-douceur-defaut") : t.setAttribute("data-douceur-defaut", e)), typeof dispatchEvent == "function" && typeof CustomEvent == "function" && dispatchEvent(new CustomEvent("douceur:niveau", { detail: e })), r;
}
function I(e) {
	let t = () => {
		let t = P(e.m);
		return t ? `Choisie : ${N[t]}` : "Comme les pages (aucun choix)";
	}, n = (t) => () => {
		let n = F(t, e.racine, e.m);
		e.dire(`Douceur ${t ? N[t] : "comme les pages"}${n ? "." : " (pour cette page : le navigateur refuse de garder le choix)."}`);
	}, r = {
		aucune: "Aucune micro-interaction, même sur les pages qui en demandent",
		subtil: "Appui, entrée, survol",
		expressif: "Appui, entrée, survol, cascade, révélation, onglets, flou"
	};
	return [...M.map((i) => ({
		id: `douceur:${i}`,
		titre: `Douceur : ${N[i]}`,
		groupe: "Affichage",
		texte: () => `${r[i]} · ${t()}`,
		mots: [
			"douceur",
			"micro-interactions",
			"animations",
			"subtil",
			"mouvement"
		],
		icone: "douceur",
		disponible: () => P(e.m) !== i,
		executer: n(i)
	})), {
		id: "douceur:pages",
		titre: "Douceur : comme les pages",
		groupe: "Affichage",
		texte: () => `Le niveau que chaque page demande · ${t()}`,
		mots: [
			"douceur",
			"défaut",
			"réinitialiser"
		],
		icone: "douceur",
		disponible: () => P(e.m) !== null,
		executer: n(null)
	}];
}
// src/nav/palette.ts
var L = {
	recents: "Récents",
	commande: "Commandes",
	page: "Pages",
	effet: "Effets",
	attribut: "Attributs data-*"
}, ee = {
	commande: 8,
	page: 8,
	effet: 8,
	attribut: 8
}, R = {
	page: "<path d=\"M6 3h8l4 4v14H6z\"/><path d=\"M14 3v4h4M9 12h6M9 16h6\"/>",
	effet: "<path d=\"M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z\"/><path d=\"M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z\"/>",
	attribut: "<path d=\"M8 7l-5 5 5 5M16 7l5 5-5 5\"/>",
	theme: "<path d=\"M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z\"/>",
	mouvement: "<path d=\"M3 12h4l3-7 4 14 3-7h4\"/>",
	douceur: "<path d=\"M4 16c3-6 5-6 8 0s5 6 8 0\"/><circle cx=\"12\" cy=\"7\" r=\"1.6\"/>",
	lien: "<path d=\"M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1\"/><path d=\"M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1\"/>",
	studio: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M15 4v16M17.5 8h1M17.5 11h1M17.5 14h1\"/>",
	precedente: "<path d=\"M15 6l-6 6 6 6\"/>",
	suivante: "<path d=\"M9 6l6 6-6 6\"/>",
	menu: "<path d=\"M4 6h16M4 12h16M4 18h10\"/>",
	presentation: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"12\" rx=\"1.5\"/><path d=\"M12 16v4M8 20h8\"/>",
	debogage: "<path d=\"M9 9h6v8a3 3 0 0 1-6 0z\"/><path d=\"M12 9V6M9 5l1.5 1.5M15 5l-1.5 1.5M5 12h4M15 12h4M5 17h4M15 17h4\"/>",
	recent: "<circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 8v4l3 2\"/>",
	chercher: "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"M16 16l4.5 4.5\"/>"
}, z = (e, t = 18) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${R[e] ?? R.page}</svg>`, B = (e) => e.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), V = "\n.pal {\n  --pl-fond: #f6f1e4; --pl-encre: #16110d; --pl-doux: #5a5047; --pl-filet: rgba(22, 17, 13, 0.16); --pl-actif: rgba(200, 50, 28, 0.12);\n  --pl-accent: #c8321c; --pl-marque: rgba(200, 50, 28, 0.2); --pl-ombre: 0 24px 64px rgba(0, 0, 0, 0.28);\n  width: min(640px, calc(100vw - 16px)); max-height: min(560px, calc(100dvh - 16px)); margin: max(8px, 12vh) auto auto; padding: 0;\n  border: 1px solid var(--pl-filet); border-radius: 10px; background: var(--pl-fond); color: var(--pl-encre); box-shadow: var(--pl-ombre);\n  font: 15px/1.35 \"Archivo Variable\", \"Archivo\", system-ui, sans-serif; overflow: hidden;\n}\n.pal[open] { display: flex; flex-direction: column; }\n.pal::backdrop { background: rgba(10, 8, 6, 0.42); }\n@media (prefers-color-scheme: dark) {\n  :root:not([data-presse-theme=\"clair\"]) .pal { --pl-fond: #1d1915; --pl-encre: #efe6d2; --pl-doux: #b9ae9c; --pl-filet: rgba(239, 230, 210, 0.18); --pl-actif: rgba(255, 122, 92, 0.16); --pl-accent: #ff7a5c; --pl-marque: rgba(255, 122, 92, 0.28); --pl-ombre: 0 24px 64px rgba(0, 0, 0, 0.6); color-scheme: dark; }\n}\n:root[data-presse-theme=\"sombre\"] .pal { --pl-fond: #1d1915; --pl-encre: #efe6d2; --pl-doux: #b9ae9c; --pl-filet: rgba(239, 230, 210, 0.18); --pl-actif: rgba(255, 122, 92, 0.16); --pl-accent: #ff7a5c; --pl-marque: rgba(255, 122, 92, 0.28); --pl-ombre: 0 24px 64px rgba(0, 0, 0, 0.6); color-scheme: dark; }\n@media (prefers-reduced-motion: no-preference) {\n  html:not(.presse-anim-reduite) .pal[open] { animation: pl-entre 0.16s cubic-bezier(0.2, 0, 0, 1); }\n  @keyframes pl-entre { from { opacity: 0; translate: 0 -8px; scale: 0.99; } }\n}\n.pal .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }\n.pal-champ { display: flex; align-items: center; gap: 10px; padding: 0 12px 0 16px; border-bottom: 1px solid var(--pl-filet); color: var(--pl-doux); }\n.pal-champ input {\n  flex: 1 1 auto; min-width: 0; min-height: 54px; border: 0; background: transparent; color: var(--pl-encre); font: 500 17px/1.2 inherit; outline: none;\n}\n.pal-champ input::placeholder { color: var(--pl-doux); opacity: 1; }\n.pal-champ:focus-within { box-shadow: inset 0 -2px 0 var(--pl-accent); }\n.pal kbd { display: inline-block; background: none; min-width: 1.6em; padding: 3px 5px; border: 1px solid var(--pl-filet); border-radius: 4px; font: 500 11px/1 \"IBM Plex Mono\", ui-monospace, monospace; color: var(--pl-encre); text-align: center; }\n.pal-liste { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 6px; scroll-padding: 6px; }\n.pal-g { padding: 10px 10px 4px; font: 700 11px/1.2 \"IBM Plex Mono\", ui-monospace, monospace; letter-spacing: 0.1em; text-transform: uppercase; color: var(--pl-doux); }\n.pal-o { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 6px 10px; border-radius: 6px; cursor: pointer; }\n.pal-o[aria-selected=\"true\"] { background: var(--pl-actif); box-shadow: inset 3px 0 0 var(--pl-accent); }\n.pal-o[aria-disabled=\"true\"] { opacity: 0.5; cursor: default; }\n.pal-i { flex: 0 0 auto; display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; border: 1px solid var(--pl-filet); color: var(--pl-doux); }\n.pal-t { display: grid; flex: 1 1 auto; min-width: 0; }\n.pal-nom { font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.pal-nom mark { background: var(--pl-marque); color: inherit; border-radius: 2px; }\n.pal-d { font-size: 13px; color: var(--pl-doux); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.pal-x { flex: 0 0 auto; display: flex; gap: 3px; font-size: 12px; color: var(--pl-doux); }\n.pal-vide { margin: 0; padding: 24px 16px; color: var(--pl-doux); text-align: center; }\n.pal-pied { display: flex; flex-wrap: wrap; gap: 6px 16px; padding: 8px 14px; border-top: 1px solid var(--pl-filet); font-size: 12px; color: var(--pl-doux); }\n.pal-pied span { display: inline-flex; align-items: center; gap: 4px; }\n.pal-toast {\n  position: fixed; z-index: 2147483600; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); translate: -50% 0; margin: 0;\n  padding: 10px 16px; border-radius: 99px; background: rgba(22, 17, 13, 0.92); color: #efe6d2; font: 500 13px/1.2 system-ui, sans-serif; pointer-events: none;\n}\n.pal-toast:empty { display: none; }\n@media (max-width: 560px) {\n  .pal { margin-top: 8px; max-height: calc(100dvh - 16px); }\n  .pal-pied { display: none; }\n  .pal-x { display: none; }\n}\n", H = null, U = null, W = null;
function G(e) {
	W || (W = document.createElement("p"), W.className = "pal-toast", W.setAttribute("role", "status"), document.body.append(W)), W.textContent = e, setTimeout(() => W && W.textContent === e && (W.textContent = ""), 2600);
}
async function K(e) {
	try {
		return await navigator.clipboard.writeText(e), !0;
	} catch {
		let t = document.createElement("textarea");
		t.value = e, t.style.cssText = "position:fixed;opacity:0", document.body.append(t), t.select();
		let n = !1;
		try {
			n = document.execCommand("copy");
		} catch {}
		return t.remove(), n;
	}
}
var q = () => window.__presseMotion, J = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function Y(e) {
	let r = (
	// src/nav/commandes.ts
	function() {
		let e = [], t = {
			ajouter(t) {
				if (!/^[a-z0-9][a-z0-9:.-]*$/.test(t.id)) throw Error(`commande « ${t.id} » : identifiant mal formé`);
				if (e.some((e) => e.id === t.id)) throw Error(`commande « ${t.id} » : identifiant déjà pris`);
				if (!t.titre.trim()) throw Error(`commande « ${t.id} » : titre vide`);
				t.raccourci && n(t.raccourci), e.push(t);
			},
			retirer(t) {
				let n = e.findIndex((e) => e.id === t);
				n >= 0 && e.splice(n, 1);
			},
			lister: () => e,
			trouver: (t) => e.find((e) => e.id === t),
			async executer(e) {
				let n = t.trouver(e);
				return !n || n.disponible && !n.disponible() ? !1 : (await n.executer(), !0);
			}
		};
		return t;
	})(), v = function(e) {
		let t = new URL(e, location.href).pathname, n = location.pathname.startsWith(t) ? location.pathname.slice(t.length) : location.pathname.split("/").pop() ?? "";
		return n === "" || n.endsWith("/") ? `${n}index.html` : n;
	}(e.base), l = (t) => void (location.href = e.base + t);
	r.ajouter({
		id: "theme",
		titre: "Basculer le thème clair / sombre",
		groupe: "Affichage",
		texte: () => `Menu, palette et Studio · ${a() === "sombre" ? "sombre" : "clair"}${d() ? "" : " (système)"}`,
		mots: [
			"mode sombre",
			"clair",
			"nuit",
			"couleurs"
		],
		icone: "theme",
		executer: () => G(`Thème ${c()}.`)
	}), r.ajouter({
		id: "mouvement",
		titre: J() ? "Rallumer les animations" : "Réduire les animations",
		groupe: "Affichage",
		texte: () => (J() ? "Mouvement réduit en ce moment" : "Mouvement complet en ce moment") + (q()?.system ? " · le système en demande moins" : ""),
		mots: [
			"mouvement réduit",
			"animations",
			"prefers-reduced-motion",
			"accessibilité"
		],
		icone: "mouvement",
		disponible: () => !!q() && !y(),
		executer: () => {
			let e = q();
			J() ? (e.reduit && e.reduire?.(!1), J() && e.set(!0)) : (e.force && e.set(!1), J() || e.reduire?.(!0)), G(J() ? "Mouvement réduit." : "Animations rallumées.");
		}
	});
	for (let e of I({ dire: G })) r.ajouter(e);
	if (r.ajouter({
		id: "lien",
		titre: "Copier le lien de cette page",
		groupe: "Page",
		texte: () => location.href.replace(/^https?:\/\//, ""),
		mots: [
			"url",
			"adresse",
			"partager"
		],
		icone: "lien",
		executer: async () => G(await K(location.href) ? "Lien copié." : "Copie refusée par le navigateur.")
	}), v !== "studio-effet.html") {
		let e = i.filter((e) => e.accesStudio === "réglages" && (e.exemple === v || function(e) {
			try {
				return !!document.querySelector(e);
			} catch {
				return !1;
			}
		}(e.selecteur)));
		for (let t of e) r.ajouter({
			id: `studio:${t.id}`,
			titre: `Ouvrir dans le Studio : ${t.nom}`,
			groupe: "Page",
			texte: "Régler l'effet en direct : inspecteur, courbes, attributs",
			mots: [
				"studio",
				"régler",
				t.id
			],
			icone: "studio",
			executer: () => l(`studio-effet.html?effet=${t.id}`)
		});
	}
	let p = m(v, -1), f = m(v, 1);
	return r.ajouter({
		id: "precedente",
		titre: "Aller à la page précédente",
		groupe: "Aller",
		texte: p.name,
		raccourci: y() ? "Maj+Gauche" : void 0,
		mots: ["précédent", "retour"],
		icone: "precedente",
		executer: () => l(p.href)
	}), r.ajouter({
		id: "suivante",
		titre: "Aller à la page suivante",
		groupe: "Aller",
		texte: f.name,
		raccourci: y() ? "Maj+Droite" : void 0,
		mots: ["suivant"],
		icone: "suivante",
		executer: () => l(f.href)
	}), e.ouvrirMenu && r.ajouter({
		id: "menu",
		titre: "Menu des pages",
		groupe: "Aller",
		texte: "Les pages par groupe : Studio, Effets, Interfaces…",
		mots: ["pages", "navigation"],
		icone: "menu",
		executer: () => e.ouvrirMenu()
	}), r.ajouter({
		id: "presentation",
		titre: y() ? "Quitter le mode présentation" : "Mode présentation",
		groupe: "Affichage",
		texte: "Animations, sans débogage ; Maj + ← → entre les démos",
		raccourci: y() ? "Maj+Echap" : void 0,
		mots: ["conférence", "télécommande"],
		icone: "presentation",
		executer: () => t(!y())
	}), r.ajouter({
		id: "debogage",
		titre: "Débogage",
		groupe: "Page",
		texte: "Fil de fer, grille, capture vidéo",
		mots: ["debug", "fil de fer"],
		icone: "debogage",
		executer: () => S(U ?? document.body)
	}), r;
}
function X(e, t) {
	let n = [], a = Object.fromEntries(v.map((e) => [e.id, e.nom]));
	for (let r of Y(e).lister()) n.push({
		id: `cmd:${r.id}`,
		genre: "commande",
		titre: r.titre,
		texte: k(r),
		mots: [...r.mots ?? [], r.groupe],
		touches: r.raccourci ? l(r.raccourci, t) : void 0,
		etiquette: r.groupe,
		icone: r.icone ?? "effet",
		commande: r
	});
	for (let e of p()) {
		let t = e.id.startsWith("effet:"), r = t ? i.find((t) => t.id === e.effet) : void 0, v = r?.moteurOptionnel ? `${r.moteurOptionnel} en option` : r?.repliWebGPU ? "Fonctionne sans WebGPU" : void 0;
		n.push({
			id: e.id,
			genre: t ? "effet" : "page",
			titre: e.nom,
			texte: e.texte,
			mots: e.mots,
			etiquette: v ?? a[e.groupe],
			icone: t ? "effet" : "page",
			href: e.href
		});
	}
	let m = /* @__PURE__ */ new Set();
	for (let e of i) for (let t of e.attributs) {
		if (m.has(t)) continue;
		m.add(t);
		let i = r(e);
		n.push({
			id: `attr:${t}`,
			genre: "attribut",
			titre: t,
			texte: `${e.nom} · ${u[e.categorie]}`,
			mots: [e.nom, e.id],
			etiquette: e.accesStudio === "réglages" ? "Studio" : i?.libelle,
			icone: "attribut",
			href: i?.href ?? e.exemple ?? "presse.html"
		});
	}
	return n;
}
function e(e, t) {
	if (H?.open) return Q();
	$(e, t);
}
function Q() {
	H?.open && H.close();
}
function $(e, t) {
	let n = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
	U = t, f(), document.querySelector(".pages-pop:popover-open")?.hidePopover();
	let r = H ??= function() {
		let e = document.createElement("style");
		e.textContent = V, document.head.append(e);
		let t = document.createElement("dialog");
		return t.className = "pal", t.setAttribute("aria-labelledby", "pal-titre"), t.innerHTML = `<h2 id="pal-titre" class="sr">Palette de commandes</h2>
<div class="pal-champ">${z("chercher", 20)}
  <input id="pal-q" type="text" role="combobox" aria-label="Rechercher une page, un effet, un attribut ou une commande" aria-expanded="true" aria-controls="pal-liste" aria-autocomplete="list" aria-haspopup="listbox"
    autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-describedby="pal-aide" placeholder="Pages, effets, attributs, commandes…" />
  <kbd aria-hidden="true">Échap</kbd>
</div>
<div class="pal-liste" id="pal-liste" role="listbox" aria-label="Résultats"></div>
<p class="pal-vide" hidden></p>
<div class="pal-pied" id="pal-aide"><span><kbd>↑</kbd><kbd>↓</kbd> choisir</span><span><kbd>Entrée</kbd> ouvrir</span><span><kbd>Échap</kbd> fermer</span><span class="sr">; recherche sans accents, une faute tolérée.</span></div>
<p class="sr" role="status" aria-live="polite" aria-atomic="true" id="pal-annonce"></p>`, document.body.append(t), t;
	}(), i = r.querySelector("#pal-q"), a = r.querySelector("#pal-liste"), v = r.querySelector(".pal-vide"), m = r.querySelector("#pal-annonce"), c = X(e, n), l = [], p = -1, d = 0, u = (e, t = !0) => {
		if (!l.length) {
			p = -1, i.removeAttribute("aria-activedescendant");
			return;
		}
		p = (e + l.length) % l.length, l.forEach((e, t) => e.el.setAttribute("aria-selected", String(t === p)));
		let n = l[p].el;
		i.setAttribute("aria-activedescendant", n.id), t && n.scrollIntoView({ block: "nearest" });
	}, y = () => {
		let e = i.value, t = function(e, t) {
			let n = (e) => ({
				titre: e.titre,
				mots: e.mots,
				texte: e.texte
			});
			if (!e.trim()) {
				let e = new Map(t.map((e) => [e.id, e]));
				return [{
					genre: "recents",
					liste: j().map((t) => e.get(t)).filter((e) => !!e).map((e) => ({
						item: e,
						positions: []
					}))
				}, ...[
					"commande",
					"page",
					"effet"
				].map((e) => ({
					genre: e,
					liste: t.filter((t) => t.genre === e).map((e) => ({
						item: e,
						positions: []
					}))
				}))].filter((e) => e.liste.length);
			}
			return [
				"commande",
				"page",
				"effet",
				"attribut"
			].map((r) => {
				let i = O(e, t.filter((e) => e.genre === r), n, ee[r]);
				return {
					genre: r,
					liste: i.map((e) => ({
						item: e.item,
						positions: e.positions
					})),
					meilleur: i[0]?.score ?? -1e400
				};
			}).filter((e) => e.liste.length).sort((e, t) => t.meilleur - e.meilleur);
		}(e, c), n = 0;
		l = [], a.innerHTML = t.map((e, t) => {
			let r = e.liste.map(({ item: t, positions: r }) => {
				let i = `pal-o-${n++}`, a = function(e, t) {
					let n = new Set(t), r = [];
					for (let t = 0; t < e.length; t++) {
						let i = n.has(t), a = r[r.length - 1];
						a && a.marque === i ? a.texte += e[t] : r.push({
							texte: e[t],
							marque: i
						});
					}
					return r;
				}(t.titre, r).map((e) => e.marque ? `<mark>${B(e.texte)}</mark>` : B(e.texte)).join(""), v = t.commande?.disponible && !t.commande.disponible(), m = t.touches ? t.touches.map((e) => `<kbd>${B(e)}</kbd>`).join("") : t.etiquette ? B(t.etiquette) : "";
				return `<div role="option" id="${i}" class="pal-o" data-id="${B(t.id)}" aria-selected="false"${v ? " aria-disabled=\"true\"" : ""}><span class="pal-i">${z(e.genre === "recents" ? "recent" : t.icone)}</span><span class="pal-t"><span class="pal-nom">${a}</span>${t.texte ? `<span class="pal-d">${B(t.texte)}</span>` : ""}</span><span class="pal-x" aria-hidden="true">${m}</span></div>`;
			}).join("");
			return `<div role="group" aria-labelledby="pal-g-${t}"><div role="presentation" class="pal-g" id="pal-g-${t}">${L[e.genre]}</div>${r}</div>`;
		}).join("");
		let r = new Map(c.map((e) => [e.id, e]));
		l = [...a.querySelectorAll("[role=\"option\"]")].map((e) => ({
			el: e,
			item: r.get(e.dataset.id)
		})), v.hidden = l.length > 0, v.textContent = l.length ? "" : `Rien pour « ${e.trim()} ». Essayez un nom de page, d'effet ou un attribut (data-goo).`, i.setAttribute("aria-expanded", String(l.length > 0)), u(0), clearTimeout(d), d = window.setTimeout(() => {
			m.textContent = l.length ? `${l.length} résultat${l.length > 1 ? "s" : ""}${e.trim() ? "" : ", récents et commandes d'abord"}. Flèches pour choisir, Entrée pour ouvrir.` : v.textContent;
		}, e ? 350 : 60);
	}, h = async (t, n = !1) => {
		let r = l[t];
		if (r && r.el.getAttribute("aria-disabled") !== "true") {
			if (function(e, t) {
				let n = [e, ...j(t).filter((t) => t !== e)].slice(0, 8);
				return s(b.navRecents, n, t), n;
			}(r.item.id), r.item.commande) Q(), await r.item.commande.executer();
			else if (r.item.href) {
				let t = e.base + r.item.href;
				n ? (open(t, "_blank", "noopener"), Q()) : location.href = t;
			}
		}
	};
	i.oninput = () => y(), i.onkeydown = (e) => {
		if (e.isComposing) return;
		let t = n ? e.metaKey : e.ctrlKey;
		e.key === "ArrowDown" ? (e.preventDefault(), u(p + 1)) : e.key === "ArrowUp" ? (e.preventDefault(), u(p - 1)) : e.key === "PageDown" ? (e.preventDefault(), u(Math.min(l.length - 1, p + 5))) : e.key === "PageUp" ? (e.preventDefault(), u(Math.max(0, p - 5))) : e.key === "Enter" ? (e.preventDefault(), h(p, t)) : e.key === "Escape" ? (e.preventDefault(), i.value ? (i.value = "", y()) : Q()) : e.key === "Tab" && e.preventDefault();
	}, r.onkeydown = (e) => {
		e.key.toLowerCase() === "k" && (n ? e.metaKey : e.ctrlKey) && !e.shiftKey && (e.preventDefault(), Q()), e.stopPropagation();
	}, r.onkeyup = (e) => e.stopPropagation(), a.onpointermove = (e) => {
		let t = e.target.closest("[role=\"option\"]"), n = l.findIndex((e) => e.el === t);
		n >= 0 && n !== p && u(n, !1);
	}, a.onclick = (e) => {
		let t = e.target.closest("[role=\"option\"]"), n = l.findIndex((e) => e.el === t);
		n >= 0 && h(n, e.metaKey || e.ctrlKey);
	}, a.onmousedown = (e) => e.preventDefault(), r.onclick = (e) => {
		e.target === r && Q();
	}, r.oncancel = (e) => {
		i.value && (e.preventDefault(), i.value = "", y());
	}, r.onclose = () => {
		clearTimeout(d);
		let e = U;
		U = null, e?.isConnected && e.focus({ preventScroll: !0 });
	}, i.value = "", c = X(e, n), y(), r.showModal(), i.focus();
}
export { e as basculerPalette, $ as ouvrir };
