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

/* ---------- Muista-kohdista kortti yhdellä napilla ---------- */

/** Yksi kortti muistiinpanon kohdasta. line = kohta, josta kortti tehtiin. */
export type Kohta = { front: string; back: string; line: string };

/** Lihavoitu termi siistinä: "**Voima:**" → "Voima". Pelkkä kaava tai pitkä lause ei ole termi. */
export function cleanTerm(s: string): string {
  const t = plainMd(s).replace(/[\s:;,.!–—-]+$/, '').trim();
  return /\p{L}/u.test(t.replace(/\$[^$]*\$/g, '')) && t.length <= 60 && t.split(/\s+/).length <= 6 ? t : '';
}

/** Termistä kortti: "**Termi**: selitys" → Termi / selitys, muuten Termi / koko rivi. Null, jos rivillä ei ole muuta kuin termi. */
export function termCard(term: string, line: string): Kohta | null {
  const text = plainMd(line);
  const g = guess(text);
  if (g && sameFront(g.front) === sameFront(term)) return { ...g, line: text };
  const rest = text.toLowerCase().split(term.toLowerCase()).join(' ').replace(/[^\p{L}\p{N}$]+/gu, '');
  return rest.length >= 4 ? { front: term, back: text, line: text } : null;
}

// "Muista: …", "**Muista!** …", "Muista, että …"
const MUISTA_LINE = /^(?:\*\*|__)?muista(?:\*\*|__)?(?:\s*[!:]|,\s*että\b)(?:\*\*|__)?\s*/i;
// laatikon otsakkeet, joista ei tehdä korttia
const LABEL = /^(muista|tiivistelmä|huom|huomaa|esimerkki|määritelmä)[!:.]?$/i;

/** Laatikon tai rivin sisällöstä kortit: termirivit omiksi korteiksi, muut rivit yhdeksi kortiksi otsikon alle. */
function kohdat(lines: string[], head: string): Kohta[] {
  const out: Kohta[] = [];
  const rest: string[] = [];
  for (const raw of lines) {
    const l = raw.trim().replace(/^[-*+]\s+(\[[ xX]\]\s+)?/, '').replace(/^\d+[.)]\s+/, '').replace(/^#+\s*/, '');
    if (!l || /^\|[\s:|-]+\|$/.test(l) || LABEL.test(plainMd(l))) continue;
    if (hasGap(l)) continue; // aukkolause tulee kortiksi Kortit muistiinpanosta -ikkunassa
    const sure = cardLine(plainMd(l));
    if (sure) { out.push({ ...sure, line: plainMd(l) }); continue; }
    const bold = /\*\*(.+?)\*\*/.exec(l);
    const term = bold ? cleanTerm(bold[1]) : '';
    const t = term ? termCard(term, l) : null;
    const g = t ?? (() => { const x = guess(plainMd(l)); return x ? { ...x, line: plainMd(l) } : null; })();
    if (g) out.push(g);
    else rest.push(plainMd(l));
  }
  if (rest.length) out.push({ front: head ? `${head}: mitä pitää muistaa?` : 'Mitä pitää muistaa?', back: rest.join('\n'), line: rest.join(' ') });
  return out;
}

/** Muistiinpanon Markdownista Muista-laatikot (":::muista", vientimuodon "> **Muista!**") ja "Muista: …"-rivit korteiksi.
 * Kortin kysymys tulee termistä tai lähimmästä otsikosta (ilman otsikkoa sivun nimestä). */
export function muistaCards(md: string, title = ''): Kohta[] {
  const lines = md.replace(/\r/g, '').split('\n');
  const out: Kohta[] = [];
  const seen = new Set<string>();
  let head = title.trim();
  const put = (list: Kohta[]) =>
    list.forEach((k) => {
      let front = k.front;
      for (let n = 2; seen.has(sameFront(front)); n++) front = `${k.front} (${n})`;
      if (!front.trim() || !k.back.trim() || sameFront(front) === sameFront(k.back)) return;
      seen.add(sameFront(front));
      out.push({ ...k, front });
    });
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    const h = /^#{1,6}\s+(.*)/.exec(raw);
    if (h) { head = plainMd(h[1]) || head; continue; }
    const box = /^:::\s*([a-zä]+)\s*$/i.exec(raw);
    if (box) {
      const inner: string[] = [];
      for (i++; i < lines.length && !/^\s*:::\s*$/.test(lines[i]); i++) inner.push(lines[i]);
      if (!['maaritelma', 'esimerkki', 'huom'].includes(box[1].toLowerCase())) put(kohdat(inner, head));
      continue;
    }
    if (/^>\s*\*\*Muista!\*\*\s*$/.test(raw)) {
      const inner: string[] = [];
      for (i++; i < lines.length && /^\s*>/.test(lines[i]); i++) inner.push(lines[i].trim().replace(/^(>\s*)+/, ''));
      i--;
      put(kohdat(inner, head));
      continue;
    }
    const l = raw.replace(/^(>\s*)+/, '').replace(/^[-*+]\s+/, '');
    const m = MUISTA_LINE.exec(l);
    if (m && l.slice(m[0].length).trim()) put(kohdat([l.slice(m[0].length)], head));
  }
  return out;
}

/** Onko kohdasta jo kortti tällä sivulla: sama kysymys tai sama vastaus. */
export const isMade = (k: Pick<Kohta, 'front' | 'back'>, cards: { front: string; back: string }[]) =>
  cards.some((c) => sameFront(c.front) === sameFront(k.front) || sameFront(c.back) === sameFront(k.back));
