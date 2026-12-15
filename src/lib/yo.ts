// Ylioppilaskokeet: viralliset (alustavat) koepäivät, aineen koe, YO-päivään ajastettu kertaus ja viikkosuunnitelma.
// Päivät: Ylioppilastutkintolautakunta, tarkistettu 15.12.2026. YTL:n mukaan ajankohdat ovat alustavia.
import { cardsOfModule, jaksoEnd, liveCards, pagesOf, parseJakso, type Card, type Data, type Module, type Subject } from './db';
import { examMorning, itemKey, parseKey, sidesOf, srsOf, TARGET } from './exam';
import { retrievability } from './srs';
import { daysTo, memory } from './stats';

const DAY = 864e5;

export type YoExam = 'ai-l' | 'ai-k' | 'b' | 'a' | 'ma' | 'r1' | 'k2' | 'r2';

export const EXAM_NAME: Record<YoExam, string> = {
  'ai-l': 'lukutaito',
  'ai-k': 'kirjoitustaito',
  b: 'vieras kieli, lyhyt',
  a: 'vieras kieli, pitkä',
  ma: 'matematiikka',
  r1: 'reaali 1',
  k2: 'toinen kotimainen kieli',
  r2: 'reaali 2',
};

export interface YoTerm {
  key: string;
  label: string;
  dates: Record<YoExam, string>;
  results: string; // tulokset Opintopolussa
}

export const TERMS: YoTerm[] = [
  {
    key: '2027k',
    label: 'Kevät 2027',
    dates: { 'ai-l': '2027-03-16', b: '2027-03-18', 'ai-k': '2027-03-19', a: '2027-03-22', ma: '2027-03-24', r1: '2027-03-30', k2: '2027-03-31', r2: '2027-04-02' },
    results: '2027-05-19',
  },
  {
    key: '2027s',
    label: 'Syksy 2027',
    dates: { 'ai-l': '2027-09-20', r1: '2027-09-22', a: '2027-09-24', k2: '2027-09-27', r2: '2027-09-28', ma: '2027-09-30', 'ai-k': '2027-10-01', b: '2027-10-04' },
    results: '2027-11-19',
  },
  {
    key: '2028k',
    label: 'Kevät 2028',
    dates: { 'ai-l': '2028-03-14', b: '2028-03-16', 'ai-k': '2028-03-17', a: '2028-03-20', ma: '2028-03-22', r2: '2028-03-24', k2: '2028-03-27', r1: '2028-03-29' },
    results: '2028-05-17',
  },
];
export const OWN = 'oma';
export const CHECKED = '15.12.2026';

/** Aineen YO-koe (äidinkielessä kaksi). Tyhjä = ei YO-ainetta (liikunta, musiikki …). */
export function examsOf(code: string): YoExam[] {
  const c = code.trim().toUpperCase();
  if (/^(ÄI|S2)$/.test(c)) return ['ai-l', 'ai-k'];
  if (/^MA[AB]$/.test(c)) return ['ma'];
  if (/^(RU[AB]\d?|RUB1|FI[AB]\d?)$/.test(c)) return ['k2'];
  if (/^([A-Z]{2})?B[23]$/.test(c)) return ['b'];
  if (/^[A-Z]{2}A$/.test(c)) return ['a'];
  if (/^(PS|FI|HI|FY|BI)$/.test(c)) return ['r1'];
  if (/^(UE|UO|UX|ET|YH|KE|GE|TE)$/.test(c)) return ['r2'];
  return [];
}

export const termOf = (key?: string) => TERMS.find((t) => t.key === key);
export const termDates = (t: YoTerm, code: string) => examsOf(code).map((e) => t.dates[e]);

/** Oletuskerta: kolmannen vuoden syksy, jos se on taulukossa ja vielä edessä. */
export function defaultTerm(startYear?: number): YoTerm {
  const ahead = TERMS.filter((t) => Object.values(t.dates).some((x) => (daysTo(x) ?? -1) >= 0));
  return ahead.find((t) => startYear && t.key === `${startYear + 2}s`) ?? ahead[0] ?? TERMS[TERMS.length - 1];
}

/** Aineen seuraava YO-koepäivä (tänään tai myöhemmin). */
export function nextYo(s: Subject): string | undefined {
  return (s.yo?.dates ?? []).filter((x) => x && (daysTo(x) ?? -1) >= 0).sort()[0];
}

export interface YoDay {
  s: Subject;
  date: string;
  days: number;
  exam: YoExam;
}

/** Kaikki tulevat YO-kokeet, lähin ensin. */
export function yoDays(d: Data): YoDay[] {
  return d.subjects
    .flatMap((s) => (s.yo?.dates ?? []).map((date, i) => ({ s, date, days: daysTo(date) ?? -1, exam: examsOf(s.code)[i] ?? 'r2' })))
    .filter((x) => x.date && x.days >= 0)
    .sort((a, b) => a.days - b.days || a.s.name.localeCompare(b.s.name, 'fi'));
}

/** Aineet, joiden kokeet ovat samana päivänä: niitä ei voi kirjoittaa samalla kerralla. */
export function clashes(d: Data): { date: string; ss: Subject[] }[] {
  const by = new Map<string, Subject[]>();
  for (const x of yoDays(d)) {
    const l = by.get(x.date) ?? [];
    if (!l.includes(x.s)) l.push(x.s);
    by.set(x.date, l);
  }
  return [...by].filter(([, ss]) => ss.length > 1).map(([date, ss]) => ({ date, ss }));
}

/** Aineet, joiden YO-koe on edessä: niiden kortit painavat kertauksessa enemmän. */
export function yoSubjects(d: Data): Set<string> {
  return new Set(d.subjects.filter((s) => nextYo(s)).map((s) => s.id));
}

const jIndex = (k?: string) => {
  if (!k) return 0;
  const { year, n } = parseJakso(k);
  return year * 10 + n;
};

/** YO-kertauksen moduulit: jo käydyt (ei tämän jakson) moduulit, joissa on sisältöä. */
export function yoModules(d: Data, s: Subject): Module[] {
  const now = jIndex(d.settings.current);
  return d.modules
    .filter((m) => m.subjectId === s.id && (!m.jakso || jIndex(jaksoEnd(m)) < now))
    .filter((m) => cardsOfModule(d, m.id).length || pagesOf(d, m.id).some((p) => p.body.trim()))
    .sort((a, b) => jIndex(a.jakso) - jIndex(b.jakso) || a.code.localeCompare(b.code, 'fi'));
}

/**
 * YO-kertaus yhdestä moduulista tai aineesta: kortit, joiden muistaminen koeaamuna (enintään 2 kk päästä) olisi alle 90 %, heikoin ensin,
 * sitten aloittamattomat. Arvioidaan tavallisesti, joten kertaus siirtää myös FSRS-aikataulua.
 */
export function yoQueue(d: Data, date: string, scope: (c: Card) => boolean, now = Date.now()): string[] {
  // kaukana olevaa koetta varten katsotaan kaksi kuukautta eteenpäin: muuten kaikki kortit olisivat "heikkoja"
  const T = Math.min(examMorning(date), now + 60 * DAY);
  const weak: { k: string; r: number }[] = [];
  const fresh: { k: string; t: number }[] = [];
  for (const c of liveCards(d).filter(scope))
    for (const rev of sidesOf(c)) {
      const s = srsOf(c, rev);
      if (s.state === 0) fresh.push({ k: itemKey(c, rev), t: c.created });
      else {
        const r = retrievability(s, T);
        if (r < TARGET) weak.push({ k: itemKey(c, rev), r });
      }
    }
  return [...weak.sort((a, b) => a.r - b.r).map((x) => x.k), ...fresh.sort((a, b) => a.t - b.t).map((x) => x.k)];
}

const dayStart = (iso: string) => {
  const [y, m, dd] = iso.split('-').map(Number);
  return +new Date(y, m - 1, dd);
};
/** Viikon maanantai klo 0. */
export function monday(t = Date.now()) {
  const x = new Date(t);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return +x;
}

/** Hetki, jolloin vähintään puolet moduulin korteista on kerrattu kierroksen alun jälkeen (tai null). */
function doneAt(d: Data, m: Module, from: number): number | null {
  const ids = new Set(cardsOfModule(d, m.id).map((c) => c.id));
  if (!ids.size) return null;
  const need = Math.ceil(ids.size / 2);
  const seen = new Set<string>();
  for (const l of d.log) {
    if (l.at < from) continue;
    const id = parseKey(l.cardId).id;
    if (!ids.has(id) || seen.has(id)) continue;
    seen.add(id);
    if (seen.size >= need) return l.at;
  }
  return null;
}

export interface PlanItem {
  s: Subject;
  m: Module;
  mem: number | null;
  cards: number;
  done: boolean;
}
export interface PlanWeek {
  start: number; // maanantai
  items: PlanItem[];
}
export interface YoPlan {
  s: Subject;
  date: string;
  examWeek: number; // koeviikkotilan alku (14 pv ennen)
  weeks: PlanWeek[];
  total: number;
  doneCount: number;
}

/**
 * Viikkosuunnitelma YO-päivään: kierroksen aikana jokainen käyty moduuli kerrataan kerran ennen koeviikkoa.
 * Heikoimmin muistetut ja korteittomat ensin; tällä viikolla kerratut pysyvät tämän viikon kohdalla.
 */
export function yoPlan(d: Data, s: Subject, now = Date.now()): YoPlan | null {
  const date = nextYo(s);
  if (!date) return null;
  const examWeek = dayStart(date) - 14 * DAY;
  const mon = monday(now);
  const from = s.yo?.from ?? 0;
  const mods = yoModules(d, s).map((m) => {
    const cards = cardsOfModule(d, m.id);
    const at = doneAt(d, m, from);
    return { s, m, mem: memory(cards, now), cards: cards.length, done: at !== null, at };
  });
  const thisWeek = mods.filter((x) => x.at !== null && x.at >= mon);
  const todo = mods.filter((x) => !x.done).sort((a, b) => (a.cards ? 1 : 0) - (b.cards ? 1 : 0) || (a.mem ?? 0) - (b.mem ?? 0));
  const W = Math.max(1, Math.ceil((examWeek - mon) / (7 * DAY)));
  const weeks: PlanWeek[] = [];
  if (examWeek > now) {
    // tasaisesti koko ajalle (n moduulia, W viikkoa): heikot ja kortettomat alusta lähtien viikoille floor(i·W/n),
    // hyvin muistetut (≥ 85 %) lopusta päin, niin ne ovat tuoreena koeviikolla. Tällä viikolla kerratut pysyvät tässä.
    const n = thisWeek.length + todo.length;
    const strong = todo.filter((x) => x.cards && (x.mem ?? 0) >= 0.85).reverse(); // vahvin ensin
    const weak = todo.filter((x) => !strong.includes(x));
    const place = (x: (typeof mods)[number], w: number) => {
      const start = mon + Math.min(W - 1, Math.max(0, w)) * 7 * DAY;
      const wk = weeks.find((y) => y.start === start);
      if (wk) wk.items.push(x);
      else weeks.push({ start, items: [x] });
    };
    thisWeek.forEach((x) => place(x, 0));
    weak.forEach((x, j) => place(x, Math.floor(((thisWeek.length + j) * W) / n)));
    strong.forEach((x, k) => place(x, W - 1 - Math.floor((k * W) / n)));
    weeks.sort((a, b) => a.start - b.start);
  }
  return { s, date, examWeek, weeks, total: mods.length, doneCount: mods.filter((x) => x.done).length };
}

/** Kaikkien YO-aineiden suunnitelmat yhdistettynä viikoittain. */
export function combinedPlan(d: Data, now = Date.now()) {
  const plans = d.subjects.map((s) => yoPlan(d, s, now)).filter((p): p is YoPlan => !!p);
  const weeks = new Map<number, PlanItem[]>();
  for (const p of plans) for (const w of p.weeks) weeks.set(w.start, [...(weeks.get(w.start) ?? []), ...w.items]);
  return { plans, weeks: [...weeks].sort((a, b) => a[0] - b[0]).map(([start, items]) => ({ start, items })) };
}
