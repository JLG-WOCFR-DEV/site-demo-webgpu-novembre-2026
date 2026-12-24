/**
 * Changer la photo d'un <img>. La construction (presse/build/images.ts) l'a peut-être entourée d'un <picture> : ses
 * <source> gagnent toujours sur `src`, et le moteur lit `data-gl-tex`. Changer `src` seul ne montrait rien.
 */
export function changerSource(img: HTMLElement, url: string) {
  const cadre = img.parentElement;
  if (cadre?.tagName === "PICTURE") for (const s of cadre.querySelectorAll("source")) s.remove();
  for (const a of ["srcset", "sizes", "data-gl-tex", "data-gl-mips", "data-palette"]) img.removeAttribute(a);
  img.style.removeProperty("background-color");
  img.setAttribute("src", url);
}
