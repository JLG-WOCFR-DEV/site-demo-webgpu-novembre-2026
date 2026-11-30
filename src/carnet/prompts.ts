import { invitations, questionsDeSaison, questionsDuJour } from "./textes.ts";
import { collectionPlace, dayPlace, type Core, type Day, type Suggestion } from "./core.ts";
import { parseDay } from "./model.ts";

/**
 * Carnet — la question du jour : une invitation à écrire, au crayon, comme les suggestions.
 *
 * Une par jour, la même sur tous les appareils (tirée du jour lui-même, pas du hasard), seulement
 * aujourd'hui. « Écrire » en fait une note longue (la question, puis ta réponse en dessous) ; « Écarter »
 * la range jusqu'au lendemain. Les deux sont notés dans le carnet (clé `prompt:AAAA-MM-JJ`), donc la
 * question ne revient pas une fois traitée. Se désactive dans le pied de page.
 */

const seasonOf = (m: number) => (m <= 2 || m === 12 ? "hiver" : m <= 5 ? "printemps" : m <= 8 ? "ete" : "automne");

/** La question d'un jour (AAAA-MM-JJ) : déterministe, jamais la même deux jours de suite. Un jour sur sept,
 * une question de saison ; les autres jours, la liste est parcourue de 7 en 7 (7 et sa longueur sont premiers
 * entre eux : toutes y passent avant qu'une revienne). */
export function promptFor(day: string): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const ord = Math.round(Date.UTC(y, m - 1, Number(day.slice(8, 10))) / 864e5);
  if (ord % 7 === 0) {
    const s = questionsDeSaison[seasonOf(m)];
    return s[Math.floor(ord / 7) % s.length]!;
  }
  return questionsDuJour[(ord * 7 + y * 11) % questionsDuJour.length]!;
}

export const promptKey = (day: string) => `prompt:${day}`;

const gratitudeKey = (day: Day) => `gratitude:${day}`;
const eveningHour = 18;
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

/** Deux invitations indépendantes, sur la page d’aujourd’hui uniquement. */
export function dailyQuestions(core: Core, day: Day, hour: number): Suggestion[] {
  const questions: Suggestion[] = [];
  const note = { entryId: "", entryKind: "note", time: null, from: dayPlace(day) } as const;
  if (!core.isDismissed(promptKey(day))) {
    questions.push({ ...note, key: promptKey(day), kind: "prompt", text: promptFor(day) });
  }
  if (hour >= eveningHour && !core.isDismissed(gratitudeKey(day))) {
    questions.push({ ...note, key: gratitudeKey(day), kind: "gratitude", text: invitations.uneChoseBienAujourdhui });
  }
  return questions;
}

/** Une page restée ouverte traverse 18 h et minuit sans scruter l’horloge en continu. */
export function nextQuestionBoundary(now: Date) {
  const boundary = new Date(now);
  boundary.setHours(now.getHours() < eveningHour ? eveningHour : 24, 0, 0, 0);
  return boundary;
}

/** Le lien par identifiant suit un renommage. Un carnet existant peut déjà contenir « Gratitude ». */
export function addGratitude(core: Core, day: Day) {
  if (core.isDismissed(gratitudeKey(day))) return null;
  const pref = "gratitude.collection";
  const remembered = core.pref(pref);
  const collections = core.collections();
  const collection = collections.find(c => c.id === remembered)
    ?? collections.find(c => c.name.trim().toLocaleLowerCase("fr") === "gratitude");
  const col = collection?.id ?? core.createCollection(invitations.gratitude);
  const id = core.add(collectionPlace(col), { kind: "note", text: dateFormat.format(parseDay(day)) });
  core.setPref(pref, col);
  core.dismiss(gratitudeKey(day));
  return { col, id };
}

const KEY = "carnet.questions";
export function promptsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "non";
  } catch {
    return true;
  }
}
export function setPromptsOn(v: boolean) {
  try {
    localStorage.setItem(KEY, v ? "oui" : "non");
  } catch {
    /* rien */
  }
}
