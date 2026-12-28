// All data lives in this browser (IndexedDB). A tiny store with a React hook.
// Structure: oppiaine → moduuli → sivu; kortit kuuluvat sivuun. Ks. GLOSSARY.md.
import { createStore, get, set } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { LOPS } from './lops';
import type { Box, OccItem } from './occlusion';
import { occFront } from './occlusion';
import { newSrs, type Srs } from './srs';
import { dropUnused, filesIn, putFiles, readFiles } from './files';

export interface Subject {
  id: string;
  code: string; // LOPS-koodi (MAA, FY …) tai itse keksitty
  name: string;
  hue: number;
  created: number;
  /** YO-koe: kirjoituskerta (TERMS-avain tai 'oma'), koepäivät (äidinkielessä kaksi) ja kertauskierroksen alku */
  yo?: { term: string; dates: string[]; from?: number };
}

export interface Module {
  id: string;
  subjectId: string;
  code: string; // BI2
  name: string; // Ekologian perusteet
  jakso?: string; // "2026-2" = lukuvuosi 2026–27, jakso 2
  palkki?: number;
  examDate?: string; // yyyy-mm-dd, ohittaa palkin mukaisen koepäivän
  /** puolijakson moduuli: 1 = jakson alkupuolisko (koe jakson puolivälissä), 2 = loppupuolisko */
  half?: 1 | 2;
  /** puolentoista jakson moduuli: jatkuu seuraavaan jaksoon, koe siellä omana päivänä */
  jatkuu?: boolean;
  /** viimeisin harjoituskoe: kysymykset sivuineen, ettei tekoälyn työ katoa */
  practice?: { at: number; qs: (QuizQ & { pageId: string })[] };
  /** opettajan ilmoittama koealue kohtina; done = milloin rastittu kerratuksi */
  koealue?: KoeKohta[];
  /** laskuaineiden harjoitussuunnitelma kokeeseen */
  suunnitelma?: Suunnitelma;
  /** viimeisin ajastettu laskukoe omista vanhoista tehtävistä (ks. lib/laskukoe.ts); kesken oleva jatkuu latauksen jälkeen */
  laskukoe?: Laskukoe;
  /** opettajan antama arvosana: 4–10, S = suoritettu, H = hylätty */
  grade?: Grade;
  /** opettajan palauttama koe tehtävittäin (ks. lib/palautus.ts) */
  palautus?: Palautus;
  created: number;
}

export type PalautusSyy = 'huolimaton' | 'menetelma' | 'aika' | 'tehtavananto';

export interface PalautusTehtava {
  id: string;
  /** saadut pisteet ja maksimi; puuttuu, kun ei vielä kirjoitettu */
  p?: number;
  max?: number;
  /** aihe suunnitelmasta tai vapaana tekstinä */
  aihe?: string;
  /** menetettyjen pisteiden syy */
  syy?: PalautusSyy;
  /** suunnitelmaan kirjatun palaavan työn id: kirjataan vain kerran */
  kirjattu?: string;
  /** milloin tehtävästä tehtiin kortti */
  kortti?: number;
}

export interface Palautus {
  at: number;
  muutettu?: number;
  tehtavat: PalautusTehtava[];
}

export type Grade = 4 | 5 | 6 | 7 | 8 | 9 | 10 | 'S' | 'H';

export interface SuunnitelmaTyo {
  /** laskukokeesta kirjattu väärä vastaus: ei ole harjoittelua, joten sitä ei lasketa päivän tehdyksi työksi */
  koe?: boolean;
  id: string;
  day: string; // yyyy-mm-dd
  kind: 'kertaa' | 'laske';
  aihe: string;
  text: string; // laske: tehtävätyyppi
  taso?: 0 | 1 | 2; // perus, soveltava, koetaso
  /** sivu, jolla aihe opetetaan; puuttuu, jos aihe on vain opetussuunnitelmassa */
  pageId?: string;
  /** laskuvihko, johon tehtävä on tehty; kertaa-työssä tehty kertaussivu */
  vihkoId?: string;
  /** tehtävän ensimmäinen rivi vihkossa ja kahdesti laskettu vastaus */
  blockId?: string;
  ans?: string;
  /** vihje tai koko ratkaisu katsottu ennen ensimmäistä oikeaa tarkistusta */
  apu?: boolean;
  tulos?: 'osattu' | 'palaa';
  /** monesko paluu: tyyppi meni väärin ja tulee takaisin uusilla luvuilla */
  askel?: number;
  /** työ, jonka tuloksesta paluu syntyi */
  mista?: string;
  done?: number;
  /** viimeisin opiskelijan muutos (tulos, rasti, aloitus, kumous); synkka valitsee version tämän mukaan */
  muutettu?: number;
  /** ei mahtunut päiviin (väliin jääneet päivät): ei päivän töissä, Seuraava tehtävä tarjoaa sitä vasta muiden jälkeen */
  lisa?: boolean;
  /** osatun tyypin ylläpito YO:ta varten: 1 = 30 päivän, 2 = 90 päivän kertaus. Ei kuulu päivän töihin eikä kokeen tahtiin. */
  yllapito?: 1 | 2;
  /** opiskelijan oma arvio ennen tarkistusta */
  varmuus?: 'varma' | 'epavarma';
}

export interface Suunnitelma {
  at: number;
  exam: string; // koepäivä, jonka mukaan päivät on jaettu
  tyot: SuunnitelmaTyo[];
  /** tarkoituksella poistetut työt (id → milloin), ettei toisen laitteen synkka tuo niitä takaisin */
  poistetut?: Record<string, number>;
}

export interface LaskukoeTehtava {
  /** suunnitelman vanha työ, josta tehtävä otettiin; sitä ei muuteta */
  tyoId: string;
  q: string;
  ans: string;
  aihe: string;
  /** tehtävätyyppi ja taso: ei näytetä kokeessa, tarvitaan väärin menneen kirjaukseen */
  tyyppi: string;
  taso: 0 | 1 | 2;
  pageId?: string;
  /** milloin vastausta viimeksi muokattiin: kahden laitteen vastaukset yhdistetään tehtävä kerrallaan */
  muokattu?: number;
  /** opiskelijan laskut ja lopullinen vastaus */
  lasku?: string;
  vastaus?: string;
  /** lopullinen tulos: vertailu tai opiskelijan oma merkintä, kun vertailu ei ratkea */
  tulos?: 'oikein' | 'vaarin';
  /** suunnitelmaan väärin menneestä kirjatun uuden työn id: kirjataan vain kerran */
  kirjattu?: string;
}

export interface Laskukoe {
  id: string;
  /** aloitusaika (ms): jäljellä oleva aika lasketaan tästä, joten se kestää latauksen ja lukitun puhelimen */
  alku: number;
  min: number;
  /** palautettu tai aika loppui (ms) */
  palautettu?: number;
  tehtavat: LaskukoeTehtava[];
}

export interface KoeKohta {
  id: string;
  text: string;
  done?: number;
}

export type PageType = 'muistiinpano' | 'materiaali' | 'ajatuskartta' | 'laskuvihko' | 'harjoitus';

export interface QuizQ {
  /** mc = monivalinta (oletus), aukko = kirjoita puuttuva sana, avoin = YO-tyylinen avoin kysymys (tekoäly pisteyttää) */
  kind?: 'mc' | 'aukko' | 'avoin';
  q: string;
  options: string[];
  answer: number;
  /** aukko: oikea vastaus; avoin: mallivastaus */
  text?: string;
  /** avoin: maksimipisteet */
  max?: number;
  explain?: string;
}

export interface Page {
  id: string;
  moduleId: string;
  type: PageType;
  title: string;
  body: string; // muistiinpano: editorin HTML (vanhat Markdownia), materiaali: tunnistettu teksti
  sourceId?: string; // lähde: materiaali, josta muistiinpano on tehty
  folderId?: string; // kansio moduulin sisällä (ei kansiota = suoraan moduulissa)
  order: number;
  created: number;
  updated: number;
  deleted?: number; // roskakorissa
  pinned?: number; // kiinnitetty moduulin alkuun (milloin)
  quiz?: QuizQ[];
  /** käsin piirretyt viivat muistiinpanon päällä */
  ink?: import('../components/Ink').Ink;
}

export interface Card {
  id: string;
  pageId: string;
  front: string;
  back: string;
  created: number;
  srs: Srs;
  /** Muistiinpanon kohta, josta kortti tehtiin (maalattu teksti). */
  quote?: string;
  /** Tehtäväkortti: laskuvihkon tehtävä, josta kortti tehtiin. */
  taskId?: string;
  /** sana = sanapari (kaksi suuntaa), kivi = vastausharjoituksen kompastuskivi, aukko = täydennettävä lause */
  kind?: 'sana' | 'kivi' | 'aukko';
  /** Kuva kortin kysymyspuolella (tiedoston tunniste, ks. files.ts). */
  img?: string;
  /** Sanakortin toinen suunta (vastaus → kysymys), ajastetaan erikseen. */
  rev?: Srs;
  /** Sanakortin esimerkkilause. */
  example?: string;
  /** Tauolla (milloin laitettu): ei tule kertaukseen eikä laske muistia. */
  paused?: number;
  /** Kuvan peittokortti: ryhmä g, kuvan nimi t, kaikki laatikot ja tämän kortin laatikko i. Kuva on img. */
  occ?: { g: string; t: string; boxes: Box[]; i: number };
}

export interface LogEntry {
  cardId: string;
  at: number;
  rating: number;
}

export interface QuizResult {
  pageId: string;
  at: number;
  right: number;
  total: number;
}

/** Sivun aiempi tila. Tallennetaan ennen muutosta: enintään 10 min välein, aina ennen tekoälyn tai palautuksen muutosta. */
export interface Version {
  id: string;
  pageId: string;
  at: number; // milloin tämä sisältö oli sivulla (sivun updated)
  saved: number; // milloin versio otettiin talteen
  title: string;
  body: string;
  why: 'muokkaus' | 'tekoäly' | 'palautus' | 'synkka' | 'poisto';
}

/** Moduulin sisäinen kansio, esim. "Tehtävät". Kansion sivut ovat nimen mukaan numerojärjestyksessä (3.2 ennen 3.10). */
export interface Folder {
  id: string;
  moduleId: string;
  name: string;
  order: number;
  created: number;
}

export interface Jakso {
  key: string; // "2026-2"
  examDays: Record<number, string>; // palkki → yyyy-mm-dd
}

/** Läksy: mitä pitää tehdä ja mihin mennessä. done = milloin merkitty tehdyksi. */
export interface Laksy {
  id: string;
  text: string;
  due?: string; // yyyy-mm-dd
  moduleId?: string;
  done?: number;
  created: number;
}

/** Kysymys opettajalle; answered = milloin vastattu. */
export interface Kysymys {
  id: string;
  moduleId: string;
  text: string;
  created: number;
  answered?: number;
  answer?: string;
}

/** Keskity-ajastimella opiskeltu aika. */
export interface Opiskelu {
  id: string;
  moduleId?: string;
  at: number; // alku
  min: number;
}

export interface Settings {
  /** koulutaso; puuttuu vanhoilta käyttäjiltä (= lukio, jos lukion alkuvuosi on annettu) */
  taso?: import('./taso').Taso;
  startYear?: number; // lukuvuosi, jona lukio alkoi (2025 = 2025–26)
  current?: string; // nykyinen jakso
  budget?: number; // päivän opiskeluaika minuutteina (oletus 30)
  newPerDay?: number; // uusia kortteja kertaukseen päivässä (oletus 20)
  lukkari?: Lukkari; // lukujärjestys palkeittain
  intro?: 'done'; // ensiaskeleet-kortti piilotettu
  home?: string[]; // etusivun omat osiot järjestyksessä
  links?: { to: string; label: string }[]; // etusivun pikanapit
  memo?: string; // etusivun pikamuistio
}

/** Lukujärjestys: tuntien ajat riveinä, solussa palkki. cells-avain "päivä:rivin id" (1 = ma … 5 = pe). */
export interface Lukkari {
  slots: { id: string; start: string; end: string }[]; // "08:15"
  cells: Record<string, number>;
}

export interface Data {
  subjects: Subject[];
  modules: Module[];
  pages: Page[];
  cards: Card[];
  log: LogEntry[];
  quizzes: QuizResult[];
  folders: Folder[];
  jaksot: Jakso[];
  versions: Version[];
  laksyt: Laksy[];
  opiskelu: Opiskelu[];
  kysymykset: Kysymys[];
  settings: Settings;
}

export const LISTS = ['subjects', 'modules', 'pages', 'cards', 'log', 'quizzes', 'folders', 'jaksot', 'versions', 'laksyt', 'opiskelu', 'kysymykset'] as const;
export type Key = (typeof LISTS)[number] | 'settings';
export const KEYS: Key[] = [...LISTS, 'settings'];
const VERSION = 2;

const empty = (): Data => ({ subjects: [], modules: [], pages: [], cards: [], log: [], quizzes: [], folders: [], jaksot: [], versions: [], laksyt: [], opiskelu: [], kysymykset: [], settings: {} });
let data: Data = empty();
let ready = false;
const subs = new Set<() => void>();
export const onData = (f: () => void) => (subs.add(f), () => void subs.delete(f));

export async function loadData() {
  const version = await get('pollo.version');
  rev = ((await get(REV)) as string) ?? ''; // ennen tietoja: jos toinen välilehti tallentaa välissä, seuraava tallennus huomaa sen
  if (version !== VERSION) {
    // vanha prototyyppi: kurssit ja materiaalit. Vanhat avaimet jätetään paikalleen varmuuden vuoksi.
    const old = await Promise.all(['courses', 'materials', 'cards', 'log', 'quizzes'].map((k) => get(`pollo.${k}`)));
    const [courses, materials, cards, log, quizzes] = old.map((v) => (v as unknown[]) ?? []);
    data = migrate({ courses, materials, cards, log, quizzes } as unknown as V1);
    for (const k of KEYS) await set(`pollo.v2.${k}`, data[k]);
    await set('pollo.version', VERSION);
  } else {
    const vals = await Promise.all(KEYS.map((k) => get(`pollo.v2.${k}`)));
    const d = empty() as unknown as Record<string, unknown>;
    KEYS.forEach((k, i) => vals[i] !== undefined && (d[k] = vals[i]));
    data = d as unknown as Data;
  }
  const pruned = pruneList(data.versions);
  if (pruned.length !== data.versions.length) void keep(set('pollo.v2.versions', (data.versions = pruned)));
  stamps = ((await get('pollo.sync.stamps')) as Stamps) ?? {};
  gone = ((await get('pollo.sync.gone')) as Stamps) ?? {};
  prev = { ...data };
  takeStash();
  ready = true;
  emit();
  void navigator.storage?.persist?.();
  void dropUnused(usedFiles());
}

function emit() {
  data = { ...data };
  subs.forEach((f) => f());
}

function save(...keys: Key[]) {
  const now = Date.now();
  const before = prev;
  for (const k of keys) track(k, now);
  emit();
  if (mode !== 'quiet') saveSubs.forEach((f) => f());
  const id = mode === 'normal' && hiding() ? stash(keys, before, now) : undefined;
  const p = keep(commit(keys, mode === 'import'));
  if (id) p.then(() => unstash([id]), () => {});
}

/* ---------- viimeinen muutos suljettaessa ---------- */
// Selain keskeyttää tietokantaan kirjoittamisen, kun välilehti suljetaan tai ladataan uudelleen, ja puhelin voi sulkea taustalla
// olevan sovelluksen milloin vain. localStorage ehtii aina, joten silloin muuttuneet tietueet menevät myös sinne, ja seuraava avaus yhdistää ne.

const STASH = 'pollo.kesken';
type Stash = { id: string; part: SyncData };
const readStash = (): Stash[] => {
  try {
    return JSON.parse(localStorage.getItem(STASH) ?? '[]') as Stash[];
  } catch {
    return [];
  }
};
const writeStash = (l: Stash[]) => {
  try {
    if (l.length) localStorage.setItem(STASH, JSON.stringify(l));
    else localStorage.removeItem(STASH);
  } catch {
    /* ei mahdu: tavallinen tallennus voi silti onnistua */
  }
};
const unstash = (ids: string[]) => writeStash(readStash().filter((x) => !ids.includes(x.id)));
const hiding = () => leaving || (typeof document !== 'undefined' && document.visibilityState === 'hidden');
/** Vain tässä tallennuksessa muuttunut: uudet ja muokatut tietueet, poistot ja asetukset. */
function stash(keys: Key[], before: Partial<Data>, now: number): string {
  const part: SyncData = { data: empty(), stamps: {}, gone: {} };
  for (const k of keys) {
    if (k === 'settings') {
      part.data.settings = data.settings;
      part.stamps.settings = stamps.settings;
      continue;
    }
    const old = new Set((before[k] ?? []) as unknown[]);
    const recs = (data[k] as unknown as Rec[]).filter((r) => !old.has(r));
    (part.data as unknown as Record<string, unknown>)[k] = recs;
    part.stamps[k] = Object.fromEntries(recs.map((r) => [recKey(k, r), now]));
    part.gone[k] = Object.fromEntries(Object.entries(gone[k] ?? {}).filter(([, t]) => t === now));
  }
  const id = uid();
  writeStash([...readStash(), { id, part }]);
  return id;
}
/** Käynnistyksessä: edellisellä kerralla kesken jäänyt mukaan. Jos se ehti tallentua, yhdistäminen ei muuta mitään. */
function takeStash() {
  const list = readStash();
  if (!list.length) return;
  try {
    for (const { part } of list) ({ data, stamps, gone } = mergeDisk({ data, stamps, gone }, part));
  } catch (e) {
    return console.error('Kesken jäänyt tallennus ei auennut', e);
  }
  prev = { ...data };
  void keep(commit(KEYS)).then(() => unstash(list.map((x) => x.id)), () => {});
}

/* ---------- kirjoitus selaimen muistiin ja muut välilehdet (ks. tabs.ts) ---------- */
// Pöllö voi olla auki monessa välilehdessä, ja lista kirjoitetaan aina kokonaan. Siksi jokainen kirjoitus tarkistaa samassa
// tapahtumassa, onko joku muu kirjoittanut tämän välilehden edellisen luvun jälkeen. Jos on, tilat yhdistetään ensin.

const REV = 'pollo.rev';
const STAMPS = 'pollo.sync.stamps', GONE = 'pollo.sync.gone';
/** Muistin tila, jonka tämä välilehti on nähnyt: "aikakausi|kirjoitus". Aikakausi vaihtuu, kun kaikki tiedot korvataan. */
let rev = '';
const epoch = (r: string) => r.split('|')[0];
let kv: ReturnType<typeof createStore> | undefined;
const db = () => (kv ??= createStore('keyval-store', 'keyval'));

/** Sivu on sulkeutumassa: vastausta kyselyyn ei ehkä ehditä käsitellä, joten viimeinen muutos kirjoitetaan suoraan. */
let leaving = false;
if (typeof window !== 'undefined') {
  addEventListener('pagehide', (e) => e.isTrusted && (leaving = true), true); // settle() lähettää samannimisen oman tapahtuman
  addEventListener('pageshow', () => (leaving = false), true);
}

let mergeDisk: (mine: SyncData, disk: SyncData) => SyncData = (mine) => mine;
export const setTabMerge = (f: typeof mergeDisk) => void (mergeDisk = f);
const storeSubs = new Set<() => void>();
/** Kun muutos on kirjoitettu selaimen muistiin. */
export const onStored = (f: () => void) => (storeSubs.add(f), () => void storeSubs.delete(f));

/** Lukee koko tilan avoimessa tapahtumassa. */
function readAll(s: IDBObjectStore, then: (d: SyncData) => void) {
  const names = [STAMPS, GONE, ...KEYS.map((k) => `pollo.v2.${k}`)];
  const reqs = names.map((n) => s.get(n));
  reqs[reqs.length - 1].onsuccess = () => {
    const d = empty() as unknown as Record<string, unknown>;
    KEYS.forEach((k, i) => reqs[i + 2].result !== undefined && (d[k] = reqs[i + 2].result));
    then({ data: d as unknown as Data, stamps: reqs[0].result ?? {}, gone: reqs[1].result ?? {} });
  };
}

/** Ottaa muistista tulleen tilan käyttöön kirjoittamatta sitä. */
function adopt(s: SyncData) {
  data = { ...s.data };
  stamps = s.stamps;
  gone = s.gone;
  prev = { ...data };
  emit();
  saveSubs.forEach((f) => f()); // synkka saa tietää muutoksesta
}

/** Kirjoittaa listat yhtenä tapahtumana: joko kaikki tai ei mitään. `replace`: tila vaihtui kokonaan (palautus, tyhjennys), sitä ei yhdistetä. */
function commit(keys: readonly Key[], replace = false): Promise<void> {
  return db()('readwrite', (s) =>
    new Promise<void>((ok, fail) => {
      const tx = s.transaction;
      tx.oncomplete = () => (ok(), storeSubs.forEach((f) => f()));
      tx.onerror = tx.onabort = () => fail(tx.error);
      const safe = (f: () => void) => () => {
        try {
          f();
        } catch (e) {
          fail(e);
          tx.abort();
        }
      };
      const write = (ks: readonly Key[], ep: string) => {
        for (const k of ks) s.put(data[k], `pollo.v2.${k}`);
        s.put(stamps, STAMPS);
        s.put(gone, GONE);
        const next = `${ep}|${uid()}`;
        s.put(next, REV);
        rev = next;
      };
      if (leaving && !replace) return safe(() => write(keys, epoch(rev)))();
      const q = s.get(REV);
      q.onsuccess = safe(() => {
        const disk = (q.result as string) ?? '';
        if (replace) return writeStash([]), write(KEYS, uid());
        if (disk === rev) return write(keys, epoch(rev));
        readAll(s, (d) =>
          safe(() => {
            // toinen välilehti korvasi kaiken: tämän välilehden vanha tila ei saa palata
            if (epoch(disk) !== epoch(rev)) return (rev = disk), adopt(d);
            adopt(mergeDisk({ data, stamps, gone }, d));
            write(KEYS, epoch(disk));
          })(),
        );
      });
    }),
  );
}

/** Hakee toisen välilehden tallentamat muutokset, jos niitä on. */
export function pullStored(): Promise<void> {
  return db()('readonly', (s) =>
    new Promise<void>((ok, fail) => {
      s.transaction.oncomplete = () => ok();
      s.transaction.onerror = s.transaction.onabort = () => fail(s.transaction.error);
      const q = s.get(REV);
      q.onsuccess = () => {
        const disk = (q.result as string) ?? '';
        if (disk === rev) return;
        readAll(s, (d) => {
          if (disk === rev) return;
          adopt(epoch(disk) === epoch(rev) ? mergeDisk({ data, stamps, gone }, d) : d);
          rev = disk; // tallentamatta oleva on nyt yhdistetyssä tilassa, ja sen oma kirjoitus on jo jonossa
        });
      };
    }),
  );
}

/* ---------- synkan kirjanpito ---------- */
// Jokaisen tietueen viimeisin muutosaika ja poistetut tietueet (milloin poistettu). Muutos tunnistetaan siitä,
// että muuttunut tietue on aina uusi olio (päivitykset tehdään { ...vanha, ...muutos }).

/** Listan tietue → avain [lista][tunniste] = aika (ms). */
export type Stamps = Partial<Record<Key, Record<string, number>>>;
type Rec = Record<string, unknown>;
export const recKey = (k: Key, r: Rec): string =>
  k === 'log' ? `${r.cardId}@${r.at}` : k === 'quizzes' ? `${r.pageId}@${r.at}` : k === 'jaksot' ? String(r.key) : String(r.id);
let stamps: Stamps = {};
let gone: Stamps = {};
let prev: Partial<Data> = {};
/** import: muutokset kirjataan, poistot eivät (varmuuskopion palautus ei poista muiden laitteiden tietoja). quiet: ei kirjata. */
let mode: 'normal' | 'import' | 'quiet' = 'normal';
const saveSubs = new Set<() => void>();
export const onSave = (f: () => void) => (saveSubs.add(f), () => void saveSubs.delete(f));

/** Aloituksen kysymykset. Uuden laitteen ensimmäinen vastaus ei saa korvata sitä, mitä toisella laitteella on jo. */
const FIRST = ['taso', 'startYear', 'current'];
/**
 * Asetuksilla on oma aika kentittäin; `s` on viimeisin kaikista (vanhat versiot lukevat vain sen).
 * Aloituksen ensivastaus kirjataan miinusmerkkisenä: varsinainen muutos voittaa sen aina, ja kahdesta ensivastauksesta vanhempi.
 */
export function stampSettings(st: Record<string, number>, before: Rec, after: Rec, now: number, importing = mode === 'import') {
  for (const f of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[f]) === JSON.stringify(after[f])) continue;
    if (after[f] === undefined && importing) delete st[f];
    else {
      // alkuvuosi ilman koulutasoa on jo lukio (ks. tasoOf), joten silloin koulutason valinta on oikea vaihto
      const first = before[f] === undefined && FIRST.includes(f) && !(f === 'taso' && before.startYear !== undefined);
      st[f] = first ? -now : now;
    }
    st.s = now;
  }
}

function track(k: Key, now: number) {
  const before = prev[k];
  const after = data[k];
  prev = { ...prev, [k]: after };
  if (mode === 'quiet' || before === after) return;
  const st = (stamps[k] ??= {});
  if (k === 'settings') return stampSettings(st, (before ?? {}) as Rec, after as unknown as Rec, now);
  const gn = (gone[k] ??= {});
  const old = new Map(((before ?? []) as Rec[]).map((r) => [recKey(k, r), r]));
  for (const r of after as unknown as Rec[]) {
    const id = recKey(k, r);
    if (old.get(id) !== r) {
      st[id] = now;
      delete gn[id];
    }
    old.delete(id);
  }
  if (mode === 'normal')
    for (const id of old.keys()) {
      gn[id] = now;
      delete st[id];
    }
}

export interface SyncData {
  data: Data;
  stamps: Stamps;
  gone: Stamps;
}
export const syncSnapshot = (): SyncData => ({ data, stamps, gone });

/** Laittaa yhdistetyn tilan paikalleen. Ei kirjaa muutoksia eikä käynnistä uutta synkkaa. */
export function applySync(s: SyncData) {
  mode = 'quiet';
  data = { ...s.data };
  stamps = s.stamps;
  gone = s.gone;
  save(...KEYS);
  mode = 'normal';
}

export function useData(): Data | null {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => (ready ? data : null),
  );
}
export const getData = () => data;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/* ---------- lookups ---------- */

export const livePages = (d: Data) => d.pages.filter((p) => !p.deleted);
export function pagesOf(d: Data, moduleId: string) {
  return d.pages.filter((p) => p.moduleId === moduleId && !p.deleted).sort((a, b) => a.order - b.order);
}
/** Kertaukseen kuuluvat kortit: sivu ei ole roskakorissa eikä kortti tauolla. */
export function liveCards(d: Data) {
  const live = new Set(livePages(d).map((p) => p.id));
  return d.cards.filter((c) => live.has(c.pageId) && !c.paused);
}
/** Moduulin kertaukseen kuuluvat kortit (tauolla olevat eivät). */
export function cardsOfModule(d: Data, moduleId: string) {
  const ids = new Set(pagesOf(d, moduleId).map((p) => p.id));
  return d.cards.filter((c) => ids.has(c.pageId) && !c.paused);
}
export const moduleOfPage = (d: Data, pageId: string) => {
  const p = d.pages.find((x) => x.id === pageId);
  return p ? d.modules.find((m) => m.id === p.moduleId) : undefined;
};
export const subjectOf = (d: Data, m?: Module) => (m ? d.subjects.find((s) => s.id === m.subjectId) : undefined);

/** Moduulilla on aina oma koepäivä (ei palkin mukaan): alkupuolisko ja seuraavaan jaksoon jatkuva. */
export const ownExam = (m: Module) => m.half === 1 || !!m.jatkuu;

/** Koepäivä: moduulin oma tai jakson koeviikon palkin mukainen. */
export function examDateOf(d: Data, m: Module): string | undefined {
  if (m.examDate) return m.examDate;
  if (!m.jakso || !m.palkki || ownExam(m)) return undefined;
  return d.jaksot.find((j) => j.key === m.jakso)?.examDays[m.palkki];
}

/* ---------- jaksot ---------- */

export const jaksoKey = (year: number, n: number) => `${year}-${n}`;
export const parseJakso = (k: string) => {
  const [y, n] = k.split('-').map(Number);
  return { year: y, n };
};
export function nextJakso(k: string) {
  const { year, n } = parseJakso(k);
  return n >= 5 ? jaksoKey(year + 1, 1) : jaksoKey(year, n + 1);
}
/** Kuukausi, jonka kalenteri näyttää ensin: jakson loppu (koeviikko) tai alkupuoliskolle jakson puoliväli. */
export function jaksoNear(d: Data, k: string, half?: 1 | 2): string {
  const set = Object.values(d.jaksot.find((j) => j.key === k)?.examDays ?? {}).filter(Boolean).sort();
  if (set.length && half !== 1) return set[0];
  const { year, n } = parseJakso(k);
  const m = (half === 1 ? [9, 10, 1, 3, 5] : [9, 11, 2, 4, 5])[n - 1] ?? 1;
  return `${m < 8 ? year + 1 : year}-${String(m).padStart(2, '0')}-15`;
}
/** Kesto: koko jakso, puolisko tai puolitoista jaksoa (alkaa jakson alussa tai puolivälissä). */
export const KESTOT = [
  ['', 'Koko jakso'],
  ['1', '1. puolisko'],
  ['2', '2. puolisko'],
  ['j', '1,5 jaksoa'],
  ['2j', '1,5 jaksoa, alkaa puolivälissä'],
] as const;
export type Kesto = (typeof KESTOT)[number][0];
export const kestoOf = (m: Module): Kesto => (m.jatkuu ? (m.half === 2 ? '2j' : 'j') : m.half === 1 ? '1' : m.half === 2 ? '2' : '');
/** Keston nimi, tyhjä jos koko jakso. */
export const kestoLabel = (m: Module) => (kestoOf(m) ? KESTOT.find((k) => k[0] === kestoOf(m))![1] : '');
/** Jakso, jossa moduuli päättyy. */
export const jaksoEnd = (m: Module) => (m.jatkuu && m.jakso ? nextJakso(m.jakso) : m.jakso);
/** Kuuluuko moduuli jaksoon (alkaa siinä tai jatkuu siihen edellisestä). */
export const inJakso = (m: Module, k?: string) => !!k && (m.jakso === k || jaksoEnd(m) === k);
/** Kuukausi, jonka moduulin koepäivän kalenteri näyttää ensin. */
export function examNear(d: Data, m: Module): string | undefined {
  if (!m.jakso) return undefined;
  return m.jatkuu ? jaksoNear(d, nextJakso(m.jakso), m.half === 2 ? undefined : 1) : jaksoNear(d, m.jakso, m.half);
}

export function jaksoLabel(d: Data, k: string) {
  const { year, n } = parseJakso(k);
  const vuosi = d.settings.startYear ? year - d.settings.startYear + 1 : null;
  return vuosi ? `${vuosi}. vuosi, jakso ${n}` : `Jakso ${n} (${year}–${String(year + 1).slice(2)})`;
}

export function updateSettings(patch: Partial<Settings>) {
  const next = { ...data.settings, ...patch } as Settings & Record<string, unknown>;
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k]; // tyhjät kentät pois
  data.settings = next;
  save('settings');
}

export function saveJakso(j: Jakso) {
  data.jaksot = [...data.jaksot.filter((x) => x.key !== j.key), j];
  save('jaksot');
}

/* ---------- oppiaineet ja moduulit ---------- */

const HUES: Record<string, number> = {
  ÄI: 18, MAA: 222, MAB: 222, ENA: 340, RUB1: 48, RUA: 48, FY: 262, KE: 160, BI: 110, GE: 85,
  HI: 30, YH: 200, PS: 300, FI: 280, UE: 60, UO: 60, ET: 60, TE: 130, LI: 0, MU: 320, KU: 190, OP: 40, B2: 10, B3: 180,
};

export function addSubject(code: string, name: string): Subject {
  const have = data.subjects.find((s) => s.code === code && s.name === name);
  if (have) return have;
  const hue = HUES[code] ?? [...code].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  const s: Subject = { id: uid(), code, name: name.trim(), hue, created: Date.now() };
  data.subjects = [...data.subjects, s];
  save('subjects');
  return s;
}

export function updateSubject(id: string, patch: Partial<Subject>) {
  data.subjects = data.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s));
  save('subjects');
}

export function addModule(m: Omit<Module, 'id' | 'created'>): Module {
  const x: Module = { ...m, code: m.code.trim(), name: m.name.trim(), id: uid(), created: Date.now() };
  data.modules = [...data.modules, x];
  save('modules');
  return x;
}

export function updateModule(id: string, patch: Partial<Module>) {
  data.modules = data.modules.map((m) => (m.id === id ? { ...m, ...patch } : m));
  save('modules');
}

/** Keston vaihto. Omaan koepäivään siirtyvä saa palkin päivän, ettei asetettu päivä katoa. */
export function setKesto(m: Module, k: Kesto) {
  const half = k === '1' ? 1 : k.startsWith('2') ? 2 : undefined;
  const jatkuu = k.endsWith('j') || undefined;
  const keep = (half === 1 || jatkuu) && !ownExam(m) && !m.examDate ? examDateOf(data, m) : undefined;
  updateModule(m.id, { half, jatkuu, ...(keep ? { examDate: keep } : {}) });
  // jos palkin päivä oli vain tämän moduulin, se siirtyy kokonaan moduulille (muuten se ohjautuisi loppupuoliskolle)
  const j = data.jaksot.find((x) => x.key === m.jakso);
  if (keep && j && m.palkki && !data.modules.some((x) => x.id !== m.id && x.jakso === m.jakso && x.palkki === m.palkki && !ownExam(x))) {
    const examDays = { ...j.examDays };
    delete examDays[m.palkki];
    saveJakso({ ...j, examDays });
  }
}

/** Poistaa moduulin vain, jos sillä ei ole yhtään sivua (ei edes roskakorissa). */
/** Kumoa moduulin poisto: moduuli takaisin sellaisenaan. */
export function restoreModule(m: Module) {
  if (data.modules.some((x) => x.id === m.id)) return;
  data.modules = [...data.modules, m];
  save('modules');
}

export function deleteModuleIfEmpty(id: string) {
  if (data.pages.some((p) => p.moduleId === id)) return false;
  data.modules = data.modules.filter((m) => m.id !== id);
  save('modules');
  return true;
}

/* ---------- opiskeluaika ---------- */

export function addOpiskelu(o: Omit<Opiskelu, 'id'>) {
  const x = { ...o, id: uid() } as Opiskelu;
  if (!x.moduleId) delete x.moduleId;
  data.opiskelu = [...data.opiskelu, x];
  save('opiskelu');
}

/* ---------- kysymykset opettajalle ---------- */

export function addKysymys(moduleId: string, text: string): Kysymys {
  const x: Kysymys = { id: uid(), moduleId, text, created: Date.now() };
  data.kysymykset = [...data.kysymykset, x];
  save('kysymykset');
  return x;
}
/** Muutos; undefined-arvo poistaa kentän. */
export function updateKysymys(id: string, patch: Partial<Omit<Kysymys, 'id' | 'created' | 'moduleId'>>) {
  data.kysymykset = data.kysymykset.map((k) => {
    if (k.id !== id) return k;
    const n = { ...k, ...patch } as Record<string, unknown>;
    for (const key of Object.keys(n)) if (n[key] === undefined) delete n[key];
    return n as unknown as Kysymys;
  });
  save('kysymykset');
}
export function deleteKysymys(id: string) {
  data.kysymykset = data.kysymykset.filter((k) => k.id !== id);
  save('kysymykset');
}
export function restoreKysymys(k: Kysymys, at: number) {
  if (data.kysymykset.some((x) => x.id === k.id)) return;
  data.kysymykset = [...data.kysymykset.slice(0, at), k, ...data.kysymykset.slice(at)];
  save('kysymykset');
}

/* ---------- läksyt ---------- */

export function addLaksy(l: Omit<Laksy, 'id' | 'created'>): Laksy {
  const x = { ...l, id: uid(), created: Date.now() } as Laksy & Record<string, unknown>;
  for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k]; // tyhjät kentät pois
  data.laksyt = [...data.laksyt, x];
  save('laksyt');
  return x;
}
/** Muutos; undefined-arvo poistaa kentän. */
export function updateLaksy(id: string, patch: Partial<Omit<Laksy, 'id' | 'created'>>) {
  data.laksyt = data.laksyt.map((l) => {
    if (l.id !== id) return l;
    const n = { ...l, ...patch } as Record<string, unknown>;
    for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k];
    return n as unknown as Laksy;
  });
  save('laksyt');
}
export function deleteLaksy(id: string) {
  data.laksyt = data.laksyt.filter((l) => l.id !== id);
  save('laksyt');
}
/** Kumoa: poistettu läksy takaisin samalle paikalle. */
export function restoreLaksy(l: Laksy, at: number) {
  if (data.laksyt.some((x) => x.id === l.id)) return;
  data.laksyt = [...data.laksyt.slice(0, at), l, ...data.laksyt.slice(at)];
  save('laksyt');
}

/** Find the LOPS subject a module code belongs to (BI2 → Biologia). */
export function lopsFor(code: string) {
  for (const s of LOPS) {
    const m = s.modules.find((x) => x[0].toUpperCase() === code.toUpperCase());
    if (m) return { subject: s, module: m };
  }
  return null;
}

/* ---------- sivut ---------- */

export function addPage(p: Pick<Page, 'moduleId' | 'type' | 'title'> & Partial<Pick<Page, 'body' | 'sourceId' | 'folderId' | 'created' | 'updated'>>): Page {
  const now = Date.now();
  const order = Math.max(0, ...data.pages.filter((x) => x.moduleId === p.moduleId).map((x) => x.order + 1));
  if (!p.folderId) delete p.folderId;
  const x: Page = { body: '', created: now, updated: now, ...p, id: uid(), order };
  data.pages = [...data.pages, x];
  save('pages');
  return x;
}

/** Sisällön muutos (otsikko tai teksti) tallentaa ensin vanhan tilan versiohistoriaan. */
export function updatePage(id: string, patch: Partial<Page>, why: Version['why'] = 'muokkaus') {
  const old = data.pages.find((p) => p.id === id);
  const changes = old && ((patch.body !== undefined && patch.body !== old.body) || (patch.title !== undefined && patch.title !== old.title));
  const kept = changes && keepVersion(old, why);
  data.pages = data.pages.map((p) => (p.id === id ? { ...p, ...patch, updated: Date.now() } : p));
  save(...(kept ? (['pages', 'versions'] as Key[]) : (['pages'] as Key[])));
}

/** Tekstin korjaus kaikkeen tekoälyn tekemään. Sivun vanha tila jää versiohistoriaan, eikä sivu nouse viimeksi muokatuksi. */
export function fixTexts(f: (t: string) => string) {
  const same = <T,>(l: T[], g: (x: T) => T): T[] => {
    const n = l.map((x) => {
      const y = g(x);
      return JSON.stringify(y) === JSON.stringify(x) ? x : y;
    });
    return n.some((x, i) => x !== l[i]) ? n : l;
  };
  const o = (t: string | undefined) => (t ? f(t) : t);
  const modules = same(data.modules, (m) => ({
    ...m,
    ...(m.suunnitelma && { suunnitelma: { ...m.suunnitelma, tyot: m.suunnitelma.tyot.map((t) => ({ ...t, aihe: f(t.aihe), text: f(t.text) })) } }),
    ...(m.laskukoe && { laskukoe: { ...m.laskukoe, tehtavat: m.laskukoe.tehtavat.map((t) => ({ ...t, q: f(t.q), aihe: f(t.aihe), tyyppi: f(t.tyyppi) })) } }),
  }));
  const pages = same(data.pages, (p) =>
    p.deleted
      ? p
      : {
          ...p,
          title: f(p.title),
          ...(p.type === 'muistiinpano' && { body: f(p.body) }),
          ...(p.quiz && { quiz: p.quiz.map((q) => ({ ...q, q: f(q.q), options: q.options?.map(f), ...(q.text && { text: f(q.text) }), ...(q.explain && { explain: f(q.explain) }) })) }),
        },
  );
  // sanakorteissa on vierasta kieltä
  const cards = same(data.cards, (c) => (c.kind === 'sana' ? c : { ...c, front: f(c.front), back: f(c.back), ...(c.quote && { quote: o(c.quote) }) }));
  const keys: Key[] = [];
  if (modules !== data.modules) keys.push('modules');
  if (cards !== data.cards) keys.push('cards');
  if (pages !== data.pages) {
    keys.push('pages');
    const old = data.pages;
    if (pages.filter((p, i) => p !== old[i] && (p.body !== old[i].body || p.title !== old[i].title) && keepVersion(old[i], 'tekoäly')).length) keys.push('versions');
    data.pages = pages.map((p, i) => (p === old[i] ? p : { ...p, updated: p.updated + 1 }));
  }
  data.modules = modules;
  data.cards = cards;
  if (keys.length) save(...keys);
}

/* ---------- versiohistoria ---------- */

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
export const versionsOf = (d: Data, pageId: string) => d.versions.filter((v) => v.pageId === pageId).sort((a, b) => b.at - a.at);

/** Tavallinen muokkaus: enintään 10 min välein. Tekoäly, palautus, poisto ja synkka: aina. Tyhjää tai samaa sisältöä ei tallenneta. */
function keepVersion(p: Page, why: Version['why']) {
  if (!p.body.trim() && !p.title.trim()) return false;
  const last = data.versions.filter((v) => v.pageId === p.id).reduce<Version | undefined>((a, v) => (!a || v.saved > a.saved ? v : a), undefined);
  if (last && last.body === p.body && last.title === p.title) return false;
  if (why === 'muokkaus' && last && Date.now() - last.saved < 10 * MIN) return false;
  data.versions = [...data.versions, { id: uid(), pageId: p.id, at: p.updated, saved: Date.now(), title: p.title, body: p.body, why }];
  return true;
}

/** 30 päivää kaikki, sitä vanhemmista sivua kohden viimeisin kultakin päivältä. */
export function pruneList(versions: Version[], now = Date.now()) {
  const day = new Map<string, Version>();
  for (const v of versions) {
    if (now - v.saved < 30 * DAY) continue;
    const k = v.pageId + new Date(v.at).toDateString();
    const has = day.get(k);
    if (!has || v.at > has.at) day.set(k, v);
  }
  return versions.filter((v) => now - v.saved < 30 * DAY || day.get(v.pageId + new Date(v.at).toDateString()) === v);
}

/** Palautus: nykyinen tila talteen ensin, joten palautuksenkin voi perua. */
export function restoreVersion(v: Version) {
  updatePage(v.pageId, { title: v.title, body: v.body }, 'palautus');
}

/** Siirtää sivun toiseen moduuliin kortteineen (loppuun) tai saman moduulin kansioon. Ei muuta muokkausaikaa. */
export function movePage(id: string, moduleId: string, folderId?: string) {
  const p = data.pages.find((x) => x.id === id);
  if (!p) return;
  const order = p.moduleId === moduleId ? p.order : Math.max(0, ...data.pages.filter((x) => x.moduleId === moduleId).map((x) => x.order + 1));
  data.pages = data.pages.map((x) => {
    if (x.id !== id) return x;
    const { folderId: _old, ...rest } = x;
    return folderId ? { ...rest, moduleId, order, folderId } : { ...rest, moduleId, order };
  });
  save('pages');
}

/** Kumoa siirto: sivu takaisin entiseen moduuliin, kansioon ja kohtaan (kansio vain, jos se on yhä olemassa). */
export function unmovePage(was: Pick<Page, 'id' | 'moduleId' | 'order' | 'folderId'>) {
  const fid = was.folderId && data.folders.some((f) => f.id === was.folderId) ? was.folderId : undefined;
  data.pages = data.pages.map((x) => {
    if (x.id !== was.id) return x;
    const { folderId: _old, ...rest } = x;
    return fid ? { ...rest, moduleId: was.moduleId, order: was.order, folderId: fid } : { ...rest, moduleId: was.moduleId, order: was.order };
  });
  save('pages');
}

/* ---------- kansiot ---------- */

/** Luonnollinen järjestys: numerot lukuina (3.2 ennen 3.10), isot ja pienet kirjaimet samanarvoisia. */
export const natCmp = new Intl.Collator('fi', { numeric: true, sensitivity: 'base' }).compare;
export const foldersOf = (d: Data, moduleId: string) => d.folders.filter((f) => f.moduleId === moduleId).sort((a, b) => a.order - b.order || natCmp(a.name, b.name));
/** Kansio, jossa sivu on (jos kansio on olemassa). */
export const folderOf = (d: Data, p?: Page) => (p?.folderId ? d.folders.find((f) => f.id === p.folderId) : undefined);

export function addFolder(moduleId: string, name: string): Folder {
  const order = Math.max(0, ...data.folders.filter((f) => f.moduleId === moduleId).map((f) => f.order + 1));
  const f: Folder = { id: uid(), moduleId, name: name.trim() || 'Kansio', order, created: Date.now() };
  data.folders = [...data.folders, f];
  save('folders');
  return f;
}
export function renameFolder(id: string, name: string) {
  if (!name.trim()) return;
  data.folders = data.folders.map((f) => (f.id === id ? { ...f, name: name.trim() } : f));
  save('folders');
}
/** Kansion poisto: sivut jäävät moduuliin (mitään ei katoa). */
export function deleteFolder(id: string) {
  data.folders = data.folders.filter((f) => f.id !== id);
  data.pages = data.pages.map((p) => {
    if (p.folderId !== id) return p;
    const { folderId: _f, ...rest } = p;
    return rest;
  });
  save('folders', 'pages');
}

/** Kumoa kansion poisto: kansio ja sen sivut takaisin. */
export function restoreFolder(f: Folder, pageIds: string[]) {
  if (!data.folders.some((x) => x.id === f.id)) data.folders = [...data.folders, f];
  const ids = new Set(pageIds);
  data.pages = data.pages.map((p) => (ids.has(p.id) && !p.folderId ? { ...p, folderId: f.id } : p));
  save('folders', 'pages');
}

/** Uusi järjestys moduulin sivuille (ei muuta muokkausaikaa). */
export function reorderPages(ids: string[]) {
  const at = new Map(ids.map((id, i) => [id, i]));
  data.pages = data.pages.map((p) => (at.has(p.id) ? { ...p, order: at.get(p.id)! } : p));
  save('pages');
}

/** Kiinnitys moduulin alkuun. Ei muuta muokkausaikaa. */
/** Avoimet editorit. Kesken oleva kirjoitus tallennetaan heti, kun jokin toiminto (esim. Kumoa) tarvitsee sivun tuoreen tekstin. */
export const flushers = new Set<() => void>();
export const flushEditors = () => flushers.forEach((f) => f());

/** Kesken olevat tallennukset selaimen muistiin. */
const writes = new Set<Promise<unknown>>();
function keep(p: Promise<unknown>) {
  writes.add(p);
  p.then(
    () => writes.delete(p),
    (e) => (writes.delete(p), saveFailed(e)),
  );
  return p;
}

/* ---------- tallennus epäonnistui (laite täynnä tai selain estää) ---------- */

export type SaveError = { full: boolean } | null;
let saveError: SaveError = null;
let retry = 0;
const errSubs = new Set<() => void>();
const setSaveError = (e: SaveError) => ((saveError = e), errSubs.forEach((f) => f()));
export const useSaveError = () => useSyncExternalStore((f) => (errSubs.add(f), () => void errSubs.delete(f)), () => saveError);
function saveFailed(e: unknown) {
  console.error('Tallennus epäonnistui', e);
  if (!saveError) setSaveError({ full: (e as Error)?.name === 'QuotaExceededError' });
  clearTimeout(retry);
  retry = window.setTimeout(() => void saveAgain(), 20_000);
}
/** Kirjoittaa koko tilan uudelleen. Varoitus poistuu vasta, kun kaikki on tallessa. */
export async function saveAgain() {
  clearTimeout(retry);
  try {
    await commit(KEYS);
    setSaveError(null);
    return true;
  } catch (e) {
    saveFailed(e);
    return false;
  }
}
/** Tallentaa kesken olevat muokkaukset ja odottaa, että kaikki on kirjoitettu muistiin (ennen sivun uudelleenlatausta). */
export async function settle() {
  flushEditors();
  dispatchEvent(new Event('pagehide')); // kartta, laskuvihko ja harjoitus tallentavat tästä
  while (writes.size) await Promise.allSettled([...writes]);
}

export function setPinned(id: string, on: boolean) {
  data.pages = data.pages.map((p) => {
    if (p.id !== id) return p;
    const { pinned: _p, ...rest } = p;
    return on ? { ...rest, pinned: Date.now() } : rest;
  });
  save('pages');
}

/** Kopio sivusta heti alkuperäisen perään samaan kansioon. Kortit, visatulokset ja historia eivät tule mukaan. */
export function duplicatePage(id: string, title: string): Page | undefined {
  const p = data.pages.find((x) => x.id === id);
  if (!p) return;
  const now = Date.now();
  const { pinned: _p, deleted: _d, ...rest } = p;
  const copy: Page = { ...rest, id: uid(), title, created: now, updated: now, order: p.order + 0.5 };
  const list = [...data.pages, copy];
  const ids = list.filter((x) => x.moduleId === p.moduleId).sort((a, b) => a.order - b.order).map((x) => x.id);
  const at = new Map(ids.map((x, i) => [x, i]));
  data.pages = list.map((x) => (at.has(x.id) && at.get(x.id) !== x.order ? { ...x, order: at.get(x.id)! } : x));
  save('pages');
  return data.pages.find((x) => x.id === copy.id);
}

/** Roskakoriin: sivu, kortit ja kertaushistoria säilyvät. */
export const trashPage = (id: string) => updatePage(id, { deleted: Date.now() });
export const restorePage = (id: string) => updatePage(id, { deleted: undefined });

/** Lopullinen poisto roskakorista. */
export function purgePage(id: string) {
  const cardIds = new Set(data.cards.filter((c) => c.pageId === id).map((c) => c.id));
  data.pages = data.pages.filter((p) => p.id !== id);
  data.cards = data.cards.filter((c) => c.pageId !== id);
  data.log = data.log.filter((l) => !cardIds.has(l.cardId.replace(/~r$/, '')));
  data.quizzes = data.quizzes.filter((q) => q.pageId !== id);
  data.versions = data.versions.filter((v) => v.pageId !== id);
  save('pages', 'cards', 'log', 'quizzes', 'versions');
  void dropUnused(usedFiles());
}

/** Kuvat, joihin jokin sivu tai versio viittaa. */
export const usedFiles = (d: Data = data) =>
  new Set([...filesIn(JSON.stringify([d.pages.map((p) => p.body), d.versions.map((v) => v.body)])), ...d.cards.flatMap((c) => (c.img ? [c.img] : []))]);

/* ---------- kortit ---------- */

export function addCards(list: (Pick<Card, 'pageId' | 'front' | 'back'> & Partial<Pick<Card, 'quote' | 'kind' | 'example' | 'img'>>)[]) {
  const now = Date.now();
  const key = (c: { pageId: string; front: string }) => `${c.pageId}|${c.front.trim().toLowerCase()}`;
  const have = new Set(data.cards.map(key));
  const fresh = list
    .filter((c) => c.front.trim() && c.back.trim())
    .filter((c) => {
      const k = key(c);
      if (have.has(k)) return false;
      have.add(k);
      return true;
    })
    .map((c, i) => ({ ...c, front: c.front.trim(), back: c.back.trim(), id: uid(), created: now + i, srs: newSrs(), ...(c.kind === 'sana' ? { rev: newSrs() } : {}) }));
  data.cards = [...data.cards, ...fresh];
  save('cards');
  return fresh.length;
}

/** Laskuvihkon tehtävästä tehtäväkortti; jos kortti on jo, sen teksti päivittyy ja kertausaikataulu säilyy. */
export function putTaskCard(pageId: string, taskId: string, front: string, back: string) {
  const old = data.cards.find((c) => c.taskId === taskId && c.pageId === pageId);
  if (old) {
    updateCard(old.id, { front, back });
    return old.id;
  }
  const c: Card = { id: uid(), pageId, taskId, front, back, created: Date.now(), srs: newSrs() };
  data.cards = [...data.cards, c];
  save('cards');
  return c.id;
}

export function updateCard(id: string, patch: Partial<Card>) {
  data.cards = data.cards.map((c) => (c.id === id ? { ...c, ...patch } : c));
  save('cards');
}

export function deleteCard(id: string) {
  data.cards = data.cards.filter((c) => c.id !== id);
  save('cards');
}
/** Monta korttia pois kerralla (pikakorttien Kumoa). */
export function deleteCards(ids: string[]) {
  const gone = new Set(ids);
  data.cards = data.cards.filter((c) => !gone.has(c.id));
  save('cards');
}
/** Kuten addCards, ja lisäksi Kumoa, joka poistaa juuri lisätyt kortit. */
export function addCardsUndo(list: Parameters<typeof addCards>[0]) {
  const n = addCards(list);
  const ids = n ? data.cards.slice(-n).map((c) => c.id) : [];
  return { n, undo: () => deleteCards(ids) };
}
/** Kuvan peittokorttien ryhmä talteen: laatikko = kortti. Säilyneiden laatikoiden kortit pitävät kertausaikataulunsa,
 * poistettujen laatikoiden kortit poistuvat. Tyhjä lista poistaa koko ryhmän. Palauttaa Kumoa-toiminnon. */
export function putOcclusion(pageId: string, img: string, title: string, items: OccItem[], g: string = uid()) {
  const before = data.cards.filter((c) => c.occ?.g === g);
  const boxes = items.map((x) => x.box);
  const t = title.trim();
  const now = Date.now();
  const made: Card[] = items.map((x, i) => {
    const old = before.find((c) => c.id === x.id);
    const occ = { g, t, boxes, i };
    const fields = { front: occFront(t, i), back: x.label.trim(), img, occ };
    return old ? { ...old, ...fields } : { id: uid(), pageId, created: now + i, srs: newSrs(), ...fields };
  });
  const place = (list: Card[]) => {
    const at = data.cards.findIndex((c) => c.occ?.g === g);
    const rest = data.cards.filter((c) => c.occ?.g !== g);
    data.cards = at < 0 ? [...rest, ...list] : [...rest.slice(0, at), ...list, ...rest.slice(at)];
    save('cards');
  };
  place(made);
  const kept = new Set(made.map((c) => c.id));
  return { g, n: made.length, added: made.filter((c) => !before.some((b) => b.id === c.id)).length, removed: before.filter((c) => !kept.has(c.id)).length, undo: () => place(before) };
}
/** Kumoa poisto: kortti takaisin sellaisenaan (kertausaikataulu säilyy). */
export function restoreCard(c: Card) {
  if (data.cards.some((x) => x.id === c.id)) return;
  data.cards = [...data.cards, c];
  save('cards');
}
export const setPaused = (id: string, on: boolean) => updateCard(id, { paused: on ? Date.now() : undefined });

const setSide = (key: string, srs: Srs) => {
  const rev = key.endsWith('~r');
  const id = key.replace(/~r$/, '');
  data.cards = data.cards.map((c) => (c.id === id ? (rev ? { ...c, rev: srs } : { ...c, srs }) : c));
};
/** key = kortin id tai sanakortin toinen suunta "id~r". Palauttaa kirjauksen ajan (perumista varten). */
export function logReview(key: string, rating: number, srs: Srs) {
  const at = Date.now();
  setSide(key, srs);
  data.log = [...data.log, { cardId: key, at, rating }];
  save('cards', 'log');
  return at;
}
/** Peru arvio: kortin aiempi aikataulu takaisin ja kirjaus pois historiasta. */
export function undoReview(key: string, srs: Srs, at: number) {
  setSide(key, srs);
  data.log = data.log.filter((l) => !(l.cardId === key && l.at === at));
  save('cards', 'log');
}

export function addQuizResult(r: QuizResult) {
  data.quizzes = [...data.quizzes, r];
  save('quizzes');
}

/* ---------- varmuuskopio ---------- */

export async function exportData(): Promise<string> {
  const files = await readFiles([...usedFiles()]);
  return JSON.stringify({ app: 'pollo', version: VERSION, at: Date.now(), ...data, files });
}

export async function importData(json: string) {
  const j = JSON.parse(json);
  if (j.app !== 'pollo') throw new Error('Tämä ei ole Pöllön varmuuskopio.');
  const d = j.version === VERSION ? j : migrate(j as V1);
  const next = empty() as unknown as Record<string, unknown>;
  for (const k of LISTS) next[k] = Array.isArray(d[k]) ? d[k] : [];
  next.settings = d.settings && typeof d.settings === 'object' ? d.settings : {};
  if (d.files && typeof d.files === 'object') await putFiles(d.files);
  data = next as unknown as Data;
  mode = 'import';
  save(...KEYS);
  mode = 'normal';
}

/** Tyhjentää vain tämän laitteen (ei kirjaa poistoja, joten synkka ei poista muiden laitteiden tietoja). */
export function wipeData() {
  data = empty();
  stamps = {};
  gone = {};
  prev = { ...data };
  emit();
  void keep(commit(KEYS, true));
}

/* ---------- siirto vanhasta prototyypistä ---------- */

interface V1 {
  courses?: { id: string; name: string; examDate?: string; created: number }[];
  materials?: { id: string; courseId: string; title: string; text: string; created: number; notes?: string; quiz?: QuizQ[] }[];
  cards?: { id: string; courseId: string; materialId?: string; front: string; back: string; created: number; srs: Srs }[];
  log?: LogEntry[];
  quizzes?: { materialId: string; at: number; right: number; total: number }[];
}

function migrate(v: V1): Data {
  const d = empty();
  const subjByCode = new Map<string, Subject>();
  const subject = (code: string, name: string) => {
    const k = code + '|' + name;
    if (!subjByCode.has(k)) {
      const s: Subject = { id: uid(), code, name, hue: HUES[code] ?? 30, created: Date.now() };
      subjByCode.set(k, s);
      d.subjects.push(s);
    }
    return subjByCode.get(k)!;
  };
  const modOf = new Map<string, string>();
  for (const c of v.courses ?? []) {
    const code = c.name.match(/^[A-ZÄÖ]{1,5}\d{1,2}/i)?.[0] ?? '';
    const hit = code ? lopsFor(code) : null;
    const s = hit ? subject(hit.subject.code, hit.subject.name) : subject('', 'Muut');
    const m: Module = { id: c.id, subjectId: s.id, code: hit ? hit.module[0] : '', name: hit ? hit.module[1] : c.name, examDate: c.examDate, created: c.created };
    d.modules.push(m);
    modOf.set(c.id, m.id);
  }
  // materiaali → materiaalisivu (+ muistiinpanosivu, jos muistiinpanot oli tehty)
  const cardPage = new Map<string, string>();
  const quizPage = new Map<string, string>();
  const order = new Map<string, number>();
  const next = (mid: string) => {
    const n = order.get(mid) ?? 0;
    order.set(mid, n + 1);
    return n;
  };
  for (const m of v.materials ?? []) {
    const mid = modOf.get(m.courseId);
    if (!mid) continue;
    const mat: Page = { id: m.id, moduleId: mid, type: 'materiaali', title: m.title, body: m.text, order: next(mid), created: m.created, updated: m.created };
    d.pages.push(mat);
    let target = mat;
    if (m.notes) {
      target = { id: uid(), moduleId: mid, type: 'muistiinpano', title: m.title, body: m.notes, sourceId: m.id, order: next(mid), created: m.created, updated: m.created };
      d.pages.push(target);
    }
    if (m.quiz) target.quiz = m.quiz;
    cardPage.set(m.id, target.id);
    quizPage.set(m.id, target.id);
  }
  // kortit ilman materiaalia → moduulin muistiinpanosivu "Kortit"
  const loose = new Map<string, string>();
  for (const c of v.cards ?? []) {
    let pid = c.materialId ? cardPage.get(c.materialId) : undefined;
    if (!pid) {
      const mid = modOf.get(c.courseId);
      if (!mid) continue;
      if (!loose.has(mid)) {
        const p: Page = { id: uid(), moduleId: mid, type: 'muistiinpano', title: 'Kortit', body: '', order: next(mid), created: c.created, updated: c.created };
        d.pages.push(p);
        loose.set(mid, p.id);
      }
      pid = loose.get(mid)!;
    }
    d.cards.push({ id: c.id, pageId: pid, front: c.front, back: c.back, created: c.created, srs: c.srs });
  }
  d.log = v.log ?? [];
  d.quizzes = (v.quizzes ?? []).flatMap((q) => (quizPage.has(q.materialId) ? [{ pageId: quizPage.get(q.materialId)!, at: q.at, right: q.right, total: q.total }] : []));
  return d;
}
