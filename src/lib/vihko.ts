// Laskuvihko: sivu, jolla on laskutehtäviä. Tallennetaan sivun tekstiin JSONina, jotta versiohistoria,
// synkka, roskakori ja vienti toimivat kuten muillakin sivuilla. noteHtml() näyttää sen tavallisena sivuna.

export interface Tehtava {
  id: string;
  q: string; // tehtävänanto, kaavat $…$
  steps: string[]; // ratkaisun vaiheet, kukin rivi LaTeXia
  ans: string; // vastaus, kaavat $…$
  /** ok = ratkesi, ei = ei ratkennut (siitä tehtiin tehtäväkortti) */
  state?: 'ok' | 'ei';
  /** Tehtävä, josta tämä tehtiin uusilla luvuilla. */
  from?: string;
}

const MARK = '{"laskuvihko":1';
export const isVihko = (body: string) => body.startsWith(MARK);

export function readVihko(body: string): Tehtava[] {
  if (!isVihko(body)) return [];
  try {
    const t = JSON.parse(body).tehtavat;
    if (!Array.isArray(t)) return [];
    return t
      .filter((x) => x && typeof x.id === 'string')
      .map((x) => ({
        id: x.id,
        q: String(x.q ?? ''),
        steps: Array.isArray(x.steps) ? x.steps.map(String) : [],
        ans: String(x.ans ?? ''),
        ...(x.state === 'ok' || x.state === 'ei' ? { state: x.state } : {}),
        ...(typeof x.from === 'string' ? { from: x.from } : {}),
      }));
  } catch {
    return [];
  }
}

export const writeVihko = (t: Tehtava[]) => MARK + ',"tehtavat":' + JSON.stringify(t) + '}';

export const emptyTask = (id: string): Tehtava => ({ id, q: '', steps: [''], ans: '' });
const used = (t: Tehtava) => t.q.trim() || t.steps.some((s) => s.trim()) || t.ans.trim();
export const usedTasks = (list: Tehtava[]) => list.filter(used);

/** Tehtäväkortin vastaus: ratkaisun vaiheet kaavariveinä ja vastaus. */
export const taskBack = (t: Tehtava) =>
  [...t.steps.filter((s) => s.trim()).map((s) => `$$${s.trim()}$$`), t.ans.trim() && `Vastaus: ${t.ans.trim()}`].filter(Boolean).join('\n');
