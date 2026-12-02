/** Le plein écran natif est facultatif dans un artefact ou un navigateur qui le refuse. */
export function bindQuietDesk(
  menu: HTMLDetailsElement,
  enter: HTMLButtonElement,
  exit: HTMLButtonElement,
  spread: HTMLElement,
  layout: (active: boolean) => void,
) {
  const root = document.documentElement;
  let active = false;
  let native = false;
  let previous: HTMLElement | null = null;

  function leave() {
    if (!active) return;
    active = false;
    document.body.classList.remove("cn-quiet-desk");
    exit.hidden = true;
    if (native && document.fullscreenElement === root) {
      void document.exitFullscreen().catch(() => undefined);
    }
    native = false;
    layout(false);
    const target = previous?.isConnected && previous.getClientRects().length ? previous : menu.querySelector("summary");
    if (document.activeElement === document.body || !spread.contains(document.activeElement)) {
      target?.focus({ preventScroll: true });
    }
  }

  function show() {
    if (active) return;
    active = true;
    previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    menu.open = false;
    document.body.classList.add("cn-quiet-desk");
    exit.hidden = false;
    if (!spread.contains(previous)) {
      const field = spread.querySelector<HTMLElement>(".cn-day.is-today > .cn-form input, .cn-day.is-big > .cn-form input");
      (field ?? exit).focus({ preventScroll: true });
    }
    layout(true);
    if (!document.fullscreenElement && document.fullscreenEnabled) {
      void root.requestFullscreen?.().then(() => {
        if (active) native = document.fullscreenElement === root;
        else if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => undefined);
      }).catch(() => undefined);
    }
  }

  enter.addEventListener("click", show);
  exit.addEventListener("click", leave);
  document.addEventListener("fullscreenchange", () => {
    if (native && document.fullscreenElement !== root) leave();
  });
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden])')) return;
    const shortcut = event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === "KeyJ";
    if (!shortcut && !(active && event.key === "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    if (active) leave();
    else show();
  }, { capture: true });
}
