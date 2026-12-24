import { r as e, t } from "./motion-scale-CiVTIQ_0.js";
// src/debug-panel.ts
var n = "pli-debug", r = {
	wire: !1,
	col: !1,
	row: !1,
	ctr: !1
};
try {
	Object.assign(r, JSON.parse(sessionStorage.getItem(n) ?? "{}"));
} catch {}
var i = () => {
	try {
		sessionStorage.setItem(n, JSON.stringify(r));
	} catch {}
}, a = {}, o = (e) => e < 1e6 ? `${Math.max(1, Math.round(e / 1e3))} Ko` : `${(e / 1e6).toFixed(1).replace(".", ",")} Mo`, s = () => {}, c = "<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 7.5a3 3 0 0 1 6 0\"/><rect x=\"7\" y=\"7.5\" width=\"10\" height=\"11\" rx=\"5\"/><path d=\"M12 11v7.5M3.5 10.5 7 12M20.5 10.5 17 12M3.5 18 7 16.5M20.5 18 17 16.5M4 14h3M17 14h3\"/></svg>", l = "\n.dbg-btn {\n  display: inline-grid;\n  place-items: center;\n  width: 36px;\n  height: 36px;\n  padding: 0;\n  border: 1px solid currentColor;\n  border-radius: 999px;\n  background: transparent;\n  color: inherit;\n  cursor: pointer;\n}\n.dbg-btn[aria-pressed=\"true\"] { background: #c8321c; border-color: #c8321c; color: #fff; }\n.dbg-btn:focus-visible { outline: 2px solid #c8321c; outline-offset: 2px; }\n.dbg-pill {\n  position: fixed;\n  z-index: 50;\n  top: max(10px, env(safe-area-inset-top));\n  min-height: 36px;\n  background: rgba(22, 17, 13, 0.72);\n  color: #efe6d2;\n  backdrop-filter: blur(6px);\n}\n.dbg-pop {\n  inset: auto;\n  margin: 0;\n  padding: 14px 16px 16px;\n  width: min(320px, calc(100vw - 24px));\n  border: 1px solid currentColor;\n  border-radius: 6px;\n  background: var(--paper, #f6f1e4);\n  color: var(--ink, #16110d);\n  box-shadow: 6px 6px 0 rgba(0, 0, 0, 0.18);\n  font: 14px/1.4 system-ui, sans-serif;\n}\n.dbg-pop h2 { margin: 0 0 10px; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; font-weight: 600; }\n.dbg-pop fieldset { margin: 0 0 12px; padding: 0; border: 0; display: grid; gap: 6px; }\n.dbg-pop legend { margin-bottom: 4px; font-size: 12px; opacity: 0.7; }\n.dbg-pop label { display: flex; align-items: center; gap: 8px; min-height: 28px; }\n.dbg-pop input[type=\"checkbox\"] { width: 18px; height: 18px; accent-color: #c8321c; }\n.dbg-pop .dbg-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }\n.dbg-pop .dbg-field { display: grid; gap: 4px; font-size: 12px; }\n.dbg-pop select, .dbg-pop .dbg-go, .dbg-pop .dbg-link {\n  min-height: 36px; padding: 0 10px; border: 1px solid currentColor; border-radius: 4px;\n  background: transparent; color: inherit; font: inherit;\n}\n.dbg-pop .dbg-go, .dbg-pop .dbg-link { cursor: pointer; display: inline-flex; align-items: center; text-decoration: none; }\n.dbg-pop [hidden] { display: none !important; }\n.dbg-pop { color-scheme: light; }\n.dbg-pop .dbg-note { margin: 8px 0 0; font-size: 12px; opacity: 0.75; }\n.dbg-pop [aria-disabled=\"true\"] { opacity: 0.45; }\n.dbg-grid {\n  position: fixed; inset: 0; z-index: 40; pointer-events: none;\n}\n.dbg-grid .dbg-cols {\n  position: absolute; inset: 0; display: grid;\n  grid-template-columns: repeat(12, minmax(0, 1fr));\n  column-gap: var(--col-gap, 24px);\n  padding: 0 var(--gutter-r, 16px) 0 var(--gutter, 16px);\n}\n.dbg-grid .dbg-cols i { background: rgba(235, 51, 51, 0.08); border-inline: 1px solid rgba(235, 51, 51, 0.45); }\n.dbg-grid .dbg-rows {\n  position: absolute; inset: 0;\n  background: repeating-linear-gradient(to bottom, rgba(26, 115, 230, 0.3) 0 1px, transparent 1px 8px);\n}\n.dbg-grid .dbg-ctr::before, .dbg-grid .dbg-ctr::after {\n  content: \"\"; position: absolute; background: rgba(0, 158, 140, 0.85);\n}\n.dbg-grid .dbg-ctr::before { left: 50%; top: 0; bottom: 0; width: 1px; }\n.dbg-grid .dbg-ctr::after { top: 50%; left: 0; right: 0; height: 1px; }\n", u = null, d = [], f = null, ee = () => {
	if (!u) return;
	let e = (f && f.isConnected && f.getBoundingClientRect().width ? f : d[0])?.getBoundingClientRect();
	e && (u.style.left = `${Math.max(8, Math.min(e.left, innerWidth - u.offsetWidth - 8))}px`, u.style.top = `${Math.max(8, Math.min(e.bottom + 8, innerHeight - u.offsetHeight - 8))}px`);
};
function p(e) {
	u && (f = e ?? null, u.matches(":popover-open") ? ee() : u.showPopover());
}
function m(n) {
	if (u) return;
	let p = document.createElement("style");
	p.textContent = l, document.head.append(p);
	let m = document.createElement("button");
	if (m.type = "button", m.className = "dbg-btn", m.innerHTML = c, m.setAttribute("aria-label", "Débogage"), m.title = "Débogage", n) n.parent.insertBefore(m, n.before ?? null);
	else {
		m.classList.add("dbg-pill");
		let e = () => {
			let e = document.querySelector(".presse-dock, .pages-pill"), t = e ? e.getBoundingClientRect().right + 8 : 10;
			m.style.left = `max(${t}px, env(safe-area-inset-left))`;
		};
		document.body.prepend(m), e();
		let t = document.querySelector(".presse-dock, .pages-pill");
		t && new ResizeObserver(e).observe(t), addEventListener("resize", e);
	}
	d.push(m), u = document.createElement("section"), u.id = "dbg-pop", u.className = "dbg-pop", u.setAttribute("popover", ""), u.setAttribute("aria-label", "Débogage"), u.innerHTML = "\n    <h2>Débogage</h2>\n    <fieldset>\n      <legend>Rendu</legend>\n      <label data-dbg-wirelabel><input type=\"checkbox\" data-dbg=\"wire\" /> Fil de fer : ce que reçoit le GPU</label>\n    </fieldset>\n    <fieldset>\n      <legend>Mouvement</legend>\n      <div class=\"dbg-row\" role=\"radiogroup\" aria-label=\"Intensité du mouvement\">\n        <label><input type=\"radio\" name=\"dbg-motion\" value=\"sobre\" /> Sobre</label>\n        <label><input type=\"radio\" name=\"dbg-motion\" value=\"normal\" /> Normal</label>\n        <label><input type=\"radio\" name=\"dbg-motion\" value=\"expressif\" /> Expressif</label>\n      </div>\n    </fieldset>\n    <fieldset>\n      <legend>Grille</legend>\n      <label><input type=\"checkbox\" data-dbg=\"col\" /> Colonnes (12)</label>\n      <label><input type=\"checkbox\" data-dbg=\"row\" /> Rangées (8 px)</label>\n      <label><input type=\"checkbox\" data-dbg=\"ctr\" /> Centre</label>\n    </fieldset>\n    <fieldset>\n      <legend>Capture vidéo</legend>\n      <div class=\"dbg-row\">\n        <label class=\"dbg-field\">Durée <select data-dbg-sec><option value=\"3\">3 s</option><option value=\"6\" selected>6 s</option><option value=\"10\">10 s</option></select></label>\n        <label class=\"dbg-field\">Images/s <select data-dbg-fps><option value=\"30\">30</option><option value=\"60\" selected>60</option></select></label>\n        <button type=\"button\" class=\"dbg-go\" data-dbg-go>Enregistrer</button>\n        <button type=\"button\" class=\"dbg-go\" data-dbg-png>Image PNG</button>\n      </div>\n      <p class=\"dbg-note\" data-dbg-status aria-live=\"polite\"></p>\n      <a class=\"dbg-link\" data-dbg-link hidden>Télécharger la vidéo</a>\n    </fieldset>", document.body.append(u), m.setAttribute("popovertarget", u.id), m.setAttribute("aria-controls", u.id), m.addEventListener("pointerdown", () => f = m), m.addEventListener("keydown", () => f = m), u.addEventListener("toggle", (e) => {
		e.newState === "open" && ee();
	});
	let h = document.createElement("div");
	h.className = "dbg-grid", h.setAttribute("aria-hidden", "true"), h.innerHTML = `<div class="dbg-cols">${"<i></i>".repeat(12)}</div><div class="dbg-rows"></div><div class="dbg-ctr"></div>`, h.hidden = !0, document.body.append(h);
	let g = h.querySelector(".dbg-cols"), _ = h.querySelector(".dbg-rows"), v = h.querySelector(".dbg-ctr");
	addEventListener("scroll", () => _.style.backgroundPosition = `0 ${-(scrollY % 8)}px`, { passive: !0 });
	let y = [...u.querySelectorAll("[data-dbg]")];
	for (let n of u.querySelectorAll("input[name='dbg-motion']")) n.checked = n.value === t(), n.addEventListener("change", () => n.checked && e(n.value));
	let b = u.querySelector("[data-dbg-status]"), x = u.querySelector("[data-dbg-link]"), S = u.querySelector("[data-dbg-go]"), C = u.querySelector("[data-dbg-wirelabel]"), w = u.querySelector("[data-dbg-png]"), T = "";
	w.addEventListener("click", () => {
		a.snapshot && (b.dataset.idle = "0", b.textContent = "Instantané…", a.snapshot((e) => {
			e ? (T && URL.revokeObjectURL(T), T = URL.createObjectURL(e), x.href = T, x.download = `${a.fileName?.() ?? document.title.replace(/[^\w-]+/g, "-").toLowerCase()}.png`, x.textContent = "Télécharger l'image", x.hidden = !1, b.textContent = `Image PNG, ${o(e.size)}, à la taille réelle de l'écran.`) : b.textContent = "Instantané impossible.";
		}));
	}), s = () => {
		for (let e of y) e.checked = r[e.dataset.dbg];
		w.hidden = !a.snapshot;
		let e = y.find((e) => e.dataset.dbg === "wire");
		e.disabled = !a.wire, a.wire || (e.checked = !1), C.setAttribute("aria-disabled", String(!a.wire)), C.title = a.wire ? "" : "Indisponible sur cette page : son rendu n'est pas fait de plans.", a.wire?.(r.wire);
		let t = {
			col: r.col,
			row: r.row,
			ctr: r.ctr
		}, n = a.grid?.(t) ?? !1, i = t.col || t.row || t.ctr;
		h.hidden = n || !i, g.hidden = !t.col, _.hidden = !t.row, v.hidden = !t.ctr;
		let o = r.wire || i;
		for (let e of d) e.setAttribute("aria-pressed", String(o));
		b.textContent && b.dataset.idle !== "1" || (b.dataset.idle = "1", b.textContent = a.record ? "À pas fixe : la vidéo est fluide même si l'écran ne l'est pas. Seul le rendu du GPU est filmé." : "En temps réel, depuis le canvas de la page. Seul le rendu du GPU est filmé.");
	};
	for (let e of y) e.addEventListener("change", () => {
		r[e.dataset.dbg] = e.checked, i(), s();
	});
	let E = null, D = !1, O = (e, t, n = "") => {
		D = !1, E = null, S.textContent = "Enregistrer", b.dataset.idle = "0", e ? (T = URL.createObjectURL(e), x.href = T, x.download = `${a.fileName?.() ?? document.title.replace(/[^\w-]+/g, "-").toLowerCase()}.webm`, x.textContent = "Télécharger la vidéo", x.hidden = !1, b.textContent = `${o(e.size)}${n}.`) : b.textContent = `Capture impossible : ${t ?? "erreur inconnue"}.`;
	};
	S.addEventListener("click", () => {
		if (D) {
			E ? E() : a.stopRecord?.();
			return;
		}
		let e = Number(u.querySelector("[data-dbg-sec]").value), t = Number(u.querySelector("[data-dbg-fps]").value);
		if (x.hidden = !0, T && URL.revokeObjectURL(T), D = !0, S.textContent = "Arrêter", b.dataset.idle = "0", a.record) {
			a.record({
				fps: t,
				seconds: e,
				onProgress: (e, t) => b.textContent = `Image ${e} / ${t}`,
				onDone: (n, r) => O(n, r, `, ${e} s à ${t} images/s, à pas fixe`)
			}) || O(null, "une capture est déjà en cours");
			return;
		}
		let n = document.querySelector("canvas");
		if (!n || typeof MediaRecorder > "u") {
			O(null, "pas de canvas ou pas de MediaRecorder");
			return;
		}
		let r = n.captureStream(t), i = [
			"video/webm;codecs=vp9",
			"video/webm;codecs=vp8",
			"video/webm"
		].find((e) => MediaRecorder.isTypeSupported(e)), o = new MediaRecorder(r, {
			mimeType: i,
			videoBitsPerSecond: 12e6
		}), s = [];
		o.ondataavailable = (e) => e.data.size && s.push(e.data), o.onstop = () => {
			r.getTracks().forEach((e) => e.stop()), O(s.length ? new Blob(s, { type: "video/webm" }) : null, "aucune image", `, ${e} s en temps réel`);
		};
		let c = performance.now(), l = setInterval(() => {
			let t = (performance.now() - c) / 1e3;
			b.textContent = `Enregistrement… ${t.toFixed(1)} / ${e} s`, t >= e && o.state === "recording" && o.stop();
		}, 200);
		E = () => o.state === "recording" && o.stop(), o.addEventListener("stop", () => clearInterval(l)), o.start(250);
	}), s();
}
// src/presse/presentation.ts
var h = () => window.__presseMotion, g = "presse-presentation", _ = "presse-presentation-arrivee", v = () => document.documentElement.classList.contains("presse-presentation"), y = () => {
	try {
		return localStorage.getItem("presse-animations") === "toujours";
	} catch {
		return !1;
	}
};
function b(e) {
	try {
		sessionStorage.setItem(g, e ? "1" : "");
	} catch {}
	document.documentElement.classList.toggle("presse-presentation", e), h()?.set(e || y(), !1), e && w();
}
var x = "\nhtml.presse-presentation .dbg-btn,\nhtml.presse-presentation .pages-debug,\nhtml.presse-presentation .bar .status { display: none !important; }\n.pages-settings { display: grid; gap: 2px; margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(127, 127, 127, 0.5); }\n.pages-switch {\n  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 2px 12px; width: 100%; min-height: 44px;\n  padding: 8px 10px; border: 0; border-radius: 4px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer;\n}\n.pages-switch:hover, .pages-switch:focus-visible { background: rgba(127, 127, 127, 0.14); }\n.pages-switch .pages-text { grid-column: 1; }\n.pages-switch-state {\n  grid-column: 2; grid-row: 1 / span 2; min-width: 4.6em; padding: 4px 8px; border: 1px solid currentColor; border-radius: 99px;\n  font: 500 11px/1 var(--f-mono, ui-monospace, monospace); letter-spacing: 0.08em; text-transform: uppercase; text-align: center;\n}\n.pages-switch[aria-pressed=\"true\"] .pages-switch-state { background: currentColor; }\n.pages-switch[aria-pressed=\"true\"] .pages-switch-state span { filter: invert(1); }\n.presse-hint {\n  position: fixed; z-index: 60; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); translate: -50% 0;\n  padding: 10px 16px; border-radius: 99px; background: rgba(22, 17, 13, 0.92); color: #efe6d2;\n  font: 500 13px/1.2 var(--f-mono, ui-monospace, monospace); letter-spacing: 0.04em; pointer-events: none;\n  transition: opacity 0.6s, translate 0.6s;\n}\n.presse-hint[data-out] { opacity: 0; translate: -50% 12px; }\n", S = null;
function C(e) {
	S?.remove();
	let t = document.createElement("p");
	t.className = "presse-hint", t.setAttribute("role", "status"), t.textContent = e, document.body.append(t), S = t, setTimeout(() => t.setAttribute("data-out", ""), 3200), setTimeout(() => t.remove(), 4e3);
}
var w = () => C("Présentation · Page suiv. / → avance · Maj + → démo suivante · F plein écran · Maj + Échap quitte");
function T() {
	if (document.fullscreenElement) {
		document.exitFullscreen().catch(() => {});
		return;
	}
	let e = document.documentElement;
	!document.fullscreenEnabled || !e.requestFullscreen ? C("Plein écran indisponible ici : ouvrez la page dans son propre onglet (ou ⌃⌘F)") : e.requestFullscreen().catch(() => C("Plein écran refusé par le navigateur : essayez ⌃⌘F (Mac) ou F11"));
}
function E(e, t, n) {
	let r = document.createElement("div");
	r.className = "pages-settings";
	let i = (e) => {
		let t = document.createElement("button");
		return t.type = "button", t.className = "pages-switch", t.innerHTML = "<span class=\"pages-name\"></span><span class=\"pages-text\"></span><span class=\"pages-switch-state\"><span></span></span>", t.querySelector(".pages-name").textContent = e, r.append(t), t;
	}, a = i("Animations"), o = i("Mode présentation"), s = () => {
		let e = h(), t = !!e?.force, n = !!e?.system;
		a.hidden = !n && !y(), a.setAttribute("aria-pressed", String(t)), a.querySelector(".pages-text").textContent = v() ? "Rallumées par le mode présentation" : n ? t ? "Rallumées sur tout le site (votre système en demande moins)" : "Coupées : votre système demande moins d'animations" : "Comme le système", a.querySelector(".pages-switch-state span").textContent = t ? "Toujours" : "Système", a.disabled = v(), o.setAttribute("aria-pressed", String(v())), o.querySelector(".pages-text").textContent = "Animations, sans débogage ; télécommande (Page suiv., →), Maj + ← → entre les démos, F plein écran", o.querySelector(".pages-switch-state span").textContent = v() ? "Oui" : "Non";
	};
	a.addEventListener("click", () => {
		h()?.set(!h()?.force), s();
	}), o.addEventListener("click", () => {
		b(!v()), s();
	}), e.addEventListener("toggle", s), matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", s), s(), e.append(r);
	let c = t.filter((e) => !e.href.startsWith("legacy/")), l = (e) => {
		let t = location.pathname.split("/").pop() || "index.html", r = Math.max(0, c.findIndex((e) => e.href === t)), i = c[(r + e + c.length) % c.length];
		try {
			sessionStorage.setItem(_, e < 0 ? "fin" : "");
		} catch {}
		location.href = n + i.href;
	}, u = () => {
		let e = document.documentElement;
		return {
			top: scrollY <= 4,
			bottom: scrollY + innerHeight >= e.scrollHeight - 4
		};
	};
	addEventListener("keydown", (e) => {
		if (!v() || e.altKey || e.ctrlKey || e.metaKey || !e.isTrusted) return;
		let t = e.target;
		if (t?.closest?.("input, textarea, select, [contenteditable]")) return;
		if (e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
			if (e.defaultPrevented) return;
			e.preventDefault(), l(e.key === "ArrowRight" ? 1 : -1);
			return;
		}
		if (e.shiftKey && e.key === "Escape") {
			e.preventDefault(), document.fullscreenElement && document.exitFullscreen().catch(() => {}), b(!1), C("Présentation terminée");
			return;
		}
		if (!e.shiftKey && (e.key === "f" || e.key === "F") && !e.repeat) {
			if (e.defaultPrevented) return;
			e.preventDefault(), T();
			return;
		}
		let n = e.key === "PageDown" || e.key === "PageUp", r = !e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft");
		if (!n && !r) return;
		let i = e.key === "PageDown" || e.key === "ArrowRight", a = u(), o = t === document.body || t === document.documentElement || !t;
		setTimeout(() => {
			if (!e.defaultPrevented) {
				if (r) {
					if (!o) return;
					let e = new KeyboardEvent("keydown", {
						key: i ? "PageDown" : "PageUp",
						bubbles: !0,
						cancelable: !0
					});
					if (document.body.dispatchEvent(e), e.defaultPrevented) return;
					if (i ? !a.bottom : !a.top) {
						scrollBy({
							top: (i ? 1 : -1) * innerHeight * .85,
							behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
						});
						return;
					}
				} else if (i ? !a.bottom : !a.top) return;
				l(i ? 1 : -1);
			}
		}, 0);
	});
	try {
		sessionStorage.getItem(_) === "fin" && (sessionStorage.removeItem(_), v() && addEventListener("load", () => requestAnimationFrame(() => scrollTo({
			top: document.documentElement.scrollHeight,
			behavior: "instant"
		})), { once: !0 }));
	} catch {}
	v() && w();
}
var D = {
	source: "dist/.vite/manifest.json — node tools/mesurer-effets.mjs (gzip -9, ko)",
	effets: {
		systeme: {
			js: 18.3,
			differe: 2.6,
			fichiers: [
				"assets/oklch-bu1bGYGm.js",
				"assets/slide-transition-Dh0FS1q0.js",
				"assets/state-CqJ8_sSg.js",
				"assets/systeme-CKdxRvYw.js",
				"assets/systeme-CL7T-0-u.js",
				"assets/variations-xNfzw3yl.js"
			]
		},
		lightbox: {
			js: 9.6,
			differe: 0,
			fichiers: ["assets/hold-BzG9ibAy.js", "assets/lightbox-BTlh-AV8.js"]
		},
		vague: {
			js: 1.3,
			differe: 0,
			fichiers: ["assets/vague-COdR6WZo.js"]
		},
		"menu-organique": {
			js: 1.4,
			differe: 74.9,
			fichiers: ["assets/menu-organique-Dk1Hvlj2.js"]
		},
		goo: {
			js: 9.9,
			differe: 0,
			fichiers: [
				"assets/goo-Br6s9MTW.js",
				"assets/goo-DrgXf3Qp.js",
				"assets/schema-BXzSrKdr.js"
			]
		},
		metal: {
			js: 9.5,
			differe: 0,
			fichiers: [
				"assets/metal-CfRnVwIu.js",
				"assets/metal-ovBEk40K.js",
				"assets/rythme-C6ki0vMM.js"
			]
		},
		texture: {
			js: 7.9,
			differe: 0,
			fichiers: [
				"assets/lumiere-scene-D679XtVF.js",
				"assets/oklch-bu1bGYGm.js",
				"assets/texture-Cf9fURXq.js",
				"assets/texture-ES86UUM2.js"
			]
		},
		voix: {
			js: 10.4,
			differe: 0,
			fichiers: ["assets/voix-858kwZt4.js", "assets/voix-DPgrKr0p.js"]
		},
		ruban: {
			js: 15.8,
			differe: 0,
			fichiers: [
				"assets/gesture-DarPHbJj.js",
				"assets/ruban-CYTB8bq6.js",
				"assets/ruban-DW9tl0qG.js",
				"assets/rythme-C6ki0vMM.js"
			]
		},
		typo: {
			js: 12.5,
			differe: 0,
			fichiers: ["assets/typo-DAsyk88w.js", "assets/typo-u2k9jkqN.js"]
		},
		rouleau: {
			js: 13.3,
			differe: 0,
			fichiers: [
				"assets/gesture-DarPHbJj.js",
				"assets/rouleau-Bbylnd2e.js",
				"assets/rouleau-Bd5YXVUG.js",
				"assets/rythme-C6ki0vMM.js"
			]
		},
		couloir: {
			js: 13.7,
			differe: 11.8,
			fichiers: [
				"assets/couloir-3YS5b8Fu.js",
				"assets/couloir-CHG3uNnn.js",
				"assets/rythme-C6ki0vMM.js",
				"assets/schema-BXzSrKdr.js"
			]
		},
		recit: {
			js: 3.7,
			differe: 7.9,
			fichiers: ["assets/recit-Cmsatpq7.js", "assets/recit-CvUe2089.js"]
		},
		espace: {
			js: 4.1,
			differe: 11,
			fichiers: ["assets/espace-BgoS_kC9.js", "assets/espace-C5mfgFDb.js"]
		},
		cimaise: {
			js: 6.5,
			differe: 0,
			fichiers: [
				"assets/cimaise-2czbo6fD.js",
				"assets/cimaise-BvEWV8r-.js",
				"assets/gesture-DarPHbJj.js"
			]
		},
		logo: {
			js: 12.6,
			differe: 73.7,
			fichiers: ["assets/logo-Bw_WdPlx.js", "assets/logo-CEQUL7L1.js"]
		},
		cinetique: {
			js: 17.7,
			differe: 0,
			fichiers: [
				"assets/cinetique-6yLvi9b9.js",
				"assets/cinetique-BmMKFRxG.js",
				"assets/tranches-BuMAZMXB.js"
			]
		},
		dechirure: {
			js: 4.2,
			differe: 0,
			fichiers: ["assets/dechirure-5x420fNm.js", "assets/dechirure-BGQoxuXX.js"]
		},
		forme: {
			js: 2.6,
			differe: 0,
			fichiers: ["assets/forme-CtUVprzS.js", "assets/forme-DNXVEplq.js"]
		},
		autocollant: {
			js: 4.3,
			differe: 0,
			fichiers: [
				"assets/autocollant-B7UX8xjT.js",
				"assets/autocollant-DOlSP2GO.js",
				"assets/forme-CtUVprzS.js"
			]
		},
		folio: {
			js: 7.8,
			differe: 0,
			fichiers: ["assets/folio-D7og8eXl.js", "assets/gesture-DarPHbJj.js"]
		},
		rail: {
			js: 3.5,
			differe: 0,
			fichiers: ["assets/rail-B78HP3Sd.js", "assets/rail-BDDMi0hD.js"]
		},
		trace: {
			js: 5.7,
			differe: 0,
			fichiers: ["assets/trace-C7M2e_sH.js", "assets/trace-DL3sufCt.js"]
		},
		douceur: {
			js: 5,
			differe: 0,
			fichiers: ["assets/douceur-W_MUKAA-.js"]
		},
		verre: {
			js: 6.3,
			differe: 58.7,
			fichiers: [
				"assets/prechauffe-webgl-DIQx6d6T.js",
				"assets/verre-BnKkTrNm.js",
				"assets/verre-l7Fny4ey.js"
			]
		}
	}
}, O = {
	collection: "Parcourir une collection d’images ou de cartes",
	titre: "Faire apparaître un titre",
	matiere: "Appliquer une matière à un élément",
	pointeur: "Réagir au pointeur",
	navigation: "Naviguer entre des vues",
	commande: "Animer une commande",
	son: "Réagir au son",
	revelation: "Révéler un contenu",
	theme: "Composer un thème de page"
}, k = D.effets, A = ({ gpu: e, ...t }) => ({
	...t,
	accesStudio: t.accesStudio ?? (t.parametres ? "réglages" : void 0),
	cout: {
		gpu: e,
		js: k[t.id]?.js ?? null,
		differe: k[t.id]?.differe ?? null
	}
});
function te(e) {
	if (e.accesStudio === "variations" && e.exemple) return {
		libelle: "Ouvrir Variations",
		href: e.exemple
	};
	if (e.accesStudio === "démo") return {
		libelle: "Voir la démo",
		href: `studio-effet.html?effet=${e.id}`
	};
	if (e.accesStudio === "réglages") return {
		libelle: "Ouvrir dans le Studio",
		href: `studio-effet.html?effet=${e.id}`
	};
}
function ne(e) {
	let t = e.usages.map((e) => O[e]);
	return t.push(e.rendu), e.repliWebGPU && t.push("fonctionne sans WebGPU", e.repliWebGPU), e.moteurOptionnel && t.push(`${e.moteurOptionnel} en option`), t;
}
var j = [
	A({
		id: "systeme",
		usages: ["theme"],
		accesStudio: "variations",
		nom: "Système de design",
		categorie: "page",
		selecteur: "[data-systeme]",
		attributs: ["data-systeme", "data-systeme-actif"],
		charger: () => import("./systeme-CxE4i9OV.js"),
		armer: (e) => e.initSysteme(),
		parametre: "systeme",
		tot: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/systeme.ts",
		resume: "Un système de design (couleurs, fontes, look, mouvement) posé sur toute la page, par l'adresse ou un attribut.",
		exemple: "variations.html",
		parametres: () => import("./systeme-DUtpKdXb.js")
	}),
	A({
		id: "lightbox",
		usages: ["collection"],
		accesStudio: "démo",
		repliWebGPU: "La visionneuse conserve le zoom et les gestes sur les images HTML.",
		nom: "Visionneuse",
		categorie: "image",
		selecteur: "[data-lightbox]",
		attributs: ["data-lightbox"],
		charger: () => import("./lightbox-CM1ynWus.js"),
		armer: (e, t) => e.initLightbox(t),
		rendu: "WebGPU",
		gpu: "moyen",
		statut: "stable",
		module: "src/presse/lightbox.ts",
		resume: "Chaque image du groupe s'ouvre en grand, en vol depuis sa place.",
		exemple: "presse.html",
		parametres: () => import("./lightbox-CpPxR6ia.js")
	}),
	A({
		id: "vague",
		usages: ["navigation"],
		repliWebGPU: "Un fondu enchaîné relie les deux vues.",
		nom: "La vague entre deux vues",
		categorie: "transition",
		selecteur: "[data-vague]",
		attributs: [
			"data-vague",
			"data-vague-vue",
			"data-vague-vers",
			"data-vague-type",
			"data-vague-palette",
			"data-vague-duree"
		],
		charger: () => import("./vague-CN70MyWd.js"),
		armer: (e, t) => e.initVague(t),
		rendu: "WebGPU",
		gpu: "moyen",
		statut: "stable",
		module: "src/presse/vague.ts",
		resume: "Une vague déformante passe d'une vue à l'autre, depuis l'endroit pressé.",
		exemple: "presse.html",
		parametres: () => import("./vague-B34D37Lp.js")
	}),
	A({
		id: "menu-organique",
		usages: ["navigation", "commande"],
		accesStudio: "réglages",
		nom: "Menu organique",
		categorie: "interface",
		selecteur: "[data-menu-organique]",
		attributs: ["data-menu-organique"],
		charger: () => import("./menu-organique-D9A9WUap.js"),
		armer: (e, t) => e.initMenuOrganique(t),
		rendu: "DOM + WebGPU",
		repliWebGPU: "Les commandes restent accessibles en HTML.",
		gpu: "léger",
		statut: "essai",
		module: "src/presse/menu-organique.ts",
		resume: "Dock de verre, menu radial ou tiroir à tirer, avec des commandes HTML.",
		exemple: "experiences.html",
		parametres: () => import("./menu-organique-DR-HbvDg.js")
	}),
	A({
		id: "goo",
		usages: ["commande"],
		repliWebGPU: "Les pièces gardent leurs trajets et leurs ressorts sans fusionner.",
		nom: "Goo",
		categorie: "interface",
		selecteur: "[data-goo]",
		attributs: [
			"data-goo",
			"data-goo-item",
			"data-goo-ouvert",
			"data-goo-x",
			"data-goo-y",
			"data-goo-ressort",
			"data-goo-delai",
			"data-goo-bascule",
			"data-goo-fill",
			"data-goo-fusion",
			"data-goo-ombre",
			"data-goo-relief",
			"data-goo-suit",
			"data-goo-fixe",
			"data-goo-duree",
			"data-goo-courbe"
		],
		charger: () => import("./goo-C4LwVou3.js"),
		armer: (e, t) => e.initGoo(t),
		rendu: "WebGPU",
		gpu: "moyen",
		statut: "stable",
		module: "src/presse/goo.ts",
		resume: "Des pièces d'interface qui fusionnent comme une pâte, s'étirent et se séparent en gouttes.",
		exemple: "goo.html",
		parametres: () => import("./goo-DcSpEi0P.js")
	}),
	A({
		id: "metal",
		usages: ["matiere"],
		repliWebGPU: "Un dégradé CSS statique conserve la couleur du métal.",
		nom: "Métal",
		categorie: "matiere",
		selecteur: "[data-metal], [data-metal-texte], [data-metal-badge]",
		attributs: [
			"data-metal",
			"data-metal-texte",
			"data-metal-badge",
			"data-metal-forme",
			"data-metal-epaisseur",
			"data-metal-ombre",
			"data-metal-force",
			"data-metal-nom",
			"data-metal-reflet"
		],
		charger: () => import("./metal-ThEZpXbB.js"),
		armer: (e, t) => e.initMetal(t),
		rendu: "WebGPU",
		gpu: "moyen",
		statut: "stable",
		module: "src/presse/metal.ts",
		resume: "Chrome liquide sur une bordure, des lettres ou un badge : reflets qui coulent, franges, halo.",
		exemple: "metal.html",
		parametres: () => import("./metal-Co89IH9s.js")
	}),
	A({
		id: "texture",
		usages: ["matiere"],
		repliWebGPU: "Un dégradé CSS statique conserve les teintes de la matière.",
		nom: "Textures procédurales",
		categorie: "matiere",
		selecteur: "[data-texture]",
		attributs: [
			"data-texture",
			"data-texture-couleur",
			"data-texture-accent",
			"data-texture-echelle",
			"data-texture-rugosite",
			"data-texture-relief",
			"data-texture-rotation",
			"data-texture-graine",
			"data-texture-lumiere"
		],
		charger: () => import("./texture-xGrjbhyn.js"),
		armer: (e, t) => e.initTexture(t),
		rendu: "WebGPU",
		gpu: "léger",
		statut: "stable",
		module: "src/presse/texture.ts",
		resume: "Huit surfaces procédurales WebGPU sans image (papier, béton, marbre, bois, lin, cuir, métal brossé, carbone) avec relief et lumière.",
		exemple: "texture.html",
		parametres: () => import("./texture-Bax4hs8W.js")
	}),
	A({
		id: "voix",
		usages: ["son", "commande"],
		repliWebGPU: "La lueur CSS suit le niveau du micro.",
		nom: "La voix",
		categorie: "interface",
		selecteur: "[data-voix]",
		attributs: [
			"data-voix",
			"data-voix-micro",
			"data-voix-etat",
			"data-voix-palette",
			"data-voix-couleur",
			"data-voix-force",
			"data-voix-hauteur",
			"data-voix-debord",
			"data-voix-fond",
			"data-voix-auto",
			"data-voix-demo"
		],
		charger: () => import("./voix-CFhc4a-9.js"),
		armer: (e, t) => e.initVoix(t),
		rendu: "WebGPU",
		gpu: "léger",
		statut: "stable",
		module: "src/presse/voix.ts",
		resume: "Une lueur qui monte avec le niveau du micro, puis balaie pendant la réponse.",
		exemple: "voix.html",
		parametres: () => import("./voix-Cl6svHQW.js")
	}),
	A({
		id: "ruban",
		usages: ["collection"],
		repliWebGPU: "La bande défile en CSS avec aimantation des images.",
		nom: "Ruban",
		categorie: "image",
		selecteur: "[data-ruban]",
		attributs: [
			"data-ruban",
			"data-ruban-hauteur",
			"data-ruban-joint",
			"data-ruban-rayon",
			"data-ruban-repos",
			"data-ruban-auto"
		],
		charger: () => import("./ruban-DotHeIhq.js"),
		armer: (e, t) => e.initRuban(t),
		rendu: "WebGPU",
		gpu: "moyen",
		statut: "stable",
		module: "src/presse/ruban.ts",
		resume: "Une bande d'images qui se vrille, se comprime ou se bombe selon la vitesse du défilement.",
		exemple: "ruban.html",
		parametres: () => import("./ruban-CiPnCbcQ.js")
	}),
	A({
		id: "typo",
		usages: ["titre"],
		repliWebGPU: "Encre et Fragments utilisent leur variante CSS. Les autres entrées restent identiques.",
		nom: "Typographie cinétique",
		categorie: "texte",
		selecteur: "[data-typo]",
		attributs: [
			"data-typo",
			"data-typo-quand",
			"data-typo-duree",
			"data-typo-delai",
			"data-typo-rejoue",
			"data-typo-ligne"
		],
		charger: () => import("./typo-73BVjnuq.js"),
		armer: (e, t) => e.initTypo(t),
		rendu: "DOM + WebGPU",
		gpu: "léger",
		statut: "stable",
		module: "src/presse/typo.ts",
		resume: "Six entrées de texte : éclats, tracé, sphère, étirement, encre, fragments.",
		exemple: "typo.html",
		parametres: () => import("./typo-CXf96ev6.js")
	}),
	A({
		id: "rouleau",
		usages: ["navigation"],
		repliWebGPU: "Les titres défilent devant une image fixe.",
		nom: "Menu roulant à image-tissu",
		categorie: "interface",
		selecteur: "[data-rouleau]",
		attributs: [
			"data-rouleau",
			"data-rouleau-img",
			"data-rouleau-hauteur",
			"data-rouleau-largeur",
			"data-rouleau-decalage",
			"data-rouleau-ecart",
			"data-rouleau-depart",
			"data-rouleau-respire",
			"data-rouleau-invite"
		],
		charger: () => import("./rouleau-D70LdxkS.js"),
		armer: (e, t) => e.initRouleau(t),
		rendu: "WebGPU",
		gpu: "moyen",
		statut: "stable",
		module: "src/presse/rouleau.ts",
		resume: "Menu roulant de grands titres ; derrière le titre courant, une photo ondule comme une étoffe.",
		exemple: "rouleau.html",
		parametres: () => import("./rouleau-D58--TuM.js")
	}),
	A({
		id: "couloir",
		usages: ["collection", "pointeur"],
		nom: "Couloir",
		categorie: "image",
		selecteur: "[data-couloir]",
		attributs: /* @__PURE__ */ "data-couloir.data-couloir-presets.data-couloir-profondeur.data-couloir-angle.data-couloir-horizon.data-couloir-cote.data-couloir-hauteur.data-couloir-largeur.data-couloir-bande.data-couloir-ecart.data-couloir-filet.data-couloir-vitesse.data-couloir-inertie.data-couloir-pilotage.data-couloir-sens.data-couloir-sansfin.data-couloir-aberration.data-couloir-flou.data-couloir-vide.data-couloir-survol.data-couloir-ouvre.data-couloir-fond.data-couloir-mur.data-couloir-ouverture.data-couloir-mode.data-couloir-commandes.data-couloir-duree.data-couloir-courbe".split("."),
		charger: () => import("./couloir-DW37rTb1.js"),
		armer: (e, t) => e.initCouloir(t),
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/couloir.ts",
		resume: "Un mur d'images vu en perspective fuyante, qui défile au pointeur, frangé par la vitesse.",
		exemple: "couloir.html",
		parametres: () => import("./couloir-C0yRcZmt.js")
	}),
	A({
		id: "recit",
		usages: [
			"revelation",
			"collection",
			"theme"
		],
		nom: "Récit",
		categorie: "page",
		selecteur: "[data-recit]",
		attributs: [
			"data-recit",
			"data-recit-cadre",
			"data-recit-grille",
			"data-recit-piece",
			"data-recit-teinte",
			"data-recit-compte",
			"data-recit-fond",
			"data-recit-palier",
			"data-recit-jauge",
			"data-recit-ancres",
			"data-recit-carte",
			"data-recit-lieu",
			"data-recit-annee",
			"data-recit-date",
			"data-recit-actif"
		],
		charger: () => import("./recit-BHtq1lNz.js"),
		armer: (e, t) => e.initRecit(t),
		rendu: "DOM + WebGPU",
		repliWebGPU: "Un dégradé remplace l'eau ; les trois autres scènes n'emploient pas le GPU.",
		gpu: "léger",
		statut: "essai",
		module: "src/presse/recit.ts",
		resume: "Des scènes au défilement : un plan qui devient une grille, une palette par diapositive, une descente sous l'eau, une carte d'archives.",
		exemple: "createur.html",
		parametres: () => import("./recit-DWauK57E.js")
	}),
	A({
		id: "espace",
		usages: [
			"collection",
			"pointeur",
			"navigation"
		],
		nom: "Espace",
		categorie: "image",
		selecteur: "[data-espace]",
		attributs: [
			"data-espace",
			"data-espace-ouvre",
			"data-espace-densite",
			"data-espace-profondeur",
			"data-espace-vitesse",
			"data-espace-inertie",
			"data-espace-capture",
			"data-espace-annee",
			"data-espace-grand"
		],
		charger: () => import("./espace-aBEuNN3I.js"),
		armer: (e, t) => e.initEspace(t),
		rendu: "WebGPU",
		repliWebGPU: "La liste reste une liste d'images avec leurs légendes.",
		gpu: "moyen",
		statut: "essai",
		module: "src/presse/espace.ts",
		resume: "Des photos dans un volume sans fin : on glisse, on avance à la molette, on ouvre une fiche, ou on remonte les années.",
		exemple: "espace.html",
		parametres: () => import("./espace-DMcFAubN.js")
	}),
	A({
		id: "cimaise",
		usages: ["collection", "navigation"],
		nom: "Cimaise",
		categorie: "image",
		selecteur: "[data-cimaise]",
		attributs: [
			"data-cimaise",
			"data-cimaise-sens",
			"data-cimaise-duree",
			"data-cimaise-flou",
			"data-cimaise-menu",
			"data-cimaise-vignette",
			"data-cimaise-rangs",
			"data-cimaise-texte",
			"data-cimaise-largeur",
			"data-cimaise-cadre",
			"data-cimaise-marge",
			"data-cimaise-molette",
			"data-cimaise-grand"
		],
		charger: () => import("./cimaise-CIrdX44T.js"),
		armer: (e, t) => e.initCimaise(t),
		rendu: "DOM",
		gpu: "aucun",
		statut: "essai",
		module: "src/presse/cimaise.ts",
		resume: "Une galerie d'exposition : vignettes d'un côté, photo qui passe d'un bord à l'autre, description de l'autre.",
		exemple: "cimaise.html",
		parametres: () => import("./cimaise-Cv4X47ek.js")
	}),
	A({
		id: "logo",
		usages: ["matiere"],
		nom: "Logo",
		categorie: "matiere",
		selecteur: "[data-logo]",
		attributs: /* @__PURE__ */ "data-logo.data-logo-src.data-logo-texte.data-logo-police.data-logo-marge.data-logo-sans-fond.data-logo-presets.data-logo-teinte.data-logo-repetition.data-logo-adoucissement.data-logo-frange-rouge.data-logo-frange-bleue.data-logo-distorsion.data-logo-contour.data-logo-angle.data-logo-echelle.data-logo-couleurs.data-logo-interieur.data-logo-distorsion-interieure.data-logo-distorsion-exterieure.data-logo-lueur-interieure.data-logo-lueur-exterieure.data-logo-decalage.data-logo-taille.data-logo-grain.data-logo-caustique.data-logo-vagues.data-logo-couches.data-logo-bords.data-logo-reflet.data-logo-reflets.data-logo-motif.data-logo-relief.data-logo-etirement.data-logo-flou.data-logo-ombre.data-logo-ombres.data-logo-contraste.data-logo-bruit.data-logo-type.data-logo-cyan.data-logo-magenta.data-logo-jaune.data-logo-noir.data-logo-encre.data-logo-rayon.data-logo-grille.data-logo-inverse.data-logo-couleurs-image.data-logo-sombre.data-logo-pixel.data-logo-niveaux.data-logo-ecart.data-logo-dispersion.data-logo-tourbillon.data-logo-biais.data-logo-perspective.data-logo-nombre.data-logo-spectre.data-logo-centre.data-logo-bombement.data-logo-papier.data-logo-melange.data-logo-graine.data-logo-rugosite.data-logo-fibres.data-logo-plis.data-logo-froissage.data-logo-froisses.data-logo-gouttes.data-logo-feuille-coupee.data-logo-fond.data-logo-vitesse.data-logo-pause.data-logo-instant.data-logo-survol.data-logo-masque.data-logo-mouvement".split("."),
		charger: () => import("./logo-BMAeVfgQ.js"),
		armer: (e, t) => e.initLogo(t),
		rendu: "WebGL2",
		gpu: "lourd",
		statut: "stable",
		module: "src/presse/logo.ts",
		resume: "Une matière animée sur un logo : métal liquide, fumée, chaleur, eau, verre, trames.",
		exemple: "logos.html",
		parametres: () => import("./logo-BzuJvjfE.js")
	}),
	A({
		id: "cinetique",
		usages: ["titre"],
		nom: "Typographie cinétique en DOM",
		categorie: "texte",
		selecteur: "[data-cinetique], [data-roule], [data-marque], [data-defile], [data-reflet], [data-cercle], [data-coupe], [data-brouille], [data-frappe]",
		attributs: /* @__PURE__ */ "data-cinetique.data-roule.data-marque.data-defile.data-reflet.data-cercle.data-coupe.data-brouille.data-frappe.data-cinetique-par.data-cinetique-quand.data-cinetique-duree.data-cinetique-delai.data-cinetique-cascade.data-cinetique-ordre.data-cinetique-sortie.data-cinetique-rejoue.data-cinetique-courbe.data-cinetique-courbe-sortie.data-roule-tempo.data-defile-rangs.data-defile-vitesse.data-defile-incline.data-defile-separateur.data-cercle-rayon.data-cercle-vitesse.data-frappe-vitesse".split("."),
		charger: () => import("./cinetique-DJDi7PZh.js"),
		armer: (e, t) => e.initCinetique(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/cinetique.ts",
		resume: "Texte animé en DOM : dix-huit entrées par ligne, mot ou lettre, et huit composants.",
		exemple: "cinetique.html",
		parametres: () => import("./cinetique-igcwrnmR.js")
	}),
	A({
		id: "dechirure",
		usages: ["pointeur"],
		nom: "Déchirure",
		categorie: "forme",
		selecteur: "[data-dechirure], [data-dechirure-coupe]",
		attributs: [
			"data-dechirure",
			"data-dechirure-coupe",
			"data-dechirure-detoure",
			"data-dechirure-graine",
			"data-dechirure-amplitude",
			"data-dechirure-fibre",
			"data-dechirure-couleur",
			"data-dechirure-ombre",
			"data-dechirure-retour"
		],
		charger: () => import("./dechirure-BzPZkiWB.js"),
		armer: (e, t) => e.initDechirure(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/dechirure.ts",
		resume: "Un bord de papier déchiré entre deux blocs, ou une déchirure qui suit le pointeur.",
		exemple: "boutique.html",
		parametres: () => import("./dechirure-6CrqiTMo.js")
	}),
	A({
		id: "forme",
		usages: ["revelation"],
		nom: "Forme-masque",
		categorie: "forme",
		selecteur: "[data-forme]",
		attributs: [
			"data-forme",
			"data-forme-quand",
			"data-forme-hauteur",
			"data-forme-duree",
			"data-forme-fin",
			"data-forme-taille",
			"data-forme-scene",
			"data-forme-media"
		],
		charger: () => import("./forme-BIMa4r-M.js"),
		armer: (e, t) => e.initForme(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/forme.ts",
		resume: "Le média vu à travers une forme qui grandit jusqu'à couvrir l'écran.",
		exemple: "boutique.html",
		parametres: () => import("./forme-DMvOwzIp.js")
	}),
	A({
		id: "autocollant",
		usages: ["pointeur"],
		nom: "Autocollant",
		categorie: "interface",
		selecteur: "[data-autocollant]",
		attributs: [
			"data-autocollant",
			"data-autocollant-cible",
			"data-autocollant-forme",
			"data-autocollant-couleur",
			"data-autocollant-encre",
			"data-autocollant-taille"
		],
		charger: () => import("./autocollant-DxKwbZ4a.js"),
		armer: (e, t) => e.initAutocollant(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/autocollant.ts",
		resume: "Un autocollant suit le pointeur sur les cibles, avec retard et bascule.",
		exemple: "boutique.html",
		parametres: () => import("./autocollant-1Ci3nmT0.js")
	}),
	A({
		id: "folio",
		usages: ["collection"],
		nom: "Folio",
		categorie: "image",
		selecteur: "[data-folio]",
		attributs: [
			"data-folio",
			"data-folio-piste",
			"data-folio-filtres",
			"data-folio-famille"
		],
		charger: () => import("./folio-s45yOcOA.js"),
		armer: (e, t) => e.initFolio(t),
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/folio.ts",
		resume: "Une collection de tirages en bande, en grille ou en album, avec recherche, filtres et index de vignettes.",
		exemple: "folio.html",
		parametres: () => import("./folio-CAvBhCuk.js")
	}),
	A({
		id: "rail",
		usages: ["collection"],
		nom: "Rail",
		categorie: "interface",
		selecteur: "[data-rail]",
		attributs: [
			"data-rail",
			"data-rail-piste",
			"data-rail-barre",
			"data-rail-precedent",
			"data-rail-suivant",
			"data-rail-seuil",
			"data-rail-aimant",
			"data-rail-sansfin",
			"data-rail-vitesse"
		],
		charger: () => import("./rail-DxZDDSFB.js"),
		armer: (e, t) => e.initRail(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/rail.ts",
		resume: "Un rail de cartes au glisser, avec inertie, aimantation, flèches et barre de progression.",
		exemple: "boutique.html",
		parametres: () => import("./rail-BFxC7V-t.js")
	}),
	A({
		id: "trace",
		usages: ["revelation"],
		nom: "Dessin technique",
		categorie: "dessin",
		selecteur: "[data-trace]",
		attributs: [
			"data-trace",
			"data-trace-role",
			"data-trace-ordre",
			"data-trace-ignore",
			"data-trace-quand",
			"data-trace-duree",
			"data-trace-delai",
			"data-trace-cascade",
			"data-trace-rejoue",
			"data-trace-cote",
			"data-trace-cote-libelle",
			"data-trace-cote-decalage",
			"data-trace-cote-taille",
			"data-trace-cote-fleche"
		],
		charger: () => import("./trace-B4tEqMxC.js"),
		armer: (e, t) => e.initTrace(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "stable",
		module: "src/presse/trace.ts",
		resume: "Un dessin technique qui se trace : construction, formes, cotes, hachures.",
		exemple: "boutique.html",
		parametres: () => import("./trace-BHahsxl7.js")
	}),
	A({
		id: "douceur",
		usages: ["commande", "revelation"],
		nom: "Douceur",
		categorie: "interface",
		selecteur: "[data-douceur], [data-douceur-appui], [data-douceur-entree], [data-douceur-cascade], [data-douceur-revele], [data-douceur-survol], [data-douceur-maintien], [data-douceur-onglets], [data-douceur-flou]",
		attributs: [
			"data-douceur",
			"data-douceur-appui",
			"data-douceur-entree",
			"data-douceur-cascade",
			"data-douceur-revele",
			"data-douceur-survol",
			"data-douceur-maintien",
			"data-douceur-onglets",
			"data-douceur-flou",
			"data-douceur-duree",
			"data-douceur-courbe",
			"data-douceur-courbe-sortie",
			"data-douceur-pas",
			"data-douceur-defaut",
			"data-douceur-actif",
			"data-douceur-monte",
			"data-douceur-fini",
			"data-douceur-cede",
			"data-douceur-clavier",
			"data-douceur-reduit",
			"data-douceur-maintien-etat",
			"data-douceur-copie",
			"data-douceur-flou-etat",
			"data-douceur-sans"
		],
		charger: () => import("./douceur-CTm1yS0s.js"),
		armer: (e, t) => e.initDouceur(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "essai",
		module: "src/presse/douceur.ts",
		resume: "Micro-interactions légères et optionnelles : appui, entrée, survol, cascade, révélation, onglets, flou, maintien.",
		exemple: "vitrine-maison.html",
		parametres: () => import("./douceur-DCcHFbRA.js")
	}),
	A({
		id: "verre",
		usages: ["matiere", "commande"],
		moteurOptionnel: "WebGL2",
		nom: "Verre",
		categorie: "interface",
		selecteur: "[data-verre], [data-verre-groupe]",
		attributs: /* @__PURE__ */ "data-verre.data-verre-groupe.data-verre-moteur.data-verre-vivant.data-verre-voile.data-verre-refraction.data-verre-flou.data-verre-biseau.data-verre-ressort.data-verre-teinte.data-verre-etat.data-verre-mat.data-verre-appui.data-verre-arme.data-verre-indice.data-verre-epaisseur.data-verre-profil.data-verre-lumiere.data-verre-encre.data-verre-fusion.data-verre-optique.data-verre-encre-etat.data-verre-fondu.data-verre-lueur.data-verre-union.data-verre-gpu-actif".split("."),
		charger: () => import("./verre-tbmjTo4p.js"),
		armer: (e, t) => e.initVerre(t),
		manuel: !0,
		rendu: "DOM",
		gpu: "aucun",
		statut: "essai",
		module: "src/presse/verre.ts",
		resume: "Verre qui réfracte le fond, ressort à l'appui ; en option, Liquid Glass UI (WebGL2) ou l'optique physique de liquid-glass-web.",
		exemple: "verre-optique.html",
		parametres: () => import("./verre-D1yC8Bik.js")
	})
], M = [
	{
		id: "sites",
		nom: "Vitrine & Démos",
		resume: "Boutiques, expériences et diaporamas"
	},
	{
		id: "catalogue",
		nom: "Catalogue",
		resume: "Choisir un effet par intention et par moteur"
	},
	{
		id: "studio",
		nom: "Studio",
		resume: "Créer un site, une boutique, un diaporama ou une direction artistique"
	},
	{
		id: "laboratoire",
		nom: "Laboratoire & Guide",
		resume: "Guide Presse, simulations et bancs techniques"
	}
], N = [
	{
		href: "index.html",
		name: "WebGPU-demo-UBS",
		text: "La presse WebGPU : le guide et la démo",
		groupe: "laboratoire",
		mots: [
			"pli",
			"accueil",
			"guide"
		]
	},
	{
		href: "sampler.html",
		name: "Sampler",
		text: "Un effet à la fois, par catégories",
		groupe: "laboratoire",
		court: "Banc PLI",
		mots: ["pli"]
	},
	{
		href: "sampler-presse.html",
		name: "Catalogue Presse",
		text: "Les effets du registre : filtres par catégorie, rendu et statut, recherche, lien vers le Studio",
		groupe: "catalogue",
		mots: ["sampler", "registre"]
	},
	{
		href: "studio-effet.html",
		name: "Studio · effet",
		text: "Régler un effet en direct : inspecteur généré, courbes, attributs, HTML, JSON, lien de partage",
		groupe: "studio",
		court: "Studio d'effet",
		mots: ["inspecteur", "réglages"]
	},
	{
		href: "bac-a-sable.html",
		name: "Bac à sable",
		text: "Essayer Presse en 30 secondes : HTML modifiable à gauche, aperçu WebGPU en direct à droite",
		groupe: "studio",
		mots: [
			"playground",
			"essai",
			"code",
			"html"
		]
	},
	{
		href: "liquide.html",
		name: "Liquide",
		text: "Glisser, mélanger, filtrer : des photos en verre qui fusionne",
		groupe: "catalogue"
	},
	{
		href: "grille.html",
		name: "Grille infinie",
		text: "Un mur sans fin ; chaque photo ouvre sa page, l'image vole",
		groupe: "catalogue"
	},
	{
		href: "galerie.html",
		name: "Galerie",
		text: "Dix arrangements 3D : tonneau, cartes, film, ruban, fond dégradé…",
		groupe: "catalogue"
	},
	{
		href: "orbite.html",
		name: "Orbite",
		text: "Un lanceur : quatre applications en anneau, des particules, la mise au point",
		groupe: "catalogue"
	},
	{
		href: "matieres.html",
		name: "Matières",
		text: "Paillettes qu'on brosse, lettres en eau, éclair et feu, diagramme de phase",
		groupe: "catalogue"
	},
	{
		href: "tissu.html",
		name: "Tissu",
		text: "Le HTML de la page imprimé sur une étoffe simulée en WebGPU : on la tire, on la décroche",
		groupe: "laboratoire",
		mots: ["html-in-canvas", "étoffe"]
	},
	{
		href: "lave.html",
		name: "Lave",
		text: "Une liste de tâches qu'on range au glisser ; jetée dans la lave, la tâche brûle dans un feu simulé",
		groupe: "laboratoire",
		mots: ["feu"]
	},
	{
		href: "parallaxe.html",
		name: "Les Forges",
		text: "Traversée en parallaxe d’un port dessiné à l’encre",
		groupe: "sites",
		mots: ["parallaxe"]
	},
	{
		href: "defilement.html",
		name: "Défilement",
		text: "Roue de projets, mots qui roulent, liste qui s'ouvre, images au bruit, bento",
		groupe: "catalogue",
		mots: ["scroll"]
	},
	{
		href: "fluide.html",
		name: "Fluide",
		text: "Un fluide SPH qu'on remue : champ de particules, bassin, marbrure d'encres",
		groupe: "laboratoire",
		mots: ["sph"]
	},
	{
		href: "atelier.html",
		name: "Atelier",
		text: "Un objet 3D en ASCII, tramé, à l'encre, en verre, en particules, en liquide",
		groupe: "catalogue",
		mots: ["ascii", "3d"]
	},
	{
		href: "presse.html",
		name: "Presse",
		text: "Le framework : un Webflow WebGPU, en attributs HTML",
		groupe: "laboratoire",
		mots: ["documentation", "attributs"]
	},
	{
		href: "createur.html",
		name: "Créateur",
		text: "Composer un site Presse par blocs, aperçu WebGPU en direct, export",
		groupe: "studio",
		court: "Site",
		mots: ["éditeur", "site"]
	},
	{
		href: "courbes.html",
		name: "Courbes",
		text: "Éditeur de courbe : poignées, ressort, marches, comparaison de quatre courbes",
		groupe: "studio",
		mots: [
			"ease",
			"bezier",
			"ressort"
		]
	},
	{
		href: "variations.html",
		name: "Variations",
		text: "Des directions artistiques tirées en quelques secondes sur la même page : jetons, verrous, instantanés, export",
		groupe: "studio",
		mots: [
			"système",
			"thème",
			"jetons"
		]
	},
	{
		href: "kerguehennec.html",
		name: "Kerguéhennec, 1910",
		text: "Théâtre de papier, menu de cinq tableaux",
		groupe: "sites"
	},
	{
		href: "kerguehennec-styles.html",
		name: "Huit regards",
		text: "Le domaine en 3D, rendu de huit façons",
		groupe: "sites",
		mots: ["kerguéhennec"]
	},
	{
		href: "conference.html",
		name: "Conférence",
		text: "Un diaporama Presse : la 3D et l'IA, au clavier (F plein écran, P présentateur)",
		groupe: "sites",
		mots: ["diaporama"]
	},
	{
		href: "diapo-demos.html",
		name: "Diaporama · démos",
		text: "Transitions à deux images, Magic Move, mot à mot, chiffres, laser et loupe",
		groupe: "sites"
	},
	{
		href: "bris-de-verre.html",
		name: "Bris de verre",
		text: "Diaporama · verre brisé, trempé, feuilleté et rebond",
		groupe: "sites"
	},
	{
		href: "goo.html",
		name: "Goo",
		text: "Des pièces d'interface qui fusionnent comme une pâte : menu en gouttes, onglets, goutte suiveuse",
		groupe: "catalogue"
	},
	{
		href: "metal.html",
		name: "Métal",
		text: "Boutons, lettres et badges en chrome liquide, cinq métaux, reflet sur le voisin",
		groupe: "catalogue",
		mots: ["chrome"]
	},
	{
		href: "texture.html",
		name: "Textures",
		text: "Huit surfaces procédurales WebGPU sans image, lumière partagée et export PNG",
		groupe: "catalogue",
		mots: [
			"papier",
			"béton",
			"marbre",
			"bois",
			"lin",
			"cuir",
			"carbone"
		]
	},
	{
		href: "verre-optique.html",
		name: "Verre optique",
		text: "Le verre en optique physique : trois moteurs comparés, deux verres qui fusionnent, une encre qui suit le fond",
		groupe: "laboratoire",
		mots: ["liquid glass", "réfraction"]
	},
	{
		href: "voix.html",
		name: "La voix",
		text: "Une lueur qui monte avec la voix sous un champ de saisie, puis balaie pendant la réponse",
		groupe: "catalogue",
		mots: ["micro"]
	},
	{
		href: "folio.html",
		name: "Folio",
		text: "Tirages en bande, en grille et en album, recherche et filtres de collection",
		groupe: "catalogue"
	},
	{
		href: "ruban.html",
		name: "Ruban",
		text: "Une bande d'images qui se vrille, se comprime, se bombe ; une lentille qui passe ; une roue de vignettes",
		groupe: "catalogue"
	},
	{
		href: "typo.html",
		name: "Typographie",
		text: "Six entrées de texte : étirement, sphère, encre, tracé, éclats, fragments",
		groupe: "catalogue"
	},
	{
		href: "cinetique.html",
		name: "Cinétique",
		text: "Texte animé en DOM : 18 entrées par ligne, mot ou lettre, et huit composants (roule, marque, défilé, reflet, cercle, coupe, brouille, frappe)",
		groupe: "catalogue"
	},
	{
		href: "rouleau.html",
		name: "Rouleau",
		text: "Menu roulant : les titres défilent, l'image ondule derrière comme une étoffe",
		groupe: "catalogue"
	},
	{
		href: "couloir.html",
		name: "Couloir",
		text: "Un mur d'images vu en fuite : il défile au pointeur, frange de couleur à la vitesse, réglable en direct",
		groupe: "catalogue"
	},
	{
		href: "espace.html",
		name: "Espace",
		text: "Des peintures dans un volume sans fin : flâner, regarder une œuvre de près, remonter les années à la molette",
		groupe: "catalogue",
		mots: [
			"infini",
			"canvas",
			"années",
			"frise",
			"musée"
		]
	},
	{
		href: "cimaise.html",
		name: "Cimaise",
		text: "Quatre galeries d'exposition : vignettes, peinture qui passe d'un bord à l'autre, description à côté",
		groupe: "catalogue",
		mots: [
			"galerie",
			"exposition",
			"musée",
			"vignettes"
		]
	},
	{
		href: "logos.html",
		name: "Logos",
		text: "Une matière animée pour un logo : métal liquide, fumée, chaleur, eau, verre, trames ; PNG, séquence, WebM",
		groupe: "studio"
	},
	{
		href: "boutique.html",
		name: "Boutique",
		text: "Éclaircie, boutique de vêtements d'essai : déchirure, forme-masque, autocollant, rails, panier",
		groupe: "sites",
		mots: ["éclaircie", "panier"]
	},
	{
		href: "vitrine.html",
		name: "Vitrine",
		text: "Éditeur de boutique par sections : 50 variantes réglables, quatre préréglages, aperçu bureau et téléphone, export",
		groupe: "studio",
		court: "Boutique",
		mots: ["éditeur", "boutique"]
	},
	{
		href: "vitrine-maison.html",
		name: "Boutiques · Maison",
		text: "Luxe sobre : hero vidéo, bouton Menu, huit univers, grille compacte détourée",
		groupe: "sites"
	},
	{
		href: "vitrine-district.html",
		name: "Boutiques · District",
		text: "Mode contemporaine : mega-menus, diaporama, badges, stock, achat rapide, avis",
		groupe: "sites"
	},
	{
		href: "vitrine-tribus.html",
		name: "Boutiques · Tribus",
		text: "Artisanal : deux visuels, acheter par tissu, histoire, lookbook, lettre −10 %",
		groupe: "sites"
	},
	{
		href: "diapo-createur.html",
		name: "Créateur de diaporama",
		text: "Ordre des diapos, transitions, apparitions, textes et notes, avec l'aperçu WebGPU",
		groupe: "studio",
		court: "Diaporama",
		mots: [
			"éditeur",
			"powerpoint",
			"pptx"
		]
	},
	{
		href: "legacy/index.html",
		name: "WebGPU-demo-UBS v0",
		text: "La toute première version, générée par Grok",
		groupe: "laboratoire",
		court: "PLI v0 (archive)"
	},
	{
		href: "experiences.html",
		name: "Toutes les expériences",
		text: "Boutiques, récits et démonstrations WebGPU",
		groupe: "sites"
	}
], P = [
	"createur.html",
	"vitrine.html",
	"diapo-createur.html"
], F = {
	texte: "Texte",
	image: "Image",
	matiere: "Matière",
	interface: "Interface",
	transition: "Transition",
	forme: "Forme",
	dessin: "Dessin",
	page: "Page"
}, re = [
	"texte",
	"image",
	"matiere",
	"transition",
	"forme",
	"dessin",
	"page",
	"interface"
], I = (e) => ({
	id: `page:${e.href}`,
	nom: e.court ?? e.name,
	texte: e.text,
	href: e.href,
	groupe: e.groupe,
	page: e.href,
	mots: [
		e.name,
		...e.mots ?? [],
		e.href.replace(/\.html$/, "")
	]
});
function ie(e) {
	let t = te(e), n = e.accesStudio === "réglages" ? t?.href : void 0, r = (e.accesStudio === "démo" ? t?.href : e.exemple) ?? t?.href ?? "sampler-presse.html";
	return {
		id: `effet:${e.id}`,
		nom: e.nom,
		texte: e.resume,
		href: r,
		groupe: "catalogue",
		page: r.split("?")[0],
		studio: n,
		effet: e.id,
		mots: [
			e.id,
			F[e.categorie],
			...ne(e),
			...e.attributs.slice(0, 3)
		]
	};
}
var ae = /* @__PURE__ */ new Set([
	"vitrine-maison.html",
	"vitrine-district.html",
	"vitrine-tribus.html",
	"boutique.html"
]), oe = /* @__PURE__ */ new Set([
	"conference.html",
	"diapo-demos.html",
	"bris-de-verre.html"
]), L = /* @__PURE__ */ new Set([
	"fluide.html",
	"tissu.html",
	"lave.html"
]), R = /* @__PURE__ */ new Set(["matieres.html", "atelier.html"]);
function se(e = N, t = j) {
	return M.map((n) => {
		let r = e.filter((e) => e.groupe === n.id), i = [];
		if (n.id === "studio") {
			let e = P.flatMap((e) => r.filter((t) => t.href === e)).map(I);
			i.push({
				id: "studio",
				nom: "Projets",
				entrees: e
			}), i.push({
				id: "direction",
				nom: "Direction artistique",
				entrees: r.filter((e) => !P.includes(e.href)).map(I)
			});
		} else if (n.id === "catalogue") {
			let e = r.filter((e) => e.href === "sampler-presse.html").map(I);
			e.length && i.push({
				id: "catalogue",
				nom: "Explorer",
				entrees: e
			});
			let a = /* @__PURE__ */ new Set();
			for (let e of re) {
				let n = t.filter((t) => t.categorie === e).map(ie);
				if (n.length) {
					for (let e of n) a.add(e.page);
					i.push({
						id: `categorie:${e}`,
						nom: F[e],
						entrees: n
					});
				}
			}
			let o = r.filter((e) => !a.has(e.href) && e.href !== "sampler-presse.html"), s = o.filter((e) => !R.has(e.href)).map(I), c = o.filter((e) => R.has(e.href)).map(I);
			s.length && i.push({
				id: `${n.id}:galeries`,
				nom: "Galeries et parcours",
				entrees: s
			}), c.length && i.push({
				id: `${n.id}:matieres`,
				nom: "Matières et 3D",
				entrees: c
			});
		} else if (n.id === "sites") {
			let e = r.filter((e) => e.href === "experiences.html").map(I);
			e.length && i.push({
				id: "vitrine",
				nom: "Explorer",
				entrees: e
			});
			let t = r.filter((e) => e.href !== "experiences.html"), n = t.filter((e) => ae.has(e.href)).map(I), a = t.filter((e) => oe.has(e.href)).map(I), o = t.filter((e) => !ae.has(e.href) && !oe.has(e.href)).map(I);
			n.length && i.push({
				id: "sites:boutiques",
				nom: "Boutiques",
				entrees: n
			}), o.length && i.push({
				id: "sites:recits",
				nom: "Récits et 3D",
				entrees: o
			}), a.length && i.push({
				id: "sites:diaporamas",
				nom: "Diaporamas",
				entrees: a
			});
		} else if (n.id === "laboratoire") {
			let e = r.filter((e) => L.has(e.href)).map(I), t = r.filter((e) => !L.has(e.href)).map(I);
			e.length && i.push({
				id: "labo:simulations",
				nom: "Simulations GPU",
				entrees: e
			}), t.length && i.push({
				id: "labo:guides",
				nom: "Guides et bancs",
				entrees: t
			});
		} else i.push({
			id: n.id,
			nom: n.nom,
			entrees: r.map(I)
		});
		return {
			id: n.id,
			nom: n.nom,
			resume: n.resume,
			sections: i
		};
	});
}
function ce(e = N, t = j) {
	let n = /* @__PURE__ */ new Set(), r = [];
	for (let i of [...e.map(I), ...t.map(ie)]) n.has(i.id) || (n.add(i.id), r.push(i));
	return r;
}
function le(e, t, n = N) {
	let r = n.filter((e) => !e.href.startsWith("legacy/") && e.href !== "experiences.html"), i = r.findIndex((t) => t.href === e);
	return r[((i < 0 ? t > 0 ? -1 : 0 : i) + t + r.length) % r.length];
}
// src/studio/raccourcis.ts
var z = "palette de commandes (src/nav/declencheur.ts)", ue = [{
	touches: "Mod+K",
	par: z
}, {
	touches: "Mod+Maj+K",
	par: "réglages Presse (knobs.ts)"
}], de = {
	echap: "escape",
	échap: "escape",
	entree: "enter",
	entrée: "enter",
	espace: " ",
	haut: "arrowup",
	bas: "arrowdown",
	gauche: "arrowleft",
	droite: "arrowright",
	suppr: "delete",
	retour: "backspace",
	tab: "tab"
}, fe = {
	escape: "Échap",
	enter: "Entrée",
	" ": "Espace",
	arrowup: "↑",
	arrowdown: "↓",
	arrowleft: "←",
	arrowright: "→",
	delete: "Suppr",
	backspace: "Retour",
	tab: "Tab"
}, B = /* @__PURE__ */ new Set([
	"?",
	"!",
	":",
	"/",
	"+",
	"*",
	"%",
	"\"",
	"_",
	"<",
	">",
	"|",
	"{",
	"}",
	"~",
	"#",
	"@",
	"&"
]);
function V(e) {
	let t = e.split("+").map((e) => e.trim());
	e.endsWith("++") && t.splice(t.length - 2, 2, "+");
	let n = {
		mod: !1,
		ctrl: !1,
		alt: !1,
		maj: !1,
		touche: ""
	};
	return t.forEach((r, i) => {
		let a = r.toLowerCase();
		if (i < t.length - 1) {
			if (a === "mod") n.mod = !0;
			else if (a === "ctrl") n.ctrl = !0;
			else if (a === "alt" || a === "option") n.alt = !0;
			else if (a === "maj" || a === "shift") n.maj = !0;
			else throw Error(`raccourci « ${e} » : modificateur inconnu « ${r} »`);
		} else {
			if (!r) throw Error(`raccourci « ${e} » : touche manquante`);
			n.touche = de[a] ?? a;
		}
	}), B.has(n.touche) && (n.maj = !1), n;
}
function H(e, t) {
	let n = e.ctrl || !t && e.mod;
	return [
		t && e.mod && "meta",
		n && "ctrl",
		e.alt && "alt",
		e.maj && "maj",
		e.touche
	].filter(Boolean).join("+");
}
function pe(e) {
	let t = (e.key.length, e.key.toLowerCase());
	t === "spacebar" && (t = " "), t === "esc" && (t = "escape");
	let n = !!e.shiftKey && !B.has(t);
	return [
		e.metaKey && "meta",
		e.ctrlKey && "ctrl",
		e.altKey && "alt",
		n && "maj",
		t
	].filter(Boolean).join("+");
}
function U(e, t) {
	let n = V(e), r = [];
	return n.mod && r.push(t ? "⌘" : "Ctrl"), n.ctrl && r.push(t ? "⌃" : "Ctrl"), n.alt && r.push(t ? "⌥" : "Alt"), n.maj && r.push(t ? "⇧" : "Maj"), r.push(fe[n.touche] ?? (n.touche.length === 1 ? n.touche.toUpperCase() : n.touche)), r;
}
function me(e) {
	let t = e;
	if (!t || typeof t != "object") return !1;
	if (t.isContentEditable) return !0;
	let n = (t.tagName ?? "").toUpperCase();
	return n === "TEXTAREA" || n === "SELECT" || n === "INPUT" && ![
		"checkbox",
		"radio",
		"button",
		"submit",
		"reset",
		"range",
		"color"
	].includes((t.type ?? "text").toLowerCase());
}
function he(e) {
	let t = e, n = (t?.tagName ?? "").toUpperCase();
	return n === "BUTTON" || n === "A" || n === "SUMMARY" || n === "INPUT" && [
		"checkbox",
		"radio",
		"range",
		"color",
		"button",
		"submit"
	].includes((t?.type ?? "").toLowerCase());
}
var ge = /* @__PURE__ */ new Set([
	"enter",
	" ",
	"arrowup",
	"arrowdown",
	"arrowleft",
	"arrowright",
	"home",
	"end",
	"pageup",
	"pagedown"
]);
function _e(e = {}) {
	let t = e.mac ?? (typeof navigator < "u" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), n = [], r = ue.map((e) => ({
		...e,
		cle: H(V(e.touches), t)
	})), i = (e) => typeof e.actif == "function" ? e.actif() : e.actif !== !1, a = {
		mac: t,
		ajouter(i) {
			if (n.some((e) => e.id === i.id)) throw Error(`raccourci « ${i.id} » : identifiant déjà pris`);
			let a = H(V(i.touches), t), o = r.find((e) => e.cle === a);
			if (o && o.par !== e.proprietaire) throw Error(`raccourci « ${i.id} » (${i.touches}) : combinaison réservée à ${o.par}`);
			let s = n.find((e) => e.cle === a && (e.portee ?? "") === (i.portee ?? ""));
			if (s) throw Error(`raccourci « ${i.id} » (${i.touches}) : déjà tenu par « ${s.id} »`);
			n.push({
				...i,
				cle: a
			});
		},
		retirer(e) {
			let t = n.findIndex((t) => t.id === e);
			t >= 0 && n.splice(t, 1);
		},
		lister: () => n,
		trouver(e) {
			if (e.isComposing) return null;
			let t = pe(e), r = me(e.target), a = e.key.toLowerCase(), o = n.filter((e) => e.cle === t && i(e)).sort((e, t) => Number(!!t.portee) - Number(!!e.portee));
			for (let t of o) if ((!r || t.dansChamp) && (r || !ge.has(a) || !he(e.target) || e.ctrlKey || e.metaKey || e.altKey)) return t;
			return null;
		},
		traiter(e) {
			if (e.defaultPrevented) return !1;
			let t = a.trouver(e);
			return t ? (e.preventDefault?.(), t.action(e), !0) : !1;
		},
		touchesDe(e) {
			let r = n.find((t) => t.id === e);
			return r ? U(r.touches, t) : [];
		},
		ecouter(e) {
			let t = (e) => void a.traiter(e);
			return e.addEventListener("keydown", t), () => e.removeEventListener("keydown", t);
		}
	};
	return a;
}
// src/registre/stockage.ts
var ve = "presse:", W = /^[a-z][a-z0-9-]*$/;
function G(e) {
	if (!W.test(e.domaine) || !W.test(e.nom)) throw Error(`stockage : domaine « ${e.domaine} » ou nom « ${e.nom} » mal formé (a-z, 0-9, -)`);
	let t = e.version ?? 1;
	if (!Number.isInteger(t) || t < 1) throw Error(`stockage : version ${t} (entier ≥ 1)`);
	return {
		domaine: e.domaine,
		nom: e.nom,
		version: t,
		portee: e.portee ?? "local",
		anciennes: e.anciennes ?? [],
		conversion: e.conversion,
		texte: `${ve}${e.domaine}.${e.nom}@${t}`
	};
}
function ye(e) {
	return (t) => {
		let n = Number.parseFloat(t);
		return Number.isFinite(n) && n > 0 ? JSON.stringify({
			v: 1,
			tailles: { [e]: Math.round(n) }
		}) : null;
	};
}
var K = {
	navRecents: G({
		domaine: "nav",
		nom: "recents"
	}),
	navTheme: G({
		domaine: "nav",
		nom: "theme"
	}),
	coqueStudioEffet: G({
		domaine: "coque",
		nom: "studio-effet"
	}),
	coqueDiapoCreateur: G({
		domaine: "coque",
		nom: "diapo-createur",
		anciennes: ["presse:diapo-createur.largeur@1", "presse-diapo-createur:largeur"],
		conversion: ye("diapos")
	}),
	coqueVitrine: G({
		domaine: "coque",
		nom: "vitrine"
	}),
	coqueCreateur: G({
		domaine: "coque",
		nom: "createur"
	}),
	douceurNiveau: G({
		domaine: "douceur",
		nom: "niveau"
	}),
	couloirAttributs: G({
		domaine: "couloir",
		nom: "attributs",
		anciennes: ["couloir:attributs"]
	}),
	logosInstantanes: G({
		domaine: "logos",
		nom: "instantanes",
		anciennes: ["logos:instantanes"]
	}),
	diapoNotes: G({
		domaine: "diapo-createur",
		nom: "notes",
		anciennes: ["presse-diapo-createur:notes"]
	}),
	diapoBande: G({
		domaine: "diapo-createur",
		nom: "bande",
		anciennes: ["presse-diapo-createur:bande"]
	}),
	diapoExport: G({
		domaine: "diapo-createur",
		nom: "export",
		anciennes: ["presse-diapo-createur:export"]
	}),
	orbiteCourant: G({
		domaine: "orbite",
		nom: "courant",
		anciennes: ["presse:orbite:courant"]
	}),
	orbiteReglages: G({
		domaine: "orbite",
		nom: "reglages",
		anciennes: ["presse:orbite:reglages"]
	})
};
function q(e) {
	try {
		return (e === "session" ? globalThis.sessionStorage : globalThis.localStorage) ?? null;
	} catch {
		return null;
	}
}
var J = {
	lire(e, t) {
		if (!e) return null;
		try {
			return e.getItem(t);
		} catch {
			return null;
		}
	},
	ecrire(e, t, n) {
		if (!e) return !1;
		try {
			return e.setItem(t, n), !0;
		} catch {
			return !1;
		}
	},
	retirer(e, t) {
		if (e) try {
			e.removeItem(t);
		} catch {}
	}
};
function be(e, t = q(e.portee)) {
	if (!t || !e.anciennes.length || J.lire(t, e.texte) !== null) return null;
	for (let n of e.anciennes) {
		let r = J.lire(t, n);
		if (r === null) continue;
		let i = e.conversion ? e.conversion(r, n) : r;
		if (i === null) return J.retirer(t, n), {
			cle: e.texte,
			depuis: n,
			resultat: "abandonnee"
		};
		if (!J.ecrire(t, e.texte, i) || J.lire(t, e.texte) !== i) return {
			cle: e.texte,
			depuis: n,
			resultat: "echec"
		};
		for (let n of e.anciennes) J.retirer(t, n);
		return {
			cle: e.texte,
			depuis: n,
			resultat: "recopiee"
		};
	}
	return null;
}
function Y(e, t = q(e.portee)) {
	be(e, t);
	let n = J.lire(t, e.texte);
	if (n === null) for (let n of e.anciennes) {
		let r = J.lire(t, n);
		if (r !== null) return e.conversion ? e.conversion(r, n) : r;
	}
	return n;
}
function X(e, t, n = q(e.portee)) {
	return J.ecrire(n, e.texte, t);
}
function xe(e, t = q(e.portee)) {
	J.retirer(t, e.texte);
	for (let n of e.anciennes) J.retirer(t, n);
}
function Se(e, t, n, r) {
	let i = Y(e, r === void 0 ? q(e.portee) : r);
	if (i === null) return t;
	try {
		let e = JSON.parse(i);
		return n && !n(e) ? t : e;
	} catch {
		return t;
	}
}
function Ce(e, t, n) {
	let r;
	try {
		r = JSON.stringify(t);
	} catch {
		return !1;
	}
	return X(e, r, n === void 0 ? q(e.portee) : n);
}
// src/nav/theme.ts
var Z;
function Q() {
	if (Z !== void 0) return Z;
	let e = Y(K.navTheme);
	return e === "clair" || e === "sombre" ? e : null;
}
function $() {
	try {
		return matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair";
	} catch {
		return "clair";
	}
}
var we = () => Q() ?? $();
function Te(e = Q()) {
	let t = document.documentElement;
	e ? t.dataset.presseTheme = e : delete t.dataset.presseTheme;
}
function Ee() {
	let e = we() === "sombre" ? "clair" : "sombre", t = e === $() ? null : e;
	return t === null && xe(K.navTheme), Z = t === null || X(K.navTheme, t) ? void 0 : t, Te(t), e;
}
export { x as C, m as D, b as E, p as O, te as S, v as T, N as _, K as a, le as b, Y as c, z as d, U as f, F as g, M as h, we as i, Se as l, V as m, Ee as n, X as o, _e as p, Q as r, Ce as s, Te as t, xe as u, se as v, E as w, j as x, ce as y };
