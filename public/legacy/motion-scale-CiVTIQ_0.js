// src/motion-scale.ts
var e = {
	sobre: .4,
	normal: 1,
	expressif: 1.6
}, t = "ubs-motion", n = "normal";
try {
	let e = sessionStorage.getItem(t);
	(e === "sobre" || e === "normal" || e === "expressif") && (n = e);
} catch {}
var r = /* @__PURE__ */ new Set(), i = () => n, a = () => e[n];
function o(e) {
	n = e;
	try {
		sessionStorage.setItem(t, e);
	} catch {}
	for (let t of r) t(e);
}
export { a as n, o as r, i as t };
