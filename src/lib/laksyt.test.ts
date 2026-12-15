import { describe, expect, it } from 'vitest';
import { chipLabel, daysUntil, dueLabel, schoolDays, showNow, sortLaksyt } from './laksyt';
import type { Laksy } from './db';

const ti = new Date(2026, 11, 15, 14, 30); // tiistai 15.12.2026
const pe = new Date(2026, 11, 18, 9, 0);
const la = new Date(2026, 11, 19, 20, 0);
const l = (id: string, due?: string, done?: number, created = 0): Laksy => ({ id, text: id, created, ...(due ? { due } : {}), ...(done ? { done } : {}) });

describe('läksyt', () => {
  it('koulupäivät ohittavat viikonlopun', () => {
    expect(schoolDays(ti, 3)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
    expect(schoolDays(pe, 3)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23']);
    expect(schoolDays(la, 1)).toEqual(['2026-12-21']);
  });
  it('päivien ero kellonajasta riippumatta, myös vuodenvaihteessa ja kesäajan vaihtuessa', () => {
    expect(daysUntil('2026-12-15', ti)).toBe(0);
    expect(daysUntil('2026-12-14', ti)).toBe(-1);
    expect(daysUntil('2027-01-04', ti)).toBe(20);
    expect(daysUntil('2027-03-29', new Date(2027, 2, 27, 23, 0))).toBe(2);
  });
  it('päivän nimi', () => {
    expect(dueLabel('2026-12-15', ti)).toEqual({ text: 'tänään', late: false });
    expect(dueLabel('2026-12-16', ti)).toEqual({ text: 'huomenna', late: false });
    expect(dueLabel('2026-12-18', ti).text).toBe('pe 18.12.');
    expect(dueLabel('2026-12-14', ti)).toEqual({ text: 'myöhässä · eilen', late: true });
    expect(dueLabel('2026-12-10', ti)).toEqual({ text: 'myöhässä · to 10.12.', late: true });
  });
  it('napin nimi: huomenna vain, kun huominen on seuraava päivä', () => {
    expect(chipLabel('2026-12-16', ti)).toBe('Huomenna');
    expect(chipLabel('2026-12-21', pe)).toBe('ma 21.12.');
  });
  it('järjestys: tekemättömät päivän mukaan, päivättömät perään, tehdyt lopuksi', () => {
    const r = sortLaksyt([l('ei-pv', undefined, undefined, 1), l('tehty', '2026-12-14', 5), l('pe', '2026-12-18'), l('ke', '2026-12-16', undefined, 2), l('ke2', '2026-12-16', undefined, 3)]);
    expect(r.map((x) => x.id)).toEqual(['ke', 'ke2', 'pe', 'ei-pv', 'tehty']);
  });
  it('tänään tehty näkyy, eilen tehty ei', () => {
    expect(showNow(l('a'), ti)).toBe(true);
    expect(showNow(l('a', undefined, +new Date(2026, 11, 15, 8)), ti)).toBe(true);
    expect(showNow(l('a', undefined, +new Date(2026, 11, 14, 23)), ti)).toBe(false);
  });
});
