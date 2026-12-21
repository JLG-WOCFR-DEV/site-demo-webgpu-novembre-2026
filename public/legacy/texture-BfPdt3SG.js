import { n as e, t } from "./device-B3R7Fm00.js";
// src/gpu/lumiere-scene.ts
function n(e) {
	let t = Math.hypot(e.x, e.y, e.z) || 1;
	return {
		x: e.x / t,
		y: e.y / t,
		z: e.z / t
	};
}
var r = {
	jour: {
		id: "jour",
		direction: n({
			x: -.35,
			y: -.65,
			z: .67
		}),
		ambiante: .72,
		intensite: .55,
		fondSceneHex: "#f5f2eb"
	},
	atelier: {
		id: "atelier",
		direction: n({
			x: .55,
			y: -.45,
			z: .7
		}),
		ambiante: .54,
		intensite: .7,
		fondSceneHex: "#eae4d8"
	},
	nuit: {
		id: "nuit",
		direction: n({
			x: .25,
			y: -.75,
			z: .61
		}),
		ambiante: .28,
		intensite: .8,
		fondSceneHex: "#151412"
	}
};
// src/vitrine/obligation.ts
function i() {
	let e = /* @__PURE__ */ new Map(), t = [];
	function n(n, r, i) {
		if (e.has(n)) throw Error(`Obligation linéaire déjà active : "${n}" (libération préalable requise).`);
		e.set(n, r), t.push(i ? {
			type: "acquerir",
			ressource: n,
			raison: i
		} : {
			type: "acquerir",
			ressource: n
		});
	}
	function r(n, r) {
		let i = e.get(n);
		return i ? (e.delete(n), t.push(r ? {
			type: "liberer",
			ressource: n,
			raison: r
		} : {
			type: "liberer",
			ressource: n
		}), i(), !0) : !1;
	}
	function i(n) {
		let r = [...e.keys()].reverse(), i, a = !1, o = 0;
		for (let s of r) {
			let r = e.get(s);
			if (r) {
				e.delete(s), t.push(n ? {
					type: "liberer",
					ressource: s,
					raison: n
				} : {
					type: "liberer",
					ressource: s
				}), o++;
				try {
					r();
				} catch (e) {
					a || (a = !0, i = e);
				}
			}
		}
		if (a) throw i;
		return o;
	}
	return {
		acquerir: n,
		liberer: r,
		toutLiberer: i,
		estActive: (t) => e.has(t),
		actives: () => [...e.keys()],
		trace: () => t.slice()
	};
}
// src/presse/texture.ts
var a = {
	papier: {
		id: 0,
		nom: "Papier artisanal",
		couleur: "#f3efe6",
		accent: "#ded6c5",
		rugosite: .9,
		metallique: 0
	},
	beton: {
		id: 1,
		nom: "Béton brut",
		couleur: "#b8b5ae",
		accent: "#8d8a82",
		rugosite: .85,
		metallique: .05
	},
	marbre: {
		id: 2,
		nom: "Marbre clair",
		couleur: "#f2f0ec",
		accent: "#9a958d",
		rugosite: .25,
		metallique: .05
	},
	bois: {
		id: 3,
		nom: "Chêne",
		couleur: "#b68c60",
		accent: "#735032",
		rugosite: .68,
		metallique: 0
	},
	lin: {
		id: 4,
		nom: "Tissu lin",
		couleur: "#e6dfd1",
		accent: "#bfb5a0",
		rugosite: .88,
		metallique: 0
	},
	cuir: {
		id: 5,
		nom: "Cuir grainé",
		couleur: "#5b3b29",
		accent: "#362015",
		rugosite: .52,
		metallique: .05
	},
	"metal-brosse": {
		id: 6,
		nom: "Métal brossé",
		couleur: "#c9cdd2",
		accent: "#848b94",
		rugosite: .34,
		metallique: .92
	},
	carbone: {
		id: 7,
		nom: "Fibre de carbone",
		couleur: "#2a2d32",
		accent: "#141619",
		rugosite: .3,
		metallique: .45
	}
}, o = (e) => e && e in a ? e : "papier", s = (e) => e === "jour" || e === "nuit" || e === "atelier" ? e : "atelier";
function c(e, t, n, r) {
	return Number.isFinite(e) ? Math.min(n, Math.max(t, e)) : r;
}
function l(e, t) {
	let n = /^#([0-9a-f]{6})$/i.exec(e.trim()) ? e.trim() : t, r = parseInt(n.slice(1), 16);
	return [
		(r >> 16 & 255) / 255,
		(r >> 8 & 255) / 255,
		(r & 255) / 255
	];
}
function u(e) {
	let t = o(e("data-texture")), n = a[t], r = e("data-texture-couleur"), i = e("data-texture-accent"), l = (t) => {
		let n = e(t);
		return n === null || n.trim() === "" ? NaN : Number(n);
	};
	return {
		preset: t,
		couleur: r && /^#[0-9a-f]{6}$/i.test(r.trim()) ? r.trim() : n.couleur,
		accent: i && /^#[0-9a-f]{6}$/i.test(i.trim()) ? i.trim() : n.accent,
		echelle: c(l("data-texture-echelle"), .25, 4, 1),
		rugosite: c(l("data-texture-rugosite"), 0, 1, n.rugosite),
		relief: c(l("data-texture-relief"), 0, 1, .55),
		rotation: c(l("data-texture-rotation"), 0, 360, 0),
		graine: Math.round(c(l("data-texture-graine"), 0, 9999, 42)),
		lumiere: s(e("data-texture-lumiere"))
	};
}
function d(e) {
	return `linear-gradient(${Math.round(135 + e.rotation) % 360}deg, ${e.couleur} 0%, ${e.accent} 100%)`;
}
function f(e, t, n, i = [.5, .5]) {
	let o = a[e.preset], s = r[e.lumiere], c = l(e.couleur, o.couleur), u = l(e.accent, o.accent), d = e.rotation * Math.PI / 180, f = /* @__PURE__ */ new Float32Array(16);
	return f[0] = Math.max(1, t), f[1] = Math.max(1, n), f[2] = e.echelle, f[3] = d, f[4] = c[0], f[5] = c[1], f[6] = c[2], f[7] = o.id, f[8] = u[0], f[9] = u[1], f[10] = u[2], f[11] = e.graine, f[12] = e.rugosite, f[13] = o.metallique, f[14] = e.relief, f[15] = s.intensite + (i[0] - .5) * .001, f;
}
var p = "\nstruct Params {\n  taille: vec4f,   // w, h, echelle, rotation\n  c1: vec4f,       // rgb principal, presetId\n  c2: vec4f,       // rgb accent, graine\n  optique: vec4f,  // rugosite, metallique, relief, intensite\n  lumiere: vec4f,  // dir.x, dir.y, dir.z, ambiante\n};\n\n@group(0) @binding(0) var<uniform> u: Params;\n\nstruct Sortie {\n  @builtin(position) pos: vec4f,\n  @location(0) uv: vec2f,\n};\n\n@vertex fn vs(@builtin(vertex_index) i: u32) -> Sortie {\n  let uv = vec2f(f32((i << 1u) & 2u), f32(i & 2u));\n  return Sortie(vec4f(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), uv);\n}\n\nfn hash21(p: vec2f) -> f32 {\n  var q = fract(p * vec2f(123.34, 456.21) + u.c2.w * 0.0137);\n  q += dot(q, q + 45.32);\n  return fract(q.x * q.y);\n}\n\nfn bruit(p: vec2f) -> f32 {\n  let i = floor(p);\n  let f = fract(p);\n  let s = f * f * (3.0 - 2.0 * f);\n  let a = hash21(i);\n  let b = hash21(i + vec2f(1.0, 0.0));\n  let c = hash21(i + vec2f(0.0, 1.0));\n  let d = hash21(i + vec2f(1.0, 1.0));\n  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);\n}\n\nfn fbm(p: vec2f) -> f32 {\n  var v = 0.0;\n  var a = 0.5;\n  var q = p;\n  for (var i = 0; i < 4; i++) {\n    v += a * bruit(q);\n    q = q * 2.03 + vec2f(17.1, 31.7);\n    a *= 0.5;\n  }\n  return v;\n}\n\nfn voronoi(p: vec2f) -> f32 {\n  let n = floor(p);\n  let f = fract(p);\n  var md = 8.0;\n  for (var y = -1; y <= 1; y++) {\n    for (var x = -1; x <= 1; x++) {\n      let g = vec2f(f32(x), f32(y));\n      let o = vec2f(hash21(n + g), hash21(n + g + 19.3));\n      let d = length(g + o - f);\n      md = min(md, d);\n    }\n  }\n  return md;\n}\n\n// Champ de hauteur [0, 1] selon la famille de surface (0..7).\nfn hauteurSurface(p: vec2f, genre: u32) -> f32 {\n  if (genre == 0u) {\n    // Papier artisanal : fibres fines + grain doux\n    return clamp(fbm(p * 14.0) * 0.65 + bruit(p * vec2f(64.0, 18.0)) * 0.35, 0.0, 1.0);\n  }\n  if (genre == 1u) {\n    // Béton brut : granulosité minérale + micro-pores\n    let base = fbm(p * 6.0);\n    let pores = smoothstep(0.74, 0.92, bruit(p * 28.0)) * 0.35;\n    return clamp(base - pores, 0.0, 1.0);\n  }\n  if (genre == 2u) {\n    // Marbre clair : veines sinusoïdales perturbées\n    let w = fbm(p * 3.5) * 4.5;\n    let veine = abs(sin((p.x * 2.2 + p.y * 1.1 + w) * 3.14159));\n    return smoothstep(0.05, 0.85, pow(veine, 0.45));\n  }\n  if (genre == 3u) {\n    // Chêne : cernes étirés + fibres\n    let q = vec2f(p.x * 9.0, p.y * 1.6);\n    let cernes = sin((q.x + fbm(q * 0.8) * 3.2) * 3.14159) * 0.5 + 0.5;\n    return mix(cernes, bruit(p * vec2f(90.0, 6.0)), 0.25);\n  }\n  if (genre == 4u) {\n    // Tissu lin : chaîne et trame\n    let trameX = sin(p.x * 110.0 + bruit(p * 12.0) * 1.5) * 0.5 + 0.5;\n    let trameY = sin(p.y * 110.0 + bruit(p * 12.0 + 5.0) * 1.5) * 0.5 + 0.5;\n    return mix(trameX, trameY, 0.5) * 0.85 + fbm(p * 8.0) * 0.15;\n  }\n  if (genre == 5u) {\n    // Cuir grainé : cellules souples\n    return clamp(1.0 - voronoi(p * 16.0) * 1.15 + fbm(p * 10.0) * 0.2, 0.0, 1.0);\n  }\n  if (genre == 6u) {\n    // Métal brossé : stries anisotropes\n    return clamp(bruit(p * vec2f(12.0, 180.0)) * 0.75 + fbm(p * vec2f(4.0, 48.0)) * 0.25, 0.0, 1.0);\n  }\n  // 7u : Fibre de carbone (sergé diagonal 2x2)\n  let c = floor(p * 36.0);\n  let f = fract(p * 36.0);\n  let motif = (u32(c.x) + u32(c.y)) & 3u;\n  let sens = select(f.y, f.x, motif < 2u);\n  return 0.25 + 0.75 * sin(sens * 3.14159);\n}\n\n@fragment fn fs(v: Sortie) -> @location(0) vec4f {\n  let ratio = u.taille.x / max(u.taille.y, 1.0);\n  let centre = (v.uv - 0.5) * vec2f(ratio, 1.0);\n  let ca = cos(u.taille.w);\n  let sa = sin(u.taille.w);\n  let p = vec2f(centre.x * ca - centre.y * sa, centre.x * sa + centre.y * ca) * u.taille.z;\n  let genre = u32(u.c1.w + 0.5);\n\n  let h0 = hauteurSurface(p, genre);\n  let eps = 0.0025 * u.taille.z;\n  let hx = hauteurSurface(p + vec2f(eps, 0.0), genre);\n  let hy = hauteurSurface(p + vec2f(0.0, eps), genre);\n  let force = u.optique.z * 2.4;\n  let normale = normalize(vec3f((h0 - hx) * force, (h0 - hy) * force, 0.18));\n\n  let ldir = normalize(u.lumiere.xyz);\n  let diffus = max(dot(normale, ldir), 0.0);\n  let demi = normalize(ldir + vec3f(0.0, 0.0, 1.0));\n  let brillance = mix(96.0, 8.0, u.optique.x);\n  let spec = pow(max(dot(normale, demi), 0.0), brillance) * (0.15 + 0.85 * u.optique.y);\n\n  let albedo = mix(u.c2.rgb, u.c1.rgb, h0);\n  let eclaire = albedo * (u.lumiere.w + diffus * u.optique.w) + vec3f(spec * u.optique.w);\n  return vec4f(clamp(eclaire, vec3f(0.0), vec3f(1.0)), 1.0);\n}\n";
function m(e) {
	try {
		return e.toDataURL("image/png");
	} catch {
		return null;
	}
}
var h = [
	"data-texture",
	"data-texture-couleur",
	"data-texture-accent",
	"data-texture-echelle",
	"data-texture-rugosite",
	"data-texture-relief",
	"data-texture-rotation",
	"data-texture-graine",
	"data-texture-lumiere"
];
function g(n = document) {
	let a = i(), o = /* @__PURE__ */ new Map(), s = typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").matches, c = [.5, .5], l = !1, m = 0, g = null, _ = null, v = null, y = null, b = "bgra8unorm";
	function x(e) {
		return u((t) => e.getAttribute(t));
	}
	function S(e, t) {
		e.style.backgroundImage = d(t);
	}
	function C(e) {
		if (o.has(e)) return;
		let t = x(e);
		S(e, t), getComputedStyle(e).position === "static" && (e.style.position = "relative"), e.style.isolation = "isolate";
		let n = document.createElement("canvas");
		n.setAttribute("aria-hidden", "true"), n.dataset.textureCanvas = "", Object.assign(n.style, {
			position: "absolute",
			inset: "0",
			width: "100%",
			height: "100%",
			pointerEvents: "none",
			zIndex: "-1",
			borderRadius: "inherit"
		}), e.prepend(n);
		let r = {
			el: e,
			canvas: n,
			ctx: null,
			reglages: t,
			visible: !0,
			sale: !0
		};
		o.set(e, r), T?.observe(e), E?.observe(e), O();
	}
	function w(e) {
		let t = o.get(e);
		t && (T?.unobserve(e), E?.unobserve(e), t.canvas.remove(), o.delete(e));
	}
	let T = typeof IntersectionObserver == "function" ? new IntersectionObserver((e) => {
		for (let t of e) {
			let e = o.get(t.target);
			e && (e.visible = t.isIntersecting, e.visible && (e.sale = !0, O()));
		}
	}) : null;
	T && a.acquerir("io", () => T.disconnect());
	let E = typeof ResizeObserver == "function" ? new ResizeObserver((e) => {
		for (let t of e) {
			let e = o.get(t.target);
			e && (e.sale = !0, O());
		}
	}) : null;
	E && a.acquerir("ro", () => E.disconnect());
	let D = typeof MutationObserver == "function" ? new MutationObserver((e) => {
		for (let t of e) if (t.type === "attributes" && t.target instanceof HTMLElement) {
			let e = o.get(t.target);
			e && (e.reglages = x(t.target), S(t.target, e.reglages), e.sale = !0, O());
		} else if (t.type === "childList") {
			for (let e of t.addedNodes) if (e instanceof HTMLElement) {
				e.matches("[data-texture]") && C(e);
				for (let t of e.querySelectorAll("[data-texture]")) C(t);
			}
			for (let e of t.removedNodes) if (e instanceof HTMLElement) {
				o.has(e) && w(e);
				for (let t of e.querySelectorAll("[data-texture]")) w(t);
			}
		}
	}) : null;
	if (D && n instanceof Node && (D.observe(n, {
		subtree: !0,
		childList: !0,
		attributes: !0,
		attributeFilter: h
	}), a.acquerir("mo", () => D.disconnect())), !s) {
		let e = (e) => {
			c = [e.clientX / Math.max(1, window.innerWidth), e.clientY / Math.max(1, window.innerHeight)];
			for (let e of o.values()) e.visible && (e.sale = !0);
			O();
		};
		window.addEventListener("pointermove", e, { passive: !0 }), a.acquerir("pointeur", () => window.removeEventListener("pointermove", e));
	}
	function O() {
		!l && !m && g && _ && v && y && (m = requestAnimationFrame(k));
	}
	function k() {
		if (m = 0, l || !g || !_ || !v || !y) return;
		let e = Math.min(window.devicePixelRatio || 1, 2), t = g.createCommandEncoder(), n = !1;
		for (let i of o.values()) {
			if (!i.visible || !i.sale) continue;
			let a = i.el.getBoundingClientRect();
			if (a.width < 1 || a.height < 1) continue;
			let o = Math.max(1, Math.round(a.width * e)), l = Math.max(1, Math.round(a.height * e));
			if ((i.canvas.width !== o || i.canvas.height !== l) && (i.canvas.width = o, i.canvas.height = l), i.ctx || (i.ctx = i.canvas.getContext("webgpu"), i.ctx?.configure({
				device: g,
				format: b,
				alphaMode: "opaque"
			})), !i.ctx) continue;
			let u = r[i.reglages.lumiere], d = f(i.reglages, o, l, c), p = /* @__PURE__ */ new Float32Array(20);
			p.set(d, 0), p[16] = u.direction.x + (s ? 0 : (c[0] - .5) * .6), p[17] = u.direction.y + (s ? 0 : (c[1] - .5) * .6), p[18] = u.direction.z, p[19] = u.ambiante, g.queue.writeBuffer(v, 0, p);
			let m = i.ctx.getCurrentTexture().createView(), h = t.beginRenderPass({
				label: "texture-surface",
				colorAttachments: [{
					view: m,
					loadOp: "clear",
					storeOp: "store",
					clearValue: [
						0,
						0,
						0,
						1
					]
				}]
			});
			h.setPipeline(_), h.setBindGroup(0, y), h.draw(3), h.end(), i.sale = !1, n = !0;
		}
		n && g.queue.submit([t.finish()]);
	}
	for (let e of n.querySelectorAll("[data-texture]")) C(e);
	async function A() {
		let e = await t();
		if (!e || l) return;
		g = e, b = navigator.gpu.getPreferredCanvasFormat();
		let n = e.createShaderModule({
			label: "texture-surface",
			code: p
		});
		if (_ = await e.createRenderPipelineAsync({
			label: "texture-surface",
			layout: "auto",
			vertex: {
				module: n,
				entryPoint: "vs"
			},
			fragment: {
				module: n,
				entryPoint: "fs",
				targets: [{ format: b }]
			},
			primitive: { topology: "triangle-list" }
		}), !l) {
			v = e.createBuffer({
				label: "texture-params",
				size: 80,
				usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
			}), y = e.createBindGroup({
				layout: _.getBindGroupLayout(0),
				entries: [{
					binding: 0,
					resource: { buffer: v }
				}]
			}), a.acquerir("tampon-gpu", () => v?.destroy());
			for (let e of o.values()) e.ctx = null, e.sale = !0;
			O();
		}
	}
	A().catch(() => {});
	let j = e(() => {
		a.liberer("tampon-gpu", "perte-gpu"), g = null, _ = null, v = null, y = null;
		for (let e of o.values()) e.ctx = null;
		l || A().catch(() => {});
	});
	return a.acquerir("device-lost", j), () => {
		l = !0, m && cancelAnimationFrame(m);
		for (let e of [...o.keys()]) w(e);
		a.toutLiberer("detruire");
	};
}
export { a as PRESETS_TEXTURE, p as TEXTURE_WGSL, f as empaqueterUniformesTexture, m as exporterTexturePng, d as fondRepliTexture, l as hexVersRgb, g as initTexture, u as lireReglagesTexture, s as lumiereTextureDe, o as presetTextureDe };
