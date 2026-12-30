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
], n = typeof performance > "u" ? 0 : performance.now(), r = -1, i = /* @__PURE__ */ new Set();
function a() {
	n = performance.now();
	for (let e of [...i]) e();
}
if (typeof addEventListener == "function" && typeof document < "u") {
	for (let e of t) addEventListener(e, a, {
		capture: !0,
		passive: !0
	});
	document.addEventListener("visibilitychange", a), typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", a);
}
var o = () => performance.now() - n, s = (e) => e === r, c = (e) => void (r = e), l = (t) => o() < 3e3 ? 0 : e[t];
function u(e, t = "plein") {
	let n = 0, r = 0, a = !1, s = (t) => {
		a || e(t);
	}, u = () => {
		a || (i.delete(u), n = requestAnimationFrame(s));
	};
	if (t === "repos" && o() >= 3e3) i.add(u);
	else {
		let i = t === "repos" ? 0 : l(t);
		i ? r = setTimeout(() => {
			a || (n = requestAnimationFrame((t) => {
				a || (c(t), e(t));
			}));
		}, i) : n = requestAnimationFrame(s);
	}
	return () => {
		a = !0, i.delete(u), clearTimeout(r), cancelAnimationFrame(n);
	};
}
export { c as i, u as n, s as r, l as t };
