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
function l(e, t) {
	let n = e.getBoundingClientRect(), r = getComputedStyle(e);
	if (!n.width || !n.height || !e.naturalWidth || !e.naturalHeight) return;
	let [i, a] = r.objectPosition.split(" ");
	if (!i?.endsWith("%") || !a?.endsWith("%")) return;
	let o = n.width / e.naturalWidth, s = n.height / e.naturalHeight, c = r.objectFit;
	if (c !== "cover" && c !== "contain" && !(c === "fill" && Math.abs(o / s - 1) < .015)) return;
	let l = c === "cover" ? Math.max(o, s) : Math.min(o, s), u = e.naturalWidth * l, d = e.naturalHeight * l, f = n.left + (n.width - u) * parseFloat(i) / 100, p = n.top + (n.height - d) * parseFloat(a) / 100, m = 0, h = 0, g = 0, _ = 0;
	if (r.clipPath !== "none") {
		let e = /^inset\(([^)]+)\)$/.exec(r.clipPath)?.[1]?.split(/\s+/);
		if (!e?.length || e.some((e) => !e.endsWith("%") && parseFloat(e) !== 0)) return;
		let t = e.map((e) => parseFloat(e) / 100);
		m = t[0], h = t[1] ?? m, g = t[2] ?? m, _ = t[3] ?? h;
	}
	let v = {
		gauche: Math.max(f, n.left + _ * n.width, t?.left ?? -Infinity),
		haut: Math.max(p, n.top + m * n.height, t?.top ?? -Infinity),
		droite: Math.min(f + u, n.right - h * n.width, t?.right ?? Infinity),
		bas: Math.min(p + d, n.bottom - g * n.height, t?.bottom ?? Infinity)
	};
	if (!(v.droite <= v.gauche || v.bas <= v.haut)) return {
		gauche: f,
		haut: p,
		largeur: u,
		hauteur: d,
		visible: v,
		masque: `inset(${[
			(v.haut - p) / d,
			(f + u - v.droite) / u,
			(p + d - v.bas) / d,
			(v.gauche - f) / u
		].map((e) => 100 * e + "%").join(" ")})`
	};
}
function u(e, t) {
	return {
		objectFit: "fill",
		transformOrigin: "0 0",
		clipPath: e.masque,
		transform: `translate(${e.gauche - t.left}px, ${e.haut - t.top}px) scale(${e.largeur / t.width}, ${e.hauteur / t.height})`
	};
}
function d(e) {
	let t = e.querySelector("figcaption");
	return t?.querySelector("h1,h2,h3,h4,h5,h6") ?? t?.querySelector("strong:not(p *)") ?? t?.firstElementChild;
}
function f(e) {
	let t = e.getBoundingClientRect();
	if (!t.height) return [1];
	let n = document.createRange();
	n.selectNodeContents(e);
	let r = [...n.getClientRects()].filter((e) => e.height && e.width).sort((e, t) => e.top - t.top), i = [];
	for (let e of r) {
		let t = i.at(-1);
		t && e.top < (t.haut + t.bas) / 2 ? t.bas = Math.max(t.bas, e.bottom) : i.push({
			haut: e.top,
			bas: e.bottom
		});
	}
	return i.length ? i.map((e, n) => {
		let r = i[n + 1];
		return r ? Math.min(1, Math.max(0, ((e.bas + r.haut) / 2 - t.top) / t.height)) : 1;
	}) : [1];
}
function p(e, t, n) {
	let r = document.createElement("button");
	return r.type = "button", r.textContent = e, n && r.setAttribute("aria-label", n), r.addEventListener("click", (e) => t(e.detail > 0)), r;
}
function m(m) {
	if (m.classList.contains("folio-pret")) return;
	let h = m.querySelector(":scope > [data-folio-piste]");
	if (!h) return;
	let g = [...h.querySelectorAll(":scope > figure")];
	if (!g.length) return;
	let _ = g.map((e) => e.querySelector("img")), v = g.map((e, t) => e.querySelector("h2,h3,h4,strong")?.textContent?.trim() || _[t]?.alt || s(t + 1)), y = g.map((e) => e.dataset.folioFamille?.trim() ?? ""), ee = g.map((e, t) => o([
		v[t],
		e.textContent,
		_[t]?.alt,
		y[t]
	].join(" "))), b = i.find((e) => e === m.dataset.folio) ?? "bande", x = "", S = 0, C = g.map((e, t) => t), w = matchMedia("(prefers-reduced-motion: reduce)"), T = /* @__PURE__ */ new Map(), E = new n(0, t.doux), D = 0, O = 0, k = /* @__PURE__ */ new Set(), A = null, j = !1, M = document.createElement("div");
	M.className = "folio-barre";
	let N = document.createElement("input");
	N.type = "search", N.placeholder = "Rechercher", N.setAttribute("aria-label", "Rechercher dans les images");
	let P = document.createElement("div");
	P.className = "folio-filtres";
	let te = ["", ...new Set(y.filter(Boolean))].map((e) => {
		let t = p(e || "Tout", (t) => {
			x !== e && (x = e, ce(t));
		});
		return P.append(t), {
			valeur: e,
			b: t
		};
	}), F = document.createElement("div");
	F.className = "folio-modes";
	let ne = i.map((e) => {
		let t = p(a[e], (t) => se(e, t));
		return F.append(t), t;
	});
	m.hasAttribute("data-folio-filtres") && m.dataset.folioFiltres !== "non" && M.append(N, P), M.append(F);
	let I = document.createElement("div");
	I.className = "folio-index";
	let L = g.map((e, t) => {
		let n = p("", (e) => Y(t, e), v[t]), r = _[t];
		if (r) {
			let e = document.createElement("img");
			e.src = r.currentSrc || r.src, e.alt = "", e.loading = "lazy", n.append(e);
		} else n.textContent = s(t + 1);
		return I.append(n), n;
	}), R = document.createElement("div");
	R.className = "folio-navigation";
	let z = document.createElement("output");
	z.setAttribute("aria-label", "Image affichée");
	let B = p("←", (e) => X(-1, e), "Image précédente"), V = p("→", (e) => X(1, e), "Image suivante");
	R.append(z, B, V), m.prepend(M), m.append(I, R), m.classList.add("folio-pret");
	function H() {
		if (!A) return;
		let { id: e, tenu: t, frein: n } = A;
		A = null, (t || n) && (j = !0), g[S]?.style.removeProperty("translate"), h.hasPointerCapture(e) && h.releasePointerCapture(e);
	}
	function U(e = !1) {
		H(), clearTimeout(O), O = 0, cancelAnimationFrame(D), D = 0;
		for (let e of T.values()) e.cancel();
		if (T.clear(), !e) {
			for (let e of k) e.remove();
			k.clear();
		}
	}
	function W(e, t, n, r = 0, i = c) {
		T.get(e)?.cancel();
		let a = e.animate(t, {
			duration: n,
			delay: r,
			easing: i,
			fill: "backwards"
		});
		T.set(e, a), a.onfinish = () => {
			T.get(e) === a && T.delete(e);
		};
	}
	function G() {
		m.dataset.folio = b;
		for (let [e, t] of g.entries()) {
			let n = C.includes(e);
			t.classList.toggle("folio-selection", e === S), t.hidden = !n || b === "album" && e !== S, L[e].hidden = !n, L[e].setAttribute("aria-pressed", String(e === S));
		}
		I.hidden = b !== "album" || !C.length;
		let e = C.indexOf(S);
		z.textContent = e < 0 ? "Aucune image" : `${s(e + 1)} / ${s(C.length)}`;
		let t = document.activeElement;
		B.disabled = e <= 0, V.disabled = e < 0 || e === C.length - 1, t === V && V.disabled && !B.disabled && B.focus({ preventScroll: !0 }), t === B && B.disabled && !V.disabled && V.focus({ preventScroll: !0 }), ne.forEach((e, t) => e.setAttribute("aria-pressed", String(i[t] === b))), te.forEach(({ b: e, valeur: t }) => e.setAttribute("aria-pressed", String(t === x)));
		let n = L[S];
		n && !I.hidden && (I.scrollTop += n.getBoundingClientRect().top - I.getBoundingClientRect().top - (I.clientHeight - n.offsetHeight) / 2);
	}
	function K() {
		m.dispatchEvent(new CustomEvent("folio:change", {
			bubbles: !0,
			detail: {
				index: S,
				vue: b,
				famille: x,
				total: C.length
			}
		}));
	}
	function re(e) {
		let t = g[e];
		return Math.max(0, Math.min(h.scrollWidth - h.clientWidth, t.offsetLeft + (t.offsetWidth - h.clientWidth) / 2));
	}
	function q(e, t = 0) {
		if (b !== "bande" || S < 0) return;
		let n = re(S);
		if (!e || w.matches) {
			h.scrollLeft = n;
			return;
		}
		E.pose(h.scrollLeft), E.lacher(t, n);
		let r = performance.now(), i = (e) => {
			let t = E.pas(Math.max(0, (e - r) / 1e3));
			r = e, h.scrollLeft = E.x, D = t ? requestAnimationFrame(i) : 0;
		};
		D = requestAnimationFrame(i);
	}
	function ie(e, t) {
		let n = d(e);
		if (n) {
			let e = n.getBoundingClientRect();
			t?.height && e.height && f(n).length === 1 ? W(n, [{
				transform: `translate(${t.left - e.left}px,${t.top - e.top}px) scale(${t.height / e.height})`,
				transformOrigin: "0 0"
			}, {
				transform: "none",
				transformOrigin: "0 0"
			}], 390) : W(n, [{
				clipPath: "inset(0 0 100% 0)",
				transform: "translateY(.28em)"
			}, {
				clipPath: "inset(0)",
				transform: "none"
			}], 235, 70);
		}
		let r = [...e.querySelectorAll("figcaption p")].filter((e) => e !== n && !e.contains(n ?? null)), i = 155;
		for (let e of r) {
			let t = f(e), n = [{
				clipPath: "inset(0 0 100% 0)",
				easing: c
			}];
			for (let e of t) n.push({
				clipPath: `inset(0 0 ${100 * (1 - e)}% 0)`,
				easing: c
			});
			W(e, n, Math.min(440, 110 + 70 * t.length), i, "linear"), i = Math.min(260, i + 55);
		}
	}
	function J(e, t, n, r = !1) {
		if (!e || S < 0) return;
		let i = g[S], a = _[S];
		if (w.matches) W(i, [{ opacity: .8 }, { opacity: 1 }], 100);
		else {
			if (a) {
				let e = t && l(a, b === "bande" ? h.getBoundingClientRect() : void 0);
				if (t && e) {
					let n = a.getBoundingClientRect();
					W(a, [u(t, n), u(e, n)], 420);
				} else r || W(a, [{ opacity: .1 }, { opacity: 1 }], 490);
			}
			ie(i, n);
		}
	}
	function Y(e, t, n = 0) {
		if (!C.includes(e)) return;
		let r = S !== e, i = _[S], a = r && t && !w.matches && b === "album", o;
		if (a && i?.complete && i.naturalWidth) {
			let e = i.getBoundingClientRect(), t = h.getBoundingClientRect(), n = new Image();
			n.alt = "", n.setAttribute("aria-hidden", "true"), n.className = "folio-sortante", n.src = i.currentSrc || i.src, Object.assign(n.style, {
				left: e.left - t.left + "px",
				top: e.top - t.top + "px",
				width: e.width + "px",
				height: e.height + "px"
			});
			let r = getComputedStyle(i), a = r.opacity;
			Object.assign(n.style, {
				objectFit: r.objectFit,
				objectPosition: r.objectPosition,
				clipPath: r.clipPath
			}), h.insertBefore(n, h.querySelector(":scope > .folio-sortante")), k.add(n);
			let s = l(i)?.visible;
			s && (o = new DOMRect(s.gauche, s.haut, s.droite - s.gauche, s.bas - s.haut));
			let c = n.animate([{ opacity: a }, { opacity: 0 }], {
				duration: 420,
				easing: "ease-in-out"
			});
			c.onfinish = () => {
				n.remove(), k.delete(n);
			};
		}
		if (U(a), S = e, G(), q(t, n), r && b === "album") {
			let n = _[e], r = o && n?.complete ? l(n, o) : void 0, i = r && n ? l(n) : void 0;
			if (J(t, void 0, void 0, !!(r && i)), n && r && i && r.masque !== i.masque) {
				let e = n.getBoundingClientRect();
				W(n, [u(r, e), u(i, e)], 420, 0, "ease-in-out");
			}
		}
		r && K();
	}
	function X(e, t) {
		let n = C[C.indexOf(S) + e];
		n !== void 0 && Y(n, t);
	}
	function ae(e) {
		return e ? g.map((e) => e.hidden ? null : {
			boite: e.getBoundingClientRect(),
			opacite: Number(getComputedStyle(e).opacity)
		}) : [];
	}
	function oe(e) {
		if (!e.length) return;
		let t = C.map((e) => g[e].getBoundingClientRect());
		C.forEach((n, r) => {
			let i = e[n], a = t[r], o = i ? i.boite.left - a.left : 0, s = i ? i.boite.top - a.top : 6, c = i?.opacite ?? 0;
			if (Math.abs(o) < .5 && Math.abs(s) < .5 && c === 1 || w.matches && c === 1) return;
			let l = w.matches ? "none" : `translate(${o}px,${s}px)`;
			W(g[n], [{
				transform: l,
				opacity: c
			}, {
				transform: "none",
				opacity: 1
			}], w.matches ? 100 : 250);
		});
	}
	function se(e, t) {
		if (b === e) return;
		let n = b !== "album" && e !== "album", r = ae(t && n), i = _[S], a = S >= 0 ? d(g[S]) : null, o = t && !n && !w.matches, s = o && i ? l(i, b === "bande" ? h.getBoundingClientRect() : void 0) : void 0, c = o && a && f(a).length === 1 ? a.getBoundingClientRect() : void 0;
		U(), b = e, G(), b !== "bande" && (h.scrollLeft = 0), q(!1), n ? oe(r) : J(t, s, c), K();
	}
	function ce(e) {
		let t = o(N.value), n = ae(e && b !== "album");
		if (C = g.flatMap((e, n) => (!x || y[n] === x) && ee[n].includes(t) ? [n] : []), !C.includes(S)) {
			let t = C.find((e) => e >= S) ?? C.at(-1) ?? -1;
			if (b === "album" && t >= 0) {
				Y(t, e);
				return;
			}
			H(), S = t;
		}
		U(), G(), q(!1), oe(n), K();
	}
	N.addEventListener("input", () => ce(!1)), m.addEventListener("keydown", (e) => {
		if (!(e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,textarea,select,[contenteditable]"))) {
			if (I.contains(e.target) && [
				"ArrowUp",
				"ArrowDown",
				"ArrowLeft",
				"ArrowRight",
				"Home",
				"End"
			].includes(e.key)) {
				e.preventDefault();
				let t = C.indexOf(L.indexOf(e.target)), n = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1, r = e.key === "Home" ? 0 : e.key === "End" ? C.length - 1 : Math.max(0, Math.min(C.length - 1, t + n)), i = C[r];
				i !== void 0 && (Y(i, !1), L[i].focus({ preventScroll: !0 }));
			} else e.key === "ArrowRight" || e.key === "ArrowLeft" ? (e.preventDefault(), X(e.key === "ArrowRight" ? 1 : -1, !1)) : C.length && (e.key === "Home" || e.key === "End") && (e.preventDefault(), Y(e.key === "Home" ? C[0] : C.at(-1), !1));
		}
	});
	let Z = new e();
	h.addEventListener("dragstart", (e) => e.preventDefault()), h.addEventListener("pointerdown", (e) => {
		if (!e.isPrimary || e.button !== 0 || (j = !1, b === "grille" || !C.length || e.target.closest("a,button,input"))) return;
		let t = b === "bande" && (O !== 0 || D !== 0 && Math.abs(E.cible - h.scrollLeft) > 1);
		b === "bande" && U(), A = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			depart: h.scrollLeft,
			tenu: !1,
			frein: t
		}, Z.reset(), Z.add(e.timeStamp, e.clientX);
	}), h.addEventListener("pointermove", (e) => {
		if (A?.id !== e.pointerId) return;
		let t = e.clientX - A.x, n = e.clientY - A.y;
		if (!A.tenu) {
			if (Math.max(Math.abs(t), Math.abs(n)) < 6) return;
			if (Math.abs(n) > Math.abs(t)) {
				A = null;
				return;
			}
			A.tenu = !0, h.setPointerCapture(e.pointerId);
		}
		for (let t of e.getCoalescedEvents?.() ?? []) Z.add(t.timeStamp, t.clientX);
		Z.add(e.timeStamp, e.clientX), b === "bande" ? h.scrollLeft = A.depart - t : w.matches || (g[S].style.translate = `${Math.tanh(t / 180) * 28}px 0`);
	});
	function Q(e) {
		let t = h.clientWidth, n = h.scrollWidth - t;
		if (n <= 0) return S;
		if (e <= 0) return C[0];
		if (e >= n) return C[C.length - 1];
		let r = e + t / 2, i = S, a = Infinity;
		for (let e of C) {
			let t = g[e], n = Math.abs(t.offsetLeft + t.offsetWidth / 2 - r);
			n < a && (i = e, a = n);
		}
		return i;
	}
	function $(e) {
		if (!A || A.id !== e.pointerId) return;
		let { tenu: t, x: n, frein: i } = A;
		if (H(), !t) {
			if (i) {
				let e = Q(h.scrollLeft);
				e !== S && (S = e, G(), K());
			}
			return;
		}
		if (e.type !== "pointerup") {
			q(!1);
			return;
		}
		let a = -Z.get(e.timeStamp);
		if (b === "bande") Y(Q(r(h.scrollLeft, a)), !0, a);
		else {
			let t = r(n - e.clientX, a);
			Math.abs(t) > 24 && X(Math.sign(t), !0);
		}
	}
	h.addEventListener("pointerup", $), h.addEventListener("pointercancel", $), h.addEventListener("lostpointercapture", $), h.addEventListener("click", (e) => {
		if (j && e.detail) {
			e.preventDefault(), j = !1;
			return;
		}
		if (b === "album" || e.target.closest("a,button")) return;
		let t = e.target.closest("figure"), n = g.indexOf(t);
		n < 0 || (S = n, se("album", e.detail > 0));
	}), h.addEventListener("wheel", (e) => {
		let t = e.deltaX || (e.shiftKey ? e.deltaY : 0);
		if (b === "grille" || !t || e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > Math.abs(t) || !C.length) return;
		e.preventDefault();
		let n = !O;
		clearTimeout(O), b === "bande" ? (U(), h.scrollLeft += t * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h.clientWidth : 1)) : n && X(Math.sign(t), !0), O = window.setTimeout(() => {
			O = 0, b === "bande" && C.length && Y(Q(h.scrollLeft), !0);
		}, 140);
	}, { passive: !1 }), G(), q(!1);
	let le = h.clientWidth;
	new ResizeObserver(() => {
		h.clientWidth !== le && (le = h.clientWidth, U(), q(!1));
	}).observe(h);
}
function h(e = document) {
	for (let t of e.querySelectorAll("[data-folio]")) m(t);
}
export { h as initFolio };
