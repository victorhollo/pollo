// Vienti: sivu tai moduuli Markdowniksi (lataus) tai tulostettavaksi asiakirjaksi (PDF tulostusikkunasta).
import { noteMd } from './note';
import { pagesOf, subjectOf, type Card, type Data, type Page } from './db';

export interface Doc {
  title: string;
  sub: string;
  pages: { page: Page; cards: Card[] }[];
  file: string;
}

const one = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
const withCards = (d: Data, page: Page) => ({ page, cards: d.cards.filter((c) => c.pageId === page.id) });

export function pageDoc(d: Data, page: Page): Doc {
  const m = d.modules.find((x) => x.id === page.moduleId);
  const title = page.title || new Date(page.created).toLocaleDateString('fi-FI');
  return { title, sub: [subjectOf(d, m)?.name, m && `${m.code} ${m.name}`.trim()].filter(Boolean).join(' · '), pages: [withCards(d, page)], file: `${m?.code ? m.code + ' ' : ''}${title}` };
}

export function moduleDoc(d: Data, moduleId: string): Doc {
  const m = d.modules.find((x) => x.id === moduleId)!;
  const title = `${m.code} ${m.name}`.trim();
  return { title, sub: subjectOf(d, m)?.name ?? '', pages: pagesOf(d, moduleId).map((p) => withCards(d, p)).filter((x) => x.page.body.trim() || x.cards.length), file: title };
}

/** Sivun otsikko on yhtä tasoa syvemmällä kuin asiakirjan; sivun omat "## " -osiot siirtyvät sen alle. */
export function toMarkdown(doc: Doc): string {
  const single = doc.pages.length === 1 && doc.pages[0].page.title === doc.title;
  const lvl = single ? 1 : 2;
  const out = [`# ${doc.title}`, doc.sub && `*${doc.sub}*`];
  for (const { page, cards } of doc.pages) {
    if (!single) out.push(`## ${page.title || 'Nimetön'}`);
    const body = noteMd(page.body).trim().replace(/^(#{1,5}) /gm, (_, h: string) => '#'.repeat(Math.min(6, h.length + lvl - 1)) + ' ');
    if (body) out.push(body);
    if (cards.length) out.push(`${'#'.repeat(lvl + 1)} Kortit`, cards.map((c) => `- **${one(c.front)}** – ${one(c.back)}`).join('\n'));
  }
  return out.filter(Boolean).join('\n\n') + '\n';
}

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|#]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'pollo';

export function download(name: string, text: string, type = 'text/markdown') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
