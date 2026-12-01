import { planMedia } from "./wgsl.ts";

const EVENEMENTS_MEDIA = ["loadeddata", "emptied", "seeked", "play", "pause", "resize"] as const;

export async function creerPlansVideo(device: GPUDevice, cadre: GPUBindGroupLayout, plan: GPUBindGroupLayout, sampler: GPUSampler, format: GPUTextureFormat, blend: GPUBlendState) {
  const layout = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    { binding: 1, visibility: GPUShaderStage.FRAGMENT, externalTexture: {} },
  ] });
  const module = device.createShaderModule({ label: "plan-video", code: planMedia(true) });
  const pipeline = await device.createRenderPipelineAsync({
    label: "plan-video", layout: device.createPipelineLayout({ bindGroupLayouts: [cadre, plan, layout] }),
    vertex: { module, entryPoint: "vs_plane" }, fragment: { module, entryPoint: "fs_plane", targets: [{ format, blend }] },
    primitive: { topology: "triangle-strip" },
  });
  const signales = new WeakMap<HTMLVideoElement, string>();
  const refuses = new WeakMap<HTMLVideoElement, string>();
  return {
    pipeline,
    importer(video: HTMLVideoElement) {
      if (video.controls || [...video.textTracks].some(piste => piste.mode === "showing") || video.readyState < 2 || !video.videoWidth || refuses.get(video) === video.currentSrc) return null;
      try {
        const image = device.importExternalTexture({ source: video });
        return device.createBindGroup({ layout, entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: image }] });
      } catch (e) {
        // Une origine sans CORS ne livre pas ses pixels. Le lecteur HTML continue à montrer le média.
        if (e instanceof DOMException && e.name === "SecurityError") {
          refuses.set(video, video.currentSrc);
        }
        if (signales.get(video) !== video.currentSrc) {
          signales.set(video, video.currentSrc);
          console.warn("[presse] vidéo conservée en HTML", e);
        }
        return null;
      }
    },
  };
}

/** Les images décodées réveillent aussi une page au mouvement réduit, y compris après un seek en pause. */
export function suivreVideo(video: HTMLVideoElement, reveiller: () => void) {
  let rappel = 0;
  let ouverte = true;
  const nouvelleImage = () => {
    if (!ouverte) return;
    const r = video.getBoundingClientRect();
    if (!video.controls && r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) reveiller();
    rappel = video.requestVideoFrameCallback(nouvelleImage);
  };
  if (typeof video.requestVideoFrameCallback === "function") rappel = video.requestVideoFrameCallback(nouvelleImage);
  for (const evenement of EVENEMENTS_MEDIA) video.addEventListener(evenement, reveiller);
  video.textTracks.addEventListener("change", reveiller);
  return () => {
    video.textTracks.removeEventListener("change", reveiller);
    ouverte = false;
    if (rappel) video.cancelVideoFrameCallback(rappel);
    for (const evenement of EVENEMENTS_MEDIA) video.removeEventListener(evenement, reveiller);
    video.removeAttribute("data-gl-video-active");
  };
}
