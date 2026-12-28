// Tietosuoja, tekoälyn ehdot ja avoimen lähdekoodin lisenssit. Pidä ajan tasalla, kun sovellus alkaa käyttää uutta palvelua.
import { BUILD } from '../lib/pwa';
import { href } from '../lib/router';

const KIRJASTOT: [string, string][] = [
  ['React', 'MIT'], ['TipTap ja ProseMirror', 'MIT'], ['KaTeX', 'MIT'], ['MathLive', 'MIT'], ['Excalidraw', 'MIT'], ['three.js', 'MIT'], ['ts-fsrs', 'MIT'], ['perfect-freehand', 'MIT'], ['Tabler Icons', 'MIT'],
  ['MathJax', 'Apache 2.0'], ['PDF.js', 'Apache 2.0'], ['Tesseract.js', 'Apache 2.0'], ['idb-keyval', 'Apache 2.0'], ['FrequencyWords-sanalista (muokattu)', 'CC BY-SA 4.0'],
];

export function Tietoja() {
  return (
    <div className="narrow stack tietoja">
      <h1>
        Tietosuoja. <span className="g">Muistiinpanosi ovat sinun.</span>
      </h1>
      <div className="card stack">
        <h2>Missä tietosi ovat</h2>
        <p>Muistiinpanot, kortit, kokeet ja asetukset tallentuvat tämän laitteen selaimeen. Pöllöllä ei ole käyttäjätilejä eikä omaa palvelinta, joten tekijä ei näe niitä.</p>
        <p>Pöllössä ei ole mainoksia, seurantaa eikä kävijätilastoja.</p>
      </div>
      <div className="card stack">
        <h2>Milloin jotain lähtee laitteelta</h2>
        <ul>
          <li><b>Sivun avaus.</b> Pöllö ladataan GitHub Pages -palvelusta, joka näkee IP-osoitteesi kuten mikä tahansa verkkosivu.</li>
          <li><b>Synkka, jos otat sen käyttöön.</b> Tiedot menevät omaan Google Driveesi piilotettuun kansioon. Pöllö ei näe muita Driven tiedostojasi. Tilin osoite tallentuu vain tähän selaimeen.</li>
          <li><b>Tekoäly, kun painat sen nappia.</b> Valittu teksti tai kuva lähtee suoraan valitsemallesi palvelulle (Google Gemini, Groq tai Anthropic) omalla avaimellasi. Palvelun omat ehdot koskevat lähetettyä sisältöä. Ilmaisessa käytössä palvelu voi käyttää sitä tuotteidensa kehittämiseen, joten älä lähetä henkilötietoja.</li>
          <li><b>Tekstin luku kuvasta ilman tekoälyä.</b> Kuva luetaan tällä laitteella. Lukuohjelma ladataan jsDelivr-palvelusta.</li>
          <li><b>Ääneen luku.</b> Puhe tulee selaimesta. Osa selainten äänistä muodostetaan verkossa.</li>
          <li><b>Jaettu linkki.</b> Sisältö on itse linkissä. Jokainen, jolla linkki on, näkee sen.</li>
        </ul>
      </div>
      <div className="card stack">
        <h2>Tekoälyn ikäraja</h2>
        <p>Googlen ehtojen mukaan Geminin avainta saa käyttää 18 vuotta täyttänyt. Myös muilla palveluilla on omat ikärajansa. Kaikki muu Pöllössä toimii ilman tekoälyä.</p>
      </div>
      <div className="card stack">
        <h2>Tietojen poisto ja siirto</h2>
        <p>
          <a href={href('asetukset')}>Asetuksista</a> voit ladata kaikki tietosi tiedostona, poistaa ne tältä laitteelta ja poistaa Driven kopion.
        </p>
      </div>
      <div className="card stack">
        <h2>Avoin lähdekoodi</h2>
        <p>Pöllö käyttää näitä vapaasti lisensoituja kirjastoja:</p>
        <ul>
          {KIRJASTOT.map(([n, l]) => (
            <li key={n}>{n} <span className="muted">({l})</span></li>
          ))}
        </ul>
      </div>
      {BUILD && <p className="small muted">Versio {BUILD}</p>}
    </div>
  );
}
