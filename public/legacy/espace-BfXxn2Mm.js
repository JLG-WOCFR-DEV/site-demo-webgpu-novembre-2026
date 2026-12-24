import { r as e, t } from "./device-DYNslaKn.js";
import { n, t as r } from "./decoder-BROE5j8B.js";
import { r as i, t as a } from "./rythme-DczKDj2j.js";
import { n as o } from "./motion-scale-CiVTIQ_0.js";
import { a as s } from "./gesture-rqiOcv5R.js";
import { LECTURE as c, TAN as l, anneeA as u, borner as d, contenir as f, entre as p, lireAnnee as m, lireReglages as h, poseDuTemps as g, posesVisibles as ee, presence as _, profondeurDe as v, projeter as te, reperes as ne, stationProche as y, stations as re } from "./espace-vxjWqtgS.js";
// src/gpu/planche.ts
function ie(e) {
	let t = /* @__PURE__ */ new Set();
	function n(n) {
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
	}
	function r(t, n, r) {
		if (n <= t.libres.length) return;
		let i = Math.min(e.max, t.capacite + n - t.libres.length + r);
		t.tableau = e.agrandir(t.tableau, i);
		for (let e = i - 1; e >= t.capacite; e--) t.libres.unshift(e);
		t.libres.sort((e, t) => t - e), t.capacite = i;
	}
	return {
		tenir: async function(i) {
			let a = n(new Set(i.map(e.cle))), o = /* @__PURE__ */ new Set(), s = [], c = !1, l = () => {
				if (!c) {
					c = !0;
					for (let e of o) {
						let t = a.entrees.get(e);
						--t.usages || (a.entrees.delete(e), a.libres.push(t.couche));
					}
					a.libres.sort((e, t) => t - e), !a.entrees.size && t.delete(a) && e.detruire(a.tableau);
				}
			}, u = async (t, n = 0) => {
				if (c) return;
				let i = [...new Set(t.map(e.cle))].filter((e) => !a.entrees.has(e)).length;
				if (a.entrees.size + i > e.max) throw Error(`${a.entrees.size + i} photos pour ${e.max} couches`);
				r(a, i, n);
				let l = [];
				for (let n of t) {
					let t = e.cle(n), r = a.entrees.get(t);
					if (!r) {
						let i = {
							couche: a.libres.pop(),
							usages: 0,
							prete: Promise.resolve()
						};
						a.entrees.set(t, r = i), i.prete = e.charger(n, () => a.entrees.get(t) === i ? {
							tableau: a.tableau,
							couche: i.couche
						} : null);
					}
					o.has(t) || (o.add(t), r.usages++), s.push(r.couche), l.push(r.prete);
				}
				await Promise.all(l);
			};
			try {
				await u(i);
			} catch (e) {
				throw l(), e;
			}
			return {
				tableau: () => a.tableau,
				couches: s,
				ajouter: u,
				rendre: l
			};
		},
		get couches() {
			return [...t].reduce((e, t) => e + t.capacite, 0);
		}
	};
}
// src/gpu/photos.ts
var ae = [
	768,
	512,
	4
];
async function oe(e, t, n, r, i, a) {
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
async function b(e, t, i, a, o, s) {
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
function se(e, t, n, r) {
	let i = (e) => t === ae[0] && n === ae[1] && r <= ae[2] ? e.dataset.glMips : void 0, a = (i) => e.createTexture({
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
			s && await oe(e, o, s, t, n, r).catch(() => !1) || await b(e, o, a, t, n, r);
		}
	};
}
var x = /* @__PURE__ */ new WeakMap();
async function ce(e, t, n = 768, r = 512, i = 4) {
	let a = x.get(e) ?? /* @__PURE__ */ new Map();
	x.set(e, a);
	let o = `${n}x${r}x${i}`, s = a.get(o) ?? ie(se(e, n, r, i));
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
var S = [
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
], le = 30, C = 3e3;
function ue(e, t) {
	for (let n = 0; n < t.length; n++) e = Math.imul(e ^ (Math.round(t[n] * 256) | 0), 16777619);
	return e >>> 0;
}
function de(e, t) {
	let n = 0, r = 0, o = -1, s = !0, c = !1, l = !1, u = !1, d = !1, f = 0, p = -1, m = !1, h = !1, g = (t) => {
		if (n = 0, !l && (c = !1, h && i(t), h = !1, e(t), d = !1, !l && (c || r++, !n))) {
			if (p >= 0) {
				let e = p;
				p = -1, f = setTimeout(() => {
					f = 0, l || n || (m ? h = !0 : d = !0, n = requestAnimationFrame(g));
				}, e);
			} else r < le ? n = requestAnimationFrame(g) : u = !0;
		}
	}, ee = () => {
		u && (d = !0), u = !1, n = requestAnimationFrame(g);
	}, _ = () => {
		r = 0, p = -1, f && (clearTimeout(f), f = 0, m ? h = !0 : d = !0), !n && !l && ee();
	};
	for (let e of S) addEventListener(e, _, {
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
	}, C);
	return n = requestAnimationFrame(g), {
		idem(e, t = []) {
			c = !0;
			let n = ue(ue(0x811c9dc5, e), t);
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
			for (let e of S) removeEventListener(e, _, { capture: !0 });
			document.removeEventListener("visibilitychange", _), v?.disconnect(), clearInterval(te);
		},
		get asleep() {
			return !n && !f;
		},
		get woke() {
			return d;
		}
	};
}
// src/matieres/espace.ts
var et = 420, tt = 8, nt = 512, rt = 7, it = 4, at = 480, ot = "\nstruct Photo {\n  cadre: vec4f,   // coin haut gauche, largeur, hauteur (px)\n  aspect: vec4f,  // couche, opacité, flou (niveaux), liseré (px)\n};\n@group(0) @binding(0) var<uniform> taille: vec4f;\n@group(0) @binding(1) var<storage, read> photos: array<Photo>;\n@group(0) @binding(2) var lisse: sampler;\n@group(0) @binding(3) var planche: texture_2d_array<f32>;\n\nstruct Sortie {\n  @builtin(position) position: vec4f,\n  @location(0) uv: vec2f,\n  @location(1) px: vec2f,\n  @location(2) @interpolate(flat) rang: u32,\n};\n\n@vertex fn sommet(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Sortie {\n  let p = photos[i];\n  let coin = vec2f(f32(v & 1u), f32(v >> 1u));\n  // Un pixel et demi de marge : le bord est lissé au fragment.\n  let marge = 1.5 + p.aspect.w;\n  let px = coin * (p.cadre.zw + 2.0 * marge) - marge;\n  let ecran = (p.cadre.xy + px) / taille.xy;\n  var s: Sortie;\n  s.position = vec4f(ecran.x * 2.0 - 1.0, 1.0 - ecran.y * 2.0, 0.0, 1.0);\n  s.uv = px / p.cadre.zw;\n  s.px = px;\n  s.rang = i;\n  return s;\n}\n\nfn couvre(px: vec2f, l: vec2f, marge: f32) -> f32 {\n  let d = min(px + marge, l + marge - px);\n  return clamp(d.x + 0.5, 0.0, 1.0) * clamp(d.y + 0.5, 0.0, 1.0);\n}\n\n@fragment fn couleur(s: Sortie) -> @location(0) vec4f {\n  let p = photos[s.rang];\n  let c = textureSampleBias(planche, lisse, clamp(s.uv, vec2f(0.0), vec2f(1.0)), i32(p.aspect.x), p.aspect.z).rgb;\n  let image = couvre(s.px, p.cadre.zw, 0.0);\n  let tout = couvre(s.px, p.cadre.zw, p.aspect.w);\n  let a = tout * p.aspect.y;\n  return vec4f(mix(vec3f(0.0), c, image) * a, a);\n}\n", st = {
	avant: "<path d=\"M15 5l-7 7 7 7\"/>",
	apres: "<path d=\"M9 5l7 7-7 7\"/>",
	fermer: "<path d=\"M6 6l12 12M18 6L6 18\"/>"
}, ct = (e, t) => `<button type="button" aria-label="${e}" title="${e}"><svg viewBox="0 0 24 24" aria-hidden="true">${t}</svg></button>`, lt = (t, n, r, i) => e(() => ut(t, n), r, i);
async function ut(e, n) {
	let r = [...n.children].flatMap((e) => {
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
	}), i = await t(), a = navigator.gpu.getPreferredCanvasFormat(), ie = i.createShaderModule({
		label: "espace",
		code: ot
	}), ae = {
		srcFactor: "one",
		dstFactor: "one-minus-src-alpha"
	}, oe = await i.createRenderPipelineAsync({
		label: "espace",
		layout: "auto",
		vertex: {
			module: ie,
			entryPoint: "sommet"
		},
		fragment: {
			module: ie,
			entryPoint: "couleur",
			targets: [{
				format: a,
				blend: {
					color: ae,
					alpha: ae
				}
			}]
		},
		primitive: { topology: "triangle-strip" }
	}), b = await ce(i, r.slice(0, 1).map((e) => e.img), nt, nt, rt), se = new AbortController(), { signal: x } = se, S = new Float32Array(r.length), le = r.map((e, t) => t === 0);
	r.slice(1).forEach((e, t) => {
		b.ajouter([e.img], Math.max(0, r.length - 2)).then(() => {
			le[t + 1] = !0, $.wake();
		}, (e) => console.warn("[presse] espace : photo absente", e));
	});
	let C = new Float32Array(et * tt), ue = i.createBuffer({
		label: "espace-photos",
		size: C.byteLength,
		usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
	}), lt = i.createBuffer({
		label: "espace-taille",
		size: 16,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	}), ut = i.createSampler({
		magFilter: "linear",
		minFilter: "linear",
		mipmapFilter: "linear"
	}), dt = b.lier((e) => i.createBindGroup({
		layout: oe.getBindGroupLayout(0),
		entries: [
			{
				binding: 0,
				resource: { buffer: lt }
			},
			{
				binding: 1,
				resource: { buffer: ue }
			},
			{
				binding: 2,
				resource: ut
			},
			{
				binding: 3,
				resource: e
			}
		]
	})), w = document.createElement("canvas");
	w.className = "espace-toile", w.setAttribute("aria-hidden", "true");
	let en = w.getContext("webgpu");
	en.configure({
		device: i,
		format: a,
		alphaMode: "premultiplied"
	});
	let T = matchMedia("(prefers-reduced-motion: reduce)"), E = h(e.dataset), D = {
		x: 0,
		y: 0,
		z: 0
	}, O = {
		x: 0,
		y: 0,
		z: 0
	}, k = .14, A = {
		x: 0,
		y: 0,
		vx: 0,
		vy: 0
	}, j = 1, M = 1, N = 1, tn = !0, nn = 0, P = [], F = 0, I = [], L = -1, rn = null, R = [], an = (e) => {
		for (let t = R.length - 1; t >= 0; t--) if (e(R[t])) return R[t];
		return null;
	}, z = /* @__PURE__ */ new Set(), B = () => E.mode === "annees" && P.length > 0, on = () => E.capture === "oui" || E.capture === "auto" && document.documentElement.scrollHeight <= innerHeight + 4, sn = () => {
		B() && (O.z = d(O.z, P[0].z - c, P.at(-1).z - c));
	}, V = () => Object.assign(D, O), H = document.createElement("p");
	H.className = "espace-an", H.setAttribute("aria-hidden", "true");
	let U = document.createElement("div");
	U.className = "espace-temps";
	let W = document.createElement("input"), cn = NaN, ln = -1;
	function un() {
		let e = P[0].annee, t = P.at(-1).annee, n = (n) => `left:${((n - e) / Math.max(1, t - e) * 100).toFixed(2)}%`;
		U.innerHTML = `<div aria-hidden="true">${P.map((e) => `<i style="${n(e.annee)}"></i>`).join("")}${ne(e, t, j < 600 ? 5 : 8).map((e) => `<small style="${n(e)}">${e}</small>`).join("")}<b><span></span></b></div>`, Object.assign(W, {
			type: "range",
			min: String(e),
			max: String(t),
			step: "1"
		}), W.setAttribute("aria-label", "Année"), U.append(W), cn = NaN, ln = -1;
	}
	let dn = () => {
		let t = D.z + c, n = u(t, P), i = y(t, P);
		if (n !== cn) {
			cn = n, H.textContent = String(n), U.querySelector("b span").textContent = String(n), W.value = String(n);
			let e = P[0].annee;
			U.style.setProperty("--espace-t", ((n - e) / Math.max(1, P.at(-1).annee - e)).toFixed(4));
		}
		if (i !== ln) {
			ln = i;
			let t = P[i];
			W.setAttribute("aria-valuetext", `${t.annee}, ${r[t.photo].titre}`), e.dispatchEvent(new CustomEvent("espace:change", {
				bubbles: !0,
				detail: {
					index: t.photo,
					annee: t.annee
				}
			}));
		}
	}, G = (t, n) => {
		O.z = P[d(t, 0, P.length - 1)].z - c, k = .3, n ? T.matches && function(t) {
			e.classList.add("espace-fondu"), t(), requestAnimationFrame(() => requestAnimationFrame(() => e.classList.remove("espace-fondu")));
		}(V) : V(), $.wake();
	};
	W.addEventListener("input", () => {
		O.z = v(Number(W.value), P) - c, k = .16, T.matches && V(), $.wake();
	}, { signal: x }), W.addEventListener("change", () => G(y(O.z + c, P), !0), { signal: x }), U.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal: x });
	let K = document.createElement("dialog");
	K.className = "espace-fiche", K.innerHTML = `<div class="espace-fiche-photo"></div><div class="espace-fiche-cote"><div class="espace-fiche-texte" tabindex="-1"></div><div class="espace-fiche-outils">${ct("Photo précédente", st.avant)}${ct("Photo suivante", st.apres)}${ct("Fermer", st.fermer)}</div></div>`;
	let er = K.querySelector(".espace-fiche-photo"), tr = K.querySelector(".espace-fiche-texte"), [nr, rr, ir] = [...K.querySelectorAll("button")], q = null, ar = !1, or = () => {
		if (L < 0 || !q) return;
		let t = er.getBoundingClientRect(), n = e.getBoundingClientRect(), i = f(r[L].ratio, {
			x: 0,
			y: 0,
			l: t.width,
			h: t.height
		});
		Object.assign(q.style, {
			left: `${i.x}px`,
			top: `${i.y}px`,
			width: `${i.l}px`,
			height: `${i.h}px`
		}), rn = {
			...i,
			x: i.x + t.left - n.left,
			y: i.y + t.top - n.top
		};
	}, sr = () => {
		let e = I.find((e) => e.but === 1);
		ar && (!e || e.t === 1) && q?.classList.add("espace-la");
	};
	function cr(t, n, i) {
		let a = r[t];
		L = t;
		let o = i && !T.matches;
		K.classList.toggle("espace-anime", i);
		for (let e of I) e.but = 0;
		if (o || (I = []), n) {
			let e = I.find((e) => e.pose.photo === n.photo && e.pose.x === n.x && e.pose.z === n.z);
			e ? e.but = 1 : I.push({
				pose: n,
				t: +!o,
				but: 1
			});
		}
		let s = new Image();
		s.alt = a.img.alt, s.src = a.img.dataset.espaceGrand || a.img.currentSrc || a.img.src, ar = !1, q = s, er.replaceChildren(s), s.decode().catch(() => void 0).then(() => {
			q === s && (ar = !0, sr());
		}), tr.replaceChildren(...a.legende ? [...a.legende.cloneNode(!0).childNodes] : [document.createTextNode(a.img.alt)]);
		for (let e of tr.querySelectorAll("[id]")) e.removeAttribute("id");
		if (tr.scrollTop = 0, K.setAttribute("aria-label", a.titre), K.open || K.showModal(), tr.focus({ preventScroll: !0 }), or(), o || (F = 1), B()) {
			let e = P.findIndex((e) => e.photo === t);
			e >= 0 && G(e, o);
		} else e.dispatchEvent(new CustomEvent("espace:change", {
			bubbles: !0,
			detail: {
				index: t,
				annee: a.annee
			}
		}));
		$.wake();
	}
	let lr = (e) => {
		if (B()) {
			let t = P.findIndex((t) => t.photo === e);
			return t < 0 ? null : g(P[t], t, r[e].ratio, j / M);
		}
		return an((t) => t.pose.photo === e && t.opacite > .2)?.pose ?? null;
	}, ur = (e, t) => {
		if (L < 0) return;
		let n = B() ? P.map((e) => e.photo) : r.map((e, t) => t), i = n[(n.indexOf(L) + e + n.length) % n.length];
		cr(i, lr(i), t);
	}, dr = !1, J = (e) => {
		if (!(L < 0)) {
			if (L = -1, q = null, e && !T.matches) for (let e of I) e.but = 0;
			else I = [], e || (F = 0);
			K.open && K.close(), er.replaceChildren(), $.wake();
		}
	};
	nr.addEventListener("click", (e) => ur(-1, e.detail > 0), { signal: x }), rr.addEventListener("click", (e) => ur(1, e.detail > 0), { signal: x }), ir.addEventListener("click", (e) => J(e.detail > 0), { signal: x }), K.addEventListener("cancel", (e) => {
		e.preventDefault(), J(!dr);
	}, { signal: x }), K.addEventListener("close", () => {
		K.open || J(!1);
	}, { signal: x }), K.addEventListener("keydown", (e) => {
		dr = !0, (e.key === "ArrowRight" || e.key === "ArrowLeft") && (e.preventDefault(), ur(e.key === "ArrowRight" ? 1 : -1, !1));
	}, { signal: x });
	let Y = null;
	K.addEventListener("pointerdown", (e) => {
		dr = !1;
		let t = e.target;
		Y = !e.isPrimary || ei() || t.closest(".espace-fiche-cote") ? null : {
			x: e.clientX,
			y: e.clientY,
			hors: !t.closest("img")
		};
	}, { signal: x }), K.addEventListener("pointerup", (e) => {
		if (!Y) return;
		let t = e.clientX - Y.x, n = e.clientY - Y.y, { hors: r } = Y;
		Y = null, Math.abs(t) > 50 && Math.abs(t) > Math.abs(n) ? ur(t < 0 ? 1 : -1, !0) : r && Math.hypot(t, n) < 8 && J(!0);
	}, { signal: x });
	let ei = () => (visualViewport?.scale ?? 1) > 1.01;
	visualViewport?.addEventListener("resize", () => {
		for (let t of [e, K]) t.classList.toggle("espace-agrandie", ei());
	}, { signal: x });
	let ti = (t) => {
		let n = e.getBoundingClientRect();
		return {
			x: t.clientX - n.left,
			y: t.clientY - n.top
		};
	}, ni = (e) => {
		let t = ti(e);
		return an(({ cadre: e, opacite: n }) => n > .25 && t.x >= e.x && t.x <= e.x + e.l && t.y >= e.y && t.y <= e.y + e.h);
	}, X = () => it * l * 2 / M, Z = /* @__PURE__ */ new Map(), ri = new s(), ii = 0, ai = 0, oi = () => {
		let e = [...Z.values()];
		return {
			x: e.reduce((e, t) => e + t.x, 0) / e.length,
			y: e.reduce((e, t) => e + t.y, 0) / e.length
		};
	}, si = () => {
		let [e, t] = [...Z.values()];
		return e && t ? Math.hypot(e.x - t.x, e.y - t.y) : 0;
	};
	e.addEventListener("pointerdown", (t) => {
		t.button !== 0 || t.target.closest("a, button, input") || t.pointerType === "touch" && ei() || (Z.size || (ii = 0), Z.set(t.pointerId, {
			x: t.clientX,
			y: t.clientY
		}), e.setPointerCapture(t.pointerId), ai = si(), ri.reset(), ri.addEvent(t), Object.assign(O, D), e.classList.add("espace-glisse"));
	}, { signal: x }), e.addEventListener("pointermove", (t) => {
		if (t.pointerType === "mouse") {
			let n = ti(t);
			A.vx = n.x / j * 2 - 1, A.vy = n.y / M * 2 - 1, Z.size || e.classList.toggle("espace-vise", E.ouvre && !!ni(t));
		}
		let n = Z.get(t.pointerId);
		if (!n) return;
		let r = oi();
		n.x = t.clientX, n.y = t.clientY;
		let i = oi(), a = i.x - r.x, o = i.y - r.y;
		if (ii += Math.hypot(t.movementX, t.movementY), ri.addEvent(t), B()) O.z -= o * X() * 2.4, sn();
		else {
			O.x -= a * X(), O.y -= o * X();
			let e = si();
			e && ai && (O.z += Math.log(e / ai) * it), ai = e;
		}
		V();
	}, { signal: x });
	let ci = (t) => {
		if (!Z.delete(t.pointerId) || (ai = si(), Z.size) || (e.classList.remove("espace-glisse"), t.type === "pointercancel")) return;
		if (ii < 6) {
			let e = E.ouvre ? ni(t) : null;
			e && cr(e.pose.photo, e.pose, !0);
			return;
		}
		if (T.matches) return B() ? G(y(D.z + c, P), !0) : void 0;
		let [n, r] = ri.get(t.timeStamp);
		k = .06 + .5 * E.inertie, B() ? (O.z = D.z - r * X() * 2.4 * k, sn(), G(y(O.z + c, P), !0)) : (O.x = D.x - n * X() * k, O.y = D.y - r * X() * k);
	};
	e.addEventListener("pointerup", ci, { signal: x }), e.addEventListener("pointercancel", ci, { signal: x }), e.addEventListener("pointerleave", () => e.classList.remove("espace-vise"), { signal: x });
	let Q, li = 0;
	e.addEventListener("wheel", (e) => {
		let t = e.ctrlKey || e.metaKey;
		if (!t && !on() || E.capture === "non") return;
		e.preventDefault();
		let n = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? M : 1, r = (t ? -e.deltaY * 4 : e.deltaY) * n / 100;
		if (T.matches && B()) {
			if (li += r * E.vitesse, Math.abs(li) < .8) return;
			G(y(D.z + c, P) + Math.sign(li), !0), li = 0;
		} else O.z += d(r, -4, 4) * .95 * E.vitesse, !B() && Math.abs(e.deltaX) > Math.abs(e.deltaY) && (O.x += e.deltaX * n / 100), sn(), k = .08 + .2 * E.inertie, T.matches && V(), clearTimeout(Q), Q = B() ? setTimeout(() => {
			Q = void 0, G(y(O.z + c, P), !0);
		}, 260) : void 0;
	}, {
		passive: !1,
		signal: x
	});
	let ui = {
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
	e.addEventListener("keydown", (t) => {
		if (!(t.ctrlKey || t.metaKey || t.altKey || K.open) && (t.target === e || t.target === W)) {
			if (B()) {
				let e = {
					ArrowRight: 1,
					ArrowUp: 1,
					PageUp: 5,
					ArrowLeft: -1,
					ArrowDown: -1,
					PageDown: -5,
					Home: -1e4,
					End: 1e4
				}[t.key];
				if (e) {
					t.preventDefault(), clearTimeout(Q), Q = void 0, G(y(D.z + c, P) + e, !1);
					return;
				}
			} else if (ui[t.code]) {
				t.preventDefault(), z.add(t.code);
				return;
			}
			if (E.ouvre && (t.key === "Enter" || t.key === " ")) {
				t.preventDefault(), dr = !0;
				let e = di();
				e && cr(e.pose.photo, e.pose, !1);
			}
		}
	}, { signal: x }), addEventListener("keyup", (e) => z.delete(e.code), { signal: x }), addEventListener("blur", () => z.clear(), { signal: x });
	let di = () => {
		let e = null, t = 1e400;
		for (let n of R) {
			if (n.opacite < .6) continue;
			let r = Math.hypot(n.cadre.x + n.cadre.l / 2 - j / 2, n.cadre.y + n.cadre.h / 2 - M / 2) - n.cadre.h * .4;
			r < t && (t = r, e = n);
		}
		return e;
	}, ea = (t) => {
		let n = $.woke ? 1 / 60 : d((t - nn) / 1e3, 0, .05);
		if (nn = t, !tn || !w.width) return;
		if (z.size && !K.open) {
			let e = 3.4 * E.vitesse * n;
			for (let t of z) {
				let n = ui[t];
				O.x += n[0] * e, O.y += n[1] * e, O.z += n[2] * e * 1.6;
			}
			V();
		}
		let a = 1 - Math.exp(-n / k);
		for (let e of [
			"x",
			"y",
			"z"
		]) D[e] += (O[e] - D[e]) * a, Math.abs(O[e] - D[e]) < 1e-4 && (D[e] = O[e]);
		let s = T.matches || K.open ? 0 : .14 * o(), c = 1 - Math.exp(-n / .25);
		A.x += (A.vx * s - A.x) * c, A.y += (A.vy * s - A.y) * c, F += (+(L >= 0) - F) * (1 - Math.exp(-n / .11)), Math.abs(F - +(L >= 0)) < .004 && (F = +(L >= 0));
		for (let e of I) e.t = d(e.t + (e.but ? 1 : -1.25) * n * 1e3 / at);
		I = I.filter((e) => e.but || e.t > 0), sr();
		for (let e = 0; e < r.length; e++) le[e] && (S[e] = Math.min(1, S[e] + n / .5));
		let l = {
			x: D.x + A.x,
			y: D.y + A.y,
			z: D.z
		}, u = j / M, f = B() ? P.flatMap((e, t) => e.z > l.z && e.z < l.z + E.profondeur ? [g(e, t, r[e.photo].ratio, u)] : []).reverse() : ee(l, u, r.length, E, 404);
		B() && dn();
		let m = (e) => I.some((t) => t.pose.photo === e.photo && t.pose.x === e.x && t.pose.y === e.y && t.pose.z === e.z);
		R = [];
		let h = 0, v = (e, t, n, r, i = 0) => {
			h !== et && C.set([
				e.x * N,
				e.y * N,
				e.l * N,
				e.h * N,
				b.couches[t] ?? 0,
				n,
				r,
				i * N
			], h++ * tt);
		};
		for (let e of f) {
			let t = te(e, r[e.photo].ratio, l, j, M);
			if (t.x > j || t.y > M || t.x + t.l < 0 || t.y + t.h < 0) continue;
			let n = _(e.z - l.z, E.profondeur) * S[e.photo];
			R.push({
				pose: e,
				cadre: t,
				opacite: n
			});
		}
		let ne = E.ouvre && !K.open && e.matches(":focus-visible") ? di() : null;
		for (let e of R) e.opacite < .004 || m(e.pose) || v(e.cadre, e.pose.photo, e.opacite * (1 - .94 * F), F * 3, e === ne ? 3 : 0);
		for (let e of I) {
			let t = te(e.pose, r[e.pose.photo].ratio, l, j, M), n = e.pose.z - l.z, i = 1 - (1 - e.t) ** 3, a = n > .4, o = S[e.pose.photo] * (a ? _(n, E.profondeur) * (1 - i) + i : i);
			rn && v(a ? p(t, rn, i) : rn, e.pose.photo, o, 0);
		}
		if ($.idem(C.subarray(0, h * tt), [
			w.width,
			w.height,
			h
		])) return;
		i.queue.writeBuffer(lt, 0, new Float32Array([
			w.width,
			w.height,
			0,
			0
		])), h && i.queue.writeBuffer(ue, 0, C, 0, h * tt);
		let y = i.createCommandEncoder({ label: "espace" }), re = y.beginRenderPass({ colorAttachments: [{
			view: en.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		h && (re.setPipeline(oe), re.setBindGroup(0, dt()), re.draw(4, h)), re.end(), i.queue.submit([y.finish()]);
	}, ta = () => {
		let t = E.mode;
		E = h(e.dataset), P = E.mode === "annees" ? re(r.map((e) => e.annee)) : [], K.open && !E.ouvre && J(!1), B() ? (U.isConnected || (e.append(H, U), un()), t === E.mode && w.isConnected || Object.assign(O, {
			x: 0,
			y: 0,
			z: P[0].z - c
		}), sn()) : (H.remove(), U.remove()), t !== E.mode && V(), e.classList.toggle("espace-page", !on()), $.wake();
	}, na = new ResizeObserver(() => {
		let t = e.clientWidth, n = e.clientHeight;
		if (!t || !n) return;
		let r = j < 600;
		j = t, M = n, N = Math.min(devicePixelRatio || 1, 2), w.width = Math.min(i.limits.maxTextureDimension2D, Math.round(j * N)), w.height = Math.min(i.limits.maxTextureDimension2D, Math.round(M * N)), B() && r !== j < 600 && un(), or(), e.classList.toggle("espace-page", !on()), $.invalidate();
	}), ra = new IntersectionObserver(([e]) => {
		tn = !!e?.isIntersecting, $.wake();
	}), $ = de(ea, e);
	return j = e.clientWidth || 1, M = e.clientHeight || 1, ta(), V(), e.prepend(w), document.body.append(K), e.classList.add("espace-pret"), na.observe(e), ra.observe(e), {
		regler: ta,
		ouvrir(e) {
			E.ouvre && r[e] && cr(e, lr(e), !1);
		},
		fermer: () => J(!1),
		aller(e) {
			let t = P.findIndex((t) => t.photo === e);
			t >= 0 && G(t, !1);
		},
		etat: () => ({
			camera: { ...D },
			posee: Q === void 0 && D.x === O.x && D.y === O.y && D.z === O.z,
			vues: R.map((e) => ({
				photo: e.pose.photo,
				cadre: e.cadre,
				opacite: e.opacite
			}))
		}),
		stop() {
			se.abort(), clearTimeout(Q), $.stop(), na.disconnect(), ra.disconnect(), K.open && K.close();
			for (let e of [
				w,
				K,
				H,
				U
			]) e.remove();
			e.classList.remove("espace-pret", "espace-page", "espace-glisse", "espace-vise", "espace-fondu", "espace-agrandie"), b.rendre(), ue.destroy(), lt.destroy();
		}
	};
}
export { lt as espace };
