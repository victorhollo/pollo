import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../App';
import { CardEdit } from '../components/CardEdit';
import { CardImg } from '../components/CardImg';
import { OccImg } from '../components/Occlusion';
import { MathText } from '../components/MathText';
import { explainCard, hasKey, sameTaskNewNumbers, type TaskVariant } from '../lib/ai';
import { deleteCard, getData, liveCards, logReview, moduleOfPage, restoreCard, setPaused, subjectOf, undoReview, updatePage, useData, type Card } from '../lib/db';
import { langOf, speak } from '../lib/speak';
import { checkTyped, shortAnswer } from '../lib/typed';
import { tex } from '../lib/math';
import { noteMd } from '../lib/note';
import { appendTask, blocksToTask, readDoc, taskAround } from '../lib/vihko';
import { href } from '../lib/router';
import { itemKey, parseKey, sidesOf, srsOf } from '../lib/exam';
import { fmtInterval, grade, GRADES, preview } from '../lib/srs';
import { moreNew, plural, todayQueue } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { nextYo, yoQueue } from '../lib/yo';

/** Kortti, joka on unohtunut näin monta kertaa, kannattaa muotoilla uudelleen. */
export const LEECH = 4;

const TYPE_KEY = 'pollo.kirjoita';

type Step = { queue: string[]; done: number; again: number; shown: boolean; undo: () => void };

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
  const [editing, setEditing] = useState(false);
  const [typing, setTyping] = useState(() => {
    try {
      return localStorage.getItem(TYPE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [input, setInput] = useState('');
  const [typed, setTyped] = useState<{ given: string; res: 'ok' | 'near' | 'no' } | null>(null);
  // peruttavat vaiheet: arviot, tauot ja poistot tämän kertauksen aikana
  const steps = useRef<Step[]>([]);
  const [, bump] = useState(0);
  const total = useRef(queue.length);
  const ctrl = useRef<AbortController | null>(null);
  const altCtrl = useRef<AbortController | null>(null);
  const cur = queue[0] ? parseKey(queue[0]) : null;
  const card = cur ? d.cards.find((c) => c.id === cur.id) : undefined;
  const rev = !!cur?.rev && !!card?.rev;
  const srs = card && srsOf(card, rev);
  const times = useMemo(() => (srs && !cram ? preview(srs) : null), [srs, cram]);
  const front = card ? (rev ? card.back : card.occ ? `${card.occ.t ? card.occ.t + ': m' : 'M'}ikä on kysymysmerkin kohta?` : card.front) : '';
  const answer = card ? (rev ? card.front : card.back) : '';
  const mod = modId ? d.modules.find((m) => m.id === modId) : undefined;
  const sub = subId ? d.subjects.find((s) => s.id === subId) : undefined;
  const what = mod ? `${mod.code} ${mod.name}` : pageId ? d.pages.find((p) => p.id === pageId)?.title : sub ? sub.name : null;
  const back = yoMode ? href('yo') : pageId ? href(`sivu/${pageId}/kortit`) : modId ? href(`moduuli/${modId}`) : subId ? href(`oppiaine/${subId}`) : href('');
  const lang = card ? langOf(subjectOf(d, moduleOfPage(d, card.pageId))?.code) : '';
  // ääneen luettava vieraskielinen teksti: sana tai täydennetty lause
  const filled = card?.kind === 'aukko' && front.includes('___') ? front.replace('___', answer.split('\n')[0]) : '';
  const sayQ = lang && card?.kind === 'sana' && !rev ? card.front : '';
  const sayA = lang && shown ? (card?.kind === 'sana' && rev ? card.front : filled) : '';
  const expected = card?.kind === 'aukko' ? answer.split('\n')[0] : answer;
  const typeable = !!card && !card.taskId && shortAnswer(expected);
  const anyTypeable = useMemo(
    () =>
      queue.some((k) => {
        const { id, rev: r } = parseKey(k);
        const c = d.cards.find((x) => x.id === id);
        const a = c ? (r && c.rev ? c.front : c.back) : '';
        return !!c && !c.taskId && shortAnswer(c.kind === 'aukko' ? a.split('\n')[0] : a);
      }),
    [queue, d.cards],
  );
  const suggest = typed ? (typed.res === 'ok' ? 3 : typed.res === 'near' ? 2 : 1) : 3;

  const say = (t: string) => {
    if (t && !speak(t, lang)) toast('Tällä laitteella ei ole tämän kielen puheääntä.');
  };

  // poistettu tai tauolle laitettu kortti putoaa jonosta (myös toiselta laitteelta synkassa)
  useEffect(() => {
    const ok = (k: string) => {
      const c = d.cards.find((x) => x.id === parseKey(k).id);
      return !!c && !c.paused;
    };
    if (queue.some((k) => !ok(k))) setQueue((q) => q.filter(ok));
  }, [d.cards, queue]);

  const clear = () => {
    ctrl.current?.abort();
    altCtrl.current?.abort();
    setWhy(null);
    setAlt(null);
    setEditing(false);
    setTyped(null);
    setInput('');
  };
  const push = (undo: () => void) => {
    const s = { queue, done, again, shown, undo };
    steps.current.push(s);
    bump((x) => x + 1);
    // ilmoituksen Kumoa = Peru, jos mitään ei ole tehty välissä
    return { label: 'Kumoa', run: () => steps.current.at(-1) === s && peru() };
  };
  const peru = () => {
    const s = steps.current.pop();
    if (!s) return;
    clear();
    s.undo();
    setQueue(s.queue);
    setDone(s.done);
    setAgain(s.again);
    setShown(s.shown);
    bump((x) => x + 1);
  };
  const pause = () => {
    if (!card) return;
    const id = card.id;
    const undo = push(() => setPaused(id, false));
    setPaused(id, true);
    clear();
    setShown(false);
    toast('Kortti on tauolla. Sen saa takaisin myös sivun korttilistasta.', undo);
  };
  const remove = () => {
    if (!card) return;
    const c = card;
    const undo = push(() => restoreCard(c));
    deleteCard(c.id);
    clear();
    setShown(false);
    toast('Kortti poistettu.', undo);
  };
  const submitTyped = () => {
    if (input.trim()) setTyped({ given: input.trim(), res: checkTyped(input, expected) });
    setShown(true);
  };
  const toggleTyping = (on: boolean) => {
    setTyping(on);
    try {
      localStorage.setItem(TYPE_KEY, on ? '1' : '0');
    } catch {
      /* ei tallennusta: asetus kestää tämän kertauksen */
    }
  };

  const rate = (g: number) => {
    if (!card || !srs) return;
    const key = queue[0];
    clear();
    let requeue = g === 1;
    if (!cram) {
      const before = srs;
      const next = grade(srs, g as 1 | 2 | 3 | 4);
      const at = logReview(key, g, next);
      push(() => undoReview(key, before, at));
      requeue = next.due < Date.now() + 20 * 60000;
    } else push(() => {});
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

  // Pyyhkäisy puhelimella, kun vastaus näkyy: oikealle Osasin, vasemmalle Uudelleen.
  const fcRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null);
  const SWIPE = 90;
  const setDrag = (dx: number, anim = false) => {
    const el = fcRef.current;
    if (!el) return;
    el.style.transition = anim ? 'transform .18s ease-out' : '';
    el.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 40}deg)` : '';
    el.dataset.swipe = dx > SWIPE / 2 ? 'ok' : dx < -SWIPE / 2 ? 'no' : '';
  };
  const swipeHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch' || !shown || (e.target as HTMLElement).closest('a,button,input,textarea,select,.alt,.leech')) return;
      swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = swipe.current;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.on) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return void (swipe.current = null); // vieritys
        if (Math.abs(dx) < 12) return;
        s.on = true;
        fcRef.current?.setPointerCapture(e.pointerId);
      }
      setDrag(dx);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = swipe.current;
      swipe.current = null;
      if (!s?.on) return;
      const dx = e.clientX - s.x;
      if (Math.abs(dx) < SWIPE) return setDrag(0, true);
      const g = dx > 0 ? 3 : 1;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return (setDrag(0), rate(g));
      setDrag(dx > 0 ? innerWidth : -innerWidth, true);
      setTimeout(() => (setDrag(0), rate(g)), 180);
    },
    onPointerCancel: () => ((swipe.current = null), setDrag(0, true)),
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.altKey || t.closest('input,textarea,select,[contenteditable],[role=dialog]')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') return void (steps.current.length && (e.preventDefault(), peru()));
      if (e.metaKey || e.ctrlKey) return;
      if (k === 'z' && steps.current.length) return void (e.preventDefault(), peru());
      if (!card || editing) return;
      // napin painallus Enterillä tai välilyönnillä hoituu napin omana painalluksena (ei kahta arviota)
      const onBtn = !!t.closest('button,a');
      if (k === 'e') (e.preventDefault(), setEditing(true));
      else if (k === 'k' && (sayQ || sayA)) (e.preventDefault(), say(sayA || sayQ));
      else if (onBtn && (e.key === ' ' || e.key === 'Enter')) return;
      else if (!shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), setShown(true));
      else if (shown && e.key >= '1' && e.key <= '4') rate(Number(e.key));
      else if (shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), rate(suggest));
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
    const fresh = moreNew(d, scope);
    return (
      <div className="fc-wrap gap48">
        <h1 className="sr">Kertaus{what ? ': ' + what : ''}</h1>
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
            {!yoMode && !pageId && d.cards.length > 0 && (
              <a className="btn ghost" href={href(modId ? `kortit?moduuli=${modId}` : subId ? `kortit?aine=${subId}` : 'kortit')}>
                Katso kortit
              </a>
            )}
            {steps.current.length > 0 && (
              <button className="btn" onClick={peru} title="Z">
                ↶ Peru edellinen
              </button>
            )}
            {!nothing && cram && (
              <button className="btn" onClick={() => (setQueue(build()), setDone(0), setAgain(0))}>
                Harjoittele uudelleen
              </button>
            )}
            {!cram && !yoMode && fresh.length > 0 && (
              <button className="btn" onClick={() => ((total.current += fresh.length), setQueue(fresh))}>
                Ota {fresh.length} uutta lisää
              </button>
            )}
            {!nothing && !cram && (
              <a className="btn ghost" href={href('tilastot')}>
                Tilastot
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  const left = queue.length;
  const sayBtn = (text: string) =>
    text ? (
      <button className="say" title="Kuuntele (K)" aria-label={`Kuuntele: ${text}`} onClick={(e) => (e.stopPropagation(), say(text))}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3.5v-11L6 8H3z" fill="currentColor" /><path d="M13 7.2a4 4 0 0 1 0 5.6M15.2 5a7 7 0 0 1 0 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
    ) : null;
  const leech = !!srs && srs.lapses >= LEECH;
  return (
    <div className="fc-wrap">
      <h1 className="sr">Kertaus{what ? ': ' + what : ''}</h1>
      <div className="spread" style={{ margin: '16px 0 8px' }}>
        <a className="crumb" style={{ margin: 0 }} href={back}>
          ← {what ?? 'Lopeta'}
        </a>
        <span className="row small muted" style={{ gap: 12 }}>
          {steps.current.length > 0 && (
            <button className="btn ghost peru" onClick={peru} title="Peru edellinen (Z)">
              ↶ Peru
            </button>
          )}
          <span>
            {cram ? 'Harjoittelu, ei vaikuta aikatauluun · ' : ''}
            {left} jäljellä
          </span>
        </span>
      </div>
      <div className="bar" style={{ marginBottom: 16 }}>
        <i style={{ width: `${Math.min(100, (done / Math.max(1, done + left)) * 100)}%` }} />
      </div>
      {editing ? (
        <div className="cards-tbl rv-edit">
          <h2 className="h2" style={{ margin: '0 0 4px' }}>Muokkaa korttia</h2>
          <CardEdit key={card.id} card={card} onDone={() => setEditing(false)} onPause={pause} onDelete={remove} />
        </div>
      ) : (
      <div
        ref={fcRef}
        className={'card fc' + (shown ? ' swipeable' : '')}
        onClick={() => !shown && !(typing && typeable) && setShown(true)}
        style={{ cursor: shown || (typing && typeable) ? 'default' : 'pointer' }}
        {...swipeHandlers}
      >
        {shown && (
          <span className="fc-swipe" aria-hidden="true">
            <b className="sw-ok">Osasin</b>
            <b className="sw-no">Uudelleen</b>
          </span>
        )}
        {srs?.state === 0 && !cram && <span className="pill hot" style={{ marginBottom: 20 }}>Uusi</span>}
        {card.kind === 'sana' && <span className="pill" style={{ marginBottom: 20 }}>{rev ? 'Käännä takaisin' : 'Sana'}</span>}
        {card.kind === 'kivi' && <span className="pill" style={{ marginBottom: 20 }}>Kompastuskivi</span>}
        {card.kind === 'aukko' && <span className="pill" style={{ marginBottom: 20 }}>Täydennä</span>}
        {card.occ ? <OccImg card={card} reveal={shown} /> : card.img && (!rev || shown) && <CardImg id={card.img} />}
        <div className="q-row">
          <MathText className="q" text={front} />
          {sayBtn(sayQ)}
        </div>
        {shown ? (
          <>
            {typed && (
              <div className={`typed ${typed.res}`}>
                {typed.res === 'ok' ? '✓ Oikein' : typed.res === 'near' ? `≈ Melkein. Kirjoitit: ${typed.given}` : `✗ Kirjoitit: ${typed.given}`}
              </div>
            )}
            <div className="a-row">
              <MathText className="a" text={answer} />
              {card.kind === 'sana' && rev && sayBtn(sayA)}
            </div>
            {filled && (
              <div className="small muted row" style={{ marginTop: 8, gap: 8, justifyContent: 'center' }}>
                <span>{filled}</span>
                {sayBtn(sayA)}
              </div>
            )}
            {card.example && (
              <div className="small muted row" style={{ fontStyle: 'italic', marginTop: 8, gap: 8, justifyContent: 'center' }}>
                <span>{card.example}</span>
                {lang && sayBtn(card.example)}
              </div>
            )}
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
            {leech && (
              <div className="card inset leech small" onClick={(e) => e.stopPropagation()}>
                <b>Tämä kortti on unohtunut {srs!.lapses} kertaa.</b> Kortti jää paremmin mieleen, kun sen muotoilee toisin: lyhyempi kysymys, oma esimerkki tai kaksi pienempää korttia.
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="btn" onClick={() => setEditing(true)}>Muokkaa korttia</button>
                  <button className="btn ghost" onClick={pause}>Laita tauolle</button>
                </div>
              </div>
            )}
          </>
        ) : typing && typeable ? (
          <form key={queue[0] + ':' + done} className="type-ans" onSubmit={(e) => (e.preventDefault(), submitTyped())} onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              type="text"
              aria-label="Vastauksesi"
              placeholder="Kirjoita vastaus ja paina Enter"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              lang={card.kind === 'sana' && rev && lang ? lang : undefined}
            />
            <button className="btn main" type="submit">
              Tarkista
            </button>
          </form>
        ) : (
          <div className="small muted" style={{ marginTop: 32 }}>
            Mieti vastaus ja <span className="kb-only">paina <span className="kbd">välilyönti</span></span><span className="touch-only">napauta korttia</span>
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
      )}
      {editing ? null : shown ? (
        <>
          <div className="grades">
            {GRADES.map(({ g, label, key }) => (
              <button key={g} className={`btn ${g === 1 ? 'again' : g === 4 ? 'easy' : ''} ${g === suggest ? 'main' : ''}`} onClick={() => rate(g)}>
                {label}
                <small>{times ? fmtInterval(times[g] - Date.now()) : g === 1 ? 'uudelleen pian' : 'pois tästä'}<span className="kb-only"> · {key}</span></small>
              </button>
            ))}
          </div>
          <p className="swipe-hint small muted">Pyyhkäise korttia: oikealle Osasin, vasemmalle Uudelleen.</p>
          <div className="row rv-more">
            <button className="btn ghost" onClick={() => setEditing(true)} title="E">
              Muokkaa
            </button>
            {hasKey() && card.taskId && alt?.id !== card.id && (
              <button className="btn ghost" onClick={() => void newNumbers()}>
                Sama tehtävä uusilla luvuilla
              </button>
            )}
            {hasKey() && why?.id !== card.id && (
              <button className="btn ghost" onClick={() => void explain()}>
                En ymmärrä, selitä
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {!(typing && typeable) && (
            <div className="grades" style={{ gridTemplateColumns: '1fr' }}>
              <button className="btn main big" onClick={() => setShown(true)}>
                Näytä vastaus
              </button>
            </div>
          )}
          {(anyTypeable || typing) && (
            <div className="row rv-more">
              <label className="row small" style={{ gap: 8 }}>
                <input type="checkbox" checked={typing} onChange={(e) => toggleTyping(e.target.checked)} /> Kirjoita vastaus ennen kuin näet sen
              </label>
              {typing && typeable && (
                <button className="btn ghost" onClick={() => setShown(true)}>
                  Näytä vastaus
                </button>
              )}
            </div>
          )}
        </>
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
