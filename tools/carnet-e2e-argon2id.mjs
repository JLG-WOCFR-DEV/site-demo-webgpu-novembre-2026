import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { arch, cpus, platform, release } from "node:os";
import { chromium, devices } from "playwright";
import { preview } from "vite";

const out = process.argv[2];
const site = await preview({ configFile: false, preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
const url = `http://127.0.0.1:${site.httpServer.address().port}/carnet-banc.html?banc=argon2id`;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext();
  const relayRequests = [];
  context.on("request", request => { if (new URL(request.url()).pathname.startsWith("/sync/")) relayRequests.push(request.method()); });
  await context.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url);
  const report = await measure(page);
  assert.deepEqual(errors, []);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Copier les résultats" }).click();
  assert.deepEqual(JSON.parse(await readFile(await (await download).path(), "utf8")), JSON.parse(JSON.stringify(report)));
  assert.deepEqual(relayRequests, []);
  await context.close();

  const phone = await browser.newContext(devices["Pixel 7"]);
  const mobile = await phone.newPage();
  await mobile.goto(url);
  await mobile.waitForFunction(() => navigator.serviceWorker.controller);
  await phone.setOffline(true);
  await mobile.reload();
  await measure(mobile);
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await phone.close();

  if (out) {
    const hardware = cpus();
    const environment = { measuredAt: new Date().toISOString(), platform: platform(), architecture: arch(), kernel: release(), cpu: hardware[0]?.model, logicalCpus: hardware.length, browser: browser.version(), headless: true };
    await writeFile(out, JSON.stringify({ environment, ...report }, null, 2) + "\n");
  }
  const samples = report.argon2id.joins.map(sample => sample.totalMs).sort((a, b) => a - b);
  console.log(`OK · Argon2id P1, ${samples.length} ouvertures, médiane ${samples[2]} ms, export JSON et banc mobile hors ligne.`);
} finally {
  await browser?.close();
  await new Promise(resolve => site.httpServer.close(resolve));
}

async function measure(page) {
  const trigger = page.getByRole("button", { name: "Mesurer Argon2id", exact: true });
  await trigger.click();
  await page.getByRole("region", { name: "Argon2id", exact: true }).waitFor({ timeout: 125_000 });
  assert.ok(await trigger.isEnabled());
  assert.equal(await page.getByRole("button", { name: "Mesurer le papier WebGPU" }).count(), 0);
  const report = await page.evaluate(() => window.__banc.report());
  assert.equal(report.rendu, null);
  assert.deepEqual(report.rows, []);
  const result = report.argon2id;
  assert.deepEqual(result.profile, { id: 1, memoryKiB: 65536, passes: 3, lanes: 1 });
  assert.equal(result.joins.length, 5);
  assert.ok(result.joins.every(sample => sample.tokenMs > 0 && sample.unlockMs > 0 && Math.abs(sample.tokenMs + sample.unlockMs - sample.totalMs) < 0.2));
  assert.ok(result.createMs > 0);
  assert.ok(result.wasmMemoryBytes.afterCreate >= 65536 * 1024);
  assert.ok(result.wasmMemoryBytes.afterJoins >= result.wasmMemoryBytes.afterCreate);
  return report;
}
