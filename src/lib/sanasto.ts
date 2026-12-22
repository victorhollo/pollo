// Sanaston tuonti: liitetystä tekstistä sanaparit kappaleittain ilman tekoälyä.
import { ask, normAnswer } from './ai';
import type { Card, Data, Page } from './db';
import { bare } from './typed';

export type Word = { front: string; back: string };
export type Chapter = { title: string; words: Word[] };

const HEAD = /^(?:kpl|kappale|luku|unit|kapitel|kap|chapter|text|lektion|leçon|unidad)\.?\s*\d+\b.{0,60}$/i;
// Studeon tapaan nimetty sanasto: "Glossary: The Media" on otsikko eikä sanapari
const GLOSS = /^(?:glossary|vocabulary|key ?words|word ?list|sanasto|sanat|ordlista|ordförråd|glosor|wortschatz|vokabeln|vocabulaire|vocabulario)\s*:\s*\S.{0,80}$/i;
const clean = (s: string) =>
  s
    .replace(/(\*\*|__|==)(.+?)\1/g, '$2')
    .replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
// järjestys: varmin erotin ensin. Tavuviiva vain välilyöntien kanssa (e-mail, jul-).
const SEPS = [/\t+/, /\s*::\s*/, /\s+[–—-]\s+/, /\s*=\s*/, /\s*;\s*/, /:\s+/, /\s{2,}/];

function pair(line: string): Word | null {
  for (const re of SEPS) {
    const m = re.exec(line);
    if (!m || !m.index) continue;
    const front = clean(line.slice(0, m.index));
    const back = clean(line.slice(m.index + m[0].length).replace(/\t+/g, ', '));
    if (front && back) return { front, back };
  }
  return null;
}

/** Teksti kappaleiksi. Otsikko (# …, Kpl 2, Unit 3) aloittaa uuden kappaleen. Tunnistamattomat rivit palautetaan erikseen. */
export function parseWords(text: string, swap = false): { chapters: Chapter[]; skipped: string[] } {
  const chapters: Chapter[] = [];
  const skipped: string[] = [];
  let cur: Chapter = { title: '', words: [] };
  let loose: string[] = [];
  const add = (w: Word) => cur.words.push(swap ? { front: w.back, back: w.front } : w);
  // Digikirjasta kopioitu lista: sana ja käännös vuororiveillä. Vain jos kappaleessa ei ole yhtään erotinta.
  const flush = () => {
    if (!cur.words.length && loose.length >= 4 && loose.length % 2 === 0 && loose.every((l) => l.length <= 80))
      for (let i = 0; i < loose.length; i += 2) add({ front: loose[i], back: loose[i + 1] });
    else skipped.push(...loose);
    loose = [];
    if (!cur.words.length) return;
    // sama otsikko uudestaan (esim. kaksi kuvakaappausta samasta sanastosta): yksi kappale
    const old = chapters.find((c) => c !== cur && c.title && c.title.toLowerCase() === cur.title.toLowerCase());
    if (old) old.words.push(...cur.words);
    else chapters.push(cur);
  };
  const lines = text.replace(/\r/g, '').replace(/ /g, ' ').split('\n');
  lines.forEach((raw, i) => {
    let l = raw.trim();
    if (!l || /^(-{3,}|`{3})/.test(l)) return;
    const h = /^#{1,6}\s+(.+)$/.exec(l)?.[1] ?? ((HEAD.test(clean(l)) || GLOSS.test(clean(l))) && !/\t|\s[–—=-]\s/.test(l) ? l : '');
    if (h) {
      flush();
      cur = { title: clean(h), words: [] };
      return;
    }
    if (l.startsWith('|')) {
      const sep = (x = '') => /^\|[\s:|-]+\|?$/.test(x.trim());
      if (sep(l)) return;
      const c = l.replace(/^\||\|$/g, '').split('|').map(clean);
      // otsikkorivi pois vain, jos se on tyhjä tai nimeää sarakkeet: liitetyn taulukon 1. rivi voi olla sana
      if (sep(lines[i + 1]) && (c.every((x) => !x) || /^(sana|sanat|suomi|suomeksi|käännös|ruotsi|englanti|saksa|ranska|espanja|svenska|english|finnish|word)$/i.test(c[0]))) return;
      const f = c.filter(Boolean);
      if (f.length >= 2) add({ front: f[0], back: f.slice(1).join(', ') });
      else if (f.length) loose.push(f[0]);
      return;
    }
    l = l.replace(/^[-*+•]\s+/, '').replace(/^\d+[.)]\s+/, '');
    const w = pair(l);
    if (w) add(w);
    else if (clean(l)) loose.push(clean(l));
  });
  flush();
  return { chapters, skipped };
}

/** Digikirjan sivulta liitetty Markdown: jos mukana on sanataulukko, otetaan vain taulukot ja otsikot, ei leipätekstiä. */
export function onlyTables(md: string): string {
  const lines = md.split('\n');
  const row = (l: string) => /^\s*\|.*\|.*\|\s*$/.test(l);
  if (lines.filter((l) => row(l) && !/^[\s|:-]+$/.test(l)).length < 3) return md;
  return lines.filter((l) => row(l) || /^#{1,6}\s/.test(l) || GLOSS.test(clean(l))).join('\n');
}

const same = (a: Word, b: Word) =>
  normAnswer(a.front) === normAnswer(b.front) || (bare(normAnswer(a.front)) === bare(normAnswer(b.front)) && normAnswer(a.back) === normAnswer(b.back));

export type Marked = Word & { dup: string };
/** Merkitsee sanat, jotka ovat jo saman oppiaineen sanakortteina tai aiemmin samassa listassa. */
export function markDups(chapters: Chapter[], d: Data, moduleId: string): { title: string; words: Marked[] }[] {
  const subj = d.modules.find((m) => m.id === moduleId)?.subjectId;
  const mods = new Set(d.modules.filter((m) => m.subjectId === subj).map((m) => m.id));
  const pages = new Map<string, Page>(d.pages.filter((p) => !p.deleted && mods.has(p.moduleId)).map((p) => [p.id, p]));
  const seen: (Word & { at: string })[] = d.cards
    .filter((c: Card) => c.kind === 'sana' && pages.has(c.pageId))
    .map((c) => ({ front: c.front, back: c.back, at: pages.get(c.pageId)!.title || 'kortti' }));
  return chapters.map((ch) => ({
    title: ch.title,
    words: ch.words.map((w) => {
      const hit = seen.find((s) => same(s, w));
      if (!hit) seen.push({ ...w, at: 'tässä listassa' });
      return { ...w, dup: hit?.at ?? '' };
    }),
  }));
}

const cell = (s: string) => s.replace(/\|/g, '/');
export const wordTable = (words: Word[]) => ['| Sana | Käännös |', '| --- | --- |', ...words.map((w) => `| ${cell(w.front)} | ${cell(w.back)} |`)].join('\n');

/** Sanaston kuva → rivit "sana<sarkain>käännös". */
export async function readWords(url: string, signal?: AbortSignal): Promise<string> {
  const out = await ask({
    signal,
    images: [url],
    maxTokens: 8000,
    system: `Luet kuvan oppikirjan sanastosta ja kirjoitat sen sanaparit.
- Yksi pari riville muodossa: vieraskielinen sana = suomenkielinen käännös
- Vieras kieli aina ensin, vaikka kirjassa suomi olisi ensin.
- Kopioi sanat täsmälleen kuten kirjassa, myös artikkelit (en, ett, der, the, to) ja taivutuspäätteet. Älä käännä itse, keksi tai korjaa mitään.
- Jos käännöksiä on monta, erota ne pilkulla.
- Jos kuvassa on sanaston tai kappaleen otsikko, kirjoita se ennen sanoja omalle rivilleen #-merkillä, esim. # Kpl 3 tai # Glossary: The Media
- Taulukon solu voi jatkua usealle riville: kirjoita se yhtenä parina. Jätä pois reunasta katkennut rivi sekä sovelluksen valikot ja napit.
- Lue palstat yksi kerrallaan ylhäältä alas. Jätä pois ääntämismerkinnät, sivunumerot ja tehtävät.
- Jos sanastoa ei ole, vastaa pelkästään: (ei sanoja)
Vastaa vain riveillä.`,
    user: 'Kirjoita tämän sivun sanasto.',
  });
  const t = out.replace(/^```\w*\s*\n?|\n?```\s*$/g, '').trim();
  return /^\(ei sanoja\)$/i.test(t) ? '' : t;
}
