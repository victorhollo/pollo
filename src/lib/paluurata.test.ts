import { describe, expect, it } from 'vitest';
import type { SuunnitelmaTyo } from './db';
import { dayShort, paluuLine, paluuOf, trackDays } from '../three/paluurata';

const w = (id: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: '2026-12-28', kind: 'laske', aihe: 'A', text: 'x', ...p });

describe('paluurata', () => {
  it('päivät ja rivi', () => {
    expect(dayShort('2026-12-30')).toBe('ke 30.12.');
    expect(paluuLine('2026-12-30', '2026-12-28')).toBe('Palaa ke 30.12.');
    expect(paluuLine('2026-12-29', '2026-12-28')).toBe('Palaa huomenna, ti 29.12.');
    expect(paluuLine('2026-12-28', '2026-12-28')).toBe('Palaa vielä tänään.');
  });
  it('päivärivi kokeeseen asti', () => {
    expect(trackDays('2026-12-28', '2026-12-30', '2027-01-05')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05']);
    expect(trackDays('2026-12-28', '2026-12-30', '2027-01-02')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-02']);
    expect(trackDays('2026-12-28', '2027-01-18')).toEqual(['2026-12-28', '2026-12-29', '2026-12-31', '2027-01-04', '2027-01-18']);
  });
  it('paluu löytyy tuloksesta tai tyypistä', () => {
    const a = w('a', { tulos: 'palaa', done: 1 });
    expect(paluuOf([a, w('r', { mista: 'a', askel: 1, day: '2026-12-30' })], a)?.id).toBe('r');
    expect(paluuOf([a, w('s', { askel: 2, day: '2026-12-29' })], a)?.id).toBe('s');
    expect(paluuOf([a, w('t', { askel: 1, done: 5 })], a)).toBeUndefined();
  });
});
