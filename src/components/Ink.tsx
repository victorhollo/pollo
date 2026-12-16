// Käsin piirtäminen: kynä, korostustussi ja kumi. Viivat tallentuvat suhteessa leveyteen (x / leveys, y / leveys),
// joten piirros pysyy kohdallaan, kun ikkunan koko muuttuu. Hiiri, kosketus ja kynä; kynää käytettäessä kämmen ei piirrä.
import { getStroke } from 'perfect-freehand';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPE } from 'react';

export type Tool = 'kyna' | 'tussi' | 'kumi';
export interface Stroke {
  t: 'kyna' | 'tussi';
  c: string; // värin nimi
  s: number; // paksuus suhteessa leveyteen
  p: number[]; // x, y, paine, x, y, paine …
}
export interface Ink {
  strokes: Stroke[];
  /** piirtoalueen korkeus suhteessa leveyteen (vain piirtoalueessa) */
  h?: number;
}
export interface Pen {
  tool: Tool;
  kyna: string;
  tussi: string;
  size: 0 | 1 | 2;
}

export const PEN_COLORS: [string, string, string][] = [
  ['muste', '#003249', 'Muste'],
  ['puna', '#AD343E', 'Punainen'],
  ['sini', '#1F5FA6', 'Sininen'],
  ['vihrea', '#2F7D4A', 'Vihreä'],
  ['oranssi', '#D9561A', 'Oranssi'],
];
export const MARKER_COLORS: [string, string, string][] = [
  ['keltainen', '#FFD43B', 'Keltainen'],
  ['vihrea', '#8EDB7E', 'Vihreä'],
  ['sini', '#8EC5F2', 'Sininen'],
  ['pinkki', '#F4A0C0', 'Pinkki'],
  ['oranssi', '#FFB27A', 'Oranssi'],
];
const REF = 680; // paksuudet on mitoitettu tämän levyiselle sivulle
const SIZES = { kyna: [1.6, 2.6, 4.2], tussi: [12, 18, 26] };
export const sizeOf = (t: 'kyna' | 'tussi', i: number) => SIZES[t][i] / REF;
const colorOf = (s: Stroke) => (s.t === 'kyna' ? PEN_COLORS : MARKER_COLORS).find(([k]) => k === s.c)?.[1] ?? '#003249';
export const DEFAULT_PEN: Pen = { tool: 'kyna', kyna: 'muste', tussi: 'keltainen', size: 1 };

/** Viivan ääriviiva SVG-poluksi. */
export function strokePath(s: Stroke, w: number): string {
  const pts: number[][] = [];
  for (let i = 0; i < s.p.length; i += 3) pts.push([s.p[i] * w, s.p[i + 1] * w, s.p[i + 2]]);
  const pressure = s.p.some((v, i) => i % 3 === 2 && v !== 0.5);
  const o = getStroke(pts, {
    size: Math.max(1, s.s * w),
    thinning: s.t === 'kyna' ? 0.5 : 0,
    smoothing: 0.6,
    streamline: s.t === 'kyna' ? 0.4 : 0.55,
    simulatePressure: s.t === 'kyna' && !pressure,
    start: { cap: true },
    end: { cap: true },
  });
  if (!o.length) return '';
  let d = `M${o[0][0].toFixed(1)} ${o[0][1].toFixed(1)}Q`;
  for (let i = 0; i < o.length; i++) {
    const [x0, y0] = o[i];
    const [x1, y1] = o[(i + 1) % o.length];
    d += `${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)} `;
  }
  return d + 'Z';
}

/** Piirretyt viivat. Tussit alle (kuin tussi paperilla), kynät päälle. */
export function InkSvg({ ink, w, h }: { ink: Ink; w: number; h: number }) {
  if (!w) return null;
  const tussi = ink.strokes.filter((s) => s.t === 'tussi');
  const kyna = ink.strokes.filter((s) => s.t === 'kyna');
  return (
    <svg className="ink-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <g style={{ mixBlendMode: 'multiply' }} opacity={0.55}>
        {tussi.map((s, i) => (
          <path key={i} d={strokePath(s, w)} fill={colorOf(s)} />
        ))}
      </g>
      {kyna.map((s, i) => (
        <path key={i} d={strokePath(s, w)} fill={colorOf(s)} />
      ))}
    </svg>
  );
}

/** Mitataan elementin koko (leveys ja korkeus). */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Lähin etäisyys pisteestä viivan pisteisiin (suhteellisina). */
const near = (s: Stroke, x: number, y: number, r: number) => {
  const rr = (r + s.s / 2) ** 2;
  for (let i = 0; i < s.p.length; i += 3) if ((s.p[i] - x) ** 2 + (s.p[i + 1] - y) ** 2 < rr) return true;
  return false;
};

/**
 * Piirtokerros: koko alueen päällä. Kun `pen` on null, kerros vain näyttää viivat eikä ota painalluksia.
 * Kosketuksessa kaksi sormea vierittää sivua; jos kynä on havaittu, sormi ei piirrä (kämmen saa levätä näytöllä).
 */
export function InkLayer({ ink, pen, onChange, className = '' }: { ink: Ink; pen: Pen | null; onChange: (ink: Ink) => void; className?: string }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [cur, setCur] = useState<Stroke | null>(null);
  const live = useRef<{ id: number; s: Stroke } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const penSeen = useRef(false);
  const erased = useRef<Ink | null>(null);
  const inkRef = useRef(ink);
  inkRef.current = ink;
  useEffect(() => {
    if (!pen) (live.current = null), setCur(null);
  }, [pen]);

  const pos = (e: RPE) => {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width, e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5];
  };
  const erase = (x: number, y: number) => {
    const base = erased.current ?? inkRef.current;
    const keep = base.strokes.filter((s) => !near(s, x, y, 10 / REF));
    if (keep.length !== base.strokes.length) {
      erased.current = { ...base, strokes: keep };
      onChange(erased.current);
    }
  };
  const down = (e: RPE<HTMLDivElement>) => {
    if (!pen || e.button > 0) return;
    if (e.pointerType === 'pen') penSeen.current = true;
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // toinen sormi: ei piirretä, vieritetään
      if (touches.current.size > 1 || penSeen.current) {
        if (live.current) (live.current = null), setCur(null);
        return;
      }
    }
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ei aktiivista osoitinta */ }
    const [x, y, p] = pos(e);
    if (pen.tool === 'kumi') {
      erased.current = null;
      live.current = { id: e.pointerId, s: { t: 'kyna', c: '', s: 0, p: [] } };
      erase(x, y);
      return;
    }
    const s: Stroke = { t: pen.tool, c: pen[pen.tool], s: sizeOf(pen.tool, pen.size), p: [x, y, p] };
    live.current = { id: e.pointerId, s };
    setCur({ ...s });
  };
  const move = (e: RPE<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId) && (touches.current.size > 1 || penSeen.current)) {
      // vieritys sormilla: liikkeen keskiarvo
      const was = touches.current.get(e.pointerId)!;
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      window.scrollBy(0, (was.y - e.clientY) / touches.current.size);
      return;
    }
    const l = live.current;
    if (!l || l.id !== e.pointerId || !pen) return;
    const evs = (e.nativeEvent.getCoalescedEvents?.() ?? []).length ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent];
    for (const ev of evs) {
      const [x, y, p] = pos(ev as unknown as RPE);
      if (pen.tool === 'kumi') erase(x, y);
      else l.s.p.push(x, y, p);
    }
    if (pen.tool !== 'kumi') setCur({ ...l.s, p: [...l.s.p] });
  };
  const up = (e: RPE<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    const l = live.current;
    if (!l || l.id !== e.pointerId) return;
    live.current = null;
    setCur(null);
    if (pen?.tool === 'kumi') {
      erased.current = null;
      return;
    }
    // pelkkä napautus jättää pisteen
    if (l.s.p.length === 3) l.s.p.push(l.s.p[0] + 0.0005, l.s.p[1] + 0.0005, l.s.p[2]);
    onChange({ ...inkRef.current, strokes: [...inkRef.current.strokes, l.s] });
  };
  const shown = cur ? { ...ink, strokes: [...ink.strokes, cur] } : ink;
  return (
    <div
      ref={ref}
      className={'ink' + (pen ? ' on ' + pen.tool : '') + (className ? ' ' + className : '')}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <InkSvg ink={shown} w={w} h={h} />
    </div>
  );
}

const PenIco = ({ tool }: { tool: Tool }) =>
  tool === 'kyna' ? (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l1-4 8.5-8.5a2.1 2.1 0 0 1 3 3L8 15l-4 1z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>
  ) : tool === 'tussi' ? (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 13.5 12.5 6l3 3L8 16.5H5z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="M3 18h7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".45" /></svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m8.5 16.5-4-4a1.4 1.4 0 0 1 0-2L11 4a1.4 1.4 0 0 1 2 0l4 4a1.4 1.4 0 0 1 0 2l-6.5 6.5zM7 8l6 6M8.5 16.5H17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" /></svg>
  );

/** Piirtotyökalut: kynä, tussi, kumi, värit, paksuus, kumoa, tyhjennä ja valmis. */
export function DrawBar({ pen, setPen, canUndo, undo, clear, done }: { pen: Pen; setPen: (p: Pen) => void; canUndo: boolean; undo: () => void; clear?: () => void; done: () => void }) {
  const t = pen.tool === 'kumi' ? null : pen.tool;
  const colors = t === 'tussi' ? MARKER_COLORS : PEN_COLORS;
  return (
    <div className="drawbar" role="toolbar" aria-label="Piirtotyökalut">
      <div className="db-tools" role="group" aria-label="Työkalu">
        {([['kyna', 'Kynä'], ['tussi', 'Korostustussi'], ['kumi', 'Kumi']] as const).map(([k, label]) => (
          <button key={k} className={'tb db-t' + (pen.tool === k ? ' on' : '')} aria-pressed={pen.tool === k} onClick={() => setPen({ ...pen, tool: k })} title={label} aria-label={label}>
            <PenIco tool={k} />
            <span className="db-l">{label === 'Korostustussi' ? 'Tussi' : label}</span>
          </button>
        ))}
      </div>
      {t && (
        <>
          <i className="sep" />
          <div className="db-cols" role="radiogroup" aria-label="Väri">
            {colors.map(([k, hex, label]) => (
              <button key={k} role="radio" aria-checked={pen[t] === k} className={'db-c' + (t === 'tussi' ? ' m' : '')} style={{ '--c': hex } as React.CSSProperties} onClick={() => setPen({ ...pen, [t]: k })} title={label} aria-label={label} />
            ))}
          </div>
          <i className="sep" />
          <div className="db-sizes" role="radiogroup" aria-label="Paksuus">
            {([0, 1, 2] as const).map((i) => (
              <button key={i} role="radio" aria-checked={pen.size === i} className="db-s" onClick={() => setPen({ ...pen, size: i })} title={['Ohut', 'Keski', 'Paksu'][i]} aria-label={['Ohut', 'Keski', 'Paksu'][i]}>
                <i style={{ height: t === 'tussi' ? 4 + i * 3 : 2 + i * 1.5 }} />
              </button>
            ))}
          </div>
        </>
      )}
      <span className="db-end">
        <button className="tb ic" onClick={undo} disabled={!canUndo} aria-label="Kumoa viiva" title="Kumoa viiva (Ctrl+Z)">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5 3.5 9l4 4M4 9h7.5a4.5 4.5 0 0 1 0 9H9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {clear && (
          <button className="tb" onClick={clear}>
            Tyhjennä
          </button>
        )}
        <button className="tb db-done" onClick={done}>
          Valmis
        </button>
      </span>
    </div>
  );
}

/** Viimeksi käytetty kynä muistiin. */
export function loadPen(): Pen {
  try {
    return { ...DEFAULT_PEN, ...JSON.parse(localStorage.getItem('pollo.pen') ?? '{}') };
  } catch {
    return DEFAULT_PEN;
  }
}
export const savePen = (p: Pen) => localStorage.setItem('pollo.pen', JSON.stringify(p));

/** Piirros tarkistettuna: vain numerot ja tunnetut värit kelpaavat (tieto voi tulla varmuuskopiosta). */
export function parseInk(v: unknown): Ink {
  let o: unknown = v;
  if (typeof v === 'string') {
    try {
      o = JSON.parse(v);
    } catch {
      o = null;
    }
  }
  const x = o as Partial<Ink> | null;
  const strokes = Array.isArray(x?.strokes)
    ? x.strokes.filter((s) => s && (s.t === 'kyna' || s.t === 'tussi') && typeof s.c === 'string' && typeof s.s === 'number' && Array.isArray(s.p) && s.p.every((n) => typeof n === 'number' && isFinite(n)))
    : [];
  const h = typeof x?.h === 'number' && x.h > 0.1 && x.h < 4 ? x.h : undefined;
  return h ? { strokes, h } : { strokes };
}

/** Piirros valmiiksi SVG-tekstinä (luku- ja tulostusnäkymä). */
export function inkSvgString(ink: Ink, w = 680): string {
  const h = Math.round((ink.h ?? 0.5) * w);
  const path = (s: Stroke) => `<path d="${strokePath(s, w)}" fill="${colorOf(s)}"/>`;
  return (
    `<svg class="ink-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Piirros">` +
    `<g style="mix-blend-mode:multiply" opacity="0.55">${ink.strokes.filter((s) => s.t === 'tussi').map(path).join('')}</g>` +
    ink.strokes.filter((s) => s.t === 'kyna').map(path).join('') +
    '</svg>'
  );
}
