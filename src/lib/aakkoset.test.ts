import { expect, it } from 'vitest';
import { korjaaAakkoset, lataaSanat, merkit } from './aakkoset';

const s = await lataaSanat();
const k = (t: string, o = {}) => korjaaAakkoset(t, s, o);

it('korjaa puuttuvat pisteet', () => {
  expect(k('Aritmeettisen ja geometrisen lukujonon termin maarittaminen')).toBe('Aritmeettisen ja geometrisen lukujonon termin määrittäminen');
  expect(k('Yhtalon ratkaiseminen kayttaen KAAVAA. Tehtävat, PAIVA')).toBe('Yhtälön ratkaiseminen käyttäen KAAVAA. Tehtävät, PÄIVÄ');
  expect(k('Laske, mita tasta seuraa, kun nopeus on 3.')).toBe('Laske, mitä tästä seuraa, kun nopeus on 3.');
});

it('ei koske oikeisiin eikä vieraisiin sanoihin', () => {
  for (const t of ['Hän saa saannon 80 %. Saannot lasketaan.', 'Lahden vanhat talot, sama tapa, hanat ja vaarat', 'Vad heter du? Jag har inte sett henne tala.', 'La sinfonia, mista e mina', 'The manner of learning about data', 'Etelä-Suomi, määrä, työ'])
    expect(k(t)).toBe(t);
});

it('kaavat, tagit, laatikot ja osoitteet jäävät ennalleen', () => {
  for (const t of [':::maaritelma\n**x**', '$maara = tehtava$', '<div data-kind="maaritelma">x</div>', 'https://a.fi/tehtava/paiva', 'data:image/png;base64,AA+paiva/tehtava==', '\\tehtava',
  ]) expect(k(t)).toBe(t);
});

it('JSON: avaimet ja sovitut merkit säilyvät, rivinvaihto ei sotke sanaa', () => {
  const o = { json: true, rauhaan: merkit('Vastaa {"tulos":"vaarin"}') };
  const out = k(String.raw`{"tehtava":"Laske.\nMaarita $\\alpha$ välillä \\paiva","tulos":"vaarin"}`, o);
  expect(JSON.parse(out)).toEqual({ tehtava: 'Laske.\nMääritä $\\alpha$ välillä \\paiva', tulos: 'vaarin' });
});
