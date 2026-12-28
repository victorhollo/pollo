import { prependTask, readDoc } from './vihko';
import { describe, expect, it } from 'vitest';
import type { Page, Suunnitelma, SuunnitelmaTyo } from './db';
import { sameAnswer } from './laskuaine';
import { applyResult, buildTyot, carryOver, daysUntil, dueTyot, kesken, needsSpread, nextTyo, perDay, pickTyo, readAiheet, respread, spread, taskHeading, kohdatRiveille, undoResult, varmaVaarin, yllapitoTyot } from './suunnitelma';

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

  it('oikein ilman vihjettä on osattu eikä palaa harjoitteluun, vain ylläpitoon 30 päivän päästä', () => {
    const s = applyResult(plan(w('a')), 'a', true, D);
    expect(s.tyot).toHaveLength(2);
    expect(s.tyot[0].tulos).toBe('osattu');
    expect(back(s)).toEqual([]);
    expect(s.tyot[1]).toMatchObject({ text: 'a', day: '2027-01-26', taso: 2, yllapito: 1, mista: 'a' });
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
  it('seuraava: aiheet sekaisin, palaava ja päivä voittavat', () => {
    const prev = w('p', { aihe: 'A', text: 'x', done: 5, tulos: 'osattu' });
    const s = plan(prev, w('a', { aihe: 'A', text: 'x' }), w('b', { aihe: 'A', text: 'y' }), w('c', { aihe: 'B', text: 'z' }));
    expect(nextTyo(s, E, D)?.id).toBe('c');
    // sama aihe, eri tyyppi, jos muuta ei ole
    expect(nextTyo(plan(prev, w('a', { text: 'x' }), w('b', { text: 'y' })), E, D)?.id).toBe('b');
    // palaava ensin, vaikka aihe on sama
    expect(nextTyo(plan(prev, w('a', { text: 'x', askel: 1 }), w('c', { aihe: 'B', text: 'z' })), E, D)?.id).toBe('a');
    // huomisen työ ei ohita tämän päivän työtä
    expect(nextTyo(plan(prev, w('a', { text: 'x' }), w('c', { aihe: 'B', text: 'z', day: '2026-12-28' })), E, D)?.id).toBe('a');
    // ilman edellistä järjestys säilyy
    expect(nextTyo(plan(w('a'), w('c', { aihe: 'B' })), E, D)?.id).toBe('a');
  });
  it('vihkon otsikko ei kerro tyyppiä, ellei sitä valittu itse', () => {
    expect(taskHeading(w('a', { text: 'Nykyarvo' }), 'Laske.')).toBe('Laskutehtävä (soveltava):\nLaske.');
    expect(taskHeading(w('a', { text: 'Nykyarvo' }), 'Laske.', true)).toBe('Nykyarvo (soveltava):\nLaske.');
  });
});

describe('kesken, uudelleen tehty suunnitelma ja päivän katto', () => {
  const D = '2026-12-27', E = '2027-01-08';
  const w = (id: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: D, kind: 'laske', aihe: 'A', text: id, taso: 1, ...p });
  const plan = (...tyot: SuunnitelmaTyo[]): Suunnitelma => ({ at: 0, exam: E, tyot });
  const vihko = (id: string, blocks: string[], deleted?: number) =>
    ({ id, moduleId: 'm', type: 'laskuvihko', title: 'Laskuharjoitus', body: JSON.stringify({ app: 'laskuvihko', v: 1, blocks: blocks.map((b) => ({ id: b, type: 'text', html: '' })) }), order: 0, created: 0, updated: 0, deleted }) as Page;

  it('aloitettu ja tarkistamaton avataan ennen uutta, palaava ensin', () => {
    const s = plan(w('a', { vihkoId: 'v', blockId: 'b1', day: '2026-12-20' }), w('b', { vihkoId: 'v', blockId: 'b2', askel: 1 }), w('c'));
    expect(kesken(s, [vihko('v', ['b1', 'b2'])])?.id).toBe('b');
    expect(kesken(s, [vihko('v', ['b1'])])?.id).toBe('a');
  });
  it('poistettu rivi, roskakorissa oleva vihko tai tarkistettu: jatketaan normaalisti', () => {
    const s = plan(w('a', { vihkoId: 'v', blockId: 'b1' }));
    expect(kesken(s, [vihko('v', ['x'])])).toBeNull();
    expect(kesken(s, [vihko('v', ['b1'], 5)])).toBeNull();
    expect(kesken(s, [])).toBeNull();
    expect(kesken(plan(w('a', { vihkoId: 'v', blockId: 'b1', done: 1, tulos: 'osattu' })), [vihko('v', ['b1'])])).toBeNull();
    expect(kesken(undefined, [])).toBeNull();
  });

  it('Tee uudelleen säilyttää tulokset, tasot, paluupäivät ja kesken olevat; poistuneen tyypin historia jää', () => {
    const old = plan(
      w('k', { kind: 'kertaa', aihe: 'Lainat', text: 'Kertaa', vihkoId: 'kp' }),
      w('a0', { aihe: 'Lainat', text: 'Lainan erä', taso: 0, done: 5, tulos: 'osattu' }),
      w('a1', { aihe: 'Lainat', text: 'Lainan erä', taso: 1, vihkoId: 'v', blockId: 'b' }),
      w('r', { aihe: 'Lainat', text: 'Lainan erä', taso: 0, askel: 1, day: '2026-12-30', mista: 'a0' }),
      w('g', { aihe: 'Vanha', text: 'Poistunut', taso: 0, done: 6, tulos: 'palaa' }),
      w('f', { aihe: 'Vanha', text: 'Poistunut', taso: 1 }),
    );
    const next: Suunnitelma = {
      at: 9,
      exam: E,
      tyot: [
        w('K', { kind: 'kertaa', aihe: 'lainat', text: 'Kertaa uusi' }),
        w('N0', { aihe: 'lainat', text: 'Lainan  erä.', taso: 0 }),
        w('N1', { aihe: 'lainat', text: 'Lainan erä', taso: 1 }),
        w('N2', { aihe: 'lainat', text: 'Lainan erä', taso: 2 }),
        w('U', { aihe: 'Uusi', text: 'Uusi tyyppi', taso: 0 }),
      ],
    };
    const s = carryOver(old, next);
    expect(s.tyot.map((t) => t.id)).toEqual(['r', 'g', 'k', 'a0', 'a1', 'N2', 'U']);
    expect(s.tyot.find((t) => t.id === 'r')).toMatchObject({ day: '2026-12-30', taso: 0, askel: 1 });
    expect([s.at, Object.keys(s.poistetut ?? {})]).toEqual([9, ['K', 'N0', 'N1']]);
    expect(JSON.stringify(carryOver(old, s))).toBe(JSON.stringify(s));
    expect(carryOver(undefined, next)).toBe(next);
  });
  it('kumottu paluu ei siirry uuteen suunnitelmaan', () => {
    const old = { ...plan(w('r', { askel: 1, muutettu: 5 })), poistetut: { r: 7 } };
    expect(carryOver(old, { at: 9, exam: E, tyot: [] }).tyot).toEqual([]);
  });

  it('katto päivää kohden: osatut tyypit ja loppupää pois ensin, palaava ja aloitettu jäävät', () => {
    const from = '2027-01-06';
    const list = [
      w('m0', { text: 'M', taso: 0, done: 1, tulos: 'osattu', day: '2027-01-01' }),
      w('m1', { text: 'M', taso: 1, day: '2027-01-02' }),
      w('x0', { text: 'X', taso: 0, day: '2027-01-02' }),
      w('y0', { text: 'Y', taso: 0, day: '2027-01-03' }),
      w('x1', { text: 'X', taso: 1, day: '2027-01-03' }),
      w('y1', { text: 'Y', taso: 1, day: '2027-01-04' }),
      w('s', { text: 'Z', taso: 2, day: '2027-01-04', blockId: 'b' }),
      w('x2', { text: 'X', taso: 2, day: '2027-01-05' }),
      w('r1', { text: 'Y', askel: 1, day: '2027-01-03' }),
    ];
    const out = spread(list, from, E, 3);
    expect(out.filter((t) => t.lisa).map((t) => t.id)).toEqual(['m1', 'x2']);
    for (const d of ['2027-01-06', '2027-01-07']) expect(out.filter((t) => t.day === d && !t.lisa)).toHaveLength(3);
    expect(out.find((t) => t.id === 'r1')?.day).toBe(from);
    expect(out[0]).toBe(list[0]);
    const s = { ...plan(...out), exam: E };
    expect(needsSpread(s, from, E)).toBe(false);
    expect(dueTyot(s, E, from).map((t) => t.id)).toEqual(['x0', 'y0', 'r1']);
    // lisätyö palaa, kun tilaa tulee (koe siirtyy)
    expect(spread(out, from, '2027-01-10', 3).some((t) => t.lisa)).toBe(false);
  });
  it('koe tänään, huomenna tai mennyt', () => {
    const list = [w('r1', { askel: 1, day: '2027-01-01' }), w('r2', { askel: 2, day: '2027-01-02' }), w('r3', { askel: 1, day: '2027-01-03' }), w('a', { day: '2027-01-02' })];
    const today = spread(list, E, E, 2);
    expect(today.map((t) => [t.day, !!t.lisa])).toEqual([[E, false], [E, false], ['2027-01-09', false], [E, true]]);
    const tomorrow = spread(list, '2027-01-07', E, 2);
    expect(tomorrow.map((t) => t.day)).toEqual(['2027-01-07', '2027-01-07', E, '2027-01-07']);
    expect(tomorrow[3].lisa).toBe(true);
    const past = spread(list, '2027-01-12', E, 2);
    expect(past.map((t) => t.day)).toEqual(['2027-01-12', '2027-01-12', '2027-01-13', '2027-01-02']);
    expect(past[3]).toBe(list[3]);
  });
  it('katto tulee suunnitelman tahdista', () => {
    const at = new Date(2026, 11, 27, 12).getTime();
    const n = (k: number, p: Partial<SuunnitelmaTyo> = {}) => Array.from({ length: k }, (_, i) => w('t' + i, p));
    expect(perDay({ at, exam: E, tyot: n(30) })).toBe(5);
    expect(perDay({ at, exam: E, tyot: n(72) })).toBe(6);
    expect(perDay({ at, exam: E, tyot: n(100) })).toBe(9);
    // vanhasta suunnitelmasta siirretyt tehdyt ja palaavat eivät kuulu tahtiin
    expect(perDay({ at, exam: E, tyot: [...n(30), ...n(50, { done: at - 1 }), ...n(9, { askel: 1 })] })).toBe(5);
    expect(respread({ at, exam: '2027-01-09', tyot: n(30) }, D, E).exam).toBe(E);
  });
});

describe('osattujen ylläpito ja varmuus', () => {
  const D = '2026-12-27', E = '2027-01-08';
  const w = (id: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: D, kind: 'laske', aihe: 'A', text: id, taso: 1, ...p });
  const plan = (...tyot: SuunnitelmaTyo[]): Suunnitelma => ({ at: 0, exam: E, tyot });
  const yp = (s: Suunnitelma) => s.tyot.filter((t) => t.yllapito && !t.done);

  it('osattu palaa koetasolla 30 ja sitten 90 päivän päästä, myös kokeen jälkeen', () => {
    let s = applyResult(plan(w('a')), 'a', true, D);
    const [first] = yp(s);
    expect(first).toMatchObject({ text: 'a', day: '2027-01-26', taso: 2, yllapito: 1 });
    s = applyResult(s, first.id, true, first.day);
    expect(yp(s)).toMatchObject([{ text: 'a', day: '2027-04-26', taso: 2, yllapito: 2 }]);
  });
  it('väärin mennyt ylläpito palaa tavallisesti huomenna', () => {
    let s = applyResult(plan(w('a')), 'a', true, D);
    const [first] = yp(s);
    s = applyResult(s, first.id, false, first.day);
    expect(s.tyot.filter((t) => t.askel && !t.done)).toMatchObject([{ day: '2027-01-27', askel: 1 }]);
    expect(yp(s)).toEqual([]);
  });
  it('enintään kaksi samalle päivälle, sama tyyppi vain kerran', () => {
    let s = plan(w('a'), w('b'), w('c'), w('a2', { text: 'a' }));
    for (const id of ['a', 'b', 'c', 'a2']) s = applyResult(s, id, true, D);
    expect(yp(s).map((t) => [t.text, t.day])).toEqual([['a', '2027-01-26'], ['b', '2027-01-26'], ['c', '2027-01-27']]);
  });
  it('ei päivän töitä eikä kokeen tahtia; kokeen jälkeen Seuraava tarjoaa sen', () => {
    const u = w('u', { text: 'U', taso: 2, yllapito: 1, day: '2027-01-02' });
    const s = plan(w('a'), u, w('b', { day: '2027-01-02' }));
    expect(dueTyot(s, E, '2027-01-05').map((t) => t.id)).toEqual(['a']);
    expect(needsSpread(plan(w('x', { done: 1 }), u), '2027-01-05', E)).toBe(false);
    expect(spread(s.tyot, '2027-01-05', E, 1).find((t) => t.id === 'u')).toBe(u);
    expect(perDay({ at: new Date(2026, 11, 27, 12).getTime(), exam: E, tyot: [...Array.from({ length: 30 }, (_, i) => w('t' + i)), ...Array.from({ length: 9 }, (_, i) => w('y' + i, { yllapito: 1 }))] })).toBe(5);
    expect(yllapitoTyot(s, '2027-01-05').map((t) => t.id)).toEqual(['u']);
    expect(yllapitoTyot(s, '2027-01-01')).toEqual([]);
    // ennen koetta kokeen työt ensin, kokeen jälkeen ylläpito heti palaavien jälkeen
    expect(nextTyo(s, E, '2027-01-05')?.id).not.toBe('u');
    expect(nextTyo(s, E, '2027-01-10')?.id).toBe('u');
  });
  it('Tee uudelleen säilyttää ylläpidon, tuloksen kumous poistaa sen', () => {
    const u = w('u', { text: 'U', yllapito: 1, mista: 'z', day: '2027-02-01' });
    expect(carryOver(plan(u), { at: 9, exam: E, tyot: [w('N', { text: 'U' })] }).tyot.map((t) => t.id)).toEqual(['u', 'N']);
    const s = applyResult(plan(w('a')), 'a', true, D);
    expect(undoResult(s, 'a').tyot.map((t) => t.id)).toEqual(['a']);
  });
  it('varmana väärin mennyt palaa ennen muita palaavia', () => {
    // edellinen tehtävä aiheesta B: ilman varmuutta vuorottelu valitsisi aiheen A
    let s = plan(w('p', { aihe: 'B', done: 5e12, tulos: 'osattu' }), w('a', { aihe: 'A' }), w('b', { aihe: 'B', varmuus: 'varma' }));
    s = applyResult(s, 'a', false, D);
    s = applyResult(s, 'b', false, D);
    expect([varmaVaarin(s, 'a'), varmaVaarin(s, 'b')]).toEqual([false, true]);
    expect(nextTyo(s, E, '2026-12-28')?.text).toBe('b');
    expect(nextTyo({ ...s, tyot: s.tyot.map((t) => ({ ...t, varmuus: undefined })) }, E, '2026-12-28')?.text).toBe('a');
  });
});

it('pelkät luvut ovat tehtävässä tekstiä, kaavat säilyvät', async () => {
  const { luvutTekstiksi } = await import('./suunnitelma');
  expect(luvutTekstiksi('termi on $12$ ja $1{,}5$ ja $40\\,000$ €, $a_2 = 6$, $3$ ja $x$, $$5$$')).toBe('termi on 12 ja 1,5 ja 40 000 €, $a_2 = 6$, 3 ja $x$, $$5$$');
});

describe('tehtävä vihkossa', () => {
  it('kohdat omille riveille, tavallinen teksti ennallaan', () => {
    expect(kohdatRiveille('Laske: a) 1 + 1. b) 2 + 2.')).toBe('Laske:\na) 1 + 1.\nb) 2 + 2.');
    expect(kohdatRiveille('Funktio f(a) on 2. Laske f(b) nyt.')).toBe('Funktio f(a) on 2. Laske f(b) nyt.');
  });
  it('lihavoitu otsikko ja Oma vastaus -rivi', () => {
    const eka = prependTask('', 'Laskutehtävä (perus):\nVanha.'), toka = prependTask(eka.body, 'Laskutehtävä (perus):\nUusi.');
    const bl = readDoc(toka.body)!.blocks;
    expect(bl[0].html).toBe('<b>Laskutehtävä (perus):</b><br>Uusi.');
    expect(bl.length).toBe(7);
    expect(bl[3].html).toContain('<b>Aiemmat tehtävät</b>');
    const kolmas = readDoc(prependTask(toka.body, 'Laskutehtävä (perus):\nKolmas.').body)!.blocks;
    expect(kolmas.map((b) => b.html).filter((h) => h?.includes('Aiemmat')).length).toBe(1);
    expect(readDoc(eka.body)!.blocks.length).toBe(3);
    expect(bl[2].html).toBe('<b>Oma vastaus:</b> ');
  });
});
