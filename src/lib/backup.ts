// Varmuuskopio tiedostoksi ja muistutus, kun synkka ei ole päällä eikä kopiota ole otettu aikoihin.
import { exportData, type Data } from './db';

const LAST = 'pollo.backup.last';
const SNOOZE = 'pollo.backup.snooze';
const DAY = 864e5;
/** Muistutus, kun edellisestä varmuuskopiosta on näin monta päivää. */
export const VALI = 14;

const read = (k: string) => {
  try {
    return Number(localStorage.getItem(k)) || 0;
  } catch {
    return 0;
  }
};
const write = (k: string, v: number) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {
    /* muistutus voi tulla uudelleen */
  }
};

export const lastBackup = () => read(LAST);

export async function downloadBackup() {
  const blob = new Blob([await exportData()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pollo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  write(LAST, Date.now());
}

export const snoozeBackup = (days = 7, now = Date.now()) => write(SNOOZE, now + days * DAY);

/** Päivät edellisestä varmuuskopiosta (null = ei koskaan), tai undefined kun muistutusta ei tarvita. */
export function backupDue(d: Data, syncOn: boolean, now = Date.now()): number | null | undefined {
  if (syncOn || read(SNOOZE) > now) return undefined;
  const pages = d.pages.filter((p) => !p.deleted);
  // vasta kun tallessa on jotain, jonka menettäminen harmittaisi
  if (pages.length < 3 && d.cards.length < 20) return undefined;
  const last = read(LAST);
  if (last) {
    const days = Math.floor((now - last) / DAY);
    return days >= VALI ? days : undefined;
  }
  const first = Math.min(...pages.map((p) => p.created), ...d.cards.map((c) => c.created));
  return now - first >= 7 * DAY ? null : undefined;
}
