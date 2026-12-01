import { strict as assert } from "node:assert";
import test from "node:test";
import { appareilMoteur, getDevice, onDeviceLost, simulateDeviceLoss } from "../components/device.ts";
import { ressourcesMoteur } from "./ressources-moteur.ts";

test("l'appareil survit au démontage du moteur si un composant le partage", async () => {
  let demandes = 0;
  let destructions = 0;
  const gpu = {
    requestAdapter: async () => ({
      features: new Set(["timestamp-query"]),
      requestDevice: async (desc: GPUDeviceDescriptor) => {
        demandes++;
        assert.deepEqual(desc.requiredFeatures, ["timestamp-query"]);
        return { lost: new Promise(() => {}), destroy: () => { destructions++; } };
      },
    }),
  };
  Object.defineProperty(navigator, "gpu", { configurable: true, value: gpu });
  const pertes: string[] = [];
  const retirer = onDeviceLost(raison => pertes.push("composant " + raison));
  try {
    const [composant, premier] = await Promise.all([getDevice(), appareilMoteur(() => pertes.push("ancien"))]);
    assert.equal(composant, premier.device);
    premier.liberer();
    assert.equal(destructions, 0);
    const second = await appareilMoteur(raison => pertes.push("moteur " + raison));
    assert.equal(second.device, composant);
    assert.equal(demandes, 1);
    assert.equal(await simulateDeviceLoss(), true);
    assert.deepEqual(pertes, ["moteur simulée", "composant simulée"]);
    const neuf = await appareilMoteur(() => {});
    second.liberer();
    assert.notEqual(neuf.device, composant);
    assert.equal(destructions, 1);
    neuf.liberer();
    neuf.liberer();
    assert.equal(destructions, 2);
    assert.equal(await simulateDeviceLoss(), false);
  } finally {
    retirer();
    Reflect.deleteProperty(navigator, "gpu");
  }
});

test("l'empreinte du moteur ne voit que ses écritures et le démontage libère seulement ses allocations", () => {
  let ecritures = 0;
  let destructions = 0;
  const natif = {
    queue: { writeBuffer: () => { ecritures++; } },
    createBuffer: () => ({ destroy: () => { destructions++; } }),
  };
  const moteur = ressourcesMoteur(natif as unknown as GPUDevice);
  let observees = 0;
  const ecrire = moteur.device.queue.writeBuffer;
  moteur.device.queue.writeBuffer = (...args) => { observees++; ecrire(...args); };
  const prive = moteur.device.createBuffer({ size: 8, usage: 4 });
  moteur.device.queue.writeBuffer(prive, 0, new Uint8Array(8));
  natif.createBuffer();
  natif.queue.writeBuffer();
  assert.equal(ecritures, 2);
  assert.equal(observees, 1);
  moteur.liberer();
  assert.equal(destructions, 1);
});
