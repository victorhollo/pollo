// Tekoälyn vastaus luettavana Markdownina, myös kesken kirjoittamisen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { hasMath, useMath, withMath } from '../lib/math';
import { cleanHtml, mdToHtml } from '../lib/note';

export function LiveMd({ text, busy, className = '' }: { text: string; busy?: boolean; className?: string }) {
  const html = useMemo(() => cleanHtml(mdToHtml(text)), [text]);
  const math = useMath(useMemo(() => hasMath(html), [html]));
  return <div className={`ed-doc read live ${busy ? 'busy ' : ''}${className}`} aria-busy={busy || undefined} dangerouslySetInnerHTML={{ __html: math ? withMath(html) : html }} />;
}

/** Suoratoistettu teksti tilaan enintään kerran ruudunpäivityksessä. */
export function useStream() {
  const [text, setText] = useState('');
  const last = useRef('');
  const raf = useRef(0);
  const push = (t: string) => {
    last.current = t;
    raf.current ||= requestAnimationFrame(() => ((raf.current = 0), setText(last.current)));
  };
  const reset = () => (cancelAnimationFrame(raf.current), (raf.current = 0), (last.current = ''), setText(''));
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { text, push, reset };
}
