/**
 * Carnet — répétitions : dire un rythme en mots.
 *
 * Les règles vivent dans le core (crates/carnet-core/src/recurrence.rs) : c'est lui qui propose
 * l'occurrence au crayon et qui en fait une ligne. Ici, seulement les libellés, tirés du jour d'origine
 * (« Chaque mardi », « Le 5 de chaque mois »), pour le menu d'une ligne, la marge d'une suggestion
 * et la liste des Réglages.
 */
import { agenda, repetitions } from "./textes.ts";
import type { Day, Every } from "./core.ts";

const utc = (day: Day) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))));
const fWeekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" });
const fMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });

export const EVERY: readonly Every[] = ["day", "weekday", "week", "twoWeeks", "month", "year"];

/** Le rythme d'une règle née le jour `start`, en mots. */
export function rhythmLabel(every: Every, start: Day): string {
  const date = utc(start);
  const dom = date.getUTCDate();
  switch (every) {
    case "calendar": return agenda.serieImportee;
    case "day": return repetitions.chaqueJour;
    case "weekday": return repetitions.joursOuvres;
    case "week": return repetitions.chaqueSemaine(fWeekday.format(date));
    case "twoWeeks": return repetitions.uneSemaineSurDeux(fWeekday.format(date));
    case "month": return repetitions.chaqueMois(dom);
    case "year": return repetitions.chaqueAnnee(`${dom === 1 ? repetitions.premier : dom} ${fMonth.format(date)}`);
  }
}

/** Les rythmes proposés pour une ligne de ce jour. Un jour de week-end ne propose pas « du lundi au vendredi ». */
export function repeatChoices(day: Day): [Every, string][] {
  const weekend = [0, 6].includes(utc(day).getUTCDay());
  return EVERY.filter(e => !(weekend && e === "weekday")).map(e => [e, rhythmLabel(e, day)]);
}
