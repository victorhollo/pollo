import { isLukio } from './lib/taso';
import { Harjoituskoe } from './pages/Harjoituskoe';
import { Laskukoe } from './pages/Laskukoe';
import { PalautusPage } from './pages/Palautus';
import { useEffect, useRef, useState } from 'react';
import { ModulePicker } from './components/ModulePicker';
import { Search } from './components/Search';
import { SyncBar } from './components/SyncBar';
import { Kaatui } from './components/Kaatui';
import { Tietoja } from './pages/Tietoja';
import { Nav } from './components/Nav';
import { FocusChip } from './components/Focus';
import { ViikkoPage } from './pages/Viikko';
import { setSyncNote } from './lib/sync';
import { useData, type Data } from './lib/db';
import { lessonGuess } from './lib/lukkari';
import { href, useRoute } from './lib/router';
import { noteOpened } from './lib/recent';
import { todayQueue } from './lib/stats';
import { Home } from './pages/Home';
import { JaksoPage } from './pages/Jakso';
import { create, kindsFor, ModulePage, NEW_KINDS, type NewKind } from './pages/Module';
import { NewMaterial } from './pages/NewMaterial';
import { KirjanmerkkiPage } from './pages/Kirjanmerkki';
import { SanastoPage } from './pages/Sanasto';
import { PageView } from './pages/Page';
import { Review } from './pages/Review';
import { Settings } from './pages/Settings';
import { SubjectPage } from './pages/Subject';
import { Trash } from './pages/Trash';
import { CardsPage } from './pages/Cards';
import { KysyPage } from './pages/Kysy';
import { ApuriPage } from './pages/Apuri';
import { KuulusteluPage } from './pages/Kuulustelu';
import { RatkaisuPage } from './pages/Ratkaisu';
import { YoPage } from './pages/Yo';
import { TilastotPage } from './pages/Tilastot';
import { Yhdista } from './pages/Yhdista';
import { Jaettu } from './pages/Jaettu';
import { Tiivistelma } from './pages/Tiivistelma';
import { OpinnotPage } from './pages/Opinnot';
import { NotesPage } from './pages/Notes';
import { KeysDialog, type KeyGroup } from './components/Keys';
import { applyUpdate, reloadSafely, startPwa } from './lib/pwa';
import { Ikoni } from './components/Ikoni';

/** Ilmoituksen nappi, esim. Kumoa. */
export type ToastAct = { label: string; run: () => void };
let showToast: (t: string, act?: ToastAct) => void = () => {};
export const toast = (t: string, act?: ToastAct) => showToast(t, act);
let openKeys = () => {};
/** Pikanäppäimet-ikkuna (asetuksista). */
export const showKeys = () => openKeys();

/** Minkä sivun näppäimet näytetään ikkunassa ensin. */
function keysHere(page: string, parts: string[], d: Data | null): KeyGroup | undefined {
  if (page === 'kertaa') return 'kertaus';
  if (page === 'kortit') return 'kortti';
  if (page !== 'sivu' || !d) return;
  const type = d.pages.find((p) => p.id === parts[1])?.type;
  if (parts[2] === 'visa') return 'visa';
  if (parts[2] === 'kortit') return 'kortti';
  if (type === 'ajatuskartta') return 'kartta';
  if (type === 'muistiinpano') return 'muistiinpano';
}

export function App() {
  const data = useData();
  const { parts, query } = useRoute();
  useEffect(() => {
    if ((parts[0] === 'sivu' || parts[0] === 'moduuli') && parts[1]) noteOpened(parts[0], parts[1]);
  }, [parts[0], parts[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const [msg, setMsg] = useState<{ t: string; act?: ToastAct } | null>(null);
  const timer = useRef(0);
  // ilmoitus pysyy, kun hiiri tai kohdistus on sen päällä (ehtii painaa Kumoa)
  const hold = () => clearTimeout(timer.current);
  const later = (ms: number) => (clearTimeout(timer.current), (timer.current = window.setTimeout(() => setMsg(null), ms)));
  const [modal, setModal] = useState<'' | 'new' | 'search' | 'keys'>('');
  const [kind, setKind] = useState<NewKind>('muistiinpano');
  useEffect(() => {
    showToast = (t, act) => {
      setMsg({ t, act });
      later(act ? 8000 : t.length > 80 ? 6000 : 2600);
    };
    setSyncNote((t) => showToast(t));
    openKeys = () => setModal('keys');
    startPwa({
      update: () => showToast('Pöllöstä on uusi versio.', { label: 'Päivitä', run: () => void applyUpdate() }),
      elsewhere: () => showToast('Pöllö päivittyi toisessa välilehdessä.', { label: 'Lataa uudelleen', run: () => void reloadSafely() }),
    });
    // verkon katketessa kerrotaan kerran (ei uudelleen viiteen minuuttiin)
    let told = 0;
    const off = () => Date.now() - told > 5 * 60_000 && ((told = Date.now()), showToast('Ei verkkoyhteyttä. Pöllö toimii silti, tekoäly ja synkka odottavat verkkoa.'));
    addEventListener('offline', off);
    if (!navigator.onLine) off();
    return () => removeEventListener('offline', off);
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input,textarea,select,[contenteditable],.excalidraw');
      const key = e.key.toLowerCase();
      // Ctrl+N toimii asennetussa äpissä; selain voi varata sen, joten myös pelkkä N käy kun ei kirjoiteta
      if (((e.ctrlKey || e.metaKey) && key === 'n') || (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && key === 'n')) {
        e.preventDefault();
        setModal('new');
      } else if (((e.ctrlKey || e.metaKey) && key === 'k') || (!typing && key === '/')) {
        e.preventDefault();
        setModal('search');
      } else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        setModal((m) => (m === 'keys' ? '' : 'keys'));
      }
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  useEffect(() => setModal(''), [parts.join('/')]);

  // sivun vaihto: sisältö nousee kevyesti paikalleen (ei saman sivun välilehdillä eikä kirjoittaessa)
  const main = useRef<HTMLElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    if (!data) return;
    if (seen.current && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      main.current?.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    seen.current = true;
  }, [parts[0], parts[1], !data]); // eslint-disable-line react-hooks/exhaustive-deps

  const page = parts[0] ?? '';
  const due = data ? todayQueue(data).length : 0;
  let body = null;
  if (data) {
    if (page === 'moduuli' && parts[1]) body = <ModulePage key={parts[1]} id={parts[1]} open={query.get('kansio') ?? undefined} />;
    else if (page === 'oppiaine' && parts[1]) body = <SubjectPage id={parts[1]} />;
    else if (page === 'sivu' && parts[1]) body = <PageView id={parts[1]} tab={parts[2]} />;
    else if (page === 'uusi') body = <NewMaterial moduleId={query.get('moduuli') ?? undefined} folderId={query.get('kansio') ?? undefined} tapa={query.get('tapa') ?? undefined} />;
    else if (page === 'kertaa') body = <Review key={query.toString()} query={query} />;
    else if (page === 'jakso') body = <JaksoPage key={query.toString()} k={query.get('k') ?? undefined} osa={query.get('osa') ?? undefined} />;
    else if (page === 'harjoituskoe' && query.get('moduuli')) body = <Harjoituskoe key={query.toString()} moduleId={query.get('moduuli')!} />;
    else if (page === 'laskukoe' && query.get('moduuli')) body = <Laskukoe key={query.get('moduuli')!} moduleId={query.get('moduuli')!} />;
    else if (page === 'palautus' && query.get('moduuli')) body = <PalautusPage key={query.get('moduuli')!} moduleId={query.get('moduuli')!} />;
    else if (page === 'tiivistelma' && query.get('moduuli')) body = <Tiivistelma key={query.get('moduuli')!} moduleId={query.get('moduuli')!} />;
    else if (page === 'yhdista' && (query.get('moduuli') || query.get('aine'))) body = <Yhdista key={query.toString()} moduleId={query.get('moduuli') ?? undefined} subjectId={query.get('aine') ?? undefined} />;
    else if (page === 'kortit') body = <CardsPage key={query.toString()} query={query} />;
    else if (page === 'jaettu' && query.get('d')) body = <Jaettu key={query.get('d')!} code={query.get('d')!} />;
    else if (page === 'muistiinpanot') body = <NotesPage />;
    else if (page === 'roskakori') body = <Trash />;
    else if (page === 'asetukset') body = <Settings />;
    else if (page === 'tietoja') body = <Tietoja />;
    else if (page === 'sanasto') body = <SanastoPage key={query.toString()} moduleId={query.get('moduuli') ?? undefined} words={query.get('sanat') ?? undefined} />;
    else if (page === 'kirjanmerkki') body = <KirjanmerkkiPage />;
    else if (page === 'tekoaly') body = <ApuriPage key={query.toString()} query={query} />;
    else if (page === 'kuulustelu') body = <KuulusteluPage key={query.toString()} query={query} />;
    else if (page === 'ratkaisu') body = <RatkaisuPage key={query.toString()} query={query} />;
    else if (page === 'yo') body = <YoPage />;
    else if (page === 'tilastot') body = <TilastotPage />;
    else if (page === 'opinnot') body = <OpinnotPage />;
    else if (page === 'viikko') body = <ViikkoPage />;
    else if (page === 'kysy') body = <KysyPage key={(query.get('moduuli') ?? '') + (query.get('aine') ?? '')} query={query} />;
    else body = <Home />;
  }

  return (
    <>
      <header className="top">
        <div className="top-in">
          <a className="logo" href={href('')}>
            <img src="./favicon.svg" alt="" />
            <span>Pöllö</span>
          </a>
          {data && <FocusChip />}
          <button className="k" onClick={() => setModal('search')}>
            <Ikoni n="haku" s={18} />
            <span className="lbl">Hae…</span> <kbd>Ctrl K</kbd>
          </button>
          {data && (data.settings.current || (data.settings.taso && data.settings.taso !== 'lukio' && data.modules.length > 0)) && (
            <button className="k go" onClick={() => setModal('new')}>
              <Ikoni n="plus" /><span className="lbl">Uusi</span> <kbd>N</kbd>
            </button>
          )}
          <Nav d={data} page={page} due={due} />
        </div>
      </header>
      <main ref={main}>
        {data && <SyncBar />}
        <Kaatui where={parts.join('/')}>{body}</Kaatui>
      </main>
      <Nav d={data} page={page} due={due} bottom />
      {data && modal === 'new' && (
        <ModulePicker
          title="Uusi sivu"
          ask={isLukio(data) ? 'Mihin moduuliin?' : 'Mihin kurssiin?'}
          {...newPrefer(data, page === 'moduuli' ? parts[1] : page === 'sivu' ? data.pages.find((x) => x.id === parts[1])?.moduleId : query.get('moduuli') ?? undefined)}
          top={
            <div className="seg kinds-seg" role="group" aria-label="Sivun tyyppi">
              {kindsFor('MAA').map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                  <span aria-hidden="true"><Ikoni n={NEW_KINDS[k].icon} s={20} /></span> {NEW_KINDS[k].label}
                </button>
              ))}
            </div>
          }
          onPick={(mid) => {
            setModal('');
            const m = data.modules.find((x) => x.id === mid);
            create(kind, mid, data.subjects.find((x) => x.id === m?.subjectId)?.code);
            setKind('muistiinpano');
          }}
          onClose={() => setModal('')}
        />
      )}
      {data && modal === 'search' && <Search onClose={() => setModal('')} />}
      {modal === 'keys' && <KeysDialog here={keysHere(page, parts, data)} onClose={() => setModal('')} />}
      <div className="toast-at" role="status" aria-live="polite">
        {msg && (
          <div className={'toast' + (msg.act ? ' has-act' : '')} onMouseEnter={hold} onMouseLeave={() => later(3000)} onFocus={hold} onBlur={() => later(3000)}>
            <span>{msg.t}</span>
            {msg.act && (
              <button className="toast-act" onClick={() => (msg.act!.run(), setMsg(null))}>
                {msg.act.label}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** Ctrl+N: moduuli, jossa ollaan, tai lukujärjestyksen mukaan tunti, joka on nyt (tai juuri päättyi / alkaa pian). */
function newPrefer(d: Data, here?: string): { prefer?: string; preferTag?: string } {
  if (here) return { prefer: here };
  const g = lessonGuess(d);
  return g ? { prefer: g.m.id, preferTag: g.tag } : {};
}
