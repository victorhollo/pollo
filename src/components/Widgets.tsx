import { useState } from 'react';
import { livePages, updateSettings, useData, type Data } from '../lib/db';
import { href } from '../lib/router';
import { pageTitle } from '../lib/title';
import { tasoOf } from '../lib/taso';
import { toast } from '../App';
import { MuistiAikajana } from '../pages/Home';
import { Arvosanat, Forecast, Heat, Kpis, Muisti } from '../pages/Tilastot';
import { Ikoni } from './Ikoni';

/** Etusivun omat osiot: opiskelija valitsee, mitä näkyy ja missä järjestyksessä. */
type W = { id: string; name: string; desc: string; lukio?: boolean; el: (d: Data, edit: boolean) => React.ReactNode };

const APP: [string, string][] = [
  ['kertaa', 'Kertaus'], ['muistiinpanot', 'Muistiinpanot'], ['kortit', 'Kortit'], ['kysy', 'Kysy'],
  ['tilastot', 'Tilastot'], ['viikko', 'Viikkokooste'], ['opinnot', 'Opinnot'], ['yo', 'YO-kokeet'],
  ['jakso', 'Jakso ja koepäivät'], ['asetukset', 'Asetukset'],
];

const WIDGETS: W[] = [
  { id: 'linkit', name: 'Pikanapit', desc: 'Omat napit sivuille, joille haluat hypätä suoraan.', el: (d, e) => <Linkit d={d} edit={e} /> },
  { id: 'aikajana', name: 'Muistiaikajana', desc: 'Kaikki moduulit ja kuinka hyvin muistat ne nyt.', lukio: true, el: () => <MuistiAikajana /> },
  { id: 'muistio', name: 'Pikamuistio', desc: 'Vapaa muistilappu: tehtävät, ideat, muistettavat.', el: (d) => <Muistio d={d} /> },
  { id: 'putki', name: 'Putki ja luvut', desc: 'Opiskeluputki, viikon vastaukset ja muisti.', el: (d) => <Kpis d={d} /> },
  { id: 'kalenteri', name: 'Opiskelupäivät', desc: 'Kalenteri päivistä, joina olet kerrannut.', el: (d) => <Heat d={d} /> },
  { id: 'ennuste', name: 'Tulevat kertaukset', desc: 'Montako korttia tulee kerrattavaksi lähipäivinä.', el: (d) => <Forecast d={d} /> },
  { id: 'muisti', name: 'Muisti aineittain', desc: 'Mitkä aineet muistat hyvin ja mitkä haalistuvat.', el: (d) => <Muisti d={d} /> },
  { id: 'arvosanat', name: 'Arvosanat', desc: 'Moduulien arvosanat ja keskiarvo.', lukio: true, el: (d) => <Arvosanat d={d} /> },
];

export function homeIds(d: Data): string[] {
  const lukio = tasoOf(d) === 'lukio';
  const ok = (id: string) => WIDGETS.some((w) => w.id === id && (lukio || !w.lukio));
  return (d.settings.home ?? (lukio ? ['aikajana', 'linkit'] : ['linkit', 'putki'])).filter(ok);
}

export function Widgets() {
  const d = useData()!;
  const [edit, setEdit] = useState(false);
  const lukio = tasoOf(d) === 'lukio';
  const ids = homeIds(d);
  const set = (home: string[]) => updateSettings({ home });
  const move = (i: number, by: number) => {
    const a = [...ids];
    [a[i], a[i + by]] = [a[i + by], a[i]];
    set(a);
  };
  const off = WIDGETS.filter((w) => !ids.includes(w.id) && (lukio || !w.lukio));
  return (
    <div className={'wg' + (edit ? ' editing' : '')}>
      {ids.map((id, i) => {
        const w = WIDGETS.find((x) => x.id === id)!;
        return (
          <div key={id} className="wg-item">
            {edit && (
              <div className="wg-bar">
                <b>{w.name}</b>
                <button className="btn ghost small" disabled={i === 0} aria-label={`Siirrä ${w.name} ylös`} onClick={() => move(i, -1)}><Ikoni n="ylos" /></button>
                <button className="btn ghost small" disabled={i === ids.length - 1} aria-label={`Siirrä ${w.name} alas`} onClick={() => move(i, 1)}><Ikoni n="alas" /></button>
                <button
                  className="btn ghost small"
                  onClick={() => {
                    set(ids.filter((x) => x !== id));
                    toast(`${w.name} poistettu etusivulta.`, { label: 'Kumoa', run: () => set(ids) });
                  }}
                >
                  Poista
                </button>
              </div>
            )}
            {w.el(d, edit)}
          </div>
        );
      })}
      {edit && (
        <section className="sheet wg-add" aria-labelledby="wg-add-h">
          <div className="sec-h">
            <h2 id="wg-add-h">Lisää etusivulle</h2>
          </div>
          {off.length ? (
            <ul className="wg-cat">
              {off.map((w) => (
                <li key={w.id}>
                  <button onClick={() => set([...ids, w.id])}>
                    <b>+ {w.name}</b>
                    <span className="small muted">{w.desc}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Kaikki osiot ovat jo etusivulla.</p>
          )}
        </section>
      )}
      <div className="wg-foot">
        <button className={'btn ' + (edit ? 'main' : 'ghost')} onClick={() => setEdit(!edit)}>
          {edit ? 'Valmis' : 'Muokkaa etusivua'}
        </button>
      </div>
    </div>
  );
}

function Linkit({ d, edit }: { d: Data; edit: boolean }) {
  const links = d.settings.links ?? [];
  const [adding, setAdding] = useState(false);
  const [to, setTo] = useState('');
  const mods = d.modules;
  const pages = livePages(d).sort((a, b) => b.updated - a.updated).slice(0, 60);
  const labelOf = (t: string) =>
    APP.find((x) => x[0] === t)?.[1] ??
    (t.startsWith('moduuli/') ? mods.find((m) => 'moduuli/' + m.id === t)?.code : undefined) ??
    (t.startsWith('sivu/') ? (() => { const p = pages.find((x) => 'sivu/' + x.id === t) ?? d.pages.find((x) => 'sivu/' + x.id === t); return p ? pageTitle(p) : undefined; })() : undefined) ??
    t;
  const save = (l: typeof links) => updateSettings({ links: l });
  return (
    <section className="sheet wg-links" aria-labelledby="wl-h">
      <div className="sec-h">
        <h2 id="wl-h">Pikanapit</h2>
      </div>
      <div className="wl-row">
        {links.map((l, i) => (
          <span key={l.to + i} className="wl-chip">
            <a href={href(l.to)}>{l.label}</a>
            {edit && (
              <button
                aria-label={`Poista nappi ${l.label}`}
                onClick={() => {
                  save(links.filter((_, j) => j !== i));
                  toast('Nappi poistettu.', { label: 'Kumoa', run: () => save(links) });
                }}
              >
                <Ikoni n="sulje" s={16} />
              </button>
            )}
          </span>
        ))}
        {!adding && (
          <button className="wl-new" onClick={() => setAdding(true)}>
            + Lisää nappi
          </button>
        )}
      </div>
      {!links.length && !adding && <p className="small muted">Lisää napit sivuille, joita käytät eniten: muistiinpano, moduuli tai vaikka Kortit.</p>}
      {adding && (
        <form
          className="wl-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!to) return;
            save([...links, { to, label: labelOf(to) }]);
            setTo('');
            setAdding(false);
          }}
        >
          <select aria-label="Mihin nappi vie" value={to} onChange={(e) => setTo(e.target.value)} autoFocus>
            <option value="">Valitse, mihin nappi vie…</option>
            <optgroup label="Sivut">
              {APP.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
            </optgroup>
            {mods.length > 0 && (
              <optgroup label={tasoOf(d) === 'lukio' ? 'Moduulit' : 'Kurssit'}>
                {mods.map((m) => <option key={m.id} value={'moduuli/' + m.id}>{m.code} {m.name}</option>)}
              </optgroup>
            )}
            {pages.length > 0 && (
              <optgroup label="Muistiinpanot ja sivut">
                {pages.map((p) => <option key={p.id} value={'sivu/' + p.id}>{pageTitle(p)}</option>)}
              </optgroup>
            )}
          </select>
          <button className="btn main" type="submit" disabled={!to}>Lisää</button>
          <button className="btn ghost" type="button" onClick={() => setAdding(false)}>Peruuta</button>
        </form>
      )}
    </section>
  );
}

function Muistio({ d }: { d: Data }) {
  const [t, setT] = useState(d.settings.memo ?? '');
  return (
    <section className="sheet wg-memo" aria-labelledby="wm-h">
      <div className="sec-h">
        <h2 id="wm-h">Pikamuistio</h2>
      </div>
      <textarea
        aria-labelledby="wm-h"
        value={t}
        placeholder="Kirjoita tähän mitä vain: tehtävät, muistettavat, ideat…"
        onChange={(e) => setT(e.target.value)}
        onBlur={() => t !== (d.settings.memo ?? '') && updateSettings({ memo: t })}
        rows={4}
      />
    </section>
  );
}
