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
}, o = (e) => e.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim(), s = (e) => String(e).padStart(2, "0"), c = "cubic-bezier(0.23,1,0.32,1)", l = 90, u = 520, d = 30;
function f(e, t) {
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
function p(e, t) {
	return {
		objectFit: "fill",
		transformOrigin: "0 0",
		clipPath: e.masque,
		transform: `translate(${e.gauche - t.left}px, ${e.haut - t.top}px) scale(${e.largeur / t.width}, ${e.hauteur / t.height})`
	};
}
function m(e) {
	let t = e.querySelector("figcaption");
	return t?.querySelector("h1,h2,h3,h4,h5,h6") ?? t?.querySelector("strong:not(p *)") ?? t?.firstElementChild;
}
function h(e) {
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
function g(e, t, n) {
	let r = document.createElement("button");
	return r.type = "button", r.textContent = e, n && r.setAttribute("aria-label", n), r.addEventListener("click", (e) => t(e.detail > 0)), r;
}
function _(_) {
	if (_.classList.contains("folio-pret")) return;
	let v = _.querySelector(":scope > [data-folio-piste]");
	if (!v) return;
	let y = [...v.querySelectorAll(":scope > figure")];
	if (!y.length) return;
	let b = y.map((e) => e.querySelector("img")), ee = y.map((e, t) => e.querySelector("h2,h3,h4,strong")?.textContent?.trim() || b[t]?.alt || s(t + 1)), x = y.map((e) => e.dataset.folioFamille?.trim() ?? ""), te = y.map((e, t) => o([
		ee[t],
		e.textContent,
		b[t]?.alt,
		x[t]
	].join(" "))), S = i.find((e) => e === _.dataset.folio) ?? "bande", C = "", w = 0, T = y.map((e, t) => t), E = matchMedia("(prefers-reduced-motion: reduce)"), D = /* @__PURE__ */ new Map(), O = new n(0, t.doux), k = 0, A = 0, j = /* @__PURE__ */ new Set(), M = null, N = !1, P = document.createElement("div");
	P.className = "folio-barre";
	let F = document.createElement("input");
	F.type = "search", F.placeholder = "Rechercher", F.setAttribute("aria-label", "Rechercher dans les images");
	let I = document.createElement("div");
	I.className = "folio-filtres";
	let ne = ["", ...new Set(x.filter(Boolean))].map((e) => {
		let t = g(e || "Tout", (t) => {
			C !== e && (C = e, pe(t));
		});
		return I.append(t), {
			valeur: e,
			b: t
		};
	}), L = document.createElement("div");
	L.className = "folio-modes";
	let re = i.map((e) => {
		let t = g(a[e], (t) => fe(e, t));
		return L.append(t), t;
	});
	_.hasAttribute("data-folio-filtres") && _.dataset.folioFiltres !== "non" && P.append(F, I), P.append(L);
	let R = document.createElement("div");
	R.className = "folio-index";
	let z = y.map((e, t) => {
		let n = g("", (e) => X(t, e), ee[t]), r = b[t];
		if (r) {
			let e = document.createElement("img");
			e.src = r.currentSrc || r.src, e.alt = "", e.loading = "lazy", n.append(e);
		} else n.textContent = s(t + 1);
		return R.append(n), n;
	}), B = document.createElement("div");
	B.className = "folio-navigation";
	let V = document.createElement("output");
	V.setAttribute("aria-label", "Image affichée");
	let H = g("←", (e) => Z(-1, e), "Image précédente"), U = g("→", (e) => Z(1, e), "Image suivante");
	B.append(V, H, U), _.prepend(P), _.append(R, B), _.classList.add("folio-pret");
	function W() {
		if (!M) return;
		let { id: e, tenu: t, frein: n } = M;
		M = null, (t || n) && (N = !0), y[w]?.style.removeProperty("translate"), v.hasPointerCapture(e) && v.releasePointerCapture(e);
	}
	function G() {
		W(), clearTimeout(A), A = 0, cancelAnimationFrame(k), k = 0;
		for (let e of D.values()) e.cancel();
		D.clear();
		for (let e of j) e.remove();
		j.clear();
	}
	function K(e, t, n, r = 0, i = c) {
		D.get(e)?.cancel();
		let a = e.animate(t, {
			duration: n,
			delay: r,
			easing: i,
			fill: "backwards"
		});
		D.set(e, a), a.onfinish = () => {
			D.get(e) === a && D.delete(e);
		};
	}
	function q() {
		_.dataset.folio = S;
		for (let [e, t] of y.entries()) {
			let n = T.includes(e);
			t.classList.toggle("folio-selection", e === w), t.hidden = !n || S === "album" && e !== w, z[e].hidden = !n, z[e].setAttribute("aria-pressed", String(e === w));
		}
		R.hidden = S !== "album" || !T.length;
		let e = T.indexOf(w);
		V.textContent = e < 0 ? "Aucune image" : `${s(e + 1)} / ${s(T.length)}`;
		let t = document.activeElement;
		H.disabled = e <= 0, U.disabled = e < 0 || e === T.length - 1, t === U && U.disabled && !H.disabled && H.focus({ preventScroll: !0 }), t === H && H.disabled && !U.disabled && U.focus({ preventScroll: !0 }), re.forEach((e, t) => e.setAttribute("aria-pressed", String(i[t] === S))), ne.forEach(({ b: e, valeur: t }) => e.setAttribute("aria-pressed", String(t === C)));
		let n = z[w];
		n && !R.hidden && (R.scrollTop += n.getBoundingClientRect().top - R.getBoundingClientRect().top - (R.clientHeight - n.offsetHeight) / 2);
	}
	function J() {
		_.dispatchEvent(new CustomEvent("folio:change", {
			bubbles: !0,
			detail: {
				index: w,
				vue: S,
				famille: C,
				total: T.length
			}
		}));
	}
	function ie(e) {
		let t = y[e];
		return Math.max(0, Math.min(v.scrollWidth - v.clientWidth, t.offsetLeft + (t.offsetWidth - v.clientWidth) / 2));
	}
	function Y(e, t = 0) {
		if (S !== "bande" || w < 0) return;
		let n = ie(w);
		if (!e || E.matches) {
			v.scrollLeft = n;
			return;
		}
		O.pose(v.scrollLeft), O.lacher(t, n);
		let r = performance.now(), i = (e) => {
			let t = O.pas(Math.max(0, (e - r) / 1e3));
			r = e, v.scrollLeft = O.x, k = t ? requestAnimationFrame(i) : 0;
		};
		k = requestAnimationFrame(i);
	}
	function ae(e, t, n = 0) {
		let r = m(e);
		if (r) {
			let e = r.getBoundingClientRect();
			t?.height && e.height && h(r).length === 1 ? K(r, [{
				transform: `translate(${t.left - e.left}px,${t.top - e.top}px) scale(${t.height / e.height})`,
				transformOrigin: "0 0"
			}, {
				transform: "none",
				transformOrigin: "0 0"
			}], 390) : K(r, [{
				clipPath: "inset(0 0 100% 0)",
				transform: "translateY(.28em)"
			}, {
				clipPath: "inset(0)",
				transform: "none"
			}], 235, n + 70);
		}
		let i = [...e.querySelectorAll("figcaption p")].filter((e) => e !== r && !e.contains(r ?? null)), a = n + 155;
		for (let e of i) {
			let t = h(e), r = [{
				clipPath: "inset(0 0 100% 0)",
				easing: c
			}];
			for (let e of t) r.push({
				clipPath: `inset(0 0 ${100 * (1 - e)}% 0)`,
				easing: c
			});
			K(e, r, Math.min(440, 110 + 70 * t.length), a, "linear"), a = Math.min(n + 260, a + 55);
		}
	}
	function oe(e, t, n) {
		if (!e || w < 0) return;
		let r = y[w], i = b[w];
		if (E.matches) K(r, [{ opacity: .8 }, { opacity: 1 }], 100);
		else {
			if (i) {
				let e = t && f(i, S === "bande" ? v.getBoundingClientRect() : void 0);
				if (t && e) {
					let n = i.getBoundingClientRect();
					K(i, [p(t, n), p(e, n)], 420);
				} else K(i, [{ opacity: .1 }, { opacity: 1 }], 490);
			}
			ae(r, n);
		}
	}
	function se(e) {
		let t = e.getBoundingClientRect(), n = v.getBoundingClientRect();
		if (!t.width || !t.height) return;
		let r = document.createElement("div");
		r.className = "folio-voile", r.setAttribute("aria-hidden", "true"), Object.assign(r.style, {
			left: t.left - n.left + "px",
			top: t.top - n.top + "px",
			width: t.width + "px",
			height: t.height + "px"
		}), v.append(r), j.add(r);
		let i = performance.now(), a = () => {
			if (!j.has(r)) return;
			let e = r.animate([{ opacity: 1 }, { opacity: 0 }], {
				duration: u,
				delay: Math.max(0, l - (performance.now() - i)),
				easing: "linear",
				fill: "both"
			});
			e.onfinish = () => {
				r.remove(), j.delete(r);
			};
		};
		e.complete && e.naturalWidth ? a() : Promise.race([e.decode().catch(() => void 0), new Promise((e) => setTimeout(e, 1e3))]).then(a);
	}
	function ce() {
		return new Map(T.map((e) => [z[e], z[e].getBoundingClientRect().top]));
	}
	function le(e) {
		let t = R.getBoundingClientRect(), n = T.indexOf(w), r = T.map((e) => z[e].getBoundingClientRect());
		T.forEach((i, a) => {
			let o = z[i], s = e.get(o), c = r[a];
			s === void 0 || Math.abs(s - c.top) < .5 || c.bottom < t.top || c.top > t.bottom || K(o, [{ transform: `translateY(${s - c.top}px)` }, { transform: "none" }], 380, d * Math.min(8, Math.abs(a - n)));
		});
	}
	function X(e, t, n = 0) {
		if (!T.includes(e)) return;
		let r = w !== e, i = r && t && !E.matches && S === "album", a = i && !R.hidden ? ce() : void 0;
		if (G(), w = e, q(), Y(t, n), r && S === "album") {
			let n = b[e];
			i && n ? (se(n), ae(y[e], void 0, l)) : oe(t), a && le(a);
		}
		r && J();
	}
	function Z(e, t) {
		let n = T[T.indexOf(w) + e];
		n !== void 0 && X(n, t);
	}
	function ue(e) {
		return e ? y.map((e) => e.hidden ? null : {
			boite: e.getBoundingClientRect(),
			opacite: Number(getComputedStyle(e).opacity)
		}) : [];
	}
	function de(e) {
		if (!e.length) return;
		let t = T.map((e) => y[e].getBoundingClientRect());
		T.forEach((n, r) => {
			let i = e[n], a = t[r], o = i ? i.boite.left - a.left : 0, s = i ? i.boite.top - a.top : 6, c = i?.opacite ?? 0;
			if (Math.abs(o) < .5 && Math.abs(s) < .5 && c === 1 || E.matches && c === 1) return;
			let l = E.matches ? "none" : `translate(${o}px,${s}px)`;
			K(y[n], [{
				transform: l,
				opacity: c
			}, {
				transform: "none",
				opacity: 1
			}], E.matches ? 100 : 250);
		});
	}
	function fe(e, t) {
		if (S === e) return;
		let n = S !== "album" && e !== "album", r = ue(t && n), i = b[w], a = w >= 0 ? m(y[w]) : null, o = t && !n && !E.matches, s = o && i ? f(i, S === "bande" ? v.getBoundingClientRect() : void 0) : void 0, c = o && a && h(a).length === 1 ? a.getBoundingClientRect() : void 0;
		G(), S = e, q(), S !== "bande" && (v.scrollLeft = 0), Y(!1), n ? de(r) : oe(t, s, c), J();
	}
	function pe(e) {
		let t = o(F.value), n = ue(e && S !== "album");
		if (T = y.flatMap((e, n) => (!C || x[n] === C) && te[n].includes(t) ? [n] : []), !T.includes(w)) {
			let t = T.find((e) => e >= w) ?? T.at(-1) ?? -1;
			if (S === "album" && t >= 0) {
				X(t, e);
				return;
			}
			W(), w = t;
		}
		G(), q(), Y(!1), de(n), J();
	}
	F.addEventListener("input", () => pe(!1)), _.addEventListener("keydown", (e) => {
		if (!(e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,textarea,select,[contenteditable]"))) {
			if (R.contains(e.target) && [
				"ArrowUp",
				"ArrowDown",
				"ArrowLeft",
				"ArrowRight",
				"Home",
				"End"
			].includes(e.key)) {
				e.preventDefault();
				let t = T.indexOf(z.indexOf(e.target)), n = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1, r = e.key === "Home" ? 0 : e.key === "End" ? T.length - 1 : Math.max(0, Math.min(T.length - 1, t + n)), i = T[r];
				i !== void 0 && (X(i, !1), z[i].focus({ preventScroll: !0 }));
			} else e.key === "ArrowRight" || e.key === "ArrowLeft" ? (e.preventDefault(), Z(e.key === "ArrowRight" ? 1 : -1, !1)) : T.length && (e.key === "Home" || e.key === "End") && (e.preventDefault(), X(e.key === "Home" ? T[0] : T.at(-1), !1));
		}
	});
	let Q = new e();
	v.addEventListener("dragstart", (e) => e.preventDefault()), v.addEventListener("pointerdown", (e) => {
		if (!e.isPrimary || e.button !== 0 || (N = !1, S === "grille" || !T.length || e.target.closest("a,button,input"))) return;
		let t = S === "bande" && (A !== 0 || k !== 0 && Math.abs(O.cible - v.scrollLeft) > 1);
		S === "bande" && G(), M = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			depart: v.scrollLeft,
			tenu: !1,
			frein: t
		}, Q.reset(), Q.add(e.timeStamp, e.clientX);
	}), v.addEventListener("pointermove", (e) => {
		if (M?.id !== e.pointerId) return;
		let t = e.clientX - M.x, n = e.clientY - M.y;
		if (!M.tenu) {
			if (Math.max(Math.abs(t), Math.abs(n)) < 6) return;
			if (Math.abs(n) > Math.abs(t)) {
				M = null;
				return;
			}
			M.tenu = !0, v.setPointerCapture(e.pointerId);
		}
		for (let t of e.getCoalescedEvents?.() ?? []) Q.add(t.timeStamp, t.clientX);
		Q.add(e.timeStamp, e.clientX), S === "bande" ? v.scrollLeft = M.depart - t : E.matches || (y[w].style.translate = `${Math.tanh(t / 180) * 28}px 0`);
	});
	function $(e) {
		let t = v.clientWidth, n = v.scrollWidth - t;
		if (n <= 0) return w;
		if (e <= 0) return T[0];
		if (e >= n) return T[T.length - 1];
		let r = e + t / 2, i = w, a = Infinity;
		for (let e of T) {
			let t = y[e], n = Math.abs(t.offsetLeft + t.offsetWidth / 2 - r);
			n < a && (i = e, a = n);
		}
		return i;
	}
	function me(e) {
		if (!M || M.id !== e.pointerId) return;
		let { tenu: t, x: n, frein: i } = M;
		if (W(), !t) {
			if (i) {
				let e = $(v.scrollLeft);
				e !== w && (w = e, q(), J());
			}
			return;
		}
		if (e.type !== "pointerup") {
			Y(!1);
			return;
		}
		let a = -Q.get(e.timeStamp);
		if (S === "bande") X($(r(v.scrollLeft, a)), !0, a);
		else {
			let t = r(n - e.clientX, a);
			Math.abs(t) > 24 && Z(Math.sign(t), !0);
		}
	}
	v.addEventListener("pointerup", me), v.addEventListener("pointercancel", me), v.addEventListener("lostpointercapture", me), v.addEventListener("click", (e) => {
		if (N && e.detail) {
			e.preventDefault(), N = !1;
			return;
		}
		if (S === "album" || e.target.closest("a,button")) return;
		let t = e.target.closest("figure"), n = y.indexOf(t);
		n < 0 || (w = n, fe("album", e.detail > 0));
	}), v.addEventListener("wheel", (e) => {
		let t = e.deltaX || (e.shiftKey ? e.deltaY : 0);
		if (S === "grille" || !t || e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > Math.abs(t) || !T.length) return;
		e.preventDefault();
		let n = !A;
		clearTimeout(A), S === "bande" ? (G(), v.scrollLeft += t * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? v.clientWidth : 1)) : n && Z(Math.sign(t), !0), A = window.setTimeout(() => {
			A = 0, S === "bande" && T.length && X($(v.scrollLeft), !0);
		}, 140);
	}, { passive: !1 }), q(), Y(!1);
	let he = v.clientWidth;
	new ResizeObserver(() => {
		v.clientWidth !== he && (he = v.clientWidth, G(), Y(!1));
	}).observe(v);
}
function v(e = document) {
	for (let t of e.querySelectorAll("[data-folio]")) _(t);
}
export { v as initFolio };
