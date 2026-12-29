// MAA9 talousmatematiikka: vastausten vertailu, vihkon vastausrivi ja laskin.
// Odotettu tulos on se, minkä reilu matematiikan opettaja sanoisi, ei se, mitä koodi nyt tekee.
// sama = opettaja hyväksyy saman vastauksen, eri = vastaus on väärä, epäselvä = opettajakaan ei voi tietää pelkästä vastauksesta.
import { describe, expect, it } from 'vitest';
import { compareAnswers, ownAnswer, type Vertailu } from './laskuaine';
import { laske } from './lasku';

// [opiskelijan vastaus, tehtävän vastaus, odotettu, miksi]
type Rivi = [string, string, Vertailu, string];

/* ---------- merkintätavat: sama luku eri asussa ---------- */
const MERKINTA: Rivi[] = [
  ['1 250,50 €', '1250.5 euroa', 'sama', 'välilyönti tuhaterottimena, desimaalipiste ja sana euroa'],
  ['1250,5', '1 250,50 €', 'sama', 'puuttuva €-merkki ja loppunolla eivät haittaa matematiikassa'],
  ['1 250,50 €', '1250,50 €', 'sama', 'kapea välilyönti tuhaterottimena'],
  ['1 250,50 €', '1250,50 €', 'sama', 'sitova välilyönti tuhaterottimena ja ennen €'],
  ['1 250,50 €', '1250,50 €', 'sama', 'kapea sitova välilyönti tuhaterottimena'],
  ['12 345 678 €', '12345678 €', 'sama', 'kaksi sitovaa välilyöntiä tuhaterottimina'],
  ['$1\\,250{,}50$ €', '1250,50 €', 'sama', 'LaTeX-välilyönti ja {,}'],
  ['1250,50€', '1 250,50 €', 'sama', 'ei välilyöntiä ennen €-merkkiä'],
  ['€ 1 250,50', '1250,50 €', 'sama', '€-merkki ennen lukua'],
  ['1250,50 EUR', '1250,50 €', 'sama', 'EUR isoin kirjaimin'],
  ['1250,50 eur', '1250,50 €', 'sama', 'eur pienin kirjaimin'],
  ['125050 snt', '1250,50 €', 'sama', 'sama summa sentteinä'],
  ['noin 1 250,50 €', '1250,50 €', 'sama', 'johdantosana noin'],
  ['n. 1250,50 €', '1250,50 €', 'sama', 'lyhenne n.'],
  ['≈ 1250,50 €', '1250,50 €', 'sama', 'likimäärämerkki alussa'],
  ['V: 1250,50 €', '1250,50 €', 'sama', 'V: vastauksen alussa'],
  ['V:1250,50€', '1250,50 €', 'sama', 'V: ilman välilyöntejä'],
  ['Vastaus: noin 1250,50 euroa.', '1250,50 €', 'sama', 'Vastaus:, noin, euroa ja piste lopussa'],
  ['Vastaus on 1250,50 €.', '1250,50 €', 'sama', 'kokonainen lause'],
  ['K ≈ 1250,50 €', '1250,50 €', 'sama', 'muuttuja ja likimäärämerkki'],
  ['K = 1000 · 1,025^9 ≈ 1248,86 €', '1248,86 €', 'sama', 'lasku ennen vastausta, viimeinen arvo ratkaisee'],
  ['Kk-erä on 448,01 €', '448,01 €', 'sama', 'väliviivallinen johdantosana'],
  ['Lainan kuukausierä on noin 448,01 euroa.', '448,01 €', 'sama', 'pitkä vastauslause'],
  ['448,01 €/kk', '448,01 €', 'sama', '€/kk on sama kuukausierä'],
  ['448,01 € kuukaudessa', '448,01 €/kk', 'sama', 'kuukaudessa sanana ja €/kk'],
  ['$542,50', '542,50 USD', 'sama', 'dollarimerkki ennen lukua'],
  ['542,50 $', '542,50 USD', 'sama', 'dollarimerkki luvun jälkeen'],
  ['542,50 dollaria', '542,50 USD', 'sama', 'dollaria sanana'],
  ['1 150 kr', '1150 SEK', 'sama', 'kr tehtävän ruotsin kruunuina'],
  ['1150 kruunua', '1150 SEK', 'sama', 'kruunua sanana'],
  ['1150', '1150 SEK', 'sama', 'pelkkä luku ilman valuuttaa'],
  ['5000 · 1,035^8 €', '6584,05 €', 'sama', 'tarkka lauseke vastaa pyöristettyä'],
  ['6584 €', '5000 · 1,035^8 €', 'sama', 'tarkka avain, opiskelija pyöristi euroon'],
  ['6 584,05 €', '$6\\,584{,}05$ €', 'sama', 'sitova välilyönti ja LaTeX'],
  ['658405 snt', '6584,05 €', 'sama', 'sentteinä'],
  ['0,45 €', '45 snt', 'sama', 'eurot ja sentit'],
  ['4,5 snt', '0,045 €', 'sama', 'sentin osat'],
  ['12 snt/kWh', '0,12 €/kWh', 'sama', 'sähkön hinta sentteinä'],
  ['10,90 €', '1090 snt', 'sama', 'sentit euroiksi'],
  ['1090 euroa', '1 090 €', 'sama', 'euroa ja välilyönti'],
  ['1 470,00 €', '1470', 'sama', 'avaimessa ei yksikköä'],
  ['1500 kpl', '1500', 'sama', 'kpl ja pelkkä luku'],
  ['1 500 kappaletta', '1500 kpl', 'sama', 'kappaletta ja kpl'],
  ['1715 kpl', 'vähintään 1715 kpl', 'sama', 'vähintään-sana avaimessa'],
  ['x ≥ 1715', '1715 kpl', 'epäselvä', 'kannattavuusraja epäyhtälönä; sovellus: epäselvä'],
];

/* ---------- pyöristys: oikein pyöristetty käy ---------- */
const PYORISTYS_OK: Rivi[] = [
  ['1250 €', '1250,47 €', 'sama', 'pyöristetty oikein euroon'],
  ['1251 €', '1250,51 €', 'sama', 'pyöristetty oikein ylöspäin euroon'],
  ['1250,5 €', '1250,47 €', 'sama', 'pyöristetty oikein 10 senttiin'],
  ['1254 €', '1254,30 €', 'sama', 'euron tarkkuus'],
  ['1254,3', '1254,30 €', 'sama', 'loppunolla pois'],
  ['6584,1 €', '6584,05 €', 'sama', 'puoli ylöspäin'],
  ['1254,30 €', 'noin 1250 €', 'epäselvä', 'avain pyöristetty kymppeihin, opiskelija tarkempi; sovellus: epäselvä'],
  ['1246 €', 'noin 1250 €', 'epäselvä', 'avain kymppeihin, 1246 pyöristyy siihen; sovellus: epäselvä'],
  ['3,7 %', '3,66 %', 'sama', 'todellinen vuosikorko kymmenyksen tarkkuudella'],
  ['8219 €', '8219,27 €', 'sama', 'nykyarvo euroon'],
  ['8219,3 €', '8219,27 €', 'sama', 'nykyarvo 10 senttiin'],
  ['11 808 €', '11 807,80 €', 'sama', 'säästösumma euroon'],
  ['2456 €', '2456,02 €', 'sama', 'kuukausisäästöt euroon'],
  ['2 456,0 €', '2456,02 €', 'sama', 'kuukausisäästöt 10 senttiin'],
  ['841 €', '841,04 €', 'sama', 'reaaliarvo euroon'],
  ['1504 €', '1504,48 €', 'sama', 'korot euroon'],
  ['5,78 %', '5,8 %', 'sama', 'opiskelija tarkempi, pyöristyy avaimeen'],
  ['448', '448,01 €', 'sama', 'kuukausierä euroon ilman yksikköä'],
];

/* ---------- pyöristys väärin tai liian lähellä mennyt väärä ---------- */
const PYORISTYS_VAARIN: Rivi[] = [
  ['1250 €', '1250,51 €', 'eri', 'pyöristetty alaspäin, oikein 1251'],
  ['1250,4 €', '1250,47 €', 'sama', 'katkaistu, ei pyöristetty; sovellus: sama'],
  ['1255 €', '1254,30 €', 'eri', 'pyöristetty väärin ylöspäin'],
  ['1260 €', '1254,30 €', 'eri', 'kymppeihin väärin, oikein 1250'],
  ['1254,03 €', '1254,30 €', 'eri', 'sentit vaihtaneet paikkaa'],
  ['1 245,30 €', '1254,30 €', 'eri', 'numerot vaihtaneet paikkaa'],
  ['6585 €', '6584,05 €', 'eri', 'pyöristetty ylöspäin euroon'],
  ['281,69 €', '281,70 €', 'sama', 'kuukausierä katkaistu sentteihin; sovellus: sama'],
  ['448,1 €', '448,01 €', 'eri', 'näyttää lähes samalta, oikein 448,0'],
  ['448,10 €', '448,01 €', 'eri', 'sentit väärin päin'],
  ['11 807 €', '11 807,80 €', 'sama', 'katkaistu euroon, oikein 11 808; sovellus: sama'],
  ['3,67 %', '3,66 %', 'eri', 'sadasosan ero samalla tarkkuudella'],
  ['3,6 %', '3,66 %', 'eri', 'nimelliskorko eikä todellinen vuosikorko'],
  ['5,7 %', '5,8 %', 'eri', 'indeksimuutos pyöristetty väärin'],
  ['noin 12 000 €', '11 807,80 €', 'epäselvä', 'raha pyöristetty tuhansiin; sovellus: epäselvä'],
  ['120 012 €', '120 000 €', 'epäselvä', 'ero 12 € on suhteessa pieni mutta väärä; sovellus: epäselvä'],
  ['1 000 090 €', '1 000 000 €', 'epäselvä', 'ero 90 € miljoonasta on väärä vastaus; sovellus: epäselvä'],
  ['13,66 vuotta', '14 vuotta', 'epäselvä', 'korko lisätään vuosittain, vastaus kokonaisina vuosina; sovellus: epäselvä'],
  ['13,4 vuotta', '14 vuotta', 'eri', 'ei pyöristy 14 vuoteen'],
  ['1714,29 kpl', '1715 kpl', 'eri', 'kappalemäärä pyöristetään ylöspäin'],
  ['1714 kpl', '1715 kpl', 'eri', 'pyöristetty alaspäin, kannattavuus ei riitä'],
  ['6580 €', '5000 · 1,035^8 €', 'eri', 'liian karkea ja väärin pyöristetty'],
];
const PYORISTYS_EPASELVA: Rivi[] = [
  ['noin 1250 €', '1254,30 €', 'epäselvä', 'kymmenen euron tarkkuus: riippuu tehtävän pyöristysohjeesta'],
];

/* ---------- prosentit, prosenttiyksiköt ja kertoimet ---------- */
const PROSENTTI_OK: Rivi[] = [
  ['3,5 %', '0,035', 'epäselvä', '3,5 % on 0,035; sovellus: epäselvä'],
  ['0,035', '3,5 %', 'epäselvä', '0,035 on 3,5 %; sovellus: epäselvä'],
  ['3.5%', '3,5 %', 'sama', 'desimaalipiste ilman välilyöntiä'],
  ['3,5 prosenttia', '3,5 %', 'sama', 'prosenttia sanana'],
  ['3,5 \\%', '3,50 %', 'sama', 'LaTeXin \\% ja loppunolla'],
  ['3,5', '3,5 %', 'sama', 'prosenttimerkki puuttuu, luku sama'],
  ['103,5 %', '1,035', 'epäselvä', 'kasvukerroin prosentteina; sovellus: epäselvä'],
  ['88 %', '0,88', 'epäselvä', 'kerroin prosentteina; sovellus: epäselvä'],
  ['kerroin 1,035', '1,035', 'sama', 'johdantosana kerroin'],
  ['1,035^8', '1,316809', 'sama', 'kerroin potenssina'],
  ['+5,2 %', '5,2 %', 'sama', 'plusmerkki kasvussa'],
  ['0,5 prosenttiyksikköä', '0,5 %-yksikköä', 'sama', 'prosenttiyksikkö kahdella kirjoitustavalla'],
  ['0,5 %-yks.', '0,5 prosenttiyksikköä', 'sama', 'lyhenne %-yks.'],
];
const PROSENTTI_VAARIN: Rivi[] = [
  ['35 %', '3,5 %', 'eri', 'kymmenkertainen prosentti'],
  ['0,35', '3,5 %', 'epäselvä', 'desimaaliluku kymmenkertainen; sovellus: epäselvä'],
  ['0,35 %', '3,5 %', 'eri', 'kymmenesosa'],
  ['4,5 %', '3,5 %', 'eri', 'prosenttiyksikön ero'],
  ['2,5 %', '3,5 %', 'eri', 'prosenttiyksikön ero alaspäin'],
  ['3,4 %', '3,5 %', 'eri', 'kymmenyksen ero'],
  ['-3,5 %', '3,5 %', 'eri', 'etumerkki väärin'],
  ['103,5 %', '3,5 %', 'eri', 'kerroin prosentteina eikä muutos'],
  ['1,035', '3,5 %', 'epäselvä', 'kerroin eikä muutosprosentti; sovellus: epäselvä'],
  ['1,35', '1,035', 'eri', 'kerroin 35 %:n kasvusta'],
  ['1,0035', '1,035', 'eri', 'kerroin 0,35 %:n kasvusta'],
  ['0,965', '1,035', 'eri', 'vähenemiskerroin kasvun sijaan'],
  ['1,035^9', '1,035^8', 'eri', 'yksi korkojakso liikaa'],
  ['-12 %', '0,88', 'epäselvä', 'muutos eikä kerroin; sovellus: epäselvä'],
  ['88 %', 'laski 12 %', 'eri', 'jäljelle jäävä osuus eikä muutos'],
  ['2 %', '2 prosenttiyksikköä', 'epäselvä', 'prosentti eikä prosenttiyksikkö; sovellus: epäselvä'],
  ['25 %', '0,5 prosenttiyksikköä', 'eri', 'suhteellinen muutos, kysyttiin prosenttiyksiköitä'],
  ['0,5 prosenttiyksikköä', '25 %', 'eri', 'prosenttiyksiköt, kysyttiin suhteellista muutosta'],
  ['6,5 prosenttiyksikköä', '5,8 %', 'eri', 'indeksin pisteero eikä prosenttimuutos'],
  ['6,5 %', '5,8 %', 'eri', 'indeksin pisteero prosentteina'],
  ['25,5 %', '20,3 %', 'eri', 'alv-prosentti eikä alv:n osuus verollisesta hinnasta'],
  ['3,5 ‰', '3,5 %', 'eri', 'promille eikä prosentti'],
];

/* ---------- suunta ja etumerkki ---------- */
const SUUNTA_OK: Rivi[] = [
  ['laski 12 %', '-12 %', 'sama', 'lasku sanana'],
  ['-12 %', 'laski 12 %', 'sama', 'lasku etumerkkinä'],
  ['aleni 12 %', '-12 %', 'sama', 'aleni sanana'],
  ['+12 %', 'nousi 12 %', 'sama', 'plusmerkki ja nousi'],
  ['12 %', 'laski 12 %', 'sama', 'kysymys kertoo suunnan'],
  ['12 % halvempi', 'laski 12 %', 'sama', 'halvempi on lasku'],
  ['Ostovoima heikkeni 1,9 %', '-1,9 %', 'sama', 'heikkeni sanana'],
  ['tappio 350 €', '-350 €', 'sama', 'tappio on negatiivinen tulos'],
  ['-350 €', 'tappio 350 €', 'sama', 'negatiivinen tulos on tappio'],
];
const SUUNTA_VAARIN: Rivi[] = [
  ['nousi 12 %', 'laski 12 %', 'eri', 'suunta väärin sanoina'],
  ['-12 %', 'nousi 12 %', 'eri', 'lasku, kun pitäisi nousta'],
  ['12 % halvempi', '12 % kalliimpi', 'eri', 'halvempi ja kalliimpi'],
  ['väheni 12 %', 'kasvoi 12 %', 'eri', 'väheni ja kasvoi'],
  ['kasvoi 12 %', '-12 %', 'eri', 'kasvu, kun pitäisi laskea'],
  ['voitto 350 €', 'tappio 350 €', 'eri', 'voitto ja tappio'],
  ['voitto 350 €', '-350 €', 'eri', 'voitto, kun tulos on negatiivinen'],
  ['-1504,48 €', '1504,48 €', 'eri', 'korkojen etumerkki väärin'],
  ['1,9 %', '-1,9 %', 'eri', 'ostovoima laski, suunta puuttuu'],
  ['-2,0 %', '-1,9 %', 'eri', 'prosentit vähennetty toisistaan, oikein 1,03/1,05 - 1'],
  ['nousi 1,9 %', 'laski 1,9 %', 'eri', 'reaaliansio laski'],
  ['+350 €', '-350 €', 'eri', 'etumerkki väärin'],
];

/* ---------- vuodet ja kuukaudet ---------- */
const AIKA_OK: Rivi[] = [
  ['7 v 3 kk', '7 vuotta 3 kk', 'sama', 'lyhenne v'],
  ['7,25 vuotta', '7 vuotta 3 kk', 'sama', '3 kk on 0,25 vuotta'],
  ['87 kk', '7 vuotta 3 kk', 'sama', 'kuukausina'],
  ['7 vuotta ja 3 kuukautta', '7 vuotta 3 kk', 'sama', 'ja-sana ja kuukautta'],
  ['8 vuoden kuluttua', '8 vuotta', 'sama', 'vuoden kuluttua'],
  ['96 kk', '8 vuotta', 'sama', 'vuodet kuukausina'],
  ['n = 8', '8 vuotta', 'sama', 'jaksojen määrä n'],
  ['14 v', '14 vuotta', 'sama', 'lyhenne v'],
  ['37 kk', '37 erää', 'epäselvä', 'kuukausierät kuukausina; sovellus: epäselvä'],
  ['3 vuotta 1 kk', '37 kk', 'sama', 'kuukaudet vuosina ja kuukausina'],
  ['37 erää', '37', 'sama', 'avaimessa ei yksikköä'],
];
const AIKA_VAARIN: Rivi[] = [
  ['7 vuotta 4 kk', '7 vuotta 3 kk', 'eri', 'kuukausi liikaa'],
  ['8 vuotta', '7 vuotta 3 kk', 'eri', 'pyöristetty täysiksi vuosiksi'],
  ['9 vuoden kuluttua', '8 vuotta', 'eri', 'vuosi liikaa'],
  ['8 kk', '8 vuotta', 'eri', 'kuukaudet eikä vuodet'],
  ['7 vuotta', '8 vuotta', 'eri', 'vuosi liian vähän'],
  ['13 vuotta', '14 vuotta', 'eri', 'logaritmin tulos pyöristetty alaspäin'],
  ['15 vuoden kuluttua', '14 vuotta', 'eri', 'vuosi liikaa'],
  ['36 erää', '37 erää', 'eri', 'viimeinen pienempi erä unohtui'],
  ['88 kk', '87 kk', 'eri', 'kuukausi liikaa'],
  ['7 v 4 kk', '7 v 3 kk', 'eri', 'kuukausi liikaa lyhenteillä'],
  ['84 kk', '7 vuotta 3 kk', 'eri', 'vain täydet vuodet kuukausina'],
  ['3 vuotta', '37 kk', 'eri', 'kuukausi puuttuu'],
];
const AIKA_EPASELVA: Rivi[] = [
  ['7,3 vuotta', '7 vuotta 3 kk', 'epäselvä', '7,25 pyöristyy 7,3:ksi, mutta voi olla 7 v 3 kk kirjoitettuna desimaaleina'],
];

/* ---------- valuutat ---------- */
const VALUUTTA_VAARIN: Rivi[] = [
  ['1150 SEK', '1150 NOK', 'eri', 'eri valuutta'],
  ['115 SEK', '1150 SEK', 'eri', 'kymmenesosa'],
  ['1150 SEK', '1150 €', 'eri', 'valuuttaa ei muunnettu euroiksi'],
  ['1250 USD', '1250 €', 'eri', 'dollarit eikä eurot'],
  ['1250 $', '1250 €', 'eri', 'dollarimerkki eikä euro'],
  ['460,83 USD', '542,50 USD', 'eri', 'jaettu kurssilla eikä kerrottu'],
  ['325,50 €', '276,50 €', 'eri', 'kerrottu kurssilla eikä jaettu'],
];

/* ---------- korot, verot, lainat, säästöt: lähellä mutta väärin ---------- */
const TALOUS_VAARIN: Rivi[] = [
  ['6814,49 €', '6584,05 €', 'eri', 'yksi korkojakso liikaa'],
  ['6361,40 €', '6584,05 €', 'eri', 'yksi korkojakso liian vähän'],
  ['6400 €', '6584,05 €', 'eri', 'yksinkertainen korko korkoa korolle sijaan'],
  ['1584,05 €', '6584,05 €', 'eri', 'vain korko eikä loppusumma'],
  ['658,41 €', '6584,05 €', 'eri', 'kymmenesosa'],
  ['6584,05 snt', '6584,05 €', 'eri', 'sentit eikä eurot'],
  ['2024 €', '2016,80 €', 'eri', 'lähdevero unohtui'],
  ['16,80 €', '2016,80 €', 'eri', 'vain nettokorko eikä tilin saldo'],
  ['2007,20 €', '2016,80 €', 'eri', 'tiliin lisätty vero eikä nettokorko'],
  ['2122,91 €', '2085,42 €', 'eri', 'lähdevero unohtui viiden vuoden talletuksesta'],
  ['2084 €', '2085,42 €', 'eri', 'yksinkertainen nettokorko'],
  ['811 €', '841,04 €', 'eri', 'inflaatio vähennetty eikä jaettu indeksillä'],
  ['248 €', '251,00 €', 'eri', 'vanha 24 %:n alv'],
  ['64,01 €', '51,00 €', 'eri', 'alv laskettu verollisesta hinnasta'],
  ['93,50 €', '100,00 €', 'eri', 'verollisesta vähennetty 25,5 %'],
  ['24,00 €', '23,67 €', 'eri', '360 päivän vuosi'],
  ['236,71 €', '23,67 €', 'eri', 'kymmenkertainen korko'],
  ['8000 €', '8219,27 €', 'eri', 'yksinkertainen diskonttaus'],
  ['8333,33 €', '8219,27 €', 'eri', 'jaettu luvulla 1,2'],
  ['12 166,53 €', '8219,27 €', 'eri', 'kerrottu eikä diskontattu'],
  ['416,67 €', '448,01 €', 'eri', 'pelkkä lyhennys eikä annuiteetti'],
  ['476,67 €', '448,01 €', 'eri', 'tasalyhennyksen ensimmäinen erä eikä annuiteetti'],
  ['1505 €', '1504,48 €', 'eri', 'korot pyöristetty väärin'],
  ['21 504,48 €', '1504,48 €', 'eri', 'koko takaisinmaksu eikä korot'],
  ['416,67 €', '476,67 €', 'eri', 'tasalyhennyksen erä ilman korkoa'],
  ['475,42 €', '476,67 €', 'eri', 'toinen erä eikä ensimmäinen'],
  ['1440 €', '1470 €', 'eri', 'tasalyhennyksen korot laskettu n/2 kertaa'],
  ['11 463,88 €', '11 807,80 €', 'eri', 'talletus vuoden lopussa eikä alussa'],
  ['10 000 €', '11 807,80 €', 'eri', 'pelkät talletukset'],
  ['2460,93 €', '2456,02 €', 'eri', 'talletus kuukauden alussa eikä lopussa'],
  ['2400 €', '2456,02 €', 'eri', 'pelkät talletukset'],
  ['1499 kpl', '1500 kpl', 'eri', 'kappale liian vähän'],
  ['1501', '1500', 'eri', 'kappale liikaa'],
  ['480 kpl', '1500 kpl', 'eri', 'kiinteät kulut jaettu hinnalla'],
  ['706 kpl', '1500 kpl', 'eri', 'kiinteät kulut jaettu muuttuvilla kuluilla'],
  ['44,80 €', '448,01 €', 'eri', 'kymmenesosa'],
  ['4480,10 €', '448,01 €', 'eri', 'kymmenkertainen'],
  ['448,01 snt', '448,01 €', 'eri', 'sentit eikä eurot'],
  ['45 €', '45 snt', 'eri', 'eurot eikä sentit'],
  ['12 €/kWh', '0,12 €/kWh', 'eri', 'sentit kirjoitettu euroina'],
  ['1090 snt', '1090 €', 'eri', 'sentit eikä eurot'],
];

/* ---------- useampi kohta ---------- */
const KOHDAT: Rivi[] = [
  ['a) 476,67 € b) 1470 €', 'a) 476,67 €, b) 1 470,00 €', 'sama', 'kaksi kohtaa eri asussa'],
  ['a) 448,01 € b) 1504,48 €', 'a) 448,01 €\nb) 1504,48 €', 'sama', 'avaimen kohdat omilla riveillään'],
  ['b) 1504,48 €, a) 448,01 €', 'a) 448,01 € b) 1504,48 €', 'sama', 'kohdat eri järjestyksessä'],
  ['a) 3,5 % b) 6584,05 €', 'a) 0,035 b) 6584,05 €', 'epäselvä', 'korko prosentteina ja desimaalina; sovellus: epäselvä'],
  ['a) laski 12 % b) 88 €', 'a) -12 % b) 88 €', 'sama', 'lasku sanana a-kohdassa'],
  ['A) 448,01 € B) 1504,48 €', 'a) 448,01 € b) 1504,48 €', 'sama', 'kohdat isoin kirjaimin'],
  ['a. 448,01 € b. 1504,48 €', 'a) 448,01 € b) 1504,48 €', 'sama', 'kohdat pisteellä'],
  ['a) 14 vuotta b) 8 093,47 €', 'a) 14 vuotta b) 8093,47 €', 'sama', 'vuodet ja summa'],
  ['a) 448,01 € ja b) 1504,48 €', 'a) 448,01 € b) 1504,48 €', 'sama', 'ja kohtien välissä'],
  ['a) 448,01 € b) 1504,48 €', 'a) 448,01 €; b) 1504,48 €', 'sama', 'puolipiste avaimessa'],
  ['a) 476,67 € b) 1440 €', 'a) 476,67 € b) 1470 €', 'eri', 'b-kohdan korot väärin'],
  ['a) 1504,48 € b) 448,01 €', 'a) 448,01 € b) 1504,48 €', 'eri', 'kohtien vastaukset vaihtuneet'],
  ['a) 13 vuotta b) 8093,47 €', 'a) 14 vuotta b) 8093,47 €', 'eri', 'a-kohdan vuodet pyöristetty alaspäin'],
  ['a) 6584,05 € b) 1584,05 €', 'a) 6584,05 € b) 1108,84 €', 'eri', 'b-kohdasta puuttuu lähdevero'],
  ['a) 1,035 b) 3,5 %', 'a) 3,5 % b) 1,035', 'epäselvä', 'kerroin ja prosentti väärissä kohdissa; sovellus: epäselvä'],
  ['a) nousi 12 % b) 88 €', 'a) laski 12 % b) 88 €', 'eri', 'a-kohdan suunta väärin'],
];

const KAIKKI = [
  ...MERKINTA, ...PYORISTYS_OK, ...PYORISTYS_VAARIN, ...PYORISTYS_EPASELVA, ...PROSENTTI_OK, ...PROSENTTI_VAARIN,
  ...SUUNTA_OK, ...SUUNTA_VAARIN, ...AIKA_OK, ...AIKA_VAARIN, ...AIKA_EPASELVA, ...VALUUTTA_VAARIN, ...TALOUS_VAARIN, ...KOHDAT,
];

describe('MAA9 compareAnswers', () => {
  const ryhmat: [string, Rivi[]][] = [
    ['merkintätavat', MERKINTA],
    ['pyöristys oikein', PYORISTYS_OK],
    ['pyöristys väärin', PYORISTYS_VAARIN],
    ['pyöristys epäselvä', PYORISTYS_EPASELVA],
    ['prosentit oikein', PROSENTTI_OK],
    ['prosentit väärin', PROSENTTI_VAARIN],
    ['suunta oikein', SUUNTA_OK],
    ['suunta väärin', SUUNTA_VAARIN],
    ['aika oikein', AIKA_OK],
    ['aika väärin', AIKA_VAARIN],
    ['aika epäselvä', AIKA_EPASELVA],
    ['valuutat väärin', VALUUTTA_VAARIN],
    ['talous väärin', TALOUS_VAARIN],
    ['useampi kohta', KOHDAT],
  ];
  for (const [nimi, rivit] of ryhmat)
    describe(nimi, () => {
      it.each(rivit)('%s | %s → %s (%s)', (own, ans, expected) => expect(compareAnswers(own, ans, 'MA')).toBe(expected));
    });
  it('taulukko: vähintään 80 väärää vastausta eikä toistoja', () => {
    expect(KAIKKI.filter((r) => r[2] === 'eri').length).toBeGreaterThanOrEqual(80);
    expect(new Set(KAIKKI.map((r) => r[0] + '\u0000' + r[1])).size).toBe(KAIKKI.length);
  });
});

/* ---------- vihkon ratkaisu: vastausrivi ---------- */
// [vihkon teksti, tehtävän vastaus, odotettu, miksi]
type VihkoRivi = [string, string, Vertailu | null, string];
const VIHKO: VihkoRivi[] = [
  ['K = 5000 · 1,035^8\nK ≈ 6584,05\nVastaus: 6584,05 €', '6584,05 €', 'sama', 'Vastaus-rivi lopussa'],
  ['K = 5000 · 1,035^8 ≈ 6584,05\nV: 6584 €', '6584,05 €', 'sama', 'V: ja euron tarkkuus'],
  ['5000*1,035^8\nVastaus: noin 6584 euroa.', '6584,05 €', 'sama', 'noin ja euroa vastausrivillä'],
  ['K = 5000 · 1,035^9\nvastaus: 6814,49 €', '6584,05 €', 'eri', 'korkojakso liikaa'],
  ['K = 5000 · 1,035^8\nVastaus:\n6584,05 €', '6584,05 €', 'sama', 'vastaus Vastaus-rivin alla'],
  ['Lyhennys 20000/48 = 416,67\nKorko 20000 · 0,003 = 60\nVastaus: a) 476,67 €\nb) 1470 €', 'a) 476,67 € b) 1470 €', 'sama', 'b-kohta omalla rivillään'],
  ['Lyhennys 20000/48 = 416,67\nKorko 20000 · 0,003 = 60\nVastaus: a) 476,67 €\nb) 1440 €', 'a) 476,67 € b) 1470 €', 'eri', 'b-kohta väärin omalla rivillään'],
  ['Vastaus: 6400 €\nKorjaus: korkoa korolle\nK = 5000 · 1,035^8\nVastaus: 6584,05 €', '6584,05 €', 'sama', 'korjattu: viimeinen Vastaus-rivi ratkaisee'],
  ['Vastaus: 6584,05 €\nTarkistan vielä yksinkertaisella korolla\nVastaus: 6400 €', '6584,05 €', 'eri', 'viimeinen Vastaus-rivi ratkaisee'],
  ['n = ln(1,6)/ln(1,035) ≈ 13,66\nVastaus: 14 vuoden kuluttua', '14 vuotta', 'sama', 'vuoden kuluttua'],
  ['n = ln(1,6)/ln(1,035) ≈ 13,66\nVastaus: 13 vuoden kuluttua', '14 vuotta', 'eri', 'pyöristetty alaspäin'],
  ['12000/(25-18) ≈ 1714,3\nVast. 1715 kpl', '1715 kpl', 'sama', 'Vast.-lyhenne'],
  ['12000/7 ≈ 1714,3\nv: 1714 kpl', '1715 kpl', 'eri', 'v: ja pyöristetty alaspäin'],
  ['0,88 = 1 - 0,12\n>>> Vastaus: laski 12 %', '-12 %', 'sama', '>>>-merkintä ja lasku sanana'],
  ['1,12\nVastaus: hinta nousi 12 %', 'laski 12 %', 'eri', 'suunta väärin'],
  ['q = 1,035\nVastaus: 3,5 prosenttia', '3,5 %', 'sama', 'prosenttia sanana'],
  ['A = 20000 · 0,003/(1 - 1,003^(-48))\nVastaus: Lainan kuukausierä on 448,01 €.', '448,01 €', 'sama', 'vastauslause'],
  ['A = 20000 · 0,003/(1 - 1,003^(-48))\nVastaus: 448,01 €/kk', '448,01 €', 'sama', '€/kk'],
  ['448,01 · 48 - 20000\nVastaus: 1 504,48 €', '1504,48 €', 'sama', 'sitova välilyönti'],
  ['2000 · 1,0084^5 = 2085,42\nVastaus: 2085,42 €\nTarkistus: 2000 · 1,0084^5 = 2085,42', '2085,42 €', 'sama', 'tarkistusrivi vastauksen jälkeen'],
  ['2000 · 1,012^5\nVastaus: 2122,91 €\n(lähdevero unohtui)', '2085,42 €', 'eri', 'lähdevero unohtui'],
  ['1000/1,189\n**Vastaus:** 841,04 €', '841,04 €', 'sama', 'lihavoitu Vastaus:'],
  ['1000 · (1 - 0,189)\nVastaus: 811 €', '841,04 €', 'eri', 'inflaatio vähennetty'],
  ['Tulot 2650 €, menot 3000 €\nVastaus: tappio 350 €', '-350 €', 'sama', 'tappio sanana'],
  ['Tulot 3000 €, menot 2650 €\nVastaus: voitto 350 €', '-350 €', 'eri', 'voitto tappion sijaan'],
  ['87 kk = 7 v 3 kk\nVastaus: 7 vuotta 3 kk', '87 kk', 'sama', 'vuodet ja kuukaudet'],
  ['Laskutehtävä:\nOma vastaus:\nK = 10000/1,04^5\nv: 8219,27 €', '8219,27 €', 'sama', 'Oma vastaus -otsikon alla v:'],
  ['Laskutehtävä:\nOma vastaus:\nK = 10000 · (1 - 5 · 0,04)\nv: 8000 €', '8219,27 €', 'eri', 'yksinkertainen diskonttaus'],
  ['1,003^12 = 1,0366\nVastaus: a) 3,66 % b) 1,0366', 'a) 3,66 % b) 1,0366', 'sama', 'kaksi kohtaa samalla rivillä'],
  ['K = 5000 · 1,035^8\nVastaus: $6\\,584{,}05$ €', '6584,05 €', 'sama', 'LaTeX vastausrivillä'],
  ['500 · 1,085\nVastaus: $542,50', '542,50 USD', 'sama', 'dollarimerkki ennen lukua'],
  ['12000/(25-17)\nVASTAUS: 1500 KPL', '1500 kpl', 'epäselvä', 'isot kirjaimet; sovellus: epäselvä'],
  ['S = 100 · (1,002^24 - 1)/0,002\nVastaus: noin 2 456 €', '2456,02 €', 'sama', 'säästöt euroon'],
  ['S = 100 · 1,002 · (1,002^24 - 1)/0,002\nVastaus: 2 460,93 €', '2456,02 €', 'eri', 'talletus kuukauden alussa'],
  ['Tarkistan vastaus: 6400 ei käy\nK = 5000 · 1,035^8\nVastaus: 6584,05 €', '6584,05 €', 'sama', 'aiempi vastaus-sana lauseessa'],
  ['1250 € · 1,085\nVastaus: 1250 $', '1250 €', 'eri', 'valuutta väärä'],
  ['Vastaus: a) 448,01 €\nb) 1504,48 €\nc) 21 504,48 €', 'a) 448,01 € b) 1504,48 € c) 21504,48 €', 'sama', 'kolme kohtaa riveittäin'],
  ['Vastaus: a) 448,01 €\nb) 1504,48 €\nMuistiinpano: korot noin 1504 €', 'a) 448,01 € b) 1505 €', 'eri', 'b-kohta eri kuin avain'],
  ['K = 5000 · 1,035^8 ≈ 6584,05\n**6584,05 €**', '6584,05 €', null, 'ilman Vastaus-riviä: lihavoitu viimeinen rivi; sovellus: null'],
  ['n = ln(1,6)/ln(1,035) ≈ 13,66\n⇒ 14 vuotta', '14 vuotta', null, 'ilman Vastaus-riviä: nuoli viimeisellä rivillä; sovellus: null'],
  ['K = 5000 · (1 + 0,035 · 8)\n= 6400 €', '6584,05 €', null, 'ilman Vastaus-riviä: viimeinen rivi väärin; sovellus: null'],
];

describe('MAA9 ownAnswer', () => {
  it.each(VIHKO)('%s | %s → %s (%s)', (text, ans, expected) => expect(ownAnswer(text, ans, 'MA')).toBe(expected));
});

/* ---------- laskin: talousmatematiikan lausekkeet ---------- */
const summa = (f: (k: number) => number, a: number, b: number) => {
  let s = 0;
  for (let k = a; k <= b; k++) s += f(k);
  return s;
};
// [lauseke, viite tavallisella JS:n Mathilla, mitä lasketaan]
const LASKUT: [string, number, string][] = [
  ['5000*1.035^8', 5000 * 1.035 ** 8, 'korkoa korolle 8 vuotta'],
  ['5000*1.035^9-5000*1.035^8', 5000 * 1.035 ** 9 - 5000 * 1.035 ** 8, 'yhden vuoden korko'],
  ['5000*(1+0.035*8)', 5000 * (1 + 0.035 * 8), 'yksinkertainen korko'],
  ['5000*1.035^8-5000', 5000 * 1.035 ** 8 - 5000, 'korot yhteensä'],
  ['(5000*1.035^8-5000)*(1-0.3)', (5000 * 1.035 ** 8 - 5000) * 0.7, 'korot lähdeveron jälkeen'],
  ['2000*(1+0.012*(1-0.3))^5', 2000 * (1 + 0.012 * 0.7) ** 5, 'lähdeveron jälkeinen korko viisi vuotta'],
  ['1000*(1-0.3)*0.02', 1000 * 0.7 * 0.02, 'nettokorko yhdeltä vuodelta'],
  ['10000/1.04^5', 10000 / 1.04 ** 5, 'diskonttaus'],
  ['10000*1.04^-5', 10000 * 1.04 ** -5, 'diskonttaus negatiivisella eksponentilla'],
  ['(1-0.035)^-3', 0.965 ** -3, 'negatiivinen eksponentti sulkeiden jälkeen'],
  ['20000*0.003/(1-1.003^(-48))', (20000 * 0.003) / (1 - 1.003 ** -48), 'annuiteetti'],
  ['20000*(0.036/12)/(1-(1+0.036/12)^(-4*12))', (20000 * (0.036 / 12)) / (1 - (1 + 0.036 / 12) ** (-4 * 12)), 'annuiteetti vuosikorosta, sisäkkäiset sulkeet'],
  ['15000*(1.004^60*0.004)/(1.004^60-1)', (15000 * (1.004 ** 60 * 0.004)) / (1.004 ** 60 - 1), 'annuiteetti toisessa muodossa'],
  ['48*20000*0.003/(1-1.003^-48)-20000', (48 * 20000 * 0.003) / (1 - 1.003 ** -48) - 20000, 'annuiteettilainan korot'],
  ['48*round(20000*0.003/(1-1.003^-48), 2)-20000', 48 * (Math.round(((20000 * 0.003) / (1 - 1.003 ** -48)) * 100) / 100) - 20000, 'korot senteiksi pyöristetyllä erällä'],
  ['20000*1.003^24-448*(1.003^24-1)/0.003', 20000 * 1.003 ** 24 - (448 * (1.003 ** 24 - 1)) / 0.003, 'lainaa jäljellä 24 erän jälkeen'],
  ['20000/48+20000*0.003', 20000 / 48 + 20000 * 0.003, 'tasalyhennyksen ensimmäinen erä'],
  ['20000/48+(20000-20000/48)*0.003', 20000 / 48 + (20000 - 20000 / 48) * 0.003, 'tasalyhennyksen toinen erä'],
  ['0.003*20000*(48+1)/2', (0.003 * 20000 * 49) / 2, 'tasalyhennyksen korot yhteensä'],
  ['sum(20000/48+(20000-(k-1)*20000/48)*0.003, k, 1, 48)', summa((k) => 20000 / 48 + (20000 - ((k - 1) * 20000) / 48) * 0.003, 1, 48), 'tasalyhennyksen erät summana'],
  ['-ln(1-10000*0.005/300)/ln(1.005)', -Math.log(1 - (10000 * 0.005) / 300) / Math.log(1.005), 'kiinteän tasaerän erien määrä'],
  ['ceil(-ln(1-10000*0.005/300)/ln(1.005))', Math.ceil(-Math.log(1 - (10000 * 0.005) / 300) / Math.log(1.005)), 'kiinteä tasaerä kokonaisina erinä'],
  ['300*(1-1.005^-37)/0.005', (300 * (1 - 1.005 ** -37)) / 0.005, 'tasaerien nykyarvo'],
  ['ln(8000/5000)/ln(1.035)', Math.log(8000 / 5000) / Math.log(1.035), 'vuosien määrä logaritmilla'],
  ['ceil(ln(1.6)/ln(1.035))', Math.ceil(Math.log(1.6) / Math.log(1.035)), 'vuodet kokonaislukuna'],
  ['log(2)/log(1.03)', Math.log10(2) / Math.log10(1.03), 'kaksinkertaistumisaika kymmenkantaisella logaritmilla'],
  ['ln(2)/ln(1.07)', Math.log(2) / Math.log(1.07), 'kaksinkertaistumisaika 7 %:lla'],
  ['ln(2)/ln(1+0.04/12)/12', Math.log(2) / Math.log(1 + 0.04 / 12) / 12, 'kaksinkertaistuminen kuukausikorolla vuosina'],
  ['floor(ln(0.5)/ln(0.9))', Math.floor(Math.log(0.5) / Math.log(0.9)), 'täydet vuodet ennen arvon puolittumista'],
  ['1000*1.03*(1.03^10-1)/(1.03-1)', (1000 * 1.03 * (1.03 ** 10 - 1)) / (1.03 - 1), 'säästöt vuoden alussa, geometrinen summa'],
  ['1000*(1.03^10-1)/0.03', (1000 * (1.03 ** 10 - 1)) / 0.03, 'säästöt vuoden lopussa'],
  ['sum(1000*1.03^k, k, 1, 10)', summa((k) => 1000 * 1.03 ** k, 1, 10), 'säästöt summana'],
  ['sum(100*1.002^k, k, 0, 23)', summa((k) => 100 * 1.002 ** k, 0, 23), 'kuukausisäästöt summana'],
  ['100*(1.002^24-1)/0.002', (100 * (1.002 ** 24 - 1)) / 0.002, 'kuukausisäästöt kaavalla'],
  ['1000*(1-1.035^-10)/0.035', (1000 * (1 - 1.035 ** -10)) / 0.035, 'eläkkeen nykyarvo'],
  ['((5000*1.02^3+1000)*1.02^2+1000)*1.02', ((5000 * 1.02 ** 3 + 1000) * 1.02 ** 2 + 1000) * 1.02, 'lisätalletukset sisäkkäisillä sulkeilla'],
  ['(1+0.036/12)^12-1', (1 + 0.036 / 12) ** 12 - 1, 'todellinen vuosikorko'],
  ['(1.003^12-1)*100', (1.003 ** 12 - 1) * 100, 'todellinen vuosikorko prosentteina'],
  ['(1+0.03)^(1/12)-1', 1.03 ** (1 / 12) - 1, 'vuosikorkoa vastaava kuukausikorko'],
  ['10000*(1+0.05/4)^(4*3)', 10000 * (1 + 0.05 / 4) ** 12, 'neljännesvuosikorko'],
  ['10000*exp(0.05*3)', 10000 * Math.exp(0.15), 'jatkuva korko'],
  ['1.03/1.05-1', 1.03 / 1.05 - 1, 'reaaliansion muutos'],
  ['(118.9/112.4-1)*100', (118.9 / 112.4 - 1) * 100, 'indeksin muutos prosentteina'],
  ['1000*100/118.9', (1000 * 100) / 118.9, 'reaaliarvo indeksillä'],
  ['(112.4/100)^(1/4)-1', (112.4 / 100) ** (1 / 4) - 1, 'keskimääräinen vuosi-inflaatio'],
  ['1.2^(1/5)-1', 1.2 ** (1 / 5) - 1, 'keskimääräinen kasvu'],
  ['(8000/5000)^(1/14)-1', (8000 / 5000) ** (1 / 14) - 1, 'tarvittava korko'],
  ['sqrt(1.1025)-1', Math.sqrt(1.1025) - 1, 'kahden vuoden keskikorko'],
  ['((1+0.02)^3*(1-0.05))^(1/3)-1', (1.02 ** 3 * 0.95) ** (1 / 3) - 1, 'keskimääräinen muutos sisäkkäin'],
  ['(1-0.12)*(1+0.12)-1', 0.88 * 1.12 - 1, 'lasku ja nousu samalla prosentilla'],
  ['1/(1-0.2)-1', 1 / 0.8 - 1, 'tarvittava nousu laskun jälkeen'],
  ['1000*0.98^3', 1000 * 0.98 ** 3, 'arvon aleneminen'],
  ['125.5/(1+0.255)', 125.5 / 1.255, 'veroton hinta'],
  ['251*0.255/1.255', (251 * 0.255) / 1.255, 'alv:n osuus verollisesta hinnasta'],
  ['200*1.255', 200 * 1.255, 'verollinen hinta'],
  ['(1+0.255)*(1-0.3)', 1.255 * 0.7, 'alv ja alennus kertoimina'],
  ['3000*0.024*120/365', (3000 * 0.024 * 120) / 365, 'korko päiviltä'],
  ['500*1.085', 500 * 1.085, 'euroista dollareiksi'],
  ['300/1.085', 300 / 1.085, 'dollareista euroiksi'],
  ['12000/(25-17)', 12000 / (25 - 17), 'kannattavuusraja'],
  ['ceil(12000/(25-18))', Math.ceil(12000 / (25 - 18)), 'kannattavuusraja kokonaisina kappaleina'],
  ['round(5000*1.035^8, 2)', Math.round(5000 * 1.035 ** 8 * 100) / 100, 'pyöristys sentteihin'],
];

describe('MAA9 laske', () => {
  it.each(LASKUT)('%s ≈ %s (%s)', (expr, ref) => {
    const v = laske(expr);
    expect(v).not.toBeNull();
    expect(Math.abs((v ?? NaN) - ref)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(ref)));
  });
});

describe('MAA9 arvioijan löydöt', () => {
  it.each([
    ['x = 4', 'Pienempi ratkaisu on x = −4', 'MA', 'eri'],
    ['Pienempi luku on 3', '-3', 'MA', 'eri'],
    ['Nopeus pieneni arvoon 3,0 m/s', 'v = −3,0 m/s', 'FY', 'eri'],
    ['Hinta laski 12 %', '+12 %', 'MA', 'eri'],
    ['+350 €', 'tappio 350 €', 'MA', 'eri'],
    ['+12 %', 'nousi 12 %', 'MA', 'sama'],
    ['25 cm²', '25 $ \\mathrm{cm}^2$', 'MA', 'sama'],
    ['Q = 2 e', '3,2·10⁻¹⁹ C', 'FY', 'epäselvä'],
    ['1,6·10⁻¹⁹ C', '1 e', 'FY', 'epäselvä'],
    ['2 prosenttiyksikköä', '0,02', 'MA', 'epäselvä'],
    ['13,59', 'f(1) = 5 e', 'MA', 'epäselvä'],
  ] as const)('%s | %s (%s) → %s', (own, ans, aine, r) => expect(compareAnswers(own, ans, aine)).toBe(r));
});
