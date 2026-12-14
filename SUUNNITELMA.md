# Pöllö – suunnitelma

**Tavoite:** lukiolaisen koko opiskelu yhdessä paikassa: omat muistiinpanot, ajatuskartat, kirjan ja kalvojen materiaali,
kortit, visat ja kertaus. Kaikki pysyy tallessa kolme vuotta YO-kokeisiin asti. Tärkeintä: auttaa kertaamaan ja jaksottamaan opiskelu koeviikkoja varten.

**Pohjasäännöt (samat kuin Ratsussa):**
- Nettisivu (GitHub Pages), tietokone ensin (1675×1040), puhelin toissijainen.
- Tekoäly omalla avaimella ja vain napin painalluksesta. Oletuksena Gemini omassa Google-projektissa, Groq vain varalla.
- Nappi tekee juuri sen, mitä siinä lukee, eikä kadota paikkaa. Tekstit lyhyitä. Ulkoasu Ratsun tyylillä.
- **Mitään ei saa kadota:** automaattinen synkka, varmuuskopio, roskakori ja historia.

## Lähtötilanne (prototyyppi, ei julkaistu)
Kurssit, materiaali (teksti, PDF, kuvat), AI-muistiinpanot, kortit, visa, FSRS-kertaus ja varmuuskopio.
Nämä osat käytetään uudelleen, mutta rakenne ja muistiinpanot tehdään uusiksi alla olevan mukaan.

## Rakenne
**Oppiaine** (Biologia) → **moduuli** (BI2 Ekologian perusteet) → **sivut**.
Sivu on muistiinpano, materiaali, ajatuskartta tai laskuvihko. Moduuli käydään jossain jaksossa ja palkissa. Kortit ja visat kuuluvat sivuihin.
Oppiaineet ja moduulit valitaan valmiista LOPS 2021 -listasta, mutta omia voi lisätä.
YO-näkymä kokoaa oppiaineen kaikki moduulit yhteen.

## Kierrokset

### 1. Tallessa pysyminen ja rakenne
- Oppiaine → moduuli → sivut, LOPS 2021 -lista, haku kaikista muistiinpanoista
- Jaksot ja palkit, "Aloita jakso N", päänäkymä A (Nyt-kaista + muistiaikajana), Ctrl+N "Mihin?", Ctrl+K
- Selaimelta pyydetään pysyvä tallennus (ettei selain siivoa tietoja)
- Google Drive -synkka automaattisesti (Ratsun tapa ja sama Google-sovellus), myös toinen laite
- Roskakori (poistettu palautettavissa 30 pv), sivun versiohistoria, vienti PDF:ksi tai Markdowniksi
- Julkaisu GitHub Pagesiin (victorhollo/pollo), vasta luvallasi

### 2. Muistiinpanoeditori
- Kunnon editori (TipTap): otsikot, listat, lihavointi, korostusvärit, taulukot, kuvat, "Muista!"-laatikot ja avattavat osiot
- Kauttaviiva-valikko (/otsikko, /taulukko, /kuva …), tallentuu itsestään
- Maalaa tekstiä → "Tee kortti", ja kortti linkittyy sivuun
- Kaavojen tuki (KaTeX)
- Laskuvihko (MA, FY, KE) sivuna samaan rakenteeseen; epäonnistuneen ratkaisun voi merkitä → tehtäväkortti
- Tehtäväkortti: kysymys = laskutehtävä, vastaus = ratkaisu vaiheineen; "Sama tehtävä uusilla luvuilla" tekoälyllä

### 3. Kertaus ja koeviikko
- Nykyinen FSRS-kertaus parannettuna: kuvakortit, aukkotehtävät
- Visat: monivalinta, aukko ja **YO-tyyliset avoimet kysymykset**, joihin tekoäly antaa pisteet ja palautteen YO-kriteereillä
- Koeviikko (ks. Päätetty): koepäivään ajastus, päivän suunnitelma, valmiusmittari, harjoituskoe, sanakortit
- Ennen rakentamista koeviikkonäkymän nopea prototyyppi (päivän suunnitelma, valmiusmittari, "Aloita jakso")
- **Vastausharjoitus (ÄI lukutaito ja kirjoitustaito, EN kirjoitus):**
  - Tehtävä: liitä vanha YO-tehtävä tai opettajan tehtävä aineistoineen, tai tekoäly tekee uuden omasta materiaalista
  - Kirjoitus ajastettuna (koeolot) tai ilman, merkkimäärä näkyy
  - Tekoäly antaa pisteet ja palautteen YO-kriteereillä (lukutaito: tulkinta, perustelut aineistolla, käsitteet; kirjoitustaito: sisältö, rakenne, kieli, aineiston käyttö)
  - Kompastuskivet: toistuvat virheet palautteesta listaksi, joka näytetään ennen seuraavaa harjoitusta ja kerrataan kuin kortit
  - Lyhyet harjoitukset: pelkkä aloitus ja jäsennys 10 minuutissa, yhden aineiston analyysikappale
  - Analyysin käsitteet (tyyli- ja vaikutuskeinot, argumentointi) kortteina, esimerkki aineistosta
  - Pisteiden kehitys näkyy oppiaineen ja YO-tilan näkymässä

### 4. Materiaalit sisään
- Kuvat kirjan sivuista: Gemini lukee kuvan (paljon tarkempi kuin nykyinen), ilman avainta tunnistus tehdään selaimessa
- PDF ja e-kirja, luentokalvot (PPTX ja PDF)
- Tekoälyn muistiinpanot tulevat editoriin muokattaviksi, eivät lukittuina

### 5. Ajatuskartat (Excalidraw-tyylinen piirtopohja)
- Pohjana valmis Excalidraw-kirjasto (avoin, ilmainen), ei omaa piirto-ohjelmaa: vapaa pohja, laatikot, nuolet, teksti, kuvat, käsinpiirto kynällä tai hiirellä
- Ajatuskartan pikanäppäimet päälle: Tab lisää haaran, Enter sisaren, automaattinen asettelu, värit
- Kaavat (KaTeX) laatikoissa
- Tekoäly tekee kartan materiaalista tai muistiinpanosta
- Vienti kuvana, kartta näkyy myös YO-näkymässä ja haussa

### 6. YO-tila
- YO-kokeiden päivät ja lähtölaskenta
- Oppiaineen kaikki moduulit: kuinka paljon on kerrattu, mitkä moduulit ovat heikoimmat
- Kertaussuunnitelma YO-päivään asti

### 7. Kysy materiaalista
- Keskustelu, joka vastaa vain omien muistiinpanojen ja materiaalien pohjalta ja kertoo lähteen (mikä sivu)


### 8. Editori 2 (iso hionta)
- Kerätään toiveet käytön aikana tähän listaan. Pohjaksi:
- Kappaleen siirto vetämällä (kahva rivin vieressä), sarakkeet vierekkäin
- Valmiit pohjat (esim. "Luku: käsitteet + esimerkit + Muista!"), sisällysluettelo pitkälle sivulle
- Linkit toisiin sivuihin (@sivu), upotettu ajatuskartta tai vihko muistiinpanon sisään
- Viimeistelty ulkoasu, jotta sivu näyttää valmiilta muistiinpanolta
- Mahdollisesti käsin kirjoitus kynällä (GoodNotes-tyyliin), jos tarvitaan

## Päätetty (13.12.2026)
- Google Drive -synkka automaattisesti, käsin otettava varmuuskopio jää lisäksi
- Repo victorhollo/pollo on julkinen (vain koodi, ei muistiinpanoja)
- "Kurssi" → **moduuli** koko sovelluksessa; prototyypin kurssit siirretään moduuleiksi
- Materiaali ja siitä tehty muistiinpano ovat **kaksi eri sivua**, muistiinpano viittaa materiaaliin lähteenä
- Kortti kuuluu aina yhteen sivuun ja menee sen mukana roskakoriin (kertaushistoria säilyy)
- Rakennetaan kierrosten järjestyksessä, ensin kierros 1
- Oppiaineet sisältävät oppimäärän ("Matematiikka, pitkä", "Ruotsi, B1"), moduulilista sen mukaan
- Kortit ilman sivua → tavallinen muistiinpanosivu, ei neljättä sivutyyppiä
- Synkkaristiriita: uudempi voittaa sivu kerrallaan, hävinnyt versio versiohistoriaan
- Versiohistoria: enintään 10 min välein + aina ennen tekoälyn muutosta; 30 pv kaikki, sitä vanhemmista 1/päivä
- Roskakori: tekstisivut säilyvät kunnes tyhjennät itse, isot kuvat/PDF:t poistuvat 30 pv jälkeen
- Sivut järjestetään vetämällä (uusi loppuun), sivun voi siirtää toiseen moduuliin kortteineen
- Poistetun lähteen muistiinpano säilyy, linkissä "Lähde roskakorissa – palauta"
- Haku kattaa muistiinpanot ja materiaalien tunnistetun tekstin, osuman tyyppi näkyy
- Termit: GLOSSARY.md
- Kierrosjärjestys: kertaus ja koeviikko nostettu kierrokselle 3
- Ei puhelinilmoituksia aluksi, päivän suunnitelma näkyy etusivulla

### Päänäkymä (prototyyppi, haara `prototyyppi/paanakyma`)
- Voittaja **A**: Nyt-kaista + muistiaikajana (3 v × 5 jaksoa). Tietotaivas (B) hylätty päänäkymänä
- Nyt-kaista: tämän jakson moduulit laattoina (5–7 kpl), laatassa + uusi muistiinpano; vapaaehtoinen lukujärjestys korostaa "Nyt tunnilla"
- Ctrl+N "Mihin?": näppäimet 1–7 = jakson moduulit, oletus lukujärjestyksen tai viimeisimmän mukaan; Ctrl+K pikahaku
- Aikajanan palkki avaa moduulin, jossa "Kertaa haalistuneet (n)"; Haalistumassa-sirut aloittavat kertauksen suoraan
- Puhelin: Nyt-kaista pystylistana, aikajana tiivistettynä yksi rivi per oppiaine
- Mukaan: YO-tila (valitut aineet painottuvat) ja koeviikkotila; viikkokooste myöhemmin

### Koeviikko
- Koepäivät syötetään jakson alussa; koepäivä riippuu moduulin palkista
- Kokeen lähestyessä moduulin kortit ajastetaan koepäivään: jokainen kortti vähintään kerran viimeisen 3 pv aikana, arvioitu muistaminen koepäivänä ≥ 90 %; kokeen jälkeen takaisin pitkän ajan kertaukseen
- Päivän suunnitelma etusivulla oman aikabudjetin mukaan (oletus 30 min), työ jaetaan tasaisesti koeviikkoon asti
- Kortittomat sivut lasketaan puutteeksi, napista "Tee kortit tekoälyllä"
- Valmiusmittari = korttien arvioitu muistaminen koepäivänä + kortitettujen sivujen osuus
- Harjoituskoe noin viikkoa ennen: vapaaehtoinen visa, väärin menneistä ehdotuskortit jotka hyväksyt itse
- Palkki: jakson alussa syötetään koeviikon aikataulu palkeittain ja moduulin palkki → koepäivä automaattisesti; palkkien tuntiajat (vapaaehtoinen) antavat lukujärjestyksen
- "Aloita jakso N": yksi näkymä, jossa moduulit (5–7), palkit ja koeviikon päivät; edellisen jakson moduulit jatkavat pitkän ajan kertauksessa
- Valmiusmittari laskuaineissa painottaa tehtäväkortteja

### Aineiden erot (pääaineet MA, FY, KE, ÄI, EN)
- Kaavoja ei opetella korteilla (MAOL sallittu), vaan menetelmän tunnistamista
- Sanapari = yksi kortti, suunnat ajastetaan erikseen, esimerkkilause (tekoäly voi ehdottaa)
- Vastausharjoitus (ÄI/EN, kierros 3): YO-kriteerien pisteet, palaute ja kompastuskivet tallentuvat moduuliin
- Painopiste: äpin pitää selvästi auttaa kertaamaan ja jaksottamaan opiskelu koeviikkoja varten
