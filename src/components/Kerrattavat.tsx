// Tänään-palstan yläosa: kerrattavien määrä ja pöllö päivän korttipinon päällä. Pino seisoo Aloita kertaus -napin päällä.
import { type Data } from '../lib/db';
import { href } from '../lib/router';
import { todayQueue } from '../lib/stats';
import { Owl3D } from './Owl';

export function Kerrattavat({ d }: { d: Data }) {
  const due = todayQueue(d).length;
  const s0 = new Date().setHours(0, 0, 0, 0);
  const done = new Set(d.log.filter((x) => x.at >= s0).map((x) => x.cardId)).size;
  return (
    <>
      <div className={'due' + (due ? '' : ' none')}>
        <Owl3D home={{ due, share: done / Math.max(1, done + due) }} />
        <span className="num">{due}</span>
        <p className="lab">
          {due === 1 ? 'kortti' : 'korttia'} kerrattavana{due ? <span className="due-min">noin {Math.max(1, Math.round(due * 0.4))} min</span> : null}
        </p>
      </div>
      {due > 0 ? (
        <a className="go-big" href={href('kertaa')}>
          Aloita kertaus <i>→</i>
        </a>
      ) : (
        <p className="lab" style={{ margin: 0 }}>{d.cards.length ? 'Kaikki kerrattu tältä päivältä.' : 'Kortteja ei vielä ole. Tee niitä muistiinpanoista, niin kertaus alkaa.'}</p>
      )}
    </>
  );
}
