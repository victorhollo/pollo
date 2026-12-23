// Kuvan peittokortit: kuva, jonka päälle piirretään laatikoita. Jokaisesta laatikosta tulee kortti:
// kertauksessa kaikki laatikot ovat peitossa ja kysytty kohta on merkitty kysymysmerkillä.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { putOcclusion, useData, type Card } from '../lib/db';
import { bigEnough, fromPoints, groupItems, moveBox, resizeBox, type Box, type OccItem } from '../lib/occlusion';
import { plural } from '../lib/stats';
import { CardImg, pickImage, saveImage } from './CardImg';
import { Ikoni } from './Ikoni';

const pct = (b: Box) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });

/** Peittokortin kuva. reveal = vastaus näkyy: kysytty laatikko aukeaa, muut pysyvät peitossa. */
export function OccImg({ card, reveal, thumb }: { card: Card; reveal?: boolean; thumb?: boolean }) {
  const o = card.occ!;
  const alt = reveal ? `Kuva: ${o.t || 'peittokortti'}. Kysytty kohta on paljastettu.` : `Kuva: ${o.t || 'peittokortti'}, ${plural(o.boxes.length, 'peitetty kohta', 'peitettyä kohtaa')}. Kysytty kohta on merkitty kysymysmerkillä.`;
  return (
    <span className={'occ-img' + (thumb ? ' thumb' : '')}>
      <CardImg id={card.img!} className="occ-pic" alt={alt} />
      {o.boxes.map((b, i) =>
        i === o.i ? (
          <span key={i} className={'occ-box tgt' + (reveal ? ' open' : '')} style={pct(b)} aria-hidden="true">
            {!reveal && !thumb && '?'}
          </span>
        ) : (
          <span key={i} className="occ-box" style={pct(b)} aria-hidden="true" />
        ),
      )}
    </span>
  );
}

type Drag = { mode: 'draw' | 'move' | 'size'; i: number; x: number; y: number; orig: Box; id: number };

/** Editori: g = olemassa oleva ryhmä (muokkaus), muuten uusi. */
export function OccEditor({ pageId, g, onClose }: { pageId: string; g?: string; onClose: () => void }) {
  const d = useData()!;
  const [init] = useState(() => (g ? groupItems(d.cards, g) : { img: undefined, title: '', items: [] as OccItem[] }));
  const [img, setImg] = useState<string | null>(init.img ?? null);
  const [title, setTitle] = useState(init.title);
  const [items, setItems] = useState<OccItem[]>(init.items);
  const [sel, setSel] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const focusLabel = useRef<number | null>(null);
  const root = useRef<HTMLElement>(null);
  // muokkaus avataan korttilistasta: editori näkyviin
  useEffect(() => {
    if (g) root.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [g]);

  // Liitä kuva (Ctrl+V) mihin tahansa editorin ollessa auki, kun kursori ei ole tekstikentässä.
  useEffect(() => {
    const on = async (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.items ?? [])].find((x) => x.kind === 'file' && x.type.startsWith('image/'))?.getAsFile();
      if (!f) return;
      e.preventDefault();
      const id = await saveImage(f);
      if (id) setImg(id);
    };
    document.addEventListener('paste', on);
    return () => document.removeEventListener('paste', on);
  }, []);
  useEffect(() => {
    if (focusLabel.current === null) return;
    document.getElementById(`occ-l${focusLabel.current}`)?.focus();
    focusLabel.current = null;
  });

  const setBox = (i: number, box: Box) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, box } : x)));
  const remove = (i: number) => {
    setItems((xs) => xs.filter((_, j) => j !== i));
    setSel(null);
  };
  const point = (e: React.PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    const p = point(e);
    const bi = t.closest<HTMLElement>('[data-i]');
    e.preventDefault();
    stage.current!.setPointerCapture(e.pointerId);
    if (bi) {
      const i = Number(bi.dataset.i);
      setSel(i);
      bi.focus();
      drag.current = { mode: t.classList.contains('occ-h') ? 'size' : 'move', i, ...p, orig: items[i].box, id: e.pointerId };
    } else {
      const box = fromPoints(p.x, p.y, p.x, p.y);
      drag.current = { mode: 'draw', i: items.length, ...p, orig: box, id: e.pointerId };
      setItems((xs) => [...xs, { box, label: '' }]);
      setSel(items.length);
    }
  };
  const move = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const p = point(e);
    if (g.mode === 'draw') setBox(g.i, fromPoints(g.x, g.y, p.x, p.y));
    else if (g.mode === 'move') setBox(g.i, moveBox(g.orig, p.x - g.x, p.y - g.y));
    else setBox(g.i, resizeBox(g.orig, p.x - g.x, p.y - g.y));
  };
  const up = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    if (g.mode !== 'draw') return;
    const b = items[g.i]?.box;
    if (!b || !bigEnough(b)) return remove(g.i);
    requestAnimationFrame(() => document.getElementById(`occ-l${g.i}`)?.focus());
  };
  const addBox = () => {
    const n = items.length;
    const box = moveBox({ x: 0.35, y: 0.42, w: 0.3, h: 0.1 }, ((n % 4) - 1.5) * 0.06, ((n % 5) - 2) * 0.08);
    setItems((xs) => [...xs, { box, label: '' }]);
    setSel(n);
    focusLabel.current = n;
  };
  /** Nuolet siirtävät laatikkoa, vaihto + nuolet muuttavat kokoa, Delete poistaa. */
  const boxKey = (i: number) => (e: React.KeyboardEvent) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (k) {
      e.preventDefault();
      const s = 0.01;
      setBox(i, e.shiftKey ? resizeBox(items[i].box, k[0] * s, k[1] * s) : moveBox(items[i].box, k[0] * s, k[1] * s));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(i);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById(`occ-l${i}`)?.focus();
    }
  };

  const unnamed = items.filter((x) => !x.label.trim()).length;
  const can = !!img && items.length > 0 && unnamed === 0;
  const save = () => {
    if (!can) return;
    const r = putOcclusion(pageId, img!, title, items, g);
    const msg = g ? `Peittokortit tallennettu${r.added ? `, ${r.added} uutta` : ''}${r.removed ? `, ${r.removed} poistettu` : ''}.` : `${plural(r.n, 'peittokortti', 'peittokorttia')} tehty.`;
    toast(msg, { label: 'Kumoa', run: r.undo });
    onClose();
  };
  const removeAll = () => {
    const r = putOcclusion(pageId, img ?? '', title, [], g);
    toast(`${plural(r.removed, 'peittokortti', 'peittokorttia')} poistettu.`, { label: 'Kumoa', run: r.undo });
    onClose();
  };
  const drop = async (e: React.DragEvent) => {
    const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
    if (!f) return;
    e.preventDefault();
    const id = await saveImage(f);
    if (id) setImg(id);
  };

  return (
    <section ref={root} className="card stack occ-ed" aria-labelledby="occ-h">
      <div className="spread">
        <h3 id="occ-h">{g ? 'Muokkaa peittokortteja' : 'Kuvan peittokortit'}</h3>
        {img && (
          <button className="btn ghost" onClick={() => pickImage((id) => id && setImg(id))}>
            Vaihda kuva
          </button>
        )}
      </div>
      {!img ? (
        <div className="occ-drop" onDragOver={(e) => e.preventDefault()} onDrop={drop}>
          <p>Valitse kuva, jossa on nimettäviä kohtia: kartta, kaavio, solu tai kirjan kuva.</p>
          <button className="btn main" onClick={() => pickImage(setImg)}>
            Valitse kuva
          </button>
          <p className="small muted">tai liitä kuva (Ctrl+V) tai vedä se tähän</p>
        </div>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            Piirrä laatikko vetämällä jokaisen nimen tai kohdan päälle. Jokaisesta laatikosta tulee kortti. Laatikkoa voi siirtää vetämällä ja kokoa muuttaa kulmasta.
          </p>
          <div className="occ-wrap">
            <div ref={stage} className="occ-img edit" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
              <CardImg id={img} className="occ-pic" alt={`Kuva, jossa ${plural(items.length, 'laatikko', 'laatikkoa')}`} />
              {items.map((x, i) => (
                <button
                  key={i}
                  type="button"
                  data-i={i}
                  className={'occ-box ed' + (sel === i ? ' sel' : '') + (x.label.trim() ? '' : ' empty')}
                  style={pct(x.box)}
                  aria-label={`Laatikko ${i + 1}${x.label.trim() ? `: ${x.label.trim()}` : ', nimeämättä'}. Nuolet siirtävät, vaihto ja nuolet muuttavat kokoa, Delete poistaa.`}
                  onFocus={() => setSel(i)}
                  onKeyDown={boxKey(i)}
                >
                  <span className="occ-n">{i + 1}</span>
                  <span className="occ-h" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
          <label className="stack occ-title" style={{ gap: 4 }}>
            <span className="small">Kuvan nimi</span>
            <input type="text" value={title} placeholder="Esim. Solun osat" onChange={(e) => setTitle(e.target.value)} />
          </label>
          {items.length > 0 ? (
            <ol className="occ-list" aria-label="Laatikot">
              {items.map((x, i) => (
                <li key={i} className={sel === i ? 'sel' : ''}>
                  <span className="occ-n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <input
                    id={`occ-l${i}`}
                    type="text"
                    aria-label={`Laatikko ${i + 1}: mitä sen alla on?`}
                    placeholder="Mitä laatikon alla on?"
                    value={x.label}
                    onFocus={() => setSel(i)}
                    onChange={(e) => setItems((xs) => xs.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      e.preventDefault();
                      const next = document.getElementById(`occ-l${i + 1}`);
                      if (next) next.focus();
                      else save();
                    }}
                  />
                  <button className="btn ghost occ-x" aria-label={`Poista laatikko ${i + 1}`} onClick={() => remove(i)}>
                    <Ikoni n="sulje" />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              Ei vielä laatikoita.
            </p>
          )}
        </>
      )}
      <div className="row">
        <button className="btn main" disabled={!can} onClick={save}>
          {g ? 'Tallenna' : items.length ? `Tee ${plural(items.length, 'kortti', 'korttia')}` : 'Tee kortit'}
        </button>
        {img && (
          <button className="btn" onClick={addBox}>
            Lisää laatikko
          </button>
        )}
        <button className="btn ghost" onClick={onClose}>
          Peruuta
        </button>
        {g && (
          <button className="btn ghost occ-del" onClick={removeAll}>
            Poista kaikki
          </button>
        )}
        {img && items.length > 0 && unnamed > 0 && (
          <span className="small muted" role="status">
            Nimeä vielä {plural(unnamed, 'laatikko', 'laatikkoa')}.
          </span>
        )}
      </div>
    </section>
  );
}
