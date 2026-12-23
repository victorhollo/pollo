// Putken mitalit: 7, 30 ja 100 päivää. Kaikki lasketaan opiskelupäivistä, joten mitalit ovat samat joka laitteella.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Data } from '../lib/db';
import { useDialog } from '../lib/dialog';
import { calm, hasGL, onSeen } from '../lib/morph';
import { href } from '../lib/router';
import { medals, plural, streak, type Mitali } from '../lib/stats';

const dm = (t: number) => new Date(t).toLocaleDateString('fi-FI');

/** Yksi kolikko. Pyörähtää, kun se tulee näkyviin tai kun sitä painaa. */
function Kolikko({ n, delay = 0 }: { n: Mitali['n']; delay?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), stop = useRef(() => {}), alive = useRef(true), busy = useRef(false);
  const [on, setOn] = useState(false);
  const spin = useCallback(async (wait: number) => {
    if (busy.current || !cv.current || !hasGL()) return;
    busy.current = true;
    try {
      const m = await import('../three/medal');
      if (!alive.current || !cv.current) return;
      const end = await m.medal(cv.current, n, !calm(), () => setOn(true), wait);
      if (alive.current) stop.current = end;
      else end();
    } catch {
      /* 3D ei onnistu: litteä mitali jää näkyviin */
    } finally {
      busy.current = false;
    }
  }, [n]);
  useEffect(() => {
    alive.current = true;
    const off = onSeen(cv.current!, () => void spin(delay));
    return () => ((alive.current = false), off(), stop.current());
  }, [spin, delay]);
  return (
    <button type="button" className={`mi-c m${n}` + (on ? ' on' : '')} aria-label={`Mitali: ${n} päivää putkeen. Pyöräytä.`} onClick={() => (stop.current(), void spin(0))}>
      <span className="num" aria-hidden="true">{n}</span>
      <canvas ref={cv} aria-hidden="true" />
    </button>
  );
}

/** Mitali, jota ei ole vielä saatu: rengas täyttyy putken mukana. */
function Tulossa({ x }: { x: Mitali }) {
  const c = 2 * Math.PI * 46;
  return (
    <span className="mi-c ei" aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" />
        {x.now > 0 && <circle cx="50" cy="50" r="46" className="osa" strokeDasharray={`${(x.now / x.n) * c} ${c}`} transform="rotate(-90 50 50)" />}
      </svg>
      <span className="num">{x.n}</span>
    </span>
  );
}

export function Mitalit({ d }: { d: Data }) {
  const list = medals(d);
  return (
    <section className="card ti-sec" aria-labelledby="ti-mi">
      <div className="ti-head">
        <h2 id="ti-mi">Mitalit</h2>
        <span className="small muted">Päiviä putkeen</span>
      </div>
      <ul className="mi">
        {list.map((x, i) => (
          <li key={x.n}>
            {x.times ? <Kolikko n={x.n} delay={i * 0.18} /> : <Tulossa x={x} />}
            <div>
              <b>{x.n} päivää</b>
              <span className="small muted">{x.times ? `Saatu ${dm(x.first!)}` : `Vielä ${plural(x.n - x.now, 'päivä', 'päivää')}`}</span>
              {x.times > 1 && <span className="small muted">{x.times} kertaa</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const TEXT = { 7: 'Olet opiskellut joka päivä kokonaisen viikon.', 30: 'Kuukausi ilman yhtään väliin jäänyttä päivää.', 100: 'Sata päivää peräkkäin. Se on harvinaista.' };
const KEY = 'pollo.mitali';

function Ikkuna({ n, onClose }: { n: Mitali['n']; onClose: () => void }) {
  const dlg = useDialog<HTMLDivElement>(onClose);
  return createPortal(
    <div className="mj" onClick={onClose}>
      <div className="mj-b" {...dlg} aria-labelledby="mj-h" onClick={(e) => e.stopPropagation()}>
        <Kolikko n={n} />
        <h2 id="mj-h">{n} päivää putkeen</h2>
        <p>{TEXT[n]} Mitali on tallessa tilastoissa.</p>
        <div className="row">
          <button className="btn go" onClick={onClose}>Jatka</button>
          <a className="btn ghost" href={href('tilastot')} onClick={onClose}>Katso mitalit</a>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Mitali näytetään kerran sinä päivänä, jona putki täyttyy. `wait` = odotus, jotta sivun oma animaatio ehtii loppuun. */
export function MitaliJuhla({ d, wait = 700 }: { d: Data; wait?: number }) {
  const s = streak(d), n = ([100, 30, 7] as const).find((x) => x === s), day = new Date().toDateString();
  const [open, setOpen] = useState<Mitali['n'] | null>(null);
  useEffect(() => {
    // putki täyttyi tänään vasta, kun tänään on opiskeltu; eilinen putki ei juhli uudelleen
    if (!n || medals(d).find((x) => x.n === n)!.last !== new Date(new Date().setHours(0, 0, 0, 0)).getTime()) return;
    if (localStorage.getItem(KEY) === `${n} ${day}`) return;
    const t = setTimeout(() => {
      localStorage.setItem(KEY, `${n} ${day}`);
      setOpen(n);
    }, wait);
    return () => clearTimeout(t);
  }, [n, day]); // eslint-disable-line react-hooks/exhaustive-deps
  return open && <Ikkuna n={open} onClose={() => setOpen(null)} />;
}
