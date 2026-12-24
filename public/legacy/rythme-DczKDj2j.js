var e = {
	plein: 0,
	fluide: 8,
	lent: 26
}, t = [
	"pointerdown",
	"pointermove",
	"pointerup",
	"click",
	"input",
	"change",
	"wheel",
	"scroll",
	"touchmove",
	"keydown",
	"focusin",
	"resize",
	"dragover",
	"drop",
	"popstate"
], n = typeof performance > "u" ? 0 : performance.now(), r = /* @__PURE__ */ new Set();
function i() {
	n = performance.now();
	for (let e of [...r]) e();
}
if (typeof addEventListener == "function" && typeof document < "u") {
	for (let e of t) addEventListener(e, i, {
		capture: !0,
		passive: !0
	});
	document.addEventListener("visibilitychange", i), typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", i);
}
var a = () => performance.now() - n, o = (e) => void 0, s = (t) => a() < 3e3 ? 0 : e[t];
function c(e, t = "plein") {
	let n = 0, i = 0, o = () => {
		r.delete(o), n = requestAnimationFrame(e);
	};
	if (t === "repos" && a() >= 3e3) r.add(o);
	else {
		let r = t === "repos" ? 0 : s(t);
		r ? i = setTimeout(() => {
			n = requestAnimationFrame((t) => {
				e(t);
			});
		}, r) : n = requestAnimationFrame(e);
	}
	return () => {
		r.delete(o), clearTimeout(i), cancelAnimationFrame(n);
	};
}
export { c as n, o as r, s as t };
