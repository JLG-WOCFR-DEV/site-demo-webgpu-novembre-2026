import { commun, modeles } from "./textes.ts";
import { collectionPlace, type Core, type Kind, type Suggestion } from "./core.ts";

type Starter = readonly [id: string, kind: Kind, text: string];
type Template = { id: string; name: string; motif: number; starters: readonly Starter[] };

export const templates: readonly Template[] = [
  { id: "vide", name: modeles.vide, motif: 11, starters: [] },
  { id: "livres", name: modeles.livresALire, motif: 9, starters: [
    ["envie", "note", modeles.quelLivreAiJeEnvieDeLire],
    ["avis", "note", modeles.quaimeraisJeRetenirDeMaProchaineLecture],
  ] },
  { id: "films", name: modeles.filmsEtSeries, motif: 10, starters: [
    ["film", "note", modeles.filmsAVoir],
    ["serie", "note", modeles.seriesACommencerOuAReprendre],
  ] },
  { id: "souhaits", name: modeles.listeDeSouhaits, motif: 12, starters: [
    ["envie", "note", modeles.uneEnvieAGarderEnTete],
  ] },
  { id: "voyage", name: commun.voyage, motif: 7, starters: [
    ["avant", "note", modeles.avantLeDepartQuePreparer],
    ["pendant", "note", modeles.pendantLeVoyageQuaimeraisJeDecouvrir],
    ["apres", "note", modeles.souvenirDuVoyage],
  ] },
  { id: "objectifs", name: modeles.objectifsDeLannee, motif: 1, starters: [
    ["direction", "note", modeles.questionObjectifs],
    ["pas", "note", modeles.quelPremierPasPuisJeFaire],
  ] },
  { id: "courses", name: modeles.courses, motif: 6, starters: [
    ["reserve", "task", modeles.verifierCeQuiManqueDansLesPlacards],
  ] },
  { id: "idees", name: modeles.idees, motif: 8, starters: [
    ["germe", "note", modeles.uneIdeeQueJaimeraisExplorer],
  ] },
  { id: "vidage", name: modeles.viderSaTete, motif: 4, starters: [] },
];

const preference = (id: string) => `collection:${id.toLowerCase()}.modele`;
export function templateOf(core: Core, id: string) {
  return templates.find(t => t.id === core.pref(preference(id))) ?? templates[0]!;
}

export function createTemplatedCollection(core: Core, model: string, name: string) {
  const template = templates.find(t => t.id === model) ?? templates[0]!;
  const id = core.createCollection(name.trim() || (template.id === "vide" ? commun.nouvelleCollection : template.name));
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
