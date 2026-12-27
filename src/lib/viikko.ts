// Viikkokooste: mitä tehtiin viimeisten 7 päivän aikana ja mitä on tulossa seuraavan 7 päivän aikana.
import { liveCards, livePages, type Data, type Laksy, type Page } from './db';
import { icsEvents, type IcsKind } from './ics';
import { answersIn, forecast } from './stats';

const DAY = 864e5;
const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const iso = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export interface Tapahtuma {
  kind: IcsKind;
  text: string;
  to?: string;
}

/** Peräkkäiset tyhjät päivät (vähintään 2) yhdeksi ryhmäksi; muut päivät sellaisenaan. Kuluva päivä jää aina omaksi rivikseen. */
export function groupEmpty<T extends { today?: boolean }>(days: T[], isEmpty: (x: T) => boolean): (T | T[])[] {
  const out: (T | T[])[] = [];
  let run: T[] = [];
  const flush = () => {
    if (run.length === 1) out.push(run[0]);
    else if (run.length) out.push(run);
    run = [];
  };
  for (const x of days) {
    if (isEmpty(x) && !x.today) run.push(x);
    else (flush(), out.push(x));
  }
  flush();
  return out;
}

export function viikko(d: Data, now = Date.now()) {
  const to = start(now) + DAY;
  const from = to - 7 * DAY;
  const inWeek = (t?: number) => !!t && t >= from && t < to;
  const log = d.log.filter((l) => inWeek(l.at));
  const live = livePages(d);
  const mods = new Map(d.modules.map((m) => [m.id, m]));
  const past = {
    from,
    answers: answersIn(d, from, to),
    prev: answersIn(d, from - 7 * DAY, from),
    /** Vastaukset päivittäin, vanhin ensin. */
    week: Array.from({ length: 7 }, (_, i) => ({ t: from + i * DAY + DAY / 2, n: answersIn(d, from + i * DAY, from + (i + 1) * DAY) })),
    correct: log.length ? Math.round((log.filter((l) => l.rating > 1).length / log.length) * 100) : null,
    days: new Set([...log.map((l) => start(l.at)), ...d.quizzes.filter((q) => inWeek(q.at)).map((q) => start(q.at))]).size,
    newCards: liveCards(d).filter((c) => inWeek(c.created)).length,
    newPages: live.filter((p) => inWeek(p.created)).length,
    pages: live.filter((p) => inWeek(p.updated) && mods.has(p.moduleId)).sort((a, b) => b.updated - a.updated) as Page[],
    minutes: d.opiskelu.filter((o) => inWeek(o.at)).reduce((t, o) => t + o.min, 0),
    laksyt: d.laksyt.filter((l) => inWeek(l.done)).length,
  };
  const fc = forecast(d, 7, now);
  const ev = icsEvents(d, now);
  const laksyById = new Map(d.laksyt.map((l) => [l.id, l]));
  const link = (e: (typeof ev)[number]) => {
    if (e.kind === 'kokeet') return `moduuli/${e.uid.slice(4)}`;
    if (e.kind === 'yo') return 'yo';
    const m = laksyById.get(e.uid.slice(6))?.moduleId;
    return m ? `moduuli/${m}` : undefined;
  };
  const days = fc.map((f) => {
    const date = iso(f.t);
    return { t: f.t, today: f.today, reviews: f.n, items: ev.filter((e) => e.date === date).map((e): Tapahtuma => ({ kind: e.kind, text: e.title, to: link(e) })) };
  });
  const late: Laksy[] = d.laksyt.filter((l) => !l.done && l.due && l.due < iso(now));
  return { past, days, late };
}
