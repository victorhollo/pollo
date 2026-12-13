// All data lives in this browser (IndexedDB). A tiny store with a React hook.
import { get, set } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { newSrs, type Srs } from './srs';

export interface Course {
  id: string;
  name: string;
  examDate?: string; // yyyy-mm-dd
  created: number;
}

export interface QuizQ {
  q: string;
  options: string[];
  answer: number;
  explain?: string;
}

export interface Material {
  id: string;
  courseId: string;
  title: string;
  text: string;
  created: number;
  notes?: string; // markdown, "## " starts a section
  quiz?: QuizQ[];
}

export interface Card {
  id: string;
  courseId: string;
  materialId?: string;
  front: string;
  back: string;
  created: number;
  srs: Srs;
}

export interface LogEntry {
  cardId: string;
  at: number;
  rating: number;
}

export interface QuizResult {
  materialId: string;
  at: number;
  right: number;
  total: number;
}

export interface Data {
  courses: Course[];
  materials: Material[];
  cards: Card[];
  log: LogEntry[];
  quizzes: QuizResult[];
}

const KEYS = ['courses', 'materials', 'cards', 'log', 'quizzes'] as const;
let data: Data = { courses: [], materials: [], cards: [], log: [], quizzes: [] };
let ready = false;
const subs = new Set<() => void>();

export async function loadData() {
  const vals = await Promise.all(KEYS.map((k) => get(`pollo.${k}`)));
  KEYS.forEach((k, i) => ((data as unknown as Record<string, unknown[]>)[k] = (vals[i] as unknown[]) ?? []));
  ready = true;
  emit();
}

function emit() {
  data = { ...data };
  subs.forEach((f) => f());
}

function save(...keys: (typeof KEYS)[number][]) {
  emit();
  for (const k of keys) void set(`pollo.${k}`, data[k]);
}

export function useData(): Data | null {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => (ready ? data : null),
  );
}
export const getData = () => data;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function addCourse(name: string, examDate?: string): Course {
  const c: Course = { id: uid(), name: name.trim(), examDate: examDate || undefined, created: Date.now() };
  data.courses = [...data.courses, c];
  save('courses');
  return c;
}

export function updateCourse(id: string, patch: Partial<Course>) {
  data.courses = data.courses.map((c) => (c.id === id ? { ...c, ...patch } : c));
  save('courses');
}

export function deleteCourse(id: string) {
  const cardIds = new Set(data.cards.filter((c) => c.courseId === id).map((c) => c.id));
  const matIds = new Set(data.materials.filter((m) => m.courseId === id).map((m) => m.id));
  data.courses = data.courses.filter((c) => c.id !== id);
  data.materials = data.materials.filter((m) => m.courseId !== id);
  data.cards = data.cards.filter((c) => c.courseId !== id);
  data.log = data.log.filter((l) => !cardIds.has(l.cardId));
  data.quizzes = data.quizzes.filter((q) => !matIds.has(q.materialId));
  save(...KEYS);
}

export function addMaterial(m: Omit<Material, 'id' | 'created'>): Material {
  const x: Material = { ...m, id: uid(), created: Date.now() };
  data.materials = [...data.materials, x];
  save('materials');
  return x;
}

export function updateMaterial(id: string, patch: Partial<Material>) {
  data.materials = data.materials.map((m) => (m.id === id ? { ...m, ...patch } : m));
  save('materials');
}

export function deleteMaterial(id: string) {
  const cardIds = new Set(data.cards.filter((c) => c.materialId === id).map((c) => c.id));
  data.materials = data.materials.filter((m) => m.id !== id);
  data.cards = data.cards.filter((c) => c.materialId !== id);
  data.log = data.log.filter((l) => !cardIds.has(l.cardId));
  data.quizzes = data.quizzes.filter((q) => q.materialId !== id);
  save(...KEYS);
}

export function addCards(list: { courseId: string; materialId?: string; front: string; back: string }[]) {
  const now = Date.now();
  const have = new Set(data.cards.map((c) => `${c.courseId}|${c.front.trim().toLowerCase()}`));
  const fresh = list
    .filter((c) => c.front.trim() && c.back.trim())
    .filter((c) => {
      const k = `${c.courseId}|${c.front.trim().toLowerCase()}`;
      if (have.has(k)) return false;
      have.add(k);
      return true;
    })
    .map((c, i) => ({ ...c, front: c.front.trim(), back: c.back.trim(), id: uid(), created: now + i, srs: newSrs() }));
  data.cards = [...data.cards, ...fresh];
  save('cards');
  return fresh.length;
}

export function updateCard(id: string, patch: Partial<Card>) {
  data.cards = data.cards.map((c) => (c.id === id ? { ...c, ...patch } : c));
  save('cards');
}

export function deleteCard(id: string) {
  data.cards = data.cards.filter((c) => c.id !== id);
  save('cards');
}

export function logReview(cardId: string, rating: number, srs: Srs) {
  data.cards = data.cards.map((c) => (c.id === cardId ? { ...c, srs } : c));
  data.log = [...data.log, { cardId, at: Date.now(), rating }];
  save('cards', 'log');
}

export function addQuizResult(r: QuizResult) {
  data.quizzes = [...data.quizzes, r];
  save('quizzes');
}

export function exportData(): string {
  return JSON.stringify({ app: 'pollo', version: 1, at: Date.now(), ...data });
}

export function importData(json: string) {
  const j = JSON.parse(json);
  if (j.app !== 'pollo') throw new Error('Tämä ei ole Pöllön varmuuskopio.');
  for (const k of KEYS) (data as unknown as Record<string, unknown[]>)[k] = Array.isArray(j[k]) ? j[k] : [];
  save(...KEYS);
}

export function wipeData() {
  for (const k of KEYS) (data as unknown as Record<string, unknown[]>)[k] = [];
  save(...KEYS);
}
