// Muistiinpanon muoto. Uudet muistiinpanot ovat editorin HTML:ää, vanhat ja tekoälyn tekemät Markdownia.
// noteHtml() näyttää kummankin, noteMd() antaa tekoälylle ja viennille Markdownin, noteText() haulle tekstin.
import { MATH_IN_TEXT } from './math';
import { blockText, isVihko, mathLine, readDoc } from './vihko';
import { isKartta, karttaHtml } from './kartta';
import { harjoitusHtml, isHarjoitus } from './harjoitus';

export const isHtml = (s: string) => s.trimStart().startsWith('<');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mathEl = (latex: string, block = false) =>
  block ? `<div data-type="block-math" data-latex="${esc(latex.trim())}"></div>` : `<span data-type="inline-math" data-latex="${esc(latex.trim())}"></span>`;
/** Rivin sisäinen Markdown. Kaavat ($…$) erotetaan ensin, jotta * ja _ niiden sisällä eivät muutu muotoiluksi. */
const inl = (s: string) => {
  const math: string[] = [];
  const t = s.replace(MATH_IN_TEXT, (_m, a?: string, b?: string) => `\u0000${math.push(mathEl(a ?? b ?? '')) - 1}\u0000`);
  return inlFmt(t).replace(/\u0000(\d+)\u0000/g, (_m, i) => math[+i]);
};
const inlFmt = (s: string) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/==(.+?)==/g, '<mark data-color="keltainen">$1</mark>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');

const BOX_KINDS = ['muista', 'maaritelma', 'esimerkki', 'huom'];

/** Muistiinpanojen Markdown-osajoukko → HTML: otsikot, sisäkkäiset listat, taulukot, lainaukset, lihavointi. */
export function mdToHtml(md: string): string {
  const out: string[] = [];
  const lines = md.replace(/\r/g, '').split('\n');
  type L = { indent: number; tag: 'ul' | 'ol' };
  const stack: L[] = [];
  const closeTo = (indent: number) => {
    while (stack.length && stack[stack.length - 1].indent > indent) out.push(`</li></${stack.pop()!.tag}>`);
  };
  const closeAll = () => closeTo(-1);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // laatikko: ":::maaritelma" … ":::" (tekoälyn muistiinpanot)
    const box = /^\s*:::\s*([a-zä]+)\s*$/i.exec(line);
    if (box) {
      closeAll();
      const inner: string[] = [];
      for (i++; i < lines.length && !/^\s*:::\s*$/.test(lines[i]); i++) inner.push(lines[i]);
      const kind = BOX_KINDS.includes(box[1].toLowerCase()) ? box[1].toLowerCase() : 'muista';
      out.push(`<div data-type="callout"${kind === 'muista' ? '' : ` data-kind="${kind}"`}>${mdToHtml(inner.join('\n').replace(/^\s*#+\s*/gm, '')) || '<p></p>'}</div>`);
      continue;
    }
    const li = /^(\s*)([-*•]|\d+[.)])\s+(.*)/.exec(line);
    if (li) {
      const indent = li[1].replace(/\t/g, '  ').length;
      const tag = /\d/.test(li[2]) ? 'ol' : 'ul';
      closeTo(indent);
      const top = stack[stack.length - 1];
      if (top && top.indent === indent) out.push('</li>');
      else stack.push({ indent, tag }), out.push(`<${tag}>`);
      out.push(`<li><p>${inl(li[3])}</p>`);
      continue;
    }
    if (!line.trim()) continue;
    closeAll();
    const bm = /^\s*\$\$([^$]+)\$\$\s*$/.exec(line);
    if (bm) { out.push(mathEl(bm[1], true)); continue; }
    const h = /^(#{1,6})\s+(.*)/.exec(line);
    if (h) {
      out.push(`<h${h[1].length <= 2 ? 2 : 3}>${inl(h[2].replace(/\*\*/g, ''))}</h${h[1].length <= 2 ? 2 : 3}>`);
    } else if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++)
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      i--;
      out.push('<table><tbody>' + rows.map((r, k) => '<tr>' + r.map((c) => (k ? `<td><p>${inl(c)}</p></td>` : `<th><p>${inl(c)}</p></th>`)).join('') + '</tr>').join('') + '</tbody></table>');
    } else if (/^>\s?/.test(line)) {
      const q: string[] = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]); i++) q.push(lines[i].replace(/^>\s?/, ''));
      i--;
      out.push(`<blockquote>${q.filter((x) => x.trim()).map((x) => `<p>${inl(x)}</p>`).join('')}</blockquote>`);
    } else out.push(`<p>${inl(line.trim())}</p>`);
  }
  closeAll();
  return out.join('');
}

/** Laskuvihko (Mathbook) tavallisena sivuna historiaan, vientiin ja hakuun. */
const vihkoHtml = (body: string) =>
  (readDoc(body)?.blocks ?? [])
    .map((b) => {
      if (b.type === 'text') return blockText(b.html ?? '').split('\n').filter(Boolean).map((l) => `<p>${inl(l)}</p>`).join('');
      if (b.type === 'math') return mathLine(b) ? mathEl(mathLine(b), true) : '';
      if (b.type === 'graph') return `<p><em>Kuvaaja</em> ${(b.fns ?? []).filter((f) => f.trim()).map((f) => mathEl(f)).join(', ')}</p>`;
      if (b.type === 'table') {
        const rows = (b.rows ?? []).filter((r) => r.some((c) => String(c).trim()));
        return rows.length ? `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</table>` : '';
      }
      return b.type === 'draw' ? '<p><em>Piirros</em></p>' : b.type === 'image' ? '<p><em>Kuva</em></p>' : '';
    })
    .join('');

export const noteHtml = (body: string) =>
  !body.trim() ? '' : isKartta(body) ? karttaHtml(body) : isVihko(body) ? vihkoHtml(body) : isHarjoitus(body) ? harjoitusHtml(body) : isHtml(body) ? body : mdToHtml(body);

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;

/** HTML → Markdown (vientiin ja tekoälylle). Korostus ==näin==, Muista!-laatikko lainauksena. */
export function htmlToMd(html: string): string {
  const inline = (n: Node): string => {
    if (n.nodeType === 3) return (n.textContent ?? '').replace(/\s+/g, ' ');
    if (!(n instanceof Element)) return '';
    const kids = [...n.childNodes].map(inline).join('');
    switch (n.tagName) {
      case 'STRONG': case 'B': return kids.trim() ? `**${kids}**` : kids;
      case 'EM': case 'I': return kids.trim() ? `*${kids}*` : kids;
      case 'MARK': return kids.trim() ? `==${kids}==` : kids;
      case 'S': return kids.trim() ? `~~${kids}~~` : kids;
      case 'SUB': return kids.trim() ? `<sub>${kids}</sub>` : kids;
      case 'SUP': return kids.trim() ? `<sup>${kids}</sup>` : kids;
      case 'A': { const h = n.getAttribute('href') ?? ''; return /^https?:/.test(h) && kids.trim() ? `[${kids}](${h})` : kids; }
      case 'CODE': return '`' + kids + '`';
      case 'BR': return '\n';
      case 'IMG': return '';
      case 'SPAN': return n.getAttribute('data-latex') ? `$${n.getAttribute('data-latex')}$` : kids;
      default: return kids;
    }
  };
  const block = (n: Element, pre = ''): string[] => {
    const out: string[] = [];
    for (const c of n.children) {
      const t = c.tagName;
      if (/^H[1-6]$/.test(t)) out.push('#'.repeat(Math.max(2, Math.min(3, +t[1]))) + ' ' + inline(c).trim(), '');
      else if (t === 'P') { const s = inline(c).trim(); if (s) out.push(pre + s, ''); }
      else if (t === 'UL' || t === 'OL') out.push(...list(c, 0), '');
      else if (t === 'BLOCKQUOTE') out.push(...block(c).filter(Boolean).map((x) => '> ' + x), '');
      else if (t === 'DIV' && c.getAttribute('data-latex') !== null) out.push(`$$${c.getAttribute('data-latex')}$$`, '');
      else if (t === 'DIV' && c.getAttribute('data-type') === 'callout') out.push('> **Muista!**', ...block(c).filter(Boolean).map((x) => '> ' + x), '');
      else if (t === 'DETAILS') {
        const sum = c.querySelector(':scope > summary');
        out.push(`**${inline(sum ?? c).trim()}**`, '');
        const body = c.querySelector(':scope > div') ?? c;
        out.push(...block(body).filter((x, i, a) => x || a[i - 1]));
      } else if (t === 'TABLE') {
        const rows = [...c.querySelectorAll('tr')].map((r) => [...r.children].map((x) => inline(x).trim().replace(/\|/g, '\\|')));
        if (rows.length) {
          out.push('| ' + rows[0].join(' | ') + ' |', '|' + rows[0].map(() => ' --- ').join('|') + '|');
          rows.slice(1).forEach((r) => out.push('| ' + r.join(' | ') + ' |'));
          out.push('');
        }
      } else if (t === 'HR') out.push('---', '');
      else if (t === 'PRE') out.push('```', c.textContent ?? '', '```', '');
      else if (t === 'DIV' || t === 'SECTION') out.push(...block(c, pre));
      else if (t === 'FIGURE') { const cap = c.querySelector('figcaption')?.textContent?.trim(); if (cap) out.push(`*Kuva: ${cap}*`, ''); }
      else if (t === 'IMG' || c.querySelector('img')) continue;
      else { const s = inline(c).trim(); if (s) out.push(s, ''); }
    }
    return out;
  };
  const list = (ul: Element, depth: number): string[] => {
    const out: string[] = [];
    let k = 1;
    for (const li of ul.children) {
      if (li.tagName !== 'LI') continue;
      const task = li.getAttribute('data-type') === 'taskItem';
      const mark = ul.tagName === 'OL' ? `${k++}.` : task ? (li.getAttribute('data-checked') === 'true' ? '- [x]' : '- [ ]') : '-';
      // tehtävän sisältö on omassa laatikossaan
      const box = task ? (li.querySelector(':scope > div') ?? li) : li;
      const text = [...box.childNodes].filter((x) => !(x instanceof Element && (x.tagName === 'UL' || x.tagName === 'OL' || x.tagName === 'LABEL'))).map((x) => (x instanceof Element && x.tagName === 'P' ? inline(x).trim() : inline(x))).filter((x) => x.trim()).join(' ');
      out.push('  '.repeat(depth) + mark + ' ' + text.trim());
      for (const sub of box.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') out.push(...list(sub, depth + 1));
    }
    return out;
  };
  return block(parse(html)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Liitetty muotoiltu teksti (verkkosivu, Word, Google Docs) → Markdown, jotta otsikot, lihavoinnit ja luettelot säilyvät. */
export function pastedMd(html: string): string {
  const b = parse(html);
  b.querySelectorAll('style,script,meta,link,title,noscript').forEach((x) => x.remove());
  b.querySelectorAll('article,main,header,footer,aside,nav').forEach((x) => {
    const d = b.ownerDocument.createElement('div');
    d.append(...x.childNodes);
    x.replaceWith(d);
  });
  // Google Docs: koko teksti on <b style="font-weight:normal">, lihavointi on span-tyylinä
  b.querySelectorAll('b,strong').forEach((x) => {
    if (/font-weight:\s*(normal|400)/.test(x.getAttribute('style') ?? '')) x.replaceWith(...x.childNodes);
  });
  b.querySelectorAll('span[style]').forEach((x) => {
    const st = x.getAttribute('style') ?? '';
    const bold = /font-weight:\s*(bold|[6-9]00)/.test(st);
    const it = /font-style:\s*italic/.test(st);
    if (!bold && !it) return;
    let inner: Element = x;
    if (bold) { const w = b.ownerDocument.createElement('strong'); w.append(...inner.childNodes); inner.append(w); inner = w; }
    if (it) { const w = b.ownerDocument.createElement('em'); w.append(...inner.childNodes); inner.append(w); }
  });
  // Markdown-taulukon rivi on yksi rivi: solun sisäinen rivinvaihto rikkoisi sen ja rivi katoaisi
  b.querySelectorAll('td button, th button, td [role="button"]').forEach((x) => x.remove()); // esim. Studeon tallennusnappi
  b.querySelectorAll('td br, th br').forEach((x) => x.replaceWith(' '));
  b.querySelectorAll('td > * + *, th > * + *').forEach((x) => x.before(' '));
  // irrallinen teksti ja tekstitason osat kappaleiksi, ettei mitään katoa
  const BLOCK = /^(P|H[1-6]|UL|OL|BLOCKQUOTE|DIV|SECTION|TABLE|HR|PRE|FIGURE|DETAILS|IMG)$/;
  const wrap = (el: Element) => {
    let run: Node[] = [];
    const flush = (before: Node | null) => {
      if (run.some((n) => (n.textContent ?? '').trim())) {
        const p = b.ownerDocument.createElement('p');
        el.insertBefore(p, before);
        p.append(...run);
      }
      run = [];
    };
    for (const n of [...el.childNodes]) {
      if (n instanceof Element && BLOCK.test(n.tagName)) {
        flush(n);
        if (n.tagName === 'DIV' || n.tagName === 'SECTION') wrap(n);
      } else run.push(n);
    }
    flush(null);
  };
  wrap(b);
  return htmlToMd(b.innerHTML);
}

/** Muistiinpano Markdownina tekoälylle ja vientiin. Materiaalin teksti palautuu sellaisenaan. */
export const noteMd = (body: string) => (isVihko(body) || isHarjoitus(body) || isKartta(body) ? htmlToMd(noteHtml(body)) : isHtml(body) ? htmlToMd(body) : body);

const textCache = new Map<string, string>();
/** Pelkkä teksti hakua varten. */
export function noteText(body: string): string {
  if (!isHtml(body) && !isVihko(body) && !isHarjoitus(body) && !isKartta(body)) return body;
  let t = textCache.get(body);
  if (t === undefined) {
    const el = parse(noteHtml(body).replace(/<\/(p|h\d|li|td|th|summary)>|<(ul|ol)\b/g, ' $&'));
    t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (textCache.size > 500) textCache.clear();
    textCache.set(body, t);
  }
  return t;
}

/* ---------- turvallinen näyttö ---------- */
// Sivun HTML voi tulla varmuuskopiosta tai Drivesta, joten näytettäessä vain tunnetut tagit ja attribuutit jäävät.

const ALLOW: Record<string, string[]> = {
  H1: [], H2: [], H3: [], H4: [], P: [], BR: [], HR: [], UL: ['data-type'], OL: ['start'], LI: ['data-type', 'data-checked'], STRONG: [], B: [], EM: [], I: [], U: [], S: [], SUB: [], SUP: [],
  FIGURE: ['data-type', 'data-size'], FIGCAPTION: [],
  CODE: [], PRE: [], BLOCKQUOTE: [], MARK: ['data-color'], TABLE: [], THEAD: [], TBODY: [], TR: [], TH: ['colspan', 'rowspan'], TD: ['colspan', 'rowspan'],
  DETAILS: ['open'], SUMMARY: [], DIV: ['data-type', 'data-latex', 'data-page', 'data-layout', 'data-kind', 'data-ink'], A: ['data-page', 'href'], IMG: ['data-file', 'src', 'alt', 'width'], SPAN: ['data-latex', 'data-type', 'data-tc', 'data-u'],
};
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'svg', 'math', 'NOSCRIPT', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT']);

export function cleanHtml(html: string): string {
  const src = parse(html);
  const doc = document.implementation.createHTMLDocument('');
  const copy = (from: Node, to: Node) => {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) to.appendChild(doc.createTextNode(n.textContent ?? ''));
      else if (n instanceof Element) {
        if (DROP.has(n.tagName)) continue;
        const ok = ALLOW[n.tagName];
        // linkki toiseen omaan sivuun tai verkkosivulle (vain http/https, aukeaa uuteen välilehteen)
        const page = n.tagName === 'A' && /^[\w-]+$/.test(n.getAttribute('data-page') ?? '') && n.getAttribute('href') === `#/sivu/${n.getAttribute('data-page')}`;
        const web = n.tagName === 'A' && !page && /^https?:\/\/[^\s"'<>]+$/i.test(n.getAttribute('href') ?? '');
        if (web) {
          const a = doc.createElement('a');
          a.href = n.getAttribute('href')!;
          a.target = '_blank';
          a.rel = 'noopener noreferrer nofollow';
          to.appendChild(a);
          copy(n, a);
          continue;
        }
        if (!ok || (n.tagName === 'A' && !page)) { copy(n, to); continue; }
        const el = doc.createElement(n.tagName.toLowerCase());
        for (const a of ok) {
          const v = n.getAttribute(a);
          if (v === null) continue;
          if (a === 'src' && !/^data:image\/(png|jpeg|webp|gif);/.test(v)) continue;
          el.setAttribute(a, v);
        }
        if (n.tagName === 'A') el.className = 'pagelink';
        to.appendChild(el);
        copy(n, el);
      }
    }
  };
  const root = doc.createElement('div');
  copy(src, root);
  return root.innerHTML;
}
