// Asetukset › Kalenteriin: tulevat kokeet, YO-kokeet ja läksyt .ics-tiedostona puhelimen tai Googlen kalenteriin.
import { useState } from 'react';
import { toast } from '../App';
import { useData } from '../lib/db';
import { download } from '../lib/export';
import { icsEvents, icsText, type IcsKind } from '../lib/ics';

const NAMES: [IcsKind, string][] = [
  ['kokeet', 'Moduulien kokeet'],
  ['yo', 'YO-kokeet'],
  ['laksyt', 'Läksyt'],
];

export function IcsBox() {
  const d = useData()!;
  const [pick, setPick] = useState<Record<IcsKind, boolean>>({ kokeet: true, yo: true, laksyt: true });
  const all = icsEvents(d);
  const evs = all.filter((e) => pick[e.kind]);
  const save = () => {
    download('Pöllö kalenteri.ics', icsText(evs), 'text/calendar');
    toast(`Kalenteritiedosto ladattu (${evs.length} ${evs.length === 1 ? 'tapahtuma' : 'tapahtumaa'}). Avaa se, niin kalenteri tuo tapahtumat.`);
  };
  return (
    <div className="ics" role="group" aria-labelledby="ics-h">
      <h3 id="ics-h">Kalenteriin</h3>
      <p className="small muted">Tulevat kokeet ja läksyt koko päivän tapahtumina puhelimen tai Googlen kalenteriin. Kun päiviä muuttuu, lataa tiedosto uudelleen.</p>
      <div className="ics-opts">
        {NAMES.map(([k, name]) => {
          const n = all.filter((e) => e.kind === k).length;
          return (
            <label key={k} className="row small" style={{ gap: 6 }}>
              <input type="checkbox" checked={pick[k]} onChange={(e) => setPick({ ...pick, [k]: e.target.checked })} /> {name} <span className="muted">({n})</span>
            </label>
          );
        })}
      </div>
      <button className="btn" disabled={!evs.length} onClick={save}>
        Lataa kalenteritiedosto
      </button>
      {!all.length && <p className="small muted">Ei vielä tulevia kokeita tai läksyjä. Koepäivät tulevat jakson palkeista ja YO-sivulta.</p>}
    </div>
  );
}
