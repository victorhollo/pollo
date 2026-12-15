// Läksyt: mihin mennessä tehtävä pitää olla tehty, miten päivä kerrotaan ja missä järjestyksessä läksyt näytetään.
import type { Laksy } from './db';

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (t: Date) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const dayStart = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate());
/** "pe 18.12." */
export const shortDay = (iso: string) => dateOf(iso).toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric' });

/** Seuraavat n koulupäivää (ma–pe) päivän `from` jälkeen. */
export function schoolDays(from: Date, n: number): string[] {
  const out: string[] = [];
  const t = dayStart(from);
  while (out.length < n) {
    t.setDate(t.getDate() + 1);
    if (t.getDay() !== 0 && t.getDay() !== 6) out.push(isoOf(t));
  }
  return out;
}

/** Montako päivää tästä päivästä päivään `due` (eilen = -1). */
export const daysUntil = (due: string, now = new Date()) => Math.round((+dateOf(due) - +dayStart(now)) / 864e5);

/** Päivä listassa: "tänään", "huomenna", "pe 18.12." tai myöhässä. */
export function dueLabel(due: string, now = new Date()): { text: string; late: boolean } {
  const n = daysUntil(due, now);
  if (n < 0) return { text: `myöhässä · ${n === -1 ? 'eilen' : shortDay(due)}`, late: true };
  return { text: n === 0 ? 'tänään' : n === 1 ? 'huomenna' : shortDay(due), late: false };
}

/** Päivän nappi lisäysikkunassa: "Huomenna" tai "to 17.12.". */
export const chipLabel = (due: string, now = new Date()) => (daysUntil(due, now) === 1 ? 'Huomenna' : shortDay(due));

/** Tekemättömät ensin päivän mukaan (päivättömät niiden perään), tehdyt viimeisinä. */
export function sortLaksyt(list: Laksy[]): Laksy[] {
  const key = (l: Laksy) => l.due ?? '9999-99-99';
  return [...list].sort((a, b) => Number(!!a.done) - Number(!!b.done) || key(a).localeCompare(key(b)) || a.created - b.created);
}

/** Näkyvissä ovat tekemättömät ja tänään tehdyt. Aiemmin tehdyt pysyvät tallessa. */
export const showNow = (l: Laksy, now = new Date()) => !l.done || l.done >= +dayStart(now);
