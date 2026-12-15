// Ajatuskartan kaavakortti: sama kaavakenttä ja merkkinapit kuin muistiinpanossa (kuten Mathbookissa).
// Karttaan kaava menee kuvana; virheellinen kaava näkyy tässä ennen lisäämistä.
import { useEffect, useRef, useState } from 'react';

type Tx = typeof import('../lib/texsvg');
type Mf = typeof import('../lib/mathfield');
let tx: Tx | null = null;
let mfLib: Mf | null = null;
const load = () => Promise.all([tx ?? import('../lib/texsvg').then((m) => (tx = m)), mfLib ?? import('../lib/mathfield').then((m) => (mfLib = m))]);

export default function KaavaCard({ start, editing, onDone, onClose }: { start: string; editing: boolean; onDone: (latex: string) => Promise<void>; onClose: () => void }) {
  const [latex, setLatex] = useState(start);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const keys = useRef({ save: () => {}, close: onClose });

  useEffect(() => {
    let dead = false;
    let m: import('../lib/mathfield').Field | null = null;
    void load().then(() => {
      if (dead || !host.current || !mfLib) return;
      m = mfLib.field(start, 'mf kk-mf');
      const lib = mfLib;
      host.current.append(m, lib.symBar(m, 'syms'));
      m.addEventListener('input', () => setLatex(lib.valueOf(m!)));
      m.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'Escape') (e.preventDefault(), e.stopImmediatePropagation(), keys.current.close());
          else if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), e.stopImmediatePropagation(), keys.current.save());
        },
        true,
      );
      setReady(true);
      requestAnimationFrame(() => {
        m?.focus();
        if (m) m.position = m.lastOffset;
      });
    });
    return () => {
      dead = true;
      m?.remove();
    };
  }, [start]);

  let err = '';
  if (ready && tx && latex.trim()) {
    try {
      tx.texToSvg(latex);
    } catch (e) {
      err = (e as Error).message;
    }
  }

  const save = async () => {
    if (!latex.trim() || err || busy) return;
    setBusy(true);
    try {
      await onDone(latex.trim());
    } finally {
      setBusy(false);
    }
  };
  keys.current = { save: () => void save(), close: onClose };

  return (
    <div
      className="ed-card ed-math kk"
      role="dialog"
      aria-label={editing ? 'Muokkaa kaavaa' : 'Lisää kaava'}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') (e.preventDefault(), onClose());
      }}
    >
      <span className="small muted">Kaava</span>
      <div className="kk-field" ref={host}>
        {!ready && <div className="kk-load muted small">Ladataan…</div>}
      </div>
      {err && (
        <p className="bad small" aria-live="polite">
          {err}
        </p>
      )}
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
