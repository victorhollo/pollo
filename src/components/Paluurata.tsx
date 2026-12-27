// Paluurata: kun väärin mennyt tehtävä kirjataan, se lentää päivärivillä sille päivälle, jona se palaa.
// Kerran tulosta kohden, napautus ohittaa, ei estä mitään. Jälkeen jää vain rivi "Palaa ke 30.12.".
// Vähennä liikettä -asetuksella vain rivi.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useData } from '../lib/db';
import { isoDay } from '../lib/suunnitelma';
import { dayShort, flyTrack, paluuLine, paluuOf, trackDays } from '../three/paluurata';

/** jo näytetyt lennot (tulos:päivä), ettei sama lento toistu */
const played = new Set<string>();
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Paluurata({ moduleId, tyoId }: { moduleId: string; tyoId: string }) {
  const d = useData();
  const s = d?.modules.find((m) => m.id === moduleId)?.suunnitelma;
  const tyo = s?.tyot.find((t) => t.id === tyoId);
  const paluu = s && tyo?.tulos === 'palaa' ? paluuOf(s.tyot, tyo) : undefined;
  const today = isoDay();
  const key = tyo && paluu ? `${tyo.id}:${paluu.day}` : '';
  const [run, setRun] = useState('');
  const box = useRef<HTMLDivElement>(null);

  // vain juuri kirjattu tulos lentää, ei vanha tulos vihkoa avattaessa
  useEffect(() => {
    if (!key || played.has(key) || still() || Date.now() - (tyo?.done ?? 0) > 120_000) return;
    played.add(key);
    setRun(key);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!run || !box.current) return;
    return flyTrack(box.current, () => setRun(''));
  }, [run]);

  if (!tyo || !paluu) return null;
  const days = trackDays(today, paluu.day, s?.exam);
  const back = paluu.day < today ? today : paluu.day;
  return (
    <>
      {run === key && (
        <div ref={box} className="pr-t" aria-hidden="true" onClick={() => setRun('')} title="Napauta ohittaaksesi">
          <ol className="pr-days">
            {days.map((x) => (
              <li key={x} className={'pr-d' + (x === today ? ' now' : '') + (x === back ? ' on' : '') + (x === s?.exam ? ' koe' : '')}>
                <span className="pr-w">{x === today ? 'tänään' : x === s?.exam ? 'koe' : dayShort(x).split(' ')[0]}</span>
                <span className="pr-n">{dayShort(x).split(' ')[1]}</span>
              </li>
            ))}
          </ol>
          <span className="pr-slip">{tyo.text.replace(/\$/g, '')}</span>
        </div>
      )}
      <p className="small muted pr-line">{paluuLine(paluu.day, today)}</p>
    </>
  );
}
