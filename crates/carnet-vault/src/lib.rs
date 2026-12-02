//! Sauvegarde chiffrée par phrase (carnet-sync::vault), pour la coquille web.
//!
//! Module à part : Argon2id et XChaCha20-Poly1305 ne pèsent sur le démarrage de personne, ils ne sont
//! chargés qu'à l'export ou à l'import d'une sauvegarde chiffrée. L'aléa vient de l'hôte
//! (`crypto.getRandomValues`), passé en argument : 40 octets (sel et nonce).

use carnet_sync::keys::Rng;
use carnet_sync::vault;
use wasm_bindgen::prelude::*;

mod journal;

struct Given<'a>(&'a [u8], usize);
impl Rng for Given<'_> {
    fn fill(&mut self, out: &mut [u8]) {
        for b in out {
            *b = self.0[self.1 % self.0.len()];
            self.1 += 1;
        }
    }
}

fn err(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

/// Chiffre une sauvegarde `.carnet` (zip) avec une phrase. `random` : au moins 40 octets aléatoires.
#[wasm_bindgen(js_name = sealBackup)]
pub fn seal_backup(zip: &[u8], phrase: &str, random: &[u8]) -> Result<Vec<u8>, JsError> {
    if random.len() < 40 {
        return Err(err("aléa insuffisant"));
    }
    vault::seal_p1(zip, phrase, &mut Given(random, 0)).map_err(err)
}

/// Déchiffre ; erreur « phrase secrète … incorrecte » si la phrase est fausse ou le fichier abîmé.
#[wasm_bindgen(js_name = openBackup)]
pub fn open_backup(bytes: &[u8], phrase: &str) -> Result<Vec<u8>, JsError> {
    vault::open(bytes, phrase).map_err(err)
}

#[wasm_bindgen(js_name = isSealed)]
pub fn is_sealed(bytes: &[u8]) -> bool {
    vault::is_sealed(bytes)
}

/// Force estimée d'une phrase, en bits (garde-fou : Carnet refuse sous 60).
#[wasm_bindgen(js_name = phraseBits)]
pub fn phrase_bits(p: &str) -> f64 {
    carnet_sync::keys::phrase_bits(p)
}

use carnet_sync::{
    device::{hex, unseq},
    envelope,
    keys::{self, Keybox, RootKey, KDF_P1},
};
use serde_json::json;

fn array<const N: usize>(bytes: &[u8]) -> Result<[u8; N], JsError> {
    bytes.try_into().map_err(|_| err("longueur incorrecte"))
}

/// Identifiant, mémoire en Kio, passes et parallélisme du profil en production.
#[wasm_bindgen(js_name = kdfProfile)]
pub fn kdf_profile() -> Vec<u32> {
    let profile = KDF_P1;
    vec![u32::from(profile.id), profile.m_kib, profile.t, profile.p]
}

#[wasm_bindgen(js_name = createLink)]
pub fn create_link(nb: &[u8], phrase: &str, random: &[u8]) -> Result<String, JsError> {
    if keys::phrase_bits(phrase) < 60. || random.len() < 256 {
        return Err(err("phrase ou aléa insuffisant"));
    }
    let id = array(nb)?;
    let (b, root, recovery, token) =
        Keybox::create(id, phrase, KDF_P1, &mut Given(random, 0)).map_err(err)?;
    Ok(json!({"root":hex(root.bytes()),"box":hex(&b.encode()),"params":hex(&b.encode_params()),
        "recovery":keys::recovery_display(&recovery),"admin":hex(&keys::admin_token(&id,&recovery)),"boxToken":hex(&token)}).to_string())
}

#[wasm_bindgen(js_name = joinToken)]
pub fn join_token(params: &[u8], phrase: &str) -> Result<String, JsError> {
    let (profile, salt) = Keybox::decode_params(params).map_err(err)?;
    if profile != KDF_P1.id {
        return Err(err("profil inconnu"));
    }
    Ok(hex(&keys::derive_phrase(KDF_P1, phrase, &salt)
        .map_err(err)?
        .1))
}
#[wasm_bindgen(js_name = recoveryToken)]
pub fn recovery_token(nb: &[u8], secret: &str) -> Result<String, JsError> {
    Ok(hex(&keys::admin_token(
        &array(nb)?,
        &keys::recovery_parse(secret).map_err(err)?,
    )))
}
#[wasm_bindgen(js_name = unlockLink)]
pub fn unlock_link(
    nb: &[u8],
    bytes: &[u8],
    secret: &str,
    recover: bool,
) -> Result<Vec<u8>, JsError> {
    unlock_keyring(nb, bytes, secret, recover, "0000000000000001", 1)
}

#[wasm_bindgen(js_name = unlockKeyring)]
pub fn unlock_keyring(
    nb: &[u8],
    bytes: &[u8],
    secret: &str,
    recover: bool,
    generation: &str,
    version: u32,
) -> Result<Vec<u8>, JsError> {
    let b = checked_keybox(nb, bytes, generation, version)?;
    let opened = if recover {
        b.open_with_recovery(&keys::recovery_parse(secret).map_err(err)?)
    } else {
        b.open_with_phrase(secret)
    }
    .map_err(err)?;
    Ok(opened.keys.iter().flat_map(|key| *key.bytes()).collect())
}

fn checked_keybox(
    nb: &[u8],
    bytes: &[u8],
    generation: &str,
    version: u32,
) -> Result<Keybox, JsError> {
    let b = Keybox::decode(bytes).map_err(err)?;
    if b.nb != array(nb)?
        || b.kdf != KDF_P1.id
        || Some(b.gen) != unseq(generation)
        || !b.versions.iter().map(|v| v.version).eq(1..=version)
    {
        return Err(err("coffre incompatible"));
    }
    Ok(b)
}

#[wasm_bindgen(js_name = rotateKeybox)]
pub fn rotate_keybox(
    nb: &[u8],
    raw: &[u8],
    generation: &str,
    version: u32,
    recovery: &str,
    phrase: &str,
    random: &[u8],
) -> Result<String, JsError> {
    if keys::phrase_bits(phrase) < 60. || random.len() < 128 {
        return Err(err("phrase ou aléa insuffisant"));
    }
    let mut b = checked_keybox(nb, raw, generation, version)?;
    if b.gen == u64::MAX || version == u32::MAX {
        return Err(err("génération du coffre épuisée"));
    }
    let code = keys::recovery_parse(recovery).map_err(err)?;
    let opened = b.open_with_recovery(&code).map_err(err)?;
    if b.open_with_phrase(phrase).is_ok() {
        return Err(err(
            "Choisis une phrase différente de celle du coffre courant.",
        ));
    }
    let (keys, token) = b
        .rotate(&opened.keys, phrase, &code, None, &mut Given(random, 0))
        .map_err(err)?;
    Ok(json!({
        "expected": generation, "generation": format!("{:016x}", b.gen), "version": keys[0].version,
        "data": hex(&keys[0].relay_verifier()), "box": hex(&keys::token_verifier(&token)),
        "params": hex(&b.encode_params()), "keybox": hex(&b.encode()),
    })
    .to_string())
}

fn packed_version(roots: &[u8]) -> Result<u32, JsError> {
    if roots.is_empty() || roots.len() % 32 != 0 {
        return Err(err("trousseau invalide"));
    }
    u32::try_from(roots.len() / 32).map_err(err)
}

fn unpack_keyring(id: &[u8; 16], roots: &[u8]) -> Result<Vec<RootKey>, JsError> {
    let version = packed_version(roots)?;
    roots
        .chunks_exact(32)
        .zip((1..=version).rev())
        .map(|(key, n)| Ok(RootKey::from_bytes(id, n, array(key)?)))
        .collect()
}

#[wasm_bindgen(js_name = dataToken)]
pub fn data_token(nb: &[u8], root: &[u8]) -> Result<String, JsError> {
    let version = packed_version(root)?;
    Ok(hex(&RootKey::from_bytes(
        &array(nb)?,
        version,
        array(&root[..32])?,
    )
    .relay_token()))
}
#[wasm_bindgen(js_name = syncArchive)]
pub fn sync_archive(
    nb: &[u8],
    root: &[u8],
    path: &str,
    bytes: &[u8],
    nonce: &[u8],
    encrypt: bool,
) -> Result<Vec<u8>, JsError> {
    let id = array(nb)?;
    let key = RootKey::from_bytes(&id, 1, array(root)?);
    let ctx = format!("carnet/archive/v1/{path}");
    if encrypt {
        if nonce.len() != 24 {
            return Err(err("nonce incorrect"));
        }
        Ok(envelope::seal(
            &key,
            envelope::Kind::Snapshot,
            &id,
            ctx.as_bytes(),
            bytes,
            &mut Given(nonce, 0),
        ))
    } else {
        envelope::open(&[key], envelope::Kind::Snapshot, &id, ctx.as_bytes(), bytes).map_err(err)
    }
}
