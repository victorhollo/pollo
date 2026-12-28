// Kuulustelu: tekoäly kysyy omista muistiinpanoista, opiskelija vastaa omin sanoin (kirjoittaen tai puhuen).
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../App';
import { MathText } from '../components/MathText';
import { Owl3D } from '../components/Owl';
import { ScopePick, scopeName, scopeOf } from '../components/ScopePick';
import { hasKey } from '../lib/ai';
import { judge, oralQuestions, type OralQ, type Verdict } from '../lib/apuri';
import { addCardsUndo, getData, useData } from '../lib/db';
import { citeHref, passagesOf, scopePages, type Scope } from '../lib/kysy';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { Ikoni } from '../components/Ikoni';

interface Item extends OralQ {
  given: { q: string; a: string }[];
  verdict?: Verdict;
  /** Jatkokysymys odottaa vastausta. */
  follow?: boolean;
}
interface Run {
  scope: Scope;
  items: Item[];
  at: number;
  carded?: boolean;
}

const SKEY = 'pollo.kuulustelu';
const load = (): Run | null => {
  try {
    const r = JSON.parse(sessionStorage.getItem(SKEY) ?? 'null');
    return Array.isArray(r?.items) ? r : null;
  } catch {
    return null;
  }
};
const same = (a: Scope, b: Scope) => a.kind === b.kind && a.id === b.id;
const WORD = ['Ei vielä', 'Osin', 'Hallussa'];

export function KuulusteluPage({ query }: { query: URLSearchParams }) {
  const d = useData()!;
  const [scope, setScope] = useState<Scope>(() => scopeOf(query));
  const [run, setRun] = useState<Run | null>(() => {
    const r = load();
    return r && same(r.scope, scopeOf(query)) ? r : null;
  });
  const [n, setN] = useState(5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const abort = useRef<AbortController | null>(null);
  const passages = useMemo(() => scopePages(d, scope).flatMap((p) => passagesOf(d, p)), [d, scope]);
  const mic = useMic((t) => setText((x) => (x.trim() ? x.trimEnd() + ' ' : '') + t));
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    try {
      if (run) sessionStorage.setItem(SKEY, JSON.stringify(run));
      else sessionStorage.removeItem(SKEY);
    } catch { /* kuulustelu säilyy tällä näkymällä */ }
  }, [run]);

  const task = async (f: (s: AbortSignal) => Promise<void>) => {
    const c = new AbortController();
    abort.current = c;
    setBusy(true);
    setErr('');
    try {
      await f(c.signal);
    } catch (e) {
      if (!c.signal.aborted) setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const start = (avoid: string[] = []) =>
    task(async (s) => {
      const qs = await oralQuestions(passages, n, avoid, s);
      setText('');
      setRun({ scope, items: qs.map((q) => ({ ...q, given: [] })), at: 0 });
    });

  const it = run?.items[run.at];
  const patch = (x: Partial<Item>) => setRun((r) => r && { ...r, items: r.items.map((y, i) => (i === r.at ? { ...y, ...x } : y)) });
  const send = () => {
    if (!it || busy || !text.trim()) return;
    mic.stop();
    const given = [...it.given, { q: it.follow ? it.verdict!.follow : it.q, a: text.trim() }];
    void task(async (s) => {
      const v = await judge(it, given, s);
      // jatkokysymys vain kerran
      if (given.length > 1) v.follow = '';
      patch({ given, verdict: v, follow: false });
      setText('');
    });
  };
  const skip = () => (mic.stop(), setText(''), patch({ verdict: { score: 0, good: '', missing: '', follow: '' }, follow: false }));
  const next = () => (setText(''), setErr(''), setRun((r) => r && { ...r, at: r.at + 1 }));
  const quit = () => (abort.current?.abort(), mic.stop(), setText(''), setErr(''), setRun(null));

  const answering = !!it && (!it.verdict || !!it.follow);
  useEffect(() => {
    if (answering && !busy && matchMedia('(pointer: fine)').matches) box.current?.focus();
  }, [run?.at, answering, busy]);

  const back = scope.kind === 'moduuli' ? `moduuli/${scope.id}` : scope.kind === 'aine' ? `oppiaine/${scope.id}` : 'tekoaly';
  const crumb = <div className="crumb"><a href={href(back)}><Ikoni n="vasen" s={16} /> {scope.kind === 'kaikki' ? 'Tekoäly' : scopeName(d, scope)}</a></div>;

  if (!run)
    return (
      <div className="narrow kuu">
        {crumb}
        <section className="apu-hero">
          <div className="apu-hero-t">
            <h1>Kuulustelu</h1>
            <p>Pöllö kysyy muistiinpanoistasi. Selitä omin sanoin, niin huomaat heti, mitä osaat ja mikä vaatii kertausta.</p>
            {busy ? (
              <div className="row" role="status">
                <span>Luen muistiinpanojasi ja mietin kysymyksiä…</span>
                <button className="btn" onClick={() => abort.current?.abort()}>Keskeytä</button>
              </div>
            ) : (
              <>
                <div className="apu-scope">
                  <label htmlFor="kuu-scope">Materiaali</label>
                  <ScopePick d={d} id="kuu-scope" scope={scope} onPick={setScope} />
                </div>
                <div className="row">
                  <span className="small" id="kuu-n">Kysymyksiä</span>
                  <div className="seg" role="group" aria-labelledby="kuu-n">
                    {[3, 5, 8].map((x) => (
                      <button key={x} aria-pressed={x === n} aria-label={`${x} kysymystä`} onClick={() => setN(x)}>{x}</button>
                    ))}
                  </div>
                  <button className="btn go big" disabled={!hasKey() || !passages.length} onClick={() => void start()}>Aloita</button>
                </div>
              </>
            )}
          </div>
          <Owl3D mood={busy ? 'mietti' : 'lepo'} oksa />
        </section>
        {err && <p className="err" role="alert">{err}</p>}
        {!passages.length ? (
          <p className="muted">Tässä ei ole vielä muistiinpanoja, joista kysyä.</p>
        ) : (
          !hasKey() && <p className="apu-key">Tekoäly tarvitsee avaimen. Ilmaisen saa minuutissa. <a href={href('asetukset')}>Lisää avain asetuksissa</a></p>
        )}
      </div>
    );

  if (!it) {
    const pts = run.items.reduce((s, x) => s + (x.verdict?.score ?? 0), 0);
    const weak = run.items.filter((x) => (x.verdict?.score ?? 0) < 2);
    const share = Math.round((pts / (run.items.length * 2)) * 100);
    const toCards = () => {
      const alive = weak.filter((x) => getData().pages.some((p) => p.id === x.pageId && !p.deleted));
      const { n: made, undo } = addCardsUndo(alive.map((x) => ({ pageId: x.pageId, front: x.q, back: x.model })));
      setRun({ ...run, carded: true });
      toast(made ? `${plural(made, 'kortti', 'korttia')} lisätty kertaukseen.` : 'Nämä ovat jo korteissasi.', made ? { label: 'Kumoa', run: () => (undo(), setRun((r) => r && { ...r, carded: false })) } : undefined);
    };
    return (
      <div className="narrow kuu">
        {crumb}
        <section className="apu-hero">
          <div className="apu-hero-t">
            <h1>{share >= 80 ? 'Tämä on hallussa.' : share >= 45 ? 'Hyvällä mallilla.' : 'Hyvä, että kokeilit nyt.'}</h1>
            <p>
              <span className="kuu-pct">{share}<small> %</small></span>
              {weak.length ? ` ${plural(weak.length, 'kysymys kaipaa', 'kysymystä kaipaa')} vielä kertausta.` : ' Kaikki kysymykset menivät oikein.'}
            </p>
            <div className="row">
              {weak.length > 0 && !run.carded && <button className="btn go" onClick={toCards}>Tee heikoista kortit</button>}
              <button className="btn" disabled={busy} onClick={() => void start(run.items.map((x) => x.q))}>{busy ? 'Mietin kysymyksiä…' : 'Uudet kysymykset'}</button>
              <button className="btn" onClick={quit}>Valmis</button>
            </div>
          </div>
          <Owl3D mood={busy ? 'mietti' : share >= 80 ? 'ilo' : share >= 45 ? 'oikein' : 'vajaa'} oksa />
        </section>
        {err && <p className="err" role="alert">{err}</p>}
        <ol className="kuu-sum stagger">
          {run.items.map((x, i) => (
            <li key={i} className={`v${x.verdict?.score ?? 0}`}>
              <div className="spread"><b>{x.topic}</b><span className="kuu-v">{WORD[x.verdict?.score ?? 0]}</span></div>
              <MathText text={x.q} />
              <MathText className="muted" text={x.model} />
              {d.pages.some((p) => p.id === x.pageId && !p.deleted) && <a className="small" href={citeHref({ ...x, where: '', heading: '' })}>Lue kohta muistiinpanosta<Ikoni n="oikea" s={16} className="per" /></a>}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const v = it.verdict;
  return (
    <div className="narrow kuu">
      <div className="spread">
        <span className="small muted">Kysymys {run.at + 1}/{run.items.length} · {it.topic}</span>
        <button className="btn ghost" onClick={quit}>Lopeta</button>
      </div>
      <div className="kuu-dots" aria-hidden="true">
        {run.items.map((x, i) => <i key={i} className={i === run.at ? 'on' : x.verdict ? `v${x.verdict.score}` : ''} />)}
      </div>
      <section className="apu-hero kuu-hero">
        <h1 key={run.at}><MathText text={it.q} /></h1>
        <Owl3D mood={busy ? 'mietti' : v && !it.follow ? (v.score === 2 ? 'oikein' : 'vajaa') : 'lepo'} oksa />
        {v && !busy && !it.follow && <span className={`kuu-bub v${v.score}`} key={`${run.at}-${it.given.length}`} aria-hidden="true">{v.score === 2 ? 'Oikein' : v.follow ? 'Melkein, jatka' : v.score ? 'Melkein' : 'Ei vielä'}</span>}
      </section>
      {it.given.map((g, i) => (
        <div key={i} className="kuu-turn">
          {i > 0 && <MathText className="kuu-follow" text={g.q} />}
          <div className="kysy-q">{g.a}</div>
        </div>
      ))}
      {v && (
        <section className={`kuu-fb v${v.score}`} role="status">
          <b className="kuu-v">{WORD[v.score]}</b>
          {v.good && <MathText text={v.good} />}
          {v.missing && <MathText text={v.missing} />}
          {v.follow && <MathText className="kuu-follow" text={v.follow} />}
          {!answering && (
            <details key={run.at} open={!v.follow && v.score < 2}>
              <summary>Mallivastaus</summary>
              <MathText text={it.model} />
            </details>
          )}
        </section>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      {answering ? (
        <form className="kuu-ans" onSubmit={(e) => (e.preventDefault(), send())}>
          <textarea
            ref={box}
            rows={4}
            aria-label="Vastauksesi"
            placeholder={mic.on ? 'Kuuntelen…' : 'Selitä omin sanoin…'}
            value={text}
            disabled={busy}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && (e.preventDefault(), send())}
          />
          <div className="spread">
            <div className="row">
              {mic.can && (
                <button type="button" className={'btn mic' + (mic.on ? ' on' : '')} aria-pressed={mic.on} onClick={mic.on ? mic.stop : mic.start} title="Selain muuttaa puheen tekstiksi (Chromessa Googlen palvelussa)" disabled={busy}>
                  <Ikoni n="mikki" />
                  {mic.on ? 'Lopeta puhe' : 'Puhu'}
                </button>
              )}
              {!it.given.length && <button type="button" className="btn ghost" onClick={skip} disabled={busy}>En tiedä</button>}
              {it.follow && <button type="button" className="btn ghost" onClick={() => (mic.stop(), setText(''), setErr(''), patch({ follow: false }))} disabled={busy}>Ohita jatkokysymys</button>}
            </div>
            <button className="btn main" disabled={busy || !text.trim()}>{busy ? <><span className="spin" /> Pöllö arvioi…</> : 'Vastaa'}</button>
          </div>
        </form>
      ) : (
        <div className="row kuu-next">
          {v?.follow && <button className="btn" onClick={() => patch({ follow: true })}>Vastaa jatkokysymykseen</button>}
          <button className="btn main" autoFocus onClick={next}>{run.at + 1 < run.items.length ? 'Seuraava kysymys' : 'Katso tulos'}</button>
        </div>
      )}
    </div>
  );
}

/* ---------- puhe tekstiksi (selaimen oma) ---------- */
interface Rec {
  lang: string;
  continuous: boolean;
  onresult: (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start(): void;
  stop(): void;
}
function useMic(add: (t: string) => void) {
  const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  const cb = useRef(add);
  cb.current = add;
  const stop = () => rec.current?.stop();
  useEffect(() => stop, []);
  const start = () => {
    if (!C || rec.current) return;
    const r = new C();
    r.lang = 'fi-FI';
    r.continuous = true;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) cb.current(e.results[i][0].transcript.trim());
    };
    r.onerror = (e) => e.error === 'not-allowed' && toast('Mikrofoni on estetty. Salli se selaimen asetuksista.');
    r.onend = () => ((rec.current = null), setOn(false));
    rec.current = r;
    try {
      r.start();
      setOn(true);
    } catch {
      rec.current = null;
    }
  };
  return { can: !!C, on, start, stop };
}
