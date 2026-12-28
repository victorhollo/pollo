import { describe, expect, it } from 'vitest';
import { kappaleet, matchPage, parseLines } from './koealue';
import type { Page } from './db';

const page = (id: string, title: string) => ({ id, title, moduleId: 'm', type: 'muistiinpano', body: '', order: 0, created: 0, updated: 0 }) as Page;

describe('parseLines', () => {
  it('pilkkoo rivit ja poistaa luettelomerkit', () => {
    expect(parseLines('Koealue:\n- Korkolaskut\n• Indeksit\n1. Valuutat\n2) Laina\na) Inflaatio\n\n   \n[ ] Verotus\n☐ Säästäminen')).toEqual([
      'Koealue:', 'Korkolaskut', 'Indeksit', 'Valuutat', 'Laina', 'Inflaatio', 'Verotus', 'Säästäminen',
    ]);
  });
  it('ei lisää samaa kahdesti eikä jo listalla olevaa', () => {
    expect(parseLines('Korkolaskut\nkorkolaskut\nIndeksit', ['INDEKSIT'])).toEqual(['Korkolaskut']);
  });
  it('ei syö tekstiä, joka vain alkaa numerolla', () => {
    expect(parseLines('2020-luvun talous\n3 tapaa laskea korkoa')).toEqual(['2020-luvun talous', '3 tapaa laskea korkoa']);
  });
  it('nimen alkukirjaimet jäävät', () => {
    expect(parseLines('J. S. Millin utilitarismi\n- B. Russell')).toEqual(['J. S. Millin utilitarismi', 'B. Russell']);
  });
  it('siistii välilyönnit', () => {
    expect(parseLines('  Korko   ja laina  ')).toEqual(['Korko ja laina']);
  });
});

describe('kappaleet', () => {
  const k = (t: string) => parseLines(t).join('|');
  it('jokainen kappale omaksi kohdaksi', () => {
    expect(k('kappaleet 1-7')).toBe([1, 2, 3, 4, 5, 6, 7].map((n) => 'Kappale ' + n).join('|'));
    expect(k('- Kpl 1–2, 4 ja 6 - 7')).toBe('Kappale 1|Kappale 2|Kappale 4|Kappale 6|Kappale 7');
    expect(k('Koealue: luvut 2.1–2.3')).toBe('Luku 2.1|Luku 2.2|Luku 2.3');
    expect(k('kpl:t 1-4 (ei 3)')).toBe('Kappale 1|Kappale 2|Kappale 4');
    expect(k('1-3')).toBe('Kappale 1|Kappale 2|Kappale 3');
    expect(parseLines('kappaleet 1-3', ['kappale 2'])).toEqual(['Kappale 1', 'Kappale 3']);
  });
  it('muu teksti jää ennalleen', () => {
    for (const t of ['kappale 3', 'sivut 10–45', 'kappaleet 1-7 ja moniste', 'kappaleet 7-1', 'vuodet 1939–1945', '1939–1945', 'kappaleet 1.2–3.4', 'Kappaleet 1-200', '12, 13']) expect(kappaleet(t)).toEqual([t]);
  });
});

describe('matchPage', () => {
  it('kappaleen numero löytää oikean sivun', () => {
    const p = [page('x', 'Kappale 10 Verot'), page('v', '1.2 Prosentti'), page('y', '1 Indeksit'), page('z', 'Kpl 2: Korko'), page('w', '3 % korko')];
    expect(['Kappale 1', 'Kappale 2', 'Kappale 10', 'Kappale 3', 'Luku 1.2'].map((t) => matchPage(t, p)?.id)).toEqual(['y', 'z', 'x', undefined, 'v']);
  });
  const pages = [page('a', 'Korko'), page('b', 'Korkolaskut'), page('c', 'Indeksit'), page('d', 'Kpl')];
  it('löytää pisimmän nimen', () => expect(matchPage('Korkolaskut ja koronkorko', pages)?.id).toBe('b'));
  it('kohta voi olla osa nimeä', () => expect(matchPage('indeksi', pages)?.id).toBe('c'));
  it('liian lyhyt ei osu', () => expect(matchPage('kpl', pages)).toBeUndefined());
  it('ei osumaa', () => expect(matchPage('Valuutat', pages)).toBeUndefined());
});
