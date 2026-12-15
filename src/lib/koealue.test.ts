import { describe, expect, it } from 'vitest';
import { matchPage, parseLines } from './koealue';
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
    expect(parseLines('  Kappaleet   1–4  ')).toEqual(['Kappaleet 1–4']);
  });
});

describe('matchPage', () => {
  const pages = [page('a', 'Korko'), page('b', 'Korkolaskut'), page('c', 'Indeksit'), page('d', 'Kpl')];
  it('löytää pisimmän nimen', () => expect(matchPage('Korkolaskut ja koronkorko', pages)?.id).toBe('b'));
  it('kohta voi olla osa nimeä', () => expect(matchPage('indeksi', pages)?.id).toBe('c'));
  it('liian lyhyt ei osu', () => expect(matchPage('kpl', pages)).toBeUndefined());
  it('ei osumaa', () => expect(matchPage('Valuutat', pages)).toBeUndefined());
});
