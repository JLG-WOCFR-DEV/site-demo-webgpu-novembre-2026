import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import axe from "axe-core";

const random = () => randomBytes(32).toString("hex");
const hash = value => createHash("sha256").update(Buffer.from(value, "hex")).digest("hex");
const linked = page => page.evaluate(() => JSON.parse(localStorage.getItem("carnet.sync.v1"))?.id ?? null);
const compare = dialog => dialog.getByRole("button", { name: "Les codes correspondent", exact: true });
const code = dialog => dialog.locator(".cn-pair-code");

export async function openInvitation(page) {
  if (await page.locator("#cn-settings").isHidden()) await page.click("#cn-settings-open");
  await page.click("#cn-versions");
  await page.getByRole("button", { name: "Relier un autre appareil", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Relier un autre appareil", exact: true });
  const url = await dialog.getByLabel("Lien d’invitation").inputValue();
  return { dialog, url };
}

export function invitationFields(url) {
  const [book, mailbox, capability, key] = new URL(url).hash.split("=")[1].split(".");
  return { book, mailbox, capability, key, path: `/sync/${book}/pair/${mailbox}` };
}

export async function acceptInvitation(page, url) {
  await page.goto(url);
  const dialog = page.getByRole("dialog", { name: "Rejoindre par invitation", exact: true });
  assert.equal(await dialog.getByLabel("Lien d’invitation").inputValue(), url);
  assert.equal(new URL(page.url()).hash, "");
  await dialog.getByRole("button", { name: "Ouvrir l’invitation", exact: true }).click();
  await code(dialog).waitFor();
  return dialog;
}

async function assertMatchingCode(owner, newcomer) {
  const [a, b] = await Promise.all([code(owner).innerText(), code(newcomer).innerText()]).catch(async cause => {
    const status = (await owner.getByRole("status").allTextContents()).join(" ") || "dialogue absent ou sans message";
    throw Error(`L’émetteur n’affiche pas le code (${status}).`, { cause });
  });
  assert.match(a, /^\d{4} \d{4}$/);
  assert.equal(a, b);
}

export async function finishPairing(owner, newcomer) {
  await assertMatchingCode(owner, newcomer);
  await compare(owner).click();
  await compare(newcomer).click();
  await Promise.all([owner.waitFor({ state: "hidden" }), newcomer.waitFor({ state: "hidden" })]);
}

export async function checkPairing(browser, origin, backend, provision, dbPath) {
  const owner = await browser.newPage();
  const newcomer = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true });
  try {
    await owner.goto(`${origin}/carnet.html`);
    await owner.waitForFunction(() => window.__carnet?.store);
    await owner.click("#cn-reset");
    await owner.waitForFunction(() => !localStorage.getItem("carnet.sample"));
    const root = await owner.evaluate(async provision => {
      const { createDevice } = await import("/src/carnet/device-sync.ts");
      const { store, core, ctx } = window.__carnet;
      await createDevice(provision, "saule pomme trèfle mésange chemin érable", () => true);
      core.add({ scope: "day", day: ctx.now }, { text: "Note envoyée à l’appareil appairé" });
      store.commit();
      await store.flush();
      return JSON.parse(localStorage.getItem("carnet.sync.v1")).root;
    }, provision);
    await owner.click("#cn-settings-open");
    await owner.click("#cn-versions");
    await owner.getByRole("button", { name: "Synchroniser maintenant", exact: true }).click();
    await owner.evaluate(() => navigator.locks.request("carnet:sync", () => {}));

    const outgoing = await openInvitation(owner);
    const { book, path, capability } = invitationFields(outgoing.url);
    assert.ok(!outgoing.url.includes(root));
    const canvas = outgoing.dialog.getByRole("img", { name: "QR de l’invitation à rejoindre le carnet" });
    assert.ok(await canvas.evaluate(node => {
      const ctx = node.getContext("2d");
      return node.width === node.height && ctx.getImageData(0, 0, 1, 1).data[0] === 255
        && ctx.getImageData(20, 20, 1, 1).data[0] === 0;
    }));
    const incoming = await acceptInvitation(newcomer, outgoing.url);
    assert.ok(await incoming.evaluate(node => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().width <= innerWidth));
    await assertMatchingCode(outgoing.dialog, incoming);
    await newcomer.addScriptTag({ content: axe.source });
    assert.deepEqual(await newcomer.evaluate(async () => (await axe.run(".cn-pair-dialog")).violations.map(v => v.id)), []);
    assert.equal(await linked(newcomer), null);
    assert.equal(await newcomer.evaluate(() => window.__carnet.core.all().length), 0);

    const auth = { Authorization: `Bearer ${capability}` };
    const mailbox = backend + path;
    assert.equal((await fetch(mailbox, { headers: auth })).status, 403);
    assert.equal((await fetch(`${mailbox}/claim`, { method: "POST", headers: auth, body: JSON.stringify({ peer: random(), pickup: hash(random()) }) })).status, 409);
    assert.equal((await fetch(`${mailbox}/answer`, { method: "POST", headers: auth, body: "{}" })).status, 403);

    await newcomer.route(`**${path}`, async route => {
      if (route.request().method() !== "GET") return route.continue();
      const reply = await route.fetch();
      const { sealed } = await reply.json();
      if (!sealed) return route.fulfill({ response: reply });
      assert.equal(sealed.length, 120);
      assert.ok(!sealed.includes(root));
      const corrupted = (sealed.startsWith("0") ? "1" : "0") + sealed.slice(1);
      await route.fulfill({ response: reply, json: { sealed: corrupted } });
    });
    await compare(incoming).click();
    await incoming.getByRole("status").getByText("En attente de l’autre appareil…", { exact: true }).waitFor();
    assert.equal(await linked(newcomer), null);
    await compare(outgoing.dialog).click();
    await incoming.getByRole("status").getByText("Impossible de vérifier les clés reçues du carnet.", { exact: true }).waitFor();
    assert.equal(await linked(newcomer), null);
    await newcomer.unroute(`**${path}`);
    const consumed = newcomer.waitForResponse(r => r.url().endsWith(path) && r.request().method() === "DELETE");
    await compare(incoming).click();
    await incoming.waitFor({ state: "hidden" });
    assert.equal((await consumed).status(), 204);
    assert.equal(await linked(newcomer), book);
    await newcomer.waitForFunction(() => window.__carnet.core.all().some(e => e.text === "Note envoyée à l’appareil appairé"));
    await newcomer.reload();
    await newcomer.waitForFunction(() => window.__carnet?.store);
    assert.equal(await linked(newcomer), book);
    assert.equal((await fetch(mailbox, { headers: auth })).status, 404);

    const cancelled = await openInvitation(owner);
    const revoked = invitationFields(cancelled.url);
    const [deleted] = await Promise.all([
      owner.waitForResponse(r => r.url().endsWith(revoked.path) && r.request().method() === "DELETE"),
      owner.keyboard.press("Escape"),
    ]);
    await cancelled.dialog.waitFor({ state: "hidden" });
    await owner.waitForFunction(() => document.activeElement?.id === "cn-versions");
    assert.equal(deleted.status(), 204);

    const expired = await openInvitation(owner);
    const old = invitationFields(expired.url);
    const db = new DatabaseSync(dbPath);
    try { db.prepare("UPDATE pairings SET expires=0 WHERE book=? AND mailbox=?").run(old.book, old.mailbox); }
    finally { db.close(); }
    await expired.dialog.getByRole("status").getByText(/expiré ou a été annulée/).waitFor();
    console.log("OK · appairage X25519 sur deux navigateurs, accord explicite, réponse altérée, invitation unique, expiration et annulation.");
  } finally {
    await Promise.all([owner.context().close(), newcomer.context().close()]);
  }
}
