import { liveCards, type Card, type Data } from './db';
import { endOfDay, NEW_PER_DAY, retrievability } from './srs';

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const startOfDay = (t = Date.now()) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return +d;
};

/** New cards already started today (their first review was today). */
function newStartedToday(d: Data): number {
  const first = new Map<string, number>();
  for (const l of d.log) if (!first.has(l.cardId)) first.set(l.cardId, l.at);
  const s0 = startOfDay();
  let n = 0;
  for (const t of first.values()) if (t >= s0) n++;
  return n;
}

/** Today's queue: cards due today, then new cards up to the daily limit. */
export function todayQueue(d: Data, filter: (c: Card) => boolean = () => true): Card[] {
  const until = endOfDay();
  const cards = liveCards(d).filter(filter);
  const due = cards.filter((c) => c.srs.state !== 0 && c.srs.due <= until).sort((a, b) => a.srs.due - b.srs.due);
  const room = Math.max(0, NEW_PER_DAY - newStartedToday(d));
  const fresh = cards.filter((c) => c.srs.state === 0).sort((a, b) => a.created - b.created).slice(0, room);
  return [...due, ...fresh];
}

export function cardCounts(cards: Card[]) {
  const until = endOfDay();
  let fresh = 0, learning = 0, known = 0, due = 0;
  for (const c of cards) {
    if (c.srs.state === 0) fresh++;
    else if (c.srs.state === 2 && c.srs.stability >= 21) known++;
    else learning++;
    if (c.srs.state !== 0 && c.srs.due <= until) due++;
  }
  return { fresh, learning, known, due, total: cards.length };
}

export function cardStatus(c: Card): 'new' | 'due' | 'learn' | 'know' {
  if (c.srs.state === 0) return 'new';
  if (c.srs.due <= endOfDay()) return 'due';
  return c.srs.state === 2 && c.srs.stability >= 21 ? 'know' : 'learn';
}

function activeDays(d: Data): Set<string> {
  const s = new Set<string>();
  for (const l of d.log) s.add(dayKey(l.at));
  for (const q of d.quizzes) s.add(dayKey(q.at));
  return s;
}

/** Days in a row with some studying, counting today only once something is done. */
export function streak(d: Data): number {
  const days = activeDays(d);
  let n = 0;
  let t = Date.now();
  if (!days.has(dayKey(t))) t -= 864e5;
  while (days.has(dayKey(t))) {
    n++;
    t -= 864e5;
  }
  return n;
}

/** Reviews per day for the last 7 days, oldest first. */
export function week(d: Data): { label: string; n: number; today: boolean }[] {
  const names = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const s = startOfDay(Date.now() - i * 864e5);
    const e = s + 864e5;
    out.push({ label: names[new Date(s).getDay()], n: d.log.filter((l) => l.at >= s && l.at < e).length, today: i === 0 });
  }
  return out;
}

export function reviewedToday(d: Data): number {
  const s0 = startOfDay();
  return d.log.filter((l) => l.at >= s0).length;
}

export function daysTo(date?: string): number | null {
  if (!date) return null;
  const [y, m, dd] = date.split('-').map(Number);
  return Math.round((+new Date(y, m - 1, dd) - startOfDay()) / 864e5);
}

export function examLabel(date?: string): string | null {
  const n = daysTo(date);
  if (n === null || n < 0) return null;
  return n === 0 ? 'Koe tänään' : n === 1 ? 'Koe huomenna' : `Koe ${n} pv päästä`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Keskimääräinen arvioitu muistaminen (0–1) korteista, joita on kerrattu; null jos ei yhtään. */
export function memory(cards: Card[], at = Date.now()): number | null {
  const seen = cards.filter((c) => c.srs.state !== 0);
  if (!seen.length) return null;
  return seen.reduce((a, c) => a + retrievability(c.srs, at), 0) / seen.length;
}
