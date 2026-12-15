# 20 uutta (käyttäjä 2026-12-15: "keksi 20 uutta ominaisuutta tai toimintoa appiin ja toteuta ne kaikki. Ole superhuolellinen.")

Ei pushia eikä julkaisua ilman lupaa. Joka ryhmän jälkeen: tsc, testi (Playwright), kuvat 1440 / 1000x650 / 816 / 390x844, axe, commit.
Ei tumma tila (99 kovakoodattua väriä, Mathbook-upotus jäisi vaaleaksi: liian riskialtis nyt).

## A. Kertaus
- [x] 1 Peru arvio: "↶ Peru" ja Z palauttavat edellisen kortin ja sen aikataulun (kirjaus pois historiasta)
- [x] 2 Muokkaa korttia kesken kertauksen (E), tallennus heti
- [x] 3 Kortti tauolle: ei tule kertaukseen eikä laske muistia; palautus sivulta tai korttiselaimesta
- [x] 4 Usein unohtuva kortti (unohtunut 4+ kertaa): vihje muotoilla uudelleen + Muokkaa / Tauolle
- [x] 5 Kirjoita vastaus -tila lyhyille vastauksille: tarkistus (✓/✗), ehdotettu arvio
- [x] 6 Kuuntele 🔊 kielten korteissa (selaimen puhe, kieli oppiaineesta)

## B. Kortit
- [x] 7 Korttiselain (moduuli / aine / kaikki): haku, suodattimet (uudet, kerrattavat, opittavat, osatut, usein unohtuvat, tauolla), muokkaus, poisto
- [x] 8 Korttien vienti tekstinä (Quizlet / Anki): lataus ja kopiointi
- [x] + Pikakortit (käyttäjän toive: korttien teko nopeammaksi): rivi `kysymys :: vastaus` muistiinpanossa → merkki (uusi / ✓ / muuttunut) + nappi "Tee N korttia" (Kumoa), /kortti, Aukkokortti maalatusta sanasta, "Kortit muistiinpanosta" etsii termit, selitykset, kysymykset ja taulukot ilman tekoälyä ja näyttää ne läpikäytäviksi

## C. Sivut
- [x] 9 Haku moduulin sivuista (otsikko, kansio, teksti): osumalista, jossa kansion nimi ja otos tekstistä
- [x] 10 Kiinnitä sivu moduulin alkuun
- [x] 11 Monista sivu (kortit eivät monistu; Kumoa: koskematon kopio pois, muokattu roskakoriin)
- [x] 12 Sanamäärä, merkit ilman välilyöntejä ja lukuaika muistiinpanossa (myös maalatusta)

## D. Moduuli
- [x] 13 Koealue: opettajan ilmoittamat kohdat rastilistana (liitä monta riviä kerralla), näkyy koeviikolla; kohta voi osua sivun nimeen (linkki)
- [x] 14 Arvosanat: moduulin arvosana (4–10, S, H) yhdellä napautuksella kokeen jälkeen tai muokkauspaneelista, aineen keskiarvo moduulissa ja oppiaineen sivulla (kaikkien aineiden keskiarvo tulee Tilastoihin, kohta 18). Samalla: tyhjän moduulin isot laatat 3 + 2 riviin (Vastausharjoitus meni reunan yli)

## E. Suunnittelu
- [x] 15 Läksyt: teksti + päivä (3 seuraavaa koulupäivää, muu päivä, ei päivää) + moduuli; etusivun Tänään-palstassa (5 kerrallaan) ja moduulin sivulla (Tehdyt tallessa); rasti, muokkaus, poisto + Kumoa; moduulin +-valikossa "Läksy". "Ensi tunniksi" tulee lukujärjestyksen (16) mukana
- [x] 16 Lukujärjestys palkeittain (jakson sivulla, sama joka jaksolle; rivi = aika, ruutu = palkki; Kumoa rivin poistoon ja tyhjennykseen; linkki asetuksissa): etusivulla "Nyt tunnilla" / "Seuraavaksi" / "Äsken tunnilla" + Muistiinpano ja Läksy yhdellä napilla; Ctrl+N ehdottaa tuntia ("tunnilla nyt", "äsken tunnilla", "tunti alkaa pian"); läksylle "Ensi tunniksi". Hyppytunti (palkki ilman moduulia) ohitetaan, puoliskoista se jonka koe ei ole mennyt

## F. Muut
- [x] 17 Kumoa ilmoituksessa kaikkiin perumattomiin muutoksiin: roskakoriin, kortin poisto ja tauko (myös kertauksessa, sama pino kuin Peru), kansion poisto, läksyn poisto, sivun siirto (moduuli, kansio, veto), moduulin poisto jaksosta, version palautus, varmuuskopion palautus, korttien lisäys (tuonti listana, visa, harjoitus, muistiinpano). Tuonti kertoo, montako oli jo sivulla. Lopullinen poisto ja laitteen tyhjennys kysyvät varmistuksen
- [x] 18 Tilastot: putki (ja pisin putki), 7 päivän vastaukset, 16 viikon kalenteri (vihje, "Näytä lukuina"), tulevat 7 päivää (tänään = Kertaus-luku), korttien tila, aineiden muisti heikoin ensin, aineiden keskiarvot. Linkki etusivulta (kun on tehty jotain) ja kertauksen lopusta
- [x] 19 Pikanäppäimet-ikkuna: ? avaa ja sulkee (ei kun kirjoitetaan), myös nappi asetuksissa. Sen sivun näppäimet ensin ("Tällä sivulla": kertaus, visa, kortit, muistiinpano, kartta). Ctrl+N näkyy vain asennetussa äpissä, Macissa ⌘. Luettelo vierii ikkunan sisällä myös näppäimistöllä
- [x] 20 Asennettava sovellus + toimii ilman verkkoa (manifesti, service worker, päivitysilmoitus)

## Lopuksi
- [x] GLOSSARY (Läksy, Lukujärjestys, Koealue, Arvosana, Tauolla, Usein unohtuva), muisti
- [ ] Ennen/jälkeen-sivu, lupa julkaisuun (myös Jatka d16bd71)
