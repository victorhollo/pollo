// Seinäkalenteri: lehdet repeytyvät yksi kerrallaan, kunnes jäljellä on oikea päivien määrä kokeeseen.
import { useCallback, useEffect, useRef } from 'react';
import { onSeen, calm } from '../lib/morph';

const FALL = 900;
/** Lehtien väli (ms): alku rauhallinen, keskellä nopea, viimeinen lehti irtoaa hitaasti. */
const WAIT = [260, 170, 130, 120, 130, 180, 270];
const parse = (d: string) => {
  const [y, m, k] = d.split('-').map(Number);
  return new Date(y, m - 1, k);
};

export function Kalenteri({ date, days, small = false, what = 'kokeeseen' }: { date: string; days: number; small?: boolean; what?: string }) {
  const box = useRef<HTMLButtonElement>(null), stop = useRef(() => {});
  const t = parse(date), day = t.toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric' });
  const unit = days === 1 ? 'päivä' : 'päivää';

  const play = useCallback((sheets: number) => {
    const el = box.current;
    if (!el || calm()) return;
    stop.current();
    const pad = el.querySelector('.kal-pad')!, base = pad.querySelector('.kal-p')!, made: Animation[] = [];
    let at = 180;
    const pages = Array.from({ length: sheets }, (_, i) => {
      const p = base.cloneNode(true) as HTMLElement, n = days + sheets - i;
      p.classList.add('irti');
      p.querySelector('b')!.textContent = String(n);
      p.querySelector('small')!.textContent = 'päivää';
      p.classList.remove('nyt');
      p.style.zIndex = String(20 - i);
      return p;
    });
    pad.append(...pages);
    pages.forEach((p, i) => {
      const s = i % 2 ? 1 : -1, w = 1 + (i % 3) * 0.22;
      const a = p.animate(
        [
          { transform: 'none', opacity: 1, easing: 'cubic-bezier(0.4, 0, 0.7, 1)' },
          { transform: `rotateX(34deg) rotateZ(${s * 1.5}deg)`, opacity: 1, offset: 0.24, easing: 'cubic-bezier(0.3, 0, 0.9, 0.7)' },
          { transform: `translate3d(${s * 7 * w}%, 24%, 34px) rotateX(46deg) rotateZ(${s * 9 * w}deg)`, opacity: 1, offset: 0.48, easing: 'cubic-bezier(0.4, 0.2, 0.9, 0.8)' },
          { transform: `translate3d(${s * 30 * w}%, 122%, 60px) rotateX(18deg) rotateY(${s * 24}deg) rotateZ(${s * 25 * w}deg)`, opacity: 0.9, offset: 0.8 },
          { transform: `translate3d(${s * 42 * w}%, 190%, 60px) rotateX(38deg) rotateY(${s * 34}deg) rotateZ(${s * 38 * w}deg)`, opacity: 0 },
        ],
        { duration: FALL, delay: at, fill: 'both' },
      );
      a.onfinish = () => p.remove();
      made.push(a);
      at += WAIT[Math.max(0, WAIT.length - sheets) + i] ?? 150;
    });
    // kalenteri kääntyy vinosta suoraan samalla, kun lehdet vähenevät
    made.push(el.querySelector('.kal-k')!.animate([{ transform: 'rotateX(10deg) rotateY(-34deg)' }, { transform: 'none' }], { duration: at + FALL * 0.5, easing: 'cubic-bezier(0.45, 0, 0.15, 1)' }));
    stop.current = () => (made.forEach((a) => a.cancel()), pages.forEach((p) => p.remove()));
  }, [days]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const key = 'pollo.kal.' + date;
    const off = onSeen(el, () => {
      // koko esitys kerran käynnillä, sen jälkeen vain pari viimeistä lehteä
      const seen = sessionStorage.getItem(key);
      sessionStorage.setItem(key, '1');
      play(seen ? 2 : 7);
    });
    return () => (off(), stop.current());
  }, [date, play]);

  return (
    <button
      type="button"
      ref={box}
      className={'kal' + (small ? ' kal-s' : '')}
      onClick={() => play(7)}
      aria-label={days ? `${days} ${unit} ${what}, ${day}. Näytä kalenterin animaatio uudelleen.` : `Koe on tänään, ${day}.`}
    >
      <span className="kal-k" aria-hidden="true">
        <span className="kal-pad">
          <span className={'kal-p' + (days ? '' : ' nyt')}>
            <b className="num">{days || 'tänään'}</b>
            <small>{days ? unit : 'on koe'}</small>
          </span>
        </span>
        <span className="kal-h">{day}</span>
      </span>
    </button>
  );
}
