// Keskity-ajastin yläpalkissa: aika näkyy aina, napista avautuu ohjaus.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { useData } from '../lib/db';
import { chime, mmss, pauseFocus, resumeFocus, startFocus, stopFocus, tickFocus, useFocus } from '../lib/focus';
import { href } from '../lib/router';

const PH = { work: 'Keskity', break: 'Tauko', done: 'Tauko ohi' };

export function FocusChip() {
  const r = useFocus();
  const d = useData();
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!r) return;
    const step = () => {
      const t = Date.now();
      const ch = tickFocus(t);
      if (ch) {
        chime();
        toast(ch === 'break' ? '25 minuuttia tehty. Pidä 5 minuutin tauko.' : 'Tauko on ohi. Aloita uusi jakso, kun olet valmis.');
      }
      setNow(t);
    };
    step();
    const i = setInterval(step, 1000);
    return () => clearInterval(i);
  }, [r]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const c = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('keydown', k);
    addEventListener('pointerdown', c);
    return () => (removeEventListener('keydown', k), removeEventListener('pointerdown', c));
  }, [open]);
  const left = r ? (r.left ?? r.end - now) : 0;
  useEffect(() => {
    if (!r || r.phase === 'done') return;
    const prev = document.title;
    document.title = `${mmss(left)} ${PH[r.phase]} · Pöllö`;
    return () => void (document.title = prev);
  });
  if (!r) return null;
  const m = d?.modules.find((x) => x.id === r.moduleId);
  const paused = r.left !== undefined;
  const label = r.phase === 'done' ? PH.done : `${PH[r.phase]} ${mmss(left)}${paused ? ', tauotettu' : ''}`;
  return (
    <div className={'kt ' + r.phase + (paused ? ' paused' : '')} ref={box}>
      <button className="kt-chip" aria-expanded={open} aria-label={`Ajastin: ${label}`} onClick={() => setOpen(!open)}>
        <span className="kt-dot" aria-hidden="true" />
        <span className="kt-t">{r.phase === 'done' ? 'Tauko ohi' : mmss(left)}</span>
      </button>
      {open && (
        <div className="kt-pop" role="group" aria-label="Keskity-ajastin">
          <p className="eyebrow">{PH[r.phase]}{paused ? ' · tauolla' : ''}</p>
          {m && <a className="kt-mod" href={href(`moduuli/${m.id}`)} onClick={() => setOpen(false)}>{m.code} {m.name}</a>}
          <p className="small muted">
            {r.phase === 'work' ? '25 minuuttia keskittynyttä työtä. Aika tallentuu opiskeluajaksi.' : r.phase === 'break' ? 'Nouse, juo vettä, katso kauas. Uusi jakso alkaa tauon jälkeen.' : '25 minuuttia tallennettu.'}
          </p>
          <div className="row">
            {r.phase === 'done' || r.phase === 'break' ? (
              <button className="btn main" onClick={() => (startFocus(r.moduleId), setOpen(false))}>
                {r.phase === 'break' ? 'Ohita tauko' : 'Uusi 25 min'}
              </button>
            ) : (
              <button className="btn" onClick={() => (paused ? resumeFocus() : pauseFocus())}>
                {paused ? 'Jatka' : 'Pysäytä'}
              </button>
            )}
            <button
              className="btn ghost"
              onClick={() => {
                const work = r.phase === 'work';
                stopFocus();
                setOpen(false);
                if (work) toast('Ajastin lopetettu. Tehty aika tallentui, jos sitä oli vähintään minuutti.');
              }}
            >
              {r.phase === 'work' ? 'Lopeta' : 'Valmis'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
