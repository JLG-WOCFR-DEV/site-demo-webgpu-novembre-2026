//! Modèle du Créateur de sites et protocole IPC éditeur ⇄ aperçu
//! (`src/createur/model.ts`, `src/createur/protocol.ts`).

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// Valeur scalaire d'une propriété de bloc ou d'élément.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ValeurBloc {
    Bool(bool),
    Nombre(f64),
    Texte(String),
}

/// Dictionnaire de propriétés d'un bloc ou d'un élément de liste.
pub type Props = BTreeMap<String, ValeurBloc>;

/// Un bloc de page dans le Créateur.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Bloc {
    pub id: String,
    #[serde(rename = "type")]
    pub genre: String,
    pub props: Props,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub items: Option<Vec<Props>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hidden: Option<bool>,
}

/// Réglages de direction artistique partagés par toutes les pages d'un site.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReglagesPage {
    pub title: String,
    pub description: String,
    pub lang: String,
    pub palette: String,
    pub paper: String,
    pub ink: String,
    pub spot: String,
    #[serde(rename = "type")]
    pub typographie: String,
    pub look: String,
    pub transition: String,
    pub effects: Vec<String>,
    pub motion: String,
    pub canvas_ui: String,
    pub cursor: bool,
    pub scroll: bool,
    pub intro: bool,
    pub width: String,
    pub radius: f64,
}

/// Une page du site (son adresse `slug`, son titre, ses blocs).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PageSite {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub blocks: Vec<Bloc>,
}

/// Document complet d'un site Presse (version 2).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Site {
    pub v: u32,
    pub name: String,
    pub page: ReglagesPage,
    pub pages: Vec<PageSite>,
}

/// Opération rapide déclenchée depuis le canevas d'aperçu.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ActionBloc {
    Up,
    Down,
    Dup,
    Del,
}

/// Messages envoyés de l'éditeur (GPUI / Web) vers l'aperçu (`ToPreview`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum VersApercu {
    Site {
        site: Box<Site>,
        page: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        selected: Option<String>,
    },
    Select {
        id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        reveal: Option<bool>,
    },
    Mode {
        edit: bool,
    },
    Scroll {
        top: f64,
    },
}

/// Messages reçus depuis l'aperçu vers l'éditeur (`FromPreview`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum DepuisApercu {
    Ready {
        gpu: bool,
        page: String,
    },
    Select {
        id: String,
    },
    Action {
        id: String,
        op: ActionBloc,
    },
    Edit {
        id: String,
        field: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        item: Option<usize>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        para: Option<usize>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        line: Option<usize>,
        value: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        live: Option<bool>,
    },
    Key {
        key: String,
        meta: bool,
        shift: bool,
        alt: bool,
    },
    Zoom {
        #[serde(rename = "deltaY")]
        delta_y: f64,
        #[serde(rename = "deltaMode")]
        delta_mode: u32,
        x: f64,
        y: f64,
    },
    Pan {
        dx: f64,
        dy: f64,
    },
    Gpu {
        ok: bool,
    },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protocole_apercu_aller_retour() {
        let msg = DepuisApercu::Zoom {
            delta_y: -120.0,
            delta_mode: 0,
            x: 640.0,
            y: 360.0,
        };
        let json = serde_json::to_string(&msg).unwrap();
        assert!(json.contains("\"type\":\"zoom\""));
        assert!(json.contains("\"deltaY\":-120.0"));
        let relu: DepuisApercu = serde_json::from_str(&json).unwrap();
        assert_eq!(msg, relu);
    }
}
