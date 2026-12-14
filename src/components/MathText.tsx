// Kortin teksti, jossa voi olla $…$-kaavoja.
import { useMemo } from 'react';
import { hasMath, textWithMath, useMath } from '../lib/math';

export function MathText({ text, className }: { text: string; className?: string }) {
  const need = useMemo(() => hasMath(text), [text]);
  const ready = useMath(need);
  return need && ready ? <div className={className} dangerouslySetInnerHTML={{ __html: textWithMath(text) }} /> : <div className={className}>{text}</div>;
}
