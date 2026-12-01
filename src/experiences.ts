import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/bodoni-moda/opsz.css";
import "./experiences.css";
import { mountPagesNav } from "./pages-nav.ts";

mountPagesNav();

const bouton = document.querySelector<HTMLButtonElement>("#ex-essai-verre")!;
const video = document.querySelector<HTMLVideoElement>("#ex-video")!;
bouton.addEventListener("click", async () => {
  if (bouton.hasAttribute("data-actif")) {
    if (video.paused) await video.play();
    else video.pause();
    bouton.textContent = video.paused ? "Lire" : "Mettre en pause";
    return;
  }
  bouton.disabled = true;
  try {
    await video.play();
    if (navigator.gpu) {
      const { presse } = await import("./presse/index.ts");
      await presse({ effects: [] });
    }
    bouton.dataset.actif = "";
    bouton.textContent = "Mettre en pause";
  } catch {
    bouton.textContent = "Réessayer la lecture";
  } finally { bouton.disabled = false; }
});
