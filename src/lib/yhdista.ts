// Yhdistä-peli: kortin kysymys ja vastaus pareiksi. Peli ei vaikuta kertauksen aikatauluun.
import type { Card } from './db';

export const PAIRS = 6;
/** Pitkät tekstit eivät mahdu laattaan, ja kuvakortin kysymys voi olla pelkkä kuva. */
const MAX = 90;

export const playable = (c: Card) => !c.img && c.front.trim().length > 0 && c.back.trim().length > 0 && c.front.length <= MAX && c.back.length <= MAX;
const norm = (s: string) => s.trim().toLowerCase();

export function shuffle<T>(xs: T[], rnd = Math.random): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Kierroksen kortit: ensin ne, joita ei ole vielä pelattu, eikä kahdella kortilla ole samaa kysymystä tai vastausta
 * (muuten pari olisi arvaus). Palauttaa myös päivitetyn pelattujen joukon.
 */
export function pickRound(cards: Card[], used: Set<string>, n = PAIRS, rnd = Math.random): { round: Card[]; used: Set<string> } {
  const ok = cards.filter(playable);
  let fresh = ok.filter((c) => !used.has(c.id));
  let seen = new Set(used);
  if (fresh.length < Math.min(n, ok.length)) {
    // kaikki pelattu: aloitetaan alusta, mutta otetaan ensin vielä pelaamattomat
    seen = new Set();
    fresh = [...shuffle(fresh, rnd), ...shuffle(ok.filter((c) => used.has(c.id)), rnd)];
  } else fresh = shuffle(fresh, rnd);
  const fronts = new Set<string>(), backs = new Set<string>();
  const round: Card[] = [];
  for (const c of fresh) {
    if (round.length >= n) break;
    if (fronts.has(norm(c.front)) || backs.has(norm(c.back))) continue;
    fronts.add(norm(c.front));
    backs.add(norm(c.back));
    round.push(c);
  }
  round.forEach((c) => seen.add(c.id));
  return { round, used: seen };
}

export const fmtTime = (ms: number) => (ms / 1000).toLocaleString('fi-FI', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s';
