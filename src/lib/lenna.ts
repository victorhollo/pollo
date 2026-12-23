// Läksyn lennokki: 3D ladataan taustalla, kun läksyjä on näkyvissä. Jos se ei ole valmis hetkessä, läksy vain merkitään tehdyksi.
import { useEffect } from 'react';
import { calm, hasGL } from './morph';

const load = () => import('../three/lennokki');

export function useLennokki(on: boolean) {
  useEffect(() => {
    if (!on || calm()) return;
    // sivu ja etusivun pöllö saavat ensin rauhassa latautua
    const id = window.setTimeout(() => {
      const go = () => hasGL() && void load().then((m) => m.valmistele()).catch(() => {});
      if (!window.requestIdleCallback) return go();
      requestIdleCallback(go, { timeout: 4000 });
    }, 3200);
    return () => clearTimeout(id);
  }, [on]);
}

/** Lappu lähtee valintaruudun kohdalta. */
export function lahetaLennokki(box: HTMLElement, code: string, task: string) {
  if (calm() || !hasGL()) return;
  const t = performance.now(), r = box.getBoundingClientRect(); // paikka heti: tehty läksy siirtyy listan loppuun
  load()
    .then((m) => {
      if (performance.now() - t < 700 && r.width) m.lenna(r.left + r.width / 2, r.top + r.height / 2, code, task);
    })
    .catch(() => {});
}
