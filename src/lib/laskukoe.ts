// Laskukoe: ajastettu koe opiskelijan omista vanhoista laskuharjoituksista ennen oikeaa koetta.
// Tehtävät valitaan ilman tekoälyä suunnitelman jo tehdyistä tehtävistä (heikot ja palaavat tyypit useammin),
// kokeen aikana ei ole vihjeitä eikä tarkistusta, ja lopuksi vastaukset verrataan compareAnswersilla.
// Väärin mennyt kirjataan suunnitelmaan uutena työnä, jolloin tyyppi palaa. Oikeaa ei kirjata osatuksi,
// koska tehtävän ratkaisu oli jo aiemmin vihkossa näkyvillä.
import { getData, livePages, uid, updateModule, type Laskukoe, type LaskukoeTehtava, type Module, type Page, type SuunnitelmaTyo } from './db';
import { compareAnswers, surelyRight, type Aine } from './laskuaine';
import { aineOf, isoDay, record } from './suunnitelma';
import { blockText, readDoc, type MbDoc } from './vihko';

export const MAARAT = [4, 6, 8] as const;
/** Näin monta vanhaa tehtävää tarvitaan, jotta laskukokeen voi tehdä. */
export const VAHINTAAN = MAARAT[0];

/** Aikavaihtoehdot minuutteina: tiivis, tavallinen (oletus) ja väljä. Pyöristys viiteen minuuttiin. */
export const ajat = (n: number) => [6, 10, 15].map((k) => Math.max(5, Math.round((n * k) / 5) * 5));
export const oletusAika = (n: number) => ajat(n)[1];

/** Vihkon tehtävärivi ilman tyypin nimeä ja tasoa ("Tyyppi (perus): tehtävä" → "tehtävä"). */
export function tehtavanAnto(rivi: string, tyyppi: string): string {
  const s = rivi.trim();
  const m = tyyppi && s.startsWith(tyyppi + ' (') ? s.slice(tyyppi.length).match(/^ \((perus|soveltava|koetaso)\):\s*/i) : null;
  if (m) return s.slice(tyyppi.length + m[0].length).trim();
  return s.replace(/^[^\n]{1,170} \((perus|soveltava|koetaso)\):\s*/i, '').trim();
}

export interface Ehdokas {
  tyo: SuunnitelmaTyo;
  q: string;
  paino: number;
}

/** Vanha tehtävä kelpaa, jos se on tehty vihkoon ja sillä on laskettu vastaus. */
const kelpaa = (t: SuunnitelmaTyo) => t.kind === 'laske' && !!t.blockId && !!t.vihkoId && !!t.ans?.trim();

/**
 * Kokeen ehdokkaat ja painot. Paino kasvaa, jos tyyppi palaa (väärin mennyt tai vielä kertaamatta), viimeisin
 * tulos oli väärin, tehtävässä katsottiin apua tai sitä ei tarkistettu. Sama vihkon rivi vain kerran.
 */
export function ehdokkaat(tyot: SuunnitelmaTyo[], kysymys: (t: SuunnitelmaTyo) => string | null): Ehdokas[] {
  const palaa = new Set(tyot.filter((t) => t.kind === 'laske' && t.askel && !t.done).map((t) => t.text));
  const last = new Map<string, SuunnitelmaTyo>();
  for (const t of tyot) if (t.kind === 'laske' && t.tulos && t.done && (last.get(t.text)?.done ?? -1) < t.done) last.set(t.text, t);
  const seen = new Set<string>();
  return tyot.flatMap((t) => {
    if (!kelpaa(t) || seen.has(t.blockId!)) return [];
    const q = kysymys(t);
    if (!q) return [];
    seen.add(t.blockId!);
    const paino = 1 + (palaa.has(t.text) ? 2 : 0) + (last.get(t.text)?.tulos === 'palaa' ? 2 : 0) + (t.tulos === 'palaa' || t.apu ? 1 : 0) + (t.tulos ? 0 : 1);
    return [{ tyo: t, q, paino }];
  });
}

/**
 * n tehtävää painotetulla arvonnalla. Ensin eri aiheista ja tyypeistä, sitten eri tyypeistä, lopuksi mitä on.
 * `rnd` vaihdetaan testeissä.
 */
export function valitse(list: Ehdokas[], n: number, rnd: () => number = Math.random): Ehdokas[] {
  const order = list
    .map((x) => ({ x, k: Math.pow(Math.max(rnd(), 1e-9), 1 / x.paino) }))
    .sort((a, b) => b.k - a.k)
    .map((o) => o.x);
  const out: Ehdokas[] = [];
  const aiheet = new Set<string>(), tyypit = new Set<string>();
  const passes: ((x: Ehdokas) => boolean)[] = [(x) => !aiheet.has(x.tyo.aihe) && !tyypit.has(x.tyo.text), (x) => !tyypit.has(x.tyo.text), () => true];
  for (const ok of passes)
    for (const x of order) {
      if (out.length >= n) return out;
      if (out.includes(x) || !ok(x)) continue;
      out.push(x);
      aiheet.add(x.tyo.aihe);
      tyypit.add(x.tyo.text);
    }
  return out;
}

export function uusiKoe(valitut: Ehdokas[], min: number, now = Date.now()): Laskukoe {
  return {
    id: uid(),
    alku: now,
    min,
    tehtavat: valitut.map(({ tyo, q }) => ({ tyoId: tyo.id, q, ans: tyo.ans!.trim(), aihe: tyo.aihe, tyyppi: tyo.text, taso: tyo.taso ?? 0, ...(tyo.pageId && { pageId: tyo.pageId }) })),
  };
}

export const loppuu = (k: Laskukoe) => k.alku + k.min * 60000;
export const jaljella = (k: Laskukoe, now = Date.now()) => Math.max(0, loppuu(k) - now);
export const kaynnissa = (k: Laskukoe | undefined, now = Date.now()): boolean => !!k && !k.palautettu && now < loppuu(k);

/** Jäljellä oleva aika muodossa 1.05.09 tai 12.09 (min.s). */
export function kello(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}.${p(m)}.${p(x)}` : `${m}.${p(x)}`;
}

/** Vertailu ilman tekoälyä: tyhjä on väärin, epäselvä jää opiskelijan merkittäväksi (undefined). */
export function arvio(vastaus: string | undefined, ans: string, aine: Aine): 'oikein' | 'vaarin' | undefined {
  if (!vastaus?.trim()) return 'vaarin';
  const v = compareAnswers(vastaus.trim(), ans, aine);
  // puuttuva yksikkö jää opiskelijan verrattavaksi
  return v === 'sama' ? (surelyRight('Vastaus: ' + vastaus.trim(), ans, aine) ? 'oikein' : undefined) : v === 'eri' ? 'vaarin' : undefined;
}

/** Koe palautetaan tai aika loppui. Jo palautettu pysyy ennallaan. */
export function palauta(k: Laskukoe, aine: Aine, now = Date.now()): Laskukoe {
  if (k.palautettu) return k;
  return {
    ...k,
    palautettu: Math.min(now, loppuu(k)),
    tehtavat: k.tehtavat.map((t) => {
      const r = t.tulos ?? arvio(t.vastaus, t.ans, aine);
      return r ? { ...t, tulos: r } : t;
    }),
  };
}

/** Väärin menneestä uusi työ suunnitelmaan. Vanhaa työtä ei muuteta. */
export const koeTyo = (t: LaskukoeTehtava, id: string, today: string, now: number): SuunnitelmaTyo => ({
  id,
  day: today,
  kind: 'laske',
  aihe: t.aihe,
  text: t.tyyppi,
  taso: t.taso,
  ...(t.pageId && { pageId: t.pageId }),
  muutettu: now,
  koe: true,
});

/** Väärin menneet, joita ei ole vielä kirjattu: uudet työt ja tehtävät kirjausmerkintöineen. */
export function kirjattavat(k: Laskukoe, today: string, now: number, id: (i: number) => string = (i) => `${k.id}-${i}`): { tehtavat: LaskukoeTehtava[]; uudet: SuunnitelmaTyo[] } {
  const uudet: SuunnitelmaTyo[] = [];
  const tehtavat = k.tehtavat.map((t, i) => {
    if (!k.palautettu || t.tulos !== 'vaarin' || t.kirjattu) return t;
    const tyo = koeTyo(t, id(i), today, now);
    uudet.push(tyo);
    return { ...t, kirjattu: tyo.id };
  });
  return { tehtavat, uudet };
}

const modOf = (id: string) => getData().modules.find((x) => x.id === id);

/**
 * Kirjaa väärin menneet suunnitelmaan täsmälleen kerran: uusi työ ja merkintä samalla tallennuksella, sitten
 * record(), joka ei kirjaa jo kirjattua työtä uudelleen. Turvallinen kutsua monta kertaa.
 */
export function kirjaa(moduleId: string) {
  const m = modOf(moduleId);
  const k = m?.laskukoe, s = m?.suunnitelma;
  if (!m || !k?.palautettu || !s) return;
  const { tehtavat, uudet } = kirjattavat(k, isoDay(), Date.now());
  if (uudet.length) updateModule(m.id, { laskukoe: { ...k, tehtavat }, suunnitelma: { ...s, tyot: [...s.tyot, ...uudet] } });
  const plan = modOf(moduleId)?.suunnitelma;
  for (const t of tehtavat) if (t.kirjattu && plan?.tyot.some((x) => x.id === t.kirjattu && !x.tulos && !x.done)) record(m.id, t.kirjattu, false);
}

export type Luonnos = { lasku: string; vastaus: string };

/** Aloittaa uuden kokeen, ellei edellinen ole vielä käynnissä. Palauttaa tehtävien määrän (0 = ei tehtäviä). */
export function aloita(moduleId: string, n: number, min: number): number {
  const m = modOf(moduleId);
  if (!m || kaynnissa(m.laskukoe)) return 0;
  // vanhentunut, palauttamaton koe arvioidaan ja kirjataan ennen kuin uusi korvaa sen
  if (m.laskukoe && !m.laskukoe.palautettu) lopeta(m.id, m.laskukoe.id, []);
  const valitut = valitse(koeEhdokkaat(m), n);
  if (valitut.length) updateModule(m.id, { laskukoe: uusiKoe(valitut, min) });
  return valitut.length;
}

/** Kokeen aikaiset laskut ja vastaukset talteen. Palautettuun kokeeseen ei enää kirjoiteta. */
export function tallennaVastaukset(moduleId: string, koeId: string, v: (Luonnos | undefined)[]) {
  const k = modOf(moduleId)?.laskukoe;
  if (!k || k.id !== koeId || k.palautettu) return;
  const tehtavat = k.tehtavat.map((t, i) => {
    const x = v[i];
    return x && (x.lasku !== (t.lasku ?? '') || x.vastaus !== (t.vastaus ?? '')) ? { ...t, lasku: x.lasku, vastaus: x.vastaus, muokattu: Date.now() } : t;
  });
  if (tehtavat.some((t, i) => t !== k.tehtavat[i])) updateModule(moduleId, { laskukoe: { ...k, tehtavat } });
}

/** Palautus tai ajan loppu: viimeiset vastaukset talteen, vertailu ja väärin menneiden kirjaus. */
export function lopeta(moduleId: string, koeId: string, v: (Luonnos | undefined)[]) {
  tallennaVastaukset(moduleId, koeId, v);
  const m = modOf(moduleId), k = m?.laskukoe;
  if (!m || !k || k.id !== koeId || k.palautettu) return;
  updateModule(m.id, { laskukoe: palauta(k, aineKokeelle(m)) });
  kirjaa(m.id);
}

/** Opiskelija merkitsee tehtävän, jota vertailu ei ratkaissut. Kerran merkittyä ei muuteta. */
export function merkitse(moduleId: string, i: number, oikein: boolean) {
  const k = modOf(moduleId)?.laskukoe;
  if (!k?.palautettu || !k.tehtavat[i] || k.tehtavat[i].tulos) return;
  updateModule(moduleId, { laskukoe: { ...k, tehtavat: k.tehtavat.map((t, j) => (j === i ? { ...t, tulos: oikein ? ('oikein' as const) : ('vaarin' as const) } : t)) } });
  kirjaa(moduleId);
}

/* ---------- moduulin tiedoista ---------- */

/** Vihkon tehtävärivi kokeen tehtävänannoksi. Vihkot luetaan kerran (docs). */
export function kysymysVihkosta(t: SuunnitelmaTyo, pages: Page[], docs = new Map<string, MbDoc | null>()): string | null {
  if (!t.vihkoId || !t.blockId) return null;
  if (!docs.has(t.vihkoId)) {
    const p = pages.find((x) => x.id === t.vihkoId && !x.deleted);
    docs.set(t.vihkoId, p ? readDoc(p.body) : null);
  }
  const b = docs.get(t.vihkoId)?.blocks.find((x) => x.id === t.blockId);
  return b && b.type === 'text' ? tehtavanAnto(blockText(b.html ?? ''), t.text) || null : null;
}

export function koeEhdokkaat(m: Module, pages: Page[] = livePages(getData())): Ehdokas[] {
  const docs = new Map<string, MbDoc | null>();
  return ehdokkaat(m.suunnitelma?.tyot ?? [], (t) => kysymysVihkosta(t, pages, docs));
}

/** Kevyt arvio moduulin sivulle (vihkoja ei lueta): montako vanhaa tehtävää on olemassa olevissa vihkoissa. */
export function vanhojaTehtavia(m: Module, pages: Page[]): number {
  const live = new Set(pages.filter((p) => !p.deleted && p.type === 'laskuvihko').map((p) => p.id));
  return new Set((m.suunnitelma?.tyot ?? []).filter((t) => kelpaa(t) && live.has(t.vihkoId!)).map((t) => t.blockId)).size;
}

export const aineKokeelle = (m: Module): Aine => aineOf(m) ?? 'MA';

/** Tehtävä ja laskut tekoälyn tarkistukseen (checkVihko) riveittäin. */
export const tarkistusTeksti = (t: LaskukoeTehtava) =>
  [
    '(Opiskelija kirjoitti laskut tavallisena tekstinä kokeen aikana. Sovellus ei ole laskenut niitä.)',
    t.q,
    ...(t.lasku ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
    `Vastaus: ${t.vastaus?.trim() ?? ''}`,
  ].join('\n');
