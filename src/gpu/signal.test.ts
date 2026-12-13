import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setClockSource } from "./clock.ts";
import { creerSignal, integrerFreinage, integrerRessortCritique, type Instant } from "./signal.ts";

describe("gpu/signal — signal temporel unifié et indépendance de fréquence (Lot 13a)", () => {
  it("prouve l'invariance exacte du freinage à 60, 90, 120, 144, 165 Hz et en cadence irrégulière", () => {
    const vitesseInitiale = 1000; // px/s
    const friction = 3.5; // s^-1
    const dureeMs = 1000;
    const reference = integrerFreinage(vitesseInitiale, friction, dureeMs / 1000);

    const frequences = [60, 90, 120, 144, 165];
    for (const hz of frequences) {
      const pasMs = 1000 / hz;
      const sig = creerSignal({ friction, seuilVitesse: 0 });
      sig.lancer(vitesseInitiale, 0);
      let t = 0;
      while (t + pasMs < dureeMs) {
        t += pasMs;
        sig.echantillonner(t);
      }
      const fin = sig.echantillonner(dureeMs);
      assert.ok(
        Math.abs(fin.position - reference.deplacement) < 1e-6,
        `dérive trop forte à ${hz} Hz : ${fin.position} vs ${reference.deplacement}`,
      );
      assert.ok(
        Math.abs(fin.vitesseParSeconde - reference.vitesse) < 1e-6,
        `vitesse divergente à ${hz} Hz : ${fin.vitesseParSeconde} vs ${reference.vitesse}`,
      );
    }

    // Cadence irrégulière (alternance 5 ms, 33 ms, 8 ms, 27 ms, 11 ms, 19 ms)
    const pasIrreguliers = [5, 33, 8, 27, 11, 19];
    const sigIrr = creerSignal({ friction, seuilVitesse: 0 });
    sigIrr.lancer(vitesseInitiale, 0);
    let t = 0;
    let i = 0;
    while (t < dureeMs) {
      const pas = pasIrreguliers[i++ % pasIrreguliers.length]!;
      t = Math.min(dureeMs, t + pas);
      sigIrr.echantillonner(t);
    }
    const finIrr = sigIrr.instant();
    assert.ok(
      Math.abs(finIrr.position - reference.deplacement) < 1e-6,
      `dérive irrégulière : ${finIrr.position} vs ${reference.deplacement}`,
    );
  });

  it("prouve l'invariance du ressort amorti critique et la continuité lors d'un changement de cible à mi-course", () => {
    const simuler = (hz: number) => {
      const pas = 1000 / hz;
      const sig = creerSignal({ frequenceRappel: 12, seuilPosition: 0, seuilVitesse: 0 });
      sig.viser(200, 0);
      let t = 0;
      while (t + pas < 180) {
        t += pas;
        sig.echantillonner(t);
      }
      sig.echantillonner(180);
      const miCourse = sig.instant();
      assert.ok(miCourse.vitesseParSeconde > 0, "la vitesse doit être positive en montant vers 200");
      // Renversement de cible à mi-course : la vitesse est conservée au point d'inversion.
      sig.viser(40, 180);
      assert.equal(sig.instant().position, miCourse.position);
      assert.equal(sig.instant().vitesseParSeconde, miCourse.vitesseParSeconde);
      t = 180;
      while (t + pas < 600) {
        t += pas;
        sig.echantillonner(t);
      }
      return sig.echantillonner(600);
    };

    const r60 = simuler(60);
    const r144 = simuler(144);
    assert.ok(Math.abs(r60.position - r144.position) < 1e-6);
    assert.ok(Math.abs(r60.vitesseParSeconde - r144.vitesseParSeconde) < 1e-6);

    // Contrôle direct sur un pas complet vs deux demi-pas.
    const direct = integrerRessortCritique(0, 100, 50, 10, 0.2);
    const a = integrerRessortCritique(0, 100, 50, 10, 0.1);
    const b = integrerRessortCritique(a.position, 100, a.vitesse, 10, 0.1);
    assert.ok(Math.abs(direct.position - b.position) < 1e-9);
    assert.ok(Math.abs(direct.vitesse - b.vitesse) < 1e-9);
  });

  it("conserve le signe de vitesse, gère une pause d'onglet sans saut et s'arrête au repos", () => {
    const sig = creerSignal({ friction: 4, seuilVitesse: 1, seuilPauseMs: 300 });
    sig.lancer(-400, 0);
    const a = sig.echantillonner(100);
    assert.ok(a.position < 0);
    assert.ok(a.vitesseParSeconde < 0);

    // Pause d'onglet de 5 secondes : aucun saut de position à la reprise.
    const reprise = sig.echantillonner(5100);
    assert.equal(reprise.position, a.position);
    assert.equal(reprise.deltaS, 0);

    // La course reprend ensuite normalement jusqu'au repos.
    let t = 5100;
    let appels = 0;
    while (!sig.auRepos() && appels < 400) {
      t += 16;
      sig.echantillonner(t);
      appels++;
    }
    assert.equal(sig.auRepos(), true);
    assert.equal(sig.instant().vitesseParSeconde, 0);
  });

  it("synchronise exactement la même valeur entre CSS et GPU via clockNow() et respecte mouvementReduit", () => {
    let horloge = 1000;
    const source = { get now() { return horloge; } };
    setClockSource(source);

    try {
      const css = new Map<string, string>();
      const gpuSnapshots: Instant[] = [];
      const sig = creerSignal({
        plage: [0, 200],
        cibleCss: {
          setProperty(k, v) { css.set(k, v); },
          removeProperty(k) { css.delete(k); },
        },
        surGpu(inst) { gpuSnapshots.push(inst); },
      });

      sig.viser(200);
      horloge += 16;
      const inst = sig.echantillonner();
      assert.equal(gpuSnapshots.length, 1);
      assert.equal(gpuSnapshots[0], inst);
      assert.equal(css.get("--signal-p"), String(inst.progression));
      assert.equal(css.get("--signal-v"), String(inst.vitesseParSeconde));
      assert.equal(css.get("--signal-pos"), String(inst.position));

      // Aucune écriture supplémentaire une fois le signal au repos.
      sig.fixer(200);
      const nbAvant = gpuSnapshots.length;
      horloge += 16;
      sig.echantillonner();
      assert.equal(gpuSnapshots.length, nbAvant);

      sig.detruire();
      assert.equal(css.size, 0);

      // Mode mouvement réduit : la cible est atteinte immédiatement sans oscillation.
      const sigReduit = creerSignal({ mouvementReduit: true });
      sigReduit.viser(150, 0);
      assert.equal(sigReduit.instant().position, 150);
      assert.equal(sigReduit.auRepos(), true);
      assert.equal(sigReduit.instant().mouvementReduit, true);
    } finally {
      setClockSource(null);
    }
  });
});
