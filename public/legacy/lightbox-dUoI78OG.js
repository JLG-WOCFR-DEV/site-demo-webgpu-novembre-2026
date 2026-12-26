import { t as e } from "./device-DzGqF95s.js";
import { o as t, r as n } from "./tokens-Nj0c2PcI.js";
import { n as r, t as i } from "./motion-lint-BVsBmuZz.js";
// src/gpu/hold.ts
var a = "presse:pause", 
// src/presse/lightbox.ts
o = n.ouverture, s = {
	k: 320,
	zeta: 1
}, c = n.vif, l = {
	k: 220,
	zeta: 1
}, u = 40, d = () => matchMedia("(prefers-reduced-motion: reduce)").matches, f = (e, t, n) => e + (t - e) * n, p = (e, t, n) => Math.min(n, Math.max(t, e)), ee = (e, t, n) => ({
	x: f(e.x, t.x, n),
	y: f(e.y, t.y, n),
	w: f(e.w, t.w, n),
	h: f(e.h, t.h, n)
}), te = (e) => {
	let t = e.getBoundingClientRect();
	return {
		x: t.left,
		y: t.top,
		w: t.width,
		h: t.height
	};
}, m = "\n.plb { position: fixed !important; inset: 0; z-index: 1000 !important; touch-action: none; user-select: none; -webkit-user-select: none; }\n.plb[hidden] { display: none !important; }\n.plb-canvas, .plb-dom { position: absolute; inset: 0; width: 100%; height: 100%; }\n.plb-dom { overflow: hidden; pointer-events: none; }\n.plb-dom .plb-bd { position: absolute; inset: 0; background: rgba(8, 8, 10, 0.9); }\n.plb-dom img { position: absolute; left: 0; top: 0; object-fit: cover; will-change: transform; box-shadow: 0 24px 70px rgba(0, 0, 0, 0.45); }\n.plb-ui { position: absolute; inset: 0; pointer-events: none; color: #f2efe8; font: 500 13px/1.3 var(--f-mono, ui-monospace, monospace); }\n.plb-ui > * { pointer-events: auto; }\n.plb-btn { position: absolute; display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 99px; background: rgba(20, 20, 22, 0.55); color: inherit; font: 400 22px/1 system-ui, sans-serif; cursor: pointer; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }\n@media (hover: hover) and (pointer: fine) { .plb-btn:hover { background: rgba(40, 40, 44, 0.75); } }\n.plb-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }\n.plb-btn[disabled] { opacity: 0.25; cursor: default; }\n.plb-close { top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); }\n.plb-prev, .plb-next { top: 50%; translate: 0 -50%; }\n.plb-prev { left: max(12px, env(safe-area-inset-left)); }\n.plb-next { right: max(12px, env(safe-area-inset-right)); }\n.plb-count { position: absolute; top: max(24px, env(safe-area-inset-top)); left: 50%; translate: -50% 0; margin: 0; letter-spacing: 0.08em; opacity: 0.8; }\n.plb-cap { position: absolute; left: 50%; bottom: 92px; translate: -50% 0; margin: 0; max-width: min(70ch, calc(100vw - 32px)); text-align: center; font: 400 15px/1.4 system-ui, sans-serif; text-wrap: balance; }\n.plb-thumbs { position: absolute; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); translate: -50% 0; display: flex; gap: 6px; max-width: calc(100vw - 32px); overflow-x: auto; scrollbar-width: none; padding: 4px; }\n.plb-thumbs button { flex: none; width: 52px; height: 52px; padding: 0; border: 0; border-radius: 6px; overflow: hidden; background: #222; opacity: 0.45; cursor: pointer; transition: opacity 0.2s, scale 0.2s; }\n.plb-thumbs button[aria-current=\"true\"] { opacity: 1; scale: 1.06; outline: 2px solid #fff; outline-offset: 1px; }\n.plb-thumbs img { width: 100%; height: 100%; object-fit: cover; display: block; }\n.plb-cap, .plb-thumbs, .plb-prev, .plb-next { transition: opacity 0.25s; }\n.plb-zoomed .plb-cap, .plb-zoomed .plb-thumbs, .plb-zoomed .plb-prev, .plb-zoomed .plb-next { opacity: 0; pointer-events: none; }\n.plb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }\n@media (max-width: 640px) { .plb-prev, .plb-next { display: none; } .plb-cap { bottom: 84px; } }\n@media (hover: none) { .plb-prev, .plb-next { display: none; } }\n[data-lightbox] img { cursor: zoom-in; }\n", h = "\nstruct D { rect: vec4f, uv: vec4f, p: vec4f, q: vec4f };\n// rect : x, y, w, h (px écran) ; uv : u0, v0, u1, v1 ; p : rayon, alpha, genre (0 image, 1 ombre, 2 fond), lod ;\n// q : flou d'ombre (px), largeur, hauteur de l'écran (px), échelle (dpr).\n@group(0) @binding(0) var<uniform> d: D;\n@group(0) @binding(1) var samp: sampler;\n@group(0) @binding(2) var tex: texture_2d<f32>;\n\nstruct VO { @builtin(position) pos: vec4f, @location(0) px: vec2f };\n@vertex fn vs(@builtin(vertex_index) vi: u32) -> VO {\n  let c = vec2f(f32(vi & 1u), f32((vi >> 1u) & 1u));\n  var r = d.rect;\n  let kind = i32(d.p.z + 0.5);\n  if (kind == 1) { let g = d.q.x * 2.0; r = vec4f(r.x - g, r.y - g * 0.6, r.z + g * 2.0, r.w + g * 2.6); }\n  if (kind == 2) { r = vec4f(0.0, 0.0, d.q.y, d.q.z); }\n  let px = r.xy + c * r.zw;\n  var o: VO;\n  o.pos = vec4f(px.x / d.q.y * 2.0 - 1.0, 1.0 - px.y / d.q.z * 2.0, 0.0, 1.0);\n  o.px = px;\n  return o;\n}\nfn sdrb(p: vec2f, b: vec2f, r: f32) -> f32 {\n  let q = abs(p) - b + vec2f(r);\n  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;\n}\n@fragment fn fs(i: VO) -> @location(0) vec4f {\n  let kind = i32(d.p.z + 0.5);\n  let half = d.rect.zw * 0.5;\n  let c = d.rect.xy + half;\n  // La lecture de texture d'abord, hors de toute branche (dérivées, mipmaps).\n  var t = (i.px - d.rect.xy) / max(d.rect.zw, vec2f(1.0));\n  if (kind == 2) {\n    // Fond : l'image en « cover » sur tout l'écran.\n    let sa = d.q.y / d.q.z;\n    let ia = d.rect.z / max(d.rect.w, 1.0);\n    var s = vec2f(1.0);\n    if (sa > ia) { s.y = ia / sa; } else { s.x = sa / ia; }\n    t = (i.px / d.q.yz - 0.5) * s + 0.5;\n  }\n  let uv = mix(d.uv.xy, d.uv.zw, clamp(t, vec2f(0.0), vec2f(1.0)));\n  let sharp = textureSample(tex, samp, uv);\n  let blur = textureSampleLevel(tex, samp, uv, d.p.w);\n  if (kind == 2) {\n    // Fond : la photo noyée, assombrie, avec un vignettage ; une couleur par image.\n    let v = length((i.px / d.q.yz - 0.5) * vec2f(1.1, 1.3));\n    let col = blur.rgb * 0.42 * (1.0 - 0.55 * smoothstep(0.25, 0.95, v)) + vec3f(0.012);\n    let a = d.p.y;\n    return vec4f(col * a, a);\n  }\n  let sd = sdrb(i.px - c, half, min(d.p.x, min(half.x, half.y)));\n  if (kind == 1) {\n    // Ombre douce, un peu plus bas que l'image.\n    let blurPx = d.q.x;\n    let s2 = sdrb(i.px - c - vec2f(0.0, blurPx * 0.35), half, min(d.p.x, min(half.x, half.y)));\n    let a = d.p.y * 0.55 * (1.0 - smoothstep(-blurPx * 0.4, blurPx, s2));\n    return vec4f(0.0, 0.0, 0.0, a);\n  }\n  let aa = clamp(0.5 - sd / max(d.q.w, 1.0), 0.0, 1.0);\n  let a = aa * d.p.y;\n  return vec4f(sharp.rgb * a, a);\n}\n", ne = "\n@group(0) @binding(0) var samp: sampler;\n@group(0) @binding(1) var src: texture_2d<f32>;\nstruct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };\n@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {\n  let x = f32((i << 1u) & 2u);\n  let y = f32(i & 2u);\n  var o: VO;\n  o.pos = vec4f(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);\n  o.uv = vec2f(x, y);\n  return o;\n}\n@fragment fn fs(i: VO) -> @location(0) vec4f { return textureSampleLevel(src, samp, i.uv, 0.0); }\n", g = class {
	device;
	canvas;
	ctx;
	pipe;
	mipPipe;
	layout;
	ubuf;
	samp;
	format = navigator.gpu.getPreferredCanvasFormat();
	texs = /* @__PURE__ */ new Map();
	loading = /* @__PURE__ */ new Set();
	stride = 256;
	data = /* @__PURE__ */ new Float32Array(1024);
	busy = !1;
	onReady = () => {};
	constructor(e, t) {
		this.device = e, this.canvas = t, this.ctx = t.getContext("webgpu"), this.ctx.configure({
			device: e,
			format: this.format,
			alphaMode: "premultiplied"
		});
		let n = e.createShaderModule({ code: h });
		this.layout = e.createBindGroupLayout({ entries: [
			{
				binding: 0,
				visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
				buffer: {
					type: "uniform",
					hasDynamicOffset: !0
				}
			},
			{
				binding: 1,
				visibility: GPUShaderStage.FRAGMENT,
				sampler: {}
			},
			{
				binding: 2,
				visibility: GPUShaderStage.FRAGMENT,
				texture: {}
			}
		] });
		let r = {
			color: {
				srcFactor: "one",
				dstFactor: "one-minus-src-alpha"
			},
			alpha: {
				srcFactor: "one",
				dstFactor: "one-minus-src-alpha"
			}
		};
		this.pipe = e.createRenderPipeline({
			layout: e.createPipelineLayout({ bindGroupLayouts: [this.layout] }),
			vertex: {
				module: n,
				entryPoint: "vs"
			},
			fragment: {
				module: n,
				entryPoint: "fs",
				targets: [{
					format: this.format,
					blend: r
				}]
			},
			primitive: { topology: "triangle-strip" }
		});
		let i = e.createShaderModule({ code: ne });
		this.mipPipe = e.createRenderPipeline({
			layout: "auto",
			vertex: {
				module: i,
				entryPoint: "vs"
			},
			fragment: {
				module: i,
				entryPoint: "fs",
				targets: [{ format: "rgba8unorm" }]
			},
			primitive: { topology: "triangle-list" }
		}), this.samp = e.createSampler({
			magFilter: "linear",
			minFilter: "linear",
			mipmapFilter: "linear",
			maxAnisotropy: 8,
			addressModeU: "clamp-to-edge",
			addressModeV: "clamp-to-edge"
		}), this.ubuf = e.createBuffer({
			size: this.stride * 16,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		});
	}
	tex(e) {
		let t = this.texs.get(e.src) ?? this.texs.get(e.thumb.currentSrc || e.thumb.src);
		if (!this.texs.has(e.src) && !this.loading.has(e.src)) {
			this.loading.add(e.src);
			let t = e.thumb.currentSrc || e.thumb.src, n = t !== e.src && !this.texs.has(t) && !this.loading.has(t) && e.thumb.complete && e.thumb.naturalWidth > 0;
			n && (this.loading.add(t), this.load(t, e.thumb).then(() => (this.loading.delete(t), this.onReady()))), this.load(e.src, void 0, n || this.texs.has(t)).then(() => (this.loading.delete(e.src), this.onReady()));
		}
		return t && (t.used = ++this.clock), t ?? null;
	}
	clock = 0;
	async load(e, t, n = !1) {
		try {
			let r;
			if (t && t.complete && t.naturalWidth) r = await createImageBitmap(t);
			else try {
				let t = await fetch(e, { mode: "cors" }).then((e) => e.ok ? e.blob() : Promise.reject(Error(String(e.status))));
				r = await createImageBitmap(t);
			} catch {
				let t = new Image();
				t.crossOrigin = "anonymous", t.src = e, await t.decode(), r = await createImageBitmap(t);
			}
			if (n) for (; this.busy;) await new Promise((e) => setTimeout(e, 60));
			let i = this.device.limits.maxTextureDimension2D, a = Math.min(1, i / Math.max(r.width, r.height)), o = Math.max(1, Math.round(r.width * a)), s = Math.max(1, Math.round(r.height * a));
			a < 1 && (r = await createImageBitmap(r, {
				resizeWidth: o,
				resizeHeight: s,
				resizeQuality: "high"
			}));
			let c = Math.floor(Math.log2(Math.max(o, s))) + 1, l = this.device.createTexture({
				size: [o, s],
				format: "rgba8unorm",
				mipLevelCount: c,
				usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
			});
			this.device.queue.copyExternalImageToTexture({ source: r }, { texture: l }, [o, s]), r.close(), this.mips(l, c);
			let u = this.device.createBindGroup({
				layout: this.layout,
				entries: [
					{
						binding: 0,
						resource: {
							buffer: this.ubuf,
							size: 64
						}
					},
					{
						binding: 1,
						resource: this.samp
					},
					{
						binding: 2,
						resource: l.createView()
					}
				]
			});
			this.texs.set(e, {
				tex: l,
				bind: u,
				w: o,
				h: s,
				used: ++this.clock
			});
		} catch (t) {
			console.warn("[presse:lightbox] image illisible", e, t);
		}
	}
	mips(e, t) {
		let n = this.device.createCommandEncoder();
		for (let r = 1; r < t; r++) {
			let t = this.device.createBindGroup({
				layout: this.mipPipe.getBindGroupLayout(0),
				entries: [{
					binding: 0,
					resource: this.samp
				}, {
					binding: 1,
					resource: e.createView({
						baseMipLevel: r - 1,
						mipLevelCount: 1
					})
				}]
			}), i = n.beginRenderPass({ colorAttachments: [{
				view: e.createView({
					baseMipLevel: r,
					mipLevelCount: 1
				}),
				loadOp: "clear",
				storeOp: "store",
				clearValue: [
					0,
					0,
					0,
					0
				]
			}] });
			i.setPipeline(this.mipPipe), i.setBindGroup(0, t), i.draw(3), i.end();
		}
		this.device.queue.submit([n.finish()]);
	}
	draw(e, t, n, r, i) {
		let a = Math.round(n * i), o = Math.round(r * i);
		(this.canvas.width !== a || this.canvas.height !== o) && (this.canvas.width = a, this.canvas.height = o);
		let s = [], c = this.data, l = !1;
		e.slice(0, 16).forEach((e, n) => {
			let r = this.tex(t[e.k]);
			if (!r) return;
			e.kind === 2 && e.alpha >= 1 && (l = !0);
			let u = n * this.stride / 4, d = e.rect, f = Math.max(0, Math.log2(Math.max(r.w, r.h) / 24)), p = e.uv ?? [
				0,
				0,
				1,
				1
			];
			c.set([
				d.x * i,
				d.y * i,
				d.w * i,
				d.h * i,
				...p,
				e.radius * i,
				e.alpha,
				e.kind,
				f,
				28 * i,
				a,
				o,
				1
			], u), s.push({
				t: r,
				o: n * this.stride
			});
		}), this.device.queue.writeBuffer(this.ubuf, 0, c, 0, this.stride / 4 * Math.min(16, e.length));
		let u = this.device.createCommandEncoder(), d = u.beginRenderPass({ colorAttachments: [{
			view: this.ctx.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		d.setPipeline(this.pipe);
		for (let { t: e, o: t } of s) d.setBindGroup(0, e.bind, [t]), d.draw(4);
		return d.end(), this.device.queue.submit([u.finish()]), l;
	}
	aspect(e) {
		let t = this.texs.get(e.src) ?? this.texs.get(e.thumb.currentSrc || e.thumb.src);
		return t ? t.w / t.h : 0;
	}
	trim(e = 14) {
		let t = [...this.texs.entries()].sort((e, t) => t[1].used - e[1].used).slice(e);
		for (let [e, n] of t) n.tex.destroy(), this.texs.delete(e);
	}
	clear() {
		let e = this.device.createCommandEncoder();
		e.beginRenderPass({ colorAttachments: [{
			view: this.ctx.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] }).end(), this.device.queue.submit([e.finish()]);
	}
}, re = class {
	box;
	bd = document.createElement("div");
	imgs = /* @__PURE__ */ new Map();
	constructor(e) {
		this.box = e, this.bd.className = "plb-bd", e.append(this.bd);
	}
	draw(e, t) {
		let n = /* @__PURE__ */ new Set();
		for (let r of e) {
			if (r.kind === 2) {
				this.bd.style.opacity = String(r.alpha);
				continue;
			}
			if (r.kind === 1) continue;
			let e = this.imgs.get(r.k);
			e || (e = document.createElement("img"), e.alt = "", e.src = t[r.k].src, e.decoding = "async", this.box.append(e), this.imgs.set(r.k, e)), n.add(r.k), Object.assign(e.style, {
				width: `${r.rect.w}px`,
				height: `${r.rect.h}px`,
				translate: `${r.rect.x}px ${r.rect.y}px`,
				borderRadius: `${r.radius}px`,
				opacity: String(r.alpha)
			});
		}
		for (let [e, t] of this.imgs) n.has(e) || (t.remove(), this.imgs.delete(e));
	}
	clear() {
		for (let e of this.imgs.values()) e.remove();
		this.imgs.clear();
	}
}, _ = null, v = null, y = null, ie = 0;
function b(e, t = "img") {
	return [...e.querySelectorAll(t)].filter((e) => !e.closest(".plb")).map((t) => {
		let n = t.closest("a[href]"), r = t.closest("figure"), i = t.dataset.caption ?? r?.querySelector("figcaption")?.textContent?.trim() ?? "", a = t.dataset.full ?? (n && e.contains(n) && /\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(n.href) ? n.href : "");
		return {
			trigger: n && e.contains(n) ? n : t,
			thumb: t,
			src: a || t.currentSrc || t.src,
			caption: i,
			alt: t.alt
		};
	});
}
async function x(n, h, ne = "img") {
	_ ??= function() {
		let e = document.createElement("style");
		e.textContent = m, document.head.append(e);
		let t = document.createElement("div");
		t.className = "plb", t.hidden = !0, t.setAttribute("role", "dialog"), t.setAttribute("aria-modal", "true"), t.setAttribute("aria-label", "Visionneuse d'images"), t.innerHTML = "<canvas class=\"plb-canvas\" aria-hidden=\"true\"></canvas><div class=\"plb-dom\" aria-hidden=\"true\"></div>\n    <div class=\"plb-ui\">\n      <p class=\"plb-count\" aria-live=\"polite\"></p>\n      <p class=\"plb-sr\" aria-live=\"polite\"></p>\n      <button type=\"button\" class=\"plb-btn plb-close\" aria-label=\"Fermer (Échap)\">✕</button>\n      <button type=\"button\" class=\"plb-btn plb-prev\" aria-label=\"Image précédente\">‹</button>\n      <button type=\"button\" class=\"plb-btn plb-next\" aria-label=\"Image suivante\">›</button>\n      <p class=\"plb-cap\"></p>\n      <div class=\"plb-thumbs\" aria-label=\"Toutes les images\"></div>\n    </div>", document.body.append(t);
		let n = (e) => t.querySelector(e);
		return {
			root: t,
			canvas: n(".plb-canvas"),
			dom: n(".plb-dom"),
			ui: n(".plb-ui"),
			count: n(".plb-count"),
			sr: n(".plb-sr"),
			close: n(".plb-close"),
			prev: n(".plb-prev"),
			next: n(".plb-next"),
			cap: n(".plb-cap"),
			thumbs: n(".plb-thumbs")
		};
	}();
	let C = _, S = b(n, ne);
	if (!S.length) return;
	y?.end();
	let x = ++ie, w = d(), T = p(h, 0, S.length - 1), E = innerWidth, D = innerHeight, O = document.activeElement, k = null, ae = null;
	try {
		let t = await e();
		v && v.device === t || (v = new g(t, C.canvas)), k = v, k.onReady = () => Q(), C.canvas.hidden = !1, C.dom.hidden = !0;
	} catch {
		ae = new re(C.dom), C.canvas.hidden = !0, C.dom.hidden = !1;
	}
	if (x !== ie) return;
	y?.end();
	let A = +!!w, oe = 0, se = 1, j = !1, ce = null, M = 0, le = 0, N = 0, P = 0, F = 1, ue = 0, I = 1, L = {
		x: 0,
		y: 0
	}, R = {
		x: 0,
		y: 0
	}, z = {
		x: 0,
		y: 0
	}, B = /* @__PURE__ */ new Map(), V = null, H = {
		t: 0,
		x: 0,
		y: 0
	}, de = 0, et = performance.now(), U = -1, W = 1, tt = !1, nt = 1, rt = 0, it = !1, G = (e) => {
		it !== e && (it = e, typeof dispatchEvent == "function" && dispatchEvent(new CustomEvent(a, { detail: {
			on: e,
			by: "visionneuse"
		} })));
	}, K = /* @__PURE__ */ new Set(), at = (e) => {
		let t = S[e];
		return k?.aspect(t) || (t.thumb.naturalWidth && t.thumb.naturalHeight ? t.thumb.naturalWidth / t.thumb.naturalHeight : t.thumb.width / Math.max(1, t.thumb.height)) || 1.5;
	}, q = (e) => {
		let t = E < 640 ? 12 : 72, n = E < 640 ? 64 : 72, r = S.length > 1 ? 150 : 96, i = E - t * 2, a = D - n - r, o = at(e), s = i, c = s / o;
		return c > a && (c = a, s = c * o), {
			x: (E - s) / 2,
			y: n + (a - c) / 2,
			w: s,
			h: c
		};
	}, ot = /* @__PURE__ */ new Map(), st = (e) => {
		let t = ot.get(e);
		if (!t) {
			let n = getComputedStyle(S[e].thumb);
			t = {
				radius: Number.parseFloat(n.borderTopLeftRadius) || 0,
				cover: n.objectFit === "cover"
			}, ot.set(e, t);
		}
		return t;
	}, J = (e, t) => {
		let n = q(e);
		return {
			x: Math.max(0, (n.w * t - E) / 2 + 24),
			y: Math.max(0, (n.h * t - D) / 2 + 24)
		};
	}, ct = () => {
		let e = q(T), t = 1 - Math.min(.3, Math.abs(N) / D) * .9, n = e.w * F * t, r = e.h * F * t, i = e.x + e.w / 2 + L.x + M, a = e.y + e.h / 2 + L.y + N;
		return {
			x: i - n / 2,
			y: a - r / 2,
			w: n,
			h: r
		};
	}, lt = () => {
		let e = S[T];
		C.count.textContent = S.length > 1 ? `${T + 1} / ${S.length}` : "", C.cap.textContent = e.caption, C.sr.textContent = `${e.alt || e.caption}${S.length > 1 ? `, image ${T + 1} sur ${S.length}` : ""}`, C.prev.disabled = T === 0, C.next.disabled = T === S.length - 1, C.prev.hidden = C.next.hidden = S.length < 2, C.thumbs.querySelectorAll("button").forEach((e, t) => e.setAttribute("aria-current", String(t === T)));
		let t = C.thumbs.querySelector(`button:nth-child(${T + 1})`);
		t && C.thumbs.scrollTo({
			left: t.offsetLeft - (C.thumbs.clientWidth - t.offsetWidth) / 2,
			behavior: w ? "auto" : "smooth"
		});
		for (let t of K) t !== e.thumb && (t.style.opacity = "", K.delete(t));
		e.thumb.style.opacity = "0", K.add(e.thumb);
		for (let e of [T + 1, T - 1]) S[e] && k?.tex(S[e]);
	};
	C.thumbs.replaceChildren(...S.length > 1 ? S.map((e, t) => {
		let n = document.createElement("button");
		n.type = "button", n.setAttribute("aria-label", `Image ${t + 1} : ${e.alt || e.caption}`);
		let r = document.createElement("img");
		return r.src = e.thumb.currentSrc || e.thumb.src, r.alt = "", n.append(r), n.addEventListener("click", () => Y(t)), n;
	}) : []);
	let Y = (e) => {
		if (e < 0 || e >= S.length || e === T) {
			w || (le += e < 0 ? 900 : -900), Q();
			return;
		}
		let t = e > T ? 1 : -1;
		U = T, W = +!!w, rt = 3, M += t * (q(T).w / 2 + q(e).w / 2 + u) * (Math.abs(e - T), 1), T = e, F = I = 1, L = {
			x: 0,
			y: 0
		}, R = {
			x: 0,
			y: 0
		}, w && (M = 0), lt(), Q();
	}, X = (e, t, n) => {
		let r = p(e, 1, 6), i = q(T), a = {
			x: i.x + i.w / 2 + R.x,
			y: i.y + i.h / 2 + R.y
		}, o = r / I, s = t - (t - a.x) * o - (i.x + i.w / 2), c = n - (n - a.y) * o - (i.y + i.h / 2), l = J(T, r);
		s = p(s, -l.x, l.x), c = p(c, -l.y, l.y), I = r, R = r <= 1.001 ? {
			x: 0,
			y: 0
		} : {
			x: s,
			y: c
		}, w && (F = I, L = { ...R }), Q();
	}, Z = () => {
		j || (G(!1), j = !0, ce = ct(), nt = 1 - Math.min(1, Math.abs(N) / (D * .45)), C.root.style.pointerEvents = "none", M = N = 0, F = I = 1, L = R = {
			x: 0,
			y: 0
		}, se = 0, oe = p(-Math.abs(P) / Math.max(200, D), -3, 0), w && (A = 0), Q());
	}, ut = () => {
		if (!tt) {
			tt = !0, G(!1), y === dt && (y = null), cancelAnimationFrame(de), de = 0, C.root.hidden = !0, C.root.style.pointerEvents = "";
			for (let e of K) e.style.opacity = "";
			K.clear(), ae?.clear(), k && (k.busy = !1, k.onReady = () => {}, k.clear(), k.trim()), removeEventListener("keydown", on, !0), removeEventListener("resize", sn), C.root.onpointerdown = C.root.onpointermove = C.root.onpointerup = C.root.onpointercancel = null, C.root.onwheel = C.root.ondblclick = null, C.close.onclick = C.prev.onclick = C.next.onclick = null, O?.focus?.({ preventScroll: !0 });
		}
	}, dt = { end: ut };
	y = dt, k && !w && (k.busy = !0);
	let en = (e) => {
		de = 0;
		let n = Math.min(.05, (e - et) / 1e3);
		et = e;
		let a = !1, d = (e, r, i, o) => {
			if (w) return [i, 0];
			let s = t(e, r, i, n, o);
			if (Math.abs(s[0] - i) > 5e-4 || Math.abs(s[1]) > .005) a = !0;
			else return [i, 0];
			return s;
		};
		if ([A, oe] = d(A, oe, se, j ? s : o), k && (k.busy = j || Math.abs(A - se) > .02), V && V.mode === "x" || ([M, le] = d(M, le, 0, c)), V && V.mode === "y" || ([N, P] = d(N, P, 0, c)), !V || V.mode !== "pinch" && V.mode !== "pan") {
			if (Math.hypot(z.x, z.y) > 5 && !w) {
				R = {
					x: R.x + z.x * n,
					y: R.y + z.y * n
				}, z = {
					x: z.x * Math.exp(-n * 6),
					y: z.y * Math.exp(-n * 6)
				};
				let e = J(T, I);
				R = {
					x: p(R.x, -e.x, e.x),
					y: p(R.y, -e.y, e.y)
				}, a = !0;
			}
			[F, ue] = d(F, ue, I, l), L.x = f(L.x, R.x, w ? 1 : 1 - Math.exp(-n * 18)), L.y = f(L.y, R.y, w ? 1 : 1 - Math.exp(-n * 18)), Math.abs(L.x - R.x) + Math.abs(L.y - R.y) > .3 && (a = !0);
		}
		let m = [], h = te(S[T].thumb), ne = ((e) => st(e).radius)(T), g = !j || ((e) => e.w > 2 && e.x < E && e.y < D && e.x + e.w > 0 && e.y + e.h > 0)(h), re = j && ce ? ce : ct(), _ = g ? ee(h, re, A) : re, v = j ? nt : 1 - Math.min(1, Math.abs(N) / (D * .45)), y = p(A, 0, 1) * v;
		W < 1 && (W = Math.min(1, W + n / .45), a = !0);
		let ie = W * W * (3 - 2 * W);
		if (U >= 0 && ie < 1 && m.push({
			kind: 2,
			k: U,
			rect: q(U),
			alpha: y,
			radius: 0
		}), m.push({
			kind: 2,
			k: T,
			rect: q(T),
			alpha: y * (U >= 0 ? ie : 1),
			radius: 0
		}), !j && A > .98 && F < 1.02) for (let e of [T - 1, T + 1]) {
			if (e < 0 || e >= S.length) continue;
			let t = q(e), n = ct(), r = {
				x: e < T ? n.x - u - t.w : n.x + n.w + u,
				y: t.y,
				w: t.w,
				h: t.h
			};
			r.x < E && r.x + r.w > 0 && (m.push({
				kind: 1,
				k: e,
				rect: r,
				alpha: 1,
				radius: 10
			}), m.push({
				kind: 0,
				k: e,
				rect: r,
				alpha: 1,
				radius: 10
			}));
		}
		let b = f(ne, 10, p(A, 0, 1)), x = g ? 1 : p(A, 0, 1), O = g ? function(e, t, n) {
			if (!n || !e.h || !t) return [
				0,
				0,
				1,
				1
			];
			let r = e.w / e.h;
			if (t > r) {
				let e = r / t;
				return [
					(1 - e) / 2,
					0,
					(1 + e) / 2,
					1
				];
			}
			let i = t / r;
			return [
				0,
				(1 - i) / 2,
				1,
				(1 + i) / 2
			];
		}(h, at(T), st(T).cover) : [
			0,
			0,
			1,
			1
		], B = p(A, 0, 1), H = [
			f(O[0], 0, B),
			f(O[1], 0, B),
			f(O[2], 1, B),
			f(O[3], 1, B)
		];
		if (m.push({
			kind: 1,
			k: T,
			rect: _,
			alpha: B * x,
			radius: b
		}), m.push({
			kind: 0,
			k: T,
			rect: _,
			alpha: x,
			radius: b,
			uv: H
		}), i()) {
			let t = !!V || rt > 0;
			rt && rt--, r("visionneuse", "x", _.x, e, t), r("visionneuse", "y", _.y, e, t), r("visionneuse", "width", _.w, e, t), r("visionneuse-fond", "opacity", y, e, t);
		}
		C.root.classList.toggle("plb-zoomed", I > 1.02);
		let tt = k ? k.draw(m, S, E, D, Math.min(devicePixelRatio || 1, 2)) : (ae?.draw(m, S), !1);
		if (G(!j && se === 1 && A === 1 && oe === 0 && N === 0 && V?.mode !== "y" && tt), C.ui.style.opacity = String(p(A * 1.4 - .4, 0, 1) * (1 - Math.min(1, Math.abs(N) / 160)) * (j ? p(A * 3 - 2, 0, 1) : 1)), j && ((g ? Math.max(Math.abs(_.x - h.x), Math.abs(_.y - h.y), Math.abs(_.x + _.w - h.x - h.w), Math.abs(_.y + _.h - h.y - h.h)) : A * 100) < .5 || A <= 0)) return ut();
		(a || V) && Q();
	};
	function Q() {
		de ||= (et = performance.now(), requestAnimationFrame(en));
	}
	let $ = C.root;
	$.onpointerdown = (e) => {
		if (!(e.target.closest(".plb-btn, .plb-thumbs") || j)) {
			if ($.setPointerCapture(e.pointerId), B.set(e.pointerId, {
				x: e.clientX,
				y: e.clientY,
				x0: e.clientX,
				y0: e.clientY,
				t0: performance.now()
			}), z = {
				x: 0,
				y: 0
			}, B.size === 2) {
				let [e, t] = [...B.values()];
				V = {
					mode: "pinch",
					x0: (e.x + t.x) / 2,
					y0: (e.y + t.y) / 2,
					sx0: 0,
					dy0: 0,
					px0: R.x,
					py0: R.y,
					d0: Math.hypot(e.x - t.x, e.y - t.y),
					z0: I,
					vx: 0,
					vy: 0,
					lx: 0,
					ly: 0,
					lt: 0
				};
			} else V = {
				mode: I > 1.02 ? "pan" : "?",
				x0: e.clientX,
				y0: e.clientY,
				sx0: M,
				dy0: N,
				px0: R.x,
				py0: R.y,
				d0: 0,
				z0: I,
				vx: 0,
				vy: 0,
				lx: e.clientX,
				ly: e.clientY,
				lt: performance.now()
			};
			Q();
		}
	}, $.onpointermove = (e) => {
		let t = B.get(e.pointerId);
		if (!t || !V) return;
		t.x = e.clientX, t.y = e.clientY;
		let n = performance.now(), r = Math.max(1, n - V.lt) / 1e3;
		V.vx = f(V.vx, (e.clientX - V.lx) / r, .4), V.vy = f(V.vy, (e.clientY - V.ly) / r, .4), V.lx = e.clientX, V.ly = e.clientY, V.lt = n;
		let i = e.clientX - V.x0, a = e.clientY - V.y0;
		if (V.mode === "pinch" && B.size >= 2) {
			let [e, t] = [...B.values()], n = Math.hypot(e.x - t.x, e.y - t.y), r = (e.x + t.x) / 2, i = (e.y + t.y) / 2;
			I = V.z0, R = {
				x: V.px0 + (r - V.x0),
				y: V.py0 + (i - V.y0)
			}, X(V.z0 * (n / Math.max(1, V.d0)), r, i), F = I, L = { ...R };
		} else {
			if (V.mode === "?") {
				if (Math.hypot(i, a) < 6) return;
				V.mode = Math.abs(i) > Math.abs(a) ? "x" : "y";
			}
			if (V.mode === "x") {
				let e = T === 0 && i > 0 || T === S.length - 1 && i < 0;
				M = V.sx0 + (e ? i * .3 : i);
			} else if (V.mode === "y") (N = V.dy0 + (a < 0 ? a * .35 : a)) !== 0 && G(!1);
			else if (V.mode === "pan") {
				let e = J(T, I), t = (e, t) => e > t ? t + (e - t) * .3 : e < -t ? -t + (e + t) * .3 : e;
				R = {
					x: t(V.px0 + i, e.x),
					y: t(V.py0 + a, e.y)
				}, L = { ...R };
			}
			Q();
		}
	};
	let tn = (e) => {
		let t = B.get(e.pointerId);
		if (B.delete(e.pointerId), !V || !t) return;
		let n = V;
		if (n.mode === "pinch") {
			B.size === 0 && (V = null, I < 1.05 && X(1, E / 2, D / 2));
			return;
		}
		V = null;
		let r = performance.now(), i = Math.hypot(t.x - t.x0, t.y - t.y0) < 8 && r - t.t0 < 300;
		if (n.mode === "x") {
			let e = q(T).w;
			(M < -e * .2 || n.vx < -500) && T < S.length - 1 ? Y(T + 1) : (M > e * .2 || n.vx > 500) && T > 0 && Y(T - 1), le = n.vx;
		} else if (n.mode === "y") P = n.vy, (N > 120 || n.vy > 800) && Z();
		else if (n.mode === "pan") {
			z = {
				x: n.vx,
				y: n.vy
			};
			let e = J(T, I);
			R = {
				x: p(R.x, -e.x, e.x),
				y: p(R.y, -e.y, e.y)
			}, i && nn(t.x, t.y, r);
		} else i && nn(t.x, t.y, r);
		Q();
	}, nn = (e, t, n) => {
		if (n - H.t < 320 && Math.hypot(e - H.x, t - H.y) < 30) {
			H.t = 0, X(I > 1.05 ? 1 : 2.5, e, t);
			return;
		}
		H = {
			t: n,
			x: e,
			y: t
		};
		let r = ct();
		(e < r.x || e > r.x + r.w || t < r.y || t > r.y + r.h) && I <= 1.02 && Z();
	};
	$.onpointerup = tn, $.onpointercancel = tn;
	let rn = 0, an = "";
	$.onwheel = (e) => {
		if (e.preventDefault(), e.stopPropagation(), !j) {
			if (e.ctrlKey) return X(I * Math.exp(-e.deltaY * .01), e.clientX, e.clientY);
			if (I > 1.02) {
				let t = J(T, I);
				return R = {
					x: p(R.x - e.deltaX, -t.x, t.x),
					y: p(R.y - e.deltaY, -t.y, t.y)
				}, Q();
			}
			(an ||= Math.abs(e.deltaX) > Math.abs(e.deltaY) ? "x" : "y") === "x" ? M -= e.deltaX : (N -= e.deltaY * .8) != 0 && G(!1), V = null, clearTimeout(rn), rn = window.setTimeout(() => {
				if (an === "x") {
					let e = q(T).w;
					M < -e * .15 && T < S.length - 1 ? Y(T + 1) : M > e * .15 && T > 0 && Y(T - 1);
				} else Math.abs(N) > 110 && Z();
				an = "", Q();
			}, 120), Q();
		}
	}, $.ondblclick = (e) => {
		e.target.closest(".plb-btn, .plb-thumbs") || e.preventDefault();
	}, C.close.onclick = () => Z(), C.prev.onclick = () => Y(T - 1), C.next.onclick = () => Y(T + 1);
	function on(e) {
		let t = e.key, n = t === " " || t === "PageDown" || t === "PageUp" || t.startsWith("Arrow") || t === "Home" || t === "End";
		if (j) {
			(n || t === "Escape") && (e.preventDefault(), e.stopPropagation());
			return;
		}
		let r = !0;
		if (t === "Escape") Z();
		else if (t === "ArrowRight" && I <= 1.02) Y(T + 1);
		else if (t === "ArrowLeft" && I <= 1.02) Y(T - 1);
		else if (t.startsWith("Arrow") && I > 1.02) {
			let e = J(T, I);
			R = {
				x: p(R.x + (t === "ArrowLeft" ? 80 : t === "ArrowRight" ? -80 : 0), -e.x, e.x),
				y: p(R.y + (t === "ArrowUp" ? 80 : t === "ArrowDown" ? -80 : 0), -e.y, e.y)
			}, Q();
		} else if (t === "+" || t === "=") X(I * 1.5, E / 2, D / 2);
		else if (t === "-" || t === "_") X(I / 1.5, E / 2, D / 2);
		else if (t === "0") X(1, E / 2, D / 2);
		else if (t === "Home") Y(0);
		else if (t === "End") Y(S.length - 1);
		else if (t === "Tab") {
			let t = [...C.root.querySelectorAll("button:not([disabled]):not([hidden])")].filter((e) => e.offsetParent);
			t[(t.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + t.length) % t.length]?.focus();
		} else r = n;
		r && (e.preventDefault(), e.stopPropagation());
	}
	let sn = () => {
		E = innerWidth, D = innerHeight, Q();
	};
	addEventListener("keydown", on, !0), addEventListener("resize", sn), C.root.hidden = !1, C.ui.style.opacity = "0", lt(), C.close.focus({ preventScroll: !0 }), Q();
}
var S = /* @__PURE__ */ new WeakSet();
function C(e = document) {
	if (typeof document > "u") return;
	let t = (e) => {
		if (e.dataset.lightboxReady === void 0) {
			e.dataset.lightboxReady = "", e.addEventListener("click", (t) => {
				if (t.defaultPrevented || t.button !== 0 || t.metaKey || t.ctrlKey || t.shiftKey) return;
				let n = t.target.closest("img") ?? t.target.closest("a[href]")?.querySelector("img");
				if (!n || !e.contains(n)) return;
				let r = b(e).findIndex((e) => e.thumb === n);
				r < 0 || (t.preventDefault(), x(e, r));
			});
			for (let t of b(e)) t.trigger.tagName !== "A" && (t.thumb.tabIndex = 0, t.thumb.setAttribute("role", "button"), t.thumb.setAttribute("aria-label", `Agrandir : ${t.alt || t.caption || "image"}`), t.thumb.addEventListener("keydown", (n) => {
				(n.key === "Enter" || n.key === " ") && (n.preventDefault(), x(e, b(e).findIndex((e) => e.thumb === t.thumb)));
			}));
		}
	};
	e.querySelectorAll("[data-lightbox]").forEach(t), e === document && !S.has(document) && (new MutationObserver((e) => {
		for (let n of e) for (let e of n.addedNodes) e instanceof HTMLElement && (e.matches("[data-lightbox]") ? t(e) : e.querySelectorAll("[data-lightbox]").forEach(t));
	}).observe(document.body, {
		childList: !0,
		subtree: !0
	}), S.add(document));
}
export { C as initLightbox, x as openLightbox };
