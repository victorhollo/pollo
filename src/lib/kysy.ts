// Kysy materiaalista: omat sivut paloiksi, osuvimmat palat paikallisella haulla ja tekoälyn vastaus lähdeviitteineen.
import { ask, loadAi, PROVIDERS } from './ai';
import { livePages, type Data, type Page } from './db';
import { cleanHtml, mdToHtml, noteMd } from './note';
import { pageTitle } from './title';

export interface Passage {
  page: Page;
  where: string; // "BI2 › Fotosynteesi"
  heading: string;
  text: string;
  /** Sivun kohta: muutama sana, joista kohta löytyy sivulta. */
  at: string;
}

export interface Scope {
  kind: 'moduuli' | 'aine' | 'kaikki';
  id?: string;
}

const MAX = 900;

/** Rajauksen sivut (ei roskakorin sivuja). */
export function scopePages(d: Data, s: Scope): Page[] {
  const mods =
    s.kind === 'moduuli' ? new Set([s.id]) : s.kind === 'aine' ? new Set(d.modules.filter((m) => m.subjectId === s.id).map((m) => m.id)) : null;
  return livePages(d).filter((p) => (!mods || mods.has(p.moduleId)) && p.body.trim());
}

const plain = (l: string) =>
  l
    .replace(/\$[^$]*\$/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)|<[^>]+>/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(#{1,6}|[-*+>]|\d+[.)]|\|)\s*/, '')
    .replace(/[*_`|]/g, '')
    .trim();

/** Kohdan tunniste: kappaleen alun ensimmäiset tavalliset sanat. */
const anchor = (t: string) =>
  plain(t)
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}][\p{L}\p{N}.,:;!?()'’-]*$/u.test(w))
    .slice(0, 6)
    .join(' ');

/** Sivu paloiksi otsikoiden ja kappaleiden kohdalta. */
export function passagesOf(d: Data, p: Page): Passage[] {
  const m = d.modules.find((x) => x.id === p.moduleId);
  const where = `${m?.code ?? ''} › ${pageTitle(p)}`;
  const out: Passage[] = [];
  let heading = '';
  let buf: string[] = [];
  const flush = () => {
    const text = buf.join('\n').trim();
    if (text) out.push({ page: p, where, heading, text, at: anchor(buf.find((l) => anchor(l)) ?? '') });
    buf = [];
  };
  for (const line of noteMd(p.body).split('\n')) {
    const h = line.match(/^#{1,6}\s+(.*)/);
    if (h) {
      flush();
      heading = plain(h[1]);
      continue;
    }
    if (!line.trim() && buf.join('\n').length > MAX * 0.6) flush();
    else if (buf.join('\n').length + line.length > MAX) {
      flush();
      buf.push(line);
    } else buf.push(line);
  }
  flush();
  return out;
}

const STOP = new Set(
  'ja tai on ovat oli olivat ole ei eikä se ne sen niiden että kun jos mikä mitkä mitä miten miksi milloin missä mistä mihin kuka ketkä onko onkos voiko kuinka paljon mikäli myös vain sekä joka jotka jonka joiden tämä tämän nämä näiden tuo siitä sitä niitä hän minä sinä me te he kerro selitä selittää anna tarkoittaa tarkoittaako mitä mikä esimerkki esim the and are what how why who which does with from that this'.split(
    ' ',
  ),
);
const words = (t: string) => (t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 1);
/** Suomen taivutus: sanan alku riittää (solu ~ solun ~ soluissa). */
const stem = (w: string) => (w.length <= 4 ? w : w.slice(0, Math.max(4, Math.ceil(w.length * 0.7))));

/** Osuvimmat palat paikallisesti (BM25-tyyppinen pisteytys, otsikko painaa enemmän). */
export function rank(ps: Passage[], question: string, limit = 8): Passage[] {
  const q = [...new Set(words(question).filter((w) => !STOP.has(w) && (w.length > 2 || /\d/.test(w))).map(stem))];
  if (!q.length || !ps.length) return [];
  const toks = ps.map((p) => ({ body: words(p.text), head: words(`${p.heading} ${p.where}`) }));
  const hit = (t: string, s: string) => t.startsWith(s) || (t.length >= 4 && s.startsWith(t));
  const df = q.map((s) => toks.filter((t) => t.body.some((w) => hit(w, s)) || t.head.some((w) => hit(w, s))).length);
  const avg = toks.reduce((a, t) => a + t.body.length, 0) / toks.length || 1;
  const scored = ps.map((p, i) => {
    const t = toks[i];
    let score = 0;
    let found = 0;
    q.forEach((s, j) => {
      const tf = t.body.filter((w) => hit(w, s)).length;
      const inHead = t.head.some((w) => hit(w, s));
      if (!tf && !inHead) return;
      found++;
      const idf = Math.log(1 + (ps.length - df[j] + 0.5) / (df[j] + 0.5));
      score += idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (t.body.length / avg))) + (inHead ? 1 : 0));
    });
    return { p, score: score * (0.5 + found / q.length) };
  });
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

export interface Turn {
  q: string;
  a: string; // Markdown, viitteet [n]
  sources: { pageId: string; where: string; heading: string; at: string }[];
  ai: boolean;
  at: number;
  saved?: string; // tallennettu muistiinpano
}

/** Vastaus omista sivuista. Lähteet [n] viittaavat annettuihin paloihin. */
export async function answer(question: string, history: Turn[], ps: Passage[], signal?: AbortSignal, onText?: (t: string) => void): Promise<string> {
  const budget = Math.min(14000, Math.floor(PROVIDERS[loadAi().provider].chunk * 0.7));
  let used = 0;
  const src = ps
    .filter((p) => (used += p.text.length) <= budget || p === ps[0])
    .map((p, i) => `[${i + 1}] ${p.where}${p.heading ? ` › ${p.heading}` : ''}\n${p.text.slice(0, budget)}`)
    .join('\n\n');
  const past = history
    .slice(-3)
    .map((t) => `Opiskelija: ${t.q}\nSinä: ${t.a.slice(0, 1500)}`)
    .join('\n\n');
  return ask({
    signal,
    onText,
    maxTokens: 3000,
    system: `Vastaat lukiolaisen kysymykseen hänen omien muistiinpanojensa ja materiaaliensa perusteella. Lähteet on numeroitu [1], [2] …
- Käytä lähteitä ja merkitse jokaisen asian perään, mistä lähteestä se on, hakasulkeissa: [2] tai [1, 3]. Älä keksi lähdenumeroita.
- Jos lähteissä ei ole vastausta tai se on vajaa, sano se suoraan ("Materiaaleissasi ei kerrota …"). Voit sen jälkeen kertoa lyhyesti yleistietona, mutta aloita se sanalla "Yleistietona:" eikä siinä ole lähdeviitteitä.
- Vastaa selkeästi ja tiiviisti kysymyksen kielellä (yleensä suomeksi), hyvää yleiskieltä. Markdown: lyhyet kappaleet ja tarvittaessa luettelo. Kaavat muodossa $...$.
- Puhuttele opiskelijaa sinä-muodossa. Älä toista kysymystä.`,
    user: `${past ? `Aiempi keskustelu:\n${past}\n\n` : ''}Lähteet:\n${src || '(ei osuvia kohtia)'}\n\nKysymys: ${question}`,
  });
}

/** Vastaus luettavaksi: viitteet linkeiksi sivulle ja kohtaan. */
export function answerHtml(t: Turn, link = true): string {
  const html = cleanHtml(mdToHtml(t.a));
  return html.replace(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g, (m, list: string) => {
    const ns = list.split(/\s*,\s*/).map(Number);
    if (!ns.every((n) => t.sources[n - 1])) return m;
    return ns
      .map((n) => {
        const s = t.sources[n - 1];
        return link
          ? `<a class="cite" href="${citeHref(s)}" title="${esc(s.where + (s.heading ? ' › ' + s.heading : ''))}">${n}</a>`
          : `<sup>[${n}]</sup>`;
      })
      .join('');
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export const citeHref = (s: Turn['sources'][number]) => `#/sivu/${s.pageId}${s.at ? `?kohta=${encodeURIComponent(s.at)}` : ''}`;

/** Vastaus muistiinpanoksi: kysymys otsikoksi, lähteet loppuun. */
export function turnNote(t: Turn): string {
  const used = t.sources.map((s, i) => `<li>${esc(s.where)}${s.heading ? ` › ${esc(s.heading)}` : ''} <sup>[${i + 1}]</sup></li>`).join('');
  return `<h2>${esc(t.q)}</h2>${answerHtml(t, false)}${used ? `<h3>Lähteet</h3><ol>${used}</ol>` : ''}`;
}

/** Löytää sivulta kohdan, jonka alussa ovat annetut sanat. */
export function findKohta(root: HTMLElement, at: string): HTMLElement | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const want = norm(at);
  if (!want) return null;
  const els = [...root.querySelectorAll<HTMLElement>('p, li, h1, h2, h3, h4, td, th, blockquote, pre, summary, .hj-answer, textarea')];
  const text = (e: HTMLElement) => norm(e instanceof HTMLTextAreaElement ? e.value : e.textContent ?? '');
  return els.find((e) => text(e).includes(want)) ?? els.find((e) => text(e).includes(want.slice(0, 24))) ?? null;
}
