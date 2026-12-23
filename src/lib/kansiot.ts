// Jakson vaihtuminen: kansiot peittävät sivun hetkeksi. Napautus tai näppäin ohittaa animaation heti.
import { useEffect, useRef } from 'react';
import { calm, hasGL } from './morph';

/** Palauttaa toiminnon, joka näyttää kansiot ja kutsuu lopuksi `next`. Jos 3D ei ole valmis, `next` kutsutaan heti. */
export function useKansiot(from: number | null, to: number, on: boolean) {
  const ready = useRef<{ box: HTMLElement; play(end: () => void): void; close(): void } | null>(null);
  useEffect(() => {
    if (!on || calm() || !hasGL()) return;
    let gone = false;
    const id = window.setTimeout(() => {
      Promise.all([import('../three/kansiot'), document.fonts?.ready])
        .then(([m]) => {
          if (gone) return;
          const box = document.createElement('div');
          box.className = 'kansiot';
          box.setAttribute('aria-hidden', 'true');
          ready.current = { box, ...m.kansiot(box, from, to, innerWidth, Math.min(Math.round(innerHeight * 0.92), 740)) };
        })
        .catch(() => {});
    }, 900);
    return () => {
      gone = true;
      clearTimeout(id);
      if (ready.current && !ready.current.box.isConnected) ready.current.close();
      ready.current = null;
    };
  }, [from, to, on]);

  return (next: () => void) => {
    const r = ready.current;
    if (!r) return next();
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      removeEventListener('pointerdown', end, true);
      removeEventListener('keydown', end, true);
      next();
      // uusi sivu piirtyy ensin kansioiden alle, sitten kansio kasvaa kohti ja häipyy, joten uusi sivu aukeaa sen sisältä
      requestAnimationFrame(() => requestAnimationFrame(() => {
        r.box.classList.add('off');
        setTimeout(() => (r.close(), r.box.remove()), 360);
      }));
    };
    document.body.append(r.box);
    addEventListener('pointerdown', end, true);
    addEventListener('keydown', end, true);
    r.play(end);
  };
}
