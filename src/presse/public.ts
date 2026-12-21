/**
 * Presse — point d'entrée public pur, importable côté serveur (Node/SSR) sans aucun accès au DOM
 * ni chargement de l'éditeur Studio (Lot 22a).
 *
 * Rassemble les contrats stables utilisables par un site consommateur ou un générateur statique :
 * génération multipage, signal temporel unifié, scène GPU déclarative, sonde de coût,
 * transition partagée, verre/lentille, typographie éditoriale, caméra 3 plans et lumière.
 */

export {
  fixtureMaison,
  normaliserBase,
  normaliserOrigine,
  normaliserSlug,
  planifierSite,
  prefixeVersRacine,
  rendreSite,
  type ManifestePublication,
  type OffreProduitPubliee,
  type OptionsSite,
  type PagePubliee,
  type RedirectionPubliee,
  type SiteRendu,
  type TypePagePubliee,
} from "../vitrine/site.ts";

export {
  estLocale,
  inscrireRessources,
  ressourcesPage,
  type AdresseSite,
  type RessourcesPage,
} from "../vitrine/ressources.ts";

export {
  rendreSiteCreateur,
  type OptionsSiteCreateur,
} from "../createur/site.ts";

export {
  creerSignal,
  integrerFreinage,
  integrerRessortCritique,
  type CibleStyle,
  type EtatFreinage,
  type EtatRessort,
  type Instant,
  type OptionsSignal,
  type Signal,
} from "../gpu/signal.ts";

export {
  cleCompatibilite,
  creerCacheRessources,
  estimerOctetsRessource,
  octetsParPixel,
  planifierScene,
  sceneMaisonLumiere,
  type CacheRessources,
  type CauseRecalcul,
  type DescripteurRessource,
  type DureeDeVieRessource,
  type EtapeScene,
  type FormatRessource,
  type PlanScene,
  type StatsCacheRessources,
  type UsageRessource,
} from "../gpu/scene.ts";

export {
  creerSondeCout,
  percentile,
  type MesureImage,
  type ResumeMesures,
} from "../gpu/mesures.ts";

export {
  calculerReponseMatiere,
  PROFILS_LUMIERE,
  type FamilleMatiere,
  type ProfilEclairage,
  type ProfilLumiere,
  type ReponseMatiere,
  type Vecteur3,
} from "../gpu/lumiere-scene.ts";

export {
  choisirProprietaireTransition,
  creerControleurTransition,
  evaluerScenarioMaison,
  interpolerCadreSansEtirement,
  type ContexteDecisionTransition,
  type DeclencheurNavigation,
  type EtatCadreInterpole,
  type EtatNavigation,
  type EtatScenarioMaison,
  type PointInteret,
  type ProprietaireTransition,
  type RectCadre,
} from "../vitrine/transition.ts";

export {
  creerLentilleNav,
  resoudreSurfaceVerre,
  type EntreeMenu,
  type EtatLentille,
  type OptionsLentilleNav,
  type OptionsSurfaceVerre,
  type SurfaceVerreResolue,
} from "./lentille-nav.ts";

export {
  clampRole,
  COMPOSITIONS_TYPO,
  cssEchelleTypo,
  ROLES_TYPO,
  tailleEffectivePx,
  type CompositionTypo,
  type RoleTypo,
  type SpecRoleTypo,
} from "./echelle-typo.ts";

export {
  evaluerCameraPlans,
  PLANS_DEFAUT,
  type NomPlanCamera,
  type OptionsCameraPlans,
  type SpecPlanCamera,
  type TransformationPlan,
} from "./camera-plans.ts";
