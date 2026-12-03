// src/components/device.ts
var e = globalThis.__presseDevice ??= {
	session: null,
	listeners: /* @__PURE__ */ new Set()
}, t = e.listeners;
function n(n, r) {
	if (e.session === n) {
		e.session = null;
		for (let e of [...n.pertes, ...t]) try {
			e(r);
		} catch (e) {
			console.warn("[presse] reprise après perte", e);
		}
	}
}
function r(t) {
	if (e.session) return e.session;
	let r = (async () => {
		if (!navigator.gpu) throw Error("WebGPU absent");
		let e = await navigator.gpu.requestAdapter(t ? { powerPreference: "high-performance" } : {});
		if (!e) throw Error("Aucun adaptateur WebGPU");
		return e.requestDevice({ requiredFeatures: e.features.has("timestamp-query") ? ["timestamp-query"] : [] });
	})(), i = {
		appareil: r,
		moteurs: 0,
		composants: !1,
		pertes: /* @__PURE__ */ new Set()
	};
	return e.session = i, r.then((t) => t.lost.then((t) => {
		t.reason === "destroyed" ? e.session === i && (e.session = null) : (console.warn("[presse] appareil WebGPU perdu :", t.message || t.reason), n(i, t.message || String(t.reason)));
	}), () => {
		e.session === i && (e.session = null);
	}), i;
}
function i() {
	let e = r(!1);
	return e.composants = !0, e.appareil;
}
function a(e) {
	return t.add(e), () => t.delete(e);
}
export { a as n, i as t };
