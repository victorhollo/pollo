import { describe, expect, it } from 'vitest';
import { answerFacts, balance, equationFacts, equations, laskuaine, numbers, sameAnswer } from './laskuaine';

const bal = (s: string) => equations(s).map(balance);

describe('reaktioyhtälöt', () => {
  it('tasapaino eri merkintätavoilla', () => {
    expect(bal('2H2 + O2 -> 2H2O')).toEqual([null]);
    expect(bal('$\\mathrm{2H_2 + O_2} \\rightarrow \\mathrm{2H_2O}$')).toEqual([null]);
    expect(bal('2H₂ + O₂ → 2H₂O')).toEqual([null]);
    expect(bal('Vastaus: Ca(OH)2 + 2HCl → CaCl2 + 2H2O')).toEqual([null]);
    expect(bal('C3H8(g) + 5 O2(g) → 3 CO2(g) + 4 H2O(l)')).toEqual([null]);
  });
  it('varaukset', () => {
    expect(bal('Zn + Cu^{2+} \\rightarrow Zn^{2+} + Cu')).toEqual([null]);
    expect(bal('Zn(s) + 2 Ag⁺(aq) → Zn²⁺(aq) + 2 Ag(s)')).toEqual([null]);
    expect(bal('Zn + Ag^+ -> Zn^{2+} + Ag')[0]).toMatch(/varaus/);
    expect(bal('$\\mathrm{Fe^{3+}} + \\mathrm{e^-} \\rightarrow \\mathrm{Fe^{2+}}$')).toEqual([null]);
  });
  it('virhe kerrotaan, epäselvää ei arvata', () => {
    expect(bal('H2 + O2 -> H2O')).toEqual(['O: vasemmalla 2, oikealla 1']);
    expect(equations('hiili palaa -> hiilidioksidi')).toEqual([]);
    expect(equations('x = 5')).toEqual([]);
    expect(equationFacts('H2 + O2 -> H2O')).toMatch(/EI ole/);
  });
});

describe('vastausten vertailu', () => {
  it('matematiikassa vain pyöristys', () => {
    expect(sameAnswer('$1\\,234{,}56$ €', 'noin 1234,6 euroa')).toBe(true);
    expect(sameAnswer('12 000 €', '12000 €')).toBe(true);
    expect(sameAnswer('1102,50 €', '1100 €')).toBe(false);
    expect(sameAnswer('a) 5 b) 7', 'a) 5 b) 9')).toBe(false);
    expect(sameAnswer('5 %', 'ei ratkea')).toBe(false);
    expect(sameAnswer('0,2', '0,4')).toBe(false);
    expect(sameAnswer('0', '0,4')).toBe(false);
  });
  it('etumerkki ja kymmenpotenssit', () => {
    expect(sameAnswer('-5 m/s', '5 m/s')).toBe(false);
    expect(sameAnswer('−5 m/s', '$-5{,}0$ m/s')).toBe(true);
    expect(sameAnswer('$2{,}5\\cdot 10^{-3}$ mol', '0,0025 mol')).toBe(true);
    expect(sameAnswer('2,5·10⁻³ mol', '2,5·10⁻² mol')).toBe(false);
    expect(numbers('4-7 cm').map((x) => x.n)).toEqual([4, 7]);
  });
  it('fysiikassa sallitaan pieni ero vakioista', () => {
    expect(sameAnswer('19,62 m/s', '19,6 m/s', 'FY')).toBe(true);
    expect(sameAnswer('98,1 N', '98,0 N', 'FY')).toBe(true);
    expect(sameAnswer('98 N', '108 N', 'FY')).toBe(false);
  });
  it('reaktioyhtälö: sama ja tasapainossa', () => {
    expect(sameAnswer('2H2 + O2 → 2H2O', '$\\mathrm{O_2 + 2H_2} \\rightarrow \\mathrm{2H_2O}$', 'KE')).toBe(true);
    expect(sameAnswer('H2 + O2 → H2O', 'H2 + O2 → H2O', 'KE')).toBe(false);
  });
  it('aineet', () => expect(['MAA', 'mab', 'FY', 'KE', 'BI', 'MA'].map(laskuaine)).toEqual(['MA', 'MA', 'FY', 'KE', null, 'MA']));
});

describe('answerFacts', () => {
  const f = (own: string, ans: string, aine: 'MA' | 'FY' | 'KE') => answerFacts('Tehtävä\n$x = 1$\nVastaus: ' + own, ans, aine).match(/OIKEIN|EROAA|YKSIKKÖ/)?.[0] ?? '';
  it('vertaa vastausta ja yksikköä', () => {
    expect(f('281,70 €', '281,70 €', 'MA')).toBe('OIKEIN');
    expect(f('281,7', '281,70 €', 'MA')).toBe('OIKEIN');
    expect(f('765,95 €', '281,70 €', 'MA')).toBe('EROAA');
    expect(f('a) 739,88 € b) 57 572 €', 'a) 739,88 €, b) 57572,37 €', 'MA')).toBe('OIKEIN');
    expect(f('a) 739,88 €', 'a) 739,88 €, b) 57572,37 €', 'MA')).toBe('');
    expect(f('3,2 m/s²', '3,2 m/s^2', 'FY')).toBe('OIKEIN');
    expect(f('$3,2\\text{ m/s}^2$', '3,2 m/s^2', 'FY')).toBe('OIKEIN');
    expect(f('3,2', '3,2 m/s^2', 'FY')).toBe('YKSIKKÖ');
    expect(f('a) 921 b) 1,27', 'a) 921 N\nb) 1,27 m/s^2', 'FY')).toBe('YKSIKKÖ');
    expect(f('$1{,}2 \\cdot 10^5$', '1,2 · 10^5 Pa', 'FY')).toBe('YKSIKKÖ');
    expect(f('120000 Pa', '1,2 · 10^5 Pa', 'FY')).toBe('OIKEIN');
    expect(f('21,4 g Fe2O3', '21,4 g', 'KE')).toBe('OIKEIN');
    expect(f('42,9 g', '21,4 g', 'KE')).toBe('EROAA');
    expect(f('', '21,4 g', 'KE')).toBe('');
  });
});
