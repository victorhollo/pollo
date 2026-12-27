import { describe, expect, it } from 'vitest';
import type { Palautus, Suunnitelma, SuunnitelmaTyo } from './db';
import { aiheVaihtoehdot, EHDOTUS, fmtPisteet, kirjattava, kirjaus, luePisteet, menetetty, muutaTehtava, paluuTyo, SYYT, uusiPalautus, yhteenveto } from './palautus';
import { applyResult } from './suunnitelma';

const tyo = (id: string, aihe: string, text: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: '2026-12-20', kind: 'laske', aihe, text, taso: 1, ...p });
const plan = (tyot: SuunnitelmaTyo[]): Suunnitelma => ({ at: 1, exam: '2027-01-10', tyot });
let n = 0;
const id = () => 'id' + ++n;

describe('kokeen palautus', () => {
  it('uusi palautus: annettu määrä tyhjiä tehtäviä, rajojen sisällä', () => {
    expect(uusiPalautus(5, 1, id).tehtavat).toHaveLength(5);
    expect(uusiPalautus(0, 1, id).tehtavat).toHaveLength(1);
    expect(uusiPalautus(999, 1, id).tehtavat).toHaveLength(40);
    expect(uusiPalautus(3, 1, id).tehtavat[0]).toEqual({ id: expect.any(String) });
  });

  it('pisteet pilkulla tai pisteellä, tyhjä ja kelvoton erikseen', () => {
    expect(luePisteet('4,5')).toBe(4.5);
    expect(luePisteet(' 12 ')).toBe(12);
    expect(luePisteet('3.25')).toBe(3.25);
    expect(luePisteet('')).toBeUndefined();
    expect(luePisteet('4,')).toBe(4);
    expect(luePisteet(',5')).toBeNull();
    expect(luePisteet('-1')).toBeNull();
    expect(luePisteet('a')).toBeNull();
    expect(fmtPisteet(4.5)).toBe('4,5');
    expect(fmtPisteet(undefined)).toBe('');
  });

  it('yhteenveto: summat, prosentti, syyt suurin ensin, syyttömät erikseen', () => {
    const v = yhteenveto([
      { id: 'a', p: 6, max: 6 },
      { id: 'b', p: 2, max: 6, syy: 'huolimaton' },
      { id: 'c', p: 0, max: 12, syy: 'menetelma' },
      { id: 'd', p: 3.5, max: 6, syy: 'huolimaton' },
      { id: 'e', p: 4, max: 6 },
      { id: 'f', p: 3 }, // maksimi puuttuu: ei mukana
    ]);
    expect(v.saatu).toBe(15.5);
    expect(v.max).toBe(36);
    expect(v.pct).toBe(43);
    expect(v.syyt).toEqual([
      { syy: 'menetelma', pisteet: 12 },
      { syy: 'huolimaton', pisteet: 6.5 },
    ]);
    expect(v.ilmanSyyta).toBe(2);
    expect(v.suurin).toBe('menetelma');
  });

  it('tyhjä palautus: ei prosenttia eikä suurinta syytä; yli maksimin ei kasvata summaa', () => {
    expect(yhteenveto([{ id: 'a' }])).toEqual({ saatu: 0, max: 0, pct: null, syyt: [], ilmanSyyta: 0 });
    expect(yhteenveto([{ id: 'a', p: 8, max: 6 }]).saatu).toBe(6);
    expect(menetetty({ id: 'a', p: 8, max: 6 })).toBe(0);
  });

  it('jokaisella syyllä on nimi ja ehdotus', () => {
    for (const [s, nimi] of SYYT) {
      expect(nimi).toBeTruthy();
      expect(EHDOTUS[s]).toBeTruthy();
    }
  });

  it('aiheet suunnitelmasta kerran, kirjainkoosta riippumatta', () => {
    const s = plan([tyo('1', 'Korko', 'Koronkorko'), tyo('2', 'korko', 'Laina'), { ...tyo('3', 'Indeksi', 'Kertaa'), kind: 'kertaa' }]);
    expect(aiheVaihtoehdot(s)).toEqual(['Korko', 'Koronkorko', 'Laina', 'Indeksi']);
    expect(aiheVaihtoehdot(undefined)).toEqual([]);
  });

  it('paluu: suunnitelman tyyppi ja sivu, vapaa aihe omana tyyppinään', () => {
    const s = plan([tyo('1', 'Korko', 'Koronkorko', { pageId: 'p1' }), { ...tyo('2', 'Indeksi', 'Kertaa indeksit', { pageId: 'p2' }), kind: 'kertaa' }]);
    expect(paluuTyo(s, { id: 'a', aihe: 'koronkorko' }, 'x', '2026-12-28', 5)).toEqual({ id: 'x', day: '2026-12-28', kind: 'laske', aihe: 'Korko', text: 'Koronkorko', taso: 0, pageId: 'p1', muutettu: 5 });
    expect(paluuTyo(s, { id: 'a', aihe: 'Indeksi' }, 'x', '2026-12-28', 5)).toMatchObject({ aihe: 'Indeksi', text: 'Indeksi', pageId: 'p2' });
    const vapaa = paluuTyo(s, { id: 'a', aihe: ' Runoanalyysi ' }, 'x', '2026-12-28', 5);
    expect(vapaa).toMatchObject({ aihe: 'Runoanalyysi', text: 'Runoanalyysi' });
    expect(vapaa.pageId).toBeUndefined();
  });

  it('kirjaus suunnitelmaan vain kerran ja vain väärin menneestä, jolla on aihe', () => {
    const p: Palautus = { at: 1, tehtavat: [{ id: 'a', p: 1, max: 6, aihe: 'Koronkorko' }, { id: 'b', p: 6, max: 6, aihe: 'Laina' }, { id: 'c', p: 0, max: 6 }] };
    const s = plan([tyo('1', 'Korko', 'Koronkorko')]);
    const r = kirjaus(p, 'a', s, '2026-12-28', 5, () => 'uusi')!;
    expect(r.tyoId).toBe('uusi');
    expect(r.palautus.tehtavat[0].kirjattu).toBe('uusi');
    expect(r.suunnitelma.tyot.map((t) => t.id)).toEqual(['1', 'uusi']);
    // ladattu uudelleen: sama tehtävä ei kirjaudu toista kertaa
    expect(kirjaus(r.palautus, 'a', r.suunnitelma, '2026-12-28', 6)).toBeNull();
    expect(kirjaus(p, 'b', s, '2026-12-28', 5)).toBeNull();
    expect(kirjaus(p, 'c', s, '2026-12-28', 5)).toBeNull();
    expect(kirjaus(p, 'a', undefined, '2026-12-28', 5)).toBeNull();
    expect(kirjattava(p.tehtavat[0])).toBe(true);
  });

  it('kirjattu työ väärin: suunnitelma tuo tyypin takaisin huomenna', () => {
    const p: Palautus = { at: 1, tehtavat: [{ id: 'a', p: 1, max: 6, aihe: 'Koronkorko' }] };
    const r = kirjaus(p, 'a', plan([tyo('1', 'Korko', 'Koronkorko')]), '2026-12-28', 5, () => 'uusi')!;
    const s = applyResult(r.suunnitelma, r.tyoId, false, '2026-12-28');
    const back = s.tyot.find((t) => t.mista === 'uusi')!;
    expect(back).toMatchObject({ askel: 1, day: '2026-12-29', text: 'Koronkorko' });
  });

  it('muutos poistaa tyhjät kentät eikä koske muihin', () => {
    const p: Palautus = { at: 1, tehtavat: [{ id: 'a', p: 1, max: 6, syy: 'aika' }, { id: 'b' }] };
    const q = muutaTehtava(p, 'a', { syy: undefined, p: 2 }, 9);
    expect(q.tehtavat).toEqual([{ id: 'a', p: 2, max: 6 }, { id: 'b' }]);
    expect(q.muutettu).toBe(9);
    expect(p.tehtavat[0].syy).toBe('aika');
  });
});
