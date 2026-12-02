/**
 * Carnet — répétitions, de bout en bout : régler une ligne, la retrouver au crayon une semaine plus
 * tard après rechargement, la garder, l'écarter, arrêter la répétition, puis la gérer dans les Réglages.
 */
import { readFileSync } from "node:fs";

export async function testRepeats(browser, url) {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 412, height: 915 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const check = (v, why) => {
    if (!v) throw new Error(why);
  };
  // Des mardis à venir : une occurrence passée ne se propose pas.
  const open = async (day) => {
    await p.evaluate(() => window.__carnet?.store.flush());
    await p.goto(url + "?vue=jour&date=" + day);
    await p.waitForFunction(() => window.__carnet?.core);
    await p.waitForSelector(".cn-form input");
  };
  const rules = () => p.evaluate(() => window.__carnet.core.repeats());
  const ghost = p.locator(".cn-ghost", { hasText: "Sortir les poubelles" });
  const setRhythm = async (text, every) => {
    const row = p.locator(".cn-row:not(.cn-ghost)", { has: p.locator(".cn-text", { hasText: text }) }).first();
    await row.locator(".cn-handle").click();
    const select = row.locator("select[data-repeat]");
    await select.waitFor();
    await select.selectOption(every);
    return row;
  };
  try {
    await open("2034-03-14");
    const quick = p.locator(".cn-form input").first();
    await quick.fill(". Sortir les poubelles");
    await quick.press("Enter");
    const row = await setRhythm("Sortir les poubelles", "week");
    await p.waitForFunction(() => window.__carnet.core.repeats().length === 1);
    check((await p.locator("#cn-toast").textContent()).includes("Chaque mardi"), "le rythme est annoncé");
    check((await ghost.count()) === 0, "le jour d'origine ne se propose pas lui-même");
    // Le menu rouvert montre le rythme posé.
    await row.locator(".cn-handle").click();
    check((await row.locator("select[data-repeat]").inputValue()) === "week", "rythme relu dans le menu");
    await p.keyboard.press("Escape");

    // Une semaine plus tard, après rechargement : la ligne revient au crayon, avec son rythme.
    await open("2034-03-21");
    await ghost.waitFor();
    check((await ghost.locator(".cn-src").textContent()) === "chaque mardi", "rythme en marge");
    check((await p.locator(".cn-ghost .cn-gbtn").first().evaluate((b) => b.getBoundingClientRect().height)) >= 22, "boutons visibles");
    await ghost.locator(".cn-keep").click();
    await p.waitForFunction(() => window.__carnet.core.all().some((e) => !e.deletedAt && e.place.day === "2034-03-21" && e.text === "Sortir les poubelles"));
    check((await ghost.count()) === 0, "gardée : la suggestion ne revient pas");

    // Un mercredi n'a rien ; le mardi suivant, écarter puis arrêter depuis le message.
    await open("2034-03-22");
    check((await ghost.count()) === 0, "rien hors du rythme");
    await open("2034-03-28");
    await ghost.locator(".cn-drop").click();
    await p.waitForFunction(() => !document.querySelector(".cn-ghost .cn-text")?.textContent?.includes("Sortir les poubelles"));
    check((await rules()).length === 1, "écarter ne retire pas la règle");
    await p.locator("#cn-toast button", { hasText: "Ne plus répéter" }).click();
    await p.waitForFunction(() => window.__carnet.core.repeats().length === 0);
    await open("2034-04-04");
    check((await ghost.count()) === 0, "répétition arrêtée");

    // Réglages : la liste dit le rythme, « Retirer » l'enlève. Une ligne du 31 revient en fin de mois.
    await open("2034-01-31");
    await quick.fill("o 09:00 Payer le loyer");
    await quick.press("Enter");
    await setRhythm("Payer le loyer", "month");
    await p.waitForFunction(() => window.__carnet.core.repeats().length === 1);
    await open("2034-02-28");
    const rent = p.locator(".cn-ghost", { hasText: "Payer le loyer" });
    await rent.waitFor();
    check((await rent.locator(".cn-time").textContent()) === "09:00", "l'heure suit la répétition");
    await p.evaluate(() => document.querySelector("#cn-settings-open, [data-proxy='cn-settings-open']")?.click());
    if (await p.locator("#cn-settings").isHidden()) {
      await p.click("#cn-more-open");
      await p.click("[data-proxy='cn-settings-open']");
    }
    await p.waitForSelector("#cn-settings:not([hidden])");
    await p.locator("#cn-repeats summary").click();
    const item = p.locator("#cn-repeat-list li", { hasText: "Payer le loyer" });
    await item.waitFor();
    check((await item.locator(".cn-repeat-rhythm").textContent()) === "Le 31 de chaque mois", "rythme dans les Réglages");
    const axe = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
    await p.addScriptTag({ content: axe });
    const violations = await p.evaluate(async () =>
      (await window.axe.run(document.querySelector("#cn-settings"), { runOnly: ["wcag2a", "wcag2aa", "best-practice"] })).violations.map((x) => `${x.id} (${x.nodes[0].target.join(" ")})`),
    );
    check(violations.length === 0, "accessibilité des Réglages : " + violations.join(", "));
    await item.getByRole("button", { name: "Retirer la répétition : Payer le loyer" }).click();
    await p.waitForFunction(() => window.__carnet.core.repeats().length === 0);
    await p.locator("#cn-repeat-list .cn-set-note").waitFor();
    check((await rent.count()) === 0, "retirée : plus de suggestion");
    check(errors.length === 0, "erreurs de page : " + errors.join(" | "));
  } finally {
    await ctx.close();
  }
}
