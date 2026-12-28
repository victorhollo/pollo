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

/** Vihkon tehtävät valittaviksi: tekstirivi, joka aloittaa vihkon tai tulee laskun jälkeen. Vastausrivi ei aloita uutta. */
export function vihkoTasks(blocks: MbBlock[]): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  let open = true; // edellinen tehtävä on päättynyt laskuun tai vastaukseen
  for (const b of blocks) {
    const t = b.type === 'text' ? blockText(b.html ?? '').replace(/\s+/g, ' ') : '';
    if (b.type === 'text' && !t) continue;
    if (onAiemmat(b)) {
      open = true;
      continue;
    }
    const answer = /^(oma vastaus|vastaus|vast\.?|v)\s*:/i.test(t);
    if (t && !answer && open) out.push({ id: b.id, name: t.length > 60 ? t.slice(0, 59) + '…' : t });
    open = !t || answer;
  }
  return out;
}

/** Rivi, jota muutettiin viimeksi (Mathbook laskee tulokset itse, joten pelkkä tuloksen muutos ei ole muokkaus). */
export function editedRow(old: MbBlock[], now: MbBlock[]): string | null {
  const strip = ({ res: _r, err: _e, ...b }: MbBlock) => JSON.stringify(b);
  const was = new Map(old.map((b) => [b.id, strip(b)]));
  return now.find((b) => was.get(b.id) !== strip(b))?.id ?? null;
}

const NEAR = 60;
const isPhoto = (b: MbBlock) => typeof b.src === 'string' && /^data:image\//.test(b.src);

/** Vihko tekstinä tekoälylle: rivi kerrallaan, tarkistettava kohta merkittynä. Pitkästä vihkosta kohdan ympäristö. */
export function vihkoText(blocks: MbBlock[], focus: string | null): { text: string; images: string[] } {
  const at = blocks.findIndex((b) => b.id === focus);
  const part = blocks.length <= NEAR * 2 ? blocks : blocks.slice(Math.max(0, (at < 0 ? blocks.length : at) - NEAR), (at < 0 ? blocks.length : at) + NEAR);
  const images: string[] = [];
  const rows = part.flatMap((b) => {
    const t =
      b.type === 'text' ? blockText(b.html ?? '')
      : b.type === 'math' ? mathLine(b) && `$${mathLine(b)}$`
      : b.rows ? 'Taulukko: ' + b.rows.map((r) => r.map((c) => blockText(String(c))).join(' | ')).join(' / ')
      : b.fns ? `Kuvaaja: ${b.fns.filter(Boolean).join('; ')}`
      : isPhoto(b) && images.length < 4 ? `(kuva ${images.push(b.src as string)})`
      : '(piirros tai kuva, jota et näe)';
    return t ? [(b.id === focus ? '>>> ' : '') + t] : [];
  });
  return { text: rows.join('\n'), images };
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

/** Raja uusimman tehtävän ja vanhojen välissä, ettei vanha tehtävä näytä tyhjän vastausrivin vastaukselta. */
const AIEMMAT = '<br>' + '─'.repeat(16) + '<br><b>Aiemmat tehtävät</b>';
const riviTeksti = (b: MbBlock) => (b.type === 'text' ? (b.html ?? '').replace(/<[^>]*>|&nbsp;/g, ' ').trim() : '');
export const onAiemmat = (b: MbBlock) => /^[─\s]*Aiemmat tehtävät$/.test(riviTeksti(b));
const tyhja = (b: MbBlock) => (b.type === 'text' ? !riviTeksti(b) && !b.html?.includes('data-tex') : b.type === 'math' && !b.latex?.trim());

/** Uusi harjoitustehtävä vihkon alkuun, jolloin se on vihkon auetessa heti näkyvissä. Perään tyhjä laskurivi ja vastausrivi. */
export function prependTask(body: string, q: string): { body: string; id: string } {
  const d = readDoc(body) ?? { app: 'laskuvihko', v: 1, title: '', deg: true, blocks: [] };
  const rows: MbBlock[] = [...taskToBlocks({ q, steps: [''], ans: '' }), { id: bid(), type: 'text', html: '<b>Oma vastaus:</b> ' }];
  // otsikkorivi lihavoituna erottaa päällekkäiset tehtävät toisistaan
  rows[0].html = rows[0].html!.replace(/^([^<]{1,170} \((?:perus|soveltava|koetaso)\):)<br>/i, '<b>$1</b><br>');
  const vanhat = d.blocks.filter((b) => !onAiemmat(b));
  if (vanhat.some((b) => !tyhja(b))) rows.push({ id: bid(), type: 'text', html: AIEMMAT });
  return { body: JSON.stringify({ ...d, blocks: [...rows, ...vanhat] }), id: rows[0].id };
}
