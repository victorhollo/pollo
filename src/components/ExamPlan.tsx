// Koeviikko etusivulla: lähestyvät kokeet, valmiusmittari, päivän työ ja puutteet.
import { useState } from 'react';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import { readiness, upcoming, type Upcoming } from '../lib/exam';
import { startJob } from '../lib/jobs';
import { href } from '../lib/router';
import { minutesFor, plural, todayQueue } from '../lib/stats';
import { type Data, updateSettings } from '../lib/db';

const when = (n: number) => (n === 0 ? 'tänään' : n === 1 ? 'huomenna' : `${n} pv päästä`);

/** Tekee kortit sivuille yksi kerrallaan (ilmaiset avaimet eivät kestä montaa yhtä aikaa). */
let busy = false;
export async function cardsForPages(ids: string[], onDone?: () => void) {
  if (busy) return;
  busy = true;
  try {
    for (const id of ids) await startJob(id, 'cards');
  } finally {
    busy = false;
    onDone?.();
  }
}

export function Meter({ v, label }: { v: number; label?: string }) {
  const p = Math.round(v * 100);
  return (
    <div className="meter" title={label ?? `Valmius ${p} %`}>
      <div className="bar">
        <i style={{ width: `${p}%`, background: p >= 85 ? 'var(--good)' : p >= 60 ? 'var(--cyan)' : 'var(--accent)' }} />
      </div>
      <span className="small"><b>{p} %</b> valmis</span>
    </div>
  );
}

export function ExamPlan({ d }: { d: Data }) {
  const ups = upcoming(d);
  const [making, setMaking] = useState<string | null>(null);
  if (!ups.length) return null;
  const q = todayQueue(d);
  const budget = d.settings.budget ?? 30;
  const total = minutesFor(q.length);
  const ai = hasKey();

  const row = (u: Upcoming) => {
    const r = readiness(d, u.m, u.date);
    const n = q.filter((x) => x.exam?.m.id === u.m.id).length;
    const test = u.days >= 3 && u.days <= 10;
    return (
      <li key={u.m.id} className="prow">
        <div className="pmain">
          <a className="mname" href={href(`moduuli/${u.m.id}`)}>
            <b>{u.m.code}</b> <span>{u.m.name}</span>
          </a>
          <span className={'exam' + (u.days <= 3 ? ' soon' : '')}>Koe {when(u.days)}</span>
        </div>
        <Meter v={r.value} label={`Muistat koepäivänä arviolta ${Math.round(r.recall * 100)} %, kortteja ${Math.round(r.coverage * 100)} % sivuista`} />
        <div className="pacts">
          {n > 0 ? (
            <a className="btn go" href={href(`kertaa?moduuli=${u.m.id}`)}>Kertaa {n} · {minutesFor(n)} min</a>
          ) : (
            <span className="small muted">{r.cards ? 'Tämän päivän kertaus tehty.' : 'Ei vielä kortteja.'}</span>
          )}
          {r.bare.length > 0 &&
            (ai ? (
              <button
                className="btn"
                disabled={making !== null}
                title={r.bare.map((p) => p.title || 'Nimetön').join(', ')}
                onClick={() => {
                  setMaking(u.m.id);
                  void cardsForPages(r.bare.map((p) => p.id), () => (setMaking(null), toast('Kortit tehty. Ne tulevat kertaukseen.')));
                }}
              >
                {making === u.m.id ? 'Tehdään kortteja…' : `Tee kortit tekoälyllä (${plural(r.bare.length, 'sivu', 'sivua')} ilman kortteja)`}
              </button>
            ) : (
              <span className="small muted">{plural(r.bare.length, 'sivu', 'sivua')} ilman kortteja</span>
            ))}
          {test && <a className="btn ghost" href={href(`harjoituskoe?moduuli=${u.m.id}`)}>Harjoituskoe</a>}
        </div>
      </li>
    );
  };

  return (
    <section className="sheet-t">
      <div className="tab">
        <h2>Koeviikko</h2>
      </div>
      <div className="sec-h">
        <p className="muted" style={{ margin: 0 }}>
          Tänään noin <b>{total} min</b>
          {total > budget ? `, eli enemmän kuin aikasi ${budget} min. Tee ensin ylimmät, työ on jaettu tasaisesti kokeisiin asti.` : ` · aikasi ${budget} min.`}{' '}
          <label className="small">
            Aikaa päivässä{' '}
            <select className="mini" aria-label="Aikaa päivässä" value={budget} onChange={(e) => updateSettings({ budget: Number(e.target.value) })}>
              {[15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
        </p>
      </div>
      <ol className="mlist">{ups.map(row)}</ol>
    </section>
  );
}
