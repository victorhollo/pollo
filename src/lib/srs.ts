// Spaced repetition with FSRS. Dates are stored as numbers so the data is plain JSON.
import { FSRS, createEmptyCard, Rating, type Card as FCard, type Grade } from 'ts-fsrs';

export interface Srs {
  due: number;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // 0 new, 1 learning, 2 review, 3 relearning
  last_review?: number;
}

const f = new FSRS({ enable_fuzz: true, request_retention: 0.9 });

export const GRADES = [
  { g: Rating.Again, label: 'Uudelleen', key: '1' },
  { g: Rating.Hard, label: 'Vaikea', key: '2' },
  { g: Rating.Good, label: 'Osasin', key: '3' },
  { g: Rating.Easy, label: 'Helppo', key: '4' },
] as const;

const toF = (s: Srs): FCard =>
  ({ ...s, due: new Date(s.due), last_review: s.last_review ? new Date(s.last_review) : undefined }) as FCard;
const fromF = (c: FCard): Srs => ({
  due: +c.due,
  stability: c.stability,
  difficulty: c.difficulty,
  scheduled_days: c.scheduled_days,
  learning_steps: c.learning_steps,
  reps: c.reps,
  lapses: c.lapses,
  state: c.state as number,
  last_review: c.last_review ? +c.last_review : undefined,
});

export const newSrs = (): Srs => fromF(createEmptyCard(new Date()));

export function grade(s: Srs, g: Grade, now = new Date()): Srs {
  return fromF(f.next(toF(s), now, g).card);
}

/** Next due time for each grade, for the labels on the buttons. */
export function preview(s: Srs, now = new Date()): Record<number, number> {
  const r = f.repeat(toF(s), now) as unknown as Record<number, { card: FCard }>;
  return Object.fromEntries(GRADES.map(({ g }) => [g, +r[g].card.due]));
}

export function fmtInterval(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} pv`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo} kk`;
  return `${(d / 365).toFixed(1).replace('.', ',')} v`;
}

/** End of today: cards due before this count as today's work. */
export function endOfDay(now = new Date()) {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return +d;
}

/** Arvioitu todennäköisyys muistaa kortti hetkellä at (0–1). */
export function retrievability(s: Srs, at = Date.now()): number {
  if (s.state === 0) return 0;
  return f.retrievability(toF(s), new Date(at));
}

export const isDue = (s: Srs, until = endOfDay()) => s.due <= until;
export const isNew = (s: Srs) => s.state === 0;

/** How many new cards are introduced per day at most (across all courses). */
export const NEW_PER_DAY = 20;
