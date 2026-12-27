// Kokeen palautus: opettajan palauttama koe tehtävittäin. Pisteet, aihe ja menetettyjen pisteiden syy;
// väärin menneestä kortti ja palaava tehtävä harjoitussuunnitelmaan. Ei tekoälyä, sopii jokaiseen aineeseen.
import { addPage, getData, livePages, uid, type Palautus, type PalautusSyy, type PalautusTehtava, type Suunnitelma, type SuunnitelmaTyo } from './db';

export const SYYT: [PalautusSyy, string][] = [
  ['huolimaton', 'Huolimattomuus'],
  ['menetelma', 'En osannut menetelmää'],
  ['aika', 'Aika loppui'],
  ['tehtavananto', 'Tehtävänanto jäi väärin ymmärretyksi'],
];
export const SYY_NIMI = Object.fromEntries(SYYT) as Record<PalautusSyy, string>;

/** Yksi konkreettinen ehdotus suurimpaan syyhyn. */
export const EHDOTUS: Record<PalautusSyy, string> = {
  huolimaton: 'Jätä kokeen loppuun 10 minuuttia tarkistukseen. Lue jokainen vastaus kysymystä vasten ja katso luvut, merkit ja yksiköt.',
  menetelma: 'Tee näistä aiheista kortit ja harjoittele samaa tehtävätyyppiä uudelleen muutaman päivän välein ennen seuraavaa koetta.',
  aika: 'Harjoittele kellon kanssa. Kokeessa tee ensin tehtävät, jotka osaat, ja palaa vaikeisiin lopuksi.',
  tehtavananto: 'Alleviivaa tehtävänannosta, mitä kysytään. Kirjoita se omin sanoin ennen kuin aloitat vastauksen.',
};

/** Tehtäviä enintään näin monta. */
export const MAX_TEHTAVIA = 40;

export const tyhjaTehtava = (id: () => string = uid): PalautusTehtava => ({ id: id() });

/** Uusi palautus, jossa on n tyhjää tehtävää. */
export function uusiPalautus(n: number, now = Date.now(), id: () => string = uid): Palautus {
  const k = Math.min(MAX_TEHTAVIA, Math.max(1, Math.round(n) || 1));
  return { at: now, tehtavat: Array.from({ length: k }, () => tyhjaTehtava(id)) };
}

/** Pisteet tekstistä: pilkku tai piste desimaalina (kesken kirjoitettu "4," on 4). Tyhjä = undefined, kelvoton = null. */
export function luePisteet(s: string): number | undefined | null {
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  if (!/^\d+(\.\d*)?$/.test(t) || t.length > 8) return null;
  return Number(t);
}

export const fmtPisteet = (n: number | undefined) => (n === undefined ? '' : String(Math.round(n * 100) / 100).replace('.', ','));

/** Menetetyt pisteet: vain kun sekä saadut että maksimi on kirjoitettu. */
export const menetetty = (t: PalautusTehtava) => (t.p !== undefined && t.max !== undefined && t.max > t.p ? t.max - t.p : 0);

export interface Yhteenveto {
  saatu: number;
  max: number;
  /** prosentti kokonaislukuna, tai null kun maksimeja ei ole */
  pct: number | null;
  /** menetetyt pisteet syittäin, suurin ensin; vain syyt, joista on menetetty pisteitä */
  syyt: { syy: PalautusSyy; pisteet: number }[];
  /** menetetyt pisteet, joille ei ole valittu syytä */
  ilmanSyyta: number;
  suurin?: PalautusSyy;
}

export function yhteenveto(tehtavat: PalautusTehtava[]): Yhteenveto {
  let saatu = 0, max = 0, ilmanSyyta = 0;
  const per = new Map<PalautusSyy, number>();
  for (const t of tehtavat) {
    if (t.max === undefined) continue;
    max += t.max;
    saatu += Math.min(t.p ?? 0, t.max);
    const l = menetetty(t);
    if (!l) continue;
    if (t.syy) per.set(t.syy, (per.get(t.syy) ?? 0) + l);
    else ilmanSyyta += l;
  }
  // tasapelissä listan järjestys (SYYT)
  const syyt = SYYT.flatMap(([s]) => (per.get(s) ? [{ syy: s, pisteet: per.get(s)! }] : [])).sort((a, b) => b.pisteet - a.pisteet);
  const r = (x: number) => Math.round(x * 100) / 100;
  return { saatu: r(saatu), max: r(max), pct: max > 0 ? Math.round((saatu / max) * 100) : null, syyt: syyt.map((x) => ({ ...x, pisteet: r(x.pisteet) })), ilmanSyyta: r(ilmanSyyta), ...(syyt[0] && { suurin: syyt[0].syy }) };
}

const norm = (x: string) => x.toLocaleLowerCase('fi').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Aiheet ja tehtävätyypit suunnitelmasta valittaviksi, kumpikin kerran. */
export function aiheVaihtoehdot(s: Suunnitelma | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of s?.tyot ?? []) {
    for (const x of t.kind === 'laske' ? [t.aihe, t.text] : [t.aihe]) {
      const k = norm(x);
      if (k && !seen.has(k)) (seen.add(k), out.push(x));
    }
  }
  return out;
}

/** Suunnitelman työ, joka vastaa aihetta: ensin sama tehtävätyyppi, sitten sama aihe. */
export function vastaava(s: Suunnitelma | undefined, aihe: string): SuunnitelmaTyo | undefined {
  const k = norm(aihe);
  if (!k || !s) return;
  const laske = s.tyot.filter((t) => t.kind === 'laske');
  return laske.find((t) => norm(t.text) === k) ?? s.tyot.find((t) => norm(t.aihe) === k);
}

/** Palaava harjoitus väärin menneestä tehtävästä. Vapaa aihe on itse tehtävätyyppi. */
export function paluuTyo(s: Suunnitelma, t: PalautusTehtava, id: string, today: string, now: number): SuunnitelmaTyo {
  const aihe = (t.aihe ?? '').trim();
  const v = vastaava(s, aihe);
  const tyyppi = v?.kind === 'laske' ? v : undefined;
  return {
    id,
    day: today,
    kind: 'laske',
    aihe: v?.aihe ?? aihe,
    text: tyyppi?.text ?? aihe,
    taso: 0,
    ...(v?.pageId && { pageId: v.pageId }),
    muutettu: now,
  };
}

/** Voiko tehtävän kirjata harjoitukseen: menetti pisteitä, aihe on, ei kirjattu jo. */
export const kirjattava = (t: PalautusTehtava) => menetetty(t) > 0 && !!t.aihe?.trim() && !t.kirjattu;

/**
 * Tehtävän kirjaus suunnitelmaan täsmälleen kerran: uusi työ ja merkintä samaan tallennukseen.
 * null, jos suunnitelmaa ei ole tai tehtävää ei voi kirjata.
 */
export function kirjaus(p: Palautus, tehtavaId: string, s: Suunnitelma | undefined, today: string, now: number, id: () => string = uid): { palautus: Palautus; suunnitelma: Suunnitelma; tyoId: string } | null {
  const t = p.tehtavat.find((x) => x.id === tehtavaId);
  if (!s || !t || !kirjattava(t)) return null;
  const tyo = paluuTyo(s, t, id(), today, now);
  return {
    palautus: { ...p, muutettu: now, tehtavat: p.tehtavat.map((x) => (x.id === tehtavaId ? { ...x, kirjattu: tyo.id } : x)) },
    suunnitelma: { ...s, tyot: [...s.tyot, tyo] },
    tyoId: tyo.id,
  };
}

/** Tehtävän muutos; undefined-arvo poistaa kentän. */
export function muutaTehtava(p: Palautus, id: string, patch: Partial<Omit<PalautusTehtava, 'id'>>, now = Date.now()): Palautus {
  return {
    ...p,
    muutettu: now,
    tehtavat: p.tehtavat.map((t) => {
      if (t.id !== id) return t;
      const n = { ...t, ...patch } as Record<string, unknown>;
      for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k];
      return n as unknown as PalautusTehtava;
    }),
  };
}

export const KORTTISIVU = 'Kokeen palautus';

/** Sivu, jolle väärin menneen kortti tehdään: aiheen oma sivu suunnitelmasta, muuten moduulin "Kokeen palautus" -sivu (tehdään tarvittaessa). */
export function korttiSivu(moduleId: string, pageId?: string): string {
  const pages = livePages(getData()).filter((p) => p.moduleId === moduleId);
  const own = pageId && pages.find((p) => p.id === pageId);
  if (own) return own.id;
  const have = pages.find((p) => p.type === 'muistiinpano' && p.title === KORTTISIVU);
  return (have ?? addPage({ moduleId, type: 'muistiinpano', title: KORTTISIVU })).id;
}
