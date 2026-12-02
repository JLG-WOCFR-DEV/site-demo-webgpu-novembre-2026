//! Décors indépendants du DOM. Une page conserve son maillage et deux états d’absorption.
//! Tous les décors d'un carnet partagent les pipelines et l'atlas SDF.
use crate::timing::{FrameTimings, GpuPass};
use wgpu::util::DeviceExt;
const INK: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;
pub const SHADER: &str = include_str!("../shaders/art.wgsl");
pub struct Art {
    layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    atlas: wgpu::BindGroup,
    ink: wgpu::RenderPipeline,
    sticker: wgpu::RenderPipeline,
    diffuse: wgpu::RenderPipeline,
    paper: wgpu::RenderPipeline,
}
fn binding(
    d: &wgpu::Device,
    l: &wgpu::BindGroupLayout,
    s: &wgpu::Sampler,
    a: &wgpu::TextureView,
    b: &wgpu::TextureView,
) -> wgpu::BindGroup {
    d.create_bind_group(&wgpu::BindGroupDescriptor {
        label: Some("page textures"),
        layout: l,
        entries: &[
            wgpu::BindGroupEntry {
                binding: 0,
                resource: wgpu::BindingResource::TextureView(a),
            },
            wgpu::BindGroupEntry {
                binding: 1,
                resource: wgpu::BindingResource::TextureView(b),
            },
            wgpu::BindGroupEntry {
                binding: 2,
                resource: wgpu::BindingResource::Sampler(s),
            },
        ],
    })
}
impl Art {
    pub fn new(
        d: &wgpu::Device,
        q: &wgpu::Queue,
        format: wgpu::TextureFormat,
        w: u32,
        h: u32,
        rgba: &[u8],
    ) -> Self {
        let module = d.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("papier et décors"),
            source: wgpu::ShaderSource::Wgsl(SHADER.into()),
        });
        let layout = d.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: None,
            entries: &[
                super::texture_entry(0),
                super::texture_entry(1),
                super::sampler_entry(2),
            ],
        });
        let pipeline_layout = d.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: None,
            bind_group_layouts: &[Some(&layout)],
            immediate_size: 0,
        });
        let sampler = d.create_sampler(&wgpu::SamplerDescriptor {
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let texture = super::texture(d, "autocollants SDF", w, h, INK);
        super::write_texture(q, &texture, 0, 0, w, h, 4, rgba);
        let view = texture.create_view(&Default::default());
        let atlas = binding(d, &layout, &sampler, &view, &view);
        let pipe = |fragment, mesh, format, blend| {
            let buffers = [Some(wgpu::VertexBufferLayout {
                array_stride: 32,
                step_mode: wgpu::VertexStepMode::Vertex,
                attributes: &wgpu::vertex_attr_array![0=>Float32x2,1=>Float32x2,2=>Float32x4],
            })];
            d.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some(fragment),
                layout: Some(&pipeline_layout),
                vertex: wgpu::VertexState {
                    module: &module,
                    entry_point: Some(if mesh { "mesh" } else { "screen" }),
                    compilation_options: Default::default(),
                    buffers: if mesh { &buffers } else { &[] },
                },
                primitive: Default::default(),
                depth_stencil: None,
                multisample: Default::default(),
                fragment: Some(wgpu::FragmentState {
                    module: &module,
                    entry_point: Some(fragment),
                    compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState {
                        format,
                        blend,
                        write_mask: wgpu::ColorWrites::ALL,
                    })],
                }),
                multiview_mask: None,
                cache: None,
            })
        };
        let blend = Some(wgpu::BlendState::PREMULTIPLIED_ALPHA_BLENDING);
        Self {
            ink: pipe("ink", true, INK, blend),
            sticker: pipe("sticker", true, format, blend),
            diffuse: pipe("diffuse", false, INK, None),
            paper: pipe("paper", false, format, None),
            layout,
            sampler,
            atlas,
        }
    }
}
fn target(d: &wgpu::Device, w: u32, h: u32) -> wgpu::TextureView {
    d.create_texture(&wgpu::TextureDescriptor {
        label: Some("état du papier"),
        size: wgpu::Extent3d {
            width: w,
            height: h,
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format: INK,
        usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::RENDER_ATTACHMENT,
        view_formats: &[],
    })
    .create_view(&Default::default())
}
fn pass<'a>(
    enc: &'a mut wgpu::CommandEncoder,
    view: &wgpu::TextureView,
    label: &str,
    stamp: Option<wgpu::RenderPassTimestampWrites>,
) -> wgpu::RenderPass<'a> {
    enc.begin_render_pass(&wgpu::RenderPassDescriptor {
        label: Some(label),
        timestamp_writes: stamp,
        color_attachments: &[Some(wgpu::RenderPassColorAttachment {
            view,
            resolve_target: None,
            depth_slice: None,
            ops: wgpu::Operations {
                load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
                store: wgpu::StoreOp::Store,
            },
        })],
        ..Default::default()
    })
}
pub struct ArtPage {
    ink: wgpu::TextureView,
    states: [wgpu::TextureView; 2],
    bindings: [wgpu::BindGroup; 2],
    vertices: wgpu::Buffer,
    split: u32,
    total: u32,
    steps: usize,
}
impl ArtPage {
    pub fn new(d: &wgpu::Device, art: &Art, w: u32, h: u32, vertices: &[f32], split: u32) -> Self {
        let ink = target(d, w, h);
        let states = std::array::from_fn(|_| target(d, w.div_ceil(4), h.div_ceil(4)));
        let bindings =
            std::array::from_fn(|i| binding(d, &art.layout, &art.sampler, &ink, &states[i]));
        Self {
            ink,
            states,
            bindings,
            vertices: d.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                label: Some("maillage page"),
                contents: bytemuck::cast_slice(vertices),
                usage: wgpu::BufferUsages::VERTEX,
            }),
            split,
            total: (vertices.len() / 8) as u32,
            steps: 0,
        }
    }
    #[allow(clippy::too_many_arguments)]
    pub fn render(
        &mut self,
        d: &wgpu::Device,
        q: &wgpu::Queue,
        art: &Art,
        output: &wgpu::TextureView,
        reraster: bool,
        animated: bool,
        mut timing: Option<&mut FrameTimings>,
    ) {
        let mut enc = d.create_command_encoder(&Default::default());
        if self.steps == 0 || reraster {
            let mut p = pass(
                &mut enc,
                &self.ink,
                "maillage encre",
                timing.as_deref_mut().and_then(|t| t.stamp(GpuPass::Ink)),
            );
            p.set_pipeline(&art.ink);
            p.set_bind_group(0, &art.atlas, &[]);
            p.set_vertex_buffer(0, self.vertices.slice(..));
            p.draw(0..self.split, 0..1);
        }
        if reraster && self.steps >= 12 {
            self.steps = 10;
        }
        let iterations = if animated { 1 } else { 12 };
        for _ in 0..iterations {
            if self.steps >= 12 {
                break;
            }
            let src = self.steps % 2;
            let mut p = pass(
                &mut enc,
                &self.states[1 - src],
                "absorption",
                timing
                    .as_deref_mut()
                    .and_then(|t| t.stamp(GpuPass::Absorption)),
            );
            p.set_pipeline(&art.diffuse);
            p.set_bind_group(0, &self.bindings[src], &[]);
            p.draw(0..3, 0..1);
            self.steps += 1;
        }
        {
            let mut p = pass(
                &mut enc,
                output,
                "encre et autocollants",
                timing.and_then(|t| t.stamp(GpuPass::Decorations)),
            );
            p.set_pipeline(&art.paper);
            p.set_bind_group(0, &self.bindings[self.steps % 2], &[]);
            p.draw(0..3, 0..1);
            if self.total > self.split {
                p.set_pipeline(&art.sticker);
                p.set_bind_group(0, &art.atlas, &[]);
                p.set_vertex_buffer(0, self.vertices.slice(..));
                p.draw(self.split..self.total, 0..1);
            }
        }
        q.submit([enc.finish()]);
    }
    pub fn dry(&self) -> bool {
        self.steps >= 12
    }
}
