#!/usr/bin/env node
/**
 * Presse — lot 5a : le focus clavier dans un texte découpé par data-cinetique, essayé dans le vrai Chrome installé.
 *
 *   npm run build && node tools/essai-cinetique-focus.mjs [--canal chrome] [--fenetre] [--json sortie.json] [--captures dossier]
 *                                                         [--racine autre-dist]
 *
 * Page : cinetique.html, plus des témoins posés après le chargement, hors de l'écran (data-cinetique-quand="entree" :
 * découpés et voilés en attendant leur entrée ; leurs liens vivent alors dans .cin-lu, rogné). Chaque lien d'origine
 * porte un écouteur de clic posé avant l'armement. Cas (chacun dans un contexte neuf) :
 *   tab      Tab depuis le lien de référence vers le lien découpé : même nœud focalisé, hors de .cin-lu, :focus-visible,
 *            contour dessiné (pixels différents avec et sans focus), aucune animation ni cinetique:debut ; 1,5 s plus
 *            tard, toujours le même nœud focalisé et le texte rendu tel quel ;
 *   retour   Shift+Tab depuis le lien qui suit un second témoin : mêmes contrôles ;
 *   sortie   puis Tab hors du lien : l'ordre de tabulation est celui de la référence, le texte n'est pas redécoupé ;
 *   active   Entrée sur le lien : un seul clic reçu par l'écouteur d'origine, l'adresse suit le lien ;
 *   encours  entrée lancée par le défilement (durées longues), Tab vers le lien pendant l'animation : le texte se pose
 *            aussitôt, les animations sont annulées, le focus reste sur le lien, contour visible ;
 *   largeur  focus clavier dans le texte rendu, largeur changée : aucun redécoupage, focus gardé ;
 *   survol   lien dans un témoin data-cinetique-quand="survol" : le focus clavier ne lance rien ; le pointeur lance
 *            toujours la sortie puis l'entrée ; le focus reste sur le même nœud pendant et après.
 * Sortie : 0 si tout passe, 1 sinon.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { chromium } from "playwright";
import { PNG } from "pngjs";
import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
// --racine : un autre dossier construit (par exemple l'état d'avant une correction, pour comparer).
const racine = path.resolve(opt("racine", path.join(path.dirname(fileURLToPath(import.meta.url)), "../dist")));
if (!existsSync(path.join(racine, "cinetique.html"))) throw new Error("dist/cinetique.html absent : npm run build d'abord");

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2" };
const serveur = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(racine, p);
  if (!f.startsWith(racine) || !existsSync(f)) return void res.writeHead(404).end();
  const corps = await readFile(f);
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] ?? "application/octet-stream", "content-length": corps.length });
  res.end(corps);
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${serveur.address().port}/cinetique.html`;
const nav = await chromium.launch({ channel: opt("canal", "chrome"), headless: !a.includes("--fenetre") });
const captures = opt("captures", null);
if (captures) await mkdir(captures, { recursive: true });

const phrase = (id, lien) => `Le <em>texte</em> reste du <strong>vrai texte</strong> : un <a id="${lien}" href="#lot5-cible">lien dans la phrase</a> garde son rôle, puis la phrase continue sur plusieurs lignes.`;
const TEMOINS = `
<style>.lot5{width:600px;font:400 28px/1.25 Georgia,serif;margin:0 0 40px}.lot5 a{color:#a3311f}</style>
<section id="lot5" style="padding:3000px 16px 200px">
  <p id="lot5-ref" class="lot5">${phrase("ref", "lot5-lien-ref")}</p>
  <p id="lot5-a" class="lot5" data-cinetique="monte" data-cinetique-par="ligne">${phrase("a", "lot5-lien-a")}</p>
  <p class="lot5"><a id="lot5-apres-a" href="#lot5-cible">après le premier</a></p>
  <div style="height:2400px"></div>
  <p id="lot5-b" class="lot5" data-cinetique="monte" data-cinetique-par="mot">${phrase("b", "lot5-lien-b")}</p>
  <p class="lot5"><a id="lot5-apres-b" href="#lot5-cible">après le second</a></p>
  <div style="height:2400px"></div>
  <p class="lot5"><a id="lot5-avant-c" href="#lot5-cible">avant le troisième</a></p>
  <p id="lot5-c" class="lot5" data-cinetique="monte" data-cinetique-par="mot" data-cinetique-duree="3" data-cinetique-cascade="0,3">${phrase("c", "lot5-lien-c")}</p>
  <div style="height:2400px"></div>
  <p class="lot5"><a id="lot5-avant-d" href="#lot5-cible">avant le survol</a></p>
  <p id="lot5-d" class="lot5" data-cinetique="monte" data-cinetique-par="mot" data-cinetique-quand="survol">${phrase("d", "lot5-lien-d")}</p>
  <p id="lot5-cible" class="lot5">cible</p>
</section>`;

/** Ouvre la page, pose les témoins (écouteurs de clic, compteurs d'événements) ; rend la page. */
async function ouvrir() {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(String(e)));
  await p.goto(url, { waitUntil: "load" });
  await p.waitForTimeout(600);
  await p.evaluate((html) => {
    document.body.insertAdjacentHTML("beforeend", html);
    window.__lot5 = { clics: {}, debuts: {}, focus: {}, liens: {} };
    for (const k of ["ref", "a", "b", "c", "d"]) {
      const l = document.getElementById(`lot5-lien-${k}`);
      window.__lot5.liens[k] = l;
      window.__lot5.clics[k] = 0;
      window.__lot5.focus[k] = 0;
      l.addEventListener("click", () => window.__lot5.clics[k]++);
      l.addEventListener("focus", () => window.__lot5.focus[k]++);
      const el = document.getElementById(`lot5-${k}`);
      window.__lot5.debuts[k] = 0;
      el.addEventListener("cinetique:debut", () => window.__lot5.debuts[k]++);
    }
  }, TEMOINS);
  await p.waitForTimeout(300);
  return { ctx, p, erreurs };
}

/** L'état du focus et du témoin k. */
const etat = (p, k) =>
  p.evaluate((k) => {
    const f = document.activeElement;
    const el = document.getElementById(`lot5-${k}`);
    const l = window.__lot5.liens[k];
    const r = l.getBoundingClientRect();
    const cs = getComputedStyle(l);
    const anims = document.getAnimations().filter((x) => x.effect?.target && el.contains(x.effect.target)).length;
    return {
      actif: f?.id || f?.tagName,
      memeNoeud: f === l,
      dansLu: !!l.closest(".cin-lu"),
      decoupe: !!el.querySelector(".cin-lu"),
      focusVisible: l.matches(":focus-visible"),
      boite: [Math.round(r.width), Math.round(r.height)],
      contour: `${cs.outlineStyle} ${cs.outlineWidth}`,
      anims,
      debuts: window.__lot5.debuts[k],
      focusEvts: window.__lot5.focus[k],
      clics: window.__lot5.clics[k],
      hash: location.hash,
      texteIdentique: el.innerHTML === document.getElementById("lot5-ref").innerHTML.replaceAll("lot5-lien-ref", `lot5-lien-${k}`),
    };
  }, k);

/** Pixels qui changent dans la boîte du témoin entre « focus » et « sans focus » (le contour dessiné). */
async function contourDessine(p, k, nom) {
  const clip = await p.evaluate((k) => {
    const r = document.getElementById(`lot5-${k}`).getBoundingClientRect();
    return { x: Math.max(0, r.left - 10), y: Math.max(0, r.top - 10), width: r.width + 20, height: r.height + 20 };
  }, k);
  const avec = await p.screenshot({ clip });
  if (captures) await writeFile(path.join(captures, `${nom}-focus.png`), avec);
  // Retire le focus sans rien déplacer, puis le rend au même nœud (programmatique, contour visible gardé).
  await p.evaluate((k) => {
    window.__lot5.garde = document.activeElement;
    window.__lot5.garde.blur();
  }, k);
  await p.waitForTimeout(60);
  const sans = await p.screenshot({ clip });
  await p.evaluate(() => window.__lot5.garde.focus({ preventScroll: true, focusVisible: true }));
  const A = PNG.sync.read(avec);
  const B = PNG.sync.read(sans);
  let n = 0;
  for (let i = 0; i < A.data.length; i += 4) if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 60) n++;
  return n;
}

const res = { navigateur: nav.version(), cas: {} };
const echecs = [];
const verifier = (cas, ok, detail) => {
  if (!ok) echecs.push(`${cas} : ${detail}`);
};
const lienOk = (cas, e, debutsMax = 0) => {
  verifier(cas, e.memeNoeud, `focus sur ${e.actif}, pas sur le lien d'origine`);
  verifier(cas, !e.dansLu, "lien encore dans .cin-lu");
  verifier(cas, e.focusVisible, "lien sans :focus-visible");
  verifier(cas, e.boite[0] > 20 && e.boite[1] > 10, `boîte du lien ${e.boite}`);
  verifier(cas, e.anims === 0, `${e.anims} animation(s) en cours`);
  verifier(cas, e.debuts <= debutsMax, `${e.debuts} cinetique:debut`);
};

// tab, sortie, active : témoin a.
{
  const { ctx, p, erreurs } = await ouvrir();
  const depart = await etat(p, "a");
  verifier("tab", depart.decoupe && depart.dansLu, "le témoin n'était pas découpé au départ");
  // Focus posé sans défilement : le témoin reste hors de l'écran, c'est la tabulation qui l'y amène.
  await p.evaluate(() => document.getElementById("lot5-lien-ref").focus({ preventScroll: true }));
  await p.keyboard.press("Tab");
  await p.evaluate(() => new Promise(requestAnimationFrame));
  const tout = await etat(p, "a");
  const pixels = await contourDessine(p, "a", "tab");
  await p.waitForTimeout(1500);
  const apres = await etat(p, "a");
  lienOk("tab", tout);
  lienOk("tab (1,5 s)", apres);
  verifier("tab", pixels > 30, `contour non dessiné (${pixels} pixels)`);
  verifier("tab (1,5 s)", apres.texteIdentique && !apres.decoupe, "texte pas rendu tel quel");
  // Sortie : l'ordre de tabulation.
  const ordre = [];
  for (let i = 0; i < 2; i++) {
    await p.keyboard.press("Tab");
    ordre.push(await p.evaluate(() => document.activeElement?.id));
  }
  const sortie = await etat(p, "a");
  verifier("sortie", ordre[0] === "lot5-apres-a", `ordre ${ordre}`);
  verifier("sortie", !sortie.decoupe && sortie.debuts === 0 && sortie.anims === 0, "texte redécoupé ou animé à la sortie");
  // Activation : retour sur le lien, Entrée.
  await p.keyboard.press("Shift+Tab");
  await p.keyboard.press("Shift+Tab");
  const retour = await etat(p, "a");
  verifier("active", retour.memeNoeud, `Shift+Tab ramène à ${retour.actif}`);
  await p.keyboard.press("Enter");
  await p.waitForTimeout(100);
  const active = await etat(p, "a");
  verifier("active", active.clics === 1 && active.hash === "#lot5-cible", `clics ${active.clics}, adresse ${active.hash}`);
  // La même activation sur le lien de référence (jamais découpé) : même focus après la navigation vers l'ancre.
  await p.evaluate(() => {
    history.replaceState(null, "", location.pathname);
    document.getElementById("lot5-lien-ref").focus();
  });
  await p.keyboard.press("Enter");
  await p.waitForTimeout(100);
  const reference = await etat(p, "ref");
  verifier("active", reference.clics === 1 && reference.actif === active.actif, `référence : clics ${reference.clics}, focus ${reference.actif} (découpé : ${active.actif})`);
  res.cas.activeReference = { actif: reference.actif, clics: reference.clics, hash: reference.hash };
  res.cas.tab = { depart, tout, pixels, apres };
  res.cas.sortie = { ordre, sortie };
  res.cas.active = active;
  res.cas.erreursA = erreurs;
  verifier("page", !erreurs.length, erreurs.join(" | "));
  await ctx.close();
}

// retour : Shift+Tab vers le témoin b.
{
  const { ctx, p, erreurs } = await ouvrir();
  await p.evaluate(() => document.getElementById("lot5-apres-b").focus({ preventScroll: true }));
  await p.keyboard.press("Shift+Tab");
  await p.evaluate(() => new Promise(requestAnimationFrame));
  const tout = await etat(p, "b");
  const pixels = await contourDessine(p, "b", "retour");
  await p.waitForTimeout(1500);
  const apres = await etat(p, "b");
  lienOk("retour", tout);
  lienOk("retour (1,5 s)", apres);
  verifier("retour", pixels > 30, `contour non dessiné (${pixels} pixels)`);
  res.cas.retour = { tout, pixels, apres };
  verifier("page", !erreurs.length, erreurs.join(" | "));
  await ctx.close();
}

// encours : entrée lancée par le défilement, Tab pendant l'animation.
{
  const { ctx, p, erreurs } = await ouvrir();
  await p.evaluate(() => document.getElementById("lot5-c").scrollIntoView({ block: "center" }));
  await p.waitForTimeout(700);
  const pendant = await etat(p, "c");
  verifier("encours", pendant.debuts === 1 && pendant.anims > 0 && pendant.dansLu, `l'entrée ne jouait pas (${JSON.stringify(pendant)})`);
  await p.focus("#lot5-avant-c");
  await p.keyboard.press("Tab");
  await p.evaluate(() => new Promise(requestAnimationFrame));
  const tout = await etat(p, "c");
  const pixels = await contourDessine(p, "c", "encours");
  await p.waitForTimeout(1500);
  const apres = await etat(p, "c");
  lienOk("encours", tout, 1);
  lienOk("encours (1,5 s)", apres, 1);
  verifier("encours", pixels > 30, `contour non dessiné (${pixels} pixels)`);
  // largeur : focus dans le texte rendu, la largeur change.
  await p.evaluate(() => (document.getElementById("lot5-c").style.width = "420px"));
  await p.waitForTimeout(300);
  const largeur = await etat(p, "c");
  lienOk("largeur", largeur, 1);
  verifier("largeur", !largeur.decoupe, "redécoupé avec le focus dedans");
  res.cas.encours = { pendant, tout, pixels, apres };
  res.cas.largeur = largeur;
  verifier("page", !erreurs.length, erreurs.join(" | "));
  await ctx.close();
}

// survol : le clavier ne lance rien, le pointeur toujours ; focus gardé.
{
  const { ctx, p, erreurs } = await ouvrir();
  await p.evaluate(() => document.getElementById("lot5-d").scrollIntoView({ block: "center" }));
  await p.waitForTimeout(300);
  await p.focus("#lot5-avant-d");
  await p.keyboard.press("Tab");
  await p.waitForTimeout(400);
  const clavier = await etat(p, "d");
  lienOk("survol (clavier)", clavier);
  // Le pointeur, focus clavier toujours sur le lien.
  const r = await p.evaluate(() => {
    const b = document.getElementById("lot5-d").getBoundingClientRect();
    return { x: b.left + 40, y: b.top + 15 };
  });
  await p.mouse.move(r.x, r.y);
  await p.waitForTimeout(250);
  const pointeur = await etat(p, "d");
  lienOk("survol (focus clavier maintenu)", pointeur);
  await p.mouse.move(2, 2);
  await p.keyboard.press("Tab");
  await p.mouse.move(r.x, r.y);
  await p.waitForTimeout(250);
  const survolSansFocus = await etat(p, "d");
  verifier("survol (pointeur)", survolSansFocus.debuts >= 1 || survolSansFocus.anims > 0, "le survol hors focus ne lance plus rien");
  // Pointeur immobile sur le texte, la découpe sous lui relance le survol (avant ce lot aussi, sans focus) : on le sort.
  await p.mouse.move(2, 2);
  await p.waitForTimeout(4000);
  const fin = await etat(p, "d");
  verifier("survol (fin)", !fin.memeNoeud && !fin.decoupe && fin.texteIdentique, `fin : ${JSON.stringify(fin)}`);
  res.cas.survol = { clavier, pointeur, survolSansFocus, fin };
  verifier("page", !erreurs.length, erreurs.join(" | "));
  await ctx.close();
}

await nav.close();
serveur.close();
res.echecs = echecs;
const s = opt("json");
if (s) await writeFile(s, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 2));
console.log(echecs.length ? `\n${echecs.length} échec(s) :\n- ${echecs.join("\n- ")}` : "\nTout passe.");
process.exit(echecs.length ? 1 : 0);
