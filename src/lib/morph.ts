// Tilastojen 3D → 2D -animaatio: kaavio odottaa piilossa, kunnes se näkyy ruudulla, ja muuttuu lopuksi tavalliseksi kaavioksi.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Kind } from '../three/morph';

let gl: boolean | undefined;
export const hasGL = () => {
  if (gl !== undefined) return gl;
  try {
    const c = document.createElement('canvas').getContext('webgl2');
    c?.getExtension('WEBGL_lose_context')?.loseContext();
    return (gl = !!c);
  } catch {
    return (gl = false);
  }
};
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Kutsuu kerran, kun elementistä näkyy kunnolla. */
export function onSeen(el: Element, go: () => void) {
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting || (e.intersectionRatio < 0.45 && e.intersectionRect.height < innerHeight * 0.4)) return;
      io.disconnect();
      go();
    },
    { threshold: [0, 0.15, 0.3, 0.45, 0.6] },
  );
  io.observe(el);
  return () => io.disconnect();
}

/**
 * Elementin `data-m3`: `wait` = piilossa, `on` = 3D piirtää palat, `done` = tavallinen kaavio.
 * Jos 3D ei lataudu hetkessä tai laite ei osaa sitä, tavallinen kaavio näkyy heti.
 */
/** Valmistelee 3D:n joutilaana hetkenä juuri ennen kuin sitä tarvitaan. */
export function usePrewarm(soon: boolean) {
  useEffect(() => {
    if (!soon || calm() || !hasGL()) return;
    const go = () => void Promise.all([import('../three/morph'), import('../three/owlModel')]).then(([m, owl]) => (m.warm(), setTimeout(owl.prebuildOwl, 60))).catch(() => {});
    if (!window.requestIdleCallback) {
      const t = setTimeout(go, 700); // Safari: odota, että kortti ehtii lentää
      return () => clearTimeout(t);
    }
    const id = requestIdleCallback(go, { timeout: 3000 });
    return () => cancelIdleCallback(id);
  }, [soon]);
}

/** `id` erottaa saman sivun samanlaiset kaaviot toisistaan (muuten ne muistaisivat toistensa tiedot). */
export function useMorph<T extends HTMLElement>(kind: Kind, delay = 0, id = '') {
  const ref = useRef<T>(null);
  const [round, setRound] = useState(0);
  const [can] = useState(() => !calm() && hasGL());
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !can) return;
    // Sama tieto kuin viimeksi: tavallinen kaavio heti, ilman liikettä ("Uudelleen"-nappi toistaa aina).
    const key = `pollo.kaavio.${location.hash}.${kind}${id && '.' + id}`, sig = el.textContent ?? '';
    try {
      if (!round && localStorage.getItem(key) === sig) return;
    } catch { /* ei muistia: animoidaan */ }
    let stop = () => {}, off = false, late = 0;
    const seen = () => {
      try {
        localStorage.setItem(key, sig);
      } catch { /* ei haittaa */ }
      show();
    };
    const show = () => {
      if (off) return;
      off = true;
      clearTimeout(late);
      el.dataset.m3 = 'done';
    };
    el.dataset.m3 = 'wait';
    const unsee = onSeen(el, () => {
      late = window.setTimeout(show, 1800);
      import('../three/morph').then((m) => {
        if (off) return;
        clearTimeout(late);
        stop = m.play(el, kind, delay, seen); // lukee ensin värit ja mitat tavallisesta kaaviosta
        if (!off) el.dataset.m3 = 'on';
      }).catch(show);
    });
    return () => {
      unsee();
      stop();
      show();
      delete el.dataset.m3;
    };
  }, [round, can]);
  return { ref, can, again: useCallback(() => setRound((x) => x + 1), []) };
}

/** Pelkkä CSS-animaatio, joka käynnistyy, kun elementti tulee näkyviin. */
export function useSeen<T extends HTMLElement>(sel: string) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(sel);
    if (!el || calm()) return;
    el.dataset.m3 = 'wait';
    return onSeen(el, () => (el.dataset.m3 = 'on'));
  }, []);
  return ref;
}

/** Luku pyörii paikalleen kuin laskurin rullat. Ruudunlukija ja kopiointi näkevät koko ajan valmiin luvun. */
export function useRoll<T extends HTMLElement>(v: string) {
  const ref = useRef<T>(null);
  const first = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || !first.current || calm() || !/\d/.test(v)) return;
    let gone = false, raf = 0, box: HTMLElement | null = null;
    const end = () => {
      gone = true;
      cancelAnimationFrame(raf);
      box?.remove();
      delete el.dataset.roll;
    };
    document.fonts.ready.then(() => {
      if (gone || !el.firstChild) return;
      first.current = false;
      const text = el.firstChild, o = el.getBoundingClientRect(), H = o.height, R = (H / 2) / Math.tan(Math.PI / 10);
      box = document.createElement('span');
      box.className = 'roll';
      box.setAttribute('aria-hidden', 'true');
      const wheels: { faces: HTMLElement[]; from: number; to: number; time: number }[] = [];
      const put = (f: HTMLElement, a: number) => (f.style.transform = `translateZ(${-R}px) rotateX(${a.toFixed(2)}deg) translateZ(${R}px)`);
      [...v].forEach((ch, i) => {
        const r = document.createRange();
        r.setStart(text, i);
        r.setEnd(text, i + 1);
        const b = r.getBoundingClientRect(), slot = document.createElement('span'), num = /\d/.test(ch);
        // kursiivi menee kirjaimen laatikon yli, joten rullalle jää sivuille tilaa
        Object.assign(slot.style, { left: `${b.left - o.left - H * 0.3}px`, width: `${b.width + H * 0.6}px`, height: `${H}px` });
        box!.append(slot);
        const faces = (num ? [...'0123456789'] : [ch]).map((n) => {
          const f = document.createElement('i');
          f.dataset.n = n;
          slot.append(f);
          return f;
        });
        const to = Number(ch) * 36;
        if (num) wheels.push({ faces, to, from: to - 396 - i * 180, time: 1.3 + i * 0.26 });
      });
      let t0 = 0;
      const tick = (now: number) => {
        if (gone) return;
        t0 ||= now;
        const t = (import.meta.env.DEV ? (window as { __m3at?: number }).__m3at : undefined) ?? (now - t0) / 1000;
        if (wheels.every((w) => t >= w.time)) return end();
        for (const w of wheels) {
          const a = w.to + (w.from - w.to) * (1 - Math.min(1, t / w.time)) ** 4;
          // vain katsojaan päin olevat numerot näkyvät (Safari näyttäisi muuten myös takapuolen)
          w.faces.forEach((f, n) => {
            const at = ((((a - n * 36 + 180) % 360) + 360) % 360) - 180, on = Math.abs(at) < 70;
            f.style.visibility = on ? '' : 'hidden';
            if (on) put(f, at);
          });
        }
        raf = requestAnimationFrame(tick);
      };
      el.dataset.roll = '';
      el.append(box);
      tick(performance.now());
    });
    return end;
  }, [v]);
  return ref;
}
