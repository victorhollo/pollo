// Arvosanat: moduulin arvosana ja keskiarvot. S ja H eivät vaikuta keskiarvoon.
import type { Grade, Module } from './db';

export const GRADES: Grade[] = [4, 5, 6, 7, 8, 9, 10, 'S', 'H'];
export const GRADE_NAME: Partial<Record<Grade, string>> = { S: 'suoritettu', H: 'hylätty', 4: 'hylätty' };

const isNum = (g: unknown): g is number => typeof g === 'number' && g >= 4 && g <= 10;

/** Numeroarvosanojen keskiarvo ja määrä, tai null jos numeroita ei ole. */
export function average(mods: Pick<Module, 'grade'>[]) {
  const n = mods.flatMap((m) => (isNum(m.grade) ? [m.grade] : []));
  return n.length ? { avg: n.reduce((a, b) => a + b, 0) / n.length, n: n.length } : null;
}

/** Aineiden keskiarvo: ensin jokaisen aineen keskiarvo, sitten niiden keskiarvo (kuten todistuksessa). */
export function overall(mods: Pick<Module, 'grade' | 'subjectId'>[]) {
  const subs = [...new Set(mods.map((m) => m.subjectId))].map((s) => average(mods.filter((m) => m.subjectId === s))).filter((x) => !!x);
  return subs.length ? { avg: subs.reduce((a, b) => a + b.avg, 0) / subs.length, subjects: subs.length, n: subs.reduce((a, b) => a + b.n, 0) } : null;
}

export const fmtAvg = (x: number) => x.toLocaleString('fi-FI', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
