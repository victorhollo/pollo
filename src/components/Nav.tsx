import { PALAUTE_URL } from '../lib/palaute';
// Päävalikko: leveällä näytöllä yläpalkissa, puhelimessa alareunassa. Harvemmin tarvittavat sivut ovat Lisää-valikossa.
import type { ReactNode } from 'react';
import type { Data } from '../lib/db';
import { streak } from '../lib/stats';
import { href } from '../lib/router';
import { isLukio } from '../lib/taso';
import { plural } from '../lib/stats';
import { Drop } from './Drop';
import { Ikoni } from './Ikoni';
import type { Ikoninimi } from '../lib/ikonit';

const MORE = ['viikko', 'kortit', 'kysy', 'tekoaly', 'kuulustelu', 'ratkaisu', 'opinnot', 'yo', 'tilastot', 'asetukset', 'roskakori'];

/** Muut sivut ja lyhyt tieto siitä, mitä niissä on nyt. */
function moreLinks(d: Data): ([string, string, string] | null)[] {
  const lukio = isLukio(d);
  const putki = streak(d);
  return [
    ['kortit', 'Kortit', d.cards.length ? `${plural(d.cards.length, 'kortti', 'korttia')}, haku ja muokkaus` : 'Kaikki kortit yhdessä'],
    ['tekoaly', 'Tekoäly', 'Kysy, kuulustelu ja ratkaisun tarkistus'],
    ...(lukio
      ? ([
          ['opinnot', 'Opinnot', 'Opintopisteet ja YO-kokeet'],
        ] as [string, string, string][])
      : []),
    ['tilastot', 'Tilastot', putki ? `${plural(putki, 'päivä', 'päivää')} putkeen · viikkokooste` : 'Putki, muisti ja viikkokooste'],
    null,
    ['asetukset', 'Asetukset', 'Varmuuskopio, roskakori ja tekoäly'],
  ];
}

export function Nav({ d, page, due, bottom }: { d: Data | null | undefined; page: string; due: number; bottom?: boolean }) {
  const a = (to: string, label: string, ico: Ikoninimi, extra?: ReactNode) => (
    <a href={href(to)} className={page === to ? 'on' : ''} aria-current={page === to ? 'page' : undefined}>
      <Ikoni n={ico} s={22} className="ico-s" />
      <span>{label}</span>
      {extra}
    </a>
  );
  return (
    <nav className={bottom ? 'nav bnav' : 'nav'} aria-label="Päävalikko">
      {bottom && a('', 'Etusivu', 'koti')}
      {a('muistiinpanot', 'Muistiinpanot', 'sivu')}
      {a('kertaa', 'Kertaus', 'kortit', due > 0 && <span className="badge">{due}</span>)}
      {d && (
        <Drop
          btnClass={'nav-more' + (MORE.includes(page) ? ' on' : '')}
          caret={!bottom}
          title="Lisää sivuja"
          ariaLabel="Lisää sivuja"
          label={
            <>
              <Ikoni n="valikko" s={22} className="ico-s" />
              <span>Lisää</span>
            </>
          }
        >
          {(close) =>
            moreLinks(d).map((x, i) =>
              x ? (
                <a key={x[0]} role="menuitem" className="mi" href={href(x[0])} onClick={close}>
                  <b>{x[1]}</b>
                  <span className="small muted">{x[2]}</span>
                </a>
              ) : (
                <div key={i} className="mi-sep" role="separator" />
              ),
            ).concat(
              PALAUTE_URL
                ? [
                    <div key="ps" className="mi-sep" role="separator" />,
                    <a key="palaute" role="menuitem" className="mi" href={PALAUTE_URL} target="_blank" rel="noopener" onClick={close}>
                      <b>Anna palautetta</b>
                      <span className="small muted">Kerro, mikä jumitti tai mitä puuttuu</span>
                    </a>,
                  ]
                : [],
            )
          }
        </Drop>
      )}
    </nav>
  );
}
