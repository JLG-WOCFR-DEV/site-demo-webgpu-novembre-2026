import "./menu-organique.css";

/** Les boutons restent des liens, boutons ou résumés HTML. Le matériau est armé au premier geste. */
export function initMenuOrganique(racine: ParentNode = document) {
  racine.querySelectorAll<HTMLElement>("[data-menu-organique]").forEach((menu) => {
    if (menus.has(menu)) return;
    menus.add(menu);
    const declencheur = menu.querySelector("summary");

    menu.addEventListener("pointerenter", activerMatiere, { once: true });
    menu.addEventListener("pointerdown", activerMatiere, { once: true });

    function activerMatiere() {
      if (armes.has(menu)) return;
      armes.add(menu);
      const verre = menu.querySelector("[data-verre]");
      if (verre) void import("./verre.ts").then((m) => { if (menu.isConnected) m.assurerVerre(); });
      if (menu.matches("[data-goo]") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
    if (menu.dataset.menuOrganique !== "tiroir") return;

    let geste: { id: number; y: number; delta: number } | null = null;
    declencheur.addEventListener("pointerdown", (ev) => {
      if (!ev.isPrimary || ev.button !== 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      declencheur.setPointerCapture(ev.pointerId);
      geste = { id: ev.pointerId, y: ev.clientY, delta: 0 };
    });
    declencheur.addEventListener("pointermove", (ev) => {
      if (!geste || geste.id !== ev.pointerId) return;
      geste.delta = ev.clientY - geste.y;
      menu.style.setProperty("--menu-traction", Math.max(-28, Math.min(28, geste.delta * .3)) + "px");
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
    function relacher() {
      geste = null;
      menu.style.removeProperty("--menu-traction");
    }
  });
}

const menus = new WeakSet<HTMLElement>();
const armes = new WeakSet<HTMLElement>();
const annulerClic = (ev: Event) => ev.preventDefault();
