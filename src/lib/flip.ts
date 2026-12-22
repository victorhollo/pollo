// Kortin kääntö: vanha puoli jää hetkeksi kopiona näkyviin, kääntyy syrjälleen, ja vastauspuoli jatkaa siitä.
// Vastaus on heti valmiina, eli arvioida voi jo kesken käännön.
const HALF = 170;

/** Ota kuva kortin etupuolesta ennen kuin sisältö vaihtuu. */
export function frontOf(el: HTMLElement | null): HTMLElement | null {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const g = el.cloneNode(true) as HTMLElement;
  g.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  g.classList.add('fc-ghost');
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.style.height = el.offsetHeight + 'px';
  return g;
}

/** Käännä; palauttaa siivouksen, jota voi kutsua kesken (uusi kortti, pyyhkäisy). */
export function flip(el: HTMLElement, front: HTMLElement): () => void {
  el.parentElement!.append(front);
  const side = 'translateZ(60px) rotateY(';
  const a = front.animate([{ transform: 'rotateY(0deg)' }, { transform: side + '-90deg)' }], { duration: HALF, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' });
  const b = el.animate([{ transform: side + '90deg)' }, { transform: 'rotateY(0deg)' }], { duration: 270, delay: HALF, easing: 'cubic-bezier(0.15, 0.6, 0.25, 1)', fill: 'backwards' });
  a.onfinish = () => front.remove();
  return () => (a.cancel(), b.cancel(), front.remove());
}
