// Kortit kallistuvat hiiren alla (vain hiirellä, ei jos liikettä on vähennetty). Tyyli: .tilt / styles.css "3D".
const SEL = '.tilt, .jt, .apu-c';

export function startTilt() {
  const ok = matchMedia('(hover: hover) and (pointer: fine)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let el: HTMLElement | null = null, raf = 0, x = 0, y = 0;
  const reset = () => {
    el?.style.removeProperty('--rx');
    el?.style.removeProperty('--ry');
    el = null;
  };
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || !ok.matches || calm.matches) return;
      const t = (e.target as Element | null)?.closest?.<HTMLElement>(SEL) ?? null;
      if (t !== el) reset();
      if (!(el = t)) return;
      (x = e.clientX), (y = e.clientY);
      raf ||= requestAnimationFrame(() => {
        raf = 0;
        if (!el?.isConnected) return reset();
        const r = el.getBoundingClientRect();
        // iso kortti kallistuu vähemmän, jotta reunan liike näyttää samalta
        const a = Math.min(7, 1900 / Math.max(r.width, 1));
        el.style.setProperty('--ry', (((x - r.left) / r.width - 0.5) * a).toFixed(2) + 'deg');
        el.style.setProperty('--rx', ((0.5 - (y - r.top) / r.height) * a).toFixed(2) + 'deg');
      });
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', reset);
}
