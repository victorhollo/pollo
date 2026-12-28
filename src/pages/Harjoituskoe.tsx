// Harjoituskoe: visa koko moduulista noin viikkoa ennen koetta. Väärin menneet ehdotetaan korteiksi.
import { useRef, useState } from 'react';
import { QuizRun, type QQ } from '../components/QuizRun';
import { hasKey, makeQuiz } from '../lib/ai';
import { examDateOf, pagesOf, updateModule, useData } from '../lib/db';
import { noteMd } from '../lib/note';
import { href } from '../lib/router';
import { daysTo, plural } from '../lib/stats';
import { Missing } from './Module';

export function Harjoituskoe({ moduleId }: { moduleId: string }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === moduleId);
  const [count, setCount] = useState(15);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const [err, setErr] = useState('');
  const [run, setRun] = useState(0);
  const [start, setStart] = useState(false);
  const abort = useRef<AbortController | null>(null);
  if (!m) return <Missing />;
  const pages = pagesOf(d, m.id).filter((p) => p.type !== 'harjoitus' && noteMd(p.body).trim().length > 80);
  const days = daysTo(examDateOf(d, m));
  const ai = hasKey();
  const qs = m.practice?.qs ?? [];

  const make = async () => {
    setErr('');
    abort.current = new AbortController();
    // sivut tasaisesti; pitkät moduulit: enintään 8 sivua, jotta ilmaisen avaimen raja ei tule vastaan
    const use = pages.length > 8 ? Array.from({ length: 8 }, (_, i) => pages[Math.floor((i * pages.length) / 8)]) : pages;
    const per = Math.max(2, Math.ceil(count / use.length));
    const out: QQ[] = [];
    let fail: unknown;
    try {
      for (const [k, p] of use.entries()) {
        setProg([k, use.length]);
        try {
          out.push(...(await makeQuiz(p.title, noteMd(p.body), per, abort.current.signal, true)).map((q) => ({ ...q, pageId: p.id })));
        } catch (e) {
          // yksi epäonnistunut sivu ei hukkaa jo tehtyjä kysymyksiä; toinen virhe lopettaa yrittämisen
          if (abort.current.signal.aborted || (fail && !out.length)) throw e;
          if (fail) break;
          fail = e;
        }
      }
      if (!out.length) throw fail ?? new Error('Kysymyksiä ei saatu tehtyä. Yritä uudelleen.');
      const mixed = out.sort(() => Math.random() - 0.5).slice(0, count) as (QQ & { pageId: string })[];
      updateModule(m.id, { practice: { at: Date.now(), qs: mixed } });
      setRun((r) => r + 1);
      setStart(true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  return (
    <div className="narrow">
      <div className="crumb">
        <a href={href(`moduuli/${m.id}`)}>{`${m.code} ${m.name}`.trim()}</a>
      </div>
      <h1>Harjoituskoe</h1>
      <p className="muted">
        Kysymyksiä koko moduulista: monivalintoja, täydennettäviä ja avoimia kuten kokeessa.
        {days !== null && days >= 0 ? ` Koe ${days === 0 ? 'tänään' : days === 1 ? 'huomenna' : `${days} päivän päästä`}.` : ''}
      </p>
      {start && qs.length > 0 && !prog ? (
        <QuizRun key={run} qs={qs} koe={`${m.code} ${m.name}`.trim()} again={() => setRun((r) => r + 1)} fresh={() => (setStart(false), void make())} />
      ) : (
        <div className="card empty">
          {prog ? (
            <div className="row" style={{ justifyContent: 'center' }}>
              <div className="progress"><div className="spin" />Tehdään kysymyksiä (sivu {prog[0] + 1}/{prog[1]})</div>
              <button className="btn ghost" onClick={() => abort.current?.abort()}>Keskeytä</button>
            </div>
          ) : !pages.length ? (
            <p>Moduulissa ei vielä ole sivuja, joista kysymyksiä voisi tehdä.</p>
          ) : (
            <>
              <h2>{plural(pages.length, 'sivu', 'sivua')} mukana</h2>
              <div className="row" style={{ justifyContent: 'center' }}>
                {qs.length > 0 && (
                  <button className="btn go" onClick={() => (setRun((r) => r + 1), setStart(true))}>
                    Tee edellinen uudelleen ({qs.length} kysymystä, {new Date(m.practice!.at).toLocaleDateString('fi-FI')})
                  </button>
                )}
                <div className="seg" role="group" aria-label="Kysymysten määrä">
                  {[10, 15, 20].map((n) => (
                    <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n} kysymystä</button>
                  ))}
                </div>
                <button className={qs.length ? 'btn' : 'btn go'} disabled={!ai} onClick={make}>Tee uusi harjoituskoe</button>
              </div>
              {!ai && <p className="small muted">Lisää tekoälyavain <a href={href('asetukset')}>asetuksista</a>.</p>}
            </>
          )}
          {err && <p className="err">{err}</p>}
        </div>
      )}
    </div>
  );
}
