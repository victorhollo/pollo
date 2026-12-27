import { describe, expect, it } from 'vitest';
import { buildTyot, daysUntil, needsSpread, readAiheet, sameAnswer, spread } from './suunnitelma';

const aihe = (nimi: string, n: number) => ({ nimi, kertaa: 'k', tyypit: Array.from({ length: n }, (_, i) => ({ nimi: `${nimi}${i}`, paino: 1 + (i % 3) })) });

describe('harjoitussuunnitelma', () => {
  it('päivät loppuvat koetta edeltävään päivään, myös vuodenvaihteen yli', () => {
    const d = daysUntil('2026-12-27', '2027-01-08');
    expect([d.length, d[0], d.at(-1)]).toEqual([12, '2026-12-27', '2027-01-07']);
    expect(daysUntil('2027-01-08', '2027-01-08')).toEqual(['2027-01-08']);
  });
  it('jokainen tyyppi on mukana perustasolla ja päivät täyttyvät tasaisesti', () => {
    const t = buildTyot([aihe('a', 4), aihe('b', 5), aihe('c', 5)], '2026-12-27', '2027-01-08');
    expect(t.filter((x) => x.taso === 0)).toHaveLength(14);
    expect(t.length).toBe(17 + 28);
    const per = daysUntil('2026-12-27', '2027-01-08').map((d) => t.filter((x) => x.day === d).length);
    expect(Math.max(...per) - Math.min(...per)).toBeLessThanOrEqual(1);
  });
  it('kiireessä perustaso jää, vaikeammat karsitaan', () => {
    const t = buildTyot([aihe('a', 9)], '2027-01-07', '2027-01-08');
    expect(t).toHaveLength(10);
    expect(t.every((x) => !x.taso)).toBe(true);
  });
  it('väliin jääneet siirtyvät, tehdyt pysyvät', () => {
    const t = buildTyot([aihe('a', 3)], '2026-12-27', '2027-01-08');
    t[0].done = 1;
    expect(needsSpread({ at: 0, exam: '2027-01-08', tyot: t }, '2027-01-05', '2027-01-08')).toBe(true);
    const s = spread(t, '2027-01-05', '2027-01-08');
    expect(s[0].day).toBe('2026-12-27');
    expect(s.slice(1).every((x) => x.day >= '2027-01-05' && x.day < '2027-01-08')).toBe(true);
    expect(needsSpread({ at: 0, exam: '2027-01-08', tyot: s }, '2027-01-05', '2027-01-08')).toBe(false);
  });
  it('tekoälyn vastauksesta kelpaavat vain ehjät aiheet', () => {
    const a = readAiheet({ aiheet: [{ nimi: 'Korko', sivu: 1, tyypit: [{ nimi: 'Nykyarvo', paino: 9 }, null, 'Lainan erä'] }, { nimi: 'X', sivu: 7, tyypit: [] }, null] }, [{ id: 'p1' }]);
    expect(a).toEqual([{ nimi: 'Korko', kertaa: expect.any(String), pageId: 'p1', tyypit: [{ nimi: 'Nykyarvo', paino: 3 }, { nimi: 'Lainan erä', paino: 2 }] }]);
    expect(readAiheet({}, [])).toEqual([]);
  });
  it('vertaa vastauksia', () => {
    expect(sameAnswer('$1\\,234{,}56$ €', 'noin 1234,6 euroa')).toBe(true);
    expect(sameAnswer('12 000 €', '12000 €')).toBe(true);
    expect(sameAnswer('1102,50 €', '1100 €')).toBe(false);
    expect(sameAnswer('120 €', '126 €')).toBe(false);
    expect(sameAnswer('a) 5 b) 7', 'a) 5 b) 9')).toBe(false);
    expect(sameAnswer('5 %', 'ei ratkea')).toBe(false);
  });
});
