// Muistiinpanot: kaikki muistiinpanot yhdessä paikassa ja uusi yhdellä painalluksella.
import { useMemo, useState } from 'react';
import { Drop } from '../components/Drop';
import { hasKey } from '../lib/ai';
import { subjectOf, useData, type Data, type Module } from '../lib/db';
import { noteText } from '../lib/note';
import { groupNotes, modLabel, noteTarget } from '../lib/notes';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { newNote } from './Module';

const fmt = (t: number) => {
  const a = new Date(t);
  const n = new Date();
  if (a.toDateString() === n.toDateString()) return a.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' });
  return a.toLocaleDateString('fi-FI', a.getFullYear() === n.getFullYear() ? { day: 'numeric', month: 'numeric' } : { day: 'numeric', month: 'numeric', year: 'numeric' });
};

/** Iso "Uusi muistiinpano" -nappi ja vieressä valinta, mihin se menee. Käytetään myös etusivulla. */
export function NewNoteBar({ d, compact }: { d: Data; compact?: boolean }) {
  const guess = noteTarget(d);
  const [pick, setPick] = useState<string>();
  const m = d.modules.find((x) => x.id === pick) ?? guess;
  if (!m) return null;
  const subs = d.subjects.filter((s) => d.modules.some((x) => x.subjectId === s.id));
  return (
    <div className={'nnb' + (compact ? ' compact' : '')}>
      <button className="nnb-go" onClick={() => newNote(m.id)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l1-4 8.5-8.5a2.1 2.1 0 0 1 3 3L8 15l-4 1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M11.5 5.5l3 3" stroke="currentColor" strokeWidth="1.8" /></svg>
        <span>Uusi muistiinpano</span>
      </button>
      <Drop btnClass="nnb-to" label={<><span className="muted">kohteeseen</span> <b>{modLabel(m)}</b></>} title="Mihin muistiinpano tallentuu" ariaLabel={`kohteeseen ${modLabel(m)}, vaihda`} menuClass="nnb-menu">
        {(close) =>
          subs.map((s) => (
            <div key={s.id} role="group" aria-label={s.name}>
              <div className="mi-h">{s.name}</div>
              {d.modules
                .filter((x) => x.subjectId === s.id)
                .map((x) => (
                  <button key={x.id} role="menuitemradio" aria-checked={x.id === m.id} className="mi" onClick={() => (setPick(x.id), close())}>
                    <b>{modLabel(x)}</b> <span className="muted">{x.code ? x.name : ''}</span>
                  </button>
                ))}
            </div>
          ))
        }
      </Drop>
    </div>
  );
}

export function NotesPage() {
  const d = useData()!;
  const [q, setQ] = useState('');
  const [sub, setSub] = useState('');
  const mod = (id: string) => d.modules.find((m) => m.id === id);
  const all = useMemo(() => d.pages.filter((p) => !p.deleted && p.type === 'muistiinpano' && mod(p.moduleId)), [d.pages, d.modules]); // eslint-disable-line react-hooks/exhaustive-deps
  const subs = d.subjects.filter((s) => all.some((p) => mod(p.moduleId)?.subjectId === s.id));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter((p) => {
    const m = mod(p.moduleId)!;
    if (sub && m.subjectId !== sub) return false;
    if (!words.length) return true;
    const hay = (pageTitle(p) + ' ' + modLabel(m) + ' ' + noteText(p.body)).toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const groups = groupNotes(shown);
  let n = 0;
  return (
    <div className="notes">
      <section className="sheet-t">
        <div className="tab">
          <h1>Muistiinpanot</h1>
          {all.length > 0 && <span className="eyebrow nt-n">{plural(all.length, 'muistiinpano', 'muistiinpanoa')}</span>}
        </div>
        <NewNoteBar d={d} />
        <AiTools d={d} />
        {all.length > 0 && (
          <div className="nt-filter">
            <label className="nt-q">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Etsi muistiinpanoista" aria-label="Etsi muistiinpanoista" />
            </label>
            {subs.length > 1 && (
              <div className="seg" role="group" aria-label="Aine">
                <button aria-pressed={!sub} onClick={() => setSub('')}>Kaikki</button>
                {subs.map((s) => (
                  <button key={s.id} aria-pressed={sub === s.id} onClick={() => setSub(sub === s.id ? '' : s.id)} title={s.name}>
                    {s.code || s.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {!all.length && !noteTarget(d) ? (
          <>
            <p className="nt-empty">Täällä ovat kaikki muistiinpanosi aineesta riippumatta. Lisää ensin yksi aine, niin muistiinpanoille on paikka.</p>
            <div style={{ margin: '8px 0' }}><a className="btn main" href={href('')}>Lisää aine etusivulla</a></div>
          </>
        ) : !all.length ? (
          <p className="nt-empty">Täällä ovat kaikki muistiinpanosi aineesta riippumatta. Aloita painamalla <b>Uusi muistiinpano</b>, niin pääset heti kirjoittamaan.</p>
        ) : !shown.length ? (
          <p className="nt-empty">Ei osumia haulla “{q}”.</p>
        ) : (
          groups.map((g) => (
            <div key={g.label} className="nt-g">
              <h2 className="eyebrow">{g.label}</h2>
              <ol className="nt-list" start={n + 1}>
                {g.pages.map((p) => {
                  const m = mod(p.moduleId)!;
                  const t = noteText(p.body);
                  const title = pageTitle(p);
                  const rest = t.startsWith(title) ? t.slice(title.length).trim() : t;
                  n++;
                  return (
                    <li key={p.id}>
                      <a className="nt-row" href={href(`sivu/${p.id}`)}>
                        <span className="no">{String(n).padStart(2, '0')}</span>
                        <span className="nt-main">
                          <b>{title}</b>
                          <span className="nt-snip">{rest.slice(0, 160) || 'Tyhjä muistiinpano'}</span>
                        </span>
                        <span className="nt-mod" title={subjectName(d, m)}>{modLabel(m)}</span>
                        <span className="nt-date">{fmt(p.updated)}</span>
                      </a>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

const subjectName = (d: Data, m: Module) => [subjectOf(d, m)?.name, m.name].filter(Boolean).join(' · ');

/** Tekoälytyökalut: muistiinpanot kuvista, tiedostosta tai tekstistä, tiivistelmä ja kysy. */
function AiTools({ d }: { d: Data }) {
  const m = noteTarget(d);
  if (!m) return null;
  const q = `moduuli=${m.id}`;
  const tools: [string, string, string][] = [
    ['Kuvista', 'Kuva kirjan sivusta tai kuvakaappaus', `uusi?tapa=kuvat&${q}`],
    ['Tiedostosta', 'PDF, PowerPoint tai Word', `uusi?tapa=tiedosto&${q}`],
    ['Tekstistä', 'Liitä kirjan luku tai moniste', `uusi?tapa=teksti&${q}`],
    ['Digikirjasta', 'Nova, Kampus: kappale yhdellä painalluksella', 'kirjanmerkki'],
    ['Tiivistelmä', 'Koko moduuli lyhyesti', `tiivistelma?${q}`],
    ['Kysy tekoälyltä', 'Kysy omista muistiinpanoistasi', `kysy?${q}`],
  ];
  return (
    <div className="ait">
      <h2 className="eyebrow">✦ Tekoäly tekee muistiinpanot</h2>
      <div className="ait-row">
        {tools.map(([t, s, to]) => (
          <a key={t} className="ait-b" href={href(to)}>
            <b>{t}</b>
            <span>{s}</span>
          </a>
        ))}
      </div>
      {!hasKey() && <p className="small muted" style={{ margin: '8px 0 0' }}>Tekoäly tarvitsee ilmaisen avaimen. Lisää se <a href={href('asetukset')}>asetuksiin</a>.</p>}
    </div>
  );
}
