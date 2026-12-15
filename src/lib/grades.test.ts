import { describe, expect, it } from 'vitest';
import { average, fmtAvg, overall } from './grades';
import type { Grade } from './db';

const g = (grade: Grade | undefined, subjectId = 'a') => ({ grade, subjectId });

describe('arvosanat', () => {
  it('keskiarvo vain numeroista', () => {
    expect(average([g(8), g(9), g('S'), g(undefined), g(10)])).toEqual({ avg: 9, n: 3 });
    expect(average([g('S'), g('H')])).toBeNull();
    expect(average([])).toBeNull();
  });
  it('nelonen lasketaan mukaan', () => expect(average([g(4), g(10)])?.avg).toBe(7));
  it('aineiden keskiarvo painottaa aineita tasan', () => {
    const r = overall([g(10, 'a'), g(10, 'a'), g(10, 'a'), g(6, 'b')]);
    expect(r).toEqual({ avg: 8, subjects: 2, n: 4 });
    expect(overall([g('S', 'a')])).toBeNull();
  });
  it('muoto pilkulla ja kahdella desimaalilla', () => {
    expect(fmtAvg(8 + 1 / 3)).toBe('8,33');
    expect(fmtAvg(9)).toBe('9,00');
  });
  it('outo arvo ei sotke', () => expect(average([{ grade: 11 as unknown as Grade }, g(8)])).toEqual({ avg: 8, n: 1 }));
});
