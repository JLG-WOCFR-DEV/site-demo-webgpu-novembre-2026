import { i as e, n as t, r as n, s as r } from "./gesture-Cs2Ab4zu.js";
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
		gauche: Math.max(f, n.left + ee * n.width, t?.left ?? -Infinity),
		haut: Math.max(p, n.top + m * n.height, t?.top ?? -Infinity),
		droite: Math.min(f + u, n.right - h * n.width, t?.right ?? Infinity),
		bas: Math.min(p + d, n.bottom - g * n.height, t?.bottom ?? Infinity)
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
	let S = x.map((e) => e.querySelector("img")), ue = x.map((e, t) => e.querySelector("h2,h3,h4,strong")?.textContent?.trim() || S[t]?.alt || l(t + 1)), de = x.map((e) => e.dataset.folioFamille?.trim() ?? ""), fe = x.map((e, t) => c([
		ue[t],
		e.textContent,
		S[t]?.alt,
		de[t]
	].join(" "))), C = o.find((e) => e === y.dataset.folio) ?? "bande", w = "", T = 0, E = x.map((e, t) => t), D = matchMedia("(prefers-reduced-motion: reduce)"), O = /* @__PURE__ */ new Map(), k = new n(0, t.doux), A = 0, j = 0, M = /* @__PURE__ */ new Set(), N = null, pe = [], me = () => {
		for (let e of pe.splice(0)) e();
	}, P = null, F = !1, I = document.createElement("div");
	I.className = "folio-barre";
	let L = document.createElement("input");
	L.type = "search", L.placeholder = "Rechercher", L.setAttribute("aria-label", "Rechercher dans les images");
	let he = document.createElement("div");
	he.className = "folio-filtres";
	let ge = ["", ...new Set(de.filter(Boolean))].map((e) => {
		let t = v(e || "Tout", (t) => {
			w !== e && (w = e, Ne(t));
		});
		return he.append(t), {
			valeur: e,
			b: t
		};
	}), _e = document.createElement("div");
	_e.className = "folio-modes";
	let ve = o.map((e) => {
		let t = v(s[e], (t) => Ae(e, t));
		return _e.append(t), t;
	});
	y.hasAttribute("data-folio-filtres") && y.dataset.folioFiltres !== "non" && I.append(L, he), I.append(_e);
	let R = document.createElement("div");
	R.className = "folio-index";
	let z = x.map((e, t) => {
		let n = v("", (e) => X(t, e), ue[t]), r = S[t];
		if (r) {
			let e = document.createElement("img");
			e.src = r.currentSrc || r.src, e.alt = "", e.loading = "lazy", n.append(e);
		} else n.textContent = l(t + 1);
		return R.append(n), n;
	}), B = document.createElement("div");
	B.className = "folio-navigation";
	let V = document.createElement("output");
	V.setAttribute("aria-label", "Image affichée");
	let H = v("←", (e) => Z(-1, e), "Image précédente"), U = v("→", (e) => Z(1, e), "Image suivante");
	B.append(V, H, U), y.prepend(I), y.append(R, B), y.classList.add("folio-pret");
	function ye() {
		if (!P) return;
		let { id: e, tenu: t, frein: n } = P;
		P = null, (t || n) && (F = !0), x[T]?.style.removeProperty("translate"), b.hasPointerCapture(e) && b.releasePointerCapture(e);
	}
	function W(e = !1) {
		if (N) {
			let t = N;
			N = null, clearTimeout(t.minuterie), e || t.poser();
		}
		ye(), clearTimeout(j), j = 0, cancelAnimationFrame(A), A = 0;
		for (let e of O.values()) e.cancel();
		O.clear();
		for (let e of M) e.remove();
		M.clear();
	}
	function G(e, t, n, r = 0, i = u) {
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
	function K(e = !1) {
		y.dataset.folio = C;
		for (let [e, t] of x.entries()) {
			let n = E.includes(e);
			t.classList.toggle("folio-selection", e === T), t.hidden = !n || C === "album" && e !== T, z[e].hidden = !n, z[e].setAttribute("aria-pressed", String(e === T));
		}
		R.hidden = C !== "album" || !E.length;
		let t = E.indexOf(T), n = V.textContent ?? "";
		V.textContent = t < 0 ? "Aucune image" : `${l(t + 1)} / ${l(E.length)}`, e ? xe(n, V.textContent) : be();
		let r = document.activeElement;
		H.disabled = t <= 0, U.disabled = t < 0 || t === E.length - 1, r === U && U.disabled && !H.disabled && H.focus({ preventScroll: !0 }), r === H && H.disabled && !U.disabled && U.focus({ preventScroll: !0 }), ve.forEach((e, t) => e.setAttribute("aria-pressed", String(o[t] === C))), ge.forEach(({ b: e, valeur: t }) => e.setAttribute("aria-pressed", String(t === w)));
		let i = z[T];
		i && !R.hidden && (R.scrollTop += i.getBoundingClientRect().top - R.getBoundingClientRect().top - (R.clientHeight - i.offsetHeight) / 2), e || R.classList.add("folio-immediat");
		for (let [e, n] of E.entries()) {
			let r = e - t;
			z[n].style.setProperty("--folio-arc", t < 0 ? "0" : Math.exp(-(r * r) / m).toFixed(3));
		}
		e || (R.offsetWidth, R.classList.remove("folio-immediat"));
	}
	let q = null;
	function be() {
		q?.remove(), q = null, V.style.removeProperty("color");
	}
	function xe(e, t) {
		be();
		let n = Number.parseInt(e, 10), r = Number.parseInt(t, 10);
		if (e === t || e.length !== t.length || !Number.isFinite(n) || !Number.isFinite(r) || n === r) return;
		let i = r > n, a = document.createElement("span");
		a.className = "folio-rouleau", a.setAttribute("aria-hidden", "true");
		let o = B.getBoundingClientRect(), s = V.getBoundingClientRect();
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
		a.append(...u), V.after(a), V.style.color = "transparent", q = a, window.setTimeout(() => {
			q === a && be();
		}, c + 20);
	}
	function J() {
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
	function Se(e) {
		let t = x[e];
		return Math.max(0, Math.min(b.scrollWidth - b.clientWidth, t.offsetLeft + (t.offsetWidth - b.clientWidth) / 2));
	}
	function Y(e, t = 0) {
		if (C !== "bande" || T < 0) return;
		let n = Se(T);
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
	function Ce(e, t, n = 0) {
		let r = ce(e), i = n + 155;
		if (r) {
			let e = r.getBoundingClientRect();
			t?.height && e.height && le(r).length === 1 ? G(r, [{
				transform: `translate(${t.left - e.left}px,${t.top - e.top}px) scale(${t.height / e.height})`,
				transformOrigin: "0 0"
			}, {
				transform: "none",
				transformOrigin: "0 0"
			}], 390) : (G(r, [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0)" }], g, n + 70), i = n + 70 + g - 20);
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
			G(e, n, Math.min(600, 60 + ee * t.length), o, "linear"), o += 55;
		}
	}
	function we(e, t, n) {
		if (!e || T < 0) return;
		let r = x[T], i = S[T];
		if (D.matches) G(r, [{ opacity: .8 }, { opacity: 1 }], 100);
		else {
			if (i) {
				let e = t && oe(i, C === "bande" ? b.getBoundingClientRect() : void 0);
				if (t && e) {
					let n = i.getBoundingClientRect();
					G(i, [se(t, n), se(e, n)], 420);
				} else G(i, [{ opacity: .1 }, { opacity: 1 }], 490);
			}
			Ce(r, n);
		}
	}
	function Te(e) {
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
	function Ee() {
		let e = R.getBoundingClientRect();
		return new Map(E.map((t) => {
			let n = z[t].getBoundingClientRect();
			return [z[t], {
				haut: n.top,
				vue: n.bottom > e.top && n.top < e.bottom
			}];
		}));
	}
	function De(e) {
		let t = R.getBoundingClientRect(), n = E.map((e) => z[e].getBoundingClientRect()), r = i(E.map((t, r) => {
			let i = e.get(z[t]);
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
			let c = z[t], l = e.get(c), u = n[i];
			if (!l) return;
			let d = r[i];
			d !== void 0 && a(G, c, 0, l.haut - u.top, 380, { retard: d });
			let f = c.querySelector("img");
			!l.vue && f && s(u.top, u.height) && G(f, [
				{ filter: h },
				{
					filter: h,
					offset: .2
				},
				{ filter: "none" }
			], 560, 120 + 40 * Math.min(8, o++), "linear");
		});
	}
	function X(e, t, n = 0) {
		if (!E.includes(e)) return;
		let r = T !== e, i = r && t && !D.matches && C === "album", a = i && !R.hidden ? Ee() : void 0;
		if (W(), T = e, K(t && !D.matches), Y(t, n), r && C === "album") {
			let n = S[e];
			i && n ? (Te(n), Ce(x[e], void 0, d)) : we(t), a && De(a);
		}
		r && J();
	}
	function Z(e, t) {
		let n = E[E.indexOf(T) + e];
		n !== void 0 && X(n, t);
	}
	function Oe(e) {
		return e ? x.map((e) => e.hidden ? null : {
			boite: e.getBoundingClientRect(),
			opacite: Number(getComputedStyle(e).opacity)
		}) : [];
	}
	function ke(e) {
		if (!e.length) return;
		let t = E.map((e) => x[e].getBoundingClientRect());
		E.forEach((n, r) => {
			let i = e[n], o = t[r], s = i ? i.boite.left - o.left : 0, c = i ? i.boite.top - o.top : 6, l = i?.opacite ?? 0;
			Math.abs(s) < .5 && Math.abs(c) < .5 && l === 1 || D.matches && l === 1 || (D.matches ? a(G, x[n], 0, 0, 100, { opacite: l }) : a(G, x[n], s, c, 250, { opacite: l }));
		});
	}
	function Ae(e, t) {
		if (C === e) return;
		let n = C !== "album" && e !== "album", r = Oe(t && n), i = S[T], a = T >= 0 ? ce(x[T]) : null, o = t && !n && !D.matches, s = o && i ? oe(i, C === "bande" ? b.getBoundingClientRect() : void 0) : void 0, c = o && a && le(a).length === 1 ? a.getBoundingClientRect() : void 0;
		W(), C = e, K(), C !== "bande" && (b.scrollLeft = 0), Y(!1), n ? ke(r) : we(t, s, c), J();
	}
	function je(e) {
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
		pe.push(() => {
			for (let [e, n] of t) for (let t of n) e.style.removeProperty(t);
		});
	}
	function Me() {
		let e = b.getBoundingClientRect();
		E.map((e) => x[e]).filter((t) => {
			let n = t.getBoundingClientRect();
			return n.right > Math.max(0, e.left) && n.left < Math.min(innerWidth, e.right) && n.bottom > 0 && n.top < innerHeight;
		}).sort((e, t) => {
			let n = e.getBoundingClientRect(), r = t.getBoundingClientRect();
			return Math.abs(n.top - r.top) > 4 ? n.top - r.top : n.left - r.left;
		}).forEach((e, t) => {
			let n = re * Math.min(8, t), r = e.querySelector("img");
			r && G(r, [
				{ filter: h },
				{
					filter: h,
					offset: .12
				},
				{ filter: "none" }
			], ne, n, "linear"), Ce(e, void 0, n + 40);
			let i = e.querySelector("figcaption"), a = i && e.classList.contains("folio-selection") ? getComputedStyle(i).boxShadow : "none";
			i && a !== "none" && G(i, [{ boxShadow: "inset 0 0 0 transparent" }, { boxShadow: a }], g, n + 40 + 70);
		});
	}
	function Ne(e) {
		let t = c(L.value), n = e && !D.matches && C !== "album", r = Oe(e && C !== "album" && !n), i = n ? x.filter((e) => !e.hidden) : [];
		if (n && je(i), E = x.flatMap((e, n) => (!w || de[n] === w) && fe[n].includes(t) ? [n] : []), !E.includes(T)) {
			let t = E.find((e) => e >= T) ?? E.at(-1) ?? -1;
			if (C === "album" && t >= 0) {
				me(), X(t, e);
				return;
			}
			ye(), T = t;
		}
		if (W(n), n && i.length) {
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
				me(), K(), Y(!1), e && Me();
			};
			N = {
				poser: t,
				minuterie: window.setTimeout(() => {
					N = null, t(!0);
				}, e + te)
			}, J();
		} else me(), K(), Y(!1), ke(r), J();
	}
	L.addEventListener("input", () => Ne(!1)), y.addEventListener("keydown", (e) => {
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
				let t = E.indexOf(z.indexOf(e.target)), n = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1, r = e.key === "Home" ? 0 : e.key === "End" ? E.length - 1 : Math.max(0, Math.min(E.length - 1, t + n)), i = E[r];
				i !== void 0 && (X(i, !1), z[i].focus({ preventScroll: !0 }));
			} else e.key === "ArrowRight" || e.key === "ArrowLeft" ? (e.preventDefault(), Z(e.key === "ArrowRight" ? 1 : -1, !1)) : E.length && (e.key === "Home" || e.key === "End") && (e.preventDefault(), X(e.key === "Home" ? E[0] : E.at(-1), !1));
		}
	});
	let Q = new e();
	b.addEventListener("dragstart", (e) => e.preventDefault()), b.addEventListener("pointerdown", (e) => {
		if (!e.isPrimary || e.button !== 0 || (F = !1, C === "grille" || !E.length || e.target.closest("a,button,input"))) return;
		let t = C === "bande" && (j !== 0 || A !== 0 && Math.abs(k.cible - b.scrollLeft) > 1);
		C === "bande" && W(), P = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			depart: b.scrollLeft,
			tenu: !1,
			frein: t
		}, Q.reset(), Q.add(e.timeStamp, e.clientX);
	}), b.addEventListener("pointermove", (e) => {
		if (P?.id !== e.pointerId) return;
		let t = e.clientX - P.x, n = e.clientY - P.y;
		if (!P.tenu) {
			if (Math.max(Math.abs(t), Math.abs(n)) < 6) return;
			if (Math.abs(n) > Math.abs(t)) {
				P = null;
				return;
			}
			P.tenu = !0, b.setPointerCapture(e.pointerId);
		}
		for (let t of e.getCoalescedEvents?.() ?? []) Q.add(t.timeStamp, t.clientX);
		Q.add(e.timeStamp, e.clientX), C === "bande" ? b.scrollLeft = P.depart - t : D.matches || (x[T].style.translate = `${Math.tanh(t / 180) * 28}px 0`);
	});
	function Pe(e) {
		let t = b.clientWidth, n = b.scrollWidth - t;
		if (n <= 0) return T;
		if (e <= 0) return E[0];
		if (e >= n) return E[E.length - 1];
		let r = e + t / 2, i = T, a = Infinity;
		for (let e of E) {
			let t = x[e], n = Math.abs(t.offsetLeft + t.offsetWidth / 2 - r);
			n < a && (i = e, a = n);
		}
		return i;
	}
	function $(e) {
		if (!P || P.id !== e.pointerId) return;
		let { tenu: t, x: n, frein: i } = P;
		if (ye(), !t) {
			if (i) {
				let e = Pe(b.scrollLeft);
				e !== T && (T = e, K(), J());
			}
			return;
		}
		if (e.type !== "pointerup") {
			Y(!1);
			return;
		}
		let a = -Q.get(e.timeStamp);
		if (C === "bande") X(Pe(r(b.scrollLeft, a)), !0, a);
		else {
			let t = r(n - e.clientX, a);
			Math.abs(t) > 24 && Z(Math.sign(t), !0);
		}
	}
	b.addEventListener("pointerup", $), b.addEventListener("pointercancel", $), b.addEventListener("lostpointercapture", $), b.addEventListener("click", (e) => {
		if (F && e.detail) {
			e.preventDefault(), F = !1;
			return;
		}
		if (C === "album" || e.target.closest("a,button")) return;
		let t = e.target.closest("figure"), n = x.indexOf(t);
		E.includes(n) && (T = n, Ae("album", e.detail > 0));
	}), b.addEventListener("wheel", (e) => {
		let t = e.deltaX || (e.shiftKey ? e.deltaY : 0);
		if (C === "grille" || !t || e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > Math.abs(t) || !E.length) return;
		e.preventDefault();
		let n = !j;
		clearTimeout(j), C === "bande" ? (W(), b.scrollLeft += t * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? b.clientWidth : 1)) : n && Z(Math.sign(t), !0), j = window.setTimeout(() => {
			j = 0, C === "bande" && E.length && X(Pe(b.scrollLeft), !0);
		}, 140);
	}, { passive: !1 }), K(), Y(!1);
	let Fe = b.clientWidth;
	new ResizeObserver(() => {
		b.clientWidth !== Fe && (Fe = b.clientWidth, W(), Y(!1));
	}).observe(b);
}
function b(e = document) {
	for (let t of e.querySelectorAll("[data-folio]")) y(t);
}
export { b as initFolio };
