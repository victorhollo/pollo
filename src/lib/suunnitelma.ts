// Harjoitussuunnitelma: moduulin koko materiaali ja opetussuunnitelman sisällöt tehtävätyypeiksi, jotka jaetaan päiville kokeeseen asti.
// Tekoäly löytää aiheet ja tehtävätyypit, mutta päivät jakaa sovellus, joten väliin jääneet työt voi siirtää ilman tekoälyä.
import { AiError, ask, chunks, LANG, loadAi, parseJson, PROVIDERS, type TaskVariant } from './ai';
import { addPage, getData, livePages, uid, updateModule, updatePage, type Module, type Page, type Suunnitelma, type SuunnitelmaTyo } from './db';
import { noteMd } from './note';
import { pageTitle } from './title';
import { appendTask, isVihko, readDoc, vihkoText } from './vihko';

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

/** Tekemättömät työt tasaisesti jäljellä oleville päiville, järjestys säilyy. Tehdyt pysyvät paikallaan. */
export function spread(list: SuunnitelmaTyo[], from: string, exam: string): SuunnitelmaTyo[] {
  const days = daysUntil(from, exam);
  const n = list.filter((t) => !t.done).length;
  let i = 0;
  return list.map((t) => (t.done ? t : { ...t, day: days[Math.floor((i++ * days.length) / n)] }));
}

/** Onko töitä jäänyt väliin tai koepäivä vaihtunut? */
export const needsSpread = (s: Suunnitelma, today: string, exam: string) => s.exam !== exam || s.tyot.some((t) => !t.done && t.day < today);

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
- "sivu" on sen sivun numero, jolla aihe opetetaan, tai null, jos aihe ei ole materiaalissa.
- "kertaa" on yksi lyhyt kehotus: mitkä kaavat ja käsitteet kerrataan ennen laskemista.
- "paino" on 1–3: 3 = lähes varmasti kokeessa.
- Kirjoita nimet tavallisena tekstinä ilman kaavoja.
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

const numbers = (s: string) =>
  (s
    .replace(/\{,\}/g, ',')
    .replace(/\\[,;: ]|~|[\u00a0\u202f\u2009]/g, ' ')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
    .match(/\d+(?:[.,]\d+)?/g) ?? []
  ).map((x) => ({ n: Number(x.replace(',', '.')), dec: x.split(/[.,]/)[1]?.length ?? 0 }));

/** Ovatko kaksi vastausta samat? Vain pyöristys saa erottaa: koronkorko ja yksinkertainen korko voivat olla hyvin lähellä toisiaan. */
export function sameAnswer(a: string, b: string): boolean {
  const [x, y] = [numbers(a), numbers(b)].sort((p, q) => p.length - q.length);
  if (!x.length) {
    const flat = (s: string) => s.toLowerCase().replace(/[\s$.]/g, '');
    return !y.length && !!flat(a) && flat(a) === flat(b);
  }
  return x.every((a) => y.some((b) => Math.abs(a.n - b.n) <= Math.max(0.501 * 10 ** -Math.min(a.dec, b.dec), Math.abs(a.n) * 1e-4)));
}

const LEVEL = [
  'Perustaso: yksi menetelmä, suora sovellus, selkeät luvut.',
  'Soveltava: opiskelijan pitää itse valita menetelmä ja yhdistää kaksi vaihetta.',
  'Koetaso: samanlainen kuin lukion kurssikokeessa, useita vaiheita tai a- ja b-kohta.',
];

/** Uusi tehtävä, jonka tekoäly on laskenut kahdesti. Jos vastaukset eroavat, tehtävä hylätään. */
export async function makeTask(m: Module, t: SuunnitelmaTyo, source: string, earlier: string, signal?: AbortSignal): Promise<TaskVariant> {
  for (let i = 0; i < 3; i++) {
    const r = parseJson<Partial<TaskVariant>>(
      await ask({
        signal,
        json: true,
        maxTokens: 4000,
        system: `Teet lukiolaiselle yhden laskutehtävän. ${LANG}
${LEVEL[t.taso ?? 0]}
Käytä materiaalin merkintöjä ja tehtävien tyyliä, mutta älä kopioi sen tehtäviä. Tehtävässä pitää olla kaikki tarvittavat tiedot, eikä siinä saa viitata kuvaan tai kirjaan. Laske ratkaisu huolellisesti.
Vastaa vain JSONina: {"q":"tehtävänanto, kaavat $…$-merkkien välissä, pelkät luvut ja yksiköt tavallisena tekstinä","ans":"pelkkä lopullinen vastaus yksikköineen, luvut desimaalilukuina"}`,
        user: `Kurssi: ${m.code} ${m.name}\nAihe: ${t.aihe}\nTehtävätyyppi: ${t.text}${earlier && `\n\nNäitä on jo tehty, tee erilainen:\n${earlier}`}${source && `\n\nMateriaali:\n${source}`}`,
      }),
    );
    const q = typeof r.q === 'string' ? r.q.trim() : '', ans = String(r.ans ?? '').trim();
    if (!q || !ans) continue;
    const again = parseJson<{ ans?: unknown }>(
      await ask({
        signal,
        json: true,
        maxTokens: 4000,
        system: `Ratkaise laskutehtävä huolellisesti vaihe vaiheelta. ${LANG}
Vastaa vain JSONina: {"vaiheet":["…"],"ans":"pelkkä lopullinen vastaus yksikköineen, luvut desimaalilukuina"}. Jos tehtävästä puuttuu tietoja tai se on ristiriitainen, ans on "ei ratkea".`,
        user: q,
      }),
    );
    if (sameAnswer(ans, String(again.ans ?? ''))) return { q, steps: [], ans };
  }
  throw new AiError('Tekoäly ei saanut tehtävästä kahdesti samaa vastausta, joten sitä ei näytetä. Yritä uudelleen.');
}

const patchTyo = (moduleId: string, id: string, p: Partial<SuunnitelmaTyo>) => {
  const s = getData().modules.find((x) => x.id === moduleId)?.suunnitelma;
  if (s) updateModule(moduleId, { suunnitelma: { ...s, tyot: s.tyot.map((t) => (t.id === id ? { ...t, ...p } : t)) } });
};
export const setDone = (moduleId: string, id: string, done: boolean) => patchTyo(moduleId, id, { done: done ? Date.now() : undefined });

/** Tekee tehtävän moduulin laskuharjoitusvihkoon ja palauttaa vihkon sivun. */
export async function startTask(m: Module, t: SuunnitelmaTyo, signal?: AbortSignal): Promise<string> {
  const max = Math.min(12000, PROVIDERS[loadAi().provider].chunk);
  const own = () => livePages(getData()).find((p) => p.moduleId === m.id && isOwnVihko(p));
  const src = livePages(getData()).find((p) => p.id === t.pageId);
  const old = readDoc(own()?.body ?? '');
  const earlier = old ? vihkoText(old.blocks, null).text.slice(-2500) : '';
  const task = await makeTask(m, t, src ? noteMd(src.body).slice(0, max) : '', earlier, signal);
  // vihko haetaan vasta nyt, ettei tehtävän teon aikana kirjoitettu katoa
  const page = own() ?? addPage({ moduleId: m.id, type: 'laskuvihko', title: VIHKON_NIMI });
  const body = appendTask(isVihko(page.body) ? page.body : '', { ...task, q: `${t.text} (${TASOT[t.taso ?? 0].toLowerCase()}): ${task.q}`, steps: [''], ans: '' });
  updatePage(page.id, { body }, 'tekoäly');
  patchTyo(m.id, t.id, { vihkoId: page.id });
  return page.id;
}
