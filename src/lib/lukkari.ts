// Lukujärjestys palkeittain: rivit ovat tuntien aikoja, solut kertovat, minkä palkin tunti on minäkin päivänä.
// Sama lukujärjestys koskee joka jaksoa; palkin moduuli tulee jakson mukaan.
import { examDateOf, inJakso, type Data, type Lukkari, type Module } from './db';

export const DAYS = ['ma', 'ti', 'ke', 'to', 'pe'] as const;

/** "8.15", "08:15", "815", "8" → "08:15". Väärä aika → null. */
export function parseTime(s: string): string | null {
  const t = s.trim().replace(/\s+/g, '');
  const m = /^(\d{1,2})(?:[.:,]?(\d{2}))?$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
/** "08:15" → "8.15" */
export const fmtTime = (t: string) => `${Number(t.slice(0, 2))}.${t.slice(3)}`;
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const hhmm = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
export const cellKey = (day: number, slot: string) => `${day}:${slot}`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Uusi rivi edellisen jälkeen: 15 min välitunti ja sama pituus. */
export function nextSlotTimes(lk?: Lukkari): { start: string; end: string } {
  const last = lk?.slots[lk.slots.length - 1];
  if (!last) return { start: '08:15', end: '09:30' };
  const len = Math.max(15, minutes(last.end) - minutes(last.start));
  const start = Math.min(minutes(last.end) + 15, 23 * 60);
  return { start: hhmm(start), end: hhmm(Math.min(start + len, 23 * 60 + 59)) };
}

export const DEFAULT_SLOTS: [string, string][] = [
  ['08:15', '09:30'],
  ['09:45', '11:00'],
  ['11:45', '13:00'],
  ['13:15', '14:30'],
  ['14:45', '16:00'],
];

export interface Tunti {
  day: number; // 1 = ma … 5 = pe
  palkki: number;
  start: string;
  end: string;
}

/** Päivän tunnit alkamisajan mukaan (viikonloppuna ei mitään). */
export function tunnitOn(lk: Lukkari | undefined, date: Date): Tunti[] {
  const day = date.getDay();
  if (!lk || day < 1 || day > 5) return [];
  return lk.slots
    .map((s) => ({ day, palkki: lk.cells[cellKey(day, s.id)], start: s.start, end: s.end }))
    .filter((t) => !!t.palkki)
    .sort((a, b) => minutes(a.start) - minutes(b.start));
}

/** Palkin moduuli tässä jaksossa. Jos palkissa on kaksi (esim. puoliskot), valitaan se, jonka koe ei ole vielä mennyt. */
export function palkinModuuli(d: Data, palkki: number, today = new Date()): Module | undefined {
  const t = iso(today);
  const all = d.modules.filter((m) => m.palkki === palkki && inJakso(m, d.settings.current));
  const going = all.filter((m) => {
    const ex = examDateOf(d, m);
    return !ex || ex >= t;
  });
  const list = going.length ? going : all;
  return [...list].sort((a, b) => (a.half ?? 1.5) - (b.half ?? 1.5) || a.code.localeCompare(b.code, 'fi'))[0];
}

export type Hit = { t: Tunti; m: Module };

/** Tämän päivän tunnit moduuleineen (palkki ilman moduulia = hyppytunti, ei näy). */
export function hitsOn(d: Data, date: Date): Hit[] {
  return tunnitOn(d.settings.lukkari, date)
    .map((t) => ({ t, m: palkinModuuli(d, t.palkki, date) }))
    .filter((h): h is Hit => !!h.m);
}

/** Mikä tunti on nyt, mikä tulee seuraavaksi ja mikä päättyi viimeksi tänään. */
export function lessonNow(d: Data, now = new Date()) {
  const hits = hitsOn(d, now);
  const n = now.getHours() * 60 + now.getMinutes();
  const cur = hits.find((h) => minutes(h.t.start) <= n && n < minutes(h.t.end));
  const next = hits.find((h) => minutes(h.t.start) > n);
  const prev = [...hits].reverse().find((h) => minutes(h.t.end) <= n);
  return { cur, next, prev, since: prev ? n - minutes(prev.t.end) : Infinity, until: next ? minutes(next.t.start) - n : Infinity };
}

/** Moduuli, johon uusi sivu todennäköisesti kuuluu: tunti nyt, juuri päättynyt (15 min) tai pian alkava (15 min). */
export function lessonGuess(d: Data, now = new Date()): { m: Module; tag: string } | undefined {
  const l = lessonNow(d, now);
  if (l.cur) return { m: l.cur.m, tag: 'tunnilla nyt' };
  if (l.prev && l.since <= 15) return { m: l.prev.m, tag: 'äsken tunnilla' };
  if (l.next && l.until <= 15) return { m: l.next.m, tag: 'tunti alkaa pian' };
  return undefined;
}

/** Moduulin seuraavan tunnin päivä huomisesta alkaen (enintään kaksi viikkoa eteenpäin). */
export function nextLessonDay(d: Data, m: Module | undefined, from = new Date()): string | undefined {
  if (!m?.palkki || !inJakso(m, d.settings.current)) return undefined;
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 1; i <= 14; i++) {
    day.setDate(day.getDate() + 1);
    if (tunnitOn(d.settings.lukkari, day).some((t) => t.palkki === m.palkki)) return iso(day);
  }
  return undefined;
}
