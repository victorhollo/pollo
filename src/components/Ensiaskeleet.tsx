import { addCards, addPage, livePages, updateSettings, useData, type Module } from '../lib/db';
import { href } from '../lib/router';
import { toast } from '../App';
import { PALAUTE_URL } from '../lib/palaute';
import { Ikoni } from './Ikoni';

const ESIMERKIT = [
  ['Miten Pöllö päättää, milloin kortti kerrataan?', 'Mitä paremmin muistat, sitä pidemmän ajan päästä kortti tulee uudelleen. Vastaa siis rehellisesti.'],
  ['Mistä kortit kannattaa tehdä?', 'Omista muistiinpanoista: maalaa teksti ja valitse Tee kortti, tai kirjoita kortti itse.'],
  ['Mitä teen ennen koetta?', 'Kertaa joka päivä vähän. Etusivu näyttää, mitkä moduulit ovat heikoimmat ja mikä koe on seuraavana.'],
  ['Voiko jotain kadota vahingossa?', 'Ei helposti: Kumoa, versiot ja roskakori pitävät tiedot tallessa. Ota silti välillä varmuuskopio asetuksista.'],
];

function lisaaEsimerkit(m: Module) {
  const p = addPage({ moduleId: m.id, type: 'muistiinpano', title: 'Esimerkki: näin Pöllö toimii', body: '<p>Tämä sivu ja sen kortit ovat esimerkkejä. Voit poistaa ne, kun olet kokeillut.</p>' });
  addCards(ESIMERKIT.map(([front, back]) => ({ pageId: p.id, front, back })));
  toast('Lisättiin 4 esimerkkikorttia. Kokeile kertausta!');
}

/** Uuden käyttäjän ohjattu alku etusivulla. Häviää, kun käyttäjä piilottaa sen. */
export function Ensiaskeleet({ mods }: { mods: Module[] }) {
  const d = useData()!;
  if (d.settings.intro === 'done' || !mods.length) return null;
  const m = mods[0];
  const steps: { done: boolean; title: string; text: string; act: React.ReactNode }[] = [
    {
      done: livePages(d).length > 0,
      title: 'Tee muistiinpano',
      text: 'Kirjoita tai kuvaa tunnin asiat moduulin alle.',
      act: <a className="btn" href={href(`moduuli/${m.id}`)}>Avaa {m.code}</a>,
    },
    {
      done: d.cards.length > 0,
      title: 'Tee kortteja',
      text: 'Kortti on kysymys ja vastaus. Maalaa muistiinpanosta teksti ja valitse Tee kortti.',
      act: <button className="btn" onClick={() => lisaaEsimerkit(m)}>Lisää esimerkkikortit</button>,
    },
    {
      done: d.log.length > 0,
      title: 'Kertaa kerran',
      text: 'Pöllö näyttää kortit oikeaan aikaan, jotta asia pysyy muistissa koeviikkoon asti.',
      act: <a className="btn" href={href('kertaa')}>Kertaa</a>,
    },
  ];
  if (steps.every((s) => s.done)) return null;
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="card stack gap24 ea" aria-labelledby="ea-h">
      <div className="spread">
        <h2 className="h2" id="ea-h">Ensiaskeleet</h2>
        <button className="btn ghost small" onClick={() => updateSettings({ intro: 'done' })}>Piilota</button>
      </div>
      <ol className="ea-list">
        {steps.map((s, i) => (
          <li key={s.title} className={s.done ? 'done' : ''}>
            <span className="ea-n" aria-hidden>{s.done ? <Ikoni n="ok" /> : i + 1}</span>
            <div>
              <b>{s.title}</b>
              {s.done && <span className="sr"> (tehty)</span>}
              {i === next && <p className="small muted">{s.text}</p>}
              {!s.done && <div className="ea-act">{s.act}</div>}
            </div>
          </li>
        ))}
      </ol>
      {PALAUTE_URL && (
        <p className="small muted">
          Jokin jumitti tai ärsytti? <a href={PALAUTE_URL} target="_blank" rel="noopener">Kerro siitä</a>, niin korjaan.
        </p>
      )}
    </section>
  );
}
