import "./courbes-BFQ9Xifq.js";
// src/registre/schema/index.ts
var e = /^[+-]?(\d+[.,]?\d*|[.,]\d+)(e[+-]?\d+)?$/i;
function t(t, n) {
	if (typeof t == "number") return Number.isFinite(t) ? t : null;
	if (typeof t != "string") return null;
	let r = /^\s*(.+?)\s*(ms|s)?\s*$/i.exec(t);
	if (!r) return null;
	let i = function(t) {
		let n = t.trim();
		if (!e.test(n)) return null;
		let r = Number(n.replace(",", "."));
		return Number.isFinite(r) ? r : null;
	}(r[1]);
	if (i === null) return null;
	let a = (r[2] ?? n).toLowerCase();
	return a === n ? i : a === "s" ? i * 1e3 : i / 1e3;
}
export { t };
