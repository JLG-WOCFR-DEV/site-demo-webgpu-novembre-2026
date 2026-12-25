// src/vendor/liquid-glass/dom-snapshot.ts
var D = (e) => !!e && e !== "transparent" && !/rgba\(.*,\s*0\)$/.test(e) && !/\/\s*0\)$/.test(e);
function ot(e, t) {
	let n = [], r = 0, i = 0;
	for (let a = 0; a < e.length; a++) {
		let o = e[a];
		o === "(" ? r++ : o === ")" ? r-- : o === t && r === 0 && (n.push(e.slice(i, a)), i = a + 1);
	}
	return n.push(e.slice(i)), n.map((e) => e.trim()).filter(Boolean);
}
var ct = (e, t) => e.endsWith("%") ? t * parseFloat(e) / 100 : parseFloat(e) || 0;
function r(e, t) {
	if (!e) return t / 2;
	let n = /^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(e);
	return n ? t * Number(n[1]) / 100 + (n[2] === "-" ? -1 : 1) * Number(n[3]) : /^-?[\d.]/.test(e) ? ct(e, t) : e === "left" || e === "top" ? 0 : e === "right" || e === "bottom" ? t : t / 2;
}
function i(e, t, n) {
	let [i, a, o, s] = ot(e, " ");
	return s ? [i === "right" ? t - r(a, t) : r(a, t), o === "bottom" ? n - r(s, n) : r(s, n)] : ((i === "top" || i === "bottom" || a === "left" || a === "right") && ([i, a] = [a, i]), [r(i, t), r(a, n)]);
}
var a = /* @__PURE__ */ new WeakMap();
function o(e, t = "") {
	let n = a.get(e);
	if (n && n.key === t) return n.ok;
	let r = !1;
	try {
		let t = document.createElement("canvas");
		t.width = t.height = 1;
		let n = t.getContext("2d", { willReadFrequently: !0 });
		n && (n.drawImage(e, 0, 0, 1, 1), n.getImageData(0, 0, 1, 1), r = !0);
	} catch {}
	return a.set(e, {
		key: t,
		ok: r
	}), r;
}
var s = /* @__PURE__ */ new WeakMap();
function c(e, t) {
	if (e.complete) return e.naturalWidth > 0;
	if (!t) return !1;
	let n = s.get(e);
	if (!n) {
		let t = n = /* @__PURE__ */ new Set();
		s.set(e, t), e.addEventListener("load", () => {
			s.delete(e), t.forEach((e) => e());
		}, { once: !0 });
	}
	return n.add(t), !1;
}
var l = (e) => {
	try {
		let t = new URL(e, location.href);
		return t.protocol === "data:" || t.protocol === "blob:" || t.origin === location.origin;
	} catch {
		return !1;
	}
}, u = /* @__PURE__ */ new Map();
function d(e) {
	let t = u.get(e);
	return t || (u.size > 200 && u.clear(), t = new Image(), l(e) || (t.crossOrigin = "anonymous"), t.decoding = "async", t.src = e, u.set(e, t)), t;
}
function f(e, t, n, r, a, o, s) {
	let c = s.objectFit, l = a.w, u = a.h;
	if (c !== "fill") {
		let e = Math.min(a.w / n, a.h / r), t = c === "cover" ? Math.max(a.w / n, a.h / r) : c === "none" ? 1 : c === "scale-down" ? Math.min(1, e) : e;
		l = n * t, u = r * t;
	}
	let [d, f] = i(s.objectPosition, a.w - l, a.h - u), p = o > 0 || l > a.w + .5 || u > a.h + .5;
	p && (e.save(), e.beginPath(), e.roundRect(a.x, a.y, a.w, a.h, o), e.clip()), e.drawImage(t, a.x + d, a.y + f, l, u), p && e.restore();
}
var p = /* @__PURE__ */ new WeakMap(), m = !1;
function h(e, t) {
	let n = [];
	for (let r of e) {
		let e = ot(r, " "), i = [];
		for (; e.length && /^-?[\d.]+(%|px)$/.test(e[e.length - 1]);) i.unshift(e.pop());
		if (!e.length) continue;
		let a = e.join(" ").replace(/currentcolor/gi, t);
		i.length || n.push({
			color: a,
			at: null,
			px: !1
		});
		for (let e of i) n.push({
			color: a,
			at: parseFloat(e),
			px: e.endsWith("px")
		});
	}
	return n.length > 1 ? n : null;
}
var g = /* @__PURE__ */ new Map();
function _(e) {
	let t = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(e);
	if (t) return `rgba(${t[1]}, ${t[2]}, ${t[3]}, 0)`;
	let n = /^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(e);
	return n ? `${n[1]} / 0)` : e;
}
function v(e, t, n, r = 1) {
	let i = e.map((e) => e.at === null ? null : e.px ? e.at / Math.max(t, 1e-6) : e.at / 100);
	i[0] === null && (i[0] = 0), i[i.length - 1] === null && (i[i.length - 1] = 1);
	for (let e = 1; e < i.length; e++) {
		if (i[e] === null) {
			let t = e;
			for (; i[t] === null;) t++;
			let n = i[e - 1], r = Math.max(i[t], n);
			for (let a = e; a < t; a++) i[a] = n + (r - n) * (a - e + 1) / (t - e + 1);
		}
		i[e] = Math.max(i[e], i[e - 1]);
	}
	let a = [];
	e.forEach((t, n) => {
		let r = i[n], o = e[n - 1], s = e[n + 1], c = !D(t.color), l = c && !!o && D(o.color), u = c && !!s && D(s.color);
		l && a.push([r, _(o.color)]), u && a.push([r, _(s.color)]), !l && !u && a.push([r, t.color]);
	});
	let o = a[0][0], s = a[a.length - 1][0], c = s - o;
	if (n && c > 1e-4) {
		let e = Math.floor(-o / c), t = Math.ceil((r - o) / c) - e;
		if (t > 200) return null;
		let n = a;
		a = [];
		for (let r = e; r < e + t; r++) for (let [e, t] of n) a.push([e + r * c, t]);
		o += e * c, s = o + t * c;
	}
	let l = Math.max(s - o, .02 / Math.max(t, 1e-6));
	return {
		from: o,
		to: o + l,
		stops: a.map(([e, t]) => [Math.min(1, Math.max(0, (e - o) / l)), t])
	};
}
function ee(e, t, n, r) {
	if (t.kind === "linear") {
		let i = t.angle;
		if (t.corner) {
			let e = Math.atan2(r, n);
			i = {
				tr: e,
				br: Math.PI - e,
				bl: Math.PI + e,
				tl: -e
			}[t.corner] ?? e;
		}
		let a = Math.sin(i), o = Math.cos(i), s = Math.abs(n * a) + Math.abs(r * o), c = v(t.stops, s, t.repeating);
		if (!c) return;
		let l = (e) => n / 2 + a * s * (e - .5), u = (e) => r / 2 - o * s * (e - .5), d = e.createLinearGradient(l(c.from), u(c.from), l(c.to), u(c.to));
		for (let [e, t] of c.stops) d.addColorStop(e, t);
		e.fillStyle = d, e.fillRect(0, 0, n, r);
		return;
	}
	let [a, o] = i(t.at, n, r), s = [Math.abs(a), Math.abs(n - a)], c = [Math.abs(o), Math.abs(r - o)], l = t.extent.startsWith("closest") ? Math.min : Math.max, u = l(...s), d = l(...c);
	if (t.size.length ? (u = ct(t.size[0], n), d = t.size[1] ? ct(t.size[1], r) : u) : t.circle ? u = d = t.extent.endsWith("corner") ? Math.hypot(u, d) : l(u, d) : t.extent.endsWith("corner") && (u *= Math.SQRT2, d *= Math.SQRT2), u < .01 || d < .01) return;
	let f = v(t.stops, u, t.repeating, Math.hypot(Math.max(...s) / u, Math.max(...c) / d));
	if (!f) return;
	let p = Math.max(0, u * f.from), m = e.createRadialGradient(0, 0, p, 0, 0, Math.max(u * f.to, p + .001));
	for (let [e, t] of f.stops) m.addColorStop(e, t);
	e.save(), e.translate(a, o), e.scale(1, d / u), e.fillStyle = m, e.fillRect(-a, -o * u / d, n, r * u / d), e.restore();
}
function y(e, t, n, r, i, a, o, s) {
	let c = t.textContent ?? "", l = c.replace(/\s+/g, " ").trim();
	if (!l) return;
	s.selectNodeContents(t);
	let u = [...s.getClientRects()].filter((e) => e.width > .5);
	if (!u.some(o)) return;
	let d = n.textTransform;
	d === "uppercase" ? l = l.toLocaleUpperCase(a) : d === "lowercase" ? l = l.toLocaleLowerCase(a) : d === "capitalize" && (l = l.replace(/(^|\s)(\S)/g, (e, t, n) => t + n.toUpperCase()));
	let f = n.direction === "rtl";
	e.font = `${n.fontStyle} ${n.fontWeight} ${n.fontSize} ${n.fontFamily}`, "letterSpacing" in e && (e.letterSpacing = n.letterSpacing === "normal" ? "0px" : n.letterSpacing), e.direction = f ? "rtl" : "ltr", e.textAlign = "left", e.fillStyle = n.color, e.textBaseline = "alphabetic";
	let p = e.measureText("Hgİş"), m = p.fontBoundingBoxAscent, h = p.fontBoundingBoxDescent, g = e.measureText(" ").width, _ = l.split(" "), v = 0;
	u.forEach((t, n) => {
		let a = "";
		if (n === u.length - 1) a = _.slice(v).join(" ");
		else for (; v < _.length;) {
			let n = a ? `${a} ${_[v]}` : _[v];
			if (a && e.measureText(n).width > t.width + 1) break;
			a = n, v++;
		}
		if (!a || !o(t)) return;
		let s = n === 0 && !f && /^\s/.test(c) && t.width - e.measureText(a).width > g * .5 ? g : 0, l = t.top - i + (t.height - (m + h)) / 2 + m;
		e.fillText(a, t.left - r + s, l);
	});
}
var b;
function x(e, t) {
	let n = e.position !== "static", r = (n || t) && e.zIndex !== "auto" && parseInt(e.zIndex, 10) || 0;
	return r ? [r < 0 ? 0 : 3, r] : [n || e.opacity !== "1" || e.transform !== "none" || e.filter !== "none" || e.isolation === "isolate" || (e.backdropFilter || "none") !== "none" ? 2 : 1, 0];
}
var te = (e) => e.width <= 0 || e.height <= 0 || e.width <= 1 && e.height <= 1, S;
function ne(e, t, n) {
	let { origin: r, region: a, skip: s, onStale: l, cacheKey: u = document.documentElement.className, found: _ } = n, v = r.left, ne = r.top, C = [], w = (e) => !a || e.right > a.left && e.left < a.right && e.bottom > a.top && e.top < a.bottom, T = function(e) {
		if (S?.of === e) return S.is;
		let t;
		try {
			t = Intl.getCanonicalLocales(e)[0];
		} catch {}
		return S = {
			of: e,
			is: t
		}, t;
	}(document.documentElement.lang), E = document.createRange(), O = (n, r, i = !1, a = getComputedStyle(n), o) => {
		if (s?.(n) || a.display === "none" || a.visibility === "hidden") return;
		let c = r * Number(a.opacity);
		if (c < .01) return;
		if (!i && n !== t && (a.position === "fixed" || a.position === "sticky")) {
			C.push({
				element: n,
				opacity: r
			}), _?.pinned.push(n);
			return;
		}
		let l = () => {
			let t = /flex|grid/.test(a.display), r = [];
			for (let e of n.childNodes) {
				if (!(e instanceof Element)) {
					r.push({
						node: e,
						childStyle: null,
						layer: 1,
						z: 0
					});
					continue;
				}
				let n = getComputedStyle(e), i;
				if (n.position !== "fixed" && n.position !== "sticky" && n.display !== "contents" && (i = e.getBoundingClientRect(), te(i) || !w(i))) continue;
				let [a, o] = x(n, t);
				r.push({
					node: e,
					childStyle: n,
					layer: a,
					z: o,
					rect: i
				});
			}
			r.sort((e, t) => e.layer - t.layer || e.z - t.z);
			for (let { node: t, childStyle: n, rect: i } of r) n ? O(t, c, !1, n, i) : t.nodeType === Node.TEXT_NODE && (e.globalAlpha = c, y(e, t, a, v, ne, T, w, E));
		};
		if (a.display === "contents") {
			l();
			return;
		}
		let u = o ?? n.getBoundingClientRect();
		if (te(u) || !w(u)) return;
		if (_) {
			if (i) _.touched = !0;
			else if (!_.loose) {
				let e = n.style;
				_.loose = a.animationName !== "none" || a.backgroundImage !== "none" && a.backgroundAttachment.includes("fixed") || !!e && !!(e.transform || e.translate || e.rotate || e.scale);
			}
		}
		let d = {
			x: u.left - v,
			y: u.top - ne,
			w: u.width,
			h: u.height
		}, f = function(e, t) {
			if (!e || e === "none") return null;
			let n = /^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(e);
			if (n) {
				let e = new Path2D();
				return e.addPath(new Path2D(n[1]), new DOMMatrix().translate(t.x, t.y)), e;
			}
			let r = /^inset\((.*)\)$/s.exec(e);
			if (!r) return null;
			let [i, a = ""] = r[1].split(/\s+round\s+/), o = (e, t) => e.endsWith("%") ? parseFloat(e) / 100 * t : parseFloat(e) || 0, s = i.trim().split(/\s+/), c = o(s[0], t.h), l = o(s[1] ?? s[0], t.w), u = o(s[2] ?? s[0], t.h), d = o(s[3] ?? s[1] ?? s[0], t.w), f = Math.max(0, t.w - d - l), p = Math.max(0, t.h - c - u), m = new Path2D();
			return m.roundRect(t.x + d, t.y + c, f, p, Math.min(a ? o(a.trim().split(/\s+/)[0], Math.min(f, p)) : 0, f / 2, p / 2)), m;
		}(a.clipPath, d);
		f && (e.save(), e.clip(f));
		try {
			k(n, a, u, d, c, l);
		} finally {
			f && e.restore();
		}
	}, k = (n, r, s, _, y, x) => {
		let te = Math.min(parseFloat(r.borderTopLeftRadius) || 0, s.width / 2, s.height / 2), S = /blur\(([\d.]+)px\)/.exec(r.backdropFilter);
		S && function(e, t, n, r) {
			let i = e.getTransform(), a = i.a, o = i.d, s = Math.max(0, Math.floor(t.x * a + i.e)), c = Math.max(0, Math.floor(t.y * o + i.f)), l = Math.min(e.canvas.width, Math.ceil((t.x + t.w) * a + i.e)) - s, u = Math.min(e.canvas.height, Math.ceil((t.y + t.h) * o + i.f)) - c;
			if (l < 1 || u < 1) return;
			let d = Math.ceil(r * a * 3);
			b ??= document.createElement("canvas"), b.width = l + 2 * d, b.height = u + 2 * d;
			let f = b.getContext("2d");
			f && (f.imageSmoothingEnabled = !1, f.drawImage(e.canvas, s, c, l, u, d, d, l, u), f.drawImage(b, d, d, 1, u, 0, d, d, u), f.drawImage(b, d + l - 1, d, 1, u, d + l, d, d, u), f.drawImage(b, 0, d, l + 2 * d, 1, 0, 0, l + 2 * d, d), f.drawImage(b, 0, d + u - 1, l + 2 * d, 1, 0, d + u, l + 2 * d, d), e.save(), e.beginPath(), e.roundRect(t.x, t.y, t.w, t.h, n), e.clip(), e.setTransform(1, 0, 0, 1, 0, 0), e.globalAlpha = 1, e.clearRect(s, c, l, u), e.filter = `blur(${r * a}px)`, e.drawImage(b, s - d, c - d), e.restore());
		}(e, _, te, Number(S[1])), e.globalAlpha = y;
		let C = r.backgroundClip !== "text";
		if (C && D(r.backgroundColor) && (e.beginPath(), e.roundRect(_.x, _.y, _.w, _.h, te), e.fillStyle = r.backgroundColor, e.fill()), C && r.backgroundImage !== "none") {
			let t = { ..._ };
			a && (t.x = Math.max(_.x, a.left - v), t.y = Math.max(_.y, a.top - ne), t.w = Math.min(_.x + _.w, a.right - v) - t.x, t.h = Math.min(_.y + _.h, a.bottom - ne) - t.y);
			let n = r.backgroundAttachment.includes("fixed") ? {
				x: -v,
				y: -ne,
				w: innerWidth,
				h: innerHeight
			} : _;
			e.save(), e.beginPath(), e.roundRect(_.x, _.y, _.w, _.h, te), e.clip(), function(e, t, n, r, a) {
				let s = function(e) {
					let t = e.backgroundImage, n = /currentcolor/i.test(t) ? `${t}|${e.color}` : t, r = g.get(n);
					return r || (g.size > 300 && g.clear(), r = ot(t, ",").map((t) => function(e, t) {
						let n = /^url\((['"]?)(.*)\1\)$/.exec(e);
						if (n) return {
							kind: "url",
							src: n[2]
						};
						let r = /^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(e);
						if (!r) return null;
						let i = !!r[1], a = ot(r[3], ","), o = a[0] ?? "", s = o.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i, "").trim(), c = s === "" && o !== "";
						if (r[2] === "linear") {
							let e = Math.PI, n = "", r = c;
							if (/^to\s/.test(s)) {
								let t = /top/.test(s) ? "t" : /bottom/.test(s) ? "b" : "", i = /left/.test(s) ? "l" : /right/.test(s) ? "r" : "";
								t && i ? n = t + i : e = {
									t: 0,
									r: Math.PI / 2,
									b: Math.PI,
									l: Math.PI * 1.5
								}[t || i] ?? Math.PI, r = !0;
							} else if (/^-?[\d.]+(deg|grad|rad|turn)$/.test(s)) {
								let t = parseFloat(s);
								e = s.endsWith("turn") ? t * Math.PI * 2 : s.endsWith("grad") ? t * Math.PI / 200 : s.endsWith("rad") ? t : t * Math.PI / 180, r = !0;
							}
							let o = h(r ? a.slice(1) : a, t);
							return o && {
								kind: "linear",
								repeating: i,
								stops: o,
								angle: e,
								corner: n
							};
						}
						let l = c || /^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(s), [u = "", d = "center"] = l ? s.split(/\s*\bat\s+/) : [], f = u.match(/-?[\d.]+(px|%)/g) ?? [], p = h(l ? a.slice(1) : a, t);
						return p && {
							kind: "radial",
							repeating: i,
							stops: p,
							circle: /circle/.test(u) || f.length === 1,
							extent: /(closest|farthest)-(side|corner)/.exec(u)?.[0] ?? "farthest-corner",
							size: f,
							at: d
						};
					}(t, e.color)), g.set(n, r)), r;
				}(t), l = ot(t.backgroundSize, ","), u = ot(t.backgroundPosition, ","), f = ot(t.backgroundRepeat, ",");
				for (let t = s.length - 1; t >= 0; t--) {
					let p = s[t];
					if (!p) continue;
					let m = null, h = n.w, g = n.h;
					if (p.kind === "url") {
						if (m = d(p.src), !c(m, a) || !o(m)) continue;
						h = m.naturalWidth, g = m.naturalHeight;
					}
					let _ = l[t % l.length] ?? "auto";
					if (_ === "cover" || _ === "contain") {
						let e = (_ === "cover" ? Math.max : Math.min)(n.w / h, n.h / g);
						h *= e, g *= e;
					} else {
						let [e = "auto", t = "auto"] = ot(_, " "), r = h / g;
						e !== "auto" && (h = ct(e, n.w)), t !== "auto" && (g = ct(t, n.h)), m && e !== "auto" && t === "auto" && (g = h / r), m && e === "auto" && t !== "auto" && (h = g * r);
					}
					if (!(h >= .5 && g >= .5)) continue;
					let [v, y] = i(u[t % u.length] ?? "0% 0%", n.w - h, n.h - g), b = f[t % f.length] ?? "repeat", [x, te = x] = b.split(" "), S = b !== "repeat-y" && x !== "no-repeat", ne = b !== "repeat-x" && te !== "no-repeat", C = n.x + v, w = n.y + y, T = S ? Math.floor((r.x - C) / h) : 0, E = S ? Math.floor((r.x + r.w - C - .01) / h) : 0, D = ne ? Math.floor((r.y - w) / g) : 0, O = ne ? Math.floor((r.y + r.h - w - .01) / g) : 0;
					if (!((E - T + 1) * (O - D + 1) > 400)) try {
						for (let t = D; t <= O; t++) for (let n = T; n <= E; n++) e.save(), e.translate(C + n * h, w + t * g), m ? e.drawImage(m, 0, 0, h, g) : ee(e, p, h, g), e.restore();
					} catch {
						e.restore();
					}
				}
			}(e, r, n, t, l), e.restore();
		}
		let w = parseFloat(r.borderTopWidth) || 0;
		if (w > 0 && r.borderTopStyle !== "none" && D(r.borderTopColor) && (e.beginPath(), e.roundRect(_.x + w / 2, _.y + w / 2, _.w - w, _.h - w, Math.max(0, te - w / 2)), e.lineWidth = w, e.strokeStyle = r.borderTopColor, e.setLineDash(r.borderTopStyle === "dashed" ? [4, 3] : []), e.stroke(), e.setLineDash([])), n instanceof SVGSVGElement) {
			(function(e, t, n, r, i, a) {
				if (m) return;
				let s = `${n}|${a}|${Math.round(r.w)}x${Math.round(r.h)}`, l = p.get(t);
				if (!l || l.key !== s) {
					let e = t.cloneNode(!0), i = [t, ...t.querySelectorAll("*")], a = [e, ...e.querySelectorAll("*")];
					i.forEach((e, t) => {
						let n = getComputedStyle(e), r = a[t];
						r.removeAttribute("class"), r.style.fill = n.fill, r.style.stroke = n.stroke, r.style.animation = "none";
					}), e.setAttribute("xmlns", "http://www.w3.org/2000/svg"), e.setAttribute("width", String(r.w)), e.setAttribute("height", String(r.h)), e.style.color = n;
					let o = new Image();
					o.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(e))}`, l = {
						key: s,
						image: o
					}, p.set(t, l);
				}
				c(l.image, i) && (o(l.image) ? e.drawImage(l.image, r.x, r.y, r.w, r.h) : m = !0);
			})(e, n, r.color, _, l, u);
			return;
		}
		if (n instanceof HTMLCanvasElement) {
			n.width && n.height && o(n) && e.drawImage(n, _.x, _.y, _.w, _.h);
			return;
		}
		if (n instanceof HTMLImageElement) {
			let t = n.currentSrc || n.src;
			if (!t) return;
			let i = n.complete && n.naturalWidth && o(n, t) ? n : d(t);
			c(i, l) && o(i, t) && f(e, i, i.naturalWidth, i.naturalHeight, _, te, r);
			return;
		}
		if (n instanceof HTMLVideoElement) {
			n.readyState >= 2 && n.videoWidth && o(n, n.currentSrc) && f(e, n, n.videoWidth, n.videoHeight, _, te, r);
			return;
		}
		let T = n !== t && r.overflow !== "visible" && n !== document.body && n !== document.documentElement;
		T && (e.save(), e.beginPath(), e.roundRect(_.x, _.y, _.w, _.h, te), e.clip()), x(), T && e.restore();
	};
	O(t, 1);
	for (let e = 0; e < C.length; e++) O(C[e].element, C[e].opacity, !0);
	e.globalAlpha = 1;
}
// src/vendor/liquid-glass/engine.ts
function C(e, t, { omega: n, zeta: r }, i) {
	let a = e.x - t;
	if (r > .9995) {
		let r = e.v + n * a, o = Math.exp(-n * i);
		e.x = t + (a + r * i) * o, e.v = (e.v - n * r * i) * o;
	} else {
		let o = n * Math.sqrt(1 - r * r), s = (e.v + r * n * a) / o, c = Math.exp(-r * n * i), l = Math.cos(o * i), u = Math.sin(o * i), d = (a * l + s * u) * c;
		e.x = t + d, e.v = c * o * (s * l - a * u) - r * n * d;
	}
	let o = Math.max(1, Math.abs(t)), s = Math.abs(e.x - t) < 5e-4 * o && Math.abs(e.v) < .005 * o;
	return s && (e.x = t, e.v = 0), !s;
}
var w = {
	amount: 3.55,
	stack: 3,
	select: .45,
	selectReach: 1.6,
	selectSpread: 1.2,
	selectLeave: .5,
	reach: 1.65,
	spread: 3,
	hold: .2,
	riseSpeed: 60,
	fadeSpeed: 5.5,
	spreadSpeed: 5,
	cover: .9,
	coverUntil: .1,
	coverFadeSpeed: 10,
	halo: .35
}, T = {
	line: 1,
	band: .7,
	depth: .58,
	fall: 1,
	soft: 1,
	gain: 1.8,
	dim: .65,
	reach: .55,
	reachMin: 24,
	reachMax: 96,
	near: .25,
	mid: .35,
	far: .4,
	bounce: .6,
	tint: 1
}, E = {
	...w,
	reach: .7,
	spread: .7,
	riseSpeed: 24,
	coverUntil: .5
}, e = {
	...w,
	stack: 3.5,
	hold: .5
};
({ ...E }), e.stack, e.hold;
var O = {
	on: !0,
	strength: .3,
	strengthDark: .16,
	press: 1,
	size: .9,
	sizeMin: 36,
	sizeMax: 180,
	rise: .24,
	riseBounce: .2,
	fade: .42
}, k = {
	press: {
		omega: 16,
		zeta: .6
	},
	hoverX: {
		omega: 17,
		zeta: .42
	},
	hoverY: {
		omega: 12,
		zeta: .34
	},
	dropletOut: {
		omega: 5,
		zeta: .72
	},
	dropletIn: {
		omega: 13,
		zeta: .7
	},
	budBody: {
		omega: 9,
		zeta: .6
	},
	budOut: {
		omega: 10.8,
		zeta: .75
	},
	budIn: {
		omega: 31.46,
		zeta: 1
	},
	slide: {
		omega: 14,
		zeta: .75
	},
	drag: {
		omega: 40,
		zeta: .999
	}
}, A = {
	on: !0,
	smallUntil: 72,
	smallReach: 4,
	smallReachPerPx: .15,
	reach: 3,
	reachPerPx: .04,
	reachMax: 10,
	resistance: .55,
	follow: .18,
	followPerPx: 5e-4,
	release: .5,
	releaseBounce: .42,
	stretch: .5,
	stretchPerSpeed: 7e-5,
	stretchPerDrift: 5e-5,
	smallStretchMax: .2,
	stretchMax: .12,
	driftIn: 12,
	driftOut: 10
}, j = {
	on: !0,
	reach: 1.2,
	reachMin: 2,
	reachMax: 6,
	light: .07,
	lightFade: 1
};
function re(e) {
	return j.on ? Math.min(Math.max(j.reach * e, j.reachMin), Math.max(j.reachMin, j.reachMax)) : 0;
}
var ie = {
	wait: .117,
	lead: .05,
	stagger: .02,
	from: .5,
	seed: .35,
	grown: .55,
	grownStep: .05,
	overshoot: .06,
	softness: .26
}, ae = /* @__PURE__ */ new WeakSet();
function M(e, t, n = .55) {
	return t > 0 ? Math.sign(e) * t * (1 - 1 / (Math.abs(e) * n / t + 1)) : 0;
}
var N = (e, t, n) => e + (t - e) * n, P = (e, t = 0, n = 1) => Math.max(t, Math.min(n, e)), oe = (e, t, n) => {
	let r = P((n - e) / (t - e));
	return r * r * (3 - 2 * r);
}, F = (e, t, n) => [
	N(e[0], t[0], n),
	N(e[1], t[1], n),
	N(e[2], t[2], n)
], se = (e) => `rgb(${Math.round(e[0] * 255)} ${Math.round(e[1] * 255)} ${Math.round(e[2] * 255)})`, ce = (e) => !!e && e !== "transparent" && !/rgba\(.*,\s*0\)$/.test(e) && !/\/\s*0\)$/.test(e), le = [
	"uDrops[0]",
	"uDrops[1]",
	"uDrops[2]",
	"uDrops[3]"
], I = "#version 300 es\nin vec2 a;\nvoid main() { gl_Position = vec4(a, 0.0, 1.0); }\n", ue = "#version 300 es\nprecision highp float;\nuniform vec2 uSize, uCenter, uHalf, uLightDir;\nuniform float uUnit, uDevicePx, uRadius, uBevel, uBodyX, uBand, uFieldRadius;\nuniform vec3 uDrop;\n// More droplets (GlassLens.droplets), four at most: centre, radius, bridge softness.\nuniform vec4 uDrops[4];\nuniform float uDropCount;\nuniform vec4 uBlob;\nuniform vec2 uBlobShape, uBlobNeck, uBlobFade;\nuniform float uRim, uCaustic, uInner, uTopRefl, uTopBase, uRimWidth, uFresnel;\nuniform float uShadow, uShadowSoft, uShadowOffset, uShadowFlush;\nuniform float uLightMix, uEdgeClear;\nuniform vec3 uSurface, uColor, uBorder;\nuniform float uBorderWidth, uBorderAlpha;\n// An outline (GlassLens.outline): its colour and opacity, and its width.\nuniform vec4 uOutline;\nuniform float uOutlineWidth;\nuniform sampler2D uBack, uFront;\nuniform float uTextured, uRefract, uMag, uDisp, uBlurCenter, uBlurEdge, uBlurShift, uFrost, uFrostBlur, uFrostMix;\nuniform float uFrostEdge, uSaturation, uBendCurve, uEdgeBand;\nuniform vec2 uRadial;\nuniform vec4 uGlow;\nuniform vec2 uGlowHalo;\nuniform float uGlowBlob;\nuniform vec4 uLight;\nuniform vec4 uBlobMat;\nuniform vec3 uBlobLine;\n// The frost of large glass, worked out beforehand at a fraction of the size (FROST_PASS in the\n// engine). uFrostPass.x: 0 = no such picture, the frost is worked out here as ever; 1 = this draw\n// is that picture; 2 = this draw reads it. Then how many pixels one of its texels covers each\n// way, and 1 / (that x the picture's size), to find a pixel in it.\nuniform sampler2D uFrostPic;\nuniform vec4 uFrostPass;\n// How many halvings smaller the picture of the page was painted (BACK_SKIP in the engine): its\n// mip levels are read that many lower.\nuniform float uBackSkip;\nuniform float uCssPx;\nuniform sampler2D uAround;\nuniform vec4 uAroundBox;\nuniform float uAroundScale, uReach;\nuniform vec4 uMirror, uSeen;\nuniform vec2 uBounce;\nuniform float uFall, uSoft;\n// The glass this one melts into (COHESION), up to four, in this glass's design units. uNear: centre\n// (from the lens centre) and half size. uNearShape: corner radius, the radius its bend follows (as\n// uFieldRadius), the bridge's softness, bevel. What the two share across the bridge: uNearTint\n// (tint colour and how much of it covers clear glass, or the colour of tinted glass), uNearLine\n// (rim line colour and opacity), uNearLook (bend, 1 = clear, rim line width, cursor light angle),\n// uNearShade (shadow, its softness and offset, its design unit in this glass's), uNearMirror (as\n// uMirror.z, uReach and uSoft, and how much it mirrors, × this glass's) and the light of a press,\n// uNearGlow and uNearLight (as uGlow and uLight).\n// uNearPair: 1 = that glass's canvas lies over this one's; how joined the two are (0 = apart, 1 =\n// the bridge between them has some body: the light of a press on either fills both).\nuniform float uNearCount;\nuniform vec4 uNear[4], uNearShape[4], uNearTint[4], uNearLine[4], uNearLook[4], uNearShade[4], uNearMirror[4], uNearGlow[4], uNearLight[4];\nuniform vec2 uNearPair[4];\n// How far the light of a press runs into the glass it reaches before it has faded (× its half height).\nuniform float uNearFade;\nout vec4 outColor;\n\n// design units -> texture uv (textures are uploaded flipped: top row at v = 1)\nvec2 toUv(vec2 d) {\n  vec2 q = d * uUnit;\n  return clamp(vec2(q.x / uSize.x, 1.0 - q.y / uSize.y), vec2(0.0005), vec2(0.9995));\n}\nvec3 backdrop(vec2 st, float lod) {\n  vec4 c = textureLod(uBack, st, max(lod - uBackSkip, 0.0));\n  return c.rgb + (1.0 - c.a) * uSurface;\n}\n// What surrounds the glass (GlassLens.reflection), at a point of the canvas in design units and\n// blurred over spread. Where the picture is empty, or there is none, it is the surface colour.\nvec3 around(vec2 d, float spread) {\n  vec2 st = clamp((d - uAroundBox.xy) / uAroundBox.zw, vec2(0.002), vec2(0.998));\n  vec4 c = textureLod(uAround, vec2(st.x, 1.0 - st.y), log2(max(spread * uAroundScale, 1.0)));\n  return c.rgb + (1.0 - c.a) * uSurface;\n}\n// Frosted glass: the backdrop under a gaussian blur of deviation sigma (design units),\n// gathered from 32 taps on a golden-angle spiral out to 2.5 deviations. Each tap reads a\n// mip about as wide as the gap between taps, so the frost stays smooth while the backdrop moves.\nvec3 frosted(vec2 p, float sigma) {\n  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);\n  vec3 sum = vec3(0.0);\n  float total = 0.0;\n  for (int i = 0; i < 32; i++) {\n    float f = float(i) + 0.5;\n    float r = sqrt(f / 32.0) * 2.5 * sigma;\n    float a = f * 2.39996323;\n    float w = exp(-0.5 * r * r / (sigma * sigma));\n    sum += backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod) * w;\n    total += w;\n  }\n  return sum / total;\n}\n// The sharp bend: the backdrop at p pushed by bend, its colours split slightly.\nvec3 bent(vec2 p, vec2 bend, float split, float lod) {\n  return vec3(\n    backdrop(toUv(p + bend * (1.0 + split)), lod).r,\n    backdrop(toUv(p + bend), lod).g,\n    backdrop(toUv(p + bend * (1.0 - split)), lod).b);\n}\nfloat roundRect(vec2 p, vec2 b, float r) {\n  vec2 q = abs(p) - b + r;\n  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;\n}\nfloat melt(float a, float b, float k) {\n  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);\n  return mix(a, b, h) - k * h * (1.0 - h);\n}\n// The glass shape: a pill body, smoothly unioned with a separating droplet.\nfloat bodyShape(vec2 p) {\n  float body = roundRect(p - vec2(uBodyX, 0.0), uHalf, uRadius);\n  if (uDrop.y > 0.0) {\n    float d = length(p - vec2(uDrop.x, 0.0)) - uDrop.y;\n    float k = max(uDrop.z, 1e-3);\n    float h = clamp(0.5 + 0.5 * (d - body) / k, 0.0, 1.0);\n    body = mix(d, body, h) - k * h * (1.0 - h);\n  }\n  // A row of droplets: each melts into the body and the droplets before it, so they leave as a chain.\n  for (int i = 0; i < 4; i++) {\n    if (float(i) >= uDropCount) break;\n    body = melt(length(p - uDrops[i].xy) - uDrops[i].z, body, max(uDrops[i].w, 1e-3));\n  }\n  return body;\n}\n// ...and with the optional second box (uBlobShape.y = its bridge softness, 0 = none).\nfloat blobSoft(vec2 p) {\n  float k = uBlobShape.y;\n  if (uBlobNeck.y > 0.0) {\n    float n = (p.x - uBlobNeck.x) / uBlobNeck.y;\n    // A peaked falloff: as the softness drops, the bridge thins into a thread before it breaks.\n    k *= exp(0.2 - sqrt(n * n + 0.04));\n  }\n  // On a small body the bridge belongs to the side that faces the second box: towards the far\n  // edge the softness fades out (uBlobFade: how much, and how far in), or it raises a ridge there.\n  if (uBlobFade.x > 0.0) {\n    float back = smoothstep(-uHalf.y, -uHalf.y + 2.0 * uHalf.y * max(uBlobFade.y, 0.01), p.y * sign(uBlob.y));\n    k *= mix(1.0, back, uBlobFade.x);\n  }\n  return max(k, 1e-3);\n}\n// The glass's own shape: the body, its droplet and its blob.\nfloat selfShape(vec2 p) {\n  float s = bodyShape(p);\n  if (uBlobShape.y <= 0.0) return s;\n  return melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), s, blobSoft(p));\n}\n// A glass this one melts into (COHESION): a rounded box.\nfloat nearBox(int i, vec2 p) {\n  return roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].x);\n}\n// The shape: its own, melted into every glass within reach.\nfloat shape(vec2 p) {\n  float s = selfShape(p);\n  for (int i = 0; i < 4; i++) {\n    if (float(i) >= uNearCount) break;\n    s = melt(nearBox(i, p), s, max(uNearShape[i].z, 1e-3));\n  }\n  return s;\n}\n// What casts the drop shadow: the body alone once a blob has a glass of its own.\nfloat caster(vec2 p) {\n  return uBlobShape.y > 0.0 && uBlobLine.z > 0.5 ? bodyShape(p) : shape(p);\n}\n// The body with corners at least as round as the bend is deep (see uBand in main).\nfloat field(vec2 p) {\n  float f = roundRect(p - vec2(uBodyX, 0.0), uHalf, uFieldRadius);\n  if (uBlobShape.y > 0.0) f = melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), f, blobSoft(p));\n  for (int i = 0; i < 4; i++) {\n    if (float(i) >= uNearCount) break;\n    f = melt(roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].y), f, max(uNearShape[i].z, 1e-3));\n  }\n  return f;\n}\n// The reference darkens linear colour; on sRGB values the same factor is k^(1/2.2).\nfloat dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }\nvec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }\nfloat height(vec2 p, float bevel) {\n  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);\n  return sqrt(1.0 - (1.0 - t) * (1.0 - t));\n}\n// Radial bend (the SVG card's): towards the centre, strongest at the rim, fading over the\n// half size. uRadial is the full bend per axis (design units); uEdgeBand / 0.35 = bendDepth.\nfloat radialRatio(float d) {\n  return clamp(1.0 - abs(d) / (min(uHalf.x, uHalf.y) * uEdgeBand / 0.35), 0.0, 1.0);\n}\n// d = shape(q): the caller has it already.\nvec2 radialBend(vec2 q, float d) {\n  vec2 c = q - vec2(uBodyX, 0.0);\n  float k = pow(radialRatio(d), uBendCurve) * smoothstep(1.5 * uCssPx, -0.5 * uCssPx, d);\n  return -c / max(length(c), 1e-4) * k * uRadial;\n}\n// Frost after the bend: every tap is bent on its own, and taps outside the glass are left\n// out (the SVG filter saw nothing beyond the card), so the rim keeps its colour.\nvec3 frostedRadial(vec2 q, float dq, float sigma) {\n  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);\n  vec3 sum = vec3(0.0);\n  float total = 0.0;\n  for (int i = 0; i < 32; i++) {\n    float f = float(i) + 0.5;\n    float r = sqrt(f / 32.0) * 2.5 * sigma;\n    float a = f * 2.39996323;\n    vec2 t = q + r * vec2(cos(a), sin(a));\n    // One shape per tap: it masks the tap and bends it.\n    float dt = shape(t);\n    float w = exp(-0.5 * r * r / (sigma * sigma)) * step(dt, 0.0);\n    sum += backdrop(toUv(uCenter + t + radialBend(t, dt)), lod) * w;\n    total += w;\n  }\n  return total > 1e-4 ? sum / total : backdrop(toUv(uCenter + q + radialBend(q, dq)), lod);\n}\n// How much of the frost this deep in the glass is read from the picture (0 = worked out here).\n// Within four of the picture's texels of the rim it is worked out in full: it changes too fast\n// there for a smaller picture. The picture fades in over the inner half of that band.\nfloat frostDeep(float d) {\n  if (uFrostPass.x < 1.5) return 0.0;\n  float band = 4.0 * uFrostPass.y * uDevicePx;\n  return 1.0 - smoothstep(-band, -0.5 * band, d);\n}\nvec3 frostPicture() {\n  return texture(uFrostPic, gl_FragCoord.xy * uFrostPass.zw).rgb;\n}\n\nvoid main() {\n  // The frost's own pass draws one texel for every uFrostPass.y pixels each way, and a little\n  // past the rim, so that a pixel on the rim finds its neighbours in the picture.\n  bool pre = uFrostPass.x > 0.5 && uFrostPass.x < 1.5;\n  vec2 fc = pre ? gl_FragCoord.xy * uFrostPass.y : gl_FragCoord.xy;\n  float frostReach = pre ? 1.0 + 2.0 * uFrostPass.y * uDevicePx : 1.0;\n  vec2 px = vec2(fc.x, uSize.y - fc.y);\n  vec2 local = px / uUnit - uCenter;\n  float dist = shape(local);\n\n  // Melted into other glass (COHESION), both canvases draw one body: each its own side of the line\n  // where the two glasses are as near (side: how much nearer the nearest neighbour is here). What\n  // the look depends on is shared across the bridge: a neighbour takes r / (1 + Σ r) of it, none\n  // deep in this glass, half on that line, all of it deep in its own glass. Both canvases work out\n  // the same values on the line, so it does not show. Without neighbours, each is this glass's own.\n  float side = -1.0;\n  float share = 1.0;\n  float mine = dist;\n  float nearTotal = 1.0;\n  float nearT[4] = float[4](0.0, 0.0, 0.0, 0.0);\n  float nearD[4] = float[4](0.0, 0.0, 0.0, 0.0);\n  float scale = 1.0;\n  float bevel = uBevel;\n  float refract = uRefract;\n  float blurShift = uBlurShift;\n  float shadowAmount = uShadow;\n  float shadowSoft = uShadowSoft;\n  float shadowOffset = uShadowOffset;\n  float ny = local.y / uHalf.y;\n  float nx = (local.x - uBodyX) / uHalf.x;\n  float ly = local.y;\n  vec2 lightDir = uLightDir;\n  vec3 lineColor = uBorder;\n  float lineAlpha = step(1e-4, uBorderWidth) * uBorderAlpha;\n  float lineWidth = uBorderWidth;\n  vec3 mirrorShape = vec3(uMirror.z, uReach, uSoft);\n  float glowNear = 0.0;\n  float lightNear = 0.0;\n  float ownLight = 1.0;\n  if (uNearCount > 0.0) {\n    mine = selfShape(local);\n    float nearest = 1e9;\n    float sumScale = 1.0;\n    float sumBevel = uBevel;\n    float sumRefract = uRefract;\n    vec3 sumShadow = vec3(uShadow, uShadowSoft, uShadowOffset);\n    vec3 sumPlace = vec3(ny, nx, ly);\n    vec2 sumDir = uLightDir;\n    vec3 sumLine = uBorder * lineAlpha;\n    float sumAlpha = lineAlpha;\n    float sumWidth = uBorderWidth * lineAlpha;\n    vec3 sumMirror = mirrorShape;\n    float apartAll = 0.0;\n    float glowJoined = 0.0;\n    float lightJoined = 0.0;\n    for (int i = 0; i < 4; i++) {\n      if (float(i) >= uNearCount) break;\n      float d = nearBox(i, local);\n      nearD[i] = d;\n      nearest = min(nearest, d);\n      // How far this point has gone over to the neighbour: 0 to 1 across the bridge's softness.\n      float t = clamp(0.5 + (mine - d) / max(uNearShape[i].z, 1e-3), 0.0, 1.0);\n      nearT[i] = t;\n      float r = t / max(1.0 - t, 1e-4);\n      nearTotal += r;\n      vec4 n = uNear[i];\n      sumScale += r * uNearShade[i].w;\n      sumBevel += r * uNearShape[i].w;\n      sumRefract += r * uNearLook[i].x;\n      sumShadow += r * uNearShade[i].xyz;\n      sumPlace += r * vec3((local.y - n.y) / n.w, (local.x - n.x) / n.z, local.y - n.y);\n      sumDir += r * vec2(cos(uNearLook[i].w), sin(uNearLook[i].w));\n      float a = uNearLine[i].w;\n      sumLine += r * a * uNearLine[i].rgb;\n      sumAlpha += r * a;\n      sumWidth += r * a * uNearLook[i].z;\n      sumMirror += r * uNearMirror[i].xyz;\n      // The light of a press on either glass: shared like the rest while they are apart, and all of\n      // it everywhere once they are joined, so it runs on through the whole body.\n      // ...fading as it goes deeper into this glass from the line between them, as a reflection would.\n      float join = uNearPair[i].y * exp(-max(d - mine, 0.0) / max(uHalf.y * uNearFade, 0.5));\n      float apart = r * (1.0 - join);\n      apartAll += apart;\n      vec2 gd = (local - uNearGlow[i].xy) / max(uNearGlow[i].z, 1.0);\n      float glow = uNearGlow[i].w * exp(-dot(gd, gd));\n      float light = uNearLight[i].w * max(1.0 - length(local - uNearLight[i].xy) / max(uNearLight[i].z, 1e-3), 0.0);\n      glowNear += apart * glow;\n      lightNear += apart * light;\n      glowJoined += join * glow;\n      lightJoined += join * light;\n    }\n    side = mine - nearest;\n    share = clamp(0.5 - side / (4.0 * uDevicePx), 0.0, 1.0);\n    // Lengths built into the look (in design units) follow the shared design unit.\n    scale = sumScale / nearTotal;\n    bevel = sumBevel / nearTotal;\n    refract = sumRefract / nearTotal;\n    blurShift = uBlurShift + log2(max(scale, 1e-3));\n    shadowAmount = sumShadow.x / nearTotal;\n    shadowSoft = sumShadow.y / nearTotal;\n    shadowOffset = sumShadow.z / nearTotal;\n    ny = sumPlace.x / nearTotal;\n    nx = sumPlace.y / nearTotal;\n    ly = sumPlace.z / nearTotal;\n    if (dot(sumDir, sumDir) > 1e-6) lightDir = normalize(sumDir);\n    lineAlpha = sumAlpha / nearTotal;\n    if (sumAlpha > 1e-4) {\n      lineColor = sumLine / sumAlpha;\n      lineWidth = sumWidth / sumAlpha;\n    }\n    mirrorShape = sumMirror / nearTotal;\n    glowNear = glowNear / nearTotal + glowJoined;\n    lightNear = lightNear / nearTotal + lightJoined;\n    ownLight = 1.0 - apartAll / nearTotal;\n  }\n\n  // Drop shadow: tight + ambient, kept near the glass, faded before the canvas edge.\n  float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;\n  // (uShadowFlush: the shadow is whole from the edge on, with no lighter band between it and the glass.)\n  float outside = mix(smoothstep(-4.0 * scale, 14.0 * scale, dist), 1.0, uShadowFlush);\n  float near = 1.0 - smoothstep(-6.0 * scale, shadowSoft, caster(local - vec2(0.0, shadowOffset)));\n  float far = 1.0 - smoothstep(-10.0 * scale, shadowSoft * 1.5, caster(local - vec2(0.0, shadowOffset * 1.6)));\n  float border = min(min(px.x, px.y), min(uSize.x - px.x, uSize.y - px.y));\n  float sh = clamp((near + far) * shadowAmount * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);\n  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));\n\n  // Glow (see below): its strength here. It stays inside the glass unless a halo is asked for\n  // (uGlowHalo: 1 = around the body, 2 = around the blob; and how much).\n  float glowAt = 0.0;\n  if (uGlow.w > 0.0) {\n    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);\n    glowAt = uGlow.w * exp(-dot(gd, gd));\n    if (uGlowHalo.x > 0.5) {\n      // Past that edge it brightens the page the same way: the page's own colour at its\n      // brightest, laid over just thick enough to lift the surface colour to L^(1 / (1 + halo)).\n      float edgeDist = uGlowHalo.x > 1.5 ? roundRect(local - uBlob.xy, uBlob.zw, uBlobShape.x) : roundRect(local - vec2(uBodyX, 0.0), uHalf, uRadius);\n      float halo = glowAt * uGlowHalo.y * exp(-max(edgeDist, 0.0) / 28.0) * smoothstep(0.0, 14.0, border);\n      float pageL = max(dot(uSurface, vec3(0.2126, 0.7152, 0.0722)), 1e-4);\n      float pageMax = max(max(uSurface.r, uSurface.g), uSurface.b);\n      float cover = clamp((pow(pageL, 1.0 / (1.0 + halo)) / pageL - 1.0) * pageMax / max(1.0 - pageMax, 1e-3), 0.0, 1.0);\n      outsideCol = vec4(uSurface / max(pageMax, 1e-3) * cover, cover + outsideCol.a * (1.0 - cover));\n    }\n  }\n\n  // Outside the glass the shadow (and the halo) is the whole pixel: about half of every canvas\n  // stops here, before the bevel, the bend and the light are worked out.\n  float aa = max(fwidth(dist), 1e-4);\n  float mask = 1.0 - smoothstep(-aa, aa, dist);\n  // Past the line, the neighbour's own canvas draws the body: here only this glass's share of the\n  // shadow the two cast together. Along the line the two canvases cross-fade over a few px: the\n  // one beneath draws its glass a little past the line, and the one above fades in over it, so\n  // what little the two pictures differ by (each blurs its own picture of the page) does not show\n  // as a line. cover: how much of the glass this canvas draws here.\n  float cover = 1.0;\n  if (uNearCount > 0.0) {\n    outsideCol *= share;\n    float fade = 4.0 * uCssPx;\n    for (int i = 0; i < 4; i++) {\n      if (float(i) >= uNearCount) break;\n      float s = mine - nearD[i];\n      if (uNearPair[i].x > 0.5) cover *= step(s, fade + 2.0 * uDevicePx);\n      else cover *= smoothstep(fade, -fade, s);\n    }\n    if (cover <= 0.0 && !pre) {\n      outColor = outsideCol * (1.0 - mask);\n      return;\n    }\n  }\n  if (mask <= 0.0 && !pre) {\n    outColor = outsideCol;\n    return;\n  }\n\n  // The lighting belongs to the body. A melted blob takes none of it (no reflection, inner\n  // shading, rim light or caustic): its face stays flat, and the light fades out where it begins.\n  float lit = 1.0;\n  if (uBlobShape.y > 0.0) lit = 1.0 - smoothstep(-2.0, 8.0, roundRect(local - vec2(uBodyX, 0.0), uHalf, uRadius));\n  // A blob with a glass of its own: its tint, frost and bend take over where the light leaves.\n  float own = (1.0 - lit) * uBlobLine.z;\n  float frostCover = mix(uFrost, uBlobMat.x, own);\n  float frostBlur = mix(uFrostBlur, uBlobMat.y, own);\n  float bendCurve = mix(uBendCurve, uBlobMat.z, own);\n  float edgeBand = mix(uEdgeBand, uBlobMat.w, own);\n\n  // Surface normal from the bevel height field.\n  float e = 1.25 * scale;\n  float h = height(local, bevel);\n  vec2 grad = vec2(height(local + vec2(e, 0.0), bevel) - h, height(local + vec2(0.0, e), bevel) - h) / e;\n  vec3 normal = normalize(vec3(-grad * 42.0 * scale, 1.0));\n  float depth = clamp(1.0 - h, 0.0, 1.0);\n  float edge = 1.0 - smoothstep(0.0, bevel * edgeBand, -dist);\n  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);\n\n  vec3 glass;\n  if (uTextured > 0.5 && (uRadial.x > 0.0 || uRadial.y > 0.0)) {\n    // Radial bend, then frost: the old SVG card's rim.\n    float ratio = radialRatio(dist);\n    float sharpLod = max(uBlurShift, 0.0);\n    if (uFrostBlur > 0.0 && dist < frostReach) {\n      float deep = frostDeep(dist);\n      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);\n      if (deep < 1.0) frost = mix(frostedRadial(local, dist, uFrostBlur * mix(1.0, uFrostEdge, pow(ratio, 1.3))), frost, deep);\n      if (pre) {\n        outColor = vec4(frost, 1.0);\n        return;\n      }\n      glass = uFrostMix < 1.0 ? mix(bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod), frost, uFrostMix) : frost;\n    } else {\n      glass = bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod);\n    }\n    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);\n  } else if (uTextured > 0.5) {\n    // Refraction: magnify the middle, bend inwards at the rim, split colours slightly.\n    // A lens with square corners (uBand > 0) bends deeper than its corner radius. The\n    // bend then follows a shape whose corners are at least that round: on the real\n    // shape its direction would break along the diagonals. Mask and light keep the real shape.\n    float bendEdge = edge;\n    vec2 bendDir = dir;\n    if (uBand > 0.0) {\n      float fd = field(local);\n      bendDir = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);\n      bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);\n    }\n    vec2 magnified = local / (uMag * h + 1.0);\n    vec2 bend = -bendDir * refract * pow(bendEdge, bendCurve);\n    float split = uDisp * 0.35 * (1.0 - own);\n    float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + blurShift, 0.0);\n    vec2 at = uCenter + magnified;\n    if (frostBlur > 0.0 && dist < frostReach) {\n      // Frosted (inside the glass only: outside, nothing of it shows). The frost hides the\n      // colour split, so one bent point is enough; uFrostMix lets the sharp bend show through.\n      float deep = frostDeep(dist);\n      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);\n      if (deep < 1.0) frost = mix(frosted(at + bend, frostBlur * mix(1.0, uFrostEdge, pow(bendEdge, 1.3))), frost, deep);\n      if (pre) {\n        outColor = vec4(frost, 1.0);\n        return;\n      }\n      glass = uFrostMix < 1.0 ? mix(bent(at, bend, split, lod), frost, uFrostMix) : frost;\n    } else {\n      glass = bent(at, bend, split, lod);\n    }\n    // Vibrancy: what shows through, more (or less) saturated.\n    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);\n  } else {\n    // Tinted glass: its own colour in the middle, thinning towards the rim.\n    glass = mix(uSurface, uColor, 1.0 - edge * uEdgeClear);\n  }\n\n  // (The frost's own pass ends here: where there is no frost, its picture is empty.)\n  if (pre) {\n    outColor = vec4(0.0);\n    return;\n  }\n\n  // Top reflection.\n  float top = ((1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * uTopRefl * 0.6 + uTopBase) * lit;\n  vec3 topDim = dim(1.0 - vec3(1.0, 1.0, 0.72) * top);\n  glass *= topDim;\n  vec3 seenThrough = glass;\n\n  // Frosted resting state: a still lens is the flat highlight colour.\n  glass = mix(glass, uColor, frostCover * step(0.5, uTextured));\n  // Melted into a neighbour (COHESION), the glass turns into that one's tint or colour across the\n  // bridge. Clear glass beside tinted turns all the way by the line, for the tinted side cannot\n  // draw what lies behind: that one keeps its own look, and the clear side meets it there.\n  float mirrorShare = 1.0;\n  if (uNearCount > 0.0) {\n    vec3 sumLook = glass;\n    float sumW = 1.0;\n    float sumMirrors = 1.0;\n    for (int i = 0; i < 4; i++) {\n      if (float(i) >= uNearCount) break;\n      bool clearNear = uNearLook[i].y > 0.5;\n      float t = clearNear == (uTextured > 0.5) ? nearT[i] : (clearNear ? 0.0 : min(1.0, 2.0 * nearT[i]));\n      float w = t / max(1.0 - t, 1e-4);\n      vec3 look = clearNear ? mix(seenThrough, uNearTint[i].rgb, uNearTint[i].a) : mix(uSurface, uNearTint[i].rgb, 1.0 - edge * uEdgeClear) * topDim;\n      sumLook += w * look;\n      sumW += w;\n      sumMirrors += w * uNearMirror[i].w;\n    }\n    glass = sumLook / sumW;\n    // What it mirrors is shared the same way: towards tinted glass, which mirrors nothing, it fades\n    // out. Each canvas mirrors its own picture of the surroundings, so the mirror fades out across\n    // the bridge too, to nothing on the line: the middle of one body mirrors nothing anyway.\n    mirrorShare = sumMirrors / sumW;\n    for (int i = 0; i < 4; i++) {\n      if (float(i) >= uNearCount) break;\n      mirrorShare *= 1.0 - 4.0 * nearT[i] * (1.0 - nearT[i]);\n    }\n  }\n\n  // Inner shading: just inside the rim, a wide band on the left, a deep ring.\n  float up = clamp(-dir.y, 0.0, 1.0);\n  float right = clamp(dir.x, 0.0, 1.0);\n  float left = clamp(-dir.x, 0.0, 1.0);\n  float down = clamp(dir.y, 0.0, 1.0);\n  float inner = uInner * lit;\n  float innerBand = smoothstep(bevel * -0.19, bevel * -0.024, dist);\n  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2);\n  float deepBand = smoothstep(bevel * -0.73, bevel * -0.13, dist);\n  glass *= dim(1.0 - deepBand * left * inner * 2.0);\n  float hx = (dist + bevel * 0.45) / (bevel * 0.26);\n  float ring = exp(-hx * hx);\n  glass *= dim(1.0 - ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5);\n\n  // Rim light + fresnel; leans a little towards the cursor when there is one.\n  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);\n  float rimW = max(uDevicePx * 1.1, scale) * uRimWidth;\n  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));\n  float fall = exp(-(ly / (30.0 * scale)) * (ly / (30.0 * scale)));\n  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;\n  float lightCos = dot(dir, lightDir);\n  float facing = clamp(lightCos, 0.0, 1.0);\n  float away = clamp(-lightCos, 0.0, 1.0);\n  float aimed = facing * facing * 0.9 + away * away * 0.55;\n  float lean = uLightMix * 0.4;\n  float rimDir = mix(studio, aimed, lean);\n  float front = mix(right, facing, lean);\n  float back = mix(left, away, lean);\n  // What this point of the glass mirrors. The bevel is a curved mirror: its very edge looks far\n  // out, the way the rim faces there, and the look shortens with depth, down to nothing at the\n  // band's inner end (uMirror.z). So a neighbour's picture is squeezed into the rim, deepest\n  // where it is nearest and thinner as the rim turns away from it: a crescent on a round glass,\n  // on a pill a band that tapers round the ends. Each point gathers a soft patch of the\n  // surroundings (uSoft wide) at three places along its look, so the picture has no hard edge.\n  float into = clamp(-dist / mirrorShape.x, 0.0, 1.0);\n  float look = mirrorShape.y * (1.0 - into);\n  vec2 rimAt = uCenter + local - dir * dist;\n  vec2 across = vec2(-dir.y, dir.x) * mirrorShape.z * 0.7;\n  vec3 seen = vec3(0.0);\n  for (int i = 0; i < 3; i++) {\n    vec2 at = rimAt + dir * look * (0.4 + 0.3 * float(i));\n    seen += (around(at, mirrorShape.z) * 0.4 + around(at + across, mirrorShape.z) * 0.3 + around(at - across, mirrorShape.z) * 0.3) * uSeen[i];\n  }\n  // The light is white where it lands; the far side and the bottom are lit by what bounces back\n  // from the surroundings, and take their colour (white from anything dark or grey).\n  float seenMax = max(max(seen.r, seen.g), seen.b);\n  vec3 bounce = mix(vec3(1.0), seen / max(seenMax, 1e-3), smoothstep(0.08, 0.5, seenMax) * uBounce.y);\n  vec3 rimCol = mix(vec3(1.0), bounce, down * 0.6);\n  rimCol = mix(rimCol, bounce * uBounce.x, back * 0.85);\n  glass += rimCol * (rimLine * rimDir * uRim + fresnel * front * uFresnel * step(0.001, uRim)) * lit;\n\n  // Reflection: the rim mirrors what differs from the surface the glass sits on. A neighbour\n  // of another colour shows on the rim that faces it; a darker one dims it a little.\n  // (uMirror: on the line, in the band inside it, that band's depth, the dimming. uSeen.w: the gain.)\n  // much: how far what is seen differs from the surface; hue: that difference at full strength.\n  vec3 differs = (seen - uSurface) * uSeen.w;\n  float much = max(max(abs(differs.r), abs(differs.g)), abs(differs.b));\n  vec3 hue = differs / max(much, 1e-4);\n  much = min(much, 1.0);\n  // On the rim it is the rim light's own line, no thicker; the band begins inside that line.\n  float band = pow(1.0 - into, uFall) * uMirror.y * smoothstep(0.0, rimW * 1.8, -dist);\n  float mirror = min(lit * max(rimLine * uMirror.x, band), 1.0) * much * mirrorShare;\n  // What it lacks of the surface's colour is taken out of the glass; then the glass is lifted\n  // towards the neighbour's colour: dark glass mirrors it on any page.\n  glass *= 1.0 - max(-hue, 0.0) * mirror * uMirror.w;\n  glass += max(clamp(uSurface + hue, 0.0, 1.0) - glass, 0.0) * mirror;\n\n  // Glow: light let in at one point, fading smoothly with distance. It brightens whatever glass\n  // is near, evenly from the middle to the rim, a melted blob included (the halo is above),\n  // unless the light is kept to the body (uGlowBlob: how much of it the blob takes).\n  // Melted, the light of a press on a neighbour runs on into this side of the bridge.\n  float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);\n  float glowHere = glowAt * mix(uGlowBlob, 1.0, lit);\n  if (uNearCount > 0.0) glowHere = glowHere * ownLight + glowNear;\n  glass *= pow(glassL, 1.0 / (1.0 + glowHere)) / glassL;\n\n  // Pointer light (LIGHT): white laid over the glass, strongest where the press landed and falling\n  // off evenly to nothing at its radius. (uLight: its centre, its radius, how white.)\n  float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;\n  if (uNearCount > 0.0) white = white * ownLight + lightNear;\n  if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 1.0));\n\n  // Caustic: warm light gathering inside the bottom edge.\n  glass += vec3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * uCaustic * lit;\n\n  // Bordered body (outline buttons): a flat line just inside the edge.\n  glass = mix(glass, lineColor, smoothstep(-lineWidth - aa, -lineWidth + aa, dist) * lineAlpha);\n  // An outline on the very edge, over that line: what is left of the line shows just inside it.\n  if (uOutlineWidth > 0.0) glass = mix(glass, uOutline.rgb, smoothstep(-uOutlineWidth - aa, -uOutlineWidth + aa, dist) * uOutline.a);\n  // ...and the white line of a blob with its own glass.\n  glass = mix(glass, vec3(1.0), smoothstep(-uBlobLine.x - aa, -uBlobLine.x + aa, dist) * uBlobLine.y * own);\n  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask * cover);\n  // Front layer (selected labels) sits on the frosted pill and fades as the lens clears.\n  vec4 fg = texture(uFront, gl_FragCoord.xy / uSize) * mask * cover * uFrost * step(0.5, uTextured);\n  outColor = fg + col * (1.0 - fg.a);\n}\n", L;
function de() {
	return typeof window > "u" ? null : (L === void 0 && (L = function() {
		let e = document.createElement("canvas"), t = e.getContext("webgl2", {
			alpha: !0,
			premultipliedAlpha: !0,
			antialias: !1
		});
		if (!t) return null;
		let n = (e, n) => {
			let r = t.createShader(e);
			return r ? (t.shaderSource(r, n), t.compileShader(r), r) : null;
		}, r = n(t.VERTEX_SHADER, I), i = n(t.FRAGMENT_SHADER, ue), a = t.createProgram();
		if (!r || !i || !a) return null;
		if (t.attachShader(a, r), t.attachShader(a, i), t.linkProgram(a), !t.getProgramParameter(a, t.LINK_STATUS)) {
			for (let e of [r, i]) t.getShaderParameter(e, t.COMPILE_STATUS) || console.warn("[liquid-glass] shader failed to compile", t.getShaderInfoLog(e));
			return null;
		}
		t.useProgram(a), t.bindBuffer(t.ARRAY_BUFFER, t.createBuffer()), t.bufferData(t.ARRAY_BUFFER, new Float32Array([
			-1,
			-1,
			3,
			-1,
			-1,
			3
		]), t.STATIC_DRAW);
		let o = t.getAttribLocation(a, "a");
		t.enableVertexAttribArray(o), t.vertexAttribPointer(o, 2, t.FLOAT, !1, 0, 0);
		let s = () => {
			let e = document.createElement("canvas");
			return {
				canvas: e,
				ctx: e.getContext("2d")
			};
		}, c = (e) => {
			t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, e ? t.LINEAR_MIPMAP_LINEAR : t.LINEAR);
		}, l = (e) => {
			let n = t.createTexture();
			return t.bindTexture(t.TEXTURE_2D, n), t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, 1, 1, 0, t.RGBA, t.UNSIGNED_BYTE, /* @__PURE__ */ new Uint8Array(4)), c(e), e && t.generateMipmap(t.TEXTURE_2D), n;
		}, u = (e, n, r) => {
			let i = n.width, a = n.height;
			!e.tex || e.w !== i || e.h !== a ? (e.tex && t.deleteTexture(e.tex), e.tex = t.createTexture(), t.bindTexture(t.TEXTURE_2D, e.tex), c(r), t.texStorage2D(t.TEXTURE_2D, r ? Math.floor(Math.log2(Math.max(i, a))) + 1 : 1, t.RGBA8, i, a), e.w = i, e.h = a) : t.bindTexture(t.TEXTURE_2D, e.tex), t.texSubImage2D(t.TEXTURE_2D, 0, 0, 0, t.RGBA, t.UNSIGNED_BYTE, n), r && t.generateMipmap(t.TEXTURE_2D);
		}, d = s(), f = s();
		if (!d.ctx || !f.ctx) return null;
		let p = /* @__PURE__ */ new Map(), m = 0, h = (e, t) => {
			let n = s();
			return n.canvas.width = e, n.canvas.height = t, n;
		}, g = (e, t, n, r) => {
			let i = `${e}x${t}|${n}x${r}`, a = p.get(i);
			if (!a) {
				if (p.size >= 12) {
					let e = "", t = 1e400;
					for (let [n, r] of p) r.used < t && ([e, t] = [n, r.used]);
					let n = p.get(e);
					for (let e of n ? [n.back, n.front] : []) e && (e.canvas.width = e.canvas.height = 0);
					p.delete(e);
				}
				p.set(i, a = {
					back: h(e, t),
					front: null,
					used: 0
				});
			}
			return n && !a.front && (a.front = h(n, r)), a.used = ++m, a;
		}, _ = { most: 2 }, v = (e, t) => {
			let n = e.refraction;
			if (!n || e.blob?.material || P(n.blurMix ?? 1) < 1) return 0;
			let r = Math.max(0, n.blur ?? 0) * Math.min(1, Math.max(.05, e.tune?.frostEdge ?? 1)) * t;
			return r > 0 ? P(Math.floor(Math.log2(r * .8) - .5), 0, _.most) : 0;
		}, ee = /* @__PURE__ */ new Map(), y = s();
		if (!y.ctx) return null;
		let b = [], x = /* @__PURE__ */ new Map(), te = !1, S = !1, ne = {
			back: l(!0),
			front: l(!1)
		};
		t.activeTexture(t.TEXTURE3), t.bindTexture(t.TEXTURE_2D, ne.front), t.activeTexture(t.TEXTURE0), t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL, !0), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !0), t.uniform1i(t.getUniformLocation(a, "uBack"), 0), t.uniform1i(t.getUniformLocation(a, "uFront"), 1), t.uniform1i(t.getUniformLocation(a, "uAround"), 2);
		let D = {
			area: 15e4,
			sigma: 5,
			texel: 2.5,
			most: 3
		};
		t.uniform1i(t.getUniformLocation(a, "uFrostPic"), 3);
		let k = t.getUniformLocation(a, "uFrostPass"), ie = 0, F = {
			tex: null,
			fbo: null,
			w: 0,
			h: 0,
			broken: !1
		}, se = (e, n) => {
			if (F.broken) return !1;
			if (F.tex && F.w >= e && F.h >= n) return !0;
			let r = Math.max(F.w, e), i = Math.max(F.h, n);
			return F.tex && t.deleteTexture(F.tex), F.tex = t.createTexture(), t.activeTexture(t.TEXTURE3), t.bindTexture(t.TEXTURE_2D, F.tex), c(!1), t.texStorage2D(t.TEXTURE_2D, 1, t.RGBA8, r, i), F.fbo ??= t.createFramebuffer(), t.bindFramebuffer(t.FRAMEBUFFER, F.fbo), t.framebufferTexture2D(t.FRAMEBUFFER, t.COLOR_ATTACHMENT0, t.TEXTURE_2D, F.tex, 0), F.broken = t.checkFramebufferStatus(t.FRAMEBUFFER) !== t.FRAMEBUFFER_COMPLETE, t.bindFramebuffer(t.FRAMEBUFFER, null), F.w = r, F.h = i, !F.broken;
		}, ce = /* @__PURE__ */ new Map(), de = (e) => (ce.has(e) || ce.set(e, t.getUniformLocation(a, e)), ce.get(e) ?? null), et = [], tt = [], nt = [], R = (e, t, n, r, i) => {
			tt.push(e), nt.push(n === void 0 ? 1 : r === void 0 ? 2 : i === void 0 ? 3 : 4), et.push(t, n ?? 0, r ?? 0, i ?? 0);
		}, z = /* @__PURE__ */ new Map(), rt = () => {
			for (let e = 0; e < tt.length; e++) {
				let n = e * 4, r = et[n], i = et[n + 1], a = et[n + 2], o = et[n + 3], s = z.get(tt[e]);
				if (s && s[0] === r && s[1] === i && s[2] === a && s[3] === o) continue;
				s ? [s[0], s[1], s[2], s[3]] = [
					r,
					i,
					a,
					o
				] : z.set(tt[e], s = [
					r,
					i,
					a,
					o
				]);
				let c = de(tt[e]);
				nt[e] === 1 ? t.uniform1f(c, r) : nt[e] === 2 ? t.uniform2f(c, r, i) : nt[e] === 3 ? t.uniform3f(c, r, i, a) : t.uniform4f(c, r, i, a, o);
			}
		}, it = /* @__PURE__ */ new WeakMap(), B = /* @__PURE__ */ new Set(), V = window.matchMedia("(prefers-reduced-motion: reduce)"), at = !1, ot = document.createElement("canvas");
		ot.width = ot.height = 1;
		let st = ot.getContext("2d", { willReadFrequently: !0 }), ct = /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i, lt = /* @__PURE__ */ new Map(), H = (e) => {
			if (!st) return [
				1,
				1,
				1,
				1
			];
			let t = ct.test(e) && !/currentcolor/i.test(e), n = t ? lt.get(e) : void 0;
			if (n) return [
				n[0],
				n[1],
				n[2],
				n[3]
			];
			let r = document.createElement("span");
			r.style.color = e, document.body.appendChild(r);
			let i = getComputedStyle(r).color;
			r.remove(), st.clearRect(0, 0, 1, 1), st.fillStyle = i, st.fillRect(0, 0, 1, 1);
			let [a, o, s, c] = st.getImageData(0, 0, 1, 1).data;
			return t && (lt.size > 400 && lt.clear(), lt.set(e, [
				a / 255,
				o / 255,
				s / 255,
				c / 255
			])), [
				a / 255,
				o / 255,
				s / 255,
				c / 255
			];
		}, U = {
			x: 0,
			y: 0,
			active: !1,
			moved: !1,
			mix: 0
		}, W = {
			x: 0,
			y: 0,
			over: null,
			id: -1
		}, G = /* @__PURE__ */ new Map(), K = !1, q = (e) => e.canvas.parentElement, ut = (e) => !!e.blob && Math.abs(W.x - (e.sx - e.bodyX + e.blob.x)) <= e.blob.hx && Math.abs(W.y - (e.sy + e.blob.y)) <= e.blob.hy, dt = (e, t) => {
			if ((Math.abs(W.x - t.sx) > t.hx || Math.abs(W.y - t.sy) > t.hy) && !ut(t)) return !1;
			if (t.free) return !0;
			let n = q(e);
			return !!n && W.over instanceof Node && n.contains(W.over) && !n.matches(":disabled, [data-disabled], [aria-disabled=\"true\"]");
		}, en = (e) => {
			let t = q(e);
			for (let [n, r] of G) {
				let i = q(n);
				if (n !== e && !r.free && n.visible && t && i && i !== t && t.contains(i) && dt(n, r)) return !1;
			}
			return !0;
		}, tn = (e, t, n) => {
			let r = G.get(e);
			if (!r) return !1;
			let i = r.press || r.key, a = O.on && i ? O.press : 0;
			if (n) {
				let e = r.glow.x !== a;
				return r.glow.x = a, r.glow.v = 0, e;
			}
			return C(r.glow, a, i ? {
				omega: 2 * Math.PI / Math.max(O.rise, .01),
				zeta: P(1 - O.riseBounce, .05, 1)
			} : {
				omega: 2 * Math.PI / Math.max(O.fade, .01),
				zeta: 1
			}, t);
		}, nn = ":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])", rn = /* @__PURE__ */ new Map(), J = (e) => {
			if (e <= 0) return w;
			if (e >= 1) return E;
			let t = { ...w };
			for (let n of Object.keys(t)) t[n] = N(w[n], E[n], e);
			return t;
		}, Y = (e, t, n, r) => {
			let i = q(e);
			if (!i) return null;
			let a = rn.get(e);
			a || rn.set(e, a = {
				glow: {
					x: 0,
					v: 0
				},
				spread: {
					x: 0,
					v: 0
				},
				x: 0,
				y: 0,
				hold: 0,
				level: 0,
				small: 0,
				height: 0,
				by: -1,
				key: !1,
				choice: !1
			});
			let o = i.getBoundingClientRect();
			a.glow.x < .08 && (a.spread.x = a.spread.v = 0), a.x = t === void 0 ? 0 : P(t - (o.left + o.width / 2), -o.width / 2, o.width / 2), a.y = n === void 0 ? 0 : P(n - (o.top + o.height / 2), -o.height / 2, o.height / 2), a.choice = !!r, a.height = (r ?? i).offsetHeight, a.small = r ? 0 : 1 - oe(2, 2.4, i.offsetWidth / Math.max(a.height, 1));
			let s = J(a.small);
			return a.level = Math.min(Math.max(a.glow.x, 0) + (r ? s.select : 1), s.stack), a.hold = s.hold, $(), a;
		}, an = (e, t, n) => {
			let r = rn.get(e);
			if (!r) return !1;
			if (n) {
				let e = r.glow.x !== 0;
				return r.glow.x = r.glow.v = r.spread.x = r.spread.v = r.hold = 0, e;
			}
			let i = r.by !== -1 || r.key || r.hold > 0, a = r.hold > 0;
			r.hold = Math.max(0, r.hold - t);
			let o = J(r.small), s = C(r.glow, i ? r.level : 0, {
				omega: i ? o.riseSpeed : o.fadeSpeed,
				zeta: 1
			}, t), c = C(r.spread, i || r.glow.x > .004 ? 1 : 0, {
				omega: o.spreadSpeed,
				zeta: 1
			}, t);
			return a || s || c && r.glow.x > .004;
		}, on = (e) => {
			let t = rn.get(e);
			if (!t || t.glow.x <= .004) return;
			let n = J(t.small), r = Math.max(.5, e.grow ?? 1), i = P(t.spread.x), a = t.choice ? n.selectReach + n.selectSpread * i : n.reach + n.spread * i;
			return {
				x: t.x / r,
				y: t.y / r,
				r: t.height * a,
				amount: Math.max(0, t.glow.x) * n.amount,
				blob: 1
			};
		}, X = /* @__PURE__ */ new Map(), sn = (e) => {
			let t = X.get(e);
			return t || X.set(e, t = {
				x: {
					x: 0,
					v: 0
				},
				y: {
					x: 0,
					v: 0
				},
				by: null,
				driftX: 0,
				driftY: 0,
				own: null,
				moved: "",
				scaled: ""
			}), t;
		}, cn = (e, t) => {
			let n = e.getBoundingClientRect();
			return {
				x: n.left + n.width / 2 - t.x.x,
				y: n.top + n.height / 2 - t.y.x
			};
		}, Z = (e, t) => {
			t.by = null, e.held = !1;
		}, ln = (e, t, n) => {
			let r = X.get(e);
			if (!r && e.grow === void 0) return !1;
			let i = q(e);
			if (!i) return !1;
			let a = r ?? sn(e);
			a.by && (e.pull !== !0 || !A.on) && Z(e, a);
			let o = 1, s = 1, c = !1;
			if (n) a.x.x = a.x.v = a.y.x = a.y.v = a.driftX = a.driftY = 0;
			else if (a.by || a.x.x !== 0 || a.y.x !== 0 || a.x.v !== 0 || a.y.v !== 0 || a.driftX !== 0 || a.driftY !== 0) {
				let e = Math.max(i.offsetWidth, 1), n = Math.max(i.offsetHeight, 1), r = Math.max(e, n), l = r <= A.smallUntil, u = 0, d = 0, f = a.by;
				if (f) {
					let o = cn(i, a), s = l ? f.nowX - f.x - (o.x - f.cx) : f.nowX - P(f.nowX, o.x - e / 2, o.x + e / 2), c = l ? f.nowY - f.y - (o.y - f.cy) : f.nowY - P(f.nowY, o.y - n / 2, o.y + n / 2), p = l ? A.smallReach + A.smallReachPerPx * r : Math.min(A.reachMax, A.reach + A.reachPerPx * r);
					u = M(s, p, A.resistance), d = M(c, p, A.resistance), t > 0 && (a.driftX += ((o.x - f.lastX) / t - a.driftX) * Math.min(1, t * A.driftIn), a.driftY += ((o.y - f.lastY) / t - a.driftY) * Math.min(1, t * A.driftIn)), f.lastX = o.x, f.lastY = o.y;
				} else a.driftX = Math.abs(a.driftX) < 1 ? 0 : a.driftX * Math.exp(-t * A.driftOut), a.driftY = Math.abs(a.driftY) < 1 ? 0 : a.driftY * Math.exp(-t * A.driftOut);
				let p = f ? {
					omega: 2 * Math.PI / (A.follow + A.followPerPx * f.size),
					zeta: 1
				} : {
					omega: 2 * Math.PI / A.release,
					zeta: 1 - A.releaseBounce
				}, m = C(a.x, u, p, t), h = C(a.y, d, p, t), g = l ? A.smallStretchMax : A.stretchMax, _ = (e, t, n) => Math.min(g, A.stretch * Math.abs(e.x) / t + A.stretchPerSpeed * Math.abs(e.v) + A.stretchPerDrift * Math.abs(n)), v = _(a.x, e, a.driftX), ee = _(a.y, n, a.driftY);
				o = (1 + v) / Math.sqrt(1 + ee), s = (1 + ee) / Math.sqrt(1 + v), c = !!f || m || h || a.driftX !== 0 || a.driftY !== 0;
			}
			let l = Math.abs(a.x.x) > .01 || Math.abs(a.y.x) > .01, u = `${a.x.x.toFixed(3)}px`, d = `${a.y.x.toFixed(3)}px`, f = l ? a.own ? `calc(${a.own[0]} + ${u}) calc(${a.own[1] ?? "0px"} + ${d})` : `${u} ${d}` : "", p = e.grow ?? 1, m = Math.abs(o - 1) < 1e-4 && Math.abs(s - 1) < 1e-4, h = m ? p === 1 ? "" : p.toFixed(4) : `${(p * o).toFixed(5)} ${(p * s).toFixed(5)}`;
			(f !== a.moved || h !== a.scaled) && (c = !0), f !== a.moved && (i.style.translate = a.moved = f), h !== a.scaled && (i.style.scale = a.scaled = h);
			let g = e.pulled ??= {
				x: 0,
				y: 0,
				sx: 1,
				sy: 1
			};
			return g.x = l ? a.x.x : 0, g.y = l ? a.y.x : 0, g.sx = m ? 1 : o, g.sy = m ? 1 : s, c;
		}, Q = (e) => {
			let t = U.x - e.screenX, n = U.y - e.screenY, r = Math.hypot(t, n), i = e.cursorLight ? U.mix : 0;
			return {
				aim: i > 0 && r > .5 ? Math.round(360 / Math.PI * Math.atan2(n, t)) * Math.PI / 360 : -Math.PI / 2,
				mix: i
			};
		}, un = (e, t) => {
			let n = O.on && t.pointerLight !== !1 ? P(e.glow.x) : 0;
			if (n <= 0) return null;
			let r = .2126 * t.surface[0] + .7152 * t.surface[1] + .0722 * t.surface[2], i = e.onBlob && e.blob ? Math.max(e.blob.hx, e.blob.hy) : Math.max(t.hx, t.hy), a = P(O.size * 2 * i, O.sizeMin, Math.max(O.sizeMin, O.sizeMax));
			return [
				e.x,
				e.y,
				a,
				n * P(N(O.strengthDark, O.strength, oe(.25, .6, r)))
			];
		}, dn = Array.from({ length: 4 }, (e, t) => [
			"uNear",
			"uNearShape",
			"uNearTint",
			"uNearLine",
			"uNearLook",
			"uNearShade",
			"uNearMirror",
			"uNearGlow",
			"uNearLight"
		].map((e) => `${e}[${t}]`)), er = Array.from({ length: 4 }, (e, t) => `uNearPair[${t}]`), tr = dn[0].length * 4 + 2, nr = (e) => e.refraction ? e.strength * Math.max(0, e.tune?.mirror ?? 1) * P((1 - e.refraction.frost) / .4) : 0, rr = (e) => {
			let t = e.reflection ? P(e.reflection.height * T.reach, T.reachMin, Math.max(T.reachMin, T.reachMax)) : 0;
			return {
				deep: Math.max(.01, T.depth) * Math.max(1, Math.min(e.hx, e.hy, t || 1e400)),
				reach: nr(e) > 0 && e.reflection ? t : 0,
				soft: Math.max(0, T.soft) * t
			};
		}, ir = /* @__PURE__ */ new Map(), ar = /* @__PURE__ */ new Set(), or = !1, sr = (e, t) => {
			let n = q(e);
			if (!n || !t || t.width < 2 || t.height < 2) return null;
			let r = t.scale && t.scale > 0 ? t.scale : 1, i = Math.max(0, Math.min(t.radius, t.hx - .5, t.hy - .5)), a = t.refraction ? (t.band ?? 0) * t.unit : 0;
			return {
				v: e,
				m: t,
				host: n,
				g: r,
				sx: t.screenX,
				sy: t.screenY,
				x: t.screenX + t.bodyX * r,
				y: t.screenY,
				hx: Math.max(t.hx, .5 * t.unit) * r,
				hy: Math.max(t.hy, .5 * t.unit) * r,
				r: i * r,
				fr: Math.min(Math.max(i, a), Math.max(0, Math.min(t.hx, t.hy) - .5)) * r,
				rest: 120 * t.unit * r,
				du: t.unit * r
			};
		}, cr = (e, t, n, r, i) => {
			let a = 1 / e.du, o = t.m, s = o.refraction, c = o.border ? Math.max(0, o.borderWidth ?? 1) : 0, l = o.border ?? o.color;
			i.push((t.x - e.sx) * a, (t.y - e.sy) * a, t.hx * a, t.hy * a), i.push(t.r * a, t.fr * a, Math.max(n * a, .001), Math.max(o.bevel, 2) * t.du * a), i.push(o.color[0], o.color[1], o.color[2], s ? P(s.frost) : 0), i.push(l[0], l[1], l[2], c > 0 ? P(o.borderAlpha ?? 1) : 0), i.push((s?.refract ?? 0) * t.du * a, +!!s, c * t.g * a, Q(o).aim), i.push(o.shadow * o.strength, o.shadowSoftness * t.du * a, o.shadowOffset * t.du * a, t.du * a);
			let u = rr(o), d = nr(e.m);
			i.push(u.deep * t.g * a, u.reach * t.g * a, u.soft * t.g * a, d > 0 ? nr(o) / d : 0);
			let f = o.glow ?? on(t.v);
			f ? i.push((t.sx + f.x * t.g - e.sx) * a, (t.sy + f.y * t.g - e.sy) * a, f.r * t.g * a, Math.max(0, f.amount)) : i.push(0, 0, 1, 0);
			let p = G.get(t.v), m = p ? un(p, o) : null;
			m ? i.push((t.sx + m[0] * t.g - e.sx) * a, (t.sy + m[1] * t.g - e.sy) * a, m[2] * t.g * a, m[3]) : i.push(0, 0, 1, 0), i.push(e.host.compareDocumentPosition(t.host) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0, r);
		}, lr = (e) => {
			let t = [], n = /* @__PURE__ */ new Set();
			for (let r of B) {
				if (r.button !== !0 || !r.visible) continue;
				n.add(r);
				let i = e.get(r);
				i === void 0 && e.set(r, i = r.lens(!1));
				let a = sr(r, i);
				a && t.push(a);
			}
			ar = n;
			let r = /* @__PURE__ */ new Set(), i = /* @__PURE__ */ new Set(), a = /* @__PURE__ */ new Set();
			for (let e of t) {
				let n = [];
				for (let r of t) {
					if (r === e || e.host.contains(r.host) || r.host.contains(e.host)) continue;
					let t = re(Math.min(e.rest, r.rest));
					if (t <= 0) continue;
					let i = Math.max(Math.abs(r.x - e.x) - e.hx - r.hx, Math.abs(r.y - e.y) - e.hy - r.hy), a = t * (1 - oe(.5, 1, i / t));
					a > .05 && n.push({
						b: r,
						gap: i,
						k: a,
						join: (1 - oe(t / 4, t / 2, i)) * P(j.light)
					});
				}
				n.sort((e, t) => e.gap - t.gap);
				let o = [], s = [];
				for (let { b: t, k: r, join: i } of n.slice(0, 4)) cr(e, t, r, i, o), s.push(t.host);
				let c = ir.get(e.v);
				((c?.length ?? 0) !== o.length || o.some((e, t) => e !== c[t])) && r.add(e.v), o.length ? (ir.set(e.v, o), a.add(e.v)) : ir.delete(e.v);
				let l = e.v.near ?? [];
				(l.length !== s.length || s.some((e) => !l.includes(e))) && (e.v.near = s.length ? s : void 0, i.add(e.v));
			}
			for (let e of [...ir.keys()]) a.has(e) || (ir.delete(e), r.add(e));
			return {
				changed: r,
				regrouped: i
			};
		}, ur = (n, r, i, a) => {
			let o = a === void 0 ? n.lens(r) : a, s = it.get(n);
			if (s || it.set(n, s = {
				sent: [],
				box: ""
			}), !o || o.width < 2 || o.height < 2) {
				n.ctx.clearRect(0, 0, n.canvas.width, n.canvas.height), s.sent.length = 0;
				return;
			}
			let c = `${o.left}|${o.top}|${o.width}|${o.height}`;
			if (c !== s.box) {
				s.box = c;
				let e = n.canvas.style;
				e.left = `${o.left}px`, e.top = `${o.top}px`, e.width = `${o.width}px`, e.height = `${o.height}px`;
			}
			let l = Math.min(window.devicePixelRatio || 1, 2), d = Math.max(2, Math.round(o.width * l)), p = Math.max(2, Math.round(o.height * l));
			(n.canvas.width !== d || n.canvas.height !== p) && (n.canvas.width = d, n.canvas.height = p, s.sent.length = 0);
			let m = o.unit, h = o.refraction, _ = !0, S, C, w = !!h && h.paint.length > 1, E = v(o, l);
			if (h) {
				(S = ee.get(n)) || ee.set(n, S = {
					back: {
						tex: null,
						w: 0,
						h: 0
					},
					front: {
						tex: null,
						w: 0,
						h: 0
					},
					w: 0,
					h: 0,
					skip: 0,
					at: 0
				});
				let e = performance.now(), t = S.w === d && S.h === p && S.skip === E;
				if (!(_ = !i && t && e - S.at < 120)) {
					let n = E ? Math.max(2, Math.ceil(d / 2 ** E)) : d, r = E ? Math.max(2, Math.ceil(p / 2 ** E)) : p, i = g(n, r, w ? d : 0, w ? p : 0);
					i.back.ctx.setTransform(1, 0, 0, 1, 0, 0), i.back.ctx.clearRect(0, 0, n, r), E ? i.back.ctx.setTransform(n / o.width, 0, 0, r / o.height, 0, 0) : i.back.ctx.setTransform(l, 0, 0, l, 0, 0), w && i.front && (i.front.ctx.setTransform(1, 0, 0, 1, 0, 0), i.front.ctx.clearRect(0, 0, d, p), i.front.ctx.setTransform(l, 0, 0, l, 0, 0)), (_ = h.paint(i.back.ctx, (i.front ?? f).ctx) === !1 && t) || (C = i, S.w = d, S.h = p, S.skip = E, S.at = e);
				}
			}
			et.length = tt.length = nt.length = 0;
			let A = h ? P((1 - h.frost) / .4) : 0, re = o.strength * Math.max(0, o.tune?.mirror ?? 1) * A, ae = re > 0 ? o.reflection : void 0, M;
			if (r && o.reflection && !ae) {
				let e = x.get(n);
				e && (e.due = !0);
			}
			if (ae) {
				let e = x.get(n);
				e || x.set(n, e = {
					pic: {
						tex: null,
						w: 0,
						h: 0
					},
					w: 0,
					h: 0,
					at: 0,
					left: 0,
					top: 0,
					reach: 0,
					due: !0,
					timer: 0,
					busy: !1
				});
				let t = e, a = P(ae.height * T.reach, T.reachMin, Math.max(T.reachMin, T.reachMax)), s = Math.max(2, Math.ceil((o.width + 2 * a) * .5)), c = Math.max(2, Math.ceil((o.height + 2 * a) * .5)), l = performance.now();
				if ((r || ae.live && i || e.w !== s || e.h !== c || e.reach !== a) && (e.due = !0), e.due && e.w && te && !ae.live && l - e.at < 2e3) e.busy = !0;
				else if (e.due && e.w && l - e.at < 400) e.timer || (e.timer = window.setTimeout(() => {
					t.timer = 0, x.get(n) === t && (n.repaint = !0, $());
				}, 400 - (l - e.at)));
				else if (e.due) {
					e.due = !1, (y.canvas.width !== s || y.canvas.height !== c) && (y.canvas.width = s, y.canvas.height = c);
					let t = y.ctx;
					t.setTransform(1, 0, 0, 1, 0, 0), t.clearRect(0, 0, s, c), t.setTransform(.5, 0, 0, .5, a * .5, a * .5), ae.paint(t, a), M = e, e.w = s, e.h = c, e.at = l, e.left = o.left, e.top = o.top, e.reach = a, b.push(e), _ = !1;
				}
				R("uAroundBox", (e.left - o.left - e.reach) / m, (e.top - o.top - e.reach) / m, e.w / .5 / m, e.h / .5 / m), R("uAroundScale", .5 * m), R("uReach", a / m);
			} else R("uAroundBox", 0, 0, 1, 1), R("uAroundScale", 1), R("uReach", 0);
			R("uTextured", +!!h), R("uRefract", h?.refract ?? 0), R("uMag", h?.magnify ?? 0), R("uDisp", h?.dispersion ?? 0), R("uBlurCenter", h?.blurCenter ?? 0), R("uBlurEdge", h?.blurEdge ?? 0), R("uBlurShift", Math.log2(Math.max(m * l / 2.27, .001))), R("uFrost", h?.frost ?? 0), R("uBackSkip", E), R("uFrostBlur", Math.max(0, h?.blur ?? 0) / m), R("uFrostMix", P(h?.blurMix ?? 1));
			let N = Math.max(0, h?.radial ?? 0);
			R("uRadial", N * window.innerWidth / m, N * window.innerHeight / m), R("uCssPx", 1 / m), R("uSize", d, p), R("uUnit", m * l), R("uDevicePx", 1 / (m * l)), R("uCenter", o.cx / m, o.cy / m), R("uHalf", Math.max(o.hx / m, .5), Math.max(o.hy / m, .5));
			let oe = Math.max(0, Math.min(o.radius, o.hx - .5, o.hy - .5) / m);
			R("uRadius", oe);
			let ce = h ? o.band ?? 0 : 0;
			R("uBand", ce), R("uFieldRadius", Math.min(Math.max(oe, ce), Math.max(0, (Math.min(o.hx, o.hy) - .5) / m))), R("uBodyX", o.bodyX / m), R("uDrop", (o.droplet?.x ?? 0) / m, (o.droplet?.r ?? 0) / m, (o.droplet?.k ?? 0) / m);
			let I = o.droplets, ue = I ? Math.min(le.length, I.length) : 0;
			R("uDropCount", ue);
			for (let e = 0; e < ue; e++) R(le[e], I[e].x / m, I[e].y / m, I[e].r / m, I[e].k / m);
			let L = o.blob;
			R("uBlob", (L?.x ?? 0) / m, (L?.y ?? 0) / m, (L?.hx ?? 0) / m, (L?.hy ?? 0) / m), R("uBlobShape", (L?.r ?? 0) / m, (L?.k ?? 0) / m), R("uBlobNeck", (L?.neck?.x ?? 0) / m, (L?.neck?.w ?? 0) / m), R("uBlobFade", L?.fade?.amount ?? 0, L?.fade?.reach ?? .5);
			let de = L?.material;
			R("uBlobMat", P(de?.frost ?? 0), Math.max(0, de?.blur ?? 0) / m, Math.max(.05, de?.bendCurve ?? 1.6), .35 * Math.max(.05, de?.bendDepth ?? 1)), R("uBlobLine", Math.max(0, de?.borderWidth ?? 0) / m, P(de?.borderAlpha ?? 0), +!!de), R("uBevel", Math.max(o.bevel, 2));
			let z = o.tune ?? {};
			R("uRim", .55 * o.strength * (z.rim ?? 1)), R("uCaustic", .08 * o.strength * (z.caustic ?? 1)), R("uInner", .1 * o.strength * (z.inner ?? 1)), R("uTopRefl", .3 * o.strength * (z.reflection ?? 1)), R("uTopBase", .02 * o.strength * (z.reflection ?? 1)), R("uRimWidth", Math.max(.05, z.rimWidth ?? 1)), R("uFresnel", .02 * (z.fresnel ?? 1));
			let B = o.reflection ? P(o.reflection.height * T.reach, T.reachMin, Math.max(T.reachMin, T.reachMax)) : 0, V = Math.max(.01, T.depth) * Math.max(1, Math.min(o.hx, o.hy, B || 1e400)) / m;
			R("uMirror", P(T.line) * re, T.band * re, V, P(T.dim)), R("uSoft", Math.max(0, T.soft) * B / m);
			let at = Math.max(T.near + T.mid + T.far, .001);
			R("uSeen", T.near / at, T.mid / at, T.far / at, Math.max(0, T.gain)), R("uBounce", Math.max(0, T.bounce), P(T.tint) * A), R("uFall", Math.max(.05, T.fall)), R("uBendCurve", Math.max(.05, z.bendCurve ?? 1.6)), R("uEdgeBand", .35 * Math.max(.05, z.bendDepth ?? 1)), R("uSaturation", Math.max(0, z.saturation ?? 1)), R("uFrostEdge", Math.max(.05, z.frostEdge ?? 1)), R("uShadow", o.shadow * o.strength), R("uShadowSoft", o.shadowSoftness), R("uShadowOffset", o.shadowOffset), R("uShadowFlush", +!!o.shadowFlush), R("uSurface", ...o.surface), R("uColor", ...o.color), R("uEdgeClear", o.edgeClear), R("uBorder", ...o.border ?? o.color);
			let ot = o.outline && o.outline.alpha > 0 ? Math.max(0, o.outline.width) : 0;
			R("uBorderWidth", o.border ? (Math.max(0, o.borderWidth ?? 1) + ot) / m : 0), R("uOutline", ...o.outline?.color ?? o.color, ot ? P(o.outline.alpha) : 0), R("uOutlineWidth", ot / m), R("uBorderAlpha", P(o.borderAlpha ?? 1));
			let { aim: st, mix: ct } = Q(o);
			R("uLightDir", Math.cos(st), Math.sin(st)), R("uLightMix", ct);
			let lt = o.glow ?? on(n);
			R("uGlow", (lt?.x ?? 0) / m, (lt?.y ?? 0) / m, (lt?.r ?? 0) / m, Math.max(0, lt?.amount ?? 0)), R("uGlowHalo", lt?.halo ? lt.halo.around === "blob" && L ? 2 : 1 : 0, P(lt?.halo?.amount ?? 0)), R("uGlowBlob", P(lt?.blob ?? 1));
			let H = G.get(n), U = o.lightOf && o.lightOf !== n ? G.get(o.lightOf) : void 0;
			if (U) H = {
				...U,
				x: U.x + U.sx - U.bodyX - o.screenX,
				y: U.y + U.sy - o.screenY
			};
			else if (O.on && o.pointerLight !== !1) {
				if (!H) {
					let e = q(n);
					H = {
						glow: {
							x: 0,
							v: 0
						},
						x: 0,
						y: 0,
						press: !1,
						key: !1,
						free: !!e && getComputedStyle(e).pointerEvents === "none",
						sx: 0,
						sy: 0,
						hx: 0,
						hy: 0,
						bodyX: 0,
						blob: null,
						onBlob: !1
					}, G.set(n, H);
				}
				H.sx = o.screenX + o.bodyX, H.sy = o.screenY, H.hx = o.hx, H.hy = o.hy, H.bodyX = o.bodyX, H.blob = L ? {
					x: L.x,
					y: L.y,
					hx: L.hx,
					hy: L.hy
				} : null;
				let e = H.press || W.id !== -1 && dt(n, H) && en(n);
				e !== H.press && (K = !0, e && (H.x = W.x - o.screenX, H.y = W.y - o.screenY, H.onBlob = ut(H) && (Math.abs(W.x - H.sx) > H.hx || Math.abs(W.y - H.sy) > H.hy))), H.press = e;
			}
			let tn = H ? un(H, o) : null;
			tn ? R("uLight", tn[0] / m, tn[1] / m, tn[2] / m, tn[3]) : R("uLight", 0, 0, 1, 0);
			let nn = n.button === !0 && j.on ? ir.get(n) : void 0, rn = nn ? Math.min(4, nn.length / tr) : 0;
			R("uNearCount", rn), rn && R("uNearFade", Math.max(.01, j.lightFade));
			for (let e = 0; e < rn; e++) {
				let t = dn[e];
				for (let n = 0; n < t.length; n++) {
					let r = e * tr + n * 4;
					R(t[n], nn[r], nn[r + 1], nn[r + 2], nn[r + 3]);
				}
				R(er[e], nn[e * tr + tr - 2], nn[e * tr + tr - 1]);
			}
			if (_ && s.sent.length === et.length && et.every((e, t) => e === s.sent[t])) return;
			s.sent = et.slice(), (e.width < d || e.height < p) && (e.width = Math.max(e.width, d), e.height = Math.max(e.height, p)), t.viewport(0, 0, d, p), t.activeTexture(t.TEXTURE0), S && C ? u(S.back, C.back.canvas, !0) : t.bindTexture(t.TEXTURE_2D, S?.back.tex ?? ne.back), t.activeTexture(t.TEXTURE1), S && C?.front && w ? u(S.front, C.front.canvas, !1) : t.bindTexture(t.TEXTURE_2D, w && S?.front.tex || ne.front), t.activeTexture(t.TEXTURE2), M ? u(M.pic, y.canvas, !0) : t.bindTexture(t.TEXTURE_2D, ae && x.get(n)?.pic.tex || ne.back), rt();
			let J = h && !L?.material ? Math.max(0, h.blur ?? 0) * Math.min(1, Math.max(.05, z.frostEdge ?? 1)) * l : 0, Y = J >= D.sigma && 4 * o.hx * o.hy * l * l >= D.area ? Math.min(D.most, Math.floor(J / D.texel)) : 0, an = Y >= 2 ? Math.ceil(d / Y) + 1 : 0, X = Y >= 2 ? Math.ceil(p / Y) + 1 : 0;
			if (Y >= 2 && se(an, X)) {
				let e = 1 / (Y * F.w), n = 1 / (Y * F.h);
				t.activeTexture(t.TEXTURE3), t.bindTexture(t.TEXTURE_2D, ne.front), t.bindFramebuffer(t.FRAMEBUFFER, F.fbo), t.invalidateFramebuffer(t.FRAMEBUFFER, [t.COLOR_ATTACHMENT0]), t.viewport(0, 0, an, X), t.uniform4f(k, 1, Y, e, n), t.drawArrays(t.TRIANGLES, 0, 3), t.bindFramebuffer(t.FRAMEBUFFER, null), t.viewport(0, 0, d, p), t.bindTexture(t.TEXTURE_2D, F.tex), t.uniform4f(k, 2, Y, e, n), ie = 2;
			} else ie &&= (t.uniform4f(k, 0, 1, 0, 0), 0);
			t.drawArrays(t.TRIANGLES, 0, 3), n.ctx.clearRect(0, 0, d, p), n.ctx.drawImage(e, 0, e.height - p, d, p, 0, 0, d, p), n.drawn?.();
		}, dr = 0, ei = 0, ti = (e) => {
			if (dr = 0, at) return;
			let t = ei ? Math.min((e - ei) / 1e3, 1 / 30) : 1 / 60;
			ei = e;
			let n = V.matches, r = U.active && !n ? 1 : 0, i = U.mix;
			U.mix += (r - U.mix) * Math.min(1, t * 6), Math.abs(U.mix - r) < .002 && (U.mix = r);
			let a = U.moved || U.mix !== i;
			U.moved = !1;
			let o = U.mix !== r;
			te = S || o;
			let s = j.on;
			if (!s && ir.size) {
				for (let e of ir.keys()) e.near = void 0, e.dirty = !0;
				ir.clear();
			}
			let c = [], l = or;
			or = !1;
			for (let e of B) {
				let r = e.step(t, n), i = ln(e, t, n), u = r || i, d = tn(e, t, n), f = an(e, t, n), p = d || f;
				(u || p) && (o = te = !0);
				let m = s && e.button === !0;
				if (m && e.visible !== ar.has(e) && (l = !0), !e.visible) continue;
				let h = e.repaint === !0;
				if (u || p || e.dirty || h || a) {
					let t = e.dirty;
					e.dirty = !1, e.repaint = !1, m ? c.push({
						v: e,
						refresh: t,
						repaint: u || t || h
					}) : ur(e, t, u || t || h);
				}
			}
			if (s && (c.length || l)) {
				let e = /* @__PURE__ */ new Map();
				for (let t of c) e.set(t.v, t.v.lens(t.refresh));
				let { changed: t, regrouped: n } = lr(e);
				for (let t of c) ur(t.v, t.refresh, t.repaint || n.has(t.v), e.get(t.v));
				for (let r of t) r.visible && !c.some((e) => e.v === r) && ur(r, !1, n.has(r), e.get(r));
			}
			if (K && (o = !0), K = !1, o) for (let e of b) e.busy = !0;
			if (b.length = 0, S = o, o) $();
			else {
				dr || (ei = 0);
				let e = !1;
				for (let [t, n] of x) n.busy && (n.busy = !1, n.due = !0, n.at = 0, t.repaint = !0, e = !0);
				e && $();
			}
		}, $ = () => {
			!dr && !at && (dr = requestAnimationFrame(ti));
		}, ni = () => {
			for (let e of B) e.dirty = !0;
			$();
		};
		window.addEventListener("pointermove", (e) => {
			e.pointerType === "mouse" && (U.x = e.clientX, U.y = e.clientY, U.active = !0, U.moved = !0, $());
		}, { passive: !0 }), document.documentElement.addEventListener("pointerleave", () => {
			U.active = !1, U.moved = !0, $();
		}), window.addEventListener("pointerdown", (e) => {
			if (!A.on || e.button !== 0 || V.matches || !(e.target instanceof Node) || ae.has(e)) return;
			let t = null, n = null;
			for (let r of B) {
				let i = q(r);
				if (r.pull === !0 && i && i.contains(e.target) && !i.matches(":disabled, [data-disabled], [aria-disabled=\"true\"]")) {
					if (X.get(r)?.by) return;
					(!n || n.contains(i)) && (t = r, n = i);
				}
			}
			if (!t || !n) return;
			let r = sn(t);
			if (!r.moved) {
				let e = getComputedStyle(n).translate;
				r.own = !e || e === "none" ? null : e.split(" ");
			}
			let i = cn(n, r);
			r.by = {
				id: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				nowX: e.clientX,
				nowY: e.clientY,
				cx: i.x,
				cy: i.y,
				lastX: i.x,
				lastY: i.y,
				size: Math.max(n.offsetWidth, n.offsetHeight)
			}, r.driftX = r.driftY = 0, t.held = !0, $();
		}, {
			passive: !0,
			capture: !0
		}), window.addEventListener("pointermove", (e) => {
			for (let t of X.values()) t.by?.id === e.pointerId && (t.by.nowX = e.clientX, t.by.nowY = e.clientY, $());
		}, {
			passive: !0,
			capture: !0
		});
		let ri = (e) => {
			for (let [t, n] of X) n.by?.id === e.pointerId && (Z(t, n), $());
		};
		window.addEventListener("pointerup", ri, {
			passive: !0,
			capture: !0
		}), window.addEventListener("pointercancel", ri, {
			passive: !0,
			capture: !0
		});
		let ii = () => {
			U.moved = !0, $();
		};
		window.addEventListener("pointermove", (e) => {
			O.on && e.pointerId === W.id && (W.x = e.clientX, W.y = e.clientY, W.over = e.target, ii());
		}, {
			passive: !0,
			capture: !0
		}), window.addEventListener("pointerdown", (e) => {
			O.on && e.button === 0 && !ae.has(e) && (W.x = e.clientX, W.y = e.clientY, W.over = e.target, W.id = e.pointerId, ii());
		}, {
			passive: !0,
			capture: !0
		});
		let ai = (e) => {
			if (e.pointerId === W.id) {
				W.id = -1;
				for (let e of G.values()) e.press = !1;
				ii();
			}
		};
		window.addEventListener("pointerup", ai, {
			passive: !0,
			capture: !0
		}), window.addEventListener("pointercancel", ai, {
			passive: !0,
			capture: !0
		}), window.addEventListener("pointerdown", (e) => {
			if (e.button !== 0 || ae.has(e) || !(e.target instanceof Node)) return;
			let t = e.target instanceof Element ? e.target.closest(nn) : null, n = t && !t.matches("[data-disabled], [aria-disabled=\"true\"]") ? t : null, r = null, i = null;
			for (let t of B) {
				let a = q(t);
				a && !a.matches(":disabled, [data-disabled], [aria-disabled=\"true\"]") && ((t.button === !0 ? !(t.pressArea ?? a).contains(e.target) : !n || t.choices === !1 || !t.visible || !a.contains(n)) || (!i || i.contains(a)) && (r = t, i = a));
			}
			let a = r && Y(r, e.clientX, e.clientY, r.button === !0 ? void 0 : n ?? void 0);
			a && (a.by = e.pointerId);
		}, {
			passive: !0,
			capture: !0
		});
		let oi = (e) => {
			for (let t of rn.values()) t.by === e.pointerId && (t.by = -1, $());
		};
		window.addEventListener("pointerup", oi, {
			passive: !0,
			capture: !0
		}), window.addEventListener("pointercancel", oi, {
			passive: !0,
			capture: !0
		});
		let si = (e) => {
			if (e.key !== " " && e.key !== "Enter") return;
			let t = e.type === "keydown";
			if (t && e.repeat) return;
			if (!t) {
				for (let e of rn.values()) e.key = !1;
				return $();
			}
			let n = document.activeElement;
			if (!n) return;
			let r = n.closest(nn), i = r && !r.matches("[data-disabled], [aria-disabled=\"true\"]") ? r : null, a = null, o = null;
			for (let e of B) {
				let t = q(e);
				if (t && !t.matches(":disabled, [data-disabled], [aria-disabled=\"true\"]")) {
					if (e.button === !0) {
						if (!n.contains(e.canvas)) continue;
						let t = Y(e);
						t && (t.key = !0);
					} else i && e.choices !== !1 && e.visible && t.contains(i) && (!o || o.contains(t)) && (a = e, o = t);
				}
			}
			if (a && i) {
				let e = i.getBoundingClientRect(), t = Y(a, e.left + e.width / 2, e.top + e.height / 2, i);
				t && (t.key = !0);
			}
			$();
		};
		window.addEventListener("keydown", si, !0), window.addEventListener("keyup", si, !0), window.addEventListener("focusout", () => {
			for (let e of rn.values()) e.key = !1;
			$();
		}, !0);
		let ci = (e) => {
			if (e.key !== " " && e.key !== "Enter") return;
			let t = e.type === "keydown";
			if (t && (!O.on || e.repeat)) return;
			let n = document.activeElement;
			for (let [e, r] of G) {
				let i = t && !r.free && !!n && n.contains(e.canvas);
				i && !r.key && !r.press && (r.x = r.bodyX, r.y = 0), r.key = i;
			}
			$();
		};
		return window.addEventListener("keydown", ci, !0), window.addEventListener("keyup", ci, !0), window.addEventListener("focusout", () => {
			for (let e of G.values()) e.key = !1;
			$();
		}, !0), new MutationObserver(ni).observe(document.documentElement, {
			attributes: !0,
			attributeFilter: [
				"class",
				"data-theme",
				"style"
			]
		}), new MutationObserver(ni).observe(document.body, {
			attributes: !0,
			attributeFilter: ["data-theme"],
			subtree: !0
		}), window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", ni), window.addEventListener("resize", ni, { passive: !0 }), e.addEventListener("webglcontextlost", () => {
			at = !0;
			for (let e of B) e.lost(), e.ctx.clearRect(0, 0, e.canvas.width, e.canvas.height);
			for (let [e, t] of X) {
				let n = q(e);
				e.held = !1, n && t.moved && (n.style.translate = ""), n && t.scaled && (n.style.scale = "");
			}
			X.clear(), L = void 0;
		}), {
			add: (e) => {
				B.add(e), or = !0, $();
			},
			remove: (e) => {
				B.delete(e), G.delete(e), rn.delete(e), e.button === !0 && (or = !0, $()), ir.delete(e), ar.delete(e), e.near = void 0;
				let n = X.get(e);
				if (n) {
					X.delete(e), e.held = !1;
					let t = q(e);
					t && n.moved && (t.style.translate = ""), t && n.scaled && (t.style.scale = "");
				}
				let r = x.get(e);
				r && (x.delete(e), clearTimeout(r.timer), t.deleteTexture(r.pic.tex));
				let i = ee.get(e);
				i && (ee.delete(e), t.deleteTexture(i.back.tex), t.deleteTexture(i.front.tex));
			},
			wake: $,
			resolveColor: H
		};
	}()), L);
}
// src/vendor/liquid-glass/couche-amont.ts
var et = 1.08, tt = 1.04, nt = .08, R = .16, z = .15, rt = {
	x: 24,
	y: 20
}, it = {
	amount: .5,
	in: 30,
	out: 5,
	even: 4,
	back: 12
}, B = "\n/* Layered, so a utility class on the host (absolute, fixed) still wins over relative. */\n@layer components{:where([data-glass-host]){position:relative;isolation:isolate}}\n/* Unlayered on purpose: once the glass draws, it must beat the host's own fill utilities. */\n[data-glass-host][data-glass-ready]{background:transparent!important;border-color:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}\n@keyframes glass-marquee{to{transform:translateX(-50%)}}\n[data-glass-marquee]{animation:glass-marquee var(--glass-marquee-duration,5s) linear infinite}\n/* Swapped labels and icons rise from a soft blur; a check draws itself in. */\n@keyframes glass-in{from{opacity:0;filter:blur(3px);transform:translateY(4px)}}\n[data-glass-in]{animation:glass-in .38s cubic-bezier(.2,.8,.2,1) both}\n@keyframes glass-draw{from{stroke-dashoffset:25}}\n[data-glass-draw]{stroke-dasharray:25;animation:glass-draw .42s cubic-bezier(.65,0,.35,1) .12s both}\n@keyframes glass-spin{to{transform:rotate(1turn)}}\n[data-glass-spin]{animation:glass-spin .8s linear infinite}\n[data-glass-ready] [data-glass-fallback]{visibility:hidden}\n/* A hidden fallback stops moving too. Its marquee ran on unseen, on the main thread, and made the browser work out the page's layers again on every frame of anything else on the page. */\n[data-glass-ready] [data-glass-fallback] [data-glass-marquee]{animation:none}\n@media (prefers-reduced-motion:reduce){[data-glass-marquee],[data-glass-in],[data-glass-draw],[data-glass-spin]{animation:none}}\n";
function V(e, t, n, r) {
	let { material: i, backdrop: a, live: o, trigger: s, disabled: c, swell: l, pull: u } = t, d = e, f = d?.parentElement, p = d?.getContext("2d"), m = c ? null : de();
	if (!d || !f || !p || !m) return;
	let h = i === "clear", g = 0, _ = 0, v = !1, ee = null, y = [
		1,
		1,
		1
	], b = [[
		1,
		1,
		1
	], [
		1,
		1,
		1
	]], x = null, te = 1, S = null, w = !1, T = 1, E = !1, D = !1, O = !1, j = !1, ae = !1, M = {
		canvas: document.createElement("canvas"),
		ctx: null,
		key: "",
		at: 0,
		stale: !0,
		fill: "",
		size: "",
		lx: 0,
		ly: 0,
		sx: 0,
		sy: 0,
		pinned: [],
		rigid: !1,
		near: void 0
	}, le = {
		x: 0,
		v: 0
	}, I = {
		x: 0,
		v: 0
	}, ue = {
		x: 0,
		v: 0
	}, L = {
		x: 1,
		v: 0
	}, B = {
		x: 0,
		v: 0
	}, V = [], at = [], ot = (e, t, n, r) => {
		let i = `${t.toFixed(1)}|${n.toFixed(3)}|${r.toFixed(3)}`;
		if (at[e] === i) return;
		at[e] = i;
		let a = V[e].el.style;
		a.setProperty("--glass-drop-x", `${t.toFixed(1)}px`), a.setProperty("--glass-drop-size", n.toFixed(3)), a.setProperty("--glass-drop-out", r.toFixed(3));
	}, st = 0, ct = 0, lt = [], H = 0, U = 0, W = 0, G = !1, K = () => {
		G = !1, j ? (I.v += rt.x, ue.v += rt.y) : W = R;
	}, q = 0, ut = 0, dt = "", en = "", tn = "", nn = (e) => {
		dt !== e && (dt = e, e ? f.style.setProperty("--glass-bend", e) : f.style.removeProperty("--glass-bend"));
	}, rn = () => 1 + 12 / Math.max(g, 1), J = {
		canvas: d,
		ctx: p,
		dirty: !0,
		visible: !1,
		button: l,
		pull: u && l,
		grow: 1,
		step: (e, t) => {
			if (t) {
				le.x = I.x = ue.x = le.v = I.v = ue.v = 0, B.x = v && n.droplet === "apart" ? 1 : 0, B.v = 0;
				for (let e of lt) e.x = B.x, e.v = 0;
				return H = +!B.x, ut = +!!j, U = W = q = 0, G = !1, nn(""), L.x = 1, J.grow = 1, T !== 1 && (J.dirty = !0), T = 1, !1;
			}
			let r = U > 0;
			U = Math.max(0, U - e);
			let i = W > 0;
			W = Math.max(0, W - e);
			let a = j || r || i ? 1 : 0, s = O || l && J.held === !0 || r, c = s ? Math.min(et, rn()) : a ? Math.min(tt, rn()) : 1, u = C(le, +!!s, k.press, e), d = C(I, a, k.hoverX, e), f = C(ue, a, k.hoverY, e), p = C(L, c, k.press, e), m = n.droplet === "apart" && J.visible && !O, ee = V.length > 0, y = v ? C(B, +!!m, ee ? m ? k.budBody : k.budIn : m ? k.dropletOut : k.dropletIn, e) : !1;
			ct = ee && m ? ct + e : 0;
			for (let t = 0; t < V.length; t++) {
				let n = m && ct >= ie.wait + (t ? ie.lead + (t - 1) * ie.stagger : 0);
				(C(lt[t] ??= {
					x: 0,
					v: 0
				}, +!!n, n ? k.budOut : k.budIn, e) || m && !n) && (y = !0);
			}
			H = P(H + (m ? -1 : 1) * e * 12), G && (m || B.x < z) && K(), q = P(q + (+!!r - q) * Math.min(1, e * (r ? it.in : it.out))), !r && q < .004 && (q = 0), ut = P(ut + (a - ut) * Math.min(1, e * (a > ut ? it.even : it.back)));
			let b = q * it.amount * 2 * nt;
			nn(q ? `${(1 + b * (I.x - ut) * _ / Math.max(g, 1)).toFixed(4)} ${(1 + b * (ue.x - ut)).toFixed(4)}` : ""), J.grow = L.x;
			let x = 1 - T > .004;
			return T = x ? T + (1 - T) * Math.min(1, e * 14) : 1, u || d || f || p || y || r || i || G || q > 0 || x || h && o && J.visible;
		},
		lens: (e) => {
			if (e) {
				g = f.offsetWidth, _ = f.offsetHeight;
				let e = getComputedStyle(f).borderTopLeftRadius, t = e.endsWith("%") ? Math.min(g, _) * parseFloat(e) / 100 : parseFloat(e) || 0;
				ee = t >= Math.min(g, _) / 2 - .5 ? null : t;
				let r = v, i = n.droplet === "none" ? [] : [...f.children].filter((e) => e.hasAttribute("data-glass-drop"));
				v = i.length > 0, V = i.length > 1 ? i.map((e) => ({
					x: e.offsetLeft + f.clientLeft + e.offsetWidth / 2 - g / 2,
					y: e.offsetTop + f.clientTop + e.offsetHeight / 2 - _ / 2,
					r: e.offsetWidth / 2,
					el: e
				})).sort((e, t) => e.x - t.x).slice(0, 4) : [], at.length = 0, st = V.length ? Math.max(0, g / 2 - (V[0].x - V[0].r - Math.max(0, V[1].x - V[1].r - V[0].x - V[0].r))) : 0, v !== r && m.wake();
				let a = m.resolveColor(function(e) {
					for (let t = e; t; t = t.parentElement) {
						let e = getComputedStyle(t).backgroundColor;
						if (ce(e)) return e;
					}
					return getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "black" : "white";
				}(f.parentElement));
				if (y = [
					a[0],
					a[1],
					a[2]
				], h) {
					let e = n.optics, t = e?.tintColor || getComputedStyle(f).getPropertyValue("--glass-tint").trim(), r = .2126 * y[0] + .7152 * y[1] + .0722 * y[2], i = t ? m.resolveColor(t) : null, a = i ? [
						i[0],
						i[1],
						i[2]
					] : r > .5 ? [
						1,
						1,
						1
					] : [
						0,
						0,
						0
					], o = .2126 * a[0] + .7152 * a[1] + .0722 * a[2] > .5 ? "light" : "dark";
					f.dataset.glassTone !== o && (f.dataset.glassTone = o), w = o === "dark", b = [a, a];
					let s = w ? {
						...e,
						...e?.dark
					} : e, c = s?.borderColor && (s.borderAlpha ?? 0) > 0 ? m.resolveColor(s.borderColor) : null;
					x = c ? [[
						c[0],
						c[1],
						c[2]
					], [
						c[0],
						c[1],
						c[2]
					]] : null, te = c ? P((s?.borderAlpha ?? 0) * c[3]) : 1;
					let l = (s?.outlineAlpha ?? 0) > 0 ? m.resolveColor(s?.outlineColor || "#000000") : null;
					S = l ? {
						color: [
							l[0],
							l[1],
							l[2]
						],
						alpha: P((s?.outlineAlpha ?? 0) * l[3])
					} : null, T = 1, D = !0;
				} else {
					let e = "glassReady" in f.dataset, t = f.style.transition;
					f.style.transition = "none", e && delete f.dataset.glassReady;
					let n = getComputedStyle(f), r = m.resolveColor(n.backgroundColor), i = n.borderTopStyle === "solid" && parseFloat(n.borderTopWidth) || 0, a = m.resolveColor(n.borderTopColor), o = n.backgroundImage !== "none" || n.borderTopStyle !== "solid" && n.borderTopStyle !== "none";
					e && (f.dataset.glassReady = "", getComputedStyle(f).backgroundColor), f.style.transition = t;
					let s = F(y, [
						r[0],
						r[1],
						r[2]
					], r[3]), c = i > 0 && a[3] > .02 ? F(s, [
						a[0],
						a[1],
						a[2]
					], a[3]) : null;
					E = o || r[3] < .02 && !c;
					let l = D ? F(b[0], b[1], T) : s, u = D && x ? F(x[0], x[1], T) : c ?? s, d = D && (l.some((e, t) => Math.abs(e - s[t]) > .004) || !!x != !!c);
					b = [l, s], x = c ? [u, c] : null, T = +!d, D = !0, d && m.wake();
				}
			}
			if (g < 2 || _ < 2) return null;
			if (E) return ae && (ae = !1, delete f.dataset.glassReady), null;
			let t = P(le.x, -.12, 1.15), r = Math.max(.5, L.x), i = N(1, Math.min(et, rn()), t) / r, s = _ * nt / r, c = V.length > 0, u = v ? P(B.x, 0, c ? 1.2 : 1.06) : 0, p = c ? st * u : _ * 1.25 * u, C = Math.max(1, n.restHeight ?? _), O = _ / 2 * i + s * ue.x, k = (g / 2 - _ / 2) * i + s * N(I.x - ue.x, I.x * .5, oe(0, .15, u)), j = c ? Math.ceil((V[V.length - 1].x - (g / 2 - st)) * ie.overshoot) + 2 : 0, de = Math.max(g / 2 * i + s * I.x, !c && u > .001 ? k + O : 0), tt = J.pulled?.sx ?? 1, R = J.pulled?.sy ?? 1, z = tt === 1 && R === 1 ? 0 : Math.max(g, _) <= A.smallUntil ? A.smallStretchMax : A.stretchMax, rt = l ? Math.ceil(re(_) / 4) + 3 : 0, it = n.optics, ct = (it?.shadow ?? 1) > 0, U = (l ? 34 : 20.4) * Math.max(.05, it?.shadowSoftness ?? 1) * 1.5, W = ((l ? 22 : 11) * Math.max(0, it?.shadowOffset ?? 1) * 1.6 + U) / 120, G = ct && (it?.shadowSoftness ?? 1) > 1 ? Math.ceil(C * U / 120) + 8 : 0, K = Math.max(8, Math.ceil(de * (1 + z) - g / 2 + 2), rt, j, G), q = Math.max(10, Math.ceil(O * (1 + z) - _ / 2 + 2), rt, Math.ceil(G / 3)), ut = ct ? Math.round(C * Math.max(.8, W + .08) + 4) + (G ? 8 : 0) : q, dt = `${K + g / 2}px ${q + _ / 2}px`, nn = tt === 1 && R === 1 ? "" : `${(1 / tt).toFixed(6)} ${(1 / R).toFixed(6)}`;
			(nn !== en || nn && dt !== tn) && (d.style.transformOrigin = tn = dt, d.style.scale = en = nn);
			let Y = f.getBoundingClientRect(), on = P(le.x), X = C / 120, sn = N(50.4, 62, on), cn = ee === null ? 999 : ee * (O / (_ / 2)), { tint: Z, blur: ln, optics: Q } = n, un = Math.max(P(Q?.light ?? 1, 0, 3), 1e-4), dn = _ * .34 * R * oe(0, .15, u) * (1 - oe(.8, 1, u)), er = Math.hypot(O * R, p * i * tt / 2) - O * R, tr = c ? V.flatMap((e, t) => {
				let n = Math.min(lt[t]?.x ?? 0, 1 + ie.overshoot), r = N(ie.seed, 1, oe(0, Math.min(1, ie.grown + t * ie.grownStep), n)), i = N(N(V[0].x, e.x, P(ie.from)), e.x, n);
				if (ot(t, i - e.x, r, P(n)), n <= .001) return [];
				let a = C * ie.softness * oe(0, .15, n) * (1 - oe(.8, 1, n));
				return [{
					x: i,
					y: e.y,
					r: e.r * r,
					k: a * (1 - .6 * H)
				}];
			}) : void 0;
			return {
				left: -K - f.clientLeft,
				top: -q - f.clientTop,
				width: g + 2 * K,
				height: _ + q + ut,
				unit: X,
				cx: K + g / 2,
				cy: q + _ / 2,
				hx: ((g / 2 - p / 2) * i + s * I.x) * tt,
				hy: O * R,
				radius: cn,
				bodyX: -p / 2 * i * tt,
				droplets: tr,
				droplet: !c && u > .001 ? {
					x: k * tt,
					r: O * R,
					k: N(dn, Math.min(dn, 4 * er), H)
				} : void 0,
				bevel: (ee === null ? sn : Math.min(sn, cn / X * 1.2)) * Math.max(.05, Q?.bevel ?? 1),
				band: ee === null || v ? void 0 : sn * .35 * Math.max(.05, Q?.bendDepth ?? 1),
				shadow: .12 * N(.55, 1, on) * Math.max(0, Q?.shadow ?? 1) / un,
				shadowSoftness: 34 * N(.6, 1, on) * Math.max(.05, Q?.shadowSoftness ?? 1),
				shadowOffset: 22 * N(.5, 1, on) * Math.max(0, Q?.shadowOffset ?? 1),
				shadowFlush: Q?.shadowFlush,
				strength: un,
				tune: Q && {
					rim: Q.rim,
					rimWidth: Q.rimWidth,
					fresnel: Q.fresnel,
					inner: Q.inner,
					reflection: Q.reflection,
					caustic: Q.caustic,
					mirror: Q.mirror,
					bendCurve: Q.bendCurve,
					bendDepth: Q.bendDepth,
					saturation: Q.saturation,
					frostEdge: Q.frostEdge
				},
				color: F(b[0], b[1], T),
				border: x ? F(x[0], x[1], T) : void 0,
				borderAlpha: h ? te : void 0,
				borderWidth: h ? Q?.borderWidth : void 0,
				outline: h && S ? {
					...S,
					width: Math.max(0, Q?.outlineWidth ?? 1)
				} : void 0,
				surface: y,
				edgeClear: .2,
				cursorLight: Q?.cursorLight ?? !0,
				pointerLight: !0,
				reflection: h ? {
					height: C,
					live: o,
					paint: (e, t) => {
						let n = f.getBoundingClientRect(), r = {
							left: n.left + (n.width - g) / 2 - K,
							top: n.top + (n.height - _) / 2 - q,
							width: g + 2 * K,
							height: _ + q + ut
						};
						ne(e, (a ? f.closest(a) : null) ?? document.body, {
							skip: (e) => e === f || e.hasAttribute("data-glass-skip"),
							onStale: an,
							origin: r,
							region: {
								left: r.left - t,
								top: r.top - t,
								right: r.left + r.width + t,
								bottom: r.top + r.height + t
							}
						});
					}
				} : void 0,
				refraction: h ? {
					paint: (e) => {
						e.translate(K, q);
						let t = se(y), n = t !== M.fill;
						M.fill = t, e.fillStyle = t, e.fillRect(-K, -q, g + 2 * K, _ + q + ut);
						let r = (a ? f.closest(a) : null) ?? document.body, i = f.getBoundingClientRect(), s = i.left + (i.width - g) / 2, c = i.top + (i.height - _) / 2, l = e.canvas, u = `${l.width}:${l.height}:${Math.round(s * 2)}:${Math.round(c * 2)}:${Math.round(scrollX)}:${Math.round(scrollY)}`, d = performance.now();
						M.ctx ||= M.canvas.getContext("2d");
						let p = {
							left: s - K,
							top: c - q,
							right: s + g + K,
							bottom: c + _ + ut
						}, h = !o && M.rigid && M.size === `${l.width}:${l.height}` && Math.abs(s - M.lx + scrollX - M.sx) < .05 && Math.abs(c - M.ly + scrollY - M.sy) < .05 && !M.pinned.some((e) => {
							let t = e.getBoundingClientRect();
							return t.width > 0 && t.height > 0 && t.right > p.left && t.left < p.right && t.bottom > p.top && t.top < p.bottom;
						});
						M.near !== J.near && (M.near = J.near, M.stale = !0);
						let v = !!M.ctx && (M.stale || u !== M.key && !h || d - M.at > (o ? 12 : 120));
						if (M.ctx && v) {
							M.stale = !1, M.key = u, M.at = d, M.size = `${l.width}:${l.height}`, M.lx = s, M.ly = c, M.sx = scrollX, M.sy = scrollY, (M.canvas.width !== l.width || M.canvas.height !== l.height) && (M.canvas.width = l.width, M.canvas.height = l.height);
							let t = M.ctx;
							t.setTransform(1, 0, 0, 1, 0, 0), t.clearRect(0, 0, l.width, l.height), t.setTransform(e.getTransform());
							let n = {
								pinned: [],
								touched: !1,
								loose: !1
							};
							ne(t, r, {
								origin: {
									left: s,
									top: c
								},
								region: p,
								skip: (e) => e === f || e.hasAttribute("data-glass-skip") || !!J.near?.includes(e),
								onStale: () => {
									M.stale = !0, J.dirty = !0, m.wake();
								},
								found: n
							}), M.pinned = n.pinned, M.rigid = !n.loose && !n.touched;
						}
						return e.save(), e.setTransform(1, 0, 0, 1, 0, 0), e.drawImage(M.canvas, 0, 0), e.restore(), v || n;
					},
					refract: N(44, 37, on) * Math.max(0, Q?.refraction ?? 1),
					magnify: Math.max(0, Q?.magnify ?? 0),
					dispersion: Math.max(0, Q?.dispersion ?? .12),
					blurCenter: Math.max(0, Q?.clearBlur ?? .35),
					blurEdge: Math.max(0, Q?.clearBlurEdge ?? 2.2),
					frost: P(w ? Q?.dark?.tint ?? Z : Z),
					blur: ln,
					blurMix: Q?.frostMix,
					radial: Q?.bendMode === "radial" ? .065 * Math.max(0, Q?.refraction ?? 1) : void 0
				} : void 0,
				screenX: Y.left + Y.width / 2,
				screenY: Y.top + Y.height / 2,
				scale: Y.width / Math.max(g * tt, .001)
			};
		},
		drawn: () => {
			ae || (ae = !0, f.dataset.glassReady = "");
		},
		lost: () => {
			delete f.dataset.glassReady, J.grow = 1;
		}
	}, Y = () => f.matches(":disabled, [aria-disabled='true']"), an = () => {
		J.dirty = !0, m.wake();
	};
	r.poke = an, r.nod = () => {
		l && !f.matches(":disabled") && (v && n.droplet === "merged" && B.x >= z ? G = !0 : K(), an());
	}, r.pulse = () => {
		l && !f.matches(":disabled") && (j && (I.v += rt.x, ue.v += rt.y), U = Math.max(0, n.pulseHold ?? R), an());
	};
	let on = () => {
		l && !Y() && (O = !0, m.wake());
	}, X = () => {
		O = !1, m.wake();
	}, sn = (e) => {
		l && e.pointerType === "mouse" && !Y() && (j = !0, an());
	}, cn = () => {
		O = !1, j = !1, an();
	}, Z = (s ? f.closest(s) : null) ?? f;
	Z !== f && (J.pressArea = Z), Z.addEventListener("pointerdown", on), Z.addEventListener("pointerup", X), Z.addEventListener("pointercancel", X), Z.addEventListener("pointerenter", sn), Z.addEventListener("pointerleave", cn);
	let ln = new IntersectionObserver(([e]) => {
		J.visible = e.isIntersecting, an();
	});
	ln.observe(f);
	let Q = new ResizeObserver(an);
	Q.observe(f), f.addEventListener("glass-measure", an);
	let un = new MutationObserver(an);
	un.observe(f, {
		childList: !0,
		attributes: !0,
		attributeFilter: [
			"class",
			"disabled",
			"aria-pressed",
			"aria-checked",
			"aria-selected",
			"aria-expanded",
			"data-state"
		]
	});
	let dn = () => {
		J.repaint = !0, m.wake();
	};
	return h && addEventListener("scroll", dn, {
		passive: !0,
		capture: !0
	}), m.add(J), () => {
		m.remove(J), p.clearRect(0, 0, d.width, d.height), ln.disconnect(), Q.disconnect(), f.removeEventListener("glass-measure", an), un.disconnect(), removeEventListener("scroll", dn, { capture: !0 }), Z.removeEventListener("pointerdown", on), Z.removeEventListener("pointerup", X), Z.removeEventListener("pointercancel", X), Z.removeEventListener("pointerenter", sn), Z.removeEventListener("pointerleave", cn), delete f.dataset.glassReady, delete f.dataset.glassTone, f.style.removeProperty("--glass-bend");
		for (let e of V) for (let t of [
			"--glass-drop-x",
			"--glass-drop-size",
			"--glass-drop-out"
		]) e.el.style.removeProperty(t);
		d.style.scale = "", r.poke = null, r.pulse = null, r.nod = null;
	};
}
// src/vendor/liquid-glass/couche.ts
var at = [
	"material",
	"backdrop",
	"live",
	"trigger",
	"disabled",
	"swell",
	"pull"
], t = () => de() !== null;
function st(e = document) {
	if (e.querySelector("style[data-liquid-glass]")) return;
	let t = e.createElement("style");
	t.setAttribute("data-liquid-glass", ""), t.textContent = B, e.head.append(t);
}
function n(e, t = {}) {
	st(e.ownerDocument), e.setAttribute("data-glass-host", "");
	let n = e.ownerDocument.createElement("canvas");
	n.setAttribute("aria-hidden", "true"), n.setAttribute("data-glass-skip", ""), Object.assign(n.style, {
		position: "absolute",
		zIndex: "-1",
		maxWidth: "none",
		pointerEvents: "none",
		width: "0px",
		height: "0px"
	}), e.prepend(n);
	let r = { ...t }, i = () => ({
		material: r.material ?? "clear",
		backdrop: r.backdrop,
		live: r.live ?? !1,
		trigger: r.trigger,
		disabled: r.disabled ?? !1,
		swell: r.swell ?? !0,
		pull: r.pull ?? !0
	}), a = {
		droplet: "none",
		tint: .6,
		blur: 0,
		optics: void 0,
		restHeight: void 0,
		pulseHold: void 0
	}, o = () => {
		a.droplet = r.droplet ?? "none", a.tint = r.tint ?? .6, a.blur = r.blur ?? 0, a.optics = r.optics, a.restHeight = r.restHeight, a.pulseHold = r.pulseHold;
	};
	o();
	let s = {
		poke: null,
		nod: null,
		pulse: null
	}, c = V(n, i(), a, s);
	return {
		canvas: n,
		regler(e) {
			let t = r;
			r = {
				...r,
				...e
			}, o();
			let l = t.droplet ?? "none", u = a.droplet;
			at.some((e) => t[e] !== r[e]) ? (c?.(), c = V(n, i(), a, s)) : (s.poke?.(), l !== u && l !== "none" && u !== "none" && s.nod?.());
		},
		impulsion: () => s.pulse?.(),
		detruire() {
			c?.(), c = void 0, n.remove(), e.removeAttribute("data-glass-host");
		}
	};
}
export { at as CONSTRUCTION, B as GLASS_CSS, st as assurerStyles, n as monterCouche, t as moteurDisponible };
