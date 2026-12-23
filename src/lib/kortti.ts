// Kertauskortin liike: kääntö, lento pinoon, seuraavan kortin nousu ja paluu.
// Radat lasketaan valmiiksi avainkuviksi (vain transform ja opacity), joten selain ajaa ne näytönohjaimella eikä
// seuraavan kortin piirtäminen hidasta niitä. Mikään liike ei estä painamasta: uusi kortti on käytössä heti.
import { calm } from './morph';

export const FLIP = 560;
export const FLY = 520;
/** Pinokortin koko (sama kuin .pino i). */
const PW = 46, PH = 32;
const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const unit = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => ((t = unit(t)), t * t * (3 - 2 * t));
const f = (x: number, n = 1) => x.toFixed(n);
/** Vaimennettu jousi 0 → 1. z = vaimennus, w = nopeus. */
const spring = (z: number, w: number) => (t: number) => {
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
};
/** Liikkeelle napakasti, perille jarruttaen, mutta ei laahaten. */
const go = (t: number) => mix(smooth(t), 1 - (1 - t) ** 2, 0.55);

const part = (el: Element, name: string) => el.querySelector<HTMLElement>(`:scope > .${name}`);
/** Kortin sisältö ilman valoa ja sävyä. */
const inside = (el: Element) => [...el.children].filter((x) => !x.matches('.fc-tint, .fc-shade, .fc-lift, .fc-swipe'));

/** Kopio kortista ennen kuin sen sisältö vaihtuu. */
export function copyOf(el: HTMLElement | null): HTMLElement | null {
  if (!el || calm()) return null;
  const g = el.cloneNode(true) as HTMLElement;
  g.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  g.classList.remove('tilt');
  g.classList.add('fc-ghost');
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.style.height = el.offsetHeight + 'px';
  g.style.transform = '';
  return g;
}

type Stop = () => void;
const all = (list: Animation[], extra?: Stop): Stop => () => (list.forEach((a) => a.cancel()), extra?.());

/** Alla olevat kortit ja napit siirtyvät pehmeästi, kun kortin korkeus muuttuu. */
function reflow(box: HTMLElement, foot: HTMLElement | null, top: number, h0: number, h1: number): Animation[] {
  const out: Animation[] = [], dy = foot ? top - foot.getBoundingClientRect().top : 0, k = h0 / h1;
  if (foot && Math.abs(dy) > 1) out.push(foot.animate([{ transform: `translateY(${f(dy)}px)` }, { transform: 'none' }], { duration: 380, easing: OUT }));
  if (Math.abs(k - 1) > 0.01)
    box.querySelectorAll<HTMLElement>(':scope > .fc-under').forEach((u) => {
      const t = getComputedStyle(u).transform;
      out.push(u.animate([{ transform: `${t} scaleY(${f(k, 3)})` }, { transform: t }], { duration: 380, easing: OUT }));
    });
  return out;
}

/** Napit nousevat paikoilleen peräkkäin. Niitä voi painaa heti. Yksi leveä nappi ei katoa välillä, ettei se vilku. */
function buttons(foot: HTMLElement | null, wait: number): Animation[] {
  return [...(foot?.querySelectorAll<HTMLElement>('.grades > .btn') ?? [])].map((b, i, l) =>
    b.animate([{ opacity: l.length > 1 ? 0 : 0.45, transform: 'translateY(10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 280, delay: wait + i * 38, easing: OUT, fill: 'backwards' }),
  );
}

/** Kääntö: molemmat puolet kiertävät samaa akselia samalla jousella, valo tulee ylhäältä. `front` = väistyvä puoli, `dir` -1 = takaisin. */
export function flip(el: HTMLElement, front: HTMLElement, foot: HTMLElement | null, top: number, dir: 1 | -1 = 1): Stop {
  const box = el.parentElement!, h0 = parseFloat(front.style.height), h1 = el.offsetHeight, s = spring(0.84, 11);
  const P = Math.max(1700, 4 * Math.max(h0, h1)); // pitkä vastaus ei saa levitä reunojen yli
  const A: Keyframe[] = [], B: Keyframe[] = [], sa: Keyframe[] = [], sb: Keyframe[] = [], cast: Keyframe[] = [], N = 40;
  for (let i = 0; i <= N; i++) {
    const k = i === N ? 1 : s(((i / N) * FLIP) / 1000), a = 180 * k, up = Math.sin(unit(k) * Math.PI);
    const mid = mix(h0, h1, unit(k)) / 2, face = (deg: number, h: number) => `perspective(${P}px) translate3d(0, ${f(mid - h / 2 - up * 12)}px, 0) scale(${f(1 + up * 0.025, 4)}) rotateX(${f(deg * dir, 2)}deg)`;
    // puoli vaihtuu kortin ollessa syrjittäin; backface-visibility ei toimi Safarissa, kun kortin sisällä on omia kerroksia
    if (A.length === i && (i === 0 || a < 90)) A.push({ transform: face(a, h0) }), sa.push({ opacity: f(up * 0.05, 3) });
    B.push({ transform: face(a - 180, h1), opacity: a < 90 ? 0 : 1 });
    sb.push({ opacity: f(a > 90 ? up * 0.15 : 0.15, 3) });
    cast.push({ transform: `translateY(${f(mid - h1 / 2 + 10 + up * 16)}px) scale(${f(0.97 - up * 0.05, 3)}, ${f(Math.max(0.12, Math.abs(Math.cos((a * Math.PI) / 180))) * (mid / (h1 / 2)), 3)})`, opacity: f(up * 0.6, 3) });
  }
  A[0].opacity = A[A.length - 2].opacity = 1;
  A[A.length - 1].opacity = 0; // ei viivaa näkyviin, vaikka poisto myöhästyisi ruudun
  box.append(front);
  const t = { duration: FLIP, fill: 'backwards' as const }, half = { duration: ((A.length - 1) / N) * FLIP, fill: 'forwards' as const }, a = front.animate(A, half); // etupuoli poistuu, kun se kääntyy piiloon
  const list = [a, el.animate(B, t), part(front, 'fc-shade')!.animate(sa, half), part(el, 'fc-shade')!.animate(sb, t), part(box, 'fc-cast')!.animate(cast, t), ...reflow(box, foot, top, h0, h1), ...buttons(foot, 30)];
  a.onfinish = () => front.remove();
  return all(list, () => front.remove());
}

export interface Drag { x: number; y: number; r: number }
export const REST: Drag = { x: 0, y: 0, r: 0 };
export const SWIPE = 90;
/** Kuinka pitkällä pyyhkäisy on, 0–1. */
export const pull = (d: Drag) => Math.min(1, Math.abs(d.x) / SWIPE);
/** Alla odottava kortti nousee sitä mukaa, kun päällimmäistä vedetään sivuun. */
export const under = (k: number) => `translateY(calc(var(--u) * ${f(1 - 0.6 * k, 3)})) scaleX(${f(0.965 + 0.02 * k, 4)})`;

/** Rata kortin paikalta pinon päällimmäiseksi: lopussa asento, koko ja paikka ovat täsmälleen pinokortin. */
function path(box: DOMRect, w: number, h: number, pile: HTMLElement, back: boolean, from: Drag, rank: number): Keyframe[] {
  const p0 = pile.getBoundingClientRect(), dir = back ? -1 : 1, N = 36, out: Keyframe[] = [];
  const X = p0.left + p0.width / 2 - box.left - w / 2, Y = p0.top + 36 - rank * 2.7 - box.top - h / 2;
  const cx = mix(from.x, X, 0.62) + dir * 20, cy = mix(from.y, Y, 0.8) - 14; // kaari nousee ensin, joten uusi kortti jää heti näkyviin
  for (let i = 0; i <= N; i++) {
    const p = i / N, e = go(p), q = 1 - e, t = smooth(e * 1.04), s = Math.exp(Math.log(PW / w) * mix(e, smooth(e), 0.5));
    const land = Math.sin(unit((p - 0.62) / 0.38) * Math.PI) * 11; // käy hetken pinon yllä ja laskeutuu
    const x = q * q * from.x + 2 * q * e * cx + e * e * X, y = q * q * from.y + 2 * q * e * cy + e * e * Y - land;
    out.push({
      transform: `translate3d(${f(x)}px, ${f(y)}px, 0) perspective(1500px) rotateX(${f(58 * t)}deg) rotateZ(${f(mix(from.r, dir * -32, t) + Math.sin(p * Math.PI) * dir * 9)}deg) scale(${f(s, 4)}, ${f(s * mix(1, PH / h / (PW / w), smooth(e)), 4)})`,
    });
  }
  return out;
}

const air: HTMLElement[] = [];
/** Arvioitu kortti lentää pinoon. `back` = unohtunut kortti palaa pakkaan, `rank` = monenneksi kortiksi se laskeutuu. */
export function fly(card: HTMLElement | null, pile: HTMLElement | null, tint: string, back: boolean, rank: number, from: Drag = REST) {
  const g = pile && copyOf(card);
  if (!g || !card) return;
  const box = card.parentElement!;
  g.classList.add('fc-fly');
  delete g.dataset.swipe;
  air.push(g);
  if (air.length > 3) air.shift()!.remove(); // nopea näppäily: enintään kolme korttia ilmassa
  const lift = document.createElement('i');
  lift.className = 'fc-lift';
  g.append(lift);
  box.append(g);
  const t = { duration: FLY, fill: 'both' as const }, c = part(g, 'fc-tint')!, was = Number(c.style.opacity) || 0;
  c.style.background = tint;
  c.animate([{ opacity: was }, { opacity: 0.85, offset: 0.3 }, { opacity: 1, offset: 0.55 }, { opacity: 1, offset: 0.75 }, { opacity: back ? 0 : 1 }], t);
  lift.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], t);
  inside(g).forEach((x) => x.animate([{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], t));
  part(g, 'fc-swipe')?.remove();
  const a = g.animate(path(box.getBoundingClientRect(), card.offsetWidth, card.offsetHeight, pile, back, from, rank), t);
  a.onfinish = () => {
    // oikea pinokortti on jo alla, kun kopio lähtee
    setTimeout(() => g.remove(), 50);
    const i = air.indexOf(g);
    if (i >= 0) air.splice(i, 1);
  };
  pile.animate([{ transform: 'none' }, { transform: 'translateY(3px)', easing: OUT }, { transform: 'none' }], { duration: 320, delay: FLY - 30 });
}

/** Seuraava kortti nousee pinon päälle, ja sen alla olevat siirtyvät yhden askeleen ylemmäs. */
export function rise(el: HTMLElement, foot: HTMLElement | null, top: number, h0: number, first = false, start = 1): Stop {
  const box = el.parentElement!, s = spring(0.8, 13), N = 24, D = first ? 620 : 460, wait = first ? 90 : 0;
  const lift = (from: number, to: number, x0: number, x1: number, uniform: boolean) =>
    Array.from({ length: N + 1 }, (_, i) => {
      const k = i === N ? 1 : s(((i / N) * D) / 1000), sc = f(mix(x0, x1, k), 4);
      return { transform: `translateY(calc(var(--u) * ${f(mix(from, to, k), 3)})) scale(${sc}, ${uniform ? sc : 1})` };
    });
  const list: Animation[] = [], [u1, u2] = [...box.querySelectorAll<HTMLElement>(':scope > .fc-under')], low = first ? 3.4 : 0;
  const t = (i: number) => ({ duration: D, delay: wait * (2 - i), fill: 'backwards' as const });
  list.push(el.animate(lift(start + low, 0, 0.965, 1, true), t(0)));
  if (u1) list.push(u1.animate(lift(2 + low, 1, 0.93, 0.965, false), t(1)));
  if (u2) list.push(u2.animate(lift(3 + low, 2, 0.9, 0.93, false), t(2)), u2.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, fill: 'backwards' }));
  if (first) for (const [i, x] of [el, u1].entries()) x && list.push(x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: wait * (2 - i), fill: 'backwards' }));
  // tyhjä pinokortti saa tekstinsä noustessaan
  else inside(el).forEach((x, i) => list.push(x.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: 50 + i * 30, easing: OUT, fill: 'backwards' })));
  if (!first) list.push(...reflow(box, foot, top, h0, el.offsetHeight).slice(0, 1), ...buttons(foot, 0));
  return all(list);
}

/** Peruminen: kortti tulee pinosta takaisin samaa rataa, ja nykyinen kortti vetäytyy sen alle. */
export function flyBack(el: HTMLElement, pile: HTMLElement, tint: string, back: boolean, rank: number, gone: HTMLElement | null, foot: HTMLElement | null, top: number): Stop {
  const box = el.parentElement!, t = { duration: 440, fill: 'backwards' as const }, c = part(el, 'fc-tint')!;
  const frames = path(box.getBoundingClientRect(), el.offsetWidth, el.offsetHeight, pile, back, REST, rank).reverse();
  c.style.background = tint;
  el.style.zIndex = '4';
  const a = el.animate(frames, { ...t, easing: 'cubic-bezier(0.3, 0.1, 0.25, 1)' }), end = () => ((el.style.zIndex = ''), gone?.remove());
  const list = [a, c.animate([{ opacity: back ? 0 : 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], t), ...inside(el).map((x) => x.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], t))];
  if (gone) {
    gone.style.zIndex = '0';
    box.append(gone);
    list.push(gone.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(var(--u)) scale(.965)', opacity: 0 }], { duration: 300, easing: OUT, fill: 'forwards' }));
  }
  a.onfinish = end;
  list.push(...reflow(box, foot, top, 1, 1), ...buttons(foot, 120));
  return all(list, end);
}

/** Tauolle laitettu tai poistettu kortti vetäytyy pois. */
export function drop(card: HTMLElement | null) {
  const g = copyOf(card);
  if (!g) return;
  card!.parentElement!.append(g);
  g.style.zIndex = '3';
  g.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(14px) scale(.94)', opacity: 0 }], { duration: 220, easing: OUT, fill: 'forwards' }).onfinish = () => g.remove();
}

/** Sormi päästi irti kesken: kortti palaa jousella siitä, mihin se jäi. */
export function snap(el: HTMLElement, d: Drag): Stop {
  const s = spring(0.68, 15), N = 24, D = 520;
  const fr = Array.from({ length: N + 1 }, (_, i) => {
    const k = i === N ? 0 : 1 - s(((i / N) * D) / 1000);
    return { transform: `translate3d(${f(d.x * k)}px, ${f(d.y * k)}px, 0) rotate(${f(d.r * k, 2)}deg)` };
  });
  const list = [el.animate(fr, { duration: D })], c = part(el, 'fc-tint'), u = part(el.parentElement!, 'fc-under');
  if (c) list.push(c.animate([{ opacity: pull(d) * 0.5 }, { opacity: 0 }], { duration: 260, easing: OUT }));
  if (u) list.push(u.animate([{ transform: under(pull(d)) }, { transform: under(0) }], { duration: 260, easing: OUT }));
  return all(list);
}
