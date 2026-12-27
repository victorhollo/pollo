import { describe, expect, it } from 'vitest';
import type { Data, Module, SuunnitelmaTyo } from './db';
import { readiness } from './exam';

const tyo = (id: string, extra: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: '2027-01-05', kind: 'laske', aihe: 'a', text: 't', ...extra });
const data = { subjects: [], pages: [], cards: [], modules: [], jaksot: [] } as unknown as Data;
const mod = (tyot: SuunnitelmaTyo[]) => ({ id: 'm1', subjectId: 's1', code: 'MAA9', name: 'x', suunnitelma: { at: 0, exam: '2027-01-12', tyot } }) as unknown as Module;

describe('readiness: laskut', () => {
  it('moduuli, jossa on vain laskuja, ei näytä nollaa', () => {
    const r = readiness(data, mod([tyo('a', { done: 1, tulos: 'osattu' }), tyo('b')]), '2027-01-12');
    expect(r.cards).toBe(0);
    expect(r.calcs).toBe(2);
    expect(r.value).toBeCloseTo(0.5);
  });
  it('ilman laskuja ja kortteja arvo on 0', () => {
    expect(readiness(data, mod([]), '2027-01-12').value).toBe(0);
  });
  it('laskematon työ ei nosta arvoa', () => {
    expect(readiness(data, mod([tyo('a')]), '2027-01-12').value).toBe(0);
  });
});
