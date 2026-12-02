//! Appairage éphémère au protocole partagé avec la PWA.

use crate::{rotation, store::Store, sync};
use anyhow::{Context, Result, bail, ensure};
use carnet_sync::{
    device::{hex, unhex, unseq},
    keys::{Id, RootKey, token_verifier},
};
use ring::{aead, agreement, digest, hkdf, rand::SystemRandom};
use serde::{Deserialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::{
    io::{BufRead, Write},
    path::Path,
    sync::{
        Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};
use ureq::{Body, http::Response};
use url::Url;
use zeroize::Zeroizing;

const FRAGMENT: &str = "appairage-v1=";
const PROTOCOL: &str = "carnet-pairing/v1";
const MAX_REPLY: usize = 256 * 1024;

struct Invitation {
    origin: String,
    book: Id,
    mailbox: Id,
    invite: Zeroizing<[u8; 32]>,
    owner: [u8; 32],
}

impl Invitation {
    fn parse(link: &str) -> Result<Self> {
        let url = Url::parse(link)
            .ok()
            .context("Lien d’invitation invalide")?;
        ensure!(
            url.username().is_empty() && url.password().is_none(),
            "Lien d’invitation invalide"
        );
        let fields = url
            .fragment()
            .and_then(|f| f.strip_prefix(FRAGMENT))
            .context("Lien d’invitation invalide")?;
        let [book, mailbox, invite, owner] = fields
            .split('.')
            .collect::<Vec<_>>()
            .try_into()
            .map_err(|_| anyhow::anyhow!("Lien d’invitation invalide"))?;
        Ok(Self {
            origin: sync::origin(&url.origin().ascii_serialization())?,
            book: unhex(book).context("Code du carnet invalide")?,
            mailbox: unhex(mailbox).context("Boîte aux lettres invalide")?,
            invite: Zeroizing::new(public_bytes(invite).context("Jeton d’invitation invalide")?),
            owner: public_bytes(owner).context("Clé publique de l’invitation invalide")?,
        })
    }

    fn link(&self) -> String {
        format!(
            "{}/carnet.html#{FRAGMENT}{}.{}.{}.{}",
            self.origin,
            hex(&self.book),
            hex(&self.mailbox),
            hex(&*self.invite),
            hex(&self.owner)
        )
    }

    fn address(&self) -> String {
        format!(
            "{}/sync/{}/pair/{}",
            self.origin,
            hex(&self.book),
            hex(&self.mailbox)
        )
    }
}

fn decode(value: &str) -> Option<Vec<u8>> {
    fn digit(n: u8) -> Option<u8> {
        match n {
            b'0'..=b'9' => Some(n - b'0'),
            b'a'..=b'f' => Some(n - b'a' + 10),
            _ => None,
        }
    }
    let (pairs, remainder) = value.as_bytes().as_chunks::<2>();
    if !remainder.is_empty() {
        return None;
    }
    pairs
        .iter()
        .map(|&[high, low]| Some(digit(high)? * 16 + digit(low)?))
        .collect()
}

fn public_bytes(value: &str) -> Option<[u8; 32]> {
    if value.len() != 64 {
        return None;
    }
    decode(value)?.try_into().ok()
}

#[derive(Clone)]
struct Mailbox {
    address: String,
    token: Zeroizing<[u8; 32]>,
}

impl Mailbox {
    fn auth(&self) -> String {
        format!("Bearer {}", hex(&*self.token))
    }

    fn get<T: DeserializeOwned>(&self) -> Result<T> {
        read(
            sync::http_with_status(false)
                .get(&self.address)
                .header("Authorization", self.auth())
                .call()?,
        )
    }

    fn post(&self, suffix: &str, body: Value) -> Result<Response<Body>> {
        let reply = sync::http_with_status(false)
            .post(format!("{}{suffix}", self.address))
            .header("Authorization", self.auth())
            .send_json(body)?;
        validate_status(&reply)?;
        Ok(reply)
    }

    fn cancel(&self) {
        let _ = sync::http_with_status(false)
            .delete(&self.address)
            .header("Authorization", self.auth())
            .call();
    }
}

fn validate_status(reply: &Response<Body>) -> Result<()> {
    match reply.status().as_u16() {
        200 | 204 => Ok(()),
        403 => bail!("Le relais a refusé l’invitation."),
        404 => bail!("Cette invitation a expiré ou a été annulée."),
        409 => bail!("Cette invitation est déjà utilisée ou la clé du carnet a changé."),
        429 => bail!("Trop d’invitations ouvertes. Attends quelques minutes."),
        status => bail!("Appairage indisponible sur le relais ({status})."),
    }
}

fn read<T: DeserializeOwned>(mut reply: Response<Body>) -> Result<T> {
    validate_status(&reply)?;
    ensure!(reply.status() == 200, "Réponse d’appairage inattendue");
    let bytes = reply
        .body_mut()
        .with_config()
        .limit(MAX_REPLY as u64)
        .read_to_vec()?;
    serde_json::from_slice(&bytes).context("Réponse d’appairage invalide")
}

/// Partagé avec le dialogue pour arrêter l’attente et retirer la boîte même si la fenêtre disparaît.
#[derive(Default)]
pub(crate) struct Session {
    stopped: AtomicBool,
    mailbox: Mutex<Option<Mailbox>>,
}

impl Session {
    pub(crate) fn stop(&self) {
        self.stopped.store(true, Ordering::Release);
    }

    pub(crate) fn cleanup(&self) {
        let mailbox = self.mailbox.lock().expect("boîte d’appairage").take();
        if let Some(mailbox) = mailbox {
            mailbox.cancel();
        }
    }

    fn disarm(&self) {
        self.mailbox.lock().expect("boîte d’appairage").take();
    }

    fn check(&self) -> Result<()> {
        ensure!(!self.stopped.load(Ordering::Acquire), "Appairage annulé");
        Ok(())
    }

    fn arm(&self, mailbox: &Mailbox) -> Result<()> {
        *self.mailbox.lock().expect("boîte d’appairage") = Some(mailbox.clone());
        if let Err(e) = self.check() {
            self.cleanup();
            return Err(e);
        }
        Ok(())
    }

    fn poll<T>(&self, until: Instant, mut read: impl FnMut() -> Result<Option<T>>) -> Result<T> {
        while Instant::now() < until {
            self.check()?;
            let reply = read()?;
            self.check()?;
            if let Some(value) = reply {
                return Ok(value);
            }
            std::thread::sleep(Duration::from_millis(1200));
        }
        bail!("Cette invitation a expiré. Demande un nouveau lien.")
    }
}

#[derive(Deserialize)]
struct Lifetime {
    remaining: u32,
}

impl Lifetime {
    fn deadline(&self) -> Result<Instant> {
        ensure!(
            (1..=300_000).contains(&self.remaining),
            "Durée de l’invitation invalide"
        );
        Ok(Instant::now() + Duration::from_millis(self.remaining.into()))
    }
}

#[derive(Deserialize)]
struct Generation {
    generation: String,
    version: u32,
}

fn ephemeral() -> Result<(agreement::EphemeralPrivateKey, [u8; 32])> {
    let key = agreement::EphemeralPrivateKey::generate(&agreement::X25519, &SystemRandom::new())
        .map_err(|_| anyhow::anyhow!("Impossible de préparer une clé d’appairage"))?;
    let public = key
        .compute_public_key()
        .map_err(|_| anyhow::anyhow!("Impossible de calculer la clé publique"))?;
    Ok((key, public.as_ref().try_into().expect("clé X25519")))
}

struct Agreement {
    code: String,
    transcript: String,
    key: aead::LessSafeKey,
}

impl Agreement {
    fn new(
        invite: &Invitation,
        state: &Generation,
        peer: &[u8; 32],
        remote: &[u8; 32],
        secret: agreement::EphemeralPrivateKey,
    ) -> Result<Self> {
        let transcript = format!(
            "{PROTOCOL}/{}/{}/{}/{}/{}/{}",
            hex(&invite.book),
            hex(&invite.mailbox),
            hex(&invite.owner),
            hex(peer),
            state.generation,
            state.version
        );
        let remote = agreement::UnparsedPublicKey::new(&agreement::X25519, remote);
        agreement::agree_ephemeral(secret, &remote, |shared| {
            let salt = digest::digest(&digest::SHA256, transcript.as_bytes());
            let master = hkdf::Salt::new(hkdf::HKDF_SHA256, salt.as_ref()).extract(shared);
            let mut sas = [0; 4];
            expand(&master, b"carnet-pairing/v1/code", &mut sas)?;
            let code = u32::from_be_bytes(sas) % 100_000_000;
            let mut key = Zeroizing::new([0; 32]);
            expand(&master, b"carnet-pairing/v1/keyring", &mut key[..])?;
            let key = aead::UnboundKey::new(&aead::AES_256_GCM, &key[..])
                .map_err(|_| anyhow::anyhow!("Clé d’appairage invalide"))?;
            Ok(Self {
                code: format!("{:04} {:04}", code / 10_000, code % 10_000),
                transcript,
                key: aead::LessSafeKey::new(key),
            })
        })
        .map_err(|_| anyhow::anyhow!("Clé publique d’appairage invalide"))?
    }

    fn seal(&self, keys: &[RootKey]) -> Result<String> {
        let nonce: [u8; 12] = rand::random();
        let mut clear = Zeroizing::new(Vec::with_capacity(keys.len() * 32 + aead::MAX_TAG_LEN));
        for key in keys {
            clear.extend_from_slice(key.bytes());
        }
        self.key
            .seal_in_place_append_tag(
                aead::Nonce::assume_unique_for_key(nonce),
                aead::Aad::from(&self.transcript),
                &mut *clear,
            )
            .map_err(|_| anyhow::anyhow!("Impossible de chiffrer les clés du carnet"))?;
        Ok(hex(&nonce) + &hex(&clear))
    }

    fn open(&self, book: &Id, version: u32, sealed: &str) -> Result<Vec<RootKey>> {
        let size = 2 * (12 + aead::MAX_TAG_LEN as u64 + 32 * u64::from(version));
        ensure!(sealed.len() as u64 == size, "Trousseau reçu invalide");
        let mut raw = Zeroizing::new(decode(sealed).context("Trousseau reçu invalide")?);
        let (nonce, cipher) = raw.split_at_mut(12);
        let clear = self
            .key
            .open_in_place(
                aead::Nonce::try_assume_unique_for_key(nonce).expect("nonce GCM"),
                aead::Aad::from(&self.transcript),
                cipher,
            )
            .map_err(|_| anyhow::anyhow!("Impossible de vérifier les clés reçues du carnet"))?;
        let (keys, remainder) = clear.as_chunks::<32>();
        ensure!(
            remainder.is_empty() && keys.len() == version as usize,
            "Trousseau reçu invalide"
        );
        Ok((1..=version)
            .rev()
            .zip(keys)
            .map(|(version, key)| RootKey::from_bytes(book, version, *key))
            .collect())
    }
}

fn expand(master: &hkdf::Prk, label: &[u8], out: &mut [u8]) -> Result<()> {
    struct Length(usize);
    impl hkdf::KeyType for Length {
        fn len(&self) -> usize {
            self.0
        }
    }
    master
        .expand(&[label], Length(out.len()))
        .and_then(|key| key.fill(out))
        .map_err(|_| anyhow::anyhow!("Impossible de dériver la clé d’appairage"))
}

pub(crate) struct Offer {
    invite: Invitation,
    state: Generation,
    mailbox: Mailbox,
    stream: Id,
    until: Instant,
    secret: agreement::EphemeralPrivateKey,
}

impl Offer {
    pub(crate) fn start(path: &Path, session: &Session) -> Result<Self> {
        session.check()?;
        let link = sync::load(&Store::open(path)?)?;
        let key = link.data_key();
        let rotation = rotation::discover(&link.base())?;
        ensure!(
            rotation.ready() && rotation.version == key.version,
            "Ouvre le coffre courant avant de relier un appareil"
        );
        let (secret, owner) = ephemeral()?;
        let state = Generation {
            generation: rotation.generation,
            version: rotation.version,
        };
        let invite = Invitation {
            origin: link.origin,
            book: link.nb,
            mailbox: rand::random(),
            invite: Zeroizing::new(rand::random()),
            owner,
        };
        let mailbox = Mailbox {
            address: invite.address(),
            token: Zeroizing::new(key.relay_token()),
        };
        let reply = mailbox.post(
            "",
            json!({"generation": state.generation, "invite": hex(&token_verifier(&invite.invite))}),
        )?;
        session.arm(&mailbox)?;
        let until = read::<Lifetime>(reply)?.deadline()?;
        Ok(Self {
            invite,
            state,
            mailbox,
            stream: link.stream,
            until,
            secret,
        })
    }

    pub(crate) fn link(&self) -> String {
        self.invite.link()
    }

    pub(crate) fn compare(self, session: &Session) -> Result<Approve> {
        #[derive(Deserialize)]
        struct Reply {
            peer: Option<String>,
        }
        let peer = session.poll(self.until, || Ok(self.mailbox.get::<Reply>()?.peer))?;
        let bytes = public_bytes(&peer).context("Clé publique d’appairage invalide")?;
        let agreed = Agreement::new(&self.invite, &self.state, &bytes, &bytes, self.secret)?;
        Ok(Approve {
            invite: self.invite,
            state: self.state,
            mailbox: self.mailbox,
            stream: self.stream,
            peer,
            agreed,
            until: self.until,
        })
    }
}

pub(crate) struct Approve {
    invite: Invitation,
    state: Generation,
    mailbox: Mailbox,
    stream: Id,
    peer: String,
    agreed: Agreement,
    until: Instant,
}

impl Approve {
    pub(crate) fn code(&self) -> &str {
        &self.agreed.code
    }

    pub(crate) fn send(&self, path: &Path, session: &Session) -> Result<()> {
        session.check()?;
        ensure!(Instant::now() < self.until, "Cette invitation a expiré");
        let sealed = {
            let _lock = sync::sync_lock(path)?;
            let link = sync::load(&Store::open(path)?)?;
            ensure!(
                link.nb == self.invite.book
                    && link.stream == self.stream
                    && link.origin == self.invite.origin,
                "Le carnet relié a changé"
            );
            let keys = link.keys();
            ensure!(
                keys.first()
                    .is_some_and(|key| key.version == self.state.version),
                "Les clés du carnet ont changé"
            );
            self.agreed.seal(&keys)?
        };
        session.check()?;
        let reply = self
            .mailbox
            .post("/answer", json!({"peer": self.peer, "sealed": sealed}))?;
        ensure!(reply.status() == 204, "Accusé d’appairage inattendu");
        session.disarm();
        Ok(())
    }
}

pub(crate) struct Claim {
    invite: Invitation,
    state: Generation,
    mailbox: Mailbox,
    until: Instant,
    agreed: Agreement,
}

impl Claim {
    pub(crate) fn start(path: &Path, link: &str, session: &Session) -> Result<Self> {
        session.check()?;
        sync::check_unlinked(&Store::open(path)?)?;
        let invite = Invitation::parse(link)?;
        let (secret, peer) = ephemeral()?;
        let pickup = Zeroizing::new(rand::random());
        let mailbox = Mailbox {
            address: invite.address(),
            token: invite.invite.clone(),
        };
        let reply = mailbox.post(
            "/claim",
            json!({"peer": hex(&peer), "pickup": hex(&token_verifier(&pickup))}),
        )?;
        let mailbox = Mailbox {
            token: pickup,
            ..mailbox
        };
        session.arm(&mailbox)?;
        #[derive(Deserialize)]
        struct Reply {
            #[serde(flatten)]
            state: Generation,
            #[serde(flatten)]
            lifetime: Lifetime,
        }
        let Reply { state, lifetime } = read(reply)?;
        ensure!(
            state.version > 0
                && unseq(&state.generation).is_some_and(|n| n >= u64::from(state.version)),
            "Génération d’appairage invalide"
        );
        let agreed = Agreement::new(&invite, &state, &peer, &invite.owner, secret)?;
        Ok(Self {
            invite,
            state,
            mailbox,
            until: lifetime.deadline()?,
            agreed,
        })
    }

    pub(crate) fn code(&self) -> &str {
        &self.agreed.code
    }

    pub(crate) fn receive(&self, session: &Session) -> Result<Vec<RootKey>> {
        #[derive(Deserialize)]
        struct Reply {
            sealed: Option<String>,
        }
        let sealed = session.poll(self.until, || Ok(self.mailbox.get::<Reply>()?.sealed))?;
        self.agreed
            .open(&self.invite.book, self.state.version, &sealed)
    }

    pub(crate) fn install(&self, path: &Path, keys: Vec<RootKey>, session: &Session) -> Result<()> {
        session.check()?;
        sync::join_pair(
            path,
            self.invite.origin.clone(),
            self.invite.book,
            &self.state.generation,
            keys,
        )?;
        session.cleanup();
        Ok(())
    }
}

pub(crate) fn command(path: &Path, offer: bool) -> Result<()> {
    let session = Session::default();
    let mut input = std::io::stdin().lock();
    let confirm = |input: &mut std::io::StdinLock<'_>, code: &str| -> Result<()> {
        println!("Code de vérification · {code}");
        std::io::stdout().flush()?;
        let mut line = String::new();
        input.read_line(&mut line)?;
        ensure!(
            line.trim() == code,
            "Appairage annulé. Saisis le code affiché sur l’autre appareil pour confirmer."
        );
        Ok(())
    };
    let result = (|| {
        if offer {
            let invitation = Offer::start(path, &session)?;
            println!("{}", invitation.link());
            std::io::stdout().flush()?;
            let approve = invitation.compare(&session)?;
            confirm(&mut input, approve.code())?;
            approve.send(path, &session)?;
            println!("Les clés du carnet ont été envoyées.");
        } else {
            let mut link = Zeroizing::new(String::new());
            input.read_line(&mut link)?;
            let claim = Claim::start(path, link.trim(), &session)?;
            confirm(&mut input, claim.code())?;
            let keys = claim.receive(&session)?;
            claim.install(path, keys, &session)?;
            sync::run(path)?;
            println!("Cet appareil est relié au carnet.");
        }
        Ok(())
    })();
    session.cleanup();
    result
}
