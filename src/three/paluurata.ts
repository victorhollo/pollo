// Paluurata: väärin mennyt tehtävä lentää sen päivän kohdalle, jona se palaa (components/Paluurata.tsx).
// Kevyt DOM-animaatio (Web Animations), ei WebGL:ää: lappu kaartaa tämän päivän yläpuolelta paluupäivään. Noin 1,5 s.
import type { SuunnitelmaTyo } from '../lib/db';

const plus = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(y, m - 1, d + n, 12);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};
const VK = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];

/** "ke 30.12." */
export function dayShort(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return `${VK[new Date(y, m - 1, d, 12).getDay()]} ${d}.${m}.`;
}

/** Rivi, joka jää näkyviin: "Palaa ke 30.12." */
export const paluuLine = (day: string, today: string) => (day <= today ? 'Palaa vielä tänään.' : day === plus(today, 1) ? `Palaa huomenna, ${dayShort(day)}` : `Palaa ${dayShort(day)}`);

/** Lyhyt päivärivi: tänään, +1, +3, +7, paluupäivä ja koe. Kokeen jälkeisiä päiviä ei näytetä. */
export function trackDays(today: string, day: string, exam?: string): string[] {
  const back = day < today ? today : day;
  const all = new Set([today, plus(today, 1), plus(today, 3), plus(today, 7), back]);
  const koe = exam && exam > today ? exam : undefined;
  if (koe) all.add(koe);
  return [...all].filter((x) => !koe || x <= koe || x === back).sort();
}

/** Tuloksesta syntynyt paluu: oma (mista) tai saman tyypin jo odottava paluu. */
export const paluuOf = (tyot: SuunnitelmaTyo[], tyo: SuunnitelmaTyo) =>
  tyot.find((t) => t.mista === tyo.id && !t.done) ?? tyot.find((t) => t.askel && !t.done && t.text === tyo.text);

const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const f = (n: number) => Math.round(n * 10) / 10;

/** Lento: lappu (.pr-slip) tämän päivän (.pr-d.now) kohdalta paluupäivään (.pr-d.on), sitten rata painuu pois.
 * Palauttaa pysäytyksen. onEnd kutsutaan, kun kaikki on valmista. */
export function flyTrack(root: HTMLElement, onEnd: () => void): () => void {
  const slip = root.querySelector<HTMLElement>('.pr-slip');
  const from = root.querySelector<HTMLElement>('.pr-d.now');
  const to = root.querySelector<HTMLElement>('.pr-d.on');
  if (!slip || !from || !to || typeof root.animate !== 'function') {
    onEnd();
    return () => {};
  }
  const r = root.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const w = slip.offsetWidth, h = slip.offsetHeight;
  const x0 = a.left - r.left + a.width / 2 - w / 2, y0 = a.top - r.top - h - 6;
  const x1 = b.left - r.left + b.width / 2 - w / 2, y1 = b.top - r.top + (b.height - h) / 2;
  const top = Math.max(0, Math.min(y0, y1) - 18);
  const at = (x: number, y: number, s = 1, rot = 0) => `translate(${f(x)}px, ${f(y)}px) rotate(${rot}deg) scale(${s})`;
  const list: Animation[] = [
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: OUT }),
    slip.animate(
      [
        { transform: at(x0, y0 + 10, 0.9), opacity: 0 },
        { transform: at(x0, y0, 1, -3), opacity: 1, offset: 0.18 },
        { transform: at((x0 + x1) / 2, top, 0.9, -1), offset: 0.5, easing: 'ease-in' },
        { transform: at(x1, y1, 0.62, 2), opacity: 1, offset: 0.82 },
        { transform: at(x1, y1, 0.55), opacity: 0 },
      ],
      { duration: 1050, easing: OUT, fill: 'both' },
    ),
    to.animate([{ transform: 'none' }, { transform: 'translateY(3px) scale(1.08)' }, { transform: 'none' }], { duration: 320, delay: 840, easing: OUT }),
  ];
  const end = root.animate([{ height: `${root.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 240, delay: 1260, easing: OUT, fill: 'forwards' });
  list.push(end);
  let stopped = false;
  end.onfinish = () => !stopped && onEnd();
  return () => {
    stopped = true;
    list.forEach((x) => x.cancel());
  };
}
