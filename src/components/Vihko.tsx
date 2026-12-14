// Laskuvihko: tehtävänanto, ratkaisu rivi riviltä kaavoina ja vastaus. "Ei ratkennut" tekee tehtäväkortin.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { hasKey, sameTaskNewNumbers } from '../lib/ai';
import { getData, putTaskCard, uid, updateCard, updatePage, type Page } from '../lib/db';
import { hasMath, putSnippet, SYMS, tex, useMath } from '../lib/math';
import { href } from '../lib/router';
import { emptyTask, readVihko, taskBack, writeVihko, type Tehtava } from '../lib/vihko';
import { MathText } from './MathText';

const init = (body: string) => {
  const l = readVihko(body);
  return l.length ? l : [emptyTask(uid())];
};

export function Vihko({ page }: { page: Page }) {
  useMath(true);
  const [list, setList] = useState<Tehtava[]>(() => init(page.body));
  const latest = useRef(list);
  const saved = useRef(page.body);
  const timer = useRef<number | undefined>(undefined);
  const [busy, setBusy] = useState<Record<string, string>>({}); // tehtävä → tekoälyn tila tai virhe
  const ctrl = useRef<AbortController | null>(null);

  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const body = writeVihko(latest.current);
    if (body === saved.current) return;
    saved.current = body;
    updatePage(page.id, { body });
    // korjattu ratkaisu päivittyy myös jo tehtyyn tehtäväkorttiin
    for (const t of latest.current) {
      const c = t.state === 'ei' && getData().cards.find((x) => x.taskId === t.id && x.pageId === page.id);
      if (c && (c.front !== t.q.trim() || c.back !== taskBack(t)) && t.q.trim() && taskBack(t)) updateCard(c.id, { front: t.q.trim(), back: taskBack(t) });
    }
  };
  const change = (next: Tehtava[], now = false) => {
    latest.current = next;
    setList(next);
    clearTimeout(timer.current);
    if (now) flush();
    else timer.current = window.setTimeout(flush, 700);
  };
  const edit = (id: string, patch: Partial<Tehtava>, now = false) => change(latest.current.map((t) => (t.id === id ? { ...t, ...patch } : t)), now);

  useEffect(() => {
    addEventListener('pagehide', flush);
    return () => (removeEventListener('pagehide', flush), flush(), ctrl.current?.abort());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // toiselta laitteelta tai historiasta palautettu tila
  useEffect(() => {
    if (page.body === saved.current || timer.current !== undefined) return;
    saved.current = page.body;
    latest.current = init(page.body);
    setList(latest.current);
  }, [page.body]);

  const add = (after?: string, t: Tehtava = emptyTask(uid())) => {
    const l = latest.current;
    const at = after ? l.findIndex((x) => x.id === after) + 1 : l.length;
    change([...l.slice(0, at), t, ...l.slice(at)], true);
    requestAnimationFrame(() => document.getElementById(`q-${t.id}`)?.focus());
  };
  const drop = (t: Tehtava) => {
    flush();
    const next = latest.current.filter((x) => x.id !== t.id);
    latest.current = next.length ? next : [emptyTask(uid())];
    setList(latest.current);
    saved.current = writeVihko(latest.current);
    updatePage(page.id, { body: saved.current }, 'poisto');
    toast('Tehtävä poistettu. Sen saa takaisin Historiasta.');
  };
  const fail = (t: Tehtava) => {
    if (!t.q.trim()) return toast('Kirjoita ensin tehtävänanto.');
    edit(t.id, { state: 'ei' }, true);
    putTaskCard(page.id, t.id, t.q.trim(), taskBack(t) || 'Ratkaisu puuttuu vielä.');
    toast('Tehtäväkortti tehty. Se tulee kertaukseen.');
  };
  const variant = async (t: Tehtava) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setBusy((b) => ({ ...b, [t.id]: '' }));
    try {
      const v = await sameTaskNewNumbers(t, c.signal);
      add(t.id, { ...v, id: uid(), from: t.id });
      setBusy(({ [t.id]: _, ...b }) => b);
    } catch (e) {
      if (!c.signal.aborted) setBusy((b) => ({ ...b, [t.id]: (e as Error).message }));
    }
  };

  const ai = hasKey();
  const num = (id: string) => list.findIndex((x) => x.id === id) + 1;
  return (
    <div className="stack vihko">
      {list.map((t, i) => (
        <section key={t.id} className="card task" aria-labelledby={`h-${t.id}`}>
          <div className="spread">
            <h2 id={`h-${t.id}`} className="task-h">
              Tehtävä {i + 1}
              {t.from && num(t.from) > 0 && <span className="muted small"> · tehtävä {num(t.from)} uusilla luvuilla</span>}
            </h2>
            <button className="btn ghost" onClick={() => drop(t)} aria-label={`Poista tehtävä ${i + 1}`}>
              Poista
            </button>
          </div>
          <label className="field">
            <span>Tehtävänanto</span>
            <textarea
              id={`q-${t.id}`}
              rows={2}
              value={t.q}
              placeholder="Kirjoita tai liitä tehtävä. Kaavat $-merkkien väliin, esim. $x^2-4=0$"
              onChange={(e) => edit(t.id, { q: e.target.value })}
            />
          </label>
          {hasMath(t.q) && <MathText className="task-prev" text={t.q} />}
          <Steps t={t} onChange={(steps) => edit(t.id, { steps })} />
          <label className="field">
            <span>Vastaus</span>
            <input type="text" value={t.ans} placeholder="esim. $x=4$" onChange={(e) => edit(t.id, { ans: e.target.value })} />
          </label>
          {hasMath(t.ans) && <MathText className="task-prev" text={t.ans} />}
          {busy[t.id] !== undefined &&
            (busy[t.id] ? (
              <div className="err spread">
                <span>{busy[t.id]}</span>
                <div className="row">
                  {/asetuksiin/.test(busy[t.id]) && <a className="btn" href={href('asetukset')}>Asetukset</a>}
                  <button className="btn ghost" onClick={() => setBusy(({ [t.id]: _, ...b }) => b)}>Sulje</button>
                </div>
              </div>
            ) : (
              <div className="card inset spread">
                <div className="progress"><div className="spin" /> Tehdään samaa tehtävää uusilla luvuilla…</div>
                <button className="btn ghost" onClick={() => (ctrl.current?.abort(), setBusy(({ [t.id]: _, ...b }) => b))}>Keskeytä</button>
              </div>
            ))}
          <div className="row task-foot">
            {t.state ? (
              <>
                <span className={'pill' + (t.state === 'ei' ? ' hot' : '')}>{t.state === 'ok' ? 'Ratkesi ✓' : 'Ei ratkennut · tehtäväkortti tehty'}</span>
                {t.state === 'ei' && <a className="btn ghost" href={href(`sivu/${page.id}/kortit`)}>Kortit</a>}
                <button className="btn ghost" onClick={() => edit(t.id, { state: undefined }, true)}>Muuta</button>
              </>
            ) : (
              <>
                <button className="btn" onClick={() => edit(t.id, { state: 'ok' }, true)}>Ratkesi</button>
                <button className="btn" onClick={() => fail(t)} title="Tehtävästä tulee tehtäväkortti kertaukseen">Ei ratkennut</button>
              </>
            )}
            {ai && (
              <button className="btn ghost" style={{ marginLeft: 'auto' }} disabled={!t.q.trim() || busy[t.id] === ''} onClick={() => void variant(t)}>
                Sama tehtävä uusilla luvuilla
              </button>
            )}
          </div>
        </section>
      ))}
      <div className="row">
        <button className="btn main" onClick={() => add()}>+ Uusi tehtävä</button>
      </div>
    </div>
  );
}

/** Ratkaisu rivi kerrallaan: Enter tekee uuden rivin, Backspace tyhjällä rivillä poistaa sen. */
function Steps({ t, onChange }: { t: Tehtava; onChange: (steps: string[]) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [focus, setFocus] = useState<number | null>(null);
  const want = useRef<{ i: number; at?: number } | null>(null);
  useLayoutEffect(() => {
    const w = want.current;
    const el = w && refs.current[w.i];
    if (!w || !el) return;
    want.current = null;
    el.focus();
    const at = w.at ?? el.value.length;
    el.setSelectionRange(at, at);
  });
  const steps = t.steps.length ? t.steps : [''];
  const set = (i: number, v: string) => onChange(steps.map((s, j) => (j === i ? v : s)));
  const key = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Enter') {
      e.preventDefault();
      want.current = { i: i + 1, at: 0 };
      onChange([...steps.slice(0, i + 1), '', ...steps.slice(i + 1)]);
    } else if (e.key === 'Backspace' && !el.value && steps.length > 1) {
      e.preventDefault();
      want.current = { i: Math.max(0, i - 1) };
      onChange(steps.filter((_, j) => j !== i));
    } else if ((e.key === 'ArrowUp' && i > 0) || (e.key === 'ArrowDown' && i < steps.length - 1)) {
      e.preventDefault();
      refs.current[e.key === 'ArrowUp' ? i - 1 : i + 1]?.focus();
    }
  };
  const sym = (snip: string) => {
    const i = focus ?? steps.length - 1;
    const el = refs.current[i];
    const r = putSnippet(steps[i], el?.selectionStart ?? steps[i].length, el?.selectionEnd ?? steps[i].length, snip);
    want.current = { i, at: r.at };
    set(i, r.v);
  };
  return (
    <div className="field" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocus(null)}>
      <span id={`s-${t.id}`}>Ratkaisu (yksi vaihe per rivi, LaTeX)</span>
      <ol className="steps" aria-labelledby={`s-${t.id}`}>
        {steps.map((s, i) => (
          <li key={i} className="step">
            <input
              ref={(el) => void (refs.current[i] = el)}
              type="text"
              className="mono"
              value={s}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={`Vaihe ${i + 1}`}
              placeholder={i === 0 ? 'esim. 2x+3=11' : i === steps.length - 1 ? 'Enter tekee uuden rivin' : ''}
              onFocus={() => setFocus(i)}
              onChange={(e) => set(i, e.target.value)}
              onKeyDown={(e) => key(i, e)}
            />
            <div className="sp" dangerouslySetInnerHTML={{ __html: s.trim() ? tex(s, true) : '' }} />
          </li>
        ))}
      </ol>
      {focus !== null && (
        <div className="syms" role="toolbar" aria-label="Kaavamerkit">
          {SYMS.map(([l, snip, name]) => (
            <button key={name} type="button" className="tb" title={name} aria-label={`${l} ${name}`} onMouseDown={(e) => e.preventDefault()} onClick={() => sym(snip)}>
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
