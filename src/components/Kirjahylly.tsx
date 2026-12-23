// Opinnot: jokainen suoritettu moduuli on kirja hyllyssä. Napautus vetää kirjan esiin. Ilman 3D:tä samat kirjat näkyvät litteinä.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Data } from '../lib/db';
import { calm, hasGL, onSeen } from '../lib/morph';
import { jaksoNum, modInfos } from '../lib/opinnot';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import type { Kirja } from '../three/kirjat';

const PAINT = [['#003249', '#FFFFFF'], ['#437577', '#FFFFFF'], ['#C3D5DD', '#003249'], ['#2B5E78', '#FFFFFF'], ['#A9CDDA', '#003249'], ['#F4F6F8', '#003249']];
const PAD = 20, HEAD = 40, TALL = 148, GAP = 3;
const tall = (id: string) => TALL - [0, 20, 7, 28, 13][[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % 5];

export function Kirjahylly({ d }: { d: Data }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState('');
  const list = useMemo(() => {
    const paint = new Map(d.subjects.map((s, i) => [s.id, PAINT[i % PAINT.length]]));
    return modInfos(d)
      .filter((x) => x.tila === 'suoritettu')
      .sort((a, b) => (b.m.jakso ? jaksoNum(b.m.jakso) : 0) - (a.m.jakso ? jaksoNum(a.m.jakso) : 0) || a.m.code.localeCompare(b.m.code, 'fi'))
      .map((x) => ({ ...x, paint: paint.get(x.m.subjectId) ?? PAINT[0], w: 30 + x.op * 6, h: tall(x.m.id) }));
  }, [d.modules, d.subjects]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [list.length > 0]);

  const rows: (typeof list)[] = [];
  let x = Infinity;
  for (const b of list) {
    if (x + b.w > w - PAD) rows.push([]), (x = PAD);
    rows[rows.length - 1].push(b);
    x += b.w + GAP;
  }
  const max = w < 560 ? 3 : 2, shown = all ? rows : rows.slice(0, max), n = shown.reduce((s, r) => s + r.length, 0);
  const rowH = HEAD + TALL + 10, height = shown.length * rowH + 12;
  const key = `${w}|${shown.map((r) => r.map((b) => `${b.m.id}${b.m.grade}${b.op}${b.m.code}${b.m.name}`).join()).join('/')}`;

  const api = useRef<{ pick(i: number): void; stop(): void } | null>(null);
  const before = useRef(0); // montako kirjaa on jo laskeutunut hyllyyn
  const flat = useRef(false);
  const pick = shown.flat().findIndex((b) => b.m.id === open);
  const now = useRef(pick);
  now.current = pick;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !w || !n || flat.current || calm() || !hasGL()) return;
    const old = before.current;
    let off = false, late = 0;
    const plain = () => ((off = flat.current = true), delete el.dataset.kh);
    if (!old) el.dataset.kh = 'wait';
    const books: Kirja[] = [], shelves = shown.map((_, r) => (r + 1) * rowH - 10);
    shown.forEach((r, i) => {
      let at = PAD;
      for (const b of r) {
        books.push({ code: b.m.code, name: b.m.name, grade: String(b.m.grade ?? ''), op: `${b.op} op`, color: b.paint[0], ink: b.paint[1], x: at, y: shelves[i] - b.h, w: b.w, h: b.h });
        at += b.w + GAP;
      }
    });
    const go = () => {
      if (!old) late = window.setTimeout(plain, 2200);
      Promise.all([import('../three/kirjat'), document.fonts?.ready])
        .then(([m]) => {
          clearTimeout(late);
          if (off) return;
          api.current = m.hylly(el, books, shelves, old, () => {});
          before.current = n;
          el.dataset.kh = 'on';
          if (now.current >= 0) api.current.pick(now.current);
        })
        .catch(plain);
    };
    const unsee = old ? (go(), () => {}) : onSeen(el, go);
    return () => {
      off = true;
      clearTimeout(late);
      unsee();
      api.current?.stop();
      api.current = null;
    };
  }, [key]);
  useEffect(() => api.current?.pick(pick), [pick]);

  if (!list.length) return null;
  const sel = shown.flat()[pick];
  return (
    <section className="card ti-sec" aria-labelledby="op-ki">
      <div className="ti-head">
        <h2 id="op-ki">Kirjahylly</h2>
        <span className="small muted">{plural(list.length, 'suoritettu moduuli', 'suoritettua moduulia')}, uusimmat ensin. Kirjan paksuus kertoo opintopisteet.</span>
      </div>
      <div className="kh" ref={box} style={{ height }}>
        {shown.map((r, i) => (
          <div className="kh-r" key={i} style={{ height: rowH }}>
            {r.map((b) => (
              <button
                key={b.m.id}
                className="kh-k"
                aria-pressed={open === b.m.id}
                aria-label={`${b.m.code} ${b.m.name}, arvosana ${b.m.grade}, ${b.op} opintopistettä`}
                style={{ width: b.w, height: b.h, '--c': b.paint[0], '--t': b.paint[1] } as CSSProperties}
                onClick={() => setOpen(open === b.m.id ? '' : b.m.id)}
              >
                <span>{b.m.code}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="kh-i" aria-live="polite">
        {sel ? (
          <>
            <span>
              <b>{sel.m.code}</b> {sel.m.name} <span className="muted">· arvosana {sel.m.grade} · {sel.op} op</span>
            </span>
            <a className="btn ghost" href={href(`moduuli/${sel.m.id}`)}>Avaa moduuli</a>
          </>
        ) : (
          <span className="muted">Napauta kirjaa, niin se tulee esiin.</span>
        )}
        {rows.length > max && (
          <button className="btn ghost kh-all" onClick={() => setAll(!all)}>{all ? 'Näytä vähemmän' : `Näytä kaikki (${list.length})`}</button>
        )}
      </div>
    </section>
  );
}
