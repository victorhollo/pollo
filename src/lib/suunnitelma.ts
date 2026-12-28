// Harjoitussuunnitelma: moduulin koko materiaali ja opetussuunnitelman sisällöt tehtävätyypeiksi, jotka jaetaan päiville kokeeseen asti.
// Tekoäly löytää aiheet ja tehtävätyypit, mutta päivät jakaa sovellus, joten väliin jääneet työt voi siirtää ilman tekoälyä.
import { AiError, ask, chunks, LANG, loadAi, parseJson, PROVIDERS, type TaskVariant } from './ai';
import { addPage, getData, livePages, uid, updateModule, updatePage, type Module, type Page, type Suunnitelma, type SuunnitelmaTyo } from './db';
import { laskuaine, sameAnswer, TARKISTUS_OHJE, TEHTAVA_OHJE, type Aine } from './laskuaine';
import { LASKU_OHJE, vastaus } from './lasku';
import { mdToHtml, noteMd } from './note';
import { pageTitle } from './title';
import { blockText, isVihko, onAiemmat, prependTask, readDoc, vihkoText, type MbBlock } from './vihko';

export const TASOT = ['Perus', 'Soveltava', 'Koetaso'] as const;
/** Enintään näin monta työtä päivää kohden, kun samoja tyyppejä kerrataan vaikeampina. */
const PER_DAY = 6;
export const VIHKON_NIMI = 'Laskuharjoitus';

export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Päivät tästä päivästä koetta edeltävään päivään, koepäivänä vain se päivä. */
export function daysUntil(from: string, exam: string): string[] {
  const out: string[] = [];
  const [y, m, d] = from.split('-').map(Number);
  for (let i = 0; i < 400; i++) {
    const day = isoDay(new Date(y, m - 1, d + i, 12));
    if (day >= exam) break;
    out.push(day);
  }
  return out.length ? out : [from];
}

/** Pudotusjärjestys, kun kaikki ei mahdu: 0 = aloitettu (ei koskaan pois), 1 = kokeilematon tai heikko tyyppi, 2 = jo osattu tyyppi. */
function arvo(list: SuunnitelmaTyo[]) {
  const last = new Map<string, SuunnitelmaTyo>();
  for (const t of list) if (t.kind === 'laske' && t.tulos && t.done && (last.get(t.text)?.done ?? -1) < t.done) last.set(t.text, t);
  const palaa = new Set(list.filter((t) => t.askel && !t.done).map((t) => t.text));
  const osattu = (text: string) => last.get(text)?.tulos === 'osattu' && !palaa.has(text);
  const aihe = (a: string) => {
    const ts = list.filter((t) => t.kind === 'laske' && t.aihe === a);
    return ts.length > 0 && ts.every((t) => osattu(t.text));
  };
  return (t: SuunnitelmaTyo) => (t.blockId || t.vihkoId ? 0 : (t.kind === 'laske' ? osattu(t.text) : aihe(t.aihe)) ? 2 : 1);
}

/**
 * Tekemättömät työt tasaisesti jäljellä oleville päiville, järjestys säilyy. Tehdyt pysyvät paikallaan.
 * `cap` (ks. perDay): enintään näin monta työtä päivässä, tehdyt ja palaavat mukaan luettuina. Mitä ei mahdu,
 * merkitään lisätyöksi (lisa): se ei ole päivän töissä, mutta Seuraava tehtävä tarjoaa sitä.
 * Pois jäävät ensin osatut tyypit, sitten listan loppupää (vaikeammat ja kevyemmät, ks. buildTyot).
 * Palaava väärin mennyt ja aloitettu tehtävä eivät jää pois koskaan.
 */
export function spread(list: SuunnitelmaTyo[], from: string, exam: string, cap = Infinity): SuunnitelmaTyo[] {
  const max = Math.max(1, cap);
  const load = new Map<string, number>();
  const add = (d: string) => load.set(d, (load.get(d) ?? 0) + 1);
  const room = (d: string) => max - (load.get(d) ?? 0);
  for (const t of list) {
    // osattujen ylläpito (yllapito) ei kuulu kokeen tahtiin: se ei vie tilaa eikä sitä siirretä
    if (t.yllapito) continue;
    if (t.done) add(isoDay(new Date(t.done)));
    else if (t.askel && t.day >= from) add(t.day);
  }
  const out = list.slice();
  // palaavilla on oma päivänsä: vain myöhässä oleva siirtyy, ensimmäiseen päivään, jolla on tilaa (myös kokeen jälkeen)
  list.forEach((t, i) => {
    if (t.done || !t.askel || t.day >= from) return;
    let d = from;
    while (room(d) <= 0) d = plusDays(d, 1);
    out[i] = { ...t, day: d };
    add(d);
  });
  // kokeen jälkeen muita töitä ei enää siirretä
  if (exam < from) return out;
  const days = daysUntil(from, exam);
  const free = list.flatMap((t, i) => (t.done || t.askel || t.yllapito ? [] : [i]));
  const total = days.reduce((n, d) => n + Math.max(0, room(d)), 0);
  let keep = new Set(free);
  if (free.length > total) {
    const rank = arvo(list);
    keep = new Set([...free].sort((x, y) => rank(list[x]) - rank(list[y]) || x - y).slice(0, total));
  }
  // montako kullekin päivälle: aina sille, jolla on vähiten töitä, tasapelissä aiemmalle
  const q = days.map(() => 0);
  const size = (j: number) => (load.get(days[j]) ?? 0) + q[j];
  for (let k = 0; k < keep.size; k++) {
    let best = -1;
    for (let j = 0; j < days.length; j++) if (room(days[j]) - q[j] > 0 && (best < 0 || size(j) < size(best))) best = j;
    q[best]++;
  }
  let j = 0;
  for (const i of free) {
    const { lisa: _l, ...t } = list[i];
    if (!keep.has(i)) {
      out[i] = list[i].lisa && list[i].day === days.at(-1) ? list[i] : { ...t, day: days.at(-1)!, lisa: true };
      continue;
    }
    while (!q[j]) j++;
    q[j]--;
    out[i] = list[i].day === days[j] && !list[i].lisa ? list[i] : { ...t, day: days[j] };
  }
  return out;
}

/**
 * Päivän katto väliin jääneiden päivien jälkeen. Suunnitelman tavallinen tahti on sen omat työt jaettuna
 * päiville teosta kokeeseen (vanhasta suunnitelmasta siirretyt tehdyt eivät kuulu tahtiin).
 * Kiriä saa kaksi työtä päivässä, mutta ei yli PER_DAY:n, jota buildTyot ei muutenkaan ylitä:
 * enemmän ei yhdessä illassa ehdi kunnolla. Jos tahti on jo tiheämpi (koe lähellä), katto on tahti itse.
 */
export function perDay(s: Suunnitelma, exam = s.exam): number {
  const planned = s.tyot.filter((t) => !t.askel && !t.yllapito && (!t.done || t.done >= s.at)).length;
  const normal = Math.max(1, Math.ceil(planned / daysUntil(isoDay(new Date(s.at)), exam).length));
  return Math.max(normal, Math.min(PER_DAY, normal + 2));
}

/** Onko töitä jäänyt väliin tai koepäivä vaihtunut? Lisätyöt ja osattujen ylläpito eivät ole myöhässä. */
export const needsSpread = (s: Suunnitelma, today: string, exam: string) => s.exam !== exam || s.tyot.some((t) => !t.done && !t.lisa && !t.yllapito && t.day < today && (!!t.askel || exam >= today));

/** Väliin jääneet työt jäljellä oleville päiville, enintään perDay päivää kohden. */
export const respread = (s: Suunnitelma, today: string, exam: string): Suunnitelma => ({ ...s, exam, tyot: spread(s.tyot, today, exam, perDay(s, exam)) });

export interface Aihe {
  nimi: string;
  kertaa: string;
  pageId?: string;
  tyypit: { nimi: string; paino: number }[];
}

/** Ensin jokainen aihe perustasolla, sitten samat tyypit vaikeampina, tärkeimmät ensin, sen verran kuin päiviin mahtuu. */
export function buildTyot(aiheet: Aihe[], from: string, exam: string): SuunnitelmaTyo[] {
  const laske = (a: Aihe, text: string, taso: 0 | 1 | 2): SuunnitelmaTyo => ({ id: uid(), day: from, kind: 'laske', aihe: a.nimi, text, taso, ...(a.pageId && { pageId: a.pageId }) });
  const first = aiheet.flatMap((a) => [
    { id: uid(), day: from, kind: 'kertaa' as const, aihe: a.nimi, text: a.kertaa, ...(a.pageId && { pageId: a.pageId }) },
    ...a.tyypit.map((t) => laske(a, t.nimi, 0)),
  ]);
  const types = aiheet.flatMap((a) => a.tyypit.map((t) => ({ a, t }))).sort((x, y) => y.t.paino - x.t.paino);
  const more = ([1, 2] as const).flatMap((taso) => types.map(({ a, t }) => laske(a, t.nimi, taso)));
  const room = Math.max(0, daysUntil(from, exam).length * PER_DAY - first.length);
  return spread([...first, ...more.slice(0, room)], from, exam);
}

const str = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Tekoälyn vastaus aiheiksi. Sivun numero kelpaa vain, jos sivu on olemassa. */
export function readAiheet(j: unknown, pages: { id: string }[]): Aihe[] {
  const list = (j as { aiheet?: unknown[] } | null)?.aiheet;
  return (Array.isArray(list) ? list : []).flatMap((x) => {
    const a = (x ?? {}) as Record<string, unknown>;
    const nimi = str(a.nimi, 80);
    const tyypit = (Array.isArray(a.tyypit) ? a.tyypit : []).flatMap((t) => {
      const n = str(typeof t === 'string' ? t : t?.nimi, 140);
      return n ? [{ nimi: n, paino: Math.min(3, Math.max(1, Number(t?.paino) || 2)) }] : [];
    });
    if (!nimi || !tyypit.length) return [];
    const pageId = pages[Number(a.sivu) - 1]?.id;
    return [{ nimi, kertaa: str(a.kertaa, 200) || 'Kertaa aiheen kaavat ja käsitteet', tyypit, ...(pageId && { pageId }) }];
  });
}

const modulePages = (id: string) => livePages(getData()).filter((p) => p.moduleId === id && p.type !== 'harjoitus' && p.body.trim() && !isOwnVihko(p));
const isOwnVihko = (p: Page) => p.type === 'laskuvihko' && p.title === VIHKON_NIMI;

async function curriculum(code: string) {
  const { SISALLOT } = await import('./lopsSisallot');
  const s = SISALLOT[code.toUpperCase().replace(/\s/g, '')];
  return s ? `Tavoitteet:\n${s.tavoitteet.map((t) => '- ' + t).join('\n')}\nKeskeiset sisällöt:\n${s.sisallot.map((t) => '- ' + t).join('\n')}` : '';
}

export const aineOf = (m: Module) => laskuaine(m.code.replace(/[\s\d].*$/, ''));

export async function makePlan(m: Module, exam: string, signal?: AbortSignal): Promise<Suunnitelma> {
  const pages = modulePages(m.id);
  const ops = await curriculum(m.code);
  if (!pages.length && !ops && !m.koealue?.length) throw new AiError('Moduulissa ei ole vielä materiaalia. Lisää muistiinpano, materiaali tai koealue.');
  let text = pages.map((p, i) => `=== SIVU ${i + 1}: ${pageTitle(p)} (${p.type}) ===\n${noteMd(p.body)}`).join('\n\n');
  const parts = chunks(text);
  if (parts.length > 1) {
    // pitkä materiaali luetaan kokonaan osissa ja tiivistetään ensin
    const found: string[] = [];
    let page = '';
    for (const part of parts) {
      found.push(
        await ask({
          signal,
          maxTokens: 3000,
          system: `Luet osan lukiolaisen kurssimateriaalista. ${LANG}
Listaa kaikki, mitä siinä opetetaan tai lasketaan: aihe, kaavat ja jokainen erilainen tehtävätyyppi. Merkitse jokaiseen riviin sivun numero muodossa [SIVU n]. Älä lisää mitään, mitä tekstissä ei ole. Vastaa vain luettelona.`,
          user: `${page && `(Osa alkaa kesken sivun: ${page})\n`}${part}`,
        }),
      );
      page = [...part.matchAll(/=== (SIVU \d+: .*?) ===/g)].at(-1)?.[1] ?? page;
    }
    text = found.join('\n\n');
  }
  const days = daysUntil(isoDay(), exam).length;
  const j = parseJson<unknown>(
    await ask({
      signal,
      json: true,
      maxTokens: 8000,
      system: `Suunnittelet lukiolaiselle, mitä laskuja hänen pitää osata kokeessa. ${LANG}
Saat opetussuunnitelman sisällöt, opettajan koealueen ja opiskelijan koko materiaalin. Jaa kurssi aiheisiin oppimisjärjestyksessä ja listaa jokaisesta aiheesta tehtävätyypit.
- Jokaisen opetussuunnitelman keskeisen sisällön pitää olla mukana, vaikka sitä ei olisi materiaalissa. Jos koealue on annettu, ota mukaan vain siihen kuuluvat asiat.
- Tehtävätyyppi kertoo, mitä lasketaan, ei yksittäistä tehtävää eikä sen lukuja. Hyvä: "Lainan kuukausierä tasaerälainassa". Huono: "Laske 5 · 2".
- Yhdistä samanlaiset. 3–8 aihetta, jokaisessa 1–5 tehtävätyyppiä. Kokeeseen on ${days} ${days === 1 ? 'päivä' : 'päivää'}.
- "sivu" on sen sivun numero, joka käsittelee juuri tätä aihetta, tai null, jos sellaista ei ole. Valitse ensisijaisesti sivu, jolla aihe opetetaan (muistiinpano tai materiaali), ei laskuvihkoa. Älä merkitse sivua, joka vain sivuaa aihetta.
- "kertaa" on yksi lyhyt kehotus: mitkä kaavat ja käsitteet kerrataan ennen laskemista.
- "paino" on 1–3: 3 = lähes varmasti kokeessa.
- Kirjoita nimet tavallisena tekstinä ilman kaavoja, oikealla suomella ä- ja ö-kirjaimineen. Lukujonossa on jäseniä, ei termejä.
Vastaa vain JSONina: {"aiheet":[{"nimi":"…","sivu":1,"kertaa":"…","tyypit":[{"nimi":"…","paino":3}]}]}`,
      user: `Moduuli: ${m.code} ${m.name}

OPETUSSUUNNITELMA:
${ops || '(ei saatavilla)'}

KOEALUE:
${m.koealue?.map((k) => '- ' + k.text).join('\n') || '(ei annettu)'}

MATERIAALI:
${text || '(ei materiaalia)'}`,
    }),
  );
  const aiheet = readAiheet(j, pages);
  if (!aiheet.length) throw new AiError('Suunnitelmaa ei saatu tehtyä. Yritä uudelleen.');
  return { at: Date.now(), exam, tyot: buildTyot(aiheet, isoDay(), exam) };
}

/* ---------- tehtävä suunnitelman kohdasta ---------- */

const LEVEL = [
  'Perustaso: yksi menetelmä, suora sovellus, selkeät luvut.',
  'Soveltava: opiskelijan pitää itse valita menetelmä ja yhdistää kaksi vaihetta.',
  'Koetaso: samanlainen kuin lukion kurssikokeessa, useita vaiheita tai a- ja b-kohta.',
];

/** Rikkinäinen vastaus on kuin tyhjä: tehtävä hylätään ja yritetään uudelleen. */
const luettu = <T extends object>(t: string): Partial<T> => {
  try {
    return parseJson<T>(t);
  } catch {
    return {};
  }
};

/** Pelkkä luku kaavana ($12$, $1{,}5$) tavalliseksi tekstiksi: kaava jättäisi vihkossa sen ympärille turhat välit. */
export const luvutTekstiksi = (q: string) => q.replace(/(?<![$\\])\$(-?\d+(?:(?:\{,\}|,|\\,| )\d+)*)\$(?!\$)/g, (_, n: string) => n.replace(/\{,\}/g, ',').replace(/\\,/g, ' ').replace(/^-/, '−'));

/** Kohdat a), b)… omille riveilleen, jos tekoäly silti tekee niitä. */
export const kohdatRiveille = (q: string) => (/(^|\s)a\)\s/.test(q) && /\sb\)\s/.test(q) ? q.replace(/\s+(?=[a-h]\)\s)/g, '\n') : q);
const valmisTeksti = (q: string) => kohdatRiveille(luvutTekstiksi(q));

const YKSI_KYSYMYS = 'Kysy vain yksi asia, johon on yksi vastaus: ei kohtia a, b tai c. Jos tehtävätyypissä on kaksi asiaa, valitse niistä toinen. Kirjoita oikeaa suomea ä- ja ö-kirjaimineen. Lukujonossa on jäseniä, ei termejä, vaikka materiaalissa tai tehtävätyypin nimessä olisi toisin.';

/** Uusi tehtävä, jonka tekoäly on laskenut kahdesti. Jos vastaukset eroavat, tehtävä hylätään. */
export async function makeTask(m: Module, t: SuunnitelmaTyo, source: string, earlier: string, signal?: AbortSignal): Promise<TaskVariant> {
  const aine = aineOf(m) ?? 'MA';
  for (let i = 0; i < 3; i++) {
    const r = luettu<{ q?: unknown; ans?: unknown; laskut?: unknown }>(
      await ask({
        signal,
        json: true,
        maxTokens: 4000,
        system: `Teet lukiolaiselle yhden laskutehtävän. ${LANG}
${LEVEL[t.taso ?? 0]}
Käytä materiaalin merkintöjä ja tehtävien tyyliä, mutta älä kopioi sen tehtäviä. Tehtävässä pitää olla kaikki tarvittavat tiedot, eikä siinä saa viitata kuvaan tai kirjaan. Mieti ratkaisu huolellisesti. Kirjoita tehtävänanto yksiselitteisesti: jos maksuja tai muita tapahtumia toistuu, kerro, tapahtuvatko ne jakson alussa vai lopussa ja montako niitä on, ja kysy tilannetta viimeisen tapahtuman jälkeen.
${YKSI_KYSYMYS}
${TEHTAVA_OHJE[aine]}
${LASKU_OHJE}
Vastaa vain JSONina: {"q":"tehtävänanto, kaavat $…$-merkkien välissä, pelkät luvut ja yksiköt tavallisena tekstinä","ans":"pelkkä lopullinen vastaus yksikköineen, luvut merkintöinä {1}, {2}","laskut":[{"lasku":"…","des":2}]}`,
        user: `Kurssi: ${m.code} ${m.name}\nAihe: ${t.aihe}\nTehtävätyyppi: ${t.text}${earlier && `\n\nNäitä on jo tehty, tee erilainen:\n${earlier}`}${source && `\n\nMateriaali:\n${source}`}`,
      }),
    );
    const q = typeof r.q === 'string' ? r.q.trim() : '', ans = vastaus(r);
    if (!q || !ans) continue;
    if (await samaToisesti(q, ans, aine, signal)) return { q: valmisTeksti(q), steps: [], ans };
  }
  throw new AiError(KAKSI_ERI);
}

const KAKSI_ERI = 'Tekoäly ei saanut tehtävästä kahdesti samaa vastausta, joten sitä ei näytetä. Yritä uudelleen.';

/** Toinen, erillinen ratkaisu: saako se saman vastauksen? Luvut laskee sovellus. */
async function samaToisesti(q: string, ans: string, aine: Aine, signal?: AbortSignal): Promise<boolean> {
  const again = luettu<{ ans?: unknown; laskut?: unknown }>(
    await ask({
      signal,
      json: true,
      maxTokens: 4000,
      system: `Ratkaise laskutehtävä huolellisesti vaihe vaiheelta. Lue tehtävänanto sanatarkasti: mitä kysytään, millä hetkellä (ennen vai jälkeen), jakson alussa vai lopussa ja kuinka monta kertaa. ${LANG}
${LASKU_OHJE}
Vastaa vain JSONina: {"vaiheet":["…"],"ans":"pelkkä lopullinen vastaus yksikköineen, luvut merkintöinä {1}, {2}","laskut":[{"lasku":"…","des":2}]}. Jos tehtävästä puuttuu tietoja tai se on ristiriitainen, ans on "ei ratkea".${aine === 'KE' ? '\n' + TARKISTUS_OHJE.KE : ''}`,
      user: q,
    }),
  );
  return sameAnswer(ans, vastaus(again) ?? '', aine);
}

/**
 * Sama tehtävä uusilla luvuilla (kertaus ja vihko) samalla tuplatarkistuksella kuin makeTask: sovellus laskee
 * luvut lausekkeista ja toisen ratkaisun pitää päätyä samaan. Yksi uusi yritys, sitten rehellinen virhe.
 * Ratkaisuvaiheita ei palauteta, koska niiden luvut olisivat tekoälyn omia: vain tehtävä ja vastaus.
 */
export async function sameTaskChecked(t: TaskVariant, aine: Aine, signal?: AbortSignal): Promise<TaskVariant> {
  for (let i = 0; i < 2; i++) {
    const r = luettu<{ q?: unknown; ans?: unknown; laskut?: unknown }>(
      await ask({
        signal,
        json: true,
        maxTokens: 4000,
        system: `Teet lukiolaiselle harjoitustehtävän. ${LANG}
Saat laskutehtävän ja sen ratkaisun. Tee SAMA tehtävä uusilla luvuilla: sama tehtävätyyppi, samat ratkaisuvaiheet ja sama vaikeustaso, mutta eri luvut (tarvittaessa myös eri tilanne). Tehtävässä pitää olla kaikki tarvittavat tiedot, eikä siinä saa viitata kuvaan tai kirjaan.
${TEHTAVA_OHJE[aine]}
${LASKU_OHJE}
Vastaa vain JSONina: {"q":"tehtävänanto, kaavat $…$-merkkien välissä, pelkät luvut ja yksiköt tavallisena tekstinä","ans":"pelkkä lopullinen vastaus yksikköineen, luvut merkintöinä {1}, {2}","laskut":[{"lasku":"…","des":2}]}`,
        user: `Tehtävä: ${t.q}\n\nRatkaisu:\n${t.steps.filter((s) => s.trim()).join('\n') || '(ei ratkaisua)'}\n\nVastaus: ${t.ans || '(ei vastausta)'}`,
      }),
    );
    const q = typeof r.q === 'string' ? r.q.trim() : '', ans = vastaus(r);
    if (!q || !ans) continue;
    if (await samaToisesti(q, ans, aine, signal)) return { q: valmisTeksti(q), steps: [], ans };
  }
  throw new AiError(KAKSI_ERI);
}

/* ---------- tulokset ja paluu ---------- */

/** Päiviä seuraavaan kertaan: väärin mennyt tyyppi palaa huomenna, sitten yhä harvemmin. */
const VALIT = [1, 3, 7, 21];
export const plusDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return isoDay(new Date(y, m - 1, d + n, 12));
};
const taso = (n: number) => Math.min(2, Math.max(0, n)) as 0 | 1 | 2;
const uusi = (t: SuunnitelmaTyo, day: string, p: Partial<SuunnitelmaTyo>): SuunnitelmaTyo => ({ id: uid(), day, kind: 'laske', aihe: t.aihe, text: t.text, taso: t.taso ?? 0, ...(t.pageId && { pageId: t.pageId }), ...p });

/** Tarkistuksen tulos suunnitelmaan. Vain ensimmäinen tulos lasketaan: korjattu lasku ei tee tyypistä osattua. */
export function applyResult(s: Suunnitelma, id: string, oikein: boolean, today: string): Suunnitelma {
  const t = s.tyot.find((x) => x.id === id);
  if (!t || t.tulos) return s;
  const osattu = oikein && !t.apu;
  const now = Date.now();
  const tyot = s.tyot.map((x) => (x.id === id ? { ...x, done: now, muutettu: now, tulos: osattu ? ('osattu' as const) : ('palaa' as const) } : x));
  const askel = osattu ? (t.askel ? t.askel + 1 : 0) : 1;
  // tyyppi on osattu eikä palaa enää harjoitteluun: ylläpito YO:ta varten
  if (!askel || askel > VALIT.length) return { ...s, tyot: yllapitoon(tyot, t, today, now) };
  let day = plusDays(today, VALIT[askel - 1]);
  // viimeinen kertaus ehtii vielä ennen koetta
  const last = plusDays(s.exam, -1);
  if (day >= s.exam && last > today) day = last;
  const p = { askel, taso: taso((t.taso ?? 0) + (osattu ? 1 : oikein ? 0 : -1)), mista: id, muutettu: now };
  const same = tyot.find((x) => x.askel && !x.done && !x.blockId && x.text === t.text);
  return { ...s, tyot: same ? tyot.map((x) => (x === same ? { ...x, day: x.day < day ? x.day : day, askel: Math.min(x.askel!, askel), taso: taso(Math.min(x.taso ?? 0, p.taso)), muutettu: now } : x)) : [...tyot, uusi(t, day, p)] };
}

/** Osattu tyyppi palaa koetasolla 30 päivän ja sitten 90 päivän välein, myös kokeen jälkeen (YO). */
const YLLAPITO = [30, 90] as const;
/** Enintään näin monta ylläpitotehtävää samalle päivälle, ettei kertaus kasaannu. */
const YLLAPITO_PAIVA = 2;

function yllapitoon(tyot: SuunnitelmaTyo[], t: SuunnitelmaTyo, today: string, now: number): SuunnitelmaTyo[] {
  if (t.kind !== 'laske' || tyot.some((x) => x.yllapito && !x.done && x.text === t.text)) return tyot;
  const vaihe: 1 | 2 = t.yllapito ? 2 : 1;
  const varattu = (d: string) => tyot.filter((x) => x.yllapito && !x.done && x.day === d).length >= YLLAPITO_PAIVA;
  let day = plusDays(today, YLLAPITO[vaihe - 1]);
  while (varattu(day)) day = plusDays(day, 1);
  return [...tyot, uusi(t, day, { taso: 2, yllapito: vaihe, mista: t.id, muutettu: now })];
}

/** Tänään kerrattavat osatut tyypit: aloitetut ja enintään YLLAPITO_PAIVA erääntynyttä, vanhin ensin. Eivät ole päivän töitä. */
export function yllapitoTyot(s: Suunnitelma | undefined, today = isoDay()): SuunnitelmaTyo[] {
  const open = (s?.tyot ?? []).filter((t) => t.kind === 'laske' && t.yllapito && !t.done && t.day <= today);
  const started = open.filter((t) => t.blockId);
  const rest = open.filter((t) => !t.blockId).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return [...started, ...rest].slice(0, Math.max(started.length, YLLAPITO_PAIVA));
}

/** Oliko tyypin viimeisin tulos väärin, vaikka opiskelija oli varma? Silloin se palaa ennen muita. */
export function varmaVaarin(s: Suunnitelma, text: string): boolean {
  const last = s.tyot.filter((t) => t.text === text && t.tulos && t.done).reduce<SuunnitelmaTyo | undefined>((a, t) => (!a || t.done! > a.done! ? t : a), undefined);
  return last?.tulos === 'palaa' && last.varmuus === 'varma';
}

/** Tehtävässä oli virhe: tulos ja siitä syntynyt paluu pois, työ on taas tekemättä. Poistettu paluu kirjataan, ettei synkka tuo sitä takaisin. */
export const undoResult = (s: Suunnitelma, id: string): Suunnitelma => {
  const now = Date.now();
  const pois = s.tyot.filter((t) => t.mista === id && !t.done && !t.blockId);
  return {
    ...s,
    ...(pois.length ? { poistetut: unionPois(s.poistetut, Object.fromEntries(pois.map((t) => [t.id, now]))) } : {}),
    tyot: s.tyot
      .filter((t) => !pois.includes(t))
      .map((t) => (t.id === id ? { ...t, done: undefined, tulos: undefined, apu: undefined, blockId: undefined, vihkoId: undefined, ans: undefined, varmuus: undefined, muutettu: now } : t)),
  };
};

/* ---------- uusi suunnitelma ja toisen laitteen suunnitelma ---------- */

/** Poistomerkinnät yhteen, uusin aika voittaa. Avaimet aakkosjärjestyksessä, jotta tulos on joka laitteella sama. */
export function unionPois(a: Record<string, number> | undefined, b: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].sort()) out[id] = Math.max(a?.[id] ?? -Infinity, b?.[id] ?? -Infinity);
  return out;
}

/** Viimeisin muutos. Vanhassa datassa ei ole muutosaikaa: silloin tehty-aika. */
export const tyoAika = (t: SuunnitelmaTyo) => Math.max(t.muutettu ?? 0, t.done ?? 0);
const tieto = (t: SuunnitelmaTyo) => (t.tulos ? 4 : 0) + (t.done ? 2 : 0) + (t.blockId || t.vihkoId ? 1 : 0);

/** Saman työn kaksi versiota: uudempi, tasapelissä se, jossa on enemmän tietoa. Sama tulos kummassakin järjestyksessä. */
export function mergeTyo(a: SuunnitelmaTyo, b: SuunnitelmaTyo): SuunnitelmaTyo {
  const d = tyoAika(a) - tyoAika(b) || tieto(a) - tieto(b);
  if (d) return d > 0 ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/** Työ on poistettu tarkoituksella, eikä sitä ole muutettu poiston jälkeen. */
export const poistettu = (pois: Record<string, number> | undefined, t: SuunnitelmaTyo) => pois?.[t.id] !== undefined && pois[t.id] >= tyoAika(t);

/** Suunnitelma poistomerkintöineen: poistetut työt pois, tyhjä merkintälista jätetään pois. */
export function withPois(s: Suunnitelma, pois: Record<string, number>, tyot: SuunnitelmaTyo[]): Suunnitelma {
  const { poistetut: _p, ...rest } = s;
  return Object.keys(pois).length ? { ...rest, tyot: tyot.filter((t) => !poistettu(pois, t)), poistetut: pois } : { ...rest, tyot };
}

const norm = (x: string) => x.toLocaleLowerCase('fi').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Sama tyyppi uudessa suunnitelmassa: aihe ja tyyppi ilman kirjainkokoa ja välimerkkejä. Kertaus kuuluu aiheelle. */
const tyyppi = (t: SuunnitelmaTyo) => `${t.kind}|${norm(t.aihe)}|${t.kind === 'laske' ? norm(t.text) : ''}`;
const koskematon = (t: SuunnitelmaTyo) => !t.done && !t.tulos && !t.blockId && !t.vihkoId && !t.askel && !t.yllapito;

/**
 * Uusi suunnitelma ("Tee uudelleen" tai toisella laitteella tehty), johon vanhasta siirtyy kaikki tehty:
 * tulokset, aloitetut tehtävät, kertaussivut ja palaavat päivineen ja tasoineen. Tehty tai aloitettu työ
 * vie uudesta saman tyypin ja tason koskemattoman työn paikan (se kirjataan poistetuksi). Jos tyyppi on
 * poistunut, sen tehty työ jää historiaksi. Koskemattomat vanhat työt jäävät pois.
 */
export function carryOver(old: Suunnitelma | undefined, next: Suunnitelma): Suunnitelma {
  if (!old) return next;
  const pois = unionPois(old.poistetut, next.poistetut);
  const oldById = new Map(old.tyot.map((t) => [t.id, t]));
  const tyot = next.tyot.map((t) => {
    const o = oldById.get(t.id);
    return o ? mergeTyo(o, t) : t;
  });
  const ids = new Set(tyot.map((t) => t.id));
  const extra: SuunnitelmaTyo[] = [];
  for (const o of old.tyot) {
    if (ids.has(o.id) || koskematon(o) || poistettu(pois, o)) continue;
    const i = o.askel || o.yllapito ? -1 : tyot.findIndex((t) => koskematon(t) && !oldById.has(t.id) && tyyppi(t) === tyyppi(o) && (t.taso ?? 0) === (o.taso ?? 0));
    if (i < 0) {
      extra.push(o);
      continue;
    }
    pois[tyot[i].id] = Math.max(pois[tyot[i].id] ?? -Infinity, tyoAika(tyot[i]));
    tyot[i] = o;
  }
  return withPois(next, unionPois(pois, undefined), [...extra, ...tyot]);
}

/** Tälle päivälle kuuluvat laskut. Kokeen jälkeen vain palaavat tyypit. Osattujen ylläpito ei ole päivän töitä (ks. yllapitoTyot). */
export function dueTyot(s: Suunnitelma | undefined, exam: string | undefined, today = isoDay()): SuunnitelmaTyo[] {
  if (!s) return [];
  const e = exam ?? s.exam;
  return (needsSpread(s, today, e) ? spread(s.tyot, today, e, perDay(s, e)) : s.tyot).filter((t) => t.kind === 'laske' && !t.done && !t.lisa && !t.yllapito && t.day <= today && (!!t.askel || e >= today));
}

/** Onko aloitetun tehtävän rivi vielä vihkossa, joka ei ole roskakorissa? */
export function vihkossa(t: SuunnitelmaTyo, pages: Page[]): boolean {
  const p = t.blockId ? pages.find((x) => x.id === t.vihkoId && !x.deleted) : undefined;
  return p ? !!readDoc(p.body)?.blocks.some((b) => b.id === t.blockId) : false;
}

/** Aloitettu mutta tarkistamaton tehtävä, joka avataan ennen uuden tekemistä: palaava ensin, sitten aiemman päivän. */
export function kesken(s: Suunnitelma | undefined, pages: Page[] = getData().pages): SuunnitelmaTyo | null {
  const open = (s?.tyot ?? []).filter((t) => t.kind === 'laske' && !t.done && !t.tulos && vihkossa(t, pages));
  return open.sort((a, b) => (b.askel ? 1 : 0) - (a.askel ? 1 : 0) || (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))[0] ?? null;
}

/**
 * Aiheet sekaisin: yhtä kiireellisistä (sama joukko ja sama päivä, listan järjestyksessä) ensimmäinen, jonka aihe
 * eroaa edellisestä tehtävästä, muuten ensimmäinen eri tyyppi, muuten ensimmäinen.
 */
function sekaisin(list: SuunnitelmaTyo[], prev: SuunnitelmaTyo | undefined): SuunnitelmaTyo | undefined {
  const day = list.reduce((d, t) => (t.day < d ? t.day : d), list[0]?.day ?? '');
  const same = list.filter((t) => t.day === day);
  if (!prev) return same[0];
  return same.find((t) => norm(t.aihe) !== norm(prev.aihe) && t.text !== prev.text) ?? same.find((t) => t.text !== prev.text) ?? same[0];
}

/** Viimeksi aloitettu tai tehty lasku. */
const edellinen = (s: Suunnitelma) =>
  s.tyot.filter((t) => t.kind === 'laske' && (t.blockId || t.done)).reduce<SuunnitelmaTyo | undefined>((a, t) => (!a || tyoAika(t) > tyoAika(a) ? t : a), undefined);

/**
 * Pöllön valitsema seuraava: palaavat (varmana väärin menneet ensin), päivän työt, kokeilemattomat ja viimeksi se, jota on
 * laskettu vähiten. Osattujen ylläpito tulee ennen koetta vasta kokeen töiden jälkeen, kokeen jälkeen heti palaavien jälkeen.
 * Samassa joukossa aiheet vuorottelevat.
 */
export function nextTyo(s: Suunnitelma, exam: string | undefined, today = isoDay()): SuunnitelmaTyo | null {
  const due = dueTyot(s, exam, today).filter((t) => !t.blockId);
  const free = s.tyot.filter((t) => t.kind === 'laske' && !t.done && !t.blockId && !t.askel && !t.yllapito);
  const yp = yllapitoTyot(s, today).filter((t) => !t.blockId);
  const ohi = (exam ?? s.exam) < today;
  const prev = edellinen(s);
  const back = due.filter((t) => t.askel);
  const kova = back.filter((t) => varmaVaarin(s, t.text));
  const next = sekaisin(kova.length ? kova : back.length ? back : ohi && yp.length ? yp : due.length ? due : free.length ? free : yp, prev);
  if (next) return next;
  const types = new Map<string, { t: SuunnitelmaTyo; n: number }>();
  for (const t of s.tyot) if (t.kind === 'laske') types.set(t.text, { t, n: (types.get(t.text)?.n ?? 0) + 1 });
  const all = [...types.values()];
  const n = Math.min(...all.map((x) => x.n));
  const fewest = all.filter((x) => x.n === n).map((x) => x.t);
  const least = fewest.find((t) => !prev || (norm(t.aihe) !== norm(prev.aihe) && t.text !== prev.text)) ?? fewest.find((t) => t.text !== prev?.text) ?? fewest[0];
  return least ? uusi(least, today, { taso: taso((least.taso ?? 0) + (least.tulos === 'osattu' ? 1 : 0)) }) : null;
}

/** Itse valittu tyyppi ja taso. */
export function pickTyo(s: Suunnitelma, text: string, level: 0 | 1 | 2, today = isoDay()): SuunnitelmaTyo | null {
  const same = s.tyot.filter((t) => t.kind === 'laske' && t.text === text);
  return same.find((t) => !t.done && !t.blockId && (t.taso ?? 0) === level) ?? (same[0] ? uusi(same[0], today, { taso: level }) : null);
}

const OMA = /^[^\n]{1,170} \((perus|soveltava|koetaso)\):\s/i;
const MUU = /^(tehtävä|teht\.?|t\.?)\s*\d/i;
/** Suunnitelman tehtävä, johon vihkon rivi kuuluu, ja sen rivit. Ilman riviä vihkon ylin eli uusin. */
export function tyoAt(s: Suunnitelma | undefined, blocks: MbBlock[], row: string | null): { tyo: SuunnitelmaTyo; blocks: MbBlock[] } | null {
  if (!s) return null;
  const ids = new Map(s.tyot.flatMap((t) => (t.blockId ? [[t.blockId, t] as const] : [])));
  const starts = (b: MbBlock) => {
    if (ids.has(b.id) || onAiemmat(b)) return true;
    const text = b.type === 'text' ? blockText(b.html ?? '') : '';
    return OMA.test(text) || MUU.test(text);
  };
  let a = row ? blocks.findIndex((b) => b.id === row) : 0;
  if (a < 0) a = 0;
  while (a > 0 && !starts(blocks[a])) a--;
  const tyo = blocks[a] && ids.get(blocks[a].id);
  if (!tyo) return null;
  let b = a + 1;
  while (b < blocks.length && !starts(blocks[b])) b++;
  return { tyo, blocks: blocks.slice(a, b) };
}

const planOf = (moduleId: string) => getData().modules.find((x) => x.id === moduleId)?.suunnitelma;
const change = (moduleId: string, f: (s: Suunnitelma) => Suunnitelma) => {
  const s = planOf(moduleId);
  if (s) updateModule(moduleId, { suunnitelma: f(s) });
};
const patchTyo = (moduleId: string, id: string, p: Partial<SuunnitelmaTyo>) => change(moduleId, (s) => ({ ...s, tyot: s.tyot.map((t) => (t.id === id ? { ...t, ...p, muutettu: Date.now() } : t)) }));
export const setDone = (moduleId: string, id: string, done: boolean) => patchTyo(moduleId, id, { done: done ? Date.now() : undefined });
export const setApu = (moduleId: string, id: string) => {
  if (!planOf(moduleId)?.tyot.find((t) => t.id === id)?.tulos) patchTyo(moduleId, id, { apu: true });
};
/** Varma tai Epävarma ennen tarkistusta. Sama napautus uudelleen poistaa valinnan. Tuloksen jälkeen ei muuteta. */
export const setVarmuus = (moduleId: string, id: string, v: 'varma' | 'epavarma') => {
  const t = planOf(moduleId)?.tyot.find((x) => x.id === id);
  if (t && !t.tulos) patchTyo(moduleId, id, { varmuus: t.varmuus === v ? undefined : v });
};
/** Tyypin palaava tehtävä jo tänään (varmana tehty virhe kannattaa korjata heti). */
export const palaaTanaan = (moduleId: string, text: string) =>
  change(moduleId, (s) => ({ ...s, tyot: s.tyot.map((t) => (t.askel && !t.done && !t.blockId && t.text === text && t.day > isoDay() ? { ...t, day: isoDay(), muutettu: Date.now() } : t)) }));
export const record = (moduleId: string, id: string, oikein: boolean) => change(moduleId, (s) => applyResult(s, id, oikein, isoDay()));
export const undoRecord = (moduleId: string, id: string) => change(moduleId, (s) => undoResult(s, id));

/** Tehtävä, joka vihkosta avataan seuraavaksi. */
export const avattu: { row: string | null } = { row: null };

/** Otsikko vihkoon. Tyyppi näkyy vain itse valitussa (oma): kokeessakin menetelmä pitää tunnistaa itse. */
export const taskHeading = (t: SuunnitelmaTyo, q: string, oma = false) => `${oma ? t.text : 'Laskutehtävä'} (${TASOT[t.taso ?? 0].toLowerCase()}):\n${q}`;

/** Tekee tehtävän moduulin laskuharjoitusvihkoon ja palauttaa vihkon sivun. oma = opiskelija valitsi tyypin itse. */
export async function startTask(m: Module, t: SuunnitelmaTyo, signal?: AbortSignal, before?: () => Promise<void>, oma = false): Promise<string> {
  const max = Math.min(12000, PROVIDERS[loadAi().provider].chunk);
  const own = () => livePages(getData()).find((p) => p.moduleId === m.id && isOwnVihko(p));
  const src = livePages(getData()).find((p) => p.id === t.pageId);
  const old = readDoc(own()?.body ?? '');
  const earlier = old ? vihkoText(old.blocks.slice(0, 40), null).text.slice(0, 2500) : '';
  const task = await makeTask(m, t, src ? noteMd(src.body).slice(0, max) : '', earlier, signal);
  await before?.();
  // vihko haetaan vasta nyt, ettei tehtävän teon aikana kirjoitettu katoa
  const page = own() ?? addPage({ moduleId: m.id, type: 'laskuvihko', title: VIHKON_NIMI });
  const { body, id } = prependTask(isVihko(page.body) ? page.body : '', taskHeading(t, task.q, oma));
  updatePage(page.id, { body }, 'tekoäly');
  const { lisa: _l, ...rest } = t;
  const made: SuunnitelmaTyo = { ...rest, vihkoId: page.id, blockId: id, ans: task.ans, apu: undefined, muutettu: Date.now() };
  // lisätyö, joka aloitetaan, kuuluu tälle päivälle
  change(m.id, (s) => ({ ...s, tyot: s.tyot.some((x) => x.id === t.id) ? s.tyot.map((x) => (x.id === t.id ? { ...made, day: x.lisa ? isoDay() : x.day } : x)) : [...s.tyot, made] }));
  avattu.row = id;
  return page.id;
}

/* ---------- kertaus ennen laskemista ---------- */

const kertausNimi = (t: SuunnitelmaTyo) => `Kertaus: ${t.aihe}`;

/** Sivu, jolta aihe kerrataan: tehty kertaus tai oma muistiinpano. Laskuvihko ei käy, koska siinä on vain laskuja. */
export function kertausSivu(m: Module, t: SuunnitelmaTyo, pages = livePages(getData())): { page: Page; tehty: boolean } | undefined {
  const own = pages.find((p) => p.id === t.vihkoId) ?? pages.find((p) => p.moduleId === m.id && p.type === 'muistiinpano' && p.title === kertausNimi(t));
  if (own) return { page: own, tehty: true };
  const src = pages.find((p) => p.id === t.pageId && (p.type === 'muistiinpano' || p.type === 'materiaali'));
  return src && { page: src, tehty: false };
}

/** Tekee aiheesta lyhyen kertaussivun moduuliin ja palauttaa sen. */
export async function startKertaus(m: Module, t: SuunnitelmaTyo, signal?: AbortSignal): Promise<string> {
  const src = livePages(getData()).find((p) => p.id === t.pageId);
  const tyypit = [...new Set(m.suunnitelma?.tyot.filter((x) => x.kind === 'laske' && x.aihe === t.aihe).map((x) => x.text))];
  const ops = await curriculum(m.code);
  const md = await ask({
    signal,
    maxTokens: 4000,
    system: `Teet lukiolaiselle lyhyen kertaussivun yhdestä aiheesta ennen kuin hän alkaa laskea. ${LANG}
- Pysy vain annetussa aiheessa. Käytä lukion oppikirjojen vakiintuneita kaavoja ja merkintöjä. Jos opiskelijan vihkossa on samasta aiheesta merkintöjä, käytä niitä, mutta jätä muut aiheet pois.
- Rakenne: "## Käsitteet" (lyhyet selitykset luettelona), "## Kaavat" (jokainen kaava omalla rivillään, sen alla mitä kirjaimet tarkoittavat ja milloin kaavaa käytetään) ja "## Näin tunnistat tehtävän" (jokaisesta tehtävätyypistä: mistä sen tunnistaa, mikä kaava ja miten luvut sijoitetaan) ja "## Tavalliset virheet" (2–4 kohtaa).
- Älä laske lukuarvoja valmiiksi: näytä esimerkeissä vain sijoitus kaavaan.
- Kaavat LaTeXina: $…$ tekstin seassa, $$…$$ omalla rivillään.
- Enintään noin 350 sanaa. Vastaa vain sivun sisällöllä Markdownina, ilman pääotsikkoa ja johdantoa.`,
    user: `Kurssi: ${m.code} ${m.name}\nAihe: ${t.aihe}\nKerrattava: ${t.text}\nTehtävätyypit:\n${tyypit.map((x) => '- ' + x).join('\n')}${ops && `\n\nKurssin opetussuunnitelma:\n${ops}`}${src ? `\n\nOpiskelijan vihko:\n${noteMd(src.body).slice(0, 6000)}` : ''}`,
  });
  if (!md.trim()) throw new AiError('Kertausta ei saatu tehtyä. Yritä uudelleen.');
  const page = addPage({ moduleId: m.id, type: 'muistiinpano', title: kertausNimi(t), body: mdToHtml(md.trim()) });
  change(m.id, (s) => ({ ...s, tyot: s.tyot.map((x) => (x.id === t.id ? { ...x, vihkoId: page.id, muutettu: Date.now() } : x)) }));
  return page.id;
}
