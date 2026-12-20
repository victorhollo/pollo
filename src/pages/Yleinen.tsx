import { Ensiaskeleet } from '../components/Ensiaskeleet';
import { Widgets } from '../components/Widgets';
// Koulutason valinta ja etusivu muille kuin lukiolaisille: aineet ja kurssit ilman jaksoja.
import { useState } from 'react';
import { HomeLaksyt, LaksyDialog, type LaksyOpen } from '../components/Laksyt';
import { addModule, addSubject, cardsOfModule, examDateOf, updateSettings, useData, type Data } from '../lib/db';
import { href } from '../lib/router';
import { daysTo, memory, todayQueue } from '../lib/stats';
import { TASOT, type Taso } from '../lib/taso';
import { Jatka, ModRow } from './Home';
import { NewNoteBar } from './Notes';

/** Ensimmäinen kysymys: missä opiskelet. */
export function TasoPick() {
  return (
    <div className="narrow gap48">
      <div className="eyebrow">Tervetuloa</div>
      <h1 className="h1">Missä opiskelet?</h1>
      <p className="lead">Pöllö muokkautuu sen mukaan. Valinnan voi vaihtaa myöhemmin asetuksista.</p>
      <div className="taso-list" role="list">
        {TASOT.map(([k, l, hint], i) => (
          <button key={k} role="listitem" className="taso" onClick={() => updateSettings({ taso: k })}>
            <span className="no">{String(i + 1).padStart(2, '0')}</span>
            <b>{l}</b>
            <span className="muted">{hint}</span>
            <i aria-hidden="true">→</i>
          </button>
        ))}
      </div>
    </div>
  );
}

const PH: Record<Exclude<Taso, 'lukio'>, [string, string]> = {
  peruskoulu: ['Matematiikka', 'Yhtälöt'],
  ammattikoulu: ['Viestintä', 'Työelämässä toimiminen'],
  korkeakoulu: ['Kauppatieteet', 'Johdatus taloustieteeseen'],
  muu: ['Espanja', 'Alkeiskurssi'],
};

/** Uusi kurssi: aine (vanha tai uusi) ja kurssin nimi. */
function AddKurssi({ d, first }: { d: Data; first: boolean }) {
  const [aine, setAine] = useState('');
  const [nimi, setNimi] = useState('');
  const [open, setOpen] = useState(first);
  const ph = PH[(d.settings.taso ?? 'muu') as Exclude<Taso, 'lukio'>] ?? PH.muu;
  const add = () => {
    const a = aine.trim();
    const n = nimi.trim() || a;
    if (!a) return void document.getElementById('ak-aine')?.focus();
    const have = d.subjects.find((s) => s.name.toLowerCase() === a.toLowerCase());
    addModule({ subjectId: (have ?? addSubject('', a)).id, code: '', name: n });
    setNimi('');
    document.getElementById('ak-nimi')?.focus();
  };
  if (!open)
    return (
      <button className="btn ghost ak-open" onClick={() => setOpen(true)}>
        + Lisää aine tai kurssi
      </button>
    );
  return (
    <form className="ak" onSubmit={(e) => (e.preventDefault(), add())}>
      <label className="field">
        <span>Aine</span>
        <input id="ak-aine" type="text" list="ak-aineet" value={aine} onChange={(e) => setAine(e.target.value)} placeholder={ph[0]} autoComplete="off" />
        <datalist id="ak-aineet">
          {d.subjects.map((s) => <option key={s.id} value={s.name} />)}
        </datalist>
      </label>
      <label className="field">
        <span>Kurssi <span className="muted">(vapaaehtoinen)</span></span>
        <input id="ak-nimi" type="text" value={nimi} onChange={(e) => setNimi(e.target.value)} placeholder={ph[1]} autoComplete="off" />
      </label>
      <div className="ak-go">
        <button className="btn main" type="submit" disabled={!aine.trim()}>Lisää</button>
        {!first && <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Valmis</button>}
      </div>
    </form>
  );
}

export function GeneralHome() {
  const d = useData()!;
  const [lk, setLk] = useState<LaksyOpen | null>(null);
  const mods = d.modules.filter((m) => d.subjects.some((s) => s.id === m.subjectId));
  const mem = new Map(mods.map((m) => [m.id, memory(cardsOfModule(d, m.id))]));
  const due = todayQueue(d).length;
  const exams = mods
    .map((m) => ({ m, n: daysTo(examDateOf(d, m)) }))
    .filter((x) => x.n !== null && x.n >= 0)
    .sort((a, b) => a.n! - b.n!);
  const subs = d.subjects.filter((s) => mods.some((m) => m.subjectId === s.id));
  let i = 0;
  return (
    <>
      <Ensiaskeleet mods={mods} />
      <div className="board">
        <aside className="today">
          <div className="eyebrow">Tänään</div>
          <div>
            <span className="num">{due}</span>
            <p className="lab">{due === 1 ? 'kortti' : 'korttia'} kerrattavana{due ? ` · noin ${Math.max(1, Math.round(due * 0.4))} min` : ''}</p>
          </div>
          {due > 0 ? (
            <a className="go-big" href={href('kertaa')}>
              Aloita kertaus <i>→</i>
            </a>
          ) : (
            <p className="lab" style={{ margin: 0 }}>{d.cards.length ? 'Kaikki kerrattu tältä päivältä.' : 'Kortteja ei vielä ole. Tee niitä muistiinpanoista, niin kertaus alkaa.'}</p>
          )}
          <HomeLaksyt open={setLk} />
          {exams[0] && (
            <>
              <hr />
              <div className="ex">
                <span className="num">{exams[0].n === 0 ? 'Tänään' : `${exams[0].n} pv`}</span>
                <p>
                  {exams[0].m.name}
                  <small>seuraava koe</small>
                </p>
              </div>
            </>
          )}
        </aside>
        <div className="board-r">
          <section className="sheet-t">
            <div className="tab">
              <h1>Kurssit</h1>
            </div>
            {mods.length > 0 && <NewNoteBar d={d} compact />}
            {!mods.length && <p className="lead ak-lead">Lisää ensin aine, jota opiskelet. Kurssin voi jättää tyhjäksi, jos aineella ei ole kursseja.</p>}
            {(() => {
              const row = (m: (typeof mods)[number]) => <ModRow key={m.id} d={d} m={m} i={i++} mem={mem} laksy={(id) => setLk({ moduleId: id })} />;
              // aineet, joilla ei ole erillisiä kursseja, samaan listaan ilman otsikkoa
              const solo = subs.filter((s) => mods.every((m) => m.subjectId !== s.id || m.name === s.name));
              const named = subs.filter((s) => !solo.includes(s));
              return (
                <>
                  {solo.length > 0 && (
                    <div className="ak-sub">
                      <ol className="mlist">{mods.filter((m) => solo.some((s) => s.id === m.subjectId)).map(row)}</ol>
                    </div>
                  )}
                  {named.map((s) => (
                    <div key={s.id} className="ak-sub">
                      <h2 className="eyebrow">{s.name}</h2>
                      <ol className="mlist">{mods.filter((m) => m.subjectId === s.id).map(row)}</ol>
                    </div>
                  ))}
                </>
              );
            })()}
            <AddKurssi d={d} first={!mods.length} />
            {mods.length > 0 && <Jatka d={d} mods={mods} />}
          </section>
          <Widgets />
        </div>
      </div>
      {lk && <LaksyDialog {...lk} onClose={() => setLk(null)} />}
    </>
  );
}
