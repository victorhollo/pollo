// Arvioitu kortti lentää pinoon: kaari lasketaan valmiiksi avainkuviksi, joten selain ajaa sen näytönohjaimella
// eikä seuraavan kortin piirtäminen hidasta sitä. Seuraava kortti on käytössä heti, lento ei estä mitään.
import { frontOf } from './flip';

export const FLY = 580;
const live: HTMLElement[] = [];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** `back` = unohtunut kortti palaa pakkaan. `dx` = mihin sormi jätti kortin. */
export function fly(card: HTMLElement | null, pile: HTMLElement | null, back: boolean, dx = 0) {
  const g = pile && frontOf(card);
  if (!g || !card) return;
  const box = card.parentElement!, o = box.getBoundingClientRect(), t = pile.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
  g.style.transform = g.style.transition = '';
  g.classList.add('fc-fly');
  const veil = document.createElement('i');
  veil.className = back ? 'fc-veil back' : 'fc-veil';
  g.append(veil);
  // pinon päällimmäisen kortin keskikohta kortin omasta keskikohdasta mitattuna
  const X = t.left + t.width / 2 - o.left - w / 2, Y = t.top + t.height / 2 - o.top - h / 2, k = 46 / w, squash = (32 / h) / k;
  const cx = mix(dx, X, 0.5), cy = Y - 70, turn = back ? 32 : -32;
  const N = 20, frames: Keyframe[] = [];
  for (let i = 0; i <= N; i++) {
    const p = i / N, e = mix(p, smooth(p), 0.65), q = 1 - e, s = Math.exp(Math.log(k) * smooth(Math.min(1, p * 1.08)));
    const x = q * q * dx + 2 * q * e * cx + e * e * X, y = 2 * q * e * cy * 0.8 + e * e * Y;
    const tilt = smooth(Math.min(1, p * 1.15));
    frames.push({
      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${(Math.sin(p * Math.PI) * 120).toFixed(1)}px) rotateX(${(58 * tilt).toFixed(1)}deg) rotateZ(${(mix(dx / 40, turn, tilt) + Math.sin(p * Math.PI) * (back ? -14 : 14)).toFixed(1)}deg) scale(${s.toFixed(4)}, ${(s * mix(1, squash, smooth(p))).toFixed(4)})`,
      opacity: p < 0.94 ? 1 : 0,
    });
  }
  live.push(g);
  if (live.length > 3) live.shift()!.remove(); // nopea näppäily: enintään kolme korttia ilmassa
  box.append(g);
  veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FLY * 0.42, easing: 'ease-in', fill: 'forwards' });
  const a = g.animate(frames, { duration: FLY, fill: 'forwards' });
  a.onfinish = () => {
    g.remove();
    live.splice(live.indexOf(g) >>> 0, 1);
  };
  pile.animate([{ transform: 'none' }, { transform: 'translateY(3px)' }, { transform: 'none' }], { duration: 240, delay: FLY - 50, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}
