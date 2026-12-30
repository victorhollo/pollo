// Kalenteritiedosto (.ics): tulevat kokeet, YO-kokeet ja läksyt koko päivän tapahtumina.
// Tunnisteet (UID) pysyvät samoina, joten uudelleen tuotu tapahtuma voi päivittyä vanhan päälle.
import { examDateOf, type Data } from './db';
import { yoDays } from './yo';

export type IcsKind = 'kokeet' | 'yo' | 'laksyt';
export interface IcsEvent {
  uid: string;
  date: string; // yyyy-mm-dd
  title: string;
  desc?: string;
  kind: IcsKind;
}

const today = (now: number) => {
  const t = new Date(now);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

export function icsEvents(d: Data, now = Date.now()): IcsEvent[] {
  const from = today(now);
  const subj = new Map(d.subjects.map((s) => [s.id, s]));
  const mods = new Map(d.modules.map((m) => [m.id, m]));
  const out: IcsEvent[] = [];
  for (const m of d.modules) {
    const date = examDateOf(d, m);
    if (date && date >= from && m.grade === undefined) out.push({ uid: `koe-${m.id}`, date, title: `Koe: ${m.code} ${m.name}`.trim(), desc: subj.get(m.subjectId)?.name, kind: 'kokeet' });
  }
  for (const y of yoDays(d)) out.push({ uid: `yo-${y.s.id}-${y.date}`, date: y.date, title: `YO-koe: ${y.s.name}`, kind: 'yo' });
  for (const l of d.laksyt) {
    if (!l.due || l.done || l.due < from) continue;
    const m = l.moduleId ? mods.get(l.moduleId) : undefined;
    out.push({ uid: `laksy-${l.id}`, date: l.due, title: `Läksy: ${m ? m.code + ' ' : ''}${l.text}`, kind: 'laksyt' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'fi'));
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Rivit taitetaan 75 tavun kohdalta (RFC 5545); jatkorivi alkaa välilyönnillä. */
function fold(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const ymd = (s: string) => s.replace(/-/g, '');
const next = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return t.toISOString().slice(0, 10);
};

export function icsText(evs: IcsEvent[], now = Date.now()): string {
  const stamp = new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pollo//Opiskelu//FI', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Pöllö'];
  for (const e of evs) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@pollo`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(next(e.date))}`, `SUMMARY:${esc(e.title)}`);
    if (e.desc) lines.push(`DESCRIPTION:${esc(e.desc)}`);
    lines.push('TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
