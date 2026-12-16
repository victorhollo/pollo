// Muistiinpanot-sivun apurit: mihin uusi muistiinpano menee ja miten lista ryhmitellään.
import { inJakso, type Data, type Module, type Page } from './db';
import { lessonGuess } from './lukkari';
import { recentOpened } from './recent';

const live = (d: Data) => d.modules.filter((m) => d.subjects.some((s) => s.id === m.subjectId));

/** Uuden muistiinpanon moduuli: tunti nyt → viimeksi avattu → viimeksi muokattu → nykyisen jakson ensimmäinen → mikä tahansa. */
export function noteTarget(d: Data, now = new Date()): Module | undefined {
  const ms = live(d);
  if (!ms.length) return;
  const g = lessonGuess(d, now);
  if (g) return g.m;
  for (const r of recentOpened()) {
    const id = r.k === 'moduuli' ? r.id : d.pages.find((p) => p.id === r.id && !p.deleted)?.moduleId;
    const m = ms.find((x) => x.id === id);
    if (m) return m;
  }
  const last = d.pages.filter((p) => !p.deleted && ms.some((m) => m.id === p.moduleId)).sort((a, b) => b.updated - a.updated)[0];
  if (last) return ms.find((m) => m.id === last.moduleId);
  return ms.find((m) => inJakso(m, d.settings.current)) ?? ms[0];
}

/** Lyhyt nimi valintaan: koodi tai nimi. */
export const modLabel = (m: Module) => m.code || m.name;

export type NoteGroup = { label: string; pages: Page[] };

/** Tänään / Tällä viikolla / Tässä kuussa / Aiemmin – uusin ensin, kiinnitetyt ensimmäisinä omana ryhmänään. */
export function groupNotes(pages: Page[], now = new Date()): NoteGroup[] {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const week = day - ((now.getDay() + 6) % 7) * 864e5;
  const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const out: NoteGroup[] = [
    { label: 'Kiinnitetyt', pages: [] },
    { label: 'Tänään', pages: [] },
    { label: 'Tällä viikolla', pages: [] },
    { label: 'Tässä kuussa', pages: [] },
    { label: 'Aiemmin', pages: [] },
  ];
  for (const p of [...pages].sort((a, b) => b.updated - a.updated)) {
    const i = p.pinned ? 0 : p.updated >= day ? 1 : p.updated >= week ? 2 : p.updated >= month ? 3 : 4;
    out[i].pages.push(p);
  }
  return out.filter((g) => g.pages.length);
}
