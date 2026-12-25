import { n as e, t } from "./device-DzGqF95s.js";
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
}, 
// src/presse/texture.ts
i = {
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
}, a = (e) => e && e in i ? e : "papier", o = (e) => e === "jour" || e === "nuit" || e === "atelier" ? e : "atelier";
function s(e, t, n, r) {
	return Number.isFinite(e) ? Math.min(n, Math.max(t, e)) : r;
}
function c(e, t) {
	let n = /^#([0-9a-f]{6})$/i.exec(e.trim()) ? e.trim() : t, r = parseInt(n.slice(1), 16);
	return [
		(r >> 16 & 255) / 255,
		(r >> 8 & 255) / 255,
		(r & 255) / 255
	];
}
function l(e) {
	let t = a(e("data-texture")), n = i[t], r = e("data-texture-couleur"), c = e("data-texture-accent"), l = (t) => {
		let n = e(t);
		return n === null || n.trim() === "" ? NaN : Number(n);
	};
	return {
		preset: t,
		couleur: r && /^#[0-9a-f]{6}$/i.test(r.trim()) ? r.trim() : n.couleur,
		accent: c && /^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim() : n.accent,
		echelle: s(l("data-texture-echelle"), .25, 4, 1),
		rugosite: s(l("data-texture-rugosite"), 0, 1, n.rugosite),
		relief: s(l("data-texture-relief"), 0, 1, .55),
		rotation: s(l("data-texture-rotation"), 0, 360, 0),
		graine: Math.round(s(l("data-texture-graine"), 0, 9999, 42)),
		lumiere: o(e("data-texture-lumiere"))
	};
}
function u(e) {
	let t = Math.round(135 + e.rotation) % 360, n = c(e.couleur, "#ffffff"), r = c(e.accent, "#ffffff"), i = `rgb(${n.map((e, t) => Math.round((e + r[t]) / 2 * 255)).join(" ")})`;
	return `linear-gradient(${t}deg, ${e.couleur} 0%, ${i} 100%)`;
}
var d = 420, f = 24;
function p(e, t) {
	let n = i[e.preset], a = r[e.lumiere], [o, s] = t.pointeur ?? [.5, .5], l = t.tuile ? Math.round(e.rotation / 90) * 90 : e.rotation;
	return new Float32Array([
		Math.max(1, t.largeur),
		Math.max(1, t.hauteur),
		e.echelle,
		l * Math.PI / 180,
		...c(e.couleur, n.couleur),
		n.id,
		...c(e.accent, n.accent),
		e.graine,
		e.rugosite,
		n.metallique,
		e.relief,
		a.intensite,
		a.direction.x + (o - .5) * .6,
		a.direction.y + (s - .5) * .6,
		a.direction.z,
		a.ambiante,
		+!!t.tuile,
		420 * (t.densite ?? 1),
		0,
		0
	]);
}
function m(e, t, n, r) {
	let i = Math.min(Math.min(Math.max(.5, n), 2), r / Math.max(e, t, 1), Math.sqrt(4194304 / Math.max(1, e * t)));
	return {
		largeur: Math.min(r, Math.max(1, Math.round(e * i))),
		hauteur: Math.min(r, Math.max(1, Math.round(t * i))),
		densite: i
	};
}
var h = "\nstruct Params {\n  taille: vec4f,   // largeur, hauteur, échelle, rotation (radians)\n  c1: vec4f,       // rvb principal, matière\n  c2: vec4f,       // rvb accent, graine\n  optique: vec4f,  // rugosité, métallique, relief, intensité\n  lumiere: vec4f,  // direction, ambiante\n  mode: vec4f,     // tuile (0 ou 1), px de la texture par cellule de motif\n};\n\n@group(0) @binding(0) var<uniform> u: Params;\n\nstruct Sortie {\n  @builtin(position) pos: vec4f,\n  @location(0) uv: vec2f,\n};\n\n@vertex fn vs(@builtin(vertex_index) i: u32) -> Sortie {\n  let uv = vec2f(f32((i << 1u) & 2u), f32(i & 2u));\n  return Sortie(vec4f(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), uv);\n}\n\n// Hachage entier (pcg2d) : le même grain partout, sans perte de précision loin du centre ni pour une grande graine.\nfn hasard(cellule: vec2f, sel: u32) -> f32 {\n  var q = bitcast<vec2u>(vec2i(cellule)) + vec2u(u32(u.c2.w) + sel, sel * 7919u);\n  q = q * 1664525u + 1013904223u;\n  q.x += q.y * 1664525u;\n  q.y += q.x * 1664525u;\n  q = q ^ (q >> vec2u(16u));\n  q.x += q.y * 1664525u;\n  q.y += q.x * 1664525u;\n  q = q ^ (q >> vec2u(16u));\n  return f32(q.x >> 8u) / 16777216.0;\n}\n\n// En tuile, le réseau boucle après une cellule de motif : « periode » est son nombre de mailles.\nfn boucler(maille: vec2f, periode: vec2f) -> vec2f {\n  if (u.mode.x < 0.5) { return maille; }\n  return maille - floor(maille / periode) * periode;\n}\n\nfn bruit(p: vec2f, frequence: vec2f, sel: u32) -> f32 {\n  let q = p * frequence;\n  let i = floor(q);\n  let f = q - i;\n  let s = f * f * (3.0 - 2.0 * f);\n  let a = hasard(boucler(i, frequence), sel);\n  let b = hasard(boucler(i + vec2f(1.0, 0.0), frequence), sel);\n  let c = hasard(boucler(i + vec2f(0.0, 1.0), frequence), sel);\n  let d = hasard(boucler(i + vec2f(1.0, 1.0), frequence), sel);\n  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);\n}\n\nfn fbm(p: vec2f, frequence: vec2f, sel: u32) -> f32 {\n  var v = 0.0;\n  var a = 0.5;\n  var f = frequence;\n  for (var i = 0u; i < 4u; i++) {\n    v += a * bruit(p, f, sel + i);\n    f *= 2.0;\n    a *= 0.5;\n  }\n  return v / 0.9375;\n}\n\n// Distances au premier et au deuxième germe le plus proche.\nfn cellules(p: vec2f, frequence: f32, sel: u32) -> vec2f {\n  let q = p * frequence;\n  let n = floor(q);\n  let f = q - n;\n  var d = vec2f(8.0);\n  for (var y = -1; y <= 1; y++) {\n    for (var x = -1; x <= 1; x++) {\n      let g = vec2f(f32(x), f32(y));\n      let m = boucler(n + g, vec2f(frequence));\n      let e = length(g + vec2f(hasard(m, sel), hasard(m, sel + 1u)) - f);\n      if (e < d.x) { d = vec2f(e, d.x); } else if (e < d.y) { d.y = e; }\n    }\n  }\n  return d;\n}\n\n// Hauteur et teinte (0 : accent, 1 : couleur) d'un point de la surface.\nfn surface(p: vec2f, genre: u32) -> vec2f {\n  if (genre == 0u) {\n    // Papier : un grain fin, des nuages de pâte et quelques fibres.\n    let nuage = fbm(p, vec2f(5.0), 1u);\n    let grain = fbm(p, vec2f(90.0), 11u);\n    let fibre = smoothstep(0.72, 0.95, bruit(p, vec2f(26.0, 150.0), 21u));\n    return vec2f(grain * 0.7 + nuage * 0.3, clamp(0.45 + nuage * 0.55 + grain * 0.2 - fibre * 0.3, 0.0, 1.0));\n  }\n  if (genre == 1u) {\n    // Béton : des taches larges, un grain minéral et des bulles éparses.\n    let tache = fbm(p, vec2f(3.0), 1u);\n    let grain = fbm(p, vec2f(70.0), 11u);\n    let bulle = 1.0 - smoothstep(0.05, 0.17, cellules(p, 11.0, 31u).x);\n    return vec2f(tache * 0.25 + grain * 0.35 - bulle * 0.9, clamp(tache * 0.9 + grain * 0.3 - bulle * 0.6, 0.0, 1.0));\n  }\n  if (genre == 2u) {\n    // Marbre poli : des veines minces, presque sans relief.\n    let trouble = fbm(p, vec2f(3.0), 1u);\n    let grande = abs(sin((p.x * 2.0 + p.y + trouble * 3.2) * 3.14159265));\n    let fine = abs(sin((p.x * 3.0 - p.y * 4.0 + fbm(p, vec2f(6.0), 11u) * 3.0) * 3.14159265));\n    let veine = (1.0 - smoothstep(0.0, 0.32, grande)) * (0.35 + 0.65 * trouble) + (1.0 - smoothstep(0.0, 0.1, fine)) * 0.35;\n    return vec2f(-veine * 0.1, clamp(0.72 + trouble * 0.4 - veine, 0.0, 1.0));\n  }\n  if (genre == 3u) {\n    // Chêne : des cernes serrés qui ondulent, et des pores dans le fil.\n    let cerne = fract(p.x * 9.0 + fbm(p, vec2f(3.0, 1.0), 1u) * 3.0);\n    let bois = smoothstep(0.0, 0.75, cerne) * (1.0 - smoothstep(0.88, 1.0, cerne));\n    let pore = smoothstep(0.6, 0.95, bruit(p, vec2f(210.0, 9.0), 11u));\n    let fil = bruit(p, vec2f(120.0, 3.0), 21u);\n    return vec2f(bois * 0.2 + fil * 0.25 - pore * 0.55, clamp(0.25 + bois * 0.55 + fil * 0.25 - pore * 0.45, 0.0, 1.0));\n  }\n  if (genre == 4u) {\n    // Lin : une toile, un fil dessus, un fil dessous, d'épaisseur irrégulière.\n    let q = p * 72.0;\n    let c = vec2i(floor(q));\n    let f = fract(q);\n    let dessus = ((c.x + c.y) & 1) == 0;\n    let epaisseur = select(bruit(p, vec2f(6.0, 72.0), 1u), bruit(p, vec2f(72.0, 6.0), 11u), dessus);\n    let travers = select(f.y, f.x, dessus);\n    let long = select(f.x, f.y, dessus);\n    let fil = sin(travers * 3.14159265) * (0.72 + 0.28 * sin(long * 3.14159265)) * (0.6 + 0.4 * epaisseur);\n    return vec2f(fil, clamp(fil * 0.75 + epaisseur * 0.4, 0.0, 1.0));\n  }\n  if (genre == 5u) {\n    // Cuir : des grains bombés séparés par des plis.\n    let d = cellules(p, 34.0, 1u);\n    let grain = smoothstep(0.0, 0.42, d.y - d.x);\n    let pli = fbm(p, vec2f(8.0), 11u);\n    return vec2f(grain * (0.75 + pli * 0.5), clamp(grain * 0.75 + pli * 0.35, 0.0, 1.0));\n  }\n  if (genre == 6u) {\n    // Métal brossé : des stries longues, de plusieurs finesses.\n    let strie = bruit(p, vec2f(5.0, 380.0), 1u) * 0.6 + bruit(p, vec2f(3.0, 130.0), 11u) * 0.4;\n    return vec2f(strie * 0.5, clamp(0.35 + strie * 0.6, 0.0, 1.0));\n  }\n  // Carbone : un sergé 2 × 2, chaque mèche passe sur deux autres.\n  let q = p * 44.0;\n  let c = vec2i(floor(q));\n  let f = fract(q);\n  let dessus = ((c.x + c.y) & 3) < 2;\n  let travers = select(f.y, f.x, dessus);\n  let meche = sin(travers * 3.14159265);\n  let brin = bruit(p, select(vec2f(44.0, 440.0), vec2f(440.0, 44.0), dessus), 1u);\n  return vec2f(meche * 0.8 + brin * 0.12, clamp(select(0.25, 0.75, dessus) * meche + brin * 0.25, 0.0, 1.0));\n}\n\n@fragment fn fs(v: Sortie) -> @location(0) vec4f {\n  let ca = cos(u.taille.w);\n  let sa = sin(u.taille.w);\n  let tuile = u.mode.x > 0.5;\n  // Une cellule entière en tuile ; sinon le motif part du centre, à l'échelle du pixel CSS.\n  let centre = select((v.uv - 0.5) * u.taille.xy / u.mode.y * u.taille.z, v.uv, tuile);\n  let p = vec2f(centre.x * ca - centre.y * sa, centre.x * sa + centre.y * ca);\n  let genre = u32(u.c1.w + 0.5);\n\n  // Pente sur un pixel CSS environ.\n  let eps = select(u.taille.z, 1.0, tuile) / 420.0;\n  let s0 = surface(p, genre);\n  let pente = vec2f(s0.x - surface(p + vec2f(eps, 0.0), genre).x, s0.x - surface(p + vec2f(0.0, eps), genre).x);\n  // La pente revient dans le repère de l'écran : la lumière ne tourne pas avec la matière.\n  let penteEcran = vec2f(pente.x * ca + pente.y * sa, pente.y * ca - pente.x * sa);\n  let normale = normalize(vec3f(penteEcran * u.optique.z * 3.0, 1.0));\n\n  let versLumiere = normalize(u.lumiere.xyz);\n  let diffus = max(dot(normale, versLumiere), 0.0);\n  let demi = normalize(versLumiere + vec3f(0.0, 0.0, 1.0));\n  let lisse = 1.0 - u.optique.x;\n  let brillance = mix(6.0, 90.0, lisse * lisse);\n  let reflet = pow(max(dot(normale, demi), 0.0), brillance) * mix(0.3 * lisse * lisse, 0.42, u.optique.y);\n\n  // À plat, la surface garde la couleur choisie : l'exposition ne dépasse pas 1.\n  let plat = max(1.0, u.lumiere.w + versLumiere.z * u.optique.w);\n  let albedo = mix(u.c2.rgb, u.c1.rgb, s0.y);\n  let couleur = albedo * (u.lumiere.w + diffus * u.optique.w) / plat + mix(vec3f(1.0), albedo, u.optique.y) * reflet * u.optique.w;\n  return vec4f(clamp(couleur, vec3f(0.0), vec3f(1.0)), 1.0);\n}\n", g = /* @__PURE__ */ new WeakMap();
function _(e, t) {
	let n = g.get(e);
	n || g.set(e, n = /* @__PURE__ */ new Map());
	let r = n.get(t);
	if (!r) {
		let i = e.createShaderModule({
			label: "texture-surface",
			code: h
		});
		r = e.createRenderPipelineAsync({
			label: "texture-surface",
			layout: "auto",
			vertex: {
				module: i,
				entryPoint: "vs"
			},
			fragment: {
				module: i,
				entryPoint: "fs",
				targets: [{ format: t }]
			},
			primitive: { topology: "triangle-list" }
		}), n.set(t, r);
	}
	return r;
}
function v(e, t) {
	let n = e.createBuffer({
		label: "texture-params",
		size: 96,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	});
	return {
		tampon: n,
		liaison: e.createBindGroup({
			layout: t.getBindGroupLayout(0),
			entries: [{
				binding: 0,
				resource: { buffer: n }
			}]
		})
	};
}
function y(e, t, n, r) {
	let i = e.beginRenderPass({
		label: "texture-surface",
		colorAttachments: [{
			view: r,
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
	i.setPipeline(t), i.setBindGroup(0, n), i.draw(3), i.end();
}
async function b(e, n = 1024) {
	let r = Math.max(64, Math.min(2048, Math.round(n / 64) * 64)), i = await t(), a = await _(i, "rgba8unorm"), { tampon: o, liaison: s } = v(i, a), c = i.createTexture({
		label: "texture-tuile",
		size: [r, r],
		format: "rgba8unorm",
		usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
	}), l = i.createBuffer({
		label: "texture-lecture",
		size: r * r * 4,
		usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
	});
	try {
		i.queue.writeBuffer(o, 0, p(e, {
			largeur: r,
			hauteur: r,
			tuile: !0
		}));
		let t = i.createCommandEncoder();
		y(t, a, s, c.createView()), t.copyTextureToBuffer({ texture: c }, {
			buffer: l,
			bytesPerRow: r * 4
		}, [r, r]), i.queue.submit([t.finish()]), await l.mapAsync(GPUMapMode.READ);
		let n = new ImageData(new Uint8ClampedArray(l.getMappedRange().slice(0)), r, r), u = document.createElement("canvas");
		return u.width = u.height = r, u.getContext("2d").putImageData(n, 0, 0), await new Promise((e, t) => u.toBlob((n) => n ? e(n) : t(/* @__PURE__ */ Error("encodage PNG impossible")), "image/png"));
	} finally {
		o.destroy(), c.destroy(), l.destroy();
	}
}
var x = "[data-texture]", S = [
	"data-texture",
	"data-texture-couleur",
	"data-texture-accent",
	"data-texture-echelle",
	"data-texture-rugosite",
	"data-texture-relief",
	"data-texture-rotation",
	"data-texture-graine",
	"data-texture-lumiere"
], C = /* @__PURE__ */ new Map(), w = /* @__PURE__ */ new Map(), T, E, D, O = 0, k = [.5, .5];
function A() {
	!O && D && (O = requestAnimationFrame(j));
}
function j() {
	if (O = 0, !D) return;
	let { device: e, pipeline: t, format: n } = D, r = e.createCommandEncoder(), i = !1;
	for (let a of w.values()) {
		if (!a.visible || !a.sale) continue;
		let o = a.canvas.clientWidth, s = a.canvas.clientHeight;
		if (o < 1 || s < 1) continue;
		let { largeur: c, hauteur: l, densite: u } = m(o, s, devicePixelRatio || 1, e.limits.maxTextureDimension2D);
		if (a.canvas.width !== c && (a.canvas.width = c), a.canvas.height !== l && (a.canvas.height = l), !a.gpu) {
			let r = a.canvas.getContext("webgpu");
			if (!r) continue;
			r.configure({
				device: e,
				format: n,
				alphaMode: "opaque"
			}), a.gpu = {
				ctx: r,
				...v(e, t)
			};
		}
		e.queue.writeBuffer(a.gpu.tampon, 0, p(a.reglages, {
			largeur: c,
			hauteur: l,
			densite: u,
			pointeur: k
		})), y(r, t, a.gpu.liaison, a.gpu.ctx.getCurrentTexture().createView()), a.canvas.style.visibility = "", a.sale = !1, i = !0;
	}
	i && e.queue.submit([r.finish()]);
}
function M(e) {
	if (w.has(e) || !E) return;
	let t = document.createElement("canvas");
	t.setAttribute("aria-hidden", "true"), t.dataset.textureCanvas = "", t.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;border-radius:inherit;visibility:hidden";
	let { backgroundImage: n, position: r, isolation: i } = e.style, a = {
		el: e,
		canvas: t,
		avant: {
			backgroundImage: n,
			position: r,
			isolation: i
		},
		reglages: l((t) => e.getAttribute(t)),
		visible: !1,
		sale: !0
	};
	w.set(e, a), e.style.backgroundImage = u(a.reglages), getComputedStyle(e).position === "static" && (e.style.position = "relative"), e.style.isolation = "isolate", e.prepend(t), E.io.observe(e), E.ro.observe(e);
}
function N(e) {
	let t = w.get(e);
	t && (w.delete(e), E?.io.unobserve(e), E?.ro.unobserve(e), t.gpu?.tampon.destroy(), t.canvas.remove(), Object.assign(e.style, t.avant));
}
function P() {
	let e = /* @__PURE__ */ new Set();
	for (let t of C.values()) {
		t instanceof HTMLElement && t.matches(x) && t.isConnected && e.add(t);
		for (let n of t.querySelectorAll(x)) e.add(n);
	}
	for (let t of [...w.keys()]) e.has(t) || N(t);
	for (let t of e) M(t);
}
async function F() {
	if (navigator.gpu) try {
		let e = await t(), n = navigator.gpu.getPreferredCanvasFormat(), r = await _(e, n);
		if (!T) return;
		D = {
			device: e,
			pipeline: r,
			format: n
		};
		for (let e of w.values()) e.sale = !0;
		A();
	} catch (e) {
		console.warn("[presse] texture : rendu WebGPU indisponible, le dégradé CSS reste en place.", e);
	}
}
function I() {
	E?.mo.disconnect();
	for (let e of C.values()) E?.mo.observe(e, {
		subtree: !0,
		childList: !0,
		attributes: !0,
		attributeFilter: S
	});
}
function L(t = document) {
	let n = Symbol("texture");
	return C.set(n, t), T || function() {
		let t = matchMedia("(prefers-reduced-motion: reduce)"), n = (e) => {
			let t = w.get(e);
			t && (t.sale = !0);
		}, r = new IntersectionObserver((e) => {
			for (let t of e) {
				let e = w.get(t.target);
				e && (e.visible = t.isIntersecting);
			}
			A();
		}, { rootMargin: "80px" }), i = new ResizeObserver((e) => {
			for (let t of e) n(t.target);
			A();
		}), a = new MutationObserver((e) => {
			let t = !1;
			for (let n of e) {
				let e = n.type === "attributes" ? w.get(n.target) : void 0;
				e && e.el.matches(x) ? (e.reglages = l((t) => e.el.getAttribute(t)), e.el.style.backgroundImage = u(e.reglages), e.sale = !0) : (n.type === "attributes" || [...n.addedNodes, ...n.removedNodes].some((e) => e.nodeType === 1)) && (t = !0);
			}
			t && P(), A();
		});
		E = {
			io: r,
			ro: i,
			mo: a
		};
		let o = (e) => {
			if (!t.matches) {
				k = [e.clientX / Math.max(1, innerWidth), e.clientY / Math.max(1, innerHeight)];
				for (let e of w.values()) e.sale = !0;
				A();
			}
		};
		addEventListener("pointermove", o, { passive: !0 });
		let s = e(() => {
			D = void 0;
			for (let e of w.values()) e.gpu = void 0, e.canvas.style.visibility = "hidden";
			F();
		});
		T = () => {
			T = void 0, r.disconnect(), i.disconnect(), a.disconnect(), removeEventListener("pointermove", o), s(), cancelAnimationFrame(O), O = 0, E = D = void 0;
		}, F();
	}(), I(), P(), A(), () => {
		C.delete(n) && (P(), C.size ? I() : T?.());
	};
}
export { f as FLOTTANTS_UNIFORMES, i as PRESETS_TEXTURE, h as TEXTURE_WGSL, d as UNITE_PX, p as empaqueterUniformesTexture, b as exporterTuileTexture, u as fondRepliTexture, c as hexVersRgb, L as initTexture, l as lireReglagesTexture, o as lumiereTextureDe, a as presetTextureDe, m as tailleRendu };
