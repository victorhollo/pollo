// Yhdistä-peli: kysymykset ja vastaukset pareiksi ajan kanssa. Ei vaikuta kertaukseen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { MathText } from '../components/MathText';
import { cardsOfModule, useData, type Card } from '../lib/db';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { fmtTime, pickRound, PAIRS, playable, shuffle } from '../lib/yhdista';

type Side = 'q' | 'a';
const bestKey = (scope: string) => 'pollo.yhdista.' + scope;
const readBest = (scope: string) => {
  try {
    return Number(localStorage.getItem(bestKey(scope))) || null;
  } catch {
    return null;
  }
};

export function Yhdista({ moduleId, subjectId }: { moduleId?: string; subjectId?: string }) {
  const d = useData()!;
  const m = moduleId ? d.modules.find((x) => x.id === moduleId) : undefined;
  const s = d.subjects.find((x) => x.id === (subjectId ?? m?.subjectId));
  const scope = moduleId ? 'm.' + moduleId : 's.' + subjectId;
  const back = href(m ? `moduuli/${m.id}` : s ? `oppiaine/${s.id}` : '');
  const what = m ? `${m.code} ${m.name}` : s?.name ?? '';
  // kortit luetaan kerran: pelin aikana tehdyt muutokset eivät sotke kierrosta
  const cards = useMemo<Card[]>(
    () => (moduleId ? cardsOfModule(d, moduleId) : d.modules.filter((x) => x.subjectId === subjectId).flatMap((x) => cardsOfModule(d, x.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moduleId, subjectId],
  );
  const usable = cards.filter(playable).length;

  const used = useRef(new Set<string>());
  const newRound = () => {
    const r = pickRound(cards, used.current);
    used.current = r.used;
    return { cards: r.round, qs: shuffle(r.round.map((c) => c.id)), as: shuffle(r.round.map((c) => c.id)) };
  };
  const [round, setRound] = useState(newRound);
  const [sel, setSel] = useState<{ side: Side; id: string } | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<{ q: string; a: string } | null>(null);
  const [misses, setMisses] = useState(0);
  const [start, setStart] = useState<number | null>(null);
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [say, setSay] = useState('');
  const [best, setBest] = useState(() => readBest(scope));
  const [record, setRecord] = useState<'' | 'new' | 'first'>('');

  useEffect(() => {
    if (start === null || end !== null) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [start, end]);

  const byId = (id: string) => round.cards.find((c) => c.id === id)!;
  const total = round.cards.length;

  const pick = (side: Side, id: string) => {
    if (matched.has(id) || end !== null) return;
    const t = Date.now();
    if (start === null) (setStart(t), setNow(t));
    setWrong(null);
    if (!sel || sel.side === side) return setSel(sel?.side === side && sel.id === id ? null : { side, id });
    setSel(null);
    const q = side === 'q' ? id : sel.id;
    const a = side === 'a' ? id : sel.id;
    if (q === a) {
      const next = new Set(matched).add(q);
      setMatched(next);
      setSay(`Pari löytyi: ${byId(q).front}. ${next.size} / ${total}.`);
      if (next.size === total) {
        const ms = t - (start ?? t);
        setEnd(t);
        setSay(`Kaikki parit löytyivät ajassa ${fmtTime(ms)}.`);
        // ennätys vain täydestä kierroksesta, jotta ajat ovat vertailukelpoisia
        if (total === PAIRS && (best === null || ms < best)) {
          setRecord(best === null ? 'first' : 'new');
          setBest(ms);
          try {
            localStorage.setItem(bestKey(scope), String(ms));
          } catch {
            /* ennätys vain tämän kerran */
          }
        }
      }
    } else {
      setMisses((n) => n + 1);
      setWrong({ q, a });
      setSay('Ei pari. Yritä uudelleen.');
    }
  };

  const again = () => {
    setRound(newRound());
    setSel(null);
    setMatched(new Set());
    setWrong(null);
    setMisses(0);
    setStart(null);
    setEnd(null);
    setRecord('');
    setSay('');
  };

  if (!m && !s) return <div className="narrow"><p>Moduulia ei löytynyt.</p></div>;

  const crumb = (
    <div className="crumb">
      <a href={back}>{what}</a>
    </div>
  );
  if (usable < 3)
    return (
      <div className="narrow yh">
        {crumb}
        <h1 className="h1">Yhdistä</h1>
        <section className="card stack">
          <p style={{ margin: 0 }}>
            Peliin tarvitaan vähintään kolme lyhyttä korttia. {usable ? `Nyt sopivia on ${usable}.` : ''} Kuvakortit ja yli {90} merkin kortit eivät ole mukana.
          </p>
          <a className="btn" href={back}>Takaisin</a>
        </section>
      </div>
    );

  const elapsed = start === null ? 0 : Math.max(0, (end ?? now) - start);
  const tile = (side: Side, id: string) => {
    const c = byId(id);
    const done = matched.has(id);
    const on = sel?.side === side && sel.id === id;
    const bad = wrong && wrong[side] === id;
    const text = side === 'q' ? c.front : c.back;
    // pelkkä kaava saa nimen kaavatekstistä (sekatekstissä sanat riittävät nimeksi)
    const label = text.includes('$') && !text.replace(/\$[^$]*\$/g, '').trim() ? text.replace(/\$/g, '') + (done ? ' (löytyi)' : '') : undefined;
    return (
      <li key={id}>
        <button
          className={'yh-tile' + (done ? ' done' : '') + (on ? ' on' : '') + (bad ? ' bad' : '')}
          aria-pressed={on}
          aria-label={label}
          disabled={done}
          onClick={() => pick(side, id)}
        >
          <MathText text={text} />
          {done && <span className="sr"> (löytyi)</span>}
        </button>
      </li>
    );
  };

  return (
    <div className="narrow yh">
      {crumb}
      <div className="spread yh-top">
        <h1 className="h1">Yhdistä</h1>
        {end === null && (
        <div className="yh-stats small" aria-hidden="true">
          <span><span className="num">{fmtTime(elapsed)}</span></span>
          <span>{matched.size} / {total}</span>
          <span>{plural(misses, 'virhe', 'virhettä')}</span>
        </div>
        )}
      </div>
      {end === null && <p className="muted small yh-help">Valitse kysymys ja sen vastaus. Aika lähtee ensimmäisestä valinnasta. Peli ei vaikuta kertaukseen.</p>}
      <p className="sr" aria-live="polite">{say}</p>
      {end !== null ? (
        <section className="card dark yh-end">
          <div className="muted small">{what}</div>
          <div className="big-num">{fmtTime(end - start!)}</div>
          <p className="muted" style={{ margin: 0 }}>
            {total} paria, {plural(misses, 'virhe', 'virhettä')}.{' '}
            {record === 'new' ? 'Uusi ennätys!' : record === 'first' ? 'Ennätys talteen, yritä parantaa.' : best !== null && total === PAIRS ? `Paras aika ${fmtTime(best)}.` : ''}
          </p>
          <div className="row gap24">
            <button className="btn go" autoFocus onClick={again}>
              Uusi kierros
            </button>
            <a className="btn" href={href(moduleId ? `kertaa?moduuli=${moduleId}` : `kertaa?aine=${subjectId}`)}>
              Kertaa kortit
            </a>
            <a className="btn ghost" href={back}>
              Valmis
            </a>
          </div>
        </section>
      ) : (
        <div className="yh-board">
          <ul className="yh-col" aria-label="Kysymykset">
            {round.qs.map((id) => tile('q', id))}
          </ul>
          <ul className="yh-col" aria-label="Vastaukset">
            {round.as.map((id) => tile('a', id))}
          </ul>
        </div>
      )}
    </div>
  );
}
