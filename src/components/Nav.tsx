import { PALAUTE_URL } from '../lib/palaute';
// Päävalikko: leveällä näytöllä yläpalkissa, puhelimessa alareunassa. Harvemmin tarvittavat sivut ovat Lisää-valikossa.
import type { ReactNode } from 'react';
import type { Data } from '../lib/db';
import { streak } from '../lib/stats';
import { yhteensa } from '../lib/opinnot';
import { href } from '../lib/router';
import { isLukio } from '../lib/taso';
import { plural } from '../lib/stats';
import { Drop } from './Drop';

const MORE = ['viikko', 'kortit', 'kysy', 'opinnot', 'yo', 'tilastot', 'asetukset', 'roskakori'];

const Ico = ({ children }: { children: ReactNode }) => (
  <svg className="ico-s" width="22" height="22" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

/** Muut sivut ja lyhyt tieto siitä, mitä niissä on nyt. */
function moreLinks(d: Data): ([string, string, string] | null)[] {
  const lukio = isLukio(d);
  const putki = streak(d);
  const bin = d.pages.filter((p) => p.deleted).length;
  return [
    ['viikko', 'Viikko', 'Mennyt ja tuleva viikko'],
    ['kortit', 'Kortit', d.cards.length ? `${plural(d.cards.length, 'kortti', 'korttia')}, haku ja muokkaus` : 'Kaikki kortit yhdessä'],
    ['kysy', 'Kysy', 'Vastaus omista muistiinpanoista'],
    ...(lukio
      ? ([
          ['opinnot', 'Opinnot', d.settings.current ? `${yhteensa(d, d.settings.current).done} / 150 opintopistettä` : 'Opintopisteet ja suunnitelma'],
          ['yo', 'YO-kokeet', 'Päivät ja valmistautuminen'],
        ] as [string, string, string][])
      : []),
    ['tilastot', 'Tilastot', putki ? `${plural(putki, 'päivä', 'päivää')} putkeen` : 'Putki, muisti ja arvosanat'],
    null,
    ['asetukset', 'Asetukset', 'Synkka, varmuuskopio ja tekoäly'],
    ['roskakori', 'Roskakori', bin ? plural(bin, 'sivu', 'sivua') : 'Tyhjä'],
  ];
}

export function Nav({ d, page, due, bottom }: { d: Data | null | undefined; page: string; due: number; bottom?: boolean }) {
  const a = (to: string, label: string, ico: ReactNode, extra?: ReactNode) => (
    <a href={href(to)} className={page === to ? 'on' : ''} aria-current={page === to ? 'page' : undefined}>
      <Ico>{ico}</Ico>
      <span>{label}</span>
      {extra}
    </a>
  );
  return (
    <nav className={bottom ? 'nav bnav' : 'nav'} aria-label="Päävalikko">
      {bottom && a('', 'Etusivu', <path d="M2.5 8 9 2.5 15.500 8v7.500h-4.500v-4.500h-4v4.500h-4.500z" />)}
      {a('muistiinpanot', 'Muistiinpanot', <path d="M4 2.500h7l3 3v10H4zM6.500 8.500h5M6.500 11.500h5" />)}
      {a('kertaa', 'Kertaus', <path d="M14.500 6A6 6 0 1 0 15 9.500M14.800 2.500V6h-3.500" />, due > 0 && <span className="badge">{due}</span>)}
      {d && (
        <Drop
          btnClass={'nav-more' + (MORE.includes(page) ? ' on' : '')}
          caret={!bottom}
          title="Lisää sivuja"
          ariaLabel="Lisää sivuja"
          label={
            <>
              <Ico><path d="M3 5h12M3 9h12M3 13h12" /></Ico>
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
