// Ajatuskartta: sivun runko on Excalidraw-piirros JSONina {"kartta":1,elements,files}. Kuvat eivät ole rungossa,
// vaan Pöllön kuvavarastossa (files.ts): files kertoo, mikä Pöllön kuva (pf) vastaa piirroksen kuvaa.
// Haku, vienti ja tekoäly saavat kartan jäsennettynä luettelona (keskus → haarat → alahaarat).

export interface KFile { pf: string; mime: string }
export interface KEl {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  isDeleted?: boolean;
  text?: string;
  originalText?: string;
  containerId?: string | null;
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
  boundElements?: { id: string; type: string }[] | null;
  fileId?: string | null;
  customData?: Record<string, unknown>;
  [k: string]: unknown;
}
export interface KarttaDoc { kartta: 1; elements: KEl[]; files: Record<string, KFile>; bg?: string }
export interface KNode { id: string; text: string; children: KNode[] }

export const isKartta = (body: string) => /^\{\s*"kartta"\s*:/.test(body);
export const emptyKartta = (): KarttaDoc => ({ kartta: 1, elements: [], files: {} });

export function readKartta(body: string): KarttaDoc {
  if (!isKartta(body)) return emptyKartta();
  try {
    const d = JSON.parse(body);
    return {
      kartta: 1,
      elements: Array.isArray(d.elements) ? d.elements.filter((e: KEl) => e && typeof e.id === 'string' && typeof e.type === 'string') : [],
      files: d.files && typeof d.files === 'object' ? d.files : {},
      ...(typeof d.bg === 'string' ? { bg: d.bg } : {}),
    };
  } catch {
    return emptyKartta();
  }
}

export const writeKartta = (d: KarttaDoc) => JSON.stringify(d);

const SHAPES = new Set(['rectangle', 'ellipse', 'diamond']);
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Kartan solmut puuna. Nuoli yhdistää vanhemman (alku) lapseen (loppu); juuret ja lapset ylhäältä alas. */
export function karttaTree(d: KarttaDoc): KNode[] {
  const live = d.elements.filter((e) => !e.isDeleted);
  const label = new Map<string, string>();
  for (const e of live) if (e.type === 'text' && e.containerId) label.set(e.containerId, clean(String(e.originalText ?? e.text ?? '')));
  const nodes = new Map<string, { e: KEl; text: string }>();
  for (const e of live) {
    const latex = typeof e.customData?.latex === 'string' ? `$${e.customData.latex}$` : '';
    const text = SHAPES.has(e.type) ? label.get(e.id) ?? '' : e.type === 'text' && !e.containerId ? clean(String(e.originalText ?? e.text ?? '')) : e.type === 'image' ? latex : '';
    if (text) nodes.set(e.id, { e, text });
  }
  const kids = new Map<string, string[]>();
  const parent = new Map<string, string>();
  for (const a of live) {
    if (a.type !== 'arrow' && a.type !== 'line') continue;
    const s = a.startBinding?.elementId, t = a.endBinding?.elementId;
    if (!s || !t || s === t || !nodes.has(s) || !nodes.has(t) || parent.has(t)) continue;
    parent.set(t, s);
    kids.set(s, [...(kids.get(s) ?? []), t]);
  }
  const byPos = (a: string, b: string) => {
    const A = nodes.get(a)!.e, B = nodes.get(b)!.e;
    return A.y - B.y || A.x - B.x;
  };
  const seen = new Set<string>();
  const build = (id: string): KNode => {
    seen.add(id);
    const ch = [...(kids.get(id) ?? [])].sort(byPos);
    return { id, text: nodes.get(id)!.text, children: ch.filter((c) => !seen.has(c)).map(build) };
  };
  // juuret: ensin isoimmat puut (keskussolmu), sitten irralliset ylhäältä alas
  const size = (id: string, s = new Set<string>()): number => (s.add(id), 1 + (kids.get(id) ?? []).filter((c) => !s.has(c)).reduce((n, c) => n + size(c, s), 0));
  const roots = [...nodes.keys()].filter((id) => !parent.has(id)).sort((a, b) => size(b) - size(a) || byPos(a, b));
  const out = roots.map(build);
  // kehä ilman juurta (A → B → A): otetaan mukaan, ettei mitään jää pois
  for (const id of [...nodes.keys()].sort(byPos)) if (!seen.has(id)) out.push(build(id));
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ul = (ns: KNode[]): string => (ns.length ? `<ul>${ns.map((n) => `<li>${esc(n.text)}${ul(n.children)}</li>`).join('')}</ul>` : '');

/** Kartta luettelona: keskussolmu otsikoksi, haarat sen alle. Irralliset tekstit lopuksi. */
export function karttaHtml(body: string): string {
  const tree = karttaTree(readKartta(body));
  const big = tree.filter((n) => n.children.length);
  const loose = tree.filter((n) => !n.children.length);
  return big.map((n) => `<h2>${esc(n.text)}</h2>${ul(n.children)}`).join('') + ul(loose);
}

/** Kartan nimi: keskussolmun teksti. */
export const karttaTitle = (body: string) => karttaTree(readKartta(body))[0]?.text ?? '';
