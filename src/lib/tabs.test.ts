import { describe, expect, it } from 'vitest';
import type { SyncData } from './db';
import { mergeTabs } from './tabs';

const lists = () => ({ subjects: [], modules: [], pages: [], cards: [], log: [], quizzes: [], folders: [], jaksot: [], versions: [], laksyt: [], opiskelu: [], kysymykset: [], settings: {} });
const sivu = (id: string, updated: number, body = '') => ({ id, moduleId: 'm', type: 'muistiinpano', title: id, body, order: 0, created: 1, updated });
const tila = (pages: ReturnType<typeof sivu>[], gone: Record<string, number> = {}) =>
  ({ data: { ...lists(), pages }, stamps: { pages: Object.fromEntries(pages.map((p) => [p.id, p.updated])) }, gone: { pages: gone } }) as unknown as SyncData;
const ids = (s: SyncData) => s.data.pages.map((p) => p.id).sort();

describe('kaksi välilehteä', () => {
  it('kummankin uusi sivu säilyy, vaikka toinen kirjoitti päälle', () => {
    const x = mergeTabs(tila([sivu('a', 1), sivu('b', 5)]), tila([sivu('a', 1), sivu('c', 6)]), 10);
    expect(ids(x)).toEqual(['a', 'b', 'c']);
  });
  it('sama tila pysyy samana', () => {
    const x = mergeTabs(tila([sivu('a', 1), sivu('b', 5)]), tila([sivu('b', 5), sivu('a', 1)]), 10);
    expect(ids(x)).toEqual(['a', 'b']);
  });
  it('toisessa poistettu ei palaa', () => {
    const x = mergeTabs(tila([sivu('a', 1), sivu('b', 2)]), tila([sivu('a', 1)], { b: 7 }), 10);
    expect(ids(x)).toEqual(['a']);
  });
  it('uudempi teksti voittaa eikä historiaan tule ristiriitaa', () => {
    const x = mergeTabs(tila([sivu('a', 3, 'vanha')]), tila([sivu('a', 8, 'uusi')]), 10);
    expect(x.data.pages[0].body).toBe('uusi');
    expect(x.data.versions).toEqual([]);
  });
});
