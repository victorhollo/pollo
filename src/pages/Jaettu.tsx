// Jaettu linkki: esikatselu ja tallennus omaan moduuliin. Mitään ei tallenneta ennen kuin käyttäjä painaa Tallenna.
import { useEffect, useState } from 'react';
import { toast } from '../App';
import { MathText } from '../components/MathText';
import { NoteView } from '../components/NoteView';
import { addCards, addPage, useData } from '../lib/db';
import { go, href } from '../lib/router';
import { decode, type Jako } from '../lib/share';
import { plural } from '../lib/stats';
import { guessJakso } from './Jakso';

export function Jaettu({ code }: { code: string }) {
  const d = useData()!;
  const [j, setJ] = useState<Jako | null | undefined>(undefined);
  useEffect(() => {
    void decode(code).then(setJ);
  }, [code]);
  const current = d.settings.current ?? guessJakso();
  const mods = [...d.modules].sort((a, b) => Number(b.jakso === current) - Number(a.jakso === current) || a.code.localeCompare(b.code, 'fi', { numeric: true }));
  const [mid, setMid] = useState(mods[0]?.id ?? '');
  const save = () => {
    if (!j || !mid) return;
    const p = addPage({ moduleId: mid, type: j.type, title: j.title, body: j.body });
    const n = j.cards.length ? addCards(j.cards.map((c) => ({ ...c, pageId: p.id }))) : 0;
    go(`sivu/${p.id}`);
    toast(n ? `Tallennettu omaksi sivuksi, mukana ${plural(n, 'kortti', 'korttia')}.` : 'Tallennettu omaksi sivuksi.');
  };
  return (
    <div className="narrow sh">
      <div className="crumb">
        <a href={href('')}>Etusivu</a>
      </div>
      <h1 className="h1">Jaettu sivu</h1>
      {j === undefined ? (
        <p className="muted" role="status">Avataan linkkiä…</p>
      ) : j === null ? (
        <section className="card ti-sec" role="alert">
          <p>Linkki on rikki tai vajaa. Se on voinut katketa viestissä. Pyydä lähettäjältä uusi linkki.</p>
        </section>
      ) : (
        <>
          <section className="card ti-sec sh-save" aria-labelledby="sh-s">
            <h2 id="sh-s" className="sh-title">{j.title || 'Nimetön sivu'}</h2>
            <p className="muted small">
              {j.body.trim() ? (j.type === 'materiaali' ? 'Materiaali' : 'Muistiinpano') : 'Vain kortit'}
              {j.cards.length ? ` · ${plural(j.cards.length, 'kortti', 'korttia')}` : ''}. Sivu tallentuu vain, kun painat Tallenna.
            </p>
            {mods.length ? (
              <div className="row sh-row">
                <label className="small" htmlFor="sh-mod">Tallenna moduuliin</label>
                <select id="sh-mod" value={mid} onChange={(e) => setMid(e.target.value)}>
                  {mods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} {m.name}
                    </option>
                  ))}
                </select>
                <button className="btn main" onClick={save}>Tallenna omaksi</button>
              </div>
            ) : (
              <p>
                Lisää ensin moduuli, johon sivu tallennetaan, ja avaa linkki sitten uudelleen.{' '}
                <a href={href('jakso')}>Lisää moduuleja</a>
              </p>
            )}
          </section>
          {j.body.trim() && (
            <section className="card ti-sec" aria-label="Esikatselu">
              {j.type === 'materiaali' ? <p className="sh-text">{j.body}</p> : <NoteView body={j.body} />}
            </section>
          )}
          {j.cards.length > 0 && (
            <section className="card ti-sec" aria-labelledby="sh-k">
              <h2 id="sh-k">Kortit</h2>
              <dl className="tv-kortit">
                {j.cards.map((c, i) => (
                  <div key={i}>
                    <dt><MathText text={c.front} /></dt>
                    <dd><MathText text={c.back} /></dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </>
      )}
    </div>
  );
}
