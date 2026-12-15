// Koealue: opettajan ilmoittamat koealueen kohdat moduulille. Liitetystä tekstistä jokainen rivi on oma kohtansa.
import type { Page } from './db';
import { pageTitle } from './title';

const BULLET = /^\s*(?:[-*•–—·▪◦‣○●□☐✓✔]|\[[ xX]?\]|\(?\d{1,3}[.)]|\(?[a-z]\))\s+/;
const low = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Liitetty teksti kohdiksi: luettelomerkit ja numerot pois, tyhjät ja jo listalla olevat pois. */
export function parseLines(text: string, have: string[] = []): string[] {
  const seen = new Set(have.map(low));
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let t = raw;
    while (BULLET.test(t)) t = t.replace(BULLET, '');
    t = t.replace(/\s+/g, ' ').trim();
    if (!t || seen.has(low(t))) continue;
    seen.add(low(t));
    out.push(t.slice(0, 300));
  }
  return out;
}

/** Sivu, jonka nimi löytyy kohdan tekstistä (tai päinvastoin). Pisin nimi voittaa. */
export function matchPage(text: string, pages: Page[]): Page | undefined {
  const t = low(text);
  if (t.length < 4) return;
  let best: Page | undefined;
  let len = 0;
  for (const p of pages) {
    const name = low(pageTitle(p));
    if (name.length < 4) continue;
    if ((t.includes(name) || name.includes(t)) && name.length > len) (best = p), (len = name.length);
  }
  return best;
}
