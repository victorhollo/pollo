// Muistiinpanoeditori (TipTap). Tallentuu itsestään, / avaa lisäysvalikon, maalattu teksti saa pikavalikon.
import { Extension, InputRule, mergeAttributes, Node, type Editor as TEditor, type Range } from '@tiptap/core';
import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details';
import Highlight from '@tiptap/extension-highlight';
import { BlockMath, InlineMath } from '@tiptap/extension-mathematics';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';
import { insertPoint } from '@tiptap/pm/transform';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { addCards, getData, updatePage, type Page } from '../lib/db';
import { fileUrl, loadFiles, onFiles, putFile, shrink } from '../lib/files';
import { noteHtml } from '../lib/note';
import { livePages } from '../lib/db';
import { pageTitle, TYPE_LABEL } from '../lib/title';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { BlockGrip, Column, Columns, delBlock, dupBlock, inColumns, moveBlock, onGrip, PageEmbed, PageLink, TEMPLATES, twoColumns, unwrapColumns, type Grip } from './editorBlocks';

/* ---------- omat palat ---------- */

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  parseHTML: () => [{ tag: 'div[data-type="callout"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }), 0],
  addKeyboardShortcuts: () => ({
    // tyhjä viimeinen kappale + Enter vie ulos laatikosta, kuten listoissa
    Enter: ({ editor }) => {
      const { $from, empty } = editor.state.selection;
      if (!empty || $from.depth < 2 || $from.parent.content.size || $from.node(-1).type.name !== 'callout' || $from.index(-1) !== $from.node(-1).childCount - 1) return false;
      return editor.commands.lift('callout');
    },
  }),
});

// Kuva: sivulle tallentuu vain viittaus, itse kuva on oma tiedostonsa.
const Img = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    file: { default: null, parseHTML: (el) => el.getAttribute('data-file'), renderHTML: (a) => ({ 'data-file': a.file }) },
    alt: { default: '', parseHTML: (el) => el.getAttribute('alt') ?? '', renderHTML: (a) => (a.alt ? { alt: a.alt } : {}) },
  }),
  parseHTML: () => [{ tag: 'img[data-file]' }],
  renderHTML: ({ HTMLAttributes }) => ['img', HTMLAttributes],
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('div');
    dom.className = 'ed-fig';
    const img = document.createElement('img');
    img.alt = node.attrs.alt || 'Kuva';
    dom.append(img);
    const paint = () => {
      const u = fileUrl(node.attrs.file);
      if (u && img.src !== u) img.src = u;
      dom.classList.toggle('miss', !u);
    };
    paint();
    void loadFiles([node.attrs.file]);
    const off = onFiles(paint);
    return { dom, destroy: off, update: (n) => n.type.name === 'image' && n.attrs.file === node.attrs.file };
  },
});

async function addImages(view: EditorView, files: File[], at?: number) {
  for (const f of files) {
    try {
      const id = await putFile(await shrink(f));
      const node = view.state.schema.nodes.image.create({ file: id });
      const { tr } = view.state;
      if (at === undefined) tr.replaceSelectionWith(node);
      else {
        const p = insertPoint(tr.doc, Math.min(at, tr.doc.content.size), node.type) ?? at;
        tr.insert(p, node);
        at = p + node.nodeSize;
      }
      view.dispatch(tr.scrollIntoView());
    } catch (e) {
      toast(e instanceof Error && e.message.startsWith('Vain') ? e.message : 'Kuvaa ei voitu lisätä.');
    }
  }
  view.focus();
}
const images = (l?: FileList | null) => [...(l ?? [])].filter((f) => f.type.startsWith('image/'));
function pickImage(view: EditorView) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = 'image/png,image/jpeg,image/webp,image/gif';
  i.multiple = true;
  i.onchange = () => void addImages(view, images(i.files));
  i.click();
}

export const COLORS: [string, string][] = [['keltainen', 'Keltainen'], ['syaani', 'Syaani'], ['punainen', 'Punainen']];
const Mark = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: 'keltainen',
        parseHTML: (el) => (COLORS.some(([c]) => c === el.getAttribute('data-color')) ? el.getAttribute('data-color') : 'keltainen'),
        renderHTML: (a) => ({ 'data-color': a.color }),
      },
    };
  },
}).configure({ multicolor: true });

/* ---------- kaavat ---------- */
// $x^2$ kirjoittamalla tekstin sekaan, $$…$$ yksin rivillä omaksi kaavarivikseen. Kaavaa klikkaamalla sitä muokataan.

type Mf = typeof import('../lib/mathfield');
let mfLib: Mf | null = null;
const loadMf = () => import('../lib/mathfield').then((m) => (mfLib = m));
type MathDom = HTMLElement & { _edit?: (at?: 'start' | 'end') => Promise<void> };
/** Juuri avattu kaavakenttä: ehtii saada näppäimiä ennen kuin se on kohdistettu, ne ohjataan sille. */
let eatDollar = false;
type Field = import('../lib/mathfield').Field;
type Live = { m: Field | null; key: (k: string, shift?: boolean) => boolean; q: [string, boolean, boolean][]; t: number };
let liveMath: Live | null = null;
const FWD: Record<string, string> = {
  Backspace: 'deleteBackward',
  Delete: 'deleteForward',
  ArrowLeft: 'moveToPreviousChar',
  ArrowRight: 'moveToNextChar',
  Home: 'moveToMathfieldStart',
  End: 'moveToMathfieldEnd',
};
/** Näppäin tai teksti kaavakentälle, joka ei vielä ole kohdistettu. */
function feed(live: Live, m: Field, s: string, shift: boolean, text: boolean) {
  if (text) {
    for (const ch of s) if (!live.key(ch)) m.executeCommand(['typedText', ch, { simulateKeystroke: true }] as never);
  } else if (!live.key(s, shift) && FWD[s]) {
    m.executeCommand(FWD[s] as never);
    m.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (liveMath === live && m.isConnected) m.focus();
}
/** Jonossa ollut näppäin tai teksti editorille niin kuin se olisi kirjoitettu ($ aloittaa kaavan, Enter uuden rivin…). */
function replay(v: EditorView, s: string, shift: boolean, text: boolean) {
  if (!text) return void v.someProp('handleKeyDown', (f) => f(v, new KeyboardEvent('keydown', { key: s, shiftKey: shift })));
  for (const ch of s) {
    const { from, to } = v.state.selection;
    const tr = () => v.state.tr.insertText(ch, from, to);
    if (!v.someProp('handleTextInput', (f) => f(v, from, to, ch, tr))) v.dispatch(tr());
  }
}
/** Kaavakenttä, joka odottaa näppäimiä: vielä latautuva (m = null) tai juuri avattu. */
const waiting = (): Live | null => {
  const l = liveMath;
  if (!l) return null;
  if (!l.m) return Date.now() - l.t < 4000 ? l : null;
  return l.m.isConnected && document.activeElement !== l.m ? l : null;
};

/** Kohdan pos kaava kirjoitettavaksi paikallaan. */
const editMathAt = (view: EditorView, pos: number, at: 'start' | 'end' = 'end') => void (view.nodeDOM(pos) as MathDom | null)?._edit?.(at);

/** Uusi kaava kursorin kohtaan ja heti kirjoitettavaksi. Kaavarivi tulee tyhjän rivin tilalle tai nykyisen rivin alle. */
function newMath(editor: TEditor, block: boolean, latex = '') {
  const { state, view } = editor;
  const type = state.schema.nodes[block ? 'blockMath' : 'inlineMath'];
  const node = type.create({ latex });
  const tr = state.tr;
  let pos = state.selection.from;
  if (!block) tr.replaceSelectionWith(node, false);
  else {
    const $f = state.selection.$from;
    if ($f.parent.isTextblock && !$f.parent.content.size && $f.depth > 0) (pos = $f.before()), tr.replaceWith(pos, $f.after(), node);
    else (pos = $f.after($f.depth)), tr.insert(pos, node);
  }
  view.dispatch(tr.scrollIntoView());
  editMathAt(view, pos, 'end');
}

/** Kaava näkyy KaTeXilla; klikatessa tai nuolella siihen mentäessä tilalle tulee kaavakenttä (kuten Mathbookissa). */
const mathView =
  (block: boolean) =>
  ({ node, getPos, editor }: { node: PMNode; getPos: () => number | undefined; editor: TEditor }) => {
    const dom = document.createElement(block ? 'div' : 'span') as MathDom;
    dom.className = 'tiptap-mathematics-render' + (editor.isEditable ? ' tiptap-mathematics-render--editable' : '');
    dom.dataset.type = block ? 'block-math' : 'inline-math';
    let cur = node;
    let mf: import('../lib/mathfield').Field | null = null;
    let bar: { el: HTMLElement; off: () => void } | null = null;
    const dropBar = () => (bar?.off(), bar?.el.remove(), (bar = null));
    const render = () => {
      dom.setAttribute('data-latex', cur.attrs.latex);
      if (!cur.attrs.latex.trim()) return void (dom.innerHTML = '<span class="math-empty">kaava</span>');
      try {
        katex.render(cur.attrs.latex, dom, { throwOnError: false, displayMode: block });
      } catch {
        dom.textContent = cur.attrs.latex;
      }
    };
    const set = (latex: string) => {
      const p = getPos();
      if (p == null || latex === cur.attrs.latex) return;
      editor.view.dispatch(editor.view.state.tr.setNodeMarkup(p, undefined, { ...cur.attrs, latex }));
    };
    /** Kenttä pois; tyhjä kaava poistetaan. Palauttaa kaavan paikan, jos se jäi. */
    const stop = () => {
      const m = mf;
      if (!m || !mfLib) return;
      mf = null;
      set(mfLib.valueOf(m));
      dropBar();
      m.remove();
      if (liveMath?.m === m) liveMath = null;
      dom.classList.remove('editing');
      render();
      const p = getPos();
      if (p != null && !cur.attrs.latex.trim()) editor.view.dispatch(editor.view.state.tr.delete(p, p + cur.nodeSize));
    };
    const leave = (dir: 1 | -1) => {
      const p0 = getPos();
      const empty = !mf || !mfLib!.valueOf(mf);
      stop();
      if (p0 == null) return;
      const v = editor.view;
      const tr = v.state.tr;
      if (empty) tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(p0, tr.doc.content.size)), dir));
      else if (block && dir > 0) {
        const after = p0 + cur.nodeSize;
        if (!tr.doc.nodeAt(after)?.isTextblock) tr.insert(after, v.state.schema.nodes.paragraph.create());
        tr.setSelection(TextSelection.create(tr.doc, after + 1));
      } else tr.setSelection(TextSelection.near(tr.doc.resolve(dir > 0 ? p0 + cur.nodeSize : p0), dir));
      v.dispatch(tr.scrollIntoView());
      v.focus();
    };
    dom._edit = async (at = 'end') => {
      if (mf || !editor.isEditable) return;
      // kirjasto latautuu ensimmäisellä kerralla: sillä välin kirjoitetut merkit jonoon
      const live: Live = { m: null, key: () => false, q: [], t: Date.now() };
      liveMath = live;
      let lib: Mf;
      try {
        lib = mfLib ?? (await loadMf());
      } catch {
        if (liveMath === live) liveMath = null;
        return;
      }
      if (mf || liveMath !== live) return;
      const m = (mf = lib.field(cur.attrs.latex, block ? 'mf block' : 'mf'));
      dom.textContent = '';
      dom.classList.add('editing');
      dom.append(m);
      // merkkinapit kentän alle (ylle, jos alla ei ole tilaa)
      const el = lib.symBar(m);
      document.body.append(el);
      const place = () => {
        const r = m.getBoundingClientRect();
        const w = el.offsetWidth;
        const below = r.bottom + 6 + el.offsetHeight < innerHeight - 8;
        el.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8))}px`;
        el.style.top = `${below ? r.bottom + 6 : r.top - el.offsetHeight - 6}px`;
      };
      const ro = new ResizeObserver(place);
      ro.observe(m);
      addEventListener('scroll', place, true);
      addEventListener('resize', place);
      bar = { el, off: () => (ro.disconnect(), removeEventListener('scroll', place, true), removeEventListener('resize', place)) };
      place();
      m.addEventListener('input', () => set(lib.valueOf(m)));
      m.addEventListener('move-out', (e) => (e.preventDefault(), leave((e as CustomEvent).detail.direction === 'backward' ? -1 : 1)));
      /** $, Enter, Tab, Esc ja tyhjän kaavan Backspace; true = käsitelty. */
      const key = (k: string, shift = false): boolean => {
        if (mf !== m) return false;
        if (k === '$' && !block && !m.value && m.mode !== 'latex') {
          // $$ = oma kaavarivi
          mf = null;
          dropBar();
          m.remove();
          const p = getPos();
          if (p == null) return true;
          const tr = editor.view.state.tr.delete(p, p + cur.nodeSize);
          editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, p)));
          newMath(editor, true);
          return true;
        }
        if (k === ' ' && !block && !m.value && m.mode !== 'latex') {
          // "5 $ ja": dollari ja välilyönti jäävät tavalliseksi tekstiksi
          mf = null;
          dropBar();
          m.remove();
          liveMath = null;
          const p = getPos();
          if (p == null) return true;
          const v = editor.view;
          const tr = v.state.tr.replaceWith(p, p + cur.nodeSize, v.state.schema.text('$ '));
          v.dispatch(tr.setSelection(TextSelection.create(tr.doc, p + 2)));
          v.focus();
          return true;
        }
        // kaavarivin lopettava $$: toinen $ ei aloita uutta kaavaa
        if (k === '$' && block) eatDollar = true;
        if (k === '$' || k === 'Escape' || (k === 'Enter' && !shift) || (k === 'Tab' && !shift)) return leave(1), true;
        if (k === 'Tab' || (k === 'Backspace' && !m.value && m.mode !== 'latex')) return leave(-1), true;
        return false;
      };
      live.m = m;
      live.key = key;
      // jonossa olleet: kaavaan, ja kaavasta poistuttua seuraavaan kaavaan tai tekstiin (mitään ei katoa)
      for (const [k, sh, tx] of live.q.splice(0)) {
        const l = mf === m ? live : waiting();
        if (l?.m) feed(l, l.m, k, sh, tx);
        else if (l) l.q.push([k, sh, tx]);
        else replay(editor.view, k, sh, tx);
      }
      m.addEventListener('keydown', (e) => key(e.key, e.shiftKey) && (e.preventDefault(), e.stopImmediatePropagation()), true);
      m.addEventListener('focusout', () => setTimeout(() => mf === m && !m.hasFocus() && stop(), 0));
      const go = () => {
        if (mf !== m || document.activeElement === m) return;
        // MathLive voi luulla olevansa jo kohdistettu, vaikka kohdistus jäi editorille
        m.blur();
        m.focus();
        m.position = at === 'start' ? 0 : m.lastOffset;
      };
      go();
      requestAnimationFrame(go);
      setTimeout(go, 60);
    };
    if (editor.isEditable) dom.addEventListener('click', (e) => !mf && (e.preventDefault(), void dom._edit!('end')));
    render();
    return {
      dom,
      update: (n: PMNode) => {
        if (n.type !== cur.type) return false;
        cur = n;
        if (!mf) render();
        return true;
      },
      selectNode: () => dom.classList.add('ProseMirror-selectednode'),
      deselectNode: () => dom.classList.remove('ProseMirror-selectednode'),
      stopEvent: (e: Event) => !!mf && e.target instanceof globalThis.Node && dom.contains(e.target),
      ignoreMutation: () => true,
      destroy: () => (dropBar(), mf?.remove()),
    };
  };
/** $…$ juuri kirjoitettuna: sisältö ei ala eikä lopu välilyöntiin ("5 $ ja 6 $" ei ole kaava). */
const findInline = (text: string) => {
  const m = /\$([^$\s](?:[^$\n]*?[^$\s])?)\$$/.exec(text);
  return m && !(m.index > 0 && text[m.index - 1] === '$') ? { index: m.index, text: m[0], data: { latex: m[1] } } : null;
};
const MathInline = InlineMath.extend({
  addNodeView() {
    return mathView(false) as never;
  },
  addKeyboardShortcuts() {
    const into = (dir: 1 | -1) => () => {
      const { selection } = this.editor.state;
      if (!selection.empty) return false;
      const $p = selection.$from;
      const n = dir > 0 ? $p.nodeAfter : $p.nodeBefore;
      if (n?.type !== this.type) return false;
      editMathAt(this.editor.view, dir > 0 ? $p.pos : $p.pos - n.nodeSize, dir > 0 ? 'start' : 'end');
      return true;
    };
    return { ArrowRight: into(1), ArrowLeft: into(-1) };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        props: {
          // kaava avautuu hetken viiveellä: siihen asti näppäimet ohjataan kaavalle, ettei mitään katoa
          handleKeyDown: (_v, e) => {
            if (!['$', 'Shift', 'AltGraph', 'Alt', 'Control'].includes(e.key)) eatDollar = false;
            const live = waiting();
            if (!live || e.ctrlKey || e.metaKey || (e.altKey && !e.getModifierState('AltGraph'))) return false;
            if (!FWD[e.key] && !['Enter', 'Escape', 'Tab'].includes(e.key)) return false;
            if (live.m) feed(live, live.m, e.key, e.shiftKey, false);
            else live.q.push([e.key, e.shiftKey, false]);
            return true;
          },
          // $ aloittaa kaavan (myös AltGr+4); valittu teksti tulee kaavan sisällöksi
          handleTextInput: (view, from, to, text) => {
            if (eatDollar) {
              eatDollar = false;
              if (text === '$') return true;
            }
            const live = waiting();
            if (live) {
              if (live.m) feed(live, live.m, text, false, true);
              else live.q.push([text, false, true]);
              return true;
            }
            if (text !== '$' || view.state.selection.$from.parent.type.spec.code) return false;
            newMath(editor, false, view.state.doc.textBetween(from, to).trim());
            return true;
          },
        },
      }),
    ];
  },
  addInputRules() {
    return [new InputRule({ find: findInline, handler: ({ state, range, match }) => void state.tr.replaceWith(range.from, range.to, this.type.create({ latex: match.data!.latex })) })];
  },
}).configure({ katexOptions: { throwOnError: false } });
const MathBlock = BlockMath.extend({
  addNodeView() {
    return mathView(true) as never;
  },
  addInputRules() {
    return [
      new InputRule({
        find: /^\$\$([^$]+)\$\$$/,
        handler: ({ state, range, match }) => {
          const $f = state.doc.resolve(range.from);
          const whole = $f.parent.isTextblock && range.from === $f.start() && range.to === $f.end();
          const node = this.type.create({ latex: match[1].trim() });
          const from = whole ? $f.before() : range.from;
          // kirjoittaminen jatkuu kaavan alla olevalta riviltä
          state.tr.replaceWith(from, whole ? $f.after() : range.to, whole ? [node, state.schema.nodes.paragraph.create()] : node);
          if (whole) state.tr.setSelection(TextSelection.create(state.tr.doc, from + node.nodeSize + 1));
        },
      }),
    ];
  },
}).configure({ katexOptions: { throwOnError: false, displayMode: true } });
/** Kaava tekstinä korttiin ja kohdan etsintään. */
const leafText = (n: PMNode) => (n.type.name === 'inlineMath' ? `$${n.attrs.latex}$` : n.type.name === 'blockMath' ? `$$${n.attrs.latex}$$` : ' ');

type Item = { key: string; label: string; hint: string; run: (e: TEditor, r: Range) => void };
const ITEMS: Item[] = [
  { key: 'otsikko', label: 'Otsikko', hint: 'Uusi osio', run: (e, r) => e.chain().focus().deleteRange(r).setNode('heading', { level: 2 }).run() },
  { key: 'valiotsikko', label: 'Väliotsikko', hint: 'Pienempi otsikko', run: (e, r) => e.chain().focus().deleteRange(r).setNode('heading', { level: 3 }).run() },
  { key: 'teksti', label: 'Teksti', hint: 'Tavallinen kappale', run: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run() },
  { key: 'lista', label: 'Lista', hint: '- alussa tekee saman', run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
  { key: 'numeroitu', label: 'Numeroitu lista', hint: '1. alussa tekee saman', run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
  { key: 'muista', label: 'Muista!-laatikko', hint: 'Tärkein asia näkyviin', run: (e, r) => e.chain().focus().deleteRange(r).toggleWrap('callout').run() },
  { key: 'avattava', label: 'Avattava osio', hint: 'Piilota yksityiskohdat', run: (e, r) => e.chain().focus().deleteRange(r).setDetails().run() },
  { key: 'taulukko', label: 'Taulukko', hint: '3 × 3', run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { key: 'kaava', label: 'Kaava', hint: 'Myös $x^2$ kirjoittamalla', run: (e, r) => (e.chain().focus().deleteRange(r).run(), newMath(e, false)) },
  { key: 'kaavarivi', label: 'Kaavarivi', hint: 'Oma keskitetty rivi, myös $$…$$', run: (e, r) => (e.chain().focus().deleteRange(r).run(), newMath(e, true)) },
  { key: 'kuva', label: 'Kuva', hint: 'Myös liittämällä tai raahaamalla', run: (e, r) => (e.chain().focus().deleteRange(r).run(), pickImage(e.view)) },
  { key: 'sarakkeet', label: 'Kaksi saraketta', hint: 'Asiat vierekkäin', run: (e, r) => {
    e.chain().focus().deleteRange(r).insertContent(twoColumns()).run();
    let at = -1;
    e.state.doc.nodesBetween(Math.max(0, r.from - 2), e.state.doc.content.size, (n, p) => (at < 0 && n.type.name === 'columns' ? ((at = p), false) : at < 0));
    if (at >= 0) e.commands.setTextSelection(at + 3);
  } },
  { key: 'linkki', label: 'Linkki sivuun', hint: 'Myös @ kirjoittamalla', run: (e, r) => e.chain().focus().deleteRange(r).insertContent('@').run() },
  { key: 'upota', label: 'Upota sivu', hint: 'Ajatuskartta tai vihko näkyviin', run: (e, r) => ((embedMode = true), e.chain().focus().deleteRange(r).insertContent('@').run()) },
  { key: 'viiva', label: 'Viiva', hint: 'Erottaa osat', run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
];

/* ---------- @: linkki tai upotus toiseen sivuun ---------- */
let curPage = '';
let embedMode = false;
function pageItems(query: string): Item[] {
  const d = getData();
  if (!d) return [];
  const me = d.pages.find((p) => p.id === curPage);
  const myMod = d.modules.find((m) => m.id === me?.moduleId);
  const q = norm(query.trim());
  const embed = embedMode;
  const rank = (p: (typeof d.pages)[number]) => {
    const m = d.modules.find((x) => x.id === p.moduleId);
    return (p.moduleId === me?.moduleId ? 0 : m?.subjectId === myMod?.subjectId ? 1 : 2) + (embed && !['ajatuskartta', 'laskuvihko'].includes(p.type) ? 3 : 0);
  };
  return livePages(d)
    .filter((p) => p.id !== curPage && (!q || norm(pageTitle(p)).includes(q)))
    .sort((a, b) => rank(a) - rank(b) || b.updated - a.updated)
    .slice(0, 8)
    .map((p) => {
      const m = d.modules.find((x) => x.id === p.moduleId);
      return {
        key: p.id,
        label: pageTitle(p),
        hint: `${embed ? 'Upota · ' : ''}${m?.code ?? ''} · ${TYPE_LABEL[p.type]}`,
        run: (e, r) =>
          embed
            ? e.chain().focus().deleteRange(r).insertContent([{ type: 'pageEmbed', attrs: { page: p.id, title: pageTitle(p) } }, { type: 'paragraph' }]).run()
            : e.chain().focus().deleteRange(r).insertContent([{ type: 'pageLink', attrs: { page: p.id, title: pageTitle(p) } }, { type: 'text', text: ' ' }]).run(),
      };
    });
}
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

type Menu = { items: Item[]; sel: number; x: number; y: number; top: number; pick: (i: Item) => void } | null;
let setMenuOut: (m: Menu) => void = () => {};

const suggestMenu = (name: string, char: string, items: (q: string) => Item[], onExit?: () => void) =>
  Extension.create({
  name,
  addProseMirrorPlugins() {
    let cur: SuggestionProps<Item> | null = null;
    let sel = 0;
    const paint = () => {
      const p = cur;
      const r = p && p.editor.view.coordsAtPos(p.range.to, -1);
      setMenuOut(p && r && p.items.length ? { items: p.items, sel, x: p.editor.view.coordsAtPos(p.range.from, 1).left, y: r.bottom, top: r.top, pick: (i) => p.command(i) } : null);
    };
    const show = (p: SuggestionProps<Item>) => {
      if (p.items !== cur?.items) sel = 0;
      cur = p;
      paint();
    };
    return [
      Suggestion<Item>({
        editor: this.editor,
        char,
        pluginKey: new PluginKey(name),
        allowSpaces: char === '@',
        items: ({ query }) => items(query),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => ({
          onStart: show,
          onUpdate: show,
          onExit: () => ((cur = null), onExit?.(), paint()),
          onKeyDown: ({ event }) => {
            const p = cur;
            if (!p?.items.length) return false;
            const n = p.items.length;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') return (sel = (sel + (event.key === 'ArrowDown' ? 1 : n - 1)) % n), paint(), true;
            if (event.key === 'Enter' || event.key === 'Tab') return p.command(p.items[sel]), true;
            if (event.key === 'Escape') return (cur = null), onExit?.(), paint(), true;
            return false;
          },
        }),
      }),
    ];
  },
});
const Slash = suggestMenu('slash', '/', (query) => ITEMS.filter((i) => norm(i.label).includes(norm(query)) || i.key.startsWith(norm(query))));
const At = suggestMenu('at', '@', pageItems, () => void (embedMode = false));

const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }),
  Mark,
  Callout,
  Details.configure({ persist: true }),
  DetailsSummary,
  DetailsContent,
  TableKit.configure({ table: { resizable: false } }),
  Img,
  Columns,
  Column,
  PageLink,
  PageEmbed,
  BlockGrip,
  MathInline,
  MathBlock,
  Placeholder.configure({
    includeChildren: true,
    placeholder: ({ node, editor }) =>
      node.type.name === 'detailsSummary' ? 'Osion otsikko' : node.type.name === 'heading' ? 'Otsikko' : editor.isEmpty ? 'Kirjoita muistiinpanoja. / avaa valikon: otsikot, laatikot, taulukot, kuvat, kaavat…' : node.type.name === 'paragraph' ? 'Kirjoita… ( / lisää, @ linkittää sivun)' : '',
  }),
  Slash,
  At,
];

const menuPos = (m: NonNullable<Menu>) => {
  const h = Math.min(320, m.items.length * 52 + 12);
  return { left: Math.max(8, Math.min(m.x, innerWidth - 288)), top: m.y + 8 + h <= innerHeight ? m.y + 8 : Math.max(8, m.top - 8 - h) };
};
/** "termi: selitys" → kysymys ja vastaus valmiiksi, muuten maalattu teksti vastaukseksi. */
const cardFrom = (t: string) => {
  const m = /^([^\n:–—=]{2,60}?)\s*(?::|\s[–—-]\s|\s=\s)\s*([\s\S]{2,})$/.exec(t);
  return m ? { front: m[1].trim(), back: m[2].trim() } : { front: '', back: t };
};
type CardDraft = { front: string; back: string; quote: string; x: number; y: number; top: number } | null;
const cardPos = (c: { x: number; y: number; top: number }, h = 350) => {
  const w = Math.min(360, innerWidth - 16);
  return { width: w, left: Math.max(8, Math.min(c.x, innerWidth - w - 8)), top: c.y + 12 + h + 8 <= innerHeight ? c.y + 12 : Math.max(8, c.top - 12 - h) };
};

/** Kortin kohta muistiinpanossa (?kohta=kortin tunniste): valitaan ja vieritetään näkyviin. */
function showSpot(editor: TEditor, cardId: string) {
  const q = getData().cards.find((c) => c.id === cardId)?.quote?.replace(/\s+/g, ' ').trim();
  if (!q) return;
  // tekstin paikat dokumentissa: merkkijonon indeksi → sijainti
  let text = '';
  const pos: number[] = [];
  editor.state.doc.descendants((n, p) => {
    if (n.isText) for (let i = 0; i < n.text!.length; i++) (text += n.text![i]), pos.push(p + i);
    else if (n.isLeaf && n.type.name.endsWith('Math')) for (const ch of leafText(n)) (text += ch), pos.push(p);
    else if (n.isBlock && text && !text.endsWith(' ')) (text += ' '), pos.push(p);
  });
  const norm = text.replace(/\s/g, ' ');
  const key = q.slice(0, 80);
  const at = norm.indexOf(key);
  if (at < 0) return;
  const end = Math.min(norm.length - 1, at + q.length - 1);
  editor.chain().focus().setTextSelection({ from: pos[at], to: pos[end] + 1 }).run();
  // kohta ruudun keskelle, ei alareunaan maalausvalikon alle
  const y = editor.view.coordsAtPos(pos[at]).top + scrollY;
  scrollTo({ top: Math.max(0, y - innerHeight / 2.5), behavior: 'instant' });
}

const bubbleShow = ({ editor, from, to }: { editor: TEditor; from: number; to: number }) => from !== to && editor.isEditable && !editor.isActive('table') && !(editor.state.selection instanceof NodeSelection);

/* ---------- editori ---------- */

export default function Editor({ page }: { page: Page }) {
  const saved = useRef(page.body);
  const timer = useRef<number | undefined>(undefined);
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  const [menu, setMenu] = useState<Menu>(null);
  setMenuOut = setMenu;
  const [grip, setGrip] = useState<Grip>(null);
  onGrip(setGrip);
  curPage = page.id;
  const [draft, setDraft] = useState<CardDraft>(null);

  const editor = useEditor({
    extensions,
    content: noteHtml(page.body),
    editable: !page.deleted,
    autofocus: !page.body.trim() && !page.deleted ? 'start' : false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: 'ed-doc', 'aria-label': 'Muistiinpano', role: 'textbox', 'aria-multiline': 'true' },
      handleKeyDown: (view, e) => {
        const n = (view.state.selection as { node?: PMNode }).node;
        if (e.key !== 'Enter' || !n || !n.type.name.endsWith('Math')) return false;
        editMathAt(view, view.state.selection.from);
        return true;
      },
      handlePaste: (view, e) => {
        const f = images(e.clipboardData?.files);
        return f.length > 0 && (void addImages(view, f), true);
      },
      handleDrop: (view, e, _s, moved) => {
        const f = moved ? [] : images(e.dataTransfer?.files);
        if (!f.length) return false;
        e.preventDefault();
        void addImages(view, f, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos);
        return true;
      },
    },
    onUpdate: () => {
      setState('saving');
      clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 700);
    },
  });

  const flush = () => {
    if (timer.current === undefined || !editor) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    const body = editor.isEmpty ? '' : editor.getHTML();
    if (body !== saved.current) {
      saved.current = body;
      updatePage(page.id, { body });
    }
    setState('saved');
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (import.meta.env.DEV) (window as any).__ed = editor;
  // kaavakenttä valmiiksi ladattuna, ettei ensimmäinen $ odota
  useEffect(() => {
    if (page.deleted || mfLib) return;
    const t = setTimeout(() => void loadMf(), 1500);
    return () => clearTimeout(t);
  }, [page.deleted]);
  useEffect(() => {
    const f = () => flushRef.current();
    const vis = () => document.visibilityState === 'hidden' && f();
    addEventListener('pagehide', f);
    document.addEventListener('visibilitychange', vis);
    return () => (removeEventListener('pagehide', f), document.removeEventListener('visibilitychange', vis), f());
  }, []);

  // muutos muualta (synkka, palautus, tekoäly) tulee näkyviin, jos tällä ei ole tallentamattomia muutoksia
  useEffect(() => {
    if (!editor || page.body === saved.current || timer.current !== undefined) return;
    saved.current = page.body;
    editor.commands.setContent(noteHtml(page.body), { emitUpdate: false });
  }, [editor, page.body]);

  useEffect(() => {
    const k = new URLSearchParams(location.hash.split('?')[1] ?? '').get('kohta');
    if (!editor || !k) return;
    const go = () => requestAnimationFrame(() => !editor.isDestroyed && showSpot(editor, k));
    if (editor.isInitialized) go();
    else editor.once('create', go);
  }, [editor]);

  useEffect(() => void (editor && editor.isEditable === !!page.deleted && editor.setEditable(!page.deleted, false)), [editor, page.deleted]);

  useEffect(() => {
    if (!grip) return;
    const off = (e: Event) => !(e.target as HTMLElement).closest?.('.ed-gmenu') && setGrip(null);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (setGrip(null), editor?.commands.focus());
    const t = setTimeout(() => (addEventListener('pointerdown', off), addEventListener('scroll', off, true)));
    addEventListener('keydown', key);
    return () => (clearTimeout(t), removeEventListener('pointerdown', off), removeEventListener('scroll', off, true), removeEventListener('keydown', key));
  }, [grip, editor]);

  if (!editor) return null;
  const on = (name: string, attrs?: Record<string, unknown>) => (editor.isActive(name, attrs) ? ' on' : '');
  const c = () => editor.chain().focus();
  const inTable = editor.isActive('table');
  const openCard = () => {
    const { from, to } = editor.state.selection;
    const quote = editor.state.doc.textBetween(from, to, '\n', leafText).trim().slice(0, 1000);
    if (!quote) return;
    const a = editor.view.coordsAtPos(from), b = editor.view.coordsAtPos(to);
    setDraft({ ...cardFrom(quote), quote, x: a.left, y: b.bottom, top: a.top });
  };
  const closeCard = () => (setDraft(null), editor.commands.focus());
  const heads: { text: string; level: number; pos: number }[] = [];
  editor.state.doc.forEach((n, pos) => void (n.type.name === 'heading' && n.textContent.trim() && heads.push({ text: n.textContent.trim(), level: n.attrs.level, pos })));
  const goHead = (pos: number) => {
    const el = editor.view.nodeDOM(pos);
    if (!(el instanceof HTMLElement)) return;
    scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 150), behavior: 'smooth' });
    editor.chain().setTextSelection(pos + 1 + el.textContent!.length).focus(undefined, { scrollIntoView: false }).run();
  };
  const applyTpl = (html: string) => {
    editor.commands.setContent(html, { emitUpdate: true });
    let at = -1;
    editor.state.doc.descendants((n, p) => (at < 0 && n.type.name === 'paragraph' && !n.content.size ? ((at = p + 1), false) : at < 0));
    editor.chain().setTextSelection(at > 0 ? at : 1).focus().run();
  };
  const gAct = (f: () => void) => () => (f(), setGrip(null), editor.view.focus());

  const saveCard = () => {
    if (!draft || !draft.front.trim() || !draft.back.trim()) return;
    const n = addCards([{ pageId: page.id, front: draft.front, back: draft.back, quote: draft.quote }]);
    toast(n ? 'Kortti lisätty. Se tulee kertaukseen.' : 'Sama kortti on jo olemassa.');
    closeCard();
  };
  return (
    <div className={'ed' + (editor.isEmpty && !page.deleted ? ' ed-blank' : '')} onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 's' && (e.preventDefault(), flush())}>
      {!page.deleted && (
        <div className="ed-bar" role="toolbar" aria-label="Muotoilu">
          <div className="ed-row">
          <button className={'tb' + on('heading', { level: 2 })} onClick={() => c().toggleHeading({ level: 2 }).run()}>Otsikko</button>
          <button className={'tb' + on('heading', { level: 3 })} onClick={() => c().toggleHeading({ level: 3 }).run()}>Väliotsikko</button>
          <i className="sep" />
          <button className={'tb b' + on('bold')} onClick={() => c().toggleBold().run()} aria-label="Lihavoi" title="Lihavoi (Ctrl+B)">B</button>
          <button className={'tb hl' + on('highlight')} onClick={() => c().toggleHighlight({ color: 'keltainen' }).run()} title="Korosta (maalaa teksti ensin)">
            <mark data-color="keltainen">Korosta</mark>
          </button>
          <i className="sep" />
          <button className={'tb' + on('bulletList')} onClick={() => c().toggleBulletList().run()}>Lista</button>
          <button className={'tb' + on('callout')} onClick={() => c().toggleWrap('callout').run()}>Muista!</button>
          <button className={'tb' + on('details')} onClick={() => (editor.isActive('details') ? c().unsetDetails().run() : c().setDetails().run())}>Avattava</button>
          <button className={'tb' + on('table')} onClick={() => !inTable && c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} disabled={inTable}>Taulukko</button>
          <button className="tb" onClick={() => newMath(editor, false)} title="Lisää kaava (myös $-merkillä)">Kaava</button>
          <button className="tb" onClick={() => pickImage(editor.view)} title="Lisää kuva (voit myös liittää tai raahata)">Kuva</button>
          <span className="ed-state small muted" aria-live="polite">{state === 'saving' ? 'Tallennetaan…' : state === 'saved' ? 'Tallennettu' : 'Tallentuu itsestään'}</span>
          </div>
          {inTable && (
            <div className="ed-sub">
              <span className="small muted">Taulukko:</span>
              <button className="tb" onClick={() => c().addRowAfter().run()}>+ rivi</button>
              <button className="tb" onClick={() => c().addColumnAfter().run()}>+ sarake</button>
              <button className="tb" onClick={() => c().deleteRow().run()}>− rivi</button>
              <button className="tb" onClick={() => c().deleteColumn().run()}>− sarake</button>
              <button className="tb" onClick={() => c().deleteTable().run()}>Poista taulukko</button>
            </div>
          )}
        </div>
      )}
      <BubbleMenu editor={editor} className={"ed-bubble" + (draft ? " off" : "")} shouldShow={bubbleShow}>
        <button className={'tb b' + on('bold')} onClick={() => c().toggleBold().run()} aria-label="Lihavoi">B</button>
        <button className={'tb i' + on('italic')} onClick={() => c().toggleItalic().run()} aria-label="Kursiivi">I</button>
        {COLORS.map(([k, label]) => (
          <button key={k} className={'tb sw' + on('highlight', { color: k })} onClick={() => c().toggleHighlight({ color: k }).run()} aria-label={`Korosta: ${label.toLowerCase()}`}>
            <mark data-color={k} />
          </button>
        ))}
        <i className="sep" />
        <button className="tb card-btn" onClick={openCard}>Tee kortti</button>
      </BubbleMenu>
      {heads.length >= 3 && (
        <details className="ed-toc">
          <summary>Sisällys · {heads.length} otsikkoa</summary>
          <ol>
            {heads.map((h) => (
              <li key={h.pos} className={h.level > 2 ? 'sub' : ''}>
                <button className="link" onClick={() => goHead(h.pos)}>{h.text}</button>
              </li>
            ))}
          </ol>
        </details>
      )}
      <EditorContent editor={editor} />
      {editor.isEmpty && !page.deleted && (
        <div className="ed-tpl" aria-label="Pohjat">
          <span className="small muted">Tai aloita valmiista pohjasta:</span>
          {TEMPLATES.map((t) => (
            <button key={t.key} className="pill" title={t.hint} onMouseDown={(e) => e.preventDefault()} onClick={() => applyTpl(t.html)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      {grip && (
        <div className="ed-menu ed-gmenu" role="menu" aria-label="Kappale" style={{ left: Math.max(8, Math.min(grip.x, innerWidth - 228)), top: Math.min(grip.y + 6, innerHeight - 250) }}>
          <button role="menuitem" onClick={gAct(() => moveBlock(editor.view, -1, grip.from))}><b>Siirrä ylös</b><span className="small muted">Alt+↑</span></button>
          <button role="menuitem" onClick={gAct(() => moveBlock(editor.view, 1, grip.from))}><b>Siirrä alas</b><span className="small muted">Alt+↓</span></button>
          <button role="menuitem" onClick={gAct(() => dupBlock(editor.view, grip.from))}><b>Kopioi</b><span className="small muted">Tekee kaksoiskappaleen</span></button>
          {inColumns(editor.state.doc, grip.from) && (
            <button role="menuitem" onClick={gAct(() => unwrapColumns(editor.view, grip.from))}><b>Pura sarakkeet</b><span className="small muted">Takaisin allekkain</span></button>
          )}
          <button role="menuitem" className="del" onClick={gAct(() => delBlock(editor.view, grip.from))}><b>Poista</b><span className="small muted">Ctrl+Z palauttaa</span></button>
        </div>
      )}
      {draft && (
        <div
          className="ed-card"
          role="dialog"
          aria-label="Tee kortti"
          style={cardPos(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.preventDefault(), closeCard();
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.preventDefault(), saveCard();
          }}
        >
          <label>
            <span className="small muted">Kysymys</span>
            <textarea autoFocus rows={2} value={draft.front} placeholder="Mitä haluat kysyä?" onChange={(e) => setDraft({ ...draft, front: e.target.value })} />
          </label>
          <label>
            <span className="small muted">Vastaus</span>
            <textarea rows={4} value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} />
          </label>
          <div className="row">
            <button className="btn main" disabled={!draft.front.trim() || !draft.back.trim()} onClick={saveCard}>Lisää kortti</button>
            <button className="btn ghost" onClick={closeCard}>Peruuta</button>
            <span className="small muted hide-xs">Ctrl+Enter</span>
          </div>
        </div>
      )}
      {menu && (
        <div className="ed-menu" role="listbox" aria-label="Lisää" style={menuPos(menu)}>
          {menu.items.map((it, i) => (
            <button key={it.key} role="option" aria-selected={i === menu.sel} className={i === menu.sel ? 'on' : ''} onMouseDown={(e) => (e.preventDefault(), menu.pick(it))}>
              <b>{it.label}</b>
              <span className="small muted">{it.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
