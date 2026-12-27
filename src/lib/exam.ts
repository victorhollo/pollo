// Koeviikko: kokeen lähestyessä moduulin kortit ajastetaan koepäivään (ks. SUUNNITELMA "Koeviikko").
// - uudet kortit otetaan käyttöön tasaisesti ennen koetta
// - kortti, jonka muistaminen koepäivän aamuna olisi alle 90 %, kerrataan ennen koetta (tasaisesti päiville jaettuna)
// - jokainen kortti kerrataan vähintään kerran viimeisen 3 päivän aikana
// Kokeen jälkeen mitään erityistä ei tarvita: kortit jatkavat tavallisessa pitkän ajan kertauksessa.
import { cardsOfModule, examDateOf, pagesOf, subjectOf, type Card, type Data, type Module, type Subject } from './db';
import { retrievability, type Srs } from './srs';
import { daysTo } from './stats';
import { dueTyot } from './suunnitelma';
import { nextYo, yoModules } from './yo';

/** Montako päivää ennen koetta koeviikkotila alkaa. */
export const EXAM_WINDOW = 14;
export const TARGET = 0.9;

/** Kertauksen kohde: kortti tai sanakortin toinen suunta ("id~r"). */
export const itemKey = (c: Card, rev = false) => (rev ? c.id + '~r' : c.id);
export const parseKey = (k: string) => ({ id: k.replace(/~r$/, ''), rev: k.endsWith('~r') });
export const srsOf = (c: Card, rev: boolean): Srs => (rev && c.rev ? c.rev : c.srs);
/** Kortin kerrattavat suunnat. Sanakortin toinen suunta tulee mukaan vasta, kun ensimmäinen on aloitettu. */
export const sidesOf = (c: Card) => (c.rev && c.srs.state !== 0 ? [false, true] : [false]);

/** Kokeen aamu klo 8. */
export function examMorning(date: string) {
  const [y, m, dd] = date.split('-').map(Number);
  return +new Date(y, m - 1, dd, 8);
}

export interface Upcoming {
  m: Module;
  date: string;
  days: number; // 0 = koe tänään
  yo?: Subject; // YO-koe: koko aineen moduulit ajastetaan siihen
}

/** Moduulit, joiden koe (tai aineen YO-koe) on tänään tai seuraavan kahden viikon aikana, lähin ensin. */
export function upcoming(d: Data): Upcoming[] {
  return d.modules
    .map((m) => {
      const date = examDateOf(d, m);
      const days = daysTo(date);
      return date && days !== null && days >= 0 && days <= EXAM_WINDOW ? { m, date, days } : null;
    })
    .filter((x): x is Upcoming => !!x)
    .concat(
      d.subjects.flatMap((s) => {
        const date = nextYo(s);
        const days = daysTo(date);
        if (!date || days === null || days > EXAM_WINDOW) return [];
        return yoModules(d, s).map((m) => ({ m, date, days, yo: s }));
      }),
    )
    .sort((a, b) => a.days - b.days)
    .filter((u, i, all) => all.findIndex((x) => x.m.id === u.m.id) === i); // moduuli kerran, lähin koe
}

const startOfDay = (t = Date.now()) => {
  const x = new Date(t);
  x.setHours(0, 0, 0, 0);
  return +x;
};

/** Koeviikon lisäkertaukset tälle päivälle yhdestä moduulista: avaimet tärkein ensin. */
export function examExtras(d: Data, u: Upcoming, filter: (c: Card) => boolean = () => true): { fresh: string[]; review: string[] } {
  const T = examMorning(u.date);
  const today = startOfDay();
  const daysLeft = Math.max(1, u.days); // päiviä, joille työ jaetaan (koepäivän aamu lasketaan, jos koe on tänään)
  const cards = cardsOfModule(d, u.m.id).filter(filter);
  const fresh: string[] = [];
  const weak: { k: string; r: number }[] = [];
  const last3: string[] = [];
  for (const c of cards)
    for (const rev of sidesOf(c)) {
      const s = srsOf(c, rev);
      const k = itemKey(c, rev);
      if (s.state === 0) {
        fresh.push(k);
        continue;
      }
      if ((s.last_review ?? 0) >= today) continue; // kerrattu jo tänään
      const r = retrievability(s, T);
      if (r < TARGET) weak.push({ k, r });
      else if (u.days <= 3 && (s.last_review ?? 0) < T - 3 * 864e5) last3.push(k);
    }
  const share = <X,>(list: X[]) => list.slice(0, u.days === 0 ? list.length : Math.ceil(list.length / daysLeft));
  weak.sort((a, b) => a.r - b.r);
  return { fresh: share(fresh), review: [...share(weak).map((x) => x.k), ...share(last3)] };
}

/** Valmiusmittari: arvioitu muistaminen koepäivänä (painotettu) ja kortitettujen sivujen osuus. */
export function readiness(d: Data, m: Module, date: string) {
  const T = examMorning(date);
  const pages = pagesOf(d, m.id).filter((p) => p.body.trim());
  const cards = cardsOfModule(d, m.id);
  const withCards = new Set(cards.map((c) => c.pageId));
  const bare = pages.filter((p) => !withCards.has(p.id) && p.type !== 'harjoitus' && p.type !== 'laskuvihko');
  const counted = pages.filter((p) => p.type !== 'harjoitus' && p.type !== 'laskuvihko');
  const coverage = counted.length ? (counted.length - bare.length) / counted.length : cards.length ? 1 : 0;
  // laskuaineissa tehtäväkortit painavat enemmän kuin muistikortit
  const maths = /^(MA[AB]?|FY|KE)$/i.test(subjectOf(d, m)?.code ?? '');
  let sum = 0, w = 0;
  for (const c of cards)
    for (const rev of sidesOf(c)) {
      const s = srsOf(c, rev);
      const weight = maths && c.taskId ? 2 : 1;
      sum += weight * (s.state === 0 ? 0 : retrievability(s, T));
      w += weight;
    }
  const recall = w ? sum / w : 0;
  const cardValue = cards.length ? 0.75 * recall + 0.25 * coverage : 0;
  // harjoitussuunnitelman laskut: osattu = 1, palaa = 0,5, tekemättä = 0
  const calcs = (m.suunnitelma?.tyot ?? []).filter((t) => t.kind === 'laske' && !t.yllapito);
  const calcValue = calcs.length ? calcs.reduce((a, t) => a + (t.done || t.blockId ? (t.tulos === 'palaa' ? 0.5 : t.tulos === 'osattu' ? 1 : 0.5) : 0), 0) / calcs.length : 0;
  const value = calcs.length ? (cards.length ? (cardValue * cards.length + calcValue * calcs.length) / (cards.length + calcs.length) : calcValue) : cardValue;
  const calcDue = dueTyot(m.suunnitelma, date).length;
  return { value, recall: calcs.length && !cards.length ? calcValue : recall, coverage, bare, cards: cards.length, calcs: calcs.length, calcDue };
}

/** Arvio minuutteina yhdelle päivän laskulle. */
export const CALC_MIN = 8;
