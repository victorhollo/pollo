# Pöllö – jatko-ohje uudelle sessiolle

Tilanne 16.12.2026: kierrokset 1–8 valmiit ja julkaistu.
- main `9f0575e` (GitHub victorhollo/pollo), gh-pages `c6af079`, live https://victorhollo.github.io/pollo/
- Viimeisin esittely: https://claude.ai/artifact/E3fhkfKLuaSGjrwMvP3hTC
- Kierrosten listat: `NOTES-K3.md` … `NOTES-K8.md` (kaikki rastitettu). Suunnitelma ja päätökset: `SUUNNITELMA.md`. Käsitteet: `GLOSSARY.md`. Tyyli: `design/style.md` (tyyli B "Arkki").

## Säännöt (käyttäjän toiveet)
- Ei pushia eikä julkaisua ilman lupaa. Kysy aina ennen.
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
  `cd ~/pollo-tests && for f in k7?.cjs k8?.cjs; do out=$(timeout 200 node $f 2>&1); echo "$out" | grep -q "^FAIL " && echo "== $f" && echo "$out" | grep -m3 "^FAIL"; done`
  Tunnetut vanhat virheet: k7g (riippuu kellonajasta), k7m (Reactin flushSync-varoitus).
- Esittelysivun pohja: `~/pollo-tests/k8.tpl.html` (`{{img:nimi}}` → kuva shots-kansiosta).

## Julkaisu (vain luvalla)
1. `git push origin main`, `npm run build`
2. Kloonaa gh-pages tuoreena, `git rm -rf .`, kopioi `dist/.`, `touch .nojekyll`, commit "Julkaisu", push.
3. Odota: `gh api repos/victorhollo/pollo/pages/builds/latest` → built.
4. Tarkista, että jokainen tiedosto palautuu 200 eikä ole tyhjä.

## Tekniikka lyhyesti
Vite 8 + React 19 + TS + TipTap v3, tiedot IndexedDB:ssä (`pollo.v2.*`). Uusi lista: `src/lib/db.ts` → `Data`, `LISTS`, `empty()`; synkka, yhdistäminen ja varmuuskopio hoitavat sen itse. CSS: vältä luokkanimiä `.fc`, `.empty`, `.num` (globaaleja).

## Viimeisin muutos (16.12., ei julkaistu)
- Etusivu: Koeviikko ja Muistiaikajana siirretty oikeaan sarakkeeseen Jakso-arkin alle (`.board-r`); arkki ja Tänään-paneeli eivät enää veny (`align-self: start`), joten tyhjää väliä ei jää. Odottaa käyttäjän lupaa julkaisuun.

## Ideoita seuraavaksi (ei sovittu)
- Drive-synkan testaus oikealla tilillä (käyttäjä testaa itse).
- Koeviikon iso "Koeviikko N pv" -otsikko (tarjottu, ei tehty).
- EN- ja reaalikokeiden pisteytys vastausharjoituksessa on vielä arvio.
