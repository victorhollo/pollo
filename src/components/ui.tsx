// Pienet yhteiset palat: värit, muistirengas, sivujen ikonit.
import type { CSSProperties } from 'react';
import type { Data, Module, PageType } from '../lib/db';
import { subjectOf } from '../lib/db';
import { href } from '../lib/router';
import type { Ikoninimi } from '../lib/ikonit';

// Ei aihekohtaisia sävyjä (design/style.md): sävy säilyy tiedoissa, mutta väri on aina muste.
export const hueColor = (_h?: number) => 'var(--text)';
export const hueStyle = (h?: number) => ({ '--h': hueColor(h) }) as CSSProperties;
export const modHue = (d: Data, m?: Module) => subjectOf(d, m)?.hue;

export const ICON: Record<PageType, Ikoninimi> = { muistiinpano: 'sivu', materiaali: 'liite', ajatuskartta: 'kartta', laskuvihko: 'lasku', harjoitus: 'kirjoita' };

export const pct = (v: number | null) => (v === null ? 'ei kerrattu' : Math.round(v * 100) + ' %');
export const shortDate = (t: number) => new Date(t).toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric' });

/** Muistin luokka: hyvä ≥ 75 %, kohtalainen 50–74 %, heikko < 50 %, null = ei vielä kerrattu. */
export const memClass = (v: number | null | undefined) => (v == null ? 'plan' : v >= 0.75 ? 'hi' : v >= 0.5 ? 'mid' : 'lo');

export function Ring({ v }: { v: number | null; hue?: number }) {
  const r = 18, c = 2 * Math.PI * r;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" className="ring" aria-label={`muisti ${pct(v)}`}>
      <circle cx="22" cy="22" r={r} fill="none" stroke="var(--line)" strokeWidth="4" strokeDasharray={v === null ? '3 4' : undefined} />
      {v !== null && <circle cx="22" cy="22" r={r} fill="none" stroke={v < 0.5 ? 'var(--bad)' : 'var(--cyan)'} strokeWidth="4" strokeDasharray={`${c * v} ${c}`} strokeLinecap="round" transform="rotate(-90 22 22)" />}
      <text x="22" y="26.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text)">{v === null ? '–' : Math.round(v * 100)}</text>
    </svg>
  );
}

/** Yhteen kuuluvien sivujen välilehdet (esim. Tilastot | Viikko). */
export function SubTabs({ items, on, label }: { items: [string, string][]; on: string; label: string }) {
  return (
    <nav className="tabs" aria-label={label}>
      {items.map(([to, l]) => (
        <a key={to} href={href(to)} className={to === on ? 'on' : ''} aria-current={to === on ? 'page' : undefined}>
          {l}
        </a>
      ))}
    </nav>
  );
}
