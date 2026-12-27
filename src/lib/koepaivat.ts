// Päivät kokeeseen pylväinä: montako harjoitussuunnitelman työtä kullekin päivälle on jäljellä tästä päivästä koepäivään.
import type { Suunnitelma } from './db';
import { daysUntil, isoDay, needsSpread, respread } from './suunnitelma';

export interface KoePaiva {
  day: string;
  /** töitä tälle päivälle (tehdyt mukana) */
  n: number;
  done: number;
  today: boolean;
  koe: boolean;
}

/** Väliin jääneet työt näkyvät myöhempien päivien pylväissä, kuten suunnitelmassakin. Tehty työ lasketaan tekopäivälle. */
export function koePaivat(s: Suunnitelma | undefined, exam: string, today = isoDay()): KoePaiva[] {
  if (!s || exam < today) return [];
  const tyot = (needsSpread(s, today, exam) ? respread(s, today, exam) : s).tyot.filter((t) => !t.koe && !t.yllapito && (t.done || !t.lisa));
  const days = daysUntil(today, exam);
  if (days.at(-1) !== exam) days.push(exam);
  return days.map((day) => {
    const mine = tyot.filter((t) => (t.done ? isoDay(new Date(t.done)) : t.day) === day);
    return { day, n: mine.length, done: mine.filter((t) => t.done).length, today: day === today, koe: day === exam };
  });
}
