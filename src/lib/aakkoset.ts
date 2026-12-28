// Tekoäly jättää joskus ä:n ja ö:n pisteet pois ("maarittaminen"). Korjaus on varma: sana vaihtuu vain, jos pisteetön
// muoto ei ole oikea suomen (eikä yleinen vieraan kielen) sana ja oikeita muotoja on täsmälleen yksi.
// Lista (aakkoset.txt) on tehty skriptillä ~/pollo-tests/aakkoset/gen.py.

export type Sanat = Map<string, string>;

const paljas = (w: string) => w.replace(/ä/g, 'a').replace(/ö/g, 'o');

/** Pisteettömänä myös vieraan kielen sanoja: korjataan vain, kun rivillä on muutakin suomea. */
const VIERAAT = new Map('että mitä minä tämä sinä sitä missä mistä tässä tästä tätä sillä tällä tälle millä mikä vettä esitä lämpö väri'.split(' ').map((w) => [paljas(w), w]));
const SUOMEA = /(?<!\p{L})(on|ei|tai|joka|kun|kuin|jos|eli|ovat|koska|mutta|sekä|myös|niin|voidaan|lasketaan|kuinka|suuri|paljon)(?!\p{L})/iu;

/** Kaavat, koodi, HTML-tagit, osoitteet, laatikon merkki, JSONin avaimet ja kenoviivakomennot jäävät ennalleen. */
const OHI = String.raw`\$\$[\s\S]*?\$\$|\$[^$\n"]+\$|` + '`[^`\\n]*`' + String.raw`|<[a-zA-Z/!][^>]*>|data:[^\s"')]+|https?:\/\/[^\s"')]+|:::[^\s\\]*|"[^"\\\n]*"(?=\s*:)`;
const JSONKENO = String.raw`|\\\\[a-zA-Z]+|\\u[0-9a-fA-F]{4}|\\.`;
const PALAT = new RegExp(`${OHI}|\\\\[a-zA-Z]+|(\\p{L}{4,})`, 'gu');
const PALAT_JSON = new RegExp(`${OHI}${JSONKENO}|(\\p{L}{4,})`, 'gu');

/** Sama sana pisteineen, isot kirjaimet säilyvät (muodot ovat yhtä pitkiä). */
const pisteet = (w: string, oikea: string) => [...oikea].map((c, i) => (w[i] === w[i].toUpperCase() ? c.toUpperCase() : c)).join('');

export function korjaaAakkoset(text: string, sanat: Sanat, o: { json?: boolean; rauhaan?: Set<string> } = {}): string {
  const t = o.json ? text.replace(/(?<!\\)\\u00(e4|f6|c4|d6)/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))) : text;
  return t.replace(o.json ? PALAT_JSON : PALAT, (all: string, w: string | undefined, at: number) => {
    if (!w) return all;
    const low = w.toLowerCase(), s = paljas(low);
    if (o.rauhaan?.has(low)) return all;
    let oikea = sanat.get(s);
    if (!oikea && low === s && VIERAAT.has(s)) {
      const alku = t.lastIndexOf('\n', at) + 1, loppu = t.indexOf('\n', at);
      if (SUOMEA.test(t.slice(Math.max(alku, at - 200), Math.min(loppu < 0 ? t.length : loppu, at + 200)))) oikea = VIERAAT.get(s);
    }
    return oikea && oikea !== low && oikea.length === w.length ? pisteet(w, oikea) : all;
  });
}

let lista: Promise<Sanat> | undefined;
/** Sanalista ladataan vasta, kun sitä tarvitaan. Jos se ei lataudu, teksti jää ennalleen. */
export const lataaSanat = (): Promise<Sanat> =>
  (lista ??= import('./aakkoset.txt?raw').then(
    (m) => new Map(m.default.split('\n').filter(Boolean).map((w) => [paljas(w), w])),
    () => ((lista = undefined), new Map()),
  ));

/** Kehotteessa pisteettä olevat sanat ovat sovittuja merkkejä, esim. "vaarin" JSON-vastauksessa. */
export const merkit = (system: string) => new Set((system.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => w === paljas(w)));
