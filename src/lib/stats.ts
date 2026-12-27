import { liveCards, type Card, type Data } from './db';
import { examExtras, itemKey, parseKey, sidesOf, srsOf, upcoming, type Upcoming } from './exam';
import { endOfDay, NEW_PER_DAY, retrievability } from './srs';
import { yoSubjects } from './yo';

const startOfDay = (t = Date.now()) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return +d;
};
/** Päivän alku n päivää myöhemmin (kalenterin mukaan, joten kesäaika ei sotke). */
const addDays = (dayStart: number, n: number) => {
  const d = new Date(dayStart);
  d.setDate(d.getDate() + n);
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
  const room = Math.max(0, (d.settings.newPerDay ?? NEW_PER_DAY) - newStartedToday(d));
  sides
    .filter((x) => x.s.state === 0 && !examMods.has(modOf.get(x.c.pageId) ?? ''))
    .sort((a, b) => isYo(a.c) - isYo(b.c) || a.c.created - b.c.created)
    .slice(0, room)
    .forEach((x) => push(itemKey(x.c, x.rev)));
  return out;
}

/** Uudet, vielä näkemättömät kortit vanhimmasta alkaen (YO-aineet ensin): "Ota 10 uutta lisää". */
export function moreNew(d: Data, filter: (c: Card) => boolean = () => true, n = 10): string[] {
  const yo = yoSubjects(d);
  const modOf = new Map(d.pages.map((p) => [p.id, p.moduleId]));
  const subOf = new Map(d.modules.map((m) => [m.id, m.subjectId]));
  const isYo = (c: Card) => (yo.has(subOf.get(modOf.get(c.pageId) ?? '') ?? '') ? 0 : 1);
  return liveCards(d)
    .filter(filter)
    .flatMap((c) => sidesOf(c).map((rev) => ({ c, rev, s: srsOf(c, rev) })))
    .filter((x) => x.s.state === 0)
    .sort((a, b) => isYo(a.c) - isYo(b.c) || a.c.created - b.c.created)
    .slice(0, n)
    .map((x) => itemKey(x.c, x.rev));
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

/** Vastaukset päivittäin (päivän alku → korttien kertaukset ja visakysymykset). */
function answersByDay(d: Data) {
  const m = new Map<number, { cards: number; quiz: number }>();
  const add = (t: number, k: 'cards' | 'quiz', n: number) => {
    const s = startOfDay(t);
    const x = m.get(s) ?? { cards: 0, quiz: 0 };
    x[k] += n;
    m.set(s, x);
  };
  for (const l of d.log) add(l.at, 'cards', 1);
  for (const q of d.quizzes) add(q.at, 'quiz', q.total);
  return m;
}

/** Days in a row with some studying, counting today only once something is done. */
export function streak(d: Data, now = Date.now()): number {
  const days = answersByDay(d);
  let t = startOfDay(now);
  if (!days.has(t)) t = addDays(t, -1);
  let n = 0;
  while (days.has(t)) (n++, (t = addDays(t, -1)));
  return n;
}

/** Pisin putki koko historiasta. */
export function bestStreak(d: Data): number {
  const days = [...answersByDay(d).keys()].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((t, i) => {
    run = i && addDays(days[i - 1], 1) === t ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export interface Mitali {
  n: 7 | 30 | 100;
  /** Montako kertaa putki on yltänyt tähän. */
  times: number;
  /** Ensimmäinen ja viimeisin saantipäivä. */
  first?: number;
  last?: number;
  /** Nykyinen putki. */
  now: number;
}

/** Putken mitalit: päivät, joina 7, 30 tai 100 päivän putki on täyttynyt. */
export function medals(d: Data, at = Date.now()): Mitali[] {
  const days = [...answersByDay(d).keys()].sort((a, b) => a - b), now = streak(d, at);
  const got: Record<number, number[]> = { 7: [], 30: [], 100: [] };
  let run = 0;
  days.forEach((t, i) => {
    run = i && addDays(days[i - 1], 1) === t ? run + 1 : 1;
    got[run]?.push(t);
  });
  return ([7, 30, 100] as const).map((n) => ({ n, times: got[n].length, first: got[n][0], last: got[n].at(-1), now }));
}

/** Vastaukset aikavälillä [from, to): kortit + visakysymykset. */
export function answersIn(d: Data, from: number, to: number): number {
  let n = 0;
  for (const l of d.log) if (l.at >= from && l.at < to) n++;
  for (const q of d.quizzes) if (q.at >= from && q.at < to) n += q.total;
  return n;
}

/** Tämän ja edellisen viikon (7 pv) vastaukset; tämä viikko = 6 edellistä päivää ja tänään. */
export function weekAnswers(d: Data, now = Date.now()) {
  const s0 = startOfDay(now);
  const end = addDays(s0, 1);
  return { now: answersIn(d, addDays(s0, -6), end), before: answersIn(d, addDays(s0, -13), addDays(s0, -6)) };
}

export interface Day {
  t: number;
  cards: number;
  quiz: number;
  n: number;
  today: boolean;
  future: boolean;
}

/** Aktiivisuuskalenteri: viikot vanhimmasta uusimpaan, jokaisessa ma–su. Viimeinen viikko on tämä viikko. */
export function activity(d: Data, weeks = 16, now = Date.now()): Day[][] {
  const by = answersByDay(d);
  const s0 = startOfDay(now);
  const dow = (new Date(s0).getDay() + 6) % 7; // ma = 0
  const first = addDays(s0, -dow - 7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => {
      const t = addDays(first, w * 7 + i);
      const x = by.get(t) ?? { cards: 0, quiz: 0 };
      return { t, ...x, n: x.cards + x.quiz, today: t === s0, future: t > s0 };
    }),
  );
}

/** Kalenterin tasot: 0 = ei mitään, 1 = 1–10, 2 = 11–30, 3 = 31–60, 4 = yli 60 vastausta. */
export const LEVELS = [1, 11, 31, 61];
export const level = (n: number) => LEVELS.filter((x) => n >= x).length;

/** Kerrattavat päivittäin: tänään sama kuin etusivulla (myös uudet kortit), sitten erääntyvät kertaukset. */
export function forecast(d: Data, days = 7, now = Date.now()): { t: number; n: number; today: boolean }[] {
  const q = todayQueue(d);
  const inToday = new Set(q.map((x) => x.key));
  const s0 = startOfDay(now);
  const out = Array.from({ length: days }, (_, i) => ({ t: addDays(s0, i), n: i ? 0 : q.length, today: !i }));
  const last = addDays(s0, days);
  for (const c of liveCards(d))
    for (const rev of sidesOf(c)) {
      const s = srsOf(c, rev);
      if (s.state === 0 || inToday.has(itemKey(c, rev)) || s.due < out[1]?.t || s.due >= last) continue;
      for (let i = days - 1; i >= 1; i--)
        if (s.due >= out[i].t) {
          out[i].n++;
          break;
        }
    }
  return out;
}

/** Reviews per day for the last 7 days, oldest first. */
export function week(d: Data): { label: string; n: number; today: boolean }[] {
  const names = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];
  const s0 = startOfDay();
  return Array.from({ length: 7 }, (_, k) => {
    const s = addDays(s0, k - 6);
    const e = addDays(s, 1);
    return { label: names[new Date(s).getDay()], n: d.log.filter((l) => l.at >= s && l.at < e).length, today: k === 6 };
  });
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

/** Kaavion animaatio vain, kun sen tieto on muuttunut edellisestä näytöstä: `isNew` renderissä, `remember` efektissä. */
const seenSig = new Map<string, string>();
export const isNew = (key: string, sig: string) => seenSig.get(key) !== sig;
export const remember = (key: string, sig: string) => void seenSig.set(key, sig);

export const plural =(n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Keskimääräinen arvioitu muistaminen (0–1) korteista, joita on kerrattu; null jos ei yhtään. */
export function memory(cards: Card[], at = Date.now()): number | null {
  const seen = cards.filter((c) => c.srs.state !== 0);
  if (!seen.length) return null;
  return seen.reduce((a, c) => a + retrievability(c.srs, at), 0) / seen.length;
}

/** Aineiden muisti heikoimmasta alkaen; aineet, joiden kortteja ei ole vielä kerrattu, viimeisinä. */
export function subjectMemory(d: Data, at = Date.now()) {
  const live = liveCards(d);
  const subOf = new Map(d.modules.map((m) => [m.id, m.subjectId]));
  const pageSub = new Map(d.pages.map((p) => [p.id, subOf.get(p.moduleId)]));
  return d.subjects
    .map((s) => {
      const cards = live.filter((c) => pageSub.get(c.pageId) === s.id);
      return { s, n: cards.length, seen: cards.filter((c) => c.srs.state !== 0).length, mem: memory(cards, at) };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => (a.mem ?? 2) - (b.mem ?? 2) || a.s.name.localeCompare(b.s.name, 'fi'));
}
