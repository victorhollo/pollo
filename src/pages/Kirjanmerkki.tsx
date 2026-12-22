// Ohjesivu Pöllö-kirjanmerkille: vedä kirjanmerkkipalkkiin, paina kirjan sivulla, liitä Pöllöön.
import { useEffect, useRef } from 'react';
import { toast } from '../App';
import { kirjanmerkkiUrl } from '../lib/kirjanmerkki';
import { href } from '../lib/router';

export function KirjanmerkkiPage() {
  const a = useRef<HTMLAnchorElement>(null);
  // React ei salli javascript:-osoitetta href-ominaisuutena, joten asetetaan se suoraan
  const url = () => kirjanmerkkiUrl(location.origin + location.pathname + '#/uusi?tapa=teksti');
  useEffect(() => {
    a.current?.setAttribute('href', url());
  }, []);
  const copy = () =>
    navigator.clipboard.writeText(url()).then(
      () => toast('Osoite kopioitu.'),
      () => toast('Selain ei antanut kopioida.'),
    );
  return (
    <>
      <a className="crumb" href={href('muistiinpanot')}>← Muistiinpanot</a>
      <h1>
        Kirjasta Pöllöön. <span className="g">Sanasto tai kappale digikirjasta yhdellä painalluksella.</span>
      </h1>
      <div className="card stack" style={{ maxWidth: 720 }}>
        <h2 style={{ margin: 0 }}>1. Lisää kirjanmerkki</h2>
        <p style={{ margin: 0 }}>Vedä tämä nappi selaimen kirjanmerkkipalkkiin. Jos palkkia ei näy, paina Ctrl+Shift+B (Macissa Cmd+Shift+B).</p>
        <div>
          <a ref={a} className="btn go big" onClick={(e) => e.preventDefault()} draggable title="Vedä kirjanmerkkipalkkiin">🦉 Pöllöön</a>
        </div>
        <h2 style={{ margin: '12px 0 0' }}>2. Avaa kappale kirjassa ja paina kirjanmerkkiä</h2>
        <p style={{ margin: 0 }}>Pöllö etsii kappaleen tekstin ja kopioi sen otsikoineen ja lihavointeineen. Jos haluat vain osan, maalaa se ensin.</p>
        <h2 style={{ margin: '12px 0 0' }}>3. Liitä Pöllöön</h2>
        <p style={{ margin: 0 }}>Paina ilmoituksesta <b>Avaa Pöllö</b> ja liitä tekstikenttään (Ctrl+V). Sitten <b>Tallenna ja tee muistiinpanot + kortit</b>.</p>
        <h2 style={{ margin: '12px 0 0' }}>Sanasto (esim. Studeo)</h2>
        <p style={{ margin: 0 }}>Avaa sivu, jolla sanasto on, ja paina kirjanmerkkiä. Paina <b>Vie sanat Pöllöön</b>, tarkista lista ja paina <b>Lisää sanat</b>. Liittämistä ei tarvita.</p>
        <h2 style={{ margin: '12px 0 0' }}>iPhone</h2>
        <p style={{ margin: 0 }}>Kopioi osoite tästä. Lisää Safarissa mikä tahansa sivu kirjanmerkiksi, muokkaa sitä ja vaihda osoitteeksi kopioitu teksti. Kirjan sivulla avaa kirjanmerkit ja valitse se. Jos Pöllö on kotivalikossa, paina <b>Kopioi sanat</b> ja liitä ne siellä: kotivalikon Pöllö ja Safarin Pöllö eivät näe toistensa tietoja.</p>
        <div><button className="btn" onClick={() => void copy()}>Kopioi kirjanmerkin osoite</button></div>
        <p className="small muted" style={{ margin: '12px 0 0' }}>
          Jos ilmoitus sanoo, että teksti on kuvina, ota kuvakaappaus ja liitä se <a href={href('uusi?tapa=kuvat')}>Kuvista</a>-sivulle. Käytä kirjojen tekstiä vain omaan opiskeluun, älä jaa sitä eteenpäin.
        </p>
      </div>
    </>
  );
}
