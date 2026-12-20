// YTL:n viralliset arvosteluohjeet (koekohtaiset määräykset: toinen kotimainen ja vieraat kielet luku 6,
// reaaliaineet luvut 2.4 ja 4). Vain asteikot ja säännöt; itse arvion tekee tekoäly lib/harjoitus.ts:ssä.

/** Pitkän oppimäärän kirjoitustehtävä: vain nämä pisteet ovat käytössä. */
export const PITKA: [number, string][] = [
  [99, 'viesti välittyy erittäin selkeästi, luontevasti ja sujuvasti; käsittely ja kieli vivahteikkaita'],
  [94, 'viesti välittyy kauttaaltaan selkeästi, luontevasti ja sujuvasti'],
  [84, 'viesti välittyy selkeästi ja luontevasti; käsittely melko monipuolista, sanasto laajahko'],
  [74, 'viesti välittyy pääosin selkeästi; käsittely tavanomaista, rakenne hieman hajanainen'],
  [64, 'viesti välittyy paikoin epäselvästi; käsittely yksipuolista, rakenne hajanainen'],
  [54, 'viesti välittyy kauttaaltaan epäselvästi, yksittäisissä kohdissa ei lainkaan; sisältö niukka, sanasto suppea, monet virheet haittaavat viestiä'],
  [44, 'viesti välittyy heikosti, monin paikoin ei lainkaan; sanasto hyvin rajoittunut, virheitä yksinkertaisimmissakin ilmauksissa'],
  [28, 'sisällössä suuria puutteita; irrallisia lauseita, alkeellinen sanasto, virheet estävät viestin lähes täysin'],
  [14, 'viesti ei välity juuri lainkaan; teksti ei vastaa juuri lainkaan tehtävänantoa'],
  [0, 'viesti ei välity lainkaan, tai teksti ei vastaa yhteenkään tehtävänannon kohtaan'],
];

/** Lyhyt ja keskipitkä oppimäärä, 33 pisteen tehtävä. 66 pisteen tehtävässä luvut ovat kaksinkertaiset. */
const LYHYT: [number[], string][] = [
  [[33, 31, 29], 'viesti välittyy selkeästi, luontevasti ja sujuvasti; vastaa (lähes) täysin tehtävänantoa, monipuolinen käsittely; laaja ilmaisuvarasto hallitaan erittäin hyvin'],
  [[27, 25], 'viesti välittyy kohtalaisen selkeästi; vastaa hyvin tehtävänantoa, tavanomainen käsittely; riittävä ilmaisuvarasto, joitakin virheitä'],
  [[23, 21], 'viesti välittyy tyydyttävästi, yksittäisiä vaikealukuisia kohtia; vastaa pääosin tehtävänantoa, melko suppea; useita virheitä'],
  [[19, 17], 'viesti välittyy vain epäselvästi; vastaa osittain tehtävänantoa, suppea tai toistava; paljon virheitä myös perusrakenteissa'],
  [[15, 13], 'viesti välittyy heikosti ja paikoin ei ollenkaan; puutteellinen käsittely; erittäin suppea ilmaisuvarasto ja erittäin paljon virheitä'],
  [[11, 9], 'viesti ei juurikaan välity; erittäin puutteellinen käsittely; alkeellinen, pääosin virheellinen kieli'],
  [[7, 5, 3, 0], 'viesti ei välity; tehtävänantoon jää vastaamatta (lähes) täysin'],
];

export interface Asteikko {
  max: number;
  points: number[];
  text: string;
}

export const ASTEIKOT: Record<'en' | 'enb' | 'enb1', Asteikko> = {
  en: { max: 99, points: PITKA.map(([p]) => p), text: PITKA.map(([p, t]) => `${p}: ${t}`).join('\n') },
  enb: { max: 66, points: LYHYT.flatMap(([p]) => p.map((x) => x * 2)), text: LYHYT.map(([p, t]) => `${p.map((x) => x * 2).join(' / ')}: ${t}`).join('\n') },
  enb1: { max: 33, points: LYHYT.flatMap(([p]) => p), text: LYHYT.map(([p, t]) => `${p.join(' / ')}: ${t}`).join('\n') },
};

/** Lähin sallittu pistemäärä; tasatilanteessa alempi. */
export const lahin = (points: number[], n: number) =>
  points.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) || (Math.abs(b - n) === Math.abs(a - n) && b < a) ? b : a));

/** Tehtävänannon merkkiraja, esim. "enintään 1 500 merkkiä". */
export function merkkiraja(task: string): number | null {
  const m = task.match(/(?:enintään|korkeintaan|max(?:imissaan)?\.?)\s*(\d[\d\s]*)\s*merk/i);
  const n = m ? Number(m[1].replace(/\s/g, '')) : 0;
  return n > 0 ? n : null;
}

/** Reaaliaineen pistevähennys merkkirajan ylityksestä (määräysten luku 2.4). */
export function reaaliVahennys(max: number, merkit: number, raja: number): number {
  if (merkit <= raja) return 0;
  const yli = (merkit - raja) / raja;
  const i = yli < 0.1 ? 0 : yli <= 0.3 ? 1 : 2;
  const rivi = max <= 3 ? [1, 1, 1] : max <= 6 ? [1, 1, 2] : max <= 10 ? [1, 2, 3] : max <= 15 ? [1, 2, 5] : max <= 20 ? [1, 3, 7] : [1, 5, 10];
  return rivi[i];
}

export const REAALI = `YTL:n arvosteluohje reaaliaineille:
- Ansioita: tietojen itsenäinen hallinta ja soveltaminen, tehtävän kannalta olennaista tietoa riittävästi, jäsennelty ja johdonmukainen kokonaisuus, syitä ja seurauksia eri näkökulmista, selkeästi perustellut väitteet, aineiston tarkoituksenmukainen käyttö, tiedot laajemmissa asiayhteyksissä, tosiasiat erotettu perustelluista kannanotoista ja mielipiteistä.
- Alentavat: selvät asiavirheet, epäselvä tai epätarkka ilmaisu, tehtävän väärin ymmärtäminen, epäolennaiset tiedot, pelkkiin mielipiteisiin nojaaminen, toisto.
- Vastauksen pituus ja yksityiskohtien määrä eivät sinänsä ole ansioita.`;
