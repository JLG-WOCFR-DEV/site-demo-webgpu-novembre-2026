import type { DbField,DbView,DbSpec,Query,DbResult,Cell } from "./database-types.ts";
/**
 * Carnet — le core Rust (carnet-core, via carnet-wasm) vu de TypeScript.
 *
 * Les types ci-dessous décrivent ce que les vues sérialisées par serde contiennent ; ils suivent
 * crates/carnet-core/src/{notebook,view}.rs. Le module wasm est généré par tools/carnet-wasm.sh.
 */
import init, { Carnet, CarnetPage } from "./wasm/carnet.js";

export type Day = string; // AAAA-MM-JJ, date de journal sans fuseau
export type Kind = "task" | "event" | "note";
export type State = "open" | "done" | "cancelled";
/** "day" | "week:<lundi>" | "month:<AAAA-MM>" | "collection:<id>" */
export type Scope = string;
export type Place = { scope: Scope; day: Day | null };
export type Departure = { from: Place; at: number; scheduled: boolean; to: Place | null };

export type BlockType = "paragraph" | "heading1" | "heading2" | "heading3" | "bulletList" | "numberedList" | "quote" | "callout" | "divider" | "toggle" | "code" | "image" | "table" | "pageLink" | "databaseView";
export type MarkType = "bold" | "italic" | "strike" | "code" | "highlight" | "link" | "date" | "page";
export type TextSpan = { start: number; len: number; marks: Partial<Record<MarkType, string>> };
export type ClipBlock = { text: string; spans?: TextSpan[]; block?: BlockType | null };
export type Entry = {
  spans?: TextSpan[];
  block?: BlockType;
  options?: Partial<Record<"icon" | "color" | "image" | "page" | "view" | "cover" | "folded", string>>;
  parent?: string;
  depth?: number;
  id: string;
  kind: Kind;
  state: State;
  priority: boolean;
  idea: boolean;
  hl?: number;
  reflection?: boolean;
  text: string;
  time: string | null;
  place: Place;
  createdAt: number;
  trail: Departure[];
  deletedAt: number | null;
};
/** Une ligne de vue. `departedTo` non nul : ligne « > » d'une place quittée. */
export type Line = Entry & { departedTo: Place | null; scheduled: boolean };

/** Les questions (prompt, gratitude) viennent de la coquille. */
export type SuggestionKind = "carry" | "plan" | "yearAgo" | "monthCarry" | "repeat" | "prompt" | "gratitude" | "starter";
/** Rythme d'une répétition (crates/carnet-core/src/recurrence.rs). */
export type Every = "day" | "weekday" | "week" | "twoWeeks" | "month" | "year" | "calendar";
/** Une ligne qui revient : proposée au crayon le jour venu, jamais écrite d'office. */
export type Repeat = { id: string; text: string; kind: Kind; time: string | null; every: Every; start: Day; entry: string | null };
export type Suggestion = {
  key: string;
  kind: SuggestionKind;
  entryId: string;
  text: string;
  entryKind: Kind;
  time: string | null;
  from: Place;
};
export type DayMemory = { day: Day; yearsAgo: number; mood: number; weather?: WeatherDay | null; suggestions: Suggestion[] };
export type DayView = { day: Day; memories: DayMemory[]; suggestionCount: number; lines: Line[]; departed: Line[]; suggestions: Suggestion[] };
export type WeekView = { monday: Day; days: DayView[]; notes: Line[]; departedNotes: Line[] };
export type CalendarDay = {
  day: Day;
  count: number;
  headline: string | null;
  previews: { entryId: string | null; time: string | null; text: string }[];
};
export type MonthView = { month: string; calendar: CalendarDay[]; lines: Line[]; departed: Line[]; suggestions: Suggestion[] };
export type MonthActivity = {
  done: number; open: number; events: number; writtenDays: number;
  moods: number[]; texts: string[];
};
export type ReviewAction = "carry" | "schedule" | "done" | "cancel";
export type MonthReview = {
  tasks: Pick<Entry, "id" | "text" | "place">[];
  carried: number;
  scheduled: number;
  done: number;
  cancelled: number;
  undo: { id: string; token: string; text: string } | null;
};
export type SearchHit = Entry & { sortTime: number; ranges: [number, number][] };
export type YearMonth = { month: string; lines: Line[]; days: number[]; moods: number[]; events: number; open: number; past: boolean; current: boolean };
export type YearView = { year: number; months: YearMonth[] };
export type SearchFilter = { priority?: boolean; kind?: Kind; state?: State; page?: string; from?: Day; to?: Day; after?: [number, string] };
export type Collection = { parent?: string; icon?: string; cover?: number; intention?: string; id: string; name: string; createdAt: number; count: number; open: number };
export type CollectionView = { collection: Collection; lines: Line[]; departed: Line[] };
export type WeatherDay = { day: Day; code: number; max: number; min: number };
export type TrackerRow = { id: string; name: string; days: boolean[]; count: number };
export type NewEntry = { kind?: Kind; text: string; time?: string | null; priority?: boolean; idea?: boolean; reflection?: boolean };
export type ImportReport = { imported: number; merged_copies: number; skipped: number };
export type DeviceInfo = { id: string; name: string | null; streams: { id: string; version: number }[] };

/** Les signatures typées de la classe générée (qui rend `any` pour les valeurs serde). */
export interface Core {
  devices(book: string): DeviceInfo[];
  renameDevice(book: string, device: string, name: string): boolean;
  registerDeviceStream(book: string, device: string, stream: string, version: number): boolean;
  apply(updates: Uint8Array[]): void;
  takeUpdates(): Uint8Array[];
  encodeState(): Uint8Array;
  stateVector(): Uint8Array;
  diff(sv: Uint8Array): Uint8Array;
  hasPending(): boolean;
  add(place: Place, entry: NewEntry): string;
  setText(id: string, text: string): void;
  spliceText(id: string, start: number, del: number, insert: string): void;
  formatText(id: string, start: number, len: number, key: MarkType, value: string | null): void;
  makeTask(id: string): void;
  setBlockType(id: string, kind: BlockType): void;
  setBlockOption(id: string, key: string, value: string | null): void;
  moveBlock(id: string, parent: string | null, before: string | null): void;
  readClipboard(source: string, html: boolean): ClipBlock[];
  writeClipboard(blocks: ClipBlock[]): [string, string];
  clearHistory(): void;
  breakHistory(): void;
  historyState(): [boolean, boolean];
  undoEdit(redo: boolean): boolean;
  setState(id: string, state: State): void;
  cycleState(id: string): State;
  setTime(id: string, time: string | null): void;
  setMarks(id: string, priority: boolean, idea: boolean): void;
  setHighlight(id: string, color: number): void;
  migrate(id: string, to: Place): void;
  delete(id: string): void;
  restore(id: string): void;
  purge(): number;
  dismiss(key: string): void;
  keep(key: string, on: Day): string;
  importV0(json: string): ImportReport;
  weekView(anyDay: Day, today: Day): WeekView;
  dayView(day: Day, today: Day, limit: number): DayView;
  monthActivity(month: string): MonthActivity;
  monthReview(month: string): MonthReview;
  reviewTask(month: string, id: string, action: ReviewAction, date?: Day): void;
  undoReview(month: string, id: string, token: string): void;
  monthView(month: string, today: Day): MonthView;
  yearView(year: number, today: Day): YearView;
  setMood(day: Day, level: number): boolean;
  mood(day: Day): number;
  search(query: string, limit: number): SearchHit[];
  get(id: string): Entry | null;
  all(): Entry[];
  isDismissed(key: string): boolean;
  repeats(): Repeat[];
  repeatOf(id: string): Repeat | null;
  importCalendar(plan: string): { added: number; series: number; cancelled: number; already: number; skipped: number };
  repeatEntry(id: string, every: Every): string;
  removeRepeat(id: string): boolean;
  createCollection(name: string): string;
  renameCollection(id: string, name: string): void;
  deleteCollection(id: string): void;
  restoreCollection(id: string): void;
  applyPeriodTemplate(place: Place, lines: NewEntry[]): boolean;
  movePage(id: string, parent: string | null, before: string | null): void;
  setPageDetail(id: string, key: "cover" | "icon" | "intention", value: string): void;
  migrateDatabases(): void;
  enableDatabase(id:string):void;
  dbSpec(id:string):DbSpec|null;
  dbField(id:string,field:DbField):void;
  dbView(id:string,view:DbView):void;
  dbCell(id:string,row:string,key:string,value:Cell):void;
  dbRenameRow(id:string,row:string,title:string):void;
  dbQuery(id:string,query:Query,month:string,offset:number,limit:number):DbResult;
  searchFiltered(query: string, filter: SearchFilter, limit: number): SearchHit[];
  backlinks(target: string): Entry[];
  collections(): Collection[];
  collectionView(id: string): CollectionView | null;
  createTracker(name: string): string;
  renameTracker(id: string, name: string): void;
  deleteTracker(id: string): void;
  restoreTracker(id: string): void;
  toggleTracker(id: string, day: Day): boolean;
  trackers(month: string): TrackerRow[];
  setWeather(day: Day, code: number, max: number, min: number, today: Day): boolean;
  weather(from: Day, to: Day): WeatherDay[];
  /** Préférences du carnet (P7) : elles voyagent avec lui (sauvegarde, versions). `null` retire la clé. */
  setPref(key: string, value: string | null): boolean;
  pref(key: string): string | undefined;
  prefs(): [string, string][];
  /** Schéma qui a écrit ce carnet (0 : jamais marqué) et schéma que ce module sait écrire. */
  schema(): number;
  observeSchema(version: number): void;
  supportedSchema(): number;
  /** Faux si le carnet vient d'une version plus récente : lecture seule. */
  writable(): boolean;
  stampSchema(): void;
  free(): void;
}

let ready: Promise<unknown> | null = null;

/**
 * Charge le module wasm (une fois) et ouvre un carnet vide. `wasm` : octets ou URL du module, pour
 * Node et les tests ; dans la page, le module se trouve à côté du JS généré.
 */
export async function createCore(wasm?: BufferSource | URL): Promise<Core> {
  ready ??= wasm ? init({ module_or_path: wasm }) : init();
  await ready;
  return new Carnet() as unknown as Core;
}

export const dayPlace = (day: Day): Place => ({ scope: "day", day });
export const weekPlace = (monday: Day): Place => ({ scope: `week:${monday}`, day: null });
/** Page du mois ; avec un jour, un rendez-vous daté noté sur cette page. */
export const monthPlace = (month: string, day: Day | null = null): Place => ({ scope: `month:${month}`, day });
export const collectionPlace = (id: string): Place => ({ scope: `collection:${id}`, day: null });

/* ───── Pages graphiques (autocollants, traits) ───── */
export type Anchor = { x: number; y: number; w: number };
export type StickerItem = { type: "sticker"; id: string; sticker: string; tint: string; anchor: Anchor; rot: number; scale: number; createdAt: number; z: number };
export type StrokeItem = { type: "stroke"; id: string; tool: string; color: string; width: number; anchor: Anchor; points: number[]; createdAt: number; z: number };
export type PhotoItem = { type: "photo"; id: string; sha: string; ratio: number; approx: boolean; takenDay?: Day | null; washi: boolean; anchor: Anchor; rot: number; scale: number; createdAt: number; z: number };
export type WashiItem = {
  type: "washi"; id: string; pattern: string; tint: string; anchor: Anchor;
  length: number; rot: number; scale: number; tear: string; createdAt: number; z: number;
};
export type StampItem = {
  type: "stamp"; id: string; model: string; tint: string; value: string; anchor: Anchor;
  rot: number; scale: number; seed: string; createdAt: number; z: number;
};
export type PageItem = StickerItem | StrokeItem | PhotoItem | WashiItem | StampItem;

export interface PageCore {
  schema(): number;
  apply(updates: Uint8Array[]): void;
  takeUpdates(): Uint8Array[];
  encodeState(): Uint8Array;
  hasPending(): boolean;
  isEmpty(): boolean;
  addSticker(sticker: string, tint: string, x: number, y: number, w: number, rot: number, scale: number): string;
  addStroke(tool: string, color: string, width: number, x: number, y: number, w: number, points: Float32Array): string;
  addPhoto(sha: string, ratio: number, approx: boolean, x: number, y: number, w: number, rot: number, scale: number, takenDay?: Day, washi?: boolean): string;
  setPhotoWashi(id: string, washi: boolean): void;
  addWashi(pattern: string, tint: string, x: number, y: number, w: number, length: number, rot: number, scale: number, tear?: string): string;
  addStamp(model: string, tint: string, value: string, x: number, y: number, w: number, rot: number, scale: number, seed?: string): string;
  sealMonth(month: string, tint: string): boolean;
  media(): string[];
  moveItem(id: string, x: number, y: number, w: number): void;
  transform(id: string, rot: number, scale: number): void;
  deleteItem(id: string): void;
  restoreItem(id: string): void;
  items(): PageItem[];
  free(): void;
}

/** Une page graphique vide (le module doit être chargé : après createCore). */
export const createPage = (): PageCore => new CarnetPage() as unknown as PageCore;

