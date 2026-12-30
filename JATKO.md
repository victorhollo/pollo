# Pöllö – jatko-ohje uudelle sessiolle

Tilanne 28.12.2026: jatkosuunnitelman kohdat 1–21 ja 24–31 julkaistu (lista `~/remote/sessions/pollo-suunnitelma.md`). Kohdat 22 (kemian molekyylit) ja 23 (pyörähdyskappale) odottavat kurssejaan.
- main (GitHub victorhollo/pollo) ja gh-pages ajan tasalla, live https://victorhollo.github.io/pollo/
- Viimeisin esittely: https://claude.ai/artifact/E3fhkfKLuaSGjrwMvP3hTC
- Kierrosten listat: `NOTES-K3.md` … `NOTES-K9.md` (kaikki rastitettu). Suunnitelma ja päätökset: `SUUNNITELMA.md`. Käsitteet: `GLOSSARY.md`. Tyyli: `design/style.md` (tyyli B "Arkki").

## Säännöt (käyttäjän toiveet)
- Julkaise aina heti muutoksen jälkeen ilman kysymistä (Victor 20.12.): push main + gh-pages + tarkistus.
- Kirjoita lyhyesti ja selvällä suomella; käyttäjä ei ole ohjelmoija. Ei vaihe vaiheelta -raportteja.
- Tekoäly vain napista, käyttäjän omalla avaimella, Gemini oletuksena. Mitään ei saa kadota (Kumoa, versiot, roskakori).
- Ei tummaa tilaa, ei pyytämättömiä refaktorointeja, ei alagentteja. Krediittejä rajallisesti: tee säästeliäästi.
- Laskuvihko = Mathbook iframe-upotuksena (`~/Claude code/alfred/projects/laskuvihko`), älä rakenna uudelleen.
- GLOSSARY.md ilman toteutusyksityiskohtia. ADR vain harvoin.
- Commit: `git -c user.name=victorhollo -c user.email=victorhollo@users.noreply.github.com commit`, viestin loppuun Co-Authored-By -rivi.
- Kuvat näytetään Artifact-sivulla (SendUserFile ei toimi).

## Testaus
Testit ja apukirjasto ovat pysyvässä kansiossa `~/pollo-tests/` (ei repossa).
- Käynnistä: `cd ~/pollo && npx vite --port 4378` (testit olettavat `http://localhost:4378/`, muuta `URL=`-ympäristömuuttujalla).
- Tarkistukset: `npx tsc -b`, `npx vitest run` (76 testiä), Playwright-testi `node ~/pollo-tests/k8o.cjs` jne.
- `lib5.cjs`: `open(seed,{w,h,mobile})`, `userSeed()`, `ok`, `fails()`, `get`, `NOW`, `SHOTS` (= `~/pollo-tests/shots/`). Uusi testi: kopioi `k8o.cjs` mallin mukaan, `exports.seed=seed; if (require.main!==module) return;`.
- Saavutettavuus: `node axe-k7.cjs ./axe-k8o.cjs`.
- Kuvakoot: 1440, 1000x650, 816 ja puhelin 390x844.
- Koko regressio (näyttää vain virheet):
  `cd ~/pollo-tests && for f in k7?.cjs k8?.cjs k9?.cjs; do out=$(timeout 200 node $f 2>&1); echo "$out" | grep -q "^FAIL " && echo "== $f" && echo "$out" | grep -m3 "^FAIL"; done`
  Tunnetut vanhat virheet: k7g (riippuu kellonajasta), k7m (Reactin flushSync-varoitus).
  Koko ajo kestää yli tunnin: aja taustalla pitkällä aikarajalla tai osissa.
- PWA-testit k7k, k7n, k7o tarvitsevat kansiot `site1` (= tuore `npm run build` → dist kopioituna) ja `site2` ("uusi versio": rakenna lähteestä, jossa Asetusten `<h2>Sovellus</h2>` → `Sovellus v2`, `npx vite build --outDir /tmp/site2b`, palauta lähde). Tee molemmat uudelleen, jos koodi muuttuu.
- Kierros 9: `k9c`–`k9g`, saavutettavuus `axe-k9.cjs`. Tekoäly-napit ovat editorissa "Tekoäly"-valikossa (kuplassa `.ai-b`); vanhat testit klikkaavat sitä ennen Selitä-nappia. Kortin lisäyksessä kuva/teksti-tuonti on "Muut tavat" -napin takana.
- Valinta testissä: `.ProseMirror` focus → Control+Home → Shift+End (klikkaus ei tee valintaa). Puhelimella kupla peittää työkalurivin, paina ensin End.
- Esittelysivun pohja: `~/pollo-tests/k9.tpl.html`, rakennus `python3 ~/pollo-tests/mkshow.py` (kuvat JPEG-upotuksina).

## Julkaisu (aina heti muutoksen jälkeen)
1. `git push origin main`, `npm run build`
2. Kloonaa gh-pages tuoreena, `git rm -rf .`, kopioi `dist/.`, `touch .nojekyll`, commit "Julkaisu", push.
3. Odota: `gh api repos/victorhollo/pollo/pages/builds/latest` → built.
4. Tarkista, että jokainen tiedosto palautuu 200 eikä ole tyhjä.

## Tekniikka lyhyesti
Vite 8 + React 19 + TS + TipTap v3, tiedot IndexedDB:ssä (`pollo.v2.*`). Uusi lista: `src/lib/db.ts` → `Data`, `LISTS`, `empty()`; synkka, yhdistäminen ja varmuuskopio hoitavat sen itse. CSS: vältä luokkanimiä `.fc`, `.empty`, `.num` (globaaleja).

## Tarkistuskierros (28.12., julkaistu)
- `~/pollo-tests/lapi.cjs`: avaa jokaisen sivun ja painaa jokaista painiketta. `SEED=rikas|outo|tyhja W=1440|375 AI=ok|roska|401|429|verkko|tyhja|ei FILL=1 P=6 URL=… node lapi.cjs [reitit]`. `NOPRESS=1` = vain avaus. Aja vite preview -versiota vasten. Odotetut löydöt: `SEED=outo` näyttää "Invalid Date" ja "undefined" (tahallaan rikki), ajatuskartassa Excalidrawin oma flushSync-varoitus.
- `lapi2.cjs`: kierroksen korjaukset. Tekoälyn vastaukset luetaan `lista()`, `lukuna()`, `oikeaVaihto()` kautta (lib/ai.ts), testit `ai.vastaus.test.ts`.
- Vanhentuneet testit (painike siirtynyt, ei vikaa): half5, k7a, k7e, k7f, k7m, k8b, k8h, k8j, k8l, k8m, k8n, k8o, k12a, kaava, mapai, sync. Kuorman alla vihko ja k7h voivat katketa; aja yksin.

## Myyntikunto (28.12., julkaistu)
- Lista ja avoimet kohdat: `~/remote/sessions/pollo-myyntikunto.md` (1–10 tehty, 11–20 vaativat Victorin).
- **Kaikki kirjoitukset kulkevat `commit`-funktion kautta** (`db.ts`): yksi tapahtuma, joka vertaa `pollo.rev`-lukua ja yhdistää toisen välilehden muutokset (`tabs.ts`, `mergeTabs`). Älä kirjoita `pollo.v2.*`-avaimia muualta. Rev = "aikakausi|kirjoitus", aikakausi vaihtuu palautuksessa ja tyhjennyksessä.
- Suljettaessa muuttuneet tietueet menevät myös localStorageen (`pollo.kesken`), koska selain keskeyttää IndexedDB:n. Seuraava avaus yhdistää ne.
- Synkka (`sync.ts`): `pollo.sync.head` = Driven tiedosto, joka on jo kokonaan täällä (ei muutoksia → ei latausta). `pollo.sync.base` päivitetään kesken muokatussa kierroksessa vain omille sivuille. Aiemmat tilat Drivessa nimellä `pollo-varmuus-<aika>`.
- Kaatumisnäkymä `Kaatui.tsx`, tietosuoja `pages/Tietoja.tsx` (päivitä, kun uusi palvelu tulee käyttöön).
- Testit: `~/pollo-tests/synkka2.cjs` (22 kohtaa) ja `sulje.cjs`. Käynnistä kehityspalvelin uudelleen ennen testejä, jos tiedostoja on muokattu.
- `k8o.cjs` on vanhentunut (hakee nappia "＋ Kysymys").

## Kierros 3 (28.12., julkaistu)
- `yllapito` (suunnitelma.ts): osattu tyyppi palaa 30 ja sitten aina 90 päivän päästä, enintään 2/pv, ei vie tilaa kokeen töiltä eikä laske valmiutta. `varmuus`: Varma/Epävarma ennen tarkistusta.
- `sameTaskChecked`: sama tehtävä uusilla luvuilla, laskettu kahdesti. `bookFacts`: Kirjan vastaus Tarkista ratkaisu -sivulla. Radiaanit `sinr` jne. lasku.ts:ssä.
- Kokeen palautus, Muista-rivi kortiksi, Kirjoita muistista, Paluurata. Testit `~/pollo-tests`: palautus, varmuus, laskukoe, annu, laskut. `sync.cjs` (Roskakoriin) kaatuu, myös ennen kierrosta 3. `vihko.cjs` ajetaan aina porttia 4378 vasten.

## Laskujen tulokset ja aineet, osat 3 ja 4 (27.12., julkaistu)
- Tarkista kirjaa tuloksen suunnitelmaan (`applyResult`): oikein 1. tarkistuksella ilman vihjettä = osattu, muuten tyyppi palaa 1, 3, 7 ja 21 päivän päästä uusilla luvuilla (`askel`), taso ±1. `nextTyo` valitsee seuraavan, `undoResult` = "Tehtävässä on virhe". Kaikki tiedostossa `suunnitelma.ts`.
- Vihkossa vain oma tehtävä menee tarkistukseen (`tyoAt`), mukana kahdesti laskettu vastaus. Uusi tehtävä tulee vihkon ALKUUN (`prependTask`), koska Mathbook avautuu alusta.
- `laskuaine.ts`: FY/KE-ohjeet tekoälylle, vastausten vertailu ja reaktioyhtälön tasapaino, jonka sovellus laskee itse.
- Etusivulla ja kertauksen lopussa linkki päivän laskuihin (`LaskeTanaan`). Testi `~/pollo-tests/laskut.cjs`. Kokeiltu oikealla Geminillä 27.12.
- `lasku.ts`: tekoäly antaa lausekkeet ({1}, {2} ja `laskut`), sovellus laskee luvut, koska mallien potenssilaskut ovat epätarkkoja. `answerFacts` vertaa Vastaus-riviä ja yksikköä oikeaan vastaukseen. `fixSlashes` korjaa JSONin LaTeX-kenoviivat.
- `ai.ts`: Gemini aina virtana; 25 s ilman vastausta → seuraava malli. Ilmaisraja 20 pyyntöä/pv kummallakin paremmalla mallilla (tehtävä = 2 pyyntöä), sitten flash-lite. Oikean tekoälyn testi `~/pollo-tests/oikea.cjs` (avain `~/.gemini-testi`, poistettu).

## Harjoitussuunnitelma (27.12., julkaistu)
- Kertaa-rivi: oma muistiinpano → Avaa sivu, muuten **Tee kertaus** (tekoäly tekee muistiinpanon "Kertaus: aihe") → Avaa kertaus. Laskuvihkoon ei linkitetä. Testi `~/pollo-tests/kertaus.cjs`.
- Laskuaineen moduulin sivulla: tekoäly lukee koko materiaalin (pitkä osissa), koealueen ja opetussuunnitelman (`lopsSisallot.ts`, ePerusteet, MAA/MAB/MAY/FY/KE) ja antaa aiheet ja tehtävätyypit. Päivät jakaa sovellus (`spread`, `buildTyot` tiedostossa `suunnitelma.ts`), väliin jääneet siirtyvät itse. Data: `Module.suunnitelma`.
- "Harjoittele" tekee tehtävän vihkoon "Laskuharjoitus"; tekoäly laskee sen kahdesti ja erilaiset vastaukset hylätään (`sameAnswer`, vain pyöristysero sallittu).
- Laskuvihkon korteilla oma ohje (menetelmät, ei tuloksia); vihkot eivät ole mukana moduulin "Kortit tekoälyllä" -napissa. Sivun kortit saa poistettua kerralla (Muut tavat).
- Testi `~/pollo-tests/suunnitelma.cjs` (tekoäly jäljitelty).

## Laskuharjoittelu, osa 1 (26.12.)
- Laskuvihkossa napit Vihje ja Tarkista (`Vihko.tsx`, `checkVihko` tiedostossa `apuri.ts`, `vihkoTasks`/`editedRow`/`vihkoText` tiedostossa `vihko.ts`). Tarkistus näyttää vain virheen paikan, "Näytä koko ratkaisu" loput. Tehtävä = viimeksi muokattu tai valikosta valittu.
- Testi `~/pollo-tests/vihje.cjs`. Päätökset: `~/remote/sessions/pollo-laskuharjoittelu.md`.

## Muutos 25.12. (asetusten synkka, julkaistu)
- Vika: synkka valitsi asetukset kokonaisina uudemmalta laitteelta. Uuden laitteen ensivastaus "Jotain muuta" vei toiselta laitteelta alkuvuoden, jakson ja muut asetukset, ja etusivu vaihtui yleiseen näkymään (Opinnot ja YO pois).
- Nyt asetukset yhdistetään kentittäin: `stamps.settings[kenttä]` = aika, `s` = viimeisin (vanhat versiot lukevat vain sen). `stampSettings` (`db.ts`), `mergeSettings` (`syncMerge.ts`).
- Aloituksen ensivastaus (`taso`, `startYear`, `current`) kirjataan miinusmerkkisenä aikana: oikea muutos voittaa sen aina, ja kahdesta ensivastauksesta vanhempi. Vanhan version kentällä ei ole aikaa = 0.
- Testit: `src/lib/syncMerge.test.ts` (10). Lisäksi kaksi selainta ja jäljitelty Drive: vika toistuu vanhalla, ei uudella.
- Vanhat testit: `k7f` kaatuu, jos viikon päästä on seuraava kuukausi; `k8b` antaa 3 FAIL, kun kiinteään koepäivään (8.1.2027) on enintään 14 päivää. Kumpikaan ei ole sovelluksen vika.

## Muutos 23.12. (kierros 25, efektien hionta, julkaistu)
- Victor: osa kierroksen 24 efekteistä näytti keskeneräisiltä. Mallikuvat netistä, kuusi efektiä hiottu; kuulustelun pöllö ennallaan.
- Lennokki: nousee rastista, taittuu ilmassa ja lentää ruudun reunan yli (ei häivytystä), 1,66 s. Paperin etu ja taka eri sävyä, jotta taitokset näkyvät.
- Visa: laatta kääntyy paikallaan (ei peitä kysymystä), tulosrivi `.visa-r` täyttää kortin leveyden, laatoissa rasti tai risti, pisteet laskevat mukana (`Pisteet`).
- Paja: tumma tausta, korteissa otsikko ja rivit, rivi irtoaa omalta paikaltaan, valmis pino liukuu pois ja uusi alkaa.
- Kansiot: sivu himmenee pehmeästi, nimi ei veny, lopussa zoomaus uuteen etusivuun. 1,8 s + 0,36 s. Kapealla ruudulla (`slim`) kaksi kansiota.
- Kirjahylly: kannet, sivut ja selän raidat, hyllyllä sivut. Talvi: lumi pinon päällä ja juurella, lumikumpu `.today-gr.talvi`; syksy: lehtiä pinolla ja oksalla. `lib/vuodenaika.ts`.

## Muutos 23.12. (kierros 24, seitsemän uutta 3D-efektiä, julkaistu)
- **Tekoälyn paja** (`components/Paja.tsx`, `three/paja.ts`): pyörivän ympyrän tilalla muistiinpano, jonka rivit lentävät korteiksi, visan laatoiksi, kartan solmuiksi tai uuteen muistiinpanoon. Käytössä: `JobBox`, moduulin korttien teko, harjoituskoe.
- **Läksyn lennokki** (`lib/lenna.ts`, `three/lennokki.ts`): rastitus taittaa lapun lennokiksi, 1,6 s, ei estä käyttöä. Rastin poisto ei lennätä.
- **Visan laatat** (`QuizRun.tsx`, `.vl` tyyleissä): pelkkää CSS:ää. Oikea kääntyy vihreäksi, lopussa tulosrivi (`Tulosrivi`). Huom: WebKitin kuvakaappaus litistää CSS-perspektiivin, tarkista videolla.
- **Kirjahylly** (`components/Kirjahylly.tsx`, `three/kirjat.ts`): Opinnot-sivulla suoritetut moduulit. Napit ovat kirjojen selkien kohdalla; ilman 3D:tä näkyvät litteät kirjat.
- **Jakson kansiot** (`lib/kansiot.ts`, `three/kansiot.ts`): "Aloita tämä jakso", 2 s, napautus tai näppäin ohittaa.
- **Pöllö kuulustelussa**: ilmeet `oikein` (nyökkäys) ja `vajaa` (pään kallistus), puhekupla. **Vuodenajat** (`three/saa.ts`): joulu-helmikuu lumi, syys-marraskuu lehdet.
- Etusivu: jakso ilman moduuleja näyttää pelkän otsikon (`.sheet-0`), ei rikkinäistä arkkia.
- Yhteiset palat `three/palat.ts` (`slab`, `text`, `stageOn`); `engine.hold` pitää moottorin varattuna, kun näkymä lepää.
## Muutos 23.12. (ikonivika, julkaistu)
- "Uusi sivu" -ikkunassa näkyi ikonin nimi tekstinä ("sivu", "lasku"), koska kierroksella 22 `NEW_KINDS[k].icon` muuttui merkistä nimeksi ja `App.tsx` jäi vaihtamatta. TypeScript ei huomaa tätä: tulosta ikoni aina `<Ikoni n>`-osalla.
- Alle 375 px leveällä näytöllä laattojen ikoni on tekstin yläpuolella, jotta "Vastausharjoitus" mahtuu.

## Muutos 23.12. (kierros 23, kortin napautus, julkaistu)
- Kertauksessa napautus kääntää kortin edestakaisin (`tap`, `conceal` tiedostossa `Review.tsx`; `flip` sai suunnan). Linkit, napit, tuplanapautus ja pyyhkäisyn loppu eivät käännä. Kysymyspuolella arviot ovat piilossa kuten ennen vastausta; kirjoitettu vastaus säilyy kentässä.
- Merkki "Käännä takaisin" poistettu: se tarkoitti käännöksen suuntaa mutta näytti napilta. Sanakortissa lukee nyt aina "Sana".
- Linkin perässä oleva nuoli: `<Ikoni className="per">` ilman välilyöntiä, ettei väli alleviivaudu.

## Muutos 23.12. (kierros 22, ikonit, julkaistu)
- Kaikki ikonit yhdestä sarjasta (Tabler Icons 3.61.0, MIT): `src/lib/ikonit.ts` + `<Ikoni>`. Korvasi tekstimerkit (↶ × → ✓ ✎) ja itse piirretyt SVG:t. Säännöt `design/style.md` kohta Ikonit.
- Vertailussa olivat Phosphor, Lucide, Hugeicons ja Iconoir; Tabler valittiin pyöreiden kulmien, sopivan viivan ja korttipakka-ikonin takia.

## Muutos 23.12. (kierros 21, pinon suunta, julkaistu)
- Vika: uusi kortti lensi vasempaan pakkaan, vaikka vastaus oli Osasin, koska suunta riippui siitä, kysytäänkö kortti vielä uudestaan. Nyt suunta riippuu vain arviosta: Uudelleen vasemmalle, muut oikealle. Aikataulu ja jono ennallaan.
- Oikean pinon luku on "osattu" (oli "muistissa"): sama uusi kortti voi tulla siihen kahdesti.

## Muutos 23.12. (kierros 20, pöllön siipi, julkaistu)
- `three/owlModel.ts`: `wingShape` (tasapaksu levy taivutetaan vartalon pintaan, mitat `ROOT` ja `TIP` ovat myös varjostimessa), `wingSkin` (väri ja sulan viivat), `arms` (hartiat kääntyvät puolet pään kulmasta).

## Muutos 23.12. (kierros 19, kertauskorttien liike, julkaistu)
- `lib/flip.ts` ja `lib/fly.ts` → `lib/kortti.ts` (kääntö, lento, nousu, paluu, pyyhkäisyn palautus). Vain transform ja opacity, WAAPI.
- `Review.tsx`: `liike`-ref kertoo, mikä liike ajetaan, kun uusi sisältö on paikallaan; `useLanded` kasvattaa pinon ja luvun laskeutuessa.
- Uutta: nopea näpäytys arvioi kortin, Peru lennättää kortin takaisin, pinokorteilla arvion sävy.

## Muutos 23.12. (kierros 18, seitsemän 3D-efektiä, julkaistu)
- Uutta: kertauksen lentävät kortit ja tulospinot, ajastimen täyttyvä kuu ja koko näyttö, viikkokoosteen pinot, opintopisteiden torni, seinäkalenteri, harjoituskokeen leima, putken mitalit. Säännöt `design/style.md` kohta 3D.
- `three/engine.ts` = yhteinen piirtomoottori kaikille lyhyille efekteille (vapautuu itse 6 s levon jälkeen).
- Varo: luokka `.kuu` on kuulustelusivun, ajastimen kuu on `.kuuv`.

## Muutos 22.12. (kierros 17, tilastojen 3D → 2D, julkaistu)
- Pysyvä 3D-maisema ja valitsin poistettu (Victor: vaikealukuinen). Tilalla `three/morph.ts` + `lib/morph.ts`: kaikki Tilastot-sivun kaaviot nousevat 3D:nä ja kääntyvät tavalliseksi kaavioksi. Säännöt `design/style.md` kohta 3D.
- Kehityspalvelimella liikkeen voi pysäyttää: `window.__m3at = sekunnit` (kuvia varten).

## Muutos 22.12. (kierros 16, Tänään-palsta, julkaistu)
- Victorin palaute: pöllö epätarkka, palstassa tyhjä tila, nappi ja pino oudosti. Palsta rakennettu uudelleen: `components/Tanaan.tsx` (korvaa `Kerrattavat.tsx`; Home ja Yleinen), taivas + maa, tuleva viikko, kaikki kokeet myös Yleisessä. Säännöt `design/style.md` kohta 3D.
- Kun muutat palstaa, katso se korkeuksilla 820–1400, 0 kortilla, ilman kokeita ja viidellä läksyllä.

## Muutos 22.12. myöhäisilta (kierros 15, pöllö uusiksi, julkaistu)
- Pöllö muovailtu uudelleen Victorin hyväksymän luonnoksen mukaan: sileä hahmo ja sydännaama (`three/sculpt.ts`, `three/owlModel.ts`). Tekoälysivulla, kuulustelussa ja nukkuessaan se istuu oksalla (`three/branch.ts`).

## Muutos 22.12. yö (kierros 14, 3D-ulkoasu, julkaistu)
- 3D-pöllö etusivulla, tekoälysivulla, kuulustelussa, kertauksen lopussa ja tervetulosivulla; Tilastojen aktiivisuus maisemana (poistettu kierroksella 17); kertauskortti kääntyy. Säännöt `design/style.md` kohta 3D. Uusi kirjasto `three`.

## Muutos 22.12. ilta (kierros 13, julkaistu)
- Uusi sanasto `#/sanasto?moduuli=` (pages/Sanasto.tsx, lib/sanasto.ts): lista tai kuvat (tekoäly) → sivu per kappale + sanakortit; tuplat saman oppiaineen korteista pois. `checkTyped` ohittaa taivutusmerkinnät (hund -en -ar). Testi `k13a.cjs`. Studeon sanataulukko ("Glossary: …") liittämällä: vain taulukko ja otsikko otetaan, testi `k13c.cjs` (kirja/studeo.html on oma jäljitelmä).
- Kirjanmerkki lukee myös Studeon sanaluettelon (`dl/dt/dd`, ei table) ja Novan (Otava) kehystaulukon: solun piilotettu "?" (`.table-hidden-block`) ja Piilota-napit pois, piilotettu sarake mukaan. Taulukko säilyy myös muistiinpanoon liitettäessä. Testi `k16a.cjs` (`studeo` | `nova`). Muutoksen jälkeen käyttäjän pitää vetää kirjanmerkki palkkiin uudestaan (koodi on kirjanmerkissä itsessään).
- Kirjanmerkki löytää sivun sanastot (taulukot, varjo-osat, laatikot) ja vie ne osoitteessa `#/sanasto?sanat=` valmiiksi listaan. Testi `k13d.cjs` (kirja/studeo2.html, studeo3.html).
- iPhone: `viewport-fit=cover` + turva-alueet (`env(safe-area-inset-*)`) ylä- ja alapalkissa; uusi kiinteä palkki tarvitsee saman. Tyhjä Muistiinpanot-sivu ohjaa lisäämään aineen. Testi `k14a.cjs`.
- Puhelin 375 px (Victorin iPhone 13 mini): `k14b.cjs` käy kaikki sivut ja ikkunat läpi (rivittyvät pillerit, ylivuodot, alle 16 px kentät, jotka iPhone zoomaa). Aja se ulkoasumuutosten jälkeen. Puhelintyylit ovat `styles.css`:n lopussa.
- Ulkoasumuutoksiin käytetään aina design-skilliä (Victorin toive), ja kuva katsotaan ennen julkaisua: napit tasakokoisina riveinä, ei vajaita rivejä. Läksyn päivävalinta `.lk-when` ja tekoälyvalinta `.ai-seg` ovat ruudukkoja, testi `k14c.cjs`.
- Kaikki valintanapit käyttävät samaa `.seg`-mallia (`styles.css`:n loppu, säännöt `design/style.md`), valittu merkitään `aria-pressed`. Testi `k15c.cjs` mittaa rivit, leveydet ja korkeuden, `k15b.cjs` listaa epätasaiset välit.
- Kartta: solmun ensimmäinen kirjain ei enää katoa (tekstin valinta ohitetaan, jos on jo kirjoitettu). Testi `k13b.cjs`.

## Muutos 22.12. (kierros 12, julkaistu)
- Tekoäly-sivu `#/tekoaly` (Apuri.tsx, Lisää-valikossa Kysyn tilalla), Kuulustelu `#/kuulustelu` (tila sessionStorage `pollo.kuulustelu`), Tarkista ratkaisu `#/ratkaisu`. Kehotteet `src/lib/apuri.ts`.
- Suoratoisto: `ask({onText})` ai.ts, näyttö `LiveMd` + `useStream` (components/Live.tsx). Ei-SSE-vastaus toimii kuten ennen.
- Kertaus: vihje, muistisääntö, usein unohtuvan kortin uudelleenmuotoilu, loppunäkymä. Oppiainesivun tilannekortti. Pöllö-hahmo `Owl`. Listojen porrastus luokalla `.stagger`.
- Testit `k12a.cjs` (toiminnot), `k12b.cjs` (axe).

## Muutos 21.12. (julkaistu)
- Pöllö-kirjanmerkki: ohjesivu `#/kirjanmerkki`, koodi `src/lib/kirjanmerkki.ts` (itsenäinen funktio, toString → javascript:). Testi `k11b.cjs` tarvitsee `cd ~/pollo-tests/kirja && python3 -m http.server 4380` ja `4381`.

## Muutos 20.12. ilta (julkaistu)
- Uusi materiaali: kuvan voi liittää missä tahansa sivulla (Ctrl+V tai Liitä kuva -nappi), `?tapa=kuvat|tiedosto|teksti` avaa välilehden. Muotoiltu liitos → Markdown (`pastedMd` note.ts). Muistiinpanot-sivulla tekoälytyökalut (`AiTools`). Testi `k11a.cjs`.

## Viimeisin muutos (20.12., julkaistu)
- Ensikäyttö: Ensiaskeleet-kortti + esimerkkikortit; palautelinkki (src/lib/palaute.ts, PALAUTE_URL tyhjä kunnes Google-lomake tehty); jakson aloitus siistimpi.
- Siivous: koekortti yhdeksi etusivun ylälaitaan, Muistiaikajana → Tilastot, Lisää-valikko 5 kohtaa + välilehdet (Tilastot|Viikko, Opinnot|YO). Testi k7a vanhentunut (Roskakoriin-nappi valikossa).

## Aiempi muutos (16.12., julkaistu)
- Kierros 9: Muistiinpanot-sivu ja iso Uusi muistiinpano -nappi, editorin uudet laatikot/alleviivaukset/tussi, piirto tekstin päälle ja piirtoalue, nopeampi kortin lisäys (kaava, merkit, kuva liittämällä), koulutaso (lukio valintana), Tekoäly-valikko editoriin (selitä, selkeytä, tiivistä, korjaa kieli, kortit, visa, ajatuskartta, tiivistelmä alkuun). Lisäksi etusivun Koeviikko/Muistiaikajana oikeaan sarakkeeseen.

## Ideoita seuraavaksi (ei sovittu)
- Drive-synkan testaus oikealla tilillä (käyttäjä testaa itse).
- Koeviikon iso "Koeviikko N pv" -otsikko (tarjottu, ei tehty).
- Kielten ja reaalin pisteytys vastausharjoituksessa noudattaa YTL:n ohjeita (`src/lib/ytl.ts`): kielissä vain viralliset pistetasot, reaalissa viralliset näkökohdat, pituusvähennykset laskee sovellus. Arvion tekee silti tekoäly, joten se on suuntaa antava.

## Muutos 19.12. (julkaistu: main 1b5ad27, gh-pages 59cc48c)
- Vastausharjoitus: "Paranna tätä vastausta" (korjattu versio arvioidaan edellistä vasten, näkyy +/− p), "Aloita alusta", tekoälyn mallivastaus + vertailu omaan vastaukseen, oppiainesivulla yhteenveto lajeittain (viimeisimmät %, muutos, heikoin osa-alue). Testi `~/pollo-tests/k10a.cjs`; k3b päivitetty (Uusi yritys → Aloita alusta).

## Ä- ja ö-korjaus (28.12.)
- Jokainen tekoälyn vastaus kulkee `ask`-funktiossa korjauksen läpi (`lib/aakkoset.ts`, sanalista `aakkoset.txt`). Puuttuva sana: lisää se listaan oikein kirjoitettuna. Älä lisää sanoja, joiden pisteetön muoto on oikea sana (saanto, lahti, vaara).
- `aakkosetVanhat.ts` korjaa kerran laitetta kohden vanhat suunnitelmat, muistiinpanot, kortit ja kysymykset; synkan kanssa vasta ensimmäisen synkan jälkeen. Vanha teksti on versiohistoriassa. Materiaaleihin, laskuvihkoihin, ajatuskarttoihin ja sanakortteihin ei kosketa.
- Testi: `~/pollo-tests/aakkoset.cjs` (aja build-versiota vasten).

## Laskuharjoituksen viilaus (28.12.)
- Osatun tehtävän jälkeen "Seuraava tehtävä" on korostettu nappi. Rivit `v:100€` ja `vast. 100 €` kelpaavat vastausriviksi (`ownAnswerText`). Kaavaston haku näyttää ensin aiheet, joiden nimessä sana on (Mathbookin `web/kaavasto.js`).
- Testi: `~/pollo-tests/osattu.cjs` (palvelin, jossa `/pollo/` = dist ja `/mathbook/app/` = Mathbookin web).
- Koealue (28.12.): "kappaleet 1-7", "kpl 1–2, 4", "luvut 2.1–2.3" ja "1-4 (ei 3)" jakautuvat omiksi kohdikseen (`kappaleet()` tiedostossa `lib/koealue.ts`), vanha rivi klikkaamalla sitä ja painamalla Enter. "Kappale 3" linkittyy sivuun, jonka nimi alkaa numerolla 3. Testi `koealue2.cjs`.

## Vastausten tarkistus (29.12.)
- `compareAnswers` ymmärtää suunnan sanoina (laski/nousi, tappio/voitto; vain %, prosenttiyksikkö ja raha matematiikassa), valuutat (myös `$` luvun jälkeen), vuodet ja kuukaudet (7 v 3 kk = 87 kk), prosenttiyksiköt, €/kk sekä A) ja a. -kohdat. Epävarma = 'epäselvä', jolloin tekoäly arvioi.
- Testit: `src/lib/maa9.test.ts` (n. 340 talousmatematiikan tapausta).

## Pikkuviat ja vanhat testit (30.12., julkaistu)
- Korjattu: kalenteriviennin puolipiste (`ics.ts`), muistiinpanosivun sivuttaisvieritys 320 px leveydellä, tilastojen kuukauden nimi oikeassa reunassa.
- Avoin: Opinnot-yhteenvetokortin teksti ylittää sarakkeensa n. 11 px puhelimessa (k14b "opinnot"); `math.cjs` ei saa kaavaa oikein MathLivellä (testin kirjoitustapa vai vika, ei selvitetty); "Tee ajatuskartta" Tekoäly-valikossa tyhjällä sivulla (epäily, ei tarkistettu).
- Testi vanhentunut, ei tutkittua vikaa: fol, k7a, k12a, k8m, k8n, k8o, k9, sync, tb. Testien alkuperäiset: `~/pollo-tyot/testit-varmuuskopio-29-12`.

## Animaatiot ja iPadin 3D (31.12.)
- `lib/liike.ts`: suljetusta valikosta, ikkunasta ja ilmoituksesta jää 140 ms:n häipyvä kopio (`.haamu`), valitun välilehden tausta (`a.on::before`) liukuu. Näppäimistöllä (`html[data-nappi]`) kaikki aukeaa heti. Tyylit `styles.css`:n lopussa.
- `three/stage.ts`, vain kosketuslaitteet: enintään 0,8 Mpx, varjo 1024, piirto seis vierityksen ajan, tarkkuus laskee itse, jos laite ei pysy tahdissa. Yläpalkissa ei sumennusta.
- Testi `~/pollo-tests/liike.cjs`. Oikealla iPadilla kokeilematta.
