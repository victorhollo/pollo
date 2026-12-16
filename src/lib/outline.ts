// Ajatuskartan jäsennys muistiinpanon otsikoista ilman tekoälyä: otsikot haaroiksi, ylimmän tason luettelot lehdiksi.
import type { Outline } from '../components/mindmap';

const MAX_KIDS = 8;
const short = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 60 ? t.slice(0, 57).replace(/\s+\S*$/, '') + '…' : t;
};

export function outlineFromHtml(title: string, html: string): Outline {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const root: Outline = { title: short(title) || 'Kartta', children: [] };
  // pino: [taso, solmu]; juuri on taso 0
  const stack: [number, Outline][] = [[0, root]];
  const push = (parent: Outline, o: Outline) => {
    parent.children ??= [];
    if (parent.children.length < MAX_KIDS && o.title) parent.children.push(o);
  };
  for (const el of body.children) {
    const h = /^H([1-6])$/.exec(el.tagName);
    if (h) {
      const lvl = Number(h[1]);
      while (stack.length > 1 && stack[stack.length - 1][0] >= lvl) stack.pop();
      const o: Outline = { title: short(el.textContent ?? ''), children: [] };
      push(stack[stack.length - 1][1], o);
      stack.push([lvl, o]);
    } else if (el.tagName === 'UL' || el.tagName === 'OL') {
      const parent = stack[stack.length - 1][1];
      for (const li of el.children) {
        const first = li.querySelector(':scope > p') ?? li;
        const own = [...first.childNodes].filter((n) => !(n instanceof Element && /^(UL|OL)$/.test(n.tagName))).map((n) => n.textContent).join('');
        push(parent, { title: short(own) });
      }
    }
  }
  const prune = (o: Outline): Outline => (o.children?.length ? { title: o.title, children: o.children.map(prune) } : { title: o.title });
  return prune(root);
}

/** Onko jäsennyksessä tarpeeksi karttaa varten (vähintään kaksi haaraa). */
export const outlineOk = (o: Outline) => (o.children?.length ?? 0) >= 2;
