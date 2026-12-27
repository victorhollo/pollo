import { describe, expect, it } from 'vitest';
import type { Suunnitelma, SuunnitelmaTyo } from './db';
import { koePaivat } from './koepaivat';

const T = '2026-12-28', E = '2027-01-01';
const w = (id: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: T, kind: 'laske', aihe: 'A', text: id, taso: 0, ...p });
const plan = (...tyot: SuunnitelmaTyo[]): Suunnitelma => ({ at: 0, exam: E, tyot });
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();

describe('päivät kokeeseen', () => {
  it('yksi pylväs päivää kohden koepäivään asti, tehdyt tekopäivälle', () => {
    const s = plan(w('a'), w('b', { done: at(2026, 12, 28) }), w('c', { day: '2026-12-30' }), w('d', { day: '2026-12-31' }), w('e', { day: '2026-12-29', lisa: true }), w('f', { day: '2026-12-20', done: at(2026, 12, 20) }));
    expect(koePaivat(s, E, T)).toEqual([
      { day: '2026-12-28', n: 2, done: 1, today: true, koe: false },
      { day: '2026-12-29', n: 0, done: 0, today: false, koe: false },
      { day: '2026-12-30', n: 1, done: 0, today: false, koe: false },
      { day: '2026-12-31', n: 1, done: 0, today: false, koe: false },
      { day: '2027-01-01', n: 0, done: 0, today: false, koe: true },
    ]);
  });
  it('väliin jäänyt työ näkyy myöhemmällä päivällä', () => {
    const p = koePaivat(plan(w('a', { day: '2026-12-26' }), w('b', { day: '2026-12-29' })), E, T);
    expect(p.reduce((a, x) => a + x.n, 0)).toBe(2);
    expect(p.every((x) => !x.koe || x.n === 0)).toBe(true);
  });
  it('koe tänään: yksi pylväs; koe ohi tai ei suunnitelmaa: ei pylväitä', () => {
    expect(koePaivat(plan(w('a')), T, T)).toEqual([{ day: T, n: 1, done: 0, today: true, koe: true }]);
    expect(koePaivat(plan(w('a')), '2026-12-27', T)).toEqual([]);
    expect(koePaivat(undefined, E, T)).toEqual([]);
  });
});
