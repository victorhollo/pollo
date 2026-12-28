// Sivun yläreunan huomautukset tiedoista: tallennus ei onnistu, synkan kirjautuminen on vanhentunut tai synkka ei toimi.
import { useState } from 'react';
import { downloadBackup } from '../lib/backup';
import { saveAgain, useSaveError } from '../lib/db';
import { startSync, syncNow, useSync } from '../lib/sync';

export function SyncBar() {
  const s = useSync();
  const bad = useSaveError();
  const [trying, setTrying] = useState(false);
  if (bad)
    return (
      <div className="card inset spread syncbar" role="alert">
        <span className="small">
          <b>Muutokset eivät tallennu.</b>{' '}
          {bad.full ? 'Laitteen tai selaimen muisti on täynnä. Vapauta tilaa ja lataa varmuuskopio varmuuden vuoksi.' : 'Selain esti tallennuksen. Lataa varmuuskopio ennen kuin suljet Pöllön.'}
        </span>
        <span className="row">
          <button className="btn" onClick={() => void downloadBackup()}>Lataa varmuuskopio</button>
          <button className="btn ghost" disabled={trying} onClick={() => (setTrying(true), void saveAgain().finally(() => setTrying(false)))}>
            {trying ? 'Tallennetaan…' : 'Yritä uudelleen'}
          </button>
        </span>
      </div>
    );
  if (s.needsLogin)
    return (
      <div className="card inset spread syncbar">
        <span className="small">Synkka Driveen on tauolla, koska Google-kirjautuminen vanheni. Muutokset odottavat tällä laitteella.</span>
        <button className="btn" disabled={s.busy} onClick={() => void startSync()}>
          {s.busy ? 'Synkataan…' : 'Jatka synkkaa'}
        </button>
      </div>
    );
  // yksittäinen häiriö korjaantuu itse, joten siitä ei huomauteta
  if (s.on && (s.fails ?? 0) >= 3)
    return (
      <div className="card inset spread syncbar">
        <span className="small">Synkka ei ole onnistunut. {s.error} Muutokset ovat tallessa tällä laitteella.</span>
        <button className="btn" disabled={s.busy} onClick={() => void syncNow(true)}>
          {s.busy ? 'Synkataan…' : 'Synkkaa nyt'}
        </button>
      </div>
    );
  return null;
}
