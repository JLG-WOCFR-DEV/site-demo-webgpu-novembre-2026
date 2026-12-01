import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createCore } from "./core.ts";
import { readCalendar } from "./ics.ts";

const wasm = (file: string) => readFile(new URL(file, import.meta.url));
const event = (...props: string[]) =>
  ["BEGIN:VEVENT", ...props, "END:VEVENT"].join("\r\n");
const file = (...events: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...events, "END:VCALENDAR"].join("\r\n");
async function setup() {
  const book = await createCore(await wasm("./wasm/carnet_bg.wasm"));
  const reader = await wasm("./ical/ical_bg.wasm");
  const load = async (text: string, today = "2026-03-01") =>
    book.importCalendar(
      await readCalendar(text, today, "Europe/Paris", reader),
    );
  return { book, load };
}

test("ICS · UTC, fuseau nommé, heure flottante, jour entier, texte replié et alarme", async () => {
  const { book, load } = await setup();
  try {
    const source = file(
      event("UID:a", "DTSTART:20261112T130000Z", "SUMMARY:Dentiste"),
      event(
        "UID:b",
        "DTSTART;TZID=America/New_York:20261112T090000",
        "SUMMARY:Appel",
      ),
      event(
        "UID:c",
        "DTSTART:20261113T191500",
        "SUMMARY:Concert\\, salle 2",
        "LOCATION:Le",
        "  Vauban",
        "BEGIN:VALARM",
        "DESCRIPTION:Ignorer",
        "END:VALARM",
      ),
      event("UID:d", "DTSTART;VALUE=DATE:20261124", "SUMMARY:Anniversaire"),
      event("UID:e", "STATUS:CANCELLED", "DTSTART:20261124"),
    );
    assert.deepEqual(await load(source), {
      added: 4,
      series: 0,
      already: 0,
      skipped: 1,
    });
    assert.deepEqual(
      book
        .all()
        .map((e) => [e.text, e.time])
        .sort(),
      [
        ["Anniversaire", null],
        ["Appel", "15:00"],
        ["Concert, salle 2 — Le Vauban", "19:15"],
        ["Dentiste", "14:00"],
      ],
    );
    assert.equal((await load(source)).already, 4);
  } finally {
    book.free();
  }
});

test("ICS · une série au crayon, exceptions et horaires du fuseau source à chaque date", async () => {
  const { book, load } = await setup();
  const master = event(
    "UID:equipe",
    "DTSTART;TZID=America/New_York:20260302T090000",
    "RRULE:FREQ=WEEKLY;COUNT=7",
    "EXDATE;TZID=America/New_York:20260316T090000",
    "SUMMARY:Équipe",
  );
  const change = event(
    "UID:equipe",
    "RECURRENCE-ID;TZID=America/New_York:20260323T090000",
    "DTSTART;TZID=America/New_York:20260324T110000",
    "SUMMARY:Atelier",
  );
  const cancel = event(
    "UID:equipe",
    "RECURRENCE-ID;TZID=America/New_York:20260406T090000",
    "STATUS:CANCELLED",
  );
  const source = file(change, cancel, master);
  const due = (day: string) =>
    book.dayView(day, day, 10).suggestions.filter((s) => s.kind === "repeat");
  try {
    assert.equal((await load(source)).series, 1);
    assert.equal(book.all().length, 0);
    assert.equal(due("2026-03-02")[0]?.time, "15:00");
    assert.equal(due("2026-03-09")[0]?.time, "14:00");
    for (const d of ["2026-03-16", "2026-03-23", "2026-04-06", "2026-04-20"])
      assert.equal(due(d).length, 0, d);
    assert.equal(due("2026-03-30")[0]?.time, "15:00");
    const moved = due("2026-03-24")[0]!;
    assert.equal(moved.text, "Atelier");
    assert.equal(moved.time, "16:00");
    assert.equal(
      book
        .monthView("2026-03", "2026-03-01")
        .calendar.find((d) => d.day === "2026-03-24")?.headline,
      "Atelier",
    );
    book.keep(moved.key, "2026-03-24");
    book.dismiss(due("2026-03-09")[0]!.key);
    assert.equal((await load(source)).already, 1);
    assert.equal(due("2026-03-09").length, 0);
    assert.equal(due("2026-03-24").length, 0);
    assert.equal(book.all()[0]?.time, "16:00");
    assert.equal(
      book
        .monthView("2026-03", "2026-03-01")
        .calendar.find((d) => d.day === "2026-03-24")?.count,
      1,
    );
    book.removeRepeat(book.repeats()[0]!.id);
    assert.equal((await load(source)).already, 1);
    assert.equal(due("2026-03-30").length, 0);
    assert.equal(book.all().length, 1);
  } finally {
    book.free();
  }
});

test("ICS · date de fin inclusive, dernier vendredi, 31 du mois et imports historiques", async () => {
  const { book, load } = await setup();
  const due = (d: string) =>
    book.dayView(d, d, 20).suggestions.map((s) => s.text);
  try {
    book.dismiss("ics:loyer:2026-03-31");
    await load(
      file(
        event(
          "UID:loyer",
          "DTSTART;VALUE=DATE:20260131",
          "RRULE:FREQ=MONTHLY;COUNT=3",
          "SUMMARY:Loyer",
        ),
        event(
          "UID:revue",
          "DTSTART;VALUE=DATE:20260227",
          "RRULE:FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20260424",
          "SUMMARY:Revue",
        ),
        event(
          "UID:yoga",
          "DTSTART:20260303T183000",
          "RRULE:FREQ=WEEKLY;BYDAY=TU,TH;COUNT=3",
          "SUMMARY:Yoga",
        ),
      ),
    );
    assert.ok(!due("2026-02-28").includes("Loyer"));
    assert.ok(!due("2026-03-31").includes("Loyer"));
    assert.ok(due("2026-05-31").includes("Loyer"));
    assert.ok(!due("2026-07-31").includes("Loyer"));
    assert.ok(due("2026-04-24").includes("Revue"));
    assert.ok(!due("2026-05-29").includes("Revue"));
    assert.ok(due("2026-03-05").includes("Yoga"));
    assert.ok(!due("2026-03-12").includes("Yoga"));
    assert.equal(
      (
        await load(
          file(
            event("UID:rare", "DTSTART:20260304T120000", "RRULE:FREQ=HOURLY"),
          ),
        )
      ).skipped,
      1,
    );
  } finally {
    book.free();
  }
});

test("ICS · deux appareils gardent la même occurrence hors ligne", async () => {
  const { book: a, load } = await setup();
  const b = await createCore();
  try {
    await load(
      file(
        event(
          "UID:partage",
          "DTSTART:20260303T090000",
          "RRULE:FREQ=WEEKLY",
          "SUMMARY:Atelier",
        ),
      ),
    );
    b.apply([a.encodeState()]);
    const day = "2026-03-10",
      key = a.dayView(day, day, 5).suggestions[0]!.key;
    const beforeA = a.stateVector(),
      beforeB = b.stateVector();
    assert.equal(a.keep(key, day), b.keep(key, day));
    const deltaA = a.diff(beforeA),
      deltaB = b.diff(beforeB);
    a.apply([deltaB]);
    b.apply([deltaA]);
    for (const book of [a, b]) {
      assert.equal(book.dayView(day, day, 5).lines.length, 1);
      assert.equal(book.dayView(day, day, 5).suggestions.length, 0);
    }
  } finally {
    a.free();
    b.free();
  }
});

test("calendrier · priorité, premier rendez-vous et propositions passées", async () => {
  const { book, load } = await setup();
  const day = "2026-03-10";
  const monthDay = (today: string) => book.monthView("2026-03", today).calendar.find(d => d.day === day)!;
  try {
    await load(file(
      event("UID:matin", "DTSTART:20260310T090000", "RRULE:FREQ=DAILY;COUNT=1", "SUMMARY:Visite"),
      event("UID:soir", "DTSTART:20260310T180000", "SUMMARY:Concert"),
    ));
    const preview = book.dayView(day, day, 1);
    assert.equal(preview.suggestionCount, 2);
    assert.deepEqual(preview.suggestions.map(s => s.text), ["Visite"]);
    assert.equal(monthDay(day).headline, "Visite");
    assert.equal(monthDay("2026-03-11").count, 1);
    assert.equal(monthDay("2026-03-11").headline, "Concert");
    book.add({scope:"day", day}, {text:"Penser aux billets", kind:"note", priority:true});
    assert.equal(monthDay(day).headline, "Penser aux billets");
    book.keep(preview.suggestions[0]!.key, day);
    assert.equal(monthDay("2026-03-11").count, 3);
    assert.equal(book.dayView(day, day, 0).suggestionCount, 1);
  } finally { book.free(); }
});
