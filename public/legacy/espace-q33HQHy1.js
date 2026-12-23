import { r as e, t } from "./device-DYNslaKn.js";
import { n } from "./motion-scale-CiVTIQ_0.js";
import { a as r } from "./gesture-CMJZ6oxw.js";
import { LECTURE as i, TAN as a, anneeA as o, borner as s, contenir as c, entre as l, lireAnnee as u, lireReglages as d, poseDuTemps as f, posesVisibles as ee, presence as p, profondeurDe as te, projeter as ne, reperes as m, stationProche as h, stations as re } from "./espace-CAFhXVgC.js";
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
var y = [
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
], b = 30, ce = 3e3;
function x(e, t) {
	for (let n = 0; n < t.length; n++) e = Math.imul(e ^ (Math.round(t[n] * 256) | 0), 16777619);
	return e >>> 0;
}
function le(e, t) {
	let n = 0, r = 0, i = -1, a = !0, o = !1, s = !1, c = !1, l = !1, u = 0, d = -1, f = (t) => {
		if (n = 0, !s && (o = !1, e(t), l = !1, !s && (o || r++, !n))) {
			if (d >= 0) {
				let e = d;
				d = -1, u = setTimeout(() => {
					u = 0, s || n || (l = !0, n = requestAnimationFrame(f));
				}, e);
			} else r < b ? n = requestAnimationFrame(f) : c = !0;
		}
	}, ee = () => {
		c && (l = !0), c = !1, n = requestAnimationFrame(f);
	}, p = () => {
		r = 0, d = -1, u && (clearTimeout(u), u = 0, l = !0), !n && !s && ee();
	};
	for (let e of y) addEventListener(e, p, {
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
	}, ce);
	return n = requestAnimationFrame(f), {
		idem(e, t = []) {
			o = !0;
			let n = x(x(2166136261, e), t);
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
			for (let e of y) removeEventListener(e, p, { capture: !0 });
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
var ue = 420, de = 8, fe = 512, pe = 7, me = 4, he = 480, ge = "\nstruct Photo {\n  cadre: vec4f,   // coin haut gauche, largeur, hauteur (px)\n  aspect: vec4f,  // couche, opacité, flou (niveaux), liseré (px)\n};\n@group(0) @binding(0) var<uniform> taille: vec4f;\n@group(0) @binding(1) var<storage, read> photos: array<Photo>;\n@group(0) @binding(2) var lisse: sampler;\n@group(0) @binding(3) var planche: texture_2d_array<f32>;\n\nstruct Sortie {\n  @builtin(position) position: vec4f,\n  @location(0) uv: vec2f,\n  @location(1) px: vec2f,\n  @location(2) @interpolate(flat) rang: u32,\n};\n\n@vertex fn sommet(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Sortie {\n  let p = photos[i];\n  let coin = vec2f(f32(v & 1u), f32(v >> 1u));\n  // Un pixel et demi de marge : le bord est lissé au fragment.\n  let marge = 1.5 + p.aspect.w;\n  let px = coin * (p.cadre.zw + 2.0 * marge) - marge;\n  let ecran = (p.cadre.xy + px) / taille.xy;\n  var s: Sortie;\n  s.position = vec4f(ecran.x * 2.0 - 1.0, 1.0 - ecran.y * 2.0, 0.0, 1.0);\n  s.uv = px / p.cadre.zw;\n  s.px = px;\n  s.rang = i;\n  return s;\n}\n\nfn couvre(px: vec2f, l: vec2f, marge: f32) -> f32 {\n  let d = min(px + marge, l + marge - px);\n  return clamp(d.x + 0.5, 0.0, 1.0) * clamp(d.y + 0.5, 0.0, 1.0);\n}\n\n@fragment fn couleur(s: Sortie) -> @location(0) vec4f {\n  let p = photos[s.rang];\n  let c = textureSampleBias(planche, lisse, clamp(s.uv, vec2f(0.0), vec2f(1.0)), i32(p.aspect.x), p.aspect.z).rgb;\n  let image = couvre(s.px, p.cadre.zw, 0.0);\n  let tout = couvre(s.px, p.cadre.zw, p.aspect.w);\n  let a = tout * p.aspect.y;\n  return vec4f(mix(vec3f(0.0), c, image) * a, a);\n}\n", _e = {
	avant: "<path d=\"M15 5l-7 7 7 7\"/>",
	apres: "<path d=\"M9 5l7 7-7 7\"/>",
	fermer: "<path d=\"M6 6l12 12M18 6L6 18\"/>"
}, ve = (e, t) => `<button type="button" aria-label="${e}" title="${e}"><svg viewBox="0 0 24 24" aria-hidden="true">${t}</svg></button>`, S = (t, n, r, i) => e(() => ye(t, n), r, i);
async function ye(e, ie) {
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
		code: ge
	}), oe = {
		srcFactor: "one",
		dstFactor: "one-minus-src-alpha"
	}, y = await _.createRenderPipelineAsync({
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
	}), b = await se(_, g.slice(0, 1).map((e) => e.img), fe, fe, pe), ce = new AbortController(), { signal: x } = ce, S = new Float32Array(g.length), ye = g.map((e, t) => t === 0);
	g.slice(1).forEach((e, t) => {
		b.ajouter([e.img], Math.max(0, g.length - 2)).then(() => {
			ye[t + 1] = !0, $.wake();
		}, (e) => console.warn("[presse] espace : photo absente", e));
	});
	let be = new Float32Array(ue * de), xe = _.createBuffer({
		label: "espace-photos",
		size: be.byteLength,
		usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
	}), Se = _.createBuffer({
		label: "espace-taille",
		size: 16,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	}), Ce = _.createSampler({
		magFilter: "linear",
		minFilter: "linear",
		mipmapFilter: "linear"
	}), we = b.lier((e) => _.createBindGroup({
		layout: y.getBindGroupLayout(0),
		entries: [
			{
				binding: 0,
				resource: { buffer: Se }
			},
			{
				binding: 1,
				resource: { buffer: xe }
			},
			{
				binding: 2,
				resource: Ce
			},
			{
				binding: 3,
				resource: e
			}
		]
	})), C = document.createElement("canvas");
	C.className = "espace-toile", C.setAttribute("aria-hidden", "true");
	let Te = C.getContext("webgpu");
	Te.configure({
		device: _,
		format: v,
		alphaMode: "premultiplied"
	});
	let w = matchMedia("(prefers-reduced-motion: reduce)"), T = d(e.dataset), E = {
		x: 0,
		y: 0,
		z: 0
	}, D = {
		x: 0,
		y: 0,
		z: 0
	}, O = .14, k = {
		x: 0,
		y: 0,
		vx: 0,
		vy: 0
	}, A = 1, j = 1, M = 1, Ee = !0, De = 0, N = [], P = 0, F = [], I = -1, Oe = null, L = [], ke = (e) => {
		for (let t = L.length - 1; t >= 0; t--) if (e(L[t])) return L[t];
		return null;
	}, R = /* @__PURE__ */ new Set(), z = () => T.mode === "annees" && N.length > 0, Ae = () => T.capture === "oui" || T.capture === "auto" && document.documentElement.scrollHeight <= innerHeight + 4, je = () => {
		z() && (D.z = s(D.z, N[0].z - i, N.at(-1).z - i));
	}, B = () => Object.assign(E, D), V = document.createElement("p");
	V.className = "espace-an", V.setAttribute("aria-hidden", "true");
	let H = document.createElement("div");
	H.className = "espace-temps";
	let U = document.createElement("input"), Me = NaN, Ne = -1;
	function Pe() {
		let e = N[0].annee, t = N.at(-1).annee, n = (n) => `left:${((n - e) / Math.max(1, t - e) * 100).toFixed(2)}%`;
		H.innerHTML = `<div aria-hidden="true">${N.map((e) => `<i style="${n(e.annee)}"></i>`).join("")}${m(e, t, A < 600 ? 5 : 8).map((e) => `<small style="${n(e)}">${e}</small>`).join("")}<b><span></span></b></div>`, Object.assign(U, {
			type: "range",
			min: String(e),
			max: String(t),
			step: "1"
		}), U.setAttribute("aria-label", "Année"), H.append(U), Me = NaN, Ne = -1;
	}
	let Fe = () => {
		let t = E.z + i, n = o(t, N), r = h(t, N);
		if (n !== Me) {
			Me = n, V.textContent = String(n), H.querySelector("b span").textContent = String(n), U.value = String(n);
			let e = N[0].annee;
			H.style.setProperty("--espace-t", ((n - e) / Math.max(1, N.at(-1).annee - e)).toFixed(4));
		}
		if (r !== Ne) {
			Ne = r;
			let t = N[r];
			U.setAttribute("aria-valuetext", `${t.annee}, ${g[t.photo].titre}`), e.dispatchEvent(new CustomEvent("espace:change", {
				bubbles: !0,
				detail: {
					index: t.photo,
					annee: t.annee
				}
			}));
		}
	}, W = (e, t) => {
		D.z = N[s(e, 0, N.length - 1)].z - i, O = .3, t ? w.matches && Ie(B) : B(), $.wake();
	};
	U.addEventListener("input", () => {
		D.z = te(Number(U.value), N) - i, O = .16, w.matches && B(), $.wake();
	}, { signal: x }), U.addEventListener("change", () => W(h(D.z + i, N), !0), { signal: x }), H.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal: x });
	function Ie(t) {
		e.classList.add("espace-fondu"), t(), requestAnimationFrame(() => requestAnimationFrame(() => e.classList.remove("espace-fondu")));
	}
	let G = document.createElement("dialog");
	G.className = "espace-fiche", G.innerHTML = `<div class="espace-fiche-photo"></div><div class="espace-fiche-cote"><div class="espace-fiche-texte" tabindex="-1"></div><div class="espace-fiche-outils">${ve("Photo précédente", _e.avant)}${ve("Photo suivante", _e.apres)}${ve("Fermer", _e.fermer)}</div></div>`;
	let Le = G.querySelector(".espace-fiche-photo"), Re = G.querySelector(".espace-fiche-texte"), [ze, Be, Ve] = [...G.querySelectorAll("button")], K = null, He = !1, Ue = () => {
		if (I < 0 || !K) return;
		let t = Le.getBoundingClientRect(), n = e.getBoundingClientRect(), r = c(g[I].ratio, {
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
		}), Oe = {
			...r,
			x: r.x + t.left - n.left,
			y: r.y + t.top - n.top
		};
	}, We = () => {
		let e = F.find((e) => e.but === 1);
		He && (!e || e.t === 1) && K?.classList.add("espace-la");
	};
	function Ge(t, n, r) {
		let i = g[t];
		I = t;
		let a = r && !w.matches;
		G.classList.toggle("espace-anime", r);
		for (let e of F) e.but = 0;
		if (a || (F = []), n) {
			let e = F.find((e) => e.pose.photo === n.photo && e.pose.x === n.x && e.pose.z === n.z);
			e ? e.but = 1 : F.push({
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
		if (Re.scrollTop = 0, G.setAttribute("aria-label", i.titre), G.open || G.showModal(), Re.focus({ preventScroll: !0 }), Ue(), a || (P = 1), z()) {
			let e = N.findIndex((e) => e.photo === t);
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
		if (z()) {
			let t = N.findIndex((t) => t.photo === e);
			return t < 0 ? null : f(N[t], t, g[e].ratio, A / j);
		}
		return ke((t) => t.pose.photo === e && t.opacite > .2)?.pose ?? null;
	}, qe = (e, t) => {
		if (I < 0) return;
		let n = z() ? N.map((e) => e.photo) : g.map((e, t) => t), r = n[(n.indexOf(I) + e + n.length) % n.length];
		Ge(r, Ke(r), t);
	}, Je = !1, q = (e) => {
		if (!(I < 0)) {
			if (I = -1, K = null, e && !w.matches) for (let e of F) e.but = 0;
			else F = [], e || (P = 0);
			G.open && G.close(), Le.replaceChildren(), $.wake();
		}
	};
	ze.addEventListener("click", (e) => qe(-1, e.detail > 0), { signal: x }), Be.addEventListener("click", (e) => qe(1, e.detail > 0), { signal: x }), Ve.addEventListener("click", (e) => q(e.detail > 0), { signal: x }), G.addEventListener("cancel", (e) => {
		e.preventDefault(), q(!Je);
	}, { signal: x }), G.addEventListener("close", () => {
		G.open || q(!1);
	}, { signal: x }), G.addEventListener("keydown", (e) => {
		Je = !0, (e.key === "ArrowRight" || e.key === "ArrowLeft") && (e.preventDefault(), qe(e.key === "ArrowRight" ? 1 : -1, !1));
	}, { signal: x });
	let J = null;
	G.addEventListener("pointerdown", (e) => {
		Je = !1;
		let t = e.target;
		J = !e.isPrimary || Ye() || t.closest(".espace-fiche-cote") ? null : {
			x: e.clientX,
			y: e.clientY,
			hors: !t.closest("img")
		};
	}, { signal: x }), G.addEventListener("pointerup", (e) => {
		if (!J) return;
		let t = e.clientX - J.x, n = e.clientY - J.y, { hors: r } = J;
		J = null, Math.abs(t) > 50 && Math.abs(t) > Math.abs(n) ? qe(t < 0 ? 1 : -1, !0) : r && Math.hypot(t, n) < 8 && q(!0);
	}, { signal: x });
	let Ye = () => (visualViewport?.scale ?? 1) > 1.01;
	visualViewport?.addEventListener("resize", () => {
		for (let t of [e, G]) t.classList.toggle("espace-agrandie", Ye());
	}, { signal: x });
	let Xe = (t) => {
		let n = e.getBoundingClientRect();
		return {
			x: t.clientX - n.left,
			y: t.clientY - n.top
		};
	}, Ze = (e) => {
		let t = Xe(e);
		return ke(({ cadre: e, opacite: n }) => n > .25 && t.x >= e.x && t.x <= e.x + e.l && t.y >= e.y && t.y <= e.y + e.h);
	}, Y = () => me * a * 2 / j, X = /* @__PURE__ */ new Map(), Qe = new r(), $e = 0, Z = 0, et = () => {
		let e = [...X.values()];
		return {
			x: e.reduce((e, t) => e + t.x, 0) / e.length,
			y: e.reduce((e, t) => e + t.y, 0) / e.length
		};
	}, tt = () => {
		let [e, t] = [...X.values()];
		return e && t ? Math.hypot(e.x - t.x, e.y - t.y) : 0;
	};
	e.addEventListener("pointerdown", (t) => {
		t.button !== 0 || t.target.closest("a, button, input") || t.pointerType === "touch" && Ye() || (X.size || ($e = 0), X.set(t.pointerId, {
			x: t.clientX,
			y: t.clientY
		}), e.setPointerCapture(t.pointerId), Z = tt(), Qe.reset(), Qe.addEvent(t), Object.assign(D, E), e.classList.add("espace-glisse"));
	}, { signal: x }), e.addEventListener("pointermove", (t) => {
		if (t.pointerType === "mouse") {
			let n = Xe(t);
			k.vx = n.x / A * 2 - 1, k.vy = n.y / j * 2 - 1, X.size || e.classList.toggle("espace-vise", T.ouvre && !!Ze(t));
		}
		let n = X.get(t.pointerId);
		if (!n) return;
		let r = et();
		n.x = t.clientX, n.y = t.clientY;
		let i = et(), a = i.x - r.x, o = i.y - r.y;
		if ($e += Math.hypot(t.movementX, t.movementY), Qe.addEvent(t), z()) D.z -= o * Y() * 2.4, je();
		else {
			D.x -= a * Y(), D.y -= o * Y();
			let e = tt();
			e && Z && (D.z += Math.log(e / Z) * me), Z = e;
		}
		B();
	}, { signal: x });
	let nt = (t) => {
		if (!X.delete(t.pointerId) || (Z = tt(), X.size) || (e.classList.remove("espace-glisse"), t.type === "pointercancel")) return;
		if ($e < 6) {
			let e = T.ouvre ? Ze(t) : null;
			e && Ge(e.pose.photo, e.pose, !0);
			return;
		}
		if (w.matches) return z() ? W(h(E.z + i, N), !0) : void 0;
		let [n, r] = Qe.get(t.timeStamp);
		O = .06 + .5 * T.inertie, z() ? (D.z = E.z - r * Y() * 2.4 * O, je(), W(h(D.z + i, N), !0)) : (D.x = E.x - n * Y() * O, D.y = E.y - r * Y() * O);
	};
	e.addEventListener("pointerup", nt, { signal: x }), e.addEventListener("pointercancel", nt, { signal: x }), e.addEventListener("pointerleave", () => e.classList.remove("espace-vise"), { signal: x });
	let Q, rt = 0;
	e.addEventListener("wheel", (e) => {
		let t = e.ctrlKey || e.metaKey;
		if (!t && !Ae() || T.capture === "non") return;
		e.preventDefault();
		let n = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? j : 1, r = (t ? -e.deltaY * 4 : e.deltaY) * n / 100;
		if (w.matches && z()) {
			if (rt += r * T.vitesse, Math.abs(rt) < .8) return;
			W(h(E.z + i, N) + Math.sign(rt), !0), rt = 0;
		} else D.z += s(r, -4, 4) * .95 * T.vitesse, !z() && Math.abs(e.deltaX) > Math.abs(e.deltaY) && (D.x += e.deltaX * n / 100), je(), O = .08 + .2 * T.inertie, w.matches && B(), clearTimeout(Q), Q = z() ? setTimeout(() => {
			Q = void 0, W(h(D.z + i, N), !0);
		}, 260) : void 0;
	}, {
		passive: !1,
		signal: x
	});
	let it = {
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
			if (z()) {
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
					t.preventDefault(), clearTimeout(Q), Q = void 0, W(h(E.z + i, N) + e, !1);
					return;
				}
			} else if (it[t.code]) {
				t.preventDefault(), R.add(t.code);
				return;
			}
			if (T.ouvre && (t.key === "Enter" || t.key === " ")) {
				t.preventDefault(), Je = !0;
				let e = at();
				e && Ge(e.pose.photo, e.pose, !1);
			}
		}
	}, { signal: x }), addEventListener("keyup", (e) => R.delete(e.code), { signal: x }), addEventListener("blur", () => R.clear(), { signal: x });
	let at = () => {
		let e = null, t = Infinity;
		for (let n of L) {
			if (n.opacite < .6) continue;
			let r = Math.hypot(n.cadre.x + n.cadre.l / 2 - A / 2, n.cadre.y + n.cadre.h / 2 - j / 2) - n.cadre.h * .4;
			r < t && (t = r, e = n);
		}
		return e;
	}, ot = (t) => {
		let r = $.woke ? 1 / 60 : s((t - De) / 1e3, 0, .05);
		if (De = t, !Ee || !C.width) return;
		if (R.size && !G.open) {
			let e = 3.4 * T.vitesse * r;
			for (let t of R) {
				let n = it[t];
				D.x += n[0] * e, D.y += n[1] * e, D.z += n[2] * e * 1.6;
			}
			B();
		}
		let i = 1 - Math.exp(-r / O);
		for (let e of [
			"x",
			"y",
			"z"
		]) E[e] += (D[e] - E[e]) * i, Math.abs(D[e] - E[e]) < 1e-4 && (E[e] = D[e]);
		let a = w.matches || G.open ? 0 : .14 * n(), o = 1 - Math.exp(-r / .25);
		k.x += (k.vx * a - k.x) * o, k.y += (k.vy * a - k.y) * o, P += (+(I >= 0) - P) * (1 - Math.exp(-r / .11)), Math.abs(P - +(I >= 0)) < .004 && (P = +(I >= 0));
		for (let e of F) e.t = s(e.t + (e.but ? 1 : -1.25) * r * 1e3 / he);
		F = F.filter((e) => e.but || e.t > 0), We();
		for (let e = 0; e < g.length; e++) ye[e] && (S[e] = Math.min(1, S[e] + r / .5));
		let c = {
			x: E.x + k.x,
			y: E.y + k.y,
			z: E.z
		}, u = A / j, d = z() ? N.flatMap((e, t) => e.z > c.z && e.z < c.z + T.profondeur ? [f(e, t, g[e.photo].ratio, u)] : []).reverse() : ee(c, u, g.length, T, 404);
		z() && Fe();
		let te = (e) => F.some((t) => t.pose.photo === e.photo && t.pose.x === e.x && t.pose.y === e.y && t.pose.z === e.z);
		L = [];
		let m = 0, h = (e, t, n, r, i = 0) => {
			m !== ue && be.set([
				e.x * M,
				e.y * M,
				e.l * M,
				e.h * M,
				b.couches[t] ?? 0,
				n,
				r,
				i * M
			], m++ * de);
		};
		for (let e of d) {
			let t = ne(e, g[e.photo].ratio, c, A, j);
			if (t.x > A || t.y > j || t.x + t.l < 0 || t.y + t.h < 0) continue;
			let n = p(e.z - c.z, T.profondeur) * S[e.photo];
			L.push({
				pose: e,
				cadre: t,
				opacite: n
			});
		}
		let re = T.ouvre && !G.open && e.matches(":focus-visible") ? at() : null;
		for (let e of L) e.opacite < .004 || te(e.pose) || h(e.cadre, e.pose.photo, e.opacite * (1 - .94 * P), P * 3, e === re ? 3 : 0);
		for (let e of F) {
			let t = ne(e.pose, g[e.pose.photo].ratio, c, A, j), n = e.pose.z - c.z, r = 1 - (1 - e.t) ** 3, i = n > .4, a = S[e.pose.photo] * (i ? p(n, T.profondeur) * (1 - r) + r : r);
			Oe && h(i ? l(t, Oe, r) : Oe, e.pose.photo, a, 0);
		}
		if ($.idem(be.subarray(0, m * de), [
			C.width,
			C.height,
			m
		])) return;
		_.queue.writeBuffer(Se, 0, new Float32Array([
			C.width,
			C.height,
			0,
			0
		])), m && _.queue.writeBuffer(xe, 0, be, 0, m * de);
		let ie = _.createCommandEncoder({ label: "espace" }), v = ie.beginRenderPass({ colorAttachments: [{
			view: Te.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		m && (v.setPipeline(y), v.setBindGroup(0, we()), v.draw(4, m)), v.end(), _.queue.submit([ie.finish()]);
	}, st = () => {
		let t = T.mode;
		T = d(e.dataset), N = T.mode === "annees" ? re(g.map((e) => e.annee)) : [], G.open && !T.ouvre && q(!1), z() ? (H.isConnected || (e.append(V, H), Pe()), t === T.mode && C.isConnected || Object.assign(D, {
			x: 0,
			y: 0,
			z: N[0].z - i
		}), je()) : (V.remove(), H.remove()), t !== T.mode && B(), e.classList.toggle("espace-page", !Ae()), $.wake();
	}, ct = new ResizeObserver(() => {
		let t = e.clientWidth, n = e.clientHeight;
		if (!t || !n) return;
		let r = A < 600;
		A = t, j = n, M = Math.min(devicePixelRatio || 1, 2), C.width = Math.min(_.limits.maxTextureDimension2D, Math.round(A * M)), C.height = Math.min(_.limits.maxTextureDimension2D, Math.round(j * M)), z() && r !== A < 600 && Pe(), Ue(), e.classList.toggle("espace-page", !Ae()), $.invalidate();
	}), lt = new IntersectionObserver(([e]) => {
		Ee = !!e?.isIntersecting, $.wake();
	}), $ = le(ot, e);
	return A = e.clientWidth || 1, j = e.clientHeight || 1, st(), B(), e.prepend(C), document.body.append(G), e.classList.add("espace-pret"), ct.observe(e), lt.observe(e), {
		regler: st,
		ouvrir(e) {
			T.ouvre && g[e] && Ge(e, Ke(e), !1);
		},
		fermer: () => q(!1),
		aller(e) {
			let t = N.findIndex((t) => t.photo === e);
			t >= 0 && W(t, !1);
		},
		etat: () => ({
			camera: { ...E },
			posee: Q === void 0 && E.x === D.x && E.y === D.y && E.z === D.z,
			vues: L.map((e) => ({
				photo: e.pose.photo,
				cadre: e.cadre,
				opacite: e.opacite
			}))
		}),
		stop() {
			ce.abort(), clearTimeout(Q), $.stop(), ct.disconnect(), lt.disconnect(), G.open && G.close();
			for (let e of [
				C,
				G,
				V,
				H
			]) e.remove();
			e.classList.remove("espace-pret", "espace-page", "espace-glisse", "espace-vise", "espace-fondu", "espace-agrandie"), b.rendre(), xe.destroy(), Se.destroy();
		}
	};
}
export { S as espace };
