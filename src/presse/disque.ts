/**
 * Accès disque local dans le navigateur (File System Access API), avec repli automatique
 * vers le téléchargement / import classique sur les navigateurs sans cette API (Firefox, Safari).
 *
 * Permet aux éditeurs Presse (Créateur, Vitrine, Diapo-créateur) d'ouvrir et de ré-enregistrer
 * directement un vrai fichier sur disque (Ctrl/⌘ S sans rouvrir de dialogue) sans dépendre
 * uniquement de `localStorage`.
 *
 * Pur vis-à-vis du DOM : testable sous Node en injectant un `hote` simulé.
 */

export interface FluxEcritureDisque {
  write(donnees: string | Blob | ArrayBuffer | ArrayBufferView): Promise<void>;
  close(): Promise<void>;
}

export interface PoigneeFichierDisque {
  readonly name: string;
  getFile(): Promise<{ name: string; text(): Promise<string> }>;
  createWritable(): Promise<FluxEcritureDisque>;
}

export interface FiltreTypeDisque {
  description?: string;
  accept: Record<string, string[]>;
}

export interface HoteDisque {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: FiltreTypeDisque[];
  }) => Promise<PoigneeFichierDisque[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: FiltreTypeDisque[];
  }) => Promise<PoigneeFichierDisque>;
}

export interface OptionsFichierDisque {
  /** Description affichée dans le sélecteur natif (« Projet Presse », « Boutique Vitrine »…). */
  description: string;
  /** Type MIME principal (« application/json », « text/html »). */
  mime: string;
  /** Extensions acceptées, avec le point (« .json », « .presse.json », « .html »). */
  extensions: readonly string[];
  /** Hôte portant les sélecteurs natifs (par défaut `globalThis`). */
  hote?: HoteDisque;
  /** Repli de téléchargement quand l'API disque est absente. */
  telechargerRepli?: (nom: string, contenu: string, mime: string) => void;
}

export interface ResultatOuverture {
  nom: string;
  texte: string;
  /** Vrai si une poignée disque a été liée (ré-enregistrement direct possible). */
  lie: boolean;
}

export interface ResultatEnregistrement {
  /** `disque` : écrit directement sur le disque ; `repli` : téléchargé ; `annule` : annulé par l'utilisateur. */
  mode: "disque" | "repli" | "annule";
  nom: string;
}

export interface FichierDisque {
  readonly disponible: boolean;
  estLie(): boolean;
  nom(): string | null;
  delier(): void;
  /** Ouvre le sélecteur natif et lit le fichier. Retourne `null` si annulé ou indisponible. */
  ouvrir(): Promise<ResultatOuverture | null>;
  /** Enregistre sur le fichier lié, ou ouvre « Enregistrer sous… », ou télécharge en repli. */
  enregistrer(
    contenu: string,
    options: { nomParDefaut: string; forcerDialogue?: boolean },
  ): Promise<ResultatEnregistrement>;
}

/** Indique si l'hôte propose les sélecteurs de fichiers locaux (File System Access API). */
export function disqueDisponible(hote: HoteDisque = globalThis as unknown as HoteDisque): boolean {
  return typeof hote.showOpenFilePicker === "function" && typeof hote.showSaveFilePicker === "function";
}

function estAnnulation(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { name?: string }).name === "AbortError";
}

function telechargerNavigateur(nom: string, contenu: string, mime: string): void {
  if (typeof document === "undefined") return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([contenu], { type: mime }));
  a.download = nom;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Crée un gestionnaire de fichier local avec mémorisation de la poignée disque et repli transparent. */
export function creerFichierDisque(options: OptionsFichierDisque): FichierDisque {
  const hote = options.hote ?? (globalThis as unknown as HoteDisque);
  const telecharger = options.telechargerRepli ?? telechargerNavigateur;
  const types: FiltreTypeDisque[] = [
    {
      description: options.description,
      accept: { [options.mime]: [...options.extensions] },
    },
  ];

  let poignee: PoigneeFichierDisque | null = null;

  return {
    get disponible() {
      return disqueDisponible(hote);
    },
    estLie() {
      return poignee !== null;
    },
    nom() {
      return poignee?.name ?? null;
    },
    delier() {
      poignee = null;
    },
    async ouvrir(): Promise<ResultatOuverture | null> {
      if (!hote.showOpenFilePicker) return null;
      try {
        const [p] = await hote.showOpenFilePicker({ multiple: false, types });
        if (!p) return null;
        const f = await p.getFile();
        const texte = await f.text();
        poignee = p;
        return { nom: f.name || p.name, texte, lie: true };
      } catch (err) {
        if (estAnnulation(err)) return null;
        throw err;
      }
    },
    async enregistrer(
      contenu: string,
      { nomParDefaut, forcerDialogue = false }: { nomParDefaut: string; forcerDialogue?: boolean },
    ): Promise<ResultatEnregistrement> {
      if (!hote.showSaveFilePicker) {
        telecharger(nomParDefaut, contenu, options.mime);
        return { mode: "repli", nom: nomParDefaut };
      }

      let cible = forcerDialogue ? null : poignee;
      if (!cible) {
        try {
          cible = await hote.showSaveFilePicker({
            suggestedName: poignee?.name ?? nomParDefaut,
            types,
          });
        } catch (err) {
          if (estAnnulation(err)) return { mode: "annule", nom: poignee?.name ?? nomParDefaut };
          throw err;
        }
      }

      const flux = await cible.createWritable();
      try {
        await flux.write(contenu);
        await flux.close();
      } catch (err) {
        // Si la poignée n'est plus autorisée, on la délie pour permettre un nouvel essai propre.
        if (cible === poignee) poignee = null;
        throw err;
      }
      poignee = cible;
      return { mode: "disque", nom: cible.name || nomParDefaut };
    },
  };
}
