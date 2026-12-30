import { describe, expect, it } from 'vitest';
import { icsText } from './ics';

describe('icsText', () => {
  const t = icsText([{ uid: 'koe-1', date: '2027-03-31', title: 'Koe: BI2, ekologia; osa 1', kind: 'kokeet' }], Date.UTC(2027, 0, 1));
  it('koko päivän tapahtuma, loppu seuraavana päivänä (kuun vaihde)', () => {
    expect(t).toContain('DTSTART;VALUE=DATE:20270331\r\n');
    expect(t).toContain('DTEND;VALUE=DATE:20270401\r\n');
    expect(t).toContain('UID:koe-1@pollo');
  });
  it('erikoismerkit ja CRLF', () => {
    expect(t).toContain('SUMMARY:Koe: BI2\\, ekologia\\; osa 1');
    expect(t.split('\r\n').every((l) => !l.includes('\n'))).toBe(true);
  });
  it('pitkä rivi taitetaan 75 tavuun', () => {
    const long = icsText([{ uid: 'x', date: '2027-01-02', title: 'Läksy: ' + 'ääkkösiä '.repeat(20), kind: 'laksyt' }]);
    for (const l of long.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(long.replace(/\r\n /g, '')).toContain('ääkkösiä ääkkösiä');
  });
});
