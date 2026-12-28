// Vastausharjoitus-sivu: tehtävä (oma tai tekoälyn), ajastin, merkkimäärä, tekoälyn arvio ja kompastuskivet.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import { addCardsUndo, getData, moduleOfPage, subjectOf, updatePage, useData, type Data, type Page } from '../lib/db';
import { countChars, gradeAnswer, kindFor, KINDS, makeModel, newHarjoitus, makeAnswerTask, pointsIn, readH, type Graded, type Harjoitus as H, type HKind } from '../lib/harjoitus';
import { href } from '../lib/router';
import { retrievability } from '../lib/srs';

/** Saman oppiaineen kompastuskivet, heikoimmin muistetut ensin. */
export function kivetOf(d: Data, page: Page) {
  const s = subjectOf(d, moduleOfPage(d, page.id));
  if (!s) return [];
  const mods = new Set(d.modules.filter((m) => m.subjectId === s.id).map((m) => m.id));
  const pages = new Map(d.pages.filter((p) => !p.deleted && mods.has(p.moduleId)).map((p) => [p.id, p]));
  const now = Date.now();
  return d.cards
    .filter((c) => c.kind === 'kivi' && pages.has(c.pageId))
    .map((c) => ({ c, r: c.srs.state === 0 ? 0 : retrievability(c.srs, now) }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.c);
}

const fmt = (n: number) => n.toLocaleString('fi-FI');
const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function Harjoitus({ page }: { page: Page }) {
  const d = useData()!;
  const [h, setH] = useState<H>(() => readH(page.body) ?? newHarjoitus(kindFor(subjectOf(d, moduleOfPage(d, page.id))?.code)));
  const [busy, setBusy] = useState<'task' | 'grade' | 'model' | null>(null);
  const [topic, setTopic] = useState('');
  const [err, setErr] = useState('');
  const [fresh, setFresh] = useState<Graded | null>(null);
  const [pick, setPick] = useState<boolean[]>([]);
  const [now, setNow] = useState(Date.now());
  const abort = useRef<AbortController | null>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const here = useRef(true);

  // tallennus: pieni viive kirjoittaessa, heti sivulta poistuttaessa
  const latest = useRef(h);
  latest.current = h;
  const dirty = useRef(false); // vain täällä muutettu tallennetaan, ettei vanha näkymä korvaa toisen laitteen tekstiä
  const shown = useRef(page.body);
  const flush = () => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const body = (shown.current = JSON.stringify(latest.current));
    if (getData().pages.find((p) => p.id === page.id)?.body !== body) updatePage(page.id, { body });
  };
  const set = (patch: Partial<H>, immediate = false) => {
    latest.current = { ...latest.current, ...patch };
    setH(latest.current);
    dirty.current = true;
    window.clearTimeout(timer.current);
    if (immediate) flush();
    else timer.current = window.setTimeout(flush, 700);
  };
  useEffect(() => {
    addEventListener('pagehide', flush); // kirjoitus talteen, vaikka välilehti suljetaan heti
    here.current = true;
    return () => (removeEventListener('pagehide', flush), flush(), (here.current = false), abort.current?.abort());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // toiselta laitteelta tai historiasta tullut versio
  useEffect(() => {
    if (dirty.current || page.body === shown.current) return;
    shown.current = page.body;
    const next = readH(page.body);
    if (next) (latest.current = next), setH(next);
  }, [page.body]);

  const running = h.timeLimit > 0 && h.started;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [running]);
  const left = running ? h.started! + h.timeLimit * 60_000 - Math.max(now, h.started!) : 0;

  const k = KINDS[h.kind];
  const ai = hasKey();
  const kivet = kivetOf(d, page);
  const { chars, bare, words } = countChars(h.answer);
  const last = h.results.at(-1);
  const prevR = last?.rev ? h.results.at(-2) : undefined;
  const baseR = h.base != null ? h.results.find((r) => r.at === h.base) : undefined;
  const improving = !!baseR && h.answer !== baseR.answer;
  const delta = (a: number, b: number) => (a > b ? `+${fmt(a - b)}` : a < b ? `−${fmt(b - a)}` : '±0');

  const run = async <T,>(what: 'task' | 'grade' | 'model', f: (s: AbortSignal) => Promise<T>) => {
    setErr('');
    setBusy(what);
    abort.current = new AbortController();
    try {
      return await f(abort.current.signal);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const makeTask = async () => {
    const t = await run('task', (s) => makeAnswerTask(h.kind, topic, s));
    if (t) set({ ...t, max: pointsIn(t.task) ?? h.max }, true);
  };

  const grade = async () => {
    flush();
    const base = latest.current.base != null ? latest.current.results.find((r) => r.at === latest.current.base) : undefined;
    const sent = latest.current; // vastaus, joka arvioidaan: arvion aikana voi jatkaa kirjoittamista
    const g = await run('grade', (s) => gradeAnswer(sent, s, base));
    if (!g) return;
    if (here.current) flush();
    const { kivet: _k, ...r } = g;
    // tallennetaan suoraan sivulle, vaikka käyttäjä olisi jo siirtynyt muualle
    const cur = readH(getData().pages.find((p) => p.id === page.id)?.body ?? '') ?? latest.current;
    const next = { ...cur, results: [...cur.results, { ...r, at: Date.now(), answer: sent.answer, ...(base ? { rev: true } : {}) }], base: undefined };
    latest.current = next;
    setH(next);
    dirty.current = false;
    updatePage(page.id, { body: (shown.current = JSON.stringify(next)) });
    setFresh(g);
    setPick(g.kivet.map(() => true));
  };

  const keepKivet = () => {
    if (!fresh) return;
    const list = fresh.kivet.filter((_, i) => pick[i]).map((c) => ({ pageId: page.id, front: c.front, back: c.back, kind: 'kivi' as const }));
    const { n, undo } = addCardsUndo(list);
    toast(n ? `${n === 1 ? 'Kompastuskivi' : n + ' kompastuskiveä'} kertaukseen.` : list.length ? 'Kortit olivat jo olemassa.' : 'Ei lisätty.', n ? { label: 'Kumoa', run: undo } : undefined);
    setFresh({ ...fresh, kivet: [] });
  };

  const model = async () => {
    flush();
    const m = await run('model', (s) => makeModel(latest.current, s));
    if (m) set({ model: m }, true);
  };

  const improve = () => {
    if (!last) return;
    set({ base: last.at }, true);
    answerRef.current?.focus();
    answerRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const again = () => {
    set({ answer: '', started: undefined, base: undefined }, true);
    setFresh(null);
    toast('Edellinen vastaus on tallessa arvion kanssa.');
  };

  return (
    <div className="hj">
      <div className="row">
        <label className="small">
          Laji{' '}
          <select className="mini" value={h.kind} onChange={(e) => {
            const kind = e.target.value as HKind;
            set({ kind, max: pointsIn(h.task) ?? KINDS[kind].max }, true);
          }}>
            {(Object.keys(KINDS) as HKind[]).map((x) => <option key={x} value={x}>{KINDS[x].label}</option>)}
          </select>
        </label>
        <label className="small">
          Pisteet{' '}
          <input className="hj-max" type="number" min={1} max={99} value={h.max} onChange={(e) => set({ max: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })} />
        </label>
        <label className="small">
          Aikaa{' '}
          <select className="mini" value={h.timeLimit} onChange={(e) => set({ timeLimit: Number(e.target.value), started: undefined }, true)}>
            <option value={0}>ei ajastinta</option>
            {[...new Set([10, 15, 30, 45, 60, 90, 120, 180, k.time])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
      </div>

      {kivet.length > 0 && !h.answer.trim() && (
        <section className="card inset hj-kivet" aria-label="Muista nämä">
          <b>Muista nämä ennen kuin aloitat</b>
          <ul>
            {kivet.slice(0, 5).map((c) => (
              <li key={c.id}><b>{c.front}</b> <span className="muted">{c.back}</span></li>
            ))}
          </ul>
          {kivet.length > 5 && <span className="small muted">+ {kivet.length - 5} muuta kortteina kertauksessa</span>}
        </section>
      )}

      <h2 className="hj-h">Tehtävä</h2>
      {!h.task.trim() && ai && (
        <div className="row hj-make">
          <input type="text" aria-label="Aihe" placeholder="Aihe (vapaaehtoinen), esim. tekoäly ja koulu" value={topic} onChange={(e) => setTopic(e.target.value)} />
          <button className="btn" disabled={busy !== null} onClick={makeTask}>{busy === 'task' ? 'Tehdään…' : 'Tee tehtävä tekoälyllä'}</button>
        </div>
      )}
      <textarea
        aria-label="Tehtävänanto"
        rows={h.task ? Math.min(10, 2 + Math.ceil(h.task.length / 90)) : 3}
        placeholder="Liitä tehtävänanto tähän (esim. vanhasta YO-kokeesta) tai anna tekoälyn tehdä se."
        value={h.task}
        onChange={(e) => set({ task: e.target.value, max: pointsIn(e.target.value) ?? h.max })}
      />
      <details className="hj-mat" open={!!h.material}>
        <summary>Aineisto{h.material ? ` (${countChars(h.material).words} sanaa)` : ''}</summary>
        <textarea aria-label="Aineisto" rows={h.material ? 12 : 4} placeholder="Liitä aineisto tähän, jos tehtävässä on sellainen." value={h.material} onChange={(e) => set({ material: e.target.value })} />
      </details>

      <div className="spread hj-ah">
        <h2 className="hj-h">Vastaus</h2>
        {h.timeLimit > 0 &&
          (h.started ? (
            <span className={'hj-time' + (left <= 0 ? ' over' : left < 5 * 60_000 ? ' soon' : '')} role="timer">
              {left > 0 ? `${mmss(left)} jäljellä` : 'Aika loppui – voit silti viimeistellä.'}
            </span>
          ) : (
            <button className="btn go" onClick={() => set({ started: Date.now() }, true)}>Aloita {h.timeLimit} min</button>
          ))}
      </div>
      {baseR && (
        <div className="card inset hj-imp" aria-label="Korjattava versio">
          <b>Parannat vastausta, joka sai {fmt(baseR.points)}/{baseR.max} p</b>
          {baseR.fix.length > 0 && <ul>{baseR.fix.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          <span className="small muted">Muokkaa vastausta alla ja arvioi uudelleen. Alkuperäinen versio on tallessa.</span>
        </div>
      )}
      <textarea
        ref={answerRef}
        className="hj-answer"
        aria-label="Vastaus"
        rows={14}
        placeholder={k.lang ? 'Write your answer here.' : 'Kirjoita vastauksesi tähän.'}
        value={h.answer}
        onChange={(e) => set({ answer: e.target.value, ...(h.timeLimit && !h.started ? { started: Date.now() } : {}) })}
      />
      <div className="spread small muted">
        {k.len ? (
          <span className={bare > k.len[1] ? 'hj-over' : undefined}>
            {bare} merkkiä ilman välilyöntejä · sallittu {k.len[0]}–{k.len[1]}
            {bare > k.len[1] ? ` · liian pitkä, YO-kokeessa −${k.over} p` : ''}
          </span>
        ) : (
          <span>{chars} merkkiä · {words} sanaa</span>
        )}
        <span>Tallentuu automaattisesti</span>
      </div>

      {err && <p className="err">{err}</p>}
      <div className="row gap24">
        {ai ? (
          <button className="btn main" disabled={busy !== null || h.answer.trim().length < 40} onClick={grade}>
            {busy === 'grade' ? 'Arvioidaan…' : improving ? 'Arvioi korjattu versio' : 'Arvioi tekoälyllä'}
          </button>
        ) : (
          <span className="small muted">Lisää tekoälyavain <a href={href('asetukset')}>asetuksista</a>, niin saat pisteet ja palautteen.</span>
        )}
        {busy && <button className="btn ghost" onClick={() => abort.current?.abort()}>Keskeytä</button>}
        {last && h.answer.trim() && h.answer === last.answer && h.base == null && (
          <>
            <button className="btn" onClick={improve}>Paranna tätä vastausta</button>
            <button className="btn ghost" onClick={again}>Aloita alusta</button>
          </>
        )}
        {baseR && !improving && <button className="btn ghost" onClick={() => set({ base: undefined }, true)}>Peru korjaus</button>}
      </div>

      {last && (
        <section className="card hj-res" aria-label="Arvio">
          <div className="spread">
            <h2 className="hj-h">Arvio</h2>
            <span className="hj-pts">
              <b>{fmt(last.points)}</b> / {last.max} p
              {prevR && <span className={'hj-d' + (last.points > prevR.points ? ' up' : last.points < prevR.points ? ' down' : '')}> {delta(last.points, prevR.points)} edelliseen versioon</span>}
            </span>
          </div>
          {last.feedback && <p>{last.feedback}</p>}
          <table className="hj-crit">
            <tbody>
              {last.criteria.map((c) => (
                <tr key={c.name}>
                  <th scope="row">{c.name}</th>
                  <td className="nowrap">
                    {fmt(c.points)}/{c.max}
                    {(() => {
                      const o = prevR?.criteria.find((x) => x.name === c.name);
                      return o && o.points !== c.points ? <span className={'hj-d ' + (c.points > o.points ? 'up' : 'down')}> {delta(c.points, o.points)}</span> : null;
                    })()}
                  </td>
                  <td>{c.comment}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {k.lang && <p className="small muted">Osa-alueet on arvioitu samalla asteikolla kuin koko teksti. Pisteet eivät ole niiden summa, vaan viestinnällisyys painaa eniten, kuten YO-kokeessa.</p>}
          {last.good.length > 0 && (<><b>Onnistuit</b><ul>{last.good.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
          {last.fix.length > 0 && (<><b>Seuraavalla kerralla</b><ul>{last.fix.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
          {fresh && fresh.kivet.length > 0 && (
            <div className="card inset">
              <b>Kompastuskivet kertaukseen</b>
              <p className="small muted" style={{ marginTop: 4 }}>Ne näkyvät ennen seuraavaa harjoitusta ja kertauksessa kortteina.</p>
              {fresh.kivet.map((c, i) => (
                <label key={i} className="hj-kivi">
                  <input type="checkbox" checked={pick[i] ?? false} onChange={(e) => setPick(pick.map((v, j) => (j === i ? e.target.checked : v)))} />
                  <span><b>{c.front}</b><br /><span className="muted">{c.back}</span></span>
                </label>
              ))}
              <button className="btn go" onClick={keepKivet}>Lisää valitut kertaukseen</button>
            </div>
          )}
        </section>
      )}

      {last && ai && (
        <section className="card hj-model" aria-label="Mallivastaus">
          <div className="spread">
            <h2 className="hj-h">Mallivastaus</h2>
            <button className="btn ghost" disabled={busy !== null} onClick={model}>
              {busy === 'model' ? 'Kirjoitetaan…' : h.model ? 'Kirjoita uusi' : 'Näytä mallivastaus'}
            </button>
          </div>
          {!h.model && <p className="small muted">Tekoäly kirjoittaa samaan tehtävään täysiin pisteisiin tähtäävän vastauksen ja kertoo, mitä se tekee toisin kuin sinä.</p>}
          {h.model && (
            <>
              {h.model.notes.length > 0 && (<><b>Mitä mallivastaus tekee toisin</b><ul>{h.model.notes.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
              <details className="hj-mtext">
                <summary>Lue mallivastaus ({fmt(countChars(h.model.text).chars)} merkkiä)</summary>
                {h.model.text.split(/\n+/).filter((l) => l.trim()).map((l, i) => <p key={i}>{l}</p>)}
              </details>
              <span className="small muted">Mallivastaus on yksi hyvä tapa vastata, ei ainoa oikea.</span>
            </>
          )}
        </section>
      )}

      {h.results.length > 1 && (
        <section className="gap24" aria-label="Aiemmat yritykset">
          <h2 className="hj-h">Kehitys</h2>
          <ol className="hj-hist">
            {h.results.map((r) => (
              <li key={r.at}>
                <span className="date">{new Date(r.at).toLocaleDateString('fi-FI')}{r.rev ? ' · korjattu' : ''}</span>
                <span className="bar"><i style={{ width: `${(100 * r.points) / r.max}%` }} /></span>
                <b>{fmt(r.points)}/{r.max}</b>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
