import { r as e, t } from "./device-DYNslaKn.js";
import { n } from "./motion-scale-CiVTIQ_0.js";
import { a as r } from "./gesture-CMJZ6oxw.js";
import { LECTURE as i, TAN as a, anneeA as o, borner as s, contenir as c, entre as l, lireAnnee as u, lireReglages as d, poseDuTemps as f, posesVisibles as ee, presence as p, profondeurDe as te, projeter as ne, reperes as m, stationProche as h, stations as re } from "./espace-Dq-uR-ba.js";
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
	async function i(i) {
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
	}
	return {
		tenir: i,
		get couches() {
			return [...t].reduce((e, t) => e + t.capacite, 0);
		}
	};
}
// src/gpu/photos.ts
var g = [
	768,
	512,
	4
];
async function _(e, t, n, r, i, a) {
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
async function v(e, t, n, r, i, a) {
	n.loading === "lazy" && (n.loading = "eager"), await n.decode().catch(() => void 0);
	for (let o = 0; o < a; o++) {
		let a = r >> o, s = i >> o, c = await createImageBitmap(n, {
			resizeWidth: a,
			resizeHeight: s,
			resizeQuality: "high"
		}), l = t();
		if (l && e.queue.copyExternalImageToTexture({ source: c }, {
			texture: l.tableau,
			mipLevel: o,
			origin: [
				0,
				0,
				l.couche
			]
		}, [a, s]), c.close(), !l) return;
	}
}
function ae(e, t, n, r) {
	let i = (e) => t === g[0] && n === g[1] && r <= g[2] ? e.dataset.glMips : void 0, a = (i) => e.createTexture({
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
			s && await _(e, o, s, t, n, r).catch(() => !1) || await v(e, o, a, t, n, r);
		}
	};
}
var oe = /* @__PURE__ */ new WeakMap();
async function se(e, t, n = 768, r = 512, i = 4) {
	let a = oe.get(e) ?? /* @__PURE__ */ new Map();
	oe.set(e, a);
	let o = `${n}x${r}x${i}`, s = a.get(o) ?? ie(ae(e, n, r, i));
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
var ce = [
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
], y = 30, le = 3e3;
function b(e, t) {
	for (let n = 0; n < t.length; n++) e = Math.imul(e ^ (Math.round(t[n] * 256) | 0), 16777619);
	return e >>> 0;
}
function ue(e, t) {
	let n = 0, r = 0, i = -1, a = !0, o = !1, s = !1, c = !1, l = !1, u = 0, d = -1, f = (t) => {
		if (n = 0, !s && (o = !1, e(t), l = !1, !s && (o || r++, !n))) {
			if (d >= 0) {
				let e = d;
				d = -1, u = setTimeout(() => {
					u = 0, s || n || (l = !0, n = requestAnimationFrame(f));
				}, e);
			} else r < y ? n = requestAnimationFrame(f) : c = !0;
		}
	}, ee = () => {
		c && (l = !0), c = !1, n = requestAnimationFrame(f);
	}, p = () => {
		r = 0, d = -1, u && (clearTimeout(u), u = 0, l = !0), !n && !s && ee();
	};
	for (let e of ce) addEventListener(e, p, {
		capture: !0,
		passive: !0
	});
	document.addEventListener("visibilitychange", p);
	let te = t ? new MutationObserver(p) : null;
	te?.observe(t, {
		attributes: !0,
		childList: !0,
		subtree: !0,
		characterData: !0
	});
	let ne = setInterval(() => {
		document.hidden || n || u || s || (r = 29, ee());
	}, le);
	return n = requestAnimationFrame(f), {
		idem(e, t = []) {
			o = !0;
			let n = b(b(2166136261, e), t);
			return !a && n === i ? (r++, !0) : (a = !1, i = n, r = 0, !1);
		},
		invalidate() {
			a = !0, p();
		},
		wake: p,
		plusTard(e) {
			r = 0, d = Math.max(0, e);
		},
		stop() {
			s = !0, cancelAnimationFrame(n), clearTimeout(u), n = 0, u = 0;
			for (let e of ce) removeEventListener(e, p, { capture: !0 });
			document.removeEventListener("visibilitychange", p), te?.disconnect(), clearInterval(ne);
		},
		get asleep() {
			return !n && !u;
		},
		get woke() {
			return l;
		}
	};
}
// src/matieres/espace.ts
var de = 420, fe = 8, pe = 512, me = 7, he = 4, ge = 480, _e = "\nstruct Photo {\n  cadre: vec4f,   // coin haut gauche, largeur, hauteur (px)\n  aspect: vec4f,  // couche, opacité, flou (niveaux), liseré (px)\n};\n@group(0) @binding(0) var<uniform> taille: vec4f;\n@group(0) @binding(1) var<storage, read> photos: array<Photo>;\n@group(0) @binding(2) var lisse: sampler;\n@group(0) @binding(3) var planche: texture_2d_array<f32>;\n\nstruct Sortie {\n  @builtin(position) position: vec4f,\n  @location(0) uv: vec2f,\n  @location(1) px: vec2f,\n  @location(2) @interpolate(flat) rang: u32,\n};\n\n@vertex fn sommet(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Sortie {\n  let p = photos[i];\n  let coin = vec2f(f32(v & 1u), f32(v >> 1u));\n  // Un pixel et demi de marge : le bord est lissé au fragment.\n  let marge = 1.5 + p.aspect.w;\n  let px = coin * (p.cadre.zw + 2.0 * marge) - marge;\n  let ecran = (p.cadre.xy + px) / taille.xy;\n  var s: Sortie;\n  s.position = vec4f(ecran.x * 2.0 - 1.0, 1.0 - ecran.y * 2.0, 0.0, 1.0);\n  s.uv = px / p.cadre.zw;\n  s.px = px;\n  s.rang = i;\n  return s;\n}\n\nfn couvre(px: vec2f, l: vec2f, marge: f32) -> f32 {\n  let d = min(px + marge, l + marge - px);\n  return clamp(d.x + 0.5, 0.0, 1.0) * clamp(d.y + 0.5, 0.0, 1.0);\n}\n\n@fragment fn couleur(s: Sortie) -> @location(0) vec4f {\n  let p = photos[s.rang];\n  let c = textureSampleBias(planche, lisse, clamp(s.uv, vec2f(0.0), vec2f(1.0)), i32(p.aspect.x), p.aspect.z).rgb;\n  let image = couvre(s.px, p.cadre.zw, 0.0);\n  let tout = couvre(s.px, p.cadre.zw, p.aspect.w);\n  let a = tout * p.aspect.y;\n  return vec4f(mix(vec3f(0.0), c, image) * a, a);\n}\n", ve = {
	avant: "<path d=\"M15 5l-7 7 7 7\"/>",
	apres: "<path d=\"M9 5l7 7-7 7\"/>",
	fermer: "<path d=\"M6 6l12 12M18 6L6 18\"/>"
}, ye = (e, t) => `<button type="button" aria-label="${e}" title="${e}"><svg viewBox="0 0 24 24" aria-hidden="true">${t}</svg></button>`, x = (t, n, r, i) => e(() => be(t, n), r, i);
async function be(e, ie) {
	let g = [...ie.children].flatMap((e) => {
		let t = e.querySelector("img");
		if (!t) return [];
		let n = e.querySelector("figcaption"), r = Number(t.getAttribute("width")) || t.naturalWidth || 1, i = Number(t.getAttribute("height")) || t.naturalHeight || 1, a = u(e.dataset.espaceAnnee) ?? u(e.querySelector("time")?.getAttribute("datetime"));
		return [{
			img: t,
			legende: n,
			titre: n?.querySelector("h2, h3, h4, strong")?.textContent?.trim() || t.alt,
			ratio: r / i,
			annee: a
		}];
	}), _ = await t(), v = navigator.gpu.getPreferredCanvasFormat(), ae = _.createShaderModule({
		label: "espace",
		code: _e
	}), oe = {
		srcFactor: "one",
		dstFactor: "one-minus-src-alpha"
	}, ce = await _.createRenderPipelineAsync({
		label: "espace",
		layout: "auto",
		vertex: {
			module: ae,
			entryPoint: "sommet"
		},
		fragment: {
			module: ae,
			entryPoint: "couleur",
			targets: [{
				format: v,
				blend: {
					color: oe,
					alpha: oe
				}
			}]
		},
		primitive: { topology: "triangle-strip" }
	}), y = await se(_, g.slice(0, 1).map((e) => e.img), pe, pe, me), le = new AbortController(), { signal: b } = le, x = new Float32Array(g.length), be = g.map((e, t) => t === 0);
	g.slice(1).forEach((e, t) => {
		y.ajouter([e.img], Math.max(0, g.length - 2)).then(() => {
			be[t + 1] = !0, $.wake();
		}, (e) => console.warn("[presse] espace : photo absente", e));
	});
	let xe = new Float32Array(de * fe), Se = _.createBuffer({
		label: "espace-photos",
		size: xe.byteLength,
		usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
	}), Ce = _.createBuffer({
		label: "espace-taille",
		size: 16,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	}), we = _.createSampler({
		magFilter: "linear",
		minFilter: "linear",
		mipmapFilter: "linear"
	}), Te = y.lier((e) => _.createBindGroup({
		layout: ce.getBindGroupLayout(0),
		entries: [
			{
				binding: 0,
				resource: { buffer: Ce }
			},
			{
				binding: 1,
				resource: { buffer: Se }
			},
			{
				binding: 2,
				resource: we
			},
			{
				binding: 3,
				resource: e
			}
		]
	})), S = document.createElement("canvas");
	S.className = "espace-toile", S.setAttribute("aria-hidden", "true");
	let Ee = S.getContext("webgpu");
	Ee.configure({
		device: _,
		format: v,
		alphaMode: "premultiplied"
	});
	let C = matchMedia("(prefers-reduced-motion: reduce)"), w = d(e.dataset), T = {
		x: 0,
		y: 0,
		z: 0
	}, E = {
		x: 0,
		y: 0,
		z: 0
	}, D = .14, O = {
		x: 0,
		y: 0,
		vx: 0,
		vy: 0
	}, k = 1, A = 1, j = 1, De = !0, Oe = 0, M = [], N = 0, P = [], F = -1, ke = null, I = [], Ae = (e) => {
		for (let t = I.length - 1; t >= 0; t--) if (e(I[t])) return I[t];
		return null;
	}, L = /* @__PURE__ */ new Set(), R = () => w.mode === "annees" && M.length > 0, je = () => w.capture === "oui" || w.capture === "auto" && document.documentElement.scrollHeight <= innerHeight + 4, z = () => {
		R() && (E.z = s(E.z, M[0].z - i, M.at(-1).z - i));
	}, B = () => Object.assign(T, E), V = document.createElement("p");
	V.className = "espace-an", V.setAttribute("aria-hidden", "true");
	let H = document.createElement("div");
	H.className = "espace-temps";
	let U = document.createElement("input"), Me = NaN, Ne = -1;
	function Pe() {
		let e = M[0].annee, t = M.at(-1).annee, n = (n) => `left:${((n - e) / Math.max(1, t - e) * 100).toFixed(2)}%`;
		H.innerHTML = `<div aria-hidden="true">${M.map((e) => `<i style="${n(e.annee)}"></i>`).join("")}${m(e, t, k < 600 ? 5 : 8).map((e) => `<small style="${n(e)}">${e}</small>`).join("")}<b><span></span></b></div>`, Object.assign(U, {
			type: "range",
			min: String(e),
			max: String(t),
			step: "1"
		}), U.setAttribute("aria-label", "Année"), H.append(U), Me = NaN, Ne = -1;
	}
	let Fe = () => {
		let t = T.z + i, n = o(t, M), r = h(t, M);
		if (n !== Me) {
			Me = n, V.textContent = String(n), H.querySelector("b span").textContent = String(n), U.value = String(n);
			let e = M[0].annee;
			H.style.setProperty("--espace-t", ((n - e) / Math.max(1, M.at(-1).annee - e)).toFixed(4));
		}
		if (r !== Ne) {
			Ne = r;
			let t = M[r];
			U.setAttribute("aria-valuetext", `${t.annee}, ${g[t.photo].titre}`), e.dispatchEvent(new CustomEvent("espace:change", {
				bubbles: !0,
				detail: {
					index: t.photo,
					annee: t.annee
				}
			}));
		}
	}, W = (e, t) => {
		E.z = M[s(e, 0, M.length - 1)].z - i, D = .3, t ? C.matches && Ie(B) : B(), $.wake();
	};
	U.addEventListener("input", () => {
		E.z = te(Number(U.value), M) - i, D = .16, C.matches && B(), $.wake();
	}, { signal: b }), U.addEventListener("change", () => W(h(E.z + i, M), !0), { signal: b }), H.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal: b });
	function Ie(t) {
		e.classList.add("espace-fondu"), t(), requestAnimationFrame(() => requestAnimationFrame(() => e.classList.remove("espace-fondu")));
	}
	let G = document.createElement("dialog");
	G.className = "espace-fiche", G.innerHTML = `<div class="espace-fiche-photo"></div><div class="espace-fiche-cote"><div class="espace-fiche-texte" tabindex="-1"></div><div class="espace-fiche-outils">${ye("Photo précédente", ve.avant)}${ye("Photo suivante", ve.apres)}${ye("Fermer", ve.fermer)}</div></div>`;
	let Le = G.querySelector(".espace-fiche-photo"), Re = G.querySelector(".espace-fiche-texte"), [ze, Be, Ve] = [...G.querySelectorAll("button")], K = null, He = !1, Ue = () => {
		if (F < 0 || !K) return;
		let t = Le.getBoundingClientRect(), n = e.getBoundingClientRect(), r = c(g[F].ratio, {
			x: 0,
			y: 0,
			l: t.width,
			h: t.height
		});
		Object.assign(K.style, {
			left: `${r.x}px`,
			top: `${r.y}px`,
			width: `${r.l}px`,
			height: `${r.h}px`
		}), ke = {
			...r,
			x: r.x + t.left - n.left,
			y: r.y + t.top - n.top
		};
	}, We = () => {
		let e = P.find((e) => e.but === 1);
		He && (!e || e.t === 1) && K?.classList.add("espace-la");
	};
	function Ge(t, n, r) {
		let i = g[t];
		F = t;
		let a = r && !C.matches;
		G.classList.toggle("espace-anime", r);
		for (let e of P) e.but = 0;
		if (a || (P = []), n) {
			let e = P.find((e) => e.pose.photo === n.photo && e.pose.x === n.x && e.pose.z === n.z);
			e ? e.but = 1 : P.push({
				pose: n,
				t: +!a,
				but: 1
			});
		}
		let o = new Image();
		o.alt = i.img.alt, o.src = i.img.dataset.espaceGrand || i.img.currentSrc || i.img.src, He = !1, K = o, Le.replaceChildren(o), o.decode().catch(() => void 0).then(() => {
			K === o && (He = !0, We());
		}), Re.replaceChildren(...i.legende ? [...i.legende.cloneNode(!0).childNodes] : [document.createTextNode(i.img.alt)]);
		for (let e of Re.querySelectorAll("[id]")) e.removeAttribute("id");
		if (Re.scrollTop = 0, G.setAttribute("aria-label", i.titre), G.open || G.showModal(), Re.focus({ preventScroll: !0 }), Ue(), a || (N = 1), R()) {
			let e = M.findIndex((e) => e.photo === t);
			e >= 0 && W(e, a);
		} else e.dispatchEvent(new CustomEvent("espace:change", {
			bubbles: !0,
			detail: {
				index: t,
				annee: i.annee
			}
		}));
		$.wake();
	}
	let Ke = (e) => {
		if (R()) {
			let t = M.findIndex((t) => t.photo === e);
			return t < 0 ? null : f(M[t], t, g[e].ratio, k / A);
		}
		return Ae((t) => t.pose.photo === e && t.opacite > .2)?.pose ?? null;
	}, qe = (e, t) => {
		if (F < 0) return;
		let n = R() ? M.map((e) => e.photo) : g.map((e, t) => t), r = n[(n.indexOf(F) + e + n.length) % n.length];
		Ge(r, Ke(r), t);
	}, Je = !1, q = (e) => {
		if (!(F < 0)) {
			if (F = -1, K = null, e && !C.matches) for (let e of P) e.but = 0;
			else P = [], e || (N = 0);
			G.open && G.close(), Le.replaceChildren(), $.wake();
		}
	};
	ze.addEventListener("click", (e) => qe(-1, e.detail > 0), { signal: b }), Be.addEventListener("click", (e) => qe(1, e.detail > 0), { signal: b }), Ve.addEventListener("click", (e) => q(e.detail > 0), { signal: b }), G.addEventListener("cancel", (e) => {
		e.preventDefault(), q(!Je);
	}, { signal: b }), G.addEventListener("close", () => {
		G.open || q(!1);
	}, { signal: b }), G.addEventListener("keydown", (e) => {
		Je = !0, (e.key === "ArrowRight" || e.key === "ArrowLeft") && (e.preventDefault(), qe(e.key === "ArrowRight" ? 1 : -1, !1));
	}, { signal: b });
	let J = null;
	G.addEventListener("pointerdown", (e) => {
		Je = !1;
		let t = e.target;
		J = t.closest(".espace-fiche-cote") ? null : {
			x: e.clientX,
			y: e.clientY,
			hors: !t.closest("img")
		};
	}, { signal: b }), G.addEventListener("pointerup", (e) => {
		if (!J) return;
		let t = e.clientX - J.x, n = e.clientY - J.y, { hors: r } = J;
		J = null, Math.abs(t) > 50 && Math.abs(t) > Math.abs(n) ? qe(t < 0 ? 1 : -1, !0) : r && Math.hypot(t, n) < 8 && q(!0);
	}, { signal: b }), Le.style.touchAction = "pan-y";
	let Ye = (t) => {
		let n = e.getBoundingClientRect();
		return {
			x: t.clientX - n.left,
			y: t.clientY - n.top
		};
	}, Xe = (e) => {
		let t = Ye(e);
		return Ae(({ cadre: e, opacite: n }) => n > .25 && t.x >= e.x && t.x <= e.x + e.l && t.y >= e.y && t.y <= e.y + e.h);
	}, Y = () => he * a * 2 / A, X = /* @__PURE__ */ new Map(), Ze = new r(), Qe = 0, Z = 0, $e = () => {
		let e = [...X.values()];
		return {
			x: e.reduce((e, t) => e + t.x, 0) / e.length,
			y: e.reduce((e, t) => e + t.y, 0) / e.length
		};
	}, et = () => {
		let [e, t] = [...X.values()];
		return e && t ? Math.hypot(e.x - t.x, e.y - t.y) : 0;
	};
	e.addEventListener("pointerdown", (t) => {
		t.button !== 0 || t.target.closest("a, button, input") || (X.size || (Qe = 0), X.set(t.pointerId, {
			x: t.clientX,
			y: t.clientY
		}), e.setPointerCapture(t.pointerId), Z = et(), Ze.reset(), Ze.addEvent(t), Object.assign(E, T), e.classList.add("espace-glisse"));
	}, { signal: b }), e.addEventListener("pointermove", (t) => {
		if (t.pointerType === "mouse") {
			let n = Ye(t);
			O.vx = n.x / k * 2 - 1, O.vy = n.y / A * 2 - 1, X.size || e.classList.toggle("espace-vise", w.ouvre && !!Xe(t));
		}
		let n = X.get(t.pointerId);
		if (!n) return;
		let r = $e();
		n.x = t.clientX, n.y = t.clientY;
		let i = $e(), a = i.x - r.x, o = i.y - r.y;
		if (Qe += Math.hypot(t.movementX, t.movementY), Ze.addEvent(t), R()) E.z -= o * Y() * 2.4, z();
		else {
			E.x -= a * Y(), E.y -= o * Y();
			let e = et();
			e && Z && (E.z += Math.log(e / Z) * he), Z = e;
		}
		B();
	}, { signal: b });
	let tt = (t) => {
		if (!X.delete(t.pointerId) || (Z = et(), X.size) || (e.classList.remove("espace-glisse"), t.type === "pointercancel")) return;
		if (Qe < 6) {
			let e = w.ouvre ? Xe(t) : null;
			e && Ge(e.pose.photo, e.pose, !0);
			return;
		}
		if (C.matches) return R() ? W(h(T.z + i, M), !0) : void 0;
		let [n, r] = Ze.get(t.timeStamp);
		D = .06 + .5 * w.inertie, R() ? (E.z = T.z - r * Y() * 2.4 * D, z(), W(h(E.z + i, M), !0)) : (E.x = T.x - n * Y() * D, E.y = T.y - r * Y() * D);
	};
	e.addEventListener("pointerup", tt, { signal: b }), e.addEventListener("pointercancel", tt, { signal: b }), e.addEventListener("pointerleave", () => e.classList.remove("espace-vise"), { signal: b });
	let Q, nt = 0;
	e.addEventListener("wheel", (e) => {
		let t = e.ctrlKey || e.metaKey;
		if (!t && !je() || w.capture === "non") return;
		e.preventDefault();
		let n = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? A : 1, r = (t ? -e.deltaY * 4 : e.deltaY) * n / 100;
		if (C.matches && R()) {
			if (nt += r * w.vitesse, Math.abs(nt) < .8) return;
			W(h(T.z + i, M) + Math.sign(nt), !0), nt = 0;
		} else E.z += s(r, -4, 4) * .95 * w.vitesse, !R() && Math.abs(e.deltaX) > Math.abs(e.deltaY) && (E.x += e.deltaX * n / 100), z(), D = .08 + .2 * w.inertie, C.matches && B(), clearTimeout(Q), Q = R() ? setTimeout(() => {
			Q = void 0, W(h(E.z + i, M), !0);
		}, 260) : void 0;
	}, {
		passive: !1,
		signal: b
	});
	let rt = {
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
		if (!(t.ctrlKey || t.metaKey || t.altKey || G.open) && (t.target === e || t.target === U)) {
			if (R()) {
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
					t.preventDefault(), clearTimeout(Q), Q = void 0, W(h(T.z + i, M) + e, !1);
					return;
				}
			} else if (rt[t.code]) {
				t.preventDefault(), L.add(t.code);
				return;
			}
			if (w.ouvre && (t.key === "Enter" || t.key === " ")) {
				t.preventDefault(), Je = !0;
				let e = it();
				e && Ge(e.pose.photo, e.pose, !1);
			}
		}
	}, { signal: b }), addEventListener("keyup", (e) => L.delete(e.code), { signal: b }), addEventListener("blur", () => L.clear(), { signal: b });
	let it = () => {
		let e = null, t = Infinity;
		for (let n of I) {
			if (n.opacite < .6) continue;
			let r = Math.hypot(n.cadre.x + n.cadre.l / 2 - k / 2, n.cadre.y + n.cadre.h / 2 - A / 2) - n.cadre.h * .4;
			r < t && (t = r, e = n);
		}
		return e;
	}, at = (t) => {
		let r = $.woke ? 1 / 60 : s((t - Oe) / 1e3, 0, .05);
		if (Oe = t, !De || !S.width) return;
		if (L.size && !G.open) {
			let e = 3.4 * w.vitesse * r;
			for (let t of L) {
				let n = rt[t];
				E.x += n[0] * e, E.y += n[1] * e, E.z += n[2] * e * 1.6;
			}
			B();
		}
		let i = 1 - Math.exp(-r / D);
		for (let e of [
			"x",
			"y",
			"z"
		]) T[e] += (E[e] - T[e]) * i, Math.abs(E[e] - T[e]) < 1e-4 && (T[e] = E[e]);
		let a = C.matches || G.open ? 0 : .14 * n(), o = 1 - Math.exp(-r / .25);
		O.x += (O.vx * a - O.x) * o, O.y += (O.vy * a - O.y) * o, N += (+(F >= 0) - N) * (1 - Math.exp(-r / .11)), Math.abs(N - +(F >= 0)) < .004 && (N = +(F >= 0));
		for (let e of P) e.t = s(e.t + (e.but ? 1 : -1.25) * r * 1e3 / ge);
		P = P.filter((e) => e.but || e.t > 0), We();
		for (let e = 0; e < g.length; e++) be[e] && (x[e] = Math.min(1, x[e] + r / .5));
		let c = {
			x: T.x + O.x,
			y: T.y + O.y,
			z: T.z
		}, u = k / A, d = R() ? M.flatMap((e, t) => e.z > c.z && e.z < c.z + w.profondeur ? [f(e, t, g[e.photo].ratio, u)] : []).reverse() : ee(c, u, g.length, w, 404);
		R() && Fe();
		let te = (e) => P.some((t) => t.pose.photo === e.photo && t.pose.x === e.x && t.pose.y === e.y && t.pose.z === e.z);
		I = [];
		let m = 0, h = (e, t, n, r, i = 0) => {
			m !== de && xe.set([
				e.x * j,
				e.y * j,
				e.l * j,
				e.h * j,
				y.couches[t] ?? 0,
				n,
				r,
				i * j
			], m++ * fe);
		};
		for (let e of d) {
			let t = ne(e, g[e.photo].ratio, c, k, A);
			if (t.x > k || t.y > A || t.x + t.l < 0 || t.y + t.h < 0) continue;
			let n = p(e.z - c.z, w.profondeur) * x[e.photo];
			I.push({
				pose: e,
				cadre: t,
				opacite: n
			});
		}
		let re = w.ouvre && !G.open && e.matches(":focus-visible") ? it() : null;
		for (let e of I) e.opacite < .004 || te(e.pose) || h(e.cadre, e.pose.photo, e.opacite * (1 - .94 * N), N * 3, e === re ? 3 : 0);
		for (let e of P) {
			let t = ne(e.pose, g[e.pose.photo].ratio, c, k, A), n = e.pose.z - c.z, r = 1 - (1 - e.t) ** 3, i = n > .4, a = x[e.pose.photo] * (i ? p(n, w.profondeur) * (1 - r) + r : r);
			ke && h(i ? l(t, ke, r) : ke, e.pose.photo, a, 0);
		}
		if ($.idem(xe.subarray(0, m * fe), [
			S.width,
			S.height,
			m
		])) return;
		_.queue.writeBuffer(Ce, 0, new Float32Array([
			S.width,
			S.height,
			0,
			0
		])), m && _.queue.writeBuffer(Se, 0, xe, 0, m * fe);
		let ie = _.createCommandEncoder({ label: "espace" }), v = ie.beginRenderPass({ colorAttachments: [{
			view: Ee.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		m && (v.setPipeline(ce), v.setBindGroup(0, Te()), v.draw(4, m)), v.end(), _.queue.submit([ie.finish()]);
	}, ot = () => {
		let t = w.mode;
		w = d(e.dataset), M = w.mode === "annees" ? re(g.map((e) => e.annee)) : [], G.open && !w.ouvre && q(!1), R() ? (H.isConnected || (e.append(V, H), Pe()), t === w.mode && S.isConnected || Object.assign(E, {
			x: 0,
			y: 0,
			z: M[0].z - i
		}), z()) : (V.remove(), H.remove()), t !== w.mode && B(), e.classList.toggle("espace-page", !je()), $.wake();
	}, st = new ResizeObserver(() => {
		let t = e.clientWidth, n = e.clientHeight;
		if (!t || !n) return;
		let r = k < 600;
		k = t, A = n, j = Math.min(devicePixelRatio || 1, 2), S.width = Math.min(_.limits.maxTextureDimension2D, Math.round(k * j)), S.height = Math.min(_.limits.maxTextureDimension2D, Math.round(A * j)), R() && r !== k < 600 && Pe(), Ue(), e.classList.toggle("espace-page", !je()), $.invalidate();
	}), ct = new IntersectionObserver(([e]) => {
		De = !!e?.isIntersecting, $.wake();
	}), $ = ue(at, e);
	return k = e.clientWidth || 1, A = e.clientHeight || 1, ot(), B(), e.prepend(S), document.body.append(G), e.classList.add("espace-pret"), st.observe(e), ct.observe(e), {
		regler: ot,
		ouvrir(e) {
			w.ouvre && g[e] && Ge(e, Ke(e), !1);
		},
		fermer: () => q(!1),
		aller(e) {
			let t = M.findIndex((t) => t.photo === e);
			t >= 0 && W(t, !1);
		},
		etat: () => ({
			camera: { ...T },
			posee: Q === void 0 && T.x === E.x && T.y === E.y && T.z === E.z,
			vues: I.map((e) => ({
				photo: e.pose.photo,
				cadre: e.cadre,
				opacite: e.opacite
			}))
		}),
		stop() {
			le.abort(), clearTimeout(Q), $.stop(), st.disconnect(), ct.disconnect(), G.open && G.close();
			for (let e of [
				S,
				G,
				V,
				H
			]) e.remove();
			e.classList.remove("espace-pret", "espace-page", "espace-glisse", "espace-vise", "espace-fondu"), y.rendre(), Se.destroy(), Ce.destroy();
		}
	};
}
export { x as espace };
