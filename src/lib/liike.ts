// Yhteiset liikkeet: valikot, ikkunat ja ilmoitukset sulkeutuvat pehmeästi, ja valitun välilehden tausta liukuu uuteen paikkaan.
// Näppäimistöllä avattu tai suljettu vaihtuu heti (styles.css: [data-nappi]).
const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

/** Suljetusta jää hetkeksi kopio, joka häipyy. Kopio ei ota painalluksia eikä näy ruudunlukijalle. */
function ghost(el: HTMLElement) {
  if (el.classList.contains('haamu') || el.querySelector('iframe, canvas')) return;
  const copy = el.cloneNode(true) as HTMLElement;
  const from = el.querySelectorAll<HTMLInputElement>('input, textarea, select');
  copy.querySelectorAll<HTMLInputElement>('input, textarea, select').forEach((x, i) => {
    if (x.type !== 'file') x.value = from[i].value;
  });
  for (const x of [copy, ...copy.querySelectorAll('[id], [role], [autofocus], [aria-label]')]) for (const a of ['id', 'role', 'autofocus', 'aria-label']) if (a !== 'aria-label' || !x.matches('.seg')) x.removeAttribute(a); // .seg: ikkunan leveys riippuu nimestä
  copy.classList.add('haamu');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  const toast = el.classList.contains('toast');
  let top = copy;
  if (toast) {
    top = document.createElement('div');
    top.className = 'toast-at haamu';
    top.append(copy);
  }
  document.body.append(top);
  const opt: KeyframeAnimationOptions = { duration: 140, easing: OUT, fill: 'forwards' };
  const move = toast ? 'translateY(10px) scale(.97)' : 'scale(.97)';
  const dlg = copy.querySelector('.dlg');
  dlg?.animate([{ transform: 'none' }, { transform: move }], opt);
  copy.animate([{ opacity: 1 }, dlg ? { opacity: 0 } : { opacity: 0, transform: move }], opt);
  setTimeout(() => top.remove(), 140);
}

/** Tausta liukuu vanhan valinnan kohdalta uuden kohdalle. */
function slide(e: MouseEvent) {
  const a = (e.target as Element).closest?.('.nav a, .tabs a');
  const box = a?.closest('.nav, .tabs');
  const old = box?.querySelector('a.on');
  if (!a || !box || !old || old === a || e.ctrlKey || e.metaKey || e.shiftKey || calm()) return;
  const r0 = old.getBoundingClientRect(), was = old.getAttribute('href'), kind = box.matches('.bnav') ? '.bnav' : box.matches('.nav') ? '.nav:not(.bnav)' : '.tabs';
  const label = box.getAttribute('aria-label');
  let n = 0;
  const look = () => {
    const on = [...document.querySelectorAll(kind)].find((x) => x.getAttribute('aria-label') === label)?.querySelector('a.on');
    if (!on || on.getAttribute('href') === was) return void (++n < 12 && requestAnimationFrame(look));
    const r = on.getBoundingClientRect();
    if (!r.width || Math.abs(r.top - r0.top) > 40) return;
    const dx = r0.left + r0.width / 2 - r.left - r.width / 2;
    const sx = kind === '.bnav' ? 1 : r0.width / r.width;
    on.animate([{ transform: `translateX(${dx}px) scaleX(${sx})` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', pseudoElement: '::before' });
  };
  requestAnimationFrame(look);
}

export function startLiike() {
  addEventListener('keydown', () => (root.dataset.nappi = ''), true);
  addEventListener('pointerdown', () => delete root.dataset.nappi, true);
  addEventListener('click', slide, true);
  new MutationObserver((list) => {
    for (const m of list)
      for (const x of m.removedNodes)
        if (x instanceof HTMLElement && x.matches('.modal, .ed-drop, .toast') && !('nappi' in root.dataset) && !calm()) ghost(x);
  }).observe(document.body, { childList: true, subtree: true });
}
