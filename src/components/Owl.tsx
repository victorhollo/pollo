// Pöllö-hahmo: räpyttää silmiään, miettii ja ilahtuu. Koriste, joten ruudunlukija ohittaa sen.
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import type { OwlSceneProps } from '../three/OwlScene';

export type OwlMood = 'lepo' | 'mietti' | 'ilo' | 'uni' | 'oikein' | 'vajaa';

/** Litteä pöllö: pienet koot ja vara, jos 3D ei toimi. */
export function Owl({ mood = 'lepo', size = 96 }: { mood?: OwlMood; size?: number }) {
  return (
    <svg className={`owl ${mood}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g className="owl-b">
        <rect x="2" y="2" width="60" height="60" rx="18" className="owl-bg" />
        <path className="owl-brow" d="M14 20 Q17 15 22 17 M50 20 Q47 15 42 17" />
        <g className="owl-eye"><circle cx="23" cy="30" r="9" /><circle className="owl-pu" cx="23" cy="30" r="4" /></g>
        <g className="owl-eye"><circle cx="41" cy="30" r="9" /><circle className="owl-pu" cx="41" cy="30" r="4" /></g>
        <path className="owl-nokka" d="M28 42 L32 48 L36 42 Z" />
      </g>
    </svg>
  );
}

const Scene = lazy(() => import('../three/OwlScene'));

/** Jos palan lataus epäonnistuu (vanha välimuisti, ei verkkoa), jäädään litteään kuvaan. */
export class Safe extends Component<{ children: ReactNode; onFail: () => void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.bad ? null : this.props.children;
  }
}

/** Näytä 3D vasta, kun selain on ehtinyt piirtää sivun. */
export function useIdle() {
  const [on, set] = useState(false);
  useEffect(() => {
    const ric = window.requestIdleCallback;
    if (ric) {
      const id = ric(() => set(true), { timeout: 600 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(() => set(true), 320) /* Safari: vasta sivun vaihtumisliikkeen jälkeen */;
    return () => clearTimeout(id);
  }, []);
  return on;
}

/** Kuun vaihe: 0 = uusikuu, 1 = täysikuu. */
export function Kuu({ share }: { share: number }) {
  const k = Math.min(1, Math.max(0, share)), rx = 9 * Math.abs(1 - 2 * k);
  return (
    <svg className="kuuv" viewBox="-10 -10 20 20" aria-hidden="true">
      <circle r="9" className="kuuv-d" />
      {k > 0.01 && <path className="kuuv-l" d={`M0 -9A9 9 0 0 1 0 9A${rx.toFixed(2)} 9 0 0 ${k > 0.5 ? 1 : 0} 0 -9Z`} />}
    </svg>
  );
}

/** Kolmiulotteinen pöllö. Pienessä tilassa (alle 90 px) ja ilman WebGL:ää näkyy litteä pöllö. */
export function Owl3D({ mood = 'lepo', size = 200, home, oksa, kuu }: { mood?: OwlMood; size?: number; home?: OwlSceneProps['home']; oksa?: boolean; kuu?: OwlSceneProps['kuu'] }) {
  const fill = !!home || !!oksa || !!kuu; // koko tulee paneelista (styles.css)
  const box = useRef<HTMLDivElement>(null);
  const idle = useIdle();
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    if (box.current && box.current.clientWidth < 90) setFlat(true);
  }, []);
  const fail = () => setFlat(true);
  return (
    <div ref={box} className={(home ? 'owl3 owl3-home' : kuu ? 'owl3 owl3-kuu' : oksa ? 'owl3 owl3-oksa' : 'owl3') + (ready && !flat ? ' on' : '')} style={fill ? undefined : { width: size, height: size }} aria-hidden="true">
      {(!fill || flat) && <Owl mood={mood} size={fill ? 112 : size} />}
      {kuu && flat && <Kuu share={kuu.share} />}
      {idle && !flat && (
        <Safe onFail={fail}>
          <Suspense fallback={null}>
            {/* uusi piirtopinta, kun pino muuttuu: vanhaa ei voi käyttää uudelleen */}
            <Scene key={home ? `${home.due}-${Math.round(home.share * 100)}` : 'yksin'} mood={mood} home={home} oksa={oksa} kuu={kuu} onReady={() => setReady(true)} onFail={fail} />
          </Suspense>
        </Safe>
      )}
    </div>
  );
}
