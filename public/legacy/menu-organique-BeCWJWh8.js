import "./pages-nav.js";
import { n as e, t } from "./tokens-Nj0c2PcI.js";
// src/presse/menu-organique.ts
function n(n = document) {
	n.querySelectorAll("[data-menu-organique]").forEach((n) => {
		if (r.has(n)) return;
		r.add(n);
		let o = n.querySelector("summary"), s = n.matches(".presse-dock, .dock-deployable"), c = matchMedia("(prefers-reduced-motion: reduce)");
		if (s) {
			let e = (e) => {
				e.pointerType !== "touch" && !c.matches && n.setAttribute("data-goo-ouvert", "");
			}, t = () => n.removeAttribute("data-goo-ouvert");
			n.addEventListener("pointerenter", e), n.addEventListener("pointerleave", t), n.addEventListener("pointercancel", t);
		}
		n.addEventListener("pointerenter", l, { once: !0 }), n.addEventListener("pointerdown", l, { once: !0 });
		function l() {
			i.has(n) || (i.add(n), n.querySelector("[data-verre]") && import("./verre-2wsma9b1.js").then((e) => {
				n.isConnected && e.assurerVerre();
			}), n.matches("[data-goo]") && !c.matches && import("./goo-DvlMFW5K.js").then((e) => {
				n.isConnected && e.initGoo();
			}));
		}
		if (!(n instanceof HTMLDetailsElement) || !o || (n.addEventListener("keydown", (e) => {
			e.key === "Escape" && n.open && (n.open = !1, o.focus());
		}), n.dataset.menuOrganique === "radial" && o.addEventListener("click", (r) => {
			r.detail === 0 || n.open || c.matches || requestAnimationFrame(() => {
				if (!n.isConnected || !n.open || c.matches) return;
				let r = n.querySelectorAll(":scope > ul > li");
				if (r.length < 2 || r.length > 3) return;
				let i = o.getBoundingClientRect();
				for (let n of r) {
					let r = n.getBoundingClientRect(), a = i.left + i.width / 2 - r.left - r.width / 2, o = i.top + i.height / 2 - r.top - r.height / 2;
					n.animate([{
						transform: `translate(${a}px, ${o}px) scale(.65)`,
						opacity: 0
					}, {
						transform: "none",
						opacity: 1
					}], {
						duration: t[1],
						easing: e.out
					});
				}
			});
		}), n.dataset.menuOrganique !== "tiroir")) return;
		let u, d = null;
		o.addEventListener("pointerdown", (e) => {
			e.isPrimary && e.button === 0 && (u?.cancel(), o.setPointerCapture(e.pointerId), d = {
				id: e.pointerId,
				y: e.clientY,
				delta: 0
			});
		}), o.addEventListener("pointermove", (e) => {
			d && d.id === e.pointerId && (d.delta = e.clientY - d.y, c.matches || n.style.setProperty("--menu-traction", f(d.delta) + "px"));
		}), o.addEventListener("pointerup", (e) => {
			if (!d || d.id !== e.pointerId) return;
			let t = d.delta;
			p(), Math.abs(t) < 24 || (o.addEventListener("click", a, {
				once: !0,
				capture: !0
			}), setTimeout(() => o.removeEventListener("click", a, !0), 0), n.open = t > 0);
		}), o.addEventListener("pointercancel", p), o.addEventListener("lostpointercapture", p);
		function f(e) {
			return 32 * Math.tanh(e / 72);
		}
		function p() {
			d && d.delta && !c.matches && (u = o.animate([{ translate: `0 ${f(d.delta)}px` }, { translate: "0 0" }], {
				duration: t[2],
				easing: e.spring
			})), d = null, n.style.removeProperty("--menu-traction");
		}
	});
}
var r = /* @__PURE__ */ new WeakSet(), i = /* @__PURE__ */ new WeakSet(), a = (e) => e.preventDefault();
export { n as initMenuOrganique };
