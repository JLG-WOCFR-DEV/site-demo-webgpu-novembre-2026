//! Outillage natif en ligne de commande pour Presse WebGPU.
//!
//! Commandes disponibles :
//! - `presse-cli verifier-registre [chemin]` : valide le cliché JSON du registre et les schémas de coque ;
//! - `presse-cli verifier-wgsl <lot.json | ->` : valide des modules WGSL via `naga` et vérifie les tailles de structures ;
//! - `presse-cli effets [categorie]` : liste les effets du registre ;
//! - `presse-cli effet <id>` : affiche le manifeste et la fiche d'un effet ;
//! - `presse-cli chercher <terme>` : recherche dans le registre ;
//! - `presse-cli valider-html [--json] <fichier.html...>` : valide des pages HTML ;
//! - `presse-cli verifier-site [--json] <dossier>` : vérifie un site multipage généré ;
//! - `presse-cli mcp` : démarre le serveur MCP natif (JSON-RPC 2.0 sur stdio).

mod mcp;
mod ressources;
mod site;
mod valider;

use std::collections::BTreeMap;
use std::fs;
use std::io::{self, Read};
use std::process::ExitCode;
use std::time::Instant;

use presse_schema::{ClicheRegistre, coque};
use presse_wgsl::valider_et_reflechir;
use serde::Deserialize;

const REGISTRE_EMBARQUE: &str = include_str!("../../presse-schema/fixtures/registre.json");

#[derive(Debug, Deserialize)]
struct ModuleWgsl {
    nom: String,
    source: String,
}

#[derive(Debug, Deserialize)]
struct LotWgsl {
    modules: Vec<ModuleWgsl>,
    #[serde(default)]
    tailles: BTreeMap<String, u32>,
}

fn lire_source(chemin: &str) -> Result<String, String> {
    if chemin == "-" {
        let mut tampon = String::new();
        io::stdin()
            .read_to_string(&mut tampon)
            .map_err(|e| format!("lecture de l'entrée standard impossible : {e}"))?;
        Ok(tampon)
    } else {
        fs::read_to_string(chemin).map_err(|e| format!("lecture de « {chemin} » impossible : {e}"))
    }
}

fn charger_registre_defaut() -> Result<ClicheRegistre, String> {
    let chemin = "crates/presse-schema/fixtures/registre.json";
    let brut = fs::read_to_string(chemin).unwrap_or_else(|_| REGISTRE_EMBARQUE.to_string());
    serde_json::from_str(&brut).map_err(|e| format!("registre invalide : {e}"))
}

fn verifier_registre(chemin: &str) -> Result<(), String> {
    let debut = Instant::now();
    let brut = lire_source(chemin)?;
    let cliche: ClicheRegistre =
        serde_json::from_str(&brut).map_err(|e| format!("cliché JSON invalide : {e}"))?;

    let mut erreurs = Vec::new();
    for (nom, schema) in &cliche.coques {
        for faute in coque::verifier_schema(schema) {
            erreurs.push(format!("coque « {nom} » : {faute}"));
        }
    }
    if !erreurs.is_empty() {
        return Err(erreurs.join("\n"));
    }

    let fiches = cliche.effets.iter().filter(|e| e.fiche.is_some()).count();
    println!(
        "Registre valide : {} effet(s), {} fiche(s), {} coque(s) ({:.1} ms).",
        cliche.effets.len(),
        fiches,
        cliche.coques.len(),
        debut.elapsed().as_secs_f64() * 1000.0
    );
    Ok(())
}

fn verifier_wgsl(chemin: &str) -> Result<(), String> {
    let debut = Instant::now();
    let brut = lire_source(chemin)?;
    let lot: LotWgsl =
        serde_json::from_str(&brut).map_err(|e| format!("lot WGSL JSON invalide : {e}"))?;

    let mut erreurs = Vec::new();
    let mut tailles_vues: BTreeMap<String, (u32, String)> = BTreeMap::new();
    let mut total_entrees = 0usize;

    for m in &lot.modules {
        match valider_et_reflechir(&m.source) {
            Ok(rapport) => {
                total_entrees += rapport.points_entree.len();
                for (nom_struct, disp) in rapport.structures {
                    // Seules les structures de tampons déclarées dans `tailles` doivent avoir
                    // une disposition identique d'un module à l'autre (les sorties locales comme `VsOut` varient).
                    if !lot.tailles.contains_key(&nom_struct) {
                        continue;
                    }
                    if let Some((prev_taille, prev_mod)) = tailles_vues.get(&nom_struct) {
                        if *prev_taille != disp.taille {
                            erreurs.push(format!(
                                "struct `{nom_struct}` : taille incohérente entre `{prev_mod}` ({prev_taille} o) et `{}` ({} o)",
                                m.nom, disp.taille
                            ));
                        }
                    } else {
                        tailles_vues.insert(nom_struct, (disp.taille, m.nom.clone()));
                    }
                }
            }
            Err(err) => erreurs.push(format!("module `{}` — {err}", m.nom)),
        }
    }

    let mut verifiees = 0usize;
    for (nom_struct, taille_attendue) in &lot.tailles {
        match tailles_vues.get(nom_struct) {
            None => erreurs.push(format!(
                "struct `{nom_struct}` attendue ({taille_attendue} o) introuvable dans les modules WGSL"
            )),
            Some((taille_reelle, module)) if taille_reelle != taille_attendue => {
                erreurs.push(format!(
                    "struct `{nom_struct}` (dans `{module}`) : attendu {taille_attendue} o, calculé {taille_reelle} o par naga"
                ));
            }
            Some(_) => verifiees += 1,
        }
    }

    if !erreurs.is_empty() {
        return Err(erreurs.join("\n"));
    }

    println!(
        "WGSL valide (naga) : {} module(s), {} point(s) d'entrée, {}/{} structure(s) vérifiée(s) ({:.1} ms).",
        lot.modules.len(),
        total_entrees,
        verifiees,
        lot.tailles.len(),
        debut.elapsed().as_secs_f64() * 1000.0
    );
    Ok(())
}

fn lister_effets(categorie: Option<&str>) -> Result<(), String> {
    let reg = charger_registre_defaut()?;
    for e in &reg.effets {
        let cat = serde_json::to_value(e.manifeste.categorie)
            .ok()
            .and_then(|v| v.as_str().map(String::from))
            .unwrap_or_default();
        if categorie.is_some_and(|c| c != cat) {
            continue;
        }
        println!("{:<16} {:<11} {}", e.manifeste.id, cat, e.manifeste.nom);
    }
    Ok(())
}

fn decrire_effet(id: &str) -> Result<(), String> {
    let reg = charger_registre_defaut()?;
    let trouve = reg
        .effets
        .iter()
        .find(|e| e.manifeste.id == id)
        .ok_or_else(|| format!("effet inconnu : « {id} »"))?;
    println!(
        "{}",
        serde_json::to_string_pretty(trouve).map_err(|e| e.to_string())?
    );
    Ok(())
}

fn chercher_registre(terme: &str) -> Result<(), String> {
    let reg = charger_registre_defaut()?;
    let q = terme.to_lowercase();
    let mut n = 0usize;
    for e in &reg.effets {
        if e.manifeste.id.to_lowercase().contains(&q)
            || e.manifeste.nom.to_lowercase().contains(&q)
            || e.manifeste.resume.to_lowercase().contains(&q)
            || e.manifeste
                .attributs
                .iter()
                .any(|a| a.to_lowercase().contains(&q))
        {
            println!("{:<16} {} — {}", e.manifeste.id, e.manifeste.nom, e.manifeste.resume);
            n += 1;
        }
    }
    if n == 0 {
        println!("Aucun effet pour « {terme} ».");
    }
    Ok(())
}

fn valider_html_cli(args: &[String]) -> Result<(), String> {
    let debut = Instant::now();
    let json = args.iter().any(|a| a == "--json");
    let fichiers: Vec<&String> = args.iter().filter(|a| *a != "--json").collect();
    if fichiers.is_empty() {
        return Err("indiquer au moins un fichier HTML à valider".to_string());
    }
    let reg = charger_registre_defaut()?;
    let mut rapports = Vec::new();
    let mut total_err = 0usize;
    let mut total_avert = 0usize;

    for f in &fichiers {
        let r = valider::valider_fichier(f, Some(&reg))?;
        total_err += r.erreurs;
        total_avert += r.avertissements;
        rapports.push(r);
    }

    if json {
        println!(
            "{}",
            serde_json::to_string_pretty(&rapports).map_err(|e| e.to_string())?
        );
    } else {
        for r in &rapports {
            for c in &r.constats {
                let tag = match c.gravite {
                    valider::Gravite::Erreur => "erreur",
                    valider::Gravite::Avertissement => "avert.",
                };
                println!("{}:{} [{}·{}] {}", r.fichier, c.ligne, tag, c.regle, c.message);
            }
        }
        println!(
            "{} page(s) : {} erreur(s), {} avertissement(s) ({:.1} ms).",
            rapports.len(),
            total_err,
            total_avert,
            debut.elapsed().as_secs_f64() * 1000.0
        );
    }

    if total_err > 0 {
        Err(format!("{total_err} erreur(s) détectée(s)"))
    } else {
        Ok(())
    }
}

fn usage() {
    eprintln!("Usage :");
    eprintln!("  presse-cli verifier-registre [crates/presse-schema/fixtures/registre.json]");
    eprintln!("  presse-cli verifier-wgsl <lot.json | ->");
    eprintln!("  presse-cli effets [categorie]");
    eprintln!("  presse-cli effet <id>");
    eprintln!("  presse-cli chercher <terme>");
    eprintln!("  presse-cli valider-html [--json] <fichier.html...>");
    eprintln!("  presse-cli verifier-site [--json] <dossier>");
    eprintln!("  presse-cli mcp");
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let res = match args.first().map(String::as_str) {
        Some("verifier-registre") => {
            let chemin = args
                .get(1)
                .map(String::as_str)
                .unwrap_or("crates/presse-schema/fixtures/registre.json");
            verifier_registre(chemin)
        }
        Some("verifier-wgsl") => match args.get(1) {
            Some(chemin) => verifier_wgsl(chemin),
            None => {
                usage();
                return ExitCode::from(2);
            }
        },
        Some("effets") => lister_effets(args.get(1).map(String::as_str)),
        Some("effet") => match args.get(1) {
            Some(id) => decrire_effet(id),
            None => {
                usage();
                return ExitCode::from(2);
            }
        },
        Some("chercher") => match args.get(1) {
            Some(terme) => chercher_registre(terme),
            None => {
                usage();
                return ExitCode::from(2);
            }
        },
        Some("valider-html") => valider_html_cli(&args[1..]),
        Some("verifier-site") => {
            let reg = charger_registre_defaut().ok();
            site::verifier_site_cli(&args[1..], reg.as_ref())
        }
        Some("mcp") => match charger_registre_defaut() {
            Ok(reg) => mcp::lancer_stdio(&reg),
            Err(e) => Err(e),
        },
        _ => {
            usage();
            return ExitCode::from(2);
        }
    };

    match res {
        Ok(()) => ExitCode::SUCCESS,
        Err(msg) => {
            eprintln!("Échec :\n{msg}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifie_le_registre_par_defaut() {
        let chemin = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../presse-schema/fixtures/registre.json"
        );
        verifier_registre(chemin).expect("le registre doit être valide");
    }
}
