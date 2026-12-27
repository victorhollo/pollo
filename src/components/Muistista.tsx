// Kirjoita muistista: vain otsikot näkyvät, opiskelija kirjoittaa muistinsa varassa ja vertaa sitten muistiinpanoon.
// Muistiinpano ei muutu. Luonnokset säilyvät tällä laitteella sivun latauksen yli. Ei tekoälyä.
import { useEffect, useMemo, useState } from 'react';
import { toast } from '../App';
import type { Page } from '../lib/db';
import { compareRecall, markMissing, noteMd, noteSections, termLine } from '../lib/note';
import { termCard, type Kohta } from '../lib/quickCards';
import { href } from '../lib/router';
import { pageTitle } from '../lib/title';
import { Kortiksi } from './FoundCards';
import { NoteView } from './NoteView';

type Luonnos = { t: Record<string, string>; vs?: boolean };
const KEY = (id: string) => `pollo.muistista.${id}`;
const load = (id: string): Luonnos => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(id)) ?? '{}') as Partial<Luonnos>;
    return { t: v.t && typeof v.t === 'object' ? v.t : {}, vs: !!v.vs };
  } catch {
    return { t: {} };
  }
};

/** Puuttuvasta termistä kortti: termi ja rivi, jolla se on muistiinpanossa. */
const missCard = (md: string, term: string): Kohta | null => {
  const line = termLine(md, term);
  return line ? termCard(term, line) : null;
};

export function Muistista({ page }: { page: Page }) {
  const title = pageTitle(page);
  const osiot = useMemo(() => noteSections(noteMd(page.body), title), [page.body, title]);
  const [l, setL] = useState<Luonnos>(() => load(page.id));
  useEffect(() => {
    try {
      if (Object.values(l.t).some((x) => x.trim()) || l.vs) localStorage.setItem(KEY(page.id), JSON.stringify(l));
      else localStorage.removeItem(KEY(page.id));
    } catch {
      /* tallennustila täynnä: luonnos säilyy vain tämän käynnin ajan */
    }
  }, [l, page.id]);
  const key = (i: number) => `${i}:${osiot[i].head}`;
  const write = (i: number, v: string) => setL((x) => ({ ...x, t: { ...x.t, [key(i)]: v } }));
  const anything = osiot.some((_, i) => (l.t[key(i)] ?? '').trim());
  const clear = () => {
    const was = l;
    setL({ t: {} });
    toast('Teksti tyhjennetty.', { label: 'Kumoa', run: () => setL(was) });
  };
  const back = href(`sivu/${page.id}`);

  if (!osiot.length)
    return (
      <div className="card inset stack">
        <p style={{ margin: 0 }}>Muistiinpanossa ei ole vielä tekstiä, johon verrata.</p>
        <a className="btn" style={{ alignSelf: 'flex-start' }} href={back}>Takaisin muistiinpanoon</a>
      </div>
    );

  return (
    <div className="stack mu">
      <div className="card inset mu-top">
        <div>
          <h2 style={{ margin: 0 }}>Kirjoita muistista</h2>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            {l.vs
              ? 'Oma tekstisi muistiinpanon vieressä. Muistiinpano ei muuttunut.'
              : 'Kirjoita jokaisen otsikon alle, mitä muistat. Älä katso muistiinpanoa. Teksti säilyy tällä laitteella.'}
          </p>
        </div>
        <div className="row">
          {l.vs ? (
            <button className="btn main" onClick={() => setL((x) => ({ ...x, vs: false }))}>Jatka kirjoittamista</button>
          ) : (
            <button className="btn main" disabled={!anything} title={anything ? '' : 'Kirjoita ensin jotain.'} onClick={() => (setL((x) => ({ ...x, vs: true })), scrollTo({ top: 0 }))}>
              Vertaa
            </button>
          )}
          {anything && <button className="btn ghost" onClick={clear}>Aloita alusta</button>}
          <a className="btn ghost" href={back}>Takaisin muistiinpanoon</a>
        </div>
      </div>
      {osiot.map((o, i) => {
        const own = l.t[key(i)] ?? '';
        if (!l.vs)
          return (
            <section key={key(i)} className="mu-o">
              <label className="mu-h" htmlFor={`mu-${i}`}>{o.head}</label>
              <textarea id={`mu-${i}`} className="mu-in" rows={4} value={own} onChange={(e) => write(i, e.target.value)} placeholder="Mitä muistat tästä?" />
            </section>
          );
        const { found, missing } = compareRecall(own, o.terms);
        const cards = missing.map((t) => ({ t, k: missCard(o.md, t) }));
        return (
          <section key={key(i)} className="mu-o" aria-labelledby={`mu-h-${i}`}>
            <h3 id={`mu-h-${i}`} className="mu-h">{o.head}</h3>
            <div className="mu-vrt">
              <div className="mu-col">
                <span className="eyebrow">Oma teksti</span>
                {own.trim() ? <p className="mu-own">{own}</p> : <p className="muted mu-own">Et kirjoittanut tähän mitään.</p>}
              </div>
              <div className="mu-col mu-note">
                <span className="eyebrow">Muistiinpano</span>
                <NoteView body={markMissing(o.md, missing)} />
              </div>
            </div>
            {o.terms.length > 0 && (
              <div className="mu-res">
                <p className="small" style={{ margin: 0 }}>
                  {missing.length
                    ? `Tärkeistä sanoista ${found.length}/${o.terms.length} löytyi tekstistäsi. Korostetut sanat eivät löytyneet tekstistäsi, mutta ne voivat olla mukana toisin sanoin.`
                    : o.terms.length === 1
                      ? 'Tärkeä sana löytyi tekstistäsi.'
                      : `Kaikki ${o.terms.length} tärkeää sanaa löytyivät tekstistäsi.`}
                </p>
                {missing.length > 0 && (
                  <ul className="mu-miss" aria-label="Ei löytynyt tekstistäsi">
                    {cards.map(({ t, k }) => (
                      <li key={t}>
                        <b>{t}</b>
                        {k ? <Kortiksi page={page} k={k} /> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
