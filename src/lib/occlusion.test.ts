import { describe, expect, it } from 'vitest';
import { bigEnough, fromPoints, groupItems, moveBox, occFront, resizeBox } from './occlusion';
import type { Card } from './db';
import { newSrs } from './srs';

describe('peittolaatikot', () => {
  it('piirto mihin suuntaan tahansa ja kuvan sisään', () => {
    expect(fromPoints(0.5, 0.6, 0.2, 0.1)).toEqual({ x: 0.2, y: 0.1, w: 0.3, h: 0.5 });
    expect(fromPoints(-0.2, 0.9, 0.3, 1.4)).toEqual({ x: 0, y: 0.9, w: 0.3, h: 0.1 });
  });
  it('siirto ja koko pysyvät kuvan sisällä', () => {
    const b = { x: 0.7, y: 0.1, w: 0.2, h: 0.2 };
    expect(moveBox(b, 0.5, -0.5)).toEqual({ x: 0.8, y: 0, w: 0.2, h: 0.2 });
    expect(resizeBox(b, 0.5, -1)).toEqual({ x: 0.7, y: 0.1, w: 0.3, h: 0.015 });
    expect(bigEnough({ x: 0, y: 0, w: 0.01, h: 0.5 })).toBe(false);
  });
  it('ryhmä editoriin: poistetun kortin laatikko jää nimettömäksi', () => {
    const boxes = [
      { x: 0, y: 0, w: 0.1, h: 0.1 },
      { x: 0.5, y: 0.5, w: 0.1, h: 0.1 },
    ];
    const c = (id: string, i: number, back: string): Card => ({ id, pageId: 'p', front: occFront('Solu', i), back, created: 1, srs: newSrs(), img: 'f1', occ: { g: 'g1', t: 'Solu', boxes, i } });
    const r = groupItems([c('b', 1, 'tuma'), { ...c('x', 0, 'muu'), occ: undefined }], 'g1');
    expect(r.img).toBe('f1');
    expect(r.title).toBe('Solu');
    expect(r.items).toEqual([
      { id: undefined, box: boxes[0], label: '' },
      { id: 'b', box: boxes[1], label: 'tuma' },
    ]);
    expect(occFront(' ', 2)).toBe('Kuva · kohta 3');
  });
});
