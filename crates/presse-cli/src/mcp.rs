//! Serveur MCP natif en Rust (JSON-RPC 2.0 sur stdio, délimité par des fins de ligne).
//!
//! Expose en lecture rapide les outils de Presse :
//! - `effets`       : liste les effets du registre (filtre optionnel par catégorie) ;
//! - `effet`        : manifeste + fiche complète d'un effet ;
//! - `chercher`     : recherche dans les noms, résumés, usages et attributs ;
//! - `valider_wgsl` : validation + réflexion WGSL via `naga` (sans pilote GPU) ;
//! - `valider_html` : validation structurelle et accessibilité d'une page HTML.

use std::io::{self, BufRead, Write};

use presse_schema::ClicheRegistre;
use presse_wgsl::valider_et_reflechir;
use serde_json::{Value, json};

use crate::valider;

const VERSION_PROTOCOLE: &str = "2025-06-18";

/// Liste des définitions d'outils MCP exposés.
fn definitions_outils() -> Value {
    json!([
        {
            "name": "effets",
            "description": "Liste les effets du registre Presse (filtre optionnel par catégorie).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "categorie": { "type": "string", "description": "Catégorie (texte, image, matiere, interface, transition, forme, dessin, page)." }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "effet",
            "description": "Retourne le manifeste et la fiche de paramètres complète d'un effet par son identifiant.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": { "type": "string", "description": "Identifiant de l'effet (ex. goo, verre, metal)." }
                },
                "required": ["id"],
                "additionalProperties": false
            }
        },
        {
            "name": "chercher",
            "description": "Recherche dans les effets du registre (nom, résumé, attributs data-*, catégorie).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "texte": { "type": "string", "description": "Terme recherché." }
                },
                "required": ["texte"],
                "additionalProperties": false
            }
        },
        {
            "name": "valider_wgsl",
            "description": "Valide une source WGSL via naga (sans pilote GPU) et renvoie ses points d'entrée et tailles de structures.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "source": { "type": "string", "description": "Code source WGSL à vérifier." }
                },
                "required": ["source"],
                "additionalProperties": false
            }
        },
        {
            "name": "valider_html",
            "description": "Valide la structure, l'accessibilité minimale et les effets Presse d'une source HTML ou d'un fichier.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "chemin": { "type": "string", "description": "Chemin d'un fichier HTML." },
                    "html": { "type": "string", "description": "Source HTML directe." }
                },
                "additionalProperties": false
            }
        }
    ])
}

fn appeler_outil(nom: &str, args: &Value, registre: &ClicheRegistre) -> Result<Value, String> {
    match nom {
        "effets" => {
            let filtre = args.get("categorie").and_then(Value::as_str);
            let liste: Vec<Value> = registre
                .effets
                .iter()
                .filter(|e| {
                    let Some(cat) = filtre else { return true };
                    serde_json::to_value(e.manifeste.categorie)
                        .ok()
                        .and_then(|v| v.as_str().map(|s| s == cat))
                        .unwrap_or(false)
                })
                .map(|e| {
                    json!({
                        "id": e.manifeste.id,
                        "nom": e.manifeste.nom,
                        "categorie": e.manifeste.categorie,
                        "rendu": e.manifeste.rendu,
                        "statut": e.manifeste.statut,
                        "resume": e.manifeste.resume,
                        "cout": e.manifeste.cout,
                    })
                })
                .collect();
            Ok(json!({ "total": liste.len(), "effets": liste }))
        }
        "effet" => {
            let id = args
                .get("id")
                .and_then(Value::as_str)
                .ok_or_else(|| "paramètre `id` requis".to_string())?;
            let trouve = registre
                .effets
                .iter()
                .find(|e| e.manifeste.id == id)
                .ok_or_else(|| format!("effet inconnu : « {id} »"))?;
            serde_json::to_value(trouve).map_err(|e| e.to_string())
        }
        "chercher" => {
            let terme = args
                .get("texte")
                .and_then(Value::as_str)
                .ok_or_else(|| "paramètre `texte` requis".to_string())?
                .to_lowercase();
            let resultats: Vec<Value> = registre
                .effets
                .iter()
                .filter(|e| {
                    e.manifeste.id.to_lowercase().contains(&terme)
                        || e.manifeste.nom.to_lowercase().contains(&terme)
                        || e.manifeste.resume.to_lowercase().contains(&terme)
                        || e.manifeste
                            .attributs
                            .iter()
                            .any(|a| a.to_lowercase().contains(&terme))
                })
                .map(|e| {
                    json!({
                        "id": e.manifeste.id,
                        "nom": e.manifeste.nom,
                        "resume": e.manifeste.resume,
                        "exemple": e.manifeste.exemple,
                    })
                })
                .collect();
            Ok(json!({ "total": resultats.len(), "resultats": resultats }))
        }
        "valider_wgsl" => {
            let src = args
                .get("source")
                .and_then(Value::as_str)
                .ok_or_else(|| "paramètre `source` requis".to_string())?;
            let rapport = valider_et_reflechir(src).map_err(|e| e.to_string())?;
            let structs: Vec<Value> = rapport
                .structures
                .values()
                .map(|s| {
                    json!({
                        "nom": s.nom,
                        "taille": s.taille,
                        "alignement": s.alignement,
                        "champs": s.champs.iter().map(|c| json!({ "nom": c.nom, "decalage": c.decalage })).collect::<Vec<_>>()
                    })
                })
                .collect();
            Ok(json!({
                "valide": true,
                "pointsEntree": rapport.points_entree,
                "structures": structs
            }))
        }
        "valider_html" => {
            let rapport = if let Some(html) = args.get("html").and_then(Value::as_str) {
                valider::valider_source("<memoire>", html, Some(registre))
            } else if let Some(chemin) = args.get("chemin").and_then(Value::as_str) {
                valider::valider_fichier(chemin, Some(registre))?
            } else {
                return Err("fournir `chemin` ou `html`".to_string());
            };
            serde_json::to_value(rapport).map_err(|e| e.to_string())
        }
        _ => Err(format!("outil inconnu : « {nom} »")),
    }
}

/// Traite une requête JSON-RPC 2.0 et retourne éventuellement la réponse à émettre.
pub fn traiter_requete(req: &Value, registre: &ClicheRegistre) -> Option<Value> {
    let id = req.get("id").cloned();
    let methode = req.get("method").and_then(Value::as_str).unwrap_or("");
    let params = req.get("params").cloned().unwrap_or_else(|| json!({}));

    // Les notifications (sans `id`) n'attendent pas de réponse.
    let id = id?;

    let reponse = match methode {
        "initialize" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": VERSION_PROTOCOLE,
                "capabilities": { "tools": {} },
                "serverInfo": { "name": "presse-cli", "version": env!("CARGO_PKG_VERSION") }
            }
        }),
        "ping" => json!({ "jsonrpc": "2.0", "id": id, "result": {} }),
        "tools/list" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": { "tools": definitions_outils() }
        }),
        "tools/call" => {
            let nom = params.get("name").and_then(Value::as_str).unwrap_or("");
            let args = params
                .get("arguments")
                .cloned()
                .unwrap_or_else(|| json!({}));
            match appeler_outil(nom, &args, registre) {
                Ok(data) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {
                        "content": [{ "type": "text", "text": serde_json::to_string_pretty(&data).unwrap_or_default() }],
                        "structuredContent": data,
                        "isError": false
                    }
                }),
                Err(msg) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {
                        "content": [{ "type": "text", "text": msg }],
                        "isError": true
                    }
                }),
            }
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": -32601, "message": format!("méthode inconnue : {methode}") }
        }),
    };
    Some(reponse)
}

/// Lance la boucle stdio du serveur MCP.
pub fn lancer_stdio(registre: &ClicheRegistre) -> Result<(), String> {
    let stdin = io::stdin();
    let mut stdout = io::stdout().lock();
    for ligne in stdin.lock().lines() {
        let ligne = ligne.map_err(|e| format!("lecture stdio impossible : {e}"))?;
        let propre = ligne.trim();
        if propre.is_empty() {
            continue;
        }
        let req: Value = match serde_json::from_str(propre) {
            Ok(v) => v,
            Err(e) => {
                let err = json!({
                    "jsonrpc": "2.0",
                    "id": Value::Null,
                    "error": { "code": -32700, "message": format!("JSON invalide : {e}") }
                });
                let _ = writeln!(stdout, "{err}");
                let _ = stdout.flush();
                continue;
            }
        };
        if let Some(rep) = traiter_requete(&req, registre) {
            writeln!(stdout, "{rep}").map_err(|e| format!("écriture stdio impossible : {e}"))?;
            stdout
                .flush()
                .map_err(|e| format!("vidage stdio impossible : {e}"))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn registre_test() -> ClicheRegistre {
        let brut = include_str!("../../presse-schema/fixtures/registre.json");
        serde_json::from_str(brut).unwrap()
    }

    #[test]
    fn mcp_initialize_list_et_appels() {
        let reg = registre_test();

        let init = traiter_requete(&json!({"jsonrpc":"2.0","id":1,"method":"initialize"}), &reg)
            .expect("réponse initialize");
        assert_eq!(init["result"]["serverInfo"]["name"], "presse-cli");

        let liste = traiter_requete(&json!({"jsonrpc":"2.0","id":2,"method":"tools/list"}), &reg)
            .expect("réponse tools/list");
        assert_eq!(liste["result"]["tools"].as_array().unwrap().len(), 5);

        let cherche = traiter_requete(
            &json!({
                "jsonrpc":"2.0",
                "id":3,
                "method":"tools/call",
                "params": { "name": "chercher", "arguments": { "texte": "verre" } }
            }),
            &reg,
        )
        .expect("réponse chercher");
        assert_eq!(cherche["result"]["isError"], false);
        assert!(cherche["result"]["structuredContent"]["total"].as_u64().unwrap() >= 1);

        let wgsl = traiter_requete(
            &json!({
                "jsonrpc":"2.0",
                "id":4,
                "method":"tools/call",
                "params": {
                    "name": "valider_wgsl",
                    "arguments": {
                        "source": "struct U { a: vec4f }; @group(0) @binding(0) var<uniform> u: U; @vertex fn vs() -> @builtin(position) vec4f { return u.a; }"
                    }
                }
            }),
            &reg,
        )
        .expect("réponse valider_wgsl");
        assert_eq!(wgsl["result"]["isError"], false);
        assert_eq!(wgsl["result"]["structuredContent"]["structures"][0]["taille"], 16);
    }
}
