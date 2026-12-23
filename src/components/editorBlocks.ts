// Editorin lisäpalat: sarakkeet, linkki toiseen sivuun (@), upotettu sivu, kappaleen siirtokahva ja valmiit pohjat.
import { Extension, mergeAttributes, Node } from '@tiptap/core';
import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { getData, onData } from '../lib/db';
import { loadKatex, withMath } from '../lib/math';
import { cleanHtml, noteHtml } from '../lib/note';
import { pageTitle, TYPE_LABEL } from '../lib/title';
import { ikoniSvg } from '../lib/ikonit';
import { ICON } from './ui';

/* ---------- sarakkeet ---------- */

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,3}',
  defining: true,
  isolating: true,
  addAttributes: () => ({
    layout: { default: null, parseHTML: (el) => el.getAttribute('data-layout'), renderHTML: (a) => (a.layout ? { 'data-layout': a.layout } : {}) },
  }),
  parseHTML: () => [{ tag: 'div[data-type="columns"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'columns' }), 0],
});

export const Column = Node.create({
  name: 'column',
  content: 'block+',
  defining: true,
  isolating: true,
  parseHTML: () => [{ tag: 'div[data-type="column"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'column' }), 0],
});

export const twoColumns = () => [
  { type: 'columns', content: [0, 1].map(() => ({ type: 'column', content: [{ type: 'paragraph' }] })) },
  { type: 'paragraph' },
];

/* ---------- linkki ja upotus ---------- */

const pageOf = (id: string) => getData()?.pages.find((p) => p.id === id);
const live = (id: string) => {
  const p = pageOf(id);
  return p && !p.deleted ? p : undefined;
};

export const PageLink = Node.create({
  name: 'pageLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    page: { default: null, parseHTML: (el) => el.getAttribute('data-page'), renderHTML: (a) => ({ 'data-page': a.page, href: `#/sivu/${a.page}` }) },
    title: { default: '', parseHTML: (el) => el.textContent ?? '', renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: 'a[data-page]', priority: 100 }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const p = live(node.attrs.page);
    return ['a', mergeAttributes(HTMLAttributes, { class: 'pagelink' }), p ? pageTitle(p) : node.attrs.title || 'Sivu'];
  },
  renderText: ({ node }) => {
    const p = live(node.attrs.page);
    return p ? pageTitle(p) : node.attrs.title;
  },
  addNodeView: () => ({ node }) => {
    const a = document.createElement('a');
    a.className = 'pagelink';
    a.href = `#/sivu/${node.attrs.page}`;
    a.contentEditable = 'false';
    const paint = () => {
      const p = live(node.attrs.page);
      a.textContent = p ? pageTitle(p) : node.attrs.title || 'Sivu';
      a.classList.toggle('gone', !p);
      a.title = p ? `Avaa sivu: ${pageTitle(p)}` : 'Sivu on poistettu tai roskakorissa.';
    };
    paint();
    a.addEventListener('click', (e) => (e.preventDefault(), (location.hash = `#/sivu/${node.attrs.page}`)));
    const off = onData(paint);
    return { dom: a, destroy: off, ignoreMutation: () => true };
  },
});

const svgCache = new Map<string, Promise<string | null>>();

/** Toinen sivu näkyvissä muistiinpanon sisällä (ajatuskartta kuvana, vihko ja muut luettavina). */
export const PageEmbed = Node.create({
  name: 'pageEmbed',
  group: 'block',
  atom: true,
  draggable: false,
  addAttributes: () => ({
    page: { default: null, parseHTML: (el) => el.getAttribute('data-page'), renderHTML: (a) => ({ 'data-page': a.page }) },
    title: { default: '', parseHTML: (el) => el.textContent?.replace(/^[^:]*:\s*/, '') ?? '', renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: 'div[data-type="sivu"]', priority: 100 }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const p = live(node.attrs.page);
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'sivu' }), ['p', {}, `${TYPE_LABEL[p?.type ?? ''] ?? 'Sivu'}: ${p ? pageTitle(p) : node.attrs.title}`]];
  },
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('div');
    dom.className = 'ed-embed';
    dom.contentEditable = 'false';
    const head = document.createElement('a');
    head.className = 'ed-embed-head';
    head.href = `#/sivu/${node.attrs.page}`;
    const body = document.createElement('div');
    body.className = 'ed-embed-body ed-doc read';
    head.addEventListener('click', (e) => (e.preventDefault(), (location.hash = `#/sivu/${node.attrs.page}`)));
    dom.append(head, body);
    let shown: string | null = null;
    const paint = () => {
      const p = live(node.attrs.page);
      head.innerHTML = '';
      const ic = document.createElement('span');
      ic.className = 'ic';
      ic.innerHTML = ikoniSvg(p ? ICON[p.type] : 'sivu');
      const t = document.createElement('b');
      t.textContent = p ? pageTitle(p) : node.attrs.title || 'Sivu';
      const k = document.createElement('span');
      k.className = 'small muted';
      k.textContent = p ? `${TYPE_LABEL[p.type]} · avaa` : 'poistettu';
      if (p) k.insertAdjacentHTML('beforeend', ikoniSvg('seuraava', 14));
      head.append(ic, t, k);
      if (!p) {
        body.innerHTML = '<p class="muted small">Sivu on poistettu tai roskakorissa.</p>';
        shown = null;
        return;
      }
      if (shown === p.body) return;
      shown = p.body;
      if (p.type === 'ajatuskartta') {
        body.innerHTML = '<p class="muted small">Ladataan karttaa…</p>';
        const key = p.body;
        if (!svgCache.has(key)) svgCache.set(key, import('./karttaKuva').then((k) => k.karttaSvg(key)).catch(() => null));
        void svgCache.get(key)!.then((svg) => {
          if (shown !== key) return;
          body.classList.add('map');
          body.innerHTML = svg ?? '<p class="muted small">Karttaa ei voitu näyttää.</p>';
        });
        return;
      }
      const html = cleanHtml(noteHtml(p.body)) || '<p class="muted small">Sivu on vielä tyhjä.</p>';
      body.innerHTML = html;
      if (/data-latex="/.test(html)) void loadKatex().then(() => shown === p.body && (body.innerHTML = withMath(html)));
    };
    paint();
    const off = onData(paint);
    return { dom, destroy: off, ignoreMutation: () => true, stopEvent: (e) => e.target instanceof Element && !!e.target.closest('.ed-embed-head') };
  },
});

/* ---------- kappaleen siirto ---------- */

const CONTAINER = new Set(['bulletList', 'orderedList', 'columns', 'column']);

/** Siirrettävä palanen kohdassa: kappale, otsikko, laatikko, taulukko … listassa yksittäinen kohta, sarakkeessa sen kappale. */
export function unitAt(doc: PMNode, pos: number, atom = false): { from: number; node: PMNode } | null {
  const $p = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));
  const chain: { from: number; node: PMNode }[] = [];
  for (let d = 1; d <= $p.depth; d++) chain.push({ from: $p.before(d), node: $p.node(d) });
  if (atom || $p.depth === 0) {
    const n = doc.nodeAt($p.pos);
    if (n && !n.isInline) chain.push({ from: $p.pos, node: n });
  }
  let i = 0;
  while (i < chain.length - 1 && CONTAINER.has(chain[i].node.type.name)) i++;
  return chain[i] ?? null;
}

export const unitOfSelection = (s: EditorState) => unitAt(s.doc, s.selection.from, s.selection instanceof NodeSelection);

/** Siirtää palasen sisaruksensa yli ylös tai alas. Kursori kulkee mukana. */
export function moveBlock(view: EditorView, dir: -1 | 1, from?: number): boolean {
  const { state } = view;
  const u = from === undefined ? unitOfSelection(state) : unitAt(state.doc, from, true);
  if (!u) return false;
  const $f = state.doc.resolve(u.from);
  const i = $f.index();
  if (dir < 0 ? i === 0 : i >= $f.parent.childCount - 1) return false;
  const other = $f.parent.child(i + dir);
  const to = dir < 0 ? u.from - other.nodeSize : u.from + other.nodeSize;
  const tr = state.tr.delete(u.from, u.from + u.node.nodeSize).insert(to, u.node);
  const sel = state.selection;
  const inside = sel.from >= u.from && sel.to <= u.from + u.node.nodeSize;
  const shift = to - u.from;
  if (sel instanceof NodeSelection || !inside) tr.setSelection(NodeSelection.create(tr.doc, to));
  else tr.setSelection(TextSelection.create(tr.doc, sel.from + shift, sel.to + shift));
  view.dispatch(tr.scrollIntoView());
  return true;
}

export function dupBlock(view: EditorView, from: number) {
  const u = unitAt(view.state.doc, from, true);
  if (u) view.dispatch(view.state.tr.insert(u.from + u.node.nodeSize, u.node.copy(u.node.content)).scrollIntoView());
}
export function delBlock(view: EditorView, from: number) {
  const u = unitAt(view.state.doc, from, true);
  if (!u) return;
  const $f = view.state.doc.resolve(u.from);
  // viimeistä kappaletta ei voi poistaa sarakkeesta tai listasta, joten poistetaan koko kokonaisuus
  const whole = $f.parent.childCount === 1 && $f.depth > 0;
  const tr: Transaction = whole ? view.state.tr.delete($f.before(), $f.after()) : view.state.tr.delete(u.from, u.from + u.node.nodeSize);
  view.dispatch(tr.scrollIntoView());
}
/** Sarakkeet takaisin tavallisiksi kappaleiksi. */
export function unwrapColumns(view: EditorView, from: number) {
  const $f = view.state.doc.resolve(from);
  for (let d = $f.depth; d > 0; d--)
    if ($f.node(d).type.name === 'columns') {
      const n = $f.node(d);
      const parts: PMNode[] = [];
      n.forEach((col) => col.forEach((b) => void parts.push(b)));
      view.dispatch(view.state.tr.replaceWith($f.before(d), $f.after(d), Fragment.from(parts)).scrollIntoView());
      return;
    }
}
export const inColumns = (doc: PMNode, pos: number) => {
  const $f = doc.resolve(pos);
  for (let d = $f.depth; d > 0; d--) if ($f.node(d).type.name === 'columns') return true;
  return false;
};

export type Grip = { from: number; x: number; y: number } | null;
let gripOut: (g: Grip) => void = () => {};
export const onGrip = (f: (g: Grip) => void) => void (gripOut = f);

const DOTS =
  '<svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></g></svg>';

/** Kahva kappaleen vasemmalla puolella: vetämällä siirtää, klikkaamalla valikko. Alt+↑/↓ siirtää näppäimistöltä. */
export const BlockGrip = Extension.create({
  name: 'blockGrip',
  addKeyboardShortcuts() {
    return {
      'Alt-ArrowUp': ({ editor }) => moveBlock(editor.view, -1),
      'Alt-ArrowDown': ({ editor }) => moveBlock(editor.view, 1),
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        view: (view) => {
          const host = view.dom.closest<HTMLElement>('.ed') ?? view.dom.parentElement!;
          const grip = document.createElement('button');
          grip.type = 'button';
          grip.className = 'ed-grip';
          grip.draggable = true;
          grip.setAttribute('aria-label', 'Siirrä kappaletta');
          grip.title = 'Vedä siirtääksesi · klikkaa: siirrä, kopioi tai poista';
          grip.innerHTML = DOTS;
          grip.hidden = true;
          host.append(grip);
          let cur: { from: number } | null = null;
          let hover: number | null = null;
          let hold = 0;

          const place = (u: { from: number; node: PMNode } | null) => {
            const dom = u && (view.nodeDOM(u.from) as HTMLElement | null);
            if (!u || !dom || !(dom instanceof HTMLElement) || !view.editable) {
              grip.hidden = true;
              cur = null;
              return;
            }
            const r = dom.getBoundingClientRect();
            const h = host.getBoundingClientRect();
            const cs = getComputedStyle(dom);
            const pt = parseFloat(cs.paddingTop) || 0;
            const lh = parseFloat(cs.lineHeight) || 26;
            const line = Math.min(lh, r.height - pt) || lh;
            const li = dom.tagName === 'LI' ? 22 : 0;
            grip.style.left = `${Math.max(2, r.left - h.left - 30 - li)}px`;
            grip.style.top = `${r.top - h.top + pt + (line - 28) / 2}px`;
            grip.hidden = false;
            cur = { from: u.from };
          };
          const refresh = () => {
            if (view.isDestroyed) return;
            if (hover !== null && hover <= view.state.doc.content.size) place(unitAt(view.state.doc, hover, true));
            else if (view.hasFocus() || Date.now() < hold) place(unitOfSelection(view.state));
            else place(null);
          };
          const move = (e: MouseEvent) => {
            if (e.target === grip || !view.editable) return;
            const d = view.dom.getBoundingClientRect();
            if (e.clientY < d.top || e.clientY > d.bottom) return;
            const pad = parseFloat(getComputedStyle(view.dom).paddingLeft) || 0;
            const r = view.posAtCoords({ left: Math.max(e.clientX, d.left + pad + 4), top: e.clientY });
            if (!r) return;
            const atom = r.inside >= 0 && view.state.doc.nodeAt(r.inside);
            hover = atom && atom.isAtom && atom.isBlock ? r.inside : r.pos;
            const u = unitAt(view.state.doc, hover, !!(atom && atom.isAtom && atom.isBlock));
            hover = u?.from ?? null;
            refresh();
          };
          const leave = (e: MouseEvent) => {
            if (e.relatedTarget === grip) return;
            hover = null;
            refresh();
          };
          host.addEventListener('mousemove', move);
          host.addEventListener('mouseleave', leave);
          grip.addEventListener('pointerdown', () => (hold = Date.now() + 600));
          grip.addEventListener('click', () => {
            if (!cur) return;
            const r = grip.getBoundingClientRect();
            gripOut({ from: cur.from, x: r.left, y: r.bottom });
          });
          grip.addEventListener('dragstart', (e) => {
            if (!cur || !e.dataTransfer) return;
            const sel = NodeSelection.create(view.state.doc, cur.from);
            view.dispatch(view.state.tr.setSelection(sel));
            const slice = sel.content();
            const { dom, text } = view.serializeForClipboard(slice);
            e.dataTransfer.clearData();
            e.dataTransfer.setData('text/html', dom.innerHTML);
            e.dataTransfer.setData('text/plain', text);
            e.dataTransfer.effectAllowed = 'copyMove';
            const el = view.nodeDOM(cur.from);
            if (el instanceof HTMLElement) e.dataTransfer.setDragImage(el, 0, 0);
            (view as unknown as { dragging: unknown }).dragging = { slice, move: true, node: sel };
          });
          const blur = () => setTimeout(refresh, 650);
          view.dom.addEventListener('blur', blur);
          return {
            update: () => {
              if (hover !== null && hover > view.state.doc.content.size) hover = null;
              // kirjoittaessa kahva seuraa kursoria
              if (hover !== null && view.hasFocus() && !view.dom.matches(':hover')) hover = null;
              refresh();
            },
            destroy: () => {
              host.removeEventListener('mousemove', move);
              host.removeEventListener('mouseleave', leave);
              view.dom.removeEventListener('blur', blur);
              grip.remove();
            },
          };
        },
      }),
    ];
  },
});

/* ---------- pohjat ---------- */

const row = (cells: string[], th = false) => `<tr>${cells.map((c) => (th ? `<th><p>${c}</p></th>` : `<td><p>${c}</p></td>`)).join('')}</tr>`;
const table = (head: string[], rows: number) => `<table><tbody>${row(head, true)}${Array.from({ length: rows }, () => row(head.map(() => ''))).join('')}</tbody></table>`;
const bullets = '<ul><li><p></p></li></ul>';

export const TEMPLATES: { key: string; label: string; hint: string; html: string }[] = [
  {
    key: 'tunti',
    label: 'Tunnin muistiinpanot',
    hint: 'Pääasiat, käsitteet, kysyttävää',
    html: `<h2>Pääasiat</h2>${bullets}<h2>Käsitteet</h2>${table(['Käsite', 'Selitys'], 3)}<div data-type="callout"><p></p></div><h3>Kysyttävää</h3>${bullets}`,
  },
  {
    key: 'kasite',
    label: 'Käsite',
    hint: 'Määritelmä, esimerkki, yhteydet',
    html: `<h2>Määritelmä</h2><p></p><h2>Esimerkki</h2><p></p><h2>Miksi tärkeä?</h2><p></p><h2>Liittyy näihin</h2>${bullets}<div data-type="callout"><p></p></div>`,
  },
  {
    key: 'vertailu',
    label: 'Vertailu',
    hint: 'Kaksi asiaa rinnakkain taulukossa',
    html: `<h2>Vertailu</h2>${table(['Piirre', 'A', 'B'], 4)}<h2>Yhteistä</h2>${bullets}<h2>Johtopäätös</h2><p></p>`,
  },
  {
    key: 'kirja',
    label: 'Kappale kirjasta',
    hint: 'Avainsanat vieressä, tiivistelmä lopuksi',
    html: `<div data-type="columns" data-layout="1-2"><div data-type="column"><h3>Avainsanat</h3>${bullets}</div><div data-type="column"><h3>Muistiinpanot</h3><p></p></div></div><h2>Tiivistelmä</h2><p></p><div data-type="callout"><p></p></div>`,
  },
];
