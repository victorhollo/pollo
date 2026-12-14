import { useEffect, useState } from 'react';
import { ModulePicker } from './components/ModulePicker';
import { Search } from './components/Search';
import { useData } from './lib/db';
import { href, useRoute } from './lib/router';
import { todayQueue } from './lib/stats';
import { Home } from './pages/Home';
import { JaksoPage } from './pages/Jakso';
import { ModulePage, newNote } from './pages/Module';
import { NewMaterial } from './pages/NewMaterial';
import { PageView } from './pages/Page';
import { Review } from './pages/Review';
import { Settings } from './pages/Settings';
import { SubjectPage } from './pages/Subject';
import { Trash } from './pages/Trash';

let showToast: (t: string) => void = () => {};
export const toast = (t: string) => showToast(t);

export function App() {
  const data = useData();
  const { parts, query } = useRoute();
  const [msg, setMsg] = useState('');
  const [modal, setModal] = useState<'' | 'new' | 'search'>('');
  useEffect(() => {
    let timer = 0;
    showToast = (t) => {
      setMsg(t);
      clearTimeout(timer);
      timer = window.setTimeout(() => setMsg(''), 2600);
    };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]');
      const key = e.key.toLowerCase();
      // Ctrl+N toimii asennetussa äpissä; selain voi varata sen, joten myös pelkkä N käy kun ei kirjoiteta
      if (((e.ctrlKey || e.metaKey) && key === 'n') || (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && key === 'n')) {
        e.preventDefault();
        setModal('new');
      } else if (((e.ctrlKey || e.metaKey) && key === 'k') || (!typing && key === '/')) {
        e.preventDefault();
        setModal('search');
      }
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  useEffect(() => setModal(''), [parts.join('/')]);

  const page = parts[0] ?? '';
  const due = data ? todayQueue(data).length : 0;
  let body = null;
  if (data) {
    if (page === 'moduuli' && parts[1]) body = <ModulePage id={parts[1]} />;
    else if (page === 'oppiaine' && parts[1]) body = <SubjectPage id={parts[1]} />;
    else if (page === 'sivu' && parts[1]) body = <PageView id={parts[1]} tab={parts[2]} />;
    else if (page === 'uusi') body = <NewMaterial moduleId={query.get('moduuli') ?? undefined} />;
    else if (page === 'kertaa') body = <Review key={query.toString()} query={query} />;
    else if (page === 'jakso') body = <JaksoPage key={query.toString()} k={query.get('k') ?? undefined} />;
    else if (page === 'roskakori') body = <Trash />;
    else if (page === 'asetukset') body = <Settings />;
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
          <button className="k" onClick={() => setModal('search')}>
            Hae… <kbd>Ctrl K</kbd>
          </button>
          {data?.settings.current && (
            <button className="k go" onClick={() => setModal('new')}>
              +<span className="lbl"> Muistiinpano</span> <kbd>N</kbd>
            </button>
          )}
          <nav className="nav">
            <a href={href('kertaa')} className={page === 'kertaa' ? 'on' : ''}>
              Kertaus{due > 0 && <span className="badge">{due}</span>}
            </a>
            <a href={href('roskakori')} className={page === 'roskakori' ? 'on' : ''}>
              Roskakori
            </a>
            <a href={href('asetukset')} className={page === 'asetukset' ? 'on' : ''}>
              Asetukset
            </a>
          </nav>
        </div>
      </header>
      <main>{body}</main>
      {data && modal === 'new' && <ModulePicker title="Mihin?" onPick={(mid) => (setModal(''), newNote(mid))} onClose={() => setModal('')} />}
      {data && modal === 'search' && <Search onClose={() => setModal('')} />}
      {msg && <div className="toast">{msg}</div>}
    </>
  );
}
