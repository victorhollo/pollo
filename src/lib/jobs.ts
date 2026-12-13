// AI jobs run here, outside the pages, so they keep going when the user moves around the app.
import { useSyncExternalStore } from 'react';
import { makeCards, makeNotes, makeQuiz } from './ai';
import { addCards, getData, updateMaterial } from './db';

export type JobKind = 'notes' | 'cards' | 'quiz';
export interface Job {
  kind: JobKind;
  done: number;
  total: number;
  error?: string;
  result?: string;
}

let jobs: Record<string, Job> = {};
const ctrls: Record<string, AbortController> = {};
const subs = new Set<() => void>();
const key = (id: string, k: JobKind) => `${id}:${k}`;
const put = (k: string, j: Job | null) => {
  jobs = { ...jobs };
  if (j) jobs[k] = j;
  else delete jobs[k];
  subs.forEach((f) => f());
};

export function useJob(id: string, kind: JobKind): Job | undefined {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => jobs[key(id, kind)],
  );
}
export const running = (j?: Job) => !!j && !j.error && j.result === undefined;
export const clearJob = (id: string, kind: JobKind) => put(key(id, kind), null);
export const cancelJob = (id: string, kind: JobKind) => ctrls[key(id, kind)]?.abort();

export async function startJob(id: string, kind: JobKind, opts: { quizCount?: number } = {}) {
  const k = key(id, kind);
  if (running(jobs[k])) return;
  const m = getData().materials.find((x) => x.id === id);
  if (!m) return;
  const ctrl = new AbortController();
  ctrls[k] = ctrl;
  put(k, { kind, done: 0, total: 1 });
  const prog = (done: number, total: number) => put(k, { kind, done, total });
  try {
    if (kind === 'notes') {
      const notes = await makeNotes(m.title, m.text, prog, ctrl.signal);
      updateMaterial(id, { notes });
      put(k, { kind, done: 1, total: 1, result: '' });
    } else if (kind === 'cards') {
      const cards = await makeCards(m.title, m.text, prog, ctrl.signal);
      const n = addCards(cards.map((c) => ({ ...c, courseId: m.courseId, materialId: id })));
      put(k, { kind, done: 1, total: 1, result: n ? `${n} uutta korttia lisätty.` : 'Uusia kortteja ei tullut (samat olivat jo).' });
    } else {
      const quiz = await makeQuiz(m.title, m.text, opts.quizCount ?? 10, ctrl.signal);
      if (!quiz.length) throw new Error('Visaa ei saatu tehtyä. Yritä uudelleen.');
      updateMaterial(id, { quiz });
      put(k, { kind, done: 1, total: 1, result: '' });
    }
  } catch (e) {
    put(k, { kind, done: 0, total: 1, error: (e as Error).message });
  } finally {
    delete ctrls[k];
  }
}
