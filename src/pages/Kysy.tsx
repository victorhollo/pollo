// Kysy materiaalista: kysymys omista sivuista, vastaus lähdeviitteineen. Tekoäly vain napista, omalla avaimella.
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../App';
import { LiveMd, useStream } from '../components/Live';
import { ModulePicker } from '../components/ModulePicker';
import { ScopePick, scopeName, scopeOf } from '../components/ScopePick';
import { hasKey } from '../lib/ai';
import { addPage, useData } from '../lib/db';
import { answer, answerHtml, citeHref, passagesOf, rank, scopePages, turnNote, type Passage, type Scope, type Turn } from '../lib/kysy';
import { hasMath, useMath, withMath } from '../lib/math';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { Ikoni } from '../components/Ikoni';

const keyOf = (s: Scope) => `pollo.kysy.${s.kind}.${s.id ?? ''}`;
const load = (s: Scope): Turn[] => {
  try {
    return JSON.parse(sessionStorage.getItem(keyOf(s)) ?? '[]');
  } catch {
    return [];
  }
};
const save = (s: Scope, t: Turn[]) => {
  try {
    sessionStorage.setItem(keyOf(s), JSON.stringify(t.slice(-20)));
  } catch {
    /* ei tallennu: keskustelu säilyy silti tällä näkymällä */
  }
};

export function KysyPage({ query }: { query: URLSearchParams }) {
  const d = useData()!;
  const [scope, setScope] = useState<Scope>(() => scopeOf(query));
  const live = useStream();
  const [asking, setAsking] = useState('');
  const [turns, setTurns] = useState<Turn[]>(() => load(scope));
  const [q, setQ] = useState(query.get('q') ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const ai = hasKey();

  const pages = useMemo(() => scopePages(d, scope), [d, scope]);
  const passages = useMemo(() => pages.flatMap((p) => passagesOf(d, p)), [d, pages]);
  const examples = useMemo(() => {
    const hs = [...new Set(passages.map((p) => p.heading).filter((h) => h.length > 3 && h.length < 50 && !/[?:]$/.test(h)))];
    return hs.filter((_, i) => i % Math.max(1, Math.floor(hs.length / 3)) === 0).slice(0, 3);
  }, [passages]);
  useEffect(() => void setTurns(load(scope)), [scope]);
  useEffect(() => void save(scope, turns), [scope, turns]);
  useEffect(() => () => abort.current?.abort(), []);

  const modId = (t: Turn) => (scope.kind === 'moduuli' ? scope.id : d.pages.find((p) => p.id === t.sources[0]?.pageId)?.moduleId);
  const back = scope.kind === 'moduuli' ? `moduuli/${scope.id}` : scope.kind === 'aine' ? `oppiaine/${scope.id}` : '';

  /** find = millä sanoilla sivuista haetaan, jos muulla kuin kysymyksellä (jatkokysymykset) */
  const send = async (question: string, find?: string) => {
    question = question.trim();
    if (!question || busy) return;
    setErr('');
    if (!find) topic.current = question;
    const prev = turns.at(-1);
    // jatkokysymys ("entä sen vaiheet?") haetaan myös edellisen kysymyksen sanoilla
    let hits = rank(passages, find ?? question);
    if (prev && hits.length < 3) hits = [...hits, ...rank(passages, `${prev.q} ${question}`).filter((p) => !hits.includes(p))].slice(0, 8);
    const sources = hits.map((p: Passage) => ({ pageId: p.page.id, where: p.where, heading: p.heading, at: p.at }));
    if (!ai) {
      setTurns([...turns, { q: question, a: '', sources, ai: false, at: Date.now() }]);
      setQ('');
      return;
    }
    setBusy(true);
    setAsking(question);
    live.reset();
    abort.current = new AbortController();
    try {
      const a = await answer(question, turns.filter((t) => t.ai), hits, abort.current.signal, live.push);
      setTurns((ts) => [...ts, { q: question, a: a.trim(), sources, ai: true, at: Date.now() }]);
      setQ((x) => (x.trim() === question ? '' : x)); // odottaessa kirjoitettu seuraava kysymys säilyy
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => void end.current?.scrollIntoView({ block: 'nearest' }), [turns.length, busy]);

  // jatkonappien aihe on viimeisin itse kirjoitettu kysymys
  const topic = useRef('');
  // Opiskeluapurin kysymys lähetetään heti (nappia on jo painettu), mutta ei uudelleen sivua päivitettäessä
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || query.get('heti') !== '1' || !q) return;
    auto.current = true;
    const to = new URLSearchParams(query);
    to.delete('heti');
    to.delete('q');
    history.replaceState(history.state, '', `#/kysy${to.size ? '?' + to : ''}`);
    void send(q);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const keep = (i: number, mid: string) => {
    const t = turns[i];
    const p = addPage({ moduleId: mid, type: 'muistiinpano', title: t.q.slice(0, 80), body: turnNote(t) });
    setTurns((ts) => ts.map((x, j) => (j === i ? { ...x, saved: p.id } : x)));
    setSaving(null);
    toast('Tallennettu muistiinpanoksi.');
  };

  return (
    <div className="narrow kysy">
      <div className="crumb"><a href={href(back)}>{scope.kind === 'kaikki' ? 'Etusivu' : scopeName(d, scope)}</a></div>
      <div className="eyebrow">Kysy materiaalista</div>
      <h1 className="h1">Mitä haluat tietää?</h1>
      <div className="kysy-scope">
        <label htmlFor="kysy-scope">Haetaan</label>
<ScopePick d={d} id="kysy-scope" scope={scope} onPick={setScope} disabled={busy} />
        <span className="small muted">{plural(pages.length, 'sivu', 'sivua')}</span>
        {turns.length > 0 && (
          <button className="btn ghost" onClick={() => setTurns([])}>
            Uusi keskustelu
          </button>
        )}
      </div>

      {!turns.length && (
        <div className="kysy-empty">
          <p>
            Kysy mitä tahansa {scope.kind === 'kaikki' ? 'muistiinpanoistasi ja materiaaleistasi' : `aiheesta ${scopeName(d, scope)}`}. Vastaus tulee omista sivuistasi, ja
            jokaisen kohdan perässä on linkki sivulle, josta tieto on.
          </p>
          {!pages.length && <p className="muted">Tässä ei ole vielä sivuja. Lisää ensin muistiinpanoja tai materiaalia.</p>}
          {examples.length > 0 && (
            <div className="kysy-ex">
              {examples.map((h) => (
                <button key={h} className="pill kysy-exq" onClick={() => void send(`Selitä ${h.charAt(0).toLowerCase() + h.slice(1)}`)} disabled={busy}>
                  Selitä {h.charAt(0).toLowerCase() + h.slice(1)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="kysy-turns">
        {turns.map((t, i) => (
          <TurnView key={t.at} t={t} onSave={() => (scope.kind === 'moduuli' ? keep(i, scope.id!) : setSaving(i))} />
        ))}
        {busy && (
          <div className="kysy-turn">
            <div className="kysy-q">{asking}</div>
            {live.text && <LiveMd className="kysy-a" text={live.text} busy />}
            <div className="progress">
              <div className="spin" /> {live.text ? 'Kirjoitetaan…' : 'Haetaan sivuistasi…'}
              <button className="btn ghost" onClick={() => abort.current?.abort()}>
                Keskeytä
              </button>
            </div>
          </div>
        )}
        {!busy && ai && turns.at(-1)?.ai && (
          <div className="kysy-ex" role="group" aria-label="Jatka">
            {['Selitä helpommin', 'Anna esimerkki', 'Kysy minulta tästä yksi kysymys'].map((x) => (
              <button key={x} className="pill kysy-exq" onClick={() => void send(x, topic.current || turns.at(-1)!.q)}>{x}</button>
            ))}
          </div>
        )}
        <div ref={end} />
      </div>
      {err && <p className="err">{err}</p>}

      <form
        className="kysy-ask"
        onSubmit={(e) => {
          e.preventDefault();
          void send(q);
        }}
      >
        <textarea
          id="kysy-q"
          aria-label="Kysymys"
          rows={2}
          value={q}
          placeholder={turns.length ? 'Jatka kysymällä…' : 'Esim. Mitä tapahtuu fotosynteesin valoreaktioissa?'}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), void send(q));
          }}
        />
        <button className="btn go" disabled={busy || !q.trim() || !pages.length}>
          {ai ? 'Kysy' : 'Hae'}
        </button>
      </form>
      {!ai && (
        <p className="small muted">
          Ilman tekoälyavainta näet osuvimmat kohdat sivuistasi. <a href={href('asetukset')}>Lisää ilmainen avain asetuksissa</a>, niin saat myös vastauksen.
        </p>
      )}
      {saving !== null && (
        <ModulePicker title="Tallenna muistiinpanoksi moduuliin" prefer={modId(turns[saving])} onPick={(mid) => keep(saving, mid)} onClose={() => setSaving(null)} />
      )}
    </div>
  );
}

function TurnView({ t, onSave }: { t: Turn; onSave: () => void }) {
  const d = useData()!;
  const html = useMemo(() => (t.ai ? answerHtml(t) : ''), [t]);
  const math = useMath(useMemo(() => hasMath(html), [html]));
  const saved = t.saved && d.pages.find((p) => p.id === t.saved && !p.deleted);
  return (
    <div className="kysy-turn">
      <div className="kysy-q">{t.q}</div>
      {t.ai ? (
        <div className="ed-doc read kysy-a" dangerouslySetInnerHTML={{ __html: math ? withMath(html) : html }} />
      ) : (
        <p className="muted small">{t.sources.length ? 'Osuvimmat kohdat sivuistasi:' : 'Sivuistasi ei löytynyt tähän osuvia kohtia. Kokeile toisilla sanoilla.'}</p>
      )}
      {t.sources.length > 0 && (
        <ol className="kysy-src" aria-label="Lähteet">
          {t.sources.map((s, i) => (
            <li key={i}>
              <a href={citeHref(s)}>
                <span className="n">{i + 1}</span>
                <span className="ell">
                  {s.where}
                  {s.heading && <small> › {s.heading}</small>}
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}
      {t.ai && (
        <div className="row kysy-acts">
          {saved ? (
            <a className="small" href={href(`sivu/${saved.id}`)}>
              Tallennettu muistiinpanoksi<Ikoni n="seuraava" s={14} className="per" />
            </a>
          ) : (
            <button className="btn ghost" onClick={onSave}>
              Tallenna muistiinpanoksi
            </button>
          )}
        </div>
      )}
    </div>
  );
}
