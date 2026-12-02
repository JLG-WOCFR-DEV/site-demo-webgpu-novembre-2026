import { portage } from "./textes.ts";
import { type Core, type Entry } from "./core.ts";
import { holdMediaUrl } from "./media.ts";
import { today } from "./model.ts";

export function dueTasks(entries: Entry[], now: number, since: number) {
  return entries.filter((e) => {
    if (
      e.deletedAt ||
      e.kind !== "task" ||
      e.state !== "open" ||
      !e.place.day ||
      !e.time
    )
      return false;
    const when = new Date(e.place.day + "T" + e.time).getTime();
    return when >= since && when <= now;
  });
}
export function reminders(
  core: () => Core,
  allowed: () => boolean,
  notify: (message: string) => void,
) {
  const button = document.querySelector<HTMLButtonElement>("#cn-reminders")!;
  const key = "carnet.reminders.since";
  const paint = () =>
    button.setAttribute(
      "aria-pressed",
      String(Boolean(localStorage.getItem(key))),
    );
  const poll = async () => {
    if (
      !allowed() ||
      !("Notification" in window) ||
      Notification.permission !== "granted" ||
      !localStorage.getItem(key)
    )
      return;
    await navigator.locks.request(
      "carnet:rappels",
      { ifAvailable: true },
      async (lock) => {
        if (!lock) return;
        const since = Number(localStorage.getItem(key));
        if (!since) return;
        const now = Date.now();
        const reg = await navigator.serviceWorker?.getRegistration();
        const log: Record<string, number> = JSON.parse(
          localStorage.getItem("carnet.reminders.sent") || "{}",
        );
        for (const [id, date] of Object.entries(log))
          if (date < now - 86400000) delete log[id];
        for (const e of dueTasks(
          core().all(),
          now,
          Math.max(since, now - 86400000),
        )) {
          const tag = [e.id, e.place.day, e.time].join("/");
          if (log[tag]) continue;
          const options = {
            tag,
            body: e.text,
            data: { day: e.place.day },
            icon: "./carnet/icon-192.png",
          };
          if (reg) await reg.showNotification("Carnet · " + e.time, options);
          else {
            const n = new Notification("Carnet · " + e.time, options);
            n.onclick = () => {
              window.focus();
              location.assign("./carnet.html?vue=jour&date=" + e.place.day);
            };
          }
          log[tag] = now;
          localStorage.setItem("carnet.reminders.sent", JSON.stringify(log));
        }
      },
    );
  };
  const check = () => void poll().catch((e) => notify(String(e)));
  button.onclick = async () => {
    if (localStorage.getItem(key)) localStorage.removeItem(key);
    else if (
      !("Notification" in window) ||
      (await Notification.requestPermission()) !== "granted"
    ) {
      notify(portage.notificationsRefusees);
      return;
    } else
      localStorage.setItem(key, String(Math.floor(Date.now() / 60000) * 60000));
    paint();
    check();
  };
  paint();
  window.addEventListener("storage", paint);
  document.addEventListener("visibilitychange", check);
  setInterval(check, 15000);
  check();
}
let cleanPrint: (() => void) | undefined;

export async function printMonth(
  core: Core,
  month: string,
  art: (key: string) => Promise<string>,
) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error(portage.choisirMois);
  const root = document.createElement("article");
  root.className = "cn-print-month";
  const leases: ReturnType<typeof holdMediaUrl>[] = [];
  const clean = () => {
    root.remove();
    for (const media of leases) media.release();
    window.removeEventListener("afterprint", clean);
    if (cleanPrint === clean) cleanPrint = undefined;
  };
  const section = (tag: string, text: string, host: HTMLElement = root) => {
    const e = document.createElement(tag);
    e.textContent = text;
    host.append(e);
    return e;
  };
  const title = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  }).format(new Date(month + "-01T12:00"));
  section("h1", title);
  const draw = async (key: string, parent: HTMLElement) => {
    const url = await art(key);
    if (url) {
      const img = new Image();
      img.alt = portage.decor;
      img.src = url;
      await img.decode();
      parent.append(img);
    }
  };
  const line = (e: Entry) =>
    (e.time ? e.time + " · " : "") +
    (e.kind === "task" ? (e.state === "done" ? "☑ " : "☐ ") : "") +
    e.text;
  const printLine = async (entry: Entry, host: HTMLElement) => {
    section("p", line(entry), host);
    if (entry.options?.image) {
      const media = holdMediaUrl(entry.options.image);
      leases.push(media);
      const url = await media.url;
      if (!url) {
        media.release();
        return;
      }
      const img = new Image();
      img.alt = portage.photo;
      img.src = url;
      await img.decode();
      host.append(img);
    }
  };
  const monthly = core.monthView(month, today());
  const dated = core
    .all()
    .filter((e) => !e.deletedAt && e.place.day?.startsWith(month + "-"));
  try {
    for (const entry of monthly.lines.filter((e) => !e.place.day))
      await printLine(entry, root);
    await draw("month:" + month, root);
    for (const day of monthly.calendar) {
      const block = document.createElement("section");
      const date = new Date(day.day + "T12:00");
      section(
        "h2",
        date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" }),
        block,
      );
      for (const entry of dated.filter((e) => e.place.day === day.day))
        await printLine(entry, block);
      await draw("day:" + day.day, block);
      if (block.childElementCount > 1) root.append(block);
    }
    cleanPrint?.();
    cleanPrint = clean;
    document.body.append(root);
    window.addEventListener("afterprint", clean, { once: true });
    window.print();
  } catch (error) {
    clean();
    throw error;
  }
}
