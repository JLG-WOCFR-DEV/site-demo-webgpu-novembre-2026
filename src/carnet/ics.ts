import init, { parseCalendar } from "./ical/ical.js";

let ready: Promise<unknown> | undefined;

/** Le lecteur et sa base de fuseaux sont chargés au premier import, y compris hors ligne. */
export async function readCalendar(
  source: string,
  today: string,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  wasm?: BufferSource,
) {
  ready ??= (wasm ? init({ module_or_path: wasm }) : init()).catch((error) => {
    ready = undefined;
    throw error;
  });
  await ready;
  return parseCalendar(source, today, zone);
}
