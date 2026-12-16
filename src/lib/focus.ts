// Keskity-ajastin: 25 min työtä, 5 min tauko. Käynnissä oleva ajastin on selaimen muistissa,
// joten se jatkuu sivulta toiselle ja sivun uudelleenlatauksen yli. Valmis työaika tallentuu opiskeluajaksi.
import { useSyncExternalStore } from 'react';
import { addOpiskelu, type Data } from './db';

export const WORK = 25 * 60e3;
export const BREAK = 5 * 60e3;
export type Phase = 'work' | 'break' | 'done';
export interface Run {
  moduleId?: string;
  phase: Phase;
  start: number;
  end: number;
  /** jäljellä (ms), kun tauotettu */
  left?: number;
}

const KEY = 'pollo.focus';
const subs = new Set<() => void>();
let raw: string | null = null;
let snap: Run | null = null;
function read(): Run | null {
  let r: string | null = null;
  try {
    r = localStorage.getItem(KEY);
  } catch {
    /* ei tallennustilaa */
  }
  if (r !== raw) {
    raw = r;
    try {
      snap = r ? (JSON.parse(r) as Run) : null;
    } catch {
      snap = null;
    }
  }
  return snap;
}
function write(r: Run | null) {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch {
    /* ei tallennustilaa */
  }
  if (!r) (raw = null), (snap = null);
  subs.forEach((f) => f());
}
if (typeof window !== 'undefined') addEventListener('storage', (e) => e.key === KEY && subs.forEach((f) => f()));

export const useFocus = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), read);
export const focusNow = read;

export const startFocus = (moduleId?: string, now = Date.now()) => write({ moduleId, phase: 'work', start: now, end: now + WORK });

export function pauseFocus(now = Date.now()) {
  const r = read();
  if (r && r.left === undefined && r.phase !== 'done') write({ ...r, left: Math.max(0, r.end - now) });
}
export function resumeFocus(now = Date.now()) {
  const r = read();
  if (r && r.left !== undefined) write({ ...r, left: undefined, end: now + r.left });
}

/** Lopettaa. Kesken jääneestä työjaksosta tallentuu tehty aika, jos sitä on vähintään minuutti. */
export function stopFocus(now = Date.now()) {
  const r = read();
  if (r?.phase === 'work') {
    const done = WORK - (r.left ?? Math.max(0, r.end - now));
    if (done >= 60e3) addOpiskelu({ moduleId: r.moduleId, at: r.start, min: Math.round(done / 60e3) });
  }
  write(null);
}

/** Siirtää vaihetta, kun aika on kulunut. Palauttaa uuden vaiheen, jos se vaihtui. */
export function tickFocus(now = Date.now()): Phase | null {
  const r = read();
  if (!r || r.left !== undefined || now < r.end || r.phase === 'done') return null;
  if (r.phase === 'work') {
    addOpiskelu({ moduleId: r.moduleId, at: r.start, min: WORK / 60e3 });
    const b = { ...r, phase: 'break' as Phase, start: r.end, end: r.end + BREAK };
    write(now >= b.end ? { ...b, phase: 'done' } : b);
    return now >= b.end ? 'done' : 'break';
  }
  write({ ...r, phase: 'done' });
  return 'done';
}

export const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const DAY = 864e5;
const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0);

/** Opiskeluaika: 7 viimeistä päivää (vanhin ensin) ja moduulit eniten aikaa saaneesta alkaen (30 päivää). */
export function studyStats(d: Data, now = Date.now()) {
  const today = dayStart(now);
  const days = Array.from({ length: 7 }, (_, i) => {
    const t = new Date(today).setDate(new Date(today).getDate() - 6 + i);
    return { t, min: 0, today: i === 6 };
  });
  const byMod = new Map<string, number>();
  const from = today - 29 * DAY;
  for (const o of d.opiskelu) {
    const day = days.find((x) => dayStart(o.at) === x.t);
    if (day) day.min += o.min;
    if (o.at >= from) byMod.set(o.moduleId ?? '', (byMod.get(o.moduleId ?? '') ?? 0) + o.min);
  }
  const mods = [...byMod].map(([id, min]) => ({ m: d.modules.find((x) => x.id === id), min })).sort((a, b) => b.min - a.min);
  return { days, week: days.reduce((t, x) => t + x.min, 0), mods, total: d.opiskelu.reduce((t, x) => t + x.min, 0) };
}

export const hmin = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`);

/** Lyhyt äänimerkki vaiheen vaihtuessa. */
export function chime() {
  try {
    const A = new AudioContext();
    [0, 0.25].forEach((t, i) => {
      const o = A.createOscillator(), g = A.createGain();
      o.frequency.value = i ? 880 : 660;
      g.gain.setValueAtTime(0.0001, A.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.2, A.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + t + 0.4);
      o.connect(g).connect(A.destination);
      o.start(A.currentTime + t);
      o.stop(A.currentTime + t + 0.45);
    });
    setTimeout(() => void A.close(), 1200);
  } catch {
    /* ei ääntä */
  }
}
