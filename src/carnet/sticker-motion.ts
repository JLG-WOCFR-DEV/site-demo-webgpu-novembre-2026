import { EASE } from "../presse/tokens.ts";
import { tokens } from "./tokens.generated.ts";

function motionFace(sticker: HTMLElement | null | undefined) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  return sticker?.querySelector<HTMLElement>(".cn-sticker-face");
}

export function settleSticker(sticker: HTMLElement | null | undefined) {
  const face = motionFace(sticker);
  if (!face) return;
  const mark = face.parentElement!;
  mark.classList.add("is-sticker-settling");
  const easing = CSS.supports("animation-timing-function", EASE.spring) ? EASE.spring : EASE.out;
  const animation = face.animate([
    { transform: "translateY(-6px) scale(1.06)", filter: "drop-shadow(0 5px 5px rgb(0 0 0 / .24))" },
    { transform: "none", filter: "drop-shadow(0 0 0 rgb(0 0 0 / 0))" },
  ], { duration: tokens["dur-sticker-place"], easing });
  const clear = () => mark.classList.remove("is-sticker-settling");
  animation.onfinish = animation.oncancel = clear;
}

export function peelSticker(sticker: HTMLElement | null) {
  const face = motionFace(sticker);
  if (!face) return null;
  for (const animation of face.getAnimations()) animation.cancel();
  return face.animate([
    { opacity: 1, transform: "none", transformOrigin: "0 100%" },
    { opacity: 0, transform: "translateY(-10px) rotate(-14deg) scale(.82)", transformOrigin: "0 100%" },
  ], { duration: tokens["dur-sticker-peel"], easing: EASE.out, fill: "forwards" });
}
