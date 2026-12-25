import { n as e, t } from "./clock-CPGGxM5S.js";
import { n, t as r } from "./motion-lint-BVsBmuZz.js";
import { t as i } from "./tokens-Nj0c2PcI.js";
import { r as a, t as o } from "./courbes-BFQ9Xifq.js";
// src/presse/timeline.ts
var s = { ...o }, c = (e) => typeof e == "function" ? e : e ? s[e] ?? a(e, s.out) : s.out, l = /* @__PURE__ */ new Set(), u = 0, d = 0;
function f(n) {
	u = 0, n !== void 0 && t(n);
	let r = e(), i = (r - d) / 1e3;
	d = r, i > 1 && (i = 1 / 60), function(e) {
		for (let t of [...l]) t.step(e) || l.delete(t);
		for (let e of p) e();
		D();
	}(i), l.size && (u = requestAnimationFrame(f));
}
var p = /* @__PURE__ */ new Set();
function m(t) {
	l.add(t), u || typeof requestAnimationFrame > "u" || (d = e(), u = requestAnimationFrame(f));
}
function h(e) {
	let t = !0, n = { step: (n) => t && e(n) !== !1 };
	return m(n), {
		stop: () => void (t = !1),
		wake: () => {
			t && !l.has(n) && m(n);
		}
	};
}
var g = null;
function _() {
	return typeof matchMedia > "u" ? !1 : (g ??= matchMedia("(prefers-reduced-motion: reduce)")).matches;
}
var v = /* @__PURE__ */ new WeakMap(), y = /* @__PURE__ */ new Set(), b = {
	x: "px",
	y: "px",
	rotate: "deg",
	blur: "px",
	clip: "%",
	"clip-x": "%",
	"clip-top": "%"
}, x = {
	scale: 1,
	opacity: 1
}, S = [
	"x",
	"y",
	"scale",
	"rotate",
	"opacity",
	"blur",
	"clip",
	"clip-x",
	"clip-top"
];
function C(e, t) {
	if (typeof e == "number") return {
		n: e,
		unit: b[t] ?? ""
	};
	let n = /^(-?[\d.]+(?:e-?\d+)?)([a-z%]*)$/i.exec(e.trim());
	if (!n) throw Error(`[presse:anim] valeur illisible pour ${t} : « ${e} »`);
	return {
		n: Number(n[1]),
		unit: n[2] || b[t] || ""
	};
}
function w(e, t) {
	return v.get(e)?.get(t) ?? {
		n: x[t] ?? 0,
		unit: b[t] ?? ""
	};
}
function T(e, t, n) {
	let r = v.get(e);
	r || v.set(e, r = /* @__PURE__ */ new Map()), r.set(t, n), y.add(e);
}
var E = (e, t) => e ? `${+e.n.toFixed(4)}${e.unit}` : t;
function D() {
	if (r()) {
		let t = e();
		for (let e of y) for (let [r, i] of v.get(e)) n(e, r, i.n, t);
	}
	for (let e of y) {
		let t = v.get(e), n = e.style;
		if ((t.has("x") || t.has("y")) && n.setProperty("translate", `${E(t.get("x"), "0px")} ${E(t.get("y"), "0px")}`), t.has("scale") && n.setProperty("scale", E(t.get("scale"), "1")), t.has("rotate") && n.setProperty("rotate", E(t.get("rotate"), "0deg")), t.has("opacity") && n.setProperty("opacity", String(+Math.min(1, Math.max(0, t.get("opacity").n)).toFixed(4))), t.has("blur")) {
			let e = t.get("blur");
			n.setProperty("filter", e.n > .01 ? `blur(${E(e, "0px")})` : "");
		}
		(t.has("clip") || t.has("clip-x") || t.has("clip-top")) && n.setProperty("clip-path", `inset(${E(t.get("clip-top"), "0%")} ${E(t.get("clip-x"), "0%")} ${E(t.get("clip"), "0%")} 0%)`);
		for (let [e, r] of t) e.startsWith("--") && n.setProperty(e, E(r, "0"));
	}
	y.clear();
}
var O = class {
	tracks = [];
	calls = [];
	labels = /* @__PURE__ */ new Map();
	prevStart = 0;
	prevEnd = 0;
	duration = 0;
	time = 0;
	rate = 1;
	playing = !1;
	resolveDone = null;
	onUpdate = null;
	fonduReduit = !1;
	at(e) {
		if (typeof e == "number") return e;
		if (e === void 0 || e === ">") return this.prevEnd;
		if (e === "<") return this.prevStart;
		let t = /^([<>]|[^+\-<>]+)?([+-]=?)?(-?[\d.]+)?$/.exec(e);
		if (!t) throw Error(`[presse:anim] position illisible : « ${e} »`);
		let [, n, r, i] = t, a = this.prevEnd;
		if (n === "<") a = this.prevStart;
		else if (n && n !== ">") {
			if (!this.labels.has(n)) throw Error(`[presse:anim] étiquette inconnue : « ${n} »`);
			a = this.labels.get(n);
		}
		let o = Number(i ?? 0);
		return a + (r?.startsWith("-") ? -o : o);
	}
	label(e, t) {
		return this.labels.set(e, this.at(t)), this;
	}
	add(e, t, n, r, a) {
		let o = Array.isArray(e) ? e : [e], s = this.at(r.at), l = Math.max(0, r.dur ?? i[3] / 1e3), u = c(r.ease), d = r.stagger ?? 0;
		return o.forEach((e, r) => {
			for (let [i, o] of Object.entries(n)) {
				if (o === void 0) continue;
				let n = C(o, i), c = t && t[i] !== void 0 ? C(t[i], i) : null;
				if (c && c.unit !== n.unit && c.n !== 0 && n.n !== 0) throw Error(`[presse:anim] ${i} : unités différentes (${c.unit} → ${n.unit})`);
				c && c.unit !== n.unit && (c.n === 0 ? c.unit = n.unit : n.unit = c.unit), this.tracks.push({
					t: e,
					prop: i,
					from: c,
					to: n,
					start: s + r * d,
					dur: l,
					ease: u,
					lazy: a && !c
				});
			}
		}), this.prevStart = s, this.prevEnd = s + l + Math.max(0, o.length - 1) * d, this.duration = Math.max(this.duration, this.prevEnd), this.tracks.sort((e, t) => e.start - t.start), this;
	}
	to(e, t, n = {}) {
		return this.add(e, null, t, n, !0);
	}
	from(e, t, n = {}) {
		let r = Array.isArray(e) ? e : [e], i = {};
		for (let e of Object.keys(t)) {
			let n = w(r[0], e);
			i[e] = `${n.n}${C(t[e], e).unit || n.unit}`;
		}
		return this.add(e, t, i, n, !1);
	}
	fromTo(e, t, n, r = {}) {
		return this.add(e, t, n, r, !1);
	}
	call(e, t) {
		let n = this.at(t);
		return this.calls.push({
			at: n,
			fn: e,
			done: !1
		}), this.duration = Math.max(this.duration, n), this;
	}
	seek(e) {
		let t = this.time;
		return this.time = Math.min(this.duration, Math.max(0, e)), this.render(t), this;
	}
	progress(e) {
		return this.seek(e * this.duration);
	}
	play() {
		return this.go(1);
	}
	reverse() {
		return this.go(-1);
	}
	restart() {
		return this.calls.forEach((e) => e.done = !1), this.seek(0), this.play();
	}
	pause() {
		return this.playing = !1, this;
	}
	finished() {
		return this.playing ? new Promise((e) => this.resolveDone = e) : Promise.resolve();
	}
	go(e) {
		return this.rate = e, _() && !this.fonduReduit ? (this.playing = !1, this.seek(e > 0 ? this.duration : 0)) : e > 0 && this.time >= this.duration || e < 0 && this.time <= 0 ? (this.playing = !1, this.render(this.time)) : (this.playing = !0, m(this)), this;
	}
	step(e) {
		if (!this.playing) return !1;
		let t = this.time;
		this.time = Math.min(this.duration, Math.max(0, this.time + e * this.rate)), this.render(t);
		let n = this.rate > 0 ? this.time >= this.duration : this.time <= 0;
		return n && (this.playing = !1, this.resolveDone?.(), this.resolveDone = null), !n;
	}
	render(e) {
		let t = this.time, n = /* @__PURE__ */ new Map();
		for (let e of this.tracks) {
			let r = n.get(e.t);
			r || n.set(e.t, r = /* @__PURE__ */ new Map());
			let i = !r.has(e.prop);
			if (t < e.start && !i) continue;
			e.lazy && !e.from && t >= e.start && (e.from = { ...w(e.t, e.prop) }, e.from.unit !== e.to.unit && e.from.n === 0 && (e.from.unit = e.to.unit));
			let a = e.from ?? w(e.t, e.prop), o = e.dur === 0 ? +(t >= e.start) : Math.min(1, Math.max(0, (t - e.start) / e.dur)), s = e.ease(o);
			r.set(e.prop, {
				n: a.n + (e.to.n - a.n) * s,
				unit: e.to.unit || a.unit
			});
		}
		for (let [e, t] of n) for (let [n, r] of t) T(e, n, r);
		if (t > e) for (let n of this.calls) !n.done && n.at > e && n.at <= t && (n.done = !0, n.fn());
		if (t < e) for (let e of this.calls) e.at > t && (e.done = !1);
		this.onUpdate?.(this), l.has(this) || D();
	}
}, k = {
	monte: "y 1.1em 0em; opacity 0 1",
	fondu: "opacity 0 1",
	glisse: "x -1.5em 0em; opacity 0 1",
	zoom: "scale 0.92 1; opacity 0 1",
	masque: "clip 100 0; y 0.35em 0em",
	rideau: "clip-x 100 0",
	flou: "blur 14 0; opacity 0 1",
	bascule: "rotate -5 0; y 0.8em 0em; opacity 0 1"
}, A = [
	"entree",
	"defilement",
	"survol",
	"appui",
	"chargement"
], j = .2;
function M(e) {
	let t = k[e.trim()] ?? e, n = {}, r = {};
	for (let e of t.split(";")) {
		let t = e.trim().split(/\s+/).filter(Boolean);
		if (!t.length) continue;
		if (t.length !== 3) throw Error(`[presse:anim] « ${e.trim()} » : il faut « propriété de vers »`);
		let [i, a, o] = t;
		if (!i.startsWith("--") && !S.includes(i)) throw Error(`[presse:anim] propriété inconnue : « ${i} » (${S.join(", ")}, ou --variable)`);
		n[i] = a, r[i] = o;
	}
	return [n, r];
}
var N = /* @__PURE__ */ new WeakMap(), P = /* @__PURE__ */ new Set(), F = null, I = null, L = { step(e) {
	let t = !1;
	for (let n of P) {
		if (!n.visible) continue;
		let r = n.el.getBoundingClientRect(), i = innerHeight, a = Math.min(1, Math.max(0, (i - r.top) / (i + r.height))), o = _() || n.smooth <= 0 ? 1 : 1 - Math.exp(-e / n.smooth);
		n.p += (a - n.p) * o, Math.abs(a - n.p) < 1e-4 ? n.p = a : t = !0, n.tl.progress(n.p);
	}
	return t;
} }, R = !1;
function z(e) {
	if (N.has(e)) return;
	let t = e.dataset, n, r;
	try {
		[n, r] = M(t.anim ?? "");
	} catch (t) {
		console.warn(t, e), e.dataset.animReady = "";
		return;
	}
	let a = A.includes(t.animTrigger ?? "") ? t.animTrigger : "entree", o = Number(t.animStagger ?? 0), s = o > 0 ? [...e.children] : [e], c = t.animDur ? Number(t.animDur) : a === "survol" || a === "appui" ? i[2] / 1e3 : i[3] / 1e3, l = _() && (a === "entree" || a === "chargement") ? function(e, t) {
		return e.opacity === void 0 || t.opacity === void 0 ? null : [{ opacity: e.opacity }, { opacity: t.opacity }];
	}(n, r) : null;
	l && ([n, r] = l, c = Math.min(c, j), o = Math.min(o, .03));
	let u = new O().fromTo(s, n, r, {
		dur: c,
		ease: t.animEase ?? (a === "defilement" ? "lineaire" : "out"),
		stagger: o,
		at: l ? 0 : Number(t.animDelay ?? 0)
	});
	u.fonduReduit = !!l;
	let d = {
		el: e,
		tl: u,
		trigger: a,
		repeat: t.animRepeat !== void 0,
		smooth: Number(t.animSmooth ?? .08),
		p: 0,
		visible: !1
	};
	if (N.set(e, d), u.seek(0), e.dataset.animReady = "", a === "entree") (F ??= new IntersectionObserver((e) => {
		for (let t of e) {
			let e = N.get(t.target);
			e && (t.isIntersecting ? (e.tl.play(), e.repeat || F.unobserve(e.el)) : e.repeat && t.boundingClientRect.top > 0 && e.tl.reverse());
		}
	}, { rootMargin: "0px 0px -15% 0px" })).observe(e);
	else if (a === "defilement") P.add(d), (I ??= new IntersectionObserver((e) => {
		for (let t of e) {
			let e = [...P].find((e) => e.el === t.target);
			e && (e.visible = t.isIntersecting);
		}
		m(L);
	}, { rootMargin: "20% 0px" })).observe(e), R || (R = !0, addEventListener("scroll", () => m(L), { passive: !0 }), addEventListener("resize", () => m(L)));
	else if (a === "survol") e.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && u.play()), e.addEventListener("pointerleave", () => u.reverse()), e.addEventListener("focusin", () => u.play()), e.addEventListener("focusout", () => u.reverse());
	else if (a === "appui") {
		e.addEventListener("pointerdown", () => u.play());
		for (let t of [
			"pointerup",
			"pointercancel",
			"pointerleave"
		]) e.addEventListener(t, () => u.reverse());
	} else if (a === "chargement") {
		let e = document.documentElement, t = () => u.play();
		if (!e.classList.contains("presse-intro-pending")) requestAnimationFrame(t);
		else {
			let n = new MutationObserver(() => {
				e.classList.contains("presse-intro-pending") || (n.disconnect(), t());
			});
			n.observe(e, {
				attributes: !0,
				attributeFilter: ["class"]
			});
		}
	}
}
function B(e = document) {
	if (typeof document > "u") return;
	window.__presseAnim = !0;
	let t = (e) => e.querySelectorAll("[data-anim]").forEach(z);
	t(e), e === document && new MutationObserver((e) => {
		for (let n of e) for (let e of n.addedNodes) e instanceof HTMLElement && (e.matches("[data-anim]") && z(e), t(e));
	}).observe(document.body, {
		childList: !0,
		subtree: !0
	});
}
export { _ as a, B as i, c as n, h as r, s as t };
