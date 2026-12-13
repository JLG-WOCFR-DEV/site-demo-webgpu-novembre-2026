//! Vérification native d'un site multipage généré (`presse-cli verifier-site <dossier>`).
//!
//! Contrôle le manifeste `manifeste.json`, la validité HTML de chaque page,
//! la résolution des liens internes relatifs, les URL canoniques, `sitemap.xml`
//! et la cohérence des données structurées JSON-LD `Product` avec le manifeste.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use presse_schema::ClicheRegistre;
use presse_schema::publication::{ManifestePublication, TypePagePubliee, verifier_manifeste};
use serde::Serialize;

use crate::valider;

#[derive(Debug, Serialize)]
pub struct RapportSite {
    pub dossier: String,
    pub pages: usize,
    pub liens_internes: usize,
    pub erreurs: Vec<String>,
    pub duree_ms: f64,
}

fn dechaper_html(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
}

/// Lit un attribut `nom="valeur"` ou `nom='valeur'` dans le contenu d'une balise ouvrante.
fn lire_attribut(balise: &str, nom_cible: &str) -> Option<String> {
    let bytes = balise.as_bytes();
    let n = bytes.len();
    let mut i = 0usize;

    // Sauter le nom de la balise.
    while i < n && !bytes[i].is_ascii_whitespace() && bytes[i] != b'>' && bytes[i] != b'/' {
        i += 1;
    }

    while i < n {
        while i < n && (bytes[i].is_ascii_whitespace() || bytes[i] == b'/' || bytes[i] == b'>') {
            i += 1;
        }
        if i >= n {
            break;
        }
        let deb_nom = i;
        while i < n && !bytes[i].is_ascii_whitespace() && bytes[i] != b'=' && bytes[i] != b'>' {
            i += 1;
        }
        let nom = &balise[deb_nom..i];
        while i < n && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        let mut valeur = String::new();
        if i < n && bytes[i] == b'=' {
            i += 1;
            while i < n && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i < n && (bytes[i] == b'"' || bytes[i] == b'\'') {
                let q = bytes[i];
                i += 1;
                let deb_val = i;
                while i < n && bytes[i] != q {
                    i += 1;
                }
                valeur = dechaper_html(&balise[deb_val..i]);
                if i < n {
                    i += 1;
                }
            } else {
                let deb_val = i;
                while i < n && !bytes[i].is_ascii_whitespace() && bytes[i] != b'>' {
                    i += 1;
                }
                valeur = dechaper_html(&balise[deb_val..i]);
            }
        }
        if nom.eq_ignore_ascii_case(nom_cible) {
            return Some(valeur);
        }
    }
    None
}

/// Parcourt les balises ouvrantes hors commentaires, `<script>` et `<style>`.
fn collecter_balises_et_jsonld(
    html: &str,
) -> (Vec<String>, Vec<String>, Vec<String>) {
    let mut canoniques = Vec::new();
    let mut hrefs = Vec::new();
    let mut jsonlds = Vec::new();

    let bytes = html.as_bytes();
    let n = bytes.len();
    let mut i = 0usize;

    while i < n {
        if bytes[i] != b'<' {
            i += 1;
            continue;
        }
        if html[i..].starts_with("<!--") {
            let fin = html[i + 4..].find("-->").map(|k| i + 4 + k + 3).unwrap_or(n);
            i = fin;
            continue;
        }
        let debut = i;
        let mut j = i + 1;
        let mut guillemet: Option<u8> = None;
        while j < n {
            let b = bytes[j];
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
        let interieur = html[debut..j]
            .trim_start_matches('<')
            .trim_end_matches('>')
            .trim();
        let nom = interieur
            .split_whitespace()
            .next()
            .unwrap_or("")
            .trim_end_matches('/')
            .to_ascii_lowercase();

        if nom == "script" {
            let est_ld = lire_attribut(interieur, "type")
                .is_some_and(|t| t.trim().eq_ignore_ascii_case("application/ld+json"));
            let reste = &html[j..];
            let fin_script = reste
                .to_ascii_lowercase()
                .find("</script>")
                .map(|k| j + k)
                .unwrap_or(n);
            if est_ld {
                jsonlds.push(html[j..fin_script].trim().to_string());
            }
            i = (fin_script + "</script>".len()).min(n);
            continue;
        }
        if nom == "style" {
            let reste = &html[j..];
            let fin_style = reste
                .to_ascii_lowercase()
                .find("</style>")
                .map(|k| j + k + "</style>".len())
                .unwrap_or(n);
            i = fin_style;
            continue;
        }

        if nom == "link"
            && lire_attribut(interieur, "rel")
                .is_some_and(|r| r.split_whitespace().any(|w| w.eq_ignore_ascii_case("canonical")))
            && let Some(h) = lire_attribut(interieur, "href")
        {
            canoniques.push(h);
        } else if nom == "a"
            && let Some(h) = lire_attribut(interieur, "href")
        {
            hrefs.push(h);
        }

        i = j;
    }

    (canoniques, hrefs, jsonlds)
}

/// Résout un `href` interne relatif depuis `fichier_source` (ex. `produits/alba/index.html`)
/// vers un chemin relatif disque dans le site généré.
fn resoudre_lien_interne(
    fichier_source: &str,
    href: &str,
    base_url: &str,
) -> Result<Option<String>, String> {
    let h = href.trim();
    if h.is_empty()
        || h.starts_with('#')
        || h.starts_with("http://")
        || h.starts_with("https://")
        || h.starts_with("mailto:")
        || h.starts_with("tel:")
        || h.starts_with("data:")
    {
        return Ok(None);
    }

    let sans_ancre = h.split('#').next().unwrap_or("").split('?').next().unwrap_or("");
    if sans_ancre.is_empty() {
        return Ok(None);
    }

    let mut segments: Vec<&str> = Vec::new();
    if let Some(reste) = sans_ancre.strip_prefix('/') {
        let base_sans_slash = base_url.trim_start_matches('/');
        if !base_sans_slash.is_empty() {
            if let Some(apres_base) = reste.strip_prefix(base_sans_slash) {
                for seg in apres_base.split('/') {
                    if seg.is_empty() || seg == "." {
                        continue;
                    }
                    if seg == ".." {
                        return Err(format!("lien sortant de la racine : « {href} »"));
                    }
                    segments.push(seg);
                }
            } else {
                return Err(format!(
                    "lien absolu hors de la base « {base_url} » : « {href} »"
                ));
            }
        } else {
            for seg in reste.split('/') {
                if seg.is_empty() || seg == "." {
                    continue;
                }
                if seg == ".." {
                    return Err(format!("lien sortant de la racine : « {href} »"));
                }
                segments.push(seg);
            }
        }
    } else {
        if let Some((parent, _)) = fichier_source.rsplit_once('/') {
            for seg in parent.split('/') {
                if !seg.is_empty() {
                    segments.push(seg);
                }
            }
        }
        for seg in sans_ancre.split('/') {
            if seg.is_empty() || seg == "." {
                continue;
            }
            if seg == ".." {
                if segments.pop().is_none() {
                    return Err(format!(
                        "lien relatif remontant hors de la racine depuis « {fichier_source} » : « {href} »"
                    ));
                }
            } else {
                segments.push(seg);
            }
        }
    }

    let mut resultat = segments.join("/");
    if resultat.is_empty() || sans_ancre.ends_with('/') {
        if !resultat.is_empty() {
            resultat.push('/');
        }
        resultat.push_str("index.html");
    }
    Ok(Some(resultat))
}

/// Vérifie un dossier de site multipage complet et renvoie le rapport structuré.
pub fn analyser_site(dossier: &Path, registre: Option<&ClicheRegistre>) -> Result<RapportSite, String> {
    let debut = Instant::now();
    let chemin_manifeste = dossier.join("manifeste.json");
    let brut_manifeste = fs::read_to_string(&chemin_manifeste)
        .map_err(|e| format!("lecture de « {} » impossible : {e}", chemin_manifeste.display()))?;
    let manifeste: ManifestePublication = serde_json::from_str(&brut_manifeste)
        .map_err(|e| format!("manifeste.json invalide : {e}"))?;

    let mut erreurs = verifier_manifeste(&manifeste);
    let mut liens_internes = 0usize;

    // Vérifier sitemap.xml.
    let chemin_sitemap = dossier.join("sitemap.xml");
    match fs::read_to_string(&chemin_sitemap) {
        Err(e) => erreurs.push(format!("sitemap.xml manquant ou illisible : {e}")),
        Ok(sitemap) => {
            for p in &manifeste.pages {
                let balise = format!("<loc>{}</loc>", p.canonique);
                if !sitemap.contains(&balise) {
                    erreurs.push(format!(
                        "sitemap.xml ne contient pas la canonique « {} »",
                        p.canonique
                    ));
                }
            }
            if sitemap.contains("404.html") {
                erreurs.push("sitemap.xml ne doit pas contenir 404.html".to_string());
            }
        }
    }

    // Vérifier chaque page déclarée dans le manifeste.
    for page in &manifeste.pages {
        let chemin_fichier: PathBuf = dossier.join(&page.fichier);
        let html = match fs::read_to_string(&chemin_fichier) {
            Ok(h) => h,
            Err(e) => {
                erreurs.push(format!(
                    "page absente « {} » : {e}",
                    page.fichier
                ));
                continue;
            }
        };

        // Validation HTML via le validateur natif.
        match valider::valider_fichier(&chemin_fichier.to_string_lossy(), registre) {
            Ok(r) => {
                for c in r.constats {
                    if c.gravite == valider::Gravite::Erreur {
                        erreurs.push(format!(
                            "{}:{} [{}] {}",
                            page.fichier, c.ligne, c.regle, c.message
                        ));
                    }
                }
            }
            Err(e) => erreurs.push(format!("validation HTML impossible pour « {} » : {e}", page.fichier)),
        }

        let (canoniques, hrefs, jsonlds) = collecter_balises_et_jsonld(&html);

        // Vérifier la balise <link rel="canonical">.
        if canoniques.len() != 1 {
            erreurs.push(format!(
                "« {} » doit avoir exactement une balise <link rel=\"canonical\"> (trouvé {})",
                page.fichier,
                canoniques.len()
            ));
        } else if canoniques[0] != page.canonique {
            erreurs.push(format!(
                "canonique HTML divergente dans « {} » : attendu « {} », trouvé « {} »",
                page.fichier, page.canonique, canoniques[0]
            ));
        }

        // Vérifier tous les liens internes.
        for href in &hrefs {
            if href == "#haut"
                || href.starts_with("#apercu-")
                || href.starts_with("#collection-")
                || href.starts_with("#fiche-")
            {
                erreurs.push(format!(
                    "lien fragment mono-page interdit dans « {} » : « {href} »",
                    page.fichier
                ));
                continue;
            }
            match resoudre_lien_interne(&page.fichier, href, &manifeste.base) {
                Ok(Some(cible)) => {
                    liens_internes += 1;
                    let chemin_cible = dossier.join(&cible);
                    if !chemin_cible.is_file() {
                        erreurs.push(format!(
                            "lien interne mort dans « {} » : « {href} » (cible absente : {cible})",
                            page.fichier
                        ));
                    }
                }
                Ok(None) => {}
                Err(e) => erreurs.push(format!("« {} » : {e}", page.fichier)),
            }
        }

        // Pour les fiches produit : vérifier le JSON-LD Product par rapport au manifeste.
        if page.kind == TypePagePubliee::Produit
            && let Some(offre) = &page.produit
        {
            let mut trouve_produit = false;
            for bloc in &jsonlds {
                match serde_json::from_str::<serde_json::Value>(bloc) {
                    Err(e) => erreurs.push(format!(
                        "JSON-LD invalide dans « {} » : {e}",
                        page.fichier
                    )),
                    Ok(val) => {
                        if val.get("@type").and_then(|v| v.as_str()) == Some("Product") {
                            trouve_produit = true;
                            let offers = val.get("offers");
                            let prix_ld = offers
                                .and_then(|o| o.get("price"))
                                .and_then(|v| v.as_str())
                                .and_then(|s| s.parse::<f64>().ok());
                            let devise_ld = offers
                                .and_then(|o| o.get("priceCurrency"))
                                .and_then(|v| v.as_str());
                            let url_ld = offers
                                .and_then(|o| o.get("url"))
                                .and_then(|v| v.as_str());
                            let dispo_ld = offers
                                .and_then(|o| o.get("availability"))
                                .and_then(|v| v.as_str());

                            if prix_ld.is_none_or(|p| (p - offre.prix).abs() > 1e-6) {
                                erreurs.push(format!(
                                    "prix JSON-LD divergent dans « {} » : manifeste {}, JSON-LD {:?}",
                                    page.fichier, offre.prix, prix_ld
                                ));
                            }
                            if devise_ld != Some(offre.devise.as_str()) {
                                erreurs.push(format!(
                                    "devise JSON-LD divergente dans « {} » : manifeste « {} », JSON-LD {:?}",
                                    page.fichier, offre.devise, devise_ld
                                ));
                            }
                            if url_ld != Some(page.canonique.as_str()) {
                                erreurs.push(format!(
                                    "URL JSON-LD divergente dans « {} » : attendu « {} », trouvé {:?}",
                                    page.fichier, page.canonique, url_ld
                                ));
                            }
                            let attendu_dispo = if offre.en_stock {
                                "https://schema.org/InStock"
                            } else {
                                "https://schema.org/OutOfStock"
                            };
                            if dispo_ld != Some(attendu_dispo) {
                                erreurs.push(format!(
                                    "disponibilité JSON-LD divergente dans « {} » : attendu « {} », trouvé {:?}",
                                    page.fichier, attendu_dispo, dispo_ld
                                ));
                            }
                        }
                    }
                }
            }
            if !trouve_produit {
                erreurs.push(format!(
                    "aucun bloc JSON-LD Product dans la fiche « {} »",
                    page.fichier
                ));
            }
        }
    }

    Ok(RapportSite {
        dossier: dossier.display().to_string(),
        pages: manifeste.pages.len(),
        liens_internes,
        erreurs,
        duree_ms: debut.elapsed().as_secs_f64() * 1000.0,
    })
}

pub fn verifier_site_cli(args: &[String], registre: Option<&ClicheRegistre>) -> Result<(), String> {
    let json = args.iter().any(|a| a == "--json");
    let dossier = args
        .iter()
        .find(|a| *a != "--json")
        .ok_or_else(|| "indiquer le dossier du site à vérifier".to_string())?;

    let rapport = analyser_site(Path::new(dossier), registre)?;
    if json {
        println!(
            "{}",
            serde_json::to_string_pretty(&rapport).map_err(|e| e.to_string())?
        );
    } else if rapport.erreurs.is_empty() {
        println!(
            "Site valide : {} page(s), {} lien(s) interne(s) vérifié(s) ({:.1} ms).",
            rapport.pages, rapport.liens_internes, rapport.duree_ms
        );
    } else {
        for e in &rapport.erreurs {
            println!("erreur : {e}");
        }
    }

    if rapport.erreurs.is_empty() {
        Ok(())
    } else {
        Err(format!("{} erreur(s) dans le site", rapport.erreurs.len()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn dossier_temp(nom: &str) -> PathBuf {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("horloge")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("presse-site-{nom}-{ts}"));
        fs::create_dir_all(&dir).expect("créer dossier temp");
        dir
    }

    fn ecrire_site_valide(dir: &Path) {
        fs::create_dir_all(dir.join("produits/alba")).expect("dir produit");
        let manifeste = r#"{
  "version": 1,
  "origine": "https://maison.exemple.test",
  "base": "/maison/",
  "langue": "fr",
  "pages": [
    {
      "type": "accueil",
      "id": "accueil",
      "chemin": "",
      "fichier": "index.html",
      "titre": "Maison",
      "description": "Accueil Maison",
      "canonique": "https://maison.exemple.test/maison/",
      "ressources": []
    },
    {
      "type": "produit",
      "id": "p01",
      "chemin": "produits/alba/",
      "fichier": "produits/alba/index.html",
      "titre": "Alba · Maison",
      "description": "Chemise Alba",
      "canonique": "https://maison.exemple.test/maison/produits/alba/",
      "ressources": [],
      "produit": { "nom": "Alba", "prix": 180, "devise": "EUR", "enStock": true }
    }
  ],
  "redirections": []
}"#;
        fs::write(dir.join("manifeste.json"), manifeste).unwrap();
        fs::write(
            dir.join("sitemap.xml"),
            "<urlset><url><loc>https://maison.exemple.test/maison/</loc></url><url><loc>https://maison.exemple.test/maison/produits/alba/</loc></url></urlset>",
        )
        .unwrap();
        fs::write(
            dir.join("index.html"),
            r#"<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Maison</title><link rel="canonical" href="https://maison.exemple.test/maison/"></head><body><main><h1>Maison</h1><a href="produits/alba/">Alba</a></main></body></html>"#,
        )
        .unwrap();
        fs::write(
            dir.join("produits/alba/index.html"),
            r#"<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Alba · Maison</title><link rel="canonical" href="https://maison.exemple.test/maison/produits/alba/"><script type="application/ld+json">{"@type":"Product","name":"Alba","offers":{"url":"https://maison.exemple.test/maison/produits/alba/","priceCurrency":"EUR","price":"180","availability":"https://schema.org/InStock"}}</script></head><body><main><h1>Alba</h1><a href="../../">Accueil</a></main></body></html>"#,
        )
        .unwrap();
    }

    #[test]
    fn valide_un_site_sain() {
        let dir = dossier_temp("valide");
        ecrire_site_valide(&dir);
        let r = analyser_site(&dir, None).expect("analyse");
        assert!(r.erreurs.is_empty(), "erreurs inattendues : {:?}", r.erreurs);
        assert_eq!(r.pages, 2);
        assert_eq!(r.liens_internes, 2);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn detecte_lien_mort_canonique_doublon_et_prix_divergent() {
        let dir = dossier_temp("casse");
        ecrire_site_valide(&dir);
        // Casser un lien interne sur index.html
        fs::write(
            dir.join("index.html"),
            r#"<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Maison</title><link rel="canonical" href="https://maison.exemple.test/maison/maison/"></head><body><main><h1>Maison</h1><a href="produits/introuvable/">Mort</a></main></body></html>"#,
        )
        .unwrap();
        // Casser le prix JSON-LD dans la fiche produit
        fs::write(
            dir.join("produits/alba/index.html"),
            r#"<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Alba · Maison</title><link rel="canonical" href="https://maison.exemple.test/maison/produits/alba/"><script type="application/ld+json">{"@type":"Product","name":"Alba","offers":{"url":"https://maison.exemple.test/maison/produits/alba/","priceCurrency":"EUR","price":"999","availability":"https://schema.org/InStock"}}</script></head><body><main><h1>Alba</h1><a href="../../">Accueil</a></main></body></html>"#,
        )
        .unwrap();

        let r = analyser_site(&dir, None).expect("analyse");
        assert!(r.erreurs.iter().any(|e| e.contains("lien interne mort")));
        assert!(r.erreurs.iter().any(|e| e.contains("canonique HTML divergente")));
        assert!(r.erreurs.iter().any(|e| e.contains("prix JSON-LD divergent")));
        let _ = fs::remove_dir_all(&dir);
    }
}
