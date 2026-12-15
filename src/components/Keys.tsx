// Pikanäppäimet-ikkuna: aukeaa ?-näppäimellä tai asetuksista. Sen sivun näppäimet, jolla ollaan, näkyvät ensin.
import { useEffect, useRef } from 'react';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const CTRL = MAC ? '⌘' : 'Ctrl';

/** Yksi rivi: vaihtoehtoiset näppäimet (jokainen on yhdistelmä) ja mitä ne tekevät. Kirjoitettava teksti merkitään '›'-alulla. */
type Row = [alts: string[][], what: string];
export type KeyGroup = 'kaikki' | 'kertaus' | 'visa' | 'muistiinpano' | 'kortti' | 'kartta';

const GROUPS: { id: KeyGroup; title: string; rows: Row[] }[] = [
  {
    id: 'kaikki',
    title: 'Missä tahansa',
    rows: [
      [[['N'], [CTRL, 'N']], 'Uusi sivu'],
      [[[CTRL, 'K'], ['/']], 'Haku'],
      [[['?']], 'Tämä ikkuna'],
      [[['Esc']], 'Sulje ikkuna tai valikko'],
    ],
  },
  {
    id: 'kertaus',
    title: 'Kertaus',
    rows: [
      [[['Välilyönti'], ['Enter']], 'Näytä vastaus'],
      [[['1'], ['2'], ['3'], ['4']], 'Uudelleen, Vaikea, Osasin, Helppo'],
      [[['Välilyönti']], 'Vastauksen näkyessä: korostettu arvio'],
      [[['Z'], [CTRL, 'Z']], 'Peru edellinen arvio'],
      [[['E']], 'Muokkaa korttia'],
      [[['K']], 'Kuuntele sana (sanakortit)'],
    ],
  },
  {
    id: 'visa',
    title: 'Visa',
    rows: [
      [[['1'], ['2'], ['3'], ['4']], 'Valitse vastaus'],
      [[['Enter'], ['Välilyönti']], 'Seuraava kysymys'],
    ],
  },
  {
    id: 'muistiinpano',
    title: 'Muistiinpano',
    rows: [
      [[['/']], 'Valikko: otsikko, lista, kortti, kaava, kuva…'],
      [[['›kysymys :: vastaus']], 'Rivistä tulee kortti'],
      [[['›$x^2$']], 'Kaava tekstin sekaan'],
      [[['›- '], ['›1. ']], 'Lista rivin alussa'],
      [[[CTRL, 'B']], 'Lihavoi'],
      [[[CTRL, 'I']], 'Kursiivi'],
      [[[CTRL, 'U']], 'Alleviivaa'],
      [[[CTRL, 'Shift', 'S']], 'Yliviivaa'],
      [[[CTRL, '.']], 'Yläindeksi (m²)'],
      [[[CTRL, ',']], 'Alaindeksi (H₂O)'],
      [[[CTRL, 'Z']], 'Kumoa'],
      [[[CTRL, 'Y']], 'Tee uudelleen'],
    ],
  },
  {
    id: 'kortti',
    title: 'Kortin teko ja muokkaus',
    rows: [
      [[[CTRL, 'Enter']], 'Tallenna kortti'],
      [[['Esc']], 'Peru'],
    ],
  },
  {
    id: 'kartta',
    title: 'Ajatuskartta',
    rows: [
      [[['Tab']], 'Uusi haara valitulle'],
      [[['Enter']], 'Kirjoittaessa: seuraava haara'],
      [[['Delete']], 'Poista valittu haaroineen'],
    ],
  },
];

const Combo = ({ keys }: { keys: string[] }) =>
  keys.length === 1 && keys[0].startsWith('›') ? (
    <code className="ky-typed">{keys[0].slice(1)}</code>
  ) : (
    <span className="ky-combo">
      {keys.map((k, i) => (
        <kbd key={i}>{k}</kbd>
      ))}
    </span>
  );

export function KeysDialog({ here, onClose }: { here?: KeyGroup; onClose: () => void }) {
  const dlg = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    dlg.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && (e.preventDefault(), close.current());
    addEventListener('keydown', k);
    return () => {
      removeEventListener('keydown', k);
      if (back?.isConnected) back.focus();
    };
  }, []);
  // selain voi varata Ctrl+N:n uudelle ikkunalle; asennetussa äpissä se toimii
  const app = matchMedia('(display-mode: standalone)').matches;
  const first = GROUPS.find((g) => g.id === here && g.id !== 'kaikki');
  const list = first ? [first, ...GROUPS.filter((g) => g !== first)] : GROUPS;
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg ky" role="dialog" aria-modal="true" aria-labelledby="ky-h" tabIndex={-1} ref={dlg} onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <h2 id="ky-h" style={{ margin: 0 }}>
            Pikanäppäimet
          </h2>
          <button className="btn ghost" onClick={onClose}>
            Sulje
          </button>
        </div>
        <div className="ky-scroll" tabIndex={0} role="region" aria-label="Kaikki pikanäppäimet">
          <div className="ky-groups">
            {list.map((g) => (
              <section key={g.id} className="ky-g" aria-labelledby={'ky-' + g.id}>
                <h3 id={'ky-' + g.id}>
                  {g.title}
                  {g === first && <span className="ky-here">Tällä sivulla</span>}
                </h3>
                <dl>
                  {g.rows.map(([alts, what]) => (
                    <div key={what} className="ky-row">
                      <dt>
                        {alts
                          .filter((a) => app || a.join() !== [CTRL, 'N'].join())
                          .map((a, i) => (
                            <span key={i} className="ky-alt">
                              {i > 0 && <span className="ky-or">{alts.every((x) => x.length === 1 && /^\d$/.test(x[0])) ? '' : 'tai'}</span>}
                              <Combo keys={a} />
                            </span>
                          ))}
                      </dt>
                      <dd>{what}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </div>
        <p className="small muted ky-foot">N, /, ? ja kertauksen kirjaimet toimivat, kun et ole kirjoittamassa tekstiä. {MAC ? '⌘ on Command-näppäin.' : 'Macissa Ctrl:n tilalla on ⌘.'}</p>
      </div>
    </div>
  );
}
