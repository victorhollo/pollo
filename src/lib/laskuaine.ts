// Matematiikan, fysiikan ja kemian omat säännöt: ohjeet tekoälylle, vastausten vertailu ja reaktioyhtälön tasapaino.
// Reaktioyhtälön sovellus laskee itse, koska tekoäly laskee atomeja väärin.
import { laske } from './lasku';

export type Aine = 'MA' | 'FY' | 'KE';
export const laskuaine = (code = ''): Aine | null => (/^MA[ABY]?$/i.test(code) ? 'MA' : /^FY$/i.test(code) ? 'FY' : /^KE$/i.test(code) ? 'KE' : null);

const KE_MERKIT = 'Kirjoita kemialliset kaavat $\\mathrm{H_2O}$ ja reaktioyhtälöt $\\mathrm{2H_2 + O_2} \\rightarrow \\mathrm{2H_2O}$. Älä käytä \\ce-komentoa.';
const KULMA_TEHTAVA = 'Jos tehtävässä on kulma, kerro, annetaanko se asteina vai radiaaneina, ja kirjoita kulmat aina yksikön kanssa (30° tai 0,52 rad).';
const KULMA_TARKISTUS = 'Kulman saa antaa asteina tai radiaaneina, jos tehtävä ei vaadi tiettyä: 30° = π/6 rad. Radiaanit saa jättää ilman yksikköä, asteita ei. Tarkista, että laskin on oikeassa kulmatilassa.';

export const TEHTAVA_OHJE: Record<Aine, string> = {
  MA: `Pyydä vastaus tarkkana arvona tai kerro pyöristystarkkuus. Lainoissa ja talletuksissa kerro yksiselitteisesti, onko korko vuotuinen nimelliskorko (kuukausikorko = korko / 12) vai todellinen vuosikorko, ja kuinka usein korko lisätään tai lyhennys maksetaan. ${KULMA_TEHTAVA}`,
  FY: `Anna lähtöarvot yksiköineen ja kaikki tarvittavat vakiot. Kerro, missä yksikössä vastaus annetaan. Osassa tehtävistä pitää muuntaa yksikköjä. Vastauksen merkitsevät numerot lähtöarvojen mukaan. ${KULMA_TEHTAVA}`,
  KE: `Anna tarvittavat moolimassat ja vakiot sekä lähtöarvot yksiköineen. Kerro, missä yksikössä vastaus annetaan. Reaktioyhtälö kertoimineen pienimmillä kokonaisluvuilla ja oikeilla varauksilla. Jos laskussa tarvitaan reaktioyhtälö, opiskelija tasapainottaa sen itse. ${KULMA_TEHTAVA} ${KE_MERKIT}`,
};
export const TARKISTUS_OHJE: Record<Aine, string> = {
  MA: KULMA_TARKISTUS,
  FY: `Fysiikan tehtävä: tarkista suureyhtälö, yksikönmuunnokset ja etumerkit. Vastauksesta puuttuva tai väärä yksikkö on virhe. Merkitsevistä numeroista huomauta, mutta ne eivät yksin tee vastausta vääräksi, jos ero on enintään yksi numero. ${KULMA_TARKISTUS}`,
  KE: `Kemian tehtävä: tarkista reaktioyhtälön kertoimet ja varaukset, ainemääräsuhteet, rajoittava tekijä ja yksiköt. Vastauksesta puuttuva yksikkö on virhe. Merkitsevistä numeroista vain huomauta. ${KULMA_TARKISTUS} ${KE_MERKIT}`,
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

/** sama = samat vastaukset, eri = varmasti eri, epäselvä = sovellus ei osaa sanoa (silloin tekoäly arvioi itse). */
export type Vertailu = 'sama' | 'eri' | 'epäselvä';

/** Yksikkö SI-perusyksiköissä: kerroin ja laadut, esim. km/h = 1/3,6 · m/s. */
interface Yksikko { f: number; d: Record<string, number>; /** pelkkä kulmayksikkö (° tai rad) */ kulma?: true }
const U = (f: number, d: Record<string, number> = {}): Yksikko => ({ f, d });
const KULMA = (f: number): Yksikko => ({ f, d: {}, kulma: true });
const PAINE = { kg: 1, m: -1, s: -2 }, ENERGIA = { kg: 1, m: 2, s: -2 }, EURO = { '€': 1 }, KK = { kk: 1 };
const YKSIKOT: Record<string, Yksikko> = {
  m: U(1, { m: 1 }), g: U(1e-3, { kg: 1 }), t: U(1e3, { kg: 1 }), u: U(1.66054e-27, { kg: 1 }),
  s: U(1, { s: 1 }), min: U(60, { s: 1 }), h: U(3600, { s: 1 }), vrk: U(86400, { s: 1 }), Hz: U(1, { s: -1 }),
  l: U(1e-3, { m: 3 }), L: U(1e-3, { m: 3 }), mol: U(1, { mol: 1 }), M: U(1e3, { mol: 1, m: -3 }), K: U(1, { K: 1 }), A: U(1, { A: 1 }),
  N: U(1, { kg: 1, m: 1, s: -2 }), Pa: U(1, PAINE), bar: U(1e5, PAINE), atm: U(101325, PAINE),
  J: U(1, ENERGIA), Nm: U(1, ENERGIA), eV: U(1.602176634e-19, ENERGIA), cal: U(4.184, ENERGIA), Wh: U(3600, ENERGIA),
  W: U(1, { kg: 1, m: 2, s: -3 }), C: U(1, { A: 1, s: 1 }), V: U(1, { kg: 1, m: 2, s: -3, A: -1 }), Ω: U(1, { kg: 1, m: 2, s: -3, A: -2 }), T: U(1, { kg: 1, s: -2, A: -1 }),
  '%': U(0.01), '‰': U(0.001), '°': KULMA(Math.PI / 180), aste: KULMA(Math.PI / 180), astetta: KULMA(Math.PI / 180), rad: KULMA(1),
  prosenttia: U(0.01), prosentti: U(0.01), pp: U(0.01, { pp: 1 }),
  v: U(12, KK), vuosi: U(12, KK), vuotta: U(12, KK), vuoden: U(12, KK), vuodessa: U(12, KK), kk: U(1, KK), kuukausi: U(1, KK), kuukautta: U(1, KK), kuukauden: U(1, KK), kuukaudessa: U(1, KK),
  kpl: U(1, { kpl: 1 }), kappaletta: U(1, { kpl: 1 }),
  USD: U(1, { USD: 1 }), dollaria: U(1, { USD: 1 }), SEK: U(1, { SEK: 1 }), NOK: U(1, { NOK: 1 }), DKK: U(1, { DKK: 1 }), kr: U(1, { kr: 1 }), kruunua: U(1, { kr: 1 }),
  GBP: U(1, { GBP: 1 }), '£': U(1, { GBP: 1 }), puntaa: U(1, { GBP: 1 }), CHF: U(1, { CHF: 1 }), frangia: U(1, { CHF: 1 }), JPY: U(1, { JPY: 1 }), jeniä: U(1, { JPY: 1 }),
  EUR: U(1, EURO), Eur: U(1, EURO), '€': U(1, EURO), e: U(1, EURO), eur: U(1, EURO), euro: U(1, EURO), euroa: U(1, EURO), snt: U(0.01, EURO), senttiä: U(0.01, EURO),
};
const ETULIITE: Record<string, number> = { G: 1e9, M: 1e6, k: 1e3, h: 1e2, d: 1e-1, c: 1e-2, m: 1e-3, µ: 1e-6, μ: 1e-6, u: 1e-6, n: 1e-9 };
const EI_ETULIITETTA = new Set(['%', '‰', '°', '€', 'e', 'eur', 'euro', 'euroa', 'snt', 'senttiä', 'min', 'h', 'vrk', 't', 'u', 'rad', 'atm', 'prosenttia', 'prosentti', 'pp', 'v', 'vuosi', 'vuotta', 'vuoden', 'vuodessa', 'kk', 'kuukausi', 'kuukautta', 'kuukauden', 'kuukaudessa', 'kpl', 'kappaletta', 'USD', 'dollaria', 'SEK', 'NOK', 'DKK', 'kr', 'kruunua', 'GBP', '£', 'puntaa', 'CHF', 'frangia', 'JPY', 'jeniä', 'EUR', 'Eur']);

const kerro = (a: Yksikko, b: Yksikko, n = 1): Yksikko => {
  const d = { ...a.d };
  for (const [k, v] of Object.entries(b.d)) d[k] = (d[k] ?? 0) + v * n;
  return { f: a.f * b.f ** n, d };
};
const samaLaatu = (a: Yksikko, b: Yksikko) => [...new Set([...Object.keys(a.d), ...Object.keys(b.d)])].every((k) => (a.d[k] ?? 0) === (b.d[k] ?? 0));

/** Yksikkö tekstistä "km/h", "J/(kg*K)", "m/s^(2)". null = ei yksikköä, teksti = tuntematon yksikkö. Tunnetun yksikön jälkeiset sanat (21,4 g Fe2O3) ohitetaan. */
function yksikko(src: string): Yksikko | string | null {
  const t = src.trim();
  if (!t) return null;
  let i = 0;
  const pot = (u: Yksikko) => {
    const m = t.slice(i).match(/^\s*\^\s*\(?\s*(-?\d+)\s*\)?|^(\d+)/);
    if (!m) return u;
    i += m[0].length;
    return kerro(U(1), u, Number(m[1] ?? m[2]));
  };
  const osa = (): Yksikko | null => {
    if (t[i] === '(') {
      i++;
      const g = ryhma();
      while (t[i] === ' ') i++;
      if (!g || t[i] !== ')') return null;
      i++;
      return pot(g);
    }
    if (/^(?:°\s*C|℃)/.test(t.slice(i))) return null; // celsiusaste: ei muunneta kelvineiksi
    const w = t.slice(i).match(/^(?:[A-Za-zäöåµμΩ]+|[%‰°€£])/)?.[0];
    if (!w) return null;
    const base = w.slice(1), own = (x: string) => (Object.hasOwn(YKSIKOT, x) ? YKSIKOT[x] : null);
    const b = own(base), u = own(w) ?? (Object.hasOwn(ETULIITE, w[0]) && b && !EI_ETULIITETTA.has(base) ? U(ETULIITE[w[0]] * b.f, b.d) : null);
    if (!u) return null;
    i += w.length;
    return pot(u);
  };
  const ryhma = (): Yksikko | null => {
    let u = osa(), jako = false;
    for (let m: RegExpMatchArray | null; u && (m = t.slice(i).match(/^\s*([*/])\s*/)); ) {
      if (jako) return null; // "J/kg*K" on monitulkintainen ilman sulkeita
      jako = m[1] === '/';
      i += m[0].length;
      const v = osa();
      u = v && kerro(u, v, m[1] === '/' ? -1 : 1);
    }
    return u;
  };
  const u = ryhma();
  // "2 h 30 min" ja "kg m/s": yksikkö jatkuu välilyönnin jälkeen, joten sitä ei katkaista
  const jatko = t.slice(i).trim();
  if (u && (/^\d/.test(jatko) || (jatko && typeof yksikko(jatko) === 'object'))) return t.toLowerCase().replace(/\s+/g, '');
  return u && (i === t.length || /\s/.test(t[i])) ? u : t.toLowerCase().replace(/\s+/g, '');
}

/** Ulkoasun purku: hakasulkeet ja \frac, \sqrt, \text. */
function latex(src: string): string {
  let s = src;
  const arg = (at: number): [string, number] | null => {
    while (s[at] === ' ') at++;
    if (s[at] !== '{') return /[\w.]/.test(s[at] ?? '') ? [s[at], at + 1] : null; // \frac12
    for (let d = 0, j = at; j < s.length; j++) {
      if (s[j] === '{') d++;
      else if (s[j] === '}' && !--d) return [s.slice(at + 1, j), j + 1];
    }
    return null;
  };
  // sisin ensin: sisempi komento alkaa aina myöhemmin
  for (let n = 0; n < 50; n++) {
    const m = [...s.matchAll(/\\(?:[dt]?frac|sqrt|text|textrm|mathrm|mathit|operatorname|rm|unit)(?![a-zA-Z])/g)].at(-1);
    if (!m) break;
    const from = m.index!;
    let at = from + m[0].length, out: string;
    if (m[0] === '\\sqrt') {
      let root = '';
      if (s[at] === '[') {
        const e = s.indexOf(']', at);
        if (e < 0) break;
        root = s.slice(at + 1, e);
        at = e + 1;
      }
      const a = arg(at);
      if (!a) break;
      out = root ? `((${a[0]})^(1/(${root})))` : `sqrt(${a[0]})`;
      at = a[1];
    } else if (/frac/.test(m[0])) {
      const a = arg(at), b = a && arg(a[1]);
      if (!a || !b) break;
      out = `((${a[0]})/(${b[0]}))`;
      at = b[1];
    } else {
      const a = arg(at);
      if (!a) break;
      out = a[0];
      at = a[1];
    }
    s = s.slice(0, from) + out + s.slice(at);
  }
  return s;
}

/** LaTeX- ja Unicode-merkinnät tavalliseksi lausekkeeksi: "$1{,}2 \cdot 10^{5}$" → "1.2*10^(5)". */
function tavallinen(src: string): string {
  // "1250 $" on dollareita, "$1250$" on LaTeXia
  const dollari = (src.match(/\$/g)?.length ?? 0) % 2 === 1 || /^[^$]*\d\s*\$(?=\s|$|[,.;)/])[^$]*$/.test(src);
  return latex((dollari ? src.replace(/\$\s*(\d[\d   ]*(?:[.,]\d+)?)/, '$1 USD ').replace(/\$/g, ' USD ') : src).replace(/\{,\}/g, ',').replace(/\$/g, ' ').replace(/\\(?:left|right)(?![a-zA-Z])/g, ''))
    .replace(/\\(?:cdot|times)(?![a-zA-Z])|[·×⋅∙]/g, '*')
    .replace(/\\pi(?![a-zA-Z])|π/g, ' pi ')
    .replace(/\\%/g, '%')
    .replace(/\\circ(?![a-zA-Z])/g, '°')
    .replace(/\^\s*\{?\s*°\s*\}?/g, '°')
    .replace(/\\mu(?![a-zA-Z])/g, 'µ')
    .replace(/\\Omega(?![a-zA-Z])/g, 'Ω')
    .replace(/\\approx(?![a-zA-Z])/g, '≈')
    .replace(/\\(?:leq?|geq?|neq?|lt|gt|pm|mp)(?![a-zA-Z])/g, '<')
    .replace(/\\(ln|log|lg|exp|sin|cos|tan)(?![a-zA-Z])/g, ' $1 ')
    .replace(/\\[,;:! ]|\\q?quad(?![a-zA-Z])|~|[  -  ]/g, ' ')
    .replace(/[⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (x) => '^(' + [...x].map((c) => (c === '⁻' ? '-' : c === '⁺' ? '' : SUP.indexOf(c))).join('') + ')')
    .replace(/[₀-₉]+/g, (x) => '_(' + [...x].map((c) => SUB.indexOf(c)).join('') + ')')
    .replace(/[−–]/g, '-')
    .replace(/\*\*/g, '^')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/[^\S\n]+/g, ' ') // myös sitovat ja kapeat välilyönnit
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(\d\.\d+)[eE](-?\d+)/g, '$1*10^($2)') // laskimen merkintä 1,2e-3
    .replace(/(?:%|prosentti)-?\s*yks(?:ikköä|ikkö|ikön)?(?![a-zäö])\.?/gi, ' pp')
    .replace(/(€|\beuroa|\beur|\be)\s+(?:kuukaudessa|kuussa)(?![a-zäö])/gi, '$1/kk')
    .replace(/(€|\beuroa|\beur|\be)\s+vuodessa(?![a-zäö])/gi, '$1/v')
    // "7 vuotta ja 3 kk" → 87 kk
    .replace(/(?<![\d.])(\d+)\s*(?:v|vuotta|vuosi|vuoden)\.?,?\s+(?:ja\s+)?(\d+)\s*(?:kk|kuukautta|kuukausi|kuukauden)(?![a-zäö])/gi, (_, v, k) => `${Number(v) * 12 + Number(k)} kk`);
}

interface Arvo {
  /** null = ei ymmärretty, verrataan tekstinä */
  v: number | null;
  raw: string;
  /** viimeisen kirjoitetun numeron paikka, 0 = tarkka lauseke */
  res: number;
  /** kokonaisluvun lopun nollien paikka (1500 → 100), 0 = ei lopun nollia */
  nollat: number;
  /** merkitsevät numerot */
  sig: number;
  /** tarkka lauseke, kuten 2/3 tai e^3 - 1 */
  exact: boolean;
  unit: Yksikko | string | null;
  /** lausekkeessa on π: ilman yksikköä kulma on silloin radiaaneina */
  pi: boolean;
  /** sanottu suunta: "laski 12 %" = -1, "nousi 12 %" = 1, ei sanaa = 0, molemmat = null */
  suunta: 1 | -1 | 0 | null;
  /** kirjoitettu plusmerkki: "+12 %" */
  plus: boolean;
  /** "noin" tai ≈ */
  noin: boolean;
}

const ALAS = /(?<!\p{L})(?:laski|laskee|laskenut|laskua|aleni|alenee|alentunut|väheni|vähenee|vähentynyt|heikkeni|heikkenee|heikentynyt|pieneni|pienenee|pienentynyt|halpeni|halvempi|halvempaa|pienempi|vähemmän|tappio|tappiota|tappiollinen)(?!\p{L})/iu;
const YLOS = /(?<!\p{L})(?:nousi|nousee|noussut|nousua|kasvoi|kasvaa|kasvanut|kasvua|lisääntyi|lisääntynyt|suureni|suurenee|kallistui|kallistunut|vahvistui|kalliimpi|kalliimpaa|suurempi|enemmän|voitto|voittoa|voitollinen)(?!\p{L})/iu;
const suunta = (s: string): Arvo['suunta'] => (ALAS.test(s) ? (YLOS.test(s) ? null : -1) : YLOS.test(s) ? 1 : 0);

const MATH = /^(?:e|pi|sqrt|ln|log|lg|exp|sin|cos|tan|asin|acos|atan|abs)$/;

/** "€ 1250" ja "EUR 1250": merkki luvun edessä */
const VALUUTTA_EDESSA = /^(€|£|EUR|USD|SEK|NOK|DKK|GBP|CHF|JPY)\s*(-?\d+(?:\.\d+)?)(?=\s*$)/;

/** Yksi vastaus, esim. "x = 2", "noin 1234,6 euroa" tai "72 km/h = 20 m/s" (viimeinen yhtäsuuruus ratkaisee). */
function arvo(item: string): Arvo {
  const raw = item.replace(/\s+/g, '').replace(/\.$/, '').toLowerCase();
  const none: Arvo = { v: null, raw, res: 0, nollat: 0, sig: 0, exact: false, unit: null, pi: false, suunta: suunta(item), plus: /(?:^|[\s=≈])\+\s*\d/.test(item), noin: /≈|(?<!\p{L})(?:noin|n\.)/iu.test(item) };
  if (/[<>≤≥≠±∓]/.test(item) || /\d[eE][+-]?\d/.test(raw)) return none; // "2e-3" voi olla kymmenpotenssi tai Neperin luku
  let s = item.split(/=|≈/).at(-1)!.replace(/^[\s*]+|[\s.:]+$/g, '');
  // johdantosanat pois: "noin", "n."
  for (let m: RegExpMatchArray | null; (m = s.match(/^([A-Za-zäöåÄÖÅ]+(?:-[A-Za-zäöåÄÖÅ]+)*)(?:\.?:?\s+|:\s*)/)) && !MATH.test(m[1]) && !VALUUTTA_EDESSA.test(s); ) s = s.slice(m[0].length);
  s = s.replace(VALUUTTA_EDESSA, '$2 $1');
  let depth = 0, cut = s.length;
  for (const m of s.matchAll(/[A-Za-zäöåÄÖÅµμΩ]+|[%‰°€£℃()]/g)) {
    if (m[0] === '(') depth++;
    else if (m[0] === ')') depth--;
    else if (depth <= 0 && m[0] === 'e' && /\d$/.test(s.slice(0, m.index!)) && /^\s*(?:$|\/)/.test(s.slice(m.index! + 1))) {
      // "5000e" ja "12,50e" ovat euroja, "2e" voi olla kumpi vain
      if (!/^-?(?:\d{3,}|\d+\.\d\d)$/.test(s.slice(0, m.index!).trim())) return none;
      cut = m.index!;
      break;
    }
    // "12,50 e" on euroja, "2e^3" ja "2 e^3" ovat Neperin lukua
    else if (depth <= 0 && (!MATH.test(m[0]) || (m[0] === 'e' && /\d\s+$/.test(s.slice(0, m.index!)) && !/^\s*[\^(*]/.test(s.slice(m.index! + 1))))) {
      if (m[0] === 'e' && !/^-?(?:\d{3,}|\d+\.\d\d)$/.test(s.slice(0, m.index!).trim())) return none; // "5 e" voi olla 5 € tai 5·e
      cut = m.index!;
      break;
    }
  }
  const expr = s.slice(0, cut).replace(/[\s*/]+$/, '').trim();
  const v = laske(
    expr
      .replace(/\b(sqrt|ln|log|lg|exp|sin|cos|tan)\s*(\d+(?:\.\d+)?|pi|e)(?![\w.(])/g, '$1($2)')
      .replace(/(\d|\)|\bpi\b|\be\b)\s*(?=[(A-Za-z])/g, '$1*'),
  );
  if (v === null) return none;
  const lit = expr.replace(/\s/g, '').match(/^[+-]?(\d+)(?:\.(\d+))?(?:\*10\^\(?([+-]?\d+)\)?)?$/);
  if (!lit) return { v, raw, res: 0, nollat: 0, sig: Infinity, exact: true, unit: yksikko(s.slice(cut)), pi: /\bpi\b/.test(expr), suunta: none.suunta, plus: none.plus, noin: none.noin };
  const [, whole, frac = '', exp = '0'] = lit;
  const digits = (whole + frac).replace(/^0+/, '');
  return { v, raw, res: 10 ** (Number(exp) - frac.length), nollat: !frac && /0$/.test(digits) ? 10 ** (Number(exp) + digits.match(/0+$/)![0].length) : 0, sig: frac ? digits.length : digits.replace(/0+$/, '').length, exact: false, unit: yksikko(s.slice(cut)), pi: false, suunta: none.suunta, plus: none.plus, noin: none.noin };
}

/** Kahden luvun vertailu. Karkeampi luku saa olla toisen oikein pyöristetty arvo, kun siinä on vähintään kaksi merkitsevää numeroa. */
function luvut(o: Arvo, k: Arvo, fo: number, fk: number, aine: Aine): Vertailu {
  const a = o.v! * fo, b = k.v! * fk, ra = o.res * fo, rb = k.res * fk, d = Math.abs(a - b);
  // matematiikassa vain laskutarkkuus, fysiikassa ja kemiassa myös vakioiden pieni ero (g = 9,8 tai 9,81)
  if (d <= Math.max(Math.abs(a), Math.abs(b)) * (aine === 'MA' ? 1e-4 : 1e-2)) return 'sama';
  // 1500 voi olla pyöristetty luvusta 1467: tarkkuutta ei voi tietää
  if ([[o, fo], [k, fk]].some(([x, f]) => (aine !== 'MA' || (x as Arvo).noin) && (x as Arvo).sig >= 2 && d <= 0.5 * (x as Arvo).nollat * (f as number) * (1 + 1e-9))) return 'epäselvä';
  // sama tarkkuus: pyöristys ei selitä eroa
  if (Math.abs(ra - rb) <= Math.max(ra, rb) * 1e-6 || d > 0.5 * (ra + rb) * (1 + 1e-9)) return 'eri';
  if (k.exact && !o.exact) return 'epäselvä'; // tarkka arvo voi olla pyydetty
  const own = ra >= rb;
  if ((own ? o.sig : k.sig) >= Math.min(2, own ? k.sig : o.sig)) return 'sama';
  return own ? 'eri' : 'epäselvä';
}

const VALUUTAT = ['€', 'USD', 'GBP', 'CHF', 'JPY', 'SEK', 'NOK', 'DKK', 'kr'];
const muutos = ({ unit: u }: Arvo): boolean => !!u && typeof u === 'object' && (!!u.d.pp || (u.f === 0.01 && !u.kulma && !Object.keys(u.d).length) || VALUUTAT.some((x) => u.d[x]));
const KRUUNUT = ['SEK', 'NOK', 'DKK'];
/** Kaksi lukua, joilla kummallakin on tunnettu yksikkö. */
function laadut(o: Arvo, k: Arvo, uo: Yksikko, uk: Yksikko, aine: Aine): Vertailu {
  if (samaLaatu(uo, uk)) {
    const r = luvut(o, k, uo.f, uk.f, aine);
    if (r !== 'sama') return r;
    const a = o.v! * uo.f, b = k.v! * uk.f, d = Math.abs(a - b), tarkka = d <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9;
    // 13,66 vuotta ja 14 vuotta: kysyttiinkö täysiä vuosia, sitä luvuista ei näe
    if (uo.d.kk === 1 && !tarkka && (uo.f !== uk.f || o.res >= 1 || k.res >= 1)) return 'epäselvä';
    // isossa summassa yli euron ero voi olla väärä vastaus eikä pyöristys
    return aine === 'MA' && uo.d['€'] && d > 1 && o.res <= 1 && k.res <= 1 && !o.noin && !k.noin ? 'epäselvä' : r;
  }
  const on = (x: string) => !!uo.d[x] || !!uk.d[x], luku = () => luvut(o, k, 1, 1, aine);
  // pelkkä "kr" käy kaikille kruunuille
  if ((uo.d.kr && KRUUNUT.some((x) => uk.d[x])) || (uk.d.kr && KRUUNUT.some((x) => uo.d[x]))) return luku();
  if (on('kk') && on('s')) return 'epäselvä'; // vuosi ei ole tasan päiviä
  if (aine !== 'MA' && (on('kk') || VALUUTAT.some(on))) return 'epäselvä'; // "5 v" voi olla voltteja, "2 e" alkeisvarauksia
  // "448 €/kk" ja "448 €": kuukausierä
  if (uo.d['€'] === 1 && uk.d['€'] === 1 && [uo, uk].every((u) => u.f === 1 && Object.keys(u.d).every((x) => x === '€' || (x === 'kk' && u.d.kk === -1)))) return luku();
  if (on('pp') && luku() === 'sama') return 'epäselvä'; // 2 % ja 2 prosenttiyksikköä
  return 'eri';
}

function arvot(o: Arvo, k: Arvo, aine: Aine): Vertailu {
  // suuntasana kertoo etumerkin vain muutoksessa: "laski 12 %", "tappio 350 €", ei "pienempi ratkaisu on 3"
  if (o.v !== null && k.v !== null && (o.suunta !== 0 || k.suunta !== 0) && aine === 'MA' && [o, k].some(muutos)) {
    const ilman = (x: Arvo, v: number): Arvo => ({ ...x, v, suunta: 0 });
    if (o.suunta === null || k.suunta === null) return arvot(ilman(o, Math.abs(o.v)), ilman(k, Math.abs(k.v)), aine) === 'eri' ? 'eri' : 'epäselvä';
    // miinusmerkki kertoo suunnan ilman sanaakin; pelkkä "12 %" jättää suunnan sanomatta
    const so = o.v < 0 ? -1 : o.plus ? 1 : o.suunta, sk = k.v < 0 ? -1 : k.plus ? 1 : k.suunta;
    if (so && sk && so !== sk) return 'eri';
    return arvot(ilman(o, Math.abs(o.v)), ilman(k, Math.abs(k.v)), aine);
  }
  if (o.v === null || k.v === null) return o.raw && o.raw === k.raw ? 'sama' : 'epäselvä';
  const [uo, uk] = [o.unit, k.unit];
  if (typeof uo === 'string' || typeof uk === 'string') {
    if (uo === uk) return luvut(o, k, 1, 1, aine);
    if (uo !== null && uk !== null) return 'epäselvä';
    const r = luvut(o, k, 1, 1, aine);
    return r === 'eri' ? 'epäselvä' : r;
  }
  if (uo && uk) return laadut(o, k, uo, uk, aine);
  const u = uo ?? uk;
  if (u?.kulma) {
    // π-lauseke ilman yksikköä on radiaaneina: π/6 = 30°. Pelkkä luku voi olla asteina, joten 30 ja 30 rad eivät ole varmasti sama.
    if ((uo ? k : o).pi) return luvut(o, k, uo?.f ?? 1, uk?.f ?? 1, aine);
    if (u.f === 1) return 'epäselvä';
  }
  if (!u && o.pi !== k.pi) {
    // 30 ja π/6: ehkä asteet ilman merkkiä
    const r = luvut(o, k, 1, 1, aine);
    return r === 'eri' && luvut(o, k, o.pi ? 1 : Math.PI / 180, k.pi ? 1 : Math.PI / 180, aine) === 'sama' ? 'epäselvä' : r;
  }
  // yksikkö puuttuu toiselta: verrataan kirjoitettuja lukuja, ja kerrannaisyksikön (kPa, %) kanssa ero jää epäselväksi
  const r = luvut(o, k, 1, 1, aine);
  return r === 'eri' && (uo ?? uk ?? U(1)).f !== 1 ? 'epäselvä' : r;
}

/** Ratkaisujoukko: järjestys saa vaihdella, määrän pitää täsmätä. */
function joukko(a: Arvo[], b: Arvo[], aine: Aine): Vertailu {
  if (!a.length || !b.length || a.length > 8 || b.length > 8) return 'epäselvä';
  if (a.length !== b.length) return [...a, ...b].every((x) => x.v !== null && typeof x.unit !== 'string') ? 'eri' : 'epäselvä';
  const r = a.map((x) => b.map((y) => arvot(x, y, aine)));
  const pari = (ok: (v: Vertailu) => boolean) => {
    const go = (i: number, used: number[]): boolean => i === a.length || b.some((_, j) => !used.includes(j) && ok(r[i][j]) && go(i + 1, [...used, j]));
    return go(0, []);
  };
  return pari((v) => v === 'sama') ? 'sama' : pari((v) => v !== 'eri') ? 'epäselvä' : 'eri';
}

/** Vastaus kohtiin a), b)… ja kohdan sisällä ratkaisuihin ("x = 2 tai x = 5", "x = 2, x = 5"). */
function osat(src: string): { label: string; items: string[] }[] {
  const s = tavallinen(src);
  let ms = [...s.matchAll(/(?:^|[\s,;])([a-hA-H])\)/g)];
  // "a. 5 b. 7", vain kun kirjaimet ovat järjestyksessä ("5 e." on euroja)
  if (!ms.length && /^\s*a\.\s/i.test(s)) {
    let n = 0;
    const p = [...s.matchAll(/(?:^|[\s,;])([a-hA-H])\.(?=\s)/g)].filter((m) => m[1].toLowerCase() === 'abcdefgh'[n] && ++n);
    if (p.length > 1) ms = p;
  }
  const parts = ms.length ? ms.map((m, i) => ({ label: m[1].toLowerCase(), text: s.slice(m.index! + m[0].length, ms[i + 1]?.index ?? s.length) })) : [{ label: '', text: s }];
  return parts.map((p) => {
    const items: string[] = [];
    let depth = 0, cur = '';
    for (const c of p.text.replace(/\s(?:tai|ja|sekä|or|and)\s/gi, ';')) {
      if (c === '(') depth++;
      else if (c === ')') depth--;
      if (depth <= 0 && /[;,\n]/.test(c)) {
        items.push(cur);
        cur = '';
      } else cur += c;
    }
    items.push(cur);
    return { label: p.label, items: items.map((x) => x.trim()).filter((x) => /[\p{L}\d%€°]/u.test(x)) };
  });
}

const pahin = (rs: Vertailu[]): Vertailu => (rs.includes('eri') ? 'eri' : !rs.length || rs.includes('epäselvä') ? 'epäselvä' : 'sama');

/** Opiskelijan vastaus (own) tarkistettuun vastaukseen (ans). Epäselvää ei koskaan sanota virheeksi. */
export function compareAnswers(own: string, ans: string, aine: Aine = 'MA'): Vertailu {
  const eo = equations(own), ea = equations(ans);
  if (eo.length || ea.length) {
    if (!eo.length || !ea.length || ea.some((e) => balance(e))) return 'epäselvä';
    if (eo.some((e) => balance(e))) return 'eri';
    const all = (x: Yhtalo[]) => x.map(key).sort().join('|');
    return all(eo) === all(ea) ? 'sama' : 'eri';
  }
  const A = osat(own), B = osat(ans);
  if (!A[0].label !== !B[0].label) return 'epäselvä';
  const labels = [...new Set([...A, ...B].map((p) => p.label))];
  return pahin(
    labels.map((l) => {
      const a = A.find((p) => p.label === l), b = B.find((p) => p.label === l);
      return a && b ? joukko(a.items.map(arvo), b.items.map(arvo), aine) : 'epäselvä';
    }),
  );
}

/** Ovatko kaksi vastausta varmasti samat? Epäselvä on eri: tehtävän tuplatarkistus hylkää sen. */
export const sameAnswer = (a: string, b: string, aine: Aine = 'MA'): boolean => compareAnswers(a, b, aine) === 'sama';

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

/** Vihkon viimeisen Vastaus-rivin teksti. Jos rivi on tyhjä, vastaus on seuraavalla rivillä; kohdat b), c)… voivat jatkua omilla riveillään. */
function ownAnswerText(text: string): string {
  const rows = text.split('\n').map((r) => r.replace(/^>>>\s*/, ''));
  let at = rows.findLastIndex((r) => /\bvastaus\s*:/i.test(r));
  // lyhenne rivin alussa: "v: 100 €", "vast. 100 €"
  const lyhyt = /^[\s*]*(?:v\s*:|vast\s*[.:]+)[\s*]*/i;
  // "Oma vastaus:" on tehtävän pohjan otsikko, joten sen alla oleva lyhenne on varsinainen vastausrivi
  const lyh = rows.findLastIndex((r) => lyhyt.test(r) && !!r.replace(lyhyt, '').trim());
  const oma = lyh > at;
  if (oma) at = lyh;
  if (at < 0) return '';
  const first = rows[at].replace(oma ? lyhyt : /^[\s\S]*\bvastaus\s*:[\s*]*/i, '').trim();
  const out = first ? [first] : [];
  const loput = rows.slice(at + 1).map((x) => x.trim()).filter(Boolean);
  // tyhjän Vastaus-rivin alle kirjoitettu lasku ei ole vastaus
  if (!first && loput.length > 1 && loput[0].includes('=') && !/^\$?\s*[a-h]\)/.test(loput[0])) return '';
  for (const r of loput) {
    if (!out.length || /^\$?\s*[a-h]\)/.test(r)) out.push(r);
    else break;
  }
  return out.join('\n');
}

/** Vihkon Vastaus-rivi verrattuna tehtävän vastaukseen. null = Vastaus-riviä ei ole tai vastaus on reaktioyhtälö. */
export function ownAnswer(text: string, ans: string, aine: Aine): Vertailu | null {
  const own = ownAnswerText(text);
  return own && !equations(ans).length ? compareAnswers(own, ans, aine) : null;
}

/** Vertaa vihkon Vastaus-riviä tehtävän vastaukseen: tieto tekoälylle, joka laskee itse epätarkasti. Tyhjä, jos vastausta ei ole tai vertailu on epäselvä. */
export function answerFacts(text: string, ans: string, aine: Aine): string {
  const r = ownAnswer(text, ans, aine);
  if (r === 'eri') return '- Opiskelijan vastaus EROAA tehtävän vastauksesta. Etsi ensimmäinen kohta, joka on väärin. Jos ratkaisusta ei löydy virhettä, tehtävän oma vastaus voi olla väärin: sano silloin se.';
  if (r !== 'sama') return '';
  if (unitMissing(text, ans, aine)) return '- Vastauksen lukuarvo on oikein, mutta siitä PUUTTUU YKSIKKÖ. Se on ratkaisun ainoa virhe. Ensimmäinen rivi on "**Tässä on virhe**" ja toinen rivi kertoo, että yksikkö puuttuu.';
  return '- Opiskelijan vastaus on OIKEIN, myös yksikkö. Ensimmäinen rivi on "**Oikein**".';
}

/**
 * Tarkista ratkaisu -sivu: opiskelijan vastaus (Vastaus-rivi, muuten viimeinen rivi) kirjan vastaukseen.
 * Tieto tekoälylle. Tyhjä, jos vastausta ei löydy tai vertailu on epäselvä. Kirjankin vastaus voi olla väärin.
 */
export function bookFacts(own: string, book: string, aine: Aine): { r: Vertailu | null; text: string } {
  const a = ownAnswerText(own) || (own.trim().split('\n').at(-1) ?? '').trim();
  if (!a || !book.trim()) return { r: null, text: '' };
  const r = compareAnswers(a, book, aine);
  if (r === 'eri') return { r, text: '- Opiskelijan vastaus EROAA kirjan vastauksesta. Etsi ensimmäinen kohta, joka on väärin. Jos huolellisesta ratkaisusta ei löydy virhettä, kirjan vastaus voi olla väärin: sano silloin se suoraan.' };
  if (r !== 'sama') return { r, text: '' };
  const u = yksikoita(a, book);
  if (aine !== 'MA' && u.own < u.key) return { r, text: '- Vastauksen lukuarvo on sama kuin kirjassa, mutta siitä PUUTTUU YKSIKKÖ.' };
  return { r, text: '- Opiskelijan vastaus on sama kuin kirjan vastaus. Tarkista silti välivaiheet.' };
}

/** Montako yksiköllistä lukua. Jos avaimessa on kulma, π-lauseke ilman yksikköä käy radiaaneina. */
const yksikoita = (own: string, ans: string) => {
  const key = osat(ans).flatMap((p) => p.items.map(arvo));
  const kulma = key.some((x) => typeof x.unit === 'object' && !!x.unit?.kulma);
  const n = (xs: Arvo[]) => xs.filter((x) => x.v !== null && (x.unit !== null || (kulma && x.pi))).length;
  return { own: n(osat(own).flatMap((p) => p.items.map(arvo))), key: n(key) };
};
const unitMissing = (text: string, ans: string, aine: Aine) => {
  const u = yksikoita(ownAnswerText(text), ans);
  return aine !== 'MA' && u.own < u.key;
};

/** Vastaus-rivi on varmasti sama kuin tehtävän vastaus, yksikköä myöten: tulos kirjataan ilman tekoälyä. */
export const surelyRight = (text: string, ans: string, aine: Aine): boolean => ownAnswer(text, ans, aine) === 'sama' && !unitMissing(text, ans, aine);
