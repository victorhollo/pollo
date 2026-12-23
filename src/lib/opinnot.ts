// Opinnot: opintopisteet, suunnitelma jaksoittain, päättöarvosanan arvio ja YO-kokeiden kokoonpano.
// Säännöt: lukion oppimäärä 150 op, pakolliset 94 op (lyhyt matematiikka) tai 102 op (pitkä),
// valtakunnallisia valinnaisia vähintään 20 op. Oppiaineen arvosana on pakollisten ja valtakunnallisten
// valinnaisten moduulien opintopisteillä painotettu keskiarvo.
import type { Data, Grade, Module, Subject } from './db';
import { nextJakso, parseJakso } from './db';
import { LOPS } from './lops';
import { examsOf, type YoExam } from './yo';

export const OPPIMAARA = 150;
export const VALINNAISET_MIN = 20;
/** Paikallisen (koulun oman) moduulin laajuus, kun sitä ei tiedetä. */
export const PAIKALLINEN_OP = 2;

export type Laji = 'pakollinen' | 'valtakunnallinen' | 'paikallinen';
export type Tila = 'suoritettu' | 'hylatty' | 'kesken' | 'odottaa' | 'tuleva';

export interface ModInfo {
  m: Module;
  op: number;
  laji: Laji;
  tila: Tila;
}

/** Moduulin laajuus ja laji LOPSista. Haetaan ensin oman oppiaineen alta (MAY1 on sekä MAA:ssa että MAB:ssa). */
export function lopsInfo(subjectCode: string, moduleCode: string): { op: number; laji: Laji } {
  const c = moduleCode.trim().toUpperCase();
  const own = LOPS.find((s) => s.code.toUpperCase() === subjectCode.trim().toUpperCase());
  const hit = own?.modules.find((x) => x[0].toUpperCase() === c) ?? LOPS.flatMap((s) => s.modules).find((x) => x[0].toUpperCase() === c);
  return hit ? { op: hit[3], laji: hit[2] ? 'pakollinen' : 'valtakunnallinen' } : { op: PAIKALLINEN_OP, laji: 'paikallinen' };
}

export const jaksoNum = (k: string) => {
  const { year, n } = parseJakso(k);
  return year * 10 + n;
};
const passed = (g: Grade) => g === 'S' || (typeof g === 'number' && g >= 5);

/** Moduulin tila: arvosana ratkaisee; ilman arvosanaa jakso verrattuna nykyiseen. */
export function tilaOf(m: Module, current?: string): Tila {
  if (m.grade !== undefined) return passed(m.grade) ? 'suoritettu' : 'hylatty';
  if (!m.jakso || !current) return 'kesken';
  const a = jaksoNum(m.jakso), b = jaksoNum(current);
  // puolentoista jakson moduuli on kesken vielä seuraavassakin jaksossa
  const end = m.jatkuu ? jaksoNum(nextJakso(m.jakso)) : a;
  return a > b ? 'tuleva' : end >= b ? 'kesken' : 'odottaa';
}

export function modInfos(d: Data, current?: string): ModInfo[] {
  const subj = new Map(d.subjects.map((s) => [s.id, s]));
  return d.modules.map((m) => ({ m, ...lopsInfo(subj.get(m.subjectId)?.code ?? '', m.code), tila: tilaOf(m, current) }));
}

/** Hylättyjen moduulien sallittu määrä (op) oppiaineen opiskeltujen pakollisten ja valtakunnallisten valinnaisten mukaan. */
export function hylattyRaja(op: number) {
  return op >= 18 ? 6 : op >= 12 ? 4 : op >= 6 ? 2 : 0;
}

export interface AineRivi {
  s: Subject;
  mods: ModInfo[];
  /** suoritettu op (kaikki lajit) */
  done: number;
  /** suunniteltu op yhteensä (kaikki moduulit) */
  planned: number;
  /** opintopisteillä painotettu keskiarvo numeroarvosanoista, paikalliset pois */
  avg: number | null;
  /** arvioon mukaan tulleet op */
  avgOp: number;
  hylatty: number;
  raja: number;
  /** pakolliset LOPS-moduulit, joita ei ole lisätty */
  puuttuu: string[];
}

export function aineittain(d: Data, current?: string): AineRivi[] {
  const all = modInfos(d, current);
  return d.subjects
    .map((s) => {
      const mods = all.filter((x) => x.m.subjectId === s.id).sort((a, b) => a.m.code.localeCompare(b.m.code, 'fi', { numeric: true }));
      const counted = mods.filter((x) => x.laji !== 'paikallinen' && x.m.grade !== undefined);
      const num = counted.filter((x) => typeof x.m.grade === 'number');
      const avgOp = num.reduce((t, x) => t + x.op, 0);
      const avg = avgOp ? num.reduce((t, x) => t + x.op * (x.m.grade as number), 0) / avgOp : null;
      const lops = LOPS.find((l) => l.code.toUpperCase() === s.code.toUpperCase());
      const have = new Set(mods.map((x) => x.m.code.toUpperCase()));
      const missing = lops ? lops.modules.filter((x) => x[2] && !have.has(x[0].toUpperCase())) : [];
      return {
        s,
        mods,
        done: mods.filter((x) => x.tila === 'suoritettu').reduce((t, x) => t + x.op, 0),
        planned: mods.reduce((t, x) => t + x.op, 0),
        avg,
        avgOp,
        hylatty: counted.filter((x) => x.tila === 'hylatty').reduce((t, x) => t + x.op, 0),
        // raja lasketaan aineen koko laajuudesta: suunnitellut ja vielä lisäämättömät pakolliset mukaan
        raja: hylattyRaja(mods.filter((x) => x.laji !== 'paikallinen').reduce((t, x) => t + x.op, 0) + missing.reduce((t, x) => t + x[3], 0)),
        puuttuu: missing.map((x) => x[0]),
      };
    })
    .filter((r) => r.mods.length)
    .sort((a, b) => b.planned - a.planned || a.s.code.localeCompare(b.s.code, 'fi'));
}

export interface Yhteensa {
  done: number;
  planned: number;
  pakolliset: { done: number; target: number };
  valtakunnalliset: { done: number; planned: number };
  paikalliset: { done: number; planned: number };
}

export function yhteensa(d: Data, current?: string): Yhteensa {
  const all = modInfos(d, current);
  const sum = (xs: ModInfo[]) => xs.reduce((t, x) => t + x.op, 0);
  const ok = all.filter((x) => x.tila === 'suoritettu');
  const pitka = d.subjects.some((s) => s.code.toUpperCase() === 'MAA');
  return {
    done: sum(ok),
    planned: sum(all.filter((x) => x.tila !== 'hylatty')),
    pakolliset: { done: sum(ok.filter((x) => x.laji === 'pakollinen')), target: pitka ? 102 : 94 },
    valtakunnalliset: { done: sum(ok.filter((x) => x.laji === 'valtakunnallinen')), planned: sum(all.filter((x) => x.laji === 'valtakunnallinen' && x.tila !== 'hylatty')) },
    paikalliset: { done: sum(ok.filter((x) => x.laji === 'paikallinen')), planned: sum(all.filter((x) => x.laji === 'paikallinen' && x.tila !== 'hylatty')) },
  };
}

/** Suunnitelma: lukuvuodet × 5 jaksoa. Vähintään kolme vuotta lukion alusta, lisää jos moduuleja on myöhemmin. */
export function suunnitelma(d: Data, current?: string) {
  const all = modInfos(d, current);
  const years = all.map((x) => x.m.jakso).filter((k): k is string => !!k).map((k) => parseJakso(k).year);
  const cur = current ? parseJakso(current).year : new Date().getFullYear();
  const start = d.settings.startYear ?? Math.min(cur, ...years);
  const last = Math.max(start + 2, ...years);
  const rows = [];
  for (let y = start; y <= last; y++) {
    rows.push({
      year: y,
      jaksot: [1, 2, 3, 4, 5].map((n) => {
        const key = `${y}-${n}`;
        const mods = all.filter((x) => x.m.jakso === key).sort((a, b) => a.m.code.localeCompare(b.m.code, 'fi', { numeric: true }));
        return { key, mods, op: mods.reduce((t, x) => t + x.op, 0) };
      }),
    });
  }
  return { rows, ilman: all.filter((x) => !x.m.jakso) };
}

/* ---------- YO-kokoonpano ---------- */

export type YoRyhma = 'äidinkieli' | 'matematiikka' | 'toinen kotimainen' | 'vieras kieli' | 'reaali';
const RYHMA: Record<YoExam, YoRyhma> = { 'ai-l': 'äidinkieli', 'ai-k': 'äidinkieli', ma: 'matematiikka', k2: 'toinen kotimainen', a: 'vieras kieli', b: 'vieras kieli', r1: 'reaali', r2: 'reaali' };

export const ryhmaOf = (code: string): YoRyhma | null => {
  const e = examsOf(code)[0];
  return e ? RYHMA[e] : null;
};
/** Vaativampi koe: pitkä matematiikka, A-tason vieras kieli tai A-tason toinen kotimainen. */
export const vaativampi = (code: string) => {
  const c = code.trim().toUpperCase();
  return c === 'MAA' || /^(RUA|FIA)$/.test(c) || examsOf(c)[0] === 'a';
};

export interface YoCheck {
  ok: boolean;
  text: string;
  hint?: string;
}

/** Tarkistaa valitut YO-kokeet (aineet, joille on merkitty kirjoituskerta). */
export function yoKokoonpano(d: Data): { kokeet: Subject[]; checks: YoCheck[]; ehdolla: Subject[] } {
  const kokeet = d.subjects.filter((s) => s.yo && ryhmaOf(s.code));
  const ryhmat = new Set(kokeet.map((s) => ryhmaOf(s.code)));
  const muut = (['matematiikka', 'toinen kotimainen', 'vieras kieli', 'reaali'] as YoRyhma[]).filter((r) => ryhmat.has(r));
  const puuttuvat = (['matematiikka', 'toinen kotimainen', 'vieras kieli', 'reaali'] as YoRyhma[]).filter((r) => !ryhmat.has(r));
  const n = kokeet.length;
  return {
    kokeet,
    ehdolla: d.subjects.filter((s) => !s.yo && ryhmaOf(s.code)),
    checks: [
      { ok: n >= 5, text: `Vähintään 5 koetta (nyt ${n})`, hint: n < 5 ? `Lisää vielä ${5 - n}.` : undefined },
      { ok: ryhmat.has('äidinkieli'), text: 'Äidinkieli on mukana', hint: ryhmat.has('äidinkieli') ? undefined : 'Äidinkieli on kaikille pakollinen.' },
      { ok: muut.length >= 3, text: `Muut kokeet vähintään kolmesta ryhmästä (nyt ${muut.length})`, hint: muut.length < 3 ? `Ryhmiä puuttuu: ${puuttuvat.join(', ')}.` : undefined },
      { ok: kokeet.some((s) => vaativampi(s.code)), text: 'Yksi vaativampi koe', hint: kokeet.some((s) => vaativampi(s.code)) ? undefined : 'Pitkä matematiikka, A-englanti tai muu A-kieli tai A-ruotsi.' },
    ],
  };
}
