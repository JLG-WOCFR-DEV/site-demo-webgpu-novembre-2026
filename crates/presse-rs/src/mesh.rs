//! Les mêmes réglages de pression et courbes quadratiques que le chemin SVG de Carnet.
use freedraw::{get_stroke, InputPoint, StrokeOptions, TaperOptions, TaperType};
use lyon_tessellation::{
    math::point, path::Path, BuffersBuilder, FillOptions, FillTessellator, FillVertex,
    VertexBuffers,
};

pub fn stroke(points: &[f32], width: f32, tool: u8) -> Vec<f32> {
    if !width.is_finite()
        || width <= 0.
        || points.len() < 3
        || !points.iter().all(|n| n.is_finite())
    {
        return vec![];
    }
    let input: Vec<_> = points
        .chunks_exact(3)
        .map(|p| InputPoint::Array([p[0] as f64, p[1] as f64], Some(p[2] as f64)))
        .collect();
    let taper = |n| {
        Some(TaperOptions {
            cap: Some(true),
            taper: Some(TaperType::Number(n)),
            ..Default::default()
        })
    };
    let size = f64::from(width);
    let border = get_stroke(
        &input,
        &StrokeOptions {
            size: Some(size * if tool == 2 { 5. } else { 2. }),
            thinning: Some(match tool {
                0 => 0.62,
                1 => 0.25,
                _ => 0.,
            }),
            smoothing: Some(0.55),
            streamline: Some(0.4),
            simulate_pressure: Some(points.chunks_exact(3).all(|p| p[2] == 0.5)),
            start: taper(if tool == 0 { size * 2. } else { 0. }),
            end: taper(if tool == 0 { size * 3. } else { 0. }),
            ..Default::default()
        },
    );
    if border.len() < 2 {
        return vec![];
    }
    let mut path = Path::builder();
    path.begin(point(border[0][0] as f32, border[0][1] as f32));
    for (a, b) in border.iter().zip(border.iter().cycle().skip(1)) {
        path.quadratic_bezier_to(
            point(a[0] as f32, a[1] as f32),
            point(((a[0] + b[0]) * 0.5) as f32, ((a[1] + b[1]) * 0.5) as f32),
        );
    }
    path.close();
    let mut mesh: VertexBuffers<[f32; 2], u32> = VertexBuffers::new();
    if FillTessellator::new()
        .tessellate_path(
            &path.build(),
            &FillOptions::default().with_fill_rule(lyon_tessellation::FillRule::NonZero),
            &mut BuffersBuilder::new(&mut mesh, |v: FillVertex| v.position().to_array()),
        )
        .is_err()
    {
        return vec![];
    }
    mesh.indices
        .iter()
        .flat_map(|i| mesh.vertices[*i as usize])
        .collect()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pressure_changes_the_mesh() {
        let p = [0., 0., 0.2, 12., 3., 0.3, 25., 1., 0.5, 35., 3., 0.8];
        let a = stroke(&p, 2., 0);
        assert!(!a.is_empty() && a.len() % 6 == 0);
        let mut other = p;
        other[5] = 0.98;
        assert_ne!(a, stroke(&other, 2., 0));
        assert!(stroke(&[], 1., 0).is_empty());
    }
}
