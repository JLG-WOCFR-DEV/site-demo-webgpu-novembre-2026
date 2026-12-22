import { getDevice } from "../components/device.ts";

/** Loupe locale : échantillonne les pixels de la photographie originale et libère la texture à la fermeture. */
const shader = `
struct Reglages { centre: vec2f, champ: vec2f };
@group(0) @binding(0) var photo: texture_2d<f32>;
@group(0) @binding(1) var filtre: sampler;
@group(0) @binding(2) var<uniform> r: Reglages;
@vertex fn sommet(@builtin(vertex_index) n: u32) -> @builtin(position) vec4f {
  let x = f32((n << 1u) & 2u);
  let y = f32(n & 2u);
  return vec4f(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn couleur(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = r.centre + (position.xy / 256.0 - vec2f(.5)) * r.champ;
  return textureSample(photo, filtre, uv);
}`;

export async function monterLoupe(hote: HTMLElement, image: HTMLImageElement, signal: AbortSignal) {
  if (!navigator.gpu) return;
  await image.decode();
  const appareil = await getDevice();
  if (signal.aborted || !hote.isConnected) return;
  const source = new Image();
  source.crossOrigin = "anonymous";
  source.src = image.currentSrc || image.src;
  await source.decode();
  if (signal.aborted) return;
  const canevas = document.createElement("canvas");
  canevas.width = canevas.height = 256;
  canevas.className = "vm-loupe";
  canevas.setAttribute("aria-hidden", "true");
  const ctx = canevas.getContext("webgpu");
  if (!ctx) return;
  const format = navigator.gpu.getPreferredCanvasFormat();
  const texture = appareil.createTexture({
    size: [source.naturalWidth,source.naturalHeight], format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const uniformes = appareil.createBuffer({ size:16, usage:GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const liberer = () => { canevas.remove(); ctx.unconfigure(); texture.destroy(); uniformes.destroy(); };
  signal.addEventListener("abort",liberer,{once:true});
  try {
    appareil.queue.copyExternalImageToTexture({source},{texture},[source.naturalWidth,source.naturalHeight]);
    const module = appareil.createShaderModule({code:shader});
    const pipeline = await appareil.createRenderPipelineAsync({
      layout:"auto", vertex:{module,entryPoint:"sommet"}, fragment:{module,entryPoint:"couleur",targets:[{format}]},
    });
    if (signal.aborted) return;
    ctx.configure({device:appareil,format,alphaMode:"opaque"});
    const groupe = appareil.createBindGroup({layout:pipeline.getBindGroupLayout(0), entries:[
      {binding:0,resource:texture.createView()}, {binding:1,resource:appareil.createSampler({minFilter:"linear",magFilter:"linear"})},
      {binding:2,resource:{buffer:uniformes}},
    ]});
    function dessiner(x: number,y: number) {
      const r = image.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const boite = hote.getBoundingClientRect();
      const diametre = canevas.offsetWidth || 152;
      const px = Math.max(0,Math.min(x-r.left,r.width)), py = Math.max(0,Math.min(y-r.top,r.height));
      canevas.style.left = `${Math.max(0,Math.min(px+r.left-boite.left-diametre/2,boite.width-diametre))}px`;
      canevas.style.top = `${Math.max(0,Math.min(py+r.top-boite.top-diametre/2,boite.height-diametre))}px`;
      appareil.queue.writeBuffer(uniformes,0,new Float32Array([px/r.width,py/r.height,diametre/(2.5*r.width),diametre/(2.5*r.height)]));
      const commande = appareil.createCommandEncoder();
      const etape = commande.beginRenderPass({colorAttachments:[{view:ctx!.getCurrentTexture().createView(),loadOp:"clear",storeOp:"store",clearValue:[0,0,0,1]}]});
      etape.setPipeline(pipeline); etape.setBindGroup(0,groupe); etape.draw(3); etape.end(); appareil.queue.submit([commande.finish()]);
    }
    // Avant de mesurer la photo : sa taille à l'écran en dépend au doigt (marchand.css).
    hote.dataset.vmLoupe = "active";
    signal.addEventListener("abort",() => { delete hote.dataset.vmLoupe; },{once:true});
    hote.append(canevas);
    const r = image.getBoundingClientRect();
    dessiner(r.left+r.width/2,r.top+Math.min(r.height/2,240));
    const suivre = (ev: PointerEvent) => dessiner(ev.clientX,ev.clientY);
    hote.addEventListener("pointermove",suivre,{signal});
    hote.addEventListener("pointerdown",suivre,{signal});
  } catch (erreur) {
    signal.removeEventListener("abort",liberer);
    liberer();
    throw erreur;
  }
}
