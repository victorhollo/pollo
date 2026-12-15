// Sivun näkyvä nimi. Otsikkoa ei tarvitse kirjoittaa: muistiinpanon nimi on sen ensimmäinen rivi,
// laskuvihkon nimi vihkon oma otsikko ja muuten tyyppi ja päivä. "Nimetöntä" sivua ei ole.
import type { Page } from './db';
import { isHtml, noteHtml } from './note';
import { readDoc } from './vihko';
import { karttaTitle } from './kartta';
import { KINDS, readH } from './harjoitus';

export const TYPE_LABEL: Record<string, string> = { muistiinpano: 'Muistiinpano', materiaali: 'Materiaali', ajatuskartta: 'Ajatuskartta', laskuvihko: 'Laskuvihko', harjoitus: 'Vastausharjoitus' };

const cache = new Map<string, string>();
const cut = (s: string) => (s.length > 70 ? s.slice(0, 68).replace(/\s+\S*$/, '') + '…' : s);

/** Muistiinpanon ensimmäinen ei-tyhjä rivi (otsikko, kappale tai listan kohta). */
export function firstLine(body: string): string {
  if (!body.trim()) return '';
  let t = cache.get(body);
  if (t === undefined) {
    if (isHtml(body)) {
      const el = new DOMParser().parseFromString(noteHtml(body), 'text/html').body;
      const b = [...el.querySelectorAll('h1,h2,h3,h4,p,li,summary,td')].find((x) => x.textContent?.trim());
      t = (b?.textContent ?? '').replace(/\s+/g, ' ').trim();
    } else t = body.split('\n').map((l) => l.replace(/^[#>\-*\s\d.)]+/, '').replace(/[*_=`]/g, '').trim()).find(Boolean) ?? '';
    t = cut(t);
    if (cache.size > 500) cache.clear();
    cache.set(body, t);
  }
  return t;
}

export const shortDay = (ms: number) => new Date(ms).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric' });

/** Otsikko, jos sitä ei ole kirjoitettu itse. */
export function autoTitle(p: Page): string {
  if (p.type === 'muistiinpano' || p.type === 'materiaali') {
    const f = firstLine(p.body);
    if (f) return f;
  }
  if (p.type === 'ajatuskartta') {
    const t = karttaTitle(p.body);
    if (t) return cut(t);
  }
  if (p.type === 'laskuvihko') {
    const t = String(readDoc(p.body)?.title ?? "").trim();
    if (t) return cut(t);
  }
  if (p.type === 'harjoitus') {
    const h = readH(p.body);
    if (h) return `${KINDS[h.kind].label} ${shortDay(p.created)}`;
  }
  return `${TYPE_LABEL[p.type] ?? 'Sivu'} ${shortDay(p.created)}`;
}

export const pageTitle = (p: Page) => p.title.trim() || autoTitle(p);
