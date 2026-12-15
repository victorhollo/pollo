// Sivun versiohistoria: lista vasemmalla, esikatselu oikealla, palautus tallentaa nykyisen ensin.
import { useEffect, useState } from 'react';
import { toast } from '../App';
import { getData, restoreVersion, updatePage, useData, versionsOf, type Page } from '../lib/db';
import { NoteView } from './NoteView';
import { pageTitle } from '../lib/title';

const WHY: Record<string, string> = { tekoäly: 'ennen tekoälyn muutosta', palautus: 'ennen palautusta', synkka: 'toiselta laitteelta', poisto: 'ennen tehtävän poistoa' };
const when = (t: number) => {
  const d = new Date(t);
  const day = d.toDateString() === new Date().toDateString() ? 'tänään' : d.toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  return `${day} klo ${d.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })}`;
};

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
              <div className="note">
                {page.type !== 'materiaali' ? (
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
