import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, devices } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  const origin = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLI_CHROMIUM,
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    permissions: ["notifications"],
  });
  const page = await context.newPage();
  await page.goto(origin + "/carnet.html?vue=jour");
  await page.waitForFunction(
    () => window.__carnet?.core && navigator.serviceWorker.controller,
    null,
    { timeout: 90000 },
  );
  await page.locator("#cn-reset").click();
  await page.waitForFunction(() => window.__carnet.core.all().length === 0);
  await page.tap("#cn-more-open");
  await page.tap('#cn-more [data-proxy="cn-settings-open"]');
  await context.setOffline(true);
  const day=await page.evaluate(()=>window.__carnet.ctx.now);
  const ics=["BEGIN:VCALENDAR","VERSION:2.0","BEGIN:VEVENT","UID:agenda-mobile",
    "DTSTART;VALUE=DATE:"+day.replaceAll("-",""),"RRULE:FREQ=WEEKLY;COUNT=3",
    "SUMMARY:Agenda hors ligne","END:VEVENT","END:VCALENDAR"].join("\r\n");
  await page.locator("#cn-ics-file").setInputFiles({name:"agenda.ics",mimeType:"text/calendar",buffer:Buffer.from(ics)});
  await page.waitForFunction(()=>window.__carnet.core.repeats().some(r=>r.text==="Agenda hors ligne"));
  assert.equal(await page.evaluate(()=>window.__carnet.core.all().some(e=>e.text==="Agenda hors ligne")),false);
  await page.locator("#cn-doc-files").setInputFiles({
    name: "Journal.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        entries: [{ date: "2026-03-19", text: "Mon mois imprimé" }],
      }),
    ),
  });
  await page.waitForFunction(() =>
    document.querySelector("#cn-import-report").textContent.includes("1 ligne"),
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, "canShare", {
      value: () => false,
      configurable: true,
    }),
  );
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#cn-export-md"),
  ]);
  assert.match(download.suggestedFilename(), /^carnet-pages-.*\.zip$/);
  const archive = await readFile(await download.path());
  assert.ok(archive.includes(Buffer.from("Journal/2026-03-19.md")));
  await page.evaluate(
    () =>
      (window.print = () => {
        window.printed = true;
      }),
  );
  await page.fill("#cn-print-period", "2026-03");
  await page.click("#cn-print-month");
  await page.waitForFunction(() => window.printed);
  assert.match(
    await page.locator(".cn-print-month").textContent(),
    /Mon mois imprimé/,
  );
  await page.emulateMedia({ media: "print" });
  assert.ok(await page.locator(".cn-print-month").isVisible());
  assert.equal((await page.pdf()).subarray(0, 4).toString(), "%PDF");
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.evaluate(() => {
    const { core, ctx, store } = window.__carnet;
    const d = new Date();
    const time = [d.getHours(), d.getMinutes()]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    core.add(
      { scope: "day", day: ctx.now },
      { kind: "task", text: "Rappel P14", time },
    );
    store.commit();
    window.notifications = [];
    ServiceWorkerRegistration.prototype.showNotification = async function (
      _,
      opts,
    ) {
      window.notifications.push(opts);
    };
  });
  await page.click("#cn-reminders");
  await page.waitForFunction(() =>
    window.notifications.some((o) => o.body === "Rappel P14"),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await page.click("#cn-reminders");
  assert.equal(
    await page.evaluate(
      () => window.notifications.filter((o) => o.body === "Rappel P14").length,
    ),
    1,
  );
  await page.evaluate(() => {
    const form = document.createElement("form");
    form.method = "post";
    form.enctype = "multipart/form-data";
    form.action = "./carnet-recevoir";
    for (const [name, value] of [
      ["text", "Partage mobile P14"],
      ["url", "https://example.org/carnet"],
    ]) {
      const input = document.createElement("input");
      input.name = name;
      input.value = value;
      form.append(input);
    }
    const photo = document.createElement("input");
    photo.type = "file";
    photo.name = "photos";
    form.append(photo);
    form.id = "p14-share";
    document.body.append(form);
  });
  await page.locator("#p14-share input[type=file]").setInputFiles({
    name: "carnet.png",
    mimeType: "image/png",
    buffer: await readFile(
      new URL("../dist/carnet/icon-192.png", import.meta.url),
    ),
  });
  await Promise.all([
    page.waitForNavigation(),
    page.evaluate(() => document.querySelector("#p14-share").submit()),
  ]);
  const shared = () =>
    window.__carnet?.core
      .all()
      .some((e) => e.text.includes("Partage mobile P14")) &&
    window.__carnet.core
      .all()
      .some((e) => e.block === "image" && e.text === "Photo");
  await page.waitForFunction(shared);
  await page.reload();
  await page.waitForFunction(shared);
  assert.equal(
    await page.evaluate(
      () =>
        window.__carnet.core
          .all()
          .filter((e) => e.text.includes("Partage mobile P14")).length,
    ),
    1,
  );
  assert.ok(
    await page.evaluate(async () => {
      const entries = window.__carnet.core.all();
      const text = entries.find((e) => e.text.includes("Partage mobile P14"));
      if (
        text.place.day !== window.__carnet.ctx.now ||
        !text.text.includes("https://example.org/carnet")
      )
        return false;
      const image = entries.find(
        (e) => e.block === "image" && e.text === "Photo",
      );
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("media");
      return (
        (await (await dir.getFileHandle(image.options.image)).getFile()).size >
        0
      );
    }),
  );
  console.log(
    "ok   mobile hors ligne · import, PDF, rappel, partage texte/lien/photo et rechargement",
  );
} finally {
  await browser?.close();
  await server.close();
}
