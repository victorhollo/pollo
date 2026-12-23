// Kysymykset opettajalle: kirjoita ylös, mitä haluat kysyä tunnilla, rasti kun olet saanut vastauksen ja kirjoita vastaus muistiin.
// Moduulin sivulla koko lista, etusivun "Nyt tunnilla" -kortissa avoimet kysymykset ja nopea lisäys.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { addKysymys, deleteKysymys, getData, restoreKysymys, updateKysymys, useData, type Kysymys } from '../lib/db';
import { Ikoni } from './Ikoni';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
};

export function useKysymykset(moduleId: string) {
  const d = useData()!;
  const all = d.kysymykset.filter((k) => k.moduleId === moduleId);
  return { open: all.filter((k) => !k.answered), done: all.filter((k) => k.answered).sort((a, b) => b.answered! - a.answered!) };
}

export function remove(k: Kysymys) {
  const at = getData().kysymykset.findIndex((x) => x.id === k.id);
  deleteKysymys(k.id);
  toast('Kysymys poistettu.', { label: 'Kumoa', run: () => restoreKysymys(k, at) });
}
export function markAnswered(k: Kysymys, on: boolean) {
  updateKysymys(k.id, { answered: on ? Date.now() : undefined });
  if (on) toast('Merkitty vastatuksi.', { label: 'Kumoa', run: () => updateKysymys(k.id, { answered: undefined }) });
}

function Row({ k }: { k: Kysymys }) {
  return (
    <li className={'kq-row' + (k.answered ? ' done' : '')}>
      <input type="checkbox" checked={!!k.answered} onChange={(e) => markAnswered(k, e.target.checked)} aria-label={`Vastattu: ${k.text}`} />
      <div className="kq-body">
        <textarea
          key={k.text}
          rows={1}
          ref={grow}
          defaultValue={k.text}
          aria-label="Kysymys"
          onInput={(e) => grow(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.preventDefault(), e.currentTarget.blur());
            if (e.key === 'Escape') ((e.currentTarget.value = k.text), e.currentTarget.blur());
          }}
          onBlur={(e) => {
            const t = clean(e.currentTarget.value).slice(0, 500);
            if (!t) remove(k);
            else if (t !== k.text) updateKysymys(k.id, { text: t });
          }}
        />
        {k.answered && (
          <textarea
            className="kq-ans"
            rows={1}
            ref={grow}
            defaultValue={k.answer ?? ''}
            placeholder="Mitä opettaja vastasi? (vapaaehtoinen)"
            aria-label={`Vastaus kysymykseen: ${k.text}`}
            onInput={(e) => grow(e.currentTarget)}
            onBlur={(e) => {
              const t = e.currentTarget.value.trim().slice(0, 2000);
              if (t !== (k.answer ?? '')) updateKysymys(k.id, { answer: t || undefined });
            }}
          />
        )}
      </div>
      <button className="ka-del" onClick={() => remove(k)} aria-label={`Poista kysymys: ${k.text}`} title="Poista kysymys">
        <Ikoni n="sulje" />
      </button>
    </li>
  );
}

/** Moduulin sivun osio. `ask` kasvaa, kun painetaan "＋ Kysymys": osio aukeaa ja kenttä saa fokuksen. */
export function Kysymykset({ moduleId, ask }: { moduleId: string; ask: number }) {
  const { open, done } = useKysymykset(moduleId);
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const sec = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ask) return;
    requestAnimationFrame(() => {
      sec.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      box.current?.focus({ preventScroll: true });
    });
  }, [ask]);
  if (!open.length && !done.length && !ask) return null;
  const submit = () => {
    const t = clean(draft).slice(0, 500);
    if (!t) return;
    addKysymys(moduleId, t);
    setDraft('');
    requestAnimationFrame(() => grow(box.current));
  };
  return (
    <section ref={sec} className="card ka kq" aria-labelledby="kq-h">
      <div className="ka-head">
        <h2 id="kq-h">Kysymykset opettajalle</h2>
        <span className="small muted" aria-live="polite">
          {open.length ? `${open.length} kysymättä` : done.length ? 'Kaikkiin vastattu' : ''}
        </span>
      </div>
      {open.length > 0 && (
        <ul className="ka-list">
          {open.map((k) => (
            <Row key={k.id} k={k} />
          ))}
        </ul>
      )}
      <div className="ka-add">
        <textarea
          ref={box}
          rows={1}
          value={draft}
          placeholder="Mitä haluat kysyä? Esim. Miksi derivaatta on nolla huipussa?"
          aria-label="Uusi kysymys opettajalle"
          onChange={(e) => (setDraft(e.target.value), grow(e.currentTarget))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), submit());
          }}
        />
        <button className="btn" onClick={submit} disabled={!draft.trim()}>
          Lisää
        </button>
      </div>
      {done.length > 0 && (
        <details className="kq-done">
          <summary>Vastatut ({done.length})</summary>
          <ul className="ka-list">
            {done.map((k) => (
              <Row key={k.id} k={k} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Etusivun "Nyt tunnilla": avoimet kysymykset rastittavina ja nopea lisäys. */
export function TuntiKysymykset({ moduleId, code, adding, done }: { moduleId: string; code: string; adding: boolean; done: () => void }) {
  const { open } = useKysymykset(moduleId);
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding) box.current?.focus();
  }, [adding]);
  const submit = () => {
    const t = clean(draft).slice(0, 500);
    if (t) addKysymys(moduleId, t);
    setDraft('');
    if (!t) done();
  };
  if (!open.length && !adding) return null;
  return (
    <div className="tn-q">
      {open.length > 0 && (
        <>
          <h3 className="tn-qh">Kysy opettajalta</h3>
          <ul>
            {open.slice(0, 4).map((k) => (
              <li key={k.id}>
                <label>
                  <input type="checkbox" checked={false} onChange={() => markAnswered(k, true)} />
                  <span>{k.text}</span>
                </label>
              </li>
            ))}
          </ul>
          {open.length > 4 && <p className="tn-qm">ja {open.length - 4} muuta moduulin sivulla</p>}
        </>
      )}
      {adding && (
        <form
          className="tn-qa"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            ref={box}
            value={draft}
            maxLength={500}
            placeholder="Kirjoita kysymys ja paina Enter"
            aria-label={`Uusi kysymys opettajalle: ${code}`}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (setDraft(''), done())}
          />
          <button type="button" className="tn-b ghost" onClick={() => (setDraft(''), done())}>
            Valmis
          </button>
        </form>
      )}
    </div>
  );
}
