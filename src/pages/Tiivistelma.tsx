// Tiivistelmä moduulista: Muista!-laatikot, korostukset ja kortit sivuittain, tulostettavissa yhdeksi monisteeksi.
import { useState } from 'react';
import { MathText } from '../components/MathText';
import { subjectOf, useData } from '../lib/db';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { tiivistelma } from '../lib/tiivistelma';
import { pageTitle } from '../lib/title';

const OSAT = [
  ['muista', 'Muista!-laatikot'],
  ['korostukset', 'Korostukset'],
  ['kortit', 'Kortit'],
] as const;

export function Tiivistelma({ moduleId }: { moduleId: string }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === moduleId);
  const [show, setShow] = useState({ muista: true, korostukset: true, kortit: true });
  if (!m)
    return (
      <div className="narrow">
        <p>Moduulia ei löytynyt.</p>
      </div>
    );
  const s = subjectOf(d, m);
  const sivut = tiivistelma(d, moduleId)
    .map((x) => ({ ...x, muista: show.muista ? x.muista : [], korostukset: show.korostukset ? x.korostukset : [], kortit: show.kortit ? x.kortit : [] }))
    .filter((x) => x.muista.length || x.korostukset.length || x.kortit.length);
  const print = () => {
    document.body.classList.add('tv-print');
    addEventListener('afterprint', () => document.body.classList.remove('tv-print'), { once: true });
    print_();
  };
  return (
    <div className="narrow tv">
      <div className="crumb">
        <a href={href(`moduuli/${m.id}`)}>
          {m.code} {m.name}
        </a>
      </div>
      <p className="eyebrow">{s ? `${s.name} · ${m.code}` : m.code}</p>
      <h1 className="h1">Tiivistelmä</h1>
      <div className="tv-tools">
        <fieldset className="tv-osat">
          <legend className="sr">Näytä</legend>
          {OSAT.map(([k, label]) => (
            <label key={k} className="chk">
              <input type="checkbox" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} /> {label}
            </label>
          ))}
        </fieldset>
        {sivut.length > 0 && (
          <button className="btn" onClick={print}>
            Tulosta
          </button>
        )}
      </div>
      {sivut.length === 0 ? (
        <section className="card ti-sec">
          <p>Tiivistelmään kerätään muistiinpanojen Muista!-laatikot, korostukset ja kortit. Tässä moduulissa niitä ei vielä ole{Object.values(show).some((v) => !v) ? ' valituista osista' : ''}.</p>
          <p className="muted small">Kirjoita muistiinpanoon /muista tai maalaa tärkeä kohta ja korosta se.</p>
        </section>
      ) : (
        sivut.map((x) => (
          <section className="card tv-sivu" key={x.page.id} aria-labelledby={'tv-' + x.page.id}>
            <h2 id={'tv-' + x.page.id}>
              <a href={href(`sivu/${x.page.id}`)}>{pageTitle(x.page)}</a>
            </h2>
            {x.muista.map((t, i) => (
              <div className="tv-muista" key={i}>
                <b>Muista!</b>
                <MathText text={t} />
              </div>
            ))}
            {x.korostukset.length > 0 && (
              <ul className="tv-hl" aria-label="Korostukset">
                {x.korostukset.map((k, i) => (
                  <li key={i}>
                    <mark data-color={k.color}>{k.text}</mark>
                  </li>
                ))}
              </ul>
            )}
            {x.kortit.length > 0 && (
              <dl className="tv-kortit" aria-label={plural(x.kortit.length, 'kortti', 'korttia')}>
                {x.kortit.map((c) => (
                  <div key={c.id}>
                    <dt>
                      <MathText text={c.front} />
                    </dt>
                    <dd>
                      <MathText text={c.back} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))
      )}
    </div>
  );
}
const print_ = () => window.print();
