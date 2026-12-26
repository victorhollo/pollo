// Laskuvihko: Mathbook upotettuna (?upotus=1). Vihko tulee sivun tekstistä ja jokainen muutos tallentuu takaisin
// sivulle, joten versiohistoria ja synkka toimivat. Mathbookin "Tehtäväkortti"-napista valitut rivit tulevat tänne kortiksi.
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../App';
import { canSee, hasKey, sameTaskNewNumbers } from '../lib/ai';
import { checkVihko, type VihkoMode } from '../lib/apuri';
import { getData, putTaskCard, updatePage, type Page } from '../lib/db';
import { hasMath, useMath } from '../lib/math';
import { href } from '../lib/router';
import { blocksToTask, editedRow, readDoc, taskBack, taskToBlocks, vihkoTasks, vihkoText, type MbBlock } from '../lib/vihko';
import { Ikoni } from './Ikoni';
import { LiveMd, useStream } from './Live';
import { MathText } from './MathText';

const SRC = new URL(import.meta.env.VITE_MATHBOOK || (import.meta.env.DEV ? 'http://localhost:8813/' : '/mathbook/app/'), location.href);
SRC.searchParams.set('upotus', '1');

type Draft = { taskId: string; blocks: MbBlock[]; front: string; back: string; busy?: boolean; err?: string; added?: boolean };

type Help = { mode: VihkoMode; busy: boolean; text: string; err?: string; old?: boolean };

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
  const edited = useRef<string | null>(null); // viimeksi muokattu rivi: siitä tarkistus tietää, mikä tehtävä on kesken
  const helpCtrl = useRef<AbortController | null>(null);
  const [pick, setPick] = useState(''); // valittu tehtävä, tyhjä = viimeksi muokattu
  const [help, setHelp] = useState<Help | null>(null);
  const live = useStream();
  const tasks = useMemo(() => vihkoTasks(readDoc(page.body)?.blocks ?? []), [page.body]);
  const picked = tasks.some((t) => t.id === pick) ? pick : '';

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
        const row = editedRow(readDoc(shown.current ?? '')?.blocks ?? [], readDoc(m.data)?.blocks ?? []);
        if (row) {
          edited.current = row;
          setHelp((h) => (h && !h.old ? { ...h, old: true } : h));
        }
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
    return () => (removeEventListener('message', on), removeEventListener('pagehide', flush), clearTimeout(slow), flush(), ctrl.current?.abort(), helpCtrl.current?.abort());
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
  const ask = async (mode: VihkoMode) => {
    helpCtrl.current?.abort();
    const c = new AbortController();
    helpCtrl.current = c;
    live.reset();
    setHelp({ mode, busy: true, text: '' });
    // Mathbook lähettää viimeisen muutoksen pienellä viiveellä
    await new Promise((r) => setTimeout(r, 300));
    if (c.signal.aborted) return;
    flush();
    setHelp({ mode, busy: true, text: '' });
    const v = vihkoText(readDoc(body())?.blocks ?? [], picked || edited.current);
    if (!v.text) return setHelp({ mode, busy: false, text: '', err: 'Vihko on vielä tyhjä. Kirjoita ensin tehtävä.' });
    try {
      const text = (await checkVihko(mode, v.text, canSee() ? v.images : [], c.signal, (t) => !c.signal.aborted && live.push(t))).trim();
      if (!c.signal.aborted) setHelp((h) => h && { ...h, busy: false, text });
    } catch (e) {
      if (!c.signal.aborted) setHelp((h) => h && { ...h, busy: false, err: (e as Error).message });
    }
  };
  const closeHelp = () => (helpCtrl.current?.abort(), setHelp(null));
  const close = () => (ctrl.current?.abort(), setDraft(null));

  return (
    <div className={'vihko' + (help ? ' helped' : '')}>
      <div className="vihko-bar">
        {hasKey() ? (
          <>
            {tasks.length > 1 && (
              <select aria-label="Tarkistettava tehtävä" value={picked} onChange={(e) => setPick(e.target.value)}>
                <option value="">Viimeksi muokattu tehtävä</option>
                {tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            )}
            <button className="btn" disabled={!ready || help?.busy} onClick={() => void ask('vihje')}>Vihje</button>
            <button className="btn main" disabled={!ready || help?.busy} onClick={() => void ask('kohta')}>Tarkista</button>
          </>
        ) : (
          <span className="small muted">Vihje ja Tarkista tarvitsevat tekoälyavaimen. <a href={href('asetukset')}>Lisää avain asetuksissa</a></span>
        )}
      </div>
      {help && (
        <section className="card vihko-help" aria-label="Palaute" aria-live="polite" aria-busy={help.busy}>
          <div className="spread">
            <h2>{help.mode === 'vihje' ? 'Vihje' : help.mode === 'kohta' ? 'Tarkistus' : 'Koko ratkaisu'}</h2>
            <button className="btn ghost" aria-label="Sulje palaute" onClick={closeHelp}><Ikoni n="sulje" s={16} /></button>
          </div>
          {help.err ? (
            <p className="err" role="alert">{help.err}</p>
          ) : help.busy && !live.text ? (
            <div className="progress small"><div className="spin" /> Pöllö laskee tehtävän itse…</div>
          ) : (
            <LiveMd text={help.text || live.text} busy={help.busy} />
          )}
          {!help.busy && !help.err && (
            <>
              {help.old && <p className="small muted">Olet muokannut vihkoa tämän jälkeen. Tarkista uudelleen, kun olet valmis.</p>}
              {help.mode !== 'ratkaisu' && <button className="btn" onClick={() => void ask('ratkaisu')}>Näytä koko ratkaisu</button>}
              <p className="small muted">Tekoäly voi laskea väärin. Vertaa kirjan vastaukseen.</p>
            </>
          )}
        </section>
      )}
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
