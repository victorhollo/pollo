import { describe, expect, it } from 'vitest';
import { mdToHtml } from './note';

describe('mdToHtml laatikot', () => {
  it('tekee laatikon tyyppeineen ja kaavoineen', () => {
    const h = mdToHtml('## Otsikko\n:::maaritelma\n**Voima:** vuorovaikutuksen suure $F$.\n:::\n- viiva');
    expect(h).toContain('<div data-type="callout" data-kind="maaritelma"><p><strong>Voima:</strong>');
    expect(h).toContain('data-type="inline-math"');
    expect(h).toContain('<ul><li><p>viiva</p></li></ul>');
  });
  it('tuntematon tyyppi on muista, otsikot laatikossa tekstiksi', () => {
    const h = mdToHtml(':::outo\n## Kaava\n$$F = ma$$\n:::');
    expect(h).toMatch(/^<div data-type="callout"><p>Kaava<\/p><div data-type="block-math"/);
  });
});
