//! Validation statique et réflexion des structures WGSL via `naga`.
//!
//! Pendant Rust de `src/gpu/disposition.ts` et de `tools/gpu-verifier/` :
//! compile et valide une source WGSL sans pilote GPU externe, puis relève
//! les points d'entrée ainsi que la taille, l'alignement et le décalage de
//! chaque champ de chaque `struct` selon les règles d'alignement WGSL.

use std::collections::BTreeMap;

use naga::TypeInner;
use naga::front::wgsl;
use naga::proc::Layouter;
use naga::valid::{Capabilities, ValidationFlags, Validator};

/// Disposition mémoire d'un champ de structure WGSL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChampStructure {
    pub nom: String,
    pub decalage: u32,
}

/// Disposition mémoire complète d'une `struct` WGSL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DispositionStructure {
    pub nom: String,
    pub taille: u32,
    pub alignement: u32,
    pub champs: Vec<ChampStructure>,
}

/// Résumé d'un module WGSL validé.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RapportModule {
    pub points_entree: Vec<String>,
    pub structures: BTreeMap<String, DispositionStructure>,
}

/// Erreur de lecture ou de validation d'une source WGSL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErreurWgsl {
    pub etape: &'static str,
    pub detail: String,
}

impl std::fmt::Display for ErreurWgsl {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "WGSL ({}) : {}", self.etape, self.detail)
    }
}

impl std::error::Error for ErreurWgsl {}

/// Ce qu'un navigateur peut offrir : le socle WebGPU et ses options normalisées. Les capacités natives de `naga`
/// (`f64`, `i64`, tableaux de liaisons, tracé de rayons…) sont refusées, comme dans Firefox.
const CAPACITES_WEB: Capabilities = Capabilities::MULTISAMPLED_SHADING
    .union(Capabilities::CUBE_ARRAY_TEXTURES)
    .union(Capabilities::SHADER_FLOAT16)
    .union(Capabilities::SHADER_FLOAT16_IN_FLOAT32)
    .union(Capabilities::DUAL_SOURCE_BLENDING)
    .union(Capabilities::CLIP_DISTANCES)
    .union(Capabilities::PRIMITIVE_INDEX)
    .union(Capabilities::SUBGROUP)
    .union(Capabilities::TEXTURE_EXTERNAL);

/// Analyse, valide et réfléchit une source WGSL.
pub fn valider_et_reflechir(source: &str) -> Result<RapportModule, ErreurWgsl> {
    let module = wgsl::parse_str(source).map_err(|err| ErreurWgsl {
        etape: "analyse",
        detail: err.emit_to_string(source),
    })?;

    let mut validateur = Validator::new(ValidationFlags::all(), CAPACITES_WEB);
    validateur.validate(&module).map_err(|err| ErreurWgsl {
        etape: "validation",
        detail: err.emit_to_string(source),
    })?;

    let mut layouter = Layouter::default();
    layouter.update(module.to_ctx()).map_err(|err| ErreurWgsl {
        etape: "disposition",
        detail: err.to_string(),
    })?;

    let mut structures = BTreeMap::new();
    for (handle, ty) in module.types.iter() {
        let Some(nom) = &ty.name else { continue };
        if let TypeInner::Struct { members, .. } = &ty.inner {
            let layout = layouter[handle];
            let champs = members
                .iter()
                .enumerate()
                .map(|(i, m)| ChampStructure {
                    nom: m.name.clone().unwrap_or_else(|| format!("_{i}")),
                    decalage: m.offset,
                })
                .collect();
            structures.insert(
                nom.clone(),
                DispositionStructure {
                    nom: nom.clone(),
                    taille: layout.size,
                    alignement: layout.alignment.round_up(1),
                    champs,
                },
            );
        }
    }

    let points_entree = module
        .entry_points
        .iter()
        .map(|ep| ep.name.clone())
        .collect();

    Ok(RapportModule {
        points_entree,
        structures,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calcule_tailles_et_alignements_wgsl() {
        let src = r#"
struct Frame {
  viewport: vec4f,
  pointer: vec4f,
  glyph: vec4f,
  atlas: vec4f,
  motion: vec4f,
};

struct CasEcole {
  a: vec3f,
  b: f32,
  c: vec2f,
  d: array<vec4f, 2>,
};

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> cas: CasEcole;

@vertex
fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  _ = cas.b + frame.viewport.w;
  return vec4f(0.0, 0.0, 0.0, 1.0);
}

@fragment
fn fs() -> @location(0) vec4f {
  return vec4f(1.0);
}
"#;
        let rapport = valider_et_reflechir(src).expect("shader WGSL valide");
        assert_eq!(rapport.points_entree, vec!["vs", "fs"]);

        let frame = &rapport.structures["Frame"];
        assert_eq!(frame.taille, 80);
        assert_eq!(frame.alignement, 16);
        assert_eq!(frame.champs[0].nom, "viewport");
        assert_eq!(frame.champs[0].decalage, 0);

        let cas = &rapport.structures["CasEcole"];
        assert_eq!(cas.alignement, 16);
        assert_eq!(cas.champs[0].decalage, 0); // vec3f
        assert_eq!(cas.champs[1].decalage, 12); // f32 juste après vec3f
        assert_eq!(cas.champs[2].decalage, 16); // vec2f
        assert_eq!(cas.champs[3].decalage, 32); // array<vec4f, 2> aligné sur 16
        assert_eq!(cas.taille, 64);
    }

    #[test]
    fn rejette_un_wgsl_invalide() {
        let err = valider_et_reflechir("@vertex fn vs() -> vec4f { return vec4f(1.0); }")
            .expect_err("sortie sans @builtin(position) doit échouer");
        assert_eq!(err.etape, "validation");
    }

    #[test]
    fn rejette_ce_qu_un_navigateur_n_offre_pas() {
        let err = valider_et_reflechir(
            "var<private> x: f64; @compute @workgroup_size(1) fn cs() { x = 1.0lf; }",
        )
        .expect_err("f64 n'existe pas en WebGPU");
        assert_eq!(err.etape, "validation");
    }
}
