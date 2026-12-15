import { describe, expect, it } from 'vitest';
import { cardsText } from './cardExport';
import type { Card } from './db';

const srs = { due: 0, stability: 0, difficulty: 0, scheduled_days: 0, learning_steps: 0, reps: 0, lapses: 0, state: 0 };
const card = (front: string, back: string, o: Partial<Card> = {}): Card => ({ id: front, pageId: 'p', front, back, created: 0, srs, ...o });

describe('cardsText', () => {
  it('Quizlet: sarkain ja yksi kortti riville', () => {
    const t = cardsText([card('sustainable', 'kestävä'), card('Mitä?', 'rivi 1\nrivi 2')], 'quizlet');
    expect(t).toBe('sustainable\tkestävä\nMitä?\trivi 1 / rivi 2');
  });
  it('Quizlet: esimerkkilause sulkuihin, sarkaimet pois kentistä', () => {
    const t = cardsText([card('a\tb', 'c', { example: 'An a b.' })], 'quizlet', { examples: true });
    expect(t).toBe('a b\tc (An a b.)');
  });
  it('Anki: asetusrivit, HTML turvallisesti, kaavat ja rivinvaihdot', () => {
    const t = cardsText([card('x < 2 & $x^2$', 'eka\n$$\\int x$$')], 'anki', { deck: 'MAA9 Talous', tags: ['MAA9', 'Pöllö'] });
    expect(t.split('\n')).toEqual([
      '#separator:tab',
      '#html:true',
      '#deck:MAA9 Talous',
      '#tags column:3',
      'x &lt; 2 &amp; \\(x^2\\)\teka<br>\\[\\int x\\]\tMAA9 Pöllö',
    ]);
  });
  it('Anki: esimerkki kursiivina vastauksen perään', () => {
    const t = cardsText([card('w', 'v', { example: 'Ex.' })], 'anki', { examples: true });
    expect(t.split('\n').at(-1)).toBe('w\tv<br><i>Ex.</i>');
  });
});
