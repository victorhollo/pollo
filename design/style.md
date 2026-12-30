# Pöllö – tyyliresepti

Lähde: viisi esityspohjaa (tummansininen + vaalea kaksivärisyys, isot pyöreät arkit, kulmamerkinnät) ja Victorin paletti.
Mittaukset (PIL-kvantisointi): kuvissa 1–2 tumma sininen ~25–31 % ja vaalea pohja ~50 %; kuvissa 3–5 valkoiset arkit ~30 % harmaansinisellä pohjalla ~30–45 %.

## Tuntuma
Rauhallinen, varma ja selkeä. Iso lihava otsikko, paljon ilmaa, kaksi pintaa vuorottelee: tumma paneeli ja valkoinen arkki.

## Typografia
- **Archivo** (Google, leveysakseli 62–125). Otsikot 700, tiivis väli −0.02em, rivinväli 1.05. Kansinäkymän jättiotsikko kapeana (wdth 70–75), versaalina.
- Leipä Archivo 400, 15–16 px, rivinväli 1.5.
- Kulmamerkinnät: 11–12 px versaali, 600, väli +0.08em (kuvien "@SITE · PRESENTATION").
- **Instrument Serif kursiivi** vain isoille luvuille (kortit tänään, päivät kokeeseen, muisti-%). Tämä on suunnitelman ainoa "outo liike", lainattu Sky Riverin käsinkirjoitetuista numeroista.
- Koot: 12 / 15 / 21 / 34 px (+ luvut 56–96 px serifillä).

## Värit
| Token | Hex | Tehtävä | Osuus |
|---|---|---|---|
| Platinum | #e8e9ed | sivun pohja | ~40 % |
| Valkoinen | #ffffff | arkit ja kortit | ~30 % |
| Deep Space Blue | #003249 | teksti, tummat paneelit, ensisijainen pinta | ~20 % |
| Dark Cyan | #558c8c | muisti hyvä, renkaat, onnistuminen (pieni teksti #3d6b6b) | ~5 % |
| Atomic Tangerine | #ff7733 | AINOA korostus = "tee nyt": kertaus, Nyt-sarake. Teksti sen päällä #003249 | ~3 % |
| Intense Cherry | #ad343e | varoitus: koe lähellä, haalistuva muisti | ~2 % |

Muisti-asteikko: cherry (heikko) → cyan (hyvä). Ei aihekohtaisia sävyjä.

## Välit
Sarja 4, 8, 12, 16, 24, 32, 48 (12 vain säätimien sisäreunaan). Kosketusalue aina vähintään 44 × 44. Sivun reuna 32 px (puhelimessa 16). Arkkien sisäreuna 24–32. Osioiden väli 48.

## Asettelu
Iso pyöreä arkki tai tumma paneeli per osio. Katse: tervehdys → tänään tehtävä → moduulit → aikajana. Sisällä hiusviivat erottavat rivit (kuvien 01/02-listat).

## Yksityiskohdat
- Valinnat: 2–4 lyhyttä vaihtoehtoa = `.seg` (aina yksi rivi, yhtä leveät osat, korkeus 44, valittu valkoisena). 5 vaihtoehtoa puhelimella = yleisin leveänä ylhäällä ja neljä samankokoista 2 × 2 (`.lk-when`, `.kinds-seg`, `.tiles.compact`). Ei koskaan vajaita rivejä.
- Kortin sisällä väli on 16, ennen uutta väliotsikkoa 24 (`.stack` hoitaa; ei omia marginaaleja).
- Kulmat: arkit 28 px, sisäkortit 16 px, napit ja tagit pilleri.
- Ympyränappi nuolella (→) toimintoihin, kuten kuvissa 3–5.
- Varjot: korkeintaan hyvin pehmeä 0 1px 2px + 0 12px 32px, 6 %.
- Ei koskaan: liukuvärejä, emojeita, keskitettyä leipätekstiä, paksuja reunoja, aihekohtaisia sateenkaarivärejä.

## Ikonit (23.12.2026)
- Yksi sarja koko sovelluksessa: **Tabler Icons** (outline, MIT). Käyttö `<Ikoni n="peru" s={18} />` (`components/Ikoni.tsx`), kuvat `lib/ikonit.ts` (lisenssi tiedoston alussa). Ei itse piirrettyjä ikoneita eikä merkkejä (×, →, ✓, ＋) nappeihin.
- Koot: 14 pienet nuolet, 16–18 tekstin vieressä, 20–22 pelkkä ikoni napissa. Viiva on aina noin 1,7 px, väri tulee tekstistä.
- Ikoni on koriste: nimi annetaan napille tai linkille. Uusi ikoni kopioidaan sarjasta.

## 3D (22.12.2026)
Sama paletti ja asettelu, syvyys tulee päälle. Jokaisella 3D-elementillä on tehtävä, ei pelkkää koristetta.
- **Pöllö** (`src/three/owlModel.ts`, muovailu `sculpt.ts`, näyttämö `OwlScene.tsx`, käyttö `<Owl3D>`): yksi sileä, matta hahmo ilman saumoja, vaalea sydännaama, isot tummat silmät ohuella oranssilla reunalla. Ei höyheniä, kulmakarvoja eikä muita lisäyksityiskohtia (Victor hylkäsi höyhenversion 22.12.). Naama ja vatsa maalataan varjostimessa, sydämen kaava on sekä `face()`-funktiossa että varjostimessa: muuta molemmat.
  - Etusivu: seisoo päivän korttipinon päällä (1 kortti = 1 kerrattava, enintään 12), kuu täyttyy kun päivän kortteja tehdään. Kun kerrattavaa ei ole, nukkuu oksalla.
  - **Tänään-palsta on aina täynnä** (`components/Tanaan.tsx`): tumma taivas ylhäällä venyy vapaan tilan mukaan ja pöllö kasvaa sen mukana; vaaleampi maa (`--maa`) alhaalla kantaa pinon, napin, läksyt, tulevan viikon ja kokeet. Jos tila loppuu, vähiten tärkeät osat jäävät pois, ja viimeisenä palsta kasvaa sisältönsä mittaiseksi (`data-fit`). Pino seisoo kokonaan maan päällä eikä koske nappiin; pöllö, kuu ja tähdet väistävät tekstiä (`TEXT`, `GROUND`, `EDGE` tiedostossa `OwlScene.tsx`).
  - Tarkkuus (`stage.ts`): tietokoneella piirretään 1,5 kertaa näyttöä tarkempana ja sormizoomaus mukaan luettuna, ylärajana `maxPx`.
  - Tekoälysivu ja kuulustelu (`<Owl3D oksa>`): istuu oksalla (`branch.ts`), joka tulee paneelin oikeasta reunasta; takana kuu ja tähdet. Kertauksen loppu ja tervetulosivu: pelkkä pöllö. Alle 90 px:n tilassa litteä `<Owl>`.
- **Tilastot 3D → 2D** (`three/morph.ts`, käyttö `lib/morph.ts`: `useMorph(laji)`): kaavio nousee 3D:nä ja kääntyy lopuksi täsmälleen sivun oman kaavion päälle. Pysyvää 3D-kaaviota ei tehdä, koska sitä on vaikea lukea (Victor 22.12.).
  - Lajit: `tiles` aktiivisuusruudukko, `cols` pystypylväät, `rows` vaakapalkit, `stack` pinottu palkki. Mitat ja värit luetaan aina sivun omasta kaaviosta, joten uusi kaavio saa liikkeen pelkällä `ref`illä.
  - Kesto 2,4-3,4 s, kerran sivulle tullessa, kun kaavio näkyy. Aktiivisuuden voi toistaa napista. Yhteenvedon luvut pyörivät kuin laskurin rullat (`useRoll`), aikajanan moduulit kääntyvät esiin.
  - Tavallinen kaavio näkyy heti, jos laite pyytää vähemmän liikettä, WebGL puuttuu, 3D ei lataudu 1,8 sekunnissa tai ikkunan koko muuttuu kesken.
- **Muut 3D → 2D -kaaviot** (sama moottori `three/engine.ts`): viikkokoosteen korttipinot (`decks`), kertauksen tulospinot (`piles`), opintopisteiden palikkatorni (`blocks`, 1 ruutu = 1 op).
- **Siivet**: pitkä ja ohut kuori kylkeä vasten: alkaa heti pään alta, sulautuu olkapäähän ja kapenee vatsan alareunaan. Sama väri kuin vartalossa, kaksi pitkää sulan viivaa. Ei pullea, ei väririvejä (Victor hylkäsi sen version 23.12.). Mallikuvat etsitään netistä aina ennen ulkoasun muutosta.
- **Kertauksen lento** (`lib/kortti.ts`): arvioitu kortti nousee kaaressa, saa arvion sävyn (samat värit kuin tulospalkissa) ja laskeutuu pinon päällimmäiseksi täsmälleen pinokortin kokoisena. Muistetut oikealle, unohtuneet takaisin vasemmalle pakkaan. Luku ja pino kasvavat vasta laskeutuessa. Enintään kolme korttia ilmassa.
- **Seuraava kortti**: koko pino nousee yhden askeleen, ei ilmesty tyhjästä. Peruminen lentää saman radan takaperin.
- **Pyyhkäisy**: kortti seuraa sormea, sävy vahvistuu matkan mukaan, nopea näpäytys riittää, vajaa palaa jousella. Lento jatkuu siitä, mihin sormi jäi.
- **Ajastimen kuu** (`<Owl3D kuu>`): kuu täyttyy työjakson aikana ja vähenee tauolla, pöllö nukkuu tauon. Koko näyttö: `.kyo`.
- **Seinäkalenteri** (`components/Kalenteri.tsx`): lehdet repeytyvät oikeaan päivien määrään. YO-sivu ja moduulin otsikko. Koko esitys kerran käynnillä, sen jälkeen kaksi lehteä.
- **Koepaperi ja leima** (`components/Koepaperi.tsx`, `three/stamp.ts`): harjoituskokeen arvosana-arvio (`lib/koe.ts`: 40 % = 5, 95 % = 10) painuu leimana. Kerrotaan aina, että se on arvio.
- **Mitalit** (`components/Mitalit.tsx`, `three/medal.ts`): 7, 30 ja 100 päivän putki. Lasketaan opiskelupäivistä, ei tallenneta. Juhlaikkuna kerran, sinä päivänä jona putki täyttyy.
- **Sulavuus**: liikkeessä vain transform ja opacity, 3D valmistellaan ennen liikettä (`usePrewarm`, `compileAsync`), levossa ei piirretä mitään. Ei efektejä sivuille, joilla luetaan tai kirjoitetaan (muistiinpanot, sanasto, asetukset).
- **Kertauskortti** (`lib/kortti.ts`): kääntyy vaaka-akselin ympäri yhdellä jousella (560 ms), molemmat puolet samassa liikkeessä, varjo elää mukana. Alla näkyy enintään kaksi seuraavaa korttia. Vastaus ja arvionapit toimivat heti, myös kesken käännön.
- **Odotus** (`<Paja>`): kun tekoäly tekee jotain muistiinpanosta, näytetään mitä syntyy (rivit muuttuvat korteiksi, laatoiksi, solmuiksi tai riveiksi). Pyörii vain työn ajan, teksti ja Keskeytä vieressä.
- **Läksyn lennokki**: alle 1,7 s, koska se nähdään usein. Lentää sivulle, jolla on tilaa, eikä estä napautuksia.
- **Visan laatat**: paksuus alareunassa, painallus uppoaa, oikea kääntyy ympäri. Lopussa laatat litistyvät tulosriviksi.
- **Viimeistely**: jokainen esine tulee jostain ja menee jonnekin (ei ilmesty eikä häivy tyhjään), ei koskaan valkoista valkoisella, paperissa ja korteissa on aina sisältöä. Katso kuva kuvalta ennen kuin sanot valmiiksi.
- **Kirjahylly**: aine = väri, opintopisteet = paksuus. Kirja tulee esiin ja kääntää kantensa; samat tiedot tekstinä hyllyn alla.
- **Jakson kansiot**: koko näyttö enintään 2 s, aina ohitettavissa.
- **Vuodenajat** (`three/saa.ts`): lumi joulu-helmikuussa, lehdet syys-marraskuussa. Vain taustalla ja reunoilla, ei koskaan pöllön kasvojen edessä.
- **Kallistus** (`lib/tilt.ts`): `.jt`, `.apu-c` ja kertauskortti, vain hiirellä.
- Säännöt: three.js ladataan omana palanaan vasta sivun piirryttyä; piirto pysähtyy, kun mikään ei liiku; "vähennä liikettä" näyttää paikallaan olevan kuvan; ilman WebGL:ää näkyy litteä versio.
