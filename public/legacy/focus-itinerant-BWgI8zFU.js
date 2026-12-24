// src/presse/comportements/commun.ts
var e = (e, t) => [...e.querySelectorAll(t)];
function t(e) {
	if (e.dataset.cle) return e.dataset.cle;
	if (e.id) return e.id;
	let t = Object.values(e.dataset);
	return t[0] ? t[0] : String(e.parentElement ? [...e.parentElement.children].indexOf(e) : 0);
}
// src/presse/comportements/focus-itinerant.ts
function n(e, t, n = !1) {
	let r = t !== "vertical", i = t !== "horizontal";
	return e === "Home" ? "debut" : e === "End" ? "fin" : r && e === "ArrowRight" ? n ? -1 : 1 : r && e === "ArrowLeft" ? n ? 1 : -1 : i && e === "ArrowDown" ? 1 : i && e === "ArrowUp" ? -1 : null;
}
function r(e, t, n, r, i = () => !1) {
	if (n <= 0) return -1;
	if (e === "debut" || e === "fin") {
		let t = e === "debut" ? 1 : -1;
		for (let r = 0, a = e === "debut" ? 0 : n - 1; r < n; r++, a += t) if (!i(a)) return a;
		return -1;
	}
	let a = t;
	for (let o = 0; o < n; o++) {
		if ((a += e) < 0 || a >= n) {
			if (!r) return t;
			a = (a + n) % n;
		}
		if (!i(a)) return a;
	}
	return i(t) ? -1 : t;
}
function i(e, t, n, r) {
	for (let r = 0; r < e; r++) if (n(r) && !t(r)) return r;
	if (r >= 0 && r < e && !t(r)) return r;
	for (let n = 0; n < e; n++) if (!t(n)) return n;
	return -1;
}
var a = (e, t) => e.getAttribute(t) === "true" || t === "aria-current" && !!e.getAttribute(t) && e.getAttribute(t) !== "false", o = (e) => [
	"aria-selected",
	"aria-pressed",
	"aria-checked",
	"aria-current"
].some((t) => a(e, t)), s = (e) => e.disabled === !0 || e.getAttribute("aria-disabled") === "true" || e.hidden !== !1;
function c(a, c = {}) {
	let l = c.elements ?? ":scope > *", u = c.orientation ?? "horizontal", d = c.boucle ?? !0, f = c.desactive ?? s, p = c.actif ?? o, m = c.cle ?? t, h = "", g = !1, _ = () => e(a, l), v = () => getComputedStyle(a).direction === "rtl";
	function y() {
		if (g) return;
		g = !0;
		let e = _(), t = h ? e.findIndex((e) => m(e) === h) : -1, n = i(e.length, (t) => f(e[t]), (t) => p(e[t]), t);
		e.forEach((e, t) => {
			let r = t === n ? "0" : "-1";
			e.getAttribute("tabindex") !== r && e.setAttribute("tabindex", r);
		}), g = !1;
	}
	function b(t, n) {
		let r = m(t);
		h = r, t.focus(), c.activation === "auto" && t.click(), c.surDeplacement?.(t, n);
		let i = t.isConnected ? t : function(t, n, r, i) {
			return e(t, n).find((e) => r(e) === i) ?? null;
		}(a, l, m, r);
		y(), i && document.activeElement !== i && i.focus();
	}
	let x = (e) => {
		if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
		let t = _(), i = t.findIndex((t) => t === e.target || t.contains(e.target));
		if (i < 0 || e.target !== t[i] && e.target.closest("input, textarea, select, [contenteditable]")) return;
		let a = n(e.key, u, v());
		if (a === null) return;
		e.preventDefault();
		let o = r(a, i, t.length, d, (e) => f(t[e]));
		o < 0 || o === i || b(t[o], o);
	}, S = (e) => {
		let t = _().find((t) => t === e.target);
		if (!t || f(t)) return;
		h = m(t);
		let n = _();
		n.some((e) => p(e) && !f(e)) || n.forEach((e) => e.setAttribute("tabindex", e === t ? "0" : "-1"));
	}, C = typeof MutationObserver == "function" ? new MutationObserver(() => y()) : null;
	return C?.observe(a, {
		childList: !0,
		subtree: !0,
		attributes: !0,
		attributeFilter: [
			"aria-selected",
			"aria-pressed",
			"aria-checked",
			"aria-current",
			"disabled",
			"aria-disabled",
			"hidden"
		]
	}), a.addEventListener("keydown", x), a.addEventListener("focusin", S), y(), {
		detruire() {
			C?.disconnect(), a.removeEventListener("keydown", x), a.removeEventListener("focusin", S);
		},
		actualiser: y,
		focaliser(e) {
			let t = _();
			(typeof e == "number" ? t[e] : e ?? t.find((e) => e.getAttribute("tabindex") === "0") ?? t[0])?.focus();
		},
		elements: _
	};
}
export { c as creerFocusItinerant };
