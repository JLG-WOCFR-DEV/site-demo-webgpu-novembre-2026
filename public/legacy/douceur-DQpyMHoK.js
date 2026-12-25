import { n as e } from "./courbes-BFQ9Xifq.js";
// src/presse/douceur.ts
var t = [
	"subtil",
	"expressif",
	"non"
], n = [
	"aucune",
	"subtil",
	"expressif"
], r = [
	"appui",
	"entree",
	"survol",
	"cascade",
	"revele",
	"onglets",
	"flou",
	"maintien"
], i = {
	subtil: [
		"appui",
		"entree",
		"survol"
	],
	expressif: [
		"appui",
		"entree",
		"survol",
		"cascade",
		"revele",
		"onglets",
		"flou"
	]
}, a = {
	appui: 160,
	echelleAppui: .97,
	duree: 220,
	echelleEntree: .95,
	sortie: .7,
	survol: 150,
	pas: 50,
	pasMin: 30,
	pasMax: 80,
	cascadeMax: 8,
	revele: 640,
	maintien: 2e3,
	relache: 200,
	onglets: 250,
	flou: 200,
	flouPx: 2,
	flouOpacite: .7,
	doubleActivation: 4e3
}, o = {
	appui: "button, a[href], [role=\"button\"], summary",
	survol: "button, [role=\"button\"], a[href]",
	entree: "[popover], dialog",
	cascade: "ul, ol",
	revele: "figure img, figure picture, figure video",
	onglets: "[role=\"tablist\"]",
	flou: "output, [aria-live=\"polite\"]",
	maintien: ""
}, s = "kbd, input, textarea, select, canvas, [contenteditable]:not([contenteditable=\"false\"]), [data-douceur-copie]", c = {
	"data-douceur-duree": "--douceur-duree",
	"data-douceur-pas": "--douceur-pas",
	"data-douceur-courbe": "--douceur-courbe",
	"data-douceur-courbe-sortie": "--douceur-courbe-sortie"
}, l = (e, t) => {
	let n = e.getAttribute(t);
	return n === void 0 ? null : n;
};
function* u(e) {
	for (let t = e; t && typeof t.getAttribute == "function"; t = t.parentNode) yield t;
}
function d(e, t = null) {
	for (let n of u(e)) {
		let e = l(n, "data-douceur");
		if (e === null) continue;
		let r = e.trim();
		return r === "non" || t === "aucune" ? null : t === "subtil" || t === "expressif" ? t : r === "expressif" ? "expressif" : "subtil";
	}
	return null;
}
var f = (e) => [...u(e)].some((e) => l(e, "data-douceur")?.trim() === "non");
function p(e, t = null) {
	let n = /* @__PURE__ */ new Set();
	if (t === "aucune" || f(e)) return n;
	let a = d(e, t);
	for (let t of r) {
		let r = null;
		for (let n of u(e)) {
			let e = l(n, `data-douceur-${t}`);
			if (e !== null) {
				r = e.trim() !== "non";
				break;
			}
		}
		(r ?? (a !== null && i[a].includes(t))) && n.add(t);
	}
	return n;
}
function m(e) {
	let t = Number.parseFloat(String(e ?? "").replace(",", "."));
	return Number.isFinite(t) ? Math.min(a.pasMax, Math.max(a.pasMin, t)) : a.pas;
}
function h(e) {
	let t = /^\s*(\d*[.,]?\d+)\s*(ms|s)?\s*$/i.exec(String(e ?? ""));
	if (!t) return null;
	let n = Number(t[1].replace(",", "."));
	return t[2]?.toLowerCase() === "s" ? n * 1e3 : n;
}
var g = (e, t = a.pas) => Math.min(Math.max(0, e), a.cascadeMax - 1) * t;
function _(e, t, n = 0) {
	if (!t) return "inset(50%)";
	let r = (e) => Math.max(0, Math.round(e * 10) / 10);
	return `inset(${r(t.top - e.top)}px ${r(e.right - t.right)}px ${r(e.bottom - t.bottom)}px ${r(t.left - e.left)}px${n ? ` round ${r(n)}px` : ""})`;
}
var v = null, y = null, b = [.../* @__PURE__ */ new Set([
	...Object.values(o).filter(Boolean),
	...r.map((e) => `[data-douceur-${e}]`),
	...Object.keys(c).map((e) => `[${e}]`)
])].join(", ");
function x(t = document) {
	if (v) return v.racines.add(t), S().then(() => v?.rafraichir()), v;
	let n = t.ownerDocument ?? t, i = n.documentElement, s = /* @__PURE__ */ new Map(), l = /* @__PURE__ */ new WeakMap(), u = /* @__PURE__ */ new WeakSet(), d = /* @__PURE__ */ new Set([t]), f = (() => {
		try {
			return performance.getEntriesByType("paint").length > 0;
		} catch {
			return !0;
		}
	})(), y = !0, x = globalThis.CSSStartingStyleRule !== void 0, C = matchMedia("(prefers-reduced-motion: reduce)"), w = () => i.toggleAttribute("data-douceur-reduit", C.matches);
	w(), C.addEventListener?.("change", w);
	let T = /* @__PURE__ */ new Set([
		"Shift",
		"Control",
		"Alt",
		"Meta",
		"CapsLock",
		"Fn"
	]), E = (e) => {
		T.has(e.key) || i.setAttribute("data-douceur-clavier", "");
	}, D = () => {
		i.hasAttribute("data-douceur-clavier") && i.removeAttribute("data-douceur-clavier");
	};
	n.addEventListener("keydown", E, !0), n.addEventListener("pointerdown", D, !0), n.addEventListener("pointermove", D, {
		capture: !0,
		passive: !0
	});
	let O = () => i.hasAttribute("data-douceur-clavier"), k = /* @__PURE__ */ new Set(), A = /* @__PURE__ */ new Set(), j = new IntersectionObserver((e) => {
		let t = [];
		for (let n of e) n.isIntersecting && (j.unobserve(n.target), t.push(n.target));
		t.length && N(t);
	}, { rootMargin: "0px 0px -100px 0px" }), M = (e) => {
		let t = s.get(e), n = m(getComputedStyle(e).getPropertyValue("--douceur-pas")), r = h(getComputedStyle(e).getPropertyValue("--douceur-duree")) ?? a.duree, i = (t?.micros.has("revele") ? a.revele : r) + (t?.micros.has("cascade") ? g(a.cascadeMax, n) : 0) + 60;
		setTimeout(() => e.setAttribute("data-douceur-fini", ""), i);
	};
	function N(e) {
		for (let t of e) k.delete(t), t.setAttribute("data-douceur-monte", ""), M(t);
	}
	let P = (e) => {
		let t = e.getBoundingClientRect();
		return t.bottom > 0 && t.top < innerHeight - Math.min(100, t.height / 2) && t.right > 0 && t.left < innerWidth;
	}, F = null, I = (e) => {
		F || (F = n.createElement("div"), F.className = "douceur-annonce", F.setAttribute("role", "status"), F.setAttribute("aria-live", "polite"), n.body.append(F)), F.textContent = "", requestAnimationFrame(() => F && (F.textContent = e));
	}, L = (e) => {
		if (l.has(e)) return l.get(e);
		let t = getComputedStyle(e), n = t.transitionDuration.split(",").some((e) => Number.parseFloat(e) > 0), r = t.animationName && t.animationName !== "none" ? "animation" : n && t.transitionProperty !== "scale, translate, opacity, filter, clip-path" ? "transition" : null;
		return l.set(e, r), r;
	}, R = (e, t) => {
		let n = /* @__PURE__ */ new Set();
		if (e.matches("kbd, input, textarea, select, canvas, [contenteditable]:not([contenteditable=\"false\"]), [data-douceur-copie]") || e.closest("[contenteditable]:not([contenteditable=\"false\"]), [data-douceur-copie], kbd")) return n;
		let r = e.hasAttribute("data-douceur");
		for (let i of t) {
			let t = e.getAttribute(`data-douceur-${i}`), a = !!o[i] && e.matches(o[i]), s = t !== null && t.trim() !== "non" && !r;
			(a || s) && (a && !s && (i === "survol" && e.matches("a[href]") && getComputedStyle(e).display === "inline" || i === "cascade" && (e.closest("nav, header, footer, [role='tablist'], [role='menu']") || e.children.length < 2)) || n.add(i));
		}
		return n;
	};
	function z(t) {
		let r = i.getAttribute("data-douceur-defaut"), o = [];
		t instanceof Element && t.matches(b) && o.push(t), o.push(...t.querySelectorAll(b));
		let l = o.map((t) => {
			{
				let n = t.style;
				if (n) for (let [r, i] of Object.entries(c)) {
					let a = t.getAttribute(r);
					if (a !== null) {
						if (r === "data-douceur-pas") n.setProperty(i, `${m(a)}ms`);
						else if (r === "data-douceur-duree") {
							let e = h(a);
							e !== null && n.setProperty(i, `${e}ms`);
						} else {
							let t = e(a);
							t && n.setProperty(i, t);
						}
					}
				}
			}
			let n = R(t, p(t, r));
			return n.size && L(t), n;
		});
		if (o.forEach((t, r) => function(t, r) {
			let o = s.get(t), c = o?.micros ?? /* @__PURE__ */ new Set();
			if (o && [...r].every((e) => c.has(e)) && r.size === c.size) return;
			if (o) {
				for (let e of o.nettoyer) e();
				s.delete(t), t.removeAttribute("data-douceur-actif");
				for (let e of ["data-douceur-monte", "data-douceur-fini"]) t.removeAttribute(e);
				j.unobserve(t);
			}
			if (!r.size) return;
			let l = L(t), d = new Set([...r].filter((e) => !l || e === "maintien" || e === "onglets" || e === "cascade")), p = t.firstElementChild;
			if (d.has("cascade") && p && L(p) && d.delete("cascade"), l && d.size < r.size && t.setAttribute("data-douceur-cede", l), !d.size) return;
			let m = {
				micros: d,
				nettoyer: []
			};
			if (s.set(t, m), d.has("maintien") && m.nettoyer.push(function(e) {
				e.hasAttribute("aria-description") || e.setAttribute("aria-description", "Maintenir deux secondes, ou activer deux fois, pour confirmer.");
				let t = 0, n = 0, r = !1, i = (t) => t ? e.setAttribute("data-douceur-maintien-etat", t) : e.removeAttribute("data-douceur-maintien-etat"), o = () => {
					clearTimeout(t), clearTimeout(n), n = 0, i("confirme"), I("Confirmé.");
					let r = new CustomEvent("douceur:confirme", {
						bubbles: !0,
						cancelable: !0
					});
					e.dispatchEvent(r), !r.defaultPrevented && e instanceof HTMLButtonElement && e.type === "submit" && e.form && e.form.requestSubmit(e), setTimeout(() => e.getAttribute("data-douceur-maintien-etat") === "confirme" && i(null), 1200);
				}, s = () => {
					e.matches(":disabled, [aria-disabled='true']") || (clearTimeout(t), r = !1, i("charge"), t = window.setTimeout(() => {
						r = !0, o();
					}, a.maintien));
				}, c = () => {
					clearTimeout(t), e.getAttribute("data-douceur-maintien-etat") === "charge" && (i(n ? "arme" : null), e.dispatchEvent(new CustomEvent("douceur:annule", { bubbles: !0 })));
				}, l = (e) => {
					e.button === 0 && s();
				}, u = (e) => {
					e.key !== "Enter" && e.key !== " " || e.repeat || s();
				}, d = (e) => {
					(e.key === "Enter" || e.key === " ") && c();
				}, f = (t) => {
					if (t.preventDefault(), t.stopImmediatePropagation(), r) r = !1;
					else {
						if (n) return o();
						i("arme"), I("Activez encore pour confirmer, ou maintenez."), n = window.setTimeout(() => {
							n = 0, e.getAttribute("data-douceur-maintien-etat") === "arme" && i(null);
						}, a.doubleActivation);
					}
				};
				e.addEventListener("pointerdown", l);
				for (let t of [
					"pointerup",
					"pointerleave",
					"pointercancel"
				]) e.addEventListener(t, c);
				return e.addEventListener("keydown", u), e.addEventListener("keyup", d), e.addEventListener("blur", c), e.addEventListener("click", f, !0), () => {
					clearTimeout(t), clearTimeout(n), e.removeEventListener("pointerdown", l);
					for (let t of [
						"pointerup",
						"pointerleave",
						"pointercancel"
					]) e.removeEventListener(t, c);
					e.removeEventListener("keydown", u), e.removeEventListener("keyup", d), e.removeEventListener("blur", c), e.removeEventListener("click", f, !0), i(null);
				};
			}(t)), d.has("onglets") && m.nettoyer.push(function(e) {
				let t = e.cloneNode(!0);
				for (let e of [t, ...t.querySelectorAll("*")]) {
					for (let t of [...e.attributes]) (t.name === "id" || t.name.startsWith("aria-") || t.name.startsWith("data-douceur") || t.name.startsWith("on") || t.name === "popovertarget" || t.name === "name") && e.removeAttribute(t.name);
					e.matches("a, button, [tabindex]") && e.setAttribute("tabindex", "-1");
				}
				t.setAttribute("aria-hidden", "true"), t.setAttribute("inert", ""), t.setAttribute("data-douceur-copie", "");
				let n = (n) => {
					t.style.left = `${e.offsetLeft}px`, t.style.top = `${e.offsetTop}px`, t.style.width = `${e.offsetWidth}px`, t.style.height = `${e.offsetHeight}px`;
					let r = e.querySelector("[aria-selected=\"true\"], [aria-current]:not([aria-current=\"false\"]), [aria-pressed=\"true\"]"), a = r && Number.parseFloat(getComputedStyle(r).borderTopLeftRadius) || 0, o = _(e.getBoundingClientRect(), r?.getBoundingClientRect() ?? null, a);
					n || t.setAttribute("data-douceur-sans", ""), t.style.clipPath = o, n && i.hasAttribute("data-douceur-reduit") && !O() && t.animate([{ opacity: 0 }, { opacity: 1 }], {
						duration: 160,
						easing: "ease-out"
					}), n || requestAnimationFrame(() => requestAnimationFrame(() => t.removeAttribute("data-douceur-sans")));
				};
				e.after(t), n(!1);
				let r = new MutationObserver(() => n(!0));
				r.observe(e, {
					subtree: !0,
					attributes: !0,
					attributeFilter: [
						"aria-selected",
						"aria-current",
						"aria-pressed"
					]
				});
				let a = new ResizeObserver(() => n(!1));
				return a.observe(e), () => {
					r.disconnect(), a.disconnect(), t.remove();
				};
			}(t)), d.has("flou") && m.nettoyer.push(function(e) {
				let t = !1, n = new MutationObserver(() => {
					t || O() || (t = !0, e.setAttribute("data-douceur-flou-etat", ""), getComputedStyle(e).filter, e.removeAttribute("data-douceur-flou-etat"), queueMicrotask(() => t = !1));
				});
				return n.observe(e, {
					childList: !0,
					characterData: !0,
					subtree: !0
				}), () => n.disconnect();
			}(t)), d.has("entree") && t.matches("[popover], dialog") && m.nettoyer.push(function(t) {
				let r = (e) => {
					if (e.newState !== "open") return;
					let r = e.source ?? (t.id ? n.querySelector(`[popovertarget="${CSS.escape(t.id)}"]`) : null);
					if (!r) return;
					let i = r.getBoundingClientRect(), a = i.top + i.height / 2 < innerHeight * .6 ? "top" : "bottom", o = i.left + i.width / 2, s = o < innerWidth / 3 ? "left" : o > innerWidth * 2 / 3 ? "right" : "center";
					t.style.setProperty("--douceur-origine", `${a} ${s}`);
				}, o = (n) => {
					if (x || n.newState !== "open" || O()) return;
					let r = i.hasAttribute("data-douceur-reduit");
					t.animate([{
						opacity: 0,
						...r ? {} : { scale: String(a.echelleEntree) }
					}, {
						opacity: 1,
						...r ? {} : { scale: "1" }
					}], {
						duration: a.duree,
						easing: e("ui-sortie") ?? "ease-out"
					});
				};
				return t.addEventListener("beforetoggle", r), t.addEventListener("toggle", o), () => {
					t.removeEventListener("beforetoggle", r), t.removeEventListener("toggle", o);
				};
			}(t)), [
				"entree",
				"cascade",
				"revele"
			].some((e) => d.has(e)) && !t.matches("[popover], dialog")) {
				let e = u.has(t) || y && !f;
				if (!e && P(t)) {
					t.setAttribute("data-douceur-actif", [...d].join(" ")), t.setAttribute("data-douceur-monte", ""), t.setAttribute("data-douceur-fini", "");
					return;
				}
				t.setAttribute("data-douceur-sans", ""), A.add(t), t.setAttribute("data-douceur-actif", [...d].join(" ")), e && O() && d.has("entree") && !d.has("revele") ? function(e) {
					e.setAttribute("data-douceur-sans", ""), e.setAttribute("data-douceur-monte", ""), e.setAttribute("data-douceur-fini", ""), requestAnimationFrame(() => requestAnimationFrame(() => e.removeAttribute("data-douceur-sans")));
				}(t) : e && P(t) ? k.add(t) : j.observe(t);
			} else t.setAttribute("data-douceur-actif", [...d].join(" "));
		}(t, l[r])), A.size || k.size) {
			i.offsetWidth;
			for (let e of A) e.removeAttribute("data-douceur-sans");
			A.clear(), N([...k]);
		}
	}
	function B() {
		for (let [e, t] of s) if (!e.isConnected) {
			for (let e of t.nettoyer) e();
			s.delete(e), j.unobserve(e);
		}
	}
	let V = [
		"data-douceur",
		...r.map((e) => `data-douceur-${e}`),
		...Object.keys(c)
	], H = (e) => {
		let t = /* @__PURE__ */ new Set();
		for (let r of e) if (r.type === "childList") {
			for (let e of r.addedNodes) if (e instanceof Element && !e.hasAttribute("data-douceur-copie")) {
				u.add(e);
				for (let t of e.querySelectorAll("*")) u.add(t);
				t.add(e);
			}
		} else r.type === "attributes" && r.target instanceof Element && t.add(r.attributeName === "data-douceur-defaut" ? n : r.target);
		if (t.size && B(), t.has(n)) z(n);
		else for (let e of t) z(e);
	}, U = new MutationObserver(H), W = () => v?.rafraichir(), G = {
		racines: d,
		rafraichir() {
			H(U.takeRecords()), B();
			for (let e of d) z(e);
		},
		micros: (e) => [...s.get(e)?.micros ?? []],
		detruire() {
			U.disconnect(), j.disconnect();
			for (let e of s.values()) for (let t of e.nettoyer) t();
			for (let e of s.keys()) for (let t of [
				"data-douceur-actif",
				"data-douceur-monte",
				"data-douceur-fini",
				"data-douceur-cede"
			]) e.removeAttribute(t);
			s.clear(), n.removeEventListener("keydown", E, !0), n.removeEventListener("pointerdown", D, !0), n.removeEventListener("pointermove", D, !0), C.removeEventListener?.("change", w), removeEventListener("douceur:niveau", W);
			for (let e of ["data-douceur-clavier", "data-douceur-reduit"]) i.removeAttribute(e);
			v = null;
		}
	};
	return v = G, addEventListener("douceur:niveau", W), S().then(() => {
		if (v === G) {
			U.observe(i, {
				subtree: !0,
				childList: !0,
				attributes: !0,
				attributeFilter: [...V, "data-douceur-defaut"]
			});
			for (let e of d) z(e);
			y = !1;
		}
	}), G;
}
function S() {
	return y ??= Promise.resolve({            }).catch((e) => console.warn("[douceur] feuille introuvable", e));
}
export { o as AUTO, n as CHOIX, a as DEFAUTS, s as EXCLUS, r as MICROS, t as NIVEAUX, i as PAR_NIVEAU, c as VARIABLES, f as dansNon, g as delaiCascade, x as initDouceur, p as microsDe, h as msDe, d as niveauDe, m as pasDe, _ as rognage };
