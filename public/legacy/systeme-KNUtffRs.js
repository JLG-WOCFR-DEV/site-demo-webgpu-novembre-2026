import { n as e } from "./look-BnXlF57J.js";
import { attributs as t, css as n, decoderSysteme as r } from "./variations-Beecriw1.js";
// src/presse/systeme.ts
var i = {
	archivo: () => [Promise.resolve({         })],
	bodoni: () => [Promise.resolve({                })],
	cormorant: () => [
		Promise.resolve({        }),
		Promise.resolve({        }),
		Promise.resolve({        })
	],
	plex: () => [
		Promise.resolve({        }),
		Promise.resolve({        }),
		Promise.resolve({        })
	]
}, a = /* @__PURE__ */ new Set();
function o(e) {
	let t = /* @__PURE__ */ new Set([
		e.typo.titre,
		e.typo.texte,
		"plex"
	]);
	return Promise.all([...t].filter((e) => !a.has(e)).flatMap((e) => (a.add(e), i[e]())));
}
var s = null;
function c(r, i = {}) {
	let a = i.doc ?? document, c = a.documentElement, l = a.querySelector("style[data-presse-systeme]");
	l || (l = a.createElement("style"), l.setAttribute("data-presse-systeme", ""), a.head.append(l)), l.textContent = n(r, {
		racine: ":root[data-systeme-actif]",
		commentaires: !1
	});
	let u = t(r);
	if (!s) {
		s = {};
		for (let e of [...Object.keys(u), "data-ps-dark"]) s[e] = c.getAttribute(e);
	}
	r.palette.sombre || c.removeAttribute("data-ps-dark");
	for (let [e, t] of Object.entries(u)) c.setAttribute(e, t);
	c.setAttribute("data-systeme-actif", r.nom);
	let d = i.look ?? !0;
	return typeof d == "function" ? d(r.look.nom, {
		grain: r.look.grain,
		vignette: r.look.vignette
	}) : d && e(r.look.nom, {
		grain: r.look.grain,
		vignette: r.look.vignette
	}), (i.polices ?? !0) && o(r).then(() => document.fonts.ready).then(() => dispatchEvent(new Event("resize"))), l;
}
function l(t = {}) {
	let n = t.doc ?? document, r = n.documentElement;
	if (n.querySelector("style[data-presse-systeme]")?.remove?.(), r.removeAttribute("data-systeme-actif"), s) for (let [e, t] of Object.entries(s)) t === null ? r.removeAttribute(e) : r.setAttribute(e, t);
	s = null;
	let i = t.look ?? !0, a = r.getAttribute("data-presse-look") ?? "neutre";
	typeof i == "function" ? i(a, {
		grain: Number(r.getAttribute("data-presse-grain") ?? NaN),
		vignette: Number(r.getAttribute("data-presse-vignette") ?? NaN)
	}) : i && e(a);
}
function u(e, t) {
	let n = new URLSearchParams(e).get("systeme") ?? t;
	return n ? r(n) : null;
}
function d() {
	if (typeof document > "u") return null;
	try {
		let e = u(location.search, document.documentElement.getAttribute("data-systeme"));
		return e && c(e), e;
	} catch (e) {
		return console.warn("[presse] système illisible (?systeme= ou data-systeme) :", e.message), null;
	}
}
export { c as appliquerSysteme, o as chargerPolices, d as initSysteme, l as retirerSysteme, u as systemeDemande };
