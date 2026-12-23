// Keskity-ajastin yläpalkissa: aika näkyy aina, napista avautuu ohjaus.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from '../App';
import { useData } from '../lib/db';
import { BREAK, chime, mmss, pauseFocus, resumeFocus, startFocus, stopFocus, tickFocus, useFocus, WORK } from '../lib/focus';
import { useDialog } from '../lib/dialog';
import { href } from '../lib/router';
import { Kuu, Owl3D, type OwlMood } from './Owl';

/** Koko näytön näkymä: iso kuu, pöllö ja aika. Näyttö pysyy päällä niin kauan kuin tämä on auki. */
function Yo({ share, mood, time, title, sub, children, onClose }: { share: number; mood: OwlMood; time: string; title: string; sub?: string; children: React.ReactNode; onClose: () => void }) {
  const dlg = useDialog<HTMLDivElement>(onClose);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, off = false;
    const hold = () => void (document.hidden || navigator.wakeLock?.request('screen').then((l) => (off ? void l.release() : (lock = l))).catch(() => {}));
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      off = true;
      void lock?.release();
      document.removeEventListener('visibilitychange', hold);
    };
  }, []);
  return createPortal(
    <div
      className="kyo"
      {...dlg}
      aria-label="Keskity-ajastin koko näytöllä"
    >
      <Owl3D mood={mood} kuu={{ share, foot: 210 }} />
      <div className="kyo-t">
        <p className="kyo-h">{title}</p>
        <p className="num kyo-n" role="timer">{time}</p>
        {sub && <p className="kyo-s">{sub}</p>}
      </div>
      <div className="row kyo-b">{children}</div>
    </div>,
    document.body,
  );
}

const PH = { work: 'Keskity', break: 'Tauko', done: 'Tauko ohi' };

export function FocusChip() {
  const r = useFocus();
  const d = useData();
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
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
  const live = !!r;
  useEffect(() => {
    if (!live) setFull(false);
  }, [live]);
  if (!r) return null;
  const m = d?.modules.find((x) => x.id === r.moduleId);
  const paused = r.left !== undefined;
  // työ täyttää kuun, tauko kuluttaa sen takaisin
  const share = r.phase === 'work' ? 1 - left / WORK : r.phase === 'break' ? left / BREAK : 0;
  const mood: OwlMood = r.phase === 'break' ? 'uni' : r.phase === 'done' ? 'ilo' : 'lepo';
  const label = r.phase === 'done' ? PH.done : `${PH[r.phase]} ${mmss(left)}${paused ? ', tauotettu' : ''}`;
  const close = () => (setOpen(false), setFull(false));
  const ohjaus = (
    <>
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
          close();
          if (work) toast('Ajastin lopetettu. Tehty aika tallentui, jos sitä oli vähintään minuutti.');
        }}
      >
        {r.phase === 'work' ? 'Lopeta' : 'Valmis'}
      </button>
    </>
  );
  return (
    <div className={'kt ' + r.phase + (paused ? ' paused' : '')} ref={box}>
      <button className="kt-chip" aria-expanded={open} aria-label={`Ajastin: ${label}`} onClick={() => setOpen(!open)}>
        <Kuu share={share} />
        <span className="kt-t">{r.phase === 'done' ? 'Tauko ohi' : mmss(left)}</span>
      </button>
      {open && (
        <div className="kt-pop" role="group" aria-label="Keskity-ajastin">
          {!full && <div className="kt-yo"><Owl3D mood={mood} kuu={{ share }} /></div>}
          <p className="eyebrow">{PH[r.phase]}{paused ? ' · tauolla' : ''}</p>
          {m && <a className="kt-mod" href={href(`moduuli/${m.id}`)} onClick={() => setOpen(false)}>{m.code} {m.name}</a>}
          <p className="small muted">
            {r.phase === 'work' ? '25 minuuttia keskittynyttä työtä. Aika tallentuu opiskeluajaksi.' : r.phase === 'break' ? 'Nouse, juo vettä, katso kauas. Uusi jakso alkaa tauon jälkeen.' : '25 minuuttia tallennettu.'}
          </p>
          <div className="row">
            {ohjaus}
            <button className="btn kt-koko" onClick={() => (setFull(true), setOpen(false))}>Koko näyttö</button>
          </div>
        </div>
      )}
      {full && (
        <Yo
          share={share}
          mood={mood}
          time={r.phase === 'done' ? '0:00' : mmss(left)}
          title={`${PH[r.phase]}${paused ? ', pysäytetty' : ''}`}
          sub={m ? `${m.code} ${m.name}`.trim() : undefined}
          onClose={() => setFull(false)}
        >
          {ohjaus}
          <button className="btn ghost" onClick={() => setFull(false)}>Pienennä</button>
        </Yo>
      )}
    </div>
  );
}
