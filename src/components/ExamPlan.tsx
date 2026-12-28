// Koeviikko etusivulla: lähestyvät kokeet, valmiusmittari, päivän työ ja puutteet.
import { useState } from 'react';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import { CALC_MIN, readiness, upcoming, type Upcoming } from '../lib/exam';
import { startJob } from '../lib/jobs';
import { href } from '../lib/router';
import { minutesFor, plural, todayQueue } from '../lib/stats';
import { type Data, type Subject, updateSettings } from '../lib/db';
import { pageTitle } from '../lib/title';
import { KoePaivat } from './KoePaivat';

const when = (n: number) => (n === 0 ? 'tänään' : n === 1 ? 'huomenna' : `${n} pv päästä`);

/** Tekee kortit sivuille yksi kerrallaan (ilmaiset avaimet eivät kestä montaa yhtä aikaa). */
let busy = false;
/** onDone(true) = kortit tehtiin. Lopputulos kerrotaan aina ilmoituksessa. */
export async function cardsForPages(ids: string[], onDone?: (ok: boolean) => void) {
  if (busy) return (toast('Kortteja tehdään jo. Odota hetki.'), onDone?.(false));
  busy = true;
  let made = 0, err = '';
  try {
    for (const id of ids) {
      const e = await startJob(id, 'cards');
      if (e) err = e;
      else made++;
      if (e && !made) break; // ensimmäinenkään ei onnistunut: avain, raja tai verkko
    }
  } finally {
    busy = false;
    toast(!err ? 'Kortit tehty. Ne tulevat kertaukseen.' : made ? `Kortit tehty ${made}/${ids.length} sivusta. ${err}` : `Kortteja ei saatu tehtyä. ${err}`);
    onDone?.(made > 0);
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

export function ExamPlan({ d, head }: { d: Data; head?: React.ReactNode }) {
  const ups = upcoming(d);
  const [making, setMaking] = useState<string | null>(null);
  if (!ups.length) return head ? <section className="sheet ep-top">{head}</section> : null;
  const q = todayQueue(d);
  const budget = d.settings.budget ?? 30;
  const total = minutesFor(q.length) + ups.filter((u, i) => ups.findIndex((x) => x.m.id === u.m.id) === i).reduce((a, u) => a + readiness(d, u.m, u.date).calcDue * CALC_MIN, 0);
  const ai = hasKey();

  // YO-koe näkyy yhtenä rivinä aineelle: valmius on moduulien keskiarvo korttimäärillä painotettuna
  const yoRow = (s: Subject, us: Upcoming[]) => {
    const u = us[0];
    const rs = us.map((x) => readiness(d, x.m, x.date));
    const w = rs.reduce((a, r) => a + r.cards + r.calcs, 0);
    const value = w ? rs.reduce((a, r) => a + r.value * (r.cards + r.calcs), 0) / w : 0;
    const recall = w ? rs.reduce((a, r) => a + r.recall * (r.cards + r.calcs), 0) / w : 0;
    const bare = rs.flatMap((r) => r.bare);
    const n = q.filter((x) => x.exam?.yo?.id === s.id).length;
    return (
      <li key={'yo' + s.id} className="prow">
        <div className="pmain">
          <a className="mname" href={href('yo')}>
            <b>YO</b> <span>{s.name}</span>
          </a>
          <span className={'exam' + (u.days <= 3 ? ' soon' : '')}>YO-koe {when(u.days)}</span>
        </div>
        <Meter v={value} label={`Muistat koepäivänä arviolta ${Math.round(recall * 100)} % (${plural(us.length, 'moduuli', 'moduulia')})`} />
        <div className="pacts">
          {n > 0 ? (
            <a className="btn go" href={href(`kertaa?aine=${s.id}`)}>Kertaa {n} · {minutesFor(n)} min</a>
          ) : (
            <span className="small muted">{w ? 'Tämän päivän kertaus tehty.' : 'Ei vielä kortteja.'}</span>
          )}
          {bare.length > 0 &&
            (ai ? (
              <button
                className="btn"
                disabled={making !== null}
                title={bare.map((p) => pageTitle(p)).join(', ')}
                onClick={() => {
                  setMaking('yo' + s.id);
                  void cardsForPages(bare.map((p) => p.id), () => setMaking(null));
                }}
              >
                {making === 'yo' + s.id ? 'Tehdään kortteja…' : `Tee kortit tekoälyllä (${plural(bare.length, 'sivu', 'sivua')} ilman kortteja)`}
              </button>
            ) : (
              <span className="small muted">{plural(bare.length, 'sivu', 'sivua')} ilman kortteja</span>
            ))}
        </div>
      </li>
    );
  };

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
          {!!u.m.koealue?.length && (
            <a className="ka-mini small" href={href(`moduuli/${u.m.id}`)}>
              Koealue: {u.m.koealue.filter((k) => k.done).length} / {u.m.koealue.length} kerrattu
            </a>
          )}
        </div>
        <Meter v={r.value} label={`Muistat koepäivänä arviolta ${Math.round(r.recall * 100)} %, kortteja ${Math.round(r.coverage * 100)} % sivuista`} />
        <div className="pacts">
          {n > 0 ? (
            <a className="btn go" href={href(`kertaa?moduuli=${u.m.id}`)}>Kertaa {n} · {minutesFor(n)} min</a>
          ) : (
            <span className="small muted">{r.cards || r.calcs ? 'Tämän päivän kertaus tehty.' : 'Ei vielä kortteja.'}</span>
          )}
          {r.bare.length > 0 &&
            (ai ? (
              <button
                className="btn"
                disabled={making !== null}
                title={r.bare.map((p) => pageTitle(p)).join(', ')}
                onClick={() => {
                  setMaking(u.m.id);
                  void cardsForPages(r.bare.map((p) => p.id), () => setMaking(null));
                }}
              >
                {making === u.m.id ? 'Tehdään kortteja…' : `Tee kortit tekoälyllä (${plural(r.bare.length, 'sivu', 'sivua')} ilman kortteja)`}
              </button>
            ) : (
              <span className="small muted">{plural(r.bare.length, 'sivu', 'sivua')} ilman kortteja</span>
            ))}
          {test && <a className="btn ghost" href={href(`harjoituskoe?moduuli=${u.m.id}`)}>Harjoituskoe</a>}
        </div>
        <KoePaivat m={u.m} exam={u.date} />
      </li>
    );
  };

  return (
    <section className={'sheet' + (head ? ' ep-top' : '')}>
      <div className="sec-h">
        {head ?? <h2>Koeviikko</h2>}
        <p style={{ margin: 0 }}>
          Tänään noin <b>{total} min</b>
        </p>
        <p className="small muted" style={{ margin: 0 }}>
          <label className="row">
            Aikaa päivässä
            <select className="mini" aria-label="Aikaa päivässä" value={budget} onChange={(e) => updateSettings({ budget: Number(e.target.value) })}>
              {[15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
          {total > budget && ' Työtä on enemmän kuin aikaa. Tee ensin ylimmät, työ on jaettu tasaisesti kokeisiin asti.'}
        </p>
      </div>
      <ol className="mlist">
        {ups.map((u) => {
          if (!u.yo) return row(u);
          const us = ups.filter((x) => x.yo?.id === u.yo!.id);
          return us[0] === u ? yoRow(u.yo, us) : null;
        })}
      </ol>
    </section>
  );
}
