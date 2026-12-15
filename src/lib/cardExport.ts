// Korttien vienti tekstinä muihin kertaussovelluksiin. Quizlet: sarkain sanan ja selityksen välissä, uusi rivi korttien välissä.
// Anki: sama, mutta tiedoston alussa asetusrivit, rivinvaihdot <br>-merkkeinä ja kaavat Ankin omassa muodossa.
import type { Card } from './db';

export type CardFormat = 'quizlet' | 'anki';

const oneLine = (t: string) => t.replace(/\s*\n\s*/g, ' / ').replace(/\t/g, ' ').trim();
const html = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** $$x$$ → \[x\], $x$ → \(x\) (Ankin MathJax). */
const ankiMath = (t: string) => t.replace(/\$\$([^$]+)\$\$/g, '\\[$1\\]').replace(/\$([^$\n]+)\$/g, '\\($1\\)');
const ankiField = (t: string) => ankiMath(html(t.replace(/\t/g, ' ').trim())).replace(/\r?\n/g, '<br>');
const tag = (t: string) => t.trim().replace(/\s+/g, '_');

export function cardsText(cards: Card[], format: CardFormat, opts: { examples?: boolean; deck?: string; tags?: string[] } = {}) {
  const ex = (c: Card) => (opts.examples && c.example?.trim() ? c.example.trim() : '');
  if (format === 'quizlet')
    return cards.map((c) => `${oneLine(c.front)}\t${oneLine(c.back)}${ex(c) ? ` (${oneLine(ex(c))})` : ''}`).join('\n');
  const tags = (opts.tags ?? []).filter(Boolean).map(tag).join(' ');
  const head = ['#separator:tab', '#html:true', ...(opts.deck ? [`#deck:${oneLine(opts.deck)}`] : []), ...(tags ? ['#tags column:3'] : [])];
  const rows = cards.map((c) => {
    const back = ankiField(c.back) + (ex(c) ? `<br><i>${ankiField(ex(c))}</i>` : '');
    return [ankiField(c.front), back, ...(tags ? [tags] : [])].join('\t');
  });
  return [...head, ...rows].join('\n');
}
