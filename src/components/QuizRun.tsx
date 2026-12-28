// Visan tekeminen: monivalinta, aukko (kirjoita puuttuva sana) ja avoin kysymys (tekoäly pisteyttää).
// Lopuksi väärin menneet ehdotetaan korteiksi.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { toast } from '../App';
import { gapRight, gradeOpen, hasKey } from '../lib/ai';
import { addCardsUndo, type QuizQ } from '../lib/db';
import { calm } from '../lib/morph';
import { Ikoni } from './Ikoni';
import { Koepaperi } from './Koepaperi';
import { MathText } from './MathText';

export type QQ = QuizQ & { pageId?: string };
interface Resp {
  pick?: number;
  text?: string;
  points: number;
  max: number;
  comment?: string;
  done: boolean;
}

const maxOf = (q: QQ) => (q.kind === 'avoin' ? (q.max ?? 2) : 1);
/** Laatan paksuus: ohuita kerroksia, jotta pyöreät kulmatkin ovat kolmiulotteisia. */
const LAYERS = [2, 4, 6, 8, 10, 12, 14];

/** Tulosrivi: laatat kääntyvät aaltona tuloksiksi, pisteet laskevat mukana ja lopuksi rivi on tavallinen kaavio. */
function Tulosrivi({ marks, gap }: { marks: ('ok' | 'osa' | 'no')[]; gap: number }) {
  const n = (m: string) => marks.filter((x) => x === m).length;
  return (
    <div className="visa-r" style={{ '--n': marks.length, '--cols': Math.ceil(marks.length / Math.ceil(marks.length / 10)), '--gap': `${gap}ms` } as CSSProperties} role="img" aria-label={`Oikein ${n('ok')}, osittain ${n('osa')}, väärin ${n('no')}`}>
      {marks.map((m, i) => (
        <span key={i} className={m} style={{ '--i': i } as CSSProperties}>
          <em>
            {[10, 8, 6, 4, 2].map((z) => <i key={z} style={{ '--z': `${-z}px` } as CSSProperties} />)}
            <b className="tk" />
            <b>{m === 'osa' ? null : <Ikoni n={m === 'ok' ? 'ok' : 'sulje'} s={18} />}</b>
          </em>
        </span>
      ))}
    </div>
  );
}

/** Pisteet kasvavat samaan tahtiin, kun laatat kääntyvät. */
function Pisteet({ steps, gap }: { steps: number[]; gap: number }) {
  const [at, setAt] = useState(() => (calm() ? steps.length : 0));
  useEffect(() => {
    if (at >= steps.length) return;
    const id = setTimeout(() => setAt(at + 1), at ? gap : 660);
    return () => clearTimeout(id);
  }, [at, steps.length, gap]);
  return <span aria-hidden="true">{fmt(steps.slice(0, at).reduce((a, x) => a + x, 0))}</span>;
}

const fmt = (n: number) => n.toLocaleString('fi-FI');
const rightText = (q: QQ) => (q.kind ? (q.text ?? '').split('/')[0].trim() : q.options[q.answer]);

export function QuizRun({ qs, pageId, again, fresh, onFinish, koe }: { qs: QQ[]; pageId?: string; again: () => void; fresh?: () => void; onFinish?: (points: number, max: number) => void; /** Harjoituskoe: moduulin nimi, tulos näytetään koepaperina. */ koe?: string }) {
  const [i, setI] = useState(0);
  const [rs, setRs] = useState<Resp[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<boolean[] | null>(null);
  const abort = useRef<AbortController | null>(null);
  const q = qs[i];
  const r = rs[i];
  const answered = !!r?.done;
  const finished = i >= qs.length;
  const points = rs.reduce((a, x) => a + Math.max(0, x?.points ?? 0), 0); // −1 = pisteitä ei ole vielä annettu
  const total = qs.reduce((a, x) => a + maxOf(x), 0);
  const allMc = qs.every((x) => !x.kind);
  const put = (x: Resp) => setRs((p) => Object.assign([...p], { [i]: x }));
  const next = () => (setI(i + 1), setDraft(''));

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (finished) onFinish?.(points, total);
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = async () => {
    if (!draft.trim() || answered) return;
    if (q.kind === 'aukko') return put({ text: draft, points: gapRight(draft, q.text) ? 1 : 0, max: 1, done: true });
    // avoin: tekoäly pisteyttää; ilman avainta tai virheen sattuessa pisteet annetaan itse mallivastauksen avulla
    if (!hasKey()) return put({ text: draft, points: -1, max: maxOf(q), done: true });
    setBusy(true);
    abort.current = new AbortController();
    try {
      const g = await gradeOpen(q, draft, abort.current.signal);
      put({ text: draft, points: g.points, max: maxOf(q), comment: g.comment, done: true });
    } catch (e) {
      put({ text: draft, points: -1, max: maxOf(q), comment: `Tekoäly ei vastannut (${(e as Error).message}). Anna pisteet itse mallivastauksen avulla.`, done: true });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (finished || e.repeat || e.ctrlKey || e.metaKey || e.altKey || tag === 'TEXTAREA' || (tag === 'INPUT' && !answered)) return;
      const n = Number(e.key);
      if (!answered && !q.kind && n >= 1 && n <= q.options.length) put({ pick: n - 1, points: n - 1 === q.answer ? 1 : 0, max: 1, done: true });
      else if (answered && r.points >= 0 && (e.key === 'Enter' || e.key === ' ')) (e.preventDefault(), next());
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  if (finished) {
    const wrong = qs.map((x, k) => ({ x, k })).filter(({ k }) => (rs[k]?.points ?? 0) < (rs[k]?.max ?? 1));
    const sel = pick ?? wrong.map(() => true);
    const gap = Math.min(90, 1100 / qs.length); // pitkäkin visa kääntyy noin sekunnissa
    const marks = qs.map((x, k): 'ok' | 'osa' | 'no' => ((rs[k]?.points ?? 0) >= maxOf(x) ? 'ok' : (rs[k]?.points ?? 0) > 0 ? 'osa' : 'no'));
    const add = () => {
      const list = wrong
        .filter((_, j) => sel[j])
        .map(({ x }) => ({
          pageId: x.pageId ?? pageId!,
          front: x.q,
          back: rightText(x) + (x.explain ? `\n\n${x.explain}` : ''),
        }));
      const { n, undo } = addCardsUndo(list);
      toast(n ? `${n === 1 ? 'Kortti' : n + ' korttia'} lisätty kertaukseen.` : 'Kortit olivat jo olemassa.', n ? { label: 'Kumoa', run: undo } : undefined);
      setPick(wrong.map(() => false));
    };
    return (
      <div className="stack fc-wrap">
        <div className={'card dark' + (koe ? ' kp-c' : '')}>
          {koe && <Koepaperi name={koe} points={fmt(points)} max={total} marks={marks} />}
          <div className="kp-r">
          <div className="muted small">Tulos</div>
          <div className="big-num">
            {koe ? fmt(points) : <><Pisteet steps={qs.map((_, k) => rs[k]?.points ?? 0)} gap={gap} /><span className="sr">{fmt(points)}</span></>}/{total}{allMc ? '' : ' p'}
          </div>
          {!koe && <Tulosrivi marks={marks} gap={gap} />}
          <div className="muted">{points === total ? 'Täydet pisteet.' : points / total >= 0.7 ? 'Hyvä. Katso vielä väärät alta.' : 'Kertaa väärät alta ja yritä uudelleen.'}</div>
          {koe && <p className="muted small kp-note">Leiman arvosana on Pöllön arvio pisteistä. Oma opettajasi voi käyttää toista asteikkoa.</p>}
          <div className="row gap24">
            <button className="btn go" onClick={again}>Tee uudelleen</button>
            {fresh && <button className="btn" onClick={fresh}>Uudet kysymykset</button>}
          </div>
          </div>
        </div>
        {wrong.length > 0 && (
          <div className="card inset spread">
            <span>Väärin menneet korteiksi, niin ne tulevat kertaukseen.</span>
            <button className="btn go" disabled={!sel.some(Boolean)} onClick={add}>Lisää valitut kortteiksi ({sel.filter(Boolean).length})</button>
          </div>
        )}
        {wrong.map(({ x, k }, j) => (
          <label key={k} className="card stack quiz-wrong" style={{ gap: 8 }}>
            <span className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', gap: 12 }}>
              <input type="checkbox" checked={sel[j]} onChange={(e) => setPick(sel.map((v, m) => (m === j ? e.target.checked : v)))} aria-label="Lisää kortiksi" />
              <b><MathText text={x.q} /></b>
            </span>
            <span className="small">
              <span style={{ color: 'var(--bad)' }}><MathText text={`Vastasit: ${x.kind ? rs[k]?.text || '–' : x.options[rs[k]?.pick ?? -1] ?? '–'}${x.kind === 'avoin' ? ` (${fmt(Math.max(0, rs[k]?.points ?? 0))}/${rs[k]?.max} p)` : ''}`} /></span>
              <span style={{ color: 'var(--good)' }}><MathText text={`${x.kind === 'avoin' ? 'Mallivastaus' : 'Oikein'}: ${rightText(x)}`} /></span>
            </span>
            {x.explain && <span className="small muted"><MathText text={x.explain} /></span>}
          </label>
        ))}
      </div>
    );
  }

  return (
    <div className="fc-wrap stack">
      <div className="spread">
        <span className="small muted">Kysymys {i + 1}/{qs.length}</span>
        <span className="small muted">{fmt(points)} {allMc ? 'oikein' : 'p'}</span>
      </div>
      <div className="bar">
        <i style={{ width: `${(i / qs.length) * 100}%` }} />
      </div>
      <div className="card">
        {q.kind && <span className="pill" style={{ marginBottom: 12 }}>{q.kind === 'aukko' ? 'Täydennä' : `Avoin · ${maxOf(q)} p`}</span>}
        <div className="fc" style={{ minHeight: 0, padding: '8px 0', cursor: 'default', alignItems: 'flex-start', textAlign: 'left' }}>
          <MathText className="q" text={q.q} />
        </div>
        {!q.kind ? (
          <div className="opts vls" key={i}>
            {q.options.map((o, k) => (
              <button
                key={k}
                className={`opt vl ${answered ? (k === q.answer ? 'right' : k === r.pick ? 'wrong' : 'off') : ''}`}
                style={{ '--i': k } as CSSProperties}
                disabled={answered}
                onClick={() => put({ pick: k, points: k === q.answer ? 1 : 0, max: 1, done: true })}
              >
                <span className="vl-p">
                  <span className="vl-b">
                    {LAYERS.map((z) => <i key={z} style={{ transform: `translateZ(${-z}px)` }} aria-hidden="true" />)}
                    <span className="vl-f">
                      <span className="k">{k + 1}</span>
                      <MathText text={o} />
                    </span>
                    {answered && k === q.answer && (
                      <span className="vl-t" aria-hidden="true">
                        <Ikoni n="ok" s={20} />
                        <MathText text={o} />
                      </span>
                    )}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <form className="stack" style={{ gap: 12 }} onSubmit={(e) => (e.preventDefault(), void check())}>
            {q.kind === 'aukko' ? (
              <input type="text" aria-label="Puuttuva sana" autoFocus disabled={answered} value={answered ? r.text : draft} onChange={(e) => setDraft(e.target.value)} placeholder="Kirjoita puuttuva sana" />
            ) : (
              <textarea aria-label="Vastaus" autoFocus disabled={answered} rows={5} value={answered ? r.text : draft} onChange={(e) => setDraft(e.target.value)} placeholder="Vastaa muutamalla virkkeellä" />
            )}
            {!answered && (
              <div className="row">
                <button className="btn main" disabled={!draft.trim() || busy}>{busy ? 'Tarkistetaan…' : 'Tarkista'}</button>
                <button type="button" className="btn ghost" disabled={busy} onClick={() => put({ text: '', points: 0, max: maxOf(q), done: true })}>En tiedä</button>
              </div>
            )}
          </form>
        )}
        {answered && (
          <div className="stack gap24" style={{ gap: 12 }}>
            {q.kind === 'aukko' && (
              <div className={r.points ? 'ok' : 'err'}>
                <MathText text={(r.points ? 'Oikein. ' : `Oikea vastaus: ${rightText(q)}. `) + (q.explain ?? '')} />
              </div>
            )}
            {q.kind === 'aukko' && !r.points && r.text && (
              <div><button className="btn ghost" onClick={() => put({ ...r, points: 1 })}>Olin oikeassa</button></div>
            )}
            {q.kind === 'avoin' && (
              <div className={r.points >= r.max ? 'ok' : r.points < 0 ? 'card inset' : 'err'}>
                {r.points >= 0 && <b>{fmt(r.points)}/{r.max} p. </b>}
                {r.comment}
                <div className="small" style={{ marginTop: 8 }}><b>Mallivastaus:</b> <MathText text={q.text ?? ''} /></div>
              </div>
            )}
            {q.kind === 'avoin' && r.points < 0 && (
              <div className="row">
                <span className="small">Montako pistettä annat itsellesi?</span>
                {Array.from({ length: r.max + 1 }, (_, n) => (
                  <button key={n} className="btn" onClick={() => put({ ...r, points: n })}>{n}</button>
                ))}
              </div>
            )}
            {!q.kind && q.explain && <div className={r.pick === q.answer ? 'ok' : 'err'}><MathText text={q.explain} /></div>}
            {r.points >= 0 && (
              <div>
                <button className="btn main" autoFocus={!!q.kind} onClick={next}>
                  {i + 1 < qs.length ? 'Seuraava' : 'Katso tulos'} <span className="kbd">Enter</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
