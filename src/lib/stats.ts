import { liveCards, type Card, type Data } from './db';
import { examExtras, itemKey, parseKey, sidesOf, srsOf, upcoming, type Upcoming } from './exam';
import { endOfDay, NEW_PER_DAY, retrievability } from './srs';
import { yoSubjects } from './yo';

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

export interface QItem {
  key: string;
  card: Card;
  rev: boolean;
  exam?: Upcoming;
}

/** Tämän päivän kertaus: lähestyvien kokeiden kortit ensin (ks. exam.ts), sitten erääntyneet ja uudet päivän rajaan asti. */
export function todayQueue(d: Data, filter: (c: Card) => boolean = () => true): QItem[] {
  const until = endOfDay();
  const cards = liveCards(d).filter(filter);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const modOf = new Map(d.pages.map((p) => [p.id, p.moduleId]));
  const out: QItem[] = [];
  const seen = new Set<string>();
  const push = (key: string, exam?: Upcoming) => {
    const { id, rev } = parseKey(key);
    const card = byId.get(id);
    if (!card || seen.has(key)) return;
    seen.add(key);
    out.push({ key, card, rev, exam });
  };
  const sides = cards.flatMap((c) => sidesOf(c).map((rev) => ({ c, rev, s: srsOf(c, rev) })));
  // YO-aineiden kortit ensin (sekä erääntyneet että uudet), jos kertaus jää kesken
  const yo = yoSubjects(d);
  const subOf = new Map(d.modules.map((m) => [m.id, m.subjectId]));
  const isYo = (c: Card) => (yo.has(subOf.get(modOf.get(c.pageId) ?? '') ?? '') ? 0 : 1);
  const due = sides.filter((x) => x.s.state !== 0 && x.s.due <= until).sort((a, b) => isYo(a.c) - isYo(b.c) || a.s.due - b.s.due);
  const ups = upcoming(d);
  for (const u of ups) {
    due.filter((x) => modOf.get(x.c.pageId) === u.m.id).forEach((x) => push(itemKey(x.c, x.rev), u));
    const x = examExtras(d, u, filter);
    [...x.review, ...x.fresh].forEach((k) => push(k, u));
  }
  due.forEach((x) => push(itemKey(x.c, x.rev)));
  const examMods = new Set(ups.map((u) => u.m.id));
  const room = Math.max(0, NEW_PER_DAY - newStartedToday(d));
  sides
    .filter((x) => x.s.state === 0 && !examMods.has(modOf.get(x.c.pageId) ?? ''))
    .sort((a, b) => isYo(a.c) - isYo(b.c) || a.c.created - b.c.created)
    .slice(0, room)
    .forEach((x) => push(itemKey(x.c, x.rev)));
  return out;
}

/** Arvio minuuteista: noin 25 s korttia kohden. */
export const minutesFor = (n: number) => (n ? Math.max(1, Math.round(n * 0.4)) : 0);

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
