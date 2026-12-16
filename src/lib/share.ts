// Jaa linkkinä: sivu ja sen kortit pakataan linkin #-osaan. Selain ei lähetä #-osaa palvelimelle,
// joten tiedot kulkevat vain linkissä.
import type { Card, Page } from './db';
import { cleanHtml, noteHtml } from './note';

export interface Jako {
  v: 1;
  type: 'muistiinpano' | 'materiaali';
  title: string;
  body: string;
  cards: Pick<Card, 'front' | 'back' | 'kind' | 'example' | 'quote'>[];
}

/** Linkin pituus, jonka yli viestisovellukset saattavat katkaista linkin. */
export const PITKA = 8000;

const pipe = async (data: Uint8Array, s: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(s)).arrayBuffer());

const toB64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Muistiinpanosta pois kuvat (ne ovat vain omalla laitteella) ja linkit omiin sivuihin. */
export function shareBody(html: string): { html: string; imgs: number } {
  const doc = new DOMParser().parseFromString(cleanHtml(noteHtml(html)), 'text/html');
  let imgs = 0;
  doc.querySelectorAll('img').forEach((i) => {
    imgs++;
    (i.closest('figure') ?? i).remove();
  });
  doc.querySelectorAll('div[data-page]').forEach((x) => x.remove());
  doc.querySelectorAll('a[data-page]').forEach((a) => a.replaceWith(...a.childNodes));
  return { html: doc.body.innerHTML, imgs };
}

export function makeJako(p: Page, cards: Card[], o: { body: boolean; cards: boolean }): { jako: Jako; imgs: number; left: number } {
  const b = o.body && p.type === 'muistiinpano' ? shareBody(p.body) : { html: o.body ? p.body : '', imgs: 0 };
  const ok = o.cards ? cards.filter((c) => !c.img) : [];
  return {
    jako: {
      v: 1,
      type: p.type === 'materiaali' ? 'materiaali' : 'muistiinpano',
      title: p.title,
      body: b.html,
      cards: ok.map((c) => ({ front: c.front, back: c.back, kind: c.kind, example: c.example, quote: c.quote })),
    },
    imgs: b.imgs,
    left: o.cards ? cards.length - ok.length : 0,
  };
}

export async function encode(j: Jako): Promise<string> {
  return '1.' + toB64(await pipe(new TextEncoder().encode(JSON.stringify(j)), new CompressionStream('deflate-raw')));
}

export async function decode(s: string): Promise<Jako | null> {
  try {
    if (!s.startsWith('1.')) return null;
    const j = JSON.parse(new TextDecoder().decode(await pipe(fromB64(s.slice(2)), new DecompressionStream('deflate-raw'))));
    if (j?.v !== 1 || typeof j.title !== 'string' || typeof j.body !== 'string' || !Array.isArray(j.cards)) return null;
    const str = (x: unknown) => (typeof x === 'string' ? x : undefined);
    return {
      v: 1,
      type: j.type === 'materiaali' ? 'materiaali' : 'muistiinpano',
      title: j.title.slice(0, 200),
      body: j.type === 'materiaali' ? j.body : cleanHtml(j.body),
      cards: j.cards
        .filter((c: Record<string, unknown>) => typeof c?.front === 'string' && typeof c?.back === 'string')
        .map((c: Record<string, unknown>) => ({
          front: c.front as string,
          back: c.back as string,
          kind: ['sana', 'kivi', 'aukko'].includes(c.kind as string) ? (c.kind as Card['kind']) : undefined,
          example: str(c.example),
          quote: str(c.quote),
        })),
    };
  } catch {
    return null;
  }
}

export const shareUrl = (code: string) => `${location.origin}${location.pathname}#/jaettu?d=${code}`;
