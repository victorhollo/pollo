// Kuvan peittokortit: laatikot ovat osuuksia kuvan leveydestä ja korkeudesta (0–1), joten ne pysyvät
// paikallaan kuvan koosta riippumatta. Jokainen laatikko on oma korttinsa; kaikki ryhmän kortit jakavat kuvan ja laatikot.
import type { Card } from './db';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface OccItem {
  /** olemassa olevan kortin id (muokatessa), uusilla ei ole */
  id?: string;
  box: Box;
  label: string;
}

/** Pienin laatikko (osuus kuvasta); pienempi veto on luultavasti vahinkonapautus. */
export const MIN = 0.015;
const r4 = (n: number) => Math.round(n * 10000) / 10000;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** Laatikko kahden pisteen välistä (piirto mihin suuntaan tahansa), rajattuna kuvan sisään. */
export function fromPoints(ax: number, ay: number, bx: number, by: number): Box {
  const x1 = clamp(Math.min(ax, bx), 0, 1), x2 = clamp(Math.max(ax, bx), 0, 1);
  const y1 = clamp(Math.min(ay, by), 0, 1), y2 = clamp(Math.max(ay, by), 0, 1);
  return { x: r4(x1), y: r4(y1), w: r4(x2 - x1), h: r4(y2 - y1) };
}

/** Siirto: laatikko pysyy kokonaan kuvan sisällä. */
export function moveBox(b: Box, dx: number, dy: number): Box {
  return { ...b, x: r4(clamp(b.x + dx, 0, 1 - b.w)), y: r4(clamp(b.y + dy, 0, 1 - b.h)) };
}

/** Koon muutos oikeasta alakulmasta, vähintään MIN ja enintään kuvan reunaan. */
export function resizeBox(b: Box, dw: number, dh: number): Box {
  return { ...b, w: r4(clamp(b.w + dw, MIN, 1 - b.x)), h: r4(clamp(b.h + dh, MIN, 1 - b.y)) };
}

export const bigEnough = (b: Box) => b.w >= MIN && b.h >= MIN;

/** Ryhmän laatikot ja nimet editoria varten. Poistetun kortin laatikko jää nimettömäksi (peitetään edelleen). */
export function groupItems(cards: Card[], g: string): { img?: string; title: string; items: OccItem[] } {
  const own = cards.filter((c) => c.occ?.g === g);
  const first = own[0];
  if (!first?.occ) return { title: '', items: [] };
  return {
    img: first.img,
    title: first.occ.t,
    items: first.occ.boxes.map((box, i) => {
      const c = own.find((x) => x.occ!.i === i);
      return { id: c?.id, box, label: c?.back ?? '' };
    }),
  };
}

/** Kortin kysymysteksti: kuvan nimi ja kohdan numero (näkyy korttilistoissa ja haussa). */
export const occFront = (title: string, i: number) => `${title.trim() || 'Kuva'} · kohta ${i + 1}`;
