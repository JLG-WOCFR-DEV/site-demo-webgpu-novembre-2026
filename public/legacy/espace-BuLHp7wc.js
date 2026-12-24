import { r as e, t } from "./device-DYNslaKn.js";
import { n, t as r } from "./decoder-BROE5j8B.js";
import { r as i, t as a } from "./rythme-DczKDj2j.js";
import { n as o } from "./motion-scale-CiVTIQ_0.js";
import { a as s } from "./gesture-CMJZ6oxw.js";
import { LECTURE as c, TAN as l, anneeA as u, borner as d, contenir as f, entre as p, lireAnnee as m, lireReglages as h, poseDuTemps as g, posesVisibles as ee, presence as _, profondeurDe as v, projeter as te, reperes as ne, stationProche as y, stations as b } from "./espace-aBEuNN3I.js";
// src/gpu/planche.ts
function re(e) {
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
var ie = [
	768,
	512,
	4
];
async function ae(e, t, n, r, i, a) {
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
async function oe(e, t, i, a, o, s) {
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
	let i = (e) => t === ie[0] && n === ie[1] && r <= ie[2] ? e.dataset.glMips : void 0, a = (i) => e.createTexture({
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
			s && await ae(e, o, s, t, n, r).catch(() => !1) || await oe(e, o, a, t, n, r);
		}
	};
}
var x = /* @__PURE__ */ new WeakMap();
async function ce(e, t, n = 768, r = 512, i = 4) {
	let a = x.get(e) ?? /* @__PURE__ */ new Map();
	x.set(e, a);
	let o = `${n}x${r}x${i}`, s = a.get(o) ?? re(se(e, n, r, i));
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
function w(e, t) {
	for (let n = 0; n < t.length; n++) e = Math.imul(e ^ (Math.round(t[n] * 256) | 0), 16777619);
	return e >>> 0;
}
function ue(e, t) {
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
			let n = w(w(2166136261, e), t);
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
var de = 420, fe = 8, pe = 512, me = 7, he = 4, ge = 480, _e = "\nstruct Photo {\n  cadre: vec4f,   // coin haut gauche, largeur, hauteur (px)\n  aspect: vec4f,  // couche, opacité, flou (niveaux), liseré (px)\n};\n@group(0) @binding(0) var<uniform> taille: vec4f;\n@group(0) @binding(1) var<storage, read> photos: array<Photo>;\n@group(0) @binding(2) var lisse: sampler;\n@group(0) @binding(3) var planche: texture_2d_array<f32>;\n\nstruct Sortie {\n  @builtin(position) position: vec4f,\n  @location(0) uv: vec2f,\n  @location(1) px: vec2f,\n  @location(2) @interpolate(flat) rang: u32,\n};\n\n@vertex fn sommet(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Sortie {\n  let p = photos[i];\n  let coin = vec2f(f32(v & 1u), f32(v >> 1u));\n  // Un pixel et demi de marge : le bord est lissé au fragment.\n  let marge = 1.5 + p.aspect.w;\n  let px = coin * (p.cadre.zw + 2.0 * marge) - marge;\n  let ecran = (p.cadre.xy + px) / taille.xy;\n  var s: Sortie;\n  s.position = vec4f(ecran.x * 2.0 - 1.0, 1.0 - ecran.y * 2.0, 0.0, 1.0);\n  s.uv = px / p.cadre.zw;\n  s.px = px;\n  s.rang = i;\n  return s;\n}\n\nfn couvre(px: vec2f, l: vec2f, marge: f32) -> f32 {\n  let d = min(px + marge, l + marge - px);\n  return clamp(d.x + 0.5, 0.0, 1.0) * clamp(d.y + 0.5, 0.0, 1.0);\n}\n\n@fragment fn couleur(s: Sortie) -> @location(0) vec4f {\n  let p = photos[s.rang];\n  let c = textureSampleBias(planche, lisse, clamp(s.uv, vec2f(0.0), vec2f(1.0)), i32(p.aspect.x), p.aspect.z).rgb;\n  let image = couvre(s.px, p.cadre.zw, 0.0);\n  let tout = couvre(s.px, p.cadre.zw, p.aspect.w);\n  let a = tout * p.aspect.y;\n  return vec4f(mix(vec3f(0.0), c, image) * a, a);\n}\n", ve = {
	avant: "<path d=\"M15 5l-7 7 7 7\"/>",
	apres: "<path d=\"M9 5l7 7-7 7\"/>",
	fermer: "<path d=\"M6 6l12 12M18 6L6 18\"/>"
}, ye = (e, t) => `<button type="button" aria-label="${e}" title="${e}"><svg viewBox="0 0 24 24" aria-hidden="true">${t}</svg></button>`, be = (t, n, r, i) => e(() => xe(t, n), r, i);
async function xe(e, n) {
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
	}), i = await t(), a = navigator.gpu.getPreferredCanvasFormat(), re = i.createShaderModule({
		label: "espace",
		code: _e
	}), ie = {
		srcFactor: "one",
		dstFactor: "one-minus-src-alpha"
	}, ae = await i.createRenderPipelineAsync({
		label: "espace",
		layout: "auto",
		vertex: {
			module: re,
			entryPoint: "sommet"
		},
		fragment: {
			module: re,
			entryPoint: "couleur",
			targets: [{
				format: a,
				blend: {
					color: ie,
					alpha: ie
				}
			}]
		},
		primitive: { topology: "triangle-strip" }
	}), oe = await ce(i, r.slice(0, 1).map((e) => e.img), pe, pe, me), se = new AbortController(), { signal: x } = se, S = new Float32Array(r.length), le = r.map((e, t) => t === 0);
	r.slice(1).forEach((e, t) => {
		oe.ajouter([e.img], Math.max(0, r.length - 2)).then(() => {
			le[t + 1] = !0, $.wake();
		}, (e) => console.warn("[presse] espace : photo absente", e));
	});
	let C = new Float32Array(de * fe), w = i.createBuffer({
		label: "espace-photos",
		size: C.byteLength,
		usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
	}), be = i.createBuffer({
		label: "espace-taille",
		size: 16,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
	}), xe = i.createSampler({
		magFilter: "linear",
		minFilter: "linear",
		mipmapFilter: "linear"
	}), Se = oe.lier((e) => i.createBindGroup({
		layout: ae.getBindGroupLayout(0),
		entries: [
			{
				binding: 0,
				resource: { buffer: be }
			},
			{
				binding: 1,
				resource: { buffer: w }
			},
			{
				binding: 2,
				resource: xe
			},
			{
				binding: 3,
				resource: e
			}
		]
	})), T = document.createElement("canvas");
	T.className = "espace-toile", T.setAttribute("aria-hidden", "true");
	let Ce = T.getContext("webgpu");
	Ce.configure({
		device: i,
		format: a,
		alphaMode: "premultiplied"
	});
	let E = matchMedia("(prefers-reduced-motion: reduce)"), D = h(e.dataset), O = {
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
	}, M = 1, N = 1, P = 1, we = !0, Te = 0, F = [], I = 0, L = [], R = -1, Ee = null, z = [], De = (e) => {
		for (let t = z.length - 1; t >= 0; t--) if (e(z[t])) return z[t];
		return null;
	}, Oe = /* @__PURE__ */ new Set(), B = () => D.mode === "annees" && F.length > 0, ke = () => D.capture === "oui" || D.capture === "auto" && document.documentElement.scrollHeight <= innerHeight + 4, Ae = () => {
		B() && (k.z = d(k.z, F[0].z - c, F.at(-1).z - c));
	}, V = () => Object.assign(O, k), H = document.createElement("p");
	H.className = "espace-an", H.setAttribute("aria-hidden", "true");
	let U = document.createElement("div");
	U.className = "espace-temps";
	let W = document.createElement("input"), je = NaN, Me = -1;
	function Ne() {
		let e = F[0].annee, t = F.at(-1).annee, n = (n) => `left:${((n - e) / Math.max(1, t - e) * 100).toFixed(2)}%`;
		U.innerHTML = `<div aria-hidden="true">${F.map((e) => `<i style="${n(e.annee)}"></i>`).join("")}${ne(e, t, M < 600 ? 5 : 8).map((e) => `<small style="${n(e)}">${e}</small>`).join("")}<b><span></span></b></div>`, Object.assign(W, {
			type: "range",
			min: String(e),
			max: String(t),
			step: "1"
		}), W.setAttribute("aria-label", "Année"), U.append(W), je = NaN, Me = -1;
	}
	let Pe = () => {
		let t = O.z + c, n = u(t, F), i = y(t, F);
		if (n !== je) {
			je = n, H.textContent = String(n), U.querySelector("b span").textContent = String(n), W.value = String(n);
			let e = F[0].annee;
			U.style.setProperty("--espace-t", ((n - e) / Math.max(1, F.at(-1).annee - e)).toFixed(4));
		}
		if (i !== Me) {
			Me = i;
			let t = F[i];
			W.setAttribute("aria-valuetext", `${t.annee}, ${r[t.photo].titre}`), e.dispatchEvent(new CustomEvent("espace:change", {
				bubbles: !0,
				detail: {
					index: t.photo,
					annee: t.annee
				}
			}));
		}
	}, G = (e, t) => {
		k.z = F[d(e, 0, F.length - 1)].z - c, A = .3, t ? E.matches && Fe(V) : V(), $.wake();
	};
	W.addEventListener("input", () => {
		k.z = v(Number(W.value), F) - c, A = .16, E.matches && V(), $.wake();
	}, { signal: x }), W.addEventListener("change", () => G(y(k.z + c, F), !0), { signal: x }), U.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal: x });
	function Fe(t) {
		e.classList.add("espace-fondu"), t(), requestAnimationFrame(() => requestAnimationFrame(() => e.classList.remove("espace-fondu")));
	}
	let K = document.createElement("dialog");
	K.className = "espace-fiche", K.innerHTML = `<div class="espace-fiche-photo"></div><div class="espace-fiche-cote"><div class="espace-fiche-texte" tabindex="-1"></div><div class="espace-fiche-outils">${ye("Photo précédente", ve.avant)}${ye("Photo suivante", ve.apres)}${ye("Fermer", ve.fermer)}</div></div>`;
	let Ie = K.querySelector(".espace-fiche-photo"), Le = K.querySelector(".espace-fiche-texte"), [Re, ze, Be] = [...K.querySelectorAll("button")], q = null, Ve = !1, He = () => {
		if (R < 0 || !q) return;
		let t = Ie.getBoundingClientRect(), n = e.getBoundingClientRect(), i = f(r[R].ratio, {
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
		}), Ee = {
			...i,
			x: i.x + t.left - n.left,
			y: i.y + t.top - n.top
		};
	}, Ue = () => {
		let e = L.find((e) => e.but === 1);
		Ve && (!e || e.t === 1) && q?.classList.add("espace-la");
	};
	function We(t, n, i) {
		let a = r[t];
		R = t;
		let o = i && !E.matches;
		K.classList.toggle("espace-anime", i);
		for (let e of L) e.but = 0;
		if (o || (L = []), n) {
			let e = L.find((e) => e.pose.photo === n.photo && e.pose.x === n.x && e.pose.z === n.z);
			e ? e.but = 1 : L.push({
				pose: n,
				t: +!o,
				but: 1
			});
		}
		let s = new Image();
		s.alt = a.img.alt, s.src = a.img.dataset.espaceGrand || a.img.currentSrc || a.img.src, Ve = !1, q = s, Ie.replaceChildren(s), s.decode().catch(() => void 0).then(() => {
			q === s && (Ve = !0, Ue());
		}), Le.replaceChildren(...a.legende ? [...a.legende.cloneNode(!0).childNodes] : [document.createTextNode(a.img.alt)]);
		for (let e of Le.querySelectorAll("[id]")) e.removeAttribute("id");
		if (Le.scrollTop = 0, K.setAttribute("aria-label", a.titre), K.open || K.showModal(), Le.focus({ preventScroll: !0 }), He(), o || (I = 1), B()) {
			let e = F.findIndex((e) => e.photo === t);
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
	let Ge = (e) => {
		if (B()) {
			let t = F.findIndex((t) => t.photo === e);
			return t < 0 ? null : g(F[t], t, r[e].ratio, M / N);
		}
		return De((t) => t.pose.photo === e && t.opacite > .2)?.pose ?? null;
	}, Ke = (e, t) => {
		if (R < 0) return;
		let n = B() ? F.map((e) => e.photo) : r.map((e, t) => t), i = n[(n.indexOf(R) + e + n.length) % n.length];
		We(i, Ge(i), t);
	}, qe = !1, J = (e) => {
		if (!(R < 0)) {
			if (R = -1, q = null, e && !E.matches) for (let e of L) e.but = 0;
			else L = [], e || (I = 0);
			K.open && K.close(), Ie.replaceChildren(), $.wake();
		}
	};
	Re.addEventListener("click", (e) => Ke(-1, e.detail > 0), { signal: x }), ze.addEventListener("click", (e) => Ke(1, e.detail > 0), { signal: x }), Be.addEventListener("click", (e) => J(e.detail > 0), { signal: x }), K.addEventListener("cancel", (e) => {
		e.preventDefault(), J(!qe);
	}, { signal: x }), K.addEventListener("close", () => {
		K.open || J(!1);
	}, { signal: x }), K.addEventListener("keydown", (e) => {
		qe = !0, (e.key === "ArrowRight" || e.key === "ArrowLeft") && (e.preventDefault(), Ke(e.key === "ArrowRight" ? 1 : -1, !1));
	}, { signal: x });
	let Y = null;
	K.addEventListener("pointerdown", (e) => {
		qe = !1;
		let t = e.target;
		Y = !e.isPrimary || Je() || t.closest(".espace-fiche-cote") ? null : {
			x: e.clientX,
			y: e.clientY,
			hors: !t.closest("img")
		};
	}, { signal: x }), K.addEventListener("pointerup", (e) => {
		if (!Y) return;
		let t = e.clientX - Y.x, n = e.clientY - Y.y, { hors: r } = Y;
		Y = null, Math.abs(t) > 50 && Math.abs(t) > Math.abs(n) ? Ke(t < 0 ? 1 : -1, !0) : r && Math.hypot(t, n) < 8 && J(!0);
	}, { signal: x });
	let Je = () => (visualViewport?.scale ?? 1) > 1.01;
	visualViewport?.addEventListener("resize", () => {
		for (let t of [e, K]) t.classList.toggle("espace-agrandie", Je());
	}, { signal: x });
	let Ye = (t) => {
		let n = e.getBoundingClientRect();
		return {
			x: t.clientX - n.left,
			y: t.clientY - n.top
		};
	}, Xe = (e) => {
		let t = Ye(e);
		return De(({ cadre: e, opacite: n }) => n > .25 && t.x >= e.x && t.x <= e.x + e.l && t.y >= e.y && t.y <= e.y + e.h);
	}, X = () => he * l * 2 / N, Z = /* @__PURE__ */ new Map(), Ze = new s(), Qe = 0, $e = 0, et = () => {
		let e = [...Z.values()];
		return {
			x: e.reduce((e, t) => e + t.x, 0) / e.length,
			y: e.reduce((e, t) => e + t.y, 0) / e.length
		};
	}, tt = () => {
		let [e, t] = [...Z.values()];
		return e && t ? Math.hypot(e.x - t.x, e.y - t.y) : 0;
	};
	e.addEventListener("pointerdown", (t) => {
		t.button !== 0 || t.target.closest("a, button, input") || t.pointerType === "touch" && Je() || (Z.size || (Qe = 0), Z.set(t.pointerId, {
			x: t.clientX,
			y: t.clientY
		}), e.setPointerCapture(t.pointerId), $e = tt(), Ze.reset(), Ze.addEvent(t), Object.assign(k, O), e.classList.add("espace-glisse"));
	}, { signal: x }), e.addEventListener("pointermove", (t) => {
		if (t.pointerType === "mouse") {
			let n = Ye(t);
			j.vx = n.x / M * 2 - 1, j.vy = n.y / N * 2 - 1, Z.size || e.classList.toggle("espace-vise", D.ouvre && !!Xe(t));
		}
		let n = Z.get(t.pointerId);
		if (!n) return;
		let r = et();
		n.x = t.clientX, n.y = t.clientY;
		let i = et(), a = i.x - r.x, o = i.y - r.y;
		if (Qe += Math.hypot(t.movementX, t.movementY), Ze.addEvent(t), B()) k.z -= o * X() * 2.4, Ae();
		else {
			k.x -= a * X(), k.y -= o * X();
			let e = tt();
			e && $e && (k.z += Math.log(e / $e) * he), $e = e;
		}
		V();
	}, { signal: x });
	let nt = (t) => {
		if (!Z.delete(t.pointerId) || ($e = tt(), Z.size) || (e.classList.remove("espace-glisse"), t.type === "pointercancel")) return;
		if (Qe < 6) {
			let e = D.ouvre ? Xe(t) : null;
			e && We(e.pose.photo, e.pose, !0);
			return;
		}
		if (E.matches) return B() ? G(y(O.z + c, F), !0) : void 0;
		let [n, r] = Ze.get(t.timeStamp);
		A = .06 + .5 * D.inertie, B() ? (k.z = O.z - r * X() * 2.4 * A, Ae(), G(y(k.z + c, F), !0)) : (k.x = O.x - n * X() * A, k.y = O.y - r * X() * A);
	};
	e.addEventListener("pointerup", nt, { signal: x }), e.addEventListener("pointercancel", nt, { signal: x }), e.addEventListener("pointerleave", () => e.classList.remove("espace-vise"), { signal: x });
	let Q, rt = 0;
	e.addEventListener("wheel", (e) => {
		let t = e.ctrlKey || e.metaKey;
		if (!t && !ke() || D.capture === "non") return;
		e.preventDefault();
		let n = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? N : 1, r = (t ? -e.deltaY * 4 : e.deltaY) * n / 100;
		if (E.matches && B()) {
			if (rt += r * D.vitesse, Math.abs(rt) < .8) return;
			G(y(O.z + c, F) + Math.sign(rt), !0), rt = 0;
		} else k.z += d(r, -4, 4) * .95 * D.vitesse, !B() && Math.abs(e.deltaX) > Math.abs(e.deltaY) && (k.x += e.deltaX * n / 100), Ae(), A = .08 + .2 * D.inertie, E.matches && V(), clearTimeout(Q), Q = B() ? setTimeout(() => {
			Q = void 0, G(y(k.z + c, F), !0);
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
					t.preventDefault(), clearTimeout(Q), Q = void 0, G(y(O.z + c, F) + e, !1);
					return;
				}
			} else if (it[t.code]) {
				t.preventDefault(), Oe.add(t.code);
				return;
			}
			if (D.ouvre && (t.key === "Enter" || t.key === " ")) {
				t.preventDefault(), qe = !0;
				let e = at();
				e && We(e.pose.photo, e.pose, !1);
			}
		}
	}, { signal: x }), addEventListener("keyup", (e) => Oe.delete(e.code), { signal: x }), addEventListener("blur", () => Oe.clear(), { signal: x });
	let at = () => {
		let e = null, t = Infinity;
		for (let n of z) {
			if (n.opacite < .6) continue;
			let r = Math.hypot(n.cadre.x + n.cadre.l / 2 - M / 2, n.cadre.y + n.cadre.h / 2 - N / 2) - n.cadre.h * .4;
			r < t && (t = r, e = n);
		}
		return e;
	}, ot = (t) => {
		let n = $.woke ? 1 / 60 : d((t - Te) / 1e3, 0, .05);
		if (Te = t, !we || !T.width) return;
		if (Oe.size && !K.open) {
			let e = 3.4 * D.vitesse * n;
			for (let t of Oe) {
				let n = it[t];
				k.x += n[0] * e, k.y += n[1] * e, k.z += n[2] * e * 1.6;
			}
			V();
		}
		let a = 1 - Math.exp(-n / A);
		for (let e of [
			"x",
			"y",
			"z"
		]) O[e] += (k[e] - O[e]) * a, Math.abs(k[e] - O[e]) < 1e-4 && (O[e] = k[e]);
		let s = E.matches || K.open ? 0 : .14 * o(), c = 1 - Math.exp(-n / .25);
		j.x += (j.vx * s - j.x) * c, j.y += (j.vy * s - j.y) * c, I += (+(R >= 0) - I) * (1 - Math.exp(-n / .11)), Math.abs(I - +(R >= 0)) < .004 && (I = +(R >= 0));
		for (let e of L) e.t = d(e.t + (e.but ? 1 : -1.25) * n * 1e3 / ge);
		L = L.filter((e) => e.but || e.t > 0), Ue();
		for (let e = 0; e < r.length; e++) le[e] && (S[e] = Math.min(1, S[e] + n / .5));
		let l = {
			x: O.x + j.x,
			y: O.y + j.y,
			z: O.z
		}, u = M / N, f = B() ? F.flatMap((e, t) => e.z > l.z && e.z < l.z + D.profondeur ? [g(e, t, r[e.photo].ratio, u)] : []).reverse() : ee(l, u, r.length, D, 404);
		B() && Pe();
		let m = (e) => L.some((t) => t.pose.photo === e.photo && t.pose.x === e.x && t.pose.y === e.y && t.pose.z === e.z);
		z = [];
		let h = 0, v = (e, t, n, r, i = 0) => {
			h !== de && C.set([
				e.x * P,
				e.y * P,
				e.l * P,
				e.h * P,
				oe.couches[t] ?? 0,
				n,
				r,
				i * P
			], h++ * fe);
		};
		for (let e of f) {
			let t = te(e, r[e.photo].ratio, l, M, N);
			if (t.x > M || t.y > N || t.x + t.l < 0 || t.y + t.h < 0) continue;
			let n = _(e.z - l.z, D.profondeur) * S[e.photo];
			z.push({
				pose: e,
				cadre: t,
				opacite: n
			});
		}
		let ne = D.ouvre && !K.open && e.matches(":focus-visible") ? at() : null;
		for (let e of z) e.opacite < .004 || m(e.pose) || v(e.cadre, e.pose.photo, e.opacite * (1 - .94 * I), I * 3, e === ne ? 3 : 0);
		for (let e of L) {
			let t = te(e.pose, r[e.pose.photo].ratio, l, M, N), n = e.pose.z - l.z, i = 1 - (1 - e.t) ** 3, a = n > .4, o = S[e.pose.photo] * (a ? _(n, D.profondeur) * (1 - i) + i : i);
			Ee && v(a ? p(t, Ee, i) : Ee, e.pose.photo, o, 0);
		}
		if ($.idem(C.subarray(0, h * fe), [
			T.width,
			T.height,
			h
		])) return;
		i.queue.writeBuffer(be, 0, new Float32Array([
			T.width,
			T.height,
			0,
			0
		])), h && i.queue.writeBuffer(w, 0, C, 0, h * fe);
		let y = i.createCommandEncoder({ label: "espace" }), b = y.beginRenderPass({ colorAttachments: [{
			view: Ce.getCurrentTexture().createView(),
			loadOp: "clear",
			storeOp: "store",
			clearValue: [
				0,
				0,
				0,
				0
			]
		}] });
		h && (b.setPipeline(ae), b.setBindGroup(0, Se()), b.draw(4, h)), b.end(), i.queue.submit([y.finish()]);
	}, st = () => {
		let t = D.mode;
		D = h(e.dataset), F = D.mode === "annees" ? b(r.map((e) => e.annee)) : [], K.open && !D.ouvre && J(!1), B() ? (U.isConnected || (e.append(H, U), Ne()), t === D.mode && T.isConnected || Object.assign(k, {
			x: 0,
			y: 0,
			z: F[0].z - c
		}), Ae()) : (H.remove(), U.remove()), t !== D.mode && V(), e.classList.toggle("espace-page", !ke()), $.wake();
	}, ct = new ResizeObserver(() => {
		let t = e.clientWidth, n = e.clientHeight;
		if (!t || !n) return;
		let r = M < 600;
		M = t, N = n, P = Math.min(devicePixelRatio || 1, 2), T.width = Math.min(i.limits.maxTextureDimension2D, Math.round(M * P)), T.height = Math.min(i.limits.maxTextureDimension2D, Math.round(N * P)), B() && r !== M < 600 && Ne(), He(), e.classList.toggle("espace-page", !ke()), $.invalidate();
	}), lt = new IntersectionObserver(([e]) => {
		we = !!e?.isIntersecting, $.wake();
	}), $ = ue(ot, e);
	return M = e.clientWidth || 1, N = e.clientHeight || 1, st(), V(), e.prepend(T), document.body.append(K), e.classList.add("espace-pret"), ct.observe(e), lt.observe(e), {
		regler: st,
		ouvrir(e) {
			D.ouvre && r[e] && We(e, Ge(e), !1);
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
			se.abort(), clearTimeout(Q), $.stop(), ct.disconnect(), lt.disconnect(), K.open && K.close();
			for (let e of [
				T,
				K,
				H,
				U
			]) e.remove();
			e.classList.remove("espace-pret", "espace-page", "espace-glisse", "espace-vise", "espace-fondu", "espace-agrandie"), oe.rendre(), w.destroy(), be.destroy();
		}
	};
}
export { be as espace };
