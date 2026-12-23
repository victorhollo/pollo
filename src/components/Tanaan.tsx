// Tänään-palsta: yötaivas, pöllö ja päivän korttipino ylhäällä, tehtävät maan päällä alhaalla.
// Palsta on aina täynnä: taivas venyy vapaan tilan mukaan, ja jos tila loppuu, vähiten tärkeät osat jäävät pois (data-fit 1-4) tai palsta kasvaa sisältönsä mittaiseksi (5).
import { vuodenaika } from '../lib/vuodenaika';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { type Data } from '../lib/db';
import { href } from '../lib/router';
import { forecast, minutesFor, plural, todayQueue } from '../lib/stats';
import { Owl3D } from './Owl';
import { Ikoni } from './Ikoni';

const DAY = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];

/** Montako korttia tulee kerrattavaksi seuraavan viikon aikana. */
function TulevaViikko({ d }: { d: Data }) {
  const f = forecast(d, 7);
  const sum = f.reduce((a, x) => a + x.n, 0), max = Math.max(1, ...f.map((x) => x.n));
  if (!sum) return null;
  return (
    <a className="wk7" href={href('tilastot')} aria-label={`Tuleva viikko: ${plural(sum, 'kortti', 'korttia')} kerrattavana. Avaa tilastot.`}>
      <span className="wk7-h">
        <b>Tuleva viikko</b>
        <span>{plural(sum, 'kortti', 'korttia')}</span>
      </span>
      <span className="wk7-b" aria-hidden="true">
        {f.map((x) => (
          <span key={x.t} className={x.today ? 'now' : ''}>
            <small>{x.n || ''}</small>
            <i style={{ height: x.n ? Math.max(4, Math.round((x.n / max) * 44)) : 2 }} />
            <em>{DAY[new Date(x.t).getDay()]}</em>
          </span>
        ))}
      </span>
    </a>
  );
}

export function Tanaan({ d, label, kokeet, children }: { d: Data; label: string; kokeet?: ReactNode; children?: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const due = todayQueue(d).length;
  const s0 = new Date().setHours(0, 0, 0, 0);
  const done = new Set(d.log.filter((x) => x.at >= s0).map((x) => x.cardId)).size;

  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => {
      let k = 0;
      do el.dataset.fit = String(k);
      while (el.scrollHeight > el.clientHeight && ++k <= 5);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    ro.observe(el.lastElementChild!);
    return () => ro.disconnect();
  });

  return (
    <aside className="today" ref={box}>
      <div className="today-sky">
        <div className="eyebrow">{label}</div>
        <div className="due">
          <Owl3D home={{ due, share: done / Math.max(1, done + due) }} />
          <span className={'num' + (due > 99 ? ' n3' : '')}>{due}</span>
          <p className="lab">
            {due === 1 ? 'kortti' : 'korttia'} kerrattavana{due ? <span className="due-min">noin {minutesFor(due)} min</span> : null}
          </p>
        </div>
      </div>
      <div className={'today-gr' + (vuodenaika() === 'talvi' ? ' talvi' : '')}>
        {due > 0 ? (
          <a className="go-big" href={href('kertaa')}>
            Aloita kertaus <i><Ikoni n="oikea" s={20} /></i>
          </a>
        ) : (
          <p className="lab">{d.cards.length ? 'Kaikki kerrattu tältä päivältä.' : 'Kortteja ei vielä ole. Tee niitä muistiinpanoista, niin kertaus alkaa.'}</p>
        )}
        {children}
        <TulevaViikko d={d} />
        {kokeet}
      </div>
    </aside>
  );
}
