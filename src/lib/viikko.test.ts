import { describe, expect, it } from 'vitest';
import { groupEmpty } from './viikko';

const day = (n: number, empty: boolean, today = false) => ({ n, empty, today });

describe('groupEmpty', () => {
  it('kokoaa peräkkäiset tyhjät päivät yhteen', () => {
    const g = groupEmpty([day(1, false), day(2, true), day(3, true), day(4, true), day(5, false)], (x) => x.empty);
    expect(g.map((x) => (Array.isArray(x) ? x.map((y) => y.n) : x.n))).toEqual([1, [2, 3, 4], 5]);
  });
  it('yksittäinen tyhjä päivä jää sellaisenaan', () => {
    const g = groupEmpty([day(1, true), day(2, false)], (x) => x.empty);
    expect(g.every((x) => !Array.isArray(x))).toBe(true);
  });
  it('tämä päivä ei mene ryhmään', () => {
    const g = groupEmpty([day(1, true), day(2, true), day(3, true, true), day(4, true)], (x) => x.empty);
    expect(g.map((x) => (Array.isArray(x) ? x.map((y) => y.n) : x.n))).toEqual([[1, 2], 3, 4]);
  });
});
