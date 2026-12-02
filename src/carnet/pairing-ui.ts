import { encode } from "uqr";
import { el } from "./dom.ts";
import { claimPairing, offerPairing } from "./pairing.ts";
import type { Store } from "./store.ts";
import { appareils, commun } from "./textes.ts";

const button = (text: string) => {
  const btn = el("button", "cn-btn", text);
  btn.type = "button";
  return btn;
};

function qrCode(link: string) {
  const canvas = el("canvas", "cn-pair-qr");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", appareils.appairageQr);
  const { data } = encode(link, { ecc: "M", border: 4 });
  const unit = 5;
  canvas.width = canvas.height = data.length * unit;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  data.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) ctx.fillRect(x * unit, y * unit, unit, unit);
  }));
  return canvas;
}

export function pairingDialog(anchor: HTMLElement, store: Store, mode: "offer" | "claim", initialLink = ""): Promise<boolean> {
  return new Promise(resolve => {
    const dialog = el("dialog", "cn-move-dialog cn-pair-dialog");
    dialog.dataset.glIgnore = "";
    dialog.setAttribute("aria-labelledby", "cn-pair-title");
    const offering = mode === "offer";
    const title = el("h2", undefined, offering ? appareils.appairageInviter : appareils.appairageRejoindre);
    title.id = "cn-pair-title";
    const form = el("form");
    const content = el("div");
    const status = el("p", "cn-pair-status");
    status.id = "cn-pair-status";
    status.setAttribute("role", "status");
    const cancel = button(commun.annuler), submit = button(appareils.appairageConnecter);
    submit.type = "submit";
    const footer = el("footer");
    footer.append(cancel, submit);
    form.append(content, status, footer);
    dialog.append(title, form);
    const life = new AbortController();
    let cleanup: (() => Promise<unknown>) | undefined;
    let completed = false, working = false, committing = false;
    let action: (() => Promise<void>) | undefined;
    const error = (e: unknown) => { if (!life.signal.aborted) status.textContent = e instanceof Error ? e.message : String(e); };
    const setCommit = (state: boolean) => { committing = cancel.disabled = state; };
    const observe = (op: () => Promise<unknown>) => {
      if (life.signal.aborted) void op().catch(() => {});
      else cleanup = op;
      life.signal.throwIfAborted();
    };
    const finish = () => { completed = true; dialog.close(); };
    function compare(code: string, approve: () => Promise<void>) {
      life.signal.throwIfAborted();
      const instruction = el("p", undefined, appareils.appairageConsigne);
      instruction.id = "cn-pair-compare";
      const value = el("div", "cn-pair-code", code);
      value.tabIndex = -1;
      value.setAttribute("role", "group");
      value.setAttribute("aria-label", `${appareils.appairageCode} ${Array.from(code.replace(" ", "")).join(" ")}`);
      value.setAttribute("aria-describedby", instruction.id);
      content.replaceChildren(instruction, value);
      status.textContent = "";
      submit.textContent = appareils.appairageConfirmer;
      submit.hidden = false;
      action = approve;
      value.focus({ preventScroll: true });
    }
    async function offer() {
      status.textContent = appareils.appairagePreparer;
      const invitation = await offerPairing(store);
      observe(invitation.cancel);
      const intro = el("p", undefined, appareils.appairageIntro);
      const field = el("input");
      field.value = invitation.link;
      field.readOnly = true;
      const label = el("label", undefined, appareils.appairageLien);
      label.append(field);
      const copy = button(appareils.appairageCopier);
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(invitation.link);
          status.textContent = appareils.appairageCopie;
        } catch {
          field.select();
          status.textContent = appareils.appairageCopieManuelle;
        }
      };
      const qr = qrCode(invitation.link);
      content.replaceChildren(intro, ...(qr ? [qr] : []), label, copy);
      status.textContent = appareils.appairageAttente;
      const agreement = await invitation.compare(life.signal);
      compare(agreement.code, async () => {
        setCommit(true);
        status.textContent = appareils.appairageEnvoyer;
        await agreement.approve();
        finish();
      });
    }
    if (offering) submit.hidden = true;
    else {
      const field = el("input");
      field.type = "url";
      field.value = initialLink;
      field.required = true;
      field.autocomplete = "off";
      field.spellcheck = false;
      field.setAttribute("aria-describedby", "cn-pair-intro cn-pair-status");
      const intro = el("p", undefined, appareils.appairageIntroduireLien);
      intro.id = "cn-pair-intro";
      const label = el("label", undefined, appareils.appairageLien);
      label.append(field);
      content.append(intro, label);
      action = async () => {
        field.removeAttribute("aria-invalid");
        status.textContent = appareils.appairagePreparer;
        try {
          const claim = await claimPairing(store, field.value.trim());
          observe(claim.cancel);
          compare(claim.code, async () => {
            status.textContent = appareils.appairageAttente;
            const connect = await claim.receive(life.signal);
            setCommit(true);
            status.textContent = appareils.appairageConnexion;
            await connect();
            finish();
          });
        } catch (e) {
          field.setAttribute("aria-invalid", "true");
          throw e;
        }
      };
      field.autofocus = !initialLink;
    }
    cancel.autofocus = offering;
    cancel.onclick = () => dialog.close();
    dialog.addEventListener("cancel", ev => { if (committing) ev.preventDefault(); });
    dialog.addEventListener("close", () => {
      life.abort();
      if (!completed) void cleanup?.().catch(() => {});
      dialog.remove();
      anchor.focus({ preventScroll: true });
      resolve(completed);
    }, { once: true });
    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      if (working || !action) return;
      working = submit.disabled = true;
      try { await action(); }
      catch (e) { error(e); }
      finally {
        working = submit.disabled = false;
        setCommit(false);
      }
    });
    document.body.append(dialog);
    dialog.showModal();
    if (offering) void offer().catch(e => {
      if (life.signal.aborted) return;
      content.replaceChildren();
      error(e);
    });
    else if (initialLink) submit.focus({ preventScroll: true });
  });
}
