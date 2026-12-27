// Päivät kokeeseen pylväinä: pylvään korkeus = päivän työt harjoitussuunnitelmassa. Tämä päivä oranssi, tehdyt cyan, koepäivä punainen.
// Nousee kerran 3D:nä ja asettuu tavalliseksi kaavioksi (lib/morph.ts); ilman 3D:tä tai liikettä pelkkä kaavio.
import { koePaivat } from '../lib/koepaivat';
import type { Module } from '../lib/db';
import { useMorph } from '../lib/morph';
import { plural } from '../lib/stats';
import { longDay } from './DatePick';

const DAY = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];
const weekday = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return DAY[new Date(y, m - 1, d, 12).getDay()];
};

export function KoePaivat({ m, exam }: { m: Module; exam: string }) {
  const days = koePaivat(m.suunnitelma, exam);
  const m3 = useMorph<HTMLOListElement>('parts', 0, 'kpv.' + m.id);
  if (!days.some((x) => x.n)) return null;
  const max = Math.max(1, ...days.map((x) => x.n));
  const h = (n: number) => `max(3px, ${(n / max) * 100}%)`;
  return (
    <div className="card inset kpv">
      <p className="small muted kpv-h">Harjoitukset päivittäin kokeeseen asti</p>
      <ol className="kpv-c" ref={m3.ref} style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((x) => {
          const left = x.n - x.done;
          const say = `${x.today ? 'Tänään' : longDay(x.day)}${x.koe ? ', koepäivä' : ''}: ${plural(x.n, 'harjoitus', 'harjoitusta')}${x.done ? `, tehty ${x.done}` : ''}`;
          return (
            <li key={x.day} className={(x.today ? 'now' : '') + (x.koe ? ' koe' : '')}>
              <span className="sr">{say}</span>
              <span className="plot" aria-hidden="true">
                {x.today && x.n > 0 && <b className="kpv-v">{x.n}</b>}
                {left > 0 && <span className="bar kpv-l" style={{ height: h(left) }} />}
                {x.done > 0 && <span className="bar kpv-d" style={{ height: h(x.done) }} />}
                {x.koe && !x.n && <span className="bar kpv-k" />}
              </span>
              <span className="lab" aria-hidden="true">{x.koe ? 'koe' : weekday(x.day)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
