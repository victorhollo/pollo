// Pöllö auki monessa välilehdessä (tai asennettuna ja selaimessa yhtä aikaa). Tallennus (db.ts: commit) yhdistää toisen
// välilehden muutokset ennen kirjoitusta. Täällä välilehdet kertovat toisilleen, että uutta on tullut.
import { onStored, pullStored, setTabMerge, uid, type SyncData } from './db';
import { mergeSnaps } from './syncMerge';

/** Tämän välilehden (`mine`) ja selaimen muistin (`disk`) yhdistelmä samoilla säännöillä kuin synkassa. */
export function mergeTabs(mine: SyncData, disk: SyncData, now = Date.now()): SyncData {
  // ei versioita historiaan: kyse on samasta laitteesta, ei ristiriidasta
  const base = Object.fromEntries([...mine.data.pages, ...disk.data.pages].map((p) => [p.id, Infinity]));
  const { data, stamps, gone } = mergeSnaps(mine, disk, base, now, uid).snap;
  return { data, stamps, gone };
}

setTabMerge(mergeTabs); // ennen kuin tiedot ladataan (loadData)

export function startTabs() {
  const ch = 'BroadcastChannel' in window ? new BroadcastChannel('pollo') : null;
  let timer = 0;
  const pull = () => void pullStored().catch((e) => console.error('Välilehtien yhdistäminen', e));
  onStored(() => ch?.postMessage('uutta'));
  ch?.addEventListener('message', () => {
    clearTimeout(timer);
    timer = window.setTimeout(pull, 150);
  });
  // puhelin jäädyttää taustalla olevan välilehden, jolloin viesti jää saamatta: tarkistetaan palatessa
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && pull());
}
