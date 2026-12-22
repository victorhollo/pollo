import { describe, expect, it } from 'vitest';
import type { Data } from './db';
import { markDups, onlyTables, parseWords } from './sanasto';
import { checkTyped } from './typed';

const W = (t: string, swap = false) => parseWords(t, swap).chapters;

describe('parseWords', () => {
  it('erottimet ja kappaleet', () => {
    const c = W('Kpl 1\nen miljö = ympäristö\nett e-mail - sähköposti\nKapitel 2: Resor\natt resa\tmatkustaa\n1. en båt: vene');
    expect(c.map((x) => x.title)).toEqual(['Kpl 1', 'Kapitel 2: Resor']);
    expect(c[0].words).toEqual([{ front: 'en miljö', back: 'ympäristö' }, { front: 'ett e-mail', back: 'sähköposti' }]);
    expect(c[1].words).toEqual([{ front: 'att resa', back: 'matkustaa' }, { front: 'en båt', back: 'vene' }]);
  });
  it('taulukko: sarakeotsikko pois, mutta sana ensimmäisellä rivillä säilyy', () => {
    expect(W('| Sana | Käännös |\n| --- | --- |\n| **bok** | kirja |')[0].words).toEqual([{ front: 'bok', back: 'kirja' }]);
    expect(W('| bok | kirja |\n| --- | --- |\n| hus | talo |')[0].words).toHaveLength(2);
  });
  it('vuororivit pareiksi, muuten tunnistamattomat kerrotaan', () => {
    expect(W('bok\nkirja\nhus\ntalo')[0].words).toEqual([{ front: 'bok', back: 'kirja' }, { front: 'hus', back: 'talo' }]);
    expect(parseWords('bok = kirja\nhus').skipped).toEqual(['hus']);
  });
  it('puolten vaihto', () => expect(W('kirja = bok', true)[0].words).toEqual([{ front: 'bok', back: 'kirja' }]));
});

it('tuplat: sama sana, tai sama ilman artikkelia ja sama käännös', () => {
  const d = {
    modules: [{ id: 'm', subjectId: 's' }, { id: 'n', subjectId: 's' }, { id: 'o', subjectId: 'x' }],
    pages: [{ id: 'p', moduleId: 'n', title: 'Kpl 1' }, { id: 'q', moduleId: 'o', title: 'Muu' }],
    cards: [{ kind: 'sana', pageId: 'p', front: 'en hund', back: 'koira' }, { kind: 'sana', pageId: 'q', front: 'katt', back: 'kissa' }],
  } as unknown as Data;
  const r = markDups(W('hund = koira\nkatt = kissa\nKatt = kissa\na book = kirja\nto book = varata'), d, 'm')[0].words;
  expect(r.map((w) => w.dup)).toEqual(['Kpl 1', '', 'tässä listassa', '', '']);
});

it('sanaston taivutusmerkinnät eivät kuulu kirjoitettuun vastaukseen', () => {
  expect(checkTyped('hund', 'hund -en -ar')).toBe('ok');
  expect(checkTyped('hund', 'hund (en)')).toBe('ok');
  expect(checkTyped('en hus', 'ett hus')).toBe('near');
  expect(checkTyped('katt', 'hund -en -ar')).toBe('no');
});

describe('Studeon sanasto', () => {
  it('otsikko ei ole sanapari, ja sama otsikko kahdesti on yksi kappale', () => {
    const c = W('Glossary: The Media\nad\tmainos, ilmoitus\nGlossary: The Media\nbias\tennakkoluulo');
    expect(c).toEqual([{ title: 'Glossary: The Media', words: [{ front: 'ad', back: 'mainos, ilmoitus' }, { front: 'bias', back: 'ennakkoluulo' }] }]);
  });
  it('koko sivun liitoksesta vain taulukko', () => {
    const md = '# The Talk\n\nMedia is power - they say.\n\nGlossary: The Media\n\n| ad | mainos |\n| --- | --- |\n| bias | ennakkoluulo |\n| blog | blogi |';
    const c = W(onlyTables(md));
    expect(c.map((x) => [x.title, x.words.length])).toEqual([['Glossary: The Media', 3]]);
  });
});
