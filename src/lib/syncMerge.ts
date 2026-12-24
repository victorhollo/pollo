// Kahden laitteen tilan yhdistäminen (tämä laite + Driven kopio). Ei selainrajapintoja.
// Tietue kerrallaan uudempi voittaa. Jos sama sivu on muuttunut molemmilla edellisen synkan jälkeen,
// häviävä sisältö tallentuu sivun versiohistoriaan, joten mitään ei katoa.
import { LISTS, pruneList, recKey, type Data, type Key, type Page, type Stamps, type SyncData, type Version } from './db';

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
      const win = tb > ta ? rb : ra, lose = win === ra ? rb : ra;
      if (k === 'pages') {
        const pw = win as unknown as Page, pl = lose as unknown as Page, b0 = base[id] ?? 0;
        if ((pw.body !== pl.body || pw.title !== pl.title) && pw.updated > b0 && pl.updated > b0 && (pl.body.trim() || pl.title.trim()))
          lost.push({ id: newId(), pageId: id, at: pl.updated, saved: now, title: pl.title, body: pl.body, why: 'synkka' });
      }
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
