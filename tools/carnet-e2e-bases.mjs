import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function testDatabases(browser, url) {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1360, height: 900 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const dialog = p.getByRole("dialog"),
    save = () => dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
  const host = p.locator(".cn-db-page .db-host");
  const field = async (name, type, choices) => {
    await host.getByRole("button", { name: "Ajouter une propriété" }).click();
    await dialog.getByLabel("Nom", { exact: true }).fill(name);
    await dialog.getByLabel("Type", { exact: true }).selectOption(type);
    if (choices) await dialog.getByLabel("Choix (un par ligne)").fill(choices);
    await save();
  };
  const makeView = async (name, layout) => {
    await host.getByRole("button", { name: "Nouvelle vue", exact: true }).click();
    await dialog.getByLabel("Nom", { exact: true }).fill(name);
    await dialog.getByLabel("Présentation", { exact: true }).selectOption(layout);
    await save();
  };
  try {
    await p.goto(url + "?vue=collections");
    await p.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await p.locator(".cn-col-create summary").click();
    await p.locator("#in-newcol").fill("Bibliothèque P10");
    await p.locator("#in-newcol").press("Enter");
    await p.locator("#in-col").fill("- Atlas");
    await p.locator("#in-col").press("Enter");
    await p.getByRole("button", { name: "Ouvrir en base de données" }).click();
    await host.getByRole("gridcell", { name: "Atlas", exact: true }).waitFor();
    await field("Rayon", "choice", "À lire\nLu");
    await field("Lecture", "date");
    await field("Prix", "number");
    const cell = host.getByRole("gridcell", { name: "Atlas", exact: true });
    await cell.focus();
    await cell.press("ArrowRight");
    await p.keyboard.press("Enter");
    await dialog.getByLabel("Rayon", { exact: true }).selectOption("À lire");
    await save();
    await host.getByRole("gridcell", { name: "À lire", exact: true }).waitFor();
    await host.getByRole("button", { name: "Largeur de la colonne Titre" }).press("ArrowRight");
    assert.ok(
      await p.evaluate(() =>
        Object.keys(window.__carnet.core.dbSpec(window.__carnet.ctx.col).views[0].widths).includes("title"),
      ),
    );
    const base = await p.evaluate(() => window.__carnet.ctx.col);
    const date = await p.evaluate(() => window.__carnet.ctx.cur);
    const price = await p.evaluate(
      () => window.__carnet.core.dbSpec(window.__carnet.ctx.col).fields.find((f) => f.name === "Prix").id,
    );
    await host.locator('[data-field="' + price + '"]').click();
    await dialog.getByLabel("Prix").fill("27");
    await save();
    await host.getByRole("gridcell", { name: "27", exact: true }).waitFor();
    await makeView("Par rayon", "board");
    const book = host.getByRole("button", { name: "Atlas", exact: true });
    await book.focus();
    await book.press("Space");
    await book.press("ArrowRight");
    await book.press("Space");
    await host.locator('[data-lane="Lu"]').getByRole("button", { name: "Atlas" }).waitFor();
    await makeView("Mois de lecture", "month");
    const calendar = host.locator(".db-calendar"),
      from = calendar.locator('[data-lane=""] .db-card');
    const destination = calendar.locator('[data-lane="' + date.slice(0, 7) + '-02"]');
    // La petite poignée est la carte elle-même, aussi déplaçable avec le clavier.
    await from.focus();
    await from.press("Space");
    await from.press("ArrowLeft");
    await from.press("Space");
    const current = calendar.getByRole("button", { name: "Atlas" });
    assert.notEqual(await current.evaluate((n) => n.closest("[data-lane]").dataset.lane), "");
    const box = await destination.boundingBox(),
      source = await current.boundingBox();
    if (box && source) {
      await p.mouse.move(source.x + 3, source.y + 3);
      await p.mouse.down();
      await p.mouse.move(box.x + 5, box.y + 10, { steps: 18 });
      await p.mouse.up();
    }
    await destination.getByRole("button", { name: "Atlas" }).waitFor();
    await makeView("Cette semaine", "week");
    assert.equal(await host.locator(".db-calendar [data-lane]").count(), 8);
    await makeView("Durées", "timeline");
    await host.locator(".db-span").waitFor();
    await makeView("Lectures", "list");
    await host.locator(".db-list .db-card").waitFor();
    await makeView("Couvertures", "gallery");
    await host.locator(".db-gallery .db-card").click();
    await dialog.getByRole("button", { name: "Couverture de la carte" }).click();
    await dialog.getByLabel("Autocollant").selectOption({ index: 1 });
    await save();
    await host.locator(".db-sticker svg").waitFor();
    await host.locator(".db-gallery .db-card").click();
    await dialog.getByRole("button", { name: "Couverture de la carte" }).click();
    await dialog.getByLabel("Photo").setInputFiles({
      name: "couverture.png",
      mimeType: "image/png",
      buffer: readFileSync(new URL("../public/carnet/icon-192.png", import.meta.url)),
    });
    await save();
    await p.waitForFunction(() => document.querySelector(".db-gallery img")?.naturalWidth === 192);
    const view = await host.getByLabel("Vue", { exact: true }).inputValue();
    await p.evaluate(
      async ({ base, view }) => {
        const { core, store } = window.__carnet;
        const place = { scope: "collection:" + base, day: null };
        for (let i = 0; i < 240; i++) core.add(place, { kind: "note", text: "Livre " + i });
        const block = core.add({ scope: "day", day: "2032-04-15" }, { kind: "note", text: "Lectures" });
        core.setBlockType(block, "databaseView");
        core.setBlockOption(block, "page", base);
        core.setBlockOption(block, "view", view);
        store.commit();
        await store.flush();
      },
      { base, view },
    );
    await host.getByLabel("Vue", { exact: true }).selectOption({ label: "Tableau" });
    await host.getByRole("grid").waitFor();
    assert.ok((await host.getByRole("gridcell").count()) < 200);
    await host.getByRole("gridcell").first().focus();
    await p.keyboard.press("Control+End");
    await p.waitForFunction(() => document.activeElement?.dataset.r === "240");
    await p.evaluate(() => {
      window.__carnet.presse?.relayout?.();
    });
    await p.waitForFunction(() => window.__carnet.presse?.engine?.stats().databaseQuads > 0);
    await p.addScriptTag({
      content: readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8"),
    });
    const axe = await p.evaluate(async () =>
      (await window.axe.run(".db-host", { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => [
        v.id,
        v.nodes[0]?.target,
      ]),
    );
    assert.deepEqual(axe, []);
    await ctx.setOffline(true);
    await p.goto(url + "?page=day:2032-04-15");
    await p.locator(".db-embed .db-gallery").waitFor();
    const embedded = p.locator(".db-embed .db-gallery");
    if (!(await embedded.locator("img").count())) {
      // Les livres sans rayon précèdent Atlas dans cette vue groupée virtualisée.
      await embedded.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
    }
    await p.waitForFunction(() => document.querySelector(".db-embed .db-gallery img")?.naturalWidth === 192);
    await p.locator(".db-embed").getByRole("button", { name: "Choisir une base et une vue" }).click();
    await dialog.getByLabel("Vue", { exact: true }).selectOption({ label: "Tableau" });
    await save();
    await p.locator(".db-embed [role=grid]").waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(url + "?page=" + base);
    await host.getByRole("grid").waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
  } catch (error) {
    const state = await p
      .evaluate(() => {
        const api = window.__carnet;
        return {
          layout: document.querySelector(".db-gallery") !== null,
          dialog: document.querySelector("dialog")?.ariaLabel,
          toast: document.querySelector(".cn-toast")?.textContent,
          cover:
            api?.ctx.col && api.core.dbSpec(api.ctx.col)
              ? api.core.dbQuery(api.ctx.col, {}, "2024-02", 0, 1).rows[0]?.values.$icon
              : null,
          url: location.search,
          photos: [...document.querySelectorAll(".db-gallery img")].map((el) => el.naturalWidth),
          size: document.querySelector(".db-sticker svg")?.getBoundingClientRect().toJSON(),
        };
      })
      .catch(() => null);
    throw new Error(JSON.stringify({ state, errors }) + " " + error.message);
  } finally {
    await ctx.close();
  }
}
