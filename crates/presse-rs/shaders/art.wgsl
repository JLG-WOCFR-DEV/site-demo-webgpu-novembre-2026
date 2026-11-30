// Positions de la page déjà transformées en coordonnées du clip. Couleurs prémultipliées.
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var state: texture_2d<f32>;
@group(0) @binding(2) var linear_sampler: sampler;

struct Vertex { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) color: vec4f };
@vertex fn mesh(@location(0) pos:vec2f,@location(1) uv:vec2f,@location(2) color:vec4f)->Vertex {
 return Vertex(vec4f(pos,0,1),uv,color);
}
@fragment fn ink(v:Vertex)->@location(0) vec4f {return vec4f(v.color.rgb*v.color.a,v.color.a);}
@fragment fn sticker(v:Vertex)->@location(0) vec4f {
 let tex=textureSample(source,linear_sampler,v.uv);
 // Distance signée à la découpe, en texels de l'atlas (8 de part et d'autre).
 let d=(tex.a-0.5)*16.; let aa=max(fwidth(d),0.25);
 let a=smoothstep(-aa,aa,d); return vec4f(tex.rgb*a,a);
}
@vertex fn screen(@builtin(vertex_index) i:u32)->Vertex {
 let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
 return Vertex(vec4f(p*2.-1.,0,1),vec2f(p.x,1.-p.y),vec4f(1));
}
@fragment fn diffuse(v:Vertex)->@location(0) vec4f {
 let dx=1./vec2f(textureDimensions(state)); let p=v.uv;
 let c=textureSampleLevel(state,linear_sampler,p,0);
 let adjacent=textureSampleLevel(state,linear_sampler,p+vec2f(dx.x,0),0)+textureSampleLevel(state,linear_sampler,p-vec2f(dx.x,0),0)
 +textureSampleLevel(state,linear_sampler,p+vec2f(0,dx.y),0)+textureSampleLevel(state,linear_sampler,p-vec2f(0,dx.y),0);
 return 0.48*c+0.12*adjacent+0.04*textureSampleLevel(source,linear_sampler,p,0);
}
@fragment fn paper(v:Vertex)->@location(0) vec4f {
 let ink=textureSampleLevel(source,linear_sampler,v.uv,0);
 let absorbed=textureSampleLevel(state,linear_sampler,v.uv,0)*0.20;
 return ink+absorbed*(1.-ink.a);
}
