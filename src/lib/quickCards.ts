// Pikakortit: kortit suoraan muistiinpanon riveistä ilman tekoälyä.
// "kysymys :: vastaus" on varma kortti. Muut rivit ovat ehdotuksia, jotka käyttäjä katsoo läpi ennen lisäämistä.
import { clozeCards, hasGap } from './cards';

export type Found = { front: string; back: string; kind?: 'aukko'; sure: boolean; line: string };

/** Kaavat ($…$) piiloon erottimien etsinnän ajaksi, ettei "a - b" kaavan sisällä jaa riviä. */
function masked(s: string) {
  const math: string[] = [];
  const t = s.replace(/\$\$[^$]+?\$\$|\$[^$\n]+?\$/g, (m) => `\u0000${math.push(m) - 1}\u0000`);
  return { t, back: (x: string) => x.replace(/\u0000(\d+)\u0000/g, (_m, i) => math[+i]) };
}

/** "kysymys :: vastaus" → kortti. Ilman vastausta (kirjoitus kesken) ei vielä korttia. */
export function cardLine(text: string): { front: string; back: string } | null {
  const { t, back } = masked(text);
  const i = t.indexOf('::');
  if (i < 0) return null;
  const front = back(t.slice(0, i)).trim();
  const ans = back(t.slice(i + 2).replace(/^:+/, '')).trim();
  return front && ans ? { front, back: ans } : null;
}

/** Sama kysymys kirjoitettuna eri tavalla (isot kirjaimet, välilyönnit) on sama kortti. */
export const sameFront = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

// rivin alun sanat, jotka eivät ole termejä: "Huom: …", "Esim. – …", "Tehtävä 3: …"
const STOP = new Set(
  'huom huomaa huomio esim esimerkki esimerkiksi eli siis ks katso lähde lähteet tehtävä tehtävät kotitehtävä läksy läksyt vastaus vastaukset ratkaisu muista muistiin tärkeää tärkeä tiivistelmä yhteenveto pvm päivämäärä päiväys sivu sivut s kpl kappale luku osa aihe otsikko vinkki kysymys kysymykset jakso tunti klo kello note tip'.split(' '),
);
const plainMd = (s: string) => {
  const { t, back } = masked(s);
  return back(
    t
      .replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, '$1')
      .replace(/<\/?su[bp]>/g, '')
      .replace(/(\*\*|__|==|~~)(.+?)\1/g, '$2')
      .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*/g, '$1$2')
      .replace(/`([^`]+)`/g, '$1'),
  ).trim();
};
const termOk = (f: string, words = 6) => {
  const w = f.split(/\s+/);
  const first = (w[0] ?? '').toLowerCase().replace(/[^\p{L}]/gu, '');
  return f.length >= 1 && f.length <= 60 && w.length <= words && !STOP.has(first) && !/[,;(]$/.test(f);
};
const hasWord = (s: string) => /[\p{L}\p{N}]/u.test(s) || s.includes('$');
const onlyNum = (s: string) => /^[\d\s.,:/–—-]+$/.test(s);

/** Rivi, jossa on termi ja selitys viivalla, yhtäsuuruusmerkillä, kaksoispisteellä tai sarkaimella. Kysymysrivi myös. */
function guess(line: string): { front: string; back: string } | null {
  if (/:\/\//.test(line)) return null;
  const { t, back } = masked(line);
  const q = /^(.{3,150}?\?)\s+(\S[\s\S]*)$/.exec(t);
  if (q && hasWord(q[2]) && q[2].trim().length >= 2) return { front: back(q[1]).trim(), back: back(q[2]).trim() };
  const m = /\s+[–—-]\s+|\s+=\s+|\t|:\s+/.exec(t);
  if (!m || m.index === 0) return null;
  const front = back(t.slice(0, m.index)).trim().replace(/[.:]$/, '');
  const ans = back(t.slice(m.index + m[0].length)).trim();
  // kaksoispiste on lauseessakin tavallinen, joten sen edessä saa olla vain lyhyt termi
  if (!termOk(front, m[0].trim() === ':' ? 3 : 6) || ans.length < 2 || !hasWord(ans) || front.toLowerCase() === ans.toLowerCase()) return null;
  if (onlyNum(front) && onlyNum(ans)) return null;
  return { front, back: ans };
}

const cells = (row: string) =>
  row
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => plainMd(c.replace(/\\\|/g, '|')));

/** Muistiinpanon Markdownista kortiksi sopivat rivit. Otsikot ja tyhjät rivit ohitetaan. */
export function findCards(md: string): Found[] {
  const lines = md.replace(/\r/g, '').split('\n');
  const out: Found[] = [];
  const seen = new Set<string>();
  const put = (f: Found) => {
    const k = sameFront(f.front);
    if (!f.front.trim() || !f.back.trim() || seen.has(k)) return;
    seen.add(k);
    out.push(f);
  };
  const strip = (l: string) => plainMd(l.trim().replace(/^(>\s*)+/, '').replace(/^[-*+]\s+(\[[ xX]\]\s+)?/, '').replace(/^\d+[.)]\s+/, ''));
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || /^#{1,6}\s/.test(raw) || /^(---+|```)/.test(raw)) continue;
    if (raw.startsWith('|')) {
      if (/^\|[\s:|-]+\|$/.test(raw) || /^\|[\s:|-]+\|$/.test(lines[i + 1]?.trim() ?? '')) continue; // erotinrivi tai otsikkorivi
      const c = cells(raw);
      const sure = c.map(cardLine).find(Boolean);
      if (sure) put({ ...sure, sure: true, line: c.join(' | ') });
      else if (c.length === 2 && termOk(c[0]) && hasWord(c[1])) put({ front: c[0], back: c[1], sure: false, line: c.join(' | ') });
      continue;
    }
    const text = strip(raw);
    if (!text) continue;
    const sure = cardLine(text);
    if (sure) {
      put({ ...sure, sure: true, line: text });
      continue;
    }
    if (hasGap(text)) {
      clozeCards(text).forEach((c) => put({ ...c, kind: 'aukko', sure: true, line: text }));
      continue;
    }
    const g = guess(text);
    if (g) {
      put({ ...g, sure: false, line: text });
      continue;
    }
    // kysymys omalla rivillään, vastaus seuraavalla
    if (/\?$/.test(text) && text.length <= 150) {
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      const nxt = lines[j]?.trim() ?? '';
      const ans = strip(nxt);
      if (nxt && !/^#{1,6}\s|^\|/.test(nxt) && ans && !/\?$/.test(ans) && !cardLine(ans) && !hasGap(ans) && ans.length <= 400) {
        put({ front: text, back: ans, sure: false, line: text });
        i = j;
      }
    }
  }
  return out;
}
