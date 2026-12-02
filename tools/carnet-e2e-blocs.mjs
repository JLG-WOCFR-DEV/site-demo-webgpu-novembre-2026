// Un jour vide dans deux onglets partageant IndexedDB et BroadcastChannel.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function testBlocks(browser, url) {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 900, height: 760 } });
  const day = "2034-03-18";
  const path = url + "?vue=jour&date=" + day;
  const a = await ctx.newPage();
  const errors = [];
  a.on("pageerror", (e) => errors.push(e.message));
  const check = (v, why) => {
    if (!v) throw new Error(why);
  };
  async function capture(page, id) {
    return page.evaluate((id) => window.__carnet.core.get(id), id);
  }
  try {
    await a.goto(path);
    const quick = a.locator(".cn-form input").first();
    await quick.fill("# Mars");
    await quick.press("Enter");
    const heading = a.locator('.cn-row[data-block-type="heading1"]', { hasText: "Mars" }).first();
    await heading.waitFor();
    const parent = await heading.getAttribute("data-id");
    const title = a.locator('li[data-id="' + parent + '"]');
    await quick.fill("- Test 🌿");
    await quick.press("Enter");
    const id = await a
      .locator(".cn-row", { has: a.locator(".cn-text", { hasText: "Test 🌿" }) })
      .first()
      .getAttribute("data-id");
    const row = a.locator('li[data-id="' + id + '"]');
    await row.locator(".cn-handle").click();
    await row.getByRole("button", { name: "Imbriquer sous le bloc précédent" }).click();
    await a.waitForFunction(
      ([id, p]) => document.querySelector('li[data-id="' + id + '"]').dataset.parent === p,
      [id, parent],
    );
    await row.locator(".cn-text").click();
    const field = row.getByRole("textbox");
    await field.press("ControlOrMeta+a");
    await field.press("Control+b");
    check((await capture(a, id)).spans[0].marks.bold === "1", "gras en UTF-16");
    await field.press("ArrowRight");
    await a.keyboard.insertText(" local");
    const b = await ctx.newPage();
    await b.goto(path);
    const other = b.locator('li[data-id="' + id + '"]');
    await other.locator(".cn-text").click();
    await other.getByRole("textbox").press("ControlOrMeta+ArrowLeft");
    await b.keyboard.insertText("Autre ");
    await a.waitForFunction(() => document.querySelector(".cn-edit")?.textContent?.startsWith("Autre "));
    await field.press("Control+z");
    await b.waitForFunction((id) => window.__carnet.core.get(id).text === "Autre Test 🌿", id);
    await field.press("Control+Shift+z");
    await b.waitForFunction((id) => window.__carnet.core.get(id).text === "Autre Test 🌿 local", id);
    await other.getByRole("textbox").press("Escape");
    await field.press("ControlOrMeta+a");
    await a.keyboard.insertText("/cit");
    await field.press("Enter");
    check((await capture(a, id)).block === "quote", "commande de citation");
    await field.evaluate((node) => {
      const data = new DataTransfer();
      data.setData("text/html", "<h2>Une <em>idée</em></h2><p>Deux <strong>choses</strong></p>");
      node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await field.press("Escape");
    const pasted = await capture(a, id);
    check(
      pasted.text === "Une idée" && pasted.block === "heading2" && pasted.spans.some((s) => s.marks.italic),
      "titre collé avec italique",
    );
    await b.waitForFunction(() =>
      window.__carnet.core.all().some((e) => e.text === "Deux choses" && e.spans?.some((s) => s.marks.bold)),
    );
    await row.locator(".cn-text").click();
    await field.press("ControlOrMeta+a");
    const clipboard = await field.evaluate((node) => {
      const data = new DataTransfer();
      node.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
      return [data.getData("text/html"), data.getData("text/markdown")];
    });
    check(clipboard[0].includes("<em>idée</em>") && clipboard[1].includes("*idée*"), "copie HTML et Markdown");
    await field.press("ArrowRight");
    await field.evaluate((node) => {
      node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      node.append("東京");
      node.dispatchEvent(
        new InputEvent("input", { bubbles: true, isComposing: true, data: "東京", inputType: "insertCompositionText" }),
      );
    });
    check((await capture(a, id)).text === "Une idée", "composition provisoire");
    await field.evaluate((node) =>
      node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "東京" })),
    );
    check((await capture(a, id)).text === "Une idée東京", "composition validée");
    await field.press("Escape");
    await title.locator(".cn-handle").click();
    await title.getByLabel("Type de bloc").selectOption("toggle");
    await title.getByRole("button", { name: "Replier le bloc" }).click();
    check(await row.isHidden(), "enfants repliés");
    await title.getByRole("button", { name: "Déplier le bloc" }).click();
    check(await row.isVisible(), "enfants dépliés");

    // La commande de déplacement doit fonctionner quand la ligne est au bord de la liste.
    await row.locator(".cn-handle").click();
    await row.getByRole("button", { name: "Sortir du bloc parent" }).click();
    await a.waitForFunction((id) => document.querySelector('li[data-id="' + id + '"]').dataset.parent === "", id);
    const handle = row.locator(".cn-handle");
    const titleHandle = title.locator(".cn-handle");
    await handle.scrollIntoViewIfNeeded();
    const from = await handle.boundingBox();
    const dest = await title.boundingBox();
    await a.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await a.mouse.down();
    await a.mouse.move(from.x + from.width / 2, dest.y + 1, { steps: 14 });
    await a.mouse.up();
    await a.waitForFunction(
      ([id, parent]) => {
        const list = [...document.querySelectorAll("li.cn-row[data-place]")].map((r) => r.dataset.id);
        return list.indexOf(id) < list.indexOf(parent);
      },
      [id, parent],
    );
    await handle.focus();
    await handle.press("Shift+ArrowDown");
    check((await a.locator(".is-block-selected").count()) === 2, "sélection de deux blocs au clavier");
    await titleHandle.click();
    await title.getByLabel("Type de bloc").selectOption("callout");
    check(
      (await capture(a, id)).block === "callout" && (await capture(a, parent)).block === "callout",
      "type des deux blocs",
    );
    await handle.click({ modifiers: ["Shift"] });
    await titleHandle.click({ modifiers: ["Shift"] });
    check((await a.locator(".is-block-selected").count()) === 0, "désélection au clic");
    const start = await row.locator(".cn-text").boundingBox();
    const end = await title.locator(".cn-text").boundingBox();
    await a.keyboard.down("Shift");
    await a.mouse.move(start.x + 3, start.y + start.height / 2);
    await a.mouse.down();
    await a.mouse.move(end.x + 26, end.y + end.height / 2, { steps: 10 });
    await a.mouse.up();
    await a.keyboard.up("Shift");
    check((await a.locator(".is-block-selected").count()) === 2, "sélection de deux blocs au lasso");

    await quick.fill("Plans de semis");
    await quick.press("Enter");
    const mediaRow = a.locator(".cn-row", { has: a.locator(".cn-text", { hasText: "Plans de semis" }) });
    await mediaRow.locator(".cn-handle").click();
    await mediaRow.getByLabel("Type de bloc").selectOption("image");
    await mediaRow.locator(".cn-handle").click();
    await mediaRow.locator('input[type="file"]').setInputFiles({
      name: "semis.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4AWP8DwQMQMDEAAUAPfgEADYYS7QAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await mediaRow.locator("img[src]").waitFor();
    await a.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    await row.locator(".cn-text").click();
    await field.press("ControlOrMeta+a");
    const issues = await a.evaluate(async () =>
      (
        await window.axe.run(document.querySelector(".cn-block-editor"), {
          runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
        })
      ).violations.map((v) => v.id),
    );
    check(!issues.length, "accessibilité de l’éditeur : " + issues.join(", "));
    await field.press("Escape");
    await a.evaluate(() => window.__carnet.store.flush());
    const label = a.locator("#cn-save-label");
    const announcement = a.locator("#cn-save-announcement");
    const beforeConfirmation = await a.evaluate(day => {
      const { core, store } = window.__carnet;
      const descriptor = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, "oncomplete");
      Object.defineProperty(IDBTransaction.prototype, "oncomplete", {
        ...descriptor,
        set(handler) {
          if (this.mode !== "readwrite" || !this.objectStoreNames.contains("journal"))
            return descriptor.set.call(this, handler);
          Object.defineProperty(IDBTransaction.prototype, "oncomplete", descriptor);
          descriptor.set.call(this, event => {
            window.confirmWrite = () => handler.call(this, event);
          });
        },
      });
      core.add({ scope: "day", day }, { text: "Écriture au ralenti" });
      store.commit();
      return document.querySelector("#cn-save-label").textContent;
    }, day);
    check(beforeConfirmation === "", "l’ancienne confirmation doit disparaître à la première écriture");
    await a.waitForFunction(() => window.confirmWrite && document.querySelector("#cn-save-label").textContent === "Enregistrement…");
    check(await announcement.textContent() === "Enregistrement…", "l’écriture longue doit être annoncée");
    await a.evaluate(() => window.confirmWrite());
    await a.waitForFunction(() => document.querySelector("#cn-save-announcement").textContent === "Enregistré sur cet appareil");
    await a.evaluate(() => {
      const add = IDBObjectStore.prototype.add;
      const send = BroadcastChannel.prototype.postMessage;
      window.noteBroadcasts = 0;
      BroadcastChannel.prototype.postMessage = function (data) {
        if (this.name === "carnet:updates" && Array.isArray(data?.value)) window.noteBroadcasts++;
        return send.call(this, data);
      };
      IDBObjectStore.prototype.add = function (...args) {
        const request = add.apply(this, args);
        if (this.name === "journal") throw new DOMException("Quota simulé", "QuotaExceededError");
        return request;
      };
      window.releaseNotebook = () => { IDBObjectStore.prototype.add = add; };
    });
    await quick.fill("Note visible après confirmation");
    await quick.press("Enter");
    const retry = a.locator("#cn-save").getByRole("button", { name: "Réessayer" });
    await retry.waitFor();
    check(await announcement.textContent() === "Des modifications restent à enregistrer.", "l’échec doit être annoncé");
    const footerIssues = await a.evaluate(async () =>
      (await window.axe.run(document.querySelector("#cn-save"), {
        runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"],
      })).violations.map(v => v.id),
    );
    check(!footerIssues.length, "accessibilité du pied de page : " + footerIssues.join(", "));
    const pending = page => page.locator(".cn-text", { hasText: "Note visible après confirmation" });
    check(await pending(a).isVisible(), "la saisie reste dans l’onglet d’origine");
    check(await a.evaluate(() => window.noteBroadcasts === 0), "une écriture refusée a été diffusée");
    check(await pending(b).count() === 0, "la note en attente est apparue dans l’autre onglet");
    await retry.press("Enter");
    await a.waitForFunction(() => !document.querySelector("#cn-save-retry").hasAttribute("aria-disabled"));
    check(await retry.evaluate(button => button === document.activeElement), "un nouvel échec conserve le focus");
    check(await label.textContent() === "Des modifications restent à enregistrer.", "l’échec est à nouveau visible");
    const exportCopy = a.getByRole("button", { name: "Exporter une copie", exact: true });
    const [backup] = await Promise.all([a.waitForEvent("download"), exportCopy.click()]);
    check((await readFile(await backup.path())).includes(Buffer.from("Note visible après confirmation")), "la copie inclut la note encore en attente");
    check(await retry.isVisible(), "l’export garde l’action de reprise");
    await a.evaluate(() => window.releaseNotebook());
    await retry.press("Enter");
    await pending(b).waitFor();
    check(await pending(b).count() === 1, "la reprise a dupliqué la note");
    check(await label.evaluate(node => node === document.activeElement), "la confirmation reçoit le focus après la reprise");
    const missed = "Note confirmée sans notification";
    const photo = page => page.locator(`[data-block="day:${day}"] .cn-photo img[src]`);
    await a.evaluate(async ({ missed, day }) => {
      const { core, store, decor } = window.__carnet;
      const send = BroadcastChannel.prototype.postMessage;
      BroadcastChannel.prototype.postMessage = function (data) {
        if (!["carnet:updates", "carnet:pages"].includes(this.name)) send.call(this, data);
      };
      try {
        core.add({ scope: "day", day }, { text: missed });
        store.commit();
        await store.flush();
        await store.compact();
        const sha = core.all().find(entry => entry.text === "Plans de semis").options.image;
        await decor.pastePhoto(`day:${day}`, sha, { ratio: 1, approx: false, day });
        await store.flushPages();
      } finally { BroadcastChannel.prototype.postMessage = send; }
    }, { missed, day });
    check(await b.locator(".cn-text", { hasText: missed }).count() === 0, "la notification aurait dû être perdue");
    check(await photo(b).count() === 0, "le tirage aurait dû rester invisible");
    await b.bringToFront();
    await b.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await b.locator(".cn-text", { hasText: missed }).waitFor();
    await photo(b).waitFor();
    await a.evaluate(async () => {
      if ("serviceWorker" in navigator) await navigator.serviceWorker.ready;
    });
    await ctx.setOffline(true);
    await a.reload();
    await a.locator('li[data-id="' + id + '"] .cn-rich-italic').waitFor();
    await mediaRow.locator("img[src]").waitFor();
    check((await capture(a, id)).text === "Une idée東京" && errors.length === 0, errors.join(", ") || "relecture");
  } finally {
    await ctx.close();
  }
}

export async function testLineHighlight(browser, url) {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const path = url + "?vue=jour&date=2034-03-19";
  try {
    const page = await ctx.newPage();
    await page.goto(path);
    const field = page.locator(".cn-form input").first();
    await field.fill("Une ligne à retrouver");
    await field.press("Enter");
    const text = page.locator(".cn-text", { hasText: "Une ligne à retrouver" });
    const row = page.locator(".cn-row").filter({ has: text });
    const handle = row.getByRole("button", { name: "Actions du bloc" });
    const colors = row.getByRole("group", { name: "Couleurs de surlignage" });
    const mark = async () => {
      await handle.press("Enter");
      await row.getByRole("button", { name: "Surligner la ligne" }).press("Enter");
      await colors.waitFor();
    };
    await mark();
    const clear = colors.getByRole("button", { name: "Effacer le surlignage" });
    assert.ok(await clear.evaluate(node => node === document.activeElement));
    await colors.getByRole("button", { name: "Rose" }).press("Enter");
    assert.ok(await handle.evaluate(node => node === document.activeElement));
    assert.equal(await text.getAttribute("data-line-highlight"), "pink");
    assert.match(await text.getAttribute("aria-label"), /Surlignage rose/);
    await text.press("ControlOrMeta+z");
    assert.equal(await text.getAttribute("data-line-highlight"), null);
    await text.press("ControlOrMeta+Shift+z");
    assert.equal(await text.getAttribute("data-line-highlight"), "pink");

    await page.addScriptTag({ content: await readFile(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8") });
    await mark();
    assert.equal(await colors.getByRole("button", { name: "Rose" }).getAttribute("aria-pressed"), "true");
    assert.deepEqual(await colors.evaluate(async node =>
      (await window.axe.run(node, { runOnly: ["wcag2a", "wcag2aa", "best-practice"] })).violations.map(v => v.id)), []);
    await clear.press("Enter");
    assert.equal(await text.getAttribute("data-line-highlight"), null);
    await text.press("Enter");
    const editor = row.getByRole("textbox");
    await editor.press("End");
    await editor.press("h");
    await editor.press("Escape");
    assert.match(await text.textContent(), /retrouverh$/);
    assert.equal(await text.getAttribute("data-line-highlight"), null);

    const other = await ctx.newPage();
    await other.goto(path);
    const mirror = other.locator(".cn-text", { hasText: "Une ligne à retrouverh" });
    await mirror.waitFor();
    let minContrast = Infinity;
    for (const [i, color] of ["yellow", "green", "blue", "pink", "purple"].entries()) {
      await text.press("h");
      assert.equal(await text.getAttribute("data-line-highlight"), color);
      assert.equal(await text.evaluate(node => getComputedStyle(node, "::before").animationName), "none");
      for (const theme of ["light", "dark"]) {
        const ratio = await text.evaluate((node, theme) => {
          const root = document.documentElement;
          root.dataset.theme = theme;
          const css = getComputedStyle(root);
          const mark = getComputedStyle(node, "::before");
          const alpha = Number(mark.opacity);
          const num = rgb => rgb.match(/\d+/g).map(Number);
          const rgb = value => {
            const probe = document.createElement("span");
            probe.style.color = value;
            root.append(probe);
            const result = num(getComputedStyle(probe).color);
            probe.remove();
            return result;
          };
          const overlay = num(mark.backgroundColor);
          const underMark = value => value.map((ch, k) => (1 - alpha) * ch + alpha * overlay[k]);
          const luminance = value => value.map(ch => {
            const u = ch / 255;
            return u <= .04045 ? u / 12.92 : ((u + .055) / 1.055) ** 2.4;
          }).reduce((sum, ch, k) => sum + ch * [.2126, .7152, .0722][k], 0);
          const papers = theme === "dark" ? ["--cn-paper-dark"] : ["--cn-paper-light", "--cn-paper-white", "--cn-paper-kraft"];
          return Math.min(...papers.flatMap(paper => {
            const bg = luminance(underMark(rgb(css.getPropertyValue(paper))));
            return ["ink", "ink-noire", "ink-sepia", "ink-bouteille", "ink-prune"].map(ink => {
              const fg = luminance(underMark(rgb(css.getPropertyValue(`--cn-${ink}-${theme}`))));
              return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
            });
          }));
        }, theme);
        assert.ok(ratio >= 4.5, `${color} en mode ${theme} : ${ratio.toFixed(2)}:1`);
        minContrast = Math.min(minContrast, ratio);
      }
      if (i === 4) await mirror.and(other.locator('[data-line-highlight="purple"]')).waitFor();
    }

    await page.evaluate(async () => {
      await window.__carnet.store.flush();
      await navigator.serviceWorker.ready;
    });
    await ctx.setOffline(true);
    await page.reload();
    await text.and(page.locator('[data-line-highlight="purple"]')).waitFor();
    await text.press("h");
    assert.equal(await text.getAttribute("data-line-highlight"), null);
    await mirror.and(other.locator(":not([data-line-highlight])")).waitFor();
    console.log(`     contraste minimal du surligneur : ${minContrast.toFixed(2)}:1`);
  } finally {
    await ctx.close();
  }
}

if (process.argv[1]?.endsWith("/carnet-e2e-blocs.mjs")) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  try {
    if (process.argv.includes("--surlignage")) {
      await testLineHighlight(browser, process.argv[2]);
      console.log("ok   surlignage des lignes");
    } else {
      await testBlocks(browser, process.argv[2]);
      console.log("ok   éditeur de blocs");
    }
  } finally {
    await browser.close();
  }
}
