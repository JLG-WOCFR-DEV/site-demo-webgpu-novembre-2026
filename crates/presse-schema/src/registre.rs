//! Registre des effets et schéma déclaratif des paramètres (`src/registre/`).

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Catégorie technique d'un effet dans le registre.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Categorie {
    Texte,
    Image,
    Matiere,
    Interface,
    Transition,
    Forme,
    Dessin,
    Page,
}

/// Intention d'usage d'un effet (catalogue et palette de commandes).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Usage {
    Collection,
    Titre,
    Matiere,
    Pointeur,
    Navigation,
    Commande,
    Son,
    Revelation,
    Theme,
}

/// Moteur de rendu principal d'un effet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Rendu {
    #[serde(rename = "DOM")]
    Dom,
    #[serde(rename = "canvas 2D")]
    Canvas2d,
    #[serde(rename = "WebGL2")]
    WebGl2,
    #[serde(rename = "WebGPU")]
    WebGpu,
    #[serde(rename = "DOM + WebGPU")]
    DomWebGpu,
}

/// Maturité d'un effet dans le registre.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Statut {
    Stable,
    Essai,
}

/// Point d'entrée proposé dans le Studio pour un effet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AccesStudio {
    #[serde(rename = "réglages")]
    Reglages,
    #[serde(rename = "démo")]
    Demo,
    #[serde(rename = "variations")]
    Variations,
}

/// Coût GPU estimé d'un effet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum CoutGpu {
    #[serde(rename = "aucun")]
    Aucun,
    #[serde(rename = "léger")]
    Leger,
    #[serde(rename = "moyen")]
    Moyen,
    #[serde(rename = "lourd")]
    Lourd,
}

/// Coût GPU et poids JavaScript mesuré (ko gzip).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Cout {
    pub gpu: CoutGpu,
    pub js: Option<f64>,
    pub differe: Option<f64>,
}

/// Manifeste sérialisable d'un effet (`src/registre/effets.ts`), sans ses fonctions JS.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Manifeste {
    pub id: String,
    pub nom: String,
    pub categorie: Categorie,
    pub usages: Vec<Usage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub acces_studio: Option<AccesStudio>,
    #[serde(default, rename = "repliWebGPU", skip_serializing_if = "Option::is_none")]
    pub repli_webgpu: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub moteur_optionnel: Option<String>,
    pub selecteur: String,
    pub attributs: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub manuel: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parametre: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tot: Option<bool>,
    pub rendu: Rendu,
    pub statut: Statut,
    pub module: String,
    pub resume: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exemple: Option<String>,
    pub cout: Cout,
}

/// Entrée complète du cliché : manifeste + fiche de paramètres facultative.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EffetComplet {
    pub manifeste: Manifeste,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fiche: Option<FicheParametres>,
}

/// Option d'un champ sélecteur.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OptionChamp {
    pub valeur: String,
    pub libelle: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icone: Option<String>,
}

/// Condition déclarative d'affichage d'un champ.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Condition {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub variantes: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub champ: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub valeurs: Option<Vec<Value>>,
}

/// Rôle d'un paramètre dans le bloc « Mouvement » de l'inspecteur.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RoleMouvement {
    Duree,
    Delai,
    Cascade,
    Entree,
    Sortie,
}

/// Règle d'écriture d'un paramètre dans un attribut HTML.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Ecriture {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub oui: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub non: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub suffixe: Option<String>,
}

/// Affichage d'un champ sélecteur.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AffichageSelecteur {
    Segments,
    Liste,
}

/// Unité d'un champ temporel.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UniteTemps {
    Ms,
    S,
}

/// Genre de champ du schéma déclaratif (`src/registre/schema/index.ts`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GenreChamp {
    Curseur,
    Selecteur,
    Interrupteur,
    Couleur,
    Texte,
    Image,
    Liste,
    Courbe,
    Temps,
    Angle,
    Plage,
}

/// Paramètre réglable d'un effet (`src/registre/parametres/types.ts`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Parametre {
    pub cle: String,
    #[serde(rename = "type")]
    pub genre: GenreChamp,
    pub libelle: String,
    pub attribut: String,
    pub defaut: Value,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icone: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub aide: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub groupe: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub si: Option<Condition>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cible: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auto: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mouvement: Option<RoleMouvement>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ecriture: Option<Ecriture>,
    // Propriétés propres à certains genres (curseur, sélecteur, texte, temps, angle, courbe)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pas: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unite: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub options: Option<Vec<OptionChamp>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub affichage: Option<AffichageSelecteur>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub multiligne: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requis: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub genres: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub boucle: Option<bool>,
}

/// Démonstration d'un effet dans l'aperçu du Studio.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Demo {
    pub html: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub racine: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub css: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fond: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sombre: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub consigne: Option<String>,
}

/// Base de réglages imposée par un préréglage.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Prereglages {
    pub cle: String,
    pub valeurs: BTreeMap<String, BTreeMap<String, Value>>,
}

/// Fiche complète de réglages et de démonstration d'un effet.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FicheParametres {
    pub parametres: Vec<Parametre>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub demo: Option<Demo>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prereglages: Option<Prereglages>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub minimale: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rendu: Option<String>,
}
