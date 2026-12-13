import { useEffect, useState } from 'react';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import { addCards, addQuizResult, deleteCard, deleteMaterial, updateCard, updateMaterial, useData, type Material, type QuizQ } from '../lib/db';
import { cancelJob, clearJob, running, startJob, useJob, type JobKind } from '../lib/jobs';
import { Body, sections } from '../lib/md';
import { go, href } from '../lib/router';
import { cardStatus, plural } from '../lib/stats';
import { Missing } from './Course';

const TABS = [
  ['muistiinpanot', 'Muistiinpanot'],
  ['kortit', 'Kortit'],
  ['visa', 'Visa'],
  ['teksti', 'Teksti'],
] as const;

export function MaterialPage({ id, tab }: { id: string; tab: string }) {
  const d = useData()!;
  const m = d.materials.find((x) => x.id === id);
  if (!m) return <Missing />;
  const course = d.courses.find((c) => c.id === m.courseId);
  const n = d.cards.filter((c) => c.materialId === id).length;
  return (
    <>
      <a className="crumb" href={href(`kurssi/${m.courseId}`)}>
        ← {course?.name ?? 'Kurssi'}
      </a>
      <h1>{m.title}</h1>
      <nav className="tabs">
        {TABS.map(([k, t]) => (
          <a key={k} href={href(`materiaali/${id}/${k}`)} className={tab === k ? 'on' : ''}>
            {t}
            {k === 'kortit' && n > 0 ? ` ${n}` : ''}
          </a>
        ))}
      </nav>
      {tab === 'kortit' ? <Cards m={m} /> : tab === 'visa' ? <Quiz m={m} /> : tab === 'teksti' ? <Source m={m} /> : <Notes m={m} />}
    </>
  );
}

function JobBox({ id, kind, label, children }: { id: string; kind: JobKind; label: string; children?: React.ReactNode }) {
  const job = useJob(id, kind);
  if (running(job))
    return (
      <div className="card inset spread">
        <div className="progress">
          <div className="spin" />
          {label}
          {job!.total > 1 ? ` (osa ${Math.min(job!.done + 1, job!.total)}/${job!.total})` : '…'}
        </div>
        <button className="btn ghost" onClick={() => cancelJob(id, kind)}>
          Keskeytä
        </button>
      </div>
    );
  if (job?.error)
    return (
      <div className="err spread">
        <span>{job.error}</span>
        <div className="row">
          {/asetuksiin|asetuksista/.test(job.error) && (
            <a className="btn" href={href('asetukset')}>
              Asetukset
            </a>
          )}
          <button className="btn" onClick={() => void startJob(id, kind)}>
            Yritä uudelleen
          </button>
          <button className="btn ghost" onClick={() => clearJob(id, kind)}>
            Sulje
          </button>
        </div>
      </div>
    );
  if (job?.result)
    return (
      <div className="ok spread">
        <span>{job.result}</span>
        <button className="btn ghost" onClick={() => clearJob(id, kind)}>
          Sulje
        </button>
      </div>
    );
  return <>{children}</>;
}

function NoKey() {
  return (
    <p className="small muted">
      Tähän tarvitaan tekoälyavain. Ilmaisen avaimen saa minuutissa, ohje on <a href={href('asetukset')}>asetuksissa</a>.
    </p>
  );
}

/* ---------- notes ---------- */

function Notes({ m }: { m: Material }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(m.notes ?? '');
  const job = useJob(m.id, 'notes');
  const ai = hasKey();
  if (edit)
    return (
      <div className="card stack">
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} style={{ minHeight: 520, fontFamily: 'ui-monospace, monospace', fontSize: 14 }} />
        <p className="small muted" style={{ margin: 0 }}>
          "## " aloittaa uuden kortin, "- " on viiva, **näin** lihavoi.
        </p>
        <div className="row">
          <button className="btn main" onClick={() => (updateMaterial(m.id, { notes: draft }), setEdit(false))}>
            Tallenna
          </button>
          <button className="btn ghost" onClick={() => setEdit(false)}>
            Peruuta
          </button>
        </div>
      </div>
    );
  if (!m.notes)
    return (
      <div className="stack">
        <JobBox id={m.id} kind="notes" label="Kirjoitetaan muistiinpanoja">
          <div className="card empty">
            <h2>Ei vielä muistiinpanoja</h2>
            <p>Tekoäly tiivistää tekstin aiheittain, ja tärkeät käsitteet lihavoidaan.</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn go" disabled={!ai} onClick={() => void startJob(m.id, 'notes')}>
                Tee muistiinpanot
              </button>
              <button className="btn" onClick={() => (setDraft(''), setEdit(true))}>
                Kirjoita itse
              </button>
            </div>
            {!ai && <NoKey />}
          </div>
        </JobBox>
      </div>
    );
  const secs = sections(m.notes);
  return (
    <div className="stack">
      <JobBox id={m.id} kind="notes" label="Kirjoitetaan muistiinpanoja uudelleen" />
      <div className="notes">
        {secs.map((s, i) => (
          <div key={i} className="card note">
            {s.title && <h3>{s.title}</h3>}
            <Body md={s.body} />
          </div>
        ))}
      </div>
      <div className="row">
        <a className="btn main" href={href(`materiaali/${m.id}/kortit`)}>
          Kortit
        </a>
        <a className="btn" href={href(`materiaali/${m.id}/visa`)}>
          Testaa itsesi visalla
        </a>
        <button className="btn ghost" onClick={() => (setDraft(m.notes ?? ''), setEdit(true))}>
          Muokkaa
        </button>
        <button className="btn ghost" disabled={!ai || running(job)} onClick={() => confirm('Kirjoitetaanko muistiinpanot uudelleen? Nykyiset korvataan.') && void startJob(m.id, 'notes')}>
          Tee uudelleen
        </button>
        <button className="btn ghost" onClick={() => print()}>
          Tulosta
        </button>
      </div>
    </div>
  );
}

/* ---------- cards ---------- */

function Cards({ m }: { m: Material }) {
  const d = useData()!;
  const cards = d.cards.filter((c) => c.materialId === m.id).sort((a, b) => a.created - b.created);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [bulk, setBulk] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [ef, setEf] = useState('');
  const [eb, setEb] = useState('');
  const job = useJob(m.id, 'cards');
  const ai = hasKey();

  const add = () => {
    if (!front.trim() || !back.trim()) return;
    const n = addCards([{ courseId: m.courseId, materialId: m.id, front, back }]);
    if (!n) toast('Sama kortti on jo olemassa.');
    setFront('');
    setBack('');
    document.getElementById('nf')?.focus();
  };
  const importBulk = () => {
    const rows = (bulk ?? '')
      .split('\n')
      .map((l) => l.split(/\t| [-–—=:;] |;/))
      .filter((p) => p.length >= 2)
      .map((p) => ({ courseId: m.courseId, materialId: m.id, front: p[0], back: p.slice(1).join(' – ') }));
    const n = addCards(rows);
    toast(n ? `${n} korttia lisätty.` : 'Kortteja ei löytynyt. Kirjoita joka riville "kysymys - vastaus".');
    if (n) setBulk(null);
  };
  const counts = { new: 0, due: 0, learn: 0, know: 0 };
  cards.forEach((c) => counts[cardStatus(c)]++);

  return (
    <div className="stack">
      <JobBox id={m.id} kind="cards" label="Tehdään kortteja" />
      <div className="card spread">
        <div>
          <h2 style={{ margin: 0 }}>{plural(cards.length, 'kortti', 'korttia')}</h2>
          <div className="small muted row" style={{ gap: 16, marginTop: 6 }}>
            <span><i className="dot" />{counts.new} uutta</span>
            <span><i className="dot due" />{counts.due} kerrattavana</span>
            <span><i className="dot learn" />{counts.learn} opettelussa</span>
            <span><i className="dot know" />{counts.know} osattu</span>
          </div>
        </div>
        <div className="row">
          <button className="btn go" disabled={!cards.length} onClick={() => go(`kertaa?materiaali=${m.id}&kaikki=1`)}>
            Harjoittele nämä
          </button>
          <button className="btn" disabled={!ai || running(job)} onClick={() => void startJob(m.id, 'cards')}>
            {cards.length ? 'Tee lisää tekoälyllä' : 'Tee kortit tekoälyllä'}
          </button>
          <button className="btn ghost" onClick={() => setBulk(bulk === null ? '' : null)}>
            Tuo listana
          </button>
        </div>
      </div>
      {!ai && !cards.length && <NoKey />}
      {bulk !== null && (
        <div className="card stack">
          <h3>Tuo kortit listana</h3>
          <p className="small muted" style={{ margin: 0 }}>
            Joka riville yksi kortti: kysymys ja vastaus viivalla, puolipisteellä tai sarkaimella erotettuna. Quizletin vienti käy suoraan.
          </p>
          <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'mitokondrio - solun energiantuottaja\nfotosynteesi; valon energia sokeriksi'} />
          <div className="row">
            <button className="btn main" onClick={importBulk}>
              Lisää kortit
            </button>
            <button className="btn ghost" onClick={() => setBulk(null)}>
              Peruuta
            </button>
          </div>
        </div>
      )}
      <div className="cards-tbl">
        <div className="ct">
          <input id="nf" type="text" value={front} placeholder="Kysymys" onChange={(e) => setFront(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && document.getElementById('nb')?.focus()} />
          <input id="nb" type="text" value={back} placeholder="Vastaus" onChange={(e) => setBack(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="btn main" disabled={!front.trim() || !back.trim()} onClick={add}>
            Lisää
          </button>
        </div>
        {[...cards].reverse().map((c) =>
          editing === c.id ? (
            <div key={c.id} className="ct">
              <textarea value={ef} onChange={(e) => setEf(e.target.value)} />
              <textarea value={eb} onChange={(e) => setEb(e.target.value)} />
              <div className="stack" style={{ gap: 6 }}>
                <button className="btn main" onClick={() => (updateCard(c.id, { front: ef.trim(), back: eb.trim() }), setEditing(null))}>
                  Tallenna
                </button>
                <button className="btn ghost" onClick={() => (deleteCard(c.id), setEditing(null))}>
                  Poista
                </button>
              </div>
            </div>
          ) : (
            <div key={c.id} className="ct">
              <div className="f">
                <i className={`dot ${cardStatus(c) === 'new' ? '' : cardStatus(c)}`} />
                {c.front}
              </div>
              <div className="b">{c.back}</div>
              <button className="btn ghost" onClick={() => (setEditing(c.id), setEf(c.front), setEb(c.back))}>
                Muokkaa
              </button>
            </div>
          ),
        )}
      </div>
    </div>
  );
}

/* ---------- quiz ---------- */

function Quiz({ m }: { m: Material }) {
  const [count, setCount] = useState(10);
  const [run, setRun] = useState(0);
  const job = useJob(m.id, 'quiz');
  const ai = hasKey();
  const make = () => (setRun(0), void startJob(m.id, 'quiz', { quizCount: count }));
  if (!m.quiz?.length || running(job))
    return (
      <JobBox id={m.id} kind="quiz" label="Tehdään visaa">
        <div className="card empty">
          <h2>Testaa, mitä osaat</h2>
          <p>Monivalintakysymyksiä tästä materiaalista. Väärät vastaukset voi lisätä korteiksi.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <div className="seg">
              {[5, 10, 15].map((n) => (
                <button key={n} className={count === n ? 'on' : ''} onClick={() => setCount(n)}>
                  {n} kysymystä
                </button>
              ))}
            </div>
            <button className="btn go" disabled={!ai} onClick={make}>
              Tee visa
            </button>
          </div>
          {!ai && <NoKey />}
        </div>
      </JobBox>
    );
  return <QuizRun key={run + ':' + m.quiz.length + m.quiz[0].q} m={m} qs={m.quiz} again={() => setRun((r) => r + 1)} fresh={make} />;
}

function QuizRun({ m, qs, again, fresh }: { m: Material; qs: QuizQ[]; again: () => void; fresh: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const q = qs[i];
  const answered = picked[i] !== undefined;
  const finished = i >= qs.length;
  const right = picked.filter((p, k) => p === qs[k].answer).length;

  useEffect(() => {
    if (finished) addQuizResult({ materialId: m.id, at: Date.now(), right, total: qs.length });
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (finished || (e.target as HTMLElement).tagName === 'INPUT') return;
      const n = Number(e.key);
      if (!answered && n >= 1 && n <= q.options.length) setPicked((p) => Object.assign([...p], { [i]: n - 1 }));
      else if (answered && (e.key === 'Enter' || e.key === ' ')) (e.preventDefault(), setI(i + 1));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  if (finished) {
    const wrong = qs.map((x, k) => ({ x, k })).filter(({ x, k }) => picked[k] !== x.answer);
    return (
      <div className="stack fc-wrap">
        <div className="card dark">
          <div className="muted small">Tulos</div>
          <div className="big-num">
            {right}/{qs.length}
          </div>
          <div className="muted">{right === qs.length ? 'Täydet pisteet.' : right / qs.length >= 0.7 ? 'Hyvä. Katso vielä väärät alta.' : 'Kertaa väärät alta ja yritä uudelleen.'}</div>
          <div className="row gap24">
            <button className="btn go" onClick={again}>
              Tee uudelleen
            </button>
            <button className="btn" onClick={fresh}>
              Uudet kysymykset
            </button>
          </div>
        </div>
        {wrong.map(({ x, k }) => (
          <div key={k} className="card stack" style={{ gap: 8 }}>
            <h3>{x.q}</h3>
            <div className="small">
              <span style={{ color: 'var(--bad)' }}>Vastasit: {x.options[picked[k]]}</span>
              <br />
              <span style={{ color: 'var(--good)' }}>Oikein: {x.options[x.answer]}</span>
            </div>
            {x.explain && <div className="small muted">{x.explain}</div>}
            <div>
              <button
                className="btn"
                disabled={added.has(k)}
                onClick={() => {
                  addCards([{ courseId: m.courseId, materialId: m.id, front: x.q, back: x.options[x.answer] + (x.explain ? `\n\n${x.explain}` : '') }]);
                  setAdded(new Set([...added, k]));
                }}
              >
                {added.has(k) ? 'Lisätty kortiksi' : 'Lisää kortiksi'}
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="fc-wrap stack">
      <div className="spread">
        <span className="small muted">
          Kysymys {i + 1}/{qs.length}
        </span>
        <span className="small muted">{right} oikein</span>
      </div>
      <div className="bar">
        <i style={{ width: `${(i / qs.length) * 100}%` }} />
      </div>
      <div className="card">
        <div className="fc" style={{ minHeight: 0, padding: '8px 0', cursor: 'default', alignItems: 'flex-start', textAlign: 'left' }}>
          <div className="q">{q.q}</div>
        </div>
        <div className="opts">
          {q.options.map((o, k) => (
            <button
              key={k}
              className={`opt ${answered && k === q.answer ? 'right' : ''} ${answered && k === picked[i] && k !== q.answer ? 'wrong' : ''}`}
              disabled={answered}
              onClick={() => setPicked((p) => Object.assign([...p], { [i]: k }))}
            >
              <span className="k">{k + 1}</span>
              {o}
            </button>
          ))}
        </div>
        {answered && (
          <div className="stack gap24" style={{ gap: 12 }}>
            {q.explain && <div className={picked[i] === q.answer ? 'ok' : 'err'}>{q.explain}</div>}
            <div>
              <button className="btn main" onClick={() => setI(i + 1)}>
                {i + 1 < qs.length ? 'Seuraava' : 'Katso tulos'} <span className="kbd">Enter</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- source text ---------- */

function Source({ m }: { m: Material }) {
  const [text, setText] = useState(m.text);
  const [title, setTitle] = useState(m.title);
  const changed = text !== m.text || title !== m.title;
  return (
    <div className="card stack">
      <label className="field">
        <span>Otsikko</span>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="field">
        <span>Teksti, josta muistiinpanot, kortit ja visat tehdään</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 480 }} />
      </label>
      <div className="spread">
        <button className="btn main" disabled={!changed} onClick={() => (updateMaterial(m.id, { text, title: title.trim() || m.title }), toast('Tallennettu.'))}>
          Tallenna
        </button>
        <button
          className="btn ghost"
          onClick={() => {
            if (confirm(`Poistetaanko ${m.title} ja sen kortit?`)) {
              deleteMaterial(m.id);
              go(`kurssi/${m.courseId}`);
            }
          }}
        >
          Poista materiaali
        </button>
      </div>
    </div>
  );
}
