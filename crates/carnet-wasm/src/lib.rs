//! `carnet-wasm` : la frontière entre `carnet-core` et la coquille web (roadmap § 3.4).
//!
//! Par lot : une commande, une vue ou un lot de mises à jour par appel, jamais un appel par
//! élément. Les modèles de vue passent par `serde-wasm-bindgen` en objets JSON compatibles
//! (`null` plutôt que `undefined`) ; les mises à jour yrs passent en `Uint8Array`.
//!
//! Le core ne fait aucune E/S : la coquille lit et écrit le stockage, et rend au core ce qu'elle lit.

use carnet_core::{Anchor, Day, Env, Month, NewEntry, Notebook, Page, Place, State, Weather};
use js_sys::{Array, Uint8Array};
use serde::Serialize;
use wasm_bindgen::prelude::*;

/// Heure et aléa du navigateur. L'aléa vient de `crypto.getRandomValues` (identifiants d'entrée,
/// identifiant de session yrs) ; `Math.random` seulement si l'API manque.
struct WebEnv;

fn random_bytes(n: u32) -> Vec<u8> {
    let buf = Uint8Array::new_with_length(n);
    let crypto = js_sys::Reflect::get(&js_sys::global(), &"crypto".into()).ok();
    let filled = crypto
        .filter(|c| !c.is_undefined())
        .and_then(|c| {
            let f = js_sys::Reflect::get(&c, &"getRandomValues".into()).ok()?;
            let f: js_sys::Function = f.dyn_into().ok()?;
            f.call1(&c, &buf).ok()
        })
        .is_some();
    let mut v = buf.to_vec();
    if !filled {
        for b in v.iter_mut() {
            *b = (js_sys::Math::random() * 256.0) as u8;
        }
    }
    v
}

impl Env for WebEnv {
    fn now_ms(&mut self) -> f64 {
        js_sys::Date::now()
    }
    fn random(&mut self) -> u128 {
        let b = random_bytes(16);
        u128::from_le_bytes(b.try_into().unwrap_or([0; 16]))
    }
}

fn err(e: impl std::fmt::Display) -> JsError {
    JsError::new(&e.to_string())
}

fn to_js<T: Serialize>(v: &T) -> Result<JsValue, JsError> {
    v.serialize(&serde_wasm_bindgen::Serializer::json_compatible())
        .map_err(err)
}

fn day(s: &str) -> Result<Day, JsError> {
    s.parse().map_err(|_| err(format!("date illisible : {s}")))
}

fn place(v: JsValue) -> Result<Place, JsError> {
    serde_wasm_bindgen::from_value(v).map_err(err)
}

fn bytes_array(v: Vec<Vec<u8>>) -> Array {
    v.into_iter()
        .map(|b| JsValue::from(Uint8Array::from(b.as_slice())))
        .collect()
}

/// Un carnet ouvert dans cette page. Un identifiant yrs neuf à chaque ouverture : deux onglets ou
/// une page rechargée ne réutilisent jamais le même (yrs l'exige pour converger).
#[wasm_bindgen]
pub struct Carnet {
    nb: Notebook,
}

#[wasm_bindgen]
impl Carnet {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Carnet {
        let id = random_bytes(8);
        let client = u64::from_le_bytes(id.try_into().unwrap_or([1; 8])) & ((1 << 53) - 1);
        Carnet {
            nb: Notebook::new(client.max(1), Box::new(WebEnv)),
        }
    }

    /* ───── Mises à jour et stockage ───── */

    /// Applique un lot de mises à jour (lecture du stockage au démarrage, réception d'un autre onglet).
    /// Une mise à jour illisible arrête le lot : rien n'est perdu côté stockage, l'erreur dit laquelle.
    pub fn apply(&mut self, updates: Array) -> Result<(), JsError> {
        for (i, u) in updates.iter().enumerate() {
            let u: Uint8Array = u
                .dyn_into()
                .map_err(|_| err(format!("mise à jour {i} : pas un Uint8Array")))?;
            self.nb
                .apply_update(&u.to_vec())
                .map_err(|e| err(format!("mise à jour {i} : {e}")))?;
        }
        Ok(())
    }

    /// Mises à jour produites par les commandes locales depuis le dernier appel, dans l'ordre.
    #[wasm_bindgen(js_name = takeUpdates)]
    pub fn take_updates(&mut self) -> Array {
        bytes_array(self.nb.take_updates())
    }

    /// Le document entier, en une mise à jour (checkpoint, sauvegarde `.carnet`).
    #[wasm_bindgen(js_name = encodeState)]
    pub fn encode_state(&self) -> Vec<u8> {
        self.nb.encode_state()
    }

    #[wasm_bindgen(js_name = stateVector)]
    pub fn state_vector(&self) -> Vec<u8> {
        self.nb.state_vector()
    }

    pub fn diff(&self, state_vector: &[u8]) -> Result<Vec<u8>, JsError> {
        self.nb.diff(state_vector).map_err(err)
    }

    /// Des mises à jour attendent encore celles dont elles dépendent.
    #[wasm_bindgen(js_name = hasPending)]
    pub fn has_pending(&self) -> bool {
        self.nb.has_pending()
    }

    /* ───── Commandes ───── */

    #[wasm_bindgen(js_name = applyPeriodTemplate)]
    pub fn apply_period_template(
        &mut self,
        place_: JsValue,
        lines: JsValue,
    ) -> Result<bool, JsError> {
        self.nb
            .apply_period_template(
                place(place_)?,
                serde_wasm_bindgen::from_value(lines).map_err(err)?,
            )
            .map_err(err)
    }

    /// `place` : `{ scope: "day" | "week:AAAA-MM-JJ" | "month:AAAA-MM" | "collection:<id>", day: "AAAA-MM-JJ" | null }`.
    /// `entry` : `{ kind?: "task" | "event" | "note", text, time?: "HH:MM", priority?, idea? }`. Rend l'identifiant.
    pub fn add(&mut self, place_: JsValue, entry: JsValue) -> Result<String, JsError> {
        let e: NewEntry = serde_wasm_bindgen::from_value(entry).map_err(err)?;
        self.nb.add(place(place_)?, e).map_err(err)
    }

    /// Remplace le texte par un seul remplacement minimal (préfixe et suffixe communs gardés).
    #[wasm_bindgen(js_name = setText)]
    pub fn set_text(&mut self, id: &str, text: &str) -> Result<(), JsError> {
        self.nb.set_text(id, text).map_err(err)
    }

    /// Une modification telle que le navigateur la décrit, en offsets UTF-16.
    #[wasm_bindgen(js_name = spliceText)]
    pub fn splice_text(
        &mut self,
        id: &str,
        start: u32,
        delete: u32,
        insert: &str,
    ) -> Result<(), JsError> {
        self.nb.splice_text(id, start, delete, insert).map_err(err)
    }

    #[wasm_bindgen(js_name = formatText)]
    pub fn format_text(
        &mut self,
        id: &str,
        start: u32,
        len: u32,
        key: &str,
        value: Option<String>,
    ) -> Result<(), JsError> {
        self.nb
            .format_text(id, start, len, key, value.as_deref())
            .map_err(err)
    }
    #[wasm_bindgen(js_name = makeTask)]
    pub fn make_task(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.make_task(id).map_err(err)
    }
    #[wasm_bindgen(js_name = setBlockType)]
    pub fn set_block_type(&mut self, id: &str, kind: JsValue) -> Result<(), JsError> {
        self.nb
            .set_block_type(id, serde_wasm_bindgen::from_value(kind).map_err(err)?)
            .map_err(err)
    }
    #[wasm_bindgen(js_name = setBlockOption)]
    pub fn set_block_option(
        &mut self,
        id: &str,
        key: &str,
        value: Option<String>,
    ) -> Result<(), JsError> {
        self.nb
            .set_block_option(id, key, value.as_deref())
            .map_err(err)
    }
    #[wasm_bindgen(js_name = moveBlock)]
    pub fn move_block(
        &mut self,
        id: &str,
        parent: Option<String>,
        before: Option<String>,
    ) -> Result<(), JsError> {
        self.nb
            .move_block(id, parent.as_deref(), before.as_deref())
            .map_err(err)
    }
    #[wasm_bindgen(js_name = readClipboard)]
    pub fn read_clipboard(&self, source: &str, html: bool) -> Result<JsValue, JsError> {
        to_js(&carnet_core::notebook::clipboard::read_clipboard(
            source, html,
        ))
    }
    #[wasm_bindgen(js_name = writeClipboard)]
    pub fn write_clipboard(&self, blocks: JsValue) -> Result<JsValue, JsError> {
        let blocks: Vec<carnet_core::notebook::clipboard::ClipBlock> =
            serde_wasm_bindgen::from_value(blocks).map_err(err)?;
        to_js(&carnet_core::notebook::clipboard::write_clipboard(&blocks))
    }
    #[wasm_bindgen(js_name = clearHistory)]
    pub fn clear_history(&mut self) {
        self.nb.clear_history();
    }
    #[wasm_bindgen(js_name = breakHistory)]
    pub fn break_history(&mut self) {
        self.nb.break_history()
    }
    #[wasm_bindgen(js_name = historyState)]
    pub fn history_state(&self) -> Result<JsValue, JsError> {
        to_js(&self.nb.history_state())
    }
    #[wasm_bindgen(js_name = undoEdit)]
    pub fn undo_edit(&mut self, redo: bool) -> Result<bool, JsError> {
        self.nb.undo_edit(redo).map_err(err)
    }

    #[wasm_bindgen(js_name = setState)]
    pub fn set_state(&mut self, id: &str, state: &str) -> Result<(), JsError> {
        let s: State = serde_wasm_bindgen::from_value(state.into()).map_err(err)?;
        self.nb.set_state(id, s).map_err(err)
    }

    /// Ouverte → faite → annulée → ouverte. Rend le nouvel état.
    #[wasm_bindgen(js_name = cycleState)]
    pub fn cycle_state(&mut self, id: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.cycle_state(id).map_err(err)?)
    }

    #[wasm_bindgen(js_name = setTime)]
    pub fn set_time(&mut self, id: &str, time: Option<String>) -> Result<(), JsError> {
        self.nb.set_time(id, time.as_deref()).map_err(err)
    }

    #[wasm_bindgen(js_name = setMarks)]
    pub fn set_marks(&mut self, id: &str, priority: bool, idea: bool) -> Result<(), JsError> {
        self.nb.set_marks(id, priority, idea).map_err(err)
    }

    #[wasm_bindgen(js_name = setHighlight)]
    pub fn set_highlight(&mut self, id: &str, color: u8) -> Result<(), JsError> {
        self.nb.set_highlight(id, color).map_err(err)
    }

    pub fn migrate(&mut self, id: &str, to: JsValue) -> Result<(), JsError> {
        self.nb.migrate(id, place(to)?).map_err(err)
    }

    #[wasm_bindgen(js_name = monthReview)]
    pub fn month_review(&self, month: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.month_review(month.parse().map_err(err)?))
    }

    #[wasm_bindgen(js_name = reviewTask)]
    pub fn review_task(
        &mut self,
        month: &str,
        id: &str,
        action: &str,
        date: Option<String>,
    ) -> Result<(), JsError> {
        use carnet_core::notebook::review::Decision;
        let decision = match action {
            "carry" => Decision::Carry,
            "schedule" => Decision::Schedule(day(date.as_deref().unwrap_or(""))?),
            "done" => Decision::Done,
            "cancel" => Decision::Cancel,
            _ => return Err(err("Décision inconnue")),
        };
        self.nb
            .review_task(month.parse().map_err(err)?, id, decision)
            .map_err(err)
    }

    #[wasm_bindgen(js_name = undoReview)]
    pub fn undo_review(&mut self, month: &str, id: &str, token: &str) -> Result<(), JsError> {
        self.nb
            .undo_review(month.parse().map_err(err)?, id, token)
            .map_err(err)
    }

    pub fn delete(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.delete(id).map_err(err)
    }

    pub fn restore(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.restore(id).map_err(err)
    }

    /// Vide la corbeille des entrées de plus de 30 jours. Rend leur nombre.
    pub fn purge(&mut self) -> Result<u32, JsError> {
        self.nb.purge().map(|n| n as u32).map_err(err)
    }

    pub fn dismiss(&mut self, key: &str) -> Result<(), JsError> {
        self.nb.dismiss(key).map_err(err)
    }

    /// Garde une suggestion au crayon : elle passe à l'encre ce jour-là. Rend l'identifiant de l'entrée.
    pub fn keep(&mut self, key: &str, on: &str) -> Result<String, JsError> {
        self.nb.keep(key, day(on)?).map_err(err)
    }

    #[wasm_bindgen(js_name = importCalendar)]
    pub fn import_calendar(&mut self, plan: &str) -> Result<JsValue, JsError> {
        to_js(
            &self
                .nb
                .apply_calendar(serde_json::from_str(plan).map_err(err)?)
                .map_err(err)?,
        )
    }

    /// Importe le carnet v0 (`localStorage["carnet.v0"]`). Idempotent.
    #[wasm_bindgen(js_name = importV0)]
    pub fn import_v0(&mut self, json: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.import_v0(json).map_err(err)?)
    }

    /* ───── Collections ───── */

    #[wasm_bindgen(js_name = createCollection)]
    pub fn create_collection(&mut self, name: &str) -> Result<String, JsError> {
        self.nb.create_collection(name).map_err(err)
    }

    #[wasm_bindgen(js_name = renameCollection)]
    pub fn rename_collection(&mut self, id: &str, name: &str) -> Result<(), JsError> {
        self.nb.rename_collection(id, name).map_err(err)
    }

    #[wasm_bindgen(js_name = deleteCollection)]
    pub fn delete_collection(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.delete_collection(id).map_err(err)
    }

    #[wasm_bindgen(js_name = restoreCollection)]
    pub fn restore_collection(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.restore_collection(id).map_err(err)
    }

    #[wasm_bindgen(js_name=setPageDetail)]
    pub fn set_page_detail(&mut self, id: &str, key: &str, value: &str) -> Result<(), JsError> {
        self.nb.set_page_detail(id, key, value).map_err(err)
    }
    #[wasm_bindgen(js_name=movePage)]
    pub fn move_page(
        &mut self,
        id: &str,
        parent: Option<String>,
        before: Option<String>,
    ) -> Result<(), JsError> {
        self.nb
            .move_page(id, parent.as_deref(), before.as_deref())
            .map_err(err)
    }
    #[wasm_bindgen(js_name=migrateDatabases)]
    pub fn migrate_databases(&mut self) -> Result<(), JsError> {
        self.nb.migrate_databases().map_err(err)
    }
    #[wasm_bindgen(js_name=enableDatabase)]
    pub fn enable_database(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.enable_database(id).map_err(err)
    }
    #[wasm_bindgen(js_name=dbSpec)]
    pub fn db_spec(&self, id: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.db_spec(id))
    }
    #[wasm_bindgen(js_name=dbField)]
    pub fn db_field(&mut self, id: &str, f: JsValue) -> Result<(), JsError> {
        self.nb
            .db_field(id, serde_wasm_bindgen::from_value(f).map_err(err)?)
            .map_err(err)
    }
    #[wasm_bindgen(js_name=dbView)]
    pub fn db_view(&mut self, id: &str, v: JsValue) -> Result<(), JsError> {
        self.nb
            .db_view(id, serde_wasm_bindgen::from_value(v).map_err(err)?)
            .map_err(err)
    }
    #[wasm_bindgen(js_name=dbCell)]
    pub fn db_cell(&mut self, id: &str, row: &str, key: &str, v: JsValue) -> Result<(), JsError> {
        self.nb
            .db_cell(
                id,
                row,
                key,
                serde_wasm_bindgen::from_value(v).map_err(err)?,
            )
            .map_err(err)
    }
    #[wasm_bindgen(js_name=dbRenameRow)]
    pub fn db_rename(&mut self, id: &str, row: &str, title: &str) -> Result<(), JsError> {
        self.nb.db_rename_row(id, row, title).map_err(err)
    }
    #[wasm_bindgen(js_name=dbQuery)]
    pub fn db_query(
        &self,
        id: &str,
        q: JsValue,
        month: &str,
        offset: usize,
        limit: usize,
    ) -> Result<JsValue, JsError> {
        let data = self
            .nb
            .db_query(
                id,
                &serde_wasm_bindgen::from_value(q).map_err(err)?,
                month.parse().map_err(err)?,
                offset,
                limit,
            )
            .map_err(err)?;
        let json = serde_json::to_string(&data).map_err(err)?;
        js_sys::JSON::parse(&json).map_err(|_| err("base illisible"))
    }
    #[wasm_bindgen(js_name=searchFiltered)]
    pub fn search_filtered(
        &self,
        query: &str,
        filter: JsValue,
        limit: usize,
    ) -> Result<JsValue, JsError> {
        let hits = self.nb.search_filtered(
            query,
            &serde_wasm_bindgen::from_value(filter).map_err(err)?,
            limit,
        );
        // Une seule traversée de la frontière pour la liste et ses plages UTF-16.
        let json = serde_json::to_string(&hits).map_err(err)?;
        js_sys::JSON::parse(&json).map_err(|_| err("résultats illisibles"))
    }
    pub fn backlinks(&self, target: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.backlinks(target))
    }
    pub fn collections(&self) -> Result<JsValue, JsError> {
        to_js(&self.nb.collections())
    }

    /// `null` si la collection n'existe pas (ou est à la corbeille).
    #[wasm_bindgen(js_name = collectionView)]
    pub fn collection_view(&self, id: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.collection_view(id))
    }

    /* ───── Suivis ───── */

    #[wasm_bindgen(js_name = createTracker)]
    pub fn create_tracker(&mut self, name: &str) -> Result<String, JsError> {
        self.nb.create_tracker(name).map_err(err)
    }

    #[wasm_bindgen(js_name = renameTracker)]
    pub fn rename_tracker(&mut self, id: &str, name: &str) -> Result<(), JsError> {
        self.nb.rename_tracker(id, name).map_err(err)
    }

    #[wasm_bindgen(js_name = deleteTracker)]
    pub fn delete_tracker(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.delete_tracker(id).map_err(err)
    }

    #[wasm_bindgen(js_name = restoreTracker)]
    pub fn restore_tracker(&mut self, id: &str) -> Result<(), JsError> {
        self.nb.restore_tracker(id).map_err(err)
    }

    #[wasm_bindgen(js_name = toggleTracker)]
    pub fn toggle_tracker(&mut self, id: &str, on: &str) -> Result<bool, JsError> {
        self.nb.toggle_tracker(id, day(on)?).map_err(err)
    }

    pub fn trackers(&self, month: &str) -> Result<JsValue, JsError> {
        let m: Month = month
            .parse()
            .map_err(|_| err(format!("mois illisible : {month}")))?;
        to_js(&self.nb.trackers(m))
    }

    /* ───── Météo ───── */

    /// Note la météo d'un jour passé ou d'aujourd'hui ; rend vrai si quelque chose a été écrit.
    #[wasm_bindgen(js_name = setWeather)]
    pub fn set_weather(
        &mut self,
        on: &str,
        code: u8,
        max: f64,
        min: f64,
        today: &str,
    ) -> Result<bool, JsError> {
        self.nb
            .set_weather(
                Weather {
                    day: day(on)?,
                    code,
                    max,
                    min,
                },
                day(today)?,
            )
            .map_err(err)
    }

    pub fn weather(&self, from: &str, to: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.weather(day(from)?, day(to)?))
    }

    /* ───── Vues ───── */

    #[wasm_bindgen(js_name = weekView)]
    pub fn week_view(&self, any_day: &str, today: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.week_view(day(any_day)?, day(today)?))
    }

    #[wasm_bindgen(js_name = dayView)]
    pub fn day_view(&self, d: &str, today: &str, limit: u32) -> Result<JsValue, JsError> {
        to_js(&self.nb.day_view(day(d)?, day(today)?, limit as usize))
    }

    /// Recherche (sans accents ni casse), les plus récentes d'abord.
    pub fn search(&self, query: &str, limit: usize) -> Result<JsValue, JsError> {
        to_js(&self.nb.search(query, limit))
    }

    /// Humeur d'un jour : 1 … 5, ou 0 pour l'effacer. Vrai si quelque chose a changé.
    #[wasm_bindgen(js_name = setMood)]
    pub fn set_mood(&mut self, d: &str, level: u8) -> Result<bool, JsError> {
        self.nb.set_mood(day(d)?, level).map_err(err)
    }

    /// Humeur d'un jour (0 : pas notée).
    pub fn mood(&self, d: &str) -> Result<u8, JsError> {
        Ok(self.nb.mood(day(d)?))
    }

    /// Pose une préférence du carnet (P7), ou la retire (`undefined` / `null`). Vrai si elle a changé.
    #[wasm_bindgen(js_name = setPref)]
    pub fn set_pref(&mut self, key: &str, value: Option<String>) -> Result<bool, JsError> {
        self.nb.set_pref(key, value.as_deref()).map_err(err)
    }

    /// Une préférence du carnet, si elle est posée.
    pub fn pref(&self, key: &str) -> Option<String> {
        self.nb.pref(key)
    }

    /// Toutes les préférences posées : `[[clé, valeur], …]`, triées par clé.
    pub fn prefs(&self) -> Result<JsValue, JsError> {
        to_js(&self.nb.prefs())
    }

    pub fn devices(&self, book: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.devices(book))
    }

    #[wasm_bindgen(js_name = renameDevice)]
    pub fn rename_device(&mut self, book: &str, device: &str, name: &str) -> Result<bool, JsError> {
        self.nb.rename_device(book, device, name).map_err(err)
    }

    #[wasm_bindgen(js_name = registerDeviceStream)]
    pub fn register_device_stream(&mut self, book: &str, device: &str, stream: &str, version: u32) -> Result<bool, JsError> {
        self.nb.register_device_stream(book, device, stream, version).map_err(err)
    }

    /// L'année : page de chaque mois et activité de chaque jour.
    #[wasm_bindgen(js_name = yearView)]
    pub fn year_view(&self, year: i32, today: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.year_view(year, day(today)?))
    }

    #[wasm_bindgen(js_name = monthActivity)]
    pub fn month_activity(&self, month: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.month_activity(month.parse().map_err(err)?))
    }

    #[wasm_bindgen(js_name = monthView)]
    pub fn month_view(&self, month: &str, today: &str) -> Result<JsValue, JsError> {
        let m: Month = month
            .parse()
            .map_err(|_| err(format!("mois illisible : {month}")))?;
        to_js(&self.nb.month_view(m, day(today)?))
    }

    pub fn get(&self, id: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.get(id))
    }

    pub fn all(&self) -> Result<JsValue, JsError> {
        to_js(&self.nb.all())
    }

    /// Schéma qui a écrit ce carnet, et celui que ce module sait écrire.
    pub fn schema(&self) -> u32 {
        self.nb.schema()
    }

    #[wasm_bindgen(js_name = observeSchema)]
    pub fn observe_schema(&mut self, version: u32) {
        self.nb.observe_schema(version);
    }

    #[wasm_bindgen(js_name = supportedSchema)]
    pub fn supported_schema(&self) -> u32 {
        carnet_core::SCHEMA
    }

    pub fn writable(&self) -> bool {
        self.nb.writable()
    }

    #[wasm_bindgen(js_name = stampSchema)]
    pub fn stamp_schema(&mut self) -> Result<(), JsError> {
        self.nb.stamp_schema().map_err(err)
    }

    #[wasm_bindgen(js_name = isDismissed)]
    pub fn is_dismissed(&self, key: &str) -> bool {
        self.nb.is_dismissed(key)
    }

    /* ───── Répétitions ───── */

    /// Les répétitions du carnet, dans l'ordre de leur création.
    pub fn repeats(&self) -> Result<JsValue, JsError> {
        let mut rules = self.nb.repeats();
        // La liste des réglages ne transporte pas tous les créneaux calculés.
        for rule in &mut rules {
            rule.dates.clear();
        }
        to_js(&rules)
    }

    /// La répétition liée à une ligne (son origine, ou une occurrence gardée), sinon `null`.
    #[wasm_bindgen(js_name = repeatOf)]
    pub fn repeat_of(&self, id: &str) -> Result<JsValue, JsError> {
        to_js(&self.nb.repeat_of(id))
    }

    /// Fait revenir une ligne d'un jour : "day", "weekday", "week", "twoWeeks", "month" ou "year".
    #[wasm_bindgen(js_name = repeatEntry)]
    pub fn repeat_entry(&mut self, id: &str, every: &str) -> Result<String, JsError> {
        let every = serde_wasm_bindgen::from_value(every.into()).map_err(err)?;
        self.nb.repeat_entry(id, every).map_err(err)
    }

    /// Retire une répétition ; les lignes déjà gardées restent.
    #[wasm_bindgen(js_name = removeRepeat)]
    pub fn remove_repeat(&mut self, id: &str) -> Result<bool, JsError> {
        self.nb.remove_repeat(id).map_err(err)
    }
}

impl Default for Carnet {
    fn default() -> Self {
        Self::new()
    }
}

/// Une page graphique (autocollants, traits) : un document par bloc du carnet.
#[wasm_bindgen]
pub struct CarnetPage {
    p: Page,
}

#[wasm_bindgen]
impl CarnetPage {
    pub fn schema(&self) -> u32 {
        self.p.schema()
    }
    #[wasm_bindgen(constructor)]
    pub fn new() -> CarnetPage {
        let id = random_bytes(8);
        let client = u64::from_le_bytes(id.try_into().unwrap_or([1; 8])) & ((1 << 53) - 1);
        CarnetPage {
            p: Page::new(client.max(1), Box::new(WebEnv)),
        }
    }

    pub fn apply(&mut self, updates: Array) -> Result<(), JsError> {
        for (i, u) in updates.iter().enumerate() {
            let u: Uint8Array = u
                .dyn_into()
                .map_err(|_| err(format!("mise à jour {i} : pas un Uint8Array")))?;
            self.p.apply_update(&u.to_vec()).map_err(err)?;
        }
        Ok(())
    }

    #[wasm_bindgen(js_name = takeUpdates)]
    pub fn take_updates(&mut self) -> Array {
        bytes_array(self.p.take_updates())
    }

    #[wasm_bindgen(js_name = encodeState)]
    pub fn encode_state(&self) -> Vec<u8> {
        self.p.encode_state()
    }

    #[wasm_bindgen(js_name = hasPending)]
    pub fn has_pending(&self) -> bool {
        self.p.has_pending()
    }

    #[wasm_bindgen(js_name = isEmpty)]
    pub fn is_empty(&self) -> bool {
        self.p.is_empty()
    }

    #[allow(clippy::too_many_arguments)]
    #[wasm_bindgen(js_name = addSticker)]
    pub fn add_sticker(
        &mut self,
        sticker: &str,
        tint: &str,
        x: f64,
        y: f64,
        w: f64,
        rot: f64,
        scale: f64,
    ) -> Result<String, JsError> {
        self.p
            .add_sticker(sticker, tint, Anchor { x, y, w }, rot, scale)
            .map_err(err)
    }

    #[allow(clippy::too_many_arguments)]
    #[wasm_bindgen(js_name = addStroke)]
    pub fn add_stroke(
        &mut self,
        tool: &str,
        color: &str,
        width: f64,
        x: f64,
        y: f64,
        w: f64,
        points: &[f32],
    ) -> Result<String, JsError> {
        self.p
            .add_stroke(tool, color, width, Anchor { x, y, w }, points)
            .map_err(err)
    }

    #[allow(clippy::too_many_arguments)]
    #[wasm_bindgen(js_name = addPhoto)]
    pub fn add_photo(
        &mut self,
        sha: &str,
        ratio: f64,
        approx: bool,
        x: f64,
        y: f64,
        w: f64,
        rot: f64,
        scale: f64,
        taken_day: Option<String>,
        washi: Option<bool>,
    ) -> Result<String, JsError> {
        let taken_day = taken_day.as_deref().map(day).transpose()?;
        self.p
            .add_photo_print(
                sha,
                ratio,
                approx,
                Anchor { x, y, w },
                rot,
                scale,
                taken_day,
                washi.unwrap_or(false),
            )
            .map_err(err)
    }

    #[wasm_bindgen(js_name = setPhotoWashi)]
    pub fn set_photo_washi(&mut self, id: &str, washi: bool) -> Result<(), JsError> {
        self.p.set_photo_washi(id, washi).map_err(err)
    }

    #[allow(clippy::too_many_arguments)]
    #[wasm_bindgen(js_name = addWashi)]
    pub fn add_washi(
        &mut self,
        pattern: &str,
        tint: &str,
        x: f64,
        y: f64,
        w: f64,
        length: f64,
        rot: f64,
        scale: f64,
        tear: Option<String>,
    ) -> Result<String, JsError> {
        self.p
            .add_washi(
                pattern,
                tint,
                Anchor { x, y, w },
                length,
                rot,
                scale,
                tear.as_deref(),
            )
            .map_err(err)
    }

    #[allow(clippy::too_many_arguments)]
    #[wasm_bindgen(js_name = addStamp)]
    pub fn add_stamp(
        &mut self,
        model: &str,
        tint: &str,
        value: &str,
        x: f64,
        y: f64,
        w: f64,
        rot: f64,
        scale: f64,
        seed: Option<String>,
    ) -> Result<String, JsError> {
        self.p
            .add_stamp(
                model,
                tint,
                value,
                Anchor { x, y, w },
                rot,
                scale,
                seed.as_deref(),
            )
            .map_err(err)
    }

    #[wasm_bindgen(js_name = sealMonth)]
    pub fn seal_month(&mut self, month: &str, tint: &str) -> Result<bool, JsError> {
        self.p.seal_month(month, tint).map_err(err)
    }

    /// Les SHA-256 des photos référencées (corbeille comprise).
    pub fn media(&self) -> Vec<String> {
        self.p.media()
    }

    #[wasm_bindgen(js_name = moveItem)]
    pub fn move_item(&mut self, id: &str, x: f64, y: f64, w: f64) -> Result<(), JsError> {
        self.p.move_item(id, Anchor { x, y, w }).map_err(err)
    }

    pub fn transform(&mut self, id: &str, rot: f64, scale: f64) -> Result<(), JsError> {
        self.p.transform(id, rot, scale).map_err(err)
    }

    #[wasm_bindgen(js_name = deleteItem)]
    pub fn delete_item(&mut self, id: &str) -> Result<(), JsError> {
        self.p.delete_item(id).map_err(err)
    }

    #[wasm_bindgen(js_name = restoreItem)]
    pub fn restore_item(&mut self, id: &str) -> Result<(), JsError> {
        self.p.restore_item(id).map_err(err)
    }

    pub fn items(&self) -> Result<JsValue, JsError> {
        to_js(&self.p.items())
    }
}

impl Default for CarnetPage {
    fn default() -> Self {
        Self::new()
    }
}

/// Frontière des formats d'échange. Les blocs Markdown et HTML passent par readClipboard.
#[wasm_bindgen(js_name = importRows)]
pub fn import_rows(source: &str, format: &str) -> Result<JsValue, JsError> {
    let source = source.trim_start_matches('\u{feff}');
    match format {
        "csv" => {
            let mut reader = csv::ReaderBuilder::new()
                .has_headers(false)
                .from_reader(source.as_bytes());
            let rows = reader
                .records()
                .map(|record| record.map(|r| r.iter().map(str::to_owned).collect::<Vec<_>>()))
                .collect::<Result<Vec<_>, _>>()
                .map_err(err)?;
            to_js(&rows)
        }
        "json" => {
            let doc: serde_json::Value = serde_json::from_str(source).map_err(err)?;
            let entries = doc
                .as_array()
                .or_else(|| doc.get("entries").and_then(|v| v.as_array()))
                .ok_or_else(|| err("Liste d’entrées de journal absente"))?;
            let rows: Vec<_> = entries
                .iter()
                .map(|e| {
                    let text = e["text"]
                        .as_str()
                        .or(e["body"].as_str())
                        .or(e["content"].as_str())
                        .unwrap_or("");
                    let title = e["title"].as_str().unwrap_or("");
                    let date = e["creationDate"]
                        .as_str()
                        .or(e["date"].as_str())
                        .unwrap_or("");
                    let body = [title, text]
                        .into_iter()
                        .filter(|s| !s.trim().is_empty())
                        .collect::<Vec<_>>()
                        .join("\n\n");
                    (
                        date,
                        body,
                        e["uuid"].as_str().or(e["id"].as_str()).unwrap_or(""),
                    )
                })
                .collect();
            to_js(&rows)
        }
        _ => Err(err("Format de journal inconnu")),
    }
}
