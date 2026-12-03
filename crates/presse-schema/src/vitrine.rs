//! Modèle de document de l'éditeur Vitrine (`src/vitrine/types.ts`).

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Famille de section dans la bibliothèque Vitrine.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum FamilleSection {
    Haut,
    MiseEnAvant,
    Produits,
    Contenu,
    Confiance,
    Bas,
}

/// Une section d'une boutique Vitrine.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SectionVitrine {
    pub id: String,
    #[serde(rename = "type")]
    pub genre: String,
    pub variante: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub masque: Option<bool>,
    pub reglages: BTreeMap<String, Value>,
}

/// Plan ordonné des sections d'une boutique.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlanVitrine {
    pub marque: String,
    pub sections: Vec<SectionVitrine>,
}

/// Document complet de Vitrine (export JSON `presse-vitrine`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DocumentVitrine {
    pub format: String,
    pub v: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub depuis: Option<String>,
    pub plan: PlanVitrine,
    pub jetons: BTreeMap<String, Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub catalogue: Option<Vec<Value>>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn document_vitrine_minimal() {
        let brut = r##"{
            "format": "presse-vitrine",
            "v": 1,
            "depuis": "maison",
            "plan": {
                "marque": "Maison Brume",
                "sections": [
                    { "id": "s1", "type": "hero", "variante": "video", "reglages": { "titre": "Les heures douces" } }
                ]
            },
            "jetons": { "papier": "#ffffff", "encre": "#1c1a17" }
        }"##;
        let doc: DocumentVitrine = serde_json::from_str(brut).unwrap();
        assert_eq!(doc.format, "presse-vitrine");
        assert_eq!(doc.plan.marque, "Maison Brume");
        assert_eq!(doc.plan.sections.len(), 1);
    }
}
