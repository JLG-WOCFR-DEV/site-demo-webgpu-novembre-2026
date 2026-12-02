import type { Core, DeviceInfo } from "./core.ts";
import { deviceActivity, type LinkedDevice, renameLinkedDevice } from "./device-sync.ts";
import { el } from "./dom.ts";
import type { Store } from "./store.ts";
import { appareils, commun } from "./textes.ts";

const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

export function openDevices(anchor: HTMLElement, store: Store, core: Core, identity: LinkedDevice, sync: () => Promise<void>) {
  const dialog = el("dialog", "cn-move-dialog cn-devices-dialog");
  dialog.dataset.glIgnore = "";
  const title = el("h2", undefined, appareils.liste);
  title.id = "cn-devices-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const list = el("ul", "cn-device-list");
  const form = el("form");
  const label = el("label", undefined, appareils.nomAppareil);
  const input = el("input");
  input.autocomplete = "off";
  input.value = core.devices(identity.book).find(device => device.id === identity.id)?.name ?? "";
  label.append(input);
  const status = el("p", "cn-device-status");
  status.id = "cn-device-name-status";
  status.setAttribute("role", "status");
  input.setAttribute("aria-describedby", status.id);
  const footer = el("footer");
  const close = el("button", "cn-btn", commun.fermer);
  const save = el("button", "cn-btn", appareils.sauverNom);
  close.type = "button";
  save.type = "submit";
  footer.append(close, save);
  form.append(label, status, footer);
  dialog.append(title, list, form);
  close.onclick = () => dialog.close();
  dialog.addEventListener("close", () => { dialog.remove(); anchor.focus({ preventScroll: true }); }, { once: true });

  let activity: ReadonlyMap<string, number> = new Map();
  function render() {
    const devices = core.devices(identity.book);
    const current: DeviceInfo = devices.find(device => device.id === identity.id) ?? { id: identity.id, name: null, streams: [] };
    list.replaceChildren(...[current, ...devices.filter(device => device !== current)].map(device => {
      const local = device.id === identity.id;
      const name = el("strong", undefined, device.name || (local ? appareils.connexion : appareils.nomParDefaut(device.id)));
      const latest = device.streams.reduce((value, { id }) => Math.max(value, activity.get(id) ?? 0), 0);
      const row = el("li");
      row.append(name);
      if (local && device.name) row.append(el("span", "cn-device-detail", appareils.connexion));
      if (latest) {
        const time = el("time", undefined, date.format(latest));
        time.dateTime = new Date(latest).toISOString();
        const detail = el("span", "cn-device-detail", `${appareils.derniereEcriture} · `);
        detail.append(time);
        row.append(detail);
      } else row.append(el("span", "cn-device-detail", appareils.dateInconnue));
      return row;
    }));
  }

  async function refresh() {
    if (!dialog.open) return;
    try { activity = await deviceActivity(store, identity.book) ?? activity; }
    catch { /* La liste chiffrée reste disponible hors ligne. */ }
    if (dialog.open) render();
  }

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (save.disabled) return;
    const name = input.value;
    save.disabled = true;
    input.readOnly = true;
    input.removeAttribute("aria-invalid");
    try {
      await renameLinkedDevice(store, identity, name);
      input.value = name.trim();
      status.textContent = appareils.nomEnregistre;
      render();
      void sync().then(refresh);
    } catch (e) {
      input.setAttribute("aria-invalid", "true");
      status.textContent = e instanceof Error ? e.message : String(e);
      input.focus({ preventScroll: true });
    } finally { save.disabled = input.readOnly = false; }
  });
  render();
  document.body.append(dialog);
  dialog.showModal();
  input.focus({ preventScroll: true });
  void refresh();
}
