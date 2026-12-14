// Laskuvihko: Mathbook upotettuna (?upotus=1). Vihko tulee sivun tekstistä ja jokainen muutos tallentuu takaisin
// sivulle, joten versiohistoria ja synkka toimivat. Mathbookin "Tehtäväkortti"-napista valitut rivit tulevat tänne kortiksi.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { hasKey, sameTaskNewNumbers } from '../lib/ai';
import { getData, putTaskCard, updatePage, type Page } from '../lib/db';
import { hasMath, useMath } from '../lib/math';
import { href } from '../lib/router';
import { blocksToTask, taskBack, taskToBlocks, type MbBlock } from '../lib/vihko';
import { MathText } from './MathText';

const SRC = new URL(import.meta.env.VITE_MATHBOOK || (import.meta.env.DEV ? 'http://localhost:8813/' : '/mathbook/app/'), location.href);
SRC.searchParams.set('upotus', '1');

type Draft = { taskId: string; blocks: MbBlock[]; front: string; back: string; busy?: boolean; err?: string; added?: boolean };

export function Vihko({ page }: { page: Page }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const shown = useRef<string | null>(null); // vihko, joka Mathbookissa on nyt auki
  const pending = useRef<string | null>(null); // Mathbookin muutos, jota ei ole vielä tallennettu sivulle
  const timer = useRef<number | undefined>(undefined);
  const ctrl = useRef<AbortController | null>(null);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gone, setGone] = useState(false);
  useMath(!!draft);

  const send = (m: object) => frame.current?.contentWindow?.postMessage({ mathbook: 1, ...m }, SRC.origin);
  const body = () => getData().pages.find((x) => x.id === page.id)?.body ?? '';
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const b = pending.current;
    pending.current = null;
    if (b !== null && b !== body()) updatePage(page.id, { body: b });
  };

  useEffect(() => {
    const on = (e: MessageEvent) => {
      const m = e.data;
      if (e.source !== frame.current?.contentWindow || e.origin !== SRC.origin || !m || m.mathbook !== 1) return;
      if (m.cmd === 'ready') {
        shown.current = body();
        send({ cmd: 'load', data: shown.current });
        setReady(true);
      } else if (m.cmd === 'autosave' && typeof m.data === 'string') {
        if (m.data === shown.current) return;
        shown.current = pending.current = m.data;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, 800);
      } else if (m.cmd === 'card' && Array.isArray(m.blocks) && m.blocks.length) {
        const t = blocksToTask(m.blocks);
        if (!t.q && !t.steps.length) return toast('Valituilla riveillä ei ole tehtävää.');
        setDraft({ taskId: m.blocks[0].id, blocks: m.blocks, front: t.q, back: taskBack(t) });
      }
    };
    addEventListener('message', on);
    addEventListener('pagehide', flush);
    const slow = window.setTimeout(() => setGone(true), 15000);
    return () => (removeEventListener('message', on), removeEventListener('pagehide', flush), clearTimeout(slow), flush(), ctrl.current?.abort());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // toiselta laitteelta tai historiasta palautettu vihko
  useEffect(() => {
    if (!ready || pending.current !== null || page.body === shown.current) return;
    shown.current = page.body;
    send({ cmd: 'load', data: page.body });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.body, ready]);

  const make = () => {
    if (!draft) return;
    if (!draft.front.trim()) return toast('Kortin kysymys puuttuu.');
    flush();
    putTaskCard(page.id, draft.taskId, draft.front.trim(), draft.back.trim() || 'Ratkaisu puuttuu vielä.');
    setDraft(null);
    toast('Tehtäväkortti tehty. Se tulee kertaukseen.');
  };
  const variant = async () => {
    if (!draft) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setDraft({ ...draft, busy: true, err: undefined });
    try {
      const v = await sameTaskNewNumbers(blocksToTask(draft.blocks), c.signal);
      send({ cmd: 'insert', blocks: taskToBlocks(v) });
      setDraft((d) => d && { ...d, busy: false, added: true });
    } catch (e) {
      if (!c.signal.aborted) setDraft((d) => d && { ...d, busy: false, err: (e as Error).message });
    }
  };
  const close = () => (ctrl.current?.abort(), setDraft(null));

  return (
    <div className="vihko">
      <iframe ref={frame} className="mathbook" src={SRC.href} title="Laskuvihko (Mathbook)" onLoad={() => setGone(false)} />
      {!ready && gone && (
        <div className="err">Mathbook ei auennut. Tarkista verkkoyhteys ja lataa sivu uudelleen.</div>
      )}
      {draft && (
        <div className="modal" onClick={close}>
          <div className="dlg" role="dialog" aria-modal="true" aria-label="Tehtäväkortti" onClick={(e) => e.stopPropagation()}>
            <div className="spread">
              <h2 style={{ margin: 0 }}>Tehtäväkortti</h2>
              <button className="btn ghost" onClick={close}>Sulje</button>
            </div>
            <p className="muted small" style={{ marginTop: 0 }}>Tehtävä tulee kertaukseen. Voit vielä muokata korttia. Kaavat $-merkkien väliin.</p>
            <label className="field">
              <span>Kysymys</span>
              <textarea rows={3} value={draft.front} onChange={(e) => setDraft({ ...draft, front: e.target.value })} />
            </label>
            {hasMath(draft.front) && <MathText className="task-prev" text={draft.front} />}
            <label className="field">
              <span>Vastaus</span>
              <textarea rows={4} className="mono" value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} />
            </label>
            {hasMath(draft.back) && <MathText className="task-prev" text={draft.back} />}
            {draft.err && (
              <div className="err spread">
                <span>{draft.err}</span>
                {/asetuksiin/.test(draft.err) && <a className="btn" href={href('asetukset')}>Asetukset</a>}
              </div>
            )}
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button className="btn main" onClick={make}>Tee kortti</button>
              {hasKey() &&
                (draft.busy ? (
                  <div className="progress small"><div className="spin" /> Tehdään samaa tehtävää uusilla luvuilla…</div>
                ) : draft.added ? (
                  <span className="small muted">Uusi tehtävä lisätty vihkoon.</span>
                ) : (
                  <button className="btn ghost" onClick={() => void variant()} title="Tekoäly tekee saman tehtävän uusilla luvuilla vihkoon harjoitukseksi">
                    Sama tehtävä uusilla luvuilla
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
