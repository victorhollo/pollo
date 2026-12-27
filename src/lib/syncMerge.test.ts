import { describe, expect, it, vi } from 'vitest';
import { stampSettings, type Laskukoe, type Module, type Palautus, type Suunnitelma, type SuunnitelmaTyo, type SyncData } from './db';
import { applyResult, undoResult } from './suunnitelma';
import { changedFor, mergeKoe, mergePalautus, mergePlans, mergeSettings, mergeSnaps } from './syncMerge';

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

describe('harjoitussuunnitelman synkka', () => {
  const D = '2026-12-27', E = '2027-01-08';
  const w = (id: string, p: Partial<SuunnitelmaTyo> = {}): SuunnitelmaTyo => ({ id, day: D, kind: 'laske', aihe: 'A', text: id, taso: 0, ...p });
  const plan = (at: number, tyot: SuunnitelmaTyo[]): Suunnitelma => ({ at, exam: E, tyot });
  /** A+B = B+A, ja toinen yhdistäminen kummankin kanssa (tai itsensä) ei muuta mitään. */
  const both = (a: Suunnitelma, b: Suunnitelma) => {
    const x = mergePlans(a, b)!;
    const j = JSON.stringify(x);
    expect(JSON.stringify(mergePlans(b, a))).toBe(j);
    for (const y of [a, b, x]) {
      expect(JSON.stringify(mergePlans(x, y))).toBe(j);
      expect(JSON.stringify(mergePlans(y, x))).toBe(j);
    }
    return x;
  };
  const ajassa = <T,>(at: number, f: () => T): T => {
    vi.useFakeTimers();
    vi.setSystemTime(at);
    try {
      return f();
    } finally {
      vi.useRealTimers();
    }
  };

  it('vanha data ilman uusia kenttiä: tulos voittaa tekemättömän, toisen paluu säilyy', () => {
    const a = plan(1, [w('x', { done: 100, tulos: 'osattu' }), w('y')]);
    const b = plan(1, [w('x'), w('y', { day: '2026-12-30' }), w('r', { askel: 1 })]);
    const m = both(a, b);
    expect(m.tyot.map((t) => t.id)).toEqual(['x', 'y', 'r']);
    expect(m.tyot[0].tulos).toBe('osattu');
    expect(m.poistetut).toBeUndefined();
  });
  it('eri tehtävien tulokset kahdelta laitteelta säilyvät molemmat', () => {
    const a = plan(1, [w('x', { done: 100, muutettu: 100, tulos: 'palaa' }), w('y'), w('rx', { askel: 1, muutettu: 100, mista: 'x' })]);
    const b = plan(1, [w('x'), w('y', { done: 200, muutettu: 200, tulos: 'palaa' }), w('ry', { askel: 1, muutettu: 200, mista: 'y' })]);
    const m = both(a, b);
    expect(m.tyot.map((t) => [t.id, t.tulos])).toEqual([['x', 'palaa'], ['y', 'palaa'], ['rx', undefined], ['ry', undefined]]);
  });

  const tulos = ajassa(100, () => applyResult(plan(1, [w('x')]), 'x', false, D));
  const kumottu = ajassa(200, () => undoResult(tulos, 'x'));
  const paluu = tulos.tyot[1];
  const tehty = ajassa(300, () => applyResult(tulos, paluu.id, true, '2026-12-28'));

  it('kumous voittaa vanhemman tuloksen, eikä kumottu paluu palaa', () => {
    expect(paluu).toMatchObject({ askel: 1, mista: 'x' });
    const m = both(tulos, kumottu);
    expect(m.tyot).toHaveLength(1);
    expect(m.tyot[0]).toMatchObject({ id: 'x', muutettu: 200 });
    expect(m.tyot[0].tulos).toBeUndefined();
    expect(m.poistetut).toEqual({ [paluu.id]: 200 });
  });
  it('toisella laitteella kumouksen jälkeen tehty paluu säilyy', () => {
    const m = both(kumottu, tehty);
    expect(m.tyot.map((t) => t.id)).toEqual(['x', paluu.id, tehty.tyot[2].id]);
    expect(m.tyot[0].tulos).toBeUndefined();
    expect(m.tyot[1].tulos).toBe('osattu');
  });
  it('uudelleen tehty suunnitelma: uudemman rakenne, toisen laitteen tulokset mukaan, koskematon ei palaa', () => {
    const vanha = plan(1, [w('k', { kind: 'kertaa', aihe: 'T', text: 'Kertaa' }), w('x0', { aihe: 'T', text: 'T', done: 100, muutettu: 100, tulos: 'osattu' }), w('x1', { aihe: 'T', text: 'T', taso: 1 })]);
    const uusi = plan(2, [w('K', { kind: 'kertaa', aihe: 'T', text: 'Kertaa' }), w('n0', { aihe: 'T', text: 'T' }), w('n1', { aihe: 'T', text: 'T', taso: 1 }), w('u', { aihe: 'U', text: 'U' })]);
    const m = both(vanha, uusi);
    expect([m.at, m.tyot.map((t) => t.id), m.poistetut]).toEqual([2, ['K', 'x0', 'n1', 'u'], { n0: 0 }]);
  });
  it('suunnitelma vain toisella laitteella säilyy', () => {
    const p = plan(1, [w('x')]);
    expect(mergePlans(undefined, p)).toBe(p);
    expect(mergePlans(p, undefined)).toBe(p);
    expect(mergePlans(undefined, undefined)).toBeUndefined();
  });
  it('moduulin muut kentät uudemmasta, suunnitelma tehtävä kerrallaan; toinen kierros ei muuta mitään', () => {
    const mod = (name: string, suunnitelma: Suunnitelma): Module => ({ id: 'm', subjectId: 's', code: 'MAA9', name, created: 0, suunnitelma });
    const dev = (m: Module, t: number) => ({ data: { ...lists(), modules: [m], settings: {} }, stamps: { modules: { m: t } }, gone: {} }) as unknown as SyncData;
    const a = dev(mod('vanha', plan(1, [w('x', { done: 100, muutettu: 100, tulos: 'osattu' }), w('y')])), 100);
    const b = dev(mod('uusi', plan(1, [w('x'), w('y')])), 200);
    const r = synk(a, b);
    const m = r.data.modules[0];
    expect([m.name, m.suunnitelma?.tyot[0].tulos]).toEqual(['uusi', 'osattu']);
    expect(JSON.stringify(synk(b, a).data.modules)).toBe(JSON.stringify(r.data.modules));
    expect(changedFor(r, synk(r, b))).toBe(false);
    expect(changedFor(r, synk(r, a))).toBe(false);
  });
});

describe('laskukoe ja kokeen palautus kahdella laitteella', () => {
  const t = (x: object) => ({ tyoId: 't', q: 'q', ans: '5', aihe: 'a', tyyppi: 'x', taso: 0 as const, ...x });
  const koe = (x: object, ...ts: object[]) => ({ id: 'k', alku: 100, min: 40, tehtavat: ts.map(t), ...x }) as Laskukoe;
  const molemmin = <T,>(f: (a: T, b: T) => T, a: T, b: T) => {
    const r = f(a, b);
    expect(f(b, a)).toEqual(r);
    expect(f(r, b)).toEqual(r);
    return r;
  };
  it('palautettu ei palaa keskeneräiseksi', () => {
    const r = molemmin(mergeKoe, koe({}, { vastaus: '4' }), koe({ palautettu: 200 }, { vastaus: '5', tulos: 'oikein' }));
    expect(r?.palautettu).toBe(200);
    expect(r?.tehtavat[0].vastaus).toBe('5');
  });
  it('kesken olevan vastaukset yhdistetään tehtävä kerrallaan', () => {
    const r = molemmin(mergeKoe, koe({}, { vastaus: '1', muokattu: 5 }, {}), koe({}, { vastaus: '9', muokattu: 3 }, { vastaus: '2', muokattu: 4 }));
    expect(r?.tehtavat.map((x) => x.vastaus)).toEqual(['1', '2']);
  });
  it('myöhemmin aloitettu koe jää, ja puuttuva ei hävitä koetta', () => {
    expect(molemmin(mergeKoe, koe({ id: 'v', alku: 1 }), koe({ id: 'u', alku: 2 }))?.id).toBe('u');
    expect(mergeKoe(undefined, koe({}))?.id).toBe('k');
  });
  it('palautuksen poisto voittaa vanhemman ja kirjaus säilyy', () => {
    const p = (muutettu: number, ...ts: object[]) => ({ at: 1, muutettu, tehtavat: ts }) as Palautus;
    expect(molemmin(mergePalautus, p(9), p(5, { id: '1' }))?.tehtavat).toEqual([]);
    expect(molemmin(mergePalautus, p(9, { id: '1', p: 2 }), p(5, { id: '1', kirjattu: 'w' }))?.tehtavat).toEqual([{ id: '1', p: 2, kirjattu: 'w' }]);
  });
});
