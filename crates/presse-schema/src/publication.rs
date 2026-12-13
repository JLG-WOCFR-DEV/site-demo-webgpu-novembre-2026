//! Contrat du manifeste de publication multipage (`manifeste.json`), partagé entre
//! `src/vitrine/site.ts` (TypeScript) et `presse-cli verifier-site` (Rust).

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

/// Nature d'une page publiée dans un site vitrine multipage.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TypePagePubliee {
    Accueil,
    Collection,
    Produit,
}

/// Résumé d'offre produit repris pour vérifier l'accord entre le manifeste, le HTML et le JSON-LD.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OffreProduitPubliee {
    pub nom: String,
    pub prix: f64,
    pub devise: String,
    pub en_stock: bool,
}

/// Entrée de page publique dans `manifeste.json`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PagePubliee {
    #[serde(rename = "type")]
    pub kind: TypePagePubliee,
    pub id: String,
    pub chemin: String,
    pub fichier: String,
    pub titre: String,
    pub description: String,
    pub canonique: String,
    #[serde(default)]
    pub ressources: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub produit: Option<OffreProduitPubliee>,
}

/// Redirection déclarée entre une ancienne adresse et l'adresse courante.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RedirectionPubliee {
    pub de: String,
    pub vers: String,
}

/// Manifeste de publication v1 émis par `rendreSite` (`src/vitrine/site.ts`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ManifestePublication {
    pub version: u32,
    pub origine: String,
    pub base: String,
    pub langue: String,
    pub pages: Vec<PagePubliee>,
    #[serde(default)]
    pub redirections: Vec<RedirectionPubliee>,
}

/// Vérifie qu'un chemin relatif disque ne peut ni sortir de la racine ni casser sous Windows/macOS.
pub fn chemin_relatif_sur(chemin: &str) -> bool {
    if chemin.is_empty()
        || chemin.starts_with('/')
        || chemin.contains('\\')
        || chemin.contains(':')
    {
        return false;
    }
    chemin
        .split('/')
        .all(|seg| !seg.is_empty() && seg != "." && seg != "..")
}

/// Contrôle structurel d'un [`ManifestePublication`] indépendamment du disque.
pub fn verifier_manifeste(m: &ManifestePublication) -> Vec<String> {
    let mut fautes = Vec::new();

    if m.version != 1 {
        fautes.push(format!("version de manifeste non gérée : {}", m.version));
    }
    if !(m.origine.starts_with("http://") || m.origine.starts_with("https://"))
        || m.origine.ends_with('/')
    {
        fautes.push(format!(
            "origine invalide (attendu http(s)://hote sans / final) : « {} »",
            m.origine
        ));
    }
    if !m.base.starts_with('/') || !m.base.ends_with('/') || m.base.contains("//") {
        fautes.push(format!(
            "base invalide (doit commencer et finir par / sans //) : « {} »",
            m.base
        ));
    }
    if m.langue.trim().is_empty() {
        fautes.push("langue vide dans le manifeste".to_string());
    }
    if m.pages.is_empty() {
        fautes.push("aucune page déclarée dans le manifeste".to_string());
    }

    let mut chemins = BTreeSet::new();
    let mut fichiers_min = BTreeSet::new();
    let mut canoniques = BTreeSet::new();

    for p in &m.pages {
        if !chemin_relatif_sur(&p.fichier) {
            fautes.push(format!("chemin de fichier non sûr : « {} »", p.fichier));
        }
        let f_min = p.fichier.to_ascii_lowercase();
        if !fichiers_min.insert(f_min) {
            fautes.push(format!(
                "collision de fichier (insensible à la casse) : « {} »",
                p.fichier
            ));
        }
        if !chemins.insert(p.chemin.clone()) {
            fautes.push(format!("chemin d'URL en double : « {} »", p.chemin));
        }
        if !canoniques.insert(p.canonique.clone()) {
            fautes.push(format!("URL canonique en double : « {} »", p.canonique));
        }
        let attendu = format!("{}{}{}", m.origine, m.base, p.chemin);
        if p.canonique != attendu {
            fautes.push(format!(
                "canonique incohérente pour « {} » : attendu « {} », trouvé « {} »",
                p.fichier, attendu, p.canonique
            ));
        }
        if m.base.len() > 1 {
            let double = format!("{}{}", m.base, &m.base[1..]);
            if p.canonique.contains(&double) {
                fautes.push(format!(
                    "préfixe base doublé dans la canonique : « {} »",
                    p.canonique
                ));
            }
        }
        if p.titre.trim().is_empty() {
            fautes.push(format!("titre vide pour « {} »", p.fichier));
        }
        if p.kind == TypePagePubliee::Produit {
            match &p.produit {
                None => fautes.push(format!(
                    "offre produit absente du manifeste pour « {} »",
                    p.fichier
                )),
                Some(o) => {
                    if !o.prix.is_finite() || o.prix < 0.0 {
                        fautes.push(format!("prix invalide pour « {} » : {}", p.fichier, o.prix));
                    }
                    if o.devise.trim().is_empty() {
                        fautes.push(format!("devise vide pour « {} »", p.fichier));
                    }
                }
            }
        }
    }

    for r in &m.redirections {
        if r.de.trim().is_empty() || r.de == r.vers {
            fautes.push(format!("redirection invalide : « {} » -> « {} »", r.de, r.vers));
        } else if !chemins.contains(&r.vers) {
            fautes.push(format!(
                "redirection vers une page absente : « {} » -> « {} »",
                r.de, r.vers
            ));
        }
    }

    fautes
}

#[cfg(test)]
mod tests {
    use super::*;

    fn exemple_valide() -> ManifestePublication {
        ManifestePublication {
            version: 1,
            origine: "https://maison.exemple.test".to_string(),
            base: "/maison/".to_string(),
            langue: "fr".to_string(),
            pages: vec![
                PagePubliee {
                    kind: TypePagePubliee::Accueil,
                    id: "accueil".to_string(),
                    chemin: String::new(),
                    fichier: "index.html".to_string(),
                    titre: "Maison Brume".to_string(),
                    description: "Boutique Maison Brume".to_string(),
                    canonique: "https://maison.exemple.test/maison/".to_string(),
                    ressources: vec![],
                    produit: None,
                },
                PagePubliee {
                    kind: TypePagePubliee::Produit,
                    id: "p01".to_string(),
                    chemin: "produits/alba/".to_string(),
                    fichier: "produits/alba/index.html".to_string(),
                    titre: "Alba · Maison Brume".to_string(),
                    description: "Chemise en lin.".to_string(),
                    canonique: "https://maison.exemple.test/maison/produits/alba/".to_string(),
                    ressources: vec!["assets/alba.webp".to_string()],
                    produit: Some(OffreProduitPubliee {
                        nom: "Alba".to_string(),
                        prix: 180.0,
                        devise: "EUR".to_string(),
                        en_stock: true,
                    }),
                },
            ],
            redirections: vec![RedirectionPubliee {
                de: "produits/ancienne-alba/".to_string(),
                vers: "produits/alba/".to_string(),
            }],
        }
    }

    #[test]
    fn accepte_un_manifeste_valide_et_aller_retour_json() {
        let m = exemple_valide();
        assert!(verifier_manifeste(&m).is_empty());
        let json = serde_json::to_string(&m).expect("sérialisation JSON");
        let relu: ManifestePublication = serde_json::from_str(&json).expect("relecture JSON");
        assert_eq!(m, relu);
    }

    #[test]
    fn refuse_un_champ_inconnu_et_les_collisions_ou_traversee() {
        let brut = r#"{"version":1,"origine":"https://a.test","base":"/","langue":"fr","pages":[],"inconnu":true}"#;
        assert!(serde_json::from_str::<ManifestePublication>(brut).is_err());

        let mut m = exemple_valide();
        m.pages[1].fichier = "../hors-dossier/index.html".to_string();
        assert!(verifier_manifeste(&m).iter().any(|e| e.contains("non sûr")));

        let mut m2 = exemple_valide();
        m2.pages.push(PagePubliee {
            fichier: "Produits/Alba/index.html".to_string(),
            chemin: "produits/alba-bis/".to_string(),
            canonique: "https://maison.exemple.test/maison/produits/alba-bis/".to_string(),
            ..m2.pages[1].clone()
        });
        assert!(verifier_manifeste(&m2).iter().any(|e| e.contains("collision")));
    }
}
