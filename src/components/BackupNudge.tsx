// Etusivun muistutus varmuuskopiosta, kun tiedot ovat vain tässä selaimessa.
import { useState } from 'react';
import { toast } from '../App';
import { backupDue, downloadBackup, snoozeBackup } from '../lib/backup';
import { useData } from '../lib/db';
import { href } from '../lib/router';
import { GOOGLE_CLIENT_ID, useSync } from '../lib/sync';

export function BackupNudge() {
  const d = useData()!;
  const sync = useSync();
  const [, tick] = useState(0);
  const due = backupDue(d, sync.on);
  if (due === undefined) return null;
  const save = async () => {
    await downloadBackup();
    tick((x) => x + 1);
    toast('Varmuuskopio ladattu. Pidä tiedosto tallessa, esimerkiksi pilvessä tai sähköpostissa itsellesi.');
  };
  return (
    <section className="card inset bk" aria-labelledby="bk-h">
      <div>
        <h2 id="bk-h" className="bk-h">Ota varmuuskopio</h2>
        <p className="small muted">
          Tiedot ovat vain tässä selaimessa. {due === null ? 'Varmuuskopiota ei ole vielä otettu.' : `Edellisestä varmuuskopiosta on ${due} päivää.`}
          {GOOGLE_CLIENT_ID && (
            <>
              {' '}
              Voit myös <a href={href('asetukset')}>synkata ne Driveen</a>.
            </>
          )}
        </p>
      </div>
      <div className="row bk-acts">
        <button className="btn" onClick={() => void save()}>Lataa varmuuskopio</button>
        <button className="btn ghost" onClick={() => (snoozeBackup(), tick((x) => x + 1))}>Myöhemmin</button>
      </div>
    </section>
  );
}
