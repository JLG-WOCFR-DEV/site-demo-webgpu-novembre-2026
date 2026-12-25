import { r as e, t } from "./device-DzGqF95s.js";
import { n, t as r } from "./decoder-BROE5j8B.js";
import { r as i, t as a } from "./rythme-DczKDj2j.js";
import { n as o } from "./motion-scale-CiVTIQ_0.js";
import { a as s } from "./gesture-rqiOcv5R.js";
import { LECTURE as c, TAN as l, anneeA as u, borner as d, contenir as f, entre as p, lireAnnee as m, lireReglages as h, poseDuTemps as g, posesVisibles as ee, presence as _, profondeurDe as v, projeter as te, reperes as ne, stationProche as y, stations as re } from "./espace-DxjR2zp1.js";
// src/gpu/photos.ts
var b = [
	768,
	512,
	4
];
async function x(e, t, n, r, i, a) {
	let o = await fetch(n);
	if (!o.ok) return !1;
	let s = await createImageBitmap(await o.blob()), c = t();
	for (let t = 0, n = 0; c && t < a; n += r >> t++) e.queue.copyExternalImageToTexture({
		source: s,
		origin: [n, 0]
	}, {
		texture: c.tableau,
		mipLevel: t,
		origin: [
			0,
			0,
			c.couche
		]
	}, [r >> t, i >> t]);
	return s.close(), !0;
}
async function S(e, t, i, a, o, s) {
	i.loading === "lazy" && (i.loading = "eager"), await i.decode().catch(() => void 0);
	let c = n(i), l = Array.from({ length: s }, (e, t) => r(i, {
		resizeWidth: a >> t,
		resizeHeight: o >> t,
		resizeQuality: "high"
	}, c)), u = () => l.forEach((e) => void e.then((e) => e.close(), () => void 0));
	for (let n = 0; n < s; n++) {
		let r = a >> n, i = o >> n, s = await l[n], c = t();
		if (c && e.queue.copyExternalImageToTexture({ source: s }, {
			texture: c.tableau,
			mipLevel: n,
			origin: [
				0,
				0,
				c.couche
			]
		}, [r, i]), s.close(), !c) return u();
	}
}
var C = /* @__PURE__ */ new WeakMap();
async function ie(e, t, n = 768, r = 512, i = 4) {
	let a = C.get(e) ?? /* @__PURE__ */ new Map();
	C.set(e, a);
	let o = `${n}x${r}x${i}`, s = a.get(o) ?? (
	// src/gpu/planche.ts
	function(e) {
		let t = /* @__PURE__ */ new Set();
		return {
			tenir: async function(n) {
				let r = function(n) {
					for (let r of t) {
						let t = 0;
						for (let e of n) r.entrees.has(e) || t++;
						if (r.entrees.size + t <= e.max) return r;
					}
					let r = Math.max(1, n.size), i = {
						tableau: e.creer(r),
						capacite: r,
						entrees: /* @__PURE__ */ new Map(),
						libres: Array.from({ length: r }, (e, t) => r - 1 - t)
					};
					return t.add(i), i;
				}(new Set(n.map(e.cle))), i = /* @__PURE__ */ new Set(), a = [], o = !1, s = () => {
					if (!o) {
						o = !0;
						for (let e of i) {
							let t = r.entrees.get(e);
							--t.usages || (r.entrees.delete(e), r.libres.push(t.couche));
						}
						r.libres.sort((e, t) => t - e), !r.entrees.size && t.delete(r) && e.detruire(r.tableau);
					}
				}, c = async (t, n = 0) => {
					if (o) return;
					let s = [...new Set(t.map(e.cle))].filter((e) => !r.entrees.has(e)).length;
					if (r.entrees.size + s > e.max) throw Error(`${r.entrees.size + s} photos pour ${e.max} couches`);
					(function(t, n, r) {
						if (n <= t.libres.length) return;
						let i = Math.min(e.max, t.capacite + n - t.libres.length + r);
						t.tableau = e.agrandir(t.tableau, i);
						for (let e = i - 1; e >= t.capacite; e--) t.libres.unshift(e);
						t.libres.sort((e, t) => t - e), t.capacite = i;
					})(r, s, n);
					let c = [];
					for (let n of t) {
						let t = e.cle(n), o = r.entrees.get(t);
						if (!o) {
							let i = {
								couche: r.libres.pop(),
								usages: 0,
								prete: Promise.resolve()
							};
							r.entrees.set(t, o = i), i.prete = e.charger(n, () => r.entrees.get(t) === i ? {
								tableau: r.tableau,
								couche: i.couche
							} : null);
						}
						i.has(t) || (i.add(t), o.usages++), a.push(o.couche), c.push(o.prete);
					}
					await Promise.all(c);
				};
				try {
					await c(n);
				} catch (e) {
					throw s(), e;
				}
				return {
					tableau: () => r.tableau,
					couches: a,
					ajouter: c,
					rendre: s
				};
			},
			get couches() {
				return [...t].reduce((e, t) => e + t.capacite, 0);
			}
		};
	})(function(e, t, n, r) {
		let i = (e) => t === b[0] && n === b[1] && r <= b[2] ? e.dataset.glMips : void 0, a = (i) => e.createTexture({
			label: "planche-photos",
			size: [
				t,
				n,
				i
			],
			mipLevelCount: r,
			format: "rgba8unorm",
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT
		});
		return {
			max: e.limits.maxTextureArrayLayers,
			cle: (e) => new URL(i(e) ?? e.src, location.href).href,
			creer: a,
			agrandir(i, o) {
				let s = a(o), c = e.createCommandEncoder();
				for (let e = 0; e < r; e++) c.copyTextureToTexture({
					texture: i,
					mipLevel: e
				}, {
					texture: s,
					mipLevel: e
				}, [
					t >> e,
					n >> e,
					i.depthOrArrayLayers
				]);
				return e.queue.submit([c.finish()]), i.destroy(), s;
			},
			detruire: (e) => e.destroy(),
			async charger(a, o) {
				let s = i(a);
				s && await x(e, o, s, t, n, r).catch(() => !1) || await S(e, o, a, t, n, r);
			}
		};
	}(e, n, r, i));
	a.set(o, s);
	let c = await s.tenir(t);
	return {
		width: n,
		mips: i,
		couches: c.couches,
		ajouter: c.ajouter,
		rendre: c.rendre,
		lier(e) {
			let t = null, n;
			return () => (t !== c.tableau() && (n = e((t = c.tableau()).createView({ dimension: "2d-array" }))), n);
		}
	};
}
// src/gpu/sommeil.ts
var ae = [
	"pointerdown",
	"pointermove",
	"pointerup",
	"pointercancel",
	"click",
	"input",
	"change",
	"wheel",
	"keydown",
	"keyup",
	"resize",
	"scroll",
	"popstate",
	"hashchange",
	"dragover",
	"drop",
	"focusin"
], oe = 30, se = 3e3;
function ce(e, t) {
	for (let n = 0; n < t.length; n++) e = Math.imul(e ^ (Math.round(t[n] * 256) | 0), 16777619);
	return e >>> 0;
}
// src/matieres/espace.ts
var le = 420, ue = 8, de = 512, et = 7, tt = 4, nt = 480, rt = "\nstruct Photo {\n  cadre: vec4f,   // coin haut gauche, largeur, hauteur (px)\n  aspect: vec4f,  // couche, opacité, flou (niveaux), liseré (px)\n};\n@group(0) @binding(0) var<uniform> taille: vec4f;\n@group(0) @binding(1) var<storage, read> photos: array<Photo>;\n@group(0) @binding(2) var lisse: sampler;\n@group(0) @binding(3) var planche: texture_2d_array<f32>;\n\nstruct Sortie {\n  @builtin(position) position: vec4f,\n  @location(0) uv: vec2f,\n  @location(1) px: vec2f,\n  @location(2) @interpolate(flat) rang: u32,\n};\n\n@vertex fn sommet(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Sortie {\n  let p = photos[i];\n  let coin = vec2f(f32(v & 1u), f32(v >> 1u));\n  // Un pixel et demi de marge : le bord est lissé au fragment.\n  let marge = 1.5 + p.aspect.w;\n  let px = coin * (p.cadre.zw + 2.0 * marge) - marge;\n  let ecran = (p.cadre.xy + px) / taille.xy;\n  var s: Sortie;\n  s.position = vec4f(ecran.x * 2.0 - 1.0, 1.0 - ecran.y * 2.0, 0.0, 1.0);\n  s.uv = px / p.cadre.zw;\n  s.px = px;\n  s.rang = i;\n  return s;\n}\n\nfn couvre(px: vec2f, l: vec2f, marge: f32) -> f32 {\n  let d = min(px + marge, l + marge - px);\n  return clamp(d.x + 0.5, 0.0, 1.0) * clamp(d.y + 0.5, 0.0, 1.0);\n}\n\n@fragment fn couleur(s: Sortie) -> @location(0) vec4f {\n  let p = photos[s.rang];\n  let c = textureSampleBias(planche, lisse, clamp(s.uv, vec2f(0.0), vec2f(1.0)), i32(p.aspect.x), p.aspect.z).rgb;\n  let image = couvre(s.px, p.cadre.zw, 0.0);\n  let tout = couvre(s.px, p.cadre.zw, p.aspect.w);\n  let a = tout * p.aspect.y;\n  return vec4f(mix(vec3f(0.0), c, image) * a, a);\n}\n", it = {
	avant: "<path d=\"M15 5l-7 7 7 7\"/>",
	apres: "<path d=\"M9 5l7 7-7 7\"/>",
	fermer: "<path d=\"M6 6l12 12M18 6L6 18\"/>"
}, at = (e, t) => `<button type="button" aria-label="${e}" title="${e}"><svg viewBox="0 0 24 24" aria-hidden="true">${t}</svg></button>`, ot = (t, n, r, i) => e(() => st(t, n), r, i);
async function st(x, e) {
	let S = [...e.children].flatMap((e) => {
		let t = e.querySelector("img");
		if (!t) return [];
		let n = e.querySelector("figcaption"), r = Number(t.getAttribute("width")) || t.naturalWidth || 1, i = Number(t.getAttribute("height")) || t.naturalHeight || 1, a = m(e.dataset.espaceAnnee) ?? m(e.querySelector("time")?.getAttribute("datetime"));
		return [{
			img: t,
			legende: n,
			titre: n?.querySelector("h2, h3, h4, strong")?.textContent?.trim() || t.alt,
			ratio: r / i,
			annee: a
		}];
	}), C = await t(), n = navigator.gpu.getPreferredCanvasFormat(), r = C.createShaderModule({
		label: "espace",
		code: rt
	}), b = {
		srcFactor: "one",
		dstFactor: "one-minus-src-alpha"
	}, ot = await C.createRenderPipelineAsync({
		label: "espace",
		layout: "auto",
		vertex: {
			module: r,
			entryPoint: "sommet"
		},
		fragment: {
			module: r,
			entryPoint: "couleur",
			targets: [{
				format: n,
				blend: {
					color: b,
					alpha: b
				}
			}]
		},
		primitive: { topology: "triangle-strip" }
	}), st = await ie(C, S.slice(0, 1).map((e) => e.img), de, de, et), ct = new AbortController(), { signal: w } = ct, lt = new Float32Array(S.length), ut = S.map((e, t) => t === 0);
	S.slice(1).forEach((e, t) => {
		st.ajouter([e.img], Math.max(0, S.length - 2)).then(() => {
			ut[t + 1] = !0, $.wake();
		}, (e) => console.warn("[presse] espace : photo absente", e));
	});
	let dt = new Float32Array(le * ue), en = C.createBuffer({
		label: "espace-photos",
		size: dt.byteLength,
		usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
	}), tn = C.createBuffer({
		label: "espace-taille",
		size: 16,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	}), nn = C.createSampler({
		magFilter: "linear",
		minFilter: "linear",
		mipmapFilter: "linear"
	}), rn = st.lier((e) => C.createBindGroup({
		layout: ot.getBindGroupLayout(0),
		entries: [
			{
				binding: 0,
				resource: { buffer: tn }
			},
			{
				binding: 1,
				resource: { buffer: en }
			},
			{
				binding: 2,
				resource: nn
			},
			{
				binding: 3,
				resource: e
			}
		]
	})), T = document.createElement("canvas");
	T.className = "espace-toile", T.setAttribute("aria-hidden", "true");
	let an = T.getContext("webgpu");
	an.configure({
		device: C,
		format: n,
		alphaMode: "premultiplied"
	});
	let E = matchMedia("(prefers-reduced-motion: reduce)"), D = h(x.dataset), O = {
		x: 0,
		y: 0,
		z: 0
	}, k = {
		x: 0,
		y: 0,
		z: 0
	}, A = .14, j = {
		x: 0,
		y: 0,
		vx: 0,
		vy: 0
	}, M = 1, N = 1, P = 1, on = !0, sn = 0, F = [], I = 0, L = [], R = -1, cn = null, z = [], ln = (e) => {
		for (let t = z.length - 1; t >= 0; t--) if (e(z[t])) return z[t];
		return null;
	}, un = /* @__PURE__ */ new Set(), B = () => D.mode === "annees" && F.length > 0, dn = () => D.capture === "oui" || D.capture === "auto" && document.documentElement.scrollHeight <= innerHeight + 4, er = () => {
		B() && (k.z = d(k.z, F[0].z - c, F.at(-1).z - c));
	}, V = () => Object.assign(O, k), H = document.createElement("p");
	H.className = "espace-an", H.setAttribute("aria-hidden", "true");
	let U = document.createElement("div");
	U.className = "espace-temps";
	let W = document.createElement("input"), tr = NaN, nr = -1;
	function rr() {
		let e = F[0].annee, t = F.at(-1).annee, n = (n) => `left:${((n - e) / Math.max(1, t - e) * 100).toFixed(2)}%`;
		U.innerHTML = `<div aria-hidden="true">${F.map((e) => `<i style="${n(e.annee)}"></i>`).join("")}${ne(e, t, M < 600 ? 5 : 8).map((e) => `<small style="${n(e)}">${e}</small>`).join("")}<b><span></span></b></div>`, Object.assign(W, {
			type: "range",
			min: String(e),
			max: String(t),
			step: "1"
		}), W.setAttribute("aria-label", "Année"), U.append(W), tr = NaN, nr = -1;
	}
	let ir = () => {
		let e = O.z + c, t = u(e, F), n = y(e, F);
		if (t !== tr) {
			tr = t, H.textContent = String(t), U.querySelector("b span").textContent = String(t), W.value = String(t);
			let e = F[0].annee;
			U.style.setProperty("--espace-t", ((t - e) / Math.max(1, F.at(-1).annee - e)).toFixed(4));
		}
		if (n !== nr) {
			nr = n;
			let e = F[n];
			W.setAttribute("aria-valuetext", `${e.annee}, ${S[e.photo].titre}`), x.dispatchEvent(new CustomEvent("espace:change", {
				bubbles: !0,
				detail: {
					index: e.photo,
					annee: e.annee
				}
			}));
		}
	}, G = (e, t) => {
		k.z = F[d(e, 0, F.length - 1)].z - c, A = .3, t ? E.matches && function(e) {
			x.classList.add("espace-fondu"), e(), requestAnimationFrame(() => requestAnimationFrame(() => x.classList.remove("espace-fondu")));
		}(V) : V(), $.wake();
	};
	W.addEventListener("input", () => {
		k.z = v(Number(W.value), F) - c, A = .16, E.matches && V(), $.wake();
	}, { signal: w }), W.addEventListener("change", () => G(y(k.z + c, F), !0), { signal: w }), U.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal: w });
	let K = document.createElement("dialog");
	K.className = "espace-fiche", K.innerHTML = `<div class="espace-fiche-photo"></div><div class="espace-fiche-cote"><div class="espace-fiche-texte" tabindex="-1"></div><div class="espace-fiche-outils">${at("Photo précédente", it.avant)}${at("Photo suivante", it.apres)}${at("Fermer", it.fermer)}</div></div>`;
	let ar = K.querySelector(".espace-fiche-photo"), or = K.querySelector(".espace-fiche-texte"), [sr, cr, lr] = [...K.querySelectorAll("button")], q = null, ur = !1, dr = () => {
		if (R < 0 || !q) return;
		let e = ar.getBoundingClientRect(), t = x.getBoundingClientRect(), n = f(S[R].ratio, {
			x: 0,
			y: 0,
			l: e.width,
			h: e.height
		});
		Object.assign(q.style, {
			left: `${n.x}px`,
			top: `${n.y}px`,
			width: `${n.l}px`,
			height: `${n.h}px`
		}), cn = {
			...n,
			x: n.x + e.left - t.left,
			y: n.y + e.top - t.top
		};
	}, ei = () => {
		let e = L.find((e) => e.but === 1);
		ur && (!e || e.t === 1) && q?.classList.add("espace-la");
	};
	function ti(e, t, n) {
		let r = S[e];
		R = e;
		let i = n && !E.matches;
		K.classList.toggle("espace-anime", n);
		for (let e of L) e.but = 0;
		if (i || (L = []), t) {
			let e = L.find((e) => e.pose.photo === t.photo && e.pose.x === t.x && e.pose.z === t.z);
			e ? e.but = 1 : L.push({
				pose: t,
				t: +!i,
				but: 1
			});
		}
		let a = new Image();
		a.alt = r.img.alt, a.src = r.img.dataset.espaceGrand || r.img.currentSrc || r.img.src, ur = !1, q = a, ar.replaceChildren(a), a.decode().catch(() => void 0).then(() => {
			q === a && (ur = !0, ei());
		}), or.replaceChildren(...r.legende ? [...r.legende.cloneNode(!0).childNodes] : [document.createTextNode(r.img.alt)]);
		for (let e of or.querySelectorAll("[id]")) e.removeAttribute("id");
		if (or.scrollTop = 0, K.setAttribute("aria-label", r.titre), K.open || K.showModal(), or.focus({ preventScroll: !0 }), dr(), i || (I = 1), B()) {
			let t = F.findIndex((t) => t.photo === e);
			t >= 0 && G(t, i);
		} else x.dispatchEvent(new CustomEvent("espace:change", {
			bubbles: !0,
			detail: {
				index: e,
				annee: r.annee
			}
		}));
		$.wake();
	}
	let ni = (e) => {
		if (B()) {
			let t = F.findIndex((t) => t.photo === e);
			return t < 0 ? null : g(F[t], t, S[e].ratio, M / N);
		}
		return ln((t) => t.pose.photo === e && t.opacite > .2)?.pose ?? null;
	}, ri = (e, t) => {
		if (R < 0) return;
		let n = B() ? F.map((e) => e.photo) : S.map((e, t) => t), r = n[(n.indexOf(R) + e + n.length) % n.length];
		ti(r, ni(r), t);
	}, ii = !1, J = (e) => {
		if (!(R < 0)) {
			if (R = -1, q = null, e && !E.matches) for (let e of L) e.but = 0;
			else L = [], e || (I = 0);
			K.open && K.close(), ar.replaceChildren(), $.wake();
		}
	};
	sr.addEventListener("click", (e) => ri(-1, e.detail > 0), { signal: w }), cr.addEventListener("click", (e) => ri(1, e.detail > 0), { signal: w }), lr.addEventListener("click", (e) => J(e.detail > 0), { signal: w }), K.addEventListener("cancel", (e) => {
		e.preventDefault(), J(!ii);
	}, { signal: w }), K.addEventListener("close", () => {
		K.open || J(!1);
	}, { signal: w }), K.addEventListener("keydown", (e) => {
		ii = !0, (e.key === "ArrowRight" || e.key === "ArrowLeft") && (e.preventDefault(), ri(e.key === "ArrowRight" ? 1 : -1, !1));
	}, { signal: w });
	let Y = null;
	K.addEventListener("pointerdown", (e) => {
		ii = !1;
		let t = e.target;
		Y = !e.isPrimary || ai() || t.closest(".espace-fiche-cote") ? null : {
			x: e.clientX,
			y: e.clientY,
			hors: !t.closest("img")
		};
	}, { signal: w }), K.addEventListener("pointerup", (e) => {
		if (!Y) return;
		let t = e.clientX - Y.x, n = e.clientY - Y.y, { hors: r } = Y;
		Y = null, Math.abs(t) > 50 && Math.abs(t) > Math.abs(n) ? ri(t < 0 ? 1 : -1, !0) : r && Math.hypot(t, n) < 8 && J(!0);
	}, { signal: w });
	let ai = () => (visualViewport?.scale ?? 1) > 1.01;
	visualViewport?.addEventListener("resize", () => {
		for (let e of [x, K]) e.classList.toggle("espace-agrandie", ai());
	}, { signal: w });
	let oi = (e) => {
		let t = x.getBoundingClientRect();
		return {
			x: e.clientX - t.left,
			y: e.clientY - t.top
		};
	}, si = (e) => {
		let t = oi(e);
		return ln(({ cadre: e, opacite: n }) => n > .25 && t.x >= e.x && t.x <= e.x + e.l && t.y >= e.y && t.y <= e.y + e.h);
	}, X = () => tt * l * 2 / N, Z = /* @__PURE__ */ new Map(), ci = new s(), li = 0, ui = 0, di = () => {
		let e = [...Z.values()];
		return {
			x: e.reduce((e, t) => e + t.x, 0) / e.length,
			y: e.reduce((e, t) => e + t.y, 0) / e.length
		};
	}, ea = () => {
		let [e, t] = [...Z.values()];
		return e && t ? Math.hypot(e.x - t.x, e.y - t.y) : 0;
	};
	x.addEventListener("pointerdown", (e) => {
		e.button !== 0 || e.target.closest("a, button, input") || e.pointerType === "touch" && ai() || (Z.size || (li = 0), Z.set(e.pointerId, {
			x: e.clientX,
			y: e.clientY
		}), x.setPointerCapture(e.pointerId), ui = ea(), ci.reset(), ci.addEvent(e), Object.assign(k, O), x.classList.add("espace-glisse"));
	}, { signal: w }), x.addEventListener("pointermove", (e) => {
		if (e.pointerType === "mouse") {
			let t = oi(e);
			j.vx = t.x / M * 2 - 1, j.vy = t.y / N * 2 - 1, Z.size || x.classList.toggle("espace-vise", D.ouvre && !!si(e));
		}
		let t = Z.get(e.pointerId);
		if (!t) return;
		let n = di();
		t.x = e.clientX, t.y = e.clientY;
		let r = di(), i = r.x - n.x, a = r.y - n.y;
		if (li += Math.hypot(e.movementX, e.movementY), ci.addEvent(e), B()) k.z -= a * X() * 2.4, er();
		else {
			k.x -= i * X(), k.y -= a * X();
			let e = ea();
			e && ui && (k.z += Math.log(e / ui) * tt), ui = e;
		}
		V();
	}, { signal: w });
	let ta = (e) => {
		if (!Z.delete(e.pointerId) || (ui = ea(), Z.size) || (x.classList.remove("espace-glisse"), e.type === "pointercancel")) return;
		if (li < 6) {
			let t = D.ouvre ? si(e) : null;
			t && ti(t.pose.photo, t.pose, !0);
			return;
		}
		if (E.matches) return B() ? G(y(O.z + c, F), !0) : void 0;
		let [t, n] = ci.get(e.timeStamp);
		A = .06 + .5 * D.inertie, B() ? (k.z = O.z - n * X() * 2.4 * A, er(), G(y(k.z + c, F), !0)) : (k.x = O.x - t * X() * A, k.y = O.y - n * X() * A);
	};
	x.addEventListener("pointerup", ta, { signal: w }), x.addEventListener("pointercancel", ta, { signal: w }), x.addEventListener("pointerleave", () => x.classList.remove("espace-vise"), { signal: w });
	let Q, na = 0;
	x.addEventListener("wheel", (e) => {
		let t = e.ctrlKey || e.metaKey;
		if (!t && !dn() || D.capture === "non") return;
		e.preventDefault();
		let n = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? N : 1, r = (t ? -e.deltaY * 4 : e.deltaY) * n / 100;
		if (E.matches && B()) {
			if (na += r * D.vitesse, Math.abs(na) < .8) return;
			G(y(O.z + c, F) + Math.sign(na), !0), na = 0;
		} else k.z += d(r, -4, 4) * .95 * D.vitesse, !B() && Math.abs(e.deltaX) > Math.abs(e.deltaY) && (k.x += e.deltaX * n / 100), er(), A = .08 + .2 * D.inertie, E.matches && V(), clearTimeout(Q), Q = B() ? setTimeout(() => {
			Q = void 0, G(y(k.z + c, F), !0);
		}, 260) : void 0;
	}, {
		passive: !1,
		signal: w
	});
	let ra = {
		ArrowLeft: [
			-1,
			0,
			0
		],
		ArrowRight: [
			1,
			0,
			0
		],
		ArrowUp: [
			0,
			-1,
			0
		],
		ArrowDown: [
			0,
			1,
			0
		],
		PageUp: [
			0,
			0,
			1
		],
		PageDown: [
			0,
			0,
			-1
		],
		KeyA: [
			-1,
			0,
			0
		],
		KeyD: [
			1,
			0,
			0
		],
		KeyW: [
			0,
			0,
			1
		],
		KeyS: [
			0,
			0,
			-1
		],
		KeyQ: [
			0,
			-1,
			0
		],
		KeyE: [
			0,
			1,
			0
		]
	};
	x.addEventListener("keydown", (e) => {
		if (!(e.ctrlKey || e.metaKey || e.altKey || K.open) && (e.target === x || e.target === W)) {
			if (B()) {
				let t = {
					ArrowRight: 1,
					ArrowUp: 1,
					PageUp: 5,
					ArrowLeft: -1,
					ArrowDown: -1,
					PageDown: -5,
					Home: -1e4,
					End: 1e4
				}[e.key];
				if (t) {
					e.preventDefault(), clearTimeout(Q), Q = void 0, G(y(O.z + c, F) + t, !1);
					return;
				}
			} else if (ra[e.code]) {
				e.preventDefault(), un.add(e.code);
				return;
			}
			if (D.ouvre && (e.key === "Enter" || e.key === " ")) {
				e.preventDefault(), ii = !0;
				let t = ia();
				t && ti(t.pose.photo, t.pose, !1);
			}
		}
	}, { signal: w }), addEventListener("keyup", (e) => un.delete(e.code), { signal: w }), addEventListener("blur", () => un.clear(), { signal: w });
	let ia = () => {
		let e = null, t = 1e400;
		for (let n of z) {
			if (n.opacite < .6) continue;
			let r = Math.hypot(n.cadre.x + n.cadre.l / 2 - M / 2, n.cadre.y + n.cadre.h / 2 - N / 2) - n.cadre.h * .4;
			r < t && (t = r, e = n);
		}
		return e;
	}, aa = (e) => {
		let t = $.woke ? 1 / 60 : d((e - sn) / 1e3, 0, .05);
		if (sn = e, !on || !T.width) return;
		if (un.size && !K.open) {
			let e = 3.4 * D.vitesse * t;
			for (let t of un) {
				let n = ra[t];
				k.x += n[0] * e, k.y += n[1] * e, k.z += n[2] * e * 1.6;
			}
			V();
		}
		let n = 1 - Math.exp(-t / A);
		for (let e of [
			"x",
			"y",
			"z"
		]) O[e] += (k[e] - O[e]) * n, Math.abs(k[e] - O[e]) < 1e-4 && (O[e] = k[e]);
		let r = E.matches || K.open ? 0 : .14 * o(), i = 1 - Math.exp(-t / .25);
		j.x += (j.vx * r - j.x) * i, j.y += (j.vy * r - j.y) * i, I += (+(R >= 0) - I) * (1 - Math.exp(-t / .11)), Math.abs(I - +(R >= 0)) < .004 && (I = +(R >= 0));
		for (let e of L) e.t = d(e.t + (e.but ? 1 : -1.25) * t * 1e3 / nt);
		L = L.filter((e) => e.but || e.t > 0), ei();
		for (let e = 0; e < S.length; e++) ut[e] && (lt[e] = Math.min(1, lt[e] + t / .5));
		let a = {
			x: O.x + j.x,
			y: O.y + j.y,
			z: O.z
		}, s = M / N, c = B() ? F.flatMap((e, t) => e.z > a.z && e.z < a.z + D.profondeur ? [g(e, t, S[e.photo].ratio, s)] : []).reverse() : ee(a, s, S.length, D, 404);
		B() && ir();
		let l = (e) => L.some((t) => t.pose.photo === e.photo && t.pose.x === e.x && t.pose.y === e.y && t.pose.z === e.z);
		z = [];
		let u = 0, f = (e, t, n, r, i = 0) => {
			u !== le && dt.set([
				e.x * P,
				e.y * P,
				e.l * P,
				e.h * P,
				st.couches[t] ?? 0,
				n,
				r,
				i * P
			], u++ * ue);
		};
		for (let e of c) {
			let t = te(e, S[e.photo].ratio, a, M, N);
			if (t.x > M || t.y > N || t.x + t.l < 0 || t.y + t.h < 0) continue;
			let n = _(e.z - a.z, D.profondeur) * lt[e.photo];
			z.push({
				pose: e,
				cadre: t,
				opacite: n
			});
		}
		let m = D.ouvre && !K.open && x.matches(":focus-visible") ? ia() : null;
		for (let e of z) e.opacite < .004 || l(e.pose) || f(e.cadre, e.pose.photo, e.opacite * (1 - .94 * I), I * 3, e === m ? 3 : 0);
		for (let e of L) {
			let t = te(e.pose, S[e.pose.photo].ratio, a, M, N), n = e.pose.z - a.z, r = 1 - (1 - e.t) ** 3, i = n > .4, o = lt[e.pose.photo] * (i ? _(n, D.profondeur) * (1 - r) + r : r);
			cn && f(i ? p(t, cn, r) : cn, e.pose.photo, o, 0);
		}
		if ($.idem(dt.subarray(0, u * ue), [
			T.width,
			T.height,
			u
		])) return;
		C.queue.writeBuffer(tn, 0, new Float32Array([
			T.width,
			T.height,
			0,
			0
		])), u && C.queue.writeBuffer(en, 0, dt, 0, u * ue);
		let h = C.createCommandEncoder({ label: "espace" }), v = h.beginRenderPass({ colorAttachments: [{
			view: an.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		u && (v.setPipeline(ot), v.setBindGroup(0, rn()), v.draw(4, u)), v.end(), C.queue.submit([h.finish()]);
	}, oa = () => {
		let e = D.mode;
		D = h(x.dataset), F = D.mode === "annees" ? re(S.map((e) => e.annee)) : [], K.open && !D.ouvre && J(!1), B() ? (U.isConnected || (x.append(H, U), rr()), e === D.mode && T.isConnected || Object.assign(k, {
			x: 0,
			y: 0,
			z: F[0].z - c
		}), er()) : (H.remove(), U.remove()), e !== D.mode && V(), x.classList.toggle("espace-page", !dn()), $.wake();
	}, sa = new ResizeObserver(() => {
		let e = x.clientWidth, t = x.clientHeight;
		if (!e || !t) return;
		let n = M < 600;
		M = e, N = t, P = Math.min(devicePixelRatio || 1, 2), T.width = Math.min(C.limits.maxTextureDimension2D, Math.round(M * P)), T.height = Math.min(C.limits.maxTextureDimension2D, Math.round(N * P)), B() && n !== M < 600 && rr(), dr(), x.classList.toggle("espace-page", !dn()), $.invalidate();
	}), ca = new IntersectionObserver(([e]) => {
		on = !!e?.isIntersecting, $.wake();
	}), $ = function(e, t) {
		let n = 0, r = 0, o = -1, s = !0, c = !1, l = !1, u = !1, d = !1, f = 0, p = -1, m = !1, h = !1, g = (t) => {
			if (n = 0, !l && (c = !1, h && i(t), h = !1, e(t), d = !1, !l && (c || r++, !n))) {
				if (p >= 0) {
					let e = p;
					p = -1, f = setTimeout(() => {
						f = 0, l || n || (m ? h = !0 : d = !0, n = requestAnimationFrame(g));
					}, e);
				} else r < oe ? n = requestAnimationFrame(g) : u = !0;
			}
		}, ee = () => {
			u && (d = !0), u = !1, n = requestAnimationFrame(g);
		}, _ = () => {
			r = 0, p = -1, f && (clearTimeout(f), f = 0, m ? h = !0 : d = !0), !n && !l && ee();
		};
		for (let e of ae) addEventListener(e, _, {
			capture: !0,
			passive: !0
		});
		document.addEventListener("visibilitychange", _);
		let v = t ? new MutationObserver(_) : null;
		v?.observe(t, {
			attributes: !0,
			childList: !0,
			subtree: !0,
			characterData: !0
		});
		let te = setInterval(() => {
			document.hidden || n || f || l || (r = 29, ee());
		}, se);
		return n = requestAnimationFrame(g), {
			idem(e, t = []) {
				c = !0;
				let n = ce(ce(0x811c9dc5, e), t);
				return !s && n === o ? (r++, !0) : (s = !1, o = n, r = 0, !1);
			},
			invalidate() {
				s = !0, _();
			},
			wake: _,
			plusTard(e) {
				r = 0, p = Math.max(0, e), m = !1;
			},
			tenir(e) {
				r = 0;
				let t = a(e);
				t && (p = t, m = !0);
			},
			stop() {
				l = !0, cancelAnimationFrame(n), clearTimeout(f), n = 0, f = 0;
				for (let e of ae) removeEventListener(e, _, { capture: !0 });
				document.removeEventListener("visibilitychange", _), v?.disconnect(), clearInterval(te);
			},
			get asleep() {
				return !n && !f;
			},
			get woke() {
				return d;
			}
		};
	}(aa, x);
	return M = x.clientWidth || 1, N = x.clientHeight || 1, oa(), V(), x.prepend(T), document.body.append(K), x.classList.add("espace-pret"), sa.observe(x), ca.observe(x), {
		regler: oa,
		ouvrir(e) {
			D.ouvre && S[e] && ti(e, ni(e), !1);
		},
		fermer: () => J(!1),
		aller(e) {
			let t = F.findIndex((t) => t.photo === e);
			t >= 0 && G(t, !1);
		},
		etat: () => ({
			camera: { ...O },
			posee: Q === void 0 && O.x === k.x && O.y === k.y && O.z === k.z,
			vues: z.map((e) => ({
				photo: e.pose.photo,
				cadre: e.cadre,
				opacite: e.opacite
			}))
		}),
		stop() {
			ct.abort(), clearTimeout(Q), $.stop(), sa.disconnect(), ca.disconnect(), K.open && K.close();
			for (let e of [
				T,
				K,
				H,
				U
			]) e.remove();
			x.classList.remove("espace-pret", "espace-page", "espace-glisse", "espace-vise", "espace-fondu", "espace-agrandie"), st.rendre(), en.destroy(), tn.destroy();
		}
	};
}
export { ot as espace };
