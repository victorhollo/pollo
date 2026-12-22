// Kirjoitetun vastauksen tarkistus kertauksessa.
import { gapRight, normAnswer } from './ai';

/** Kirjoitettava vastaus: yksi lyhyt rivi ilman kaavoja. */
export const shortAnswer = (t: string) => !!t.trim() && !t.includes('\n') && t.length <= 60 && !t.includes('$');

const lev = (a: string, b: string) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return row[b.length];
};
/** Sana ilman artikkelia tai to-sanaa. */
export const bare = (t: string) => t.replace(/^(to|a|an|the|ett|en|der|die|das|le|la|les|el|los|las)\s+/, '');
/** Kirjoitetun vastauksen tarkistus: vaihtoehdot erotetaan /, ; tai pilkulla ja välilyönnillä. Pieni kirjoitusvirhe = melkein. */
export function checkTyped(given: string, right: string): 'ok' | 'near' | 'no' {
  if (gapRight(given, right)) return 'ok';
  const g = normAnswer(given);
  // sanaston merkinnät eivät kuulu vastaukseen: "hund (en)", "hund -en -ar"
  const noForms = (t: string) => t.replace(/\([^)]*\)/g, ' ').replace(/(?:[\s,]+-[\p{L}]*)+\s*$/u, '');
  const parts = [right, ...right.split(/\s*[/;]\s*|,\s+/)];
  const alts = [...parts, ...parts.map(noForms), noForms(right)].map(normAnswer).filter(Boolean);
  if (alts.includes(g)) return 'ok';
  // ä/a, é/e: oikea sana ilman pisteitä on melkein oikein
  const fold = (t: string) => bare(t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  if (alts.some((a) => fold(a) === fold(g) || (a.length >= 4 && lev(a, g) <= (a.length >= 8 ? 2 : 1)))) return 'near';
  return 'no';
}
