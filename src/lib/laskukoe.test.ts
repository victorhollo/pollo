import { describe, expect, it } from 'vitest';
import type { Laskukoe, Suunnitelma, SuunnitelmaTyo } from './db';
import { ajat, arvio, ehdokkaat, jaljella, kaynnissa, kello, kirjattavat, oletusAika, palauta, tehtavanAnto, uusiKoe, valitse } from './laskukoe';
import { applyResult } from './suunnitelma';

const tyo = (id: string, aihe: string, text: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({
  id, day: '2026-12-20', kind: 'laske', aihe, text, taso: 0, vihkoId: 'v', blockId: 'b' + id, ans: '12 €', done: 1, ...p,
});
const q = (t: SuunnitelmaTyo) => `Tehtävä ${t.id}`;

describe('laskukoe', () => {
  it('tehtävänannosta jää pois tyypin nimi ja taso', () => {
    expect(tehtavanAnto('Lainan kuukausierä (perus): Laske erä.', 'Lainan kuukausierä')).toBe('Laske erä.');
    expect(tehtavanAnto('Korko (a) (koetaso): Laske $x$.', 'Korko (a)')).toBe('Laske $x$.');
    expect(tehtavanAnto('Muu tyyppi (Soveltava): Laske.', 'eri nimi')).toBe('Laske.');
    expect(tehtavanAnto('Tehtävä 3. Laske.', 'x')).toBe('Tehtävä 3. Laske.');
  });

  it('ehdokkaiksi vain vihkoon tehdyt, joilla on vastaus; sama rivi kerran', () => {
    const list = [
      tyo('1', 'A', 'a1'),
      tyo('2', 'A', 'a2', { ans: '' }),
      tyo('3', 'A', 'a3', { blockId: undefined }),
      tyo('4', 'B', 'b1', { kind: 'kertaa' }),
      tyo('5', 'B', 'b2', { blockId: 'b1' }),
    ];
    expect(ehdokkaat(list, q).map((e) => e.tyo.id)).toEqual(['1']);
    expect(ehdokkaat([tyo('1', 'A', 'a1')], () => null)).toEqual([]);
  });

  it('heikot ja palaavat tyypit painavat enemmän', () => {
    const list = [
      tyo('1', 'A', 'osattu', { tulos: 'osattu' }),
      tyo('2', 'A', 'vaarin', { tulos: 'palaa' }),
      { id: 'r', day: '2026-12-28', kind: 'laske' as const, aihe: 'A', text: 'vaarin', askel: 1 },
    ];
    const [a, b] = ehdokkaat(list, q);
    expect(a.paino).toBe(1);
    expect(b.paino).toBeGreaterThan(4);
  });

  it('valinta sekoittaa aiheet ja tyypit ennen toistoa', () => {
    const list = ehdokkaat([tyo('1', 'A', 'a1'), tyo('2', 'A', 'a1'), tyo('3', 'A', 'a2'), tyo('4', 'B', 'b1'), tyo('5', 'C', 'c1')], q);
    const r = valitse(list, 3, () => 0.5);
    expect(new Set(r.map((e) => e.tyo.aihe)).size).toBe(3);
    const r4 = valitse(list, 4, () => 0.5);
    expect(new Set(r4.map((e) => e.tyo.text)).size).toBe(4);
    expect(valitse(list, 8, () => 0.5)).toHaveLength(5);
  });

  it('aika lasketaan aloitushetkestä', () => {
    const k = uusiKoe(ehdokkaat([tyo('1', 'A', 'a1')], q), 40, 1000);
    expect(k.tehtavat[0]).toMatchObject({ tyoId: '1', q: 'Tehtävä 1', ans: '12 €', tyyppi: 'a1' });
    expect(jaljella(k, 1000 + 60000)).toBe(39 * 60000);
    expect(kaynnissa(k, 1000 + 40 * 60000)).toBe(false);
    expect(kaynnissa(k, 2000)).toBe(true);
    expect(kello(65000)).toBe('1.05');
    expect(kello(3600000 + 9000)).toBe('1.00.09');
    expect(ajat(6)).toEqual([35, 60, 90]);
    expect(oletusAika(4)).toBe(40);
  });

  it('vertailu: sama oikein, eri väärin, tyhjä väärin', () => {
    expect(arvio('12 €', '12 €', 'MA')).toBe('oikein');
    expect(arvio('13 €', '12 €', 'MA')).toBe('vaarin');
    expect(arvio('  ', '12 €', 'MA')).toBe('vaarin');
  });

  it('palautus arvioi kerran ja aika loppuu viimeistään loppuhetkeen', () => {
    const k: Laskukoe = { id: 'k', alku: 0, min: 10, tehtavat: [
      { tyoId: '1', q: 'x', ans: '12 €', aihe: 'A', tyyppi: 'a', taso: 0, vastaus: '12 €' },
      { tyoId: '2', q: 'y', ans: '12 €', aihe: 'A', tyyppi: 'b', taso: 1 },
    ] };
    const p = palauta(k, 'MA', 99 * 60000);
    expect(p.palautettu).toBe(10 * 60000);
    expect(p.tehtavat.map((t) => t.tulos)).toEqual(['oikein', 'vaarin']);
    expect(palauta(p, 'MA', 1)).toBe(p);
  });

  it('väärin mennyt kirjataan kerran uutena työnä ja palaa; vanha työ ja oikein mennyt eivät muutu', () => {
    const old = tyo('1', 'A', 'a', { tulos: 'osattu' });
    const ok = tyo('2', 'B', 'b', { tulos: 'osattu' });
    const s: Suunnitelma = { at: 0, exam: '2027-01-08', tyot: [old, ok] };
    const k: Laskukoe = { id: 'k', alku: 0, min: 10, palautettu: 1, tehtavat: [
      { tyoId: '1', q: 'x', ans: '1', aihe: 'A', tyyppi: 'a', taso: 1, tulos: 'vaarin' },
      { tyoId: '2', q: 'y', ans: '1', aihe: 'B', tyyppi: 'b', taso: 0, tulos: 'oikein' },
    ] };
    const { tehtavat, uudet } = kirjattavat(k, '2026-12-27', 5, () => 'uusi');
    expect(uudet).toHaveLength(1);
    expect(tehtavat[0].kirjattu).toBe('uusi');
    expect(tehtavat[1].kirjattu).toBeUndefined();
    expect(kirjattavat({ ...k, tehtavat }, '2026-12-27', 6, () => 'toinen').uudet).toEqual([]);
    const after = applyResult({ ...s, tyot: [...s.tyot, ...uudet] }, 'uusi', false, '2026-12-27');
    expect(applyResult(after, 'uusi', true, '2026-12-27')).toBe(after);
    expect(after.tyot.find((t) => t.id === 'uusi')?.tulos).toBe('palaa');
    expect(after.tyot.find((t) => t.askel && !t.done)).toMatchObject({ text: 'a', day: '2026-12-28' });
    expect(after.tyot.slice(0, 2)).toEqual([old, ok]);
  });

  it('keskeneräistä koetta ei kirjata', () => {
    const k: Laskukoe = { id: 'k', alku: 0, min: 10, tehtavat: [{ tyoId: '1', q: 'x', ans: '1', aihe: 'A', tyyppi: 'a', taso: 0, tulos: 'vaarin' }] };
    expect(kirjattavat(k, '2026-12-27', 1).uudet).toEqual([]);
  });
});
