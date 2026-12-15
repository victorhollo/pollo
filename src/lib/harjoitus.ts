// Vastausharjoitus: tehtävä, oma vastaus ja tekoälyn arvio YO-kriteereillä. Sivun teksti on JSON,
// jotta versiohistoria, synkka, roskakori ja vienti toimivat kuten muillakin sivuilla.
import { ask, parseJson } from './ai';

export type HKind = 'lukutaito' | 'lukutaito2' | 'kirjoitustaito' | 'en' | 'aloitus' | 'analyysi' | 'reaali';

export interface Criterion {
  name: string;
  points: number;
  max: number;
  comment: string;
}
export interface HResult {
  at: number;
  points: number;
  max: number;
  criteria: Criterion[];
  feedback: string;
  good: string[];
  fix: string[];
  answer: string; // vastaus sellaisena kuin se arvioitiin, ettei mitään katoa uutta yritystä aloittaessa
}
export interface Harjoitus {
  harjoitus: 1;
  kind: HKind;
  task: string;
  material: string;
  answer: string;
  max: number;
  timeLimit: number; // min, 0 = ei aikaa
  started?: number;
  results: HResult[];
}

export const KINDS: Record<HKind, { label: string; max: number; time: number; criteria: string[] }> = {
  // YO-kokeen lukutaidon osassa on kaksi vastausta: 36 p ja 24 p
  lukutaito: {
    label: 'ÄI lukutaito, laajempi (36 p)',
    max: 36,
    time: 90,
    criteria: ['Tehtävänannon mukaisuus', 'Aineiston ymmärtäminen ja analyysi', 'Perustelut ja esimerkit aineistosta', 'Rakenne ja kielellinen ilmaisu'],
  },
  lukutaito2: {
    label: 'ÄI lukutaito, suppeampi (24 p)',
    max: 24,
    time: 60,
    criteria: ['Tehtävänannon mukaisuus', 'Aineiston ymmärtäminen ja analyysi', 'Perustelut ja esimerkit aineistosta', 'Rakenne ja kielellinen ilmaisu'],
  },
  kirjoitustaito: {
    label: 'ÄI kirjoitustaito (60 p)',
    max: 60,
    time: 120,
    criteria: ['Tehtävänannon mukaisuus ja sisältö', 'Aineiston käyttö ja perustelut', 'Rakenne ja kokonaisuus', 'Kieli ja tyyli'],
  },
  en: { label: 'Englanti, kirjoitustehtävä', max: 20, time: 45, criteria: ['Viestinnällisyys ja tehtävänanto', 'Sisältö ja rakenne', 'Kielen laajuus', 'Kielen tarkkuus'] },
  aloitus: { label: 'Lyhyt: aloituskappale', max: 6, time: 10, criteria: ['Kiinnostavuus ja aiheeseen johdattelu', 'Näkökulma tai pääväite', 'Kieli'] },
  analyysi: { label: 'Lyhyt: analyysikappale', max: 6, time: 15, criteria: ['Väite', 'Esimerkki aineistosta', 'Tulkinta ja analyysikäsitteet'] },
  reaali: { label: 'Reaaliaineen vastaus', max: 20, time: 60, criteria: ['Asiatiedot', 'Ymmärrys ja päättely', 'Rakenne ja perustelut'] },
};

/** Arvaa oppiaineen koodista sopivan harjoituslajin. */
export const kindFor = (code = ''): HKind => (/^(EN|ENA|ENG)/i.test(code) ? 'en' : /^(ÄI|AI|S2|SUO)/i.test(code) ? 'lukutaito' : 'reaali');

export const isHarjoitus = (body: string) => /^\{\s*"harjoitus"\s*:/.test(body);

export function newHarjoitus(kind: HKind): Harjoitus {
  return { harjoitus: 1, kind, task: '', material: '', answer: '', max: KINDS[kind].max, timeLimit: 0, results: [] };
}

export function readH(body: string): Harjoitus | null {
  if (!isHarjoitus(body)) return null;
  try {
    const j = JSON.parse(body);
    const kind: HKind = j.kind in KINDS ? j.kind : 'kirjoitustaito';
    return { ...newHarjoitus(kind), ...j, kind, results: Array.isArray(j.results) ? j.results : [] };
  } catch {
    return null;
  }
}

/** Pisteet tehtävänannosta, esim. "(20 p)" tai "20 pistettä". */
export function pointsIn(task: string): number | null {
  const m = task.match(/\(\s*(\d{1,2})\s*p\.?\s*\)|(\d{1,2})\s*pist/i);
  const n = m ? Number(m[1] ?? m[2]) : NaN;
  return n > 0 && n <= 60 ? n : null;
}

export const countChars = (s: string) => ({ chars: s.length, words: (s.match(/\S+/g) ?? []).length });

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const paras = (s: string) => s.split(/\n+/).filter((l) => l.trim()).map((l) => `<p>${esc(l)}</p>`).join('');

/** Harjoitus tavallisena sivuna historiaan, vientiin ja hakuun. */
export function harjoitusHtml(body: string) {
  const h = readH(body);
  if (!h) return '';
  const last = h.results.at(-1);
  return [
    `<h2>${esc(KINDS[h.kind].label)}</h2>`,
    h.task && `<h3>Tehtävä</h3>${paras(h.task)}`,
    h.material && `<h3>Aineisto</h3>${paras(h.material)}`,
    h.answer && `<h3>Vastaus</h3>${paras(h.answer)}`,
    last && `<h3>Arvio ${last.points.toLocaleString('fi-FI')}/${last.max} p</h3>${paras(last.feedback)}${last.criteria.map((c) => `<p><strong>${esc(c.name)}</strong> ${c.points}/${c.max}: ${esc(c.comment)}</p>`).join('')}`,
    ...h.results.slice(0, -1).reverse().map((r) => `<h3>Aiempi yritys ${new Date(r.at).toLocaleDateString('fi-FI')}: ${r.points.toLocaleString('fi-FI')}/${r.max} p</h3>${paras(r.answer)}`),
  ]
    .filter(Boolean)
    .join('');
}

/* ---------- tekoäly ---------- */

export async function makeAnswerTask(kind: HKind, topic: string, signal?: AbortSignal): Promise<{ task: string; material: string }> {
  const k = KINDS[kind];
  const en = kind === 'en';
  const out = await ask({
    signal,
    json: true,
    maxTokens: 5000,
    system: `Teet lukiolaiselle ylioppilaskokeen tyylisen harjoitustehtävän: ${k.label}.
${en ? 'Tehtävänanto ja aineisto englanniksi.' : 'Kirjoita hyvää, luontevaa suomea.'}
- Tehtävänanto on selkeä ja kertoo, mitä vastauksessa pitää tehdä. Loppuun pistemäärä muodossa (${k.max} p)${kind === 'kirjoitustaito' || kind === 'en' ? ' ja suositeltu pituus' : ''}.
- ${kind === 'lukutaito' || kind === 'lukutaito2' || kind === 'analyysi' ? 'Kirjoita tehtävälle oma aineisto (noin 250–400 sanaa: esim. kolumni, mielipidekirjoitus tai novellin ote). Aineisto on keksitty; älä esitä sitä oikean kirjoittajan tekstinä.' : kind === 'kirjoitustaito' ? 'Anna lyhyt virikeaineisto (2–4 lyhyttä katkelmaa tai faktaa), johon vastauksessa voi viitata. Keksityt katkelmat eivät saa esittäytyä oikeiden ihmisten sitaatteina.' : 'Aineisto saa olla tyhjä, jos tehtävä ei tarvitse sitä.'}
Vastaa vain JSONina: {"task": "tehtävänanto", "material": "aineisto tai tyhjä"}`,
    user: topic.trim() ? `Aihe tai teema: ${topic}` : 'Valitse lukiolaiselle sopiva ajankohtainen aihe.',
  });
  const j = parseJson<{ task?: string; material?: string }>(out);
  if (!j.task?.trim()) throw new Error('Tekoäly ei tehnyt tehtävää. Yritä uudelleen.');
  return { task: String(j.task).trim(), material: String(j.material ?? '').trim() };
}

export interface Graded extends Omit<HResult, 'at' | 'answer'> {
  kivet: { front: string; back: string }[];
}

export async function gradeAnswer(h: Harjoitus, signal?: AbortSignal): Promise<Graded> {
  const k = KINDS[h.kind];
  const out = await ask({
    signal,
    json: true,
    maxTokens: 6000,
    system: `Olet kokenut ylioppilastutkinnon sensori ja arvioit lukiolaisen harjoitusvastauksen: ${k.label}.
Arvioi reilusti ja YO-kokeen tasolla: älä anna täysiä pisteitä keskinkertaisesta vastauksesta, mutta huomaa myös onnistumiset.
Pisteet yhteensä 0–${h.max}. Jaa pisteet näille osa-alueille (osien maksimit yhteensä ${h.max}): ${k.criteria.join('; ')}.
Palaute suomeksi${h.kind === 'en' ? ' (lainaukset vastauksesta saavat olla englanniksi)' : ''}, puhuttele opiskelijaa sinä-muodossa. Ole konkreettinen: lainaa vastauksesta lyhyesti, mitä tarkoitat.
"good": 1–3 asiaa, jotka onnistuivat. "fix": 1–3 tärkeintä parannusta seuraavaan kertaan.
"kivet" = kompastuskivet kertauskorteiksi (0–4 kpl): toistuvia tai periaatteellisia virheitä (esim. rakenne, väite ilman perustelua, kielioppivirhe, puuttuva analyysikäsite). Kortin etupuoli on kysymys, jonka opiskelija voi kysyä itseltään ennen seuraavaa vastausta, takapuoli lyhyt oikea tapa esimerkin kanssa. Älä tee kortteja yksittäisistä kirjoitusvirheistä.
Vastaa vain JSONina: {"points": n, "criteria": [{"name": "osa-alue", "points": n, "max": n, "comment": "lyhyt perustelu"}], "feedback": "2–4 virkkeen yleisarvio", "good": ["…"], "fix": ["…"], "kivet": [{"front": "…", "back": "…"}]}`,
    user: `Tehtävä:\n${h.task || '(ei tehtävänantoa)'}${h.material ? `\n\nAineisto:\n${h.material.slice(0, 12000)}` : ''}\n\nOpiskelijan vastaus (${countChars(h.answer).chars} merkkiä):\n${h.answer}`,
  });
  const j = parseJson<Partial<Graded>>(out);
  const num = (x: unknown, hi: number) => Math.max(0, Math.min(hi, Math.round(Number(x) * 2) / 2 || 0));
  const criteria = (Array.isArray(j.criteria) ? j.criteria : [])
    .filter((c) => c && typeof c.name === 'string')
    .map((c) => ({ name: c.name, max: num(c.max, h.max), points: 0, comment: String(c.comment ?? '') }))
    .map((c, i) => ({ ...c, points: num((j.criteria as Criterion[])[i].points, c.max || h.max) }));
  const sum = criteria.reduce((a, c) => a + c.points, 0);
  const list = (x: unknown) => (Array.isArray(x) ? x.map(String).filter((s) => s.trim()) : []);
  return {
    points: num(criteria.length ? sum : j.points, h.max),
    max: h.max,
    criteria,
    feedback: String(j.feedback ?? '').trim(),
    good: list(j.good),
    fix: list(j.fix),
    kivet: (Array.isArray(j.kivet) ? j.kivet : []).filter((c) => c && String(c.front ?? '').trim() && String(c.back ?? '').trim()).map((c) => ({ front: String(c.front), back: String(c.back) })),
  };
}
