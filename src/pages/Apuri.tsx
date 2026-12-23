// Opiskeluapuri: kaikki tekoälytoiminnot yhdessä paikassa.
import { useState } from 'react';
import { Owl3D } from '../components/Owl';
import { ScopePick, scopeName, scopeOf, scopeQuery } from '../components/ScopePick';
import { hasKey } from '../lib/ai';
import { useData } from '../lib/db';
import type { Scope } from '../lib/kysy';
import { noteTarget } from '../lib/notes';
import { go, href } from '../lib/router';
import { Ikoni } from '../components/Ikoni';

export function ApuriPage({ query }: { query: URLSearchParams }) {
  const d = useData()!;
  const [scope, setScope] = useState<Scope>(() => scopeOf(query));
  const [q, setQ] = useState('');
  const sq = scopeQuery(scope);
  const mod = scope.kind === 'moduuli' ? scope.id : noteTarget(d)?.id;
  const mq = mod ? `moduuli=${mod}` : '';
  const ai = hasKey();
  const rows: [string, string, string][] = [
    ['Kuvista', 'Kuva kirjan sivusta muistiinpanoiksi', `uusi?tapa=kuvat&${mq}`],
    ['Tiedostosta', 'PDF, PowerPoint tai Word', `uusi?tapa=tiedosto&${mq}`],
    ['Tekstistä', 'Liitä kirjan luku tai moniste', `uusi?tapa=teksti&${mq}`],
    ['Digikirjasta', 'Nova ja Kampus yhdellä painalluksella', 'kirjanmerkki'],
    ...(mq ? ([['Harjoituskoe', 'Koko moduulin koe pisteineen', `harjoituskoe?${mq}`]] as [string, string, string][]) : []),
  ];
  return (
    <div className="narrow apu">
      <section className="apu-hero">
        <div className="apu-hero-t">
          <h1>Mitä opiskellaan?</h1>
          <form
            className="apu-ask"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) go(`kysy?heti=1&q=${encodeURIComponent(q.trim())}${sq.replace('?', '&')}`);
            }}
          >
            <input type="text" aria-label="Kysy materiaalistasi" placeholder="Kysy muistiinpanoista…" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn go" disabled={!q.trim()}>{ai ? 'Kysy' : 'Hae'}</button>
          </form>
          <div className="apu-scope">
            <label htmlFor="apu-scope">Materiaali</label>
            <ScopePick d={d} id="apu-scope" scope={scope} onPick={setScope} />
          </div>
        </div>
        <Owl3D oksa />
      </section>
      {!ai && (
        <p className="apu-key">
          Tekoäly tarvitsee avaimen. Ilmaisen saa minuutissa. <a href={href('asetukset')}>Lisää avain asetuksissa</a>
        </p>
      )}
      <div className="apu-big stagger">
        <a className="apu-c" href={href(`kuulustelu${sq}`)}>
          <svg viewBox="0 0 120 72" aria-hidden="true"><path className="a" d="M14 8h52a10 10 0 0 1 10 10v16a10 10 0 0 1-10 10H34L20 56V44h-6A10 10 0 0 1 4 34V18A10 10 0 0 1 14 8z" /><path className="b" d="M88 26h18a10 10 0 0 1 10 10v14a10 10 0 0 1-10 10h-2v10L92 60H66a10 10 0 0 1-9-6" /><path className="c" d="M20 21h36M20 31h22" /></svg>
          <b>Kuulustelu</b>
          <span>Pöllö kysyy, sinä selität omin sanoin. Heikot kohdat saat korteiksi.</span>
        </a>
        <a className="apu-c" href={href(`ratkaisu${mq ? '?' + mq : ''}`)}>
          <svg viewBox="0 0 120 72" aria-hidden="true"><rect className="b" x="8" y="4" width="74" height="64" rx="10" /><path className="c" d="M20 20h40M20 34h30M20 48h36" /><circle className="a" cx="92" cy="46" r="20" /><path className="d" d="M83 46l7 7 12-14" /></svg>
          <b>Tarkista ratkaisu</b>
          <span>Ota kuva laskustasi. Näet, missä vaiheessa virhe on, tai saat vain vihjeen.</span>
        </a>
      </div>
      <section aria-labelledby="apu-tee">
        <h2 id="apu-tee">Tee materiaalista</h2>
        <ul className="apu-rows stagger">
          {rows.map(([t, s, to]) => (
            <li key={t}>
              <a href={href(to.replace(/&$/, ''))}>
                <b>{t}</b>
                <span>{s}</span>
                <i aria-hidden="true"><Ikoni n="oikea" s={20} /></i>
              </a>
            </li>
          ))}
        </ul>
        <p className="small muted">Kortit, visa ja ajatuskartta tehdään muistiinpanon omalla sivulla{scope.kind === 'moduuli' ? <>: <a href={href(`moduuli/${scope.id}`)}>{scopeName(d, scope)}</a></> : ''}. Kertauksessa saat vihjeen ja muistisäännön kortin alta.</p>
      </section>
    </div>
  );
}
