import type { MonthActivity, TrackerRow } from "./core.ts";
import { el } from "./dom.ts";
import { MOODS } from "./mood.ts";

const stopWords = new Set((
  "à ai au aux avec ce ces cet cette comme dans de des du elle elles en est et êtes être " +
  "eux il ils je la le les leur leurs lui ma mais me même mes moi mon ne ni nos notre nous " +
  "on ont ou où par pas pour qu que quel quelle qui sa sans se ses si son sont sous sur ta te " +
  "tes toi ton tu un une vos votre vous y"
).split(" "));
const alphabet = new Intl.Collator("fr");

export function frequentWords(texts: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const text of texts) {
    for (const [word] of text.normalize("NFC").toLowerCase().matchAll(/\p{L}[\p{L}\p{M}]*/gu)) {
      if (word.length === 1 || stopWords.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts].sort(([a, x], [b, y]) => y - x || alphabet.compare(a, b)).slice(0, 3);
}

export function longestStreak(days: boolean[]): number {
  let longest = 0, current = 0;
  for (const checked of days) {
    current = checked ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

const daysLabel = (n: number) => n === 1 ? "1 jour" : `${n} jours`;
const averageFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function renderSummary(host: HTMLElement, data: MonthActivity, trackers: TrackerRow[]) {
  const totals = el("dl", "cn-summary-totals");
  for (const [label, value] of [
    ["Tâches faites", data.done], ["Tâches ouvertes", data.open],
    ["Événements", data.events], ["Jours écrits", data.writtenDays],
  ] as const) {
    const item = el("div");
    item.append(el("dt", "", label), el("dd", "", String(value)));
    totals.append(item);
  }

  const count = data.moods.reduce((a, b) => a + b, 0);
  const sum = data.moods.reduce((total, n, i) => total + (i + 1) * n, 0);
  const mood = el("div");
  mood.append(el("p", "cn-summary-label", count ? `Humeur moyenne · ${averageFormat.format(sum / count)} / 5` : "Aucune humeur notée"));
  const bars = el("ul", "cn-summary-moods");
  for (const { level, name } of MOODS) {
    const n = data.moods[level - 1]!;
    const item = el("li");
    const track = el("span", "cn-summary-track");
    track.setAttribute("aria-hidden", "true");
    const bar = el("span");
    bar.style.width = `${count ? 100 * n / count : 0}%`;
    bar.style.backgroundColor = `var(--mood-${level})`;
    track.append(bar);
    item.append(el("span", "", name), track, el("span", "", daysLabel(n)));
    bars.append(item);
  }
  mood.append(bars);

  const habits = el("div");
  if (trackers.length) {
    habits.append(el("p", "cn-summary-label", "Suivis"));
    const list = el("ul");
    for (const tracker of trackers) {
      const checked = tracker.count === 1 ? "1 jour coché" : `${tracker.count} jours cochés`;
      list.append(el("li", "", `${tracker.name} · ${checked} · plus longue série de ${daysLabel(longestStreak(tracker.days))}`));
    }
    habits.append(list);
  }
  const words = frequentWords(data.texts).map(([word, n]) => `${word} (×${n})`);
  const vocabulary = el("div");
  vocabulary.append(el("p", "cn-summary-label", "Mots fréquents"), el("p", "", words.join(" · ") || "Aucun mot à afficher"));
  host.replaceChildren(totals, mood, habits, vocabulary);
}
