import { a as e, c as t, r as n, t as r } from "./gesture-rqiOcv5R.js";
// src/presse/cimaise.ts
var i = [
	"glisse",
	"rideau",
	"profondeur",
	"fondu"
], a = [
	"gauche-droite",
	"droite-gauche",
	"haut-bas",
	"bas-haut"
], o = [
	"gauche",
	"droite",
	"haut",
	"bas"
], s = [
	"droite",
	"gauche",
	"bas"
], c = {
	effet: "glisse",
	sens: "gauche-droite",
	duree: .9,
	flou: 14,
	menu: "gauche",
	vignette: 56,
	rangs: 1,
	texte: "droite",
	largeur: 360,
	cadre: "contenir",
	marge: 0,
	molette: "auto"
}, l = (e, t, n) => Math.min(n, Math.max(t, e)), u = (e, t, n, r) => {
	let i = Number.parseFloat((e ?? "").replace(",", "."));
	return Number.isFinite(i) ? l(i, n, r) : t;
}, d = (e, t, n) => t.includes(e) ? e : n;
function f(e) {
	return {
		effet: d(e.cimaise, i, c.effet),
		sens: d(e.cimaiseSens, a, c.sens),
		duree: u(e.cimaiseDuree, c.duree, .2, 3),
		flou: u(e.cimaiseFlou, c.flou, 0, 40),
		menu: d(e.cimaiseMenu, o, c.menu),
		vignette: u(e.cimaiseVignette, c.vignette, 40, 160),
		rangs: Math.round(u(e.cimaiseRangs, c.rangs, 1, 4)),
		texte: d(e.cimaiseTexte, s, c.texte),
		largeur: u(e.cimaiseLargeur, c.largeur, 200, 640),
		cadre: d(e.cimaiseCadre, ["contenir", "couvrir"], c.cadre),
		marge: u(e.cimaiseMarge, c.marge, 0, 160),
		molette: d(e.cimaiseMolette, [
			"auto",
			"oui",
			"non"
		], c.molette)
	};
}
function p(e, t, n) {
	let r = [["scene"]], i = ["minmax(0, 1fr)"], a = ["minmax(0, 1fr)"], o = (e, t, n) => {
		e === "gauche" || e === "droite" ? (r = r.map((n) => e === "gauche" ? [t, ...n] : [...n, t]), i[e === "gauche" ? "unshift" : "push"](n)) : (r[e === "haut" ? "unshift" : "push"](r[0].map(() => t)), a[e === "haut" ? "unshift" : "push"](n));
	};
	return n ? (o(e === "haut" ? "haut" : "bas", "menu", "var(--cimaise-menu)"), o("bas", "texte", "fit-content(42%)")) : (o(t, "texte", t === "bas" ? "fit-content(42%)" : "min(var(--cimaise-largeur), 40%)"), o(e, "menu", "var(--cimaise-menu)")), {
		zones: r.map((e) => `"${e.join(" ")}"`).join(" "),
		colonnes: i.join(" "),
		lignes: a.join(" ")
	};
}
function m(e, t, n, r) {
	let i = Math.min(1, Math.abs(t)), a = -n * l(t, -1, 1), o = 1, s = 1, c = 0, u = 1;
	e === "glisse" ? s = r ? 1 - .6 * i : 1 : e === "fondu" ? (a *= .04, s = 1 - i) : e === "profondeur" ? (a *= .22, o = t > 0 ? 1 - .3 * i : 1 + .35 * i, s = (1 - i) ** (t > 0 ? 1 : 1.6)) : (t > 0 == n > 0 ? u = 1 - i : c = i, a *= .12);
	let d = (e, t) => l((e - .5 - t) / o + .5, 0, 1);
	return {
		decalage: a,
		echelle: o,
		opacite: s,
		flou: r ? i : 0,
		rogne: [
			d(c, a),
			1 - d(u, a),
			d(0, 0)
		]
	};
}
var h = class {
	places = /* @__PURE__ */ new Map();
	but = 0;
	constructor(e) {
		this.places.set(0, e);
	}
	get photo() {
		return this.places.get(this.but);
	}
	met(e, t) {
		for (let [e, n] of this.places) n === t && this.places.delete(e);
		this.places.set(e, t);
	}
	vue = (e, t) => Math.abs(e - t) < 1 && this.places.has(e);
	vers(e, t, n) {
		for (let [t, r] of this.places) if (r === e && this.vue(t, n)) return this.but = t;
		let r = this.but + t;
		for (; this.vue(r, n);) r += t;
		return this.met(r, e), this.but = r;
	}
	voisines(e, t, n) {
		for (let [r, i] of [[this.but - 1, e], [this.but + 1, t]]) !this.vue(r, n) && ![...this.places].some(([e, t]) => t === i && (e === this.but || this.vue(e, n))) && this.met(r, i);
	}
	ranger() {
		let e = this.photo;
		this.places.clear(), this.places.set(this.but, e);
	}
}, ee = "\n.cimaise-prete { position: relative; isolation: isolate; display: grid; overflow: hidden; --cimaise-menu: calc(var(--cimaise-vignette) * var(--cimaise-rangs) + 3px * (var(--cimaise-rangs) - 1)); }\n.cimaise-prete > :is(ul, ol), .cimaise-prete > :is(ul, ol) > li, .cimaise-prete :is(figure, picture) { display: contents; }\n.cimaise-scene { grid-area: scene; background: var(--cimaise-fond, transparent); cursor: grab; user-select: none; -webkit-user-select: none; }\n.cimaise-scene:active { cursor: grabbing; }\n.cimaise-photo { grid-area: scene; z-index: 1; box-sizing: border-box; width: 100%; height: 100%; min-height: 0; max-width: none; margin: 0; padding: var(--cimaise-marge); object-fit: contain; pointer-events: none; visibility: hidden; }\n.cimaise-couvre > :is(ul, ol) .cimaise-photo { object-fit: cover; }\n.cimaise-panneau { grid-area: texte; z-index: 2; background: var(--cimaise-panneau, transparent); }\n.cimaise-legende { grid-area: texte; z-index: 3; box-sizing: border-box; min-height: 0; margin: 0; padding: clamp(16px, 2vw, 32px); overflow-y: auto; overscroll-behavior: contain; color: var(--cimaise-encre, inherit); opacity: 0; visibility: hidden; filter: blur(6px); transition: opacity 140ms ease-out, filter 140ms ease-out, visibility 0s 140ms; }\n.cimaise-legende.cimaise-la { opacity: 1; visibility: visible; filter: none; transition: opacity 300ms cubic-bezier(.23,1,.32,1) var(--cimaise-attente), filter 300ms cubic-bezier(.23,1,.32,1) var(--cimaise-attente), visibility 0s var(--cimaise-attente); }\n.cimaise-net .cimaise-legende { transition: none; }\n.cimaise-menu { grid-area: menu; z-index: 3; display: grid; gap: 3px; grid-template-columns: repeat(var(--cimaise-rangs), var(--cimaise-vignette)); grid-auto-rows: calc(var(--cimaise-vignette) * 1.25); align-content: safe center; min-width: 0; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; background: var(--cimaise-reglette, transparent); }\n.cimaise-couche > .cimaise-menu { grid-template-columns: none; grid-template-rows: repeat(var(--cimaise-rangs), var(--cimaise-vignette)); grid-auto-rows: auto; grid-auto-flow: column; grid-auto-columns: max(44px, calc(var(--cimaise-vignette) * .8)); align-content: normal; justify-content: safe center; overflow: auto hidden; }\n.cimaise-menu button { display: block; padding: 0; border: 0; background: none; cursor: pointer; }\n.cimaise-menu img { display: block; width: 100%; height: 100%; object-fit: cover; opacity: .32; transition: opacity 180ms ease-out; }\n.cimaise-menu [aria-current] img { opacity: 1; }\n.cimaise-menu button:focus-visible { outline: 3px solid var(--cimaise-accent, currentColor); outline-offset: -3px; }\n@media (hover: hover) and (pointer: fine) { .cimaise-menu button:not([aria-current]):hover img { opacity: .75; } }\n@media (prefers-reduced-motion: reduce) { .cimaise-legende { filter: none; } }\n", g = !1, _ = /* @__PURE__ */ new WeakMap(), v = (e) => _.get(e);
function y(i) {
	let a = _.get(i);
	if (a) return a;
	let o = i.querySelector(":scope > ul, :scope > ol"), s = [...o?.children ?? []].flatMap((e) => {
		let t = e.querySelector("img");
		return t ? [{
			el: e,
			img: t,
			src: t.getAttribute("src"),
			legende: e.querySelector("figcaption")
		}] : [];
	});
	if (!o || !s.length) return null;
	if (!g) {
		g = !0;
		let e = document.createElement("style");
		e.dataset.presse = "cimaise", e.textContent = ee, document.head.append(e);
	}
	let c = new AbortController(), { signal: u } = c, d = matchMedia("(prefers-reduced-motion: reduce)"), v = s.length, y = f(i.dataset), b = new h(0), x = new n(0, void 0, "espace", 5e-4), S = 0, C = -1, w = 0, T = 0, E = !1, D = i.clientWidth > 0 && i.clientWidth < 760, O = (e) => Object.assign(document.createElement("div"), { className: e }), k = O("cimaise-scene"), A = O("cimaise-panneau"), j = O("cimaise-menu");
	j.setAttribute("role", "toolbar"), j.setAttribute("aria-label", "Choisir une photo");
	let M = s.map(({ img: e, legende: t, src: n }, r) => {
		let i = document.createElement("button");
		i.type = "button", i.setAttribute("aria-label", t?.querySelector("h2, h3, h4, strong")?.textContent?.trim() || e.alt || `Photo ${r + 1}`);
		let a = new Image();
		return a.alt = "", a.loading = "lazy", a.decoding = "async", a.draggable = !1, n && (a.src = n), i.append(a), i.addEventListener("click", (e) => W(r, e.detail > 0), { signal: u }), i;
	});
	j.append(...M);
	for (let e of s) e.img.classList.add("cimaise-photo"), e.legende?.classList.add("cimaise-legende");
	let N = () => y.sens === "haut-bas" || y.sens === "bas-haut", P = () => y.sens === "gauche-droite" || y.sens === "haut-bas" ? 1 : -1, F = () => y.molette === "oui" || y.molette === "auto" && document.documentElement.scrollHeight <= innerHeight + 4, I = /* @__PURE__ */ new Set();
	function L() {
		let e = P(), t = N() ? "Y" : "X", n = d.matches ? "fondu" : y.effet, r = /* @__PURE__ */ new Set();
		for (let [i, a] of b.places) {
			let o = i - x.x;
			if (Math.abs(o) >= 1) continue;
			r.add(a);
			let { style: c } = s[a].img, l = m(n, o, e, i !== S), [u, f, p] = l.rogne.map((e) => `${(e * 100).toFixed(3)}%`), h = d.matches ? 0 : l.flou * y.flou;
			c.visibility = "visible", c.zIndex = o < 0 ? "2" : "1", c.transform = o === 0 ? "" : `translate${t}(${d.matches ? 0 : (l.decalage * 100).toFixed(3)}%) scale(${l.echelle.toFixed(4)})`, c.opacity = o === 0 ? "" : l.opacite.toFixed(3), c.filter = h > .2 ? `blur(${h.toFixed(1)}px)` : "", c.clipPath = o === 0 ? "" : N() ? `inset(${u} ${p} ${f} ${p})` : `inset(${p} ${f} ${p} ${u})`;
		}
		for (let e of I) r.has(e) || s[e].img.removeAttribute("style");
		I = r;
	}
	let R = (e) => {
		let t = x.pas(l((e - T) / 1e3, 0, .05));
		T = e, L(), w = t ? requestAnimationFrame(R) : 0, !t && x.repos && z();
	}, te = () => {
		w ||= (T = performance.now(), requestAnimationFrame(R));
	};
	function z() {
		S = b.but, b.ranger(), L();
		for (let e of [
			0,
			1,
			-1
		]) V((C + e + v) % v);
	}
	let B = /* @__PURE__ */ new Set();
	function V(e) {
		let { img: t } = s[e], n = t.dataset.cimaiseGrand;
		if (!E || !n || B.has(e)) return;
		B.add(e);
		let r = new Image();
		r.src = n, r.decode().then(() => {
			u.aborted || (t.src = n);
		}, () => B.delete(e));
	}
	function H(e, t) {
		if (e === C) return;
		let n = C < 0;
		C = e, i.classList.toggle("cimaise-net", !t), s.forEach((t, n) => {
			t.el.inert = n !== e, t.legende?.classList.toggle("cimaise-la", n === e);
		}), M.forEach((t, n) => {
			t.tabIndex = n === e ? 0 : -1, n === e ? t.setAttribute("aria-current", "true") : t.removeAttribute("aria-current");
		}), U(t), V(e), n || i.dispatchEvent(new CustomEvent("cimaise:change", {
			bubbles: !0,
			detail: { index: e }
		}));
	}
	function U(e) {
		let t = M[C];
		j.scrollTo({
			top: t.offsetTop - j.offsetTop - (j.clientHeight - t.offsetHeight) / 2,
			left: t.offsetLeft - j.offsetLeft - (j.clientWidth - t.offsetWidth) / 2,
			behavior: e && !d.matches ? "smooth" : "auto"
		});
	}
	function W(e, t = !1, n = e > C ? 1 : -1) {
		if (!s[e] || e === C) return;
		let r = b.vers(e, n, x.x);
		H(e, t), t ? (x.regle({
			reponse: d.matches ? .22 : y.duree,
			rebond: 0
		}).vers(r), te()) : (cancelAnimationFrame(w), w = 0, x.pose(r), z());
	}
	let G = (e, t = !1) => W((C + e + v) % v, t, e);
	j.addEventListener("keydown", (e) => {
		let t = y.rangs, n = {
			ArrowRight: C + 1,
			ArrowLeft: C - 1,
			ArrowDown: C + t,
			ArrowUp: C - t,
			Home: 0,
			End: v - 1
		}[e.key];
		n === void 0 || e.ctrlKey || e.metaKey || e.altKey || (e.preventDefault(), W(l(n, 0, v - 1)), M[C].focus({ preventScroll: !0 }));
	}, { signal: u });
	let K = new e(), q = null, J = (e, t) => P() * (N() ? t : e) / ((N() ? k.clientHeight : k.clientWidth) || 1);
	k.addEventListener("pointerdown", (e) => {
		q && !e.isPrimary && Y(e), e.button !== 0 || v < 2 || q || !e.isPrimary || e.pointerType === "touch" && k.style.touchAction === "auto" || (q = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			p: x.x
		}, k.setPointerCapture(e.pointerId), K.reset(), K.addEvent(e), b.voisines((C - 1 + v) % v, (C + 1) % v, x.x), x.tiens(x.x, 0));
	}, { signal: u }), k.addEventListener("pointermove", (e) => {
		if (e.pointerId !== q?.id) return;
		K.addEvent(e);
		let t = q.p + J(e.clientX - q.x, e.clientY - q.y);
		x.tiens(l(t, b.places.has(b.but - 1) ? b.but - 1 : b.but - .08, b.places.has(b.but + 1) ? b.but + 1 : b.but + .08)), L();
	}, { signal: u });
	let Y = (e) => {
		let n = e.type !== "pointerup";
		q = null;
		let i = n ? 0 : J(...K.get(e.timeStamp)), a = t(x.x, i, r.rapide) - b.but, o = b.but + (Math.abs(a) > .3 ? Math.sign(a) : 0);
		!n && b.places.has(o) && (b.but = o), H(b.photo, !0), x.regle({
			reponse: Math.min(y.duree, .6),
			rebond: 0
		}).lacher(i, b.but), te();
	};
	for (let e of ["pointerup", "pointercancel"]) k.addEventListener(e, (e) => {
		e.pointerId === q?.id && Y(e);
	}, { signal: u });
	for (let e of ["selectstart", "dragstart"]) k.addEventListener(e, (e) => e.preventDefault(), { signal: u });
	let X = 0, Z = 0;
	i.addEventListener("wheel", (e) => {
		if (e.ctrlKey || !F() || q) return;
		let t = e.target.closest(".cimaise-menu, .cimaise-legende");
		t && (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1) || (e.preventDefault(), e.timeStamp < Z || (X += (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 33 : 1), Math.abs(X) < 50 || (G(X > 0 ? 1 : -1, !0), X = 0, Z = e.timeStamp + 220)));
	}, {
		passive: !1,
		signal: u
	});
	let Q = () => {
		let e = (visualViewport?.scale ?? 1) > 1.01;
		k.style.touchAction = e || N() && !F() ? "auto" : F() ? "pinch-zoom" : "pan-y pinch-zoom";
	};
	visualViewport?.addEventListener("resize", Q, { signal: u });
	let $ = () => {
		y = f(i.dataset);
		let e = p(y.menu, y.texte, D), { style: t } = i;
		t.gridTemplateAreas = e.zones, t.gridTemplateColumns = e.colonnes, t.gridTemplateRows = e.lignes;
		let n = D ? 1 : y.rangs;
		for (let [e, r] of [
			["vignette", `${D ? Math.min(y.vignette, 64) : y.vignette}px`],
			["rangs", n],
			["largeur", `${y.largeur}px`],
			["marge", `${D ? Math.min(y.marge, 16) : y.marge}px`],
			["attente", `${Math.round(y.duree * 380)}ms`]
		]) t.setProperty(`--cimaise-${e}`, String(r));
		let r = D || y.menu === "haut" || y.menu === "bas";
		i.classList.toggle("cimaise-couche", r), i.classList.toggle("cimaise-couvre", y.cadre === "couvrir"), j.setAttribute("aria-orientation", r ? "horizontal" : "vertical"), Q(), L(), C >= 0 && U(!1);
	}, ne = new ResizeObserver(() => {
		i.clientWidth && (D = i.clientWidth < 760, $());
	}), re = new IntersectionObserver(([e]) => {
		e?.isIntersecting && !E && (E = !0, w || z());
	});
	i.prepend(j, k, A), i.classList.add("cimaise-prete"), $(), H(0, !1), ne.observe(i), re.observe(i);
	let ie = {
		aller: (e, t) => W(e, t),
		avancer: G,
		regler: $,
		etat: () => ({
			photo: C,
			pose: !w && !q
		}),
		detruire() {
			c.abort(), cancelAnimationFrame(w), ne.disconnect(), re.disconnect();
			for (let e of [
				j,
				k,
				A
			]) e.remove();
			for (let e of s) e.el.inert = !1, e.img.classList.remove("cimaise-photo"), e.img.removeAttribute("style"), e.legende?.classList.remove("cimaise-legende", "cimaise-la");
			i.classList.remove("cimaise-prete", "cimaise-couche", "cimaise-couvre", "cimaise-net"), i.removeAttribute("style"), _.delete(i);
		}
	};
	return _.set(i, ie), ie;
}
function b(e = document) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e.querySelectorAll("[data-cimaise]")) {
		let e = y(n);
		e && t.set(n, e);
	}
	return t;
}
export { c as DEFAUTS, h as Tapis, y as armerCimaise, v as controleCimaise, b as initCimaise, f as lireReglages, m as poser, p as trame };
