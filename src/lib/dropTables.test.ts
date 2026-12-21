import { expect, test } from 'vitest';
import { dropEmptyTables } from './ai';
test('tyhjä taulukko pois, täysi jää', () => {
  const md = '- a\n\n| Suure | Tunnus | Yksikkö |\n| --- | --- | --- |\n\n## Käsitteet\n\n| Käsite | Merkitys |\n| --- | --- |\n| **x** | y |';
  const r = dropEmptyTables(md);
  expect(r).not.toContain('Suure');
  expect(r).toContain('| **x** | y |');
  expect(dropEmptyTables('| A | B |\n|---|---|')).toBe('');
});
