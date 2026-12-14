// Korttien teko käsin: täydennettävät lauseet ([[sana]]), sanakortit ja kuvat.
import { ask, parseJson } from './ai';

const GAP = /\[\[([^\]]+?)\]\]/g;
export const hasGap = (s: string) => /\[\[[^\]]+?\]\]/.test(s);

/** Lauseesta yksi kortti jokaista [[aukkoa]] kohden: aukko näkyy viivana, muut sanat näkyvät normaalisti. */
export function clozeCards(text: string): { front: string; back: string }[] {
  const gaps = [...text.matchAll(GAP)];
  return gaps.map((g, i) => {
    let k = 0;
    const front = text.replace(GAP, (_, w: string) => (k++ === i ? '___' : w)).trim();
    return { front, back: g[1].trim() };
  });
}

/** Kieliaineet, joissa sanakortit ovat oletuksena päällä. */
export const isLangCode = (code = '') => /^(EN|RU|B[23]|SA|RA|ES|IT|LA|VE|JA|KI|PO|S2)/i.test(code);

/** Esimerkkilauseet sanakorteille yhdellä pyynnöllä. Palauttaa lauseet samassa järjestyksessä (tyhjä, jos ei saatu). */
export async function exampleSentences(pairs: { front: string; back: string }[], signal?: AbortSignal): Promise<string[]> {
  const out = await ask({
    signal,
    json: true,
    maxTokens: 4000,
    system: `Teet lukiolaisen sanakorteille lyhyet esimerkkilauseet. Kortissa on sana tai ilmaus ja sen käännös.
Kirjoita jokaiselle yksi luonteva, arkinen esimerkkilause opeteltavalla (vieraalla) kielellä, enintään 12 sanaa, ja perään suomennos sulkeisiin.
Käytä sanaa tai ilmausta lauseessa sellaisenaan tai luontevasti taivutettuna.
Vastaa vain JSONina: {"examples": ["lause (suomennos)", …]} samassa järjestyksessä kuin kortit.`,
    user: pairs.map((p, i) => `${i + 1}. ${p.front} = ${p.back}`).join('\n'),
  });
  const j = parseJson<{ examples?: unknown[] }>(out);
  const list = Array.isArray(j.examples) ? j.examples : [];
  return pairs.map((_, i) => String(list[i] ?? '').trim());
}
