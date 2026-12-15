import { useEffect, useMemo, useRef, useState } from 'react';
import { CardImg } from '../components/CardImg';
import { MathText } from '../components/MathText';
import { explainCard, hasKey, sameTaskNewNumbers, type TaskVariant } from '../lib/ai';
import { getData, liveCards, logReview, updatePage, useData, type Card } from '../lib/db';
import { tex } from '../lib/math';
import { noteMd } from '../lib/note';
import { appendTask, blocksToTask, readDoc, taskAround } from '../lib/vihko';
import { href } from '../lib/router';
import { itemKey, parseKey, sidesOf, srsOf } from '../lib/exam';
import { fmtInterval, grade, GRADES, preview } from '../lib/srs';
import { plural, todayQueue } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { nextYo, yoQueue } from '../lib/yo';

export function Review({ query }: { query: URLSearchParams }) {
  const d = useData()!;
  const modId = query.get('moduuli');
  const pageId = query.get('sivu');
  const cram = query.get('kaikki') === '1';
  const subId = query.get('aine');
  const yoMode = query.get('yo') === '1';
  const modOfCard = (c: Card) => getData().pages.find((p) => p.id === c.pageId)?.moduleId;
  const inSub = (c: Card) => getData().modules.find((m) => m.id === modOfCard(c))?.subjectId === subId;
  const scope = (c: Card) => (!modId || modOfCard(c) === modId) && (!pageId || c.pageId === pageId) && (!subId || inSub(c));
  // YO-kertaus: kortit, jotka olisivat YO-aamuna alle 90 %:ssa (ks. yo.ts)
  const yoDate = () => {
    const data = getData();
    const sid = subId ?? data.modules.find((m) => m.id === modId)?.subjectId;
    const s = data.subjects.find((x) => x.id === sid);
    return s && nextYo(s);
  };
  // the queue is fixed when the session starts; cards come back only when the user forgets them
  const build = () => {
    const data = getData();
    const yd = yoMode && !cram ? yoDate() : undefined;
    if (yd) return yoQueue(data, yd, scope);
    if (!cram) return todayQueue(data, scope).map((x) => x.key);
    return liveCards(data).filter(scope).flatMap((c) => sidesOf(c).map((rev) => itemKey(c, rev))).sort(() => Math.random() - 0.5);
  };
  const [queue, setQueue] = useState<string[]>(build);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [again, setAgain] = useState(0);
  const [why, setWhy] = useState<{ id: string; text: string; busy: boolean } | null>(null);
  const [alt, setAlt] = useState<{ id: string; v?: TaskVariant; err?: string; open?: boolean; added?: boolean } | null>(null);
  const total = useRef(queue.length);
  const ctrl = useRef<AbortController | null>(null);
  const altCtrl = useRef<AbortController | null>(null);
  const cur = queue[0] ? parseKey(queue[0]) : null;
  const card = cur ? d.cards.find((c) => c.id === cur.id) : undefined;
  const rev = !!cur?.rev && !!card?.rev;
  const srs = card && srsOf(card, rev);
  const times = useMemo(() => (srs && !cram ? preview(srs) : null), [srs, cram]);
  const front = card ? (rev ? card.back : card.front) : '';
  const answer = card ? (rev ? card.front : card.back) : '';
  const mod = modId ? d.modules.find((m) => m.id === modId) : undefined;
  const sub = subId ? d.subjects.find((s) => s.id === subId) : undefined;
  const what = mod ? `${mod.code} ${mod.name}` : pageId ? d.pages.find((p) => p.id === pageId)?.title : sub ? sub.name : null;
  const back = yoMode ? href('yo') : pageId ? href(`sivu/${pageId}/kortit`) : modId ? href(`moduuli/${modId}`) : subId ? href(`oppiaine/${subId}`) : href('');

  const rate = (g: number) => {
    if (!card || !srs) return;
    const key = queue[0];
    ctrl.current?.abort();
    altCtrl.current?.abort();
    setWhy(null);
    setAlt(null);
    let requeue = g === 1;
    if (!cram) {
      const next = grade(srs, g as 1 | 2 | 3 | 4);
      logReview(key, g, next);
      requeue = next.due < Date.now() + 20 * 60000;
    }
    setDone((n) => n + 1);
    if (g === 1) setAgain((n) => n + 1);
    setQueue((q) => {
      const rest = q.slice(1);
      if (!requeue) return rest;
      // put it back a few cards later, or at the end
      const at = Math.min(rest.length, 4);
      return [...rest.slice(0, at), key, ...rest.slice(at)];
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

  const newNumbers = async () => {
    if (!card?.taskId) return;
    altCtrl.current?.abort();
    const c = new AbortController();
    altCtrl.current = c;
    const p = d.pages.find((x) => x.id === card.pageId);
    const bs = p && taskAround(readDoc(p.body)?.blocks ?? [], card.taskId);
    const t = bs && bs.length ? blocksToTask(bs) : undefined;
    setAlt({ id: card.id });
    try {
      const v = await sameTaskNewNumbers(t ?? { q: card.front, steps: card.back.split('\n'), ans: '' }, c.signal);
      setAlt({ id: card.id, v });
    } catch (e) {
      if (!c.signal.aborted) setAlt({ id: card.id, err: (e as Error).message });
    }
  };
  const keepAlt = () => {
    const p = card && d.pages.find((x) => x.id === card.pageId);
    if (!p || !alt?.v) return;
    updatePage(p.id, { body: appendTask(p.body, alt.v) });
    setAlt({ ...alt, added: true });
  };

  if (!card) {
    const nothing = total.current === 0;
    return (
      <div className="fc-wrap gap48">
        <div className="card dark">
          <div className="muted small">{yoMode ? 'YO-kertaus · ' : ''}{what ?? 'Kertaus'}</div>
          <div className="big-num">{nothing ? '0' : done}</div>
          <div className="muted">
            {nothing
              ? liveCards(d).some(scope)
                ? yoMode
                  ? 'Kaikki kortit ovat nyt hyvässä muistissa. Hyvä!'
                  : 'Ei mitään kerrattavaa juuri nyt. Seuraavat kortit tulevat kertaukseen myöhemmin.'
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
        {srs?.state === 0 && !cram && <span className="pill hot" style={{ marginBottom: 20 }}>Uusi</span>}
        {card.kind === 'sana' && <span className="pill" style={{ marginBottom: 20 }}>{rev ? 'Käännä takaisin' : 'Sana'}</span>}
        {card.kind === 'kivi' && <span className="pill" style={{ marginBottom: 20 }}>Kompastuskivi</span>}
        {card.kind === 'aukko' && <span className="pill" style={{ marginBottom: 20 }}>Täydennä</span>}
        {card.img && (!rev || shown) && <CardImg id={card.img} />}
        <MathText className="q" text={front} />
        {shown ? (
          <>
            <MathText className="a" text={answer} />
            {card.kind === 'aukko' && front.includes('___') && <div className="small muted" style={{ marginTop: 8 }}>{front.replace('___', answer.split('\n')[0])}</div>}
            {card.example && <div className="small muted" style={{ fontStyle: 'italic', marginTop: 8 }}>{card.example}</div>}
            {(() => {
              const p = d.pages.find((x) => x.id === card.pageId && !x.deleted);
              if (p?.type === 'laskuvihko')
                return (
                  <a className="small src-link" href={href(`sivu/${p.id}`)}>
                    Laskuvihko: {pageTitle(p)} →
                  </a>
                );
              return p && p.type === 'muistiinpano' ? (
                <a className="small src-link" href={href(`sivu/${p.id}${card.quote ? `?kohta=${card.id}` : ''}`)}>
                  {card.quote ? 'Kohta muistiinpanossa' : 'Muistiinpano'}: {pageTitle(p)} →
                </a>
              ) : null;
            })()}
          </>
        ) : (
          <div className="small muted" style={{ marginTop: 32 }}>
            Mieti vastaus ja napauta <span className="kbd">välilyönti</span>
          </div>
        )}
        {shown && alt?.id === card.id && (
          <div className="card inset alt" onClick={(e) => e.stopPropagation()}>
            {alt.err ? (
              <div className="spread">
                <span className="small">{alt.err}</span>
                <button className="btn ghost" onClick={() => void newNumbers()}>Yritä uudelleen</button>
              </div>
            ) : !alt.v ? (
              <div className="progress small"><div className="spin" /> Tehdään samaa tehtävää uusilla luvuilla…</div>
            ) : (
              <>
                <div className="eyebrow">Sama tehtävä uusilla luvuilla</div>
                <MathText className="alt-q" text={alt.v.q} />
                {alt.open ? (
                  <>
                    {alt.v.steps.map((s, i) => (
                      <div key={i} className="math-block" dangerouslySetInnerHTML={{ __html: tex(s, true) }} />
                    ))}
                    {alt.v.ans && <MathText text={`Vastaus: ${alt.v.ans}`} />}
                  </>
                ) : null}
                <div className="row">
                  {!alt.open && <button className="btn" onClick={() => setAlt({ ...alt, open: true })}>Näytä ratkaisu</button>}
                  {alt.added ? <span className="small muted">Lisätty laskuvihkoon.</span> : <button className="btn ghost" onClick={keepAlt}>Lisää laskuvihkoon</button>}
                  <button className="btn ghost" onClick={() => void newNumbers()}>Uudet luvut</button>
                </div>
              </>
            )}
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
          {hasKey() && (why?.id !== card.id || (card.taskId && alt?.id !== card.id)) && (
            <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
              {card.taskId && alt?.id !== card.id && (
                <button className="btn ghost" onClick={() => void newNumbers()}>
                  Sama tehtävä uusilla luvuilla
                </button>
              )}
              {why?.id !== card.id && (
                <button className="btn ghost" onClick={() => void explain()}>
                  En ymmärrä, selitä
                </button>
              )}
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
