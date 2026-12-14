// Pienet yhteiset palat: värit, muistirengas, sivujen ikonit.
import type { CSSProperties } from 'react';
import type { Data, Module, PageType } from '../lib/db';
import { subjectOf } from '../lib/db';

export const hueColor = (h = 30) => `hsl(${h} 52% 40%)`;
export const hueStyle = (h?: number) => ({ '--h': hueColor(h) }) as CSSProperties;
export const modHue = (d: Data, m?: Module) => subjectOf(d, m)?.hue;

export const ICON: Record<PageType, string> = { muistiinpano: '✎', materiaali: '▤', ajatuskartta: '✺', laskuvihko: '∑' };

export const pct = (v: number | null) => (v === null ? 'ei kerrattu' : Math.round(v * 100) + ' %');
export const shortDate = (t: number) => new Date(t).toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric' });

export function Ring({ v, hue }: { v: number | null; hue?: number }) {
  const r = 17, c = 2 * Math.PI * r;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" className="ring" aria-label={`muisti ${pct(v)}`}>
      <circle cx="22" cy="22" r={r} fill="none" stroke="var(--line)" strokeWidth="5" />
      {v !== null && <circle cx="22" cy="22" r={r} fill="none" stroke={hueColor(hue)} strokeWidth="5" strokeDasharray={`${c * v} ${c}`} strokeLinecap="round" transform="rotate(-90 22 22)" />}
      <text x="22" y="26" textAnchor="middle" fontSize="11.5" fill="var(--text)">{v === null ? '–' : Math.round(v * 100)}</text>
    </svg>
  );
}
