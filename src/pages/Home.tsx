import { useState } from 'react';
import { addCourse, useData } from '../lib/db';
import { go, href } from '../lib/router';
import { cardCounts, examLabel, daysTo, plural, reviewedToday, streak, todayQueue, week } from '../lib/stats';

export function Home() {
  const d = useData()!;
  const [adding, setAdding] = useState(d.courses.length === 0);
  const [name, setName] = useState('');
  const [exam, setExam] = useState('');
  const queue = todayQueue(d);
  const done = reviewedToday(d);
  const st = streak(d);
  const wk = week(d);
  const max = Math.max(1, ...wk.map((w) => w.n));
  const all = cardCounts(d.cards);
  const exams = d.courses
    .map((c) => ({ c, n: daysTo(c.examDate) }))
    .filter((x) => x.n !== null && x.n >= 0)
    .sort((a, b) => a.n! - b.n!);

  const create = () => {
    if (!name.trim()) return;
    const c = addCourse(name, exam);
    setName('');
    setExam('');
    setAdding(false);
    go(`kurssi/${c.id}`);
  };

  return (
    <>
      <h1>
        {queue.length > 0 ? 'Kertaa hetki.' : done > 0 ? 'Päivän kertaus tehty.' : 'Hei.'} <span className="g">{greeting()}</span>
      </h1>
      <p className="lead">Lisää kirjan luku, ja saat siitä muistiinpanot, kortit ja visan. Pöllö muistuttaa, milloin mikäkin kannattaa kerrata.</p>

      <div className="hero">
        <div className="card dark">
          <div>
            <div className="muted small">Tänään kerrattavana</div>
            <div className="big-num">{queue.length}</div>
            <div className="muted small">
              {queue.length === 0
                ? d.cards.length === 0
                  ? 'Ei vielä kortteja. Lisää materiaali, niin kortit syntyvät siitä.'
                  : `Kaikki tehty${done ? `, ${plural(done, 'kortti', 'korttia')} tänään` : ''}. Seuraavat tulevat huomenna.`
                : `${plural(queue.filter((c) => c.srs.state !== 0).length, 'kertaus', 'kertausta')} ja ${plural(queue.filter((c) => c.srs.state === 0).length, 'uusi', 'uutta')}, noin ${Math.max(1, Math.round(queue.length * 0.15))} min`}
            </div>
          </div>
          <div className="spread gap24">
            {queue.length > 0 ? (
              <a className="btn go big" href={href('kertaa')}>
                Aloita kertaus
              </a>
            ) : (
              <a className="btn big" href={href('uusi')}>
                Lisää materiaali
              </a>
            )}
            <div className="week" style={{ width: 200 }} title="Kerratut kortit, 7 päivää">
              {wk.map((w, i) => (
                <div key={i}>
                  <i className={w.today ? 'on' : ''} style={{ height: `${(w.n / max) * 40 + 4}px` }} />
                  {w.label}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="card stack">
          <div className="stat-row">
            <div className="stat">
              <b>{st}</b>
              <span>{st === 1 ? 'päivä putkeen' : 'päivää putkeen'}</span>
            </div>
            <div className="stat">
              <b>{all.known}</b>
              <span>osattua korttia</span>
            </div>
            <div className="stat">
              <b>{all.total}</b>
              <span>korttia yhteensä</span>
            </div>
          </div>
          <h3 className="gap24" style={{ marginBottom: 0 }}>
            Tulevat kokeet
          </h3>
          {exams.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              Lisää kurssille kokeen päivä, niin näet täällä, paljonko aikaa on jäljellä.
            </p>
          ) : (
            <div className="list">
              {exams.slice(0, 4).map(({ c }) => {
                const cc = cardCounts(d.cards.filter((x) => x.courseId === c.id));
                return (
                  <a key={c.id} className="mat" href={href(`kurssi/${c.id}`)}>
                    <div>
                      <div className="t">{c.name}</div>
                      <div className="m">
                        {cc.total ? `${Math.round((cc.known / cc.total) * 100)} % korteista osattu` : 'Ei vielä kortteja'}
                      </div>
                    </div>
                    <span className="pill hot" style={{ marginLeft: 'auto' }}>
                      {examLabel(c.examDate)}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="spread gap48">
        <h2 style={{ margin: 0 }}>
          Kurssit <span className="g">{d.courses.length || ''}</span>
        </h2>
        <a className="btn" href={href('uusi')}>
          Lisää materiaali
        </a>
      </div>
      <div className="grid g3 gap24">
        {d.courses.map((c) => {
          const cc = cardCounts(d.cards.filter((x) => x.courseId === c.id));
          const mats = d.materials.filter((m) => m.courseId === c.id).length;
          const ex = examLabel(c.examDate);
          return (
            <a key={c.id} className="card course" href={href(`kurssi/${c.id}`)}>
              <div className="row">{ex ? <span className="pill hot">{ex}</span> : <span className="pill">{plural(mats, 'materiaali', 'materiaalia')}</span>}</div>
              <div className="name">{c.name}</div>
              <div className="meta">
                <span>{plural(cc.total, 'kortti', 'korttia')}</span>
                {cc.due > 0 && <span className="due">{cc.due} kerrattavana</span>}
              </div>
            </a>
          );
        })}
        {adding ? (
          <div className="card stack">
            <h3>Uusi kurssi</h3>
            <label className="field">
              <span>Nimi</span>
              <input type="text" autoFocus value={name} placeholder="esim. Biologia 2" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
            </label>
            <label className="field">
              <span>Kokeen päivä (voi jättää tyhjäksi)</span>
              <input type="date" value={exam} onChange={(e) => setExam(e.target.value)} />
            </label>
            <div className="row">
              <button className="btn main" disabled={!name.trim()} onClick={create}>
                Luo kurssi
              </button>
              {d.courses.length > 0 && (
                <button className="btn ghost" onClick={() => setAdding(false)}>
                  Peruuta
                </button>
              )}
            </div>
          </div>
        ) : (
          <button className="card course add" onClick={() => setAdding(true)}>
            <div className="name">+ Uusi kurssi</div>
            <div className="small">Esim. aine tai koe, jota varten luet</div>
          </button>
        )}
      </div>
    </>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Myöhäistä opiskelua.' : h < 11 ? 'Hyvää huomenta.' : h < 17 ? 'Hyvää päivää.' : 'Hyvää iltaa.';
}
