// Harjoituskokeen tulos: koepaperi kääntyy esiin ja arvosana painuu siihen leimana.
import { useLayoutEffect, useRef } from 'react';
import { arvio } from '../lib/koe';
import { calm, hasGL } from '../lib/morph';

export type Merkki = 'ok' | 'osa' | 'no';
const MARK = { ok: 'M3 8.5l3.4 3.5L13 4.5', osa: 'M3.5 8h9', no: 'M4 4l8 8M12 4l-8 8' };
const SAY = { ok: 'oikein', osa: 'osittain', no: 'väärin' };

export function Koepaperi({ name, points, max, marks }: { name: string; points: string; max: number; marks: Merkki[] }) {
  const box = useRef<HTMLDivElement>(null);
  const grade = arvio(Number(points.replace(',', '.')), max);
  useLayoutEffect(() => {
    const el = box.current!;
    if (calm()) return;
    const paper = el.querySelector<HTMLElement>('.kp-k')!, spot = el.querySelector<HTMLElement>('.kp-s')!;
    let off = false, tool: { start: (hit: () => void) => void; end: () => void } | null = null;
    const made: Animation[] = [];
    el.dataset.kp = 'wait';
    const hit = () => {
      if (off) return;
      el.dataset.kp = 'done';
      made.push(
        paper.animate([{ transform: 'none' }, { transform: 'translateY(3px) scale(.986) rotate(-.5deg)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }),
        spot.animate([{ transform: 'rotate(-10deg) scale(1.05)', opacity: 0.6 }, { transform: 'rotate(-10deg)', opacity: 1 }], { duration: 260, easing: 'ease-out' }),
      );
    };
    const go = () => {
      if (off) return;
      el.dataset.kp = 'on';
      const a = paper.animate(
        [
          { transform: 'translate3d(0, 26px, -60px) rotateX(14deg) rotateY(180deg)', easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
          { transform: 'translate3d(0, -16px, 130px) rotateX(10deg) rotateY(84deg) rotateZ(3deg)', offset: 0.5, easing: 'cubic-bezier(0.3, 0.4, 0.2, 1)' },
          { transform: 'none' },
        ],
        { duration: 900, fill: 'backwards' },
      );
      made.push(a);
      a.onfinish = () => {
        if (tool) return tool.start(hit);
        // ilman 3D:tä leima putoaa paperille itse
        made.push(spot.animate([{ transform: 'rotate(-10deg) scale(2)', opacity: 0 }, { transform: 'rotate(-10deg)', opacity: 1 }], { duration: 240, delay: 120, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' }));
        made[made.length - 1].onfinish = hit;
      };
    };
    const late = setTimeout(go, 1400);
    const ready = () => (clearTimeout(late), go());
    if (!hasGL()) ready();
    else
      import('../three/stamp')
        .then((m) => {
          if (off || el.dataset.kp !== 'wait') return;
          // paperin reunat leiman keskipisteestä: varjo ei lankea paperin ohi
          const l = spot.parentElement!, cx = l.offsetLeft + l.offsetWidth / 2, cy = l.offsetTop + l.offsetHeight / 2, f = l.offsetParent as HTMLElement;
          const sheet = { x0: -cx, x1: f.offsetWidth - cx, y0: cy - f.offsetHeight, y1: cy };
          tool = m.makeStamp(spot.parentElement!, spot.offsetWidth / 2, sheet);
          ready();
        })
        .catch(() => el.dataset.kp === 'wait' && ready());
    return () => {
      off = true;
      clearTimeout(late);
      made.forEach((a) => a.cancel());
      tool?.end();
      delete el.dataset.kp;
    };
  }, []);
  return (
    <div className="kp" ref={box}>
      <div className="kp-k">
        <div className="kp-b" aria-hidden="true" />
        <div className="kp-f">
          <p className="kp-t">Harjoituskoe</p>
          <p className="kp-m">{name}</p>
          <ol className="kp-q">
            {marks.map((m, i) => (
              <li key={i} className={'q-' + m}>
                <span>{i + 1}</span>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={MARK[m]} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span className="sr">{SAY[m]}</span>
              </li>
            ))}
          </ol>
          <p className="kp-p"><span className="num">{points}</span> / {max} p</p>
          <div className="kp-l">
            <div className="kp-s" role="img" aria-label={`Arvosana-arvio ${grade}`}>
              <b className="num">{grade}</b>
              <small>arvio</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
