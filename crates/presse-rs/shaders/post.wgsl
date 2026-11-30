// Presse — composition finale : la scène (papier + encre), puis la fibre et le grain du papier.
// Formules reprises de l'étape 5 de src/gpu/wgsl.ts (POST), seules passes que Carnet active.

struct Post {
  effects: vec4f, // pli signé, saison, progression du passage, hauteur du geste
  res: vec4f,    // largeur, hauteur (px physiques), dpr, temps (s)
  paper: vec4f,  // couleur du papier (sRGB), 0
  opts: vec4f,   // amplitude du grain (0 coupé), mouvement réduit (0/1), 0, 0
  plight: vec4f, // Carnet, papier éclairé : direction vers la lumière (écran), relief (0 éteint), 0
  lamp: vec4f,   // Carnet : chaleur (−1…1), flaque de lampe (0…1), centre de la flaque (uv)
};

@group(0) @binding(0) var<uniform> u: Post;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;

struct VsOut {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VsOut {
  // Un triangle qui couvre l'écran.
  let p = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
  var out: VsOut;
  out.clip = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  out.uv = vec2f(p.x, 1.0 - p.y);
  return out;
}

fn ign(p: vec2f) -> f32 {
  return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715))));
}

fn vnoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let a = fract(sin(dot(i, vec2f(127.1, 311.7))) * 43758.5453);
  let b = fract(sin(dot(i + vec2f(1.0, 0.0), vec2f(127.1, 311.7))) * 43758.5453);
  let c = fract(sin(dot(i + vec2f(0.0, 1.0), vec2f(127.1, 311.7))) * 43758.5453);
  let d = fract(sin(dot(i + vec2f(1.0, 1.0), vec2f(127.1, 311.7))) * 43758.5453);
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4f {
  let px = in.clip.xy;
  var coord = px;
  var crease = vec4f(in.uv, 1.0, 0.0);
  if (u.effects.x != 0.0) {
    crease = cfx_page_turn(in.uv, u.effects.x, u.effects.w);
    coord = crease.xy * u.res.xy;
  }
  var col = textureSampleLevel(scene, samp, coord / u.res.xy, 0.0).rgb;
  if (u.effects.x != 0.0) {
    col = mix(col, u.paper.rgb, crease.w) * crease.z;
  }
  // Six particules analytiques dans la marge. Aucune allocation entre deux images.
  if(u.effects.y>0. && in.uv.x>0.80){
    let t=u.effects.z;
    let css=px/u.res.z;
    let size=u.res.xy/u.res.z;
    let tint=select(select(vec3f(0.91,0.65,0.22),vec3f(0.72,0.34,0.15),u.effects.y==3.),select(vec3f(0.50,0.68,0.86),vec3f(0.84,0.51,0.62),u.effects.y==1.),u.effects.y==4. || u.effects.y==1.);
    for(var i=0u;i<6u;i++){
      let k=f32(i);let center=vec2f(size.x-max(23.,(size.x-1190.)*0.5)-10.*sin(k+5.*t),size.y*0.16+17.*k+68.*t);
      let v=(css-center)/6.;let a=atan2(v.y,v.x)+2.*t+k;
      var radius=0.67+0.20*cos(5.*a);
      if(u.effects.y==4.){radius=0.40+0.50*pow(abs(cos(3.*a)),5.);}
      if(u.effects.y==3.){radius=0.73+0.28*cos(2.*a);}
      if(u.effects.y==2.){radius=0.64+0.17*cos(8.*a);}
      col=mix(col,tint,(1.-smoothstep(radius-0.09,radius+0.09,length(v)))*sin(3.14159*t)*0.78);
    }
  }
  if (u.plight.z > 0.0) {
    // Carnet : la feuille sous la lumière de l'heure (carnet-fx.wgsl), avant le grain.
    let pp = 1.0 - smoothstep(0.02, 0.2, distance(col, u.paper.rgb));
    col = cfx_paper_light(col, px, in.uv, u.res.x / max(u.res.y, 1.0), u.res.z, u.plight, u.lamp, pp);
  }
  let amp = u.opts.x;
  if (amp > 0.5) {
    // Fibre : bruit lent, seulement là où il y a du papier.
    let paperish = 1.0 - smoothstep(0.02, 0.08, distance(col, u.paper.rgb));
    let fiber = vnoise(px / (2.0 * u.res.z) + vec2f(0.0, vnoise(px / (60.0 * u.res.z)) * 6.0));
    col *= 1.0 - paperish * (fiber - 0.5) * 0.016 * amp;
    // Grain : bruit entrelacé, animé sauf en mouvement réduit.
    let tt = select(floor(u.res.w * 24.0), 0.0, u.opts.y > 0.5);
    let n = ign(px + vec2f(tt * 5.588238, tt * 3.31));
    col += (n - 0.5) * 0.028 * amp;
  }
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
