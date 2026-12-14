import { useEffect, useMemo, useRef, useState } from 'react';
import { MathText } from '../components/MathText';
import { explainCard, hasKey } from '../lib/ai';
import { getData, liveCards, logReview, useData, type Card } from '../lib/db';
import { noteMd } from '../lib/note';
import { href } from '../lib/router';
import { fmtInterval, grade, GRADES, preview } from '../lib/srs';
import { plural, todayQueue } from '../lib/stats';

export function Review({ query }: { query: URLSearchParams }) {
  const d = useData()!;
  const modId = query.get('moduuli');
  const pageId = query.get('sivu');
  const cram = query.get('kaikki') === '1';
  const inMod = (c: Card) => getData().pages.find((p) => p.id === c.pageId)?.moduleId === modId;
  const scope = (c: Card) => (!modId || inMod(c)) && (!pageId || c.pageId === pageId);
  // the queue is fixed when the session starts; cards come back only when the user forgets them
  const build = () => {
    const data = getData();
    const list = cram ? liveCards(data).filter(scope).sort(() => Math.random() - 0.5) : todayQueue(data, scope);
    return list.map((c) => c.id);
  };
  const [queue, setQueue] = useState<string[]>(build);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [again, setAgain] = useState(0);
  const [why, setWhy] = useState<{ id: string; text: string; busy: boolean } | null>(null);
  const total = useRef(queue.length);
  const ctrl = useRef<AbortController | null>(null);
  const card = d.cards.find((c) => c.id === queue[0]);
  const times = useMemo(() => (card && !cram ? preview(card.srs) : null), [card, cram]);
  const mod = modId ? d.modules.find((m) => m.id === modId) : undefined;
  const what = mod ? `${mod.code} ${mod.name}` : pageId ? d.pages.find((p) => p.id === pageId)?.title : null;
  const back = pageId ? href(`sivu/${pageId}/kortit`) : modId ? href(`moduuli/${modId}`) : href('');

  const rate = (g: number) => {
    if (!card) return;
    ctrl.current?.abort();
    setWhy(null);
    let requeue = g === 1;
    if (!cram) {
      const next = grade(card.srs, g as 1 | 2 | 3 | 4);
      logReview(card.id, g, next);
      requeue = next.due < Date.now() + 20 * 60000;
    }
    setDone((n) => n + 1);
    if (g === 1) setAgain((n) => n + 1);
    setQueue((q) => {
      const rest = q.slice(1);
      if (!requeue) return rest;
      // put it back a few cards later, or at the end
      const at = Math.min(rest.length, 4);
      return [...rest.slice(0, at), card.id, ...rest.slice(at)];
    });
    setShown(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || e.metaKey || e.ctrlKey || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), setShown(true));
      else if (shown && e.key >= '1' && e.key <= '4') rate(Number(e.key));
      else if (shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), rate(3));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const explain = async () => {
    if (!card) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setWhy({ id: card.id, text: '', busy: true });
    const p = d.pages.find((x) => x.id === card.pageId);
    const src = p?.sourceId ? d.pages.find((x) => x.id === p.sourceId) : undefined;
    const text = [p && noteMd(p.body), src?.body].filter(Boolean).join('\n\n');
    const ctx = text ? snippet(text, card.front + ' ' + card.back) : '';
    try {
      const t = await explainCard(card.front, card.back, ctx, c.signal);
      setWhy({ id: card.id, text: t, busy: false });
    } catch (e) {
      if (!c.signal.aborted) setWhy({ id: card.id, text: (e as Error).message, busy: false });
    }
  };

  if (!card) {
    const nothing = total.current === 0;
    return (
      <div className="fc-wrap gap48">
        <div className="card dark">
          <div className="muted small">{what ?? 'Kertaus'}</div>
          <div className="big-num">{nothing ? '0' : done}</div>
          <div className="muted">
            {nothing
              ? liveCards(d).some(scope)
                ? 'Ei mitään kerrattavaa juuri nyt. Seuraavat kortit tulevat kertaukseen myöhemmin.'
                : 'Ei vielä kortteja. Tee kortteja sivun Kortit-välilehdellä.'
              : `${plural(done, 'kortti', 'korttia')} käyty${again ? `, ${again} unohtui ja kerrattiin uudelleen` : ''}. ${cram ? '' : 'Pöllö näyttää kortit taas, kun ne ovat unohtumassa.'}`}
          </div>
          <div className="row gap24">
            <a className="btn go" href={back}>
              Valmis
            </a>
            {!nothing && cram && (
              <button className="btn" onClick={() => (setQueue(build()), setDone(0), setAgain(0))}>
                Harjoittele uudelleen
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const left = queue.length;
  return (
    <div className="fc-wrap">
      <h1 className="sr">Kertaus{what ? ': ' + what : ''}</h1>
      <div className="spread" style={{ margin: '16px 0 8px' }}>
        <a className="crumb" style={{ margin: 0 }} href={back}>
          ← {what ?? 'Lopeta'}
        </a>
        <span className="small muted">
          {cram ? 'Harjoittelu, ei vaikuta aikatauluun · ' : ''}
          {left} jäljellä
        </span>
      </div>
      <div className="bar" style={{ marginBottom: 16 }}>
        <i style={{ width: `${Math.min(100, (done / Math.max(1, done + left)) * 100)}%` }} />
      </div>
      <div className="card fc" onClick={() => !shown && setShown(true)} style={{ cursor: shown ? 'default' : 'pointer' }}>
        {card.srs.state === 0 && !cram && <span className="pill hot" style={{ marginBottom: 20 }}>Uusi</span>}
        <MathText className="q" text={card.front} />
        {shown ? (
          <>
            <MathText className="a" text={card.back} />
            {(() => {
              const p = d.pages.find((x) => x.id === card.pageId && !x.deleted);
              return p && p.type === 'muistiinpano' ? (
                <a className="small src-link" href={href(`sivu/${p.id}${card.quote ? `?kohta=${card.id}` : ''}`)}>
                  {card.quote ? 'Kohta muistiinpanossa' : 'Muistiinpano'}: {p.title || 'Nimetön'} →
                </a>
              ) : null;
            })()}
          </>
        ) : (
          <div className="small muted" style={{ marginTop: 32 }}>
            Mieti vastaus ja napauta <span className="kbd">välilyönti</span>
          </div>
        )}
        {shown && why?.id === card.id && (
          <div className="card inset explain small">{why.busy ? <div className="progress"><div className="spin" /> Selitetään…</div> : why.text}</div>
        )}
      </div>
      {shown ? (
        <>
          <div className="grades">
            {GRADES.map(({ g, label, key }) => (
              <button key={g} className={`btn ${g === 1 ? 'again' : g === 4 ? 'easy' : ''} ${g === 3 ? 'main' : ''}`} onClick={() => rate(g)}>
                {label}
                <small>{times ? fmtInterval(times[g] - Date.now()) : g === 1 ? 'uudelleen pian' : 'pois tästä'} · {key}</small>
              </button>
            ))}
          </div>
          {hasKey() && why?.id !== card.id && (
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button className="btn ghost" onClick={() => void explain()}>
                En ymmärrä, selitä
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="grades" style={{ gridTemplateColumns: '1fr' }}>
          <button className="btn main big" onClick={() => setShown(true)}>
            Näytä vastaus
          </button>
        </div>
      )}
    </div>
  );
}

/** The paragraph of the source that shares the most words with the card. */
function snippet(text: string, about: string): string {
  const words = new Set(about.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
  let best = '';
  let score = -1;
  for (const p of text.split(/\n\s*\n/)) {
    const s = (p.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => words.has(w)).length;
    if (s > score) (score = s), (best = p);
  }
  return best;
}
