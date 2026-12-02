use yrs::{Any, Map, MapRef, Out, ReadTxn, TransactionMut};

fn legacy(meta: &MapRef, txn: &impl ReadTxn) -> u32 {
    match meta.get(txn, "schema") {
        Some(Out::Any(Any::Number(n))) => n.as_f64().unwrap_or_default() as u32,
        _ => 0,
    }
}

/// Les versions ont des clés distinctes : deux écritures concurrentes ne peuvent pas effacer
/// le marqueur de la version supérieure. La valeur historique reste lisible par les anciens clients.
pub(crate) fn version(meta: &MapRef, txn: &impl ReadTxn) -> u32 {
    meta.iter(txn)
        .filter_map(|(key, value)| {
            if !matches!(value, Out::Any(Any::Bool(true))) {
                return None;
            }
            key.strip_prefix("schema:")?.parse::<u32>().ok()
        })
        .max()
        .unwrap_or_default()
        .max(legacy(meta, txn))
}

pub(crate) fn stamp(meta: &MapRef, txn: &mut TransactionMut, version: u32) {
    let key = format!("schema:{version}");
    if !matches!(meta.get(txn, &key), Some(Out::Any(Any::Bool(true)))) {
        meta.insert(txn, key, true);
    }
    if legacy(meta, txn) < version {
        meta.insert(txn, "schema", f64::from(version));
    }
}
