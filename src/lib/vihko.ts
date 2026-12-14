// Laskuvihko = Mathbook-vihko Pöllön sivuna. Sivun teksti on Mathbookin vihkotiedosto (JSON) sellaisenaan,
// jotta versiohistoria, synkka, roskakori ja vienti toimivat kuten muillakin sivuilla. Mathbook itse näkyy
// sivulla upotettuna (components/Vihko.tsx); tämä tiedosto lukee vihkoa Pöllön omiin tarpeisiin.
import type { TaskVariant } from './ai';

/** Mathbookin rivi: teksti (html, kaavat <span class="im" data-tex>), kaava (latex, res), kuvaaja, piirros, taulukko tai kuva. */
export interface MbBlock {
  id: string;
  type: string;
  html?: string;
  latex?: string;
  res?: string | null;
  fns?: string[];
  rows?: string[][];
  [k: string]: unknown;
}
export interface MbDoc {
  app: string;
  v: number;
  blocks: MbBlock[];
  [k: string]: unknown;
}

export const isVihko = (body: string) => /^\{\s*"app"\s*:\s*"(laskuvihko|mathbook)"/.test(body);

export function readDoc(body: string): MbDoc | null {
  if (!isVihko(body)) return null;
  try {
    const d = JSON.parse(body);
    return d && Array.isArray(d.blocks) ? { ...d, blocks: d.blocks.filter((b: MbBlock) => b && typeof b.type === 'string') } : null;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Tekstirivin html tekstiksi, kaavat $…$-merkkien väliin. */
export function blockText(html: string) {
  const d = new DOMParser().parseFromString(html, 'text/html').body;
  d.querySelectorAll('span.im').forEach((s) => s.replaceWith(` $${((s as HTMLElement).dataset.tex ?? '').trim()}$ `));
  d.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  d.querySelectorAll('div,p,li').forEach((b) => b.append('\n'));
  return (d.textContent ?? '').replace(/​/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
}

/** Kaavarivi LaTeXina; laskettu tulos perään. */
export const mathLine = (b: MbBlock) => {
  const l = (b.latex ?? '').trim();
  const r = (b.res ?? '').replace(/\\quad\\text\{\(.*\)\}$/, '').trim();
  if (!l || !r) return l;
  return /^(=|<|>|\\(Leftrightarrow|Rightarrow|approx|le|ge|neq)\b)/.test(r) ? `${l} ${r}` : `${l} = ${r}`;
};

/** Rivit tehtäväksi: tekstirivit tehtävänannoksi, kaavarivit ratkaisun vaiheiksi. */
export function blocksToTask(blocks: MbBlock[]): TaskVariant {
  const text = blocks.filter((b) => b.type === 'text').map((b) => blockText(b.html ?? '')).filter(Boolean);
  const steps = blocks.filter((b) => b.type === 'math').map(mathLine).filter(Boolean);
  return { q: text.join('\n'), steps, ans: '' };
}

/** Tehtäväkortin vastaus: ratkaisun vaiheet kaavariveinä ja vastaus. */
export const taskBack = (t: TaskVariant) =>
  [...t.steps.filter((s) => s.trim()).map((s) => `$$${s.trim()}$$`), t.ans.trim() && `Vastaus: ${t.ans.trim()}`].filter(Boolean).join('\n');

/** Tehtävä, johon rivi kuuluu: edellisestä tekstirivistä seuraavaan tekstiriviin asti. */
export function taskAround(blocks: MbBlock[], id: string) {
  let a = blocks.findIndex((b) => b.id === id);
  if (a < 0) return [];
  let b = a + 1;
  while (a > 0 && blocks[a].type !== 'text') a--;
  while (b < blocks.length && blocks[b].type !== 'text') b++;
  return blocks.slice(a, b);
}

/** Teksti, jossa $…$-kaavat, Mathbookin tekstiriviksi. */
const textHtml = (s: string) => {
  let out = '', last = 0;
  for (const m of s.matchAll(/\$\$?([^$]+?)\$\$?/g)) {
    out += esc(s.slice(last, m.index)) + `<span class="im" data-tex="${esc(m[1].trim())}"></span>`;
    last = m.index! + m[0].length;
  }
  return (out + esc(s.slice(last))).replace(/\n/g, '<br>');
};

let n = 0;
const bid = () => 'p' + Date.now().toString(36) + (n++).toString(36);

/** Tehtävä (esim. tekoälyn uusilla luvuilla tekemä) Mathbookin riveiksi. */
export const taskToBlocks = (t: TaskVariant): MbBlock[] => [
  { id: bid(), type: 'text', html: textHtml(t.q) },
  ...t.steps.map((s) => ({ id: bid(), type: 'math', latex: s, res: null, err: null })),
  ...(t.ans.trim() ? [{ id: bid(), type: 'text', html: '<b>Vastaus:</b> ' + textHtml(t.ans.trim()) }] : []),
];

/** Lisää tehtävän vihkon loppuun (myös tyhjälle sivulle). */
export function appendTask(body: string, t: TaskVariant) {
  const d = readDoc(body) ?? { app: 'laskuvihko', v: 1, title: '', deg: true, blocks: [] };
  return JSON.stringify({ ...d, blocks: [...d.blocks, ...taskToBlocks(t)] });
}
