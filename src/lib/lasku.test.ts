import { describe, expect, it } from 'vitest';
import { fixSlashes, parseJson } from './ai';
import { laske, vastaus } from './lasku';

describe('laske', () => {
  it('laskee lausekkeet', () => {
    expect(laske('15000*0.004/(1-1.004^(-60))')).toBeCloseTo(281.6961, 3);
    expect(laske('1.004^-36')).toBeCloseTo(0.866136, 5);
    expect(laske('-2^2+2^3^2')).toBe(508);
    expect(laske('9.81*(sin(30)-0.2*cos(30))')).toBeCloseTo(3.206, 3);
    // radiaanit omilla funktioillaan, asteet ennallaan
    expect(laske('sinr(pi/6)')).toBeCloseTo(0.5, 9);
    expect(laske('cosr(2*pi*0.5*0.3)')).toBeCloseTo(Math.cos(0.3 * Math.PI), 9);
    expect(laske('asinr(1)')).toBeCloseTo(Math.PI / 2, 9);
    expect(laske('atan(1)')).toBeCloseTo(45, 9);
    expect(laske('ln(2)/ln(1.05)')).toBeCloseTo(14.2067, 3);
    expect(laske('6.02e23*2')).toBeCloseTo(1.204e24, -20);
    expect(laske('60*round(281.6961,2)-15000')).toBeCloseTo(1902, 6);
    expect(laske('ceil(ln(6000/4500)/ln(1+0.035))')).toBe(9);
    expect(laske('2*sum(1.5*2^k, k, 0, 3)+1')).toBe(46);
    expect(laske('sum((1+k)*2, k, 1, 3)')).toBe(18);
  });
  it('ei arvaa', () => {
    for (const s of ['', '2x', '1,5*2', '(1+2', '1/0', 'alert(1)', 'constructor(1)', '2 3', '2*k', 'sum(k, k, 1, 1e9)', 'sum(2']) expect(laske(s)).toBeNull();
  });
});

describe('vastaus', () => {
  it('sijoittaa luvut', () => {
    expect(vastaus({ ans: 'a) {1} €, b) {2} €', laskut: [{ lasku: '15000*0.004/(1-1.004^(-60))', des: 2 }, { lasku: '15000*0.004', des: 2 }] })).toBe('a) 281,70 €, b) 60,00 €');
    expect(vastaus({ ans: '$x^{2}$, $\\sqrt{3}$', laskut: [] })).toBe('$x^{2}$, $\\sqrt{3}$');
    expect(vastaus({ ans: '{1} €', laskut: [] })).toBeNull();
    expect(vastaus({ ans: '' })).toBeNull();
  });
});

describe('parseJson ja kenoviivat', () => {
  it('korjaa suojaamattoman LaTeXin', () => {
    expect(parseJson<{ a: string }>(String.raw`{"a":"$\sin(\alpha) = \frac{1}{2}\text{ N} \times \beta \rho \nu \neq$"}`).a).toBe(String.raw`$\sin(\alpha) = \frac{1}{2}\text{ N} \times \beta \rho \nu \neq$`);
  });
  it('ei koske oikeaan JSONiin', () => {
    const o = { a: '$\\frac{1}{2}$ "x"\nuusi rivi\n\nnyt\ttaulukko ä \\\\', b: 'polku/x' };
    expect(parseJson(JSON.stringify(o))).toEqual(o);
    expect(fixSlashes('"\\u00e4"')).toBe('"\\u00e4"');
  });
});
