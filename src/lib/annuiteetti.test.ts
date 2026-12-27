import { describe, expect, it } from 'vitest';
import { annuiteetti, luku, pylvaat, ryhma } from './annuiteetti';

const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);

describe('annuiteetti', () => {
  it('kuukausierät: tasaerä, ensimmäinen korko ja viimeinen erä sulkee lainan', () => {
    const l = annuiteetti(10000, 6, 12, 12)!;
    expect(l.i).toBeCloseTo(0.005, 12);
    expect(l.A).toBe(86066);
    expect(l.erat[0]).toMatchObject({ nro: 1, ennen: 1000000, korko: 5000, lyhennys: 81066, era: 86066 });
    expect(l.erat).toHaveLength(12);
    expect(l.erat.at(-1)!.jalkeen).toBe(0);
    expect(sum(l.erat.map((e) => e.lyhennys))).toBe(1000000);
    expect(l.korot).toBe(sum(l.erat.map((e) => e.korko)));
    expect(l.yhteensa).toBe(sum(l.erat.map((e) => e.era)));
    expect(l.korot).toBe(l.yhteensa - l.K);
    expect(Math.abs(l.korot - (12 * l.A - l.K))).toBeLessThanOrEqual(12);
    // kaikki paitsi viimeinen ovat täsmälleen tasaeriä, viimeinen poikkeaa enintään muutaman sentin
    expect(l.erat.slice(0, -1).every((e) => e.era === l.A)).toBe(true);
    expect(Math.abs(l.erat.at(-1)!.era - l.A)).toBeLessThanOrEqual(12);
  });

  it('korko-osuus pienenee ja lyhennys kasvaa', () => {
    const { erat } = annuiteetti(150000, 4.2, 240, 12)!;
    for (let j = 1; j < erat.length - 1; j++) {
      expect(erat[j].korko).toBeLessThanOrEqual(erat[j - 1].korko);
      expect(erat[j].lyhennys).toBeGreaterThanOrEqual(erat[j - 1].lyhennys);
      expect(erat[j].ennen).toBe(erat[j - 1].jalkeen);
    }
    expect(erat.at(-1)!.jalkeen).toBe(0);
  });

  it('kirjan esimerkki: 100 000 €, 2 %, 20 vuosierää', () => {
    const l = annuiteetti(100000, 2, 20, 1)!;
    expect(Math.abs(l.A - 611567)).toBeLessThanOrEqual(1);
    expect(l.erat[0].korko).toBe(200000);
    expect(l.erat.at(-1)!.jalkeen).toBe(0);
  });

  it('0 % korko: laina jaetaan tasan, viimeinen erä tasaa sentit', () => {
    const l = annuiteetti(100, 0, 3, 12)!;
    expect(l.A).toBe(3333);
    expect(l.erat.map((e) => e.era)).toEqual([3333, 3333, 3334]);
    expect(l.korot).toBe(0);
    expect(l.erat.at(-1)!.jalkeen).toBe(0);
  });

  it('yksi erä: laina ja yhden jakson korko', () => {
    const l = annuiteetti(1000, 12, 1, 12)!;
    expect(l.erat).toEqual([{ nro: 1, ennen: 100000, korko: 1000, lyhennys: 100000, era: 101000, jalkeen: 0 }]);
  });

  it('virheelliset luvut', () => {
    expect(annuiteetti(0, 5, 12, 12)).toBeNull();
    expect(annuiteetti(1000, -1, 12, 12)).toBeNull();
    expect(annuiteetti(1000, 5, 0, 12)).toBeNull();
    expect(annuiteetti(1000, 5, 1.5, 12)).toBeNull();
    expect(annuiteetti(1000, 5, 12, 0)).toBeNull();
    expect(annuiteetti(NaN, 5, 12, 12)).toBeNull();
    expect(annuiteetti(1000, 5, 601, 12)).toBeNull();
  });

  it('pitkä laina näytetään vuosina', () => {
    expect(ryhma(12, 12)).toBe(1);
    expect(ryhma(36, 12)).toBe(1);
    expect(ryhma(240, 12)).toBe(12);
    expect(ryhma(600, 12)).toBe(24);
    expect(ryhma(50, 1)).toBe(2);
    const l = annuiteetti(20000, 3, 40, 12)!;
    const p = pylvaat(l.erat, ryhma(40, 12));
    expect(p.map((x) => [x.from, x.to])).toEqual([[1, 12], [13, 24], [25, 36], [37, 40]]);
    expect(sum(p.map((x) => x.lyhennys))).toBe(l.K);
    expect(sum(p.map((x) => x.korko))).toBe(l.korot);
  });

  it('luku lukee pilkun ja välilyönnit', () => {
    expect(luku('3,5')).toBe(3.5);
    expect(luku('10 000')).toBe(10000);
    expect(luku('')).toBeNaN();
    expect(luku('abc')).toBeNaN();
  });
});
