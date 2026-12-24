import { c as e, i as t, n, r } from "./gesture-rqiOcv5R.js";
// src/presse/flip.ts
function i(e, t) {
	let n = t.seuil ?? .5, r = e.some((e) => e && e.depart > e.arrivee + n), i = (e, n) => !t.zone || e + n > 2 * t.zone.debut - t.zone.fin && e < 2 * t.zone.fin - t.zone.debut, a = e.map(() => void 0), o = 0, s = !1;
	for (let c = 0; c < e.length; c++) {
		let l = r ? c : e.length - 1 - c, u = e[l];
		!u || Math.abs(u.depart - u.arrivee) < n || (s || i(u.arrivee, u.longueur) || i(u.depart, u.longueur)) && (s = !0, a[l] = t.ecart * Math.min(t.plafond, o++));
	}
	return a;
}
function a(e, t, n, r, i, a = {}) {
	let o = n === 0 && r === 0, s = o ? {} : { transform: n === 0 ? `translateY(${r}px)` : `translate(${n}px,${r}px)` }, c = o ? {} : { transform: "none" };
	a.opacite !== void 0 && (s.opacity = a.opacite, c.opacity = 1), e(t, [s, c], i, a.retard ?? 0);
}
// src/presse/folio.ts
var o = [
	"bande",
	"grille",
	"album"
], s = {
	bande: "Bande",
	grille: "Grille",
	album: "Album"
}, c = (e) => e.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim(), l = (e) => String(e).padStart(2, "0"), u = "cubic-bezier(0.23,1,0.32,1)", d = 90, f = 520, p = 30, m = 3.5, h = "grayscale(1) contrast(0) brightness(1.86)", g = 220, ee = 80, _ = 160, te = 70, ne = 480, re = 45, ie = 280, ae = 40;
function oe(e, t) {
	let n = e.getBoundingClientRect(), r = getComputedStyle(e);
	if (!n.width || !n.height || !e.naturalWidth || !e.naturalHeight) return;
	let [i, a] = r.objectPosition.split(" ");
	if (!i?.endsWith("%") || !a?.endsWith("%")) return;
	let o = n.width / e.naturalWidth, s = n.height / e.naturalHeight, c = r.objectFit;
	if (c !== "cover" && c !== "contain" && !(c === "fill" && Math.abs(o / s - 1) < .015)) return;
	let l = c === "cover" ? Math.max(o, s) : Math.min(o, s), u = e.naturalWidth * l, d = e.naturalHeight * l, f = n.left + (n.width - u) * parseFloat(i) / 100, p = n.top + (n.height - d) * parseFloat(a) / 100, m = 0, h = 0, g = 0, ee = 0;
	if (r.clipPath !== "none") {
		let e = /^inset\(([^)]+)\)$/.exec(r.clipPath)?.[1]?.split(/\s+/);
		if (!e?.length || e.some((e) => !e.endsWith("%") && parseFloat(e) !== 0)) return;
		let t = e.map((e) => parseFloat(e) / 100);
		m = t[0], h = t[1] ?? m, g = t[2] ?? m, ee = t[3] ?? h;
	}
	let _ = {
		gauche: Math.max(f, n.left + ee * n.width, t?.left ?? -1e400),
		haut: Math.max(p, n.top + m * n.height, t?.top ?? -1e400),
		droite: Math.min(f + u, n.right - h * n.width, t?.right ?? 1e400),
		bas: Math.min(p + d, n.bottom - g * n.height, t?.bottom ?? 1e400)
	};
	if (!(_.droite <= _.gauche || _.bas <= _.haut)) return {
		gauche: f,
		haut: p,
		largeur: u,
		hauteur: d,
		visible: _,
		masque: `inset(${[
			(_.haut - p) / d,
			(f + u - _.droite) / u,
			(p + d - _.bas) / d,
			(_.gauche - f) / u
		].map((e) => 100 * e + "%").join(" ")})`
	};
}
function se(e, t) {
	return {
		objectFit: "fill",
		transformOrigin: "0 0",
		clipPath: e.masque,
		transform: `translate(${e.gauche - t.left}px, ${e.haut - t.top}px) scale(${e.largeur / t.width}, ${e.hauteur / t.height})`
	};
}
function ce(e) {
	let t = e.querySelector("figcaption");
	return t?.querySelector("h1,h2,h3,h4,h5,h6") ?? t?.querySelector("strong:not(p *)") ?? t?.firstElementChild;
}
function le(e) {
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
function v(e, t, n) {
	let r = document.createElement("button");
	return r.type = "button", r.textContent = e, n && r.setAttribute("aria-label", n), r.addEventListener("click", (e) => t(e.detail > 0)), r;
}
function y(y) {
	if (y.classList.contains("folio-pret")) return;
	let b = y.querySelector(":scope > [data-folio-piste]");
	if (!b) return;
	let x = [...b.querySelectorAll(":scope > figure")];
	if (!x.length) return;
	let S = x.map((e) => e.querySelector("img")), ue = x.map((e, t) => e.querySelector("h2,h3,h4,strong")?.textContent?.trim() || S[t]?.alt || l(t + 1)), de = x.map((e) => e.dataset.folioFamille?.trim() ?? ""), et = x.map((e, t) => c([
		ue[t],
		e.textContent,
		S[t]?.alt,
		de[t]
	].join(" "))), C = o.find((e) => e === y.dataset.folio) ?? "bande", w = "", T = 0, E = x.map((e, t) => t), D = matchMedia("(prefers-reduced-motion: reduce)"), O = /* @__PURE__ */ new Map(), k = new r(0, n.doux), A = 0, j = 0, M = /* @__PURE__ */ new Set(), N = null, tt = [], P = () => {
		for (let e of tt.splice(0)) e();
	}, F = null, I = !1, L = document.createElement("div");
	L.className = "folio-barre";
	let R = document.createElement("input");
	R.type = "search", R.placeholder = "Rechercher", R.setAttribute("aria-label", "Rechercher dans les images");
	let nt = document.createElement("div");
	nt.className = "folio-filtres";
	let rt = ["", ...new Set(de.filter(Boolean))].map((e) => {
		let t = v(e || "Tout", (t) => {
			w !== e && (w = e, cn(t));
		});
		return nt.append(t), {
			valeur: e,
			b: t
		};
	}), it = document.createElement("div");
	it.className = "folio-modes";
	let at = o.map((e) => {
		let t = v(s[e], (t) => an(e, t));
		return it.append(t), t;
	});
	y.hasAttribute("data-folio-filtres") && y.dataset.folioFiltres !== "non" && L.append(R, nt), L.append(it);
	let z = document.createElement("div");
	z.className = "folio-index";
	let B = x.map((e, t) => {
		let n = v("", (e) => Z(t, e), ue[t]), r = S[t];
		if (r) {
			let e = document.createElement("img");
			e.src = r.currentSrc || r.src, e.alt = "", e.loading = "lazy", n.append(e);
		} else n.textContent = l(t + 1);
		return z.append(n), n;
	}), V = document.createElement("div");
	V.className = "folio-navigation";
	let H = document.createElement("output");
	H.setAttribute("aria-label", "Image affichée");
	let U = v("←", (e) => Q(-1, e), "Image précédente"), W = v("→", (e) => Q(1, e), "Image suivante");
	V.append(H, U, W), y.prepend(L), y.append(z, V), y.classList.add("folio-pret");
	function ot() {
		if (!F) return;
		let { id: e, tenu: t, frein: n } = F;
		F = null, (t || n) && (I = !0), x[T]?.style.removeProperty("translate"), b.hasPointerCapture(e) && b.releasePointerCapture(e);
	}
	function G(e = !1) {
		if (N) {
			let t = N;
			N = null, clearTimeout(t.minuterie), e || t.poser();
		}
		ot(), clearTimeout(j), j = 0, cancelAnimationFrame(A), A = 0;
		for (let e of O.values()) e.cancel();
		O.clear();
		for (let e of M) e.remove();
		M.clear();
	}
	function K(e, t, n, r = 0, i = u) {
		O.get(e)?.cancel();
		let a = e.animate(t, {
			duration: n,
			delay: r,
			easing: i,
			fill: "backwards"
		});
		O.set(e, a), a.onfinish = () => {
			O.get(e) === a && O.delete(e);
		};
	}
	function q(e = !1) {
		y.dataset.folio = C;
		for (let [e, t] of x.entries()) {
			let n = E.includes(e);
			t.classList.toggle("folio-selection", e === T), t.hidden = !n || C === "album" && e !== T, B[e].hidden = !n, B[e].setAttribute("aria-pressed", String(e === T));
		}
		z.hidden = C !== "album" || !E.length;
		let t = E.indexOf(T), n = H.textContent ?? "";
		H.textContent = t < 0 ? "Aucune image" : `${l(t + 1)} / ${l(E.length)}`, e ? ct(n, H.textContent) : st();
		let r = document.activeElement;
		U.disabled = t <= 0, W.disabled = t < 0 || t === E.length - 1, r === W && W.disabled && !U.disabled && U.focus({ preventScroll: !0 }), r === U && U.disabled && !W.disabled && W.focus({ preventScroll: !0 }), at.forEach((e, t) => e.setAttribute("aria-pressed", String(o[t] === C))), rt.forEach(({ b: e, valeur: t }) => e.setAttribute("aria-pressed", String(t === w)));
		let i = B[T];
		i && !z.hidden && (z.scrollTop += i.getBoundingClientRect().top - z.getBoundingClientRect().top - (z.clientHeight - i.offsetHeight) / 2), e || z.classList.add("folio-immediat");
		for (let [e, n] of E.entries()) {
			let r = e - t;
			B[n].style.setProperty("--folio-arc", t < 0 ? "0" : Math.exp(-(r * r) / m).toFixed(3));
		}
		e || (z.offsetWidth, z.classList.remove("folio-immediat"));
	}
	let J = null;
	function st() {
		J?.remove(), J = null, H.style.removeProperty("color");
	}
	function ct(e, t) {
		st();
		let n = Number.parseInt(e, 10), r = Number.parseInt(t, 10);
		if (e === t || e.length !== t.length || !Number.isFinite(n) || !Number.isFinite(r) || n === r) return;
		let i = r > n, a = document.createElement("span");
		a.className = "folio-rouleau", a.setAttribute("aria-hidden", "true");
		let o = V.getBoundingClientRect(), s = H.getBoundingClientRect();
		Object.assign(a.style, {
			left: s.left - o.left + "px",
			top: s.top - o.top + "px"
		});
		let c = 0, l = 0, u = [];
		for (let n = t.length - 1; n >= 0; n--) {
			let r = document.createElement("span");
			if (r.className = "folio-chiffre", e[n] === t[n]) r.textContent = t[n];
			else {
				let a = document.createElement("span"), [o, s] = i ? [e[n], t[n]] : [t[n], e[n]];
				for (let e of [o, s]) {
					let t = document.createElement("span");
					t.textContent = e, a.append(t);
				}
				r.append(a);
				let u = ae * l++;
				c = Math.max(c, u + ie), a.animate(i ? [{ transform: "translateY(0)" }, { transform: "translateY(-50%)" }] : [{ transform: "translateY(-50%)" }, { transform: "translateY(0)" }], {
					duration: ie,
					delay: u,
					easing: "cubic-bezier(0.77,0,0.175,1)",
					fill: "both"
				});
			}
			u.unshift(r);
		}
		a.append(...u), H.after(a), H.style.color = "transparent", J = a, window.setTimeout(() => {
			J === a && st();
		}, c + 20);
	}
	function Y() {
		y.dispatchEvent(new CustomEvent("folio:change", {
			bubbles: !0,
			detail: {
				index: T,
				vue: C,
				famille: w,
				total: E.length
			}
		}));
	}
	function X(e, t = 0) {
		if (C !== "bande" || T < 0) return;
		let n = function(e) {
			let t = x[e];
			return Math.max(0, Math.min(b.scrollWidth - b.clientWidth, t.offsetLeft + (t.offsetWidth - b.clientWidth) / 2));
		}(T);
		if (!e || D.matches) {
			b.scrollLeft = n;
			return;
		}
		k.pose(b.scrollLeft), k.lacher(t, n);
		let r = performance.now(), i = (e) => {
			let t = k.pas(Math.max(0, (e - r) / 1e3));
			r = e, b.scrollLeft = k.x, A = t ? requestAnimationFrame(i) : 0;
		};
		A = requestAnimationFrame(i);
	}
	function lt(e, t, n = 0) {
		let r = ce(e), i = n + 155;
		if (r) {
			let e = r.getBoundingClientRect();
			t?.height && e.height && le(r).length === 1 ? K(r, [{
				transform: `translate(${t.left - e.left}px,${t.top - e.top}px) scale(${t.height / e.height})`,
				transformOrigin: "0 0"
			}, {
				transform: "none",
				transformOrigin: "0 0"
			}], 390) : (K(r, [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0)" }], g, n + 70), i = n + 70 + g - 20);
		}
		let a = [...e.querySelectorAll("figcaption p")].filter((e) => e !== r && !e.contains(r ?? null)), o = i;
		for (let e of a) {
			let t = le(e), n = [{
				clipPath: "inset(0 0 100% 0)",
				easing: u
			}];
			for (let e of t) n.push({
				clipPath: `inset(0 0 ${100 * (1 - e)}% 0)`,
				easing: u
			});
			K(e, n, Math.min(600, 60 + ee * t.length), o, "linear"), o += 55;
		}
	}
	function ut(e, t, n) {
		if (!e || T < 0) return;
		let r = x[T], i = S[T];
		if (D.matches) K(r, [{ opacity: .8 }, { opacity: 1 }], 100);
		else {
			if (i) {
				let e = t && oe(i, C === "bande" ? b.getBoundingClientRect() : void 0);
				if (t && e) {
					let n = i.getBoundingClientRect();
					K(i, [se(t, n), se(e, n)], 420);
				} else K(i, [{ opacity: .1 }, { opacity: 1 }], 490);
			}
			lt(r, n);
		}
	}
	function dt(e) {
		let t = e.getBoundingClientRect(), n = b.getBoundingClientRect();
		if (!t.width || !t.height) return;
		let r = document.createElement("div");
		r.className = "folio-voile", r.setAttribute("aria-hidden", "true"), Object.assign(r.style, {
			left: t.left - n.left + "px",
			top: t.top - n.top + "px",
			width: t.width + "px",
			height: t.height + "px"
		}), b.append(r), M.add(r);
		let i = performance.now(), a = () => {
			if (!M.has(r)) return;
			let e = r.animate([{ opacity: 1 }, { opacity: 0 }], {
				duration: f,
				delay: Math.max(0, d - (performance.now() - i)),
				easing: "linear",
				fill: "both"
			});
			e.onfinish = () => {
				r.remove(), M.delete(r);
			};
		};
		e.complete && e.naturalWidth ? a() : Promise.race([e.decode().catch(() => void 0), new Promise((e) => setTimeout(e, 1e3))]).then(a);
	}
	function en() {
		let e = z.getBoundingClientRect();
		return new Map(E.map((t) => {
			let n = B[t].getBoundingClientRect();
			return [B[t], {
				haut: n.top,
				vue: n.bottom > e.top && n.top < e.bottom
			}];
		}));
	}
	function tn(e) {
		let t = z.getBoundingClientRect(), n = E.map((e) => B[e].getBoundingClientRect()), r = i(E.map((t, r) => {
			let i = e.get(B[t]);
			return i && {
				depart: i.haut,
				arrivee: n[r].top,
				longueur: n[r].height
			};
		}), {
			ecart: p,
			plafond: 8,
			zone: {
				debut: t.top,
				fin: t.bottom
			}
		}), o = 0, s = (e, n) => e + n > t.top && e < t.bottom;
		E.forEach((t, i) => {
			let c = B[t], l = e.get(c), u = n[i];
			if (!l) return;
			let d = r[i];
			d !== void 0 && a(K, c, 0, l.haut - u.top, 380, { retard: d });
			let f = c.querySelector("img");
			!l.vue && f && s(u.top, u.height) && K(f, [
				{ filter: h },
				{
					filter: h,
					offset: .2
				},
				{ filter: "none" }
			], 560, 120 + 40 * Math.min(8, o++), "linear");
		});
	}
	function Z(e, t, n = 0) {
		if (!E.includes(e)) return;
		let r = T !== e, i = r && t && !D.matches && C === "album", a = i && !z.hidden ? en() : void 0;
		if (G(), T = e, q(t && !D.matches), X(t, n), r && C === "album") {
			let n = S[e];
			i && n ? (dt(n), lt(x[e], void 0, d)) : ut(t), a && tn(a);
		}
		r && Y();
	}
	function Q(e, t) {
		let n = E[E.indexOf(T) + e];
		n !== void 0 && Z(n, t);
	}
	function nn(e) {
		return e ? x.map((e) => e.hidden ? null : {
			boite: e.getBoundingClientRect(),
			opacite: Number(getComputedStyle(e).opacity)
		}) : [];
	}
	function rn(e) {
		if (!e.length) return;
		let t = E.map((e) => x[e].getBoundingClientRect());
		E.forEach((n, r) => {
			let i = e[n], o = t[r], s = i ? i.boite.left - o.left : 0, c = i ? i.boite.top - o.top : 6, l = i?.opacite ?? 0;
			Math.abs(s) < .5 && Math.abs(c) < .5 && l === 1 || D.matches && l === 1 || (D.matches ? a(K, x[n], 0, 0, 100, { opacite: l }) : a(K, x[n], s, c, 250, { opacite: l }));
		});
	}
	function an(e, t) {
		if (C === e) return;
		let n = C !== "album" && e !== "album", r = nn(t && n), i = S[T], a = T >= 0 ? ce(x[T]) : null, o = t && !n && !D.matches, s = o && i ? oe(i, C === "bande" ? b.getBoundingClientRect() : void 0) : void 0, c = o && a && le(a).length === 1 ? a.getBoundingClientRect() : void 0;
		G(), C = e, q(), C !== "bande" && (b.scrollLeft = 0), X(!1), n ? rn(r) : ut(t, s, c), Y();
	}
	function on(e) {
		let t = [];
		for (let n of e) for (let e of n.getAnimations({ subtree: !0 })) {
			let n = e.effect, r = n?.target;
			if (!n || !r) continue;
			let i = [...new Set(n.getKeyframes().flatMap((e) => Object.keys(e)))].filter((e) => ![
				"offset",
				"computedOffset",
				"easing",
				"composite"
			].includes(e)).map((e) => e.replace(/[A-Z]/g, (e) => "-" + e.toLowerCase()));
			try {
				e.commitStyles(), t.push([r, i]);
			} catch {}
		}
		tt.push(() => {
			for (let [e, n] of t) for (let t of n) e.style.removeProperty(t);
		});
	}
	function sn() {
		let e = b.getBoundingClientRect();
		E.map((e) => x[e]).filter((t) => {
			let n = t.getBoundingClientRect();
			return n.right > Math.max(0, e.left) && n.left < Math.min(innerWidth, e.right) && n.bottom > 0 && n.top < innerHeight;
		}).sort((e, t) => {
			let n = e.getBoundingClientRect(), r = t.getBoundingClientRect();
			return Math.abs(n.top - r.top) > 4 ? n.top - r.top : n.left - r.left;
		}).forEach((e, t) => {
			let n = re * Math.min(8, t), r = e.querySelector("img");
			r && K(r, [
				{ filter: h },
				{
					filter: h,
					offset: .12
				},
				{ filter: "none" }
			], ne, n, "linear"), lt(e, void 0, n + 40);
			let i = e.querySelector("figcaption"), a = i && e.classList.contains("folio-selection") ? getComputedStyle(i).boxShadow : "none";
			i && a !== "none" && K(i, [{ boxShadow: "inset 0 0 0 transparent" }, { boxShadow: a }], g, n + 40 + 70);
		});
	}
	function cn(e) {
		let t = c(R.value), n = e && !D.matches && C !== "album", r = nn(e && C !== "album" && !n), i = n ? x.filter((e) => !e.hidden) : [];
		if (n && on(i), E = x.flatMap((e, n) => (!w || de[n] === w) && et[n].includes(t) ? [n] : []), !E.includes(T)) {
			let t = E.find((e) => e >= T) ?? E.at(-1) ?? -1;
			if (C === "album" && t >= 0) {
				P(), Z(t, e);
				return;
			}
			ot(), T = t;
		}
		if (G(n), n && i.length) {
			let e = 0;
			for (let t of i) {
				let n = Number(getComputedStyle(t).opacity), r = _ * n;
				e = Math.max(e, r);
				let i = t.animate([{ opacity: n }, { opacity: 0 }], {
					duration: r,
					easing: "linear",
					fill: "forwards"
				});
				O.set(t, i);
			}
			let t = (e = !1) => {
				for (let e of i) O.get(e)?.cancel(), O.delete(e);
				P(), q(), X(!1), e && sn();
			};
			N = {
				poser: t,
				minuterie: window.setTimeout(() => {
					N = null, t(!0);
				}, e + te)
			}, Y();
		} else P(), q(), X(!1), rn(r), Y();
	}
	R.addEventListener("input", () => cn(!1)), y.addEventListener("keydown", (e) => {
		if (!(e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,textarea,select,[contenteditable]"))) {
			if (z.contains(e.target) && [
				"ArrowUp",
				"ArrowDown",
				"ArrowLeft",
				"ArrowRight",
				"Home",
				"End"
			].includes(e.key)) {
				e.preventDefault();
				let t = E.indexOf(B.indexOf(e.target)), n = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1, r = e.key === "Home" ? 0 : e.key === "End" ? E.length - 1 : Math.max(0, Math.min(E.length - 1, t + n)), i = E[r];
				i !== void 0 && (Z(i, !1), B[i].focus({ preventScroll: !0 }));
			} else e.key === "ArrowRight" || e.key === "ArrowLeft" ? (e.preventDefault(), Q(e.key === "ArrowRight" ? 1 : -1, !1)) : E.length && (e.key === "Home" || e.key === "End") && (e.preventDefault(), Z(e.key === "Home" ? E[0] : E.at(-1), !1));
		}
	});
	let $ = new t();
	b.addEventListener("dragstart", (e) => e.preventDefault()), b.addEventListener("pointerdown", (e) => {
		if (!e.isPrimary || e.button !== 0 || (I = !1, C === "grille" || !E.length || e.target.closest("a,button,input"))) return;
		let t = C === "bande" && (j !== 0 || A !== 0 && Math.abs(k.cible - b.scrollLeft) > 1);
		C === "bande" && G(), F = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			depart: b.scrollLeft,
			tenu: !1,
			frein: t
		}, $.reset(), $.add(e.timeStamp, e.clientX);
	}), b.addEventListener("pointermove", (e) => {
		if (F?.id !== e.pointerId) return;
		let t = e.clientX - F.x, n = e.clientY - F.y;
		if (!F.tenu) {
			if (Math.max(Math.abs(t), Math.abs(n)) < 6) return;
			if (Math.abs(n) > Math.abs(t)) {
				F = null;
				return;
			}
			F.tenu = !0, b.setPointerCapture(e.pointerId);
		}
		for (let t of e.getCoalescedEvents?.() ?? []) $.add(t.timeStamp, t.clientX);
		$.add(e.timeStamp, e.clientX), C === "bande" ? b.scrollLeft = F.depart - t : D.matches || (x[T].style.translate = `${Math.tanh(t / 180) * 28}px 0`);
	});
	function ln(e) {
		let t = b.clientWidth, n = b.scrollWidth - t;
		if (n <= 0) return T;
		if (e <= 0) return E[0];
		if (e >= n) return E[E.length - 1];
		let r = e + t / 2, i = T, a = 1e400;
		for (let e of E) {
			let t = x[e], n = Math.abs(t.offsetLeft + t.offsetWidth / 2 - r);
			n < a && (i = e, a = n);
		}
		return i;
	}
	function un(t) {
		if (!F || F.id !== t.pointerId) return;
		let { tenu: n, x: r, frein: i } = F;
		if (ot(), !n) {
			if (i) {
				let e = ln(b.scrollLeft);
				e !== T && (T = e, q(), Y());
			}
			return;
		}
		if (t.type !== "pointerup") {
			X(!1);
			return;
		}
		let a = -$.get(t.timeStamp);
		if (C === "bande") Z(ln(e(b.scrollLeft, a)), !0, a);
		else {
			let n = e(r - t.clientX, a);
			Math.abs(n) > 24 && Q(Math.sign(n), !0);
		}
	}
	b.addEventListener("pointerup", un), b.addEventListener("pointercancel", un), b.addEventListener("lostpointercapture", un), b.addEventListener("click", (e) => {
		if (I && e.detail) {
			e.preventDefault(), I = !1;
			return;
		}
		if (C === "album" || e.target.closest("a,button")) return;
		let t = e.target.closest("figure"), n = x.indexOf(t);
		E.includes(n) && (T = n, an("album", e.detail > 0));
	}), b.addEventListener("wheel", (e) => {
		let t = e.deltaX || (e.shiftKey ? e.deltaY : 0);
		if (C === "grille" || !t || e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > Math.abs(t) || !E.length) return;
		e.preventDefault();
		let n = !j;
		clearTimeout(j), C === "bande" ? (G(), b.scrollLeft += t * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? b.clientWidth : 1)) : n && Q(Math.sign(t), !0), j = window.setTimeout(() => {
			j = 0, C === "bande" && E.length && Z(ln(b.scrollLeft), !0);
		}, 140);
	}, { passive: !1 }), q(), X(!1);
	let dn = b.clientWidth;
	new ResizeObserver(() => {
		b.clientWidth !== dn && (dn = b.clientWidth, G(), X(!1));
	}).observe(b);
}
function b(e = document) {
	for (let t of e.querySelectorAll("[data-folio]")) y(t);
}
export { b as initFolio };
