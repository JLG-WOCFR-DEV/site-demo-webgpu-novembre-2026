/** Une vue privée de l'appareil partagé. Les méthodes natives gardent leur receveur WebIDL. Les écritures que le
 * moteur observe pour son sommeil ne touchent jamais la file vue par les autres utilisateurs de l'appareil. */
function vuePrivee<T extends object>(source: T, remplacements: Partial<T>): T {
  const methodes = new Map<PropertyKey, unknown>();
  return new Proxy(source, {
    get(objet, cle) {
      if (Object.hasOwn(remplacements, cle)) return Reflect.get(remplacements, cle);
      if (methodes.has(cle)) return methodes.get(cle);
      const membre = Reflect.get(objet, cle, objet);
      if (typeof membre !== "function") return membre;
      const methode = membre.bind(objet);
      methodes.set(cle, methode);
      return methode;
    },
    set(_objet, cle, valeur) {
      return Reflect.set(remplacements, cle, valeur);
    },
  });
}

export function ressourcesMoteur(natif: GPUDevice) {
  type Ressource = GPUBuffer | GPUTexture | GPUQuerySet;
  // Les références faibles laissent le navigateur libérer une ancienne cible de redimensionnement immédiatement.
  const ressources = new Set<WeakRef<Ressource>>();
  const oublis = new FinalizationRegistry<WeakRef<Ressource>>(ref => ressources.delete(ref));
  let ferme = false;
  function retenir<T extends Ressource>(ressource: T) {
    if (ferme) ressource.destroy();
    else {
      const ref = new WeakRef(ressource);
      ressources.add(ref);
      oublis.register(ressource, ref);
    }
    return ressource;
  }
  const queue = vuePrivee(natif.queue, {});
  const device = vuePrivee(natif, {
    queue,
    createBuffer: desc => retenir(natif.createBuffer(desc)),
    createTexture: desc => retenir(natif.createTexture(desc)),
    createQuerySet: desc => retenir(natif.createQuerySet(desc)),
  });
  return {
    device,
    liberer() {
      ferme = true;
      for (const ref of ressources) ref.deref()?.destroy();
      ressources.clear();
    },
  };
}
