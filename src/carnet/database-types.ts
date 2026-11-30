import { bases } from "./textes.ts";

export const TRACKERS_DB = "00000000000000000000000001";
export const MOODS_DB = "00000000000000000000000002";
export const systemBases = [
  [TRACKERS_DB, bases.trackers],
  [MOODS_DB, bases.moods],
] as const;
export const systemBase = (id: string) => systemBases.some(([key]) => key === id);
export type FieldKind = keyof typeof bases.kinds;
export type Layout = keyof typeof bases.layouts;
export type Cell = string | number | boolean | string[] | { start: string; end?: string } | null;
export type DbField = {
  id: string;
  name: string;
  kind: FieldKind;
  choices: string[];
  target: string;
  operation: string;
  sources: string[];
};
export type Filter = { all: Filter[] } | { any: Filter[] } | { field: string; op: string; value: Cell };
export type Query = {
  filter?: Filter | null;
  sorts?: { field: string; desc: boolean }[];
  group?: string;
  aggregate?: string;
};
export type DbView = {
  id: string;
  name: string;
  layout: Layout;
  query: Query;
  visible: string[];
  widths: Record<string, number>;
  date: string;
};
export type DbSpec = { fields: DbField[]; views: DbView[] };
export type DbRow = { id: string; title: string; values: Record<string, Cell> };
export type DbResult = {
  total: number;
  rows: DbRow[];
  groups: { key: string; count: number; sum: number; checked: number }[];
};
export function databaseId() {
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let time = Date.now(),
    prefix = "";
  for (let i = 0; i < 10; i++) {
    prefix = alphabet[time % 32] + prefix;
    time = Math.floor(time / 32);
  }
  return prefix + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => alphabet[b % 32]).join("");
}
export const titleField: DbField = {
  id: "title",
  name: bases.title,
  kind: "text",
  choices: [],
  sources: [],
  operation: "",
  target: "",
};
export const readonlyField = (f: DbField) => ["person", "created", "modified", "formula"].includes(f.kind);
export function display(v: Cell | undefined, f?: DbField): string {
  if (v == null) return "";
  if (typeof v === "object") return Array.isArray(v) ? v.join(", ") : [v.start, v.end].filter(Boolean).join(" – ");
  if (typeof v === "boolean") return v ? bases.yes : bases.no;
  if (typeof v === "number") {
    if (f?.kind === "created" || f?.kind === "modified") return new Date(v).toLocaleString("fr-FR");
    return (
      new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(v) + (f?.operation === "percent" ? " %" : "")
    );
  }
  return v;
}
