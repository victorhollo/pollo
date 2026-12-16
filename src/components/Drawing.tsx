// Piirtoalue muistiinpanon sisällä: oma lohko, johon voi piirtää kynällä, tussilla ja kumilla.
import { Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { DrawBar, InkLayer, InkSvg, loadPen, parseInk, savePen, type Ink, type Pen } from './Ink';

/** Juuri lisätty piirtoalue aukeaa heti piirrettäväksi. */
let openNext = false;
const GROW = 0.25;

function DrawingView({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) {
  const ink = parseInk(node.attrs.ink);
  const h = ink.h ?? 0.5;
  const [pen, setPenRaw] = useState<Pen | null>(() => (openNext ? ((openNext = false), loadPen()) : null));
  const undo = useRef<Ink[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const setPen = (p: Pen) => (savePen(p), setPenRaw(p));
  const set = (next: Ink, undoable = true) => {
    if (undoable) undo.current = [...undo.current.slice(-49), ink];
    updateAttributes({ ink: JSON.stringify(next) });
  };
  useEffect(() => {
    if (!pen) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') (e.preventDefault(), setPenRaw(null));
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && undo.current.length) {
        e.preventDefault();
        e.stopPropagation();
        set(undo.current.pop()!, false);
      }
    };
    // pois piirtämästä, kun painetaan muualle
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Element) && setPenRaw(null);
    window.addEventListener('keydown', k, true);
    document.addEventListener('pointerdown', out, true);
    return () => (window.removeEventListener('keydown', k, true), document.removeEventListener('pointerdown', out, true));
  });
  return (
    <NodeViewWrapper className={'ed-draw' + (pen ? ' on' : '') + (selected ? ' sel' : '')} data-drag-handle="">
      <div ref={box} contentEditable={false}>
        {pen && (
          <div className="ed-draw-ui">
            <DrawBar pen={pen} setPen={setPen} canUndo={undo.current.length > 0} undo={() => set(undo.current.pop()!, false)} clear={ink.strokes.length ? () => set({ ...ink, strokes: [] }) : undefined} done={() => setPenRaw(null)} />
          </div>
        )}
        <div className="ed-draw-area" style={{ aspectRatio: `1 / ${h}` }}>
          {pen ? (
            <InkLayer ink={ink} pen={pen} onChange={set} />
          ) : (
            <button className="ed-draw-open" onClick={() => setPen(loadPen())} aria-label={ink.strokes.length ? 'Muokkaa piirrosta' : 'Piirrä tähän'}>
              <StaticInk ink={ink} />
              {!ink.strokes.length && <span className="ed-draw-hint">Piirrä tähän</span>}
            </button>
          )}
        </div>
        {pen && (
          <div className="ed-draw-foot">
            <button className="tb" onClick={() => set({ ...ink, h: Math.min(3.5, h + GROW) })}>Lisää tilaa</button>
            {h > 0.3 && <button className="tb" onClick={() => set({ ...ink, h: Math.max(0.25, h - GROW) })}>Vähemmän tilaa</button>}
            <button className="tb danger" onClick={deleteNode}>Poista piirros</button>
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
}

/** Piirros ilman piirtokerrosta: mitataan leveys ja näytetään viivat. */
function StaticInk({ ink }: { ink: Ink }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [s, setS] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setS({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <span ref={ref} className="ink">
      <InkSvg ink={ink} w={s.w} h={s.h} />
    </span>
  );
}

export const Drawing = Node.create({
  name: 'drawing',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes: () => ({
    ink: { default: '{"strokes":[],"h":0.5}', parseHTML: (el) => JSON.stringify(parseInk(el.getAttribute('data-ink'))) },
  }),
  parseHTML: () => [{ tag: 'div[data-type="piirros"]' }],
  renderHTML: ({ node }) => ['div', { 'data-type': 'piirros', 'data-ink': node.attrs.ink }],
  addNodeView: () => ReactNodeViewRenderer(DrawingView, { stopEvent: ({ event }) => !!(event.target as Element | null)?.closest?.('.ed-draw-ui, .ed-draw-foot, .ink.on') }),
});

/** Lisää tyhjän piirtoalueen kursorin kohdalle ja avaa sen piirrettäväksi. */
export function insertDrawing(e: import('@tiptap/core').Editor) {
  openNext = true;
  e.chain().focus().insertContent({ type: 'drawing' }).run();
}
