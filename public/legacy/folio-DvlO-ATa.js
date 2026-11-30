import { i as e, n as t, r as n, s as r } from "./gesture-Cs2Ab4zu.js";
// src/presse/folio.ts
var i = [
	"bande",
	"grille",
	"album"
], a = {
	bande: "Bande",
	grille: "Grille",
	album: "Album"
}, o = (e) => e.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim(), s = (e) => String(e).padStart(2, "0"), c = "cubic-bezier(0.23,1,0.32,1)";
function l(e, t, n) {
	let r = document.createElement("button");
	return r.type = "button", r.textContent = e, n && r.setAttribute("aria-label", n), r.addEventListener("click", (e) => t(e.detail > 0)), r;
}
function u(u) {
	if (u.classList.contains("folio-pret")) return;
	let d = u.querySelector(":scope > [data-folio-piste]");
	if (!d) return;
	let f = [...d.querySelectorAll(":scope > figure")];
	if (!f.length) return;
	let p = f.map((e) => e.querySelector("img")), m = f.map((e, t) => e.querySelector("h2,h3,h4,strong")?.textContent?.trim() || p[t]?.alt || s(t + 1)), h = f.map((e) => e.dataset.folioFamille?.trim() ?? ""), ee = f.map((e, t) => o([
		m[t],
		e.textContent,
		p[t]?.alt,
		h[t]
	].join(" "))), g = i.find((e) => e === u.dataset.folio) ?? "bande", _ = "", v = 0, y = f.map((e, t) => t), b = matchMedia("(prefers-reduced-motion: reduce)"), x = /* @__PURE__ */ new Map(), S = new n(0, t.doux), C = 0, w = 0, T = null, E = document.createElement("div");
	E.className = "folio-barre";
	let D = document.createElement("input");
	D.type = "search", D.placeholder = "Rechercher", D.setAttribute("aria-label", "Rechercher dans les images");
	let O = document.createElement("div");
	O.className = "folio-filtres";
	let te = ["", ...new Set(h.filter(Boolean))].map((e) => {
		let t = l(e || "Tout", (t) => {
			_ = e, q(t);
		});
		return O.append(t), {
			valeur: e,
			b: t
		};
	}), k = document.createElement("div");
	k.className = "folio-modes";
	let A = i.map((e) => {
		let t = l(a[e], (t) => K(e, t));
		return k.append(t), t;
	});
	u.hasAttribute("data-folio-filtres") && u.dataset.folioFiltres !== "non" && E.append(D, O), E.append(k);
	let j = document.createElement("div");
	j.className = "folio-index";
	let M = f.map((e, t) => {
		let n = l("", (e) => W(t, e), m[t]), r = p[t];
		if (r) {
			let e = document.createElement("img");
			e.src = r.currentSrc || r.src, e.alt = "", e.loading = "lazy", n.append(e);
		} else n.textContent = s(t + 1);
		return j.append(n), n;
	}), N = document.createElement("div");
	N.className = "folio-navigation";
	let P = document.createElement("output");
	P.setAttribute("aria-label", "Image affichée");
	let F = l("←", (e) => G(-1, e), "Image précédente"), I = l("→", (e) => G(1, e), "Image suivante");
	N.append(P, F, I), u.prepend(E), u.append(j, N), u.classList.add("folio-pret");
	function L() {
		clearTimeout(w), w = 0, cancelAnimationFrame(C), C = 0;
		for (let e of x.values()) e.cancel();
		x.clear(), T?.remove(), T = null;
	}
	function R(e, t, n, r = 0) {
		x.get(e)?.cancel();
		let i = e.animate(t, {
			duration: n,
			delay: r,
			easing: c,
			fill: "backwards"
		});
		x.set(e, i), i.onfinish = () => {
			x.get(e) === i && x.delete(e);
		};
	}
	function z() {
		u.dataset.folio = g;
		for (let [e, t] of f.entries()) {
			let n = y.includes(e);
			t.classList.toggle("folio-selection", e === v), t.hidden = !n || g === "album" && e !== v, M[e].hidden = !n, M[e].setAttribute("aria-pressed", String(e === v));
		}
		j.hidden = g !== "album" || !y.length;
		let e = y.indexOf(v);
		P.textContent = e < 0 ? "Aucune image" : `${s(e + 1)} / ${s(y.length)}`, F.disabled = e <= 0, I.disabled = e < 0 || e === y.length - 1, A.forEach((e, t) => e.setAttribute("aria-pressed", String(i[t] === g))), te.forEach(({ b: e, valeur: t }) => e.setAttribute("aria-pressed", String(t === _)));
		let t = M[v];
		t && !j.hidden && (j.scrollTop += t.getBoundingClientRect().top - j.getBoundingClientRect().top - (j.clientHeight - t.offsetHeight) / 2);
	}
	function B() {
		u.dispatchEvent(new CustomEvent("folio:change", {
			bubbles: !0,
			detail: {
				index: v,
				vue: g,
				famille: _,
				total: y.length
			}
		}));
	}
	function V(e) {
		let t = f[e];
		return Math.max(0, Math.min(d.scrollWidth - d.clientWidth, t.offsetLeft + (t.offsetWidth - d.clientWidth) / 2));
	}
	function H(e, t = 0) {
		if (g !== "bande" || v < 0) return;
		let n = V(v);
		if (!e || b.matches) {
			d.scrollLeft = n;
			return;
		}
		S.pose(d.scrollLeft), S.lacher(t, n);
		let r = performance.now(), i = (e) => {
			let t = S.pas(Math.max(0, (e - r) / 1e3));
			r = e, d.scrollLeft = S.x, C = t ? requestAnimationFrame(i) : 0;
		};
		C = requestAnimationFrame(i);
	}
	function U(e, t) {
		if (!e || v < 0) return;
		let n = f[v], r = p[v];
		if (b.matches) {
			R(n, [{ opacity: .8 }, { opacity: 1 }], 100);
			return;
		}
		if (r) {
			let e = r.getBoundingClientRect();
			t?.width && t.height && e.width && e.height ? R(r, [{
				transform: `translate(${t.left - e.left}px,${t.top - e.top}px) scale(${t.width / e.width},${t.height / e.height})`,
				transformOrigin: "0 0"
			}, {
				transform: "none",
				transformOrigin: "0 0"
			}], 420) : R(r, [{ opacity: .15 }, { opacity: 1 }], 280);
		}
		let i = n.querySelector("figcaption > :first-child"), a = n.querySelector("figcaption > p");
		i && R(i, [{
			clipPath: "inset(0 0 100% 0)",
			transform: "translateY(.18em)"
		}, {
			clipPath: "inset(0)",
			transform: "none"
		}], 250, 35), a && a !== i && R(a, [{
			opacity: 0,
			transform: "translateY(.3em)"
		}, {
			opacity: 1,
			transform: "none"
		}], 230, 85);
	}
	function W(e, t, n = 0) {
		if (!y.includes(e)) return;
		L();
		let r = v !== e, i = p[v];
		if (r && t && !b.matches && g === "album" && i?.complete && i.naturalWidth) {
			let e = i.getBoundingClientRect(), t = d.getBoundingClientRect(), n = new Image();
			n.alt = "", n.setAttribute("aria-hidden", "true"), n.className = "folio-sortante", n.src = i.currentSrc || i.src, Object.assign(n.style, {
				left: e.left - t.left + "px",
				top: e.top - t.top + "px",
				width: e.width + "px",
				height: e.height + "px"
			}), d.append(n), T = n;
			let r = n.animate([{ opacity: 1 }, { opacity: 0 }], {
				duration: 180,
				easing: c
			});
			r.onfinish = () => {
				n.remove(), T === n && (T = null);
			};
		}
		v = e, z(), H(t, n), r && g === "album" && U(t), r && B();
	}
	function G(e, t) {
		let n = y[y.indexOf(v) + e];
		n !== void 0 && W(n, t);
	}
	function K(e, t) {
		if (g === e) return;
		let n = p[v]?.getBoundingClientRect();
		L(), g = e, z(), g !== "bande" && (d.scrollLeft = 0), H(!1), U(t, n), B();
	}
	function q(e) {
		let t = o(D.value), n = f.map((e) => e.hidden ? null : e.getBoundingClientRect());
		if (L(), y = f.flatMap((e, n) => (!_ || h[n] === _) && ee[n].includes(t) ? [n] : []), y.includes(v) || (v = y[0] ?? -1), z(), H(!1), e) for (let e of y) {
			let t = f[e];
			if (t.hidden) continue;
			let r = n[e], i = t.getBoundingClientRect();
			R(t, [{
				opacity: .35,
				transform: r && !b.matches ? `translate(${r.left - i.left}px,${r.top - i.top}px)` : "none"
			}, {
				opacity: 1,
				transform: "none"
			}], b.matches ? 100 : 240);
		}
		B();
	}
	D.addEventListener("input", () => q(!1)), u.addEventListener("keydown", (e) => {
		e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,textarea,select,[contenteditable]") || (e.key === "ArrowRight" || e.key === "ArrowLeft" ? (e.preventDefault(), G(e.key === "ArrowRight" ? 1 : -1, !1)) : y.length && (e.key === "Home" || e.key === "End") && (e.preventDefault(), W(e.key === "Home" ? y[0] : y.at(-1), !1)));
	});
	let J = new e(), Y = null, X = !1;
	d.addEventListener("dragstart", (e) => e.preventDefault()), d.addEventListener("pointerdown", (e) => {
		g !== "grille" && y.length && e.isPrimary && e.button === 0 && !e.target.closest("a,button,input") && (L(), X = !1, Y = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			depart: d.scrollLeft,
			tenu: !1
		}, J.reset(), J.add(e.timeStamp, e.clientX));
	}), d.addEventListener("pointermove", (e) => {
		if (Y?.id !== e.pointerId) return;
		let t = e.clientX - Y.x, n = e.clientY - Y.y;
		if (!Y.tenu) {
			if (Math.max(Math.abs(t), Math.abs(n)) < 6) return;
			if (Math.abs(n) > Math.abs(t)) {
				Y = null;
				return;
			}
			Y.tenu = !0, d.setPointerCapture(e.pointerId);
		}
		J.add(e.timeStamp, e.clientX), g === "bande" ? d.scrollLeft = Y.depart - t : b.matches || (f[v].style.translate = `${Math.tanh(t / 180) * 28}px 0`);
	});
	function Z(e) {
		return y.reduce((t, n) => Math.abs(V(n) - e) < Math.abs(V(t) - e) ? n : t, v);
	}
	function Q(e) {
		if (!Y || Y.id !== e.pointerId) return;
		let { tenu: t, x: n } = Y;
		if (Y = null, !t) return;
		if (f[v]?.style.removeProperty("translate"), X = !0, e.type !== "pointerup") {
			H(!1);
			return;
		}
		let i = -J.get(e.timeStamp);
		if (g === "bande") W(Z(r(d.scrollLeft, i)), !0, i);
		else {
			let t = r(n - e.clientX, i);
			Math.abs(t) > 24 && G(Math.sign(t), !0);
		}
	}
	d.addEventListener("pointerup", Q), d.addEventListener("pointercancel", Q), d.addEventListener("lostpointercapture", Q), d.addEventListener("click", (e) => {
		if (X && e.detail) {
			e.preventDefault(), X = !1;
			return;
		}
		if (g === "album" || e.target.closest("a,button")) return;
		let t = e.target.closest("figure"), n = f.indexOf(t);
		n < 0 || (v = n, K("album", e.detail > 0));
	}), d.addEventListener("wheel", (e) => {
		let t = e.deltaX || (e.shiftKey ? e.deltaY : 0);
		if (g === "grille" || !t || e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > Math.abs(t) || !y.length) return;
		e.preventDefault();
		let n = !w;
		clearTimeout(w), g === "bande" ? (L(), d.scrollLeft += t * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? d.clientWidth : 1)) : n && G(Math.sign(t), !0), w = window.setTimeout(() => {
			w = 0, g === "bande" && y.length && W(Z(d.scrollLeft), !0);
		}, 140);
	}, { passive: !1 }), z(), H(!1);
	let $ = d.clientWidth;
	new ResizeObserver(() => {
		d.clientWidth !== $ && ($ = d.clientWidth, L(), H(!1));
	}).observe(d);
}
function d(e = document) {
	for (let t of e.querySelectorAll("[data-folio]")) u(t);
}
export { d as initFolio };
