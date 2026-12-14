// Kaavat (KaTeX). Ladataan vasta, kun näytettävässä tekstissä on kaava, jotta muu sovellus pysyy kevyenä.
// Muistiinpanossa kaava on <span data-latex> tai <div data-latex> (kaavarivi), kortin tekstissä $…$ tai $$…$$.
import { useEffect, useState } from 'react';

type K = typeof import('katex').default;
let k: K | null = null;
let loading: Promise<void> | null = null;
export const loadKatex = () => (loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => void (k = m.default)));

/** Kaava HTML:ksi. Virheellinen kaava näkyy punaisena tekstinä, ei kaada näkymää. */
export const tex = (latex: string, display = false) => (k ? k.renderToString(latex, { displayMode: display, throwOnError: false }) : esc(latex));

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** $$…$$ tai $…$ tekstissä (sisältö ei ala eikä lopu välilyöntiin, jotta "5 $ ja 6 $" ei ole kaava). */
export const MATH_IN_TEXT = /\$\$([^$]+?)\$\$|\$([^$\s](?:[^$\n]*?[^$\s])?)\$/g;
export const hasMath = (s: string) => /data-latex="/.test(s) || new RegExp(MATH_IN_TEXT.source).test(s);

/** Lataa KaTeXin tarvittaessa; true kun kaavat voi näyttää. */
export function useMath(need: boolean) {
  const [ready, setReady] = useState(!!k);
  useEffect(() => {
    if (need && !k) void loadKatex().then(() => setReady(true));
  }, [need]);
  return ready || !!k;
}

/** Kaavanapit: näkyvä merkki, LaTeX ja nimi. */
export const SYMS: [string, string, string][] = [
  ['a⁄b', '\\frac{}{}', 'Murtoluku'], ['√', '\\sqrt{}', 'Neliöjuuri'], ['x²', '^{2}', 'Potenssi'], ['xₙ', '_{}', 'Alaindeksi'], ['·', '\\cdot ', 'Kertomerkki'],
  ['±', '\\pm ', 'Plus-miinus'], ['≈', '\\approx ', 'Likimain'], ['≤', '\\leq ', 'Pienempi tai yhtä suuri'], ['≥', '\\geq ', 'Suurempi tai yhtä suuri'],
  ['π', '\\pi ', 'Pii'], ['Δ', '\\Delta ', 'Delta'], ['°', '^\\circ ', 'Aste'], ['→', '\\rightarrow ', 'Nuoli'], ['teksti', '\\text{}', 'Teksti tai yksikkö kaavassa'],
];

/** Lisää kaavanapin LaTeXin kohtaan a–b; palauttaa uuden tekstin ja kursorin paikan (ensimmäisten {} sisällä). */
export const putSnippet = (v: string, a: number, b: number, snip: string) => {
  const brace = snip.indexOf('{}');
  return { v: v.slice(0, a) + snip + v.slice(b), at: a + (brace >= 0 ? brace + 1 : snip.length) };
};

/** Puhdistetun muistiinpano-HTML:n kaavaelementit näkyviksi. */
export const withMath = (html: string) =>
  html.replace(/<(span|div)( [^>]*?data-latex="([^"]*)"[^>]*)><\/\1>/g, (_m, tag: string, attrs: string, l: string) =>
    `<${tag}${attrs} class="${tag === 'div' ? 'math-block' : 'math'}">${tex(unesc(l), tag === 'div')}</${tag}>`,
  );

/** Kortin teksti, jossa $…$-kaavat, HTML:ksi. */
export const textWithMath = (s: string) => {
  let out = '', last = 0;
  for (const m of s.matchAll(MATH_IN_TEXT)) {
    out += esc(s.slice(last, m.index)) + (m[1] !== undefined ? `<span class="math-block">${tex(m[1].trim(), true)}</span>` : `<span class="math">${tex(m[2])}</span>`);
    last = m.index! + m[0].length;
    if (m[1] !== undefined && s[last] === '\n') last++; // kaavarivi on jo oma rivinsä
  }
  return out + esc(s.slice(last));
};
