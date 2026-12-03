//! Mise en page à panneaux de la coque Studio (`src/studio/coque-plan.ts`).
//!
//! Même modèle versionné que le JSON de la coque Web, prêt à piloter les découpes
//! (docking layouts) de GPUI Kit dès le Lot 1.

use std::collections::{BTreeMap, HashSet};

use serde::{Deserialize, Serialize};

/// Version courante du format de mise en page de la coque.
pub const VERSION_COQUE: u32 = 1;

/// Orientation d'une découpe entre panneaux.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sens {
    Ligne,
    Colonne,
}

/// Nœud de l'arbre de mise en page : panneau feuille ou découpe composite.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Noeud {
    Panneau {
        id: String,
    },
    Decoupe {
        id: String,
        sens: Sens,
        enfants: Vec<Noeud>,
        tailles: Vec<Option<i32>>,
    },
}

/// Mise en page complète sérialisée en JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MiseEnPage {
    pub v: u32,
    pub racine: Noeud,
    pub onglets: BTreeMap<String, String>,
    pub replies: Vec<String>,
}

/// Bornes de redimensionnement d'un panneau (pixels).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Borne {
    pub min: i32,
    pub max: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub defaut: Option<i32>,
}

/// Vue affichée en mode étroit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VueEtroite {
    pub id: String,
    pub libelle: String,
    pub icone: String,
}

/// Configuration du mode étroit (fenêtre sous `seuil` px).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Etroit {
    pub seuil: i32,
    pub groupe: String,
    pub vues: Vec<VueEtroite>,
}

/// Schéma déclaratif d'une coque applicative (`SCHEMA_STUDIO_EFFET`, `SCHEMA_CREATEUR`…).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SchemaCoque {
    pub defaut: MiseEnPage,
    pub bornes: BTreeMap<String, Borne>,
    pub onglets: BTreeMap<String, Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub etroit: Option<Etroit>,
}

/// Recense tous les identifiants de panneaux feuilles.
pub fn panneaux_de(noeud: &Noeud) -> Vec<&str> {
    match noeud {
        Noeud::Panneau { id } => vec![id.as_str()],
        Noeud::Decoupe { enfants, .. } => enfants.iter().flat_map(panneaux_de).collect(),
    }
}

/// Recense toutes les découpes de l'arbre.
fn decoupes_de(noeud: &Noeud) -> Vec<&Noeud> {
    match noeud {
        Noeud::Panneau { .. } => Vec::new(),
        Noeud::Decoupe { enfants, .. } => {
            let mut out = vec![noeud];
            for enfant in enfants {
                out.extend(decoupes_de(enfant));
            }
            out
        }
    }
}

/// Vérifie la validité structurelle d'une mise en page (parité avec `verifierPlan` en TS).
pub fn verifier_plan(mep: &MiseEnPage) -> Vec<String> {
    let mut fautes = Vec::new();
    let mut ids = Vec::new();
    ids.extend(panneaux_de(&mep.racine));
    let decoupes = decoupes_de(&mep.racine);
    for d in &decoupes {
        if let Noeud::Decoupe { id, .. } = d {
            ids.push(id.as_str());
        }
    }
    let uniques: HashSet<&str> = ids.iter().copied().collect();
    if uniques.len() != ids.len() {
        fautes.push("identifiants en double".to_string());
    }
    for d in decoupes {
        if let Noeud::Decoupe {
            id,
            enfants,
            tailles,
            ..
        } = d
        {
            if tailles.len() != enfants.len() {
                fautes.push(format!("{id} : une taille par enfant"));
            }
            let souples = tailles.iter().filter(|t| t.is_none()).count();
            if souples != 1 {
                fautes.push(format!("{id} : exactement un enfant souple (null)"));
            }
            if enfants.len() < 2 {
                fautes.push(format!("{id} : au moins deux enfants"));
            }
        }
    }
    fautes
}

/// Vérifie la cohérence complète d'un schéma de coque (plan, bornes, onglets, mode étroit).
pub fn verifier_schema(schema: &SchemaCoque) -> Vec<String> {
    let mut fautes = verifier_plan(&schema.defaut);
    for (nom, borne) in &schema.bornes {
        if borne.min > borne.max {
            fautes.push(format!("borne {nom} : min > max"));
        }
        if let Some(defaut) = borne.defaut
            && (defaut < borne.min || defaut > borne.max)
        {
            fautes.push(format!("borne {nom} : défaut hors bornes"));
        }
    }
    for (groupe, choix) in &schema.defaut.onglets {
        match schema.onglets.get(groupe) {
            None => fautes.push(format!("onglet par défaut inconnu : {groupe}")),
            Some(possibles) if !possibles.contains(choix) => {
                fautes.push(format!("onglet « {choix} » absent de {groupe}"));
            }
            _ => {}
        }
    }
    if let Some(etroit) = &schema.etroit {
        if etroit.seuil <= 0 {
            fautes.push("mode étroit : seuil positif requis".to_string());
        }
        if !schema.onglets.contains_key(&etroit.groupe) {
            fautes.push(format!(
                "mode étroit : groupe d'onglets « {} » inconnu",
                etroit.groupe
            ));
        }
    }
    fautes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detecte_une_decoupe_sans_enfant_souple() {
        let mep = MiseEnPage {
            v: VERSION_COQUE,
            racine: Noeud::Decoupe {
                id: "corps".into(),
                sens: Sens::Ligne,
                enfants: vec![
                    Noeud::Panneau {
                        id: "centre".into(),
                    },
                    Noeud::Panneau {
                        id: "inspecteur".into(),
                    },
                ],
                tailles: vec![Some(400), Some(320)],
            },
            onglets: BTreeMap::new(),
            replies: Vec::new(),
        };
        let fautes = verifier_plan(&mep);
        assert_eq!(fautes.len(), 1);
        assert!(fautes[0].contains("enfant souple"));
    }
}
