// Muistiinpanoeditori (TipTap). Tallentuu itsestään, / avaa lisäysvalikon, maalattu teksti saa pikavalikon.
import { Extension, mergeAttributes, Node, type Editor as TEditor, type Range } from '@tiptap/core';
import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details';
import Highlight from '@tiptap/extension-highlight';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';
import { useEffect, useRef, useState } from 'react';
import { updatePage, type Page } from '../lib/db';
import { noteHtml } from '../lib/note';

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
  { key: 'viiva', label: 'Viiva', hint: 'Erottaa osat', run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

type Menu = { items: Item[]; sel: number; x: number; y: number; top: number; pick: (i: Item) => void } | null;
let setMenuOut: (m: Menu) => void = () => {};

const Slash = Extension.create({
  name: 'slash',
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
        char: '/',
        items: ({ query }) => ITEMS.filter((i) => norm(i.label).includes(norm(query)) || i.key.startsWith(norm(query))),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => ({
          onStart: show,
          onUpdate: show,
          onExit: () => ((cur = null), paint()),
          onKeyDown: ({ event }) => {
            const p = cur;
            if (!p?.items.length) return false;
            const n = p.items.length;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') return (sel = (sel + (event.key === 'ArrowDown' ? 1 : n - 1)) % n), paint(), true;
            if (event.key === 'Enter' || event.key === 'Tab') return p.command(p.items[sel]), true;
            if (event.key === 'Escape') return (cur = null), paint(), true;
            return false;
          },
        }),
      }),
    ];
  },
});

const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }),
  Mark,
  Callout,
  Details.configure({ persist: true }),
  DetailsSummary,
  DetailsContent,
  TableKit.configure({ table: { resizable: false } }),
  Placeholder.configure({
    includeChildren: true,
    placeholder: ({ node, editor }) =>
      node.type.name === 'detailsSummary' ? 'Osion otsikko' : node.type.name === 'heading' ? 'Otsikko' : editor.isEmpty ? 'Kirjoita muistiinpanoja. / avaa valikon: otsikot, laatikot, taulukot…' : '',
  }),
  Slash,
];

const menuPos = (m: NonNullable<Menu>) => {
  const h = Math.min(320, m.items.length * 52 + 12);
  return { left: Math.max(8, Math.min(m.x, innerWidth - 288)), top: m.y + 8 + h <= innerHeight ? m.y + 8 : Math.max(8, m.top - 8 - h) };
};
const bubbleShow = ({ editor, from, to }: { editor: TEditor; from: number; to: number }) => from !== to && editor.isEditable && !editor.isActive('table');

/* ---------- editori ---------- */

export default function Editor({ page }: { page: Page }) {
  const saved = useRef(page.body);
  const timer = useRef<number | undefined>(undefined);
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  const [menu, setMenu] = useState<Menu>(null);
  setMenuOut = setMenu;

  const editor = useEditor({
    extensions,
    content: noteHtml(page.body),
    editable: !page.deleted,
    autofocus: !page.body.trim() && !page.deleted ? 'start' : false,
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { class: 'ed-doc', 'aria-label': 'Muistiinpano', role: 'textbox', 'aria-multiline': 'true' } },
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

  useEffect(() => void (editor && editor.isEditable === !!page.deleted && editor.setEditable(!page.deleted, false)), [editor, page.deleted]);

  if (!editor) return null;
  const on = (name: string, attrs?: Record<string, unknown>) => (editor.isActive(name, attrs) ? ' on' : '');
  const c = () => editor.chain().focus();
  const inTable = editor.isActive('table');
  return (
    <div className="ed" onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 's' && (e.preventDefault(), flush())}>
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
      <BubbleMenu editor={editor} className="ed-bubble" shouldShow={bubbleShow}>
        <button className={'tb b' + on('bold')} onClick={() => c().toggleBold().run()} aria-label="Lihavoi">B</button>
        <button className={'tb i' + on('italic')} onClick={() => c().toggleItalic().run()} aria-label="Kursiivi">I</button>
        {COLORS.map(([k, label]) => (
          <button key={k} className={'tb sw' + on('highlight', { color: k })} onClick={() => c().toggleHighlight({ color: k }).run()} aria-label={`Korosta: ${label.toLowerCase()}`}>
            <mark data-color={k} />
          </button>
        ))}
      </BubbleMenu>
      <EditorContent editor={editor} />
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
