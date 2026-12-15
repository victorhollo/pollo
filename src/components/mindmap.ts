// Ajatuskartan solmut Excalidraw-piirroksessa: solmu on pyöristetty laatikko, jonka sisällä on teksti, ja haara on
// nuoli vanhemmasta lapseen. Asettelu: keskussolmun haarat jaetaan oikealle ja vasemmalle, alahaarat pinoon.
// Käytetään vain karttanäkymästä ja kartan teosta (ladataan Excalidrawin mukana).
import { convertToExcalidrawElements, newElementWith } from '@excalidraw/excalidraw';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import { karttaTree, type KEl, type KNode } from '../lib/kartta';

type El = ExcalidrawElement;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const NAVY = '#003249';
/** Haarojen värit (Arkki-paletti + muutama sävy) ja niiden vaaleat täytöt. */
export const BRANCH = [
  ['#e8641c', '#ffe6d6'],
  ['#3f7a7a', '#dcecea'],
  ['#ad343e', '#f6dfe1'],
  ['#3d6fa8', '#dfe8f5'],
  ['#7a5bb0', '#ece5f7'],
  ['#a8800f', '#f5edd2'],
] as const;
const SIZE = [
  { w: 210, h: 64, font: 24 },
  { w: 172, h: 50, font: 20 },
  { w: 152, h: 42, font: 16 },
];
const GAPX = 72;
const GAPY = 14;

export const size = (level: number) => SIZE[Math.min(level, 2)];
export const isNode = (e: El | undefined) => !!e && !e.isDeleted && (e.type === 'rectangle' || e.type === 'ellipse' || e.type === 'diamond' || e.type === 'image');
export const uid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);

export interface Tree { parent: Map<string, string>; kids: Map<string, string[]>; level: Map<string, number>; root: Map<string, string>; side: Map<string, 1 | -1> }

/** Puun rakenne nuolista (sama kuin haussa ja viennissä). */
export function treeOf(els: readonly El[]): Tree {
  const t: Tree = { parent: new Map(), kids: new Map(), level: new Map(), root: new Map(), side: new Map() };
  const byId = new Map(els.map((e) => [e.id, e]));
  const walk = (n: KNode, lvl: number, root: string, side: 1 | -1) => {
    t.level.set(n.id, lvl);
    t.root.set(n.id, root);
    t.side.set(n.id, side);
    t.kids.set(n.id, n.children.map((c) => c.id));
    const me = byId.get(n.id)!;
    for (const c of n.children) {
      t.parent.set(c.id, n.id);
      const ce = byId.get(c.id)!;
      const s = lvl === 0 ? (ce.x + ce.width / 2 < me.x + me.width / 2 ? -1 : 1) : side;
      walk(c, lvl + 1, root, s);
    }
  };
  for (const r of karttaTree({ kartta: 1, elements: els as unknown as KEl[], files: {} })) walk(r, 0, r.id, 1);
  // solmut ilman tekstiä (juuri tehty, kirjoitus kesken) liitetään nuolista
  for (const a of els) {
    if (a.isDeleted || a.type !== 'arrow') continue;
    const s = (a as Any).startBinding?.elementId, e = (a as Any).endBinding?.elementId;
    if (!s || !e || t.parent.has(e) || !isNode(byId.get(s)) || !isNode(byId.get(e)) || t.level.has(e)) continue;
    t.parent.set(e, s);
    t.kids.set(s, [...(t.kids.get(s) ?? []), e]);
    const lvl = (t.level.get(s) ?? 0) + 1;
    t.level.set(e, lvl);
    t.root.set(e, t.root.get(s) ?? s);
    const pe = byId.get(s)!, ce = byId.get(e)!;
    t.side.set(e, lvl === 1 ? (ce.x + ce.width / 2 < pe.x + pe.width / 2 ? -1 : 1) : t.side.get(s) ?? 1);
  }
  return t;
}

/** Haaran väri: ensimmäisen tason haara antaa värin koko alahaaralleen. */
export function branchIndex(t: Tree, id: string, els: readonly El[]): number {
  let n = id;
  while (t.parent.has(n) && t.parent.get(n) !== t.root.get(n)) n = t.parent.get(n)!;
  if (!t.parent.has(n)) return -1;
  const root = t.parent.get(n)!;
  const sibs = t.kids.get(root) ?? [];
  const byId = new Map(els.map((e) => [e.id, e]));
  const own = byId.get(n)?.customData?.mmc;
  return typeof own === 'number' ? own : Math.max(0, sibs.indexOf(n)) % BRANCH.length;
}

export function styleFor(level: number, branch: number) {
  if (level === 0 || branch < 0) return { strokeColor: NAVY, backgroundColor: NAVY, text: '#ffffff', strokeWidth: 2 };
  const [c, tint] = BRANCH[branch % BRANCH.length];
  return level === 1 ? { strokeColor: c, backgroundColor: tint, text: NAVY, strokeWidth: 2 } : { strokeColor: c, backgroundColor: '#ffffff', text: NAVY, strokeWidth: 1 };
}

/** Uusi solmu (laatikko, teksti valinnaisesti). Palauttaa Excalidraw-elementit. */
export function makeNode(x: number, y: number, level: number, branch: number, text = '', extra: Record<string, unknown> = {}): El[] {
  const s = size(level);
  const st = styleFor(level, branch);
  const id = uid();
  return convertToExcalidrawElements(
    [
      {
        type: 'rectangle',
        id,
        x,
        y,
        width: s.w,
        height: s.h,
        strokeColor: st.strokeColor,
        backgroundColor: st.backgroundColor,
        fillStyle: 'solid',
        strokeWidth: st.strokeWidth,
        roughness: 0,
        roundness: { type: 3 },
        customData: { mm: 1, lx: Math.round(x), ly: Math.round(y), ...(branch >= 0 && level === 1 ? { mmc: branch } : {}), ...extra },
        ...(text ? { label: { text, fontSize: s.font, fontFamily: 6, strokeColor: st.text } } : {}),
      } as Any,
    ],
    { regenerateIds: false },
  );
}

/** Kuvasolmu (esim. kaava). */
export function makeImage(fileId: string, w: number, h: number, customData: Record<string, unknown>): El {
  const [e] = convertToExcalidrawElements([{ type: 'image', id: uid(), fileId, x: 0, y: 0, width: w, height: h, customData } as Any], { regenerateIds: false });
  return newElementWith(e as Any, { status: 'saved' } as Any) as El;
}

/** Kaaren pisteet vanhemman reunasta lapsen reunaan (pehmeä S-käyrä). */
function arrowGeom(p: El, c: El, side: 1 | -1) {
  const sx = side > 0 ? p.x + p.width : p.x;
  const sy = p.y + p.height / 2;
  const ex = side > 0 ? c.x : c.x + c.width;
  const ey = c.y + c.height / 2;
  const dx = ex - sx, dy = ey - sy;
  // S-käyrä tiheinä pisteinä (Bézier): harvoilla pisteillä Excalidrawin pyöristys heittää kaaren alussa väärään suuntaan
  const points = Math.abs(dy) < 2 ? [[0, 0], [dx, dy]] : Array.from({ length: 13 }, (_, i) => {
    const t = i / 12; // ohjauspisteet (dx/2, 0) ja (dx/2, dy)
    return [1.5 * (1 - t) * t * dx + t ** 3 * dx, 3 * (1 - t) * t * t * dy + t ** 3 * dy];
  });
  return { x: sx, y: sy, width: Math.abs(dx), height: Math.abs(dy), points };
}

export function makeArrow(p: El, c: El, side: 1 | -1, color: string, level: number): El {
  const g = arrowGeom(p, c, side);
  const [a] = convertToExcalidrawElements(
    [{ type: 'arrow', id: uid(), x: g.x, y: g.y, points: g.points, strokeColor: color, strokeWidth: level <= 1 ? 2 : 1.5, roughness: 0, roundness: { type: 2 }, endArrowhead: null, startArrowhead: null, customData: { mm: 1 } } as Any],
    { regenerateIds: false },
  );
  return newElementWith(a as Any, {
    startBinding: { elementId: p.id, focus: 0, gap: 1 },
    endBinding: { elementId: c.id, focus: 0, gap: 1 },
  } as Any) as El;
}

const addBound = (e: El, id: string, type: 'arrow' | 'text') =>
  newElementWith(e, { boundElements: [...(e.boundElements ?? []).filter((b) => b.id !== id), { id, type }] } as Any);

/** Lisää lapsen (tai sisaren) solmulle. Palauttaa uuden piirroksen ja uuden solmun tunnisteen.
 *  make: oma solmu (esim. kaavakuva) laatikon sijaan; se sijoitetaan kuten laatikko. */
export function addChild(els: readonly El[], parentId: string, after?: string, make?: (level: number) => El): { els: El[]; id: string } {
  const t = treeOf(els);
  const byId = new Map(els.map((e) => [e.id, e]));
  const p = byId.get(parentId)!;
  const level = (t.level.get(parentId) ?? 0) + 1;
  const sibs = (t.kids.get(parentId) ?? []).map((id) => byId.get(id)!).filter(Boolean);
  // uusi ensimmäisen tason haara saa seuraavan vapaan värin
  let branch = level === 1 ? 0 : branchIndex(t, parentId, els);
  if (level === 1) {
    const used = sibs.map((s) => branchIndex(t, s.id, els));
    branch = [0, 1, 2, 3, 4, 5].find((i) => !used.includes(i)) ?? sibs.length % BRANCH.length;
  }
  // puoli: ensimmäisellä tasolla sille puolelle, jolla on vähemmän haaroja
  let side: 1 | -1 = t.side.get(parentId) ?? 1;
  if (level === 1) {
    const ref = after ? byId.get(after) : undefined;
    if (ref) side = t.side.get(ref.id) ?? 1;
    else {
      const r = sibs.filter((s) => t.side.get(s.id) === 1).length;
      side = sibs.length >= 3 && r > sibs.length - r ? -1 : 1;
    }
  }
  const custom = make?.(level);
  const s = custom ? { w: custom.width, h: custom.height } : size(level);
  const same = sibs.filter((x) => level > 1 || t.side.get(x.id) === side);
  const ref = (after && byId.get(after)) || same.sort((a, b) => a.y - b.y)[same.length - 1];
  const x = ref ? (side > 0 ? ref.x : ref.x + ref.width - s.w) : side > 0 ? p.x + p.width + GAPX : p.x - GAPX - s.w;
  const y = ref ? ref.y + ref.height + GAPY : p.y + p.height / 2 - s.h / 2;
  const node = custom ? (newElementWith(custom, { x, y, customData: { ...(custom.customData ?? {}), mm: 1, lx: Math.round(x), ly: Math.round(y) } } as Any) as El) : makeNode(x, y, level, branch)[0];
  const arrow = makeArrow(p, node, side, styleFor(level, branch).strokeColor, level);
  const out = els.map((e) => (e.id === parentId ? addBound(e, arrow.id, 'arrow') : e));
  out.push(addBound(node, arrow.id, 'arrow'), arrow);
  return { els: auto(out, t.root.get(parentId) ?? parentId), id: node.id };
}

/** Siirrä solmu ja sen teksti. */
const moveTo = (byId: Map<string, El>, id: string, x: number, y: number, mark = true) => {
  const e = byId.get(id)!;
  const dx = x - e.x, dy = y - e.y;
  const cd = mark ? { ...(e.customData ?? {}), lx: Math.round(x), ly: Math.round(y) } : e.customData;
  if (dx || dy || mark) byId.set(id, newElementWith(e, { x, y, customData: cd } as Any));
  for (const b of e.boundElements ?? []) {
    const t = byId.get(b.id);
    if (b.type === 'text' && t && (dx || dy)) byId.set(t.id, newElementWith(t, { x: t.x + dx, y: t.y + dy }));
  }
};

/** Onko puu yhä sellaisenaan kuin asettelu sen jätti (käyttäjä ei ole siirrellyt solmuja käsin)? */
function untouched(els: readonly El[], t: Tree, root: string) {
  const byId = new Map(els.map((e) => [e.id, e]));
  return [...t.root.entries()]
    .filter(([, r]) => r === root)
    .every(([id]) => {
      const e = byId.get(id), cd = e?.customData;
      return !!e && cd?.lx !== undefined && Math.abs(e.x - (cd.lx as number)) < 1 && Math.abs(e.y - (cd.ly as number)) < 1;
    });
}

/** Järjestää puun, jos sitä ei ole siirrelty käsin (muuten null). */
export function layoutIfUntouched(els: readonly El[], root: string): El[] | null {
  const t = treeOf(els);
  return untouched(els, t, root) ? layout(els, [root]) : null;
}

/** Uuden solmun jälkeen: jos puuta ei ole siirrelty käsin, järjestetään se kokonaan. */
function auto(els: El[], root: string) {
  return layoutIfUntouched(els, root) ?? els;
}

/** Järjestää puut: haarat tasaisesti molemmin puolin keskussolmua, nuolet uusiksi. */
export function layout(els: readonly El[], only?: string[]): El[] {
  const t = treeOf(els);
  const byId = new Map(els.map((e) => [e.id, e]));
  const roots = [...new Set(t.root.values())].filter((r) => (t.kids.get(r) ?? []).length && (!only || only.includes(r)));
  const sideOf = new Map<string, 1 | -1>();
  for (const root of roots) {
    const hOf = new Map<string, number>();
    const sub = (id: string): number => {
      const e = byId.get(id)!;
      const k = t.kids.get(id) ?? [];
      const ch = k.reduce((n, c) => n + sub(c), 0) + GAPY * Math.max(0, k.length - 1);
      const h = Math.max(e.height, ch);
      hOf.set(id, h);
      return h;
    };
    const first = t.kids.get(root) ?? [];
    first.forEach(sub);
    // jako puoliin: pysytään nykyisellä puolella, jos jako on kohtuullinen, muuten tasataan korkeuksien mukaan
    const total = first.reduce((n, c) => n + hOf.get(c)!, 0);
    let right = first.filter((c) => t.side.get(c) !== -1);
    let left = first.filter((c) => t.side.get(c) === -1);
    const hs = (xs: string[]) => xs.reduce((n, c) => n + hOf.get(c)!, 0);
    if (first.length >= 4 && (hs(left) < total * 0.25 || hs(right) < total * 0.25)) {
      right = [];
      left = [];
      let acc = 0;
      for (const c of first) (acc < total / 2 ? right : left).push(c), (acc += hOf.get(c)!);
    }
    const r = byId.get(root)!;
    const cy = r.y + r.height / 2;
    const place = (id: string, side: 1 | -1, edge: number, top: number) => {
      const e = byId.get(id)!;
      const h = hOf.get(id)!;
      const x = side > 0 ? edge : edge - e.width;
      moveTo(byId, id, x, top + (h - e.height) / 2);
      sideOf.set(id, side);
      const k = t.kids.get(id) ?? [];
      const ch = k.reduce((n, c) => n + hOf.get(c)!, 0) + GAPY * Math.max(0, k.length - 1);
      let y = top + (h - ch) / 2;
      const ne = side > 0 ? x + e.width + GAPX * 0.8 : x - GAPX * 0.8;
      for (const c of k) place(c, side, ne, y), (y += hOf.get(c)! + GAPY);
    };
    const column = (xs: string[], side: 1 | -1) => {
      const h = hs(xs) + GAPY * 2 * Math.max(0, xs.length - 1);
      let y = cy - h / 2;
      const edge = side > 0 ? r.x + r.width + GAPX : r.x - GAPX;
      for (const c of xs) place(c, side, edge, y), (y += hOf.get(c)! + GAPY * 2);
    };
    moveTo(byId, root, r.x, r.y);
    column(right, 1);
    column(left, -1);
  }
  return fixArrows([...byId.values()], sideOf);
}

/** Nuolet kulkemaan solmujen reunoilta (asettelun tai siirron jälkeen). */
function fixArrows(els: El[], sideOf: Map<string, 1 | -1>): El[] {
  const byId = new Map(els.map((e) => [e.id, e]));
  return els.map((a) => {
    if (a.isDeleted || a.type !== 'arrow' || !a.customData?.mm) return a;
    const p = byId.get((a as Any).startBinding?.elementId), c = byId.get((a as Any).endBinding?.elementId);
    if (!isNode(p) || !isNode(c) || !sideOf.has(c!.id)) return a;
    return newElementWith(a, arrowGeom(p!, c!, sideOf.get(c!.id)!) as Any);
  });
}

/** Värittää kaikki solmut haaroittain (keskus tummansininen). */
export function recolor(els: readonly El[]): El[] {
  const t = treeOf(els);
  const byId = new Map(els.map((e) => [e.id, e]));
  for (const [id, lvl] of t.level) {
    const e = byId.get(id)!;
    if (e.type === 'image') continue;
    const st = styleFor(lvl, branchIndex(t, id, els));
    byId.set(id, newElementWith(e, { strokeColor: st.strokeColor, backgroundColor: st.backgroundColor, fillStyle: 'solid', strokeWidth: st.strokeWidth }));
    for (const b of e.boundElements ?? []) {
      const x = byId.get(b.id);
      if (b.type === 'text' && x) byId.set(x.id, newElementWith(x, { strokeColor: st.text }));
      if (b.type === 'arrow' && x && (x as Any).endBinding?.elementId === id) byId.set(x.id, newElementWith(x, { strokeColor: st.strokeColor, strokeWidth: lvl <= 1 ? 2 : 1.5 }));
    }
  }
  return [...byId.values()];
}

/** Poistettavat: valitut solmut, niiden tekstit ja niihin liittyvät karttanuolet (lapset jäävät). */
export function removalIds(els: readonly El[], ids: string[]): Set<string> {
  const out = new Set(ids);
  for (const e of els) {
    if (e.isDeleted) continue;
    if (e.type === 'text' && e.containerId && out.has(e.containerId)) out.add(e.id);
    if (e.type === 'arrow' && (out.has((e as Any).startBinding?.elementId) || out.has((e as Any).endBinding?.elementId))) out.add(e.id);
  }
  return out;
}

export interface Outline { title: string; children?: Outline[] }

/** Kokonainen kartta jäsennyksestä (tekoälyn tekemä kartta). */
export function fromOutline(o: Outline): El[] {
  let els: El[] = [...makeNode(0, 0, 0, -1, o.title.slice(0, 120))];
  const rootId = els[0].id;
  const add = (parent: string, kids: Outline[], level: number, branch: number, sideBase = 0) => {
    kids.forEach((k, i) => {
      const b = level === 1 ? i % BRANCH.length : branch;
      const side: 1 | -1 = level === 1 ? (kids.length >= 4 && i >= Math.ceil(kids.length / 2) ? -1 : 1) : (sideBase as 1 | -1);
      const byId = new Map(els.map((e) => [e.id, e]));
      const p = byId.get(parent)!;
      const nodeEls = makeNode(p.x + (side > 0 ? p.width + GAPX : -GAPX - size(level).w), p.y, level, b, String(k.title ?? '').slice(0, 160));
      const arrow = makeArrow(p, nodeEls[0], side, styleFor(level, b).strokeColor, level);
      els = els.map((e) => (e.id === parent ? addBound(e, arrow.id, 'arrow') : e));
      els.push(addBound(nodeEls[0], arrow.id, 'arrow'), ...nodeEls.slice(1), arrow);
      if (k.children?.length) add(nodeEls[0].id, k.children, level + 1, b, side);
    });
  };
  add(rootId, o.children ?? [], 1, 0);
  return layout(els);
}
