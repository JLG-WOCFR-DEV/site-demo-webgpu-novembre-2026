import { collectionPlace, type Core, type Kind, type Suggestion } from "./core.ts";

type Starter = readonly [id: string, kind: Kind, text: string];
type Template = { id: string; name: string; motif: number; starters: readonly Starter[] };

export const templates: readonly Template[] = [
  { id: "vide", name: "Vide", motif: 11, starters: [] },
  { id: "livres", name: "Livres à lire", motif: 9, starters: [
    ["envie", "note", "Quel livre ai-je envie de lire ?"],
    ["avis", "note", "Qu’aimerais-je retenir de ma prochaine lecture ?"],
  ] },
  { id: "films", name: "Films et séries", motif: 10, starters: [
    ["film", "note", "Films à voir"],
    ["serie", "note", "Séries à commencer ou à reprendre"],
  ] },
  { id: "souhaits", name: "Liste de souhaits", motif: 12, starters: [
    ["envie", "note", "Une envie à garder en tête"],
  ] },
  { id: "voyage", name: "Voyage", motif: 7, starters: [
    ["avant", "note", "Avant le départ · Que préparer ?"],
    ["pendant", "note", "Pendant le voyage · Qu’aimerais-je découvrir ?"],
    ["apres", "note", "Au retour · Qu’ai-je envie de garder en mémoire ?"],
  ] },
  { id: "objectifs", name: "Objectifs de l’année", motif: 1, starters: [
    ["direction", "note", "Qu’est-ce qui compte pour moi cette année ?"],
    ["pas", "note", "Quel premier pas puis-je faire ?"],
  ] },
  { id: "courses", name: "Courses", motif: 6, starters: [
    ["reserve", "task", "Vérifier ce qui manque dans les placards"],
  ] },
  { id: "idees", name: "Idées", motif: 8, starters: [
    ["germe", "note", "Une idée que j’aimerais explorer"],
  ] },
  { id: "vidage", name: "Vider sa tête", motif: 4, starters: [] },
];

const preference = (id: string) => `collection:${id.toLowerCase()}.modele`;
export function templateOf(core: Core, id: string) {
  return templates.find(t => t.id === core.pref(preference(id))) ?? templates[0]!;
}

export function createTemplatedCollection(core: Core, model: string, name: string) {
  const template = templates.find(t => t.id === model) ?? templates[0]!;
  const id = core.createCollection(name.trim() || (template.id === "vide" ? "Nouvelle collection" : template.name));
  if (template.id !== "vide") core.setPref(preference(id), template.id);
  return id;
}

export function collectionStarters(core: Core, id: string, template: Template): Suggestion[] {
  const result: Suggestion[] = [];
  for (const [starter, kind, text] of template.starters) {
    const key = `modele:${id}:${template.id}:${starter}`;
    if (!core.isDismissed(key)) result.push({
      key, kind: "starter", entryId: "", text, entryKind: kind, time: null, from: collectionPlace(id),
    });
  }
  return result;
}
