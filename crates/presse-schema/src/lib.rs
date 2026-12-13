//! Contrats de données partagés entre Presse (TypeScript) et Presse Studio (Rust / NSH / GPUI).
//!
//! Chaque module correspond à une source de vérité du dépôt TypeScript :
//! - [`registre`] : manifestes d'effets (`src/registre/effets.ts`) et fiches (`src/registre/parametres/*.ts`) ;
//! - [`coque`] : mise en page à panneaux versionnée (`src/studio/coque-plan.ts`) ;
//! - [`createur`] : modèle de site et protocole IPC d'aperçu (`src/createur/model.ts`, `protocol.ts`) ;
//! - [`vitrine`] : modèle de boutique (`src/vitrine/types.ts`) ;
//! - [`publication`] : manifeste de site multipage (`src/vitrine/site.ts`).

pub mod coque;
pub mod createur;
pub mod publication;
pub mod registre;
pub mod vitrine;

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// Cliché canonique exporté depuis TypeScript par `tools/export-schema-rust.mjs`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClicheRegistre {
    /// Version du format du cliché (actuellement 1).
    pub version: u32,
    /// Liste ordonnée des effets déclarés dans `src/registre/effets.ts`.
    pub effets: Vec<registre::EffetComplet>,
    /// Les quatre schémas de coque du Studio (`src/studio/coque-plan.ts`).
    pub coques: BTreeMap<String, coque::SchemaCoque>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn charge_le_cliche_du_registre_ts() {
        let brut = include_str!("../fixtures/registre.json");
        let cliche: ClicheRegistre =
            serde_json::from_str(brut).expect("le cliché JSON du registre doit se désérialiser");

        assert_eq!(cliche.version, 1);
        assert!(
            cliche.effets.len() >= 20,
            "au moins 20 effets attendus dans le registre, trouvé {}",
            cliche.effets.len()
        );
        assert!(cliche.coques.contains_key("studioEffet"));
        assert!(cliche.coques.contains_key("createur"));
        assert!(cliche.coques.contains_key("vitrine"));
        assert!(cliche.coques.contains_key("diapoCreateur"));

        // Vérifier que chaque schéma de coque est valide selon les mêmes règles que TypeScript.
        for (nom, schema) in &cliche.coques {
            let fautes = coque::verifier_schema(schema);
            assert!(
                fautes.is_empty(),
                "schéma de coque « {nom} » invalide : {fautes:?}"
            );
        }

        // Aller-retour complet JSON sans perte de structure.
        let reecrit = serde_json::to_string(&cliche).expect("sérialisation JSON");
        let relu: ClicheRegistre = serde_json::from_str(&reecrit).expect("relecture JSON");
        assert_eq!(cliche, relu);
    }
}
