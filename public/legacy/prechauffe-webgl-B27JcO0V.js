// src/gpu/prechauffe-webgl.ts
function e() {
	let e = new OffscreenCanvas(1, 1).getContext("webgl2", { antialias: !1 }), t = e?.getExtension("KHR_parallel_shader_compile");
	postMessage({
		webgl2: !!e,
		precision: e?.getShaderPrecisionFormat(e.FRAGMENT_SHADER, e.MEDIUM_FLOAT)?.precision ?? 23
	}), onmessage = async ({ data: n }) => {
		if (e) {
			let r = e.createProgram();
			for (let [t, i] of [[e.VERTEX_SHADER, n.sommets], [e.FRAGMENT_SHADER, n.fragments]]) {
				let n = e.createShader(t);
				e.shaderSource(n, i), e.compileShader(n), e.attachShader(r, n);
			}
			for (e.linkProgram(r); t && !e.isContextLost() && !e.getProgramParameter(r, t.COMPLETION_STATUS_KHR);) await new Promise((e) => setTimeout(e, 12));
			e.getProgramParameter(r, e.LINK_STATUS);
		}
		postMessage({ fini: n.n });
	};
}
var t = null;
function n() {
	return !(typeof navigator < "u" && "userAgentData" in navigator) || typeof Worker > "u" || typeof OffscreenCanvas > "u" ? Promise.resolve(null) : t ??= new Promise((n) => {
		let r = /* @__PURE__ */ new Map(), i = 0, a = 0, o, s = () => {
			o.terminate(), t = null;
			for (let e of r.values()) e();
			n(null);
		}, c = () => {
			clearTimeout(a), r.size || (a = window.setTimeout(s, 3e3));
		};
		try {
			let t = URL.createObjectURL(new Blob([`(${e})()`], { type: "text/javascript" }));
			o = new Worker(t), URL.revokeObjectURL(t);
		} catch {
			return n(null);
		}
		o.onerror = s, o.onmessage = ({ data: e }) => {
			e.precision === void 0 ? (r.get(e.fini)?.(), r.delete(e.fini)) : n({
				webgl2: e.webgl2,
				precision: e.precision,
				compiler: (e) => new Promise((t) => {
					clearTimeout(a), r.set(++i, t), o.postMessage({
						n: i,
						...e
					});
				})
			}), c();
		};
	});
}
var r = Symbol("programme relevé");
function i(e, t) {
	let n = {
		sommets: "",
		fragments: ""
	}, i = !1, a = {
		VERTEX_SHADER: 1,
		FRAGMENT_SHADER: 2,
		getShaderPrecisionFormat: () => ({ precision: t }),
		pixelStorei() {},
		createShader: (e) => ({ type: e }),
		shaderSource: (e, t) => void (n[e.type === 1 ? "sommets" : "fragments"] = t),
		compileShader() {},
		getShaderParameter: () => !0,
		createProgram: () => ({}),
		attachShader() {},
		linkProgram() {
			throw i = !0, r;
		}
	}, o = HTMLCanvasElement.prototype, s = o.getContext;
	o.getContext = (() => a);
	try {
		e();
	} catch (e) {
		if (e !== r) return null;
	} finally {
		o.getContext = s;
	}
	return i ? n : null;
}
var a = /* @__PURE__ */ new Map();
function o(e, t) {
	let r = a.get(e);
	return r || (r = n().then((e) => {
		let n = e && i(t, e.precision);
		return n ? e.compiler(n) : void 0;
	}).catch(() => {}), a.set(e, r)), r;
}
var s = () => n().then((e) => e?.webgl2 ?? null);
export { s as n, o as t };
