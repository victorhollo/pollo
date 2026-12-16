import { describe, expect, it } from 'vitest';
import type { Data, Grade, Module, Subject } from './db';
import { aineittain, hylattyRaja, lopsInfo, suunnitelma, tilaOf, yhteensa, yoKokoonpano } from './opinnot';

const S = (id: string, code: string, yo = false): Subject => ({ id, code, name: code, hue: 0, created: 0, ...(yo ? { yo: { term: '2027k', dates: [] } } : {}) });
let n = 0;
const M = (subjectId: string, code: string, jakso?: string, grade?: Grade, extra: Partial<Module> = {}): Module => ({ id: `m${n++}`, subjectId, code, name: code, jakso, grade, created: 0, ...extra });
const D = (subjects: Subject[], modules: Module[], startYear = 2025): Data => ({ subjects, modules, settings: { startYear } }) as unknown as Data;

describe('opinnot', () => {
  it('laajuus LOPSista oman aineen alta', () => {
    expect(lopsInfo('MAA', 'MAA2')).toEqual({ op: 3, laji: 'pakollinen' });
    expect(lopsInfo('MAB', 'MAY1')).toEqual({ op: 2, laji: 'pakollinen' });
    expect(lopsInfo('MAA', 'maa10')).toEqual({ op: 2, laji: 'valtakunnallinen' });
    expect(lopsInfo('BI', 'BI9')).toEqual({ op: 2, laji: 'paikallinen' });
  });
  it('tila arvosanasta ja jaksosta', () => {
    expect(tilaOf(M('a', 'X', '2025-1', 4), '2026-2')).toBe('hylatty');
    expect(tilaOf(M('a', 'X', '2025-1', 'S'), '2026-2')).toBe('suoritettu');
    expect(tilaOf(M('a', 'X', '2026-2'), '2026-2')).toBe('kesken');
    expect(tilaOf(M('a', 'X', '2026-3'), '2026-2')).toBe('tuleva');
    expect(tilaOf(M('a', 'X', '2026-1'), '2026-2')).toBe('odottaa');
    expect(tilaOf(M('a', 'X', '2026-1', undefined, { jatkuu: true }), '2026-2')).toBe('kesken');
    expect(tilaOf(M('a', 'X', '2025-5', undefined, { jatkuu: true }), '2026-1')).toBe('kesken');
  });
  it('hylättyjen raja', () => {
    expect([2, 5, 6, 11, 12, 17, 18, 30].map(hylattyRaja)).toEqual([0, 0, 2, 2, 4, 4, 6, 6]);
  });
  it('arvosana painotetaan opintopisteillä, paikalliset ja S pois', () => {
    const d = D([S('m', 'MAA')], [M('m', 'MAA2', '2025-1', 10), M('m', 'MAA3', '2025-2', 7), M('m', 'MAA99', '2025-2', 4), M('m', 'MAA10', '2025-3', 'S')]);
    const [r] = aineittain(d, '2026-1');
    expect(r.avg).toBeCloseTo((3 * 10 + 2 * 7) / 5);
    expect(r.avgOp).toBe(5);
    expect(r.done).toBe(7); // 3 + 2 + 2 (S); hylätty paikallinen ei
    expect(r.hylatty).toBe(0); // paikallinen ei lasketa
    expect(r.raja).toBe(6); // MAA2 3 + MAA3 2 + MAA10 2 + lisäämättömät pakolliset 2+3+2+3+2+1 = 20 op
    expect(r.puuttuu).toContain('MAY1');
    expect(r.puuttuu).not.toContain('MAA10');
  });
  it('yhteensä ja pakollisten tavoite', () => {
    const d = D([S('m', 'MAB'), S('e', 'ENA')], [M('m', 'MAB2', '2025-1', 8), M('e', 'ENA7', '2025-1', 9), M('e', 'ENA1', '2026-3')]);
    const y = yhteensa(d, '2026-2');
    expect(y.pakolliset).toEqual({ done: 2, target: 94 });
    expect(y.valtakunnalliset.done).toBe(2);
    expect(y.planned).toBe(5); // ENA1 on 1 op
    expect(yhteensa(D([S('m', 'MAA')], []), '2026-2').pakolliset.target).toBe(102);
  });
  it('suunnitelma kolmelle vuodelle', () => {
    const d = D([S('b', 'BI')], [M('b', 'BI1', '2025-1'), M('b', 'BI2', '2028-4'), M('b', 'BI3')]);
    const s = suunnitelma(d, '2026-2');
    expect(s.rows.map((r) => r.year)).toEqual([2025, 2026, 2027, 2028]);
    expect(s.rows[0].jaksot[0].op).toBe(2);
    expect(s.ilman.map((x) => x.m.code)).toEqual(['BI3']);
  });
  it('YO-kokoonpano', () => {
    const ok = yoKokoonpano(D([S('a', 'ÄI', true), S('b', 'MAA', true), S('c', 'ENA', true), S('d', 'FY', true), S('e', 'KE', true)], []));
    expect(ok.checks.every((c) => c.ok)).toBe(true);
    const bad = yoKokoonpano(D([S('b', 'MAB', true), S('c', 'ENB2', true), S('d', 'FY', true), S('e', 'KE', true), S('f', 'RUB1')], []));
    expect(bad.checks.map((c) => c.ok)).toEqual([false, false, true, false]);
    expect(bad.ehdolla.map((s) => s.code)).toEqual(['RUB1']);
    expect(yoKokoonpano(D([S('r', 'RUA', true)], [])).checks[3].ok).toBe(true);
  });
});
