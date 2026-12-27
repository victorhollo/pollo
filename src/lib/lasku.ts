// Laskin tekoälyn tehtäville: tekoäly antaa lausekkeen ja sovellus laskee luvun, koska kielimallin potenssilaskut ovat epätarkkoja.

const F: Record<string, (x: number, d?: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  lg: Math.log10,
  ceil: (x) => Math.ceil(x - 1e-9),
  floor: (x) => Math.floor(x + 1e-9),
  // kulmat asteina
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI,
  acos: (x) => (Math.acos(x) * 180) / Math.PI,
  atan: (x) => (Math.atan(x) * 180) / Math.PI,
  // kulmat radiaaneina (värähtely, ympyräliike, aallot)
  sinr: Math.sin,
  cosr: Math.cos,
  tanr: Math.tan,
  asinr: Math.asin,
  acosr: Math.acos,
  atanr: Math.atan,
  round: (x, d = 0) => Math.round(x * 10 ** d + Math.sign(x) * 1e-9) / 10 ** d,
};

/** Lausekkeen arvo, tai null jos lauseketta ei ymmärretä. */
export function laske(src: string, k?: number): number | null {
  const s = src.replace(/\*\*/g, '^').replace(/[−–]/g, '-').replace(/[·×]/g, '*');
  const t = s.match(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[a-zA-Zπ]+|[-+*/^(),]|\S/g) ?? [];
  let i = 0;
  const fail = (): never => { throw new Error('lauseke'); };
  const eat = (x: string) => (t[i] === x ? !!++i : false);
  const sum = (): number => {
    let v = product();
    for (;;) {
      if (eat('+')) v += product();
      else if (eat('-')) v -= product();
      else return v;
    }
  };
  const product = (): number => {
    let v = unary();
    for (;;) {
      if (eat('*')) v *= unary();
      else if (eat('/')) v /= unary();
      else return v;
    }
  };
  const unary = (): number => (eat('-') ? -unary() : eat('+') ? unary() : power());
  const power = (): number => {
    const v = atom();
    return eat('^') ? v ** unary() : v;
  };
  const atom = (): number => {
    if (eat('(')) {
      const v = sum();
      return eat(')') ? v : fail();
    }
    const x = t[i++] ?? fail();
    if (/^\d/.test(x)) return Number(x);
    if (x === 'pi' || x === 'π') return Math.PI;
    if (x === 'e') return Math.E;
    if (x === 'k' && k !== undefined) return k;
    if (x === 'sum' && k === undefined) return series();
    if (!Object.hasOwn(F, x) || !eat('(')) return fail();
    const a = sum();
    const d = eat(',') ? sum() : undefined;
    return eat(')') ? F[x](a, d) : fail();
  };
  // sum(lauseke, k, alku, loppu)
  const series = (): number => {
    const from = i + 1;
    let depth = 0;
    if (t[i] !== '(') return fail();
    for (; i < t.length; i++) {
      if (t[i] === '(') depth++;
      else if (t[i] === ')') depth--;
      else if (t[i] === ',' && depth === 1) break;
    }
    const body = t.slice(from, i).join(' ');
    if (!eat(',') || !eat('k') || !eat(',')) return fail();
    const a = sum();
    if (!eat(',')) return fail();
    const b = sum();
    if (!eat(')') || !Number.isInteger(a) || !Number.isInteger(b) || b < a || b - a > 5000) return fail();
    let v = 0;
    for (let n = a; n <= b; n++) v += laske(body, n) ?? fail();
    return v;
  };
  try {
    const v = sum();
    return i === t.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

export const LASKU_OHJE = `Älä laske lopullisia lukuja itse: sovellus laskee ne lausekkeista. Merkitse vastaukseen jokaisen lasketun luvun paikalle {1}, {2}… ja anna niiden lausekkeet samassa järjestyksessä kentässä "laskut".
- "lasku": lauseke pelkillä luvuilla, desimaalipiste, merkit + - * / ^ ( ) ja funktiot sqrt, ln, log, exp, abs, ceil, floor, sin, cos, tan, asin, acos, atan (kulmat asteina), sinr, cosr, tanr, asinr, acosr, atanr (kulmat radiaaneina) sekä pi. Käytä samaa kulmayksikköä kuin tehtävänanto: asteet sin(30), radiaanit sinr(2*pi*0.5*0.3) (esim. värähtelyn vaihe ωt ja kulmanopeus). Summa: sum(500*1.02^k, k, 1, 10). Ei muita muuttujia, yksiköitä, yhtäsuuruusmerkkiä eikä valmiiksi pyöristettyjä välituloksia.
- "des": montako desimaalia vastaukseen tulee (0–6).
- Kulma vastauksessa aina yksikön kanssa: "{1}°" tai "{1} rad".
- Kymmenpotenssimuodossa kirjoita potenssi vastaukseen ja jaa se pois lausekkeesta: "{1} · 10^5 Pa".
Esimerkki: "ans":"a) {1} €, b) {2} €","laskut":[{"lasku":"20000*0.003/(1-1.003^(-48))","des":2},{"lasku":"20000*0.003","des":2}]
Jos vastaus on kaava, reaktioyhtälö tai sana, kirjoita se suoraan ja anna "laskut":[].`;

/** Vastaus, jonka luvut sovellus on laskenut. null = lauseke puuttuu tai on virheellinen. */
export function vastaus(r: { ans?: unknown; laskut?: unknown }): string | null {
  const laskut = Array.isArray(r.laskut) ? (r.laskut as { lasku?: unknown; des?: unknown }[]) : [];
  let ok = true;
  const ans = String(r.ans ?? '').replace(/\{(\d)\}/g, (all, n, at: number, s: string) => {
    if (/[\^_a-zA-Z]/.test(s[at - 1] ?? '')) return all; // LaTeXia: x^{2}, \sqrt{2}
    const l = laskut[Number(n) - 1];
    const v = l && laske(String(l.lasku ?? ''));
    if (typeof v !== 'number') return (ok = false), all;
    const des = Math.min(6, Math.max(0, Math.round(Number(l.des ?? 2)) || 0));
    const x = v.toFixed(des);
    return (Number(x) === 0 ? x.replace('-', '') : x).replace('.', ',');
  });
  return ok && ans.trim() ? ans.trim() : null;
}
