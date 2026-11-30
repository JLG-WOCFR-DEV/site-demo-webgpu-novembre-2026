/** Sur le build : node tools/visual/folio-interactions.mjs (PW_CHROMIUM peut désigner Chrome). */
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";

const serveur = await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
let navigateur;
try {
  navigateur = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  const page = await navigateur.newPage({ viewport: { width: 900, height: 900 } });
  const erreurs = [];
  page.on("pageerror", e => erreurs.push(e.message));
  await page.goto(`http://127.0.0.1:${serveur.httpServer.address().port}/folio.html`);
  const folio = page.locator(".folio-pret");
  await folio.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const bouton = nom => folio.getByRole("button", { name: nom, exact: true });
  const piste = folio.locator("[data-folio-piste]");
  const compteur = folio.locator("output");

  // Un deuxième filtre arrive exactement au milieu de l'entrée d'un tirage.
  await bouton("Grille").click();
  await bouton("Baie").click();
  const reprise = await folio.evaluate(el => {
    const cliquer = nom => [...el.querySelectorAll(".folio-filtres button")].find(b => b.textContent === nom)
      .dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    cliquer("Tout");
    const carte = el.querySelector('figure[data-folio-famille="Reliefs"]');
    const entree = carte.getAnimations()[0];
    entree.pause();
    entree.currentTime = 55;
    const avant = carte.getBoundingClientRect(), opacite = Number(getComputedStyle(carte).opacity);
    cliquer("Reliefs");
    const suite = carte.getAnimations()[0];
    suite.pause();
    suite.currentTime = 0;
    const apres = carte.getBoundingClientRect();
    return { opacite, reprise: Number(getComputedStyle(carte).opacity), dx: apres.left - avant.left, dy: apres.top - avant.top };
  });
  assert.ok(reprise.opacite > 0 && reprise.opacite < 1);
  assert.ok(Math.abs(reprise.opacite - reprise.reprise) < 0.01);
  assert.ok(Math.abs(reprise.dx) < 1 && Math.abs(reprise.dy) < 1);
  assert.equal(await piste.locator("figure:visible").count(), 3);
  await bouton("Tout").click();

  // Une pression pendant le lancer arrête le rail. Un clic ultérieur ouvre toujours l'image.
  await bouton("Bande").click();
  await bouton("Image suivante").focus();
  await page.keyboard.press("Home");
  const cadre = await piste.boundingBox();
  const y = cadre.y + 50;
  await page.mouse.move(cadre.x + cadre.width * .85, y);
  await page.mouse.down();
  await page.mouse.move(cadre.x + cadre.width * .4, y, { steps: 6 });
  await page.mouse.up();
  await page.mouse.down();
  const avantAppui = await piste.evaluate(el => el.scrollLeft);
  await page.waitForTimeout(90);
  assert.equal(await piste.evaluate(el => el.scrollLeft), avantAppui);
  await page.mouse.up();
  assert.equal(await folio.getAttribute("data-folio"), "bande");
  assert.equal(await piste.evaluate(el => el.scrollLeft), avantAppui);
  await page.mouse.click(cadre.x + cadre.width * .4, y);
  assert.equal(await folio.getAttribute("data-folio"), "album");

  // Feuilleter : le tirage précédent s'efface d'un coup, le cadre du suivant paraît en papier, puis le voile se lève.
  // Un second feuilletage pendant le révélateur repart du papier, sans voile en trop.
  await bouton("Le pont rouge").focus();
  await page.keyboard.press("Enter");
  await piste.locator("figure img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  const revele = await folio.evaluate(el => {
    const suivant = el.querySelector(".folio-navigation button:last-child");
    const avancer = () => suivant.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    avancer();
    const visibles = el.querySelectorAll("figure:not([hidden])").length;
    const photo = el.querySelector("figure:not([hidden]) img");
    const voile = el.querySelector(".folio-voile");
    const leve = voile.getAnimations()[0];
    leve.pause();
    const papier = leve.effect.getTiming().delay;
    const densite = [0, papier + 130, papier + 260, papier + 519].map(t => {
      leve.currentTime = t;
      return Number(getComputedStyle(voile).opacity);
    });
    const a = photo.getBoundingClientRect(), b = voile.getBoundingClientRect();
    const ecart = Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width), Math.abs(a.height - b.height));
    avancer();
    const apres = el.querySelectorAll(".folio-voile");
    const nouveau = Number(getComputedStyle(apres[0]).opacity);
    return { visibles, opacitePhoto: Number(getComputedStyle(photo).opacity), papier, densite, ecart, nombre: apres.length, nouveau };
  });
  assert.equal(revele.visibles, 1);
  assert.equal(revele.opacitePhoto, 1);
  assert.ok(revele.papier >= 60 && revele.ecart < 1);
  assert.equal(revele.densite[0], 1);
  assert.ok(revele.densite[1] > revele.densite[2] && revele.densite[2] > revele.densite[3] && revele.densite[3] < 0.05);
  assert.equal(revele.nombre, 1);
  assert.equal(revele.nouveau, 1);
  await page.waitForFunction(() => !document.querySelector(".folio-voile"));

  await bouton("Yosemite").focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "L’île");
  assert.equal(await compteur.innerText(), "04 / 06");
  assert.equal(await folio.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  await page.keyboard.press("Enter");
  assert.equal(await compteur.innerText(), "04 / 06");
  await bouton("Reliefs").click();
  assert.equal(await piste.locator("figure:visible h2").innerText(), "La ligne d’eau");
  await bouton("Image suivante").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Image précédente");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await compteur.innerText(), "02 / 03");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await bouton("Grille").click();
  await bouton("Tout").click();
  assert.ok(await folio.evaluate(el => el.getAnimations({ subtree: true }).every(a =>
    a.effect.getKeyframes().every(k => !k.transform || k.transform === "none"))));

  // Le bitmap garde ses proportions pendant le passage d'une carte recadrée à l'album.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const largeur of [1280, 390]) {
    await page.setViewportSize({ width: largeur, height: 844 });
    await page.reload();
    await folio.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await piste.locator("figure img").first().evaluate(img => img.decode());
    const mesures = await folio.evaluate(el => {
      const figure = el.querySelector("figure");
      const photo = figure.querySelector("img");
      const titre = figure.querySelector("h2");
      const notice = figure.querySelector("p");
      const avant = titre.getBoundingClientRect();
      figure.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      const vol = photo.getAnimations()[0], liaison = titre.getAnimations()[0];
      vol.pause();
      liaison.pause();
      liaison.currentTime = 0;
      const origine = titre.getBoundingClientRect();
      const ecartTitre = Math.max(Math.abs(avant.left - origine.left), Math.abs(avant.top - origine.top));
      const proportions = [0, 110, 210, 419].map(t => {
        vol.currentTime = t;
        const cadre = photo.getBoundingClientRect();
        return cadre.width / cadre.height;
      });
      const masqueDepart = vol.effect.getKeyframes()[0].clipPath;
      for (const a of el.getAnimations({ subtree: true })) a.finish();
      const image = photo.getBoundingClientRect(), libelle = titre.getBoundingClientRect();
      return { proportions, attendu: photo.naturalWidth / photo.naturalHeight, ecartTitre, masqueDepart,
        sousImage: libelle.top - image.bottom, alignement: libelle.top - image.top,
        titre: parseFloat(getComputedStyle(titre).fontSize), notice: parseFloat(getComputedStyle(notice).fontSize),
        deborde: document.documentElement.scrollWidth > innerWidth };
    });
    assert.ok(mesures.proportions.every(r => Math.abs(r - mesures.attendu) < 0.01));
    assert.match(mesures.masqueDepart, /inset/);
    assert.ok(mesures.ecartTitre < 1);
    assert.ok(!mesures.deborde && mesures.titre > mesures.notice * 1.5);
    if (largeur === 390) assert.ok(mesures.sousImage >= 0 && mesures.sousImage < 25);
    else assert.ok(Math.abs(mesures.alignement) < 2);

    // Observer les temps et le masque d'un paragraphe riche qui revient réellement à la ligne.
    const lecture = await folio.evaluate(el => {
      const f = el.querySelectorAll("figure")[1], p = f.querySelector("p");
      p.innerHTML = 'Les massifs <em>rouges</em> bordent le chemin. La maison de thé apparaît sous les pins, derrière les branches les plus basses.';
      const avant = p.innerHTML;
      el.querySelector(".folio-navigation button:last-child").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      const photo = el.querySelector(".folio-voile").getAnimations()[0].effect;
      const titre = f.querySelector("h2").getAnimations()[0].effect;
      const notice = p.getAnimations()[0].effect;
      return { temps: [photo, titre, notice].map(a => a.getTiming().delay), masques: notice.getKeyframes().length, intact: avant === p.innerHTML };
    });
    assert.ok(lecture.intact && lecture.masques >= 3);
    assert.ok(lecture.temps[0] < lecture.temps[1] && lecture.temps[1] < lecture.temps[2]);
  }
  // D'un portrait à un paysage : le papier prend d'emblée le format du paysage, le portrait a disparu.
  for (const largeur of [390, 1280]) {
    await page.setViewportSize({ width: largeur, height: 844 });
    await page.reload();
    await folio.waitFor();
    await bouton("Album").focus();
    await page.keyboard.press("Enter");
    const cadre = await folio.evaluate(async el => {
      const [portrait, paysage] = el.querySelectorAll("figure img");
      portrait.closest("picture")?.querySelectorAll("source").forEach(source => source.remove());
      portrait.removeAttribute("srcset");
      portrait.width = 180;
      portrait.height = 360;
      portrait.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="360"><rect width="180" height="360" fill="navy"/></svg>');
      await Promise.all([portrait.decode(), paysage.decode()]);
      const ancien = portrait.getBoundingClientRect();
      el.querySelector(".folio-navigation button:last-child").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      const voile = el.querySelector(".folio-voile").getBoundingClientRect(), image = paysage.getBoundingClientRect();
      return { ancienne: ancien.width, voile: voile.width, image: image.width, hauteur: Math.abs(voile.height - image.height), portraitCache: portrait.closest("figure").hidden };
    });
    assert.ok(cadre.portraitCache && cadre.voile > cadre.ancienne && Math.abs(cadre.voile - cadre.image) < 1 && cadre.hauteur < 1);
  }

  // Une colonne de vignettes qui défile : elle suit la sélection en vague, la plus proche d'abord.
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.reload();
  await folio.waitFor();
  await bouton("Album").focus();
  await page.keyboard.press("Enter");
  const vague = await folio.evaluate(el => {
    const index = el.querySelector(".folio-index");
    for (let k = 0; k < 4; k++) el.querySelector(".folio-navigation button:last-child").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const choisi = [...index.children].findIndex(b => b.getAttribute("aria-pressed") === "true");
    return { defile: index.scrollHeight > index.clientHeight, retards: [...index.children].flatMap((b, i) => b.getAnimations().map(a => [Math.abs(i - choisi), a.effect.getTiming().delay])) };
  });
  assert.ok(vague.defile && vague.retards.length > 1);
  for (const [d1, r1] of vague.retards) for (const [d2, r2] of vague.retards) if (d1 < d2) assert.ok(r1 <= r2);
  assert.deepEqual(erreurs, []);
  console.log("Folio : filtres interrompus, reprise du lancer, révélateur, vague des vignettes, cadrage, hiérarchie et ordre de lecture vérifiés sur mobile et sur grand écran.");
} finally {
  await navigateur?.close();
  await serveur.close();
}
