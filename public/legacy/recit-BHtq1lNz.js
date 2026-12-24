// src/presse/recit.ts
var e = [
	"plan",
	"teintes",
	"descente",
	"fonds"
], t = (e, t = 0, n = 1) => Math.max(t, Math.min(n, e)), n = (e) => e * e * (3 - 2 * e), r = (e, n, r) => n > r ? t(-e / (n - r)) : +(e <= 0);
function i(e) {
	let t = (e ?? "").trim().split(/[\s,]+/).map(Number);
	if (t.length !== 4 || t.some((e) => !Number.isFinite(e))) return null;
	let [n, r, i, a] = t;
	return n >= 0 && r >= 0 && i > 0 && a > 0 && n + i <= 100.01 && r + a <= 100.01 ? {
		x: n,
		y: r,
		l: i,
		h: a
	} : null;
}
var a = {
	haut: "gauche",
	gauche: "haut",
	bas: "droite",
	droite: "bas"
}, o = (e) => ({
	x: e.y,
	y: e.x,
	l: e.h,
	h: e.l
}), s = (e, t, n) => ({
	x: e.x / 100 * t,
	y: e.y / 100 * n,
	l: e.l / 100 * t,
	h: e.h / 100 * n
}), c = (e, t, n) => ({
	x: e.x + (t.x - e.x) * n,
	y: e.y + (t.y - e.y) * n,
	l: e.l + (t.l - e.l) * n,
	h: e.h + (t.h - e.h) * n
});
function l(e, r, i) {
	return n(t((e - (.14 + (i > 1 ? r / (i - 1) * .2 : 0))) / .44));
}
var u = /^#[0-9a-f]{6}$/i;
function d(e) {
	let t = (e ?? "").trim().split(/\s+/);
	return t.length === 3 && t.every((e) => u.test(e)) ? t : null;
}
function f(e, n, r) {
	let i = (e, t) => (Number.parseInt(e.slice(1 + t, 3 + t), 16) / 255) ** 2.2;
	return `#${[
		0,
		2,
		4
	].map((a) => Math.round(t((i(e, a) * (1 - r) + i(n, a) * r) ** (1 / 2.2)) * 255).toString(16).padStart(2, "0")).join("")}`;
}
function p(e, t) {
	if (!t.length) return 0;
	if (e <= t[0].y) return t[0].metres;
	for (let n = 1; n < t.length; n++) {
		let r = t[n - 1], i = t[n];
		if (e < i.y) return r.metres + (e - r.y) / Math.max(1, i.y - r.y) * (i.metres - r.metres);
	}
	return t.at(-1).metres;
}
var m = (e) => Math.exp(-Math.max(0, e) / 260);
function h(e, n, r) {
	let i = (r - 1) * 50, a = (e) => t((50 - e) * r, -i, i) + 0;
	return {
		x: a(e),
		y: a(n),
		zoom: r
	};
}
var g = () => matchMedia("(prefers-reduced-motion: reduce)"), _ = (e) => Math.round(e).toLocaleString("fr-FR").replace(/\u202f/g, "\xA0");
function v(e, t, n) {
	let r = 0, i = !0, a = () => {
		!r && i && (r = requestAnimationFrame(() => (r = 0, n())));
	}, o = new IntersectionObserver(([e]) => (i = !!e?.isIntersecting, a()), { rootMargin: "50%" });
	return o.observe(e), addEventListener("scroll", a, {
		passive: !0,
		signal: t
	}), t.addEventListener("abort", () => (o.disconnect(), cancelAnimationFrame(r))), a;
}
var y = {
	plan: (e, n) => {
		let u = e.querySelector("[data-recit-grille]"), d = [...u?.querySelectorAll("[data-recit-piece]") ?? []], f = d.map((e) => i(e.dataset.recitPiece));
		if (!u || !d.length || f.some((e) => !e)) return () => {};
		let p = [...u.querySelectorAll("[data-cote]")].map((e) => ({
			el: e,
			cote: e.dataset.cote ?? ""
		})), m = [], h = [], _ = () => {
			e.classList.remove("est-plan", "est-pose", "est-tourne");
			for (let { el: e, cote: t } of p) e.dataset.cote = t;
			for (let t of ["--recit-p", "--recit-haut"]) e.style.removeProperty(t);
			for (let e of d) for (let t of [
				"left",
				"top",
				"width",
				"height",
				"--recit-e",
				"--recit-photo"
			]) e.style.removeProperty(t);
		}, y = () => {
			if (!m.length) return;
			let n = r(e.getBoundingClientRect().top, e.offsetHeight, innerHeight);
			e.style.setProperty("--recit-p", n.toFixed(4)), d.forEach((e, r) => {
				let i = l(n, r, d.length), a = c(h[r], m[r], i);
				e.style.left = `${a.x.toFixed(1)}px`, e.style.top = `${a.y.toFixed(1)}px`, e.style.width = `${a.l.toFixed(1)}px`, e.style.height = `${a.h.toFixed(1)}px`, e.style.setProperty("--recit-e", i.toFixed(4)), e.style.setProperty("--recit-photo", t((i - .45) / .55).toFixed(4));
			}), e.classList.toggle("est-pose", n > .8);
		}, b = v(e, n, y), x = () => {
			if (_(), m = [], g().matches) return;
			e.classList.add("est-plan", "est-mesure"), m = d.map((e) => ({
				x: e.offsetLeft,
				y: e.offsetTop,
				l: e.offsetWidth,
				h: e.offsetHeight
			}));
			let t = u.clientWidth, n = u.clientHeight;
			e.classList.remove("est-mesure");
			let r = n > t;
			e.classList.toggle("est-tourne", r);
			for (let { el: e, cote: t } of p) e.dataset.cote = r ? a[t] ?? t : t;
			e.style.setProperty("--recit-haut", `${n - 28}px`), h = f.map((e) => {
				let i = s(r ? o(e) : e, t - 28, n - 28);
				return {
					...i,
					x: i.x + 28
				};
			}), y();
		}, S = 0, C = 0, w = new ResizeObserver(() => {
			if (innerWidth === S && Math.abs(innerHeight - C) < 90) return b();
			S = innerWidth, C = innerHeight, x();
		});
		return w.observe(document.documentElement), g().addEventListener("change", x, { signal: n }), document.fonts.ready.then(() => !n.aborted && x()), () => (w.disconnect(), _());
	},
	teintes: (e, r) => {
		let i = document.documentElement, a = e.querySelector("[data-rail]"), o = [...e.querySelectorAll("[data-recit-teinte]")], s = e.querySelector("[data-recit-compte]"), c = o.map((e) => d(e.dataset.recitTeinte));
		if (!a || !o.length) return () => {};
		let l = [
			"--paper",
			"--ink",
			"--spot"
		], p = (() => {
			let e = getComputedStyle(i);
			return l.map((t) => e.getPropertyValue(t).trim());
		})(), m = 0, h = !1, _ = 0, v = p, y = (e) => {
			v = e, l.forEach((t, n) => e === p ? i.style.removeProperty(t) : i.style.setProperty(t, e[n])), dispatchEvent(new Event("pli:relayout"));
		}, b = () => {
			let e = h && c[m] || p;
			if (cancelAnimationFrame(_), e.every((e, t) => e === v[t])) return;
			if (g().matches || !v.every((e) => u.test(e)) || !e.every((e) => u.test(e))) return y(e);
			let r = v, i = performance.now(), a = () => {
				let o = t((performance.now() - i) / 480);
				if (o >= 1) return y(e);
				y(r.map((t, r) => f(t, e[r], n(o)))), _ = requestAnimationFrame(a);
			};
			_ = requestAnimationFrame(a);
		}, x = (e) => {
			m = t(e, 0, o.length - 1), o.forEach((e, t) => e.toggleAttribute("data-recit-actif", t === m)), s && (s.textContent = `${m + 1} / ${o.length}`), b();
		};
		a.addEventListener("rail:change", (e) => x(e.detail.index), { signal: r });
		let S = new IntersectionObserver(([e]) => (h = !!e?.isIntersecting, b()), { rootMargin: "-50% 0px -49% 0px" });
		return import("./rail-DxZDDSFB.js").then((t) => t.initRail(e)).then(() => {
			if (!r.aborted) {
				e.classList.add("est-rail"), a.scrollLeft = 0;
				for (let t of e.querySelectorAll("[data-rail-precedent], [data-rail-suivant]")) t.hidden = !1;
				x(m), S.observe(e);
			}
		}, (e) => console.warn("[presse] rail indisponible", e)), () => {
			S.disconnect(), cancelAnimationFrame(_), y(p);
		};
	},
	descente: (e, t) => {
		let n = e.querySelector("[data-recit-fond]"), i = [...e.querySelectorAll("[data-recit-palier]")], a = e.querySelector("[data-recit-jauge]"), o = [...e.querySelectorAll("[data-recit-ancres] a")];
		if (!n || !i.length) return () => {};
		let s = i.map((e) => Math.max(0, Number(e.dataset.recitPalier) || 0)), c = null, l = null, u = -1, d = () => {
			let t = e.getBoundingClientRect().top, n = r(t, e.offsetHeight, innerHeight), l = -t + innerHeight / 2, d = p(l, i.map((e, t) => ({
				y: e.offsetTop + e.offsetHeight / 2,
				metres: s[t]
			})));
			e.style.setProperty("--recit-p", n.toFixed(4)), a && (a.textContent = `${d < .5 ? "" : "−"}${_(d)} m · ${_(1 + d / 10)} bar`);
			let f = i.filter((e) => e.offsetTop <= l).length - 1;
			f !== u && (u = f, o.forEach((e, t) => t === Math.max(0, f) ? e.setAttribute("aria-current", "true") : e.removeAttribute("aria-current"))), c?.avancer(n, d, m(d));
		}, f = v(e, t, d);
		addEventListener("resize", f, { signal: t });
		let h = () => {
			import("./abysse-B8rnq1R9.js").then((r) => {
				t.aborted || (l = r.abysse(n, e, (e) => (c = e, d())));
			}, (e) => console.warn("[presse] descente sans WebGPU", e));
		}, g = new IntersectionObserver(([e]) => {
			e?.isIntersecting && (g.disconnect(), "gpu" in navigator && navigator.gpu && h());
		}, { rootMargin: "60%" });
		return g.observe(e), d(), () => {
			g.disconnect(), l?.stop(), e.style.removeProperty("--recit-p");
		};
	},
	fonds: (e, t) => {
		let n = e.querySelector("[data-recit-carte]"), r = [...e.querySelectorAll("[data-recit-lieu]")], i = [...e.querySelectorAll("[data-recit-annee]")], a = e.querySelector("[data-recit-compte]"), o = e.querySelector("[data-recit-date]");
		if (!n || !i.length) return () => {};
		let s = () => i.filter((e) => e.offsetParent !== null), c = null, l = (t) => {
			if (t === c) return;
			c?.removeAttribute("data-recit-actif"), c = t, t?.setAttribute("data-recit-actif", "");
			for (let e of r) t && e.hash === `#${t.id}` ? e.setAttribute("aria-current", "true") : e.removeAttribute("aria-current");
			o && (o.textContent = t?.dataset.recitAnnee ?? ""), t && e.style.setProperty("--recit-t", t.style.getPropertyValue("--recit-t") || "0");
			let [i, a] = (r.find((e) => e.hash === `#${t?.id}`)?.dataset.recitLieu ?? "50 50").split(/\s+/).map(Number), s = h(i, a, t && !g().matches ? 1.7 : 1);
			n.style.setProperty("--recit-x", `${s.x.toFixed(2)}%`), n.style.setProperty("--recit-y", `${s.y.toFixed(2)}%`), n.style.setProperty("--recit-zoom", String(s.zoom));
		}, u = () => {
			let t = e.getBoundingClientRect();
			if (t.top > innerHeight * .5 || t.bottom < innerHeight * .3) return l(null);
			let r = innerWidth <= 860 ? n.getBoundingClientRect().bottom + innerHeight * .25 : innerHeight * .5, i = s();
			l(i.filter((e) => e.getBoundingClientRect().top <= r).at(-1) ?? i[0] ?? null);
		}, d = v(e, t, u);
		return e.addEventListener("change", () => {
			let e = s().length;
			a && (a.textContent = `${e} notice${e > 1 ? "s" : ""}`), d();
		}, { signal: t }), addEventListener("resize", d, { signal: t }), e.classList.add("est-suivi"), u(), () => {
			l(null), e.classList.remove("est-suivi");
		};
	}
}, b = /* @__PURE__ */ new WeakMap(), x = (e) => b.get(e);
function S(t) {
	let n = b.get(t);
	if (n) return n;
	let r = t.dataset.recit;
	if (!e.includes(r)) return null;
	let i = new AbortController(), a = y[r](t, i.signal), o = { detruire() {
		i.abort(), a(), b.delete(t);
	} };
	return b.set(t, o), o;
}
function C(e = document) {
	for (let t of e.querySelectorAll("[data-recit]")) S(t);
}
export { e as RECITS, a as TOURNE, S as armerRecit, t as borner, x as controleRecit, c as entre, l as etape, C as initRecit, i as lirePiece, d as lireTeinte, m as lumiere, f as meler, s as poser, p as profondeur, h as recadrer, o as tourner, r as traversee };
