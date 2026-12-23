// Koko ruudun näkymien yhteinen käytös: kohdistus sisään ja takaisin, sarkain pysyy sisällä, Esc sulkee.
import { useEffect, useRef } from 'react';

export function useDialog<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    document.documentElement.classList.add('ky-auki');
    return () => {
      document.documentElement.classList.remove('ky-auki');
      back?.focus?.();
    };
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation(); // sivun omat pikanäppäimet eivät saa näitä
    if (e.key === 'Escape') return onClose();
    if (e.key !== 'Tab') return;
    const f = [...ref.current!.querySelectorAll<HTMLElement>('button, a[href]')], i = f.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
  };
  return { ref, onKeyDown, role: 'dialog', 'aria-modal': true, tabIndex: -1 } as const;
}
