import { useState } from 'react';
import { deleteCourse, updateCourse, useData } from '../lib/db';
import { go, href } from '../lib/router';
import { cardCounts, examLabel, plural, todayQueue } from '../lib/stats';

export function CoursePage({ id }: { id: string }) {
  const d = useData()!;
  const c = d.courses.find((x) => x.id === id);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(c?.name ?? '');
  const [exam, setExam] = useState(c?.examDate ?? '');
  if (!c) return <Missing />;
  const mats = d.materials.filter((m) => m.courseId === id).sort((a, b) => a.created - b.created);
  const cards = d.cards.filter((x) => x.courseId === id);
  const cc = cardCounts(cards);
  const ex = examLabel(c.examDate);

  return (
    <>
      <a className="crumb" href={href('')}>
        ← Etusivu
      </a>
      {edit ? (
        <div className="card stack gap24" style={{ maxWidth: 520 }}>
          <label className="field">
            <span>Nimi</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Kokeen päivä</span>
            <input type="date" value={exam} onChange={(e) => setExam(e.target.value)} />
          </label>
          <div className="spread">
            <div className="row">
              <button
                className="btn main"
                disabled={!name.trim()}
                onClick={() => (updateCourse(id, { name: name.trim(), examDate: exam || undefined }), setEdit(false))}
              >
                Tallenna
              </button>
              <button className="btn ghost" onClick={() => setEdit(false)}>
                Peruuta
              </button>
            </div>
            <button
              className="btn ghost"
              onClick={() => {
                if (confirm(`Poistetaanko kurssi ${c.name} ja kaikki sen materiaalit ja kortit?`)) {
                  deleteCourse(id);
                  go('');
                }
              }}
            >
              Poista kurssi
            </button>
          </div>
        </div>
      ) : (
        <>
          <h1>
            {c.name} {ex && <span className="g">{ex.toLowerCase()}.</span>}
          </h1>
          <div className="row" style={{ marginBottom: 32 }}>
            <span className="muted small">
              {plural(mats.length, 'materiaali', 'materiaalia')} · {plural(cc.total, 'kortti', 'korttia')}
            </span>
            <button className="btn ghost" onClick={() => setEdit(true)}>
              Muokkaa
            </button>
          </div>
        </>
      )}

      <div className="hero">
        <div className="card">
          <div className="spread">
            <h2 style={{ margin: 0 }}>Materiaalit</h2>
            <a className="btn main" href={href(`uusi?kurssi=${id}`)}>
              Lisää materiaali
            </a>
          </div>
          {mats.length === 0 ? (
            <div className="empty">
              <h2>Ei vielä materiaalia</h2>
              <p>Liitä tekstiä, lataa PDF tai ota kuva kirjan sivusta.</p>
            </div>
          ) : (
            <div className="list gap24">
              {mats.map((m) => {
                const n = d.cards.filter((x) => x.materialId === m.id).length;
                return (
                  <a key={m.id} className="mat" href={href(`materiaali/${m.id}`)}>
                    <div>
                      <div className="t">{m.title}</div>
                      <div className="m">
                        {[m.notes ? 'muistiinpanot' : null, n ? plural(n, 'kortti', 'korttia') : null, m.quiz ? 'visa' : null].filter(Boolean).join(' · ') ||
                          'Vain teksti'}
                      </div>
                    </div>
                    <span className="arrow">→</span>
                  </a>
                );
              })}
            </div>
          )}
        </div>
        <div className="card dark">
          <div>
            <div className="muted small">Kortit</div>
            <div className="big-num">{todayQueue(d, (x) => x.courseId === id).length}</div>
            <div className="muted small">kerrattavana tänään</div>
            <div className="stat-row gap24">
              <Mini n={cc.fresh} t="uutta" />
              <Mini n={cc.learning} t="opettelussa" />
              <Mini n={cc.known} t="osattu" />
            </div>
          </div>
          <div className="row gap24">
            <button className="btn go" disabled={cards.length === 0} onClick={() => go(`kertaa?kurssi=${id}`)}>
              Kertaa tämä kurssi
            </button>
            <button className="btn" disabled={cards.length === 0} onClick={() => go(`kertaa?kurssi=${id}&kaikki=1`)}>
              Harjoittele kaikki
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function Mini({ n, t }: { n: number; t: string }) {
  return (
    <div className="stat" style={{ background: '#2E2C29' }}>
      <b>{n}</b>
      <span style={{ color: '#A9A39C' }}>{t}</span>
    </div>
  );
}

export function Missing() {
  return (
    <div className="empty">
      <h2>Ei löytynyt</h2>
      <p>Tämä on ehkä poistettu.</p>
      <a className="btn" href={href('')}>
        Etusivulle
      </a>
    </div>
  );
}
