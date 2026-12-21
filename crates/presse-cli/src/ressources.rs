//! Recensement des ressources d'une page générée (Lot 23a) : le pendant de `src/vitrine/ressources.ts`.
//! Les deux doivent reconnaître les mêmes attributs ; les liens de navigation n'en font pas partie.

use crate::site::lire_attribut;

const ATTRIBUTS_PARTAGE: [&str; 8] = [
    "og:image",
    "og:image:url",
    "og:image:secure_url",
    "og:video",
    "og:video:url",
    "og:audio",
    "og:audio:url",
    "twitter:image",
];
const RELS: [&str; 7] = [
    "stylesheet",
    "icon",
    "apple-touch-icon",
    "mask-icon",
    "manifest",
    "preload",
    "modulepreload",
];

/// Les adresses d'un `srcset` : une adresse peut contenir une virgule (`data:`), jamais d'espace.
pub fn adresses_srcset(valeur: &str) -> Vec<String> {
    let mut sortie = Vec::new();
    let mut reste = valeur;
    loop {
        reste = reste.trim_start_matches(|c: char| c.is_whitespace() || c == ',');
        if reste.is_empty() {
            return sortie;
        }
        let fin = reste.find(char::is_whitespace).unwrap_or(reste.len());
        let brut = &reste[..fin];
        let url = brut.trim_end_matches(',');
        if !url.is_empty() {
            sortie.push(url.to_string());
        }
        reste = &reste[fin..];
        if url == brut {
            reste = reste.find(',').map_or("", |k| &reste[k..]);
        }
    }
}

/// Les adresses d'une feuille CSS : `url(…)` et `@import "…"`, hors commentaires.
pub fn adresses_css(css: &str) -> Vec<String> {
    let mut propre = String::with_capacity(css.len());
    let mut reste = css;
    while let Some(k) = reste.find("/*") {
        propre.push_str(&reste[..k]);
        reste = reste[k + 2..].find("*/").map_or("", |f| &reste[k + 2 + f + 2..]);
    }
    propre.push_str(reste);

    let minuscule = propre.to_ascii_lowercase();
    let mut sortie = Vec::new();
    for (motif, fermeture) in [("url(", Some(')')), ("@import", None)] {
        let mut i = 0usize;
        while let Some(k) = minuscule[i..].find(motif) {
            let debut = i + k + motif.len();
            let apres = propre[debut..].trim_start();
            i = debut;
            let url = match (apres.chars().next(), fermeture) {
                (Some(g @ ('"' | '\'')), _) => apres[1..].find(g).map(|f| &apres[1..1 + f]),
                (_, Some(f)) => apres.find(f).map(|x| apres[..x].trim()),
                _ => None,
            };
            if let Some(u) = url.filter(|u| !u.is_empty()) {
                sortie.push(u.to_string());
            }
        }
    }
    sortie
}

/// Les champs `image` d'un bloc JSON-LD.
pub fn adresses_json_ld(valeur: &serde_json::Value, sortie: &mut Vec<String>) {
    match valeur {
        serde_json::Value::Array(a) => a.iter().for_each(|v| adresses_json_ld(v, sortie)),
        serde_json::Value::Object(o) => {
            for (cle, v) in o {
                match v {
                    serde_json::Value::String(s) if cle == "image" => sortie.push(s.clone()),
                    serde_json::Value::Array(a) if cle == "image" => {
                        sortie.extend(a.iter().filter_map(|x| x.as_str()).map(str::to_string));
                    }
                    _ if cle == "image" => {}
                    _ => adresses_json_ld(v, sortie),
                }
            }
        }
        _ => {}
    }
}

/// Toutes les adresses de ressources d'une page HTML (le JSON-LD se lit à part).
pub fn adresses_html(html: &str) -> Vec<String> {
    let mut sortie = Vec::new();
    let octets = html.as_bytes();
    let n = octets.len();
    let mut i = 0usize;
    while i < n {
        if octets[i] != b'<' {
            i += 1;
            continue;
        }
        if html[i..].starts_with("<!--") {
            i = html[i + 4..].find("-->").map_or(n, |k| i + 4 + k + 3);
            continue;
        }
        if !octets.get(i + 1).is_some_and(u8::is_ascii_alphabetic) {
            i += 1;
            continue;
        }
        let mut j = i + 1;
        let mut guillemet: Option<u8> = None;
        while j < n {
            match (guillemet, octets[j]) {
                (Some(g), b) if b == g => guillemet = None,
                (None, b @ (b'"' | b'\'')) => guillemet = Some(b),
                (None, b'>') => break,
                _ => {}
            }
            j += 1;
        }
        let balise = html[i + 1..j].trim_end_matches('/').trim();
        i = (j + 1).min(n);
        let nom = balise.split_whitespace().next().unwrap_or("").to_ascii_lowercase();
        lire_balise(&nom, balise, &mut sortie);
        if nom == "script" || nom == "style" {
            let fermeture = format!("</{nom}");
            let fin = html[i..].to_ascii_lowercase().find(&fermeture).map_or(n, |k| i + k);
            if nom == "style" {
                sortie.extend(adresses_css(&html[i..fin]));
            }
            i = fin;
        }
    }
    sortie
}

fn lire_balise(nom: &str, balise: &str, sortie: &mut Vec<String>) {
    let lire = |attribut: &str| lire_attribut(balise, attribut).filter(|v| !v.trim().is_empty());
    if nom != "a" {
        sortie.extend(lire("src"));
    }
    sortie.extend(lire("poster"));
    for attribut in ["srcset", "imagesrcset"] {
        if let Some(v) = lire(attribut) {
            sortie.extend(adresses_srcset(&v));
        }
    }
    match nom {
        "object" => sortie.extend(lire("data")),
        "link" if lire("rel").is_some_and(|r| r.split_whitespace().any(|m| RELS.iter().any(|x| m.eq_ignore_ascii_case(x)))) => {
            sortie.extend(lire("href"));
        }
        "image" | "use" => {
            sortie.extend(lire("href"));
            sortie.extend(lire("xlink:href"));
        }
        "meta" if lire("property").or_else(|| lire("name")).is_some_and(|p| ATTRIBUTS_PARTAGE.iter().any(|x| p.eq_ignore_ascii_case(x))) => {
            sortie.extend(lire("content"));
        }
        _ => {}
    }
    if let Some(style) = lire("style") {
        sortie.extend(adresses_css(&style));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_les_srcset_avec_virgules_dans_une_adresse() {
        assert_eq!(adresses_srcset("a.jpg 600w, b.jpg 1200w"), ["a.jpg", "b.jpg"]);
        assert_eq!(adresses_srcset("data:image/gif;base64,R0 1x,b.jpg 2x"), ["data:image/gif;base64,R0", "b.jpg"]);
        assert_eq!(adresses_srcset("a.jpg, b.jpg"), ["a.jpg", "b.jpg"]);
    }

    #[test]
    fn lit_les_feuilles_hors_commentaires() {
        assert_eq!(
            adresses_css("/* url(non.png) */ @import 'b.css'; a { background: URL( \"c d.png\" ), url(e.png) }"),
            ["c d.png", "e.png", "b.css"]
        );
    }

    #[test]
    fn ignore_liens_commentaires_et_scripts() {
        let html = r##"<a href="x/">x</a><!-- <img src="non.jpg"> --><script>const s = '<img src="non.jpg">';</script><svg><use href="#i"/></svg><p style="background:url(f.png)">1 < 2</p><link rel="canonical" href="https://a.test/"><link rel="preload" href="g.woff2">"##;
        assert_eq!(adresses_html(html), ["#i", "f.png", "g.woff2"]);
    }
}
