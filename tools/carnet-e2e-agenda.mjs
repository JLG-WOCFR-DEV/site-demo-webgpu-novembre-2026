import assert from "node:assert/strict";
import { devices } from "playwright";

export async function testDenseAgenda(browser, url) {
  const context = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(() => window.__carnet?.core && navigator.serviceWorker.controller);
    await page.click("#cn-reset");
    await page.waitForFunction(() => window.__carnet.core.all().length === 0);
    const day = await page.evaluate(() => {
      const date = new Date(window.__carnet.ctx.now + "T12:00:00Z");
      date.setUTCDate(date.getUTCDate() + 2);
      return date.toISOString().slice(0, 10);
    });
    const date = day.replaceAll("-", "");
    const events = [13, 9, 15, 11, 10, 14, 12].map(hour => [
      "BEGIN:VEVENT", "UID:rdv-" + hour, "SUMMARY:Rendez-vous " + hour,
      "DTSTART:" + date + "T" + String(hour).padStart(2, "0") + "0000",
      ...(hour === 13 ? [] : ["RRULE:FREQ=DAILY;COUNT=2"]), "END:VEVENT",
    ].join("\r\n"));
    const load = async (contents = events) => page.locator("#cn-ics-file").setInputFiles({
      name: "journee.ics", mimeType: "text/calendar",
      buffer: Buffer.from(["BEGIN:VCALENDAR", "VERSION:2.0", ...contents, "END:VCALENDAR"].join("\r\n")),
    });
    await context.setOffline(true);
    await page.goto(url + "?vue=mois&date=" + day);
    await page.waitForFunction(() => window.__carnet?.core);
    await load();
    const row = page.locator(`.cn-cal-day[data-open="${day}"]`);
    await row.locator(".cn-cal-count", { hasText: "+6" }).waitFor();
    assert.match(await row.getAttribute("aria-label"), /7 entrées.*Rendez-vous 9/);
    await row.locator(".cn-cal-count").tap();
    const proposals = page.locator(".cn-ghost:not(.is-prompt)");
    const toggle = page.getByRole("button", { name: "Afficher les 2 autres propositions" });
    await toggle.waitFor();
    assert.deepEqual(await proposals.locator(".cn-time").allTextContents(), ["09:00","10:00","11:00","12:00","13:00"]);
    await toggle.focus();
    await toggle.press("Enter");
    const fold = page.getByRole("button", { name: "Replier les propositions" });
    assert.equal(await fold.getAttribute("aria-expanded"), "true");
    assert.equal(await fold.evaluate(b => b === document.activeElement), true);
    assert.deepEqual(await proposals.locator(".cn-time").allTextContents(), ["09:00","10:00","11:00","12:00","13:00","14:00","15:00"]);
    // Réimport d'une séance décalée, sur la page qui l'affiche déjà.
    events.push(["BEGIN:VEVENT","UID:rdv-15","RECURRENCE-ID:" + date + "T150000",
      "DTSTART:" + date + "T153000","SUMMARY:Atelier déplacé","END:VEVENT"].join("\r\n"));
    await load();
    const moved = proposals.filter({hasText:"Atelier déplacé"});
    await moved.locator(".cn-time",{hasText:"15:30"}).waitFor();
    assert.match(await moved.getAttribute("aria-label"), /15:30.*Atelier déplacé/);
    await fold.press("Enter");
    await toggle.waitFor();
    assert.equal(await moved.count(), 0);
    await toggle.tap();
    await moved.getByRole("button", {name:"Garder"}).tap();
    await page.waitForFunction(() => window.__carnet.core.all().some(e=>e.text==="Atelier déplacé" && e.time==="15:30" && e.place.scope==="day"));
    await proposals.filter({hasText:"Rendez-vous 14"}).getByRole("button",{name:"Écarter"}).tap();
    assert.equal(await fold.count(), 0);
    await page.reload();
    await page.locator(".cn-row:not(.cn-ghost) .cn-text",{hasText:"Atelier déplacé"}).waitFor();
    assert.equal(await proposals.filter({hasText:"Rendez-vous 14"}).count(), 0);
    const noon = proposals.filter({ hasText: "Rendez-vous 12" });
    await noon.waitFor();
    await load(["METHOD:CANCEL", "BEGIN:VEVENT", "UID:rdv-12",
      "RECURRENCE-ID:" + date + "T120000", "END:VEVENT"]);
    await page.locator("#cn-toast", { hasText: "1 annulation appliquée" }).waitFor();
    await noon.waitFor({ state: "detached" });
    await page.reload();
    await proposals.filter({ hasText: "Rendez-vous 11" }).waitFor();
    assert.equal(await noon.count(), 0);
  } finally { await context.close(); }
}
