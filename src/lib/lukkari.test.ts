import { describe, expect, it } from 'vitest';
import type { Data, Lukkari, Module } from './db';
import { fmtTime, lessonGuess, lessonNow, nextLessonDay, nextSlotTimes, palkinModuuli, parseTime, tunnitOn } from './lukkari';

const lk: Lukkari = {
  slots: [
    { id: 'a', start: '08:15', end: '09:30' },
    { id: 'b', start: '09:45', end: '11:00' },
    { id: 'c', start: '11:45', end: '13:00' },
  ],
  // ti: palkki 1, 2, 4 · ke: 3 · to: 1 · pe: ei mitään
  cells: { '2:a': 1, '2:b': 2, '2:c': 4, '3:c': 3, '4:b': 1 },
};
const mod = (id: string, palkki: number, x: Partial<Module> = {}): Module => ({ id, subjectId: 's', code: id.toUpperCase(), name: id, jakso: '2026-2', palkki, created: 0, ...x }) as Module;
const data = (modules: Module[], jaksot: Data['jaksot'] = []) => ({ modules, jaksot, settings: { current: '2026-2', lukkari: lk } }) as unknown as Data;
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m); // 15.12.2026 on tiistai

describe('lukujärjestys', () => {
  it('aika monessa muodossa', () => {
    expect(parseTime('8.15')).toBe('08:15');
    expect(parseTime('08:15')).toBe('08:15');
    expect(parseTime('815')).toBe('08:15');
    expect(parseTime(' 14 ')).toBe('14:00');
    expect(parseTime('1415')).toBe('14:15');
    expect(parseTime('24.00')).toBeNull();
    expect(parseTime('8.75')).toBeNull();
    expect(parseTime('kahdeksan')).toBeNull();
    expect(fmtTime('08:05')).toBe('8.05');
  });
  it('uusi rivi edellisen jälkeen', () => {
    expect(nextSlotTimes(undefined)).toEqual({ start: '08:15', end: '09:30' });
    expect(nextSlotTimes(lk)).toEqual({ start: '13:15', end: '14:30' });
  });
  it('päivän tunnit järjestyksessä, viikonloppuna ei tunteja', () => {
    expect(tunnitOn(lk, at(15, 10)).map((t) => t.palkki)).toEqual([1, 2, 4]);
    expect(tunnitOn(lk, at(18, 10))).toEqual([]);
    expect(tunnitOn(lk, at(19, 10))).toEqual([]);
    expect(tunnitOn(undefined, at(15, 10))).toEqual([]);
  });
  it('tunti nyt, seuraava ja edellinen; hyppytunti ohitetaan', () => {
    const d = data([mod('maa9', 1), mod('ena5', 2)]); // palkissa 4 ei moduulia
    const a = lessonNow(d, at(15, 8, 30));
    expect([a.cur?.m.id, a.next?.m.id, a.prev]).toEqual(['maa9', 'ena5', undefined]);
    const b = lessonNow(d, at(15, 9, 35));
    expect([b.cur, b.next?.m.id, b.prev?.m.id, b.since, b.until]).toEqual([undefined, 'ena5', 'maa9', 5, 10]);
    const c = lessonNow(d, at(15, 12, 0));
    expect([c.cur, c.next, c.prev?.m.id]).toEqual([undefined, undefined, 'ena5']);
  });
  it('arvaus uudelle sivulle', () => {
    const d = data([mod('maa9', 1), mod('ena5', 2)]);
    expect(lessonGuess(d, at(15, 9))).toMatchObject({ m: { id: 'maa9' }, tag: 'tunnilla nyt' });
    expect(lessonGuess(d, at(15, 9, 40))).toMatchObject({ m: { id: 'maa9' }, tag: 'äsken tunnilla' });
    expect(lessonGuess(d, at(15, 8, 5))).toMatchObject({ m: { id: 'maa9' }, tag: 'tunti alkaa pian' });
    expect(lessonGuess(d, at(15, 7))).toBeUndefined();
    expect(lessonGuess(d, at(15, 11, 30))).toBeUndefined();
  });
  it('puoliskot samassa palkissa: koe mennyt → toinen puolisko', () => {
    const d = data([mod('maa9', 1, { half: 1, examDate: '2026-12-10' }), mod('maa10', 1, { half: 2 })]);
    expect(palkinModuuli(d, 1, at(15, 9))?.id).toBe('maa10');
    expect(palkinModuuli(d, 1, at(9, 9))?.id).toBe('maa9');
  });
  it('ensi tunti: seuraava päivä, jolla palkin tunti on', () => {
    const d = data([mod('maa9', 1), mod('fi1', 3), mod('x', 7), mod('old', 1, { jakso: '2026-1' })]);
    expect(nextLessonDay(d, d.modules[0], at(15, 9))).toBe('2026-12-17'); // ti → to
    expect(nextLessonDay(d, d.modules[0], at(17, 9))).toBe('2026-12-22'); // to → ensi ti
    expect(nextLessonDay(d, d.modules[1], at(15, 9))).toBe('2026-12-16');
    expect(nextLessonDay(d, d.modules[2], at(15, 9))).toBeUndefined(); // palkilla ei tunteja
    expect(nextLessonDay(d, d.modules[3], at(15, 9))).toBeUndefined(); // ei tämän jakson moduuli
  });
});
