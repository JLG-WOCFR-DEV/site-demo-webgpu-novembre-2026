import { humeurs } from "./textes.ts";
/**
 * Carnet — humeur du jour (P4c) : cinq niveaux, pour l'« année en pixels » de la vue Année.
 * Les couleurs vont du bleu froid (difficile) à l'ocre chaud (très bien), lisibles en clair et en sombre ;
 * elles ne portent jamais seules le sens : chaque niveau a un nom.
 */
export const MOODS = [
  { level: 1, name: humeurs.tresDifficile },
  { level: 2, name: humeurs.difficile },
  { level: 3, name: humeurs.entreLesDeux },
  { level: 4, name: humeurs.bien },
  { level: 5, name: humeurs.tresBien },
] as const;

export const moodName = (l: number) => MOODS.find((m) => m.level === l)?.name ?? "";
