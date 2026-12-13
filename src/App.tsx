import { useEffect, useState } from 'react';
import { useData } from './lib/db';
import { href, useRoute } from './lib/router';
import { todayQueue } from './lib/stats';
import { Home } from './pages/Home';
import { CoursePage } from './pages/Course';
import { NewMaterial } from './pages/NewMaterial';
import { MaterialPage } from './pages/Material';
import { Review } from './pages/Review';
import { Settings } from './pages/Settings';

let showToast: (t: string) => void = () => {};
export const toast = (t: string) => showToast(t);

export function App() {
  const data = useData();
  const { parts, query } = useRoute();
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let timer = 0;
    showToast = (t) => {
      setMsg(t);
      clearTimeout(timer);
      timer = window.setTimeout(() => setMsg(''), 2600);
    };
  }, []);

  const page = parts[0] ?? '';
  const due = data ? todayQueue(data).length : 0;
  let body = null;
  if (data) {
    if (page === 'kurssi' && parts[1]) body = <CoursePage id={parts[1]} />;
    else if (page === 'uusi') body = <NewMaterial courseId={query.get('kurssi') ?? undefined} />;
    else if (page === 'materiaali' && parts[1]) body = <MaterialPage id={parts[1]} tab={parts[2] ?? 'muistiinpanot'} />;
    else if (page === 'kertaa') body = <Review key={query.toString()} query={query} />;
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
          <nav className="nav">
            <a href={href('')} className={page === '' ? 'on' : ''}>
              Etusivu
            </a>
            <a href={href('kertaa')} className={page === 'kertaa' ? 'on' : ''}>
              Kertaus{due > 0 && <span className="badge">{due}</span>}
            </a>
            <a href={href('asetukset')} className={page === 'asetukset' ? 'on' : ''}>
              Asetukset
            </a>
          </nav>
        </div>
      </header>
      <main>{body}</main>
      {msg && <div className="toast">{msg}</div>}
    </>
  );
}
