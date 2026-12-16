// Muistiinpanoeditori (TipTap). Tallentuu itsestään, / avaa lisäysvalikon, maalattu teksti saa pikavalikon.
import { Extension, InputRule, Mark as TMark, mergeAttributes, Node, type Editor as TEditor, type Range } from '@tiptap/core';
import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details';
import Highlight from '@tiptap/extension-highlight';
import { TaskItem, TaskList } from '@tiptap/extension-list';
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
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { addCardsUndo, flushers, getData, moduleOfPage, subjectOf, updateCard, updatePage, type Card, type Page } from '../lib/db';
import { cardLine, sameFront } from '../lib/quickCards';
import { isLangCode } from '../lib/cards';
import { plural } from '../lib/stats';
import { fileUrl, loadFiles, onFiles, putFile, shrink } from '../lib/files';
import { noteHtml } from '../lib/note';
import { livePages } from '../lib/db';
import { pageTitle, TYPE_LABEL } from '../lib/title';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Drop } from './Drop';
import { MathText } from './MathText';
import { Drawing, insertDrawing } from './Drawing';
import { DrawBar, loadPen, savePen, InkLayer, type Ink, type Pen } from './Ink';
import { explainText, hasKey, makeCards, rewriteText, type Rewrite } from '../lib/ai';
import { getHTMLFromFragment } from '@tiptap/core';
import { mdToHtml, noteMd } from '../lib/note';
import { startJob } from '../lib/jobs';
import { go, href as routeHref } from '../lib/router';
import { BlockGrip, Column, Columns, delBlock, dupBlock, inColumns, moveBlock, onGrip, PageEmbed, PageLink, TEMPLATES, twoColumns, unwrapColumns, type Grip } from './editorBlocks';

/* ---------- omat palat ---------- */

/** Laatikoiden tyypit: nimi näkyy laatikon kielekkeessä. */
export const BOXES: [string, string, string][] = [
  ['muista', 'Muista!', 'Tärkein asia näkyviin'],
  ['maaritelma', 'Määritelmä', 'Käsite ja sen merkitys'],
  ['esimerkki', 'Esimerkki', 'Esimerkki tai malliratkaisu'],
  ['huom', 'Huom!', 'Yleinen virhe tai ansa'],
];
/** Laatikko valinnan ympärille; jos ollaan jo laatikossa, vaihdetaan sen tyyppi (sama tyyppi uudelleen purkaa laatikon). */
const box = (e: TEditor, kind: string) => {
  if (e.isActive('callout')) return e.isActive('callout', { kind }) ? e.chain().focus().lift('callout').run() : e.chain().focus().updateAttributes('callout', { kind }).run();
  return e.chain().focus().wrapIn('callout', { kind }).run();
};

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes: () => ({
    kind: {
      default: 'muista',
      parseHTML: (el) => (BOXES.some(([k]) => k === el.getAttribute('data-kind')) ? el.getAttribute('data-kind') : 'muista'),
      renderHTML: (a) => (a.kind === 'muista' ? {} : { 'data-kind': a.kind }),
    },
  }),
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

// Kuva: sivulle tallentuu vain viittaus, itse kuva on oma tiedostonsa. Koko ja kuvateksti valitaan kuvan alta.
export const IMG_SIZES: [string | null, string][] = [['s', 'Pieni'], ['m', 'Keski'], [null, 'Leveä']];
const imgOf = (el: HTMLElement) => (el.tagName === 'FIGURE' ? el.querySelector('img') : el);
const Img = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    file: { default: null, parseHTML: (el) => imgOf(el)?.getAttribute('data-file') ?? null },
    alt: { default: '', parseHTML: (el) => imgOf(el)?.getAttribute('alt') ?? '' },
    size: { default: null, parseHTML: (el) => (['s', 'm'].includes(el.getAttribute('data-size') ?? '') ? el.getAttribute('data-size') : null) },
    caption: { default: '', parseHTML: (el) => el.querySelector?.('figcaption')?.textContent?.trim() ?? '' },
  }),
  parseHTML: () => [{ tag: 'figure[data-type="image"]' }, { tag: 'img[data-file]' }],
  renderHTML: ({ node: { attrs: a } }) => {
    // data-file ensimmäisenä: kuvien näyttö ja synkka etsivät sen
    const img = ['img', { 'data-file': a.file, alt: a.caption || a.alt || '' }];
    if (!a.size && !a.caption) return img as never;
    return ['figure', { 'data-type': 'image', ...(a.size ? { 'data-size': a.size } : {}) }, img, ...(a.caption ? [['figcaption', {}, a.caption]] : [])] as never;
  },
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('div');
    dom.className = 'ed-fig';
    const img = document.createElement('img');
    const cap = document.createElement('div');
    cap.className = 'ed-cap';
    dom.append(img, cap);
    let cur = node;
    const paint = () => {
      const u = fileUrl(cur.attrs.file);
      if (u && img.src !== u) img.src = u;
      dom.classList.toggle('miss', !u);
    };
    const attrs = () => {
      img.alt = cur.attrs.caption || cur.attrs.alt || 'Kuva';
      if (cur.attrs.size) dom.dataset.size = cur.attrs.size;
      else delete dom.dataset.size;
      cap.textContent = cur.attrs.caption;
      cap.hidden = !cur.attrs.caption;
    };
    paint();
    attrs();
    void loadFiles([node.attrs.file]);
    const off = onFiles(paint);
    return {
      dom,
      destroy: off,
      update: (n) => {
        if (n.type.name !== 'image' || n.attrs.file !== cur.attrs.file) return false;
        cur = n;
        attrs();
        return true;
      },
    };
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

/** Korostusvärit. Vanhat (keltainen, syaani, punainen) pysyvät ennallaan. */
export const COLORS: [string, string][] = [['keltainen', 'Keltainen'], ['vihrea', 'Vihreä'], ['syaani', 'Turkoosi'], ['sininen', 'Sininen'], ['violetti', 'Violetti'], ['punainen', 'Punainen']];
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
/** Tekstin värit: tallentuu nimenä, ei värikoodina, jotta värit pysyvät sovelluksen sävyissä. */
export const TCOLORS: [string, string][] = [['punainen', 'Punainen'], ['oranssi', 'Oranssi'], ['vihrea', 'Vihreä'], ['sininen', 'Sininen'], ['violetti', 'Violetti'], ['harmaa', 'Harmaa']];
const TColor = TMark.create({
  name: 'tcolor',
  addAttributes: () => ({ c: { default: 'punainen', parseHTML: (el) => el.getAttribute('data-tc'), renderHTML: (a) => ({ 'data-tc': a.c }) } }),
  parseHTML: () => [{ tag: 'span[data-tc]', getAttrs: (el) => (TCOLORS.some(([k]) => k === el.getAttribute('data-tc')) ? null : false) }],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});
/** Alleviivauksen tyylit kuin kynällä paperilla. Tavallinen alleviivaus on oma merkkinsä (Ctrl+U). */
export const ULINES: [string, string][] = [['aalto', 'Aaltoviiva'], ['tupla', 'Kaksoisviiva'], ['tussi', 'Tussiviiva'], ['ympyra', 'Ympyröi'], ['yli', 'Yliviivaa']];
const ULine = TMark.create({
  name: 'uline',
  excludes: 'uline',
  inclusive: false,
  addAttributes: () => ({ u: { default: 'aalto', parseHTML: (el) => el.getAttribute('data-u'), renderHTML: (a) => ({ 'data-u': a.u }) } }),
  parseHTML: () => [{ tag: 'span[data-u]', getAttrs: (el) => (ULINES.some(([k]) => k === el.getAttribute('data-u')) ? null : false) }],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});
// ylä- ja alaindeksi (H₂O, m²) tekstin sekaan; Ctrl+. ja Ctrl+,
const script = (name: string, tag: string, key: string) =>
  TMark.create({
    name,
    excludes: 'subscript superscript',
    // x² ja sen jälkeen tavallista tekstiä: indeksi ei jatku itsestään
    inclusive: false,
    parseHTML: () => [{ tag }],
    renderHTML: () => [tag, 0],
    addKeyboardShortcuts() {
      return { [key]: () => this.editor.commands.toggleMark(name) };
    },
  });
const Sub = script('subscript', 'sub', 'Mod-,');
const Sup = script('superscript', 'sup', 'Mod-.');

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
        // rivin kaavassa vasen reuna kentän kohdalle, oman rivin kaavassa keskelle
        const x = block ? r.left + r.width / 2 - w / 2 : r.left;
        el.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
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
// Laskuria varten kaava on yksi sana ja yksi merkki; kuvat ja upotukset eivät laske.
const countLeaf = (n: PMNode) => (n.type.name === 'inlineMath' || n.type.name === 'blockMath' ? ' ∑ ' : ' ');
/** Sanat ja merkit ilman välilyöntejä (kuten YO-kokeessa) annetulta väliltä. */
function countRange(doc: PMNode, from: number, to: number) {
  const t = doc.textBetween(from, to, ' ', countLeaf);
  return { words: (t.match(/\S+/g) ?? []).filter((w) => /[\p{L}\p{N}∑]/u.test(w)).length, chars: t.replace(/\s/g, '').length };
}
// dokumentti ei muutu paikallaan, joten laskettu tulos voi jäädä talteen sen rinnalle
const counted = new WeakMap<PMNode, { words: number; chars: number }>();
function docCount(doc: PMNode) {
  let c = counted.get(doc);
  if (!c) counted.set(doc, (c = countRange(doc, 0, doc.content.size)));
  return c;
}
const fiNum = (n: number) => n.toLocaleString('fi-FI');
const nWords = (n: number) => `${fiNum(n)} ${n === 1 ? 'sana' : 'sanaa'}`;
function readTime(words: number) {
  const min = Math.round(words / 150);
  return min < 1 ? 'lukuaika alle minuutin' : `lukuaika noin ${min} min`;
}

/* ---------- pikakortit: rivi "kysymys :: vastaus" ---------- */
// Rivi saa merkin (uusi kortti / ✓ kortti / muuttunut), ja editorin alalaidan napista uudet rivit tulevat korteiksi.
// Kortti tunnistetaan kysymyksestä, joten vastauksen muokkaus näkyy "muuttunut"-merkkinä eikä tee uutta korttia.
type QLine = { pos: number; size: number; sep: number; qEnd: number; front: string; back: string; quote: string };
type QState = 'new' | 'done' | 'changed';
const qcKey = new PluginKey<QLine[]>('pikakortit');
const QC_LABEL: Record<QState, string> = { new: 'uusi kortti', done: '✓ kortti', changed: 'muuttunut' };
function qcLines(doc: PMNode): QLine[] {
  const out: QLine[] = [];
  doc.descendants((n, pos) => {
    if (n.type.spec.code || n.type.name === 'heading') return false;
    if (!n.isTextblock) return true;
    if (!n.textContent.includes('::')) return false;
    const quote = n.textBetween(0, n.content.size, ' ', leafText).trim();
    const c = cardLine(quote);
    let sep = -1;
    n.forEach((ch, off) => {
      const i = sep < 0 && ch.isText ? ch.text!.indexOf('::') : -1;
      if (i >= 0) sep = pos + 1 + off + i;
    });
    if (!c || sep <= pos + 1) return false;
    // lihavointi kysymyksen viimeiseen merkkiin asti, ei ennen "::" olevaa välilyöntiä
    const head = n.textBetween(0, sep - pos - 1, ' ', leafText);
    out.push({ pos, size: n.nodeSize, sep, qEnd: sep - (head.length - head.trimEnd().length), ...c, quote });
    return false;
  });
  return out;
}
const qcHave = (pageId: string) => new Map(getData().cards.filter((c) => c.pageId === pageId).map((c) => [sameFront(c.front), c] as const));
const qcState = (l: QLine, have: Map<string, Card>): QState => {
  const c = have.get(sameFront(l.front));
  return !c ? 'new' : c.back.trim() === l.back.trim() ? 'done' : 'changed';
};
const QuickCards = Extension.create({
  name: 'pikakortit',
  addProseMirrorPlugins() {
    return [
      new Plugin<QLine[]>({
        key: qcKey,
        state: { init: (_c, s) => qcLines(s.doc), apply: (tr, v, _o, s) => (tr.docChanged ? qcLines(s.doc) : v) },
        props: {
          decorations: (s) => {
            const lines = qcKey.getState(s) ?? [];
            if (!lines.length) return null;
            const have = qcHave(curPage);
            return DecorationSet.create(
              s.doc,
              lines.flatMap((l) => {
                const st = qcState(l, have);
                return [
                  Decoration.node(l.pos, l.pos + l.size, { class: 'qc qc-' + st, 'data-qc': QC_LABEL[st] }),
                  Decoration.inline(l.pos + 1, l.qEnd, { class: 'qc-q' }),
                  Decoration.inline(l.sep, l.sep + 2, { class: 'qc-sep' }),
                ];
              }),
            );
          },
        },
      }),
    ];
  },
});

type Item = { key: string; label: string; hint: string; run: (e: TEditor, r: Range) => void };
const ITEMS: Item[] = [
  { key: 'otsikko', label: 'Otsikko', hint: 'Uusi osio', run: (e, r) => e.chain().focus().deleteRange(r).setNode('heading', { level: 2 }).run() },
  { key: 'valiotsikko', label: 'Väliotsikko', hint: 'Pienempi otsikko', run: (e, r) => e.chain().focus().deleteRange(r).setNode('heading', { level: 3 }).run() },
  { key: 'teksti', label: 'Teksti', hint: 'Tavallinen kappale', run: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run() },
  { key: 'lista', label: 'Lista', hint: '- alussa tekee saman', run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
  { key: 'numeroitu', label: 'Numeroitu lista', hint: '1. alussa tekee saman', run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
  { key: 'tehtavat', label: 'Tehtävälista', hint: 'Ruksattavat kohdat, myös [] alussa', run: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run() },
  { key: 'kortti', label: 'Kortti', hint: 'kysymys :: vastaus, rivistä tulee kortti', run: (e, r) => {
    e.chain().focus().deleteRange(r).run();
    const { $from } = e.state.selection;
    const t = $from.parent.textContent;
    if (t.includes('::')) return;
    // rivillä jo termi: erotin perään ja vastaus heti; tyhjä rivi: erotin valmiiksi ja kysymys alkuun
    if (t.trim()) e.chain().setTextSelection($from.end()).insertContent(/\s$/.test(t) ? ':: ' : ' :: ').run();
    else e.chain().insertContent(' :: ').setTextSelection($from.start()).run();
  } },
  ...BOXES.map(([key, label, hint]) => ({ key, label: label.replace('!', '') + '-laatikko', hint, run: (e: TEditor, r: Range) => (e.chain().focus().deleteRange(r).run(), box(e, key)) })),
  { key: 'avattava', label: 'Avattava osio', hint: 'Piilota yksityiskohdat', run: (e, r) => e.chain().focus().deleteRange(r).setDetails().run() },
  { key: 'taulukko', label: 'Taulukko', hint: '3 × 3', run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { key: 'kaava', label: 'Kaava', hint: 'Myös $x^2$ kirjoittamalla', run: (e, r) => (e.chain().focus().deleteRange(r).run(), newMath(e, false)) },
  { key: 'kaavarivi', label: 'Kaavarivi', hint: 'Oma keskitetty rivi, myös $$…$$', run: (e, r) => (e.chain().focus().deleteRange(r).run(), newMath(e, true)) },
  { key: 'piirros', label: 'Piirtoalue', hint: 'Piirrä kynällä tai sormella', run: (e, r) => (e.chain().focus().deleteRange(r).run(), insertDrawing(e)) },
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
  { key: 'lainaus', label: 'Lainaus', hint: 'Sitaatti tai lähteen teksti, myös > alussa', run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
  { key: 'nettilinkki', label: 'Linkki verkkosivuun', hint: 'Myös liittämällä osoitteen', run: (e, r) => (e.chain().focus().deleteRange(r).run(), openLinkOut()) },
];
let openLinkOut: () => void = () => {};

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
  TColor,
  ULine,
  Sub,
  Sup,
  TaskList,
  TaskItem.configure({ nested: true, a11y: { checkboxLabel: (n, on) => (on ? 'Tehty: ' : 'Tekemättä: ') + (n.textContent || 'tyhjä kohta') } }),
  Callout,
  Drawing,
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
  QuickCards,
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
type AiMode = 'selita' | 'kortit' | Rewrite;
const AI_SEL: [AiMode, string, string][] = [
  ['selita', 'Selitä', 'Mitä tämä tarkoittaa, esimerkin kanssa'],
  ['selkeyta', 'Selkeytä', 'Sama asia selkeämmin kirjoitettuna'],
  ['tiivista', 'Tiivistä', 'Tärkeimmät asiat lyhyesti'],
  ['korjaa', 'Korjaa kieli', 'Kirjoitusvirheet pois, muu ennallaan'],
  ['kortit', 'Tee kortit', 'Kertauskortit tästä kohdasta'],
];
const AI_TITLE: Record<AiMode, string> = { selita: 'Selitys', selkeyta: 'Selkeämmin', tiivista: 'Tiivistelmä', korjaa: 'Korjattu kieli', kortit: 'Kortit' };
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

/* ---------- työkalurivi ---------- */
const STYLES: [string, string, string][] = [['p', 'Leipäteksti', 'Tavallinen teksti'], ['h2', 'Otsikko', 'Uusi osio'], ['h3', 'Väliotsikko', 'Pienempi otsikko'], ['q', 'Lainaus', 'Sitaatti tai lähteen teksti']];
const LISTS: [string, string, string][] = [['ul', 'Luettelo', '- alussa tekee saman'], ['ol', 'Numeroitu lista', '1. alussa tekee saman'], ['task', 'Tehtävälista', 'Ruksattavat kohdat, [] alussa']];
const MORE = ['piirros', 'taulukko', 'muista', 'maaritelma', 'esimerkki', 'huom', 'avattava', 'sarakkeet', 'kaavarivi', 'nettilinkki', 'linkki', 'upota', 'viiva'];
const MARKS: [string, string, string, string][] = [['strike', 'Yliviivaus', '<s>abc</s>', 'Ctrl+Shift+S'], ['superscript', 'Yläindeksi', 'x<sup>2</sup>', 'Ctrl+.'], ['subscript', 'Alaindeksi', 'x<sub>2</sub>', 'Ctrl+,'], ['code', 'Koodi', '&lt;/&gt;', 'Ctrl+E']];
const keep = (e: React.MouseEvent) => e.preventDefault();
/** Viimeksi käytetty korostusväri: maalausvalikon yksi napautus käyttää sitä. */
let lastHl = (() => {
  try {
    const v = localStorage.getItem('pollo.korostus');
    return COLORS.some(([k]) => k === v) ? v! : 'keltainen';
  } catch {
    return 'keltainen';
  }
})();
type LinkDraft = { url: string; x: number; y: number; top: number; old: boolean; bad?: boolean } | null;

/* ---------- editori ---------- */

export default function Editor({ page }: { page: Page }) {
  // käsin piirtäminen tekstin päälle
  const [pen, setPenRaw] = useState<Pen | null>(null);
  const [ink, setInkRaw] = useState<Ink>(() => page.ink ?? { strokes: [] });
  const inkUndo = useRef<Ink[]>([]);
  const setPen = (p: Pen | null) => {
    setPenRaw(p);
    if (p) savePen(p);
  };
  const startDraw = () => setPen(loadPen());
  const setInk = (next: Ink, undoable = true) => {
    if (undoable) inkUndo.current = [...inkUndo.current.slice(-49), ink];
    setInkRaw(next);
    updatePage(page.id, { ink: next.strokes.length ? next : undefined });
  };
  const undoInk = () => {
    const prev = inkUndo.current.pop();
    if (prev) setInk(prev, false);
  };
  const clearInk = () => {
    const was = ink;
    setInk({ strokes: [] });
    toast('Piirrokset poistettiin.', { label: 'Kumoa', run: () => setInk(was, false) });
  };
  useEffect(() => {
    if (!pen) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPenRaw(null);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) (e.preventDefault(), e.stopPropagation(), undoInk());
    };
    addEventListener('keydown', k, true);
    return () => removeEventListener('keydown', k, true);
  });
  const saved = useRef(page.body);
  const timer = useRef<number | undefined>(undefined);
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  const [menu, setMenu] = useState<Menu>(null);
  setMenuOut = setMenu;
  const [grip, setGrip] = useState<Grip>(null);
  onGrip(setGrip);
  curPage = page.id;
  const [draft, setDraft] = useState<CardDraft>(null);
  const [link, setLink] = useState<LinkDraft>(null);
  const [ex, setEx] = useState<{ mode: AiMode; quote: string; md: string; from: number; to: number; x: number; y: number; top: number; text?: string; err?: string; cards?: { front: string; back: string }[]; undo?: () => void; whole?: boolean } | null>(null);
  const exAbort = useRef<AbortController | null>(null);
  const [pal, setPal] = useState<boolean | 'ai'>(false);
  const palOn = useRef<boolean | 'ai'>(false);
  palOn.current = pal;
  const showBubble = useRef((p: Parameters<typeof bubbleShow>[0]) => {
    const v = bubbleShow(p);
    if (!v && palOn.current) queueMicrotask(() => setPal(false));
    return v;
  }).current;

  const editor = useEditor({
    extensions,
    content: noteHtml(page.body),
    editable: !page.deleted,
    // uusi sivu kansioon: kohdistus ensin otsikkoon (sivu avattiin ?nimi=1)
    autofocus: !page.body.trim() && !page.deleted && !(!page.title && /[?&]nimi=1/.test(location.hash)) ? 'start' : false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: 'ed-doc', 'aria-label': 'Muistiinpano', role: 'textbox', 'aria-multiline': 'true' },
      // kirjoituskohta pysyy näkyvissä: ylhäällä on tarttuva työkalurivi, alhaalla korttinappi
      scrollThreshold: { top: 90, bottom: 90, left: 0, right: 0 },
      scrollMargin: { top: 90, bottom: 90, left: 0, right: 0 },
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
    flushers.add(f);
    return () => (flushers.delete(f), removeEventListener('pagehide', f), document.removeEventListener('visibilitychange', vis), f());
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

  // valintapalkki pois, kun tekoälyn, kortin tai linkin ikkuna on auki (BubbleMenu ei päivitä luokkaansa)
  useEffect(() => {
    const on = !!(draft || link || ex);
    document.body.classList.toggle('ed-pop', on);
    return () => document.body.classList.remove('ed-pop');
  }, [draft, link, ex]);
  if (!editor) return null;
  const on = (name: string, attrs?: Record<string, unknown>) => (editor.isActive(name, attrs) ? ' on' : '');
  const c = () => editor.chain().focus();
  const inTable = editor.isActive('table');
  const sel = editor.state.selection;
  const img = sel instanceof NodeSelection && sel.node.type.name === 'image' ? sel.node : null;
  const href = editor.isActive('link') ? String(editor.getAttributes('link').href ?? '') : '';
  const style = editor.isActive('heading', { level: 2 }) ? 'Otsikko' : editor.isActive('heading', { level: 3 }) ? 'Väliotsikko' : editor.isActive('blockquote') ? 'Lainaus' : 'Leipäteksti';
  const setStyle = (k: string) => {
    if (k === 'h2' || k === 'h3') c().setHeading({ level: k === 'h2' ? 2 : 3 }).run();
    else if (k === 'q') c().toggleBlockquote().run();
    else if (editor.isActive('heading')) c().setParagraph().run();
    else if (editor.isActive('blockquote')) c().toggleBlockquote().run();
  };
  const list = editor.isActive('taskList') ? 'task' : editor.isActive('orderedList') ? 'ol' : editor.isActive('bulletList') ? 'ul' : '';
  const toggleList = (k: string) => (k === 'task' ? c().toggleTaskList().run() : k === 'ol' ? c().toggleOrderedList().run() : c().toggleBulletList().run());
  const hl = COLORS.find(([k]) => editor.isActive('highlight', { color: k }))?.[0] ?? null;
  const tc = TCOLORS.find(([k]) => editor.isActive('tcolor', { c: k }))?.[0];
  const ul = ULINES.find(([k]) => editor.isActive('uline', { u: k }))?.[0];
  const paint = (k: string) => {
    if (editor.isActive('highlight', { color: k })) c().unsetHighlight().run();
    else c().setHighlight({ color: k }).run();
    lastHl = k;
    try {
      localStorage.setItem('pollo.korostus', k);
    } catch {
      /* ei tallenneta */
    }
  };
  const openLink = () => {
    const old = editor.isActive('link');
    if (old) editor.chain().extendMarkRange('link').run();
    const { from, to } = editor.state.selection;
    const a = editor.view.coordsAtPos(from), b = editor.view.coordsAtPos(to);
    const txt = editor.state.doc.textBetween(from, to).trim();
    setLink({ url: old ? String(editor.getAttributes('link').href ?? '') : /^(https?:\/\/|www\.)\S+$/.test(txt) ? txt : '', x: a.left, y: b.bottom, top: a.top, old });
  };
  openLinkOut = openLink;
  const closeLink = () => (setLink(null), editor.commands.focus());
  const saveLink = () => {
    if (!link) return;
    let u = link.url.trim();
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
    if (!/^https?:\/\/[^\s/.:]+(\.[^\s/.:]+)+(:\d+)?(\/\S*)?$/i.test(u)) return setLink({ ...link, bad: true });
    if (editor.state.selection.empty) {
      const text = u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
      c().insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href: u } }] }).unsetMark('link').run();
    } else c().setLink({ href: u }).run();
    setLink(null);
  };
  const openCard = () => {
    const { from, to } = editor.state.selection;
    const quote = editor.state.doc.textBetween(from, to, '\n', leafText).trim().slice(0, 1000);
    if (!quote) return;
    const a = editor.view.coordsAtPos(from), b = editor.view.coordsAtPos(to);
    setDraft({ ...cardFrom(quote), quote, x: a.left, y: b.bottom, top: a.top });
  };
  const closeCard = () => (setDraft(null), editor.commands.focus());
  // Tekoäly: maalattu kohta (tai koko muistiinpano) tekoälylle vain napin painalluksesta, käyttäjän omalla avaimella
  const runAi = async (mode: AiMode, whole = false) => {
    const d = editor.state.doc;
    const { from, to } = whole ? { from: 0, to: d.content.size } : editor.state.selection;
    const quote = d.textBetween(from, to, '\n', leafText).trim();
    if (!quote) return toast(whole ? 'Muistiinpanossa ei ole vielä tekstiä.' : 'Maalaa ensin kohta tekstistä.');
    const md = noteMd(getHTMLFromFragment(d.slice(from, to).content, editor.schema)).trim() || quote;
    const a = editor.view.coordsAtPos(whole ? 1 : from), b = editor.view.coordsAtPos(whole ? 1 : to);
    exAbort.current?.abort();
    const ac = (exAbort.current = new AbortController());
    setPal(false);
    setEx({ mode, quote, md, from, to, x: a.left, y: b.bottom, top: a.top, ...(whole ? { whole: true } : {}) });
    try {
      if (mode === 'selita') {
        const ctx = d.textBetween(Math.max(0, from - 1500), from, '\n', leafText) + ' [' + quote + '] ' + d.textBetween(to, Math.min(d.content.size, to + 1500), '\n', leafText);
        const text = (await explainText(quote, ctx, pageTitle(page), ac.signal)).trim();
        if (!ac.signal.aborted) setEx((e) => e && { ...e, text });
      } else if (mode === 'kortit') {
        const cards = (await makeCards(pageTitle(page), md, () => {}, ac.signal)).slice(0, 30);
        if (ac.signal.aborted) return;
        const r = addCardsUndo(cards.map((c) => ({ ...c, pageId: page.id, quote: quote.slice(0, 300) })));
        setEx((e) => e && { ...e, cards, text: r.n ? `${plural(r.n, 'kortti', 'korttia')} lisätty kertaukseen.` : 'Uusia kortteja ei tullut: samat ovat jo olemassa.', undo: r.n ? r.undo : undefined });
      } else {
        const text = await rewriteText(mode, md, pageTitle(page), ac.signal);
        if (!ac.signal.aborted) setEx((e) => e && { ...e, text });
      }
    } catch (err) {
      if (!ac.signal.aborted) setEx((e) => e && { ...e, err: err instanceof Error ? err.message : 'Tekoäly ei vastannut.' });
    }
  };
  /** Uusi teksti maalatun kohdan tilalle tai sen perään. Kumoa palauttaa entisen. */
  const exPut = (how: 'korvaa' | 'alle' | 'alkuun') => {
    if (!ex?.text) return;
    const html = mdToHtml(ex.text);
    const size = editor.state.doc.content.size;
    if (how === 'korvaa') editor.chain().insertContentAt({ from: ex.from, to: Math.min(ex.to, size) }, html).run();
    else if (how === 'alkuun') editor.chain().insertContentAt(0, `<div data-type="callout"><p><strong>Tiivistelmä</strong></p>${html}</div>`).run();
    else {
      const $to = editor.state.doc.resolve(Math.min(ex.to, size));
      editor.chain().insertContentAt($to.depth ? $to.after(1) : $to.pos, html).run();
    }
    toast(how === 'korvaa' ? 'Teksti vaihdettu.' : 'Teksti lisätty.', { label: 'Kumoa', run: () => editor.commands.undo() });
    closeEx();
  };
  const closeEx = () => (exAbort.current?.abort(), setEx(null), editor.commands.focus());
  const exToNote = () => {
    if (!ex?.text) return;
    const at = Math.min(ex.to, editor.state.doc.content.size);
    const $to = editor.state.doc.resolve(at);
    const pos = $to.depth ? $to.after($to.depth) : at;
    editor.chain().insertContentAt(pos, { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Selitys: ' }, { type: 'text', text: ex.text }] }).run();
    toast('Selitys lisätty muistiinpanoon.', { label: 'Kumoa', run: () => editor.commands.undo() });
    closeEx();
  };
  const exToCard = () => {
    if (!ex?.text) return;
    const q = ex.quote.slice(0, 1000);
    setDraft({ front: q.length > 160 ? q.slice(0, 160) + '…' : q, back: ex.text, quote: q, x: ex.x, y: ex.y, top: ex.top });
    exAbort.current?.abort();
    setEx(null);
  };
  const pageAi = (kind: 'cards' | 'quiz' | 'map') => {
    void startJob(page.id, kind);
    const where = kind === 'cards' ? 'kortit' : kind === 'quiz' ? 'visa' : '';
    toast(kind === 'map' ? 'Tekoäly tekee ajatuskarttaa. Se tulee omaksi sivukseen.' : `Tekoäly tekee ${kind === 'cards' ? 'kortteja' : 'visaa'} taustalla.`, where ? { label: 'Näytä', run: () => go(`sivu/${page.id}/${where}`) } : undefined);
  };
  const doc = editor.state.doc;
  const count = docCount(doc);
  const selCount = !sel.empty && !(sel instanceof NodeSelection) ? countRange(doc, sel.from, sel.to) : null;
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
    const { n, undo } = addCardsUndo([{ pageId: page.id, front: draft.front, back: draft.back, quote: draft.quote }]);
    toast(n ? 'Kortti lisätty. Se tulee kertaukseen.' : 'Sama kortti on jo olemassa.', n ? { label: 'Kumoa', run: undo } : undefined);
    closeCard();
  };
  // pikakortit: uudet ja muuttuneet "kysymys :: vastaus" -rivit
  const qLines = qcKey.getState(editor.state) ?? [];
  const qHave = qLines.length ? qcHave(page.id) : new Map<string, Card>();
  const qOnce = new Set<string>();
  const qNew = qLines.filter((l) => qcState(l, qHave) === 'new' && !qOnce.has(sameFront(l.front)) && qOnce.add(sameFront(l.front)));
  const qChanged = qLines.filter((l) => qcState(l, qHave) === 'changed' && !qOnce.has(sameFront(l.front)) && qOnce.add(sameFront(l.front)));
  const qRefresh = () => !editor.isDestroyed && editor.view.dispatch(editor.state.tr.setMeta(qcKey, true));
  const makeQuick = () => {
    const d = getData();
    const sana = isLangCode(subjectOf(d, moduleOfPage(d, page.id))?.code);
    const { n, undo } = addCardsUndo(qNew.map((l) => ({ pageId: page.id, front: l.front, back: l.back, quote: l.quote, ...(sana ? { kind: 'sana' as const } : {}) })));
    const old = qChanged.map((l) => qHave.get(sameFront(l.front))!).map((c) => ({ id: c.id, back: c.back, quote: c.quote }));
    qChanged.forEach((l, i) => updateCard(old[i].id, { back: l.back, quote: l.quote }));
    qRefresh();
    const ch = old.length;
    toast(
      n && ch ? `${plural(n, 'kortti', 'korttia')} lisätty ja ${ch} päivitetty.` : n ? (n === 1 ? 'Kortti lisätty kertaukseen.' : `${n} korttia lisätty kertaukseen.`) : ch === 1 ? 'Kortti päivitetty.' : `${ch} korttia päivitetty.`,
      { label: 'Kumoa', run: () => (undo(), old.forEach((o) => updateCard(o.id, { back: o.back, quote: o.quote })), qRefresh()) },
    );
  };
  const qLabel = (() => {
    const n = qNew.length, ch = qChanged.length;
    if (n && ch) return `Tee ${plural(n, 'kortti', 'korttia')} ja päivitä ${ch}`;
    if (n) return n === 1 ? 'Tee kortti' : `Tee ${n} korttia`;
    return ch === 1 ? 'Päivitä kortti' : `Päivitä ${ch} korttia`;
  })();

  // aukkokortti: maalattu sana piiloon lauseesta, muu lause jää vihjeeksi
  const gs = editor.state.selection;
  const gapOk = !gs.empty && gs.$from.parent === gs.$to.parent && gs.$from.parent.isTextblock && !gs.$from.parent.type.spec.code && (() => {
    const t = editor.state.doc.textBetween(gs.from, gs.to, ' ', leafText).trim();
    return t.length > 0 && t.length <= 80;
  })();
  const gapCard = () => {
    const { from, to, $from } = editor.state.selection;
    const doc = editor.state.doc;
    const picked = doc.textBetween(from, to, ' ', leafText);
    const word = picked.trim();
    if (!word) return;
    const before = doc.textBetween($from.start(), from, ' ', leafText) + /^\s*/.exec(picked)![0];
    const after = /\s*$/.exec(picked)![0] + doc.textBetween(to, $from.end(), ' ', leafText);
    const head = before.split(/(?<=[.!?])\s+/).pop() ?? '';
    const tail = after.split(/(?<=[.!?])\s+/)[0] ?? '';
    const front = (head + '___' + tail).replace(/\s+/g, ' ').trim();
    if (!/[\p{L}\p{N}]/u.test(front.replace('___', ''))) return toast('Maalaa lauseesta vain sana tai pari, niin muu lause jää vihjeeksi.');
    const { n, undo } = addCardsUndo([{ pageId: page.id, front, back: word, quote: (head + word + tail).trim(), kind: 'aukko' }]);
    if (!n) return toast('Sama kortti on jo olemassa.');
    toast(`Aukkokortti lisätty: ${front.length > 64 ? front.slice(0, 62) + '…' : front}`, { label: 'Kumoa', run: undo });
  };
  return (
    <div className={'ed' + (editor.isEmpty && !page.deleted ? ' ed-blank' : '')} onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 's' && (e.preventDefault(), flush())}>
      {!page.deleted && (
        <div className="ed-bar" role="toolbar" aria-label="Muotoilu">
          {pen ? (
            <DrawBar pen={pen} setPen={setPen} canUndo={inkUndo.current.length > 0} undo={undoInk} clear={ink.strokes.length ? clearInk : undefined} done={() => setPenRaw(null)} />
          ) : (
          <div className="ed-row">
            <Drop label={<span className="drop-l">{style}</span>} title="Tekstin tyyli" className="style" menuClass="ed-styles">
              {(close) => (
                <>
                  {STYLES.map(([k, label, hint]) => (
                    <button key={k} role="menuitemradio" aria-checked={style === label} className={'mi st-' + k} onClick={() => (setStyle(k), close())}>
                      <b>{label}</b>
                      <span className="small muted">{hint}</span>
                    </button>
                  ))}
                </>
              )}
            </Drop>
            <i className="sep" />
            <button className={'tb b' + on('bold')} onMouseDown={keep} onClick={() => c().toggleBold().run()} aria-label="Lihavoi" title="Lihavoi (Ctrl+B)">B</button>
            <button className={'tb i' + on('italic')} onMouseDown={keep} onClick={() => c().toggleItalic().run()} aria-label="Kursiivi" title="Kursiivi (Ctrl+I)">I</button>
            <Drop label={<span className="u-l" data-u={ul}>U</span>} title="Alleviivaus" ariaLabel="Alleviivaus" className={'ul' + (ul || editor.isActive('underline') ? ' on' : '')} menuClass="ed-colors ed-ul">
              {(close) => (
                <>
                  <button role="menuitemradio" aria-checked={editor.isActive('underline')} className="mi col" onClick={() => (c().toggleUnderline().run(), close())}>
                    <span className="ul-a"><u>Aa</u></span>
                    Alleviivaus <kbd>Ctrl U</kbd>
                  </button>
                  {ULINES.map(([k, label]) => (
                    <button key={k} role="menuitemradio" aria-checked={ul === k} className="mi col" onClick={() => (ul === k ? c().unsetMark('uline').run() : c().setMark('uline', { u: k }).run(), close())}>
                      <span className="ul-a"><span data-u={k}>Aa</span></span>
                      {label}
                    </button>
                  ))}
                  <button role="menuitem" className="mi col none" disabled={!ul && !editor.isActive('underline')} onClick={() => (c().unsetMark('uline').unsetUnderline().run(), close())}>
                    <span className="nil" aria-hidden="true" />
                    Ei viivaa
                  </button>
                </>
              )}
            </Drop>
            <Drop label={<mark className="hl-l" data-color={hl ?? lastHl}>Korosta</mark>} title="Korostusväri" className={'hl' + (hl ? ' on' : '')} menuClass="ed-colors">
              {(close) => (
                <>
                  {COLORS.map(([k, label]) => (
                    <button key={k} role="menuitemradio" aria-checked={hl === k} className="mi col" onClick={() => (paint(k), close())}>
                      <mark data-color={k}>Aa</mark>
                      {label}
                    </button>
                  ))}
                  <button role="menuitem" className="mi col none" disabled={!hl} onClick={() => (c().unsetHighlight().run(), close())}>
                    <span className="nil" aria-hidden="true" />
                    Ei korostusta
                  </button>
                </>
              )}
            </Drop>
            <Drop label={<span className="tc-l" data-tc={tc}>A</span>} title="Tekstin väri" className={'tc' + (tc ? ' on' : '')} menuClass="ed-colors">
              {(close) => (
                <>
                  {TCOLORS.map(([k, label]) => (
                    <button key={k} role="menuitemradio" aria-checked={tc === k} className="mi col" onClick={() => (c().setMark('tcolor', { c: k }).run(), close())}>
                      <span className="tc-a" data-tc={k}>A</span>
                      {label}
                    </button>
                  ))}
                  <button role="menuitemradio" aria-checked={!tc} className="mi col" onClick={() => (c().unsetMark('tcolor').run(), close())}>
                    <span className="tc-a">A</span>
                    Tavallinen
                  </button>
                </>
              )}
            </Drop>
            <i className="sep" />
            <Drop label={<span className="drop-l">Lista</span>} title="Lista" className={list ? 'on' : ''}>
              {(close) => (
                <>
                  {LISTS.map(([k, label, hint]) => (
                    <button key={k} role="menuitemradio" aria-checked={list === k} className={'mi li-' + k} onClick={() => (toggleList(k), close())}>
                      <b>{label}</b>
                      <span className="small muted">{hint}</span>
                    </button>
                  ))}
                </>
              )}
            </Drop>
            <button className="tb" onMouseDown={keep} onClick={() => newMath(editor, false)} title="Lisää kaava (myös $-merkillä)">Kaava</button>
            <button className="tb" onMouseDown={keep} onClick={() => pickImage(editor.view)} title="Lisää kuva (voit myös liittää tai raahata)">Kuva</button>
            <Drop label={<span className="drop-l">Lisää</span>} title="Lisää ja muotoile" menuClass="ed-more">
              {(close) => (
                <>
                  <span className="mh small muted">Lisää</span>
                  {MORE.map((k) => {
                    const it = ITEMS.find((x) => x.key === k)!;
                    return (
                      <button key={k} role="menuitem" className="mi" disabled={k === 'taulukko' && inTable} onClick={() => (close(), it.run(editor, { from: editor.state.selection.from, to: editor.state.selection.from }))}>
                        <b>{it.label}</b>
                        <span className="small muted">{it.hint}</span>
                      </button>
                    );
                  })}
                  <span className="mh small muted">Tekstiin</span>
                  <div className="mi-row">
                    {MARKS.map(([k, label, sample, keys]) => (
                      <button key={k} role="menuitemcheckbox" aria-checked={editor.isActive(k)} className={'tb' + on(k)} title={label + (keys ? ` (${keys})` : '')} aria-label={label} onClick={() => (c().toggleMark(k).run(), close())}>
                        <span dangerouslySetInnerHTML={{ __html: sample }} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </Drop>
            <Drop label={<span className="drop-l">Tekoäly</span>} title="Tekoäly omalla avaimellasi" className="ai-dd" menuClass="ed-more ed-ai">
              {(close) =>
                hasKey() ? (
                  <>
                    <span className="mh small muted">Koko muistiinpanosta</span>
                    {([
                      ['Tiivistelmä alkuun', 'Tärkeimmät asiat laatikkoon sivun alkuun', () => void runAi('tiivista', true)],
                      ['Tee kortit', 'Kertauskortit koko sivusta', () => pageAi('cards')],
                      ['Tee visa', '10 kysymystä, joilla testaat itsesi', () => pageAi('quiz')],
                      ['Tee ajatuskartta', 'Sivun asiat kartaksi', () => pageAi('map')],
                    ] as const).map(([l, h, run]) => (
                      <button key={l} role="menuitem" className="mi" onClick={() => (close(), run())}>
                        <b>{l}</b>
                        <span className="small muted">{h}</span>
                      </button>
                    ))}
                    <span className="mh small muted">Tekstin kohdasta</span>
                    <p className="ai-tip small muted">Maalaa kohta, niin saat sen selitettynä, selkeämpänä tai tiivistettynä.</p>
                  </>
                ) : (
                  <div className="ai-tip">
                    <p className="small">Tekoäly selittää, tiivistää ja tekee kortteja muistiinpanoistasi. Se toimii omalla ilmaisella avaimellasi, eikä mitään lähetetä ilman että painat nappia.</p>
                    <a className="btn" href={routeHref('asetukset')} onClick={close}>Ota käyttöön asetuksista</a>
                  </div>
                )
              }
            </Drop>
            <i className="sep" />
            <button className="tb draw-b" onMouseDown={keep} onClick={startDraw} title="Piirrä kynällä tai tussilla tekstin päälle" aria-label="Piirrä">
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l1-4 8.5-8.5a2.1 2.1 0 0 1 3 3L8 15l-4 1z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="M2.5 18.5c2-1.2 3.6-1.2 5 0s3 1.2 5 0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
              <span className="drop-l">Piirrä</span>
            </button>
            <i className="sep ur" />
            <button className="tb ic ur" onMouseDown={keep} onClick={() => c().undo().run()} disabled={!editor.can().undo()} aria-label="Kumoa" title="Kumoa (Ctrl+Z)">
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5 3.5 9l4 4M4 9h7.5a4.5 4.5 0 0 1 0 9H9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button className="tb ic ur" onMouseDown={keep} onClick={() => c().redo().run()} disabled={!editor.can().redo()} aria-label="Tee uudelleen" title="Tee uudelleen (Ctrl+Y)">
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 5 4 4-4 4M16 9H8.5a4.5 4.5 0 0 0 0 9H11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <span className={'ed-state small muted' + (state === 'saving' ? ' busy' : '')} aria-live="polite" title={state === 'saving' ? 'Tallennetaan…' : 'Tallentuu itsestään'}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m3 7.5 2.5 2.5L11 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span className="st-t">{state === 'saving' ? 'Tallennetaan…' : 'Tallennettu'}</span>
            </span>
          </div>
          )}
          {pen ? null : img ? (
            <div className="ed-sub">
              <span className="small muted">Kuvan koko:</span>
              {IMG_SIZES.map(([k, label]) => (
                <button key={label} className={'tb' + (img.attrs.size === k ? ' on' : '')} onClick={() => editor.chain().updateAttributes('image', { size: k }).run()}>
                  {label}
                </button>
              ))}
              <input
                className="ed-capin"
                type="text"
                value={img.attrs.caption}
                placeholder="Kuvateksti (ei pakollinen)"
                aria-label="Kuvateksti"
                maxLength={300}
                onChange={(e) => editor.chain().updateAttributes('image', { caption: e.target.value }).run()}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && (e.preventDefault(), editor.commands.focus())}
              />
              <button className="tb" onClick={() => c().deleteSelection().run()}>Poista kuva</button>
            </div>
          ) : inTable ? (
            <div className="ed-sub">
              <span className="small muted">Taulukko:</span>
              <button className="tb" onClick={() => c().addRowAfter().run()}>+ rivi</button>
              <button className="tb" onClick={() => c().addColumnAfter().run()}>+ sarake</button>
              <button className="tb" onClick={() => c().deleteRow().run()}>− rivi</button>
              <button className="tb" onClick={() => c().deleteColumn().run()}>− sarake</button>
              <button className="tb" onClick={() => c().deleteTable().run()}>Poista taulukko</button>
            </div>
          ) : href ? (
            <div className="ed-sub">
              <span className="small muted">Linkki:</span>
              <a className="ed-href" href={href} target="_blank" rel="noopener noreferrer" title={href}>
                {href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} ↗
              </a>
              <button className="tb" onClick={openLink}>Muokkaa</button>
              <button className="tb" onClick={() => c().extendMarkRange('link').unsetLink().run()}>Poista linkki</button>
            </div>
          ) : null}
        </div>
      )}
      <BubbleMenu editor={editor} className={'ed-bubble' + (draft || link || ex ? ' off' : '')} shouldShow={showBubble}>
        {pal === 'ai' ? (
          <>
            <button className="tb ic" onMouseDown={keep} onClick={() => setPal(false)} aria-label="Takaisin" title="Takaisin">
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 4 6 9l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {AI_SEL.map(([k, label, hint]) => (
              <button key={k} className="tb card-btn" onMouseDown={keep} onClick={() => void runAi(k)} title={hint}>
                {label}
              </button>
            ))}
          </>
        ) : pal ? (
          <>
            <button className="tb ic" onMouseDown={keep} onClick={() => setPal(false)} aria-label="Takaisin" title="Takaisin">
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 4 6 9l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {COLORS.map(([k, label]) => (
              <button key={k} className={'tb sw' + on('highlight', { color: k })} onMouseDown={keep} onClick={() => (paint(k), setPal(false))} aria-label={`Korosta: ${label.toLowerCase()}`} title={label}>
                <mark data-color={k} />
              </button>
            ))}
            <button className="tb sw" onMouseDown={keep} onClick={() => (c().unsetHighlight().run(), setPal(false))} disabled={!hl} aria-label="Ei korostusta" title="Ei korostusta">
              <span className="nil" />
            </button>
          </>
        ) : (
          <>
            <button className={'tb b' + on('bold')} onMouseDown={keep} onClick={() => c().toggleBold().run()} aria-label="Lihavoi">B</button>
            <button className={'tb i' + on('italic')} onMouseDown={keep} onClick={() => c().toggleItalic().run()} aria-label="Kursiivi">I</button>
            <button className={'tb sw' + (hl ? ' on' : '')} onMouseDown={keep} onClick={() => paint(hl ?? lastHl)} aria-label={`Korosta: ${(COLORS.find(([k]) => k === (hl ?? lastHl))?.[1] ?? '').toLowerCase()}`} title="Korosta">
              <mark data-color={hl ?? lastHl} />
            </button>
            <button className="tb more" onMouseDown={keep} onClick={() => setPal(true)} aria-label="Muut korostusvärit" title="Muut värit">
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <i className="sep" />
            <button className="tb card-btn" onMouseDown={keep} onClick={openCard}>Tee kortti</button>
            {hasKey() && (
              <button className="tb card-btn ai-b" onMouseDown={keep} onClick={() => setPal('ai')} title="Selitä, selkeytä, tiivistä, korjaa kieli tai tee kortit – omalla avaimellasi">
                Tekoäly
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M3.5 2 6.5 5 3.5 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            )}
            {gapOk && (
              <button className="tb card-btn" onMouseDown={keep} onClick={gapCard} title="Valittu kohta piilotetaan lauseesta, ja kortissa se pitää muistaa">
                Aukkokortti
              </button>
            )}
          </>
        )}
      </BubbleMenu>
      {link && (
        <div
          className="ed-card ed-link"
          role="dialog"
          aria-label="Linkki verkkosivuun"
          style={cardPos(link, 170)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.preventDefault(), closeLink();
            if (e.key === 'Enter') e.preventDefault(), saveLink();
          }}
        >
          <label>
            <span className="small muted">Verkko-osoite</span>
            <input type="text" inputMode="url" autoFocus value={link.url} placeholder="esim. opetus.tv" onChange={(e) => setLink({ ...link, url: e.target.value, bad: false })} />
          </label>
          {link.bad && <p className="bad small">Osoite ei näytä verkkosivulta.</p>}
          <div className="row">
            <button className="btn main" disabled={!link.url.trim()} onClick={saveLink}>{link.old ? 'Tallenna' : 'Lisää linkki'}</button>
            <button className="btn ghost" onClick={closeLink}>Peruuta</button>
          </div>
        </div>
      )}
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
      <div className="ed-inkwrap">
        <EditorContent editor={editor} />
        {(pen || ink.strokes.length > 0) && <InkLayer ink={ink} pen={pen} onChange={setInk} />}
      </div>
      {!editor.isEmpty && count.words > 0 && (
        <p className="ed-count small muted" aria-live="off">
          {selCount && selCount.words > 0 ? (
            <>
              Maalattu {fiNum(selCount.words)} / {nWords(count.words)} · {fiNum(selCount.chars)} merkkiä ilman välilyöntejä
            </>
          ) : (
            <>
              {nWords(count.words)} · {fiNum(count.chars)} merkkiä ilman välilyöntejä · {readTime(count.words)}
            </>
          )}
        </p>
      )}
      {!page.deleted && (qNew.length > 0 || qChanged.length > 0) && (
        <div className="qc-bar">
          <button className="btn main" onMouseDown={(e) => e.preventDefault()} onClick={makeQuick} title="Rivit, joissa on ::, tulevat kortteiksi. Kysymys ennen merkkiä, vastaus sen jälkeen.">
            {qLabel}
          </button>
        </div>
      )}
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
      {ex && (
        <div className={'ed-card ed-ex' + (ex.whole ? ' whole' : '')} role="dialog" aria-label={AI_TITLE[ex.mode]} style={cardPos(ex, 300)} onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), closeEx())}>
          <div className="ed-ex-h">
            <span className="eyebrow">{AI_TITLE[ex.mode]}</span>
            {!ex.whole && <span className="small muted ed-ex-q">”{ex.quote.length > 90 ? ex.quote.slice(0, 90) + '…' : ex.quote}”</span>}
          </div>
          {ex.err ? (
            <p className="bad" role="alert">{ex.err}</p>
          ) : ex.cards ? (
            <>
              <p className="ed-ex-t" aria-live="polite">{ex.text}</p>
              {ex.cards.length > 0 && (
                <ol className="ed-ex-cards">
                  {ex.cards.map((c, i) => (
                    <li key={i}>
                      <MathText text={c.front} />
                      <MathText className="muted" text={c.back} />
                    </li>
                  ))}
                </ol>
              )}
            </>
          ) : ex.text ? (
            <MathText className="ed-ex-t" text={ex.text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^(\s*)[-*] /gm, '$1• ')} />
          ) : (
            <p className="muted ed-ex-wait" role="status">
              {ex.mode === 'selita' ? 'Tekoäly selittää…' : ex.mode === 'kortit' ? 'Tekoäly tekee kortteja…' : ex.mode === 'korjaa' ? 'Tekoäly tarkistaa kielen…' : ex.mode === 'tiivista' ? 'Tekoäly tiivistää…' : 'Tekoäly kirjoittaa selkeämmin…'}
            </p>
          )}
          <div className="row">
            {ex.text && !ex.err && (ex.mode === 'selita' ? (
              <>
                <button className="btn main" autoFocus onClick={exToNote}>Lisää muistiinpanoon</button>
                <button className="btn" onClick={exToCard}>Tee kortti</button>
              </>
            ) : ex.mode === 'kortit' ? (
              <>
                <button className="btn main" autoFocus onClick={() => (closeEx(), go(`sivu/${page.id}/kortit`))}>Näytä kortit</button>
                {ex.undo && <button className="btn" onClick={() => (ex.undo!(), toast('Kortit poistettu.'), closeEx())}>Kumoa</button>}
              </>
            ) : ex.whole ? (
              <button className="btn main" autoFocus onClick={() => exPut('alkuun')}>Lisää sivun alkuun</button>
            ) : (
              <>
                <button className="btn main" autoFocus onClick={() => exPut('korvaa')}>Korvaa teksti</button>
                <button className="btn" onClick={() => exPut('alle')}>Lisää alle</button>
              </>
            ))}
            {ex.err && <button className="btn" autoFocus onClick={() => (ex.whole ? runAi(ex.mode, true) : (editor.commands.setTextSelection({ from: ex.from, to: ex.to }), runAi(ex.mode)))}>Yritä uudelleen</button>}
            <button className="btn ghost" onClick={closeEx}>{ex.text ? 'Sulje' : 'Peruuta'}</button>
          </div>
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
