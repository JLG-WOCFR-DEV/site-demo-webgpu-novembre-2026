import "./menu-organique.css";
import { DUR, EASE } from "./tokens.ts";

/** Les boutons restent des liens, boutons ou résumés HTML. Le matériau est armé au premier geste. */
export function initMenuOrganique(racine: ParentNode = document) {
  racine.querySelectorAll<HTMLElement>("[data-menu-organique]").forEach((menu) => {
    if (menus.has(menu)) return;
    menus.add(menu);
    const declencheur = menu.querySelector("summary");

    const dock = menu.matches(".presse-dock, .dock-deployable");
    const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
    if (dock) {
      const deployer = (ev: PointerEvent) => {
        if (ev.pointerType !== "touch" && !mouvementReduit.matches) menu.setAttribute("data-goo-ouvert", "");
      };
      const replier = () => menu.removeAttribute("data-goo-ouvert");
      menu.addEventListener("pointerenter", deployer);
      menu.addEventListener("pointerleave", replier);
      menu.addEventListener("pointercancel", replier);
    }
    menu.addEventListener("pointerenter", activerMatiere, { once: true });
    menu.addEventListener("pointerdown", activerMatiere, { once: true });

    function activerMatiere() {
      if (armes.has(menu)) return;
      armes.add(menu);
      const verre = menu.querySelector("[data-verre]");
      if (verre) void import("./verre.ts").then((m) => { if (menu.isConnected) m.assurerVerre(); });
      if (menu.matches("[data-goo]") && !mouvementReduit.matches) {
        void import("./goo.ts").then((m) => { if (menu.isConnected) m.initGoo(); });
      }
    }

    if (!(menu instanceof HTMLDetailsElement) || !declencheur) return;
    menu.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && menu.open) {
        menu.open = false;
        (declencheur as HTMLElement).focus();
      }
    });
    if (menu.dataset.menuOrganique === "radial") {
      declencheur.addEventListener("click", (ev) => {
        if (ev.detail === 0 || menu.open || mouvementReduit.matches) return;
        requestAnimationFrame(() => {
          if (!menu.isConnected || !menu.open || mouvementReduit.matches) return;
          const pieces = menu.querySelectorAll<HTMLElement>(":scope > ul > li");
          if (pieces.length < 2 || pieces.length > 3) return;
          const origine = declencheur.getBoundingClientRect();
          for (const piece of pieces) {
            const boite = piece.getBoundingClientRect();
            const x = origine.left + origine.width / 2 - boite.left - boite.width / 2;
            const y = origine.top + origine.height / 2 - boite.top - boite.height / 2;
            piece.animate([
              { transform: `translate(${x}px, ${y}px) scale(.65)`, opacity: 0 },
              { transform: "none", opacity: 1 },
            ], { duration: DUR[1], easing: EASE.out });
          }
        });
      });
    }
    if (menu.dataset.menuOrganique !== "tiroir") return;

    let retour: Animation | undefined;
    let geste: { id: number; y: number; delta: number } | null = null;
    declencheur.addEventListener("pointerdown", (ev) => {
      if (!ev.isPrimary || ev.button !== 0) return;
      retour?.cancel();
      declencheur.setPointerCapture(ev.pointerId);
      geste = { id: ev.pointerId, y: ev.clientY, delta: 0 };
    });
    declencheur.addEventListener("pointermove", (ev) => {
      if (!geste || geste.id !== ev.pointerId) return;
      geste.delta = ev.clientY - geste.y;
      if (!mouvementReduit.matches) menu.style.setProperty("--menu-traction", traction(geste.delta) + "px");
    });
    declencheur.addEventListener("pointerup", (ev) => {
      if (!geste || geste.id !== ev.pointerId) return;
      const delta = geste.delta;
      relacher();
      if (Math.abs(delta) < 24) return;
      declencheur.addEventListener("click", annulerClic, { once: true, capture: true });
      setTimeout(() => declencheur.removeEventListener("click", annulerClic, true), 0);
      menu.open = delta > 0;
    });
    declencheur.addEventListener("pointercancel", relacher);
    declencheur.addEventListener("lostpointercapture", relacher);
    function traction(delta: number) {
      return 32 * Math.tanh(delta / 72);
    }
    function relacher() {
      if (geste && geste.delta && !mouvementReduit.matches) {
        retour = declencheur!.animate(
          [{ translate: `0 ${traction(geste.delta)}px` }, { translate: "0 0" }],
          { duration: DUR[2], easing: EASE.spring },
        );
      }
      geste = null;
      menu.style.removeProperty("--menu-traction");
    }
  });
}

const menus = new WeakSet<HTMLElement>();
const armes = new WeakSet<HTMLElement>();
const annulerClic = (ev: Event) => ev.preventDefault();
