use super::Relay;
use crate::{
    passphrase::Random,
    store::{SnapshotPacket, Store},
    sync::http_with_status,
};
use anyhow::{Context, Result, bail, ensure};
use carnet_sync::{
    codec::Covers,
    device::{
        Device, Meta, SNAPSHOT_BYTES, SNAPSHOT_DELAY_MS, SNAPSHOT_ENTRIES, SNAPSHOT_MIN_AGE_MS,
        dominates, hex, plan_truncation, snapshot_rank, verify_snapshot_documents,
    },
    keys::Id,
    store::Put,
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::cmp::Reverse;

#[derive(Deserialize)]
struct Stats {
    entries: u64,
    bytes: u64,
}

fn request(relay: &Relay, operation: &Value) -> Result<ureq::http::Response<ureq::Body>> {
    Ok(http_with_status(false)
        .post(format!("{}/maintenance", relay.base))
        .header("Authorization", format!("Bearer {}", relay.token))
        .header("Content-Type", "application/json")
        .send(serde_json::to_vec(operation)?)?)
}

fn threshold(relay: &Relay, listed: &Covers, baseline: &Covers) -> Result<bool> {
    let ranges: Vec<_> = listed
        .iter()
        .filter_map(|(id, seq)| {
            let after = baseline.get(id).copied().unwrap_or(0);
            (*seq > after).then(|| (hex(id), format!("{after:016x}")))
        })
        .collect();
    let mut total = Stats {
        entries: 0,
        bytes: 0,
    };
    for ranges in ranges.chunks(1024) {
        let mut reply = request(relay, &json!({"since": ranges}))?;
        match reply.status().as_u16() {
            200 => {
                let raw = reply.body_mut().with_config().limit(4096).read_to_vec()?;
                let count: Stats = serde_json::from_slice(&raw)?;
                total.entries = total.entries.saturating_add(count.entries);
                total.bytes = total.bytes.saturating_add(count.bytes);
                if total.entries >= SNAPSHOT_ENTRIES || total.bytes >= SNAPSHOT_BYTES {
                    return Ok(true);
                }
            }
            400 | 404 => return Ok(false), // Relais qui précède l'entretien des journaux.
            status => bail!("Mesure du journal refusée ({status})"),
        }
    }
    Ok(false)
}

fn verified(relay: &Relay, dev: &Device, meta: &Meta) -> Result<bool> {
    let Some(bytes) = relay.get(&dev.paths().snap(&meta.st, meta.n))? else {
        return Ok(false);
    };
    Ok(dev
        .open_body(meta, &bytes)
        .and_then(|docs| verify_snapshot_documents(&docs))
        .is_ok())
}

fn publish(relay: &Relay, store: &Store, packet: &SnapshotPacket) -> Result<()> {
    for (path, body) in packet {
        if let Put::Exists(existing) = relay.put(path, body)?
            && existing != *body
        {
            store.clear_snapshot()?;
            bail!("Ce numéro d'instantané est déjà pris. Relance la synchronisation.");
        }
    }
    store.set_snapshot_baseline(&packet[1].0)?;
    store.clear_snapshot()?;
    Ok(())
}

fn truncate(
    relay: &Relay,
    store: &Store,
    dev: &Device,
    metas: &[Meta],
    listing: &[(Id, Vec<u64>)],
    now: u64,
) -> Result<()> {
    let eligible: Vec<_> = metas
        .iter()
        .filter(|m| {
            now.checked_sub(m.created_ms)
                .is_some_and(|age| age >= SNAPSHOT_MIN_AGE_MS)
        })
        .cloned()
        .collect();
    if eligible.len() < 2 {
        return Ok(());
    }
    let possible = plan_truncation(eligible.clone(), listing, now, SNAPSHOT_MIN_AGE_MS);
    if possible.logs.is_empty() && possible.snapshots.is_empty() {
        return Ok(());
    }
    if store.snapshot_material()?.is_none() {
        return Ok(());
    }
    let mut snapshots = Vec::new();
    for meta in eligible {
        if verified(relay, dev, &meta)? {
            snapshots.push(meta);
        }
    }
    let plan = plan_truncation(snapshots, listing, now, SNAPSHOT_MIN_AGE_MS);
    let paths = dev.paths();
    let relative = |full: String| full[relay.prefix.len()..].to_string();
    let keep: Vec<_> = plan
        .witnesses
        .iter()
        .map(|(st, n)| relative(paths.meta(st, *n)))
        .collect();
    let remove: Vec<_> = plan
        .snapshots
        .iter()
        .map(|(st, n)| relative(paths.meta(st, *n)))
        .chain(plan.logs.iter().map(|(st, n)| relative(paths.log(st, *n))))
        .collect();
    if keep.len() > 1024 {
        return Ok(());
    }
    for remove in remove.chunks(256) {
        match request(relay, &json!({"keep": keep, "remove": remove}))?
            .status()
            .as_u16()
        {
            204 => {}
            400 | 404 | 409 => break, // Relais ancien ou preuve retirée par un autre appareil.
            status => bail!("Troncature du journal refusée ({status})"),
        }
    }
    Ok(())
}

pub(super) fn run(
    relay: &Relay,
    store: &mut Store,
    dev: &mut Device,
    mut metas: Vec<Meta>,
    force: bool,
) -> Result<()> {
    let ready = store.read_sync()?;
    if dev.has_outgoing() || !ready.outgoing.is_empty() || !ready.pending.is_empty() {
        ensure!(
            !force,
            "Le journal attend des mises à jour avant de produire un instantané"
        );
        return Ok(());
    }
    let now = chrono::Utc::now().timestamp_millis().max(0) as u64;
    let listing = relay.streams("log/")?;
    let listed: Covers = listing
        .iter()
        .filter_map(|(st, seqs)| seqs.last().map(|n| (*st, *n)))
        .collect();
    if !dominates(&dev.covers(), &listed) {
        ensure!(
            !force,
            "Le journal distant a avancé. Relance la synchronisation."
        );
        return Ok(());
    }
    if let Some(packet) = store.pending_snapshot()? {
        publish(relay, store, &packet)?;
        return truncate(relay, store, dev, &metas, &listing, now);
    }
    truncate(relay, store, dev, &metas, &listing, now)?;
    let mut deadline = store.snapshot_deadline()?;
    if !force {
        // Pendant le délai, différer la relecture des corps. À son terme, un instantané vérifié
        // arrivé entre-temps peut rendre la publication superflue.
        if deadline.is_some_and(|due| now < due) {
            return Ok(());
        }
        metas.sort_unstable_by_key(|m| Reverse(snapshot_rank(m)));
        let mut baseline = Covers::new();
        let cached = store.snapshot_baseline()?;
        for meta in &metas {
            let path = dev.paths().meta(&meta.st, meta.n);
            if cached.as_ref() == Some(&path) {
                baseline = meta.covers.clone();
                break;
            }
            if verified(relay, dev, meta)? {
                store.set_snapshot_baseline(&path)?;
                baseline = meta.covers.clone();
                break;
            }
        }
        if !threshold(relay, &listed, &baseline)? {
            if deadline.is_some() {
                store.set_snapshot_deadline(None)?;
            }
            return Ok(());
        }
        if deadline.is_none() {
            deadline = Some(now + rand::random_range(0..=SNAPSHOT_DELAY_MS));
            store.set_snapshot_deadline(deadline)?;
            return Ok(());
        }
    }
    let Some((schema, docs)) = store.snapshot_material()? else {
        ensure!(
            !force,
            "Certains documents du carnet attendent encore leurs dépendances"
        );
        return Ok(());
    };
    // Un profil cloné ou restauré peut avoir un numéro local derrière les corps déjà déposés.
    let prefix = format!("snap/{}/", hex(&dev.stream));
    if let Some(&last) = relay.sequences(&prefix)?.last()
        && last >= dev.next_snap
    {
        dev.next_snap = last.checked_add(1).context("Flux d'instantanés complet")?;
    }
    let packet = dev.verified_snapshot(&docs, schema, now, &mut Random)?;
    ensure!(
        packet
            .iter()
            .all(|(_, bytes)| bytes.len() <= 64 * 1024 * 1024),
        "L'instantané dépasse la taille maximale du relais"
    );
    let expected = ready.state.context("État du journal absent")?.revision;
    if store.freeze_snapshot(&expected, dev, &packet)? {
        publish(relay, store, &packet)?;
    } else {
        ensure!(
            !force,
            "Le carnet a changé pendant la préparation de l'instantané"
        );
    }
    Ok(())
}
