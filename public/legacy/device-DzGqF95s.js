// src/components/device.ts
var e = globalThis.__presseDevice ??= {
	session: null,
	listeners: /* @__PURE__ */ new Set()
}, t = e.listeners;
function n() {
	let n = function(n) {
		if (e.session) return e.session;
		let r = (async () => {
			if (!navigator.gpu) throw Error("WebGPU absent");
			let e = await navigator.gpu.requestAdapter({});
			if (!e) throw Error("Aucun adaptateur WebGPU");
			return e.requestDevice({ requiredFeatures: e.features.has("timestamp-query") ? ["timestamp-query"] : [] });
		})(), i = {
			appareil: r,
			moteurs: 0,
			composants: !1,
			pertes: /* @__PURE__ */ new Set()
		};
		return e.session = i, r.then((n) => n.lost.then((n) => {
			n.reason === "destroyed" ? e.session === i && (e.session = null) : (console.warn("[presse] appareil WebGPU perdu :", n.message || n.reason), function(n, r) {
				if (e.session === n) {
					e.session = null;
					for (let e of [...n.pertes, ...t]) try {
						e(r);
					} catch (e) {
						console.warn("[presse] reprise après perte", e);
					}
				}
			}(i, n.message || String(n.reason)));
		}), () => {
			e.session === i && (e.session = null);
		}), i;
	}(!1);
	return n.composants = !0, n.appareil;
}
function r(e) {
	return t.add(e), () => t.delete(e);
}
function i(e, t, n) {
	let i = null, a = !1, o = [], s = () => e().then((e) => {
		if (a) return e.stop?.();
		i = e, t(e);
	}).catch((e) => n?.(e)), c = r(() => {
		i?.stop?.(), i = null;
		let e = performance.now();
		for (; o.length && e - o[0] > 6e4;) o.shift();
		if (a || o.length >= 3) return;
		o.push(e);
		let t = () => {
			if (!a) {
				if (document.hidden) return void document.addEventListener("visibilitychange", t, { once: !0 });
				s();
			}
		};
		setTimeout(t, 250);
	});
	return s(), { stop() {
		a = !0, c(), i?.stop?.(), i = null;
	} };
}
export { r as n, i as r, n as t };
