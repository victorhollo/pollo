// Tiivistelmä: moduulin muistiinpanoista Muista!-laatikot ja korostukset sekä sivujen kortit yhdelle sivulle.
import type { Card, Data, Page } from './db';
import { pagesOf } from './db';
import { noteHtml } from './note';

export interface Korostus {
  text: string;
  color: string;
}
export interface TiivisSivu {
  page: Page;
  muista: string[];
  korostukset: Korostus[];
  kortit: Card[];
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Muista!-laatikot ja korostukset muistiinpanon HTML:stä. Vierekkäiset saman värin korostukset yhdistetään. */
export function poimi(html: string): { muista: string[]; korostukset: Korostus[] } {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const muista = [...body.querySelectorAll('div[data-type="callout"]')]
    .map((el) => [...el.children].map((c) => clean(c.textContent ?? '')).filter(Boolean).join('\n') || clean(el.textContent ?? ''))
    .filter(Boolean);
  const korostukset: Korostus[] = [];
  let prev: Element | null = null;
  for (const m of body.querySelectorAll('mark')) {
    const text = clean(m.textContent ?? '');
    const color = m.getAttribute('data-color') ?? 'keltainen';
    const last = korostukset[korostukset.length - 1];
    // sama korostus voi katketa lihavoinnin tms. kohdalta: <mark>a</mark><b><mark>b</mark></b>
    if (last && prev && last.color === color && follows(prev, m)) last.text = clean(last.text + (spaceBetween(prev, m) ? ' ' : '') + text);
    else if (text) korostukset.push({ text, color });
    prev = m;
  }
  const seen = new Set<string>();
  return { muista, korostukset: korostukset.filter((k) => k.text.length > 1 && !seen.has(k.text.toLowerCase()) && seen.add(k.text.toLowerCase())) };
}

/** Onko b heti a:n jälkeen samassa kappaleessa (välissä vain tyhjää tai merkintöjä ilman tekstiä). */
function follows(a: Element, b: Element) {
  const blockOf = (e: Element) => e.closest('p,li,h1,h2,h3,h4,td,th,blockquote,div');
  if (blockOf(a) !== blockOf(b)) return false;
  const r = document.createRange();
  r.setStartAfter(a);
  r.setEndBefore(b);
  return !r.toString().trim();
}
const spaceBetween = (a: Element, b: Element) => {
  const r = document.createRange();
  r.setStartAfter(a);
  r.setEndBefore(b);
  return r.toString().length > 0 || /\s$/.test(a.textContent ?? '') || /^\s/.test(b.textContent ?? '');
};

/** Moduulin sivut järjestyksessä; mukana vain sivut, joilla on jotain tiivistettävää. */
export function tiivistelma(d: Data, moduleId: string): TiivisSivu[] {
  return pagesOf(d, moduleId)
    .map((page) => {
      const { muista, korostukset } = page.type === 'muistiinpano' || page.type === 'materiaali' ? poimi(noteHtml(page.body)) : { muista: [], korostukset: [] };
      const kortit = d.cards.filter((c) => c.pageId === page.id && !c.occ);
      return { page, muista, korostukset, kortit };
    })
    .filter((s) => s.muista.length || s.korostukset.length || s.kortit.length);
}
