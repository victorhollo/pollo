import { describe, expect, it } from 'vitest';
import { editedRow, type MbBlock } from './vihko';

const m = (id: string, latex: string, res: string | null = null): MbBlock => ({ id, type: 'math', latex, res });

describe('editedRow', () => {
  it('löytää muutetun ja uuden rivin', () => {
    expect(editedRow([m('a', '1'), m('b', '2')], [m('a', '1'), m('b', '3')])).toBe('b');
    expect(editedRow([m('a', '1')], [m('a', '1'), m('c', '2')])).toBe('c');
  });
  it('ei pidä tuloksen muutosta eikä poistoa muokkauksena', () => {
    expect(editedRow([m('a', '1'), m('b', '2')], [m('a', '1', '5')])).toBeNull();
  });
});
