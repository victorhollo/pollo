import { describe, expect, it } from 'vitest';
import { countRequest, kaytto, markFull, nextReset, pacificDay, resetText, type Laskuri } from './ai';

describe('Geminin pyyntölaskuri', () => {
  it('päivä vaihtuu keskiyöllä Tyynenmeren aikaa', () => {
    expect(pacificDay(new Date('2026-12-27T07:59:00Z'))).toBe('2026-12-26');
    expect(pacificDay(new Date('2026-12-27T08:00:00Z'))).toBe('2026-12-27');
  });
  it('nollautumishetki, myös kesäajan alkaessa', () => {
    expect(nextReset(new Date('2026-12-27T12:00:00Z')).toISOString()).toBe('2026-12-28T08:00:00.000Z');
    expect(nextReset(new Date('2027-03-14T09:00:00Z')).toISOString()).toBe('2027-03-15T07:00:00.000Z');
    expect(resetText(new Date('2026-12-27T12:00:00Z'))).toMatch(/^(tänään|huomenna) klo \d{1,2}\.\d{2}$/);
  });
  it('laskee lähetetyt pyynnöt ja näyttää vain paremmat mallit', () => {
    let c: Laskuri = { day: '2026-12-27', n: {} };
    for (let i = 0; i < 9; i++) c = countRequest(c, 'gemini-3.8-flash');
    for (let i = 0; i < 5; i++) c = countRequest(c, 'gemini-3.6-flash');
    c = countRequest(c, 'gemini-3.5-flash-lite');
    expect(kaytto(c, 'gemini')).toMatchObject({ text: 'Parempi malli 14/40 tänään (arvio)', full: false });
    expect(kaytto(c, 'groq')).toBeNull();
  });
  it('palvelimen päiväraja kerrotaan oikein', () => {
    const one = markFull({ day: '2026-12-27', n: { 'gemini-3.8-flash': 20 } }, 'gemini-3.8-flash');
    expect(kaytto(one, 'gemini')?.text).toMatch(/Gemini 3\.8 Flash: päiväraja täynnä, käytössä toinen malli/);
    const both = markFull(one, 'gemini-3.6-flash');
    expect(kaytto(both, 'gemini')).toMatchObject({ full: true, text: expect.stringMatching(/Flash-Lite.*nollautuu (tänään|huomenna) klo/) });
  });
});
