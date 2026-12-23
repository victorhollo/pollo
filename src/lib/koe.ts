// Harjoituskokeen arvio kouluarvosanana: 40 % = 5, 95 % = 10, puolikkaan tarkkuudella.
export function arvio(points: number, max: number): string {
  const p = max > 0 ? points / max : 0;
  if (p < 0.4) return '4';
  const g = Math.min(10, Math.round((5 + ((p - 0.4) / 0.55) * 5) * 2) / 2);
  return String(g).replace('.', ',');
}
