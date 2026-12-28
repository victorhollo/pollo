// AI jobs run here, outside the pages, so they keep going when the user moves around the app.
import { useSyncExternalStore } from 'react';
import { makeCards, makeMap, makeNotes, makeQuiz } from './ai';
import { writeKartta } from './kartta';
import { mdToHtml, noteMd } from './note';
import { addCards, addPage, getData, updatePage, type Page } from './db';

export type JobKind = 'notes' | 'cards' | 'quiz' | 'map';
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

/** Palauttaa virheen tekstinä, jos työ ei onnistunut. */
export async function startJob(id: string, kind: JobKind, opts: { quizCount?: number; quizMix?: boolean } = {}): Promise<string | undefined> {
  const k = key(id, kind);
  if (running(jobs[k])) return;
  const d = getData();
  const m = d.pages.find((x) => x.id === id);
  if (!m) return;
  const src = m.sourceId ? d.pages.find((x) => x.id === m.sourceId) : undefined;
  const text = noteMd(m.body).trim() || src?.body || '';
  const ctrl = new AbortController();
  ctrls[k] = ctrl;
  put(k, { kind, done: 0, total: 1 });
  const prog = (done: number, total: number) => put(k, { kind, done, total });
  try {
    if (kind === 'notes') {
      // materiaalista tehdään oma muistiinpanosivu, jonka lähde on materiaali
      const from = m.type === 'materiaali' ? m : src;
      if (!from) throw new Error('Muistiinpanot tehdään materiaalista.');
      const notes = mdToHtml(await makeNotes(from.title, from.body, prog, ctrl.signal));
      const have = linkedNote(from.id);
      if (have) updatePage(have.id, { body: notes }, 'tekoäly');
      else addPage({ moduleId: from.moduleId, type: 'muistiinpano', title: from.title, body: notes, sourceId: from.id });
      put(k, { kind, done: 1, total: 1, result: '' });
    } else if (kind === 'cards') {
      const cards = await makeCards(m.title, text, prog, ctrl.signal, m.type === 'laskuvihko');
      const n = addCards(cards.map((c) => ({ ...c, pageId: id })));
      put(k, { kind, done: 1, total: 1, result: n ? `${n} uutta korttia lisätty.` : 'Uusia kortteja ei tullut (samat olivat jo).' });
    } else if (kind === 'map') {
      // muistiinpanosta tai materiaalista tehdään ajatuskarttasivu, jonka lähde on se sivu
      const outline = await makeMap(m.title, text, ctrl.signal);
      const { fromOutline } = await import('../components/mindmap');
      const body = writeKartta({ kartta: 1, elements: fromOutline(outline) as never, files: {} });
      const have = linkedMap(m.id);
      if (have) updatePage(have.id, { body }, 'tekoäly');
      else addPage({ moduleId: m.moduleId, type: 'ajatuskartta', title: m.title, body, sourceId: m.id });
      put(k, { kind, done: 1, total: 1, result: '' });
    } else {
      const quiz = await makeQuiz(m.title, text, opts.quizCount ?? 10, ctrl.signal, opts.quizMix);
      if (!quiz.length) throw new Error('Visaa ei saatu tehtyä. Yritä uudelleen.');
      updatePage(id, { quiz });
      put(k, { kind, done: 1, total: 1, result: '' });
    }
  } catch (e) {
    const error = (e as Error).message;
    put(k, { kind, done: 0, total: 1, error });
    return error;
  } finally {
    delete ctrls[k];
  }
}

/** Materiaalista tehty muistiinpanosivu (ei roskakorissa). */
export function linkedNote(materialId: string): Page | undefined {
  return getData().pages.find((p) => p.sourceId === materialId && p.type === 'muistiinpano' && !p.deleted);
}

/** Sivusta tehty ajatuskartta (ei roskakorissa). */
export function linkedMap(pageId: string): Page | undefined {
  return getData().pages.find((p) => p.sourceId === pageId && p.type === 'ajatuskartta' && !p.deleted);
}
