import { describe, expect, it } from 'vitest';
import { cardLine, findCards, sameFront } from './quickCards';

describe('cardLine', () => {
  it('jakaa kysymyksen ja vastauksen', () => {
    expect(cardLine('mitokondrio :: solun energiantuottaja')).toEqual({ front: 'mitokondrio', back: 'solun energiantuottaja' });
    expect(cardLine('sustainable::kestävä')).toEqual({ front: 'sustainable', back: 'kestävä' });
  });
  it('kesken kirjoitettu rivi ei ole vielä kortti', () => {
    expect(cardLine('mitokondrio ::')).toBeNull();
    expect(cardLine(':: vastaus')).toBeNull();
    expect(cardLine('tavallinen rivi')).toBeNull();
  });
  it('kaavan sisällä :: ei erota', () => {
    expect(cardLine('$a::b$ on merkintä')).toBeNull();
    expect(cardLine('derivaatta $x^2$ :: $2x$')).toEqual({ front: 'derivaatta $x^2$', back: '$2x$' });
  });
  it('vain ensimmäinen erotin jakaa', () => {
    expect(cardLine('a :: b :: c')).toEqual({ front: 'a', back: 'b :: c' });
  });
});

describe('findCards', () => {
  const fronts = (md: string) => findCards(md).map((f) => f.front);
  it('löytää termit ja selitykset eri erottimilla', () => {
    const f = findCards('- **Mitokondrio** – solun energiantuottaja\n- fotosynteesi = valon energia sokeriksi\n\nATP: solun energiavaluutta');
    expect(f.map((x) => [x.front, x.back])).toEqual([
      ['Mitokondrio', 'solun energiantuottaja'],
      ['fotosynteesi', 'valon energia sokeriksi'],
      ['ATP', 'solun energiavaluutta'],
    ]);
    expect(f.every((x) => !x.sure)).toBe(true);
  });
  it(':: ja [[aukko]] ovat varmoja', () => {
    const f = findCards('solu :: elämän perusyksikkö\nSuomi itsenäistyi vuonna [[1917]].');
    expect(f).toEqual([
      { front: 'solu', back: 'elämän perusyksikkö', sure: true, line: 'solu :: elämän perusyksikkö' },
      { front: 'Suomi itsenäistyi vuonna ___.', back: '1917', kind: 'aukko', sure: true, line: 'Suomi itsenäistyi vuonna [[1917]].' },
    ]);
  });
  it('ohittaa otsikot, huomautukset, linkit ja pelkät numerot', () => {
    expect(fronts('## Luku 2: Solu\nHuom: tämä tulee kokeeseen\nLähde: https://example.com\n1914 - 1918\nTutkija totesi aamulla lehdessä: ilmasto lämpenee')).toEqual([]);
  });
  it('kaava ei jaa riviä väärästä kohdasta', () => {
    expect(findCards('Pythagoraan lause – $a^2 + b^2 = c^2$')[0]).toMatchObject({ front: 'Pythagoraan lause', back: '$a^2 + b^2 = c^2$' });
    expect(fronts('$a - b$ on erotus')).toEqual([]);
  });
  it('kysymys ja vastaus samalla tai seuraavalla rivillä', () => {
    expect(findCards('Mikä on mitokondrio? Solun voimala.')[0]).toMatchObject({ front: 'Mikä on mitokondrio?', back: 'Solun voimala.' });
    expect(findCards('Miksi lehdet ovat vihreitä?\n\nNiissä on lehtivihreää.')[0]).toMatchObject({ front: 'Miksi lehdet ovat vihreitä?', back: 'Niissä on lehtivihreää.' });
  });
  it('kaksisarakkeinen taulukko ilman otsikkoriviä', () => {
    expect(findCards('| Termi | Selitys |\n| --- | --- |\n| solu | perusyksikkö |\n| tuma | **perimä** säilyy |').map((x) => [x.front, x.back])).toEqual([
      ['solu', 'perusyksikkö'],
      ['tuma', 'perimä säilyy'],
    ]);
  });
  it('sama kysymys vain kerran', () => {
    expect(fronts('solu :: a\nSolu – b')).toEqual(['solu']);
  });
  it('sameFront', () => {
    expect(sameFront('  Solun  Tuma ')).toBe('solun tuma');
  });
});
