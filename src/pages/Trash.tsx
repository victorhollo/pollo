import { toast } from '../App';
import { ICON } from '../components/ui';
import { purgePage, restorePage, useData } from '../lib/db';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { Ikoni } from '../components/Ikoni';

export function Trash() {
  const d = useData()!;
  const del = d.pages.filter((p) => p.deleted).sort((a, b) => b.deleted! - a.deleted!);
  return (
    <div className="narrow">
      <div className="crumb">
        <a href={href('asetukset')}>Asetukset</a>
      </div>
      <h1 className="h1">Roskakori</h1>
      <p className="lead">Poistetut sivut odottavat täällä kortteineen ja kertaushistorioineen. Mitään ei poisteta, ellet itse tyhjennä.</p>
      {del.length === 0 && <div className="empty">Roskakori on tyhjä.</div>}
      <div className="pages">
        {del.map((p) => {
          const m = d.modules.find((x) => x.id === p.moduleId);
          const n = d.cards.filter((c) => c.pageId === p.id).length;
          return (
            <div key={p.id} className="pagerow">
              <span className="ico"><Ikoni n={ICON[p.type]} /></span>
              <a className="ptitle ell" href={href(`sivu/${p.id}`)}>{pageTitle(p)}</a>
              <span className="date">
                {m?.code} · {plural(n, 'kortti', 'korttia')} · poistettu {new Date(p.deleted!).toLocaleDateString('fi-FI')}
              </span>
              <button className="btn" onClick={() => (restorePage(p.id), toast('Palautettu.'))}>Palauta</button>
              <button
                className="btn ghost"
                onClick={() => confirm(`Poistetaanko "${pageTitle(p)}" lopullisesti? Tätä ei voi perua.`) && (purgePage(p.id), toast('Poistettu lopullisesti.'))}
              >
                Poista lopullisesti
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
