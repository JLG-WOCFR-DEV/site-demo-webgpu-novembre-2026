import { appareils, chiffrement, commun } from "./textes.ts";
import { computeVault } from "./vault-work.ts";
/**
 * Carnet — sauvegarde chiffrée par phrase (crates/carnet-vault, chargé seulement ici).
 *
 * La dérivation Argon2id (64 Mio, 3 passes) s'effectue dans un worker.
 * La phrase ne quitte jamais l'appareil et n'est gardée nulle part : perdue, la sauvegarde est illisible.
 */

const MAGIC = [0x43, 0x4e, 0x53]; // « CNS »
export const isSealed = (b: Uint8Array) => b.length > 21 && MAGIC.every((m, i) => b[i] === m);

type Vault = typeof import("./vault/vault.js");
let vault: Promise<Vault> | null = null;
export async function loadVault(): Promise<Vault> {
  vault ??= import("./vault/vault.js").then(async (m) => {
    await m.default();
    return m;
  });
  return vault;
}

const transferArchive = ({ buffer, byteLength }: Uint8Array) =>
  buffer instanceof ArrayBuffer && buffer.byteLength === byteLength ? [buffer] : [];

/** Reçoit l’archive produite pour cet export et transfère son tampon au worker. */
export function sealBackup(zip: Uint8Array, phrase: string): Promise<Uint8Array> {
  return computeVault(["sealBackup", [zip, phrase, crypto.getRandomValues(new Uint8Array(40))]], transferArchive(zip));
}
/** Reçoit les octets lus pour cette restauration et transfère leur tampon au worker. */
export async function openBackup(bytes: Uint8Array, phrase: string): Promise<Uint8Array> {
  try {
    return await computeVault(["openBackup", [bytes, phrase]], transferArchive(bytes));
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    throw new Error(/incorrecte/.test(m) ? chiffrement.phraseIncorrecte : m);
  }
}
export async function phraseBits(p: string): Promise<number> {
  return (await loadVault()).phraseBits(p);
}

/** Phrase générée : 20 octets aléatoires en base32 de Crockford, par groupes de 4 (160 bits). */
export function generatePhrase(): string {
  const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const b = crypto.getRandomValues(new Uint8Array(20));
  let bits = 0;
  let acc = 0;
  let out = "";
  for (const x of b) {
    acc = (acc << 8) | x;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += A[(acc >> bits) & 31];
    }
  }
  return out.match(/.{4}/g)!.join("-");
}

/**
 * Demande une phrase dans un petit panneau. `create` : choisir une phrase (confirmation, force, « Générer ») ;
 * sinon, la saisir pour ouvrir. Rend la phrase, ou null si l'on renonce.
 */
export function askPhrase(anchor: HTMLElement, o: { title: string; intro: string; create: boolean; action: string }): Promise<string | null> {
  return new Promise((resolve) => {
    document.querySelector(".cn-phrasepanel")?.remove();
    const panel = document.createElement("form");
    panel.className = "cn-move cn-wxpanel cn-phrasepanel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", o.title);
    panel.dataset.glIgnore = "";
    panel.noValidate = true;
    const intro = document.createElement("p");
    intro.className = "cn-wx-intro";
    intro.textContent = o.intro;
    const field = (label: string) => {
      const i = document.createElement("input");
      i.type = "password";
      i.autocomplete = o.create ? "new-password" : "current-password";
      i.className = "cn-search-input";
      i.setAttribute("aria-label", label);
      i.placeholder = label;
      i.spellcheck = false;
      return i;
    };
    const a = field(chiffrement.phraseSecrete);
    const b = o.create ? field(chiffrement.confirmation) : null;
    const msg = document.createElement("p");
    msg.className = "cn-wx-intro";
    msg.setAttribute("aria-live", "polite");
    const row = document.createElement("div");
    row.className = "cn-phrase-actions";
    const btn = (text: string, type: "button" | "submit") => {
      const x = document.createElement("button");
      x.type = type;
      x.className = "cn-move-item";
      x.textContent = text;
      return x;
    };
    const show = btn(chiffrement.afficher, "button");
    show.addEventListener("click", () => {
      const t = a.type === "password" ? "text" : "password";
      a.type = t;
      if (b) b.type = t;
      show.textContent = t === "password" ? chiffrement.afficher : chiffrement.masquer;
    });
    row.append(show);
    if (o.create) {
      const gen = btn(chiffrement.genererUnePhrase, "button");
      gen.addEventListener("click", () => {
        const p = generatePhrase();
        a.value = p;
        b!.value = p;
        a.type = b!.type = "text";
        show.textContent = chiffrement.masquer;
        msg.textContent = chiffrement.conserverPhrase;
      });
      row.append(gen);
    }
    const go = btn(o.action, "submit");
    go.classList.add("is-primary");
    row.append(go);
    panel.append(intro, a, ...(b ? [b] : []), msg, row);
    panel.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const p = a.value;
      if (!p.trim()) return void (msg.textContent = chiffrement.phraseRequise);
      if (o.create) {
        if (b!.value !== p) return void (msg.textContent = chiffrement.confirmationInvalide);
        msg.textContent = "…";
        if ((await phraseBits(p)) < 60) return void (msg.textContent = chiffrement.phraseFaible);
      }
      done(p);
    });
    document.body.append(panel);
    const r = anchor.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, r.left)) + scrollX}px`;
    panel.style.top = `${Math.max(8, r.top - panel.offsetHeight - 6) + scrollY}px`;
    a.focus();
    const onDown = (ev: PointerEvent) => !panel.contains(ev.target as Node) && done(null);
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && (done(null), anchor.focus());
    function done(v: string | null) {
      panel.remove();
      removeEventListener("pointerdown", onDown, true);
      removeEventListener("keydown", onKey, true);
      resolve(v);
    }
    addEventListener("pointerdown", onDown, true);
    addEventListener("keydown", onKey, true);
  });
}

export function reopenVault(anchor: HTMLElement, verify: (secret: string, recovery: boolean) => Promise<void>): Promise<boolean> {
  return vaultDialog(anchor, { kind: "reopen", verify });
}

export function rotateVault(anchor: HTMLElement, kind: "rotate" | "resume", verify: (recovery: string, phrase?: string) => Promise<void>): Promise<boolean> {
  return vaultDialog(anchor, { kind, verify });
}

type VaultAction =
  | { kind: "reopen"; verify: (secret: string, recovery: boolean) => Promise<void> }
  | { kind: "rotate" | "resume"; verify: (recovery: string, phrase?: string) => Promise<void> };

/** La vérification se fait dans le dialogue pour permettre de corriger un secret refusé. */
function vaultDialog(anchor: HTMLElement, action: VaultAction): Promise<boolean> {
  return new Promise(resolve => {
    const reopening = action.kind === "reopen", rotating = action.kind === "rotate";
    const dialog = document.createElement("dialog");
    dialog.className = "cn-move-dialog cn-vault-dialog";
    dialog.dataset.glIgnore = "";
    dialog.setAttribute("aria-labelledby", "cn-unlock-title");
    const title = document.createElement("h2");
    title.id = "cn-unlock-title";
    title.textContent = reopening ? appareils.rotationRouvrir : rotating ? appareils.rotationRenouveler : appareils.rotationReprendre;
    const intro = document.createElement("p");
    intro.id = "cn-unlock-intro";
    intro.textContent = reopening ? appareils.rotationRouvrirIntro : rotating ? appareils.rotationRenouvelerIntro : appareils.rotationReprendreIntro;
    const form = document.createElement("form");
    form.noValidate = true;
    const secretField = (text: string, autocomplete: HTMLInputElement["autocomplete"]) => {
      const label = document.createElement("label"), name = document.createElement("span");
      const input = document.createElement("input");
      input.type = "password";
      input.required = true;
      input.spellcheck = false;
      input.autocomplete = autocomplete;
      input.setAttribute("aria-describedby", "cn-unlock-intro cn-unlock-status");
      name.textContent = text;
      label.append(name, input);
      form.append(label);
      return { name, input };
    };
    const { name, input: field } = secretField("", "off");
    const phrase = rotating ? secretField(appareils.rotationNouvellePhrase, "new-password").input : undefined;
    const confirmation = rotating ? secretField(chiffrement.confirmation, "new-password").input : undefined;
    const fields = [field, ...(phrase && confirmation ? [phrase, confirmation] : [])];
    const status = document.createElement("p");
    status.id = "cn-unlock-status";
    status.setAttribute("role", "status");
    const footer = document.createElement("footer");
    const switchMethod = document.createElement("button");
    switchMethod.type = "button";
    switchMethod.className = "cn-btn";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "cn-btn";
    cancel.textContent = commun.annuler;
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "cn-btn";
    submit.textContent = rotating ? appareils.rotationConfirmer : title.textContent;
    if (reopening) footer.append(switchMethod);
    const generate = rotating ? document.createElement("button") : undefined;
    if (generate && phrase && confirmation) {
      generate.type = "button";
      generate.className = "cn-btn";
      generate.textContent = chiffrement.genererUnePhrase;
      generate.addEventListener("click", () => {
        clearError();
        phrase.value = confirmation.value = generatePhrase();
        phrase.type = confirmation.type = "text";
        status.textContent = chiffrement.conserverPhrase;
        phrase.focus({ preventScroll: true });
      });
      footer.append(generate);
    }
    footer.append(cancel, submit);
    form.append(status, footer);
    dialog.append(title, intro, form);
    let recover = !reopening, busy = false, finished = false;
    const applyMethod = () => {
      name.textContent = recover ? appareils.rotationCle : appareils.rotationNouvellePhrase;
      switchMethod.textContent = recover ? appareils.rotationUtiliserPhrase : appareils.rotationUtiliserCle;
      field.autocomplete = recover ? "off" : "current-password";
    };
    const clearError = () => {
      status.textContent = "";
      for (const input of fields) input.removeAttribute("aria-invalid");
    };
    const invalid = (input: HTMLInputElement, message: string) => {
      input.setAttribute("aria-invalid", "true");
      status.textContent = message;
      input.focus({ preventScroll: true });
    };
    applyMethod();
    cancel.addEventListener("click", () => finish(false));
    for (const input of fields) input.addEventListener("input", clearError);
    switchMethod.addEventListener("click", () => {
      recover = !recover;
      for (const input of fields) input.value = "";
      clearError();
      applyMethod();
      field.focus({ preventScroll: true });
    });
    dialog.addEventListener("cancel", ev => {
      ev.preventDefault();
      if (!busy) finish(false);
    });
    dialog.addEventListener("close", () => finish(false), { once: true });
    function finish(opened: boolean) {
      if (finished) return;
      finished = true;
      for (const input of fields) input.value = "";
      dialog.close();
      dialog.remove();
      anchor.focus({ preventScroll: true });
      resolve(opened);
    }
    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      if (busy) return;
      const secret = field.value;
      if (!secret.trim()) return invalid(field, recover ? appareils.saisirCle : chiffrement.phraseRequise);
      const next = phrase?.value;
      if (phrase && !next?.trim()) return invalid(phrase, chiffrement.phraseRequise);
      if (confirmation && confirmation.value !== next) return invalid(confirmation, chiffrement.confirmationInvalide);
      clearError();
      status.textContent = reopening ? appareils.rotationOuverture : appareils.rotationTravail;
      busy = submit.disabled = switchMethod.disabled = cancel.disabled = true;
      if (generate) generate.disabled = true;
      for (const input of fields) input.readOnly = true;
      try {
        if (phrase && next && (await phraseBits(next)) < 60) return invalid(phrase, chiffrement.phraseFaible);
        if (action.kind === "reopen") await action.verify(secret, recover);
        else await action.verify(secret, next);
        finish(true);
      } catch (e) {
        invalid(field, e instanceof Error ? e.message : String(e));
      } finally {
        busy = submit.disabled = switchMethod.disabled = cancel.disabled = false;
        if (generate) generate.disabled = false;
        for (const input of fields) input.readOnly = false;
      }
    });
    document.body.append(dialog);
    dialog.showModal();
    field.focus({ preventScroll: true });
  });
}
