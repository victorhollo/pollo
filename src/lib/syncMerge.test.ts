import { describe, expect, it } from 'vitest';
import { stampSettings, type SyncData } from './db';
import { changedFor, mergeSettings, mergeSnaps } from './syncMerge';

type S = Record<string, unknown>;
const lists = () => ({ subjects: [], modules: [], pages: [], cards: [], log: [], quizzes: [], folders: [], jaksot: [], versions: [], laksyt: [], opiskelu: [], kysymykset: [] });
/** Laite: asetukset ja niiden ajat; `set` tekee muutoksen kuten sovellus. */
function laite(settings: S = {}, st: Record<string, number> = {}) {
  const d = { data: { ...lists(), settings }, stamps: { settings: st }, gone: {} } as unknown as SyncData;
  return {
    get: () => d,
    s: () => d.data.settings as S,
    set(patch: S, now: number, importing = false) {
      const next: S = { ...(d.data.settings as S), ...patch };
      for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
      stampSettings(d.stamps.settings!, d.data.settings as S, next, now, importing);
      d.data.settings = next as never;
    },
    ota(x: SyncData) {
      d.data = x.data;
      d.stamps = JSON.parse(JSON.stringify(x.stamps));
      d.stamps.settings ??= {};
    },
  };
}
const synk = (a: SyncData, b: SyncData) => mergeSnaps(a, b, {}, 9e6, () => 'x').snap;
/** Molemmat järjestykset antavat saman tuloksen. */
const yhdessa = (a: SyncData, b: SyncData) => {
  const x = mergeSettings(a, b), y = mergeSettings(b, a);
  expect(JSON.stringify(x)).toBe(JSON.stringify(y));
  return x.settings;
};

describe('asetusten synkka', () => {
  it('uuden laitteen ensivastaus ei vaihda koulutasoa eikä vie jaksoa (vanha kone)', () => {
    const kone = laite({ startYear: 2025, current: '2026-3', memo: 'osta vihko' }, { s: 1000 });
    const puh = laite();
    puh.set({ taso: 'muu' }, 5000);
    expect(yhdessa(kone.get(), puh.get())).toEqual({ taso: 'lukio', startYear: 2025, current: '2026-3', memo: 'osta vihko' });
  });
  it('sama, kun molemmat ovat vanhasta versiosta', () => {
    const kone = laite({ startYear: 2025, current: '2026-3' }, { s: 1000 }), puh = laite({ taso: 'muu' }, { s: 5000 });
    expect(yhdessa(kone.get(), puh.get())).toEqual({ taso: 'lukio', startYear: 2025, current: '2026-3' });
  });
  it('uuden laitteen arvattu jakso ei korvaa nykyistä', () => {
    const kone = laite(), puh = laite();
    kone.set({ taso: 'lukio' }, 100);
    kone.set({ startYear: 2025 }, 110);
    kone.set({ current: '2026-3' }, 120);
    puh.set({ taso: 'lukio' }, 900);
    puh.set({ startYear: 2026 }, 910);
    puh.set({ current: '2026-2' }, 920);
    expect(yhdessa(kone.get(), puh.get())).toEqual({ taso: 'lukio', startYear: 2025, current: '2026-3' });
  });
  it('varsinainen vaihto asetuksista menee läpi molempiin suuntiin', () => {
    const kone = laite({ startYear: 2025, current: '2026-3' }, { s: 1000 }), puh = laite();
    puh.set({ taso: 'muu' }, 2000);
    puh.set({ taso: 'korkeakoulu' }, 3000);
    expect(yhdessa(kone.get(), puh.get()).taso).toBe('korkeakoulu');
    kone.set({ taso: 'peruskoulu' }, 4000);
    expect(yhdessa(kone.get(), puh.get()).taso).toBe('peruskoulu');
  });
  it('väärin mennyt koulutaso korjautuu, kun sen vaihtaa yhdellä laitteella', () => {
    const kone = laite({ taso: 'muu' }, { s: 1000 }), puh = laite({ taso: 'muu' }, { s: 1000 });
    kone.set({ taso: 'lukio' }, 2000);
    kone.set({ startYear: 2025 }, 2100);
    kone.set({ current: '2026-3' }, 2200);
    puh.set({ memo: 'x' }, 3000);
    expect(yhdessa(kone.get(), puh.get())).toEqual({ taso: 'lukio', startYear: 2025, current: '2026-3', memo: 'x' });
  });
  it('eri asetukset kahdella laitteella säilyvät molemmat, ja uusi jakso voittaa vanhan', () => {
    const alku = { taso: 'lukio', startYear: 2025, current: '2026-2' };
    const kone = laite({ ...alku }, { s: 10 }), puh = laite({ ...alku }, { s: 10 });
    kone.set({ current: '2026-3' }, 100);
    puh.set({ newPerDay: 10 }, 200);
    expect(yhdessa(kone.get(), puh.get())).toEqual({ ...alku, current: '2026-3', newPerDay: 10 });
  });
  it('poistettu asetus pysyy poissa, ja uudempi muutos palauttaa sen', () => {
    const kone = laite({ startYear: 2025, taso: 'lukio' }), puh = laite();
    kone.set({ lukkari: { slots: [1], cells: {} } }, 100);
    puh.ota(synk(puh.get(), kone.get()));
    kone.set({ lukkari: undefined }, 200);
    expect(yhdessa(kone.get(), puh.get())).not.toHaveProperty('lukkari');
    puh.set({ lukkari: { slots: [2], cells: {} } }, 300);
    expect(yhdessa(kone.get(), puh.get()).lukkari).toEqual({ slots: [2], cells: {} });
  });
  it('varmuuskopion palautus ei poista toisen laitteen asetuksia', () => {
    const kone = laite({ taso: 'lukio', startYear: 2025 }), puh = laite();
    kone.set({ memo: 'tärkeä' }, 100);
    puh.ota(synk(puh.get(), kone.get()));
    kone.set({ memo: undefined, newPerDay: 5 }, 200, true);
    expect(yhdessa(kone.get(), puh.get())).toMatchObject({ memo: 'tärkeä', newPerDay: 5 });
  });
  it('vanhan version muutos tulee mukaan (kentillä sama aika, s uudempi)', () => {
    const kone = laite({ taso: 'lukio', startYear: 2025 });
    kone.set({ memo: 'a' }, 100);
    const vanha = laite({ ...kone.s(), memo: 'b' }, { ...kone.get().stamps.settings, s: 500 });
    expect(yhdessa(kone.get(), vanha.get()).memo).toBe('b');
  });
  it('tasaantuu: toinen kierros ei muuta mitään kummallakaan laitteella', () => {
    const kone = laite({ startYear: 2025, current: '2026-3', memo: 'x' }, { s: 1000 }), puh = laite();
    puh.set({ taso: 'muu' }, 5000);
    let pilvi = synk(kone.get(), puh.get());
    for (const l of [kone, puh]) {
      l.ota(synk(l.get(), pilvi));
      pilvi = synk(l.get(), pilvi);
    }
    for (const l of [kone, puh]) {
      const r = synk(l.get(), pilvi);
      expect(JSON.stringify(r.data)).toBe(JSON.stringify(pilvi.data));
      expect(JSON.stringify(r.stamps)).toBe(JSON.stringify(l.get().stamps));
      expect(changedFor(l.get(), r)).toBe(false);
    }
  });
});
