import { afterEach, expect, it, vi } from 'vitest';
import { ask, lista, lukuna, oikeaVaihto, type AiSettings } from './ai';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('luvut luetaan myös suomalaisella pilkulla ja tekstinä', () => {
  expect(lukuna('1,5')).toBe(1.5);
  expect(lukuna(3)).toBe(3);
  expect(lukuna(undefined)).toBeNaN();
  expect(lukuna('ei')).toBeNaN();
});

it('oikea vaihto löytyy numerosta, kirjaimesta tai tekstistä, muuten kysymys hylätään', () => {
  const o = ['yksi', 'kaksi', 'kolme', 'neljä'];
  expect(oikeaVaihto(o, 2)).toBe(2);
  expect(oikeaVaihto(o, '0')).toBe(0);
  expect(oikeaVaihto(o, 'B')).toBe(1);
  expect(oikeaVaihto(o, 'neljä')).toBe(3);
  expect(oikeaVaihto(o, 7)).toBe(-1);
  expect(oikeaVaihto(o, undefined)).toBe(-1);
});

it('vastaus, joka ei ole lista, ei kaada', () => {
  expect(lista(undefined)).toEqual([]);
  expect(lista({ a: 1 })).toEqual([]);
});

it('jatkuva ”yritä uudelleen” päättyy virheeseen eikä jää pyörimään', async () => {
  vi.useFakeTimers();
  let n = 0;
  vi.stubGlobal('fetch', async () => (n++, new Response(JSON.stringify({ error: { message: 'Rate limit reached. Please try again in 5s.' } }), { status: 429 })));
  const p = ask({ system: '', user: '' }, { provider: 'groq', keys: { groq: 'x' }, models: {} } as unknown as AiSettings).then(() => 'ok', (e: Error) => e.message);
  await vi.advanceTimersByTimeAsync(600000);
  const r = await p;
  expect(r).not.toBe('ok');
  expect(n).toBeLessThan(30);
});

it('vastauksen puuttuvat ä:t ja ö:t korjataan, sovitut merkit eivät muutu', async () => {
  const { ask: kysy } = await import('./ai');
  const { vi: v } = await import('vitest');
  v.stubGlobal('fetch', async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"nimi":"Termin maarittaminen","tulos":"vaarin"}' } }] })));
  const r = await kysy({ system: 'Vastaa {"nimi":"…","tulos":"vaarin"}', user: '', json: true }, { provider: 'groq', keys: { groq: 'x' }, models: {} } as never);
  v.unstubAllGlobals();
  expect(JSON.parse(r)).toEqual({ nimi: 'Termin määrittäminen', tulos: 'vaarin' });
});
