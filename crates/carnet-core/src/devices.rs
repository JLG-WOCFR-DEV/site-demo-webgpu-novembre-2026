//! Registre chiffré du carnet. Noms et associations de flux fusionnent indépendamment.
use crate::{Error, Notebook};
use serde::Serialize;
use std::collections::BTreeMap;
use yrs::{Any, Map, Out};

#[derive(Debug, Default, PartialEq, Eq, Serialize)]
pub struct DeviceInfo {
    pub id: String,
    pub name: Option<String>,
    pub streams: Vec<DeviceStream>,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct DeviceStream {
    pub id: String,
    pub version: u32,
}

fn valid_id(id: &str) -> bool {
    id.len() == 32
        && id
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

fn valid_name(name: &str) -> bool {
    name.chars().count() <= 48
        && !name.chars().any(|c| {
            c.is_control() || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
}

impl Notebook {
    /// La carte est racine pour conserver les premières inscriptions faites en parallèle.
    pub fn devices(&self, book: &str) -> Vec<DeviceInfo> {
        if !valid_id(book) {
            return Vec::new();
        }
        let txn = self.read_txn();
        let mut devices: BTreeMap<String, DeviceInfo> = BTreeMap::new();
        let prefix = format!("{book}/");
        for (key, value) in self.devices.iter(&txn) {
            let Some((field, id)) = key.strip_prefix(&prefix).and_then(|k| k.split_once('/'))
            else {
                continue;
            };
            let Out::Any(Any::String(value)) = value else {
                continue;
            };
            if !valid_id(id) {
                continue;
            }
            let (device, stream) = match field {
                "name" if !value.is_empty() && valid_name(&value) => (id, None),
                "stream" => {
                    let Some((device, version)) = value.split_once('/') else {
                        continue;
                    };
                    let Ok(version) = version.parse::<u32>() else {
                        continue;
                    };
                    if !valid_id(device) || version == 0 {
                        continue;
                    }
                    (
                        device,
                        Some(DeviceStream {
                            id: id.into(),
                            version,
                        }),
                    )
                }
                _ => continue,
            };
            let entry = devices.entry(device.into()).or_insert_with(|| DeviceInfo {
                id: device.into(),
                ..DeviceInfo::default()
            });
            if let Some(stream) = stream {
                entry.streams.push(stream);
            } else {
                entry.name = Some(value.to_string());
            }
        }
        for info in devices.values_mut() {
            info.streams.sort_by(|a, b| a.id.cmp(&b.id));
        }
        devices.into_values().collect()
    }

    pub fn rename_device(&mut self, book: &str, device: &str, name: &str) -> Result<bool, Error> {
        let name = name.trim();
        if !valid_id(book) || !valid_id(device) || !valid_name(name) {
            return Err(Error::Invalid(
                "Choisis un nom d’appareil de 48 caractères au plus, sur une ligne.".into(),
            ));
        }
        self.write_device(
            &format!("{book}/name/{device}"),
            (!name.is_empty()).then_some(name),
        )
    }

    /// Une rotation ou une fourche ajoute une association au même appareil, en conservant les anciens flux.
    pub fn register_device_stream(
        &mut self,
        book: &str,
        device: &str,
        stream: &str,
        version: u32,
    ) -> Result<bool, Error> {
        if !valid_id(book) || !valid_id(device) || !valid_id(stream) || version == 0 {
            return Err(Error::Invalid("Flux d’appareil invalide.".into()));
        }
        self.write_device(
            &format!("{book}/stream/{stream}"),
            Some(&format!("{device}/{version}")),
        )
    }

    fn write_device(&mut self, key: &str, value: Option<&str>) -> Result<bool, Error> {
        let map = self.devices.clone();
        self.write(|txn, _, _| {
            let old = map.get(txn, key);
            match (value, old) {
                (Some(value), Some(Out::Any(Any::String(old)))) if value == &*old => {
                    return Ok(false);
                }
                (None, None) => return Ok(false),
                (Some(value), _) => {
                    map.insert(txn, key, Any::from(value));
                }
                (None, _) => {
                    map.remove(txn, key);
                }
            }
            Ok(true)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Env;

    struct Clock;
    impl Env for Clock {
        fn now_ms(&mut self) -> f64 {
            1000.
        }
        fn random(&mut self) -> u128 {
            0
        }
    }

    const BOOK: &str = "00000000000000000000000000000001";
    const A: &str = "00000000000000000000000000000002";
    const B: &str = "00000000000000000000000000000003";
    const FLOW: &str = "00000000000000000000000000000004";

    #[test]
    fn noms_concurrents_et_nouveau_flux() {
        let mut a = Notebook::new(1, Box::new(Clock));
        let mut b = Notebook::new(2, Box::new(Clock));
        assert!(a.rename_device(BOOK, A, " Téléphone ").unwrap());
        assert!(a.register_device_stream(BOOK, A, A, 1).unwrap());
        b.rename_device(BOOK, B, "Bureau").unwrap();
        b.register_device_stream(BOOK, B, B, 1).unwrap();
        a.apply_update(&b.encode_state()).unwrap();
        b.apply_update(&a.encode_state()).unwrap();
        assert_eq!(a.devices(BOOK), b.devices(BOOK));
        assert_eq!(a.devices(BOOK).len(), 2);

        a.rename_device(BOOK, A, "Téléphone du soir").unwrap();
        b.register_device_stream(BOOK, A, FLOW, 2).unwrap();
        assert!(!b.register_device_stream(BOOK, A, FLOW, 2).unwrap());
        a.apply_update(&b.encode_state()).unwrap();
        b.apply_update(&a.encode_state()).unwrap();
        assert_eq!(a.devices(BOOK), b.devices(BOOK));
        let info = a.devices(BOOK).remove(0);
        assert_eq!(info.name.as_deref(), Some("Téléphone du soir"));
        assert_eq!(
            info.streams.iter().map(|s| s.version).collect::<Vec<_>>(),
            [1, 2]
        );
        assert!(a.devices(FLOW).is_empty());
        assert!(a.rename_device(BOOK, A, "écran\nbureau").is_err());
        assert!(a.rename_device(BOOK, A, &"é".repeat(49)).is_err());
        assert!(a.rename_device(BOOK, A, "").unwrap());
        assert_eq!(a.devices(BOOK)[0].name, None);
    }
}
