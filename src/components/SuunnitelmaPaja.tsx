// Harjoitussuunnitelman teko näkyy: moduulin rivit putoavat päiväsarakkeisiin, viimeinen sarake on koepäivä.
// Pelkkä koriste odotuksen ajan: ei hidasta suunnitelmaa, ja ilman 3D:tä tai liikettä näkyy tavallinen pyörivä ympyrä.
import { useEffect, useRef, useState } from 'react';
import { calm, hasGL } from '../lib/morph';
import { daysUntil, isoDay } from '../lib/suunnitelma';

export function SuunnitelmaPaja({ exam, title }: { exam: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [can, setCan] = useState(() => !calm() && hasGL());
  const [on, setOn] = useState(false);
  const today = isoDay();
  const days = exam > today ? daysUntil(today, exam).length : 0;
  useEffect(() => {
    if (!can) return;
    let stop = () => {}, gone = false;
    Promise.all([import('../three/paja'), document.fonts?.ready])
      .then(([m]) => {
        if (gone || !box.current) return;
        stop = m.paja(box.current, 'plan', title, () => !gone && (setOn(false), setCan(false)), days + 1);
        setOn(true);
      })
      .catch(() => !gone && setCan(false));
    return () => {
      gone = true;
      stop();
    };
  }, [can, title, days]);
  return (
    <div className={'hsp' + (on ? ' on' : '')} role="status">
      {can && <div ref={box} className="hsp-b" aria-hidden="true" />}
      <span className="sr">Suunnitelmaa tehdään. Työt jaetaan {days > 1 ? `${days} päivälle` : 'tälle päivälle'} ennen koetta.</span>
    </div>
  );
}
