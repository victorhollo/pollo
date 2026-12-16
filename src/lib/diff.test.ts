import { describe, expect, it } from 'vitest';
import { diffBlocks, lcs, wordDiff } from './diff';

describe('diff', () => {
  it('lcs löytää lisäykset ja poistot', () => {
    expect(lcs(['a', 'b', 'c'], ['a', 'x', 'c']).map((s) => s.t + s.text).join()).toBe('samea,delb,addx,samec');
  });
  it('sanatason ero yhdistää palat', () => {
    expect(wordDiff('Tuma ohjaa solua', 'Tuma ohjaa koko solua')).toEqual([
      { t: 'same', text: 'Tuma ohjaa ' },
      { t: 'add', text: 'koko ' },
      { t: 'same', text: 'solua' },
    ]);
  });
  it('samankaltainen kappale on muutettu, erilainen poistettu ja lisätty', () => {
    const r = diffBlocks(['Otsikko', 'Tuma ohjaa solua.', 'Vanha loppu'], ['Otsikko', 'Tuma ohjaa koko solua.', 'Ihan uusi kappale']);
    expect(r.map((x) => x.t)).toEqual(['same', 'mod', 'del', 'add']);
  });
  it('iso sama alku ja loppu ei hidasta', () => {
    const big = Array.from({ length: 20000 }, (_, i) => 'k' + i);
    const r = diffBlocks(big, [...big.slice(0, 10000), 'uusi', ...big.slice(10000)]);
    expect(r.filter((x) => x.t !== 'same')).toEqual([{ t: 'add', text: 'uusi' }]);
  });
});
