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

  // Filtre : la rangée se dissout sur place, sans qu'aucune carte ne bouge. Un second filtre au milieu de la
  // dissolution repart de l'opacité peinte. La nouvelle rangée paraît ensuite, se développe de gauche à droite,
  // et aucun style figé ne reste.
  await bouton("Grille").click();
  const dissolution = await folio.evaluate(el => {
    const cliquer = nom => [...el.querySelectorAll(".folio-filtres button")].find(b => b.textContent === nom)
      .dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const cartes = [...el.querySelectorAll("[data-folio-piste] > figure")].filter(f => !f.hidden);
    const avant = cartes.map(f => f.getBoundingClientRect());
    cliquer("Baie");
    const premiere = cartes[0].getAnimations()[0];
    premiere.pause();
    premiere.currentTime = 80;
    const mi = Number(getComputedStyle(cartes[0]).opacity);
    const pendant = cartes.map(f => f.getBoundingClientRect());
    cliquer("Reliefs");
    const suite = cartes[0].getAnimations()[0];
    suite.pause();
    suite.currentTime = 0;
    const reprise = Number(getComputedStyle(cartes[0]).opacity);
    suite.play();
    const immobile = avant.every((r, i) => Math.abs(r.left - pendant[i].left) < 0.5 && Math.abs(r.top - pendant[i].top) < 0.5);
    return { nombre: cartes.filter(f => !f.hidden).length, mi, reprise, immobile };
  });
  assert.equal(dissolution.nombre, 6);
  assert.ok(dissolution.mi > 0 && dissolution.mi < 1 && Math.abs(dissolution.mi - dissolution.reprise) < 0.01);
  assert.ok(dissolution.immobile);
  await page.waitForFunction(() => document.querySelectorAll("[data-folio-piste] > figure:not([hidden])").length === 3);
  const entree = await folio.evaluate(el => [...el.querySelectorAll("[data-folio-piste] > figure")].filter(f => !f.hidden)
    .map(f => f.querySelector("img").getAnimations().map(a => a.effect.getTiming().delay)[0] ?? -1));
  assert.ok(entree.every(d => d >= 0) && entree.every((d, i) => i === 0 || d >= entree[i - 1]) && entree.at(-1) > entree[0]);
  await page.waitForFunction(() => !document.querySelector(".folio-pret").getAnimations({ subtree: true }).length);
  assert.ok(await folio.evaluate(el => [...el.querySelectorAll("[data-folio-piste] > figure, [data-folio-piste] > figure *")]
    .every(n => !n.style.opacity && !n.style.filter && !n.style.clipPath)));
  assert.equal(await piste.locator("figure:visible").count(), 3);
  // Un clic réel sur une carte que le nouveau filtre écarte, pendant qu'elle se dissout, n'ouvre pas un album vide :
  // la dissolution continue et la nouvelle rangée paraît.
  const ecartee = await piste.locator("figure", { has: page.locator("h2", { hasText: "Yosemite" }) }).boundingBox();
  await piste.evaluate(el => el.addEventListener("click", e => {
    const f = e.target.closest("figure");
    window.__carteCliquee = f && { cachee: f.hidden, dissolution: f.getAnimations().some(a => a.effect.getKeyframes().at(-1).opacity === "0") };
  }, { capture: true, once: true }));
  await bouton("Baie").click();
  await page.mouse.click(ecartee.x + ecartee.width / 2, ecartee.y + ecartee.height / 3);
  const cliquee = await page.evaluate(() => window.__carteCliquee);
  assert.ok(cliquee && !cliquee.cachee && cliquee.dissolution, JSON.stringify(cliquee));
  assert.equal(await folio.getAttribute("data-folio"), "grille", "un clic sur la carte écartée a ouvert l’album");
  await page.waitForFunction(() => document.querySelectorAll("[data-folio-piste] > figure:not([hidden])").length === 2, null, { timeout: 3000 });
  assert.equal(await folio.getAttribute("data-folio"), "grille");
  assert.equal(await compteur.innerText(), "02 / 02");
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

  // Une colonne de vignettes qui défile : elle suit la sélection en vague, la tête de colonne d'abord, sans
  // chevauchement ; les vignettes qui entrent se développent ; au repos, la colonne fait un arc vers la photo.
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.reload();
  await folio.waitFor();
  await bouton("Album").focus();
  await page.keyboard.press("Enter");
  const vague = await folio.evaluate(el => {
    const index = el.querySelector(".folio-index");
    for (let k = 0; k < 4; k++) el.querySelector(".folio-navigation button:last-child").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const boutons = [...index.children];
    const choisi = boutons.findIndex(b => b.getAttribute("aria-pressed") === "true");
    // La colonne monte : la vignette du haut part d'abord, chacune après celle qui la précède.
    const retards = boutons.flatMap((b, i) => b.getAnimations().filter(a => !(a instanceof CSSTransition)).map(a => [i, a.effect.getTiming().delay]));
    // Aucune vignette ne passe sur sa voisine pendant la vague.
    const vagues = boutons.flatMap(b => b.getAnimations().filter(a => !(a instanceof CSSTransition)));
    vagues.forEach(a => a.pause());
    let chevauche = false;
    for (let t = 0; t <= 700; t += 20) {
      vagues.forEach(a => { a.currentTime = t; });
      const r = boutons.map(b => b.getBoundingClientRect());
      for (let k = 1; k < r.length; k++) if (r[k].top < r[k - 1].bottom - 0.5) chevauche = true;
    }
    const developpees = boutons.filter(b => b.querySelector("img").getAnimations().some(a => /contrast\(0\)/.test(a.effect.getKeyframes()[0].filter)));
    // L'arc, une fois posé : la vignette choisie avance le plus vers la photo, ses voisines de moins en moins.
    for (const a of document.getAnimations()) a.finish();
    const ecarts = boutons.map(b => b.getBoundingClientRect().left);
    return { defile: index.scrollHeight > index.clientHeight, retards, developpees: developpees.length, choisi, ecarts, chevauche };
  });
  assert.ok(vague.defile && vague.retards.length > 1 && vague.developpees > 0 && !vague.chevauche, JSON.stringify(vague));
  for (const [d1, r1] of vague.retards) for (const [d2, r2] of vague.retards) if (d1 < d2) assert.ok(r1 <= r2);
  const { ecarts, choisi } = vague;
  for (let i = 0; i < ecarts.length; i++) for (let j = 0; j < ecarts.length; j++)
    if (Math.abs(i - choisi) < Math.abs(j - choisi)) assert.ok(ecarts[i] <= ecarts[j] + 0.01, `arc : ${ecarts.join(", ")}`);
  assert.ok(ecarts[choisi] < Math.max(...ecarts) - 5);
  // Le compteur roule comme un totaliseur : seul le chiffre qui change tourne, vers le haut en avançant, vers le
  // bas en reculant ; le compteur garde son texte, le calque disparaît ensuite ; au clavier, rien ne roule.
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.reload();
  await folio.waitFor();
  await bouton("Album").focus();
  await page.keyboard.press("Enter");
  const roule = await folio.evaluate(el => {
    const nav = el.querySelector(".folio-navigation"), [prec, suiv] = nav.querySelectorAll("button");
    const cliquer = b => b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const lire = () => {
      const calque = nav.querySelector(".folio-rouleau");
      const piles = calque ? [...calque.querySelectorAll(".folio-chiffre > span")] : [];
      return {
        texte: nav.querySelector("output").textContent, cache: calque?.getAttribute("aria-hidden"),
        transparent: getComputedStyle(nav.querySelector("output")).color === "rgba(0, 0, 0, 0)",
        piles: piles.length, depart: piles[0]?.getAnimations()[0]?.effect.getKeyframes()[0].transform,
      };
    };
    cliquer(suiv);
    const avance = lire();
    cliquer(prec);
    const recule = lire();
    return { avance, recule };
  });
  assert.equal(roule.avance.texte, "02 / 06");
  assert.ok(roule.avance.cache === "true" && roule.avance.transparent && roule.avance.piles === 1);
  assert.match(roule.avance.depart, /translateY\(0(px)?\)/);
  assert.equal(roule.recule.texte, "01 / 06");
  assert.ok(roule.recule.piles === 1 && /-50%/.test(roule.recule.depart));
  await page.waitForFunction(() => !document.querySelector(".folio-rouleau") && !document.querySelector(".folio-navigation output").style.color);
  await bouton("Image suivante").focus();
  await page.keyboard.press("Enter");
  assert.equal(await compteur.innerText(), "02 / 06");
  assert.equal(await folio.locator(".folio-rouleau").count(), 0);

  // Après un filtre, le trait de la carte choisie paraît avec son titre, pas avant la carte.
  await bouton("Bande").click();
  await bouton("Tout").click();
  await page.waitForFunction(() => !document.querySelector(".folio-pret").getAnimations({ subtree: true }).length);
  await bouton("Reliefs").click();
  await page.waitForFunction(() => document.querySelectorAll("[data-folio-piste] > figure:not([hidden])").length === 3);
  const trait = await folio.evaluate(el => {
    const legende = el.querySelector("figure.folio-selection figcaption");
    const a = legende?.getAnimations().find(x => x.effect.getKeyframes().some(k => k.boxShadow));
    return a ? { debut: a.effect.getKeyframes()[0].boxShadow, retard: a.effect.getTiming().delay } : null;
  });
  assert.ok(trait && /transparent|rgba\(0, 0, 0, 0\)/.test(trait.debut) && trait.retard > 0);

  assert.deepEqual(erreurs, []);
  console.log("Folio : filtres dissous puis développés, reprise du lancer, révélateur, vague et arc des vignettes, totaliseur, cadrage, hiérarchie et ordre de lecture vérifiés sur mobile et sur grand écran.");
} finally {
  await navigateur?.close();
  await serveur.close();
}
