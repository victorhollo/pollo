// E-kirjat (EPUB), luentokalvot (PPTX) ja Word-tiedostot (DOCX) tekstiksi selaimessa. Kaikki kolme ovat
// zip-paketteja, joissa on XML:ää; puretaan selaimen omalla DecompressionStreamilla ilman lisäkirjastoja.

type Zip = Map<string, () => Promise<string>>;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Lukee zip-paketin hakemiston; tiedostot puretaan vasta pyydettäessä. */
export async function readZip(buf: ArrayBuffer): Promise<Zip> {
  const b = new Uint8Array(buf);
  const v = new DataView(buf);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      e = i;
      break;
    }
  if (e < 0) throw new Error('Tiedosto on rikki tai väärää muotoa.');
  const count = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const dec = new TextDecoder();
  const out: Zip = new Map();
  for (let k = 0; k < count && v.getUint32(p, true) === 0x02014b50; k++) {
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    out.set(name, async () => {
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const raw = b.subarray(start, start + size);
      if (method === 0) return dec.decode(raw);
      if (method === 8) return dec.decode(await inflate(raw));
      throw new Error('Tiedoston pakkausmuotoa ei tueta.');
    });
  }
  return out;
}

const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const num = (s: string) => Number(/(\d+)\.xml$/.exec(s)?.[1] ?? 0);
const dir = (path: string) => path.replace(/[^/]*$/, '');
/** Suhteellinen polku zipin sisällä (../ ja ./ pois). */
function join(base: string, rel: string) {
  const parts = (base + decodeURIComponent(rel.split('#')[0])).split('/');
  const out: string[] = [];
  for (const x of parts) x === '..' ? out.pop() : x !== '.' && out.push(x);
  return out.join('/');
}

/* ---------- EPUB ---------- */

/** HTML-sivun teksti: otsikot #-merkeillä, luettelot viivoilla, kappaleet tyhjällä rivillä erotettuna. */
export function htmlText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,nav,aside[epub\\:type="footnote"]').forEach((x) => x.remove());
  const out: string[] = [];
  const walk = (el: Element) => {
    for (const c of [...el.children]) {
      const t = c.tagName.toLowerCase();
      if (/^h[1-6]$/.test(t)) out.push('#'.repeat(Math.min(3, Number(t[1]))) + ' ' + clean(c.textContent ?? ''));
      else if (t === 'li') out.push('- ' + clean(c.textContent ?? ''));
      else if (t === 'p' || t === 'blockquote' || t === 'pre' || t === 'dt' || t === 'dd' || t === 'figcaption' || t === 'td' || t === 'th') out.push(clean(c.textContent ?? ''));
      else if (c.children.length) walk(c);
      else out.push(clean(c.textContent ?? ''));
    }
  };
  if (doc.body) walk(doc.body);
  return out.filter(Boolean).join('\n\n');
}

async function epubText(z: Zip): Promise<string> {
  const container = await z.get('META-INF/container.xml')?.();
  const opfPath = container && xml(container).querySelector('rootfile')?.getAttribute('full-path');
  const opf = opfPath && (await z.get(opfPath)?.());
  if (!opfPath || !opf) throw new Error('E-kirjan sisällysluetteloa ei löytynyt.');
  const o = xml(opf);
  const items = new Map([...o.getElementsByTagName('item')].map((i) => [i.getAttribute('id'), i.getAttribute('href') ?? '']));
  const spine = [...o.getElementsByTagName('itemref')].map((r) => items.get(r.getAttribute('idref'))).filter((h): h is string => !!h);
  const parts: string[] = [];
  for (const h of spine) {
    const html = await z.get(join(dir(opfPath), h))?.();
    if (html) parts.push(htmlText(html));
  }
  return parts.filter(Boolean).join('\n\n');
}

/* ---------- PPTX ---------- */

const paras = (d: Document) =>
  [...d.getElementsByTagName('a:p')].map((p) => clean([...p.getElementsByTagName('a:t')].map((t) => t.textContent).join(''))).filter(Boolean);

async function pptxText(z: Zip): Promise<string> {
  const slides = [...z.keys()].filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => num(a) - num(b));
  const out: string[] = [];
  for (const [i, s] of slides.entries()) {
    const d = xml(await z.get(s)!());
    // otsikko = otsikkopaikan teksti, muu sisältö luetteloksi
    const shapes = [...d.getElementsByTagName('p:sp')];
    const isTitle = (sp: Element) => /title/i.test(sp.getElementsByTagName('p:ph')[0]?.getAttribute('type') ?? '');
    const title = shapes.filter(isTitle).map((sp) => paras(sp as unknown as Document).join(' ')).join(' ');
    const body = shapes.filter((sp) => !isTitle(sp)).flatMap((sp) => paras(sp as unknown as Document));
    const lines = [`## Dia ${i + 1}${title ? `: ${title}` : ''}`, ...body.map((t) => '- ' + t)];
    // puhujan muistiinpanot
    const rels = await z.get(s.replace('slides/', 'slides/_rels/') + '.rels')?.();
    const target = rels && [...xml(rels).getElementsByTagName('Relationship')].find((r) => /notesSlide/.test(r.getAttribute('Type') ?? ''))?.getAttribute('Target');
    const notes = target && (await z.get(join(dir(s), target))?.());
    const nt = notes ? paras(xml(notes)).filter((t) => !/^\d+$/.test(t)) : [];
    if (nt.length) lines.push('', 'Puhujan muistiinpanot: ' + nt.join(' '));
    out.push(lines.join('\n'));
  }
  return out.join('\n\n');
}

/* ---------- DOCX ---------- */

async function docxText(z: Zip): Promise<string> {
  const s = await z.get('word/document.xml')?.();
  if (!s) throw new Error('Word-tiedoston tekstiä ei löytynyt.');
  const d = xml(s);
  return [...d.getElementsByTagName('w:p')]
    .map((p) => {
      const t = clean([...p.getElementsByTagName('w:t')].map((x) => x.textContent).join(''));
      if (!t) return '';
      const style = p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') ?? '';
      const h = /^(Heading|Otsikko)\s*(\d)/i.exec(style) ?? (/^Title$/i.test(style) ? [, , '1'] : null);
      if (h) return '#'.repeat(Math.min(3, Number(h[2]))) + ' ' + t;
      return p.getElementsByTagName('w:numPr').length ? '- ' + t : t;
    })
    .filter(Boolean)
    .join('\n\n');
}

export const OFFICE = /\.(epub|pptx|docx)$/i;

/** EPUB, PPTX tai DOCX tekstiksi. */
export async function officeText(file: File): Promise<string> {
  const ext = OFFICE.exec(file.name)?.[1].toLowerCase();
  const z = await readZip(await file.arrayBuffer());
  const t = ext === 'epub' ? await epubText(z) : ext === 'pptx' ? await pptxText(z) : await docxText(z);
  return t.replace(/\n{3,}/g, '\n\n').trim();
}
