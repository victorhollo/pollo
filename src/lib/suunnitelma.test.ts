import { describe, expect, it } from 'vitest';
import type { Suunnitelma, SuunnitelmaTyo } from './db';
import { sameAnswer } from './laskuaine';
import { applyResult, buildTyot, daysUntil, dueTyot, needsSpread, nextTyo, pickTyo, readAiheet, spread, undoResult } from './suunnitelma';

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

describe('tulokset ja paluu', () => {
  const D = '2026-12-27', E = '2027-01-08';
  const w = (id: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: D, kind: 'laske', aihe: 'A', text: id, taso: 1, ...p });
  const plan = (...tyot: SuunnitelmaTyo[]): Suunnitelma => ({ at: 0, exam: E, tyot });
  const back = (s: Suunnitelma) => s.tyot.filter((t) => t.askel && !t.done);

  it('oikein ilman vihjettä on osattu eikä palaa', () => {
    const s = applyResult(plan(w('a')), 'a', true, D);
    expect(s.tyot).toHaveLength(1);
    expect(s.tyot[0].tulos).toBe('osattu');
  });
  it('virhe tai vihje palauttaa huomenna, virhe askelta helpompana', () => {
    expect(back(applyResult(plan(w('a')), 'a', false, D))).toMatchObject([{ day: '2026-12-28', askel: 1, taso: 0, text: 'a' }]);
    expect(back(applyResult(plan(w('a', { apu: true })), 'a', true, D))).toMatchObject([{ day: '2026-12-28', taso: 1 }]);
  });
  it('korjaus ei muuta ensimmäistä tulosta', () => {
    const s = applyResult(plan(w('a')), 'a', false, D);
    expect(applyResult(s, 'a', true, D)).toBe(s);
  });
  it('palaava harvenee, nousee tasolla ja ehtii ennen koetta', () => {
    let s = applyResult(plan(w('a')), 'a', false, D);
    const days = [];
    for (let i = 0; i < 4; i++) {
      const [t] = back(s);
      days.push([t.day, t.taso]);
      s = applyResult(s, t.id, true, t.day);
    }
    expect(days).toEqual([['2026-12-28', 0], ['2026-12-31', 1], ['2027-01-07', 2], ['2027-01-28', 2]]);
    expect(back(s)).toEqual([]);
  });
  it('sama tyyppi ei kasaudu', () => {
    let s = applyResult(plan(w('a'), w('b', { text: 'a' })), 'a', false, D);
    s = applyResult(s, 'b', false, D);
    expect(back(s)).toHaveLength(1);
  });
  it('virheellinen tehtävä ei vaikuta', () => {
    const s = undoResult(applyResult(plan(w('a', { blockId: 'x' })), 'a', false, D), 'a');
    expect(s.tyot).toHaveLength(1);
    expect(s.tyot[0]).toMatchObject({ id: 'a', done: undefined, tulos: undefined, blockId: undefined });
  });
  it('päivän laskut: kokeen jälkeen vain palaavat', () => {
    const s = plan(w('a'), w('b', { askel: 1, day: '2027-01-12' }), w('c', { day: '2027-01-02' }));
    expect(dueTyot(s, E, D).map((t) => t.id)).toEqual(['a']);
    expect(dueTyot(s, E, '2027-01-13').map((t) => t.id)).toEqual(['b']);
    expect(needsSpread({ ...s, tyot: spread(s.tyot, '2027-01-13', E) }, '2027-01-13', E)).toBe(false);
  });
  it('seuraava: palaava ensin, lopuksi vähiten laskettu; oma valinta', () => {
    const s = plan(w('a'), w('b', { askel: 1 }), w('c', { blockId: 'x' }));
    expect(nextTyo(s, E, D)?.id).toBe('b');
    const all = plan(w('a', { done: 1 }), w('a2', { text: 'a', done: 1 }), w('c', { done: 1, tulos: 'osattu' }));
    expect(nextTyo(all, E, D)).toMatchObject({ text: 'c', taso: 2 });
    expect(pickTyo(s, 'a', 1, D)?.id).toBe('a');
    expect(pickTyo(s, 'a', 2, D)).toMatchObject({ text: 'a', taso: 2 });
  });
});

it('pelkät luvut ovat tehtävässä tekstiä, kaavat säilyvät', async () => {
  const { luvutTekstiksi } = await import('./suunnitelma');
  expect(luvutTekstiksi('termi on $12$ ja $1{,}5$ ja $40\\,000$ €, $a_2 = 6$, $3$ ja $x$, $$5$$')).toBe('termi on 12 ja 1,5 ja 40 000 €, $a_2 = 6$, 3 ja $x$, $$5$$');
});
