// Odotus, kun tekoäly tekee muistiinpanosta jotain: 3D-paja ja vieressä teksti. Ilman 3D:tä pyörivä ympyrä kuten ennen.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { calm, hasGL } from '../lib/morph';
import type { Laji } from '../three/paja';

export function Paja({ laji, title, children }: { laji: Laji; title: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [can, setCan] = useState(() => !calm() && hasGL());
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!can) return;
    let stop = () => {}, gone = false;
    Promise.all([import('../three/paja'), document.fonts?.ready])
      .then(([m]) => {
        if (gone || !box.current) return;
        stop = m.paja(box.current, laji, title, () => !gone && (setOn(false), setCan(false)));
        setOn(true);
      })
      .catch(() => !gone && setCan(false));
    return () => {
      gone = true;
      stop();
    };
  }, [can, laji, title]);
  return (
    <div className={'paja' + (on ? ' on' : '')} role="status">
      {can && <div ref={box} className="paja-b" aria-hidden="true" />}
      <div className="paja-t">{children}</div>
    </div>
  );
}
