//! Outillage natif en ligne de commande pour Presse WebGPU.
//!
//! Commandes disponibles :
//! - `presse-cli verifier-registre [chemin]` : valide le cliché JSON du registre et les schémas de coque ;
//! - `presse-cli verifier-wgsl <lot.json | ->` : valide des modules WGSL via `naga` et vérifie les tailles de structures.

use std::collections::BTreeMap;
use std::fs;
use std::io::{self, Read};
use std::process::ExitCode;
use std::time::Instant;

use presse_schema::{ClicheRegistre, coque};
use presse_wgsl::valider_et_reflechir;
use serde::Deserialize;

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

fn usage() {
    eprintln!("Usage :");
    eprintln!("  presse-cli verifier-registre [crates/presse-schema/fixtures/registre.json]");
    eprintln!("  presse-cli verifier-wgsl <lot.json | ->");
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
