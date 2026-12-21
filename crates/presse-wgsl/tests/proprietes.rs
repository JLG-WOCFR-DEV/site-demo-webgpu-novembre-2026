use presse_wgsl::valider_et_reflechir;
use proptest::prelude::*;

const TYPES_WGSL: &[&str] = &[
    "f32",
    "u32",
    "i32",
    "vec2f",
    "vec3f",
    "vec4f",
    "mat4x4f",
    "array<vec4f, 2>",
];

fn arb_type() -> impl Strategy<Value = &'static str> {
    prop::sample::select(TYPES_WGSL)
}

proptest! {
    #[test]
    fn structs_wgsl_aleatoires_ont_dispositions_coherentes(
        types in prop::collection::vec(arb_type(), 1..=8),
    ) {
        let mut champs = String::new();
        for (i, t) in types.iter().enumerate() {
            champs.push_str(&format!("  c{i}: {t},\n"));
        }
        let src = format!(
            "struct Alea {{\n{champs}}};\n\
             @group(0) @binding(0) var<storage, read> buf: Alea;\n\
             @compute @workgroup_size(1) fn cs() {{ _ = buf; }}\n"
        );
        let rapport = valider_et_reflechir(&src).expect("WGSL généré doit être valide");
        let s = &rapport.structures["Alea"];
        prop_assert!(s.alignement.is_power_of_two());
        prop_assert!(s.alignement >= 4 && s.alignement <= 16);
        prop_assert_eq!(s.taille % s.alignement, 0);
        prop_assert_eq!(s.champs.len(), types.len());

        let mut prec = 0u32;
        for (i, ch) in s.champs.iter().enumerate() {
            if i > 0 {
                prop_assert!(ch.decalage > prec);
            }
            prop_assert!(ch.decalage < s.taille);
            prec = ch.decalage;
        }
    }

    #[test]
    fn fuzzing_wgsl_ne_panique_jamais(src in ".{0,120}") {
        let _ = valider_et_reflechir(&src);
    }
}
