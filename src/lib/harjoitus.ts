// Vastausharjoitus: tehtävä, oma vastaus ja tekoälyn arvio YO-kriteereillä. Sivun teksti on JSON,
// jotta versiohistoria, synkka, roskakori ja vienti toimivat kuten muillakin sivuilla.
import { ask, lukuna, parseJson } from './ai';
import { ASTEIKOT, lahin, merkkiraja, reaaliVahennys, REAALI } from './ytl';

export type HKind = 'lukutaito' | 'lukutaito2' | 'kirjoitustaito' | 'en' | 'enb' | 'enb1' | 'aloitus' | 'analyysi' | 'reaali' | 'reaali30';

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
  rev?: boolean; // korjattu versio edellisestä arvioidusta vastauksesta
}
export interface Model {
  text: string;
  notes: string[]; // mitä mallivastaus tekee toisin kuin opiskelijan vastaus
  at: number;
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
  base?: number; // korjattavan arvion aika (at), kun vastausta parannetaan palautteen perusteella
  model?: Model;
}

/** len = sallittu pituus merkkeinä ilman välilyöntejä ja rivinvaihtoja, over = YO-kokeen vähennys ylityksestä. */
export const KINDS: Record<HKind, { label: string; max: number; time: number; criteria: string[]; lang?: boolean; len?: [number, number]; over?: number }> = {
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
  // vieraat kielet (YTL:n koekohtaiset määräykset): pitkässä yksi teksti 99 p, lyhyessä lyhyt 33 p ja pidempi 66 p
  en: { label: 'Vieras kieli, pitkä: kirjoitustehtävä (99 p)', max: 99, time: 90, lang: true, len: [700, 1300], over: 9, criteria: ['Viestinnällisyys', 'Sisältö ja aiheen käsittely', 'Tekstilajin mukainen rakenne', 'Kielen laajuus', 'Oikeakielisyys'] },
  enb: { label: 'Vieras kieli, lyhyt: pidempi teksti (66 p)', max: 66, time: 45, lang: true, len: [300, 450], over: 6, criteria: ['Viestinnällisyys', 'Tehtävänanto ja aiheen käsittely', 'Kielen laajuus ja tarkkuus'] },
  enb1: { label: 'Vieras kieli, lyhyt: lyhyt viesti (33 p)', max: 33, time: 20, lang: true, len: [160, 240], over: 3, criteria: ['Viestinnällisyys', 'Tehtävänanto ja aiheen käsittely', 'Kielen laajuus ja tarkkuus'] },
  aloitus: { label: 'Lyhyt: aloituskappale', max: 6, time: 10, criteria: ['Kiinnostavuus ja aiheeseen johdattelu', 'Näkökulma tai pääväite', 'Kieli'] },
  analyysi: { label: 'Lyhyt: analyysikappale', max: 6, time: 15, criteria: ['Väite', 'Esimerkki aineistosta', 'Tulkinta ja analyysikäsitteet'] },
  // reaaliaineissa tehtävä on 15, 20 tai 30 p
  reaali: { label: 'Reaaliaineen vastaus (20 p)', max: 20, time: 60, criteria: ['Asiatiedot', 'Ymmärrys ja päättely', 'Rakenne ja perustelut'] },
  reaali30: { label: 'Reaaliaineen laaja vastaus (30 p)', max: 30, time: 80, criteria: ['Asiatiedot', 'Ymmärrys ja päättely', 'Aineiston käyttö', 'Rakenne ja perustelut'] },
};

/** Arvaa oppiaineen koodista sopivan harjoituslajin. */
export const kindFor = (code = ''): HKind => {
  const c = code.trim().toUpperCase();
  if (/^(ÄI|AI|S2|SUO)/.test(c)) return 'lukutaito';
  if (/^([A-Z]{2})?B[23]$/.test(c)) return 'enb';
  if (/^(EN|ENG)$|^[A-Z]{2}A$/.test(c)) return 'en';
  return 'reaali';
};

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
  return n > 0 && n <= 99 ? n : null;
}

export const countChars = (s: string) => ({ chars: s.length, bare: s.replace(/\s/g, '').length, words: (s.match(/\S+/g) ?? []).length });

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
    h.model && `<h3>Mallivastaus</h3>${paras(h.model.text)}${h.model.notes.map((n) => `<p>• ${esc(n)}</p>`).join('')}`,
    ...h.results.slice(0, -1).reverse().map((r) => `<h3>Aiempi yritys ${new Date(r.at).toLocaleDateString('fi-FI')}: ${r.points.toLocaleString('fi-FI')}/${r.max} p</h3>${paras(r.answer)}`),
  ]
    .filter(Boolean)
    .join('');
}

/* ---------- tekoäly ---------- */

export async function makeAnswerTask(kind: HKind, topic: string, signal?: AbortSignal): Promise<{ task: string; material: string }> {
  const k = KINDS[kind];
  const en = !!k.lang;
  const out = await ask({
    signal,
    json: true,
    maxTokens: 5000,
    system: `Teet lukiolaiselle ylioppilaskokeen tyylisen harjoitustehtävän: ${k.label}.
${en ? 'Tehtävänanto ja aineisto englanniksi (tai aiheessa mainitulla kielellä).' : 'Kirjoita hyvää, luontevaa suomea.'}
- Tehtävänanto on selkeä ja kertoo, mitä vastauksessa pitää tehdä. Loppuun pistemäärä muodossa (${k.max} p)${k.len ? ` ja pituus: ${k.len[0]}–${k.len[1]} merkkiä ilman välilyöntejä` : kind === 'kirjoitustaito' ? ' ja suositeltu pituus' : ''}.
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

export async function gradeAnswer(h: Harjoitus, signal?: AbortSignal, prev?: HResult): Promise<Graded> {
  const k = KINDS[h.kind];
  const scale = h.kind === 'en' || h.kind === 'enb' || h.kind === 'enb1' ? ASTEIKOT[h.kind] : null;
  const bare = countChars(h.answer).bare;
  const reaali = h.kind === 'reaali' || h.kind === 'reaali30';
  const raja = k.len?.[1] ?? (reaali ? merkkiraja(h.task) : null);
  const before = prev
    ? `\n\nTämä on korjattu versio. Edellinen versio sai ${prev.points}/${prev.max} p (${prev.criteria.map((c) => `${c.name} ${c.points}/${c.max}`).join(', ')}), ja palautteessa pyydettiin: ${prev.fix.join(' ') || '–'}
Arvioi samalla asteikolla kuin edellinen: nosta pisteitä vain, jos vastaus oikeasti parani. Kerro "feedback"-kentän alussa, mikä parani ja mikä ei.\n\nEdellinen versio:\n${prev.answer.slice(0, 12000)}`
    : '';
  const out = await ask({
    signal,
    json: true,
    maxTokens: 6000,
    system: `Olet kokenut ylioppilastutkinnon sensori ja arvioit lukiolaisen harjoitusvastauksen: ${k.label}.
Arvioi reilusti ja YO-kokeen tasolla: älä anna täysiä pisteitä keskinkertaisesta vastauksesta, mutta huomaa myös onnistumiset.
${scale ? `Anna yksi kokonaispistemäärä YTL:n asteikolta. Vain nämä pisteet ovat mahdollisia:
${scale.text}
Kokonaisarvio tehdään ensisijaisesti viestinnällisyyden perusteella, muut osa-alueet täydentävät sitä. Pisteet eivät ole osien summa. Valitse taso, jonka kuvaus sopii koko tekstiin parhaiten; älä korota varmuuden vuoksi.
Arvioi myös jokainen osa-alue samalla asteikolla 0–${scale.max}: ${k.criteria.join('; ')}.
Tehtävänannosta kopioidut virkkeet alentavat tulosta. Kokonaan väärästä aiheesta kirjoitettu teksti saa 0 p.
` : `Pisteet yhteensä 0–${h.max}. Jaa pisteet näille osa-alueille (osien maksimit yhteensä ${h.max}): ${k.criteria.join('; ')}.
`}${reaali ? `${REAALI}\n` : ''}${k.len ? `Ohjepituus on ${k.len[0]}–${k.len[1]} merkkiä ilman välilyöntejä. Liian lyhyestä ei vähennetä erikseen, mutta se ei voi saada parhaita pisteitä.\n` : ''}${raja ? 'Älä vähennä pisteitä liiallisesta pituudesta: sovellus tekee sen itse.\n' : ''}Palaute suomeksi${k.lang ? ' (lainaukset vastauksesta saavat olla englanniksi)' : ''}, puhuttele opiskelijaa sinä-muodossa. Ole konkreettinen: lainaa vastauksesta lyhyesti, mitä tarkoitat.
"good": 1–3 asiaa, jotka onnistuivat. "fix": 1–3 tärkeintä parannusta seuraavaan kertaan.
"kivet" = kompastuskivet kertauskorteiksi (0–4 kpl): toistuvia tai periaatteellisia virheitä (esim. rakenne, väite ilman perustelua, kielioppivirhe, puuttuva analyysikäsite). Kortin etupuoli on kysymys, jonka opiskelija voi kysyä itseltään ennen seuraavaa vastausta, takapuoli lyhyt oikea tapa esimerkin kanssa. Älä tee kortteja yksittäisistä kirjoitusvirheistä.
Vastaa vain JSONina: {"points": n, "criteria": [{"name": "osa-alue", "points": n, "max": n, "comment": "lyhyt perustelu"}], "feedback": "2–4 virkkeen yleisarvio", "good": ["…"], "fix": ["…"], "kivet": [{"front": "…", "back": "…"}]}`,
    user: `Tehtävä:\n${h.task || '(ei tehtävänantoa)'}${h.material ? `\n\nAineisto:\n${h.material.slice(0, 12000)}` : ''}\n\nOpiskelijan vastaus (${bare} merkkiä ilman välilyöntejä):\n${h.answer}${before}`,
  });
  const j = parseJson<Partial<Graded>>(out);
  const num = (x: unknown, hi: number) => Math.max(0, Math.min(hi, Math.round(lukuna(x) * 2) / 2 || 0));
  const criteria = (Array.isArray(j.criteria) ? j.criteria : [])
    .filter((c) => c && typeof c.name === 'string')
    .map((c) => {
      const max = scale ? scale.max : num(c.max, h.max);
      return { name: c.name, max, points: scale ? lahin(scale.points, lukuna(c.points) || 0) : num(c.points, max || h.max), comment: String(c.comment ?? '') };
    });
  const sum = criteria.reduce((a, c) => a + c.points, 0);
  // kielissä kokonaisarvio asteikolta, muissa osien summa; vähennys pituudesta vasta lopuksi
  if (scale ? !Number.isFinite(lukuna(j.points)) : !criteria.length && j.points == null) throw new Error('Tekoäly ei antanut pisteitä. Yritä uudelleen.');
  const raw = scale ? (lahin(scale.points, lukuna(j.points)) * h.max) / scale.max : criteria.length ? sum : lukuna(j.points);
  const cut = !raja || bare <= raja ? 0 : scale ? ((k.over ?? 0) * h.max) / scale.max : reaaliVahennys(h.max, bare, raja);
  const note = cut ? ` Vastaus on ${bare - raja!} merkkiä liian pitkä, joten pisteistä on vähennetty ${num(cut, h.max).toLocaleString('fi-FI')} p kuten YO-kokeessa.` : '';
  const list = (x: unknown) => (Array.isArray(x) ? x.map(String).filter((s) => s.trim()) : []);
  return {
    points: num(num(raw, h.max) - cut, h.max),
    max: h.max,
    criteria,
    feedback: (String(j.feedback ?? '').trim() + note).trim(),
    good: list(j.good),
    fix: list(j.fix),
    kivet: (Array.isArray(j.kivet) ? j.kivet : []).filter((c) => c && String(c.front ?? '').trim() && String(c.back ?? '').trim()).map((c) => ({ front: String(c.front), back: String(c.back) })),
  };
}

/** Tyypillinen pituus mallivastaukselle merkkeinä (ei YTL:n sääntö, vaan suunta tekoälylle). */
const MODEL_LEN: Partial<Record<HKind, string>> = {
  lukutaito: 'noin 3000–4500 merkkiä',
  lukutaito2: 'noin 2000–3000 merkkiä',
  kirjoitustaito: 'noin 4000–6000 merkkiä',
  aloitus: 'yksi kappale, noin 500–800 merkkiä',
  analyysi: 'yksi kappale, noin 600–1000 merkkiä',
  reaali: 'noin 2000–3000 merkkiä',
  reaali30: 'noin 3000–4500 merkkiä',
};

/** Täysiin pisteisiin tähtäävä mallivastaus samaan tehtävään ja vertailu opiskelijan viimeisimpään vastaukseen. */
export async function makeModel(h: Harjoitus, signal?: AbortSignal): Promise<Model> {
  const k = KINDS[h.kind];
  const mine = h.results.at(-1)?.answer || h.answer;
  const out = await ask({
    signal,
    json: true,
    maxTokens: 9000,
    system: `Olet kokenut äidinkielen ja ylioppilaskokeiden opettaja. Kirjoita mallivastaus, joka saisi täydet tai lähes täydet pisteet: ${k.label}.
Osa-alueet, joilla vastaus arvioidaan: ${k.criteria.join('; ')}.
- Noudata tehtävänantoa tarkasti.${h.material ? ' Käytä aineistoa: viittaa siihen ja lainaa lyhyesti, ja tulkitse lainaukset.' : ''}
- Pituus: ${k.len ? `${k.len[0]}–${k.len[1]} merkkiä ilman välilyöntejä` : MODEL_LEN[h.kind] ?? 'YO-vastauksen tavallinen pituus'}.${h.kind === 'kirjoitustaito' ? ' Anna vastaukselle otsikko ensimmäiselle riville.' : ''}
- Kirjoita kuin taitava lukiolainen, ei kuin tutkija: selkeä, luonteva ${k.lang ? 'englanti' : 'suomi'}, kappaleet erotettu tyhjällä rivillä.
${mine.trim() ? '"notes": 3–5 konkreettista asiaa, jotka mallivastaus tekee toisin tai paremmin kuin opiskelijan vastaus (suomeksi, sinä-muodossa, viittaa mallivastauksen kohtaan).' : '"notes": 3–5 asiaa, joihin kannattaa kiinnittää huomiota mallivastauksessa (suomeksi).'}
Vastaa vain JSONina: {"text": "mallivastaus", "notes": ["…"]}`,
    user: `Tehtävä:\n${h.task || '(ei tehtävänantoa)'}${h.material ? `\n\nAineisto:\n${h.material.slice(0, 12000)}` : ''}${mine.trim() ? `\n\nOpiskelijan vastaus:\n${mine.slice(0, 12000)}` : ''}`,
  });
  const j = parseJson<{ text?: string; notes?: unknown }>(out);
  if (!j.text?.trim()) throw new Error('Tekoäly ei kirjoittanut mallivastausta. Yritä uudelleen.');
  return { text: String(j.text).trim(), notes: Array.isArray(j.notes) ? j.notes.map(String).filter((x) => x.trim()) : [], at: Date.now() };
}

/** Lajeittain: viimeisimmät tulokset prosentteina, muutos ja heikoin osa-alue. */
export function kindSummary(rs: HResult[]) {
  const pct = (r: HResult) => (100 * r.points) / (r.max || 1);
  const recent = rs.slice(-3);
  const older = rs.slice(-6, -3);
  const avg = (a: HResult[]) => a.reduce((s, r) => s + pct(r), 0) / a.length;
  const crit = new Map<string, { p: number; m: number }>();
  for (const r of rs.slice(-5)) for (const c of r.criteria) {
    const x = crit.get(c.name) ?? { p: 0, m: 0 };
    crit.set(c.name, { p: x.p + c.points, m: x.m + c.max });
  }
  const weakest = [...crit].filter(([, x]) => x.m > 0).sort((a, b) => a[1].p / a[1].m - b[1].p / b[1].m)[0];
  return {
    now: Math.round(avg(recent)),
    change: older.length ? Math.round(avg(recent) - avg(older)) : null,
    weakest: weakest ? { name: weakest[0], pct: Math.round((100 * weakest[1].p) / weakest[1].m) } : null,
  };
}
