import { afterEach, expect, test, vi } from 'vitest';
import { ASTEIKOT, lahin, merkkiraja, reaaliVahennys } from './ytl';
import { gradeAnswer, newHarjoitus, type HKind } from './harjoitus';

let reply: unknown;
let system = '';
vi.mock('./ai', async (orig) => ({
  ...(await orig<typeof import('./ai')>()),
  ask: async (o: { system: string }) => { system = o.system; return JSON.stringify(reply); },
  parseJson: (s: string) => JSON.parse(s),
}));
afterEach(() => { reply = undefined; });
const h = (kind: HKind, len: number, extra = {}) => ({ ...newHarjoitus(kind), answer: 'a'.repeat(len), ...extra });

test('asteikot ovat YTL:n pisteet', () => {
  expect(ASTEIKOT.en.points).toEqual([99, 94, 84, 74, 64, 54, 44, 28, 14, 0]);
  expect(ASTEIKOT.enb1.points).toEqual([33, 31, 29, 27, 25, 23, 21, 19, 17, 15, 13, 11, 9, 7, 5, 3, 0]);
  expect(ASTEIKOT.enb.points).toEqual([66, 62, 58, 54, 50, 46, 42, 38, 34, 30, 26, 22, 18, 14, 10, 6, 0]);
});
test('lähin sallittu pistemäärä', () => {
  expect(lahin(ASTEIKOT.en.points, 80)).toBe(84);
  expect(lahin(ASTEIKOT.en.points, 79)).toBe(74);
  expect(lahin(ASTEIKOT.en.points, 200)).toBe(99);
});
test('merkkiraja ja reaalin vähennys', () => {
  expect(merkkiraja('Pohdi. Vastaa enintään 1 500 merkillä tai merkkiä')).toBe(1500);
  expect(merkkiraja('Pohdi asiaa (20 p)')).toBeNull();
  expect(reaaliVahennys(20, 1500, 1500)).toBe(0);
  expect(reaaliVahennys(20, 1600, 1500)).toBe(1);
  expect(reaaliVahennys(20, 1950, 1500)).toBe(3);
  expect(reaaliVahennys(30, 2000, 1500)).toBe(10);
});
test('kielen pisteet ovat asteikolta, eivät osien summa', async () => {
  reply = { points: 81, criteria: [{ name: 'Viestinnällisyys', points: 84, comment: 'x' }, { name: 'Oikeakielisyys', points: 70, comment: 'y' }] };
  const g = await gradeAnswer(h('en', 1000));
  expect(g.points).toBe(84);
  expect(g.criteria.map((c) => [c.points, c.max])).toEqual([[84, 99], [74, 99]]);
  expect(system).toContain('94: ');
});
test('liian pitkästä kielen vastauksesta vähennetään kerran', async () => {
  reply = { points: 84, criteria: [], feedback: 'Hyvä.' };
  const g = await gradeAnswer(h('en', 1301));
  expect(g.points).toBe(75);
  expect(g.feedback).toContain('9 p');
  reply = { points: 3, criteria: [] };
  expect((await gradeAnswer(h('enb', 900))).points).toBe(0);
});
test('muu enimmäispistemäärä skaalataan', async () => {
  reply = { points: 66, criteria: [] };
  expect((await gradeAnswer(h('enb', 400, { max: 33 }))).points).toBe(33);
});
test('reaali: osien summa ja merkkirajan vähennys', async () => {
  reply = { points: 1, criteria: [{ name: 'Asiatiedot', points: 8, max: 10 }, { name: 'Rakenne', points: 6, max: 10 }] };
  expect((await gradeAnswer(h('reaali', 1200))).points).toBe(14);
  expect((await gradeAnswer(h('reaali', 1200, { task: 'Enintään 1000 merkkiä.' }))).points).toBe(11);
  expect(system).toContain('asiavirheet');
});
test('puuttuva pistemäärä on virhe, ei nolla', async () => {
  reply = { feedback: 'x' };
  await expect(gradeAnswer(h('en', 1000))).rejects.toThrow();
});
