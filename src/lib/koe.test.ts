import { expect, test } from 'vitest';
import { arvio } from './koe';

test('arvio kouluarvosanana', () => {
  expect([0, 7.9, 8, 13.5, 19, 20].map((p) => arvio(p, 20))).toEqual(['4', '4', '5', '7,5', '10', '10']);
  expect(arvio(0, 0)).toBe('4');
});
