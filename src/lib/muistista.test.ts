import { describe, expect, it } from 'vitest';
import { boldTerms, compareRecall, markMissing, mentions, noteSections, sameWord, termLine } from './note';

describe('noteSections', () => {
  it('otsikoittain, tyhjät pois, alku sivun nimellä', () => {
    const md = 'Johdanto.\n## Fotosynteesi\nKasvit tekevät **fotosynteesiä** ja **glukoosia**.\n## Tyhjä\n### Solu\n**Mitokondrio:** solun voimala';
    const s = noteSections(md, 'Biologia');
    expect(s.map((x) => x.head)).toEqual(['Biologia', 'Fotosynteesi', 'Solu']);
    expect(s[1].terms).toEqual(['fotosynteesiä', 'glukoosia']);
    expect(s[2].terms).toEqual(['Mitokondrio']);
  });
  it('laatikon otsake ei ole termi', () => {
    expect(boldTerms('> **Muista!**\n> **Solu** ja **solu**')).toEqual(['Solu']);
  });
});

describe('vertailu', () => {
  it('taivutus ei haittaa', () => {
    expect(sameWord('ihminen', 'ihmisen')).toBe(true);
    expect(sameWord('solu', 'soluissa')).toBe(true);
    expect(sameWord('kuu', 'kuussa')).toBe(true);
    expect(sameWord('solu', 'sola')).toBe(false);
    expect(sameWord('sähkökenttä', 'sähkövirta')).toBe(false);
    expect(mentions('Newtonin toinen laki', 'Newtonin II laki')).toBe(true);
  });
  it('löytyneet ja puuttuvat', () => {
    expect(compareRecall('Kasvi tekee fotosynteesin avulla sokeria', ['fotosynteesiä', 'glukoosia'])).toEqual({ found: ['fotosynteesiä'], missing: ['glukoosia'] });
    expect(compareRecall('', ['a b'])).toEqual({ found: [], missing: ['a b'] });
  });
  it('puuttuvat korostetaan, rivi löytyy', () => {
    expect(markMissing('Kasvit **glukoosia** ja **Voima:**', ['glukoosia'])).toBe('Kasvit ==**glukoosia**== ja **Voima:**');
    expect(termLine('a\n- **Mitokondrio:** solun voimala', 'Mitokondrio')).toBe('**Mitokondrio:** solun voimala');
  });
});
