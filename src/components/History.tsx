// Sivun versiohistoria: lista vasemmalla, esikatselu oikealla, palautus tallentaa nykyisen ensin.
import { useEffect, useMemo, useState } from 'react';
import { toast } from '../App';
import { getData, restoreVersion, updatePage, useData, versionsOf, type Page } from '../lib/db';
import { NoteView } from './NoteView';
import { pageTitle } from '../lib/title';
import { blocksOf, diffBlocks, type Row } from '../lib/diff';
import { noteHtml } from '../lib/note';

const WHY: Record<string, string> = { tekoäly: 'ennen tekoälyn muutosta', palautus: 'ennen palautusta', synkka: 'toiselta laitteelta', poisto: 'ennen tehtävän poistoa' };
const when = (t: number) => {
  const d = new Date(t);
  const day = d.toDateString() === new Date().toDateString() ? 'tänään' : d.toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  return `${day} klo ${d.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })}`;
};

const nWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Mitä versiosta on muuttunut nykyiseen: poistunut yliviivattuna, lisätty korostettuna, ennallaan oleva tiivistettynä. */
function Changes({ rows }: { rows: Row[] }) {
  let add = 0, del = 0;
  for (const r of rows) {
    if (r.t === 'add') add += nWords(r.text);
    else if (r.t === 'del') del += nWords(r.text);
    else if (r.t === 'mod') for (const x of r.parts) x.t === 'add' ? (add += nWords(x.text)) : x.t === 'del' && (del += nWords(x.text));
  }
  if (!add && !del) return <p className="muted">Teksti on sama kuin nyt. Muutokset ovat vain muotoilussa tai kuvissa.</p>;
  const near = (i: number) => [i - 1, i + 1].some((j) => rows[j] && rows[j].t !== 'same');
  const out: React.ReactNode[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.t === 'same' && !near(i)) {
      let k = i;
      while (k + 1 < rows.length && rows[k + 1].t === 'same' && !near(k + 1)) k++;
      out.push(<p key={i} className="df-skip small muted">{k - i + 1 === 1 ? '1 kappale ennallaan' : `${k - i + 1} kappaletta ennallaan`}</p>);
      i = k;
    } else if (r.t === 'mod')
      out.push(
        <p key={i} className="df-mod">
          {r.parts.map((x, j) => (x.t === 'same' ? x.text : x.t === 'add' ? <ins key={j}>{x.text}</ins> : <del key={j}>{x.text}</del>))}
        </p>,
      );
    else if (r.t === 'same') out.push(<p key={i} className="df-same">{r.text}</p>);
    else out.push(r.t === 'add' ? <p key={i} className="df-add"><ins>{r.text}</ins></p> : <p key={i} className="df-del"><del>{r.text}</del></p>);
  }
  return (
    <>
      <p className="df-sum small">
        <span className="df-a">+{add.toLocaleString('fi-FI')} {add === 1 ? 'sana' : 'sanaa'}</span>
        <span className="df-d">−{del.toLocaleString('fi-FI')} {del === 1 ? 'sana' : 'sanaa'}</span>
        <span className="muted">tämän version jälkeen</span>
      </p>
      <div className="df">{out}</div>
    </>
  );
}

export function History({ page, onClose }: { page: Page; onClose: () => void }) {
  const d = useData()!;
  const list = versionsOf(d, page.id);
  const [sel, setSel] = useState<string | null>(list[0]?.id ?? null);
  const v = list.find((x) => x.id === sel);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  const shown = v ?? page;
  const [mode, setMode] = useState<'muutokset' | 'versio'>('muutokset');
  const html = page.type !== 'materiaali';
  const rows = useMemo(() => (v ? diffBlocks(blocksOf(html ? noteHtml(v.body) : v.body, html), blocksOf(html ? noteHtml(page.body) : page.body, html)) : null), [v, page.body, html]);
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg hist" role="dialog" aria-modal="true" aria-label="Versiohistoria" onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <h2 style={{ margin: 0 }}>Versiohistoria</h2>
          <button className="btn ghost" onClick={onClose}>Sulje</button>
        </div>
        {list.length === 0 ? (
          <p className="muted">
            Aiempia versioita ei vielä ole. Pöllö tallentaa sivun edellisen tilan, kun muokkaat sitä (enintään 10 minuutin välein) ja aina ennen kuin tekoäly muuttaa sitä.
          </p>
        ) : (
          <div className="hist-in">
            <ol className="hist-list">
              <li>
                <button className={'hit' + (!v ? ' on' : '')} onClick={() => setSel(null)}>
                  <b>Nyt</b>
                  <span className="muted">{when(page.updated)}</span>
                </button>
              </li>
              {list.map((x) => (
                <li key={x.id}>
                  <button className={'hit' + (x.id === sel ? ' on' : '')} onClick={() => setSel(x.id)}>
                    <b>{when(x.at)}</b>
                    <span className="muted">{WHY[x.why] ?? `${x.body.length.toLocaleString('fi-FI')} merkkiä`}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="hist-view">
              <div className="eyebrow">{v ? `Versio ${when(v.at)}` : 'Nykyinen'}</div>
              <h3>{pageTitle({ ...page, title: shown.title, body: shown.body })}</h3>
              {v && (
                <div className="seg df-tabs" role="group" aria-label="Näytä">
                  <button aria-pressed={mode === 'muutokset'} onClick={() => setMode('muutokset')}>Muutokset nykyiseen</button>
                  <button aria-pressed={mode === 'versio'} onClick={() => setMode('versio')}>Koko versio</button>
                </div>
              )}
              <div className="note">
                {rows && mode === 'muutokset' ? (
                  <Changes rows={rows} />
                ) : page.type !== 'materiaali' ? (
                  <NoteView body={shown.body} />
                ) : (
                  <p style={{ whiteSpace: 'pre-wrap' }}>{shown.body}</p>
                )}
              </div>
            </div>
          </div>
        )}
        {v && (
          <div className="spread">
            <span className="small muted">Nykyinen tila tallentuu historiaan, joten palautuksen voi perua.</span>
            <button
              className="btn main"
              onClick={() => {
                const now = getData().pages.find((x) => x.id === page.id) ?? page;
                restoreVersion(v);
                toast('Versio palautettu.', { label: 'Kumoa', run: () => updatePage(page.id, { title: now.title, body: now.body }, 'palautus') });
                onClose();
              }}
            >
              Palauta tämä versio
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
