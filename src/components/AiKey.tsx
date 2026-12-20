import { useEffect, useRef, useState } from 'react';
import { cleanKey, hasKey, loadAi, saveAi, PROVIDERS } from '../lib/ai';

/** Tekoälynappi, joka ei ole koskaan harmaana avaimen puuttuessa: ilman avainta se avaa lyhyen ohjeen avaimen hakemiseen. */
export function AiButton({ run, disabled, className = 'btn', title, children }: { run: () => void; disabled?: boolean; className?: string; title?: string; children: React.ReactNode }) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button className={className} disabled={disabled} title={title} onClick={() => (hasKey() ? run() : setAsk(true))}>
        {children}
      </button>
      {ask && <KeyDialog onClose={() => setAsk(false)} onSaved={() => (setAsk(false), run())} />}
    </>
  );
}

export function KeyDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [k, setK] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  const save = () => {
    const s = loadAi();
    saveAi({ ...s, provider: 'gemini', keys: { ...s.keys, gemini: cleanKey(k) } });
    onSaved();
  };
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg aik" role="dialog" aria-modal="true" aria-labelledby="aik-h" onClick={(e) => e.stopPropagation()}>
        <h2 id="aik-h" style={{ margin: 0 }}>Ota tekoäly käyttöön</h2>
        <p className="muted" style={{ margin: 0 }}>
          Tekoäly tekee kortit puolestasi. Se tarvitsee ilmaisen Gemini-avaimen. Avain tehdään kerran, ja se pysyy vain tällä laitteella.
        </p>
        <ol className="aik-steps">
          <li>
            Avaa{' '}
            <a href={PROVIDERS.gemini.keyUrl} target="_blank" rel="noreferrer">
              aistudio.google.com/apikey
            </a>{' '}
            ja kirjaudu Google-tilillä.
          </li>
          <li>
            Paina <b>Create API key</b> ja valitse <b>Create project</b>.
          </li>
          <li>Kopioi avain ja liitä se tähän.</li>
        </ol>
        <form
          className="aik-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (cleanKey(k)) save();
          }}
        >
          <input ref={box} type="password" autoComplete="off" aria-label="Gemini-avain" placeholder="Liitä avain tähän" value={k} onChange={(e) => setK(e.target.value)} />
          <button className="btn main" type="submit" disabled={!cleanKey(k)}>
            Tallenna ja jatka
          </button>
        </form>
        <p className="small muted" style={{ margin: 0 }}>
          Googlen ehtojen mukaan Geminiä saa käyttää 18 vuotta täyttänyt. Muut tekoälyvaihtoehdot löytyvät asetuksista.
        </p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn ghost" onClick={onClose}>Peruuta</button>
        </div>
      </div>
    </div>
  );
}
