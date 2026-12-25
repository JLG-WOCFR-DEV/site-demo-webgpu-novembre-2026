/**
 * Presse — les scènes des sites de référence, traversées dans Chrome. Appelé par `essai-selection.mjs`.
 *
 * Forma : le plan devient la grille, et revient. Chromatic : la page prend la palette de la teinte vue, puis la rend.
 * Abysses : l'eau s'assombrit, l'onde se voit, la scène survit à la perte de la carte graphique. Mémoire : la carte, la
 * frise et la notice disent la même chose, les filtres marchent sans script. Orbital : l'objet 3D est dessiné.
 * Chaque scène est aussi vue sans WebGPU, sans JavaScript, à 360 px et en mouvement réduit.
 */
import path from "node:path";
import { PNG } from "pngjs";

export const CAS_SCENES = {
  gpu: {},
  "sans-gpu": {},
  "sans-js": { javaScriptEnabled: false },
  "360px": { viewport: { width: 360, height: 740 } },
  reduit: { reducedMotion: "reduce" },
};

/** Amène la scène à l'avancée p (0 : son haut touche celui de l'écran ; 1 : son bas touche le bas). */
const avancer = (page, p) => page.evaluate((p) => {
  const s = document.querySelector("[data-recit]");
  scrollTo({ top: scrollY + s.getBoundingClientRect().top + p * Math.max(0, s.offsetHeight - innerHeight), behavior: "instant" });
}, p);
const pixels = async (page, clip) => PNG.sync.read(await page.screenshot({ scale: "css", ...(clip && { clip }) })).data;
const clarte = (d) => { let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2]; return s / (d.length * 0.75); };
const ecart = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]); return s / a.length; };

/** Attend qu'une condition de page soit vraie ; sinon, dit laquelle. */
const attendre = (page, dire, quoi, f, arg) => page.waitForFunction(f, arg, { timeout: 20000 }).then(() => true, () => (dire(quoi), false));

/** Les photos de la scène se décodent toutes une fois demandées, et aucune n'est cachée. */
async function photosLues(page, dire) {
  const manque = await page.evaluate(async () => {
    const photos = [...document.querySelectorAll("[data-recit] img")];
    photos.forEach((x) => (x.loading = "eager"));
    const delai = new Promise((f) => setTimeout(f, 5000));
    await Promise.all(photos.map((x) => Promise.race([x.decode().catch(() => {}), delai])));
    return photos.filter((x) => !x.naturalWidth || !x.checkVisibility({ opacityProperty: true })).map((x) => x.src);
  });
  if (manque.length) dire(`photos absentes ou cachées : ${manque.join(", ")}`);
}

const SCENES = {
  async forma(page, cas, dire) {
    const etat = () => page.evaluate(() => {
      const s = document.querySelector("[data-recit]");
      const r = [...s.querySelectorAll("[data-recit-piece]")].map((el) => el.getBoundingClientRect());
      const chevauche = r.some((a, i) => r.slice(i + 1).some((b) => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2));
      return { classe: s.className, photo: s.querySelector("figure").checkVisibility() && getComputedStyle(s.querySelector("figure")).clipPath, chevauche, bas: Math.max(...r.map((x) => x.bottom)) - innerHeight, places: r.map((x) => `${Math.round(x.left)},${Math.round(x.width)}`).join(" ") };
    });
    await photosLues(page, dire);
    if (cas === "sans-js" || cas === "reduit") {
      const e = await etat();
      if (/est-plan/.test(e.classe)) dire("le plan est armé");
      if (e.chevauche || !/inset\(0(px|%)?( |\))/.test(e.photo)) dire(`grille incomplète (${JSON.stringify(e)})`);
      return;
    }
    await avancer(page, 0);
    await attendre(page, dire, "le plan ne s'arme pas", () => document.querySelector("[data-recit].est-plan"));
    await page.waitForTimeout(200);
    const a = await etat();
    await avancer(page, 1);
    await attendre(page, dire, "la grille ne se pose pas", () => document.querySelector("[data-recit].est-pose"));
    const b = await etat();
    await avancer(page, 0);
    await attendre(page, dire, "la grille ne redevient pas un plan", () => !document.querySelector("[data-recit].est-pose"));
    const c = await etat();
    if (a.chevauche || b.chevauche) dire("des pièces se chevauchent");
    if (a.places === b.places) dire("les murs ne bougent pas");
    if (a.places !== c.places) dire("le retour ne rend pas le même plan");
    if (!/inset\(100%/.test(a.photo) || !/inset\(0(px|%)?( |\))/.test(b.photo)) dire(`photos : ${a.photo} au plan, ${b.photo} à la grille`);
    if (a.bas > 1 || b.bas > 1) dire(`la scène dépasse l'écran de ${Math.max(a.bas, b.bas).toFixed(0)} px`);
    return "plan → grille → plan";
  },

  async chromatic(page, cas, dire) {
    const palettes = await page.evaluate(() => [...document.querySelectorAll("[data-recit-teinte]")].map((x) => x.getAttribute("data-recit-teinte").split(" ")[0].toLowerCase()));
    const papier = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--paper").trim().toLowerCase());
    const attendrePapier = (quoi, c) => attendre(page, async (m) => dire(`${m} (${await papier()} au lieu de ${c})`), quoi, (c) => getComputedStyle(document.documentElement).getPropertyValue("--paper").trim().toLowerCase() === c, c);
    await photosLues(page, dire);
    await avancer(page, 0);
    if (cas === "sans-js") {
      const e = await page.evaluate(() => {
        const defile = [...document.querySelectorAll("[data-recit] *")].some((x) => x.scrollWidth > x.clientWidth + 10 && /auto|scroll/.test(getComputedStyle(x).overflowX));
        return { defile, boutons: [...document.querySelectorAll("[data-recit] button")].filter((x) => x.checkVisibility()).length };
      });
      if (!e.defile) dire("la rangée ne défile pas");
      if (e.boutons) dire("des boutons sans effet sont montrés");
      return;
    }
    const base = await page.evaluate(() => { const r = document.documentElement, v = r.style.getPropertyValue("--paper"); r.style.removeProperty("--paper"); const b = getComputedStyle(r).getPropertyValue("--paper").trim().toLowerCase(); if (v) r.style.setProperty("--paper", v); return b; });
    await attendrePapier("la page ne prend pas la première teinte", palettes[0]);
    await page.click("[data-rail-suivant]");
    await attendrePapier("la page ne prend pas la teinte suivante", palettes[1]);
    await page.focus("[data-rail]");
    await page.keyboard.press("ArrowRight");
    await attendrePapier("la flèche du clavier ne change pas de teinte", palettes[2]);
    const compte = await page.textContent("[data-recit-compte]");
    if (compte !== `3 / ${palettes.length}`) dire(`compteur « ${compte} »`);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await attendrePapier("la page garde la teinte en quittant la scène", base);
    return `${palettes.length} teintes`;
  },

  async abysses(page, cas, dire) {
    const eau = cas !== "sans-gpu" && cas !== "sans-js";
    await avancer(page, 0);
    if (eau) await attendre(page, dire, "l'eau n'est pas dessinée", () => document.querySelector("[data-recit].est-gpu canvas"));
    await page.waitForTimeout(700);
    const haut = clarte(await pixels(page));
    if (eau && cas === "gpu") {
      // L'onde d'un appui change plus l'image, autour du pointeur, que le mouvement propre de l'eau.
      const [x, y] = [900, 300], clip = { x: x - 150, y: y - 150, width: 300, height: 300 };
      await page.mouse.move(x, y);
      await page.waitForTimeout(3200);
      const mesurer = async (geste) => { const a = await pixels(page, clip); await geste(); await page.waitForTimeout(260); return ecart(a, await pixels(page, clip)); };
      const calme = await mesurer(async () => {});
      const onde = await mesurer(() => page.mouse.click(x, y));
      if (onde < calme * 1.2) dire(`l'onde ne se voit pas (${onde.toFixed(2)} contre ${calme.toFixed(2)} sans appui)`);
    }
    if (cas === "reduit") {
      const [a, b] = [await pixels(page), (await page.waitForTimeout(500), await pixels(page))];
      if (ecart(a, b) > 0.05) dire("l'eau bouge en mouvement réduit");
    }
    await avancer(page, 0.82);
    await page.waitForTimeout(700);
    const bas = clarte(await pixels(page));
    if (bas > haut * 0.7) dire(`le fond n'est pas plus sombre que la surface (${haut.toFixed(0)} → ${bas.toFixed(0)})`);
    if (cas === "sans-js") return;
    const jauge = await page.evaluate(() => document.querySelector("[data-recit-jauge]")?.textContent ?? "");
    if (!/^−[\d\u00a0]{4,} m · [\d\u00a0]+ bar$/.test(jauge)) dire(`profondeur « ${jauge} »`);
    // Les paliers sont de vrais liens : on arrive, et le lien le dit.
    const lien = page.locator("[data-recit-ancres] a").nth(1);
    if (await lien.isVisible()) {
      await lien.click();
      await attendre(page, dire, "le lien d'un palier n'y mène pas", () => document.querySelectorAll("[data-recit-ancres] a")[1].getAttribute("aria-current") === "true");
    }
    if (eau && cas === "gpu") {
      // La carte graphique est perdue : les abonnés sont prévenus comme par le pilote, l'eau revient seule.
      await page.evaluate(async () => {
        const s = globalThis.__presseDevice, session = s.session;
        document.querySelector("[data-recit] canvas").dataset.avant = "";
        const appareil = await session.appareil;
        s.session = null;
        for (const f of [...session.pertes, ...s.listeners]) f("essai");
        appareil.destroy();
      });
      await attendre(page, dire, "l'eau ne revient pas après la perte de la carte graphique", () => document.querySelector("[data-recit].est-gpu canvas:not([data-avant])") && document.querySelectorAll("[data-recit] canvas").length === 1);
    }
    return `clarté ${haut.toFixed(0)} → ${bas.toFixed(0)}`;
  },

  async memoire(page, cas, dire) {
    await photosLues(page, dire);
    if (cas !== "sans-js") {
      for (const k of [1, 4]) {
        const attendu = await page.evaluate((k) => {
          const n = document.querySelectorAll("[data-recit-annee]")[k];
          scrollTo({ top: scrollY + n.getBoundingClientRect().top - innerHeight * (innerWidth <= 860 ? 0.55 : 0.3), behavior: "instant" });
          return { id: n.id, an: n.dataset.recitAnnee };
        }, k);
        await attendre(page, dire, `la carte ne suit pas la notice de ${attendu.an}`, ({ id, an }) => {
          const ici = [...document.querySelectorAll("[data-recit-lieu][aria-current]")];
          return ici.length === 1 && ici[0].hash === `#${id}` && document.querySelector("[data-recit-date]").textContent === an && document.getElementById(id).hasAttribute("data-recit-actif");
        }, attendu);
      }
      const zoom = await page.evaluate(() => Number(document.querySelector("[data-recit-carte]").style.getPropertyValue("--recit-zoom")));
      if (zoom > 1 !== (cas !== "reduit")) dire(`recadrage de la carte : ${zoom}`);
    }
    // Le filtre : la feuille de style seule, avec ou sans script.
    await page.locator(".ps-filtres label").nth(1).click();
    const e = await page.evaluate(() => ({
      vues: [...document.querySelectorAll("[data-recit-annee]")].filter((n) => n.checkVisibility()).map((n) => n.dataset.cat),
      reperes: [...document.querySelectorAll("[data-recit-lieu]")].filter((n) => n.checkVisibility()).length,
      total: document.querySelectorAll("[data-recit-annee]").length,
      compte: document.querySelector("[data-recit-compte]").textContent,
    }));
    if (!e.vues.length || e.vues.length >= e.total || e.vues.some((c) => c !== "c0") || e.reperes !== e.vues.length) dire(`filtre : ${JSON.stringify(e)}`);
    if (cas !== "sans-js" && Number.parseInt(e.compte, 10) !== e.vues.length) dire(`compteur « ${e.compte} » pour ${e.vues.length} notices`);
    return `${e.vues.length} notices sur ${e.total}`;
  },

  async orbital(page, cas, dire) {
    if (cas === "sans-js" || cas === "sans-gpu") return;
    await page.evaluate(() => document.querySelector(".x-objet").scrollIntoView({ block: "center", behavior: "instant" }));
    await attendre(page, dire, "l'objet 3D n'est pas dessiné", () => document.querySelector(".x-objet canvas")?.width > 100);
    await page.waitForTimeout(1200);
    const boite = await page.locator(".x-objet").first().boundingBox();
    const d = await pixels(page, { x: Math.max(0, boite.x), y: Math.max(0, boite.y), width: Math.min(300, boite.width), height: 300 });
    const vues = new Set();
    for (let k = 0; k < d.length; k += 4) vues.add(((d[k] >> 3) << 10) | ((d[k + 1] >> 3) << 5) | (d[k + 2] >> 3));
    if (vues.size < 40) dire(`objet 3D uni (${vues.size} couleurs)`);
    return `${vues.size} couleurs`;
  },
};

/** Une scène bloquée est un échec daté, pas un essai qui ne finit jamais. */
const DELAI = 30000;
const borner = (promesse) => {
  let minuterie;
  return Promise.race([promesse, new Promise((_, non) => { minuterie = setTimeout(() => non(new Error(`bloquée après ${DELAI / 1000} s`)), DELAI); })]).finally(() => clearTimeout(minuterie));
};

/** Traverse les scènes dans chaque cas ; rend les échecs et une ligne de chiffres par site (cas « gpu »). */
export async function essayerScenes(browser, url, captures) {
  const echecs = [], chiffres = [];
  const file = Object.keys(CAS_SCENES).flatMap((cas) => Object.keys(SCENES).map((site) => [cas, site]));
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (file.length) {
      const [cas, site] = file.shift();
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...CAS_SCENES[cas] });
      if (cas === "sans-gpu") await ctx.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined, configurable: true }));
      const page = await ctx.newPage();
      const dire = (m) => void echecs.push(`scène ${site} (${cas}) : ${m}`);
      page.on("pageerror", (e) => dire(`erreur ${e.message}`));
      try {
        await page.goto(`${url}${site}/`, { waitUntil: "load" });
        if (cas === "gpu" || cas === "360px" || cas === "reduit") await page.waitForSelector("html.gl-on", { state: "attached", timeout: 20000 });
        const dit = await borner(SCENES[site](page, cas, dire));
        if (dit && cas === "gpu") chiffres.push(`${site} ${dit}`);
        const deborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (deborde > 1) dire(`déborde de ${deborde} px`);
        if (captures) await page.screenshot({ path: path.join(captures, `scene_${site}.${cas}.png`) });
      } catch (err) {
        dire(err.message.split("\n")[0]);
      } finally {
        await ctx.close();
      }
    }
  }));
  return { echecs, chiffres: chiffres.sort() };
}
