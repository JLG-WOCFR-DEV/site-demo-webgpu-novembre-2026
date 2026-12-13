/**
 * Sonde de coût réel (Lot 14a) : sépare explicitement l'intervalle entre images,
 * le temps JS, le temps GPU (uniquement lorsqu'une vraie mesure horodatée existe),
 * les images manquées (> 1,5 période), les dimensions de textures et les octets estimés.
 */
import { estimerOctetsRessource, type FormatRessource } from "./scene.ts";

export interface MesureImage {
  /** Intervalle réel entre deux images affichées (ms). Ne représente jamais le temps GPU. */
  readonly intervalleMs: number;
  /** Temps CPU/JS de préparation de l'image (ms). */
  readonly tempsJsMs: number;
  /** Temps GPU mesuré par timestamp query (ms), ou `null` si indisponible. */
  readonly tempsGpuMs?: number | null;
  /** Vrai si la scène est considérée statique / au repos sur cet échantillon. */
  readonly auRepos?: boolean;
  /** Vrai si au moins une soumission GPU a eu lieu sur cette image. */
  readonly soumissionGpu?: boolean;
}

export interface ResumeMesures {
  readonly images: number;
  readonly periodeCibleMs: number;
  readonly medianeIntervalleMs: number;
  readonly p95IntervalleMs: number;
  readonly medianeJsMs: number;
  readonly p95JsMs: number;
  readonly tempsGpuDisponible: boolean;
  readonly medianeGpuMs: number | null;
  readonly p95GpuMs: number | null;
  readonly imagesManquees: number;
  readonly partManquees: number;
  readonly soumissionsAuRepos: number;
  readonly texturesActives: number;
  readonly octetsTexturesActifs: number;
  readonly picOctetsTextures: number;
}

export function percentile(valeurs: readonly number[], p: number): number {
  if (valeurs.length === 0) return 0;
  const triees = [...valeurs].sort((a, b) => a - b);
  const idx = Math.min(triees.length - 1, Math.max(0, Math.ceil((p / 100) * triees.length) - 1));
  return triees[idx]!;
}

export function creerSondeCout(periodeCibleMs = 1000 / 60) {
  const intervalles: number[] = [];
  const tempsJs: number[] = [];
  const tempsGpu: number[] = [];
  const textures = new Map<string, { largeur: number; hauteur: number; format: FormatRessource; octets: number }>();
  let manquees = 0;
  let soumissionsAuRepos = 0;
  let octetsActifs = 0;
  let picOctets = 0;

  return {
    enregistrerImage(m: MesureImage) {
      if (Number.isFinite(m.intervalleMs) && m.intervalleMs > 0) {
        intervalles.push(m.intervalleMs);
        if (m.intervalleMs > periodeCibleMs * 1.5) manquees++;
      }
      if (Number.isFinite(m.tempsJsMs) && m.tempsJsMs >= 0) {
        tempsJs.push(m.tempsJsMs);
      }
      if (typeof m.tempsGpuMs === "number" && Number.isFinite(m.tempsGpuMs) && m.tempsGpuMs >= 0) {
        tempsGpu.push(m.tempsGpuMs);
      }
      if (m.auRepos && m.soumissionGpu) {
        soumissionsAuRepos++;
      }
    },

    enregistrerTexture(id: string, largeur: number, hauteur: number, format: FormatRessource) {
      const prec = textures.get(id);
      if (prec) octetsActifs -= prec.octets;
      const octets = estimerOctetsRessource({ largeur, hauteur, format });
      textures.set(id, { largeur, hauteur, format, octets });
      octetsActifs += octets;
      if (octetsActifs > picOctets) picOctets = octetsActifs;
    },

    libererTexture(id: string) {
      const prec = textures.get(id);
      if (!prec) return;
      octetsActifs -= prec.octets;
      textures.delete(id);
    },

    resumer(): ResumeMesures {
      const images = intervalles.length;
      const tempsGpuDisponible = tempsGpu.length > 0;
      return {
        images,
        periodeCibleMs: Math.round(periodeCibleMs * 100) / 100,
        medianeIntervalleMs: Math.round(percentile(intervalles, 50) * 100) / 100,
        p95IntervalleMs: Math.round(percentile(intervalles, 95) * 100) / 100,
        medianeJsMs: Math.round(percentile(tempsJs, 50) * 100) / 100,
        p95JsMs: Math.round(percentile(tempsJs, 95) * 100) / 100,
        tempsGpuDisponible,
        medianeGpuMs: tempsGpuDisponible ? Math.round(percentile(tempsGpu, 50) * 100) / 100 : null,
        p95GpuMs: tempsGpuDisponible ? Math.round(percentile(tempsGpu, 95) * 100) / 100 : null,
        imagesManquees: manquees,
        partManquees: images > 0 ? Math.round((manquees / images) * 10000) / 10000 : 0,
        soumissionsAuRepos,
        texturesActives: textures.size,
        octetsTexturesActifs: octetsActifs,
        picOctetsTextures: picOctets,
      };
    },
  };
}
