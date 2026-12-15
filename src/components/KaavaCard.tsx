// Ajatuskartan kaavakortti: LaTeX, merkkinapit ja esikatselu. Esikatselu on sama kuva, joka karttaan tulee.
import { useEffect, useRef, useState } from 'react';
import { SYMS } from '../lib/math';

type Tx = typeof import('../lib/texsvg');
let tx: Tx | null = null;
const loadTx = () => import('../lib/texsvg').then((m) => (tx = m));

export default function KaavaCard({ start, editing, onDone, onClose }: { start: string; editing: boolean; onDone: (latex: string) => Promise<void>; onClose: () => void }) {
  const [latex, setLatex] = useState(start);
  const [ready, setReady] = useState(!!tx);
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);

  useEffect(() => {
    if (!tx) void loadTx().then(() => setReady(true));
    ta.current?.focus();
    ta.current?.select();
  }, []);
  useEffect(() => {
    if (caret.current === null || !ta.current) return;
    ta.current.focus();
    ta.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [latex]);

  let prev = '', err = '';
  if (ready && tx && latex.trim()) {
    try {
      prev = tx.texToSvg(latex).svg;
    } catch (e) {
      err = (e as Error).message;
    }
  }

  const put = (snip: string) => {
    const t = ta.current;
    if (!t) return;
    const a = t.selectionStart, b = t.selectionEnd;
    const brace = snip.indexOf('{}');
    caret.current = a + (brace >= 0 ? brace + 1 : snip.length);
    setLatex(latex.slice(0, a) + snip + latex.slice(b));
  };
  const save = async () => {
    if (!latex.trim() || err || busy) return;
    setBusy(true);
    try {
      await onDone(latex.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="ed-card ed-math kk"
      role="dialog"
      aria-label={editing ? 'Muokkaa kaavaa' : 'Lisää kaava'}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') e.preventDefault(), onClose();
        if (e.key === 'Enter' && !e.shiftKey) e.preventDefault(), void save();
      }}
    >
      <label>
        <span className="small muted">Kaava (LaTeX)</span>
        <textarea ref={ta} rows={2} spellCheck={false} value={latex} placeholder="esim. \frac{a}{b} tai x^2 + 1" onChange={(e) => setLatex(e.target.value)} />
      </label>
      <div className="syms" role="group" aria-label="Merkit">
        {SYMS.map(([l, snip, name]) => (
          <button key={name} className="tb" title={name} aria-label={`${l} ${name}`} onMouseDown={(e) => e.preventDefault()} onClick={() => put(snip)}>
            {l}
          </button>
        ))}
      </div>
      <div className={'prev' + (prev ? '' : ' muted small')} aria-live="polite" {...(prev ? { dangerouslySetInnerHTML: { __html: prev } } : {})}>
        {prev ? undefined : err ? <span className="bad">{err}</span> : ready ? 'Esikatselu näkyy tässä.' : 'Ladataan…'}
      </div>
      <div className="row">
        <button className="btn main" onClick={() => void save()} disabled={!latex.trim() || !!err || busy}>
          {editing ? 'Valmis' : 'Lisää karttaan'}
        </button>
        <button className="btn ghost" onClick={onClose}>
          Peruuta
        </button>
      </div>
    </div>
  );
}
