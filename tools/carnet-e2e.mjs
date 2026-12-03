#!/usr/bin/env node
/**
 * Carnet — parcours de bout en bout (fumée), sur la page construite :
 *   npm run build && npx vite preview --port 4317   puis   node tools/carnet-e2e.mjs [url]
 *
 * Écrire, garder une suggestion au crayon, la question du jour (note longue), migrer, rechercher, l'humeur, l'année
 * (future log), une version et le retour, l'export (en clair et chiffré), le stylet (écrire partout, formes, gomme, lasso, annuler), le rechargement (tout est enregistré), le téléphone (mise en page sans débordement). Sans WebGPU :
 * l'application doit fonctionner à l'identique, la page reste son HTML.
 * Sortie : une ligne par étape, code 1 au premier échec.
 */
import { testDatabases } from "./carnet-e2e-bases.mjs";
import { testPages, testSearchPages, benchPalette } from "./carnet-e2e-pages.mjs";
import { testBlocks, testLineHighlight } from "./carnet-e2e-blocs.mjs";
import { testMonthGrid } from "./carnet-e2e-month-grid.mjs";
import { testYearPixels } from "./carnet-e2e-year-pixels.mjs";
import { testTaskInk } from "./carnet-e2e-task-ink.mjs";
import { testDeparture } from "./carnet-e2e-departure.mjs";
import { testStickerMotion } from "./carnet-e2e-sticker-motion.mjs";
import { testTrackerMotion } from "./carnet-e2e-tracker-motion.mjs";
import { testFirstSpread } from "./carnet-e2e-first-spread.mjs";
import { testPageTurn } from "./carnet-e2e-page-turn.mjs";
import { testDenseAgenda } from "./carnet-e2e-agenda.mjs";
import { testDaylight } from "./carnet-e2e-daylight.mjs";
import { testQuietDesk } from "./carnet-e2e-desk.mjs";
import { testMemories } from "./carnet-e2e-memory.mjs";
import { testBook } from "./carnet-e2e-book.mjs";
import { testPhotoPrint } from "./carnet-e2e-photo-print.mjs";
import { testStamps } from "./carnet-e2e-stamps.mjs";
import { testSounds } from "./carnet-e2e-sounds.mjs";
import { testWashi } from "./carnet-e2e-washi.mjs";
import { testRepeats } from "./carnet-e2e-repetitions.mjs";
import { chromium, devices } from "playwright";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:4317/carnet.html";
const pw = "/opt/pw-browsers";
const exe = [process.env.PLI_CHROMIUM, ...(existsSync(pw) ? readdirSync(pw).filter((d) => /^chromium-\d+$/.test(d)).map((d) => `${pw}/${d}/chrome-linux64/chrome`) : [])].find((x) => x && existsSync(x));
const launch = { headless: true, executablePath: exe, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] };
const b = await chromium.launch(launch);
let failed = 0;
async function step(name, f) {
  const t = performance.now();
  try {
    await f();
    console.log(`ok   ${name} (${Math.round(performance.now() - t)} ms)`);
  } catch (e) {
    failed++;
    console.log(`ÉCHEC ${name} : ${e instanceof Error ? (process.env.E2E_FULL ? e.message : e.message.split("\n")[0]) : e}`);
  }
}
const eq = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`);
};
const ok = (v, what) => {
  if (!v) throw new Error(what);
};

const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const live = () => p.evaluate(() => window.__carnet.core.all().filter((e) => !e.deletedAt).map((e) => e.text));
/** Les sauvegardes, la météo, etc. vivent dans les Réglages (P7-L1). */
const openSettings = async (page) => {
  if (await page.locator("#cn-settings").isHidden()) await page.click("#cn-settings-open");
  await page.waitForSelector("#cn-settings:not([hidden])");
};

await step("démarrage, carnet d'exemple", async () => {
  await p.goto(url);
  await p.waitForFunction(() => window.__carnet?.core);
  ok((await live()).length > 5, "exemple vide");
});

await step("écrire une ligne au jour", async () => {
  await p.click('[data-view="day"]');
  const i = p.locator(".cn-form input").first();
  await i.fill(". Tester Carnet de bout en bout");
  await i.press("Enter");
  await p.waitForFunction(() => window.__carnet.core.all().some((e) => e.text === "Tester Carnet de bout en bout"));
  ok(await p.locator(".cn-text", { hasText: "Tester Carnet de bout en bout" }).count(), "ligne absente de la page");
});

await step("garder une suggestion au crayon", async () => {
  const n = await p.locator(".cn-ghost").count();
  ok(n > 0, "aucune suggestion");
  await p.locator(".cn-ghost .cn-keep").first().dispatchEvent("click");
  await p.waitForFunction((k) => document.querySelectorAll(".cn-ghost").length === k - 1, n);
});

await step("question du jour : écrire une note longue", async () => {
  const g = p.locator(".cn-ghost.is-prompt");
  ok(await g.count(), "pas de question du jour");
  await g.locator(".cn-keep").click();
  await p.waitForSelector("[contenteditable].cn-edit.is-multiline");
  await p.keyboard.type("Première ligne de réponse");
  await p.keyboard.press("Enter");
  await p.keyboard.type("Seconde ligne");
  await p.keyboard.press("Control+Enter");
  await p.waitForSelector("[contenteditable].cn-edit", { state: "detached" });
  const t = await p.evaluate(() => window.__carnet.core.all().find((e) => e.text.includes("Seconde ligne"))?.text);
  ok(t && t.split("\n").length === 3, `note : ${JSON.stringify(t)}`);
  eq(await g.count(), 0, "question encore affichée");
});

await step("migrer une tâche (menu « Déplacer vers… »)", async () => {
  const row = p.locator(".cn-row:not(.cn-ghost)", { hasText: "Tester Carnet de bout en bout" });
  await row.locator('[data-act="migrate"]').click();
  await p.waitForSelector('[role="menu"]');
  await p.locator('[role="menuitem"]', { hasText: /demain/i }).first().click();
  await p.waitForFunction(() => {
    const e = window.__carnet.core.all().find((x) => x.text === "Tester Carnet de bout en bout");
    return e && e.trail.length === 1;
  });
});

await step("rechercher (sans accents) et ouvrir le résultat", async () => {
  await p.keyboard.press("Escape");
  await p.click("#cn-search");
  await p.fill(".cn-search-input", "BOUT EN BOUT");
  await p.waitForSelector(".cn-hit");
  eq(await p.locator(".cn-hit").count(), 1, "résultats");
  await p.keyboard.press("Enter");
  await p.waitForSelector("li.is-found");
  ok((await p.textContent("#cn-title")).length > 3, "pas de page ouverte");
});

await step("migration datée : annuler ou confirmer au clavier", async () => {
  const row = p.locator(".cn-row.is-found", { hasText: "Tester Carnet de bout en bout" });
  const id = await row.getAttribute("data-id");
  const place = () => p.evaluate(id => window.__carnet.core.get(id).place, id);
  const original = await place();
  const trigger = row.locator('[data-act="migrate"]');
  const dialog = p.getByRole("dialog", { name: "Choisir un jour" });
  const date = dialog.getByLabel("Jour de destination");
  const confirm = dialog.getByRole("button", { name: "Déplacer", exact: true });
  async function chooseDate() {
    await trigger.click();
    const menu = p.getByRole("menu", { name: "Déplacer vers" });
    await p.keyboard.press("End");
    const choice = menu.getByRole("menuitem", { name: "Choisir un jour…" });
    ok(await choice.evaluate(el => el === document.activeElement), "dernier choix");
    await p.keyboard.press("Enter");
    await dialog.waitFor();
    ok(await date.evaluate(el => el === document.activeElement), "saisie de la date au clavier");
  }
  await chooseDate();
  await confirm.click();
  ok(await dialog.isVisible(), "une date est obligatoire");
  await date.fill("2034-05-04");
  eq(await place(), original, "la date seule ne déclenche pas la migration");
  await date.press("Control+k");
  eq(await p.locator(".cn-search-input").count(), 0, "la saisie conserve le focus");
  await date.press("Escape");
  await p.locator("dialog.cn-move-dialog").waitFor({ state: "detached" });
  ok(await trigger.evaluate(el => el === document.activeElement), "retour au bouton de la ligne");
  eq(await place(), original, "migration annulée");
  await chooseDate();
  await date.fill("2034-05-04");
  await dialog.getByRole("button", { name: "Annuler" }).focus();
  await p.keyboard.press("Tab");
  ok(await confirm.evaluate(el => el === document.activeElement), "Tab atteint le bouton Déplacer");
  await p.keyboard.press("Enter");
  eq(await place(), { scope: "day", day: "2034-05-04" }, "migration confirmée");
  const notice = p.locator("#cn-toast");
  ok((await notice.textContent()).includes("4 mai 2034"), "la confirmation précise la destination");
  await notice.getByRole("button", { name: "Retrouver l’entrée" }).press("Enter");
  await p.waitForURL(u => u.searchParams.get("page") === "day:2034-05-04");
  const liveRow = p.locator(`[data-key="e:${id}"]`);
  await p.waitForFunction(id => document.activeElement?.closest("li")?.dataset.key === "e:" + id, id);

  // La flèche de la première page suit la ligne après un nouveau déplacement.
  await liveRow.locator('[data-act="migrate"]').click();
  await p.getByRole("menuitem", { name: /Mois prochain/ }).click();
  const latest = await place();
  ok(latest.scope.startsWith("month:"), "deuxième déplacement");
  await p.keyboard.press("Alt+ArrowLeft");
  await p.waitForURL(u => u.searchParams.get("page") === "day:" + original.day);
  const trace = p.locator(`li.state-migrated[data-id="${id}"]`);
  await trace.getByRole("button", { name: "Retrouver « Tester Carnet de bout en bout »" }).press("Enter");
  await p.waitForURL(u => u.searchParams.get("page") === latest.scope + "-01");
  await p.waitForFunction(id => document.activeElement?.closest("li")?.dataset.key === "e:" + id, id);
});

await step("humeur du jour, puis l'année en pixels", async () => {
  await p.click('[data-view="day"]');
  await p.click("#today");
  const today = await p.evaluate(() => window.__carnet.ctx.now);
  await p.click(`.cn-mood[data-mood="${today}"]`);
  await p.locator(".cn-mood-choice", { hasText: "Bien" }).first().click();
  eq(await p.evaluate((d) => window.__carnet.core.mood(d), today), 4, "humeur");
  await p.click('[data-view="year"]');
  await p.click('[data-ymode="humeur"]');
  const cell = await p.evaluate((d) => {
    const m = document.querySelector(`.cn-ymonth[data-month="${d.slice(0, 7)}"] .cn-heat`);
    return m?.classList.contains("is-mood") ? [...m.querySelectorAll(".cn-heat-day")][Number(d.slice(8)) - 1]?.dataset.mood : null;
  }, today);
  eq(cell, "4", "case du jour");
  await p.click('[data-ymode="activite"]');
});

await step("année : noter au future log, ouvrir le mois", async () => {
  await p.click('[data-view="year"]');
  await p.waitForSelector(".cn-ymonth");
  eq(await p.locator(".cn-ymonth").count(), 12, "mois");
  const y = Number((await p.textContent("#cn-title")).match(/\d{4}/)[0]);
  const m = `${y}-12`;
  const i = p.locator(`#in-y-${m}`);
  await i.fill("24 o 19:00 Réveillon de test");
  await i.press("Enter");
  await p.waitForSelector(`.cn-ymonth[data-month="${m}"] .cn-yrow`);
  await p.click(`.cn-ymonth[data-month="${m}"] .cn-dname`);
  await p.waitForFunction(() => document.querySelector("#spread")?.dataset.view === "month");
  ok(await p.locator(".cn-text", { hasText: "Réveillon de test" }).count(), "absent de la page du mois");
});

await step("version, tout effacer, revenir à la version", async () => {
  const before = (await live()).sort();
  const key = JSON.stringify([{ glyph: "♧", name: "Jardin", color: "muguet" }]);
  await p.evaluate(key => {
    window.__carnet.core.setPref("titres", "banniere");
    window.__carnet.core.setPref("cle", key);
    window.__carnet.core.setPref("rubans", JSON.stringify([{ couleur: "camelia", vue: "year", jour: "2034-01-01" }]));
    window.__carnet.store.commit();
  }, key);
  // Le démarrage a pu créer une première version. La suivante est autorisée après deux heures.
  await p.clock.setSystemTime(Date.now() + 3 * 3600000);
  try {
    await p.evaluate(async () => {
      await navigator.locks.request("carnet:versions", () => {});
      await window.__carnet.autoVersion();
    });
  } finally {
    await p.clock.setSystemTime(Date.now());
  }
  await p.evaluate(() => {
    const c = window.__carnet.core;
    for (const e of c.all()) c.delete(e.id);
    c.setPref("titres", null);
    c.setPref("cle", null);
    c.setPref("rubans", null);
    window.__carnet.store.commit();
  });
  eq((await live()).length, 0, "effacement");
  await p.evaluate(async () => {
    const { core, ctx, store } = window.__carnet;
    core.add({ scope: "day", day: ctx.now }, { text: "Le carnet courant doit rester intact" });
    store.commit();
    await store.flush();
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const request = add.apply(this, args);
      if (this.name === "journal" && this.transaction.objectStoreNames.contains("pcheckpoint")) {
        IDBObjectStore.prototype.add = add;
        throw new DOMException("Quota simulé pendant le retour", "QuotaExceededError");
      }
      return request;
    };
  });
  await openSettings(p);
  await p.click("#cn-versions");
  const back = p.locator(".cn-version").filter({ hasNotText: "avant un retour" }).locator(".cn-move-item").first();
  await back.click();
  await back.click();
  await p.locator("#cn-toast", { hasText: "Quota simulé pendant le retour" }).waitFor();
  eq(await live(), ["Le carnet courant doit rester intact"], "le retour avorté conserve le carnet ouvert");
  await p.reload();
  await p.waitForFunction(() => window.__carnet?.core);
  eq(await live(), ["Le carnet courant doit rester intact"], "le retour avorté conserve le carnet sur disque");
  const stale = await ctx.newPage();
  try {
    await stale.addInitScript(() => {
      const listen = BroadcastChannel.prototype.addEventListener;
      BroadcastChannel.prototype.addEventListener = function (type, ...args) {
        if (this.name !== "carnet:control" || type !== "message") listen.call(this, type, ...args);
      };
    });
    await stale.goto(p.url());
    await stale.waitForFunction(() => window.__carnet?.core.all().some(e => e.text === "Le carnet courant doit rester intact"));
    await openSettings(p);
    await p.click("#cn-versions");
    await back.click();
    await back.click();
    await p.waitForFunction((n) => window.__carnet.core.all().filter((e) => !e.deletedAt).length === n, before.length);
    const refusal = await stale.evaluate(async () => {
      const { core, ctx, store } = window.__carnet;
      core.add({ scope: "day", day: ctx.now }, { text: "Tentative depuis l’ancien carnet" });
      try { store.commit(); await store.flush(); }
      catch (e) { return e.message; }
      return "";
    });
    ok(refusal.includes("remplacé dans un autre onglet"), "la transaction d’un onglet resté en arrière doit être refusée");
    await stale.locator("#cn-readonly").filter({ hasText: "remplacé dans un autre onglet" }).waitFor();
    await p.reload();
    await p.waitForFunction(() => window.__carnet?.core);
  } finally { await stale.close(); }
  eq((await live()).sort(), before, "contenu après retour");
  eq(await p.evaluate(() => window.__carnet.core.pref("titres")), "banniere", "préférence après retour");
  eq(await p.evaluate(() => window.__carnet.core.pref("cle")), key, "clé des puces après retour");
  await p.getByRole("button", { name: "Ruban 1 · 2034", exact: true }).waitFor();
});

await step("exporter", async () => {
  await openSettings(p);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#cn-backup")]);
  ok(/^carnet-\d{4}-\d{2}-\d{2}\.carnet$/.test(dl.suggestedFilename()), dl.suggestedFilename());
});

await step("exporter chiffré (phrase générée), sans texte en clair", async () => {
  await openSettings(p);
  await p.click("#cn-versions");
  await p.locator(".cn-move-item", { hasText: "chiffrée" }).click();
  await p.locator(".cn-move-item", { hasText: "Générer" }).click();
  const [dl] = await Promise.all([p.waitForEvent("download"), p.locator(".cn-phrasepanel .is-primary").click()]);
  const bytes = readFileSync(await dl.path());
  eq(bytes.subarray(0, 3).toString(), "CNS", "en-tête");
  ok(!bytes.includes(Buffer.from("Tester Carnet")), "texte en clair dans le fichier chiffré");
});

await step("recharger : tout est enregistré", async () => {
  const before = (await live()).sort();
  await p.reload();
  await p.waitForFunction(() => window.__carnet?.core);
  eq((await live()).sort(), before, "contenu après rechargement");
});

/* ───── Stylet (P4d) : de vrais événements « pen » (pression, inclinaison) par le protocole DevTools ───── */
const cdp = await ctx.newCDPSession(p);
const pen = async (pts, o = {}) => {
  const base = { pointerType: o.pointerType ?? "pen", button: o.button ?? "left", buttons: o.button === "right" ? 2 : 1, tiltX: o.tiltX ?? 0, tiltY: 0 };
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pts[0][0], y: pts[0][1], clickCount: 1, force: 0.6, ...base });
  for (const [x, y, f] of pts.slice(1)) await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, force: f ?? 0.6, ...base });
  if (o.hold) await p.waitForTimeout(o.hold);
  const z = pts[pts.length - 1];
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: z[0], y: z[1], clickCount: 1, force: 0, ...base, buttons: 0 });
};
const strokes = () => p.evaluate(() => {
  const k = document.querySelector("#spread [data-block]").dataset.block;
  return window.__carnet.decor.items(k).filter((i) => i.type === "stroke");
});
const penControls = 'button, a[href], input, textarea, select, label, [role="button"]:not([data-act="edit"]), [data-tracker], .cn-sticker';
/** Un coin libre du premier bloc (ni bouton, ni champ) : là où l'on écrit à la main. */
let free;
await step("stylet : écrire sur la page sans le mode Dessin ; souris et tape inchangées", async () => {
  await p.click('[data-view="day"]');
  await p.click("#today");
  // Le carnet d’exemple a déjà un cœur à l’encre sur la page du jour. Ses décors
  // proviennent d’un document chargé après les lignes. Attendre son trait avant
  // de prendre le décompte de référence et les coordonnées du papier.
  await p.locator("#spread .cn-day.is-today .cn-ink path[data-id]").first().waitFor({ state: "attached" });
  free = await p.evaluate((controls) => {
    const b = document.querySelector("#spread [data-block]");
    b.scrollIntoView({ block: "start" });
    const r = b.getBoundingClientRect();
    for (let y = r.bottom - 30; y > r.top + 40; y -= 12) {
      const ok = [0, 40, 80, 120].every((dx) => {
        const n = document.elementFromPoint(r.left + 40 + dx, y);
        return n && b.contains(n) && !n.closest(controls);
      });
      if (ok) return [r.left + 40, y];
    }
    return null;
  }, penControls);
  ok(free, "pas de coin libre");
  const n0 = (await strokes()).length;
  await pen(Array.from({ length: 16 }, (_, i) => [free[0] + i * 7, free[1] + Math.sin(i / 2) * 6, 0.3 + i * 0.04]));
  await p.waitForFunction((n) => {
    const k = document.querySelector("#spread [data-block]").dataset.block;
    return window.__carnet.decor.items(k).filter((i) => i.type === "stroke").length === n + 1;
  }, n0);
  const s = (await strokes()).at(-1);
  const pr = s.points.filter((_, i) => i % 3 === 2);
  ok(Math.max(...pr) - Math.min(...pr) > 0.3, `pression non lue : ${pr.slice(0, 5)}`);
  await openSettings(p);
  await p.getByText("Sépia", { exact: true }).click();
  eq(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ink").trim()), "#59391f", "nouvelle encre");
  eq((await strokes()).at(-1).color, s.color, "un trait existant garde son encre");
  await p.getByText("Nuit", { exact: true }).click();
  await p.click("#cn-settings-close");
  // La souris, hors du mode Dessin, ne dessine pas.
  await pen([[free[0], free[1] - 4], [free[0] + 60, free[1] - 4]], { pointerType: "mouse" });
  eq((await strokes()).length, n0 + 1, "la souris a dessiné");
  // Une tape du stylet sur une ligne l'ouvre, comme le doigt.
  const t = await p.locator('#spread [data-block] .cn-text[data-act="edit"]').first().boundingBox();
  await pen([[t.x + 6, t.y + t.height / 2]]);
  await p.waitForSelector("[contenteditable].cn-edit");
  await p.keyboard.press("Escape");
  eq((await strokes()).length, n0 + 1, "la tape a laissé un trait");
});

await step("stylet : pointe tenue → cercle ; Ctrl+Z, Ctrl+Maj+Z", async () => {
  const n0 = (await strokes()).length;
  const [cx, cy, R] = [free[0] + 50, free[1] - 30, 22];
  const circle = Array.from({ length: 40 }, (_, k) => {
    const a = (2 * Math.PI * k * 1.03) / 39;
    return [cx + R * Math.cos(a) + Math.sin(k * 1.7) * 1.5, cy + R * 1.06 * Math.sin(a) + Math.cos(k * 1.3) * 1.5, 0.6];
  });
  await pen(circle, { hold: 750 });
  await p.waitForFunction((n) => {
    const k = document.querySelector("#spread [data-block]").dataset.block;
    return window.__carnet.decor.items(k).filter((i) => i.type === "stroke").length === n + 1;
  }, n0);
  const s = (await strokes()).at(-1);
  const xy = [];
  for (let i = 0; i < s.points.length; i += 3) xy.push([s.points[i], s.points[i + 1]]);
  // Reconnu : les points tombent sur un cercle (le cadre du trait), au lieu de trembler comme la main.
  const xs = xy.map((q) => q[0]);
  const ys = xy.map((q) => q[1]);
  const [cx2, cy2] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const rs = xy.map((q) => Math.hypot(q[0] - cx2, q[1] - cy2));
  ok(Math.max(...rs) - Math.min(...rs) < 0.8, `pas un cercle : rayons ${Math.min(...rs).toFixed(1)}…${Math.max(...rs).toFixed(1)}`);
  ok(xy.length > circle.length, "pas repointé");
  await p.locator("body").press("Control+z");
  eq((await strokes()).length, n0, "Ctrl+Z");
  await p.locator("body").press("Control+Shift+z");
  eq((await strokes()).length, n0 + 1, "Ctrl+Maj+Z");
});

await step("gomme au bouton du stylet, d'un seul geste ; lasso : retirer, annuler", async () => {
  const n0 = (await strokes()).length;
  const field = p.locator("#spread [data-block] .cn-form input").first();
  await field.scrollIntoViewIfNeeded();
  const input = await field.boundingBox();
  const inputY = input.y + input.height / 2;
  await pen([[input.x + 10, inputY], [input.x + 45, inputY]]);
  eq((await strokes()).length, n0, "le champ de saisie reste utilisable au stylet");
  ok(await field.evaluate((el) => el === document.activeElement), "la pointe donne le focus au champ");
  await field.blur();
  // Les décors et les lignes du jour peuvent déplacer le champ. Repérer le papier
  // auprès des coordonnées où les trois gestes seront envoyés.
  const paper = await p.evaluate((controls) => {
    const block = document.querySelector("#spread [data-block]");
    const rect = block.getBoundingClientRect();
    const x = rect.left + 190;
    for (let y = Math.min(rect.bottom, innerHeight) - 25; y > Math.max(rect.top, 0) + 18; y -= 6) {
      const clear = [-15, 0, 40, 80, 95].every(dx => [-15, 0, 14, 22].every(dy => {
        const target = document.elementFromPoint(x + dx, y + dy);
        return target && block.contains(target) && !target.closest(controls);
      }));
      if (clear) return [x, y];
    }
    return null;
  }, penControls);
  ok(paper, "pas de zone de papier libre pour le stylet");
  const [x, y] = paper;
  for (const dy of [0, 14]) await pen([[x, y + dy], [x + 50, y + dy], [x + 80, y + dy]]);
  eq((await strokes()).length, n0 + 2, "deux traits");
  // Bouton du stylet enfoncé : la gomme, à travers les deux traits.
  await pen(Array.from({ length: 10 }, (_, i) => [x + 40, y - 15 + i * 4]), { button: "right" });
  eq((await strokes()).length, n0, "gomme");
  ok(/2 traits effacés/.test(await p.textContent("#cn-toast")), "toast");
  await p.locator("body").press("Control+z");
  eq((await strokes()).length, n0 + 2, "gomme annulée");
  // Lasso, en mode Dessin, à la souris : entourer les deux traits, les retirer, annuler.
  await p.click("#cn-draw");
  await p.click('#cn-drawbar [data-tool="lasso"]');
  const [x0, y0, x1, y1] = [x - 15, y - 12, x + 95, y + 22];
  await pen([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0 + 2]], { pointerType: "mouse" });
  await p.waitForSelector(".cn-pick");
  eq(await p.locator(".cn-ink path.is-picked").count(), 2, "traits pris au lasso");
  await p.keyboard.press("Delete");
  eq((await strokes()).length, n0, "lasso : retirer");
  await p.click('#cn-drawbar [aria-label^="Annuler"]');
  eq((await strokes()).length, n0 + 2, "bouton Annuler");
  await p.click("#cn-drawbar .cn-btn");
});

await step("accessibilité (axe, WCAG 2 A/AA) : vues, thèmes, panneaux", async () => {
  const axe = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
  const found = [];
  const audit = async (page, what) => {
    await page.waitForFunction(() => window.__carnet?.presse);
    if (!(await page.evaluate(() => "axe" in window))) await page.addScriptTag({ content: axe });
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "best-practice"] })).violations.map((x) => `${x.id} ×${x.nodes.length} (${x.nodes[0].target.join(" ")})`));
    for (const x of v) found.push(`${what} : ${x}`);
  };
  for (const scheme of ["light", "dark"]) {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
    const q = await c.newPage();
    for (const v of ["", "?vue=jour", "?vue=mois", "?vue=annee", "?vue=collections"]) {
      await q.goto(url + v);
      await q.waitForFunction(() => window.__carnet?.core);
      await audit(q, `${scheme} ${v || "semaine"}`);
    }
    // Les douze pages de garde (thème du mois, P7-L2).
    for (let mo = 1; mo <= 12; mo++) {
      await q.goto(`${url}?vue=mois&date=2027-${String(mo).padStart(2, "0")}-15`);
      await q.waitForSelector(".cn-cover");
      await audit(q, `${scheme} thème ${mo}`);
    }
    await q.goto(url);
    await q.waitForFunction(() => window.__carnet?.core);
    await q.click("#cn-search");
    await q.fill(".cn-search-input", "plombier");
    await q.waitForSelector(".cn-hit");
    await audit(q, `${scheme} recherche`);
    await q.keyboard.press("Escape");
    await openSettings(q);
    await audit(q, `${scheme} réglages`);
    await q.click("#cn-versions");
    await q.waitForSelector(".cn-bkpanel");
    await audit(q, `${scheme} versions`);
    await q.keyboard.press("Escape");
    await q.keyboard.press("Escape");
    await q.click("#cn-stickers");
    await audit(q, `${scheme} autocollants`);
    await q.click("#cn-draw");
    await audit(q, `${scheme} dessin`);
    await q.keyboard.press("Escape");
    await c.close();
  }
  eq(found, [], "violations");
});

await step("aucune erreur de page", async () => eq(errors, [], "erreurs"));

await step("téléphone : chaque vue sans débordement horizontal", async () => {
  const m = await b.newContext({ ...devices["Pixel 7"] });
  const q = await m.newPage();
  const errs = [];
  q.on("pageerror", (e) => errs.push(e.message));
  for (const v of ["", "?vue=jour", "?vue=mois", "?vue=annee", "?vue=collections"]) {
    await q.goto(url + v);
    await q.waitForFunction(() => window.__carnet?.core);
    // Comparé à l'écran, pas à innerWidth : un contenu trop large élargit la fenêtre de mise en page
    // du téléphone (innerWidth suit), et l'ancien test ne voyait rien.
    const over = await q.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - screen.width);
    ok(over <= 1, `${v || "semaine"} déborde de ${over} px`);
  }
  eq(errs, [], "erreurs");
  await m.close();
});

await step("téléphone sans stylet actif : le doigt dessine, deux doigts défilent ou annulent, la paume est ignorée", async () => {
  const m = await b.newContext({ ...devices["Pixel 7"] });
  const q = await m.newPage();
  await q.goto(url);
  // Vérifier le placement après l’initialisation du rendu, y compris sur les jours en fin de semaine.
  await q.waitForFunction(() => window.__carnet?.presse);
  const fixed = (id) => q.locator(id).evaluate(el => getComputedStyle(el).position);
  eq(await fixed("#cn-tab"), "fixed", "barre de navigation attachée à l’écran");
  eq(await fixed("#cn-fab"), "fixed", "bouton de saisie attaché à l’écran");
  const t = await m.newCDPSession(q);
  const touch = async (frames, radius = 4) => {
    // frames : une liste de positions de doigts [[x, y], …] par instant ; le premier pose, le dernier lève.
    const pts = (f) => f.map(([x, y], id) => ({ x, y, id, radiusX: radius, radiusY: radius, force: 0.5 }));
    await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(frames[0]) });
    for (const f of frames.slice(1)) await t.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(f) });
    await t.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const count = () => q.evaluate(() => {
    const k = `day:${window.__carnet.ctx.now}`;
    return window.__carnet.decor.items(k).filter((i) => i.type === "stroke").length;
  });
  await q.tap("#cn-more-open");
  eq(await fixed("#cn-more"), "fixed", "feuille Plus attachée à l’écran");
  await q.tap('#cn-more [data-proxy="cn-draw"]');
  const at = await q.evaluate(() => {
    const b = document.querySelector(`#spread [data-block="day:${window.__carnet.ctx.now}"]`);
    b.scrollIntoView({ block: "start" });
    const r = b.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + 60];
  });
  const n0 = await count();
  await touch(Array.from({ length: 12 }, (_, i) => [[at[0] - 60 + i * 10, at[1] + Math.sin(i) * 5]]));
  eq(await count(), n0 + 1, "le doigt dessine");
  await touch(Array.from({ length: 10 }, (_, i) => [[at[0] - 40 + i * 8, at[1] + 20]]), 30);
  eq(await count(), n0 + 1, "la paume a dessiné");
  const y0 = await q.evaluate(() => scrollY);
  // Deux doigts glissent : la page défile dans le sens où elle le peut (vers le haut si l'on est en bas).
  const room = await q.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const sign = y0 > room / 2 ? 1 : -1;
  await touch(Array.from({ length: 12 }, (_, i) => [[at[0] - 40, at[1] + 160 + sign * i * 12], [at[0] + 40, at[1] + 160 + sign * i * 12]]));
  const dy = Math.abs(y0 - (await q.evaluate(() => scrollY)));
  ok(dy > 100, `deux doigts : défilé de ${dy} px (depuis ${y0}, marge ${room})`);
  eq(await count(), n0 + 1, "deux doigts ont dessiné");
  await touch([[[at[0] - 40, at[1] + 100], [at[0] + 40, at[1] + 100]], [[at[0] - 40, at[1] + 101], [at[0] + 40, at[1] + 100]]]);
  eq(await count(), n0, "toucher à deux doigts : annuler");
  await m.close();
});

await step("ordinateur : un pied de page sans liens techniques, Réglages au clavier", async () => {
  eq(await p.locator(".cn-foot a, .cn-foot button:not(.cn-link)").count(), 0, "liens dans le pied de page");
  await p.keyboard.press("Escape");
  await p.focus("#cn-settings-open");
  await p.keyboard.press("Enter");
  await p.waitForSelector("#cn-settings:not([hidden])");
  eq(await p.evaluate(() => document.activeElement?.id), "cn-settings-close", "focus dans les Réglages");
  await p.keyboard.press("Escape");
  await p.waitForSelector("#cn-settings", { state: "hidden" });
  eq(await p.evaluate(() => document.activeElement?.id), "cn-settings-open", "focus rendu");
});

await step("téléphone : la page d'abord ; barre basse, feuille « Plus », « + », Réglages", async () => {
  const m = await b.newContext({ ...devices["Pixel 7"] });
  const q = await m.newPage();
  await q.goto(url + "?vue=jour");
  await q.waitForFunction(() => window.__carnet?.core);
  const first = await q.evaluate(() => {
    const r = document.querySelector("#spread .cn-row:not(.cn-ghost), #spread .cn-ghost, #spread .cn-form")?.getBoundingClientRect();
    return { top: r?.top ?? 9999, h: innerHeight, head: document.querySelector("#spread")?.getBoundingClientRect().top ?? 9999 };
  });
  ok(first.top < first.h - 120, `première ligne à ${Math.round(first.top)} px sur ${first.h}`);
  ok(first.head < first.h * 0.22, `l'en-tête prend ${Math.round(first.head)} px sur ${first.h} (> 22 %)`);
  for (const [v, want] of [["week", "week"], ["month", "month"], ["year", "year"], ["day", "day"]]) {
    await q.tap(`#cn-tab [data-view="${v}"]`);
    await q.waitForFunction(view => document.querySelector("#spread").dataset.view === view, want);
  }
  // « Plus » au clavier : focus dans la feuille, Tab y tourne, Échap la referme.
  await q.focus("#cn-more-open");
  await q.keyboard.press("Enter");
  await q.waitForSelector("#cn-more:not([hidden])");
  for (let i = 0; i < 6; i++) await q.keyboard.press("Tab");
  ok(await q.evaluate(() => document.querySelector("#cn-more").contains(document.activeElement)), "focus sorti de la feuille");
  const axe = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
  await q.addScriptTag({ content: axe });
  const v1 = await q.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "best-practice"] })).violations.map((x) => `${x.id} (${x.nodes[0].target.join(" ")})`));
  await q.keyboard.press("Escape");
  await q.waitForSelector("#cn-more", { state: "hidden" });
  // « + » : le champ d'aujourd'hui, même depuis l'Année.
  await q.tap('#cn-tab [data-view="year"]');
  await q.tap("#cn-fab");
  await q.waitForFunction(() => document.activeElement?.closest?.(".cn-form")?.dataset.day === window.__carnet.ctx.now);
  await q.keyboard.press("Escape");
  // Réglages par « Plus ».
  await q.tap("#cn-more-open");
  await q.tap('#cn-more [data-proxy="cn-settings-open"]');
  await q.waitForSelector("#cn-settings:not([hidden])");
  const v2 = await q.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "best-practice"] })).violations.map((x) => `${x.id} (${x.nodes[0].target.join(" ")})`));
  eq([...v1, ...v2], [], "violations (feuille, réglages)");
  const over = await q.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - screen.width);
  ok(over <= 1, `déborde de ${over} px`);
  await m.close();
});

await step("carnet vidé : trois lignes pour démarrer, écartées pour de bon", async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const q = await c.newPage();
  await q.goto(url);
  await q.waitForFunction(() => window.__carnet?.core);
  await q.click("#cn-reset");
  await q.waitForSelector(".cn-help");
  await q.locator(".cn-help .cn-link").click();
  await q.waitForSelector(".cn-help", { state: "detached" });
  eq(await q.evaluate(() => window.__carnet.core.pref("nav.aide")), "non", "préférence");
  await q.reload();
  await q.waitForFunction(() => window.__carnet?.core);
  eq(await q.locator(".cn-help").count(), 0, "encart revenu");
  await c.close();
});

await step("exemple décoré : autocollants, surligneur, dessin, suivis et humeurs", async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    const q = await c.newPage();
    await q.goto(url);
    await q.waitForFunction(() => window.__carnet?.core);
    const today = await q.evaluate(() => window.__carnet.ctx.now);
    const stickers = q.locator(`[data-block="day:${today}"] .cn-sticker`);
    await stickers.nth(1).waitFor();
    const strokes = await q.evaluate(day => window.__carnet.decor.items(`day:${day}`)
      .filter(i => i.type === "stroke").map(i => i.tool).sort(), today);
    eq(strokes, ["encre", "surligneur"], "traits du jour");
    await q.reload();
    await stickers.nth(1).waitFor();
    eq(await stickers.count(), 2, "autocollants conservés à la réouverture");
  } finally { await c.close(); }
});

await step("thème du mois : page de garde, intention, choix gardé, la semaine prend le mois du jeudi", async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const q = await c.newPage();
  await q.goto(`${url}?vue=mois&date=2026-11-15`);
  await q.waitForFunction(() => window.__carnet?.core);
  await q.waitForSelector('.cn-cover[data-theme="brume"]');
  ok((await q.locator(".cn-cover-art .k").count()) >= 4, "motif au trait");
  // Intention du mois : écrite sur la page de garde, absente de la liste en dessous.
  await q.fill("#in-intent-2026-11", "Ralentir, marcher le soir");
  await q.press("#in-intent-2026-11", "Enter");
  await q.waitForSelector(".cn-intent .cn-text");
  eq((await q.textContent(".cn-intent .cn-text")).trim(), "Ralentir, marcher le soir", "intention");
  eq(await q.locator(".cn-mpage .cn-log .cn-text", { hasText: "Ralentir" }).count(), 0, "intention en double dans la liste");
  // Choisir « Sapin » pour novembre dans les Réglages : accent et page de garde suivent, et c'est gardé.
  await openSettings(q);
  await q.locator(".cn-theme", { hasText: "Sapin" }).click();
  await q.waitForSelector('.cn-cover[data-theme="sapin"]');
  const acc = await q.evaluate(() => getComputedStyle(document.querySelector("#spread")).getPropertyValue("--accent").trim());
  ok(acc && acc !== "#2c6a56", `accent : ${acc}`);
  await q.reload();
  await q.waitForSelector('.cn-cover[data-theme="sapin"]');
  // « Aucun » : plus de page de garde, l'accent de base.
  await openSettings(q);
  await q.locator(".cn-theme", { hasText: "Aucun" }).click();
  await q.waitForSelector(".cn-cover", { state: "detached" });
  eq(await q.evaluate(() => document.querySelector("#spread").dataset.monthTheme ?? null), null, "thème retiré");
  // Une semaine à cheval : lundi 30 novembre 2026 → jeudi 3 décembre → thème de décembre.
  await q.goto(`${url}?date=2026-11-30`);
  await q.waitForFunction(() => window.__carnet?.core);
  eq(await q.evaluate(() => document.querySelector("#spread").dataset.monthTheme), "sapin", "semaine du 30 novembre");
  await c.close();
});

await step("mouvement réduit : la page de garde est posée d'emblée", async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const q = await c.newPage();
  await q.goto(`${url}?vue=mois`);
  await q.waitForSelector(".cn-cover");
  const running = await q.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target?.closest?.(".cn-cover")).length);
  eq(running, 0, "animations en cours");
  await c.close();
});

await step("autocollants : glisser de la planche jusqu'à la page, zones de pose visibles", async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const q = await c.newPage();
  await q.goto(url + "?vue=jour");
  await q.waitForFunction(() => window.__carnet?.core);
  const key = await q.evaluate(() => document.querySelector("#spread [data-block]").dataset.block);
  const count = () => q.evaluate((k) => window.__carnet.decor.items(k).filter((i) => i.type === "sticker").length, key);
  const n0 = await count();
  await q.click("#cn-stickers");
  const s = await q.locator(".cn-tray-sticker").first().boundingBox();
  const t = await q.locator("#spread [data-block]").first().boundingBox();
  await q.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  await q.mouse.down();
  for (let i = 1; i <= 10; i++) await q.mouse.move(s.x + (t.x + 200 - s.x) * (i / 10), s.y + (t.y + 120 - s.y) * (i / 10));
  ok(await q.evaluate(() => document.body.classList.contains("is-dragging-sticker") && !!document.querySelector(".cn-drag-ghost") && !!document.querySelector("#spread .is-drop-target")), "pas de zone de pose ni d'autocollant tenu");
  await q.mouse.up();
  await q.waitForFunction(([k, n]) => window.__carnet.decor.items(k).filter((i) => i.type === "sticker").length === n + 1, [key, n0]);
  eq(await q.evaluate(() => [document.body.classList.contains("is-placing"), !!document.querySelector(".cn-drag-ghost"), document.querySelectorAll(".is-drop-target").length]), [false, false, 0], "nettoyé après la pose");
  // Lâché hors d'une page : rien n'est posé.
  const s2 = await q.locator(".cn-tray-sticker").nth(1).boundingBox();
  await q.mouse.move(s2.x + 10, s2.y + 10);
  await q.mouse.down();
  for (let i = 1; i <= 6; i++) await q.mouse.move(s2.x + 10 - i * 4, 30 - i);
  await q.mouse.up();
  eq(await count(), n0 + 1, "posé hors page");
  // Toucher puis toucher la page marche toujours, et montre les zones.
  await q.locator(".cn-tray-sticker").nth(2).click();
  ok(await q.evaluate(() => document.body.classList.contains("is-placing")), "armé");
  await q.mouse.click(t.x + 300, t.y + 80);
  await q.waitForFunction(([k, n]) => window.__carnet.decor.items(k).filter((i) => i.type === "sticker").length === n + 2, [key, n0]);
  await c.close();
});

await step("glisser une ligne vers un autre jour (souris, doigt) : elle migre", async () => {
  const adjacentDrop = (page, day) => page.evaluate((day) => {
    const blocks = [...document.querySelectorAll('#spread [data-block^="day:"]')];
    const i = blocks.findIndex(block => block.dataset.block === `day:${day}`);
    for (const block of [blocks[i - 1], blocks[i + 1]].filter(Boolean)) {
      const rect = block.getBoundingClientRect();
      const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
      if (bottom <= top) continue;
      const x = rect.left + rect.width / 2, y = (top + bottom) / 2;
      if (document.elementFromPoint(x, y)?.closest("[data-block]") === block) {
        return { day: block.dataset.block.slice(4), x, y };
      }
    }
    throw Error("Aucun jour voisin accessible");
  }, day);
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const q = await c.newPage();
  await q.goto(url);
  await q.waitForFunction(() => window.__carnet?.core);
  const now = await q.evaluate(() => window.__carnet.ctx.now);
  const dayOf = (text) => q.evaluate((t) => window.__carnet.core.all().find((e) => e.text === t && !e.deletedAt)?.place.day, text);
  // Selon le jour courant, la ligne d’aujourd’hui peut être sous la fenêtre.
  const row = q.locator(`[data-block="day:${now}"] .cn-row:not(.cn-ghost)`, { hasText: "Finir le brief" });
  await row.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const dest = await adjacentDrop(q, now);
  const other = dest.day;
  const r = await row.locator(".cn-text").boundingBox();
  const x = r.x + 20, y = r.y + r.height / 2;
  await q.mouse.move(x, y);
  await q.mouse.down();
  await q.mouse.move(dest.x, dest.y, { steps: 12 });
  ok(await q.evaluate(() => document.body.classList.contains("is-moving-entry") && !!document.querySelector("[data-drag-preview]") && !!document.querySelector("#spread .is-drop-target")), "pas de copie ni de cible pendant le glisser");
  await q.mouse.up();
  await q.waitForFunction(([t, d]) => window.__carnet.core.all().find((e) => e.text === t)?.place.day === d, ["Finir le brief de Carnet", other]);
  ok(await q.locator(`[data-block="day:${now}"] .cn-row.state-migrated`, { hasText: "Finir le brief" }).count(), "pas de trace « > » au jour quitté");
  eq(await q.evaluate(() => [document.body.classList.contains("is-moving-entry"), !!document.querySelector("[data-drag-preview]")]), [false, false], "nettoyé");
  // Un simple clic ouvre toujours la ligne.
  await q.locator(`[data-block="day:${other}"] .cn-text`, { hasText: "Finir le brief" }).click();
  await q.waitForSelector("[contenteditable].cn-edit");
  await q.keyboard.press("Escape");
  // Échap pendant le glisser : rien ne bouge.
  const r2 = await q.locator(`[data-block="day:${other}"] .cn-text`, { hasText: "Finir le brief" }).boundingBox();
  await q.mouse.move(r2.x + 10, r2.y + 8);
  await q.mouse.down();
  await q.mouse.move(r2.x + 60, r2.y + 120, { steps: 6 });
  await q.keyboard.press("Escape");
  await q.mouse.up();
  eq(await dayOf("Finir le brief de Carnet"), other, "Échap n'a pas annulé");
  await c.close();

  // Au doigt (téléphone) : appui tenu, puis on glisse.
  const m = await b.newContext({ ...devices["Pixel 7"] });
  const p2 = await m.newPage();
  await p2.goto(url);
  await p2.waitForFunction(() => window.__carnet?.core);
  const cdp2 = await m.newCDPSession(p2);
  const n2 = await p2.evaluate(() => window.__carnet.ctx.now);
  const row2 = p2.locator(`[data-block="day:${n2}"] .cn-row:not(.cn-ghost)`, { hasText: "Course" });
  // Placer la ligne au milieu pour atteindre aussi le jour précédent sur un petit écran.
  await row2.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
  const a = await row2.locator(".cn-text").boundingBox();
  const touchDest = await adjacentDrop(p2, n2);
  const pt = (x, y) => [{ x, y, id: 0, radiusX: 4, radiusY: 4, force: 0.5 }];
  await cdp2.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(a.x + 20, a.y + a.height / 2) });
  await p2.waitForTimeout(520);
  for (let i = 1; i <= 10; i++) await cdp2.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(a.x + 20 + (touchDest.x - a.x - 20) * (i / 10), a.y + a.height / 2 + (touchDest.y - a.y - a.height / 2) * (i / 10)) });
  await cdp2.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await p2.waitForFunction(([d]) => window.__carnet.core.all().find((e) => e.text === "Course, 6 km")?.place.day === d, [touchDest.day], { timeout: 5000 });
  await m.close();
});

await step("planche et thèmes : une tabulation, puis les flèches", async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const q = await c.newPage();
  await q.goto(url);
  await q.waitForFunction(() => window.__carnet?.core);
  await q.click("#cn-stickers");
  eq(await q.locator(".cn-tray-sticker[tabindex='0']").count(), 1, "une seule tabulation dans la planche");
  await q.locator(".cn-tray-sticker").first().focus();
  await q.keyboard.press("ArrowRight");
  eq(await q.evaluate(() => [...document.querySelectorAll(".cn-tray-sticker")].indexOf(document.activeElement)), 1, "flèche droite");
  await q.keyboard.press("ArrowDown");
  ok((await q.evaluate(() => [...document.querySelectorAll(".cn-tray-sticker")].indexOf(document.activeElement))) > 1, "flèche bas");
  await q.keyboard.press("End");
  eq(await q.evaluate(() => document.activeElement === [...document.querySelectorAll(".cn-tray-sticker")].at(-1)), true, "Fin");
  await c.close();
});

/* ───── Comme artefact claude.ai : la copie dans Claude (db privé, simulé ici) et l'enregistrement de fichiers ───── */
const cloudStore = new Map();
async function asArtifact(c) {
  await c.exposeFunction("__cloudOp", (op, path, body) => {
    if (op === "get") return cloudStore.has(path) ? JSON.parse(cloudStore.get(path)) : null;
    if (op === "set") cloudStore.set(path, JSON.stringify(body));
    if (op === "delete") cloudStore.delete(path);
    return null;
  });
  await c.addInitScript(() => {
    const ref = (path) => ({
      get: async () => {
        const d = await window.__cloudOp("get", path);
        return { exists: !!d, data: () => d ?? undefined };
      },
      set: (body) => window.__cloudOp("set", path, body).then(() => undefined),
      delete: () => window.__cloudOp("delete", path).then(() => undefined),
      collection: (col) => ({ doc: (id) => ref(`${path}/${col}/${id}`) }),
    });
    const caps = {
      db: { doc: ref },
      user: { id: async () => "u1" },
      downloads: { save: async (r) => ((window.__saved = r.filename), { status: "saved" }) },
    };
    window.claude = { use: async (n) => caps[n] ?? null };
  });
}
const head = () => (cloudStore.has("data/users/u1/carnet") ? JSON.parse(cloudStore.get("data/users/u1/carnet")) : null);
const waitHead = async (pred, what) => {
  for (let i = 0; i < 100; i++) {
    const h = head();
    if (h && pred(h)) return h;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`copie dans Claude : ${what}`);
};
const addLine = async (q, text) => {
  await q.click('[data-view="day"]');
  const i = q.locator(".cn-form input").first();
  await i.fill(`. ${text}`);
  await i.press("Enter");
  await q.waitForFunction((t) => window.__carnet.core.all().some((e) => e.text === t), text);
};
await step("artefact : le carnet se copie dans Claude, un autre appareil le retrouve, les deux fusionnent", async () => {
  const ca = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await asArtifact(ca);
  const a = await ca.newPage();
  await a.goto(url + "?copie-ms=300");
  await a.waitForFunction(() => window.__carnet?.core);
  await a.click("#cn-reset");
  await addLine(a, "Écrit sur l'appareil A");
  const h1 = await waitHead(() => true, "pas de copie écrite");
  // Le carnet d'exemple n'est jamais copié : la copie ne contient que le carnet réel.
  ok(h1.parts >= 1 && h1.size > 100, `tête : ${JSON.stringify(h1)}`);
  await openSettings(a);
  await a.locator("#cn-cloud-state", { hasText: "Dernière copie" }).waitFor();
  // Enregistrer un fichier passe par la capacité « downloads », en .zip.
  await a.click("#cn-backup");
  await a.waitForFunction(() => window.__saved);
  ok(/^carnet-\d{4}-\d{2}-\d{2}\.zip$/.test(await a.evaluate(() => window.__saved)), "nom du fichier");

  // Un autre appareil (stockage vierge) : le carnet d'exemple s'efface devant la copie.
  const cb = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await asArtifact(cb);
  const bp = await cb.newPage();
  await bp.goto(url + "?copie-ms=300");
  await bp.waitForFunction(() => window.__carnet?.core.all().some((e) => e.text === "Écrit sur l'appareil A"), null, { timeout: 15000 });
  eq(await bp.locator("#cn-sample").isHidden(), true, "bandeau d'exemple encore là");
  await addLine(bp, "Écrit sur l'appareil B");
  await waitHead((h) => h.savedAt > h1.savedAt, "B n'a pas copié");
  // A rouvre : les deux carnets fusionnent (CRDT), rien n'est perdu.
  await a.reload();
  await a.waitForFunction(() => {
    const t = window.__carnet?.core.all().map((e) => e.text) ?? [];
    return t.includes("Écrit sur l'appareil A") && t.includes("Écrit sur l'appareil B");
  }, null, { timeout: 15000 });
  await openSettings(a);
  await a.getByRole("button",{name:"Chiffrer ou déverrouiller la copie"}).click();
  const pass="fougère grange colline encre jardin ardoise soleil";
  const encrypt=a.getByRole("dialog",{name:"Chiffrer la copie dans Claude"});
  for(const field of await encrypt.locator("input").all())await field.fill(pass);
  await encrypt.getByRole("button",{name:"Chiffrer",exact:true}).click();
  const protectedHead=await waitHead(h=>h.sealed===true,"copie sans chiffrement");
  eq(protectedHead.hash,"","aucune empreinte des documents en clair");
  await openSettings(bp);
  await bp.click("#cn-cloud-take");
  const unlock=bp.getByRole("dialog",{name:"Copie dans Claude"});
  await unlock.locator("input").fill(pass);
  await unlock.getByRole("button",{name:"Déverrouiller"}).click();
  await bp.waitForFunction(()=>!document.querySelector(".cn-phrasepanel"));
  await ca.close();
  await cb.close();
  ok(!(await p.locator("#cn-set-cloud").isVisible()), "section visible hors artefact");
});

await step("revue mensuelle sur téléphone : décisions, annuler et reprendre hors ligne", async () => {
  const profile = mkdtempSync(join(tmpdir(), "carnet-reprise-"));
  const start = (offline) => chromium.launchPersistentContext(profile, { ...launch, ...devices["Pixel 7"], offline });
  let mobile;
  try {
    mobile = await start(false);
    let q = await mobile.newPage();
    const month = "2026-02";
    const entry = new URL(url);
    entry.search = "?vue=mois&date=2026-02-01";
    await q.goto(entry.href);
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    const ids = await q.evaluate(async (month) => {
      const { core, store } = window.__carnet;
      const ids = ["Jour", "Semaine", "Mois", "Autre"].map((text, i) =>
        core.add([{ scope: "day", day: month+"-03" }, { scope: "week:"+month+"-02", day: null },
          { scope: "month:"+month, day: null }, { scope: "day", day: month+"-04" }][i], { kind: "task", text }));
      store.commit();
      await store.flush();
      return ids;
    }, month);
    // Le fragment chargé à la demande doit déjà être en cache avant sa première visite.
    await mobile.setOffline(true);
    await q.locator(`[data-review="${month}"]`).click();
    const dialog = () => q.getByRole("dialog", { name: /Faire le point/ });
    const select = () => dialog().getByRole("combobox");
    await select().selectOption(ids[0]);
    await dialog().getByRole("button", { name: "Planifier", exact: true }).click();
    await dialog().locator("input[type=date]").fill(month+"-13");
    await dialog().getByRole("button", { name: "Confirmer la date" }).click();
    await select().selectOption(ids[1]);
    await select().press("r");
    await dialog().getByRole("button", { name: /Annuler · Semaine/ }).click();
    eq(await select().inputValue(), ids[1], "tâche retrouvée après annulation");
    await select().press("r");
    await select().selectOption(ids[3]);
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await q.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      eq(await q.evaluate(async () => (await window.axe.run(document.querySelector("dialog"), {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], `accessibilité de la revue en ${colorScheme}`);
    }
    ok(await dialog().evaluate(d => d.scrollWidth <= d.clientWidth), "débordement téléphone");
    await q.evaluate(() => window.__carnet.store.flush());
    await mobile.close();
    mobile = await start(true);
    q = await mobile.newPage();
    const response = await q.goto(url);
    ok(response?.fromServiceWorker(), "le service worker a servi le carnet après redémarrage");
    eq(await q.evaluate(() => navigator.onLine), false, "reprise hors ligne");
    await select().waitFor();
    eq(await select().inputValue(), ids[3], "position après fermeture hors ligne");
    eq(await select().locator("option").count(), 2, "tâches restantes");
    await select().press("x");
    await select().press("f");
    const finish = dialog().getByRole("button", { name: /Ouvrir le mois suivant/ });
    await q.evaluate(() => {
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (...args) {
        if (this.name === "pjournal" && args[0].doc === "cal:2026-02") {
          IDBObjectStore.prototype.add = add;
          this.transaction.abort();
        }
        return add.apply(this, args);
      };
    });
    await finish.click();
    await dialog().getByRole("alert").filter({ hasText: /Le sceau n’a pas pu être enregistré/ }).waitFor();
    await finish.click();
    await q.waitForFunction(() => window.__carnet.ctx.cur === "2026-03-01");
    await q.getByRole("button", { name: "Voir le mois rangé" }).click();
    const seal = q.locator(`[data-block="cal:${month}"] [data-model="mois-range"]`);
    await seal.waitFor();
    const id = await seal.getAttribute("data-id");
    eq(id, "mois-range-2026-02", "sceau du mois relu");
    ok(await seal.evaluate(el => el.getBoundingClientRect().bottom <= el.closest(".cn-cal")
      .querySelector(".cn-cal-log").getBoundingClientRect().top), "sceau hors des lignes du calendrier");
    await q.reload();
    await seal.waitFor();
    eq(await seal.getAttribute("data-id"), id, "sceau sauvegardé hors ligne");
    await q.locator(`[data-review="${month}"]`).click();
    await finish.click();
    await q.waitForFunction(() => window.__carnet.ctx.cur === "2026-03-01");
    await q.getByRole("button", { name: "Voir le mois rangé" }).click();
    await seal.waitFor();
    eq(await seal.count(), 1, "rejouer la revue ne duplique pas le sceau");
    const states = await q.evaluate(ids => ids.map(id => window.__carnet.core.get(id)), ids);
    eq(states.map(s => s.state), ["open","open","done","cancelled"], "états finaux");
    eq(states[0].place.day, month+"-13", "date planifiée");
    eq(states[1].place.scope, "month:2026-03", "report");
    await q.clock.setFixedTime(new Date(2027, 0, 3, 12));
    await q.locator("#cn-tab [data-view=day]").click();
    await q.locator("#today").click();
    await q.locator('[data-review="2026-12"]').click();
    await dialog().getByRole("button", { name: "Fermer" }).click();
    await q.locator('[data-dismiss-review="2026-12"]').click();
    eq(await q.locator('.cn-review-reminder').count(), 0, "invitation écartée");
    await q.tap("#cn-more-open");
    await q.tap('#cn-more [data-proxy="cn-settings-open"]');
    await q.click("#cn-review-open");
    await dialog().getByRole("heading", { name: /décembre 2026/ }).waitFor();
    await dialog().getByRole("button", { name: "Fermer" }).click();
  } finally {
    await mobile?.close();
    rmSync(profile, { recursive: true, force: true });
  }
});

await step("bilan du mois : compteurs, humeur, note modifiable et reprise hors ligne", async () => {
  const mobile = await b.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const q = await mobile.newPage();
    // Le carnet démarre avec sa vraie horloge. Basculer ensuite sur un mois sans exemples.
    const selected = url + "?vue=mois&date=2034-03-17";
    await q.goto(selected);
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await q.clock.setFixedTime(new Date(2034, 2, 17, 12));
    await q.locator("#today").click();
    const panel = q.locator("details.cn-summary");
    const toggle = panel.locator("summary");
    eq(await panel.evaluate(e => e.open), false, "mois en cours replié");
    await q.click("#next");
    eq(await panel.evaluate(e => e.open), false, "mois futur replié");
    await q.click("#prev");
    await mobile.setOffline(true);
    await toggle.click();
    await panel.getByText("Aucune humeur notée").waitFor();
    await q.locator("#in-month").fill(". Relire");
    await q.locator("#in-month").press("Enter");
    await q.waitForFunction(() => document.querySelector(".cn-summary-totals div:nth-child(2) dd")?.textContent === "1");
    await q.locator(".cn-mpage .cn-row", { hasText: "Relire" }).locator("[data-act=cycle]").click();
    await q.waitForFunction(() => document.querySelector(".cn-summary-totals dd")?.textContent === "1");
    await q.evaluate(() => {
      const {core, store} = window.__carnet;
      core.setMood("2034-03-01", 2);
      core.setMood("2034-03-04", 5);
      const tracker = core.createTracker("Lire quelques pages");
      for (const d of ["01", "02", "04"]) core.toggleTracker(tracker, "2034-03-" + d);
      store.commit();
    });
    const field = panel.getByRole("textbox", { name: "Ce que je retiens" });
    await field.fill(". Garder du temps");
    await field.press("Enter");
    await panel.getByText("Humeur moyenne · 3,5 / 5").waitFor();
    eq(await panel.locator(".cn-summary-moods li > span:last-child").allTextContents(), ["0 jour", "1 jour", "0 jour", "0 jour", "1 jour"], "répartition");
    await panel.getByText("Lire quelques pages · 3 jours cochés · plus longue série de 2 jours").waitFor();
    const note = panel.getByRole("button", { name: "Modifier : . Garder du temps", exact: true });
    await note.click();
    await panel.getByRole("textbox", { name: "Modifier l’entrée" }).fill("Garder mes soirées libres");
    await q.keyboard.press("Control+Enter");
    await q.evaluate(() => window.__carnet.store.flush());
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await q.emulateMedia({ colorScheme });
      eq(await q.evaluate(async () => (await window.axe.run(document.querySelector(".cn-summary"), {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], "accessibilité du bilan " + colorScheme);
    }
    ok(await panel.evaluate(e => e.scrollWidth <= e.clientWidth), "débordement du bilan");
    await q.reload();
    await q.waitForFunction(() => window.__carnet?.core);
    eq(await panel.evaluate(e => e.open), false, "mois en cours replié à la réouverture");
    await q.tap("#cn-more-open");
    await q.tap('#cn-more [data-proxy="cn-search"]');
    await q.locator(".cn-search-input").fill("mes soirées libres");
    await q.locator(".cn-hit").first().click();
    await panel.getByRole("button", { name: "Modifier : Garder mes soirées libres" }).waitFor();
    eq(await q.evaluate(() => window.__carnet.core.all().filter(e => e.reflection).map(e => [e.kind, e.place.scope])), [["note", "month:2034-03"]], "une seule note mensuelle après édition");
    await q.click("#prev");
    await panel.getByText("Aucune humeur notée").waitFor();
    eq(await panel.evaluate(e => e.open), true, "mois passé déplié");
  } finally {
    await mobile.close();
  }
});

await step("gratitude du soir : écrire hors ligne une fois par jour, même depuis deux onglets", async () => {
  const c = await b.newContext({ ...devices["Pixel 7"], timezoneId: "Europe/Paris", reducedMotion: "reduce" });
  try {
    const q = await c.newPage();
    const entry = url + "?vue=jour&date=2034-03-17";
    await q.goto(entry);
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await q.clock.install({ time: new Date("2034-03-17T17:59:00+01:00") });
    await q.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    const ghost = q.locator('.cn-ghost[data-sug^="gratitude:"]');
    const ordinary = q.locator(".cn-ghost.is-prompt");
    await ordinary.waitFor();
    eq(await ghost.count(), 0, "absente avant 18 h");
    await q.clock.fastForward(60000);
    await ghost.getByRole("button", { name: "Écrire" }).waitFor();
    eq(await q.evaluate(() => window.__carnet.core.collections().filter(c => c.name === "Gratitude").length), 0, "aucune collection à l’affichage");
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await q.emulateMedia({ colorScheme });
      eq(await q.evaluate(async () => (await window.axe.run(document.querySelector('[data-sug^="gratitude:"]'), {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], "accessibilité de la gratitude " + colorScheme);
    }
    await q.tap("#cn-more-open");
    await q.tap('#cn-more [data-proxy="cn-settings-open"]');
    await q.click("#cn-prompts");
    eq(await ghost.count() + await ordinary.count(), 0, "questions désactivées ensemble");
    await q.click("#cn-prompts");
    await q.click("#cn-settings-close");
    await ghost.getByRole("button", { name: "Écarter" }).click();
    await ordinary.waitFor();
    await q.evaluate(() => window.__carnet.store.flush());
    await c.setOffline(true);
    await q.reload();
    await ordinary.waitFor();
    eq(await ghost.count(), 0, "question écartée après réouverture");
    await q.clock.fastForward(6 * 3600000);
    await q.click("#today");
    eq(await ghost.count(), 0, "absente après minuit");
    await q.clock.fastForward(18 * 3600000);
    await ghost.waitFor();
    await q.locator("#cn-tab [data-view=week]").click();
    await ghost.waitFor();
    eq(await ghost.count(), 1, "une seule proposition dans la semaine");

    const other = await c.newPage();
    await other.goto(url + "?vue=jour&date=2034-03-18");
    const otherGhost = other.locator('.cn-ghost[data-sug^="gratitude:"]');
    await otherGhost.waitFor();
    // Les deux onglets ont accepté avant que l’un d’eux puisse enregistrer.
    await q.evaluate(() => new Promise(ready => {
      void navigator.locks.request("carnet:gratitude", () => new Promise(release => {
        window.releaseGratitude = release;
        ready();
      }));
    }));
    await Promise.all([ghost.press("Enter"), otherGhost.press("Enter")]);
    await q.evaluate(() => window.releaseGratitude());
    const pages = [q, other];
    const editor = await Promise.race(pages.map(async page => { await page.locator("[contenteditable].cn-edit").waitFor(); return page; }));
    const field = editor.locator("[contenteditable].cn-edit");
    eq(await field.textContent(), "18 mars 2034\n", "note datée prête à écrire");
    await field.press("End");
    await editor.keyboard.insertText("Le dîner partagé");
    await field.press("Control+Enter");
    await editor.evaluate(() => window.__carnet.store.flush());
    await editor.reload();
    await editor.waitForFunction(() => window.__carnet?.core);
    const result = await editor.evaluate(() => {
      const {core} = window.__carnet;
      return core.collections().filter(c => c.name === "Gratitude").map(c =>
        core.collectionView(c.id).lines.map(e => [e.kind, e.text]));
    });
    eq(result, [[["note", "18 mars 2034\nLe dîner partagé"]]], "une seule collection et une seule réponse hors ligne");
    await editor.locator("#cn-tab [data-view=day]").click();
    await editor.click("#today");
    eq(await editor.locator('.cn-ghost[data-sug^="gratitude:"]').count(), 0, "pas de seconde invitation");
    await editor.locator(".cn-ghost.is-prompt").waitFor();
  } finally {
    await c.close();
  }
});

await step("clé des puces : créer un signe, écrire en marge et le retrouver hors ligne", async () => {
  const c = await b.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const q = await c.newPage();
    await q.goto(url + "?vue=collections");
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    const pinned = q.locator(".cn-colidx button").first();
    eq(await pinned.textContent(), "Clé", "première page de l’index");
    await pinned.click();
    const panel = q.locator(".cn-key-page");
    eq(await panel.locator("dt").allTextContents(), ["•","×",">","<","○","–","★","!"], "légende");
    const form = panel.locator("form");
    await form.getByLabel("Signe", { exact: true }).fill("♧");
    await form.getByLabel("Nom", { exact: true }).fill("Jardin");
    await form.getByLabel("Couleur de thème").selectOption("muguet");
    await form.getByRole("button", { name: "Ajouter" }).click();
    await panel.getByRole("button", { name: "Modifier le signe Jardin" }).click();
    await form.getByLabel("Nom", { exact: true }).fill("Au jardin");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await panel.getByRole("button", { name: "Modifier le signe Au jardin" }).waitFor();
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light", "dark"]) {
      await q.emulateMedia({ colorScheme });
      eq(await q.evaluate(async () => (await window.axe.run(document.querySelector(".cn-key-page"), {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], "accessibilité de la clé " + colorScheme);
    }
    ok(await panel.evaluate(e => e.scrollWidth <= e.clientWidth), "débordement sur téléphone");
    ok(await panel.locator("button:visible, input:visible, select:visible").evaluateAll(nodes =>
      nodes.every(n => n.offsetWidth >= 44 && n.offsetHeight >= 44)), "cibles tactiles de la clé");
    await q.locator("#cn-tab [data-view=day]").click();
    const input = q.locator(".cn-form[data-day] input");
    await input.fill("♧ Planter des bulbes");
    await input.press("Enter");
    const match = q.locator(".cn-row", { has: q.getByRole("button", { name: "Modifier : ♧ Planter des bulbes", exact: true }) });
    const row = q.locator(`.cn-row[data-id="${await match.getAttribute("data-id")}"]`);
    eq(await row.locator(".cn-mark").textContent(), "♧", "signe en marge");
    eq(await row.locator(".cn-text").textContent(), "Planter des bulbes", "texte sans préfixe");
    await row.locator(".cn-text").click();
    eq(await row.locator(".cn-edit").textContent(), "♧ Planter des bulbes", "préfixe dans l’éditeur");
    await row.locator(".cn-edit").fill("♧ Planter les tulipes");
    await q.keyboard.press("Control+Enter");
    await q.evaluate(() => window.__carnet.store.flush());
    await c.setOffline(true);
    await q.reload();
    await q.locator(".cn-form[data-day] input").waitFor();
    await q.tap("#cn-more-open");
    await q.tap('#cn-more [data-view=collections]');
    await pinned.click();
    await panel.getByRole("button", { name: "Retirer le signe Au jardin" }).waitFor();
    await q.locator("#cn-tab [data-view=day]").click();
    const saved = q.locator(".cn-row", { hasText: "Planter les tulipes" });
    eq(await saved.locator(".cn-mark").textContent(), "♧", "marge après réouverture");
    await q.tap("#cn-more-open");
    await q.tap('#cn-more [data-view=collections]');
    await pinned.click();
    await panel.getByRole("button", { name: "Retirer le signe Au jardin" }).click();
    await panel.locator(".cn-key-list li").waitFor({ state: "detached" });
    await q.locator("#cn-tab [data-view=day]").click();
    eq(await saved.locator(".cn-text").textContent(), "♧ Planter les tulipes", "note intacte après retrait du signe");
  } finally { await c.close(); }
});

await step("rubans : trois pages, retour hors ligne, retrait et mouvement réduit", async () => {
  const c = await b.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const q = await c.newPage();
    const menu = q.locator("#cn-page-menu");
    const nav = q.getByRole("navigation", { name: "Rubans marque-pages" });
    const mark = async () => {
      await menu.locator("summary").click();
      await menu.getByRole("button", { name: "Marquer cette page" }).click();
      await q.waitForFunction(() => !document.querySelector("#cn-page-menu").open);
    };
    await q.goto(url + "?vue=jour&date=2034-03-17");
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await mark();
    await q.locator("#cn-tab [data-view=week]").click();
    await mark();
    await q.tap("#cn-more-open");
    await q.tap("#cn-more [data-view=collections]");
    await q.locator("[data-key-page]").click();
    await mark();
    eq(await nav.locator("button").count(), 3, "trois rubans");
    eq(await nav.locator("button").first().evaluate(b => getComputedStyle(b, "::before").animationName), "none", "mouvement réduit");
    ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement sur téléphone");
    await q.evaluate(() => window.__carnet.store.flush());
    await c.setOffline(true);
    await q.reload();
    await nav.getByRole("button", { name: /Clé/ }).click();
    await q.locator(".cn-key-page").waitFor();
    await nav.getByRole("button", { name: /Ruban 1/ }).click();
    await q.waitForFunction(() => window.__carnet.ctx.view === "day" && window.__carnet.ctx.cur === "2034-03-17");
    await q.click("#next");
    await menu.locator("summary").click();
    ok(await menu.getByRole("button", { name: "Marquer cette page" }).isDisabled(), "limite de trois");
    await menu.getByRole("button", { name: /Retirer le ruban 2/ }).click();
    await q.waitForFunction(() => document.querySelectorAll("#cn-ribbons button").length === 2);
    await mark();
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    await menu.locator("summary").click();
    for (const colorScheme of ["light","dark"]) {
      await q.emulateMedia({colorScheme});
      eq(await q.evaluate(async () => (await window.axe.run({include:["#cn-page-menu","#cn-ribbons"]},
        {runOnly:["wcag2a","wcag2aa","best-practice"]})).violations.map(v => v.id)), [], "accessibilité des rubans " + colorScheme);
    }
  } finally { await c.close(); }
});

await step("formes de suivi : cocher au clavier, changer de couleur et rouvrir hors ligne", async () => {
  const mobile = await b.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const q = await mobile.newPage();
    await q.goto(url + "?vue=mois&date=2032-02-15");
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    const input = q.getByRole("textbox", { name: "Nouveau suivi" });
    await input.fill("Marcher dehors");
    await input.press("Enter");
    const card = q.locator(".cn-trk-card", { hasText: "Marcher dehors" });
    const cells = card.locator("[data-day]");
    const day = n => card.getByRole("button", { name: `Marcher dehors, ${n} février`, exact: true });
    eq(await cells.count(), 29, "une case par jour bissextile");
    eq(await card.getAttribute("data-shape"), "grille", "forme par défaut");
    await day(7).press("Space");
    await day(8).press("Enter");
    await card.locator("summary").click();
    const shape = card.getByRole("combobox", { name: "Forme du suivi Marcher dehors" });
    await shape.selectOption("chaine");
    eq(await day(7).locator("..").getAttribute("data-link"), "down", "série entre les lignes");
    await shape.selectOption("etagere");
    const heights = await cells.evaluateAll(nodes => nodes.slice(0, 3).map(n => n.style.getPropertyValue("--book")));
    eq(new Set(heights).size, 3, "hauteurs des livres");
    await shape.selectOption("verre");
    eq(await card.locator(".cn-trk-glass").evaluate(e => parseFloat(e.style.getPropertyValue("--fill"))), 100 * 2 / 29, "remplissage du mois");
    ok(await card.locator(".cn-trk-wrap").evaluate(e => e.offsetWidth <= 160), "verre en 160 px");
    await shape.selectOption("cercle");
    const color = card.getByRole("combobox", { name: "Couleur du suivi Marcher dehors" });
    await color.selectOption("3");
    eq(await card.locator("ellipse").count(), 29, "pétales");
    eq(await card.locator("ellipse.is-checked").count(), 2, "pétales cochés");
    const enlarge = card.getByRole("checkbox", { name: "Cases agrandies" });
    await enlarge.uncheck();
    const orb = card.locator("svg");
    ok(await orb.evaluate(e => e.getBoundingClientRect().width <= 160), "cercle en 160 px");
    await day(29).tap();
    eq(await day(29).getAttribute("aria-pressed"), "true", "pétale interactif");
    await enlarge.check();
    eq(await day(29).evaluate(e => e.offsetHeight), 44, "case tactile");
    ok(await enlarge.evaluate(e => e === document.activeElement), "le contrôle d’agrandissement garde le focus");
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light","dark"]) {
      await q.emulateMedia({colorScheme});
      eq(await q.evaluate(async () => (await window.axe.run(document.querySelector(".cn-trackers"), {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], "accessibilité du suivi " + colorScheme);
    }
    await q.evaluate(() => window.__carnet.store.flush());
    await mobile.setOffline(true);
    await q.reload();
    await day(29).waitFor();
    eq(await card.getAttribute("data-shape"), "cercle", "forme après réouverture");
    eq(await card.getAttribute("data-color"), "3", "couleur après réouverture");
    eq(await day(29).getAttribute("aria-pressed"), "true", "coche après réouverture");
    eq(await card.locator(".cn-trk-count").textContent(), "3/29", "compteur partagé");
  } finally { await mobile.close(); }
});

await step("modèles de collections : amorces, compteur, note longue et reprise hors ligne", async () => {
  const mobile = await b.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const q = await mobile.newPage();
    await q.goto(url + "?vue=collections");
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    const index = q.locator(".cn-colidx");
    const page = q.locator(".cn-colpage");
    const create = async (model, name) => {
      await index.getByText("Nouvelle collection", { exact: true }).click();
      const select = index.getByLabel("Modèle", { exact: true });
      eq(await select.locator("option").count(), 9, "neuf modèles");
      await select.selectOption(model);
      if (name) await index.getByLabel("Nom (facultatif)").fill(name);
      await index.getByRole("button", { name: "Créer la collection" }).click();
    };
    await create("voyage", "Bretagne");
    const ghosts = page.locator(".cn-ghost");
    const inCollection = () => q.evaluate(() => {
      const {core, ctx} = window.__carnet;
      return core.collectionView(ctx.col).lines.length;
    });
    eq(await ghosts.count(), 3, "avant, pendant et après");
    eq(await inCollection(), 0, "les amorces ne sont pas des entrées");
    await page.locator(".cn-collection-cover svg").waitFor();
    await ghosts.first().press("Enter");
    await page.getByRole("button", { name: /Modifier.*Avant le départ/ }).waitFor();
    await ghosts.last().getByRole("button", { name: "Écarter" }).click();
    eq(await ghosts.count(), 1, "une amorce restante");
    eq(await inCollection(), 1, "seule l’amorce gardée devient une note");
    const field = page.locator("#in-col");
    for (const task of [". Réserver le train", ". Choisir une promenade"]) {
      await field.fill(task);
      await field.press("Enter");
    }
    await page.locator(".cn-row", {hasText: "Réserver le train"}).locator("[data-act=cycle]").tap();
    eq(await page.locator(".cn-col-progress").textContent(), "1 sur 2 tâches terminées", "compteur de tâches");
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    await index.getByText("Nouvelle collection", { exact: true }).click();
    for (const colorScheme of ["light","dark"]) {
      await q.emulateMedia({colorScheme});
      eq(await q.evaluate(async () => (await window.axe.run({include:[".cn-col-create",".cn-colpage"]},
        {runOnly:["wcag2a","wcag2aa","best-practice"]})).violations.map(v => v.id)), [], "accessibilité " + colorScheme);
    }
    await index.getByText("Nouvelle collection", { exact: true }).click();
    await create("vidage");
    const note = page.getByRole("textbox", { name: "Ta note" });
    eq(await note.evaluate(e => document.activeElement === e), true, "focus sur la note longue");
    eq(await inCollection(), 0, "la page commence vide");
    await note.fill("Une pensée\nPuis une autre");
    await page.getByRole("button", { name: "Enregistrer la note" }).tap();
    const prose = page.locator(".kind-note .cn-text");
    await prose.waitFor();
    eq(await prose.textContent(), "Une pensée\nPuis une autre", "les retours à la ligne sont conservés");
    ok(await page.locator(".kind-note .cn-bullet").isHidden(), "page sans puces");
    ok(await note.isHidden(), "une seule note");
    await prose.press("Enter");
    await page.locator(".cn-edit").fill("Une pensée\nUne autre, revue");
    await q.keyboard.press("Control+Enter");
    eq(await inCollection(), 1, "édition de la même note");
    await q.evaluate(() => window.__carnet.store.flush());
    await mobile.setOffline(true);
    await q.reload();
    await index.getByRole("button", { name: /^Bretagne,/ }).tap();
    eq(await ghosts.count(), 1, "état des amorces après rechargement");
    eq(await page.locator(".cn-col-progress").textContent(), "1 sur 2 tâches terminées", "compteur hors ligne");
    await index.getByRole("button", { name: /^Vider sa tête,/ }).tap();
    eq(await prose.textContent(), "Une pensée\nUne autre, revue", "note longue hors ligne");
    ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "aucun débordement horizontal");
  } finally { await mobile.close(); }
});

await step("fonds et encres : aperçu, contraste en clair et sombre, reprise hors ligne", async () => {
  const c = await b.newContext({ ...devices["Pixel 7"], colorScheme:"light", reducedMotion:"reduce" });
  try {
    const q = await c.newPage();
    await q.goto(url + "?vue=jour");
    await q.waitForFunction(() => window.__carnet?.presse && navigator.serviceWorker.controller);
    const gpu = await q.evaluate(() => {
      const r = window.__carnet.presse;
      if (!r.engine || !r.relayout) return false;
      const relayout = r.relayout;
      window.paperLayouts = 0;
      r.relayout = () => { window.paperLayouts++; relayout(); };
      return true;
    });
    const appearance = q.locator("#cn-appearance");
    const choose = label => appearance.getByText(label, { exact: true }).click();
    const open = async () => {
      await q.tap("#cn-more-open");
      await q.tap('#cn-more [data-proxy="cn-settings-open"]');
      await appearance.waitFor();
    };
    const read = () => q.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const spread = getComputedStyle(document.querySelector("#spread"));
      const preview = getComputedStyle(document.querySelector(".cn-paper-preview"));
      return { paper:root.getPropertyValue("--paper").trim(), ink:root.getPropertyValue("--ink").trim(),
        pattern:spread.backgroundImage, previewPattern:preview.backgroundImage, previewColor:preview.color };
    });
    await open();
    await choose("Lignes");
    const lines = await read();
    ok(lines.pattern.startsWith("linear-gradient") && lines.previewPattern === lines.pattern, "réglure d’aperçu");
    await choose("Carreaux");
    eq((await read()).pattern.match(/linear-gradient/g).length, 2, "deux axes de carreaux");
    await choose("Blanc");
    eq((await read()).paper, "#fffdf8", "papier blanc");
    await choose("Kraft");
    await choose("Prune");
    const light = await read();
    eq([light.paper,light.ink,light.pattern,light.previewColor], ["#e9d7b9","#50354e","none","rgb(80, 53, 78)"], "papier kraft avec encre prune");
    if (gpu) ok(await q.evaluate(() => window.paperLayouts >= 5), "le moteur GPU relit les couleurs");
    await q.addScriptTag({ content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    for (const colorScheme of ["light","dark"]) {
      await q.emulateMedia({colorScheme});
      eq(await q.evaluate(async () => (await window.axe.run(document.querySelector("#cn-appearance"), {
        runOnly: ["wcag2a", "wcag2aa", "best-practice"],
      })).violations.map(v => v.id)), [], "accessibilité des réglages " + colorScheme);
    }
    const dark = await read();
    eq([dark.paper,dark.ink], ["#1d1c1a","#dcbedb"], "palette en mode sombre");
    await q.evaluate(() => window.__carnet.store.flush());
    await c.setOffline(true);
    await q.reload();
    await q.waitForFunction(() => document.documentElement.dataset.encre === "prune");
    await open();
    eq(await appearance.getByRole("radio", {name:"Prune"}).isChecked(), true, "encre conservée hors ligne");
    eq(await appearance.getByRole("radio", {name:"Kraft"}).isChecked(), true, "fond conservé hors ligne");
    ok(await appearance.evaluate(e => e.scrollWidth <= e.clientWidth), "pas de débordement");
  } finally { await c.close(); }
});

await step("titres dessinés : extrémités fixes, accent lisible et même tracé hors ligne", async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  try {
    const q = await c.newPage();
    await q.goto(url);
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await q.locator("button[data-view=week]").first().click();
    const day = q.locator(".cn-day[data-day] .cn-dname").first();
    const todayMark = q.locator(".cn-day.is-today .cn-dname .cn-title-mark path");
    const mark = day.locator(".cn-title-mark");
    const path = day.locator(".cn-title-mark path");
    eq(await path.count(), 0, "style sobre à l’ouverture");
    const dayName = await day.getAttribute("aria-label");
    await openSettings(q);
    const select = q.getByLabel("Décor des titres");
    const paths = [];
    for (const style of ["banniere", "cadre", "pastille", "souligne", "etiquette"]) {
      await select.selectOption(style);
      eq(await day.getAttribute("aria-label"), dayName, "nom accessible du jour");
      eq(await day.locator("svg[aria-hidden=true]").count(), 1, "un seul décor par titre");
      eq(await day.locator("b svg").count(), Number(style === "pastille"), "pastille autour du numéro");
      eq(await q.locator(".cn-dhead > .cn-label svg").count(), 1, "décor des notes de semaine");
      const { ratio, round } = await mark.evaluate(async (svg, sizeFixed) => {
        const label = svg.closest(".cn-dname");
        if (sizeFixed) {
          const box = svg.getBoundingClientRect();
          return { round: box.width === box.height };
        }
        const scale = [];
        for (const width of [104, 200]) {
          label.style.inlineSize = `${width}px`;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          scale.push(svg.getScreenCTM().a);
        }
        label.style.removeProperty("inline-size");
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return { ratio: scale[1] / scale[0] };
      }, style === "pastille");
      if (style === "pastille") ok(round, "la pastille reste circulaire");
      else ok(Math.abs(ratio - 1) < 0.01, `le motif ${style} s'étire latéralement : ${ratio}`);
      paths.push(await path.getAttribute("d"));
    }
    eq(new Set(paths).size, 5, "cinq silhouettes");
    for (const colorScheme of ["light", "dark"]) {
      await q.emulateMedia({ colorScheme });
      const contrast = await todayMark.evaluate(path => {
        const light = value => {
          const [red, green, blue] = value.match(/[\d.]+/g).slice(0, 3).map(value => {
            const s = Number(value) / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        };
        const ink = light(getComputedStyle(path.closest(".cn-dname").querySelector("b")).color);
        const paper = light(getComputedStyle(path).fill);
        return (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
      });
      ok(contrast >= 4.5, `contraste du numéro sur l'accent ${colorScheme} : ${contrast.toFixed(2)}`);
    }
    await q.emulateMedia({ forcedColors: "active" });
    eq(await mark.evaluate(svg => getComputedStyle(svg).display), "none", "décor retiré en contraste forcé");
    eq(await todayMark.evaluate(path => getComputedStyle(path.closest(".cn-dname")).textDecorationLine), "underline", "jour courant en contraste forcé");
    await q.emulateMedia({ forcedColors: "none" });
    await q.click("#cn-settings-close");
    await day.click();
    eq(await path.getAttribute("d"), paths.at(-1), "tracé conservé en vue Jour");
    await q.evaluate(() => window.__carnet.store.flush());
    await c.setOffline(true);
    await q.reload();
    eq(await path.getAttribute("d"), paths.at(-1), "tracé conservé hors ligne");
    await q.setViewportSize({ width: 375, height: 812 });
    ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "titres contenus sur petit écran");
    await q.setViewportSize({ width: 1280, height: 900 });
    await openSettings(q);
    await select.selectOption("sobre");
    eq(await path.count(), 0, "retrait du décor");
  } finally { await c.close(); }
});

await step("washi : pose souris, doigt et clavier, retrait, annulation et reprise hors ligne", () => testWashi(b, url));

await step("tampons : pose, date, rotation, retrait, annulation et reprise hors ligne", () => testStamps(b, url));

await step("tirages : EXIF, date du fichier, fixation, déplacement et reprise hors ligne", () => testPhotoPrint(b, url));

await step("tranche du carnet : douze onglets, gestes, mouvement réduit et reprise hors ligne", () => testBook(b, url));

await step("Ce jour-là : trois ans, jour bissextile, humeur, météo et reprise hors ligne", () => testMemories(b, url));

await step("bureau dégagé : plein écran, écriture, navigation clavier et sortie tactile", () => testQuietDesk(b, url));

await step("lumière du papier : météo, phase de lune, réglage et reprise hors ligne", () => testDaylight(b, url));

await step("sons du carnet : page, coche, tampon, silence par défaut et reprise hors ligne", () => testSounds(b, url));

await step("écriture et couverture : ouverture quotidienne, saisie, mouvement réduit et police hors ligne", async () => {
  const c = await b.newContext({ viewport: {width:1280,height:900}, reducedMotion:"no-preference" });
  try {
    await c.addInitScript(() => {
      window.openingEffects = [];
      new MutationObserver(records => {
        for (const {addedNodes} of records) for (const node of addedNodes) {
          if (node instanceof HTMLElement && node.matches(".cn-opening-cover,.cn-season-opening")) {
            window.openingEffects.push({type:node.className, count:node.children.length,
              duration:getComputedStyle(node.firstElementChild).animationDuration,
              hidden:node.getAttribute("aria-hidden")});
          }
        }
      }).observe(document, {subtree:true,childList:true});
    });
    const q = await c.newPage();
    const effects = () => q.evaluate(() => window.openingEffects.sort((a,b) => a.type.localeCompare(b.type)));
    const opening = url + "?vue=jour";
    const cover = q.getByRole("button", {name:"Couverture à l’ouverture",exact:true});
    await q.goto(opening);
    await q.waitForFunction(() => window.openingEffects.length === 1);
    eq(await effects(), [
      {type:"cn-season-opening", count:6, duration:"2.4s", hidden:"true"},
    ], "ouverture sur le contenu par défaut");
    await q.locator("form[data-day] input").focus();
    await q.locator(".cn-season-opening").waitFor({state:"detached"});
    await q.locator("form[data-day] input").blur();
    await q.evaluate(() => {
      Object.defineProperty(document, "hidden", {configurable:true, value:true});
      document.dispatchEvent(new Event("visibilitychange"));
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    eq((await effects()).length, 1, "aucun effet au retour au premier plan");
    await openSettings(q);
    eq(await cover.getAttribute("aria-pressed"), "false", "couverture sur activation");
    await cover.click();
    await q.evaluate(() => window.__carnet.store.flush());
    await q.reload();
    await q.waitForFunction(() => window.openingEffects.length === 1);
    eq(await effects(), [
      {type:"cn-opening-cover", count:1, duration:"0.6s", hidden:"true"},
    ], "couverture activée");
    await q.locator(".cn-opening-cover").waitFor({state:"detached"});
    await q.reload();
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await openSettings(q);
    const handwriting = q.getByRole("button", {name:"Titres manuscrits",exact:true});
    eq(await effects(), [], "aucun doublon le même jour");
    await handwriting.click();
    eq(await handwriting.getAttribute("aria-pressed"), "true", "préférence manuscrite");
    await q.evaluate(() => document.fonts.load("500 32px Caveat", "Écrire à Noël"));
    eq(await q.locator("#cn-title").getAttribute("data-gl-text"), null, "titre manuscrit visible dans le DOM");
    ok(await q.locator("#cn-title").evaluate(e => getComputedStyle(e).fontFamily.includes("Caveat")), "police du titre");
    ok(await q.locator(".cn-day[data-day] .cn-dname").first().evaluate(e => getComputedStyle(e).fontFamily.includes("Caveat")), "police du nom du jour");
    ok(await q.locator(".cn-log .cn-text").first().evaluate(e => !getComputedStyle(e).fontFamily.includes("Caveat")), "police des entrées");
    await cover.click();
    await q.evaluate(async () => {
      await window.__carnet.store.flush();
      for (const key of ["couverture","saison"]) localStorage.removeItem(`carnet.ouverture.${key}`);
    });
    await c.setOffline(true);
    await q.reload();
    await q.waitForFunction(() => window.openingEffects.length === 1);
    eq((await effects()).map(e => e.type), ["cn-season-opening"], "couverture désactivée");
    ok(await q.evaluate(async () => (await document.fonts.load("500 32px Caveat", "Écrire à Noël")).length > 0), "police disponible hors ligne");
    await q.emulateMedia({reducedMotion:"reduce"});
    await q.evaluate(async () => {
      const {core,store} = window.__carnet;
      core.setPref("couverture","oui");
      store.commit();
      await store.flush();
      for (const key of ["couverture","saison"]) localStorage.removeItem(`carnet.ouverture.${key}`);
    });
    await q.reload();
    await q.waitForFunction(() => window.__carnet?.core && window.__carnet?.presse);
    eq(await effects(), [], "mouvement réduit");
  } finally { await c.close(); }
});

await step("manuel : composants, erreurs, contraste renforcé et texte à 200 %", async () => {
  const c = await b.newContext({ ...devices["Pixel 7"], colorScheme:"light", reducedMotion:"reduce" });
  try {
    const q = await c.newPage();
    await q.goto(url);
    await q.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await q.tap("#cn-more-open");
    await q.tap('#cn-more [data-proxy="cn-settings-open"]');
    await q.getByText("Accessibilité", {exact:true}).click();
    await q.getByRole("link", {name:"Lire la déclaration et signaler un problème"}).click();
    await q.getByRole("heading", {name:"Déclaration d’accessibilité"}).waitFor();
    const article = q.locator(".manual-component");
    await article.first().waitFor();
    eq(await article.count(), 18, "familles de composants");
    const errors = q.locator("#erreurs");
    await errors.getByRole("button", {name:"Enregistrer le nom"}).click();
    const summary = errors.getByRole("region", {name:"Résumé d’erreurs"});
    ok(await summary.evaluate(e => document.activeElement === e), "focus sur le résumé");
    await summary.getByRole("link").click();
    ok(await errors.getByRole("textbox").evaluate(e => document.activeElement === e), "le résumé mène au champ");
    await errors.getByRole("textbox").fill("Livres");
    await errors.getByRole("button").click();
    ok(await summary.isHidden(), "erreur corrigée");
    const panel = q.locator("#panneau");
    const open = panel.getByRole("button", {name:"Ouvrir les réglages"});
    await open.click();
    await panel.getByRole("dialog").waitFor();
    await q.keyboard.press("Escape");
    ok(await open.evaluate(e => document.activeElement === e), "le dialogue rend le focus");
    await q.getByRole("tab", {name:"Notes"}).press("ArrowRight");
    ok(await q.getByRole("tabpanel", {name:"Tâches"}).isVisible(), "navigation entre les onglets");
    const axe = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
    await q.addScriptTag({content:axe});
    for (const mode of ["Clair","Sombre"]) {
      await q.getByText(mode,{exact:true}).click();
      eq(await q.evaluate(async () => (await window.axe.run(document, {
        runOnly:["wcag2a","wcag2aa","wcag21aa","wcag22aa","best-practice"],
      })).violations.map(v => ({id:v.id,nodes:v.nodes.map(n=>n.target)}))), [], "accessibilité " + mode);
    }
    await q.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "lisible à 200 % sans défilement horizontal");
    await q.emulateMedia({forcedColors:"active"});
    ok(await q.evaluate(() => matchMedia("(forced-colors: active)").matches), "contraste système");
    await q.getByRole("tab", {name:"Tâches"}).press("Home");
    ok(await q.getByRole("tabpanel", {name:"Notes"}).isVisible(), "onglets en contraste renforcé");
    await c.setOffline(true);
    await q.reload();
    await article.first().waitFor();
    eq(await article.count(), 18, "manuel disponible hors ligne");
  } finally { await c.close(); }
});

await step("blocs : clavier, imbrication, deux onglets, annuler, collage riche et reprise", () => testBlocks(b, url));
await step("surlignage : clavier, contraste, deux onglets et reprise hors ligne", () => testLineHighlight(b, url));
await step("calendrier du mois : grille, clavier, glisser, reprise hors ligne et téléphone", () => testMonthGrid(b, url));
await step("année en couleur : thèmes, légende, clavier, mouvement réduit et reprise hors ligne", () => testYearPixels(b, url));
await step("cocher une tâche : tracé, interruption, clavier, hors ligne et mouvement réduit", () => testTaskInk(b, url));
await step("migration : flèche de départ, glisser, blocs, clavier et reprise hors ligne", () => testDeparture(b, url));
await step("autocollants : soulèvement, coin relevé, retrait, annulation et hors ligne", () => testStickerMotion(b, url));
await step("suivis et humeur : feutre, semaine complète, mouvement réduit et hors ligne", () => testTrackerMotion(b, url));
await step("ouverture : arrivée des blocs, relais graphique, saisie et mouvement réduit", () => testFirstSpread(b, url));
await step("feuilletage : tour, double clic, fondu, balayage et mouvement réduit", () => testPageTurn(b, url));
await step("agenda chargé : ouvrir le compteur, déplier la journée, garder et écarter hors ligne", () => testDenseAgenda(b, url));
await step("répétitions : régler, retrouver au crayon, garder, écarter, arrêter, Réglages", () => testRepeats(b, url));
await step("pages, liens, historique, recherche et modèles hors ligne", () => testPages(b, url));
await step("recherche hors ligne : feuilleter, filtrer et ouvrir une ancienne entrée", () => testSearchPages(b, url));
await step("budget de la palette sur 10 000 entrées", () => benchPalette(b, url));
await step("bases : cellules, sept vues, glisser, grille virtuelle, GPU et bloc hors ligne", () => testDatabases(b,url));
await b.close();
console.log(failed ? `\n${failed} échec(s)` : "\nTout passe.");
process.exit(failed ? 1 : 0);
