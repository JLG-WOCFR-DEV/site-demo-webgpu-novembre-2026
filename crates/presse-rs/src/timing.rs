//! Horodatage facultatif. Chaque passe exécutée reçoit sa propre paire d’indices.

#[derive(Clone, Copy, PartialEq, Eq)]
#[repr(usize)]
pub enum GpuPass {
    Ink,
    Absorption,
    Decorations,
    Text,
    Composition,
}

pub const PASS_KINDS: usize = GpuPass::Composition as usize + 1;

pub struct FrameTimings {
    pub query: wgpu::QuerySet,
    passes: Vec<GpuPass>,
    overflow: bool,
}

impl FrameTimings {
    pub fn new(device: &wgpu::Device, count: u32) -> Self {
        Self {
            query: device.create_query_set(&wgpu::QuerySetDescriptor {
                label: Some("passes du papier"),
                ty: wgpu::QueryType::Timestamp,
                count,
            }),
            passes: Vec::with_capacity(count as usize / 2),
            overflow: false,
        }
    }

    pub fn reset(&mut self) {
        self.passes.clear();
        self.overflow = false;
    }

    pub fn stamp(&mut self, pass: GpuPass) -> Option<wgpu::RenderPassTimestampWrites<'_>> {
        let index = 2 * self.passes.len() as u32;
        if index + 1 >= self.query.count() {
            self.overflow = true;
            return None;
        }
        self.passes.push(pass);
        Some(wgpu::RenderPassTimestampWrites {
            query_set: &self.query,
            beginning_of_pass_write_index: Some(index),
            end_of_pass_write_index: Some(index + 1),
        })
    }

    /// N'exporte pas une image incomplète (surface indisponible ou jeu de requêtes plein).
    pub fn query_count(&self) -> Option<u32> {
        (!self.overflow && self.passes.last() == Some(&GpuPass::Composition))
            .then_some(2 * self.passes.len() as u32)
    }

    pub fn milliseconds(&self, bytes: &[u8], period_ns: f64) -> [f64; PASS_KINDS] {
        let mut totals = [f64::NAN; PASS_KINDS];
        for (&pass, pair) in self.passes.iter().zip(bytes.chunks_exact(16)) {
            let begin = u64::from_le_bytes(pair[..8].try_into().unwrap());
            let end = u64::from_le_bytes(pair[8..].try_into().unwrap());
            let ms = end.saturating_sub(begin) as f64 * period_ns / 1e6;
            let total = &mut totals[pass as usize];
            *total = if total.is_nan() { ms } else { *total + ms };
        }
        totals
    }
}
