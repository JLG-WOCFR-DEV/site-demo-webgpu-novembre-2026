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
	].join(" "))), g = i.find((e) => e === u.dataset.folio) ?? "bande", _ = "", v = 0, y = f.map((e, t) => t), b = matchMedia("(prefers-reduced-motion: reduce)"), x = /* @__PURE__ */ new Map(), S = new n(0, t.doux), C = 0, w = 0, T = /* @__PURE__ */ new Set(), E = null, D = !1, O = document.createElement("div");
	O.className = "folio-barre";
	let k = document.createElement("input");
	k.type = "search", k.placeholder = "Rechercher", k.setAttribute("aria-label", "Rechercher dans les images");
	let A = document.createElement("div");
	A.className = "folio-filtres";
	let te = ["", ...new Set(h.filter(Boolean))].map((e) => {
		let t = l(e || "Tout", (t) => {
			_ !== e && (_ = e, X(t));
		});
		return A.append(t), {
			valeur: e,
			b: t
		};
	}), j = document.createElement("div");
	j.className = "folio-modes";
	let ne = i.map((e) => {
		let t = l(a[e], (t) => Y(e, t));
		return j.append(t), t;
	});
	u.hasAttribute("data-folio-filtres") && u.dataset.folioFiltres !== "non" && O.append(k, A), O.append(j);
	let M = document.createElement("div");
	M.className = "folio-index";
	let N = f.map((e, t) => {
		let n = l("", (e) => G(t, e), m[t]), r = p[t];
		if (r) {
			let e = document.createElement("img");
			e.src = r.currentSrc || r.src, e.alt = "", e.loading = "lazy", n.append(e);
		} else n.textContent = s(t + 1);
		return M.append(n), n;
	}), P = document.createElement("div");
	P.className = "folio-navigation";
	let F = document.createElement("output");
	F.setAttribute("aria-label", "Image affichée");
	let I = l("←", (e) => K(-1, e), "Image précédente"), L = l("→", (e) => K(1, e), "Image suivante");
	P.append(F, I, L), u.prepend(O), u.append(M, P), u.classList.add("folio-pret");
	function R() {
		if (!E) return;
		let { id: e, tenu: t, frein: n } = E;
		E = null, (t || n) && (D = !0), f[v]?.style.removeProperty("translate"), d.hasPointerCapture(e) && d.releasePointerCapture(e);
	}
	function z(e = !1) {
		R(), clearTimeout(w), w = 0, cancelAnimationFrame(C), C = 0;
		for (let e of x.values()) e.cancel();
		if (x.clear(), !e) {
			for (let e of T) e.remove();
			T.clear();
		}
	}
	function B(e, t, n, r = 0) {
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
	function V() {
		u.dataset.folio = g;
		for (let [e, t] of f.entries()) {
			let n = y.includes(e);
			t.classList.toggle("folio-selection", e === v), t.hidden = !n || g === "album" && e !== v, N[e].hidden = !n, N[e].setAttribute("aria-pressed", String(e === v));
		}
		M.hidden = g !== "album" || !y.length;
		let e = y.indexOf(v);
		F.textContent = e < 0 ? "Aucune image" : `${s(e + 1)} / ${s(y.length)}`;
		let t = document.activeElement;
		I.disabled = e <= 0, L.disabled = e < 0 || e === y.length - 1, t === L && L.disabled && !I.disabled && I.focus({ preventScroll: !0 }), t === I && I.disabled && !L.disabled && L.focus({ preventScroll: !0 }), ne.forEach((e, t) => e.setAttribute("aria-pressed", String(i[t] === g))), te.forEach(({ b: e, valeur: t }) => e.setAttribute("aria-pressed", String(t === _)));
		let n = N[v];
		n && !M.hidden && (M.scrollTop += n.getBoundingClientRect().top - M.getBoundingClientRect().top - (M.clientHeight - n.offsetHeight) / 2);
	}
	function H() {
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
	function re(e) {
		let t = f[e];
		return Math.max(0, Math.min(d.scrollWidth - d.clientWidth, t.offsetLeft + (t.offsetWidth - d.clientWidth) / 2));
	}
	function U(e, t = 0) {
		if (g !== "bande" || v < 0) return;
		let n = re(v);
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
	function W(e, t) {
		if (!e || v < 0) return;
		let n = f[v], r = p[v];
		if (b.matches) {
			B(n, [{ opacity: .8 }, { opacity: 1 }], 100);
			return;
		}
		if (r) {
			let e = r.getBoundingClientRect();
			t?.width && t.height && e.width && e.height ? B(r, [{
				transform: `translate(${t.left - e.left}px,${t.top - e.top}px) scale(${t.width / e.width},${t.height / e.height})`,
				transformOrigin: "0 0"
			}, {
				transform: "none",
				transformOrigin: "0 0"
			}], 420) : B(r, [{ opacity: .15 }, { opacity: 1 }], 280);
		}
		let i = n.querySelector("figcaption > :first-child"), a = n.querySelector("figcaption > p");
		i && B(i, [{
			clipPath: "inset(0 0 100% 0)",
			transform: "translateY(.18em)"
		}, {
			clipPath: "inset(0)",
			transform: "none"
		}], 250, 35), a && a !== i && B(a, [{
			opacity: 0,
			transform: "translateY(.3em)"
		}, {
			opacity: 1,
			transform: "none"
		}], 230, 85);
	}
	function G(e, t, n = 0) {
		if (!y.includes(e)) return;
		let r = v !== e, i = p[v], a = r && t && !b.matches && g === "album";
		if (a && i?.complete && i.naturalWidth) {
			let e = i.getBoundingClientRect(), t = d.getBoundingClientRect(), n = new Image();
			n.alt = "", n.setAttribute("aria-hidden", "true"), n.className = "folio-sortante", n.src = i.currentSrc || i.src, Object.assign(n.style, {
				left: e.left - t.left + "px",
				top: e.top - t.top + "px",
				width: e.width + "px",
				height: e.height + "px"
			});
			let r = getComputedStyle(i).opacity;
			d.insertBefore(n, d.querySelector(":scope > .folio-sortante")), T.add(n);
			let a = n.animate([{ opacity: r }, { opacity: 0 }], {
				duration: 180,
				easing: c
			});
			a.onfinish = () => {
				n.remove(), T.delete(n);
			};
		}
		z(a), v = e, V(), U(t, n), r && g === "album" && W(t), r && H();
	}
	function K(e, t) {
		let n = y[y.indexOf(v) + e];
		n !== void 0 && G(n, t);
	}
	function q(e) {
		return e ? f.map((e) => e.hidden ? null : {
			boite: e.getBoundingClientRect(),
			opacite: Number(getComputedStyle(e).opacity)
		}) : [];
	}
	function J(e) {
		if (!e.length) return;
		let t = y.map((e) => f[e].getBoundingClientRect());
		y.forEach((n, r) => {
			let i = e[n], a = t[r], o = i ? i.boite.left - a.left : 0, s = i ? i.boite.top - a.top : 6, c = i?.opacite ?? 0;
			if (Math.abs(o) < .5 && Math.abs(s) < .5 && c === 1 || b.matches && c === 1) return;
			let l = b.matches ? "none" : `translate(${o}px,${s}px)`;
			B(f[n], [{
				transform: l,
				opacity: c
			}, {
				transform: "none",
				opacity: 1
			}], b.matches ? 100 : 250);
		});
	}
	function Y(e, t) {
		if (g === e) return;
		let n = g !== "album" && e !== "album", r = q(t && n), i = p[v]?.getBoundingClientRect();
		z(), g = e, V(), g !== "bande" && (d.scrollLeft = 0), U(!1), n ? J(r) : W(t, i), H();
	}
	function X(e) {
		let t = o(k.value), n = q(e && g !== "album");
		if (y = f.flatMap((e, n) => (!_ || h[n] === _) && ee[n].includes(t) ? [n] : []), !y.includes(v)) {
			let t = y.find((e) => e >= v) ?? y.at(-1) ?? -1;
			if (g === "album" && t >= 0) {
				G(t, e);
				return;
			}
			R(), v = t;
		}
		z(), V(), U(!1), J(n), H();
	}
	k.addEventListener("input", () => X(!1)), u.addEventListener("keydown", (e) => {
		if (!(e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,textarea,select,[contenteditable]"))) {
			if (M.contains(e.target) && [
				"ArrowUp",
				"ArrowDown",
				"ArrowLeft",
				"ArrowRight",
				"Home",
				"End"
			].includes(e.key)) {
				e.preventDefault();
				let t = y.indexOf(N.indexOf(e.target)), n = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1, r = e.key === "Home" ? 0 : e.key === "End" ? y.length - 1 : Math.max(0, Math.min(y.length - 1, t + n)), i = y[r];
				i !== void 0 && (G(i, !1), N[i].focus({ preventScroll: !0 }));
			} else e.key === "ArrowRight" || e.key === "ArrowLeft" ? (e.preventDefault(), K(e.key === "ArrowRight" ? 1 : -1, !1)) : y.length && (e.key === "Home" || e.key === "End") && (e.preventDefault(), G(e.key === "Home" ? y[0] : y.at(-1), !1));
		}
	});
	let Z = new e();
	d.addEventListener("dragstart", (e) => e.preventDefault()), d.addEventListener("pointerdown", (e) => {
		if (!e.isPrimary || e.button !== 0 || (D = !1, g === "grille" || !y.length || e.target.closest("a,button,input"))) return;
		let t = g === "bande" && (w !== 0 || C !== 0 && Math.abs(S.cible - d.scrollLeft) > 1);
		g === "bande" && z(), E = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			depart: d.scrollLeft,
			tenu: !1,
			frein: t
		}, Z.reset(), Z.add(e.timeStamp, e.clientX);
	}), d.addEventListener("pointermove", (e) => {
		if (E?.id !== e.pointerId) return;
		let t = e.clientX - E.x, n = e.clientY - E.y;
		if (!E.tenu) {
			if (Math.max(Math.abs(t), Math.abs(n)) < 6) return;
			if (Math.abs(n) > Math.abs(t)) {
				E = null;
				return;
			}
			E.tenu = !0, d.setPointerCapture(e.pointerId);
		}
		for (let t of e.getCoalescedEvents?.() ?? []) Z.add(t.timeStamp, t.clientX);
		Z.add(e.timeStamp, e.clientX), g === "bande" ? d.scrollLeft = E.depart - t : b.matches || (f[v].style.translate = `${Math.tanh(t / 180) * 28}px 0`);
	});
	function Q(e) {
		let t = d.clientWidth, n = d.scrollWidth - t;
		if (n <= 0) return v;
		if (e <= 0) return y[0];
		if (e >= n) return y[y.length - 1];
		let r = e + t / 2, i = v, a = Infinity;
		for (let e of y) {
			let t = f[e], n = Math.abs(t.offsetLeft + t.offsetWidth / 2 - r);
			n < a && (i = e, a = n);
		}
		return i;
	}
	function $(e) {
		if (!E || E.id !== e.pointerId) return;
		let { tenu: t, x: n, frein: i } = E;
		if (R(), !t) {
			if (i) {
				let e = Q(d.scrollLeft);
				e !== v && (v = e, V(), H());
			}
			return;
		}
		if (e.type !== "pointerup") {
			U(!1);
			return;
		}
		let a = -Z.get(e.timeStamp);
		if (g === "bande") G(Q(r(d.scrollLeft, a)), !0, a);
		else {
			let t = r(n - e.clientX, a);
			Math.abs(t) > 24 && K(Math.sign(t), !0);
		}
	}
	d.addEventListener("pointerup", $), d.addEventListener("pointercancel", $), d.addEventListener("lostpointercapture", $), d.addEventListener("click", (e) => {
		if (D && e.detail) {
			e.preventDefault(), D = !1;
			return;
		}
		if (g === "album" || e.target.closest("a,button")) return;
		let t = e.target.closest("figure"), n = f.indexOf(t);
		n < 0 || (v = n, Y("album", e.detail > 0));
	}), d.addEventListener("wheel", (e) => {
		let t = e.deltaX || (e.shiftKey ? e.deltaY : 0);
		if (g === "grille" || !t || e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > Math.abs(t) || !y.length) return;
		e.preventDefault();
		let n = !w;
		clearTimeout(w), g === "bande" ? (z(), d.scrollLeft += t * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? d.clientWidth : 1)) : n && K(Math.sign(t), !0), w = window.setTimeout(() => {
			w = 0, g === "bande" && y.length && G(Q(d.scrollLeft), !0);
		}, 140);
	}, { passive: !1 }), V(), U(!1);
	let ie = d.clientWidth;
	new ResizeObserver(() => {
		d.clientWidth !== ie && (ie = d.clientWidth, z(), U(!1));
	}).observe(d);
}
function d(e = document) {
	for (let t of e.querySelectorAll("[data-folio]")) u(t);
}
export { d as initFolio };
