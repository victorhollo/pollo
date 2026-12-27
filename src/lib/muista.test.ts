import { describe, expect, it } from 'vitest';
import { cleanTerm, isMade, muistaCards, termCard } from './quickCards';

describe('muistaCards', () => {
  it('laatikon termirivi omaksi kortiksi, muut rivit otsikon alle', () => {
    const md = '## Voima ja liike\n:::muista\n**Voima** – vuorovaikutuksen suure.\nKappaleen massa ei muutu.\n:::';
    expect(muistaCards(md, 'Fysiikka').map((k) => [k.front, k.back])).toEqual([
      ['Voima', 'vuorovaikutuksen suure.'],
      ['Voima ja liike: mitä pitää muistaa?', 'Kappaleen massa ei muutu.'],
    ]);
  });
  it('editorin laatikko vientimuodossa', () => {
    const md = '## Solu\n\n> **Muista!**\n> **Tiivistelmä**\n> Mitokondrio tuottaa energiaa.\n\nMuu teksti.';
    expect(muistaCards(md)).toEqual([{ front: 'Solu: mitä pitää muistaa?', back: 'Mitokondrio tuottaa energiaa.', line: 'Mitokondrio tuottaa energiaa.' }]);
  });
  it('Muista-rivit ilman otsikkoa saavat sivun nimen, muut laatikot ja sanat eivät käy', () => {
    const md = 'Muista: pH alle 7 on hapan.\n- **Muista!** **Kulma** – radiaaneina laskimessa\nMuistan sen.\n:::esimerkki\nMuista: ei tämä\n:::';
    expect(muistaCards(md, 'Kemia').map((k) => k.front)).toEqual(['Kemia: mitä pitää muistaa?', 'Kulma']);
  });
  it('sama kysymys kahdesti saa numeron', () => {
    const md = '## A\n:::muista\nyksi asia\n:::\n:::muista\ntoinen asia\n:::';
    expect(muistaCards(md).map((k) => k.front)).toEqual(['A: mitä pitää muistaa?', 'A: mitä pitää muistaa? (2)']);
  });
});

describe('termCard ja isMade', () => {
  it('termi ja rivi', () => {
    expect(termCard('kasvi', 'Fotosynteesissä **kasvi** tuottaa sokeria.')).toEqual({ front: 'kasvi', back: 'Fotosynteesissä kasvi tuottaa sokeria.', line: 'Fotosynteesissä kasvi tuottaa sokeria.' });
    expect(termCard('Voima', '**Voima**')).toBeNull();
    expect(cleanTerm('Voima:')).toBe('Voima');
    expect(cleanTerm('$F=ma$')).toBe('');
  });
  it('kortti on jo, jos kysymys tai vastaus on sama', () => {
    const cards = [{ front: 'voima ', back: 'x' }, { front: 'B', back: 'Vuorovaikutuksen  suure.' }];
    expect(isMade({ front: 'Voima', back: 'y' }, cards)).toBe(true);
    expect(isMade({ front: 'A', back: 'vuorovaikutuksen suure.' }, cards)).toBe(true);
    expect(isMade({ front: 'A', back: 'y' }, cards)).toBe(false);
  });
});
