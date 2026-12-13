# Pöllö – suunnitelma

**Tavoite:** lukiolaisen koko opiskelu yhdessä paikassa: omat muistiinpanot, ajatuskartat, kirjan ja kalvojen materiaali,
kortit, visat ja kertaus. Kaikki pysyy tallessa kolme vuotta YO-kokeisiin asti. Myöhemmin mukaan tulee laskuvihko.

**Pohjasäännöt (samat kuin Ratsussa):**
- Nettisivu (GitHub Pages), tietokone ensin (1675×1040), puhelin toissijainen.
- Tekoäly omalla avaimella ja vain napin painalluksesta. Oletuksena Gemini omassa Google-projektissa, Groq vain varalla.
- Nappi tekee juuri sen, mitä siinä lukee, eikä kadota paikkaa. Tekstit lyhyitä. Ulkoasu Ratsun tyylillä.
- **Mitään ei saa kadota:** automaattinen synkka, varmuuskopio, roskakori ja historia.

## Lähtötilanne (prototyyppi, ei julkaistu)
Kurssit, materiaali (teksti, PDF, kuvat), AI-muistiinpanot, kortit, visa, FSRS-kertaus ja varmuuskopio.
Nämä osat käytetään uudelleen, mutta rakenne ja muistiinpanot tehdään uusiksi alla olevan mukaan.

## Rakenne
**Oppiaine** (Biologia) → **moduuli** (BI2 Ekologia ja ympäristö) → **sivut**.
Sivu on joko muistiinpano, ajatuskartta tai materiaali. Kortit ja visat kuuluvat sivuihin.
Oppiaineet ja moduulit valitaan valmiista LOPS 2021 -listasta, mutta omia voi lisätä.
YO-näkymä kokoaa oppiaineen kaikki moduulit yhteen.

## Kierrokset

### 1. Tallessa pysyminen ja rakenne
- Oppiaine → moduuli → sivut, LOPS 2021 -lista, haku kaikista muistiinpanoista
- Selaimelta pyydetään pysyvä tallennus (ettei selain siivoa tietoja)
- Google Drive -synkka automaattisesti (Ratsun tapa ja sama Google-sovellus), myös toinen laite
- Roskakori (poistettu palautettavissa 30 pv), sivun versiohistoria, vienti PDF:ksi tai Markdowniksi
- Julkaisu GitHub Pagesiin (victorhollo/pollo), vasta luvallasi

### 2. Muistiinpanoeditori
- Kunnon editori (TipTap): otsikot, listat, lihavointi, korostusvärit, taulukot, kuvat, "Muista!"-laatikot ja avattavat osiot
- Kauttaviiva-valikko (/otsikko, /taulukko, /kuva …), tallentuu itsestään
- Maalaa tekstiä → "Tee kortti", ja kortti linkittyy sivuun
- Kaavojen tuki (KaTeX), valmiiksi laskuvihkoa varten

### 3. Materiaalit sisään
- Kuvat kirjan sivuista: Gemini lukee kuvan (paljon tarkempi kuin nykyinen), ilman avainta tunnistus tehdään selaimessa
- PDF ja e-kirja, luentokalvot (PPTX ja PDF)
- Tekoälyn muistiinpanot tulevat editoriin muokattaviksi, eivät lukittuina

### 4. Ajatuskartat
- Oma editori: Tab lisää haaran, Enter sisaren, vedä ja pudota, värit, automaattinen asettelu
- Tekoäly tekee kartan materiaalista tai muistiinpanosta
- Vienti kuvana, kartta näkyy myös YO-näkymässä

### 5. Kertaus ja visat
- Nykyinen FSRS-kertaus parannettuna: kuvakortit, aukkotehtävät
- Visat: monivalinta, aukko ja **YO-tyyliset avoimet kysymykset**, joihin tekoäly antaa pisteet ja palautteen YO-kriteereillä

### 6. YO-tila
- YO-kokeiden päivät ja lähtölaskenta
- Oppiaineen kaikki moduulit: kuinka paljon on kerrattu, mitkä moduulit ovat heikoimmat
- Kertaussuunnitelma YO-päivään asti

### 7. Kysy materiaalista
- Keskustelu, joka vastaa vain omien muistiinpanojen ja materiaalien pohjalta ja kertoo lähteen (mikä sivu)

### Myöhemmin
- Laskuvihko (matematiikka, fysiikka, kemia) yhdistetään sivuksi samaan rakenteeseen

## Avoimet kysymykset
- Synkka Google Driveen (suositus) vai pelkät käsin otettavat varmuuskopiot?
- Saako repo olla julkinen kuten Ratsu? (muistiinpanot eivät mene sinne, vain sovelluksen koodi)
