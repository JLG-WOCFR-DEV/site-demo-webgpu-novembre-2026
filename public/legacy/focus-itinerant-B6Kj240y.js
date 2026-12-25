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
var i = (e) => [
	"aria-selected",
	"aria-pressed",
	"aria-checked",
	"aria-current"
].some((t) => ((e, t) => e.getAttribute(t) === "true" || t === "aria-current" && !!e.getAttribute(t) && e.getAttribute(t) !== "false")(e, t)), a = (e) => e.disabled === !0 || e.getAttribute("aria-disabled") === "true" || e.hidden !== !1;
function o(o, s = {}) {
	let c = s.elements ?? ":scope > *", l = s.orientation ?? "horizontal", u = s.boucle ?? !0, d = s.desactive ?? a, f = s.actif ?? i, p = s.cle ?? t, m = "", h = !1, g = () => e(o, c);
	function _() {
		if (h) return;
		h = !0;
		let e = g(), t = m ? e.findIndex((e) => p(e) === m) : -1, n = function(e, t, n, r) {
			for (let r = 0; r < e; r++) if (n(r) && !t(r)) return r;
			if (r >= 0 && r < e && !t(r)) return r;
			for (let n = 0; n < e; n++) if (!t(n)) return n;
			return -1;
		}(e.length, (t) => d(e[t]), (t) => f(e[t]), t);
		e.forEach((e, t) => {
			let r = t === n ? "0" : "-1";
			e.getAttribute("tabindex") !== r && e.setAttribute("tabindex", r);
		}), h = !1;
	}
	let v = (t) => {
		if (t.defaultPrevented || t.altKey || t.ctrlKey || t.metaKey || t.shiftKey) return;
		let i = g(), a = i.findIndex((e) => e === t.target || e.contains(t.target));
		if (a < 0 || t.target !== i[a] && t.target.closest("input, textarea, select, [contenteditable]")) return;
		let f = n(t.key, l, getComputedStyle(o).direction === "rtl");
		if (f === null) return;
		t.preventDefault();
		let h = r(f, a, i.length, u, (e) => d(i[e]));
		h < 0 || h === a || function(t, n) {
			let r = p(t);
			m = r, t.focus(), s.activation === "auto" && t.click(), s.surDeplacement?.(t, n);
			let i = t.isConnected ? t : function(t, n, r, i) {
				return e(t, n).find((e) => r(e) === i) ?? null;
			}(o, c, p, r);
			_(), i && document.activeElement !== i && i.focus();
		}(i[h], h);
	}, y = (e) => {
		let t = g().find((t) => t === e.target);
		if (!t || d(t)) return;
		m = p(t);
		let n = g();
		n.some((e) => f(e) && !d(e)) || n.forEach((e) => e.setAttribute("tabindex", e === t ? "0" : "-1"));
	}, b = typeof MutationObserver == "function" ? new MutationObserver(() => _()) : null;
	return b?.observe(o, {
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
	}), o.addEventListener("keydown", v), o.addEventListener("focusin", y), _(), {
		detruire() {
			b?.disconnect(), o.removeEventListener("keydown", v), o.removeEventListener("focusin", y);
		},
		actualiser: _,
		focaliser(e) {
			let t = g();
			(typeof e == "number" ? t[e] : e ?? t.find((e) => e.getAttribute("tabindex") === "0") ?? t[0])?.focus();
		},
		elements: g
	};
}
export { o as creerFocusItinerant };
