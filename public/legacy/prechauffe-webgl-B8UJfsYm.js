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
var t = () => typeof navigator < "u" && "userAgentData" in navigator, n = null;
function r() {
	return !t() || typeof Worker > "u" || typeof OffscreenCanvas > "u" ? Promise.resolve(null) : n ??= new Promise((t) => {
		let r = /* @__PURE__ */ new Map(), i = 0, a = 0, o, s = () => {
			o.terminate(), n = null;
			for (let e of r.values()) e();
			t(null);
		}, c = () => {
			clearTimeout(a), r.size || (a = window.setTimeout(s, 3e3));
		};
		try {
			let t = URL.createObjectURL(new Blob([`(${e})()`], { type: "text/javascript" }));
			o = new Worker(t), URL.revokeObjectURL(t);
		} catch {
			return t(null);
		}
		o.onerror = s, o.onmessage = ({ data: e }) => {
			e.precision === void 0 ? (r.get(e.fini)?.(), r.delete(e.fini)) : t({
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
var i = Symbol("programme relevé"), a = /* @__PURE__ */ new Map(), o = Promise.resolve();
function s(e, t) {
	let n = a.get(e);
	return n || (n = r().then((e) => {
		let n = e && function(e, t) {
			let n = {
				sommets: "",
				fragments: ""
			}, r = !1, a = {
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
					throw r = !0, i;
				}
			}, o = HTMLCanvasElement.prototype, s = o.getContext;
			o.getContext = (() => a);
			try {
				e();
			} catch (e) {
				if (e !== i) return null;
			} finally {
				o.getContext = s;
			}
			return r ? n : null;
		}(t, e.precision);
		return n ? e.compiler(n) : o;
	}).catch(() => {}), a.set(e, n)), n;
}
var c = (e) => new Promise((t) => setTimeout(t, e));
async function l(e, t) {
	let n = e.getExtension("KHR_parallel_shader_compile"), r = n ? null : e.fenceSync(e.SYNC_GPU_COMMANDS_COMPLETE, 0);
	e.flush();
	let i = () => e.isContextLost() || (n ? e.getProgramParameter(t, n.COMPLETION_STATUS_KHR) : !r || e.getSyncParameter(r, e.SYNC_STATUS) === e.SIGNALED), a = 8;
	for (let e = performance.now() + 3e4; !i() && performance.now() < e;) await c(a = Math.min(250, a * 1.2));
	r && e.deleteSync(r);
}
var u = [
	"createShader",
	"shaderSource",
	"compileShader",
	"createProgram",
	"attachShader",
	"linkProgram",
	"getShaderParameter"
], d = (e) => u.forEach((t) => delete e[t]);
function f({ toile: e, gl: t, programme: n, shaders: r }, i) {
	let a = () => {};
	Object.assign(t, {
		createShader: () => r.shift() ?? null,
		shaderSource: a,
		compileShader: a,
		createProgram: () => n,
		attachShader: a,
		linkProgram: () => d(t)
	}), document.createElement = ((t, n) => t === "canvas" ? (delete document.createElement, e) : Document.prototype.createElement.call(document, t, n));
	try {
		return i();
	} finally {
		delete document.createElement, d(t);
	}
}
async function p(e, n, r = n) {
	if (t()) return await s(e, r), n();
	let a = o.then(async () => {
		let e = function(e) {
			let t = HTMLCanvasElement.prototype, n = t.getContext, r = [], a = null, o = null;
			t.getContext = function(...e) {
				let t = n.apply(this, e);
				return e[0] !== "webgl2" || !t || o || (o = t, t.getExtension("KHR_parallel_shader_compile"), t.createShader = (e) => {
					let n = WebGL2RenderingContext.prototype.createShader.call(t, e);
					return n && r.push(n), n;
				}, t.getShaderParameter = () => !0, t.linkProgram = (e) => {
					throw WebGL2RenderingContext.prototype.linkProgram.call(t, e), a = {
						toile: this,
						gl: t,
						programme: e,
						shaders: r
					}, i;
				}), t;
			};
			try {
				e();
			} catch (e) {
				if (e !== i) return null;
			} finally {
				t.getContext = n, o && d(o);
			}
			return a;
		}(r);
		return e && await l(e.gl, e.programme), e && !e.gl.isContextLost() ? f(e, n) : n();
	});
	return o = a.then(() => {}, () => {}), a;
}
var m = () => r().then((e) => e?.webgl2 ?? null);
export { s as n, m as r, p as t };
