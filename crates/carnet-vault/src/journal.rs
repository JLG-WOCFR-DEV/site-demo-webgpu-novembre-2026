use crate::{array, err, unpack_keyring, Given};
use carnet_sync::{
    codec::{Covers, Docs},
    device::{
        dominates, hex, journal_tips, plan_truncation, rotation_delta, snapshot_ranges,
        snapshot_rank, unhex, unseq, verify_snapshot_documents, Ack, Device, JournalRead, Meta,
        SNAPSHOT_BYTES, SNAPSHOT_DELAY_MS, SNAPSHOT_ENTRIES, SNAPSHOT_MIN_AGE_MS,
    },
    envelope::{self, Kind},
    keys::{media_id, Id},
    store::Put,
};
use js_sys::{Array, Uint8Array};
use serde_json::json;
use std::{
    cmp::Reverse,
    collections::{BTreeMap, BTreeSet},
};
use wasm_bindgen::prelude::*;

fn entropy(bytes: &[u8]) -> Result<Given<'_>, JsError> {
    if bytes.len() < 32 {
        return Err(err("aléa insuffisant"));
    }
    Ok(Given(bytes, 0))
}

fn address(path: &str, prefix: &str) -> Result<(Id, u64), JsError> {
    let (stream, seq) = path
        .strip_prefix(prefix)
        .and_then(|tail| tail.split_once('/'))
        .ok_or_else(|| err("adresse de journal invalide"))?;
    Ok((
        unhex(stream).ok_or_else(|| err("flux invalide"))?,
        unseq(seq).ok_or_else(|| err("numéro de journal invalide"))?,
    ))
}

fn sequence(input: &str) -> Result<Vec<u64>, JsError> {
    let names: Vec<String> = serde_json::from_str(input).map_err(err)?;
    names
        .into_iter()
        .map(|name| unseq(&name).ok_or_else(|| err("numéro de journal invalide")))
        .collect()
}

fn log_listing(input: &str) -> Result<Vec<(Id, Vec<u64>)>, JsError> {
    let map: BTreeMap<String, Vec<String>> = serde_json::from_str(input).map_err(err)?;
    map.into_iter()
        .map(|(stream, seqs)| {
            let id = unhex(&stream).ok_or_else(|| err("flux invalide"))?;
            let seqs = seqs
                .iter()
                .map(|seq| unseq(seq).ok_or_else(|| err("numéro invalide")))
                .collect::<Result<Vec<_>, _>>()?;
            Ok((id, seqs))
        })
        .collect()
}

fn docs_array(docs: Docs) -> Array {
    let result = Array::new();
    for (key, bytes) in docs {
        let pair = Array::new();
        pair.push(&JsValue::from_str(&key));
        pair.push(&Uint8Array::from(bytes.as_slice()));
        result.push(&pair);
    }
    result
}

fn parse_docs(states: Array) -> Result<Docs, JsError> {
    states
        .iter()
        .map(|value| {
            let pair: Array = value.dyn_into().map_err(|_| err("document invalide"))?;
            let doc = pair
                .get(0)
                .as_string()
                .ok_or_else(|| err("document invalide"))?;
            let bytes: Uint8Array = pair
                .get(1)
                .dyn_into()
                .map_err(|_| err("état de document invalide"))?;
            Ok((doc, bytes.to_vec()))
        })
        .collect()
}

#[wasm_bindgen]
pub struct Journal {
    device: Device,
    reading: JournalRead,
    metas: BTreeMap<String, Meta>,
    listed: Covers,
    withheld: bool,
}

#[wasm_bindgen]
impl Journal {
    #[wasm_bindgen(constructor)]
    pub fn new(nb: &[u8], root: &[u8], saved: &[u8], random: &[u8]) -> Result<Journal, JsError> {
        let id = array(nb)?;
        let keys = unpack_keyring(&id, root)?;
        let device = if saved.is_empty() {
            Device::new(id, keys, &mut entropy(random)?)
        } else {
            Device::decode(saved, keys).map_err(err)?
        };
        if device.nb != id {
            return Err(err("le journal appartient à un autre carnet"));
        }
        Ok(Journal {
            device,
            reading: JournalRead::default(),
            metas: BTreeMap::new(),
            listed: Covers::new(),
            withheld: false,
        })
    }

    pub fn encode(&self) -> Vec<u8> {
        self.device.encode()
    }

    pub fn stream(&self) -> String {
        hex(&self.device.stream)
    }

    #[wasm_bindgen(js_name = hasOutgoing)]
    pub fn has_outgoing(&self) -> bool {
        self.device.has_outgoing()
    }

    pub fn queue(&mut self, doc: &str, bytes: Vec<u8>) -> Result<(), JsError> {
        if doc.is_empty() || doc.len() > u16::MAX as usize {
            return Err(err("clé de document invalide"));
        }
        self.device.queue(doc, bytes);
        Ok(())
    }

    pub fn reconcile(&mut self, own: &str, random: &[u8]) -> Result<(), JsError> {
        self.device
            .reconcile_stream(&sequence(own)?, &mut entropy(random)?)
            .map_err(err)?;
        Ok(())
    }

    pub fn prepare(&mut self, random: &[u8]) -> Result<Array, JsError> {
        let out = Array::new();
        if let Some((path, bytes)) = self.device.outgoing(&mut entropy(random)?).map_err(err)? {
            let prefix = self.device.paths().root();
            out.push(&JsValue::from_str(&path[prefix.len()..]));
            out.push(&Uint8Array::from(bytes.as_slice()));
        }
        Ok(out)
    }

    pub fn acknowledge(
        &mut self,
        created: bool,
        bytes: Vec<u8>,
        random: &[u8],
    ) -> Result<bool, JsError> {
        let put = if created {
            Put::Created
        } else {
            Put::Exists(bytes)
        };
        Ok(self
            .device
            .ack_verified(put, &mut entropy(random)?)
            .map_err(err)?
            == Ack::Done)
    }

    pub fn plan(&mut self, listing: &str) -> Result<String, JsError> {
        let listing = log_listing(listing)?;
        self.listed = journal_tips(&listing);
        let plan = self.device.plan(&listing);
        let covers = self.device.covers();
        let rotation = self
            .metas
            .values()
            .any(|m| m.bound.is_some() && !dominates(&covers, &m.covers));
        Ok(json!({
            "paths": plan.fetch.into_iter().map(|(st, seq)| format!("log/{}/{seq:016x}", hex(&st))).collect::<Vec<_>>(),
            "gaps": !plan.gaps.is_empty(),
            "snapshots": plan.needs_snapshot || rotation,
        }).to_string())
    }

    pub fn read(&mut self, path: &str, bytes: &[u8]) -> Result<Array, JsError> {
        let (st, seq) = address(path, "log/")?;
        let batch = self
            .reading
            .next(&mut self.device, &st, seq, bytes)
            .map_err(err)?;
        if let Some(batch) = batch {
            self.withheld |= batch.seen.iter().any(|(s, n)| {
                *s != self.device.stream
                    && !self.device.retired.contains(s)
                    && self.listed.get(s).copied().unwrap_or(0) < *n
            });
            return Ok(docs_array(batch.docs));
        }
        Ok(Array::new())
    }

    pub fn withheld(&self) -> bool {
        self.withheld
    }

    pub fn confirm(&mut self, pending: &str) -> Result<String, JsError> {
        let waiting: std::collections::BTreeSet<String> =
            serde_json::from_str(pending).map_err(err)?;
        let (confirmed, _) = std::mem::take(&mut self.reading)
            .confirm(&mut self.device, |doc| waiting.contains(doc));
        Ok(json!(confirmed
            .into_iter()
            .map(|(st, seq)| format!("{}/{seq:016x}", hex(&st)))
            .collect::<Vec<_>>())
        .to_string())
    }

    pub fn covered(&self, receipt: &str) -> bool {
        address(receipt, "")
            .is_ok_and(|(st, seq)| self.device.covers().get(&st).copied().unwrap_or(0) >= seq)
    }

    pub fn meta(&mut self, path: &str, bytes: &[u8]) -> Result<(), JsError> {
        let (st, n) = address(path, "meta/")?;
        if let Ok(meta) = self.device.open_meta(&st, n, bytes) {
            self.metas
                .insert(format!("snap/{}/{n:016x}", hex(&st)), meta);
        }
        Ok(())
    }

    #[wasm_bindgen(js_name = newerSchema)]
    pub fn newer_schema(&self, schema: u32) -> bool {
        self.observed_schema() > schema
    }

    #[wasm_bindgen(js_name = observedSchema)]
    pub fn observed_schema(&self) -> u32 {
        self.metas.values().map(|m| m.schema).max().unwrap_or_default()
    }

    pub fn snapshots(&self) -> String {
        let mut metas: Vec<_> = self.metas.iter().collect();
        metas.sort_unstable_by_key(|(_, m)| Reverse(snapshot_rank(m)));
        json!(metas.into_iter().map(|(path, _)| path).collect::<Vec<_>>()).to_string()
    }

    pub fn snapshot(&mut self, path: &str, bytes: &[u8]) -> Option<Array> {
        let meta = self.metas.get(path)?;
        if dominates(&self.device.covers(), &meta.covers) {
            return None;
        }
        let docs = self.device.open_body(meta, bytes).ok()?;
        verify_snapshot_documents(&docs).ok()?;
        self.device.adopt(&meta.covers);
        Some(docs_array(docs))
    }

    #[wasm_bindgen(js_name = frozenSnapshot)]
    pub fn frozen_snapshot(&mut self, path: &str, bytes: &[u8]) -> Option<Array> {
        if !self.needs_frozen_snapshot(path) {
            return None;
        }
        self.snapshot(path, bytes)
    }

    #[wasm_bindgen(js_name = needsFrozenSnapshot)]
    pub fn needs_frozen_snapshot(&self, path: &str) -> bool {
        self.metas.get(path).is_some_and(|meta| {
            meta.key_version
                == self.device.keys[0]
                    .version
                    .max(self.device.max_version_seen)
                && dominates(&self.listed, &meta.covers)
                && !dominates(&self.device.covers(), &meta.covers)
        })
    }

    #[wasm_bindgen(js_name = rotationPacket)]
    pub fn rotation_packet(
        &self,
        roots: &[u8],
        states: Array,
        schema: u32,
        now: u64,
        random: &[u8],
    ) -> Result<Array, JsError> {
        let covers = self.device.covers();
        if random.len() < 96
            || self.withheld
            || self.device.has_outgoing()
            || !dominates(&covers, &self.listed)
            || !dominates(&self.listed, &covers)
        {
            return Err(err("journal figé incomplet"));
        }
        let keys = unpack_keyring(&self.device.nb, roots)?;
        if keys.len() != self.device.keys.len() + 1
            || !self
                .device
                .keys
                .iter()
                .zip(&keys[1..])
                .all(|(old, next)| old.bytes() == next.bytes())
        {
            return Err(err("trousseau de rotation invalide"));
        }
        let mut rng = entropy(random)?;
        let previous = self.device.keys[0].version;
        let mut next = Device::new(self.device.nb, keys, &mut rng);
        next.adopt(&covers);
        let pair = next
            .verified_rotation_snapshot(&parse_docs(states)?, schema, now, previous, &mut rng)
            .map_err(err)?;
        let root = next.paths().root();
        let cutoff: Vec<_> = covers
            .iter()
            .filter(|(_, n)| **n > 0)
            .map(|(stream, n)| (hex(stream), format!("{n:016x}")))
            .collect();
        let result = Array::new();
        result.push(&JsValue::from_str(&json!(cutoff).to_string()));
        result.push(&docs_array(
            pair.into_iter()
                .map(|(path, bytes)| (path[root.len()..].to_string(), bytes))
                .collect(),
        ));
        Ok(result)
    }

    #[wasm_bindgen(js_name = rotationBase)]
    pub fn rotation_base(
        &mut self,
        path: &str,
        meta: &[u8],
        body: &[u8],
    ) -> Result<Array, JsError> {
        let (stream, n) = address(path, "")?;
        let meta = self.device.open_meta(&stream, n, meta).map_err(err)?;
        if meta.key_version != self.device.keys[0].version || meta.bound.is_none() {
            return Err(err("borne de rotation invalide"));
        }
        let docs = self.device.open_body(&meta, body).map_err(err)?;
        verify_snapshot_documents(&docs).map_err(err)?;
        self.device.adopt(&meta.covers);
        self.metas.insert(format!("snap/{path}"), meta);
        Ok(docs_array(docs))
    }

    #[wasm_bindgen(js_name = queueRotationDelta)]
    pub fn queue_rotation_delta(&mut self, base: Array, merged: Array) -> Result<(), JsError> {
        for (doc, diff) in rotation_delta(&parse_docs(base)?, &parse_docs(merged)?).map_err(err)? {
            self.device.queue(&doc, diff);
        }
        Ok(())
    }

    #[wasm_bindgen(js_name = snapshotPolicy)]
    pub fn snapshot_policy(&self) -> String {
        json!({"entries": SNAPSHOT_ENTRIES, "bytes": SNAPSHOT_BYTES, "delay": SNAPSHOT_DELAY_MS})
            .to_string()
    }

    #[wasm_bindgen(js_name = snapshotReady)]
    pub fn snapshot_ready(&self, listing: &str) -> Result<bool, JsError> {
        Ok(!self.device.has_outgoing()
            && !self.withheld
            && self.device.check_outgoing_key().is_ok()
            && dominates(&self.device.covers(), &journal_tips(&log_listing(listing)?)))
    }

    #[wasm_bindgen(js_name = snapshotRanges)]
    pub fn snapshot_ranges(
        &self,
        listing: &str,
        baseline: Option<String>,
    ) -> Result<String, JsError> {
        let empty = Covers::new();
        let base = baseline
            .as_ref()
            .and_then(|path| self.metas.get(path))
            .map_or(&empty, |m| &m.covers);
        Ok(json!(snapshot_ranges(&journal_tips(&log_listing(listing)?), base)).to_string())
    }

    #[wasm_bindgen(js_name = verifySnapshot)]
    pub fn verify_snapshot(&self, path: &str, bytes: &[u8]) -> bool {
        self.metas.get(path).is_some_and(|meta| {
            self.device
                .open_body(meta, bytes)
                .and_then(|docs| verify_snapshot_documents(&docs))
                .is_ok()
        })
    }

    #[wasm_bindgen(js_name = snapshotTruncation)]
    pub fn snapshot_truncation(
        &self,
        listing: &str,
        now: u64,
        verified: Option<String>,
    ) -> Result<String, JsError> {
        let verified: Option<BTreeSet<String>> = verified
            .map(|s| serde_json::from_str(&s))
            .transpose()
            .map_err(err)?;
        let eligible: Vec<_> = self
            .metas
            .iter()
            .filter(|(path, meta)| {
                now.checked_sub(meta.created_ms)
                    .is_some_and(|age| age >= SNAPSHOT_MIN_AGE_MS)
                    && verified.as_ref().is_none_or(|paths| paths.contains(*path))
            })
            .collect();
        let verify: Vec<_> = eligible.iter().map(|(path, _)| path).collect();
        let plan = plan_truncation(
            eligible.iter().map(|(_, m)| (*m).clone()).collect(),
            &log_listing(listing)?,
            now,
            SNAPSHOT_MIN_AGE_MS,
        );
        let address =
            |kind: &str, (stream, n): (Id, u64)| format!("{kind}/{}/{n:016x}", hex(&stream));
        Ok(json!({
            "verify": verify,
            "keep": plan.witnesses.into_iter().map(|p| address("meta", p)).collect::<Vec<_>>(),
            "remove": plan.snapshots.into_iter().map(|p| address("meta", p))
                .chain(plan.logs.into_iter().map(|p| address("log", p))).collect::<Vec<_>>(),
        })
        .to_string())
    }

    #[wasm_bindgen(js_name = reserveSnapshotAfter)]
    pub fn reserve_snapshot_after(&mut self, last: Option<String>) -> Result<(), JsError> {
        let last = last
            .map(|name| unseq(&name).ok_or_else(|| err("numéro d'instantané invalide")))
            .transpose()?;
        self.device.reconcile_snapshot_number(last).map_err(err)
    }

    #[wasm_bindgen(js_name = snapshotPacket)]
    pub fn snapshot_packet(
        &mut self,
        states: Array,
        schema: u32,
        now: u64,
        random: &[u8],
    ) -> Result<Array, JsError> {
        if random.len() < 48 || self.device.has_outgoing() {
            return Err(err("instantané du journal indisponible"));
        }
        let docs = parse_docs(states)?;
        let mut rng = entropy(random)?;
        let root = self.device.paths().root();
        let pair = self
            .device
            .verified_snapshot(&docs, schema, now, &mut rng)
            .map_err(err)?;
        Ok(docs_array(
            pair.into_iter()
                .map(|(path, bytes)| (path[root.len()..].to_string(), bytes))
                .collect(),
        ))
    }

    #[wasm_bindgen(js_name = mediaPath)]
    pub fn media_path(&self, sha: &[u8]) -> Result<String, JsError> {
        Ok(format!(
            "media/{}",
            hex(&media_id(&self.device.keys, &array(sha)?))
        ))
    }

    #[wasm_bindgen(js_name = sealMedia)]
    pub fn seal_media(&self, sha: &[u8], bytes: &[u8], random: &[u8]) -> Result<Vec<u8>, JsError> {
        self.device.check_outgoing_key().map_err(err)?;
        let id = media_id(&self.device.keys, &array(sha)?);
        Ok(envelope::seal(
            &self.device.keys[0],
            Kind::Media,
            &self.device.nb,
            &id,
            bytes,
            &mut entropy(random)?,
        ))
    }

    #[wasm_bindgen(js_name = openMedia)]
    pub fn open_media(&self, sha: &[u8], bytes: &[u8]) -> Result<Vec<u8>, JsError> {
        let id = media_id(&self.device.keys, &array(sha)?);
        envelope::open(&self.device.keys, Kind::Media, &self.device.nb, &id, bytes).map_err(err)
    }
}
