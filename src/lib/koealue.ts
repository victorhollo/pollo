// Koealue: opettajan ilmoittamat koealueen kohdat moduulille. Liitetystä tekstistä jokainen rivi on oma kohtansa.
import type { Page } from './db';
import { pageTitle } from './title';

const BULLET = /^\s*(?:[-*•–—·▪◦‣○●□☐✓✔]|\[[ xX]?\]|\(?\d{1,3}[.)]|\(?[a-z]\))\s+/;
const low = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

const NRO = String.raw`\d{1,3}(?:\.\d{1,2})?\.?`;
const VALI = String.raw`${NRO}(?:\s*[-–—]\s*${NRO})?`;
const LISTA = String.raw`${VALI}(?:\s*(?:,|;|&|\+|ja|sekä)\s*${VALI})*`;
const KAPPALEET = new RegExp(String.raw`^(?:koealue\s*:?\s*)?(?:(kappale(?:et)?|kpl(?::?t)?|kap|luvut|luku|osiot|osio)\b\.?\s*:?\s*)?(${LISTA})(?:\s*[,(]?\s*(?:ei|paitsi)\s+(?:kappale(?:tta|ita)?\s+|kpl\s+)?(${LISTA})\)?)?$`, 'i');

/** "1–3, 5" → 1, 2, 3, 5 ja "2.1–2.3" → 2.1, 2.2, 2.3. null = epäselvä väli. */
function numerot(lista: string): string[] | null {
  const out: string[] = [];
  for (const osa of lista.match(new RegExp(VALI, 'g')) ?? []) {
    const [a, b] = osa.split(/\s*[-–—]\s*/).map((x) => x.replace(/\.$/, ''));
    if (!b) {
      out.push(a);
      continue;
    }
    const [a1, a2] = a.split('.'), [b1, b2] = b.split('.');
    if (!a2 !== !b2 || (a2 && a1 !== b1)) return null;
    const alku = +(a2 ?? a1), loppu = +(b2 ?? b1);
    if (loppu <= alku || loppu - alku >= 40) return null;
    for (let i = alku; i <= loppu; i++) out.push(a2 ? `${a1}.${i}` : String(i));
  }
  return [...new Set(out)];
}

/** "Kappaleet 1–7" omiksi kohdikseen: Kappale 1, Kappale 2… Muu teksti jää sellaisenaan. */
export function kappaleet(text: string): string[] {
  const m = KAPPALEET.exec(text);
  if (!m || (!m[1] && !/[-–—]/.test(m[2]))) return [text];
  const kaikki = numerot(m[2]), pois = m[3] ? numerot(m[3]) : [];
  const n = kaikki && pois ? kaikki.filter((x) => !pois.includes(x)) : [];
  if (n.length < 2) return [text];
  const sana = /^lu/i.test(m[1] ?? '') ? 'Luku' : /^os/i.test(m[1] ?? '') ? 'Osio' : 'Kappale';
  return n.map((x) => `${sana} ${x}`);
}

/** Liitetty teksti kohdiksi: luettelomerkit ja numerot pois, tyhjät ja jo listalla olevat pois. */
export function parseLines(text: string, have: string[] = []): string[] {
  const seen = new Set(have.map(low));
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let t = raw;
    while (BULLET.test(t)) t = t.replace(BULLET, '');
    t = t.replace(/\s+/g, ' ').trim();
    for (const k of t ? kappaleet(t) : []) {
      if (seen.has(low(k))) continue;
      seen.add(low(k));
      out.push(k.slice(0, 300));
    }
  }
  return out;
}

/** Sisältyykö b a:han niin, ettei "kappale 1" osu "kappale 10":een tai "kappale 1.2":een? */
const sisaltaa = (a: string, b: string) => {
  for (let i = a.indexOf(b); i >= 0; i = a.indexOf(b, i + 1)) {
    const jalkeen = a.slice(i + b.length);
    if (!(/\d$/.test(b) && /^(\d|[.,]\d)/.test(jalkeen)) && !(/^\d/.test(b) && /(\d|\d[.,])$/.test(a.slice(0, i)))) return true;
  }
  return false;
};

/** Sivu, jonka nimi löytyy kohdan tekstistä (tai päinvastoin). Pisin nimi voittaa. */
export function matchPage(text: string, pages: Page[]): Page | undefined {
  const t = low(text);
  if (t.length < 4) return;
  // "Kappale 3" on myös sivu "3 Indeksit" tai "3. Indeksit"
  const nro = /^(?:kappale|luku|osio) (\d+(?:\.\d+)?)$/.exec(t)?.[1];
  if (nro) {
    const alku = new RegExp(`^(?:(?:kappale|kpl|kap|luku|osio)\\.? ?)?${nro.replace('.', '\\.')}(?!\\d| ?[%€])(?![.,]\\d)(?:[.:)]| |$)`);
    return pages.find((p) => alku.test(low(pageTitle(p))));
  }
  let best: Page | undefined;
  let len = 0;
  for (const p of pages) {
    const name = low(pageTitle(p));
    if (name.length < 4) continue;
    if ((sisaltaa(t, name) || sisaltaa(name, t)) && name.length > len) (best = p), (len = name.length);
  }
  return best;
}
