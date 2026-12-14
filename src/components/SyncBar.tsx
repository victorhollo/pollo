// Näkyy vain, kun synkka on käytössä mutta Google-kirjautuminen on vanhentunut (kestää tunnin kerrallaan).
import { startSync, useSync } from '../lib/sync';

export function SyncBar() {
  const s = useSync();
  if (!s.needsLogin) return null;
  return (
    <div className="card inset spread syncbar">
      <span className="small">Synkka Driveen on tauolla, koska Google-kirjautuminen vanheni. Muutokset odottavat tällä laitteella.</span>
      <button className="btn" disabled={s.busy} onClick={() => void startSync()}>
        {s.busy ? 'Synkataan…' : 'Jatka synkkaa'}
      </button>
    </div>
  );
}
