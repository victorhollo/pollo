import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card, Data } from './db';
import { activity, answersIn, bestStreak, forecast, isNew, level, medals, remember, streak, subjectMemory, weekAnswers } from './stats';

describe('kaavion animaatio vain muuttuneelle tiedolle', () => {
  it('uusi tieto animoituu, sama tieto ei', () => {
    expect(isNew('testi', '1,2')).toBe(true);
    remember('testi', '1,2');
    expect(isNew('testi', '1,2')).toBe(false);
    expect(isNew('testi', '1,3')).toBe(true);
  });
});

const NOW = new Date(2026, 11, 15, 14, 30); // tiistai 15.12.2026
const at = (m: number, day: number, h = 12) => +new Date(2026, m - 1, day, h);
const srs = (state: number, due: number, stability = 5) => ({ due, stability, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state, last_review: due - 864e5 });
const card = (id: string, pageId: string, s: Card['srs'], x: Partial<Card> = {}): Card => ({ id, pageId, front: id, back: id, created: 0, srs: s, ...x });

function data(x: Partial<Data> = {}): Data {
  return {
    subjects: [
      { id: 's1', code: 'MAA', name: 'Matematiikka', hue: 0, created: 0 },
      { id: 's2', code: 'ENA', name: 'Englanti', hue: 0, created: 0 },
      { id: 's3', code: 'FI', name: 'Filosofia', hue: 0, created: 0 },
    ],
    modules: [
      { id: 'm1', subjectId: 's1', code: 'MAA9', name: 'a', created: 0 },
      { id: 'm2', subjectId: 's2', code: 'ENA5', name: 'b', created: 0 },
      { id: 'm3', subjectId: 's3', code: 'FI1', name: 'c', created: 0 },
    ],
    pages: [
      { id: 'p1', moduleId: 'm1', order: 0 },
      { id: 'p2', moduleId: 'm2', order: 0 },
      { id: 'p3', moduleId: 'm3', order: 0 },
      { id: 'px', moduleId: 'm1', order: 1, deleted: 1 },
    ],
    cards: [],
    log: [],
    quizzes: [],
    folders: [],
    jaksot: [],
    versions: [],
    laksyt: [],
    settings: {},
    ...x,
  } as unknown as Data;
}
const log = (...ts: number[]) => ts.map((t) => ({ cardId: 'a', at: t, rating: 3 }));

beforeEach(() => vi.useFakeTimers({ now: NOW }));
afterEach(() => vi.useRealTimers());

describe('tilastot', () => {
  it('putki: tänään lasketaan vasta, kun jotain on tehty', () => {
    const d = data({ log: log(at(12, 13), at(12, 14, 23)) });
    expect(streak(d)).toBe(2); // eilen ja toissapäivänä, tänään ei vielä
    d.log.push(...log(at(12, 15, 0)));
    expect(streak(d)).toBe(3);
    expect(streak(data({ log: log(at(12, 12)) }))).toBe(0);
    expect(streak(data({ quizzes: [{ pageId: 'p1', at: at(12, 15), right: 1, total: 2 }] }))).toBe(1);
  });
  it('putki ja pisin putki kesäajan vaihtuessa', () => {
    // kesäaika alkoi su 29.3. ja päättyi su 25.10.2026
    const d = data({ log: log(at(3, 27, 23), at(3, 28, 0), at(3, 29, 23), at(3, 30, 1), at(3, 31), at(10, 24), at(10, 25, 3), at(10, 26), at(12, 14), at(12, 15)) });
    expect(bestStreak(d)).toBe(5);
    expect(streak(d)).toBe(2);
    expect(streak(d, at(10, 26, 0) + 60e3)).toBe(3);
    expect(bestStreak(data())).toBe(0);
  });
  it('vastaukset: kortit ja visakysymykset', () => {
    const d = data({ log: log(at(12, 15), at(12, 9), at(12, 8)), quizzes: [{ pageId: 'p1', at: at(12, 10), right: 3, total: 5 }] });
    expect(answersIn(d, at(12, 9, 0), at(12, 16, 0))).toBe(7);
    expect(weekAnswers(d)).toEqual({ now: 7, before: 1 }); // 9.–15.12. ja 2.–8.12.
  });
  it('kalenteri: 16 viikkoa ma–su, tämä viikko viimeisenä', () => {
    const d = data({ log: log(at(12, 15), at(12, 15), at(8, 31)), quizzes: [{ pageId: 'p1', at: at(12, 14), right: 1, total: 4 }] });
    const w = activity(d);
    expect(w).toHaveLength(16);
    expect(w.every((x) => x.length === 7 && new Date(x[0].t).getDay() === 1)).toBe(true);
    const days = w.flat();
    expect(new Date(days[0].t)).toEqual(new Date(2026, 7, 31)); // ma 31.8.
    const today = days.find((x) => x.today)!;
    expect([new Date(today.t).getDate(), today.n, today.cards]).toEqual([15, 2, 2]);
    expect(days.find((x) => +x.t === +new Date(2026, 11, 14))).toMatchObject({ n: 4, quiz: 4, cards: 0 });
    expect(days[0].n).toBe(1);
    expect(days.filter((x) => x.future).map((x) => new Date(x.t).getDate())).toEqual([16, 17, 18, 19, 20]);
    // kesäajan vaihto ei siirrä päiviä
    expect(new Set(days.map((x) => new Date(x.t).getHours()))).toEqual(new Set([0]));
  });
  it('kalenterin tasot', () => {
    expect([0, 1, 10, 11, 30, 31, 60, 61, 500].map(level)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it('tulevat päivät: tänään kuten etusivulla, sitten kertaukset päivittäin', () => {
    const cards = [
      card('due', 'p1', srs(2, at(12, 10))), // myöhässä → tänään
      card('fresh', 'p1', srs(0, at(12, 1))), // uusi → tänään
      card('tom', 'p1', srs(2, at(12, 16, 9))),
      card('tom2', 'p2', srs(2, at(12, 16, 23)), { rev: srs(2, at(12, 18)) }), // sanakortti: kaksi suuntaa
      card('wk', 'p2', srs(2, at(12, 21, 10))),
      card('far', 'p2', srs(2, at(12, 22, 10))), // viikon ulkopuolella
      card('paused', 'p1', srs(2, at(12, 16)), { paused: 1 }),
      card('gone', 'px', srs(2, at(12, 16))), // roskakorissa
    ];
    const f = forecast(data({ cards }));
    expect(f.map((x) => x.n)).toEqual([2, 2, 0, 1, 0, 0, 1]);
    expect(f[0].today).toBe(true);
    expect(new Date(f[6].t).getDate()).toBe(21);
  });
  it('aineiden muisti: heikoin ensin, kertaamattomat viimeisinä', () => {
    const now = +NOW;
    const cards = [
      card('a', 'p1', { ...srs(2, now + 864e5, 30), last_review: now - 864e5 }),
      card('b', 'p2', { ...srs(2, now - 300 * 864e5, 0.3), last_review: now - 365 * 864e5 }),
      card('c', 'p3', srs(0, now)),
      card('d', 'p2', srs(0, now)),
    ];
    const m = subjectMemory(data({ cards }));
    expect(m.map((x) => x.s.code)).toEqual(['ENA', 'MAA', 'FI']);
    expect(m.map((x) => [x.n, x.seen])).toEqual([[2, 1], [1, 1], [1, 0]]);
    expect(m[0].mem!).toBeLessThan(0.5);
    expect(m[1].mem!).toBeGreaterThan(0.9);
    expect(m[2].mem).toBeNull();
  });
});

describe('mitalit', () => {
  it('laskee täyttyneet putket ja nykyisen putken', () => {
    const now = new Date(2026, 11, 20, 12).getTime(), day = (n: number) => new Date(2026, 11, 20 - n, 12).getTime();
    // 8 päivää putkeen nyt, sitä ennen tauko ja 31 päivän putki
    const days = [...Array.from({ length: 8 }, (_, i) => i), ...Array.from({ length: 31 }, (_, i) => i + 10)];
    const m = medals({ log: days.map((n) => ({ at: day(n) })), quizzes: [] } as never, now);
    expect(m.map((x) => [x.n, x.times, x.now])).toEqual([[7, 2, 8], [30, 1, 8], [100, 0, 8]]);
    expect(new Date(m[0].last!).getDate()).toBe(19);
  });
});
