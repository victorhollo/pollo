// Kahden laitteen tilan yhdistäminen (tämä laite + Driven kopio). Ei selainrajapintoja.
// Tietue kerrallaan uudempi voittaa (moduulin harjoitussuunnitelma työ kerrallaan, ks. mergePlans). Jos sama sivu on muuttunut molemmilla edellisen synkan jälkeen,
// häviävä sisältö tallentuu sivun versiohistoriaan, joten mitään ei katoa.
import { LISTS, pruneList, recKey, type Data, type Key, type Laskukoe, type Module, type Page, type Palautus, type Stamps, type Suunnitelma, type SuunnitelmaTyo, type SyncData, type Version } from './db';
import { carryOver, mergeTyo, tyoAika, unionPois, withPois } from './suunnitelma';

export interface Snap extends SyncData {
  app: 'pollo';
  v: 1;
  at: number;
}
type Rec = Record<string, unknown>;

/** Poistomerkintä unohdetaan puolen vuoden jälkeen. */
const FORGET = 180 * 864e5;

export interface Merged {
  snap: Snap;
  conflicts: number;
}

/** Asetuksen aika tällä laitteella (ks. stampSettings). Vanhan version asetuksella ei ole omaa aikaa: 0. Puuttuva häviää aina. */
function settingTime(x: SyncData, f: string): number {
  const v = x.data.settings as Rec | undefined, own = x.stamps.settings?.[f];
  if (own !== undefined) return own;
  if (v?.[f] === undefined) return -Infinity;
  // vanha versio: muu koulu ilman lukion alkuvuotta on uuden laitteen ensivastaus, ei lukiolaisen vaihtama asetus
  return f === 'taso' && v.taso !== 'lukio' && v.startYear === undefined ? -(x.stamps.settings?.s || 1) : 0;
}

/** Asetukset kentittäin: uudempi voittaa. Näin toisen laitteen yksi valinta ei korvaa muita asetuksia. */
export function mergeSettings(a: SyncData, b: SyncData): { settings: Rec; stamps: Record<string, number> } {
  const sa = a.stamps.settings?.s ?? 0, sb = b.stamps.settings?.s ?? 0;
  const lukio = (x: SyncData): SyncData => {
    const v = (x.data.settings ?? {}) as Rec;
    // vanhoilta käyttäjiltä puuttuu koulutaso: alkuvuosi tarkoittaa lukiota (ks. tasoOf)
    return v.taso === undefined && v.startYear !== undefined && x.stamps.settings?.taso === undefined ? { ...x, data: { ...x.data, settings: { ...v, taso: 'lukio' } } } : x;
  };
  const la = lukio(a), lb = lukio(b);
  const va = (la.data.settings ?? {}) as Rec, vb = (lb.data.settings ?? {}) as Rec;
  const settings: Rec = {}, stamps: Record<string, number> = {};
  const fields = new Set([va, vb, a.stamps.settings ?? {}, b.stamps.settings ?? {}].flatMap((o) => Object.keys(o)));
  fields.delete('s');
  // aakkosjärjestys: sama tulos samassa järjestyksessä joka laitteella, ettei synkka lähetä samaa uudelleen
  for (const f of [...fields].sort()) {
    const ta = settingTime(la, f), tb = settingTime(lb, f);
    const v = tb > ta || (tb === ta && sb > sa) ? vb[f] : va[f];
    if (v !== undefined) settings[f] = v;
    const t = Math.max(ta, tb);
    if (t && t !== -Infinity) stamps[f] = t;
  }
  if (Math.max(sa, sb)) stamps.s = Math.max(sa, sb);
  return { settings, stamps };
}

/**
 * Saman suunnitelman työt kahdelta laitteelta yhteen järjestykseen. Molemmilla olevat ovat samassa järjestyksessä
 * (töitä vain lisätään ja poistetaan). Vain toisella oleva tulee sen työn perään, jonka perässä se on omalla
 * laitteellaan; saman kohdan uudet lomitetaan ajan mukaan. Tulos ei riipu siitä, kumpi laite on `a`.
 */
function order(a: SuunnitelmaTyo[], b: SuunnitelmaTyo[]): string[] {
  const inA = new Set(a.map((t) => t.id)), inB = new Set(b.map((t) => t.id));
  const ca = a.filter((t) => inB.has(t.id)).map((t) => t.id), cb = b.filter((t) => inA.has(t.id)).map((t) => t.id);
  const ka = ca.join(' '), kb = cb.join(' ');
  const base = ka >= kb ? ca : cb;
  const gaps = (list: SuunnitelmaTyo[], other: Set<string>) => {
    const g = new Map<string, SuunnitelmaTyo[]>();
    let at = '';
    for (const t of list) {
      if (other.has(t.id)) at = t.id;
      else g.set(at, [...(g.get(at) ?? []), t]);
    }
    return g;
  };
  const ga = gaps(a, inB), gb = gaps(b, inA);
  const before = (x: SuunnitelmaTyo, y: SuunnitelmaTyo) => tyoAika(x) - tyoAika(y) || (x.id < y.id ? -1 : 1);
  const lomita = (x: SuunnitelmaTyo[] = [], y: SuunnitelmaTyo[] = []) => {
    const out: string[] = [];
    let i = 0, j = 0;
    while (i < x.length || j < y.length) out.push(j >= y.length || (i < x.length && before(x[i], y[j]) < 0) ? x[i++].id : y[j++].id);
    return out;
  };
  return ['', ...base].flatMap((id) => [...(id ? [id] : []), ...lomita(ga.get(id), gb.get(id))]);
}

/**
 * Kahden laitteen harjoitussuunnitelma. Sama suunnitelma (sama `at`) yhdistetään työ kerrallaan: uudempi työ
 * voittaa (mergeTyo), ja tarkoituksella poistettu (undoResult, carryOver) ei palaa. Jos suunnitelma on tehty
 * uudelleen toisella laitteella, uudemman rakenne voittaa ja toisen tulokset siirtyvät kuten "Tee uudelleen":ssa.
 * Suunnitelmaa ei voi poistaa sovelluksesta, joten jos se on vain toisella, se säilyy.
 * Tulos on sama kummassakin järjestyksessä, eikä toinen yhdistäminen muuta mitään.
 */
export function mergePlans(a: Suunnitelma | undefined, b: Suunnitelma | undefined): Suunnitelma | undefined {
  if (!a || !b) return a ?? b;
  if (a.at !== b.at) return a.at > b.at ? carryOver(b, a) : carryOver(a, b);
  const ma = new Map(a.tyot.map((t) => [t.id, t])), mb = new Map(b.tyot.map((t) => [t.id, t]));
  const tyot = order(a.tyot, b.tyot).map((id) => {
    const x = ma.get(id), y = mb.get(id);
    return x && y ? mergeTyo(x, y) : (x ?? y)!;
  });
  // koepäivä korjautuu joka tapauksessa moduulin koepäivän mukaan (needsSpread), tässä vain sama valinta molemmilla
  return withPois({ at: a.at, exam: a.exam > b.exam ? a.exam : b.exam, tyot: [] }, unionPois(a.poistetut, b.poistetut), tyot);
}

const planKey = (s: Suunnitelma | undefined) => (s ? JSON.stringify([s.at, s.exam, s.tyot, unionPois(s.poistetut, undefined)]) : '');

/** Sama valinta kummallakin laitteella: suurempi avain voittaa. */
const isompi = <T>(a: T, b: T, key: (x: T) => number): T => key(a) - key(b) > 0 || (key(a) === key(b) && JSON.stringify(a) >= JSON.stringify(b)) ? a : b;

/** Laskukoe: palautettu voittaa kesken olevan, kesken olevan vastaukset yhdistetään tehtävä kerrallaan. Eri kokeista jää myöhemmin aloitettu. */
export function mergeKoe(a: Laskukoe | undefined, b: Laskukoe | undefined): Laskukoe | undefined {
  if (!a || !b) return a ?? b;
  if (a.id !== b.id) return isompi(a, b, (k) => k.alku);
  if (!a.palautettu !== !b.palautettu) return a.palautettu ? a : b;
  const voittaja = isompi(a, b, (k) => -(k.palautettu ?? 0)), toinen = voittaja === a ? b : a;
  return {
    ...voittaja,
    tehtavat: voittaja.tehtavat.map((t, i) => {
      const o = toinen.tehtavat[i];
      if (!o) return t;
      const x = isompi(t, o, (y) => y.muokattu ?? 0), y = x === t ? o : t;
      const tulos = x.tulos ?? y.tulos, kirjattu = x.kirjattu ?? y.kirjattu;
      return { ...x, ...(tulos && { tulos }), ...(kirjattu && { kirjattu }) };
    }),
  };
}

/** Kokeen palautus: viimeksi muokattu voittaa, mutta suunnitelmaan kirjattu pysyy kirjattuna. */
export function mergePalautus(a: Palautus | undefined, b: Palautus | undefined): Palautus | undefined {
  if (!a || !b) return a ?? b;
  const x = isompi(a, b, (p) => p.muutettu ?? p.at), y = x === a ? b : a;
  return { ...x, tehtavat: x.tehtavat.map((t) => {
    const k = t.kirjattu ?? y.tehtavat.find((o) => o.id === t.id)?.kirjattu;
    return k && !t.kirjattu ? { ...t, kirjattu: k } : t;
  }) };
}

/** Moduulin muut kentät tulevat uudemmasta kuten ennen, harjoitussuunnitelma yhdistetään. Ennallaan oleva pysyy samana oliona. */
function withPlan(win: Rec, lose: Rec): Rec {
  const w = win as unknown as Module, l = lose as unknown as Module;
  const plan = mergePlans(w.suunnitelma, l.suunnitelma);
  const koe = mergeKoe(w.laskukoe, l.laskukoe), pal = mergePalautus(w.palautus, l.palautus);
  const uusi: Partial<Module> = {
    ...(planKey(plan) !== planKey(w.suunnitelma) && { suunnitelma: plan }),
    ...(JSON.stringify(koe) !== JSON.stringify(w.laskukoe) && { laskukoe: koe }),
    ...(JSON.stringify(pal) !== JSON.stringify(w.palautus) && { palautus: pal }),
  };
  return Object.keys(uusi).length ? { ...win, ...uusi } : win;
}

/**
 * `a` on tämä laite (voittaa tasapelit), `b` Driven kopio.
 * `base`: sivun muokkausaika edellisen onnistuneen synkan jälkeen (ristiriidan tunnistukseen).
 */
export function mergeSnaps(a: SyncData, b: SyncData, base: Record<string, number>, now: number, newId: () => string): Merged {
  const data = { settings: {} } as Record<string, unknown>;
  const stamps: Stamps = {};
  const gone: Stamps = {};
  const lost: Version[] = [];
  for (const k of LISTS) {
    const sa = a.stamps[k] ?? {}, sb = b.stamps[k] ?? {}, ga = a.gone[k] ?? {}, gb = b.gone[k] ?? {};
    const st: Record<string, number> = (stamps[k] = {});
    const gn: Record<string, number> = (gone[k] = {});
    const t = (r: Rec, s: Record<string, number>, id: string) => Math.max(s[id] ?? 0, k === 'pages' ? (r.updated as number) : 0);
    const la = (a.data[k] ?? []) as unknown as Rec[], lb = (b.data[k] ?? []) as unknown as Rec[];
    const mb = new Map(lb.map((r) => [recKey(k, r), r]));
    const out: Rec[] = [];
    const keep = (r: Rec, id: string, time: number) => {
      const g = Math.max(ga[id] ?? 0, gb[id] ?? 0);
      if (g && g >= time) return void (gn[id] = g);
      out.push(r);
      if (time) st[id] = time;
    };
    for (const ra of la) {
      const id = recKey(k, ra);
      const rb = mb.get(id);
      mb.delete(id);
      const ta = t(ra, sa, id);
      if (!rb) {
        keep(ra, id, ta);
        continue;
      }
      const tb = t(rb, sb, id);
      let win = tb > ta ? rb : ra;
      const lose = win === ra ? rb : ra;
      if (k === 'pages') {
        const pw = win as unknown as Page, pl = lose as unknown as Page, b0 = base[id] ?? 0;
        if ((pw.body !== pl.body || pw.title !== pl.title) && pw.updated > b0 && pl.updated > b0 && (pl.body.trim() || pl.title.trim()))
          lost.push({ id: newId(), pageId: id, at: pl.updated, saved: now, title: pl.title, body: pl.body, why: 'synkka' });
      }
      // harjoitussuunnitelma työ kerrallaan, ettei toisen laitteen tulos katoa
      if (k === 'modules') win = withPlan(win, lose);
      keep(win, id, Math.max(ta, tb));
    }
    for (const [id, rb] of mb) keep(rb, id, t(rb, sb, id));
    const have = new Set(out.map((r) => recKey(k, r)));
    for (const g of [ga, gb]) for (const [id, time] of Object.entries(g)) if (!have.has(id) && now - time < FORGET) gn[id] = Math.max(gn[id] ?? 0, time);
    data[k] = out;
  }
  if (lost.length) {
    data.versions = [...(data.versions as Version[]), ...lost];
    for (const v of lost) stamps.versions![v.id] = now;
  }
  data.versions = pruneList(data.versions as Version[], now);

  const s = mergeSettings(a, b);
  data.settings = s.settings;
  if (Object.keys(s.stamps).length) stamps.settings = s.stamps;

  return { snap: { app: 'pollo', v: 1, at: now, data: data as unknown as Data, stamps, gone }, conflicts: lost.length };
}

/** Toiko yhdistäminen tälle laitteelle jotain uutta? (Voittaneet tietueet ovat samoja olioita kuin ennen.) */
export function changedFor(mine: SyncData, merged: SyncData): boolean {
  if (JSON.stringify(mine.data.settings) !== JSON.stringify(merged.data.settings)) return true;
  return LISTS.some((k: Key & (typeof LISTS)[number]) => {
    const x = mine.data[k] as unknown[], y = merged.data[k] as unknown[];
    return x.length !== y.length || y.some((r, i) => r !== x[i]);
  });
}
