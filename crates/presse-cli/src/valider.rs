//! Validateur HTML natif rapide pour Presse (`presse-cli valider-html`).
//!
//! Contrôle en quelques millisecondes la structure, l'accessibilité minimale
//! (`lang`, `<title>`, `alt` sur `<img>`), le mouvement statique (`transition: all`)
//! et les attributs Presse utilisés sur une page.

use std::collections::BTreeSet;
use std::fs;

use presse_schema::ClicheRegistre;
use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Gravite {
    Erreur,
    Avertissement,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Constat {
    pub gravite: Gravite,
    pub regle: &'static str,
    pub ligne: usize,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RapportPage {
    pub fichier: String,
    pub erreurs: usize,
    pub avertissements: usize,
    pub effets_detectes: Vec<String>,
    pub constats: Vec<Constat>,
}

/// Extrait les balises ouvrantes utiles hors commentaires, `<script>` et `<style>`.
fn parcourir_balises(html: &str, mut f: impl FnMut(&str, &str, usize)) {
    let bytes = html.as_bytes();
    let n = bytes.len();
    let mut i = 0usize;
    let mut ligne = 1usize;
    let mut dans_brut: Option<&'static str> = None;

    while i < n {
        if bytes[i] == b'\n' {
            ligne += 1;
            i += 1;
            continue;
        }
        if bytes[i] != b'<' {
            i += 1;
            continue;
        }
        // Commentaire HTML <!-- ... -->
        if html[i..].starts_with("<!--") {
            let fin = html[i + 4..].find("-->").map(|k| i + 4 + k + 3).unwrap_or(n);
            ligne += html[i..fin].bytes().filter(|&b| b == b'\n').count();
            i = fin;
            continue;
        }
        // Fin d'un bloc brut (<script> ou <style>)
        if let Some(fermant) = dans_brut {
            let suite = &html[i..];
            if suite.len() >= fermant.len() && suite[..fermant.len()].eq_ignore_ascii_case(fermant)
            {
                dans_brut = None;
                i += fermant.len();
                continue;
            }
            i += 1;
            continue;
        }

        // Trouver la fin '>' en respectant les guillemets d'attributs
        let debut = i;
        let ligne_balise = ligne;
        let mut j = i + 1;
        let mut guillemet: Option<u8> = None;
        while j < n {
            let b = bytes[j];
            if b == b'\n' {
                ligne += 1;
            }
            if let Some(g) = guillemet {
                if b == g {
                    guillemet = None;
                }
            } else if b == b'"' || b == b'\'' {
                guillemet = Some(b);
            } else if b == b'>' {
                j += 1;
                break;
            }
            j += 1;
        }

        let brut = &html[debut..j];
        let interieur = brut.trim_start_matches('<').trim_end_matches('>').trim();
        if let Some(nom) = interieur.split_whitespace().next() {
            let nom_propre = nom.trim_end_matches('/');
            let nom_min = nom_propre.to_ascii_lowercase();
            let reste = interieur[nom.len()..].trim();
            f(&nom_min, reste, ligne_balise);
            if nom_min == "script" && !interieur.ends_with('/') {
                dans_brut = Some("</script");
            } else if nom_min == "style" && !interieur.ends_with('/') {
                dans_brut = Some("</style");
            }
        }
        i = j;
    }
}

fn a_attribut(attributs: &str, cible: &str) -> bool {
    extraire_noms_attributs(attributs)
        .into_iter()
        .any(|nom| nom == cible)
}

fn extraire_noms_attributs(attributs: &str) -> Vec<String> {
    let mut noms = Vec::new();
    let bytes = attributs.as_bytes();
    let n = bytes.len();
    let mut i = 0usize;

    while i < n {
        while i < n && (bytes[i].is_ascii_whitespace() || bytes[i] == b'/') {
            i += 1;
        }
        if i >= n {
            break;
        }
        let deb = i;
        while i < n
            && !bytes[i].is_ascii_whitespace()
            && bytes[i] != b'='
            && bytes[i] != b'/'
            && bytes[i] != b'>'
        {
            i += 1;
        }
        if i > deb {
            noms.push(attributs[deb..i].to_ascii_lowercase());
        }
        while i < n && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i < n && bytes[i] == b'=' {
            i += 1;
            while i < n && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i < n && (bytes[i] == b'"' || bytes[i] == b'\'') {
                let g = bytes[i];
                i += 1;
                while i < n && bytes[i] != g {
                    i += 1;
                }
                if i < n {
                    i += 1;
                }
            } else {
                while i < n && !bytes[i].is_ascii_whitespace() && bytes[i] != b'>' {
                    i += 1;
                }
            }
        }
    }
    noms
}

/// Valide une source HTML et retourne un rapport structuré.
pub fn valider_source(fichier: &str, html: &str, registre: Option<&ClicheRegistre>) -> RapportPage {
    let mut constats = Vec::new();
    let mut a_doctype = false;
    let mut a_html = false;
    let mut a_lang = false;
    let mut a_title = false;
    let mut a_description = false;
    let mut attributs_data = BTreeSet::new();

    parcourir_balises(html, |nom, attrs, ligne| match nom {
        "!doctype" => a_doctype = true,
        "html" => {
            a_html = true;
            if a_attribut(attrs, "lang") {
                a_lang = true;
            }
            for a in extraire_noms_attributs(attrs) {
                if a.starts_with("data-") {
                    attributs_data.insert(a);
                }
            }
        }
        "title" => a_title = true,
        "meta" => {
            let min = attrs.to_ascii_lowercase();
            if min.contains("name=\"description\"") || min.contains("name='description'") {
                a_description = true;
            }
        }
        "img" => {
            if !a_attribut(attrs, "alt") {
                constats.push(Constat {
                    gravite: Gravite::Erreur,
                    regle: "image",
                    ligne,
                    message: "image <img> sans attribut alt".to_string(),
                });
            }
            for a in extraire_noms_attributs(attrs) {
                if a.starts_with("data-") {
                    attributs_data.insert(a);
                }
            }
        }
        _ if !nom.starts_with('/') && !nom.starts_with('!') => {
            for a in extraire_noms_attributs(attrs) {
                if a.starts_with("data-") {
                    attributs_data.insert(a);
                }
            }
        }
        _ => {}
    });

    if !a_doctype {
        constats.push(Constat {
            gravite: Gravite::Erreur,
            regle: "structure",
            ligne: 1,
            message: "<!doctype html> absent".to_string(),
        });
    }
    if a_html && !a_lang {
        constats.push(Constat {
            gravite: Gravite::Erreur,
            regle: "a11y",
            ligne: 1,
            message: "attribut lang absent sur <html>".to_string(),
        });
    }
    if !a_title {
        constats.push(Constat {
            gravite: Gravite::Erreur,
            regle: "structure",
            ligne: 1,
            message: "balise <title> absente".to_string(),
        });
    }
    if !a_description {
        constats.push(Constat {
            gravite: Gravite::Avertissement,
            regle: "structure",
            ligne: 1,
            message: "balise <meta name=\"description\"> absente".to_string(),
        });
    }

    // Détection statique rapide de `transition: all` dans les feuilles en ligne.
    for (idx, texte_ligne) in html.lines().enumerate() {
        let min = texte_ligne.to_ascii_lowercase();
        if min.contains("transition:") && min.contains(" all") {
            constats.push(Constat {
                gravite: Gravite::Avertissement,
                regle: "mouvement",
                ligne: idx + 1,
                message: "`transition: all` évité : nommer la propriété animée".to_string(),
            });
        }
    }

    // Effets du registre détectés sur la page.
    let mut effets_detectes = Vec::new();
    if let Some(reg) = registre {
        for e in &reg.effets {
            if let Some(principal) = e.manifeste.attributs.first()
                && attributs_data.contains(principal)
            {
                effets_detectes.push(e.manifeste.id.clone());
            }
        }
    }

    let erreurs = constats
        .iter()
        .filter(|c| c.gravite == Gravite::Erreur)
        .count();
    let avertissements = constats
        .iter()
        .filter(|c| c.gravite == Gravite::Avertissement)
        .count();

    RapportPage {
        fichier: fichier.to_string(),
        erreurs,
        avertissements,
        effets_detectes,
        constats,
    }
}

pub fn valider_fichier(chemin: &str, registre: Option<&ClicheRegistre>) -> Result<RapportPage, String> {
    let html =
        fs::read_to_string(chemin).map_err(|e| format!("lecture de « {chemin} » impossible : {e}"))?;
    Ok(valider_source(chemin, &html, registre))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detecte_les_erreurs_a11y_et_structure() {
        let html = "<html><head></head><body><img src=\"a.jpg\"></body></html>";
        let r = valider_source("test.html", html, None);
        assert_eq!(r.erreurs, 4); // doctype, lang, title, img sans alt
        assert!(r.constats.iter().any(|c| c.regle == "a11y"));
        assert!(r.constats.iter().any(|c| c.regle == "image"));
    }

    #[test]
    fn valide_une_page_conforme_et_detecte_les_effets() {
        let brut_reg = include_str!("../../presse-schema/fixtures/registre.json");
        let reg: ClicheRegistre = serde_json::from_str(brut_reg).unwrap();
        let html = r#"<!doctype html>
<html lang="fr">
  <head>
    <title>Essai</title>
    <meta name="description" content="Page de test" />
  </head>
  <body>
    <div data-goo><button data-verre>Action</button></div>
    <img src="photo.jpg" alt="Une photo" />
  </body>
</html>"#;
        let r = valider_source("essai.html", html, Some(&reg));
        assert_eq!(r.erreurs, 0);
        assert_eq!(r.avertissements, 0);
        assert!(r.effets_detectes.contains(&"goo".to_string()));
        assert!(r.effets_detectes.contains(&"verre".to_string()));
    }
}
