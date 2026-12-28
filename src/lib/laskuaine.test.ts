import { describe, expect, it } from 'vitest';
import { answerFacts, balance, bookFacts, compareAnswers, equationFacts, equations, laskuaine, numbers, ownAnswer, sameAnswer, surelyRight, type Aine } from './laskuaine';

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

// [opiskelijan vastaus, tehtävän vastaus, aine]
type Rivi = [string, string, Aine?];
const SAMA: Rivi[] = [
  ['2500 mg', '2,5 g', 'KE'],
  ['1,2 · 10^5 Pa', '120 kPa', 'FY'],
  ['$1{,}2 \\cdot 10^{5}$ Pa', '120 kPa', 'FY'],
  ['120 kPa', '1,2 · 10^5 Pa', 'FY'],
  ['72 km/h', '20 m/s', 'FY'],
  ['20 m/s', '72 km/h', 'FY'],
  ['9,6', '9,58'],
  ['9,58', '9,6'],
  ['9,6 m/s', '9,58 m/s', 'FY'],
  ['x = 5 tai x = 2', 'x = 2, x = 5'],
  ['x_1 = -1 ja x_2 = 3', 'x = 3 tai x = -1'],
  ['$x_1 = 3$, $x_2 = -1$', 'x = -1; x = 3'],
  ['1 234,56 €', '1234,56 €'],
  ['12 345 678', '12345678'],
  ['1 234,5', '1234,5'],
  ['$\\frac{3}{2}$', '1,5'],
  ['\\frac{2}{3}', '2/3'],
  ['\\dfrac{2}{3}', '\\frac{4}{6}'],
  ['2/3', '0,67'],
  ['e^{3} - 1', 'e³ − 1'],
  ['$\\mathrm{e}^3-1$', '19,09'],
  ['$\\sqrt{2}$', '1,41'],
  ['2\\sqrt{3}', '\\sqrt{12}'],
  ['3,2 m/s²', '3,2 m/s^2', 'FY'],
  ['$3{,}2\\,\\mathrm{m/s^2}$', '3,2 m/s^2', 'FY'],
  ['$2{,}5\\cdot 10^{-3}$ mol', '0,0025 mol', 'KE'],
  ['2,5 × 10⁻³ mol', '0,0025 mol', 'KE'],
  ['−5 m/s', '$-5{,}0$ m/s', 'FY'],
  ['a) 5 b) 7', 'b) 7, a) 5'],
  ['noin 1234,6 euroa', '1234,56 €'],
  ['12,50 e', '12,50 €'],
  ['v = 72 km/h = 20 m/s', '20 m/s', 'FY'],
  ['x ≈ 9,6', '9,58'],
  ['0,5 mol/l', '0,5 M', 'KE'],
  ['500 ml', '0,5 l', 'KE'],
  ['1,5 kJ', '1500 J', 'FY'],
  ['4,2 kJ/(kg·K)', '4200 J/(kg*K)', 'FY'],
  ['30°', '30 °'],
  ['19,6 m/s', '19,62 m/s', 'FY'],
  ['98,0 N', '98,1 N', 'FY'],
  ['21,4 g Fe2O3', '21,4 g', 'KE'],
  ['0', '0,0'],
];
const ERI: Rivi[] = [
  ['2/3', '3/2'],
  ['\\frac{2}{3}', '\\frac{3}{2}'],
  ['x = 2 tai x = 5', 'x = 2'],
  ['x = 2', 'x = 2 tai x = 5'],
  ['e³ − 1', 'e² − 1'],
  ['$e^{3}-1$', '$e^{2}-1$'],
  ['20 km/h', '20 m/s', 'FY'],
  ['10', '9,6'],
  ['10', '9,6', 'FY'],
  ['1100 €', '1102,50 €'],
  ['0', '0,4'],
  ['-5 m/s', '5 m/s', 'FY'],
  ['2,5·10⁻³ mol', '2,5·10⁻² mol', 'KE'],
  ['a) 5 b) 9', 'a) 5 b) 7'],
  ['5 m', '5 m²', 'FY'],
  ['250 mg', '2,5 g', 'KE'],
  ['12 kPa', '1,2 · 10^5 Pa', 'FY'],
  ['9,7', '9,58'],
  ['9,5', '9,6'],
  ['x = 3', 'x = -3'],
  ['98 N', '108 N', 'FY'],
  ['20 N', '20 J', 'FY'],
  ['120 €', '126 €'],
  ['H2 + O2 → H2O', '2H2 + O2 → 2H2O', 'KE'],
];
const EPASELVA: Rivi[] = [
  ['ei ratkea', '5 %'],
  ['x > 2', 'x = 2'],
  ['0,67', '2/3'],
  ['a) 739,88 €', 'a) 739,88 €, b) 57572,37 €'],
  ['293 K', '20 °C', 'FY'],
  ['9,6', '10'],
  ['2x + 1', '2x'],
  ['45 %', '0,45'],
  ['120000', '120 kPa', 'FY'],
  ['x = 2 tai x = 5, joista vain 2 kelpaa', 'x = 2'],
  ['5 kpl', '5 henkeä'],
  ['5', 'a) 5'],
  ['H2 + O2 → H2O', 'H2 + O2 → H2O', 'KE'],
  ['', '5'],
];

describe('compareAnswers', () => {
  it.each(SAMA)('sama: %s ja %s', (a, b, aine) => expect(compareAnswers(a, b, aine)).toBe('sama'));
  it.each(ERI)('eri: %s ja %s', (a, b, aine) => expect(compareAnswers(a, b, aine)).toBe('eri'));
  it.each(EPASELVA)('epäselvä: %s ja %s', (a, b, aine) => expect(compareAnswers(a, b, aine)).toBe('epäselvä'));
  it('tuplatarkistus hyväksyy vain varman', () => {
    expect(sameAnswer('9,6', '10')).toBe(false);
    expect(sameAnswer('0,67', '2/3')).toBe(false);
    expect(sameAnswer('72 km/h', '20 m/s', 'FY')).toBe(true);
  });
});

describe('ownAnswer', () => {
  it('vastausrivi', () => {
    expect(ownAnswer('Tehtävä\n$v = 20$\nVastaus: 72 km/h', '20 m/s', 'FY')).toBe('sama');
    expect(ownAnswer('Tehtävä\nVastaus:\n>>> $x = 2$', 'x = 2 tai x = 5', 'MA')).toBe('eri');
    expect(ownAnswer('Vastaus: a) 5\nb) 7\nTarkistus 12', 'a) 5 b) 7', 'MA')).toBe('sama');
    expect(ownAnswer('Tehtävä\n$x = 1$', '1', 'MA')).toBe(null);
    expect(ownAnswer('Vastaus: 2H2 + O2 → 2H2O', '2H2 + O2 → 2H2O', 'KE')).toBe(null);
  });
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

describe('surelyRight', () => {
  const r = (own: string, ans: string, aine: 'MA' | 'FY' | 'KE') => surelyRight('Tehtävä\n$x = 1$\nVastaus: ' + own, ans, aine);
  it('hyväksyy ilman tekoälyä vain varman', () => {
    expect(r('281,70 €', '281,70 €', 'MA')).toBe(true);
    expect(r('72 km/h', '20 m/s', 'FY')).toBe(true);
    expect(r('3,2', '3,2 m/s^2', 'FY')).toBe(false);
    expect(r('765,95 €', '281,70 €', 'MA')).toBe(false);
    expect(r('a) 739,88 €', 'a) 739,88 €, b) 57572,37 €', 'MA')).toBe(false);
    expect(r('10', '9,6', 'MA')).toBe(false);
    expect(surelyRight('Tehtävä\n$x = 1$', '1', 'MA')).toBe(false);
  });
});

describe('tarkistajan löytämät tapaukset', () => {
  it.each([
    ['12,50e', '12,50 €', 'MA', 'sama'],
    ['5000e', '5000 €', 'MA', 'sama'],
    ['5000e', '6000 €', 'MA', 'eri'],
    ['2 h 30 min', '2,5 h', 'FY', 'epäselvä'],
    ['12 kg m/s', '12 kg·m/s', 'FY', 'epäselvä'],
    ['450 J/kg K', '450 J/(kg·K)', 'FY', 'epäselvä'],
    ['4190 J/kg·K', '4190 J/(kg·K)', 'FY', 'epäselvä'],
    ['1467 J', '1500 J', 'FY', 'epäselvä'],
    ['1,47 kJ', '1500 J', 'FY', 'epäselvä'],
    ['1700 J', '1500 J', 'FY', 'eri'],
    ['1,2e-3 mol', '1,2·10^{-3} mol', 'KE', 'sama'],
    ['2,5 m/s', '2,5 m/s', 'FY', 'sama'],
  ] as const)('%s / %s', (a, b, aine, tulos) => expect(compareAnswers(a, b, aine)).toBe(tulos));
  it('tyhjän Vastaus-rivin alla oleva lasku ei ole vastaus', () => {
    expect(ownAnswer('Vastaus:\n1,05^10 = 1,6289\n1000 * 1,6289 = 1628,89', '1628,89 €', 'MA')).toBe(null);
  });
});

describe('kulmat asteina ja radiaaneina', () => {
  it.each([
    ['30°', 'π/6 rad', 'FY'],
    ['π/6 rad', '30°', 'FY'],
    ['$\\frac{\\pi}{6}$', '30°', 'FY'],
    ['π/6', 'π/6 rad', 'MA'],
    ['0,5236 rad', '30°', 'FY'],
    ['30^\\circ', '30 astetta', 'MA'],
  ] as const)('sama: %s ja %s', (a, b, aine) => expect(compareAnswers(a, b, aine)).toBe('sama'));
  it('pelkkä luku ja radiaanit eivät ole koskaan varmasti sama', () => {
    expect(compareAnswers('30', '30 rad', 'FY')).toBe('epäselvä');
    expect(compareAnswers('30 rad', '30', 'FY')).toBe('epäselvä');
    expect(sameAnswer('30', '30 rad', 'FY')).toBe(false);
    expect(compareAnswers('30 rad', '30°', 'FY')).toBe('eri');
    expect(compareAnswers('45°', 'π/6', 'MA')).toBe('eri');
    // ehkä asteet ilman merkkiä: tekoäly arvioi
    expect(compareAnswers('30', 'π/6', 'MA')).toBe('epäselvä');
  });
  it('radiaanit saa jättää ilman yksikköä, asteita ei', () => {
    expect(surelyRight('Vastaus: π/6', '30°', 'FY')).toBe(true);
    expect(surelyRight('Vastaus: 30', '30°', 'FY')).toBe(false);
  });
});

describe('kirjan vastaus', () => {
  it('Vastaus-rivi tai viimeinen rivi verrataan kirjan vastaukseen', () => {
    expect(bookFacts('v = s/t\nVastaus: 12 m/s', '12 m/s', 'FY').r).toBe('sama');
    expect(bookFacts('2x = 4\nx = 2', 'x = 3', 'MA')).toMatchObject({ r: 'eri', text: expect.stringMatching(/kirjan vastaus voi olla väärin/) });
    expect(bookFacts('Vastaus: 12', '12 m/s', 'FY').text).toMatch(/PUUTTUU YKSIKKÖ/);
    expect(bookFacts('', '5', 'MA')).toEqual({ r: null, text: '' });
    expect(bookFacts('Vastaus: 5', '', 'MA')).toEqual({ r: null, text: '' });
  });
});

describe('lyhennetty vastausrivi', () => {
  const vihko = (r: string) => `Laskutehtävä (perus):\nKuinka suuri on talletus?\nOma vastaus:\n$d=10$\n$a_6=50+5\\cdot10=100$\n${r}`;
  it('v: ja vast. ovat vastausrivejä', () => {
    for (const r of ['v:100€', 'V: 100 €', 'vast. 100 €', '>>> v:100€']) expect(answerFacts(vihko(r), '100 €', 'MA')).toContain('OIKEIN, myös yksikkö');
    expect(answerFacts(vihko('v:90€'), '100 €', 'MA')).toContain('EROAA');
    expect(answerFacts(vihko('v:100'), '100 m', 'FY')).toContain('PUUTTUU YKSIKKÖ');
  });
  it('nopeus v = … ei ole vastausrivi', () => expect(answerFacts('$s=10$\nv = 5 m/s', '5 m/s', 'FY')).toBe(''));
});
