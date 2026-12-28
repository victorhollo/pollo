// Opiskeluapuri: vihje, muistisääntö ja kortin uudelleenmuotoilu kertauksessa, suullinen kuulustelu ja ratkaisun tarkistus.
import { answerFacts, bookFacts, equationFacts, TARKISTUS_OHJE, type Aine } from './laskuaine';
import { AiError, ask, LANG, lista, loadAi, lukuna, parseJson, PROVIDERS } from './ai';
import type { Passage } from './kysy';

type OnText = (t: string) => void;

/** Vihje, joka ei paljasta vastausta. */
export const hintCard = (front: string, back: string, signal?: AbortSignal, onText?: OnText) =>
  ask({
    signal,
    onText,
    maxTokens: 600,
    system: `Annat opiskelijalle vihjeen kertauskorttiin. ${LANG}
Yksi lyhyt virke, joka johdattaa oikeaan suuntaan: yhteys johonkin tuttuun, alkukirjain tai mihin asia liittyy. ÄLÄ kerro vastausta, sen osaa tai suoraa synonyymia. Vastaa vain vihjeellä.`,
    user: `Kysymys: ${front}\nOikea vastaus (älä paljasta): ${back}`,
  });

/** Muistisääntö, jolla vastaus jää mieleen. */
export const mnemonic = (front: string, back: string, signal?: AbortSignal, onText?: OnText) =>
  ask({
    signal,
    onText,
    maxTokens: 900,
    system: `Keksit opiskelijalle muistisäännön kertauskorttiin. ${LANG}
Valitse yksi keino, joka sopii parhaiten: mielikuva, sanaleikki, kirjainlyhenne, riimi tai sanan alkuperä. Muistisäännön pitää johtaa juuri oikeaan vastaukseen, eikä se saa sisältää väärää tietoa.
Vastaa enintään 40 sanalla: ensin muistisääntö **lihavoituna**, sitten yksi virke siitä, miten se liittyy vastaukseen. Ei otsikkoa.`,
    user: `Kysymys: ${front}\nVastaus: ${back}`,
  });

export interface QA {
  front: string;
  back: string;
}

/** Jatkuvasti unohtuva kortti selkeämmin: yksi tai kaksi korttia. */
export async function betterCard(c: QA, context: string, signal?: AbortSignal): Promise<QA[]> {
  const j = parseJson<{ cards?: QA[] }>(
    await ask({
      signal,
      json: true,
      maxTokens: 1500,
      system: `Opiskelija unohtaa tämän kertauskortin yhä uudelleen. Muotoile se niin, että se on helpompi muistaa. ${LANG}
- Kysymys yksiselitteiseksi ja lyhyeksi, vastaus mahdollisimman lyhyeksi.
- Jos kortti kysyy kahta asiaa, tee siitä kaksi korttia. Muuten yksi.
- Säilytä asiasisältö. Älä lisää uutta tietoa.
Vastaa vain JSONina: {"cards":[{"front":"kysymys","back":"vastaus"}]}`,
      user: `Kysymys: ${c.front}\nVastaus: ${c.back}${context ? `\n\nMuistiinpanon kohta:\n${context.slice(0, 2000)}` : ''}`,
    }),
  );
  const out = lista<QA>(j.cards).filter((x) => typeof x?.front === 'string' && x.front.trim() && typeof x.back === 'string' && x.back.trim()).slice(0, 2);
  if (!out.length) throw new AiError('Korttia ei saatu muotoiltua. Yritä uudelleen.');
  return out.map((x) => ({ front: x.front.trim(), back: x.back.trim() }));
}

/* ---------- suullinen kuulustelu ---------- */

export interface OralQ {
  q: string;
  model: string;
  topic: string;
  /** Lähdesivu ja kohta, josta kysymys on. */
  pageId: string;
  at: string;
}
export interface Verdict {
  /** 0 = ei vielä, 1 = osin, 2 = hallussa */
  score: 0 | 1 | 2;
  good: string;
  missing: string;
  follow: string;
}

/** Paloja tasaisesti koko materiaalista, enintään size merkkiä. */
export function sample<T extends { text: string }>(ps: T[], size: number, rnd = Math.random): T[] {
  const long = ps.filter((p) => p.text.length > 40);
  const pool = (long.length ? long : ps).map((p, i) => ({ p, i, r: rnd() })).sort((a, b) => a.r - b.r);
  const out: typeof pool = [];
  let used = 0;
  for (const x of pool) {
    if (out.length && used + x.p.text.length > size) continue;
    out.push(x);
    used += x.p.text.length;
  }
  return out.sort((a, b) => a.i - b.i).map((x) => x.p);
}

export async function oralQuestions(ps: Passage[], n: number, avoid: string[], signal?: AbortSignal): Promise<OralQ[]> {
  const src = sample(ps, Math.min(30000, Math.floor(PROVIDERS[loadAi().provider].chunk * 0.7)));
  const j = parseJson<{ questions?: { q?: string; model?: string; topic?: string; src?: number }[] }>(
    await ask({
      signal,
      json: true,
      maxTokens: 4000,
      system: `Olet rauhallinen opettaja ja kuulustelet lukiolaista suullisesti hänen omien muistiinpanojensa pohjalta. ${LANG}
Tee ${n} kysymystä. Käytä vain lähteiden tietoja.
- Ensimmäinen on helppo, sitten vaikeutuu. Mittaa ymmärrystä: "Miksi…?", "Miten…?", "Mitä eroa…?", "Mitä tapahtuisi, jos…?".
- Yksi asia per kysymys. Kysymykseen pitää voida vastata omin sanoin 1–4 virkkeellä.
- Eri kysymykset eri aiheista ja eri lähteistä.
"model" on mallivastaus 1–3 virkkeellä, "topic" aihe 1–4 sanalla, "src" lähteen numero.
Vastaa vain JSONina: {"questions":[{"q":"…","model":"…","topic":"…","src":1}]}`,
      user: `Lähteet:\n${src.map((p, i) => `[${i + 1}] ${p.where}${p.heading ? ` › ${p.heading}` : ''}\n${p.text}`).join('\n\n')}${avoid.length ? `\n\nÄlä kysy näitä uudelleen:\n${avoid.map((q) => `- ${q}`).join('\n')}` : ''}`,
    }),
  );
  const out = lista<{ q?: string; model?: string; topic?: string; src?: number }>(j.questions)
    .filter((x) => typeof x?.q === 'string' && x.q.trim() && typeof x.model === 'string' && x.model.trim())
    .slice(0, n)
    .map((x) => {
      const p = src[Number(x.src) - 1] ?? src[0];
      return { q: x.q!.trim(), model: x.model!.trim(), topic: String(x.topic ?? '').trim() || p.heading || 'Aihe', pageId: p.page.id, at: p.at };
    });
  if (!out.length) throw new AiError('Kysymyksiä ei saatu tehtyä. Yritä uudelleen.');
  return out;
}

/** Vastauksen arvio. Osittaiseen vastaukseen voi tulla yksi jatkokysymys. */
export async function judge(q: OralQ, given: { q: string; a: string }[], signal?: AbortSignal): Promise<Verdict> {
  const j = parseJson<Record<string, unknown>>(
    await ask({
      signal,
      json: true,
      maxTokens: 1500,
      system: `Arvioit lukiolaisen suullisen vastauksen mallivastausta vasten. ${LANG}
Arvioi vain sisältöä, älä kirjoitusasua: vastaus voi olla puhetta tekstiksi muutettuna. Hyväksy oikea asia omin sanoin. Puhuttele sinä-muodossa, kannustavasti mutta rehellisesti.
"score": 2 = asia on hallussa, 1 = osa on oikein, 0 = ei vielä tai väärin.
"good": yksi virke siitä, mikä oli oikein (tyhjä, jos ei mikään). "missing": yksi virke siitä, mitä puuttui tai oli väärin (tyhjä, jos ei mitään).
"follow": jos score on 1, lyhyt jatkokysymys, joka johdattaa puuttuvaan asiaan paljastamatta sitä. Muuten tyhjä.
Vastaa vain JSONina: {"score":1,"good":"…","missing":"…","follow":"…"}`,
      user: `Kysymys: ${q.q}\nMallivastaus: ${q.model}\n\n${given.map((g, i) => `${i ? `Jatkokysymys: ${g.q}\n` : ''}Opiskelijan vastaus: ${g.a}`).join('\n\n')}`,
    }),
  );
  const s = Math.round(lukuna(j.score));
  if (!Number.isFinite(s)) throw new AiError('Arviota ei saatu luettua. Yritä uudelleen.');
  const t = (k: string) => (typeof j[k] === 'string' ? (j[k] as string).trim() : '');
  const score = Math.max(0, Math.min(2, s)) as Verdict['score'];
  return { score, good: t('good'), missing: t('missing'), follow: score === 1 ? t('follow') : '' };
}

/* ---------- ratkaisun tarkistus ---------- */

export type CheckMode = 'vihje' | 'tarkista';

/** Opiskelijan oma ratkaisu kuvasta tai tekstistä: missä kohdassa virhe on. book = kirjan vastaus, jota pidetään luotettavana mutta ei erehtymättömänä. */
export const checkSolution = (mode: CheckMode, task: string, own: string, images: string[], signal?: AbortSignal, onText?: OnText, extra: { aine?: Aine | null; book?: string } = {}) => {
  const book = extra.book?.trim() ?? '';
  const facts = book && own.trim() ? bookFacts(own, book, extra.aine ?? 'MA').text : '';
  const eqs = equationFacts(own);
  return ask({
    signal,
    onText,
    images,
    maxTokens: 4000,
    system: `Tarkistat lukiolaisen oman ratkaisun (usein kuva käsin kirjoitetusta laskusta). ${LANG} Puhuttele sinä-muodossa. Markdown, kaavat muodossa $…$ tai omalla rivillään $$…$$.
Ratkaise tehtävä ensin itse huolellisesti ja vertaa sitten vaihe vaiheelta. Oikea ratkaisu voi edetä eri tavalla kuin omasi. Jos et saa kuvasta jostakin selvää tai tehtävänanto puuttuu, sano se suoraan äläkä arvaa.
${extra.aine ? TARKISTUS_OHJE[extra.aine] : ''}
${book ? 'Kirjan vastaus on annettu. Pidä sitä oikeana vastauksena, jos huolellinen oma ratkaisusi ei selvästi osoita muuta. Kirjoissakin on virheitä: jos kirjan vastaus näyttää väärältä, sano se selvästi ja perustele yhdellä virkkeellä.' : ''}
${
  mode === 'vihje'
    ? `Anna VAIN vihje, älä oikeaa vastausta äläkä korjattua laskua:
- Ensimmäinen rivi: "**Oikein tähän asti:** …" (mihin vaiheeseen asti ratkaisu pitää).
- Sitten "**Katso uudelleen:** …" (mikä vaihe) ja yksi johdatteleva kysymys.
- Jos kaikki on oikein, sano vain se.`
    : `Rakenne:
- Ensimmäinen rivi lihavoituna: "**Oikein**", "**Melkein oikein**", "**Virhe vaiheessa N**"${book ? ' tai "**Kirjan vastaus voi olla väärin**" (ratkaisussa ei ole virhettä, mutta vastaus eroaa kirjasta)' : ''}.
- "### Vaiheet": numeroitu luettelo opiskelijan vaiheista. Jokaisen alussa ✓ tai ✗ ja lyhyt perustelu. Ensimmäisen virheen jälkeen kerro, mihin se vaikuttaa.
- Jos on virhe: "### Näin se menee" ja korjattu ratkaisu virheestä eteenpäin.
- "### Muista" ja yksi virke, jolla saman virheen välttää. Jos kaikki on oikein, kerro sen sijaan, miten merkinnöistä saa kokeessa täydet pisteet.`
}`,
    user: `${task.trim() ? `Tehtävä: ${task.trim()}\n\n` : ''}${own.trim() ? `Opiskelijan ratkaisu:\n${own.trim()}` : 'Opiskelijan ratkaisu on kuvassa.'}${eqs && `\n\nSovelluksen laskema atomien ja varausten tasapaino (varma tieto):\n${eqs}`}${book ? `\n\nKirjan vastaus${mode === 'vihje' ? ' (vain sinulle, älä paljasta)' : ''}: ${book}${facts && `\nSovelluksen vertailu opiskelijan vastaukseen (varma tieto):\n${facts}`}` : ''}`,
  });
};

export type VihkoMode = 'vihje' | 'kohta' | 'ratkaisu';

/** Laskuvihkon tehtävä: vihje, virheen paikka tai koko ratkaisu. Vain viimeinen paljastaa oikean laskun. */
export const checkVihko = (mode: VihkoMode, text: string, images: string[], signal?: AbortSignal, onText?: OnText, extra: { aine?: Aine | null; ans?: string } = {}) => {
  const facts = extra.aine && extra.ans && mode !== 'ratkaisu' ? answerFacts(text, extra.ans, extra.aine) : '';
  return ask({
    signal,
    onText,
    images,
    maxTokens: 4000,
    system: `Autat lukiolaista laskutehtävässä. ${LANG} Puhuttele sinä-muodossa. Markdown, kaavat muodossa $…$ tai omalla rivillään $$…$$.
Saat opiskelijan laskuvihkon riveittäin. Vihkossa voi olla monta tehtävää. Käsittele VAIN sitä tehtävää, johon >>> -merkitty rivi kuuluu; jos merkkiä ei ole, viimeistä tehtävää. Älä mainitse merkkiä äläkä rivinumeroita, vaan viittaa kohtaan sen sisällöllä.
Vihko laskee tulokset itse, joten rivin lopussa oleva tulos on yleensä laskettu oikein. Etsi virheet ennen kaikkea lausekkeista, lähtöarvoista, kaavan valinnasta, yksiköistä, pyöristyksestä ja vastauksesta.
Ratkaise tehtävä ensin itse huolellisesti. Oikea ratkaisu voi edetä eri tavalla kuin omasi. Jos tehtävänanto puuttuu tai on pelkkä numero, sano ensin, että se pitää kirjoittaa vihkoon, ja arvioi vain laskujen johdonmukaisuus. Älä arvaa.
Opiskelija saa kirjoittaa kaavat yksinkertaisesti, esim. H2O, Cu^2+ tai ->. Tyhjä Vastaus-rivi ei ole virhe, jos lopputulos yksikköineen näkyy laskussa.
${extra.aine ? TARKISTUS_OHJE[extra.aine] : ''}
${extra.ans && mode !== 'ratkaisu' ? 'Tehtävän vastaus on laskettu etukäteen, mutta sekin voi olla väärin. Jos huolellinen oma ratkaisusi tukee opiskelijan vastausta, älä väitä ratkaisua vääräksi.' : ''}
${
  mode === 'vihje'
    ? `Anna VAIN vihje seuraavaan vaiheeseen, enintään kaksi virkettä. Älä kerro vastausta, valmista lauseketta äläkä lukuja, joita opiskelija ei ole itse kirjoittanut. Jos laskua ei ole vielä aloitettu, auta alkuun kysymyksellä. Jos kaikki on valmista ja oikein, sano se.`
    : mode === 'kohta'
      ? `Ensimmäinen rivi on täsmälleen yksi näistä lihavoituna: "**Oikein**", "**Oikein tähän asti**" (kesken, ei virheitä), "**Tässä on virhe**"${extra.ans ? ' tai "**Vastaus voi olla väärin**" (tehtävän oma vastaus on mielestäsi väärin, eikä opiskelijan ratkaisussa ole virhettä; kerro yhdellä virkkeellä, miksi)' : ''}.
- Jos on virhe: näytä ensimmäinen virheellinen kohta sellaisena kuin opiskelija sen kirjoitti ja kerro yhdellä virkkeellä, millainen virhe se on (esim. väärä kasvukerroin). ÄLÄ näytä korjattua lauseketta, oikeaa lukua äläkä vastausta.
- Jos lasku on kesken: kerro yhdellä virkkeellä, mitä tehtävässä vielä kysytään. Älä kerro, miten se lasketaan.
- Jos kaikki on oikein: yksi virke. Jos merkinnöistä todella puuttuu jotain, mikä veisi kokeessa pisteitä, sano mitä. Muuten sano vain, että merkinnät ovat kunnossa. Älä muistuta asiasta, jonka opiskelija on jo tehnyt: esim. rivi v:100€ on vastaus yksikköineen.`
      : `Näytä koko oikea ratkaisu lyhyinä numeroituina vaiheina ja lopuksi "**Vastaus:** …" yksikköineen. Jos opiskelijalla oli virhe, lisää "### Muista" ja yksi virke, jolla saman virheen välttää.`
}`,
    user: `Laskuvihko:\n${text}${equationFacts(text) && `\n\nSovelluksen laskema atomien ja varausten tasapaino (varma tieto):\n${equationFacts(text)}`}${extra.ans ? `\n\nTehtävän tarkistettu vastaus${mode === 'ratkaisu' ? '' : ' (vain sinulle, älä paljasta)'}: ${extra.ans}.${facts && `\nSovelluksen vertailu vastausriviin (varma tieto):\n${facts}`}` : ''}`,
  });
};
