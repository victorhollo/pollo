import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MitaliJuhla } from '../components/Mitalit';
import { toast } from '../App';
import { CardEdit } from '../components/CardEdit';
import { CardImg } from '../components/CardImg';
import { OccImg } from '../components/Occlusion';
import { MathText } from '../components/MathText';
import { betterCard, hintCard, mnemonic, type QA } from '../lib/apuri';
import { LiveMd, useStream } from '../components/Live';
import { copyOf, type Drag, drop, flip, fly, FLY, flyBack, pull, REST, rise, snap, SWIPE, under } from '../lib/kortti';
import { calm, useMorph, usePrewarm } from '../lib/morph';
import { Owl3D } from '../components/Owl';
import { explainCard, hasKey, type TaskVariant } from '../lib/ai';
import { aineOf, sameTaskChecked } from '../lib/suunnitelma';
import { addCardsUndo, deleteCard, getData, liveCards, logReview, moduleOfPage, restoreCard, setPaused, subjectOf, undoReview, updateCard, updatePage, useData, type Card } from '../lib/db';
import { langOf, speak } from '../lib/speak';
import { checkTyped, shortAnswer } from '../lib/typed';
import { tex } from '../lib/math';
import { noteMd } from '../lib/note';
import { blocksToTask, prependTask, readDoc, taskAround } from '../lib/vihko';
import { href } from '../lib/router';
import { itemKey, parseKey, sidesOf, srsOf } from '../lib/exam';
import { fmtInterval, grade, GRADES, preview } from '../lib/srs';
import { moreNew, plural, todayQueue } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { nextYo, yoQueue } from '../lib/yo';
import { LaskeTanaan } from '../components/Harjoitussuunnitelma';
import { Ikoni } from '../components/Ikoni';
import { cardsForPages } from '../components/ExamPlan';

/** Kortti, joka on unohtunut näin monta kertaa, kannattaa muotoilla uudelleen. */
export const LEECH = 4;

const TYPE_KEY = 'pollo.kirjoita';

type Step = { queue: string[]; done: number; again: number; shown: boolean; marks: Mark[]; undo: () => void };
/** `back` = kortti palasi vielä pakkaan. */
type Mark = { id: string; g: number; back?: boolean };
type Help = 'vihje' | 'selitys' | 'muisti';
const HELP: Record<Help, [title: string, busy: string]> = {
  vihje: ['Vihje', 'Mietitään vihjettä…'],
  selitys: ['Selitys', 'Selitetään…'],
  muisti: ['Muistisääntö', 'Keksitään muistisääntöä…'],
};

/** Arvion sävy lentävässä kortissa ja pinossa: samat värit kuin tulospalkissa, vaaleampina. */
const SAVY: Record<number, string> = { 1: '#F1CDD1', 2: '#F3E2C3', 3: '#BCD6D6', 4: '#DCEFED' };

/** Luku kasvaa vasta, kun lentävä kortti laskeutuu pinoon. */
function useLanded(n: number) {
  const [v, set] = useState(n);
  const last = useRef(n), wait = useRef<number[]>([]);
  useLayoutEffect(() => {
    if (n > last.current && !calm()) wait.current.push(window.setTimeout(() => set(n), FLY));
    else if (n !== last.current) (wait.current.forEach(clearTimeout), (wait.current = []), set(n));
    last.current = n;
  }, [n]);
  useEffect(() => () => wait.current.forEach(clearTimeout), []);
  return v;
}

/** Pieni 3D-korttipino. `tints` = päällimmäisten korttien sävyt. */
function Pino({ n, ref, back = false, tints }: { n: number; ref: React.Ref<HTMLSpanElement>; back?: boolean; tints?: string[] }) {
  const k = Math.min(PINO, n), top = tints?.slice(0, n).slice(-k);
  return (
    <span className={'pino' + (back ? ' pino-b' : '')} aria-hidden="true" ref={ref}>
      <i className="pohja" />
      {Array.from({ length: k }, (_, i) => (
        <i key={i} style={{ '--i': i, background: top?.[i] } as React.CSSProperties} />
      ))}
    </span>
  );
}
const PINO = 12;

/** Arviot yhteensä: korttipinot, jotka jaetaan rinnakkain palkiksi. */
function Jako({ marks }: { marks: Mark[] }) {
  const m3 = useMorph<HTMLDivElement>('piles', 0.35);
  const rows = [4, 3, 2, 1].map((g) => ({ g, n: marks.filter((m) => m.g === g).length })).filter((x) => x.n);
  if (!rows.length) return null; // ei koskaan tyhjää kaaviota
  return (
    <div className="rv-split">
      <div className="rv-bar" aria-hidden="true" ref={m3.ref}>
        {rows.map((x) => <i key={x.g} className={`g${x.g}`} data-n={x.n} style={{ flexGrow: x.n }} />)}
      </div>
      <ul>
        {rows.map((x) => <li key={x.g} className={`g${x.g}`}><b>{x.n}</b> {GRADES.find((y) => y.g === x.g)!.label}</li>)}
      </ul>
    </div>
  );
}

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
  const [why, setWhy] = useState<{ id: string; kind: Help; text: string; busy: boolean; err?: boolean } | null>(null);
  const live = useStream();
  const [marks, setMarks] = useState<Mark[]>([]);
  /** Usein unohtuvan kortin uusi muotoilu, ennen kuin se otetaan käyttöön. */
  const [better, setBetter] = useState<{ id: string; list?: QA[]; err?: string } | null>(null);
  const betterCtrl = useRef<AbortController | null>(null);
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
  const ready = useLanded(marks.filter((m) => !m.back).length);
  const total = useRef(queue.length);
  usePrewarm(queue.length > 0 && queue.length <= 2); // tulospinot valmiiksi ennen viimeistä korttia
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
    betterCtrl.current?.abort();
    setWhy(null);
    setBetter(null);
    setAlt(null);
    setEditing(false);
    setTyped(null);
    setInput('');
  };
  const push = (undo: () => void) => {
    const s = { queue, done, again, shown, marks, undo };
    steps.current.push(s);
    bump((x) => x + 1);
    // ilmoituksen Kumoa = Peru, jos mitään ei ole tehty välissä
    return { label: 'Kumoa', run: () => steps.current.at(-1) === s && peru() };
  };
  const peru = () => {
    const s = steps.current.pop();
    if (!s) return;
    const m = marks.length > s.marks.length ? marks.at(-1) : undefined;
    if (m) liike.current = { t: 'back', g: m.g, back: !!m.back, gone: copyOf(fcRef.current), ...mitat() };
    clear();
    s.undo();
    setQueue(s.queue);
    setDone(s.done);
    setAgain(s.again);
    setShown(s.shown);
    setMarks(s.marks);
    bump((x) => x + 1);
  };
  const pause = () => {
    if (!card) return;
    const id = card.id;
    const undo = push(() => setPaused(id, false));
    drop(fcRef.current);
    liike.current = { t: 'next', ...mitat() };
    setPaused(id, true);
    clear();
    setShown(false);
    toast('Kortti on tauolla. Sen saa takaisin myös sivun korttilistasta.', undo);
  };
  const remove = () => {
    if (!card) return;
    const c = card;
    const undo = push(() => restoreCard(c));
    drop(fcRef.current);
    liike.current = { t: 'next', ...mitat() };
    deleteCard(c.id);
    clear();
    setShown(false);
    toast('Kortti poistettu.', undo);
  };
  const submitTyped = () => {
    if (input.trim()) setTyped({ given: input.trim(), res: checkTyped(input, expected) });
    reveal();
  };
  const toggleTyping = (on: boolean) => {
    setTyping(on);
    try {
      localStorage.setItem(TYPE_KEY, on ? '1' : '0');
    } catch {
      /* ei tallennusta: asetus kestää tämän kertauksen */
    }
  };

  const reveal = () => {
    // vihje on tehtävänsä tehnyt, kun vastaus näkyy
    if (why?.kind === 'vihje') (ctrl.current?.abort(), setWhy(null));
    const front = copyOf(fcRef.current);
    if (front) liike.current = { t: 'flip', front, dir: 1, ...mitat() };
    setShown(true);
  };
  /** Takaisin kysymykseen: sama kääntö toiseen suuntaan. */
  const conceal = () => {
    const front = copyOf(fcRef.current);
    if (front) liike.current = { t: 'flip', front, dir: -1, ...mitat() };
    setTyped(null);
    setShown(false);
  };
  const turned = useRef(0), swiped = useRef(0);
  /** Napautus kääntää kortin puolelta toiselle. Linkit ja napit, tuplanapautus ja pyyhkäisyn loppu eivät käännä. */
  const tap = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('a,button,input,textarea,select,label') || e.timeStamp - turned.current < 350 || e.timeStamp - swiped.current < 350) return;
    if (!shown && typing && typeable) return;
    turned.current = e.timeStamp;
    if (shown) conceal();
    else reveal();
  };
  /** `from` = mihin sormi jätti kortin. */
  const rate = (g: number, from: Drag = REST) => {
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
    // suunta kertoo arvion: vain Uudelleen palaa pakkaan, vaikka uusi kortti kysytään osattunakin vielä kerran
    const miss = g === 1;
    fly(fcRef.current, (miss ? deck : saved).current, SAVY[g], miss, Math.min(PINO - 1, miss ? queue.length - 1 : marks.filter((m) => !m.back).length), from);
    liike.current = { t: 'next', up: 1 - 0.6 * pull(from), ...mitat() };
    setDone((n) => n + 1);
    setMarks((m) => [...m, { id: card.id, g, back: miss }]);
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
  const deck = useRef<HTMLSpanElement>(null), saved = useRef<HTMLSpanElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  // liike alkaa vasta, kun uusi sisältö on paikallaan: kääntö, seuraava kortti tai peruttu kortti
  type Liike = { top: number; h: number } & ({ t: 'flip'; front: HTMLElement; dir: 1 | -1 } | { t: 'next'; up?: number } | { t: 'back'; g: number; back: boolean; gone: HTMLElement | null });
  const liike = useRef<Liike | null>(null);
  const mitat = () => ({ top: foot.current?.getBoundingClientRect().top ?? NaN, h: fcRef.current?.offsetHeight ?? NaN });
  const stop = useRef<() => void>(() => {});
  const alku = useRef(true);
  useLayoutEffect(() => {
    const m = liike.current, el = fcRef.current;
    liike.current = null;
    if (!el || calm()) return;
    if (!m && !alku.current) return;
    stop.current();
    if (!m) stop.current = rise(el, foot.current, 0, 0, true);
    else if (m.t === 'flip') stop.current = flip(el, m.front, foot.current, m.top, m.dir);
    else if (m.t === 'next') stop.current = rise(el, foot.current, m.top, m.h, false, m.up);
    else {
      const pile = (m.back ? deck : saved).current;
      if (pile) stop.current = flyBack(el, pile, SAVY[m.g], m.back, Math.min(PINO - 1, m.back ? queue.length - 1 : marks.filter((x) => !x.back).length), m.gone, foot.current, m.top);
    }
    alku.current = false;
  }, [shown, queue]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stop.current(), []);

  const swipe = useRef<{ id: number; x: number; y: number; on: boolean; turn: number; log: [t: number, x: number][] } | null>(null);
  /** Kortti seuraa sormea, saa arvion sävyn ja nostaa seuraavaa korttia valmiiksi. */
  const setDrag = (d: Drag) => {
    const el = fcRef.current;
    if (!el) return;
    const k = pull(d), ok = d.x > 0, tint = el.querySelector<HTMLElement>(':scope > .fc-tint'), tag = el.querySelector<HTMLElement>(ok ? '.sw-ok' : '.sw-no');
    el.style.transform = d.x || d.y ? `translate3d(${d.x}px, ${d.y}px, 0) rotate(${d.r}deg)` : '';
    el.dataset.swipe = d.x > SWIPE / 2 ? 'ok' : d.x < -SWIPE / 2 ? 'no' : '';
    if (tint) {
      if (k) tint.style.background = SAVY[ok ? 3 : 1]; // palatessa sävy säilyy samana
      tint.style.opacity = k ? String(k * 0.5) : '';
    }
    if (tag) tag.style.transform = k ? `scale(${0.8 + 0.2 * k})` : '';
    const u = el.parentElement!.querySelector<HTMLElement>(':scope > .fc-under');
    if (u) u.style.transform = k ? under(k) : '';
  };
  const dragOf = (s: { x: number; y: number; turn: number }, e: React.PointerEvent): Drag => {
    const x = e.clientX - s.x;
    return { x, y: (e.clientY - s.y) * 0.35, r: (x / 26) * s.turn };
  };
  const swipeHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (swipe.current || e.pointerType !== 'touch' || !shown || (e.target as HTMLElement).closest('a,button,input,textarea,select,.alt,.leech')) return;
      const r = e.currentTarget.getBoundingClientRect();
      // alareunasta tartuttu kortti kiertyy toiseen suuntaan kuin yläreunasta
      swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, turn: e.clientY < r.top + r.height * 0.6 ? 1 : -1, log: [[e.timeStamp, e.clientX]] };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = swipe.current;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.on) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return void (swipe.current = null); // vieritys
        if (Math.abs(dx) < 12) return;
        s.on = true;
        s.x += Math.sign(dx) * 12; // ei hyppäystä, kun kortti lähtee sormen matkaan
        s.y = e.clientY;
        stop.current(); // sormi vie, ei kesken oleva liike
        fcRef.current?.setPointerCapture(e.pointerId);
      }
      s.log.push([e.timeStamp, e.clientX]);
      if (s.log.length > 6) s.log.shift();
      setDrag(dragOf(s, e));
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = swipe.current;
      if (!s || s.id !== e.pointerId) return;
      swipe.current = null;
      if (!s.on) return;
      swiped.current = e.timeStamp;
      const d = dragOf(s, e), old = s.log.find(([t]) => e.timeStamp - t < 110), v = old && e.timeStamp > old[0] ? (e.clientX - old[1]) / (e.timeStamp - old[0]) : 0;
      // riittävän pitkälle tai nopea näpäytys samaan suuntaan
      const far = Math.abs(d.x) >= SWIPE || (Math.abs(d.x) > 24 && Math.abs(v) > 0.3 && Math.sign(v) === Math.sign(d.x));
      if (far) rate(d.x > 0 ? 3 : 1, d); // lento jatkuu siitä, mihin sormi jätti kortin
      setDrag(REST);
      if (!far && fcRef.current && !calm()) stop.current = snap(fcRef.current, d);
    },
    onPointerCancel: () => {
      if (swipe.current?.on) setDrag(REST);
      swipe.current = null;
    },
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
      if (e.repeat) return void (e.key === ' ' && e.preventDefault()); // pohjassa pidetty näppäin ei arvioi koko pakkaa
      // napin painallus Enterillä tai välilyönnillä hoituu napin omana painalluksena (ei kahta arviota)
      const onBtn = !!t.closest('button,a');
      if (k === 'e') (e.preventDefault(), setEditing(true));
      else if (k === 'k' && (sayQ || sayA)) (e.preventDefault(), say(sayA || sayQ));
      else if (onBtn && (e.key === ' ' || e.key === 'Enter')) return;
      else if (!shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), reveal());
      else if (shown && e.key >= '1' && e.key <= '4') rate(Number(e.key));
      else if (shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), rate(suggest));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  /** Muistiinpanon (ja sen lähteen) kohta, josta kortti kertoo. */
  const context = (card: Card) => {
    const p = d.pages.find((x) => x.id === card.pageId);
    const src = p?.sourceId ? d.pages.find((x) => x.id === p.sourceId) : undefined;
    const text = [p && noteMd(p.body), src?.body].filter(Boolean).join('\n\n');
    return text ? snippet(text, card.front + ' ' + card.back) : '';
  };
  const help = async (kind: Help) => {
    if (!card) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    live.reset();
    setWhy({ id: card.id, kind, text: '', busy: true });
    try {
      const t =
        kind === 'selitys'
          ? await explainCard(card.front, card.back, context(card), c.signal, live.push)
          : await (kind === 'vihje' ? hintCard : mnemonic)(front, answer, c.signal, live.push);
      if (!c.signal.aborted) setWhy({ id: card.id, kind, text: t, busy: false });
    } catch (e) {
      if (!c.signal.aborted) setWhy({ id: card.id, kind, text: (e as Error).message, busy: false, err: true });
    }
  };
  const reword = async () => {
    if (!card) return;
    betterCtrl.current?.abort();
    const c = new AbortController();
    betterCtrl.current = c;
    setBetter({ id: card.id });
    try {
      const list = await betterCard({ front: card.front, back: card.back }, context(card), c.signal);
      if (!c.signal.aborted) setBetter({ id: card.id, list });
    } catch (e) {
      if (!c.signal.aborted) setBetter({ id: card.id, err: (e as Error).message });
    }
  };
  const useBetter = () => {
    if (!card || !better?.list) return;
    const { id, pageId: pid, front: f, back: b, kind, srs: s } = card;
    const [first, ...rest] = better.list;
    const more = rest.length ? addCardsUndo(rest.map((x) => ({ pageId: pid, ...x }))) : undefined;
    // uusi muotoilu aloittaa unohdusten laskun alusta, aikataulu säilyy
    updateCard(id, { ...first, kind: undefined, srs: { ...s, lapses: 0 } });
    const undo = push(() => (more?.undo(), updateCard(id, { front: f, back: b, kind, srs: s })));
    setBetter(null);
    toast(more?.n ? 'Kortti muotoiltu uudelleen ja jaettu kahteen.' : 'Kortti muotoiltu uudelleen.', undo);
  };
  const helpBox = why && why.id === card?.id && (why.kind === 'vihje') !== shown && (
    <div className={`card inset explain${why.err ? ' bad' : ''}`} onClick={(e) => e.stopPropagation()} role="status">
      <b className="eyebrow">{why.err ? 'Ei onnistunut' : HELP[why.kind][0]}</b>
      {why.err ? <p className="small">{why.text}</p> : why.busy && !live.text ? <div className="progress small"><div className="spin" /> {HELP[why.kind][1]}</div> : <LiveMd text={why.busy ? live.text : why.text} busy={why.busy} />}
    </div>
  );
  const helpBtn = (kind: Help, label: string) =>
    hasKey() && !(why?.id === card?.id && why?.kind === kind && !why.err) && (
      <button className="btn ghost" onClick={() => void help(kind)}>{label}</button>
    );

  const newNumbers = async () => {
    if (!card?.taskId) return;
    altCtrl.current?.abort();
    const c = new AbortController();
    altCtrl.current = c;
    const p = d.pages.find((x) => x.id === card.pageId);
    const bs = p && taskAround(readDoc(p.body)?.blocks ?? [], card.taskId);
    const t = bs && bs.length ? blocksToTask(bs) : undefined;
    setAlt({ id: card.id });
    const m = moduleOfPage(d, card.pageId);
    try {
      // sovellus laskee luvut ja kaksi erillistä ratkaisua tarkistaa vastauksen, kuten harjoitussuunnitelman tehtävissä
      const v = await sameTaskChecked(t ?? { q: card.front, steps: card.back.split('\n'), ans: '' }, (m && aineOf(m)) ?? 'MA', c.signal);
      setAlt({ id: card.id, v });
    } catch (e) {
      if (!c.signal.aborted) setAlt({ id: card.id, err: (e as Error).message });
    }
  };
  const keepAlt = () => {
    const p = card && d.pages.find((x) => x.id === card.pageId);
    if (!p || !alt?.v) return;
    // vain tehtävänanto ja tyhjä Vastaus-rivi: vastaus jää tänne avaimeksi
    updatePage(p.id, { body: prependTask(p.body, alt.v.q).body });
    setAlt({ ...alt, added: true });
  };

  if (!card) {
    const nothing = total.current === 0;
    const fresh = moreNew(d, scope);
    const hard = [...new Set(marks.filter((m) => m.g === 1).map((m) => m.id))].flatMap((id) => d.cards.find((c) => c.id === id) ?? []);
    return (
      <div className="fc-wrap gap48">
        <h1 className="sr">Kertaus{what ? ': ' + what : ''}</h1>
        {!nothing && <MitaliJuhla d={d} wait={3600} />}
        <div className="card dark">
          <div className="muted small">{yoMode ? 'YO-kertaus · ' : ''}{what ?? 'Kertaus'}</div>
          {nothing ? (
            <div className="big-num">0</div>
          ) : (
            <div className="rv-top">
              <div className="big-num">{done}</div>
              <Owl3D mood="ilo" size={220} />
            </div>
          )}
          <div className="muted">
            {nothing
              ? liveCards(d).some(scope)
                ? yoMode
                  ? 'Kaikki kortit ovat nyt hyvässä muistissa. Hyvä!'
                  : 'Ei mitään kerrattavaa juuri nyt. Seuraavat kortit tulevat kertaukseen myöhemmin.'
                : 'Ei vielä kortteja. Tee kortteja sivun Kortit-välilehdellä.'
              : `${plural(done, 'kortti', 'korttia')} käyty${again ? `, ${again} unohtui ja kerrattiin uudelleen` : ''}. ${cram ? '' : 'Pöllö näyttää kortit taas, kun ne ovat unohtumassa.'}`}
          </div>
          {marks.length > 0 && <Jako marks={marks} />}
          <div className="row gap24">
            <a className="btn go" href={back}>
              Valmis
            </a>
            {nothing && !yoMode && !liveCards(d).some(scope) && (() => {
              const ids = d.pages
                .filter((p) => !p.deleted && p.body.trim() && p.type !== 'harjoitus' && p.type !== 'laskuvihko' && (pageId ? p.id === pageId : modId ? p.moduleId === modId : !subId || d.modules.find((m) => m.id === p.moduleId)?.subjectId === subId))
                .map((p) => p.id);
              if (!ids.length) return null;
              return hasKey() ? (
                <button className="btn" onClick={() => (toast('Tehdään kortteja…'), void cardsForPages(ids, (ok) => ok && (location.href = back)))}>
                  Tee kortit muistiinpanoista
                </button>
              ) : (
                <span className="small muted">Kortit tekoälyllä: <a href={href('asetukset')}>Lisää avain asetuksissa</a></span>
              );
            })()}
            {!yoMode && !cram && <LaskeTanaan d={modId ? { ...d, modules: d.modules.filter((m) => m.id === modId) } : d} className="btn" />}
            {!yoMode && !pageId && d.cards.length > 0 && (
              <a className="btn ghost" href={href(modId ? `kortit?moduuli=${modId}` : subId ? `kortit?aine=${subId}` : 'kortit')}>
                Katso kortit
              </a>
            )}
            {steps.current.length > 0 && (
              <button className="btn" onClick={peru} title="Z">
                <Ikoni n="peru" s={20} /> Peru edellinen
              </button>
            )}
            {!nothing && cram && (
              <button className="btn" onClick={() => (setQueue(build()), setDone(0), setAgain(0), setMarks([]))}>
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
        {hard.length > 0 && (
          <section className="card rv-hard" aria-labelledby="rv-hard-h">
            <h2 id="rv-hard-h">Nämä unohtuivat</h2>
            <ul className="stagger">
              {hard.map((c) => (
                <li key={c.id}>
                  <MathText text={c.occ ? 'Kuvakortti' : c.front} />
                  <MathText className="muted" text={c.back} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  const left = queue.length;
  const sayBtn = (text: string) =>
    text ? (
      <button className="say" title="Kuuntele (K)" aria-label={`Kuuntele: ${text}`} onClick={(e) => (e.stopPropagation(), say(text))}>
        <Ikoni n="aani" s={22} />
      </button>
    ) : null;
  const leech = !!srs && srs.lapses >= LEECH;
  return (
    <div className="fc-wrap">
      <h1 className="sr">Kertaus{what ? ': ' + what : ''}</h1>
      <div className="spread" style={{ margin: '16px 0 8px' }}>
        <a className="crumb" style={{ margin: 0 }} href={back}>
          <Ikoni n="vasen" /> {what ?? 'Lopeta'}
        </a>
        <span className="row small muted" style={{ gap: 12 }}>
          {steps.current.length > 0 && (
            <button className="btn ghost peru" onClick={peru} title="Peru edellinen (Z)">
              <Ikoni n="peru" s={20} /> Peru
            </button>
          )}
          <span>
            {cram ? 'Harjoittelu, ei vaikuta aikatauluun' : ''}
            <span className="sr">{left} jäljellä</span>
          </span>
        </span>
      </div>
      <div className="rv-pinot">
        <Pino n={left} ref={deck} back />
        <span className="small muted"><b>{left}</b> pakassa</span>
        <div className="bar">
          <i style={{ width: `${Math.min(100, (done / Math.max(1, done + left)) * 100)}%` }} />
        </div>
        <span className="small muted"><b key={ready} className="uusi">{ready}</b> osattu</span>
        <Pino n={ready} ref={saved} tints={marks.filter((m) => !m.back).map((m) => SAVY[m.g])} />
      </div>
      {editing ? (
        <div className="cards-tbl rv-edit">
          <h2 className="h2" style={{ margin: '0 0 4px' }}>Muokkaa korttia</h2>
          <CardEdit key={card.id} card={card} onDone={() => setEditing(false)} onPause={pause} onDelete={remove} />
        </div>
      ) : (
      <div className="fc-3d">
      {left > 1 && <i className="fc-under" />}
      {left > 2 && <i className="fc-under u2" />}
      <i className="fc-cast" />
      <div
        ref={fcRef}
        className={'card fc' + (shown ? ' swipeable' : typing && typeable ? '' : ' tilt')}
        onClick={tap}
        style={{ cursor: !shown && typing && typeable ? 'default' : 'pointer' }}
        {...swipeHandlers}
      >
        {shown && (
          <span className="fc-swipe" aria-hidden="true">
            <b className="sw-ok">Osasin</b>
            <b className="sw-no">Uudelleen</b>
          </span>
        )}
        {srs?.state === 0 && !cram && <span className="pill hot" style={{ marginBottom: 20 }}>Uusi</span>}
        {card.kind === 'sana' && <span className="pill" style={{ marginBottom: 20 }}>Sana</span>}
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
                {typed.res === 'ok' ? <><Ikoni n="ok" /> Oikein</> : typed.res === 'near' ? `Melkein. Kirjoitit: ${typed.given}` : <><Ikoni n="sulje" /> {`Kirjoitit: ${typed.given}`}</>}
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
                    Laskuvihko: {pageTitle(p)}<Ikoni n="oikea" s={16} className="per" />
                  </a>
                );
              return p && p.type === 'muistiinpano' ? (
                <a className="small src-link" href={href(`sivu/${p.id}${card.quote ? `?kohta=${card.id}` : ''}`)}>
                  {card.quote ? 'Kohta muistiinpanossa' : 'Muistiinpano'}: {pageTitle(p)}<Ikoni n="oikea" s={16} className="per" />
                </a>
              ) : null;
            })()}
            {leech && (
              <div className="card inset leech small" onClick={(e) => e.stopPropagation()}>
                <b>Tämä kortti on unohtunut {srs!.lapses} kertaa.</b> Kortti jää paremmin mieleen, kun sen muotoilee toisin: lyhyempi kysymys, oma esimerkki tai kaksi pienempää korttia.
                {better?.id === card.id && (
                  <div className="rv-better">
                    {better.err ? <p>{better.err}</p> : !better.list ? <div className="progress"><div className="spin" /> Muotoillaan…</div> : (
                      <>
                        {better.list.map((x, i) => (
                          <div key={i} className="rv-new"><MathText text={x.front} /><MathText className="muted" text={x.back} /></div>
                        ))}
                        <div className="row">
                          <button className="btn main" onClick={useBetter}>Ota käyttöön</button>
                          <button className="btn ghost" onClick={() => setBetter(null)}>Pidä vanha</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
                <div className="row" style={{ marginTop: 8 }}>
                  {hasKey() && !card.occ && !card.taskId && card.kind !== 'sana' && (!better || better.err) && <button className="btn main" onClick={() => void reword()}><Ikoni n="tekoaly" /> Muotoile uudelleen</button>}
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
                  {!alt.open && <button className="btn" onClick={() => setAlt({ ...alt, open: true })}>{alt.v.steps.length ? 'Näytä ratkaisu' : 'Näytä vastaus'}</button>}
                  {alt.added ? <span className="small muted">Lisätty laskuvihkon alkuun ilman vastausta.</span> : <button className="btn ghost" onClick={keepAlt}>Lisää laskuvihkoon</button>}
                  <button className="btn ghost" onClick={() => void newNumbers()}>Uudet luvut</button>
                </div>
              </>
            )}
          </div>
        )}
        {helpBox}
        <i className="fc-tint" aria-hidden="true" />
        <i className="fc-shade" aria-hidden="true" />
      </div>
      </div>
      )}
      <div ref={foot}>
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
            {helpBtn('selitys', 'En ymmärrä, selitä')}
            {!card.taskId && helpBtn('muisti', 'Keksi muistisääntö')}
          </div>
        </>
      ) : (
        <>
          {!(typing && typeable) && (
            <div className="grades" style={{ gridTemplateColumns: '1fr' }}>
              <button className="btn main big" onClick={reveal}>
                Näytä vastaus
              </button>
            </div>
          )}
          {(anyTypeable || typing || hasKey()) && (
            <div className="row rv-more">
              {!card.occ && helpBtn('vihje', 'Anna vihje')}
              {(anyTypeable || typing) && <label className="row small" style={{ gap: 8 }}>
                <input type="checkbox" checked={typing} onChange={(e) => toggleTyping(e.target.checked)} /> Kirjoita vastaus ennen kuin näet sen
              </label>}
              {typing && typeable && (
                <button className="btn ghost" onClick={reveal}>
                  Näytä vastaus
                </button>
              )}
            </div>
          )}
        </>
      )}
      </div>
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
