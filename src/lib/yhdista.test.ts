import { describe, expect, it } from 'vitest';
import type { Card } from './db';
import { pickRound, playable } from './yhdista';

const c = (id: string, front: string, back: string, o: Partial<Card> = {}) => ({ id, pageId: 'p', front, back, created: 0, ...o }) as Card;

describe('yhdistä', () => {
  it('jättää pois kuvakortit ja pitkät tekstit', () => {
    expect(playable(c('a', 'q', 'a'))).toBe(true);
    expect(playable(c('a', 'q', 'a', { img: 'f1' }))).toBe(false);
    expect(playable(c('a', 'q'.repeat(91), 'a'))).toBe(false);
    expect(playable(c('a', 'q', ' '))).toBe(false);
  });
  it('ei kahta samaa vastausta samalle kierrokselle', () => {
    const cards = [c('1', 'kissa', 'cat'), c('2', 'katti', 'Cat'), c('3', 'koira', 'dog')];
    const { round } = pickRound(cards, new Set(), 6);
    expect(round.length).toBe(2);
    expect(new Set(round.map((x) => x.back.toLowerCase())).size).toBe(2);
  });
  it('käy pakan läpi ennen kuin toistaa', () => {
    const cards = Array.from({ length: 10 }, (_, i) => c('k' + i, 'q' + i, 'a' + i));
    const r1 = pickRound(cards, new Set(), 6);
    const r2 = pickRound(cards, r1.used, 6);
    const first = new Set(r1.round.map((x) => x.id));
    const restIds = cards.filter((x) => !first.has(x.id)).map((x) => x.id);
    // toisella kierroksella ovat kaikki 4 pelaamatonta
    expect(restIds.every((id) => r2.round.some((x) => x.id === id))).toBe(true);
    expect(r2.round.length).toBe(6);
  });
});
