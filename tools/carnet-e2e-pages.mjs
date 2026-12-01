import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function testPages(browser, url) {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 850 } });
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const date = "2034-03-21";
  const openPalette = () => p.keyboard.press("Control+k");
  const search = p.locator(".cn-search-input");
  const details = p.locator(".cn-page-details");
  async function namePage(name) {
    await p.locator("#in-newcol").fill(name);
    await p.locator("#in-newcol").press("Enter");
    await p.waitForFunction((name) => document.querySelector("#in-colname")?.value === name, name);
    return new URL(p.url()).searchParams.get("page");
  }
  try {
    await p.goto(url + "?page=day:" + date);
    await p.waitForFunction(() => window.__carnet && navigator.serviceWorker.controller);
    await openPalette();
    await search.fill("Nouvelle collection");
    await search.press("Enter");
    const parent = await namePage("Excursions");
    await details.locator("summary").click();
    await details.getByLabel("Icône").fill("🌲");
    await details.getByLabel("Intention").fill("Sortir le dimanche");
    await details.getByLabel("Couverture").selectOption("7");
    await details.getByRole("button", { name: "Enregistrer" }).click();
    assert.equal(await p.locator(".cn-collection-cover").getAttribute("data-motif"), "ocean");
    assert.match(await p.locator(".cn-page-intent").textContent(), /Sortir le dimanche/);
    await details.getByRole("button", { name: "Nouvelle sous-page" }).click();
    const child = await namePage("Sentiers");
    await p.click("#cn-pages-toggle");
    const root = p.locator(`[role=treeitem][data-page="${parent}"]`);
    const leaf = p.locator(`[role=treeitem][data-page="${child}"]`);
    assert.equal(await leaf.getAttribute("aria-level"), "2");
    await root.press("ArrowLeft");
    assert.equal(await leaf.count(), 0);
    await root.press("ArrowRight");
    await root.press("ArrowRight");
    assert.equal(await leaf.evaluate((n) => n === document.activeElement), true);
    // Le tiers supérieur range avant la cible ; son centre crée une sous-page.
    await leaf.dragTo(root, { targetPosition: { x: 30, y: 3 } });
    await p.waitForFunction(
      (id) => document.querySelector(`[role=treeitem][data-page="${id}"]`).ariaLevel === "1",
      child,
    );
    await leaf.dragTo(root);
    await p.waitForFunction(
      (id) => document.querySelector(`[role=treeitem][data-page="${id}"]`).ariaLevel === "2",
      child,
    );
    await p.click("#cn-pages-close");
    const input = p.locator("#in-col");
    await input.fill("- Étape de crête [[" + date + "]]");
    await input.press("Enter");
    const link = p.locator(`a[data-block-day="${date}"]`);
    await link.click();
    assert.equal(new URL(p.url()).searchParams.get("page"), "day:" + date);
    await p.locator(".cn-backlinks button").filter({ hasText: "Étape de crête" }).click();
    assert.equal(new URL(p.url()).searchParams.get("page"), child);
    await p.keyboard.press("Alt+ArrowLeft");
    await p.waitForURL((u) => u.searchParams.get("page") === "day:" + date);
    await p.click("#cn-forward");
    await p.waitForURL((u) => u.searchParams.get("page") === child);
    await openPalette();
    await search.fill('"etape de crete"');
    assert.equal(await p.locator(".cn-hit mark").textContent(), "Étape de crête");
    await p.locator(".cn-search-filters summary").click();
    await p.locator(".cn-search-filters").getByLabel("Page", { exact: true }).selectOption(parent);
    assert.equal(await p.locator(".cn-hit").count(), 0);
    await p.locator(".cn-search-filters").getByLabel("Page", { exact: true }).selectOption(child);
    await search.press("Enter");
    await openPalette();
    assert.match(await p.locator(".cn-hit").first().textContent(), /Étape de crête/);
    await search.press("Escape");
    await openPalette();
    await search.fill("29/02/2024");
    await search.press("Enter");
    await p.waitForURL(u => u.searchParams.get("page") === "day:2024-02-29");
    await openPalette();
    await search.fill("mardi prochain");
    await search.press("Enter");
    assert.match(new URL(p.url()).searchParams.get("page"), /^day:/);
    // La complétion dans l'éditeur crée un lien même si la saisie s'arrête avant les deux crochets finaux.
    const field = p.locator(".cn-form[data-day] input");
    await field.fill("- Voir le parcours");
    await field.press("Enter");
    const row = p.locator(".cn-row").filter({ hasText: "Voir le parcours" });
    await row.locator(".cn-text").click();
    await p.locator(".cn-edit").press("End");
    await p.keyboard.insertText(" [[Senti");
    await p.locator(".cn-slash").getByRole("option", { name: "Sentiers" }).click();
    await p.locator(".cn-edit").press("Escape");
    await p.locator(`a[data-block-page="${child}"]`).click();
    await p.locator(".cn-backlinks button").filter({ hasText: "Voir le parcours" }).waitFor();
    await p.locator(".cn-views [data-view=week]").click();
    await p.click("#cn-page-menu summary");
    await p.click("#cn-next-week");
    const week = new URL(p.url()).searchParams.get("page");
    assert.match(week, /^week:/);
    await p.click("#cn-page-menu summary");
    await p.click("#cn-apply-period");
    assert.equal(await p.locator(".cn-row").filter({ hasText: "Ma priorité de la semaine" }).count(), 1);
    for (const [view, name] of [
      ["month", "Mon objectif du mois"],
      ["day", "Ma priorité du jour"],
    ]) {
      await p.locator(`.cn-views [data-view=${view}]`).click();
      await p.click("#cn-page-menu summary");
      await p.click("#cn-apply-period");
      assert.equal(await p.locator(".cn-row").filter({ hasText: name }).count(), 1);
    }
    await p.evaluate(() => window.__carnet.store.flush());
    await context.setOffline(true);
    await p.goto(url + "?page=" + child);
    await p.waitForFunction(() => document.querySelector("#in-colname")?.value === "Sentiers");
    await p.setViewportSize({ width: 390, height: 820 });
    await p.click("#cn-more-open");
    await p.click('#cn-more [data-proxy="cn-pages-toggle"]');
    await leaf.waitFor();
    await root.click();
    assert.equal(new URL(p.url()).searchParams.get("page"), parent);
    assert.ok(await p.locator("#cn-pages").isHidden());
    await openPalette();
    await p.addScriptTag({
      content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8"),
    });
    const violations = await p.evaluate(async () =>
      (await window.axe.run(".cn-searchpanel", { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id),
    );
    assert.deepEqual(violations, []);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

export async function testSearchPages(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 820 }, reducedMotion: "reduce" });
  try {
    const p = await context.newPage();
    await p.goto(url);
    await p.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    const oldest = await p.evaluate(async () => {
      const { core, store } = window.__carnet;
      core.createCollection("Observatoire");
      for (let i = 0; i < 100; i++) {
        const task = core.add({ scope: "day", day: "2034-03-21" },
          { kind: i < 50 ? "task" : "note", priority: i < 3, text: "Observatoire " + i });
        if (i === 0) core.setState(task, "done");
        if (i === 1) core.setState(task, "cancelled");
      }
      const text = "Introduction " + "🌿".repeat(90) + " Observatoire de Lyon, étude de l’éclipse. " + "x".repeat(160);
      const id = core.add({ scope: "day", day: "2008-05-04" }, { kind: "note", text });
      store.commit();
      await store.flush();
      return id;
    });
    await context.setOffline(true);
    await p.keyboard.press("Control+k");
    const q = p.locator(".cn-search-input");
    const hits = p.locator(".cn-hit");
    const keys = () => hits.evaluateAll(nodes => nodes.map(n => n.dataset.result));
    const next = p.getByRole("button", { name: "Résultats suivants" });
    const prev = p.getByRole("button", { name: "Résultats précédents" });
    const status = p.locator(".cn-searchpanel [aria-live]");
    await q.fill("taches ouvertes");
    await q.press("Enter");
    const state = p.getByLabel("État de la tâche", { exact: true });
    assert.equal(await state.inputValue(), "open");
    await q.fill("observatoire");
    assert.equal(await hits.count(), 48);
    const priority = p.getByRole("checkbox", { name: "Priorités uniquement" });
    await priority.check();
    assert.deepEqual(await hits.locator(".cn-hit-text").allTextContents(), ["Observatoire 2"]);
    await state.selectOption("done");
    assert.deepEqual(await hits.locator(".cn-hit-text").allTextContents(), ["Observatoire 0"]);
    await p.getByLabel("Type", { exact: true }).selectOption("note");
    assert.equal(await state.isDisabled(), true);
    assert.equal(await state.inputValue(), "");
    await p.getByRole("button", { name: "Effacer les filtres" }).click();
    assert.equal(await state.isEnabled(), true);
    assert.equal(await priority.isChecked(), false);
    await p.locator(".cn-search-filters summary").click();
    const first = await keys();
    assert.equal(first.length, 50);
    await hits.last().press("ArrowDown");
    assert.equal(await next.evaluate(n => n === document.activeElement), true);
    await p.keyboard.press("Enter");
    const second = await keys();
    assert.equal(second.length, 50);
    assert.equal(await hits.first().evaluate(n => n === document.activeElement), true);
    assert.equal(await status.textContent(), "Résultats 51 à 100");
    await hits.first().press("PageUp");
    assert.deepEqual(await keys(), first);
    assert.equal(await prev.isDisabled(), true);
    await q.press("PageDown");
    assert.deepEqual(await keys(), second);
    await next.click();
    assert.equal(await status.textContent(), "Résultats 101 à 102");
    assert.equal(await next.isDisabled(), true);
    assert.equal(new Set([...first, ...second, ...await keys()]).size, 102);
    await p.locator(".cn-search-filters summary").click();
    const kind = p.locator(".cn-search-filters").getByLabel("Type", { exact: true });
    await kind.selectOption("task");
    assert.equal(await status.textContent(), "50 résultats");
    assert.equal(await next.isVisible(), false);
    const filters = p.locator(".cn-search-filters");
    const from = filters.getByLabel("Du", { exact: true });
    const to = filters.getByLabel("Au", { exact: true });
    await from.fill("2034-03-21");
    await to.fill("2034-03-20");
    assert.equal(await hits.count(), 0);
    assert.equal(await to.getAttribute("aria-invalid"), "true");
    assert.match(await status.textContent(), /date de fin/);
    await to.fill("2034-03-21");
    assert.equal(await hits.count(), 50);
    assert.equal(await to.getAttribute("aria-invalid"), null);
    await from.fill("2033-01-01");
    await to.fill("2033-12-31");
    assert.match(await status.textContent(), /Aucun résultat avec ces filtres/);
    await filters.getByText("Filtres (3)", { exact: true }).click();
    await p.getByRole("button", { name: "Effacer les filtres" }).click();
    assert.equal(await q.inputValue(), "observatoire");
    assert.equal(await q.evaluate(n => n === document.activeElement), true);
    assert.equal(await status.textContent(), "Résultats 1 à 50");
    await next.click();
    await q.fill("eclipse");
    const excerpt = hits.locator(".cn-hit-text");
    assert.equal(await excerpt.locator("mark").textContent(), "éclipse");
    const preview = await excerpt.textContent();
    assert.match(preview, /^… .*éclipse.* …$/);
    assert.ok(preview.length <= 124 && !preview.includes("Introduction"));
    assert.ok(!/[\uD800-\uDFFF]/u.test(preview), "une coupe a scindé un emoji");
    assert.ok(await excerpt.evaluate(el => el.scrollWidth <= el.clientWidth), "l’extrait déborde sur mobile");
    await q.fill("observatoire lyon");
    assert.equal(await hits.count(), 1);
    await q.fill("observatoire");
    await filters.locator("summary").click();
    await from.fill("2008-05-04");
    await to.fill("2034-03-21");
    await next.click();
    await next.click();
    await hits.filter({ hasText: "Observatoire de Lyon" }).click();
    await p.waitForURL(u => u.searchParams.get("page") === "day:2008-05-04");
    const found = p.locator(`.cn-row.is-found[data-id="${oldest}"]`);
    await found.waitFor();
    assert.match(await found.textContent(), /Introduction .*étude de l’éclipse/);
    await p.keyboard.press("Control+k");
    assert.equal(await q.inputValue(), "observatoire");
    assert.equal(await from.inputValue(), "2008-05-04");
    assert.equal(await to.inputValue(), "2034-03-21");
    assert.equal(await status.textContent(), "Résultats 101 à 101");
    const restored = hits.filter({ hasText: "Observatoire de Lyon" });
    assert.equal(await restored.evaluate(n => n === document.activeElement), true);
    await restored.press("Enter");
    await p.evaluate(id => window.__carnet.core.delete(id), oldest);
    await p.click("#cn-more-open");
    await p.click('#cn-more [data-proxy="cn-search"]');
    assert.equal(await status.textContent(), "Résultats 51 à 100");
    assert.equal(await restored.count(), 0);
    assert.equal(await q.evaluate(n => n === document.activeElement), true);
    await q.press("Escape");
    await p.keyboard.press("Control+k");
    assert.equal(await q.inputValue(), "");
    assert.equal(await from.inputValue(), "");
    await q.fill("dimanche 4 mai 2008");
    const dateResult = hits.first();
    assert.equal(await dateResult.getAttribute("data-result"), "day:2008-05-04");
    await q.fill("sam. 1er janv. 2000");
    await q.press("Enter");
    await p.waitForURL(u => u.searchParams.get("page") === "day:2000-01-01");
  } finally { await context.close(); }
}

export async function benchPalette(browser, url) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  try {
    const p = await context.newPage();
    await p.goto(url + "?page=day:2034-04-01");
    await p.waitForFunction(() => window.__carnet?.core);
    const result = await p.evaluate(() => {
      const core = window.__carnet.core;
      for (let i = 0; i < 10000; i++) core.add({ scope: "day", day: "2034-03-01" }, { text: "Étape du voyage " + i });
      core.search("etape", 1);
      const open = [],
        query = [];
      for (let i = 0; i < 36; i++) {
        const start = performance.now();
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }));
        const input = document.querySelector(".cn-search-input");
        input.getBoundingClientRect();
        const opened = performance.now();
        input.value = "etape";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        const hits = document.querySelectorAll(".cn-hit");
        if (hits.length !== 50) throw new Error("liste incomplète");
        hits[49].getBoundingClientRect();
        const rendered = performance.now();
        if (i >= 6) {
          open.push(opened - start);
          query.push(rendered - opened);
        }
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      }
      const p95 = (a) => +a.sort((a, b) => a - b)[Math.ceil(a.length * 0.95) - 1].toFixed(2);
      return { samples: open.length, openP95Ms: p95(open), queryP95Ms: p95(query) };
    });
    console.log("     palette, 10 000 entrées", JSON.stringify(result));
    assert.ok(Math.max(result.openP95Ms, result.queryP95Ms) < 50, "le p95 de la palette dépasse 50 ms");
  } finally {
    await context.close();
  }
}
