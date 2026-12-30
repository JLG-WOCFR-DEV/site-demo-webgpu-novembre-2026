import { i as e, t } from "./stockage-DYCEqC5_.js";
import { r } from "./rythme-DnO8qMZQ.js";
// src/gpu/governor.ts
var n = .5, i = .65, a = .85, o = 1.1, s = null;
function c(e) {
	let t = e?.trim().toLowerCase();
	return t === "auto" || t === "eco" || t === "standard" || t === "fixe" ? t : null;
}
function l() {
	return s ?? function() {
		if (typeof location > "u" || !location?.search) return null;
		try {
			return c(new URLSearchParams(location.search).get("presse-quality"));
		} catch {
			return null;
		}
	}() ?? (typeof document > "u" ? null : c(document.documentElement?.dataset?.presseQuality)) ?? c(e(t.qualiteRendu)) ?? "auto";
}
function u() {
	return l() === "eco" ? 1 : 2;
}
var d = () => {
	let e = Math.min(typeof devicePixelRatio == "number" && devicePixelRatio || 1, u());
	return Math.min(i, Math.max(n, 1 / e));
}, f = 1, p = 0, m = 1e3 / 60, h = m, g = 0, _ = 0, v = 0, y = 0, b = 0, x = 2500, S = /* @__PURE__ */ new Set(), C = [], w = -1;
function T(e = !1) {
	let t = l();
	if (t === "fixe" || t === "standard") return 1;
	let n = typeof document < "u" ? document.timeline?.currentTime : null, i = typeof n == "number" ? n : performance.now();
	return e || r(i) ? w = i : function(e) {
		let t = l();
		if (t === "fixe" || t === "standard") return;
		let r = e - w;
		if (!(w >= 0 && r < 1)) {
			w = e;
			{
				if (document.hidden || r <= 0 || r > 250) {
					g = 0;
					return;
				}
				b += r, C.push(r), C.length > 120 && C.shift();
				let t = Math.min(...C);
				m = [
					1e3 / 165,
					1e3 / 144,
					1e3 / 120,
					1e3 / 90,
					1e3 / 75,
					1e3 / 60,
					1e3 / 30
				].find((e) => t <= e * 1.12) ?? 1e3 / 30, h += (r - h) * .08;
				let n = r / 1e3;
				if (h > m * 1.35 ? (g += n, _ = 0) : (h < m * 1.08 && (_ += n), g = 0), b <= x && (g = 0), e - y >= 1e3 && (g > .35 && p < 2 && b > x ? (p += 1, y = e) : _ > 5 && f >= 1 && p > 0 && (--p, y = e, _ = 0)), e - v < 1e3) return;
				let i = f, s = d();
				if (g > .6 && f > s && b > x ? i = Math.max(s, f * a) : _ > 4 && f < 1 && (i = Math.min(1, f * o)), i !== f) {
					f = Math.round(i * 100) / 100, v = e, g = _ = 0;
					for (let e of S) e(f);
				}
			}
		}
	}(i), f;
}
function E() {
	let e = l(), t = e === "fixe" || e === "standard" ? 1 : f;
	return Math.min(typeof devicePixelRatio == "number" && devicePixelRatio || 1, u()) * t;
}
function D(e = !1) {
	return Math.min(typeof devicePixelRatio == "number" && devicePixelRatio || 1, u()) * T(e);
}
export { D as n, E as t };
