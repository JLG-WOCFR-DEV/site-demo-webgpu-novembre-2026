import test from "node:test";
import assert from "node:assert/strict";
import { creerFichierDisque, disqueDisponible, type HoteDisque, type PoigneeFichierDisque } from "./disque.ts";

function faussePoignee(nom: string, initial = ""): {
  poignee: PoigneeFichierDisque;
  ecritures: string[];
  fermetures: number;
} {
  let contenu = initial;
  const etat = {
    ecritures: [] as string[],
    fermetures: 0,
    poignee: null as unknown as PoigneeFichierDisque,
  };
  etat.poignee = {
    name: nom,
    async getFile() {
      return { name: nom, async text() { return contenu; } };
    },
    async createWritable() {
      return {
        async write(d) {
          contenu = String(d);
          etat.ecritures.push(contenu);
        },
        async close() {
          etat.fermetures++;
        },
      };
    },
  };
  return etat;
}

test("disque : repli téléchargement quand l'API est absente", async () => {
  const telecharges: { nom: string; contenu: string; mime: string }[] = [];
  const f = creerFichierDisque({
    description: "Projet Presse",
    mime: "application/json",
    extensions: [".json"],
    hote: {},
    telechargerRepli: (nom, contenu, mime) => telecharges.push({ nom, contenu, mime }),
  });

  assert.equal(disqueDisponible({}), false);
  assert.equal(f.disponible, false);
  assert.equal(await f.ouvrir(), null);

  const res = await f.enregistrer('{"v":2}', { nomParDefaut: "site.presse.json" });
  assert.deepEqual(res, { mode: "repli", nom: "site.presse.json" });
  assert.equal(telecharges.length, 1);
  assert.equal(telecharges[0]!.contenu, '{"v":2}');
});

test("disque : ouvrir lie le fichier puis enregistrer réécrit sans rouvrir de dialogue", async () => {
  const p = faussePoignee("mon-site.presse.json", '{"v":2,"name":"Atelier"}');
  let appelsSave = 0;
  const hote: HoteDisque = {
    async showOpenFilePicker() {
      return [p.poignee];
    },
    async showSaveFilePicker() {
      appelsSave++;
      return p.poignee;
    },
  };

  const f = creerFichierDisque({
    description: "Projet Presse",
    mime: "application/json",
    extensions: [".json"],
    hote,
  });

  assert.equal(f.disponible, true);
  assert.equal(f.estLie(), false);

  const ouvert = await f.ouvrir();
  assert.deepEqual(ouvert, {
    nom: "mon-site.presse.json",
    texte: '{"v":2,"name":"Atelier"}',
    lie: true,
  });
  assert.equal(f.estLie(), true);
  assert.equal(f.nom(), "mon-site.presse.json");

  const r1 = await f.enregistrer('{"v":2,"name":"Atelier 2"}', { nomParDefaut: "autre.json" });
  assert.deepEqual(r1, { mode: "disque", nom: "mon-site.presse.json" });
  assert.equal(appelsSave, 0, "ré-enregistre directement sur la poignée liée");
  assert.deepEqual(p.ecritures, ['{"v":2,"name":"Atelier 2"}']);
  assert.equal(p.fermetures, 1);

  const r2 = await f.enregistrer('{"v":2,"name":"Copie"}', {
    nomParDefaut: "copie.json",
    forcerDialogue: true,
  });
  assert.equal(r2.mode, "disque");
  assert.equal(appelsSave, 1, "forcerDialogue ouvre Enregistrer sous");
});

test("disque : annulation utilisateur (AbortError) ne lève pas d'erreur", async () => {
  const abort = Object.assign(new Error("annulé"), { name: "AbortError" });
  const hote: HoteDisque = {
    async showOpenFilePicker() {
      throw abort;
    },
    async showSaveFilePicker() {
      throw abort;
    },
  };

  const f = creerFichierDisque({
    description: "Boutique",
    mime: "application/json",
    extensions: [".json"],
    hote,
  });

  assert.equal(await f.ouvrir(), null);
  assert.deepEqual(await f.enregistrer("{}", { nomParDefaut: "boutique.vitrine.json" }), {
    mode: "annule",
    nom: "boutique.vitrine.json",
  });
});
