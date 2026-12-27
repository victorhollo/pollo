// Matematiikan, fysiikan ja kemian omat säännöt: ohjeet tekoälylle, vastausten vertailu ja reaktioyhtälön tasapaino.
// Reaktioyhtälön sovellus laskee itse, koska tekoäly laskee atomeja väärin.

export type Aine = 'MA' | 'FY' | 'KE';
export const laskuaine = (code = ''): Aine | null => (/^MA[ABY]?$/i.test(code) ? 'MA' : /^FY$/i.test(code) ? 'FY' : /^KE$/i.test(code) ? 'KE' : null);

const KE_MERKIT = 'Kirjoita kemialliset kaavat $\\mathrm{H_2O}$ ja reaktioyhtälöt $\\mathrm{2H_2 + O_2} \\rightarrow \\mathrm{2H_2O}$. Älä käytä \\ce-komentoa.';

export const TEHTAVA_OHJE: Record<Aine, string> = {
  MA: 'Pyydä vastaus tarkkana arvona tai kerro pyöristystarkkuus. Lainoissa ja talletuksissa kerro yksiselitteisesti, onko korko vuotuinen nimelliskorko (kuukausikorko = korko / 12) vai todellinen vuosikorko, ja kuinka usein korko lisätään tai lyhennys maksetaan.',
  FY: 'Anna lähtöarvot yksiköineen ja kaikki tarvittavat vakiot. Kerro, missä yksikössä vastaus annetaan. Osassa tehtävistä pitää muuntaa yksikköjä. Vastauksen merkitsevät numerot lähtöarvojen mukaan.',
  KE: `Anna tarvittavat moolimassat ja vakiot sekä lähtöarvot yksiköineen. Kerro, missä yksikössä vastaus annetaan. Reaktioyhtälö kertoimineen pienimmillä kokonaisluvuilla ja oikeilla varauksilla. Jos laskussa tarvitaan reaktioyhtälö, opiskelija tasapainottaa sen itse. ${KE_MERKIT}`,
};
export const TARKISTUS_OHJE: Record<Aine, string> = {
  MA: '',
  FY: 'Fysiikan tehtävä: tarkista suureyhtälö, yksikönmuunnokset ja etumerkit. Vastauksesta puuttuva tai väärä yksikkö on virhe. Merkitsevistä numeroista huomauta, mutta ne eivät yksin tee vastausta vääräksi, jos ero on enintään yksi numero.',
  KE: `Kemian tehtävä: tarkista reaktioyhtälön kertoimet ja varaukset, ainemääräsuhteet, rajoittava tekijä ja yksiköt. Vastauksesta puuttuva yksikkö on virhe. Merkitsevistä numeroista vain huomauta. ${KE_MERKIT}`,
};

/* ---------- vastausten vertailu ---------- */

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUB = '₀₁₂₃₄₅₆₇₈₉';
interface Luku { n: number; dec: number }

/** Luvut etumerkkeineen, myös kymmenpotenssit. dec = pienin näkyvä kymmenyspaikka. */
export function numbers(s: string): Luku[] {
  const t = s
    .replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (x) => '^' + [...x].map((c) => (c === '⁻' ? '-' : SUP.indexOf(c))).join(''))
    .replace(/[₀-₉]/g, (c) => '_' + SUB.indexOf(c))
    .replace(/\{,\}/g, ',')
    .replace(/[−–]/g, '-')
    .replace(/\\[,;: ]|~|[   ]/g, ' ')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
    .replace(/\s*(?:\\cdot|\\times|·|×|\*)\s*10\s*\^\s*\{?\s*(-?\d+)\s*\}?/g, 'e$1');
  return [...t.matchAll(/(?<![\w\])}^_-]|[\d)\]}]\s+)-\s?\d+(?:[.,]\d+)?(?:e-?\d+)?|\d+(?:[.,]\d+)?(?:e-?\d+)?/g)].map((m) => {
    const [a, e = '0'] = m[0].replace(/\s/g, '').replace(',', '.').split('e');
    return { n: Number(a) * 10 ** Number(e), dec: (a.split('.')[1]?.length ?? 0) - Number(e) };
  });
}

const near = (p: Luku, q: Luku, aine: Aine) =>
  Math.abs(p.n - q.n) <= Math.max(Math.min(0.501 * 10 ** -Math.min(p.dec, q.dec), Math.abs(p.n) * 0.05), Math.abs(p.n) * (aine === 'MA' ? 1e-4 : 1e-2));

/** Ovatko kaksi vastausta samat? Matematiikassa vain pyöristys saa erottaa: koronkorko ja yksinkertainen korko voivat olla lähellä toisiaan. */
export function sameAnswer(a: string, b: string, aine: Aine = 'MA'): boolean {
  const ea = equations(a), eb = equations(b);
  if (ea.length || eb.length) return ea.length > 0 && ea.length === eb.length && ea.every((e, i) => !balance(e) && key(e) === key(eb[i]));
  const [x, y] = [numbers(a), numbers(b)].sort((p, q) => p.length - q.length);
  if (!x.length) {
    const flat = (s: string) => s.toLowerCase().replace(/[\s$.]/g, '');
    return !y.length && !!flat(a) && flat(a) === flat(b);
  }
  return x.every((p) => y.some((q) => near(p, q, aine)));
}

/* ---------- reaktioyhtälöt ---------- */

const ARROW = /->|=>|→|⇌|\\(?:long)?rightarrow|\\rightleftharpoons|\\to(?![a-z])/;
interface Osa { k: number; f: string; atoms: Record<string, number>; q: number }

const clean = (s: string) =>
  s
    .replace(/[₀-₉]/g, (c) => String(SUB.indexOf(c)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]/g, (x) => '^' + [...x].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '-' : SUP.indexOf(c))).join('') + ' ')
    .replace(/−/g, '-')
    .replace(/\\(?:mathrm|text|mathit|operatorname|ce|rm)\b/g, '')
    .replace(/\\[,;:! ]|~|\$|\\left|\\right(?!arrow)/g, ' ')
    .replace(/\^\s*\{\s*(\d*)\s*([+-])\s*\}/g, '^$1$2 ')
    .replace(/\^\s*([+-])/g, '^$1 ')
    .replace(/[{}_]/g, '')
    .replace(/\\cdot/g, '·')
    .replace(/\(\s*(s|l|g|aq)\s*\)/g, ' ');

function side(s: string): Osa[] | null {
  const parts = clean(s).split(/\s\+\s|(?<!\^\d*)\+/).map((x) => x.trim());
  const out: Osa[] = [];
  for (const p of parts) {
    const m = p.match(/^(\d*)\s*((?:[A-Z][a-z]?\d*|[()[\]]\d*)+|e(?=\s*\^?-))\s*(?:\^(\d*)([+-]))?-?$/);
    if (!m) return null;
    const q = m[3] !== undefined || m[4] ? (Number(m[3]) || 1) * (m[4] === '-' ? -1 : 1) : m[2] === 'e' ? -1 : 0;
    const stack: Record<string, number>[] = [{}];
    if (m[2] !== 'e')
      for (const t of m[2].matchAll(/([A-Z][a-z]?)(\d*)|([([])|([)\]])(\d*)/g)) {
        const top = stack.at(-1)!;
        if (t[1]) top[t[1]] = (top[t[1]] ?? 0) + (Number(t[2]) || 1);
        else if (t[3]) stack.push({});
        else {
          if (stack.length < 2) return null;
          stack.pop();
          for (const [a, n] of Object.entries(top)) stack.at(-1)![a] = (stack.at(-1)![a] ?? 0) + n * (Number(t[5]) || 1);
        }
      }
    if (stack.length !== 1) return null;
    out.push({ k: Number(m[1]) || 1, f: m[2], atoms: stack[0], q });
  }
  return out;
}

export interface Yhtalo { src: string; l: Osa[]; r: Osa[] }

/** Tekstin reaktioyhtälöt. Rivi, jota ei varmasti ymmärretä, jätetään pois. */
export function equations(text: string): Yhtalo[] {
  return text.split(/\n|;/).flatMap((row) => {
    const p = row.split(ARROW);
    if (p.length !== 2) return [];
    // mahdollinen johdanto ennen yhtälöä: "Vastaus: 2H2 + …"
    const l = side(p[0].replace(/^.*:\s*/, '')), r = side(p[1].replace(/[.,]\s*$/, ''));
    return l && r ? [{ src: row.trim(), l, r }] : [];
  });
}

const key = (e: Yhtalo) => [e.l, e.r].map((s) => s.map((o) => `${o.k}${o.f}^${o.q}`).sort().join('+')).join('>');

/** null = tasapainossa, muuten mitä puolilla on eri määrä. */
export function balance(e: Yhtalo): string | null {
  const sum = (s: Osa[]) => {
    const out: Record<string, number> = {};
    for (const o of s) {
      for (const [a, n] of Object.entries(o.atoms)) out[a] = (out[a] ?? 0) + n * o.k;
      out.varaus = (out.varaus ?? 0) + o.q * o.k;
    }
    return out;
  };
  const a = sum(e.l), b = sum(e.r);
  const bad = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((x) => (a[x] ?? 0) !== (b[x] ?? 0));
  return bad.length ? bad.map((x) => `${x}: vasemmalla ${a[x] ?? 0}, oikealla ${b[x] ?? 0}`).join('; ') : null;
}

/** Sovelluksen itse laskemat tosiasiat vihkon reaktioyhtälöistä tekoälyn tarkistuksen tueksi. */
export const equationFacts = (text: string) =>
  equations(text)
    .map((e) => { const b = balance(e); return `- ${e.src} → ${b ? `EI ole tasapainossa (${b})` : 'on tasapainossa'}`; })
    .join('\n');

/** Vertaa vihkon Vastaus-riviä tarkistettuun vastaukseen: varma tieto tekoälylle, joka laskee itse epätarkasti. Tyhjä, jos vastausta ei ole. */
export function answerFacts(text: string, ans: string, aine: Aine): string {
  const own = text.match(/[\s\S]*\bvastaus\s*:([\s\S]*)$/i)?.[1].trim();
  if (!own || equations(ans).length) return '';
  // vain mittaluvut: yksikön potenssit, kaavojen alaindeksit ja kohtien kirjaimet pois
  const bare = (s: string) =>
    s
      .replace(/\{,\}/g, ',')
      .replace(/\\(?:text|mathrm|left|right)(?![a-z])/g, '')
      .replace(/(^|[\s,;])[a-h]\)/g, '$1 ; ')
      .replace(/([A-Za-zΩ}])(?:\s*\^\s*\{?\s*[-−]?\d+\s*\}?|_\s*\{?\d+\}?|[⁻⁰¹²³⁴⁵⁶⁷⁸⁹₀-₉]+|\d+)/g, '$1');
  const [a, o] = [bare(ans), bare(own)];
  const want = numbers(a), got = numbers(o);
  if (!want.length || got.length < want.length) return '';
  if (!want.every((p) => got.some((q) => near(p, q, aine)))) return '- Opiskelijan vastaus EROAA oikeasta, joten ratkaisussa on virhe. Etsi ensimmäinen kohta, joka on väärin.';
  const unit = (s: string) => /\d[\s{}$]*(?:[A-Za-zµμΩ°%€]|\\(?:mu|Omega|circ|%))/.test(s.replace(/\\(?:cdot|times)/g, '·'));
  if (aine !== 'MA' && unit(a) && !unit(o)) return '- Vastauksen lukuarvo on oikein, mutta siitä PUUTTUU YKSIKKÖ. Se on ratkaisun ainoa virhe. Ensimmäinen rivi on "**Tässä on virhe**" ja toinen rivi kertoo, että yksikkö puuttuu.';
  return '- Opiskelijan vastaus on OIKEIN, myös yksikkö. Ensimmäinen rivi on "**Oikein**".';
}
