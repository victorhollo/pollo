import { useEffect, useState } from 'react';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import {
  addCards, addPage, addQuizResult, deleteCard, moduleOfPage, movePage, restorePage, subjectOf, trashPage, updateCard, updatePage, useData,
  type Page, type QuizQ,
} from '../lib/db';
import { cancelJob, clearJob, linkedNote, running, startJob, useJob, type JobKind } from '../lib/jobs';
import { Body, sections } from '../lib/md';
import { go, href } from '../lib/router';
import { cardStatus, plural } from '../lib/stats';
import { Missing } from './Module';
import { ModulePicker } from '../components/ModulePicker';
import { History } from '../components/History';
import { Export } from '../components/Export';
import { pageDoc } from '../lib/export';

const TABS: Record<string, [string, string][]> = {
  muistiinpano: [['muistiinpano', 'Muistiinpano'], ['kortit', 'Kortit'], ['visa', 'Visa']],
  materiaali: [['teksti', 'Teksti'], ['kortit', 'Kortit'], ['visa', 'Visa']],
};
export const TYPE_LABEL: Record<string, string> = { muistiinpano: 'Muistiinpano', materiaali: 'Materiaali', ajatuskartta: 'Ajatuskartta', laskuvihko: 'Laskuvihko' };

export function PageView({ id, tab }: { id: string; tab?: string }) {
  const d = useData()!;
  const p = d.pages.find((x) => x.id === id);
  const [moving, setMoving] = useState(false);
  const [hist, setHist] = useState(false);
  if (!p) return <Missing />;
  const nv = d.versions.filter((v) => v.pageId === id).length;
  const mod = moduleOfPage(d, id);
  const subj = subjectOf(d, mod);
  const tabs = TABS[p.type] ?? TABS.muistiinpano;
  const t = tabs.some(([k]) => k === tab) ? tab! : tabs[0][0];
  const n = d.cards.filter((c) => c.pageId === id).length;
  const src = p.sourceId ? d.pages.find((x) => x.id === p.sourceId) : undefined;
  return (
    <>
      <div className="crumb">
        <a href={href(subj ? `oppiaine/${subj.id}` : '')}>{subj?.name ?? 'Etusivu'}</a>
        <span>›</span>
        <a href={href(`moduuli/${p.moduleId}`)}>{mod ? `${mod.code} ${mod.name}`.trim() : 'Moduuli'}</a>
      </div>
      {p.deleted && (
        <div className="err spread gap24">
          <span>Tämä sivu on roskakorissa.</span>
          <button className="btn" onClick={() => restorePage(id)}>Palauta</button>
        </div>
      )}
      <h1 className="sr">{p.title || 'Nimetön sivu'}</h1>
      <input
        className="title-in"
        aria-label="Sivun otsikko"
        key={p.id + p.title}
        defaultValue={p.title}
        placeholder={new Date(p.created).toLocaleDateString('fi-FI')}
        onBlur={(e) => e.target.value.trim() !== p.title && updatePage(id, { title: e.target.value.trim() })}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <div className="row small muted" style={{ marginBottom: 20 }}>
        <span className="pill">{TYPE_LABEL[p.type]}</span>
        {src && (
          <span>
            Lähde: <a href={href(`sivu/${src.id}`)}>{src.title}</a>
            {src.deleted ? ' (roskakorissa – palauta avaamalla)' : ''}
          </span>
        )}
        <span style={{ marginLeft: 'auto' }}>Tallentuu: {subj?.name ?? '–'} › {mod?.code || mod?.name}</span>
        <button className="btn ghost" onClick={() => setHist(true)}>Historia{nv ? ` ${nv}` : ''}</button>
        <button className="btn ghost" onClick={() => setMoving(true)}>Siirrä…</button>
        <Export doc={() => pageDoc(d, p)} />
        {!p.deleted && (
          <button
            className="btn ghost"
            onClick={() => {
              trashPage(id);
              toast('Siirretty roskakoriin. Palautus: Roskakori.');
              go(`moduuli/${p.moduleId}`);
            }}
          >
            Roskakoriin
          </button>
        )}
      </div>
      {hist && <History page={p} onClose={() => setHist(false)} />}
      {moving && (
        <ModulePicker
          title="Siirrä sivu kortteineen"
          onPick={(mid) => {
            movePage(id, mid);
            setMoving(false);
            toast('Siirretty.');
          }}
          onClose={() => setMoving(false)}
        />
      )}
      <nav className="tabs" aria-label="Sivun näkymät">
        {tabs.map(([k, label]) => (
          <a key={k} href={href(`sivu/${id}/${k}`)} className={t === k ? 'on' : ''}>
            {label}
            {k === 'kortit' && n > 0 ? ` ${n}` : ''}
          </a>
        ))}
      </nav>
      {t === 'kortit' ? <Cards m={p} /> : t === 'visa' ? <Quiz m={p} /> : t === 'teksti' ? <Source m={p} /> : <Notes m={p} />}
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

function Notes({ m }: { m: Page }) {
  const [edit, setEdit] = useState(!m.body);
  const [draft, setDraft] = useState(m.body);
  const job = useJob(m.id, 'notes');
  const ai = hasKey();
  if (edit)
    return (
      <div className="card stack">
        <textarea aria-label="Muistiinpanon teksti" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} style={{ minHeight: 520, fontFamily: 'ui-monospace, monospace', fontSize: 14 }} />
        <p className="small muted" style={{ margin: 0 }}>
          "## " aloittaa uuden osion, "- " on viiva, **näin** lihavoi. Kunnon editori tulee seuraavalla kierroksella.
        </p>
        <div className="row">
          <button className="btn main" onClick={() => (updatePage(m.id, { body: draft }), setEdit(false))}>
            Tallenna
          </button>
          {m.body && (
            <button className="btn ghost" onClick={() => setEdit(false)}>
              Peruuta
            </button>
          )}
        </div>
      </div>
    );
  const secs = sections(m.body);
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
        <a className="btn main" href={href(`sivu/${m.id}/kortit`)}>
          Kortit
        </a>
        <a className="btn" href={href(`sivu/${m.id}/visa`)}>
          Testaa itsesi visalla
        </a>
        <button className="btn ghost" onClick={() => (setDraft(m.body), setEdit(true))}>
          Muokkaa
        </button>
        {m.sourceId && (
          <button className="btn ghost" disabled={!ai || running(job)} onClick={() => confirm('Kirjoitetaanko muistiinpanot uudelleen lähteestä? Nykyiset jäävät versiohistoriaan.') && void startJob(m.id, 'notes')}>
            Tee uudelleen
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- cards ---------- */

function Cards({ m }: { m: Page }) {
  const d = useData()!;
  const cards = d.cards.filter((c) => c.pageId === m.id).sort((a, b) => a.created - b.created);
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
    const n = addCards([{ pageId: m.id, front, back }]);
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
      .map((p) => ({ pageId: m.id, front: p[0], back: p.slice(1).join(' – ') }));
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
          <button className="btn go" disabled={!cards.length} onClick={() => go(`kertaa?sivu=${m.id}&kaikki=1`)}>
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
          <textarea aria-label="Monta korttia kerralla" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'mitokondrio - solun energiantuottaja\nfotosynteesi; valon energia sokeriksi'} />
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
          <input id="nf" aria-label="Kysymys" type="text" value={front} placeholder="Kysymys" onChange={(e) => setFront(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && document.getElementById('nb')?.focus()} />
          <input id="nb" aria-label="Vastaus" type="text" value={back} placeholder="Vastaus" onChange={(e) => setBack(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="btn main" disabled={!front.trim() || !back.trim()} onClick={add}>
            Lisää
          </button>
        </div>
        {[...cards].reverse().map((c) =>
          editing === c.id ? (
            <div key={c.id} className="ct">
              <textarea aria-label="Kysymys" value={ef} onChange={(e) => setEf(e.target.value)} />
              <textarea aria-label="Vastaus" value={eb} onChange={(e) => setEb(e.target.value)} />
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

function Quiz({ m }: { m: Page }) {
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
          <p>Monivalintakysymyksiä tästä sivusta. Väärät vastaukset voi lisätä korteiksi.</p>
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

function QuizRun({ m, qs, again, fresh }: { m: Page; qs: QuizQ[]; again: () => void; fresh: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const q = qs[i];
  const answered = picked[i] !== undefined;
  const finished = i >= qs.length;
  const right = picked.filter((p, k) => p === qs[k].answer).length;

  useEffect(() => {
    if (finished) addQuizResult({ pageId: m.id, at: Date.now(), right, total: qs.length });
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
                  addCards([{ pageId: m.id, front: x.q, back: x.options[x.answer] + (x.explain ? `\n\n${x.explain}` : '') }]);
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

/* ---------- materiaalin teksti ---------- */

function Source({ m }: { m: Page }) {
  const [text, setText] = useState(m.body);
  const note = linkedNote(m.id);
  const job = useJob(m.id, 'notes');
  const ai = hasKey();
  return (
    <div className="stack">
      <JobBox id={m.id} kind="notes" label="Kirjoitetaan muistiinpanoja">
        <div className="card inset spread">
          {note ? (
            <span>
              Muistiinpano tästä: <a href={href(`sivu/${note.id}`)}>{note.title}</a>
            </span>
          ) : (
            <span>Tästä materiaalista ei ole vielä muistiinpanoa.</span>
          )}
          <div className="row">
            {!note && (
              <button className="btn go" disabled={!ai || running(job)} onClick={() => void startJob(m.id, 'notes')}>
                Tee muistiinpanot tekoälyllä
              </button>
            )}
            {!note && (
              <button
                className="btn"
                onClick={() => {
                  const p = addPage({ moduleId: m.moduleId, type: 'muistiinpano', title: m.title, sourceId: m.id });
                  go(`sivu/${p.id}`);
                }}
              >
                Kirjoita itse
              </button>
            )}
            {note && (
              <a className="btn main" href={href(`sivu/${note.id}`)}>
                Avaa muistiinpano
              </a>
            )}
          </div>
        </div>
      </JobBox>
      {!ai && !note && <NoKey />}
      <div className="card stack">
        <label className="field">
          <span>Teksti, josta muistiinpanot, kortit ja visat tehdään</span>
          <textarea aria-label="Teksti" value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 480 }} />
        </label>
        <div>
          <button className="btn main" disabled={text === m.body} onClick={() => (updatePage(m.id, { body: text }), toast('Tallennettu.'))}>
            Tallenna
          </button>
        </div>
      </div>
    </div>
  );
}

