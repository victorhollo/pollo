import { describe, expect, it } from 'vitest';
import { checkTyped, shortAnswer } from './typed';

describe('checkTyped', () => {
  it('hyväksyy saman vastauksen isoista kirjaimista ja välimerkeistä välittämättä', () => {
    expect(checkTyped('Helsinki.', 'helsinki')).toBe('ok');
    expect(checkTyped('  kestävä ', 'kestävä')).toBe('ok');
  });
  it('hyväksyy minkä tahansa vaihtoehdon', () => {
    expect(checkTyped('lasting', 'kestävä / lasting')).toBe('ok');
    expect(checkTyped('pysyvä', 'kestävä; pysyvä')).toBe('ok');
    expect(checkTyped('pysyvä', 'kestävä, pysyvä')).toBe('ok');
  });
  it('pieni kirjoitusvirhe tai puuttuvat pisteet ovat melkein oikein', () => {
    expect(checkTyped('kestava', 'kestävä')).toBe('near');
    expect(checkTyped('helsnki', 'helsinki')).toBe('near');
    expect(checkTyped('enviroment', 'environment')).toBe('near');
    expect(checkTyped('sustainable', 'to sustain')).toBe('no');
    expect(checkTyped('sustain', 'to sustain')).toBe('near');
  });
  it('lyhyissä sanoissa ei arvata', () => {
    expect(checkTyped('cat', 'car')).toBe('no');
  });
  it('väärä vastaus on väärin', () => {
    expect(checkTyped('uusiutuva', 'kestävä')).toBe('no');
    expect(checkTyped('', 'kestävä')).toBe('no');
  });
});

describe('shortAnswer', () => {
  it('kirjoitettavaksi käy vain lyhyt yksirivinen vastaus ilman kaavoja', () => {
    expect(shortAnswer('kestävä')).toBe(true);
    expect(shortAnswer('rivi\ntoinen')).toBe(false);
    expect(shortAnswer('$x^2$')).toBe(false);
    expect(shortAnswer('a'.repeat(61))).toBe(false);
    expect(shortAnswer('  ')).toBe(false);
  });
});
